-- Vorhandene Eintraege in "Mitglieder" mit registrierten Accounts verbinden (Menue "Freigaben").
-- Im Supabase SQL Editor ausfuehren (nach supabase_rechte_absichern.sql). Mehrfach ausfuehrbar.
-- Das Skript legt nur Funktionen an und aendert selbst keine Daten.
--
-- Verbunden wird, indem die E-Mail des Accounts in die vorhandene Zeile eingetragen wird. Gleiche
-- Namen werden nur vorgeschlagen, nie automatisch verbunden: Sonst koennte sich jemand unter
-- fremdem Namen registrieren und bekaeme dessen Daten und Rechte.

-- 1. Namen vergleichbar machen: Gross-/Kleinschreibung, Leerzeichen, Bindestriche, Umlaute
CREATE OR REPLACE FUNCTION public.mitglied_name_norm(vorname text, nachname text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT regexp_replace(
    replace(replace(replace(replace(
      lower(normalize(concat(vorname, nachname), NFC)),
      'ä', 'ae'), 'ö', 'oe'), 'ü', 'ue'), 'ß', 'ss'),
    '[\s\u00a0-]', '', 'g');
$$;

-- 2. Liste fuer die Seite "Freigaben"
--    accounts:   Accounts ohne Freigabe sowie freigegebene Accounts mit moeglichem Doppeleintrag
--    mitglieder: Eintraege, zu deren E-Mail es keinen Account gibt
--    "key" ist die Pruefsumme der Zeile. Wurde sie zwischenzeitlich geaendert, passt er nicht mehr.
CREATE OR REPLACE FUNCTION public.mitglieder_zuordnung_liste()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.can_approve_members() THEN
    RAISE EXCEPTION 'Keine Berechtigung.';
  END IF;

  RETURN (
    WITH offen AS (
      SELECT md5(to_jsonb(m)::text) AS key, to_jsonb(m) AS daten,
             public.mitglied_name_norm(m."Vorname", m."Nachname") AS norm
        FROM public."Mitglieder" m
       WHERE NOT EXISTS (
         SELECT 1 FROM auth.users a WHERE lower(a.email) = lower(trim(m."Email")))
    ),
    konten AS (
      SELECT a.id, a.email, a.email_confirmed_at IS NOT NULL AS bestaetigt, a.created_at,
             e.daten AS eintrag,
             coalesce(e.daten ->> 'Vorname', u.vorname, a.raw_user_meta_data ->> 'vorname') AS vorname,
             coalesce(e.daten ->> 'Nachname', u.nachname, a.raw_user_meta_data ->> 'nachname') AS nachname
        FROM auth.users a
        LEFT JOIN public.users u ON u.id = a.id
        LEFT JOIN LATERAL (
          SELECT to_jsonb(m) AS daten FROM public."Mitglieder" m
           WHERE lower(trim(m."Email")) = lower(a.email) LIMIT 1
        ) e ON true
       WHERE coalesce(a.email, '') <> ''
    ),
    bewertet AS (
      SELECT k.*, coalesce((k.eintrag ->> 'Freigabe')::boolean, false) AS freigabe,
             coalesce((
               SELECT jsonb_agg(o.key) FROM offen o
                WHERE o.norm <> '' AND o.norm = public.mitglied_name_norm(k.vorname, k.nachname)
             ), '[]'::jsonb) AS vorschlaege
        FROM konten k
    )
    SELECT jsonb_build_object(
      'accounts', coalesce((
        SELECT jsonb_agg(jsonb_build_object(
                 'uid', b.id, 'email', b.email, 'bestaetigt', b.bestaetigt,
                 'vorname', b.vorname, 'nachname', b.nachname, 'freigabe', b.freigabe,
                 'eintrag', b.eintrag, 'vorschlaege', b.vorschlaege) ORDER BY b.created_at)
          FROM bewertet b
         WHERE NOT b.freigabe OR b.vorschlaege <> '[]'::jsonb), '[]'::jsonb),
      'mitglieder', coalesce((
        SELECT jsonb_agg(jsonb_build_object(
                 'key', o.key, 'vorname', o.daten ->> 'Vorname', 'nachname', o.daten ->> 'Nachname',
                 'email', o.daten ->> 'Email', 'geburtsdatum', o.daten ->> 'Geburtsdatum',
                 'wohnort', o.daten ->> 'Wohnort')
                 ORDER BY lower(o.daten ->> 'Nachname'), lower(o.daten ->> 'Vorname'))
          FROM offen o), '[]'::jsonb)
    )
  );
END;
$$;

-- 3. Account freigeben. Mit p_key: vorher mit diesem vorhandenen Eintrag verbinden.
--    Der bei der Registrierung angelegte Eintrag geht dann im vorhandenen auf: Vorhandene Angaben
--    bleiben, leere Felder werden ergaenzt, Haken (z. B. Gruppen) aus beiden gelten.
CREATE OR REPLACE FUNCTION public.mitglied_freigeben(p_uid uuid, p_key text DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email text;
  v_vorname text;
  v_nachname text;
  v_ziel_id tid;
  v_ziel jsonb;
  v_alt jsonb;
  v_neu jsonb;
  v_spalten text;
BEGIN
  IF NOT public.can_approve_members() THEN
    RAISE EXCEPTION 'Keine Berechtigung.';
  END IF;

  SELECT a.email, coalesce(u.vorname, a.raw_user_meta_data ->> 'vorname'),
         coalesce(u.nachname, a.raw_user_meta_data ->> 'nachname')
    INTO v_email, v_vorname, v_nachname
    FROM auth.users a LEFT JOIN public.users u ON u.id = a.id
   WHERE a.id = p_uid;
  IF coalesce(v_email, '') = '' THEN
    RAISE EXCEPTION 'Account nicht gefunden.';
  END IF;

  LOCK TABLE public."Mitglieder" IN SHARE ROW EXCLUSIVE MODE;

  -- Ohne Zuordnung: eigenen Eintrag freigeben, falls noetig neu anlegen
  IF p_key IS NULL THEN
    UPDATE public."Mitglieder" SET "Freigabe" = true WHERE lower(trim("Email")) = lower(v_email);
    IF NOT FOUND THEN
      INSERT INTO public."Mitglieder" ("Vorname", "Nachname", "Email", "Freigabe")
      VALUES (v_vorname, v_nachname, v_email, true);
    END IF;
    RETURN;
  END IF;

  SELECT m.ctid, to_jsonb(m) INTO v_ziel_id, v_ziel
    FROM public."Mitglieder" m WHERE md5(to_jsonb(m)::text) = p_key LIMIT 1;
  IF v_ziel IS NULL THEN
    RAISE EXCEPTION 'Der Eintrag wurde inzwischen geändert. Bitte die Seite neu laden.';
  END IF;
  IF EXISTS (SELECT 1 FROM auth.users a WHERE lower(a.email) = lower(trim(v_ziel ->> 'Email'))) THEN
    RAISE EXCEPTION 'Der Eintrag gehört bereits zu einem Account.';
  END IF;
  IF (SELECT count(*) FROM public."Mitglieder" WHERE lower(trim("Email")) = lower(v_email)) > 1 THEN
    RAISE EXCEPTION 'Zu dieser E-Mail-Adresse gibt es mehrere Einträge. Bitte zuerst in Supabase bereinigen.';
  END IF;

  SELECT to_jsonb(m) INTO v_alt
    FROM public."Mitglieder" m WHERE lower(trim(m."Email")) = lower(v_email);

  -- Eintraege mit besonderen Rechten darf nur ein Admin verbinden
  IF NOT public.is_app_admin() AND EXISTS (
    SELECT 1 FROM unnest(ARRAY['Admin', 'Praesidium', 'Erweitertes Präsidum', 'Erweitertes Präsidium']) s
     WHERE 'true' IN (v_ziel ->> s, v_alt ->> s)
  ) THEN
    RAISE EXCEPTION 'Dieser Eintrag hat besondere Rechte und kann nur von einem Admin verbunden werden.';
  END IF;

  SELECT coalesce(jsonb_object_agg(z.key, a.value), '{}'::jsonb) INTO v_neu
    FROM jsonb_each(v_ziel) z JOIN jsonb_each(coalesce(v_alt, '{}'::jsonb)) a USING (key)
   WHERE z.key NOT IN ('id', 'Email', 'Freigabe')
     AND ((coalesce(trim(v_ziel ->> z.key), '') = '' AND coalesce(trim(v_alt ->> z.key), '') <> '')
       OR (z.value = 'false'::jsonb AND a.value = 'true'::jsonb));
  v_neu := v_neu || '{"Freigabe": true}'::jsonb;

  -- Reihenfolge wichtig: Die Schutz-Trigger erkennen Admins an ihrem Eintrag. Verbindet ein Admin
  -- sich selbst, muss der alte Eintrag bis nach der Uebernahme der Rechte bestehen bleiben.
  SELECT string_agg(format('%1$I = r.%1$I', k), ', ') INTO v_spalten FROM jsonb_object_keys(v_neu) k;
  EXECUTE format(
    'UPDATE public."Mitglieder" m SET %s FROM jsonb_populate_record(NULL::public."Mitglieder", $1) r
      WHERE m.ctid = $2 RETURNING m.ctid', v_spalten)
    INTO v_ziel_id USING v_neu, v_ziel_id;

  DELETE FROM public."Mitglieder" WHERE lower(trim("Email")) = lower(v_email);
  UPDATE public."Mitglieder" SET "Email" = v_email WHERE ctid = v_ziel_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Verbinden fehlgeschlagen.';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.mitglieder_zuordnung_liste() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.mitglied_freigeben(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mitglieder_zuordnung_liste() TO authenticated;
GRANT EXECUTE ON FUNCTION public.mitglied_freigeben(uuid, text) TO authenticated;

NOTIFY pgrst, 'reload schema';

-- Kontrolle: Wie viele Eintraege haben schon einen Account, wie viele noch nicht?
SELECT count(*) AS eintraege,
       count(*) FILTER (WHERE a.da) AS mit_account,
       count(*) FILTER (WHERE NOT a.da) AS ohne_account
  FROM public."Mitglieder" m
 CROSS JOIN LATERAL (
   SELECT EXISTS (SELECT 1 FROM auth.users u WHERE lower(u.email) = lower(trim(m."Email"))) AS da
 ) a;
