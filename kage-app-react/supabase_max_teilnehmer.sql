-- Spalte "Max Anzahl Teilnehmer" in allen Session-Tabellen ("Session_26_27" bis "Session_31_32") anlegen.
-- Im Supabase SQL Editor ausfuehren. Mehrfach ausfuehrbar, vorhandene Daten bleiben unveraendert.
-- Leer = keine Begrenzung eingetragen.
DO $$
DECLARE
  t record;
BEGIN
  FOR t IN
    SELECT tablename FROM pg_tables
     WHERE schemaname = 'public' AND tablename ~ '^Session_[0-9]{2}_[0-9]{2}$'
  LOOP
    EXECUTE format('ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS "Max Anzahl Teilnehmer" integer', t.tablename);
  END LOOP;
END $$;

NOTIFY pgrst, 'reload schema';

-- Kontrolle: muss sechs Zeilen anzeigen (Session_26_27 bis Session_31_32)
SELECT table_name, column_name, data_type
  FROM information_schema.columns
 WHERE table_schema = 'public' AND column_name = 'Max Anzahl Teilnehmer'
 ORDER BY table_name;
