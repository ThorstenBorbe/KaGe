-- Rechte absichern: users, app_settings, Freigaben durch Admins, Schutz von "Praesidium".
-- ALS LETZTES Skript im Supabase SQL Editor ausfuehren (nach supabase_mitglieder_policies.sql,
-- supabase_freigabe.sql und supabase_mitglieder_admin.sql). Mehrfach ausfuehrbar.
-- Wird supabase_mitglieder_policies.sql erneut ausgefuehrt, danach auch dieses Skript wiederholen.
--
-- ACHTUNG: Alle vorhandenen Policies auf public.users und public.app_settings werden durch die
-- unten stehenden ersetzt. Vorher ansehen und das Ergebnis bei Bedarf sichern:
--   SELECT * FROM pg_policies
--    WHERE schemaname = 'public' AND tablename IN ('users', 'app_settings');

-- 1. Hilfsfunktionen -------------------------------------------------------------------
-- SECURITY DEFINER, damit die Policies auf "users" nicht rekursiv sich selbst pruefen.

-- Admin: users.role = 'admin' ODER Mitglieder."Admin" = TRUE (wie in der App)
CREATE OR REPLACE FUNCTION public.is_app_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
           SELECT 1 FROM public.users u
            WHERE u.id = auth.uid() AND lower(trim(u.role)) = 'admin'
         )
      OR EXISTS (
           SELECT 1 FROM public."Mitglieder" m
            WHERE lower(m."Email") = lower(auth.jwt() ->> 'email') AND m."Admin" = true
         );
$$;

-- Session-Auswahl aendern: Vorstand und Admin
CREATE OR REPLACE FUNCTION public.is_app_vorstand()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_app_admin()
      OR EXISTS (
           SELECT 1 FROM public.users u
            WHERE u.id = auth.uid() AND lower(trim(u.role)) = 'vorstand'
         );
$$;

-- Freigaben erteilen: jetzt auch Admins, die nur in "Mitglieder" eingetragen sind
CREATE OR REPLACE FUNCTION public.can_approve_members()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_app_admin()
      OR EXISTS (
           SELECT 1 FROM public."Mitglieder" m
            WHERE lower(m."Email") = lower(auth.jwt() ->> 'email') AND m."Praesidium" = true
         );
$$;

-- Session-Auswahl: zusaetzlich Praesidium und Erweitertes Praesidium. Der Zugriff ueber to_jsonb
-- funktioniert mit "Erweitertes Präsidum" (aktueller Spaltenname) und "Erweitertes Präsidium".
CREATE OR REPLACE FUNCTION public.can_edit_session()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_app_vorstand()
      OR EXISTS (
           SELECT 1 FROM public."Mitglieder" m
            WHERE lower(m."Email") = lower(auth.jwt() ->> 'email')
              AND 'true' IN (
                to_jsonb(m) ->> 'Praesidium',
                to_jsonb(m) ->> 'Erweitertes Präsidum',
                to_jsonb(m) ->> 'Erweitertes Präsidium'
              )
         );
$$;

GRANT EXECUTE ON FUNCTION public.can_edit_session() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_app_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_app_vorstand() TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_approve_members() TO authenticated;

-- 2. Alte Policies auf users und app_settings entfernen ----------------------------------
DO $$
DECLARE
  p record;
BEGIN
  FOR p IN
    SELECT policyname, tablename FROM pg_policies
     WHERE schemaname = 'public' AND tablename IN ('users', 'app_settings')
  LOOP
    EXECUTE format('DROP POLICY %I ON public.%I', p.policyname, p.tablename);
  END LOOP;
END $$;

-- 3. users: eigenes Profil, Admins alle Profile -------------------------------------------
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.users FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.users TO authenticated;

CREATE POLICY "users lesen: eigenes Profil oder Admin" ON public.users
  FOR SELECT TO authenticated
  USING (id = auth.uid() OR public.is_app_admin());

CREATE POLICY "users anlegen: eigenes Profil" ON public.users
  FOR INSERT TO authenticated
  WITH CHECK (id = auth.uid());

CREATE POLICY "users aendern: eigenes Profil oder Admin" ON public.users
  FOR UPDATE TO authenticated
  USING (id = auth.uid() OR public.is_app_admin())
  WITH CHECK (id = auth.uid() OR public.is_app_admin());

CREATE POLICY "users loeschen: nur Admin" ON public.users
  FOR DELETE TO authenticated
  USING (public.is_app_admin());

-- Schutz: Nur Admins duerfen die Rolle vergeben. Neue Profile starten als "mitglied".
-- SQL Editor und Server (kein anon-/authenticated-Token) sind ausgenommen.
CREATE OR REPLACE FUNCTION public.protect_users_role()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF coalesce(auth.jwt() ->> 'role', '') NOT IN ('anon', 'authenticated')
     OR public.is_app_admin() THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.role := 'mitglied';
  ELSE
    NEW.role := OLD.role;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS protect_users_role ON public.users;
CREATE TRIGGER protect_users_role
BEFORE INSERT OR UPDATE ON public.users
FOR EACH ROW EXECUTE FUNCTION public.protect_users_role();

-- 4. app_settings: alle Angemeldeten lesen, Vorstand/Admin aendern --------------------------
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.app_settings FROM anon;
GRANT SELECT, INSERT, UPDATE ON TABLE public.app_settings TO authenticated;

CREATE POLICY "app_settings lesen" ON public.app_settings
  FOR SELECT TO authenticated USING (true);

CREATE POLICY "app_settings anlegen: Vorstand" ON public.app_settings
  FOR INSERT TO authenticated WITH CHECK (public.is_app_vorstand());

CREATE POLICY "app_settings aendern: Vorstand" ON public.app_settings
  FOR UPDATE TO authenticated
  USING (public.is_app_vorstand()) WITH CHECK (public.is_app_vorstand());

CREATE POLICY "session anlegen: Praesidium" ON public.app_settings
  FOR INSERT TO authenticated WITH CHECK (key = 'session' AND public.can_edit_session());

CREATE POLICY "session aendern: Praesidium" ON public.app_settings
  FOR UPDATE TO authenticated
  USING (key = 'session' AND public.can_edit_session())
  WITH CHECK (key = 'session' AND public.can_edit_session());

-- 5. Praesidium und Erweitertes Praesidium duerfen nur von Admins geaendert werden ----------------------------
-- Bisher waren nur "Freigabe" und "Admin" geschuetzt.
CREATE OR REPLACE FUNCTION public.protect_mitglieder_praesidium()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  spalte text;
  wert jsonb;
BEGIN
  IF coalesce(auth.jwt() ->> 'role', '') NOT IN ('anon', 'authenticated')
     OR public.is_app_admin() THEN
    RETURN NEW;
  END IF;

  -- Nicht vorhandene Spalten ignoriert jsonb_populate_record
  FOREACH spalte IN ARRAY ARRAY['Praesidium', 'Erweitertes Präsidum', 'Erweitertes Präsidium'] LOOP
    wert := CASE WHEN TG_OP = 'INSERT' THEN 'false'::jsonb ELSE to_jsonb(OLD) -> spalte END;
    NEW := jsonb_populate_record(NEW, jsonb_build_object(spalte, wert));
  END LOOP;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS protect_mitglieder_praesidium ON public."Mitglieder";
CREATE TRIGGER protect_mitglieder_praesidium
BEFORE INSERT OR UPDATE ON public."Mitglieder"
FOR EACH ROW EXECUTE FUNCTION public.protect_mitglieder_praesidium();

-- Wer hat aktuell erhoehte Rechte? Unerwartete Eintraege pruefen.
-- SELECT email, role FROM public.users WHERE role IN ('admin', 'vorstand');
-- SELECT "Vorname", "Nachname", "Email", "Admin", "Praesidium" FROM public."Mitglieder"
--  WHERE "Admin" = true OR "Praesidium" = true;

NOTIFY pgrst, 'reload schema';

-- Kontrolle: rls_aktiv muss "true" sein, anzahl_regeln 9
SELECT
  (SELECT bool_and(rowsecurity) FROM pg_tables
    WHERE schemaname = 'public' AND tablename IN ('users', 'app_settings')) AS rls_aktiv,
  (SELECT count(*) FROM pg_policies
    WHERE schemaname = 'public' AND tablename IN ('users', 'app_settings')) AS anzahl_regeln;
