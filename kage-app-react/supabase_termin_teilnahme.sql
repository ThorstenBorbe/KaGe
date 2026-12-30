-- An-/Abmelden zu externen Terminen (Intern = FALSE) im Kalender.
-- Im Supabase SQL Editor ausfuehren (nach supabase_session_umbenennen.sql). Mehrfach ausfuehrbar.
-- Fuer eine neue Session-Tabelle (z. B. "Session_27_28") das Skript einfach erneut ausfuehren.

-- 1. Spalten "Teilnehmer" und "Fahrer" in allen Session-Tabellen sicherstellen
DO $$
DECLARE
  t record;
BEGIN
  FOR t IN
    SELECT tablename FROM pg_tables
     WHERE schemaname = 'public' AND tablename ~ '^Session_[0-9]{2}_[0-9]{2}$'
  LOOP
    EXECUTE format('ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS "Teilnehmer" text', t.tablename);
    EXECUTE format('ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS "Fahrer" text', t.tablename);
  END LOOP;
END $$;

-- Fruehere Version der Funktion ohne Buergerbus entfernen
DROP FUNCTION IF EXISTS public.termin_teilnahme_setzen(text, text, boolean, integer);

-- 2. Entfernt eine Person aus einer Namensliste und haengt optional einen neuen Eintrag an.
--    "Max Muster", "Max Muster (3)" und "Max Muster (3 - Bürgerbus)" gelten als dieselbe Person.
--    Getrennt wird an Komma, Semikolon und Zeilenumbruch, aber nicht innerhalb von Klammern.
--    Tabulatoren und geschuetzte Leerzeichen (z. B. aus Excel) zaehlen als Leerzeichen, leere
--    Eintraege fallen weg. So bleibt nach dem Entfernen kein Komma stehen.
CREATE OR REPLACE FUNCTION public.namensliste_setzen(liste text, person text, neuer_eintrag text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT nullif(concat_ws(', ',
    (SELECT string_agg(trim(e.eintrag), ', ' ORDER BY e.nr)
       FROM regexp_split_to_table(
              translate(coalesce(liste, ''), chr(160) || chr(9), '  '),
              '[,;\r\n](?![^(]*\))'
            ) WITH ORDINALITY AS e(eintrag, nr)
      WHERE trim(e.eintrag) !~ '^[-–—]*$'
        AND lower(regexp_replace(regexp_replace(e.eintrag, '\([^)]*\)\s*$', ''), '\s', '', 'g'))
            <> lower(regexp_replace(translate(person, chr(160) || chr(9), '  '), '\s', '', 'g'))),
    neuer_eintrag), '');
$$;

-- 3. Eigene Teilnahme speichern. Der Name kommt immer aus "Mitglieder" (Zuordnung ueber die
--    E-Mail des Logins), niemand kann andere Personen ein- oder austragen.
CREATE OR REPLACE FUNCTION public.termin_teilnahme_setzen(
  p_tabelle text,
  p_termin_id text,
  p_teilnahme boolean,
  p_plaetze integer DEFAULT NULL,  -- NULL = faehrt nicht
  p_buergerbus boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_name text;
  v_intern text;
  v_teilnehmer text;
  v_fahrer text;
  v_war_fahrer boolean;
BEGIN
  IF p_tabelle IS NULL OR p_tabelle !~ '^Session_[0-9]{2}_[0-9]{2}$'
     OR to_regclass(format('public.%I', p_tabelle)) IS NULL THEN
    RAISE EXCEPTION 'Unbekannte Session-Tabelle.';
  END IF;
  IF p_teilnahme IS NULL THEN
    RAISE EXCEPTION 'Bitte Teilnahme auswählen.';
  END IF;
  IF p_plaetze IS NOT NULL AND (NOT p_teilnahme OR p_plaetze NOT BETWEEN 1 AND 50) THEN
    RAISE EXCEPTION 'Ungültige Angabe zur Anzahl der Personen.';
  END IF;

  -- Kommas entfernen, sie trennen die Namen in der Liste
  SELECT trim(regexp_replace(concat_ws(' ', trim(m."Vorname"), trim(m."Nachname")), '[,\n]', ' ', 'g'))
    INTO v_name
    FROM public."Mitglieder" m
   WHERE lower(m."Email") = lower(auth.jwt() ->> 'email')
     AND (m."Freigabe" = true OR m."Praesidium" = true OR m."Admin" = true)
   LIMIT 1;
  IF coalesce(v_name, '') = '' THEN
    RAISE EXCEPTION 'Kein freigegebener Mitglieder-Eintrag mit Namen zu deiner E-Mail-Adresse gefunden.';
  END IF;

  -- Zeile sperren, damit gleichzeitige Anmeldungen sich nicht ueberschreiben
  EXECUTE format(
    'SELECT lower("Intern"::text), "Teilnehmer", "Fahrer" FROM public.%I WHERE id::text = $1 FOR UPDATE',
    p_tabelle
  ) INTO v_intern, v_teilnehmer, v_fahrer USING p_termin_id;

  IF v_intern IS DISTINCT FROM 'false' THEN
    RAISE EXCEPTION 'Für diesen Termin ist keine Anmeldung möglich.';
  END IF;

  -- War die Person bisher Fahrer? (fuer die passende Meldung in der App)
  v_war_fahrer := public.namensliste_setzen(v_fahrer, v_name, NULL)
    IS DISTINCT FROM public.namensliste_setzen(v_fahrer, '', NULL);

  v_teilnehmer := public.namensliste_setzen(v_teilnehmer, v_name, CASE WHEN p_teilnahme THEN v_name END);
  v_fahrer := public.namensliste_setzen(v_fahrer, v_name,
    CASE WHEN p_plaetze IS NOT NULL THEN 
      format('%s (%s%s)', v_name, p_plaetze, CASE WHEN p_buergerbus THEN ' - Bürgerbus' ELSE '' END) END);

  EXECUTE format('UPDATE public.%I SET "Teilnehmer" = $1, "Fahrer" = $2 WHERE id::text = $3', p_tabelle)
    USING v_teilnehmer, v_fahrer, p_termin_id;

  RETURN jsonb_build_object('Teilnehmer', v_teilnehmer, 'Fahrer', v_fahrer, 'warFahrer', v_war_fahrer);
END;
$$;

REVOKE ALL ON FUNCTION public.termin_teilnahme_setzen(text, text, boolean, integer, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.termin_teilnahme_setzen(text, text, boolean, integer, boolean) TO authenticated;

NOTIFY pgrst, 'reload schema';

-- Kontrolle: muss "true" anzeigen
SELECT to_regproc('public.termin_teilnahme_setzen') IS NOT NULL AS anmeldung_da;
