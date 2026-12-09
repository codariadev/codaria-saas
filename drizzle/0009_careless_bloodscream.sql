ALTER TABLE "tenants" RENAME COLUMN "finance_enable" TO "finance_enabled";--> statement-breakpoint
ALTER TABLE "tenants" RENAME COLUMN "commission_enable" TO "commission_enabled";--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "created_at" timestamp DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "updated_at" timestamp DEFAULT now() NOT NULL;