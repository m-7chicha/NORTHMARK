-- When an AI job runs (app.ai = on), records from datasets the owner excluded from AI use are invisible.
CREATE OR REPLACE FUNCTION ai_excluded(ds uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT coalesce(current_setting('app.ai', true), '') = 'on' AND ds IS NOT NULL
     AND EXISTS (SELECT 1 FROM datasets d WHERE d.id = ds AND NOT d.ai_use_allowed)
$$;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['transactions','expenses','customers','products','suppliers','inventory_items'] LOOP
    EXECUTE format('CREATE POLICY ai_use_filter ON %I AS RESTRICTIVE FOR SELECT USING (NOT ai_excluded(source_dataset_id))', t);
  END LOOP;
END $$;
