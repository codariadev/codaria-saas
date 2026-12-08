ALTER TABLE "tenants" ADD COLUMN "db_mode" text DEFAULT 'shared' NOT NULL;--> statement-breakpoint
ALTER TABLE "tenants" ADD COLUMN "db_url_encrypted" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "is_admin" boolean DEFAULT false NOT NULL;