-- Hand-written (drizzle-kit generate --custom). C-06: events are append-only.
-- Row triggers do not fire on TRUNCATE, so a statement-level trigger blocks it too.
-- demo:reset must DROP SCHEMA public/drizzle (or the database) and re-migrate; DROP is not blocked.
CREATE FUNCTION "event_block_mutation"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'event is append-only (% blocked)', TG_OP USING ERRCODE = 'restrict_violation';
END
$$;
--> statement-breakpoint
CREATE TRIGGER "event_no_update_delete" BEFORE UPDATE OR DELETE ON "event" FOR EACH ROW EXECUTE FUNCTION "event_block_mutation"();
--> statement-breakpoint
CREATE TRIGGER "event_no_truncate" BEFORE TRUNCATE ON "event" FOR EACH STATEMENT EXECUTE FUNCTION "event_block_mutation"();
