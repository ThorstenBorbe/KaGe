-- Alle Session-Tabellen ("Session_27_28" usw.) auf denselben Stand wie "Session_26_27" bringen:
-- fehlende Spalten ergaenzen und Leserechte fuer angemeldete Nutzer setzen.
-- Vorhandene Termine bleiben unveraendert. Mehrfach ausfuehrbar, auch fuer spaetere Sessions.

-- Neue Sessions: leere Tabellen nach dem Muster von "Session_26_27" (nur falls noch nicht vorhanden)
CREATE TABLE IF NOT EXISTS public."Session_30_31" (LIKE public."Session_26_27" INCLUDING ALL);
CREATE TABLE IF NOT EXISTS public."Session_31_32" (LIKE public."Session_26_27" INCLUDING ALL);

DO $$
DECLARE
  t record;
  s record;
BEGIN
  FOR t IN
    SELECT tablename FROM pg_tables
     WHERE schemaname = 'public' AND tablename ~ '^Session_[0-9]{2}_[0-9]{2}$'
  LOOP
    FOR s IN
      SELECT attname, format_type(atttypid, atttypmod) AS typ
        FROM pg_attribute
       WHERE attrelid = 'public."Session_26_27"'::regclass
         AND attnum > 0 AND NOT attisdropped AND attname <> 'id'
       ORDER BY attnum
    LOOP
      EXECUTE format('ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS %I %s', t.tablename, s.attname, s.typ);
    END LOOP;

    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t.tablename);
    EXECUTE format('GRANT SELECT ON TABLE public.%I TO authenticated', t.tablename);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t.tablename || ' lesen', t.tablename);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (true)',
      t.tablename || ' lesen', t.tablename);
  END LOOP;
END $$;

NOTIFY pgrst, 'reload schema';

-- Kontrolle: sechs Zeilen, "typ" ueberall "date"; die Daten muessen zur Session passen
SELECT '2026/2027' AS session, count(*) AS termine, min("Datum")::text AS von, max("Datum")::text AS bis, pg_typeof(min("Datum"))::text AS typ FROM public."Session_26_27"
UNION ALL
SELECT '2027/2028', count(*), min("Datum")::text, max("Datum")::text, pg_typeof(min("Datum"))::text FROM public."Session_27_28"
UNION ALL
SELECT '2028/2029', count(*), min("Datum")::text, max("Datum")::text, pg_typeof(min("Datum"))::text FROM public."Session_28_29"
UNION ALL
SELECT '2029/2030', count(*), min("Datum")::text, max("Datum")::text, pg_typeof(min("Datum"))::text FROM public."Session_29_30"
UNION ALL
SELECT '2030/2031', count(*), min("Datum")::text, max("Datum")::text, pg_typeof(min("Datum"))::text FROM public."Session_30_31"
UNION ALL
SELECT '2031/2032', count(*), min("Datum")::text, max("Datum")::text, pg_typeof(min("Datum"))::text FROM public."Session_31_32"
ORDER BY 1;
