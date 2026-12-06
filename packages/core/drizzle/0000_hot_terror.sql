CREATE TABLE "actor" (
	"id" uuid PRIMARY KEY NOT NULL,
	"org_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"display_name" text NOT NULL,
	"owner_actor_id" uuid,
	CONSTRAINT "actor_kind_check" CHECK ("actor"."kind" IN ('person', 'agent')),
	CONSTRAINT "actor_owner_check" CHECK (("actor"."kind" = 'agent') = ("actor"."owner_actor_id" IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE "actor_token" (
	"id" uuid PRIMARY KEY NOT NULL,
	"org_id" uuid NOT NULL,
	"actor_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"scopes" text[] DEFAULT '{read}'::text[] NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"revoked_at" timestamp with time zone,
	CONSTRAINT "actor_token_hash_uq" UNIQUE("token_hash"),
	CONSTRAINT "actor_token_scopes_check" CHECK ("actor_token"."scopes" <@ ARRAY['read']::text[] AND cardinality("actor_token"."scopes") > 0)
);
--> statement-breakpoint
CREATE TABLE "event" (
	"seq" bigserial NOT NULL,
	"id" uuid PRIMARY KEY NOT NULL,
	"org_id" uuid NOT NULL,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
	"actor_id" uuid NOT NULL,
	"action" text NOT NULL,
	"object_type" text NOT NULL,
	"object_id" uuid NOT NULL,
	"payload" jsonb NOT NULL,
	CONSTRAINT "event_seq_uq" UNIQUE("seq"),
	CONSTRAINT "event_action_check" CHECK ("event"."action" IN ('item.create', 'item.rename', 'item.move', 'item.delete')),
	CONSTRAINT "event_object_type_check" CHECK ("event"."object_type" = 'item')
);
--> statement-breakpoint
CREATE TABLE "item" (
	"id" uuid PRIMARY KEY NOT NULL,
	"org_id" uuid NOT NULL,
	"lane_id" uuid NOT NULL,
	"phase_id" uuid NOT NULL,
	"title" text NOT NULL,
	"stage" text NOT NULL,
	"position" integer NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "item_stage_check" CHECK ("item"."stage" IN ('next', 'now', 'done')),
	CONSTRAINT "item_position_check" CHECK ("item"."position" >= 0),
	CONSTRAINT "item_version_check" CHECK ("item"."version" >= 1)
);
--> statement-breakpoint
CREATE TABLE "lane" (
	"id" uuid PRIMARY KEY NOT NULL,
	"org_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"actor_id" uuid NOT NULL,
	"parent_lane_id" uuid,
	"last_updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "lane_project_actor_uq" UNIQUE("project_id","actor_id")
);
--> statement-breakpoint
CREATE TABLE "phase" (
	"id" uuid PRIMARY KEY NOT NULL,
	"org_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"name" text NOT NULL,
	"ordinal" integer NOT NULL,
	CONSTRAINT "phase_project_ordinal_uq" UNIQUE("project_id","ordinal"),
	CONSTRAINT "phase_ordinal_check" CHECK ("phase"."ordinal" >= 1)
);
--> statement-breakpoint
CREATE TABLE "project" (
	"id" uuid PRIMARY KEY NOT NULL,
	"org_id" uuid NOT NULL,
	"name" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "project_member" (
	"org_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"actor_id" uuid NOT NULL,
	"role" text NOT NULL,
	CONSTRAINT "project_member_pk" PRIMARY KEY("project_id","actor_id"),
	CONSTRAINT "project_member_role_check" CHECK ("project_member"."role" IN ('member', 'lead'))
);
--> statement-breakpoint
ALTER TABLE "actor" ADD CONSTRAINT "actor_owner_actor_id_actor_id_fk" FOREIGN KEY ("owner_actor_id") REFERENCES "public"."actor"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "actor_token" ADD CONSTRAINT "actor_token_actor_id_actor_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."actor"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event" ADD CONSTRAINT "event_actor_id_actor_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."actor"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "item" ADD CONSTRAINT "item_lane_id_lane_id_fk" FOREIGN KEY ("lane_id") REFERENCES "public"."lane"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "item" ADD CONSTRAINT "item_phase_id_phase_id_fk" FOREIGN KEY ("phase_id") REFERENCES "public"."phase"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lane" ADD CONSTRAINT "lane_project_id_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."project"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lane" ADD CONSTRAINT "lane_actor_id_actor_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."actor"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lane" ADD CONSTRAINT "lane_parent_lane_id_lane_id_fk" FOREIGN KEY ("parent_lane_id") REFERENCES "public"."lane"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "phase" ADD CONSTRAINT "phase_project_id_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."project"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_member" ADD CONSTRAINT "project_member_project_id_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."project"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_member" ADD CONSTRAINT "project_member_actor_id_actor_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."actor"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "actor_org_idx" ON "actor" USING btree ("org_id");--> statement-breakpoint
CREATE INDEX "actor_token_actor_idx" ON "actor_token" USING btree ("actor_id");--> statement-breakpoint
CREATE INDEX "event_object_idx" ON "event" USING btree ("object_type","object_id","seq");--> statement-breakpoint
CREATE INDEX "event_org_seq_idx" ON "event" USING btree ("org_id","seq");--> statement-breakpoint
CREATE INDEX "item_board_idx" ON "item" USING btree ("lane_id","stage","position");--> statement-breakpoint
CREATE INDEX "item_phase_idx" ON "item" USING btree ("phase_id");--> statement-breakpoint
CREATE INDEX "lane_actor_idx" ON "lane" USING btree ("actor_id");--> statement-breakpoint
CREATE INDEX "project_org_idx" ON "project" USING btree ("org_id");--> statement-breakpoint
CREATE INDEX "project_member_actor_idx" ON "project_member" USING btree ("actor_id");