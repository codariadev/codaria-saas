CREATE TABLE "professional_tenants" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"professional_id" uuid NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "tenants" ADD COLUMN "branch_label" text DEFAULT 'Matriz' NOT NULL;--> statement-breakpoint
ALTER TABLE "professional_tenants" ADD CONSTRAINT "professional_tenants_professional_id_professionals_id_fk" FOREIGN KEY ("professional_id") REFERENCES "public"."professionals"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "professional_tenants" ADD CONSTRAINT "professional_tenants_professional_id_tenants_id_fk" FOREIGN KEY ("professional_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;