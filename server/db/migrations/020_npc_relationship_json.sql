-- Older Bun SQL saves parameterized JSON.stringify(state) as a JSONB string,
-- not an object. Preserve every relationship and its original update time.
-- Keep the safe reader available during rolling upgrades (an older instance
-- can still write a string). Do not attempt to parse malformed/nonobject data
-- into a relationship, or let a malformed legacy row abort server startup.
CREATE OR REPLACE FUNCTION npc_relationship_state_object(raw jsonb)
RETURNS jsonb LANGUAGE plpgsql IMMUTABLE STRICT AS $$
DECLARE decoded jsonb;
BEGIN
  IF jsonb_typeof(raw)='object' THEN RETURN raw; END IF;
  IF jsonb_typeof(raw)='string' THEN
    BEGIN
      decoded := (raw #>> '{}')::jsonb;
      IF jsonb_typeof(decoded)='object' THEN RETURN decoded; END IF;
    EXCEPTION WHEN data_exception THEN
      RETURN NULL;
    END;
  END IF;
  RETURN NULL;
END $$;

UPDATE npc_relationships
SET state=npc_relationship_state_object(state)
WHERE jsonb_typeof(state)='string' AND npc_relationship_state_object(state) IS NOT NULL;
