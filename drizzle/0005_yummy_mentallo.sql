ALTER TABLE "professional_tenants" DROP CONSTRAINT "professional_tenants_professional_id_tenants_id_fk";
--> statement-breakpoint
ALTER TABLE "professional_tenants" ADD COLUMN "tenant_id" uuid NOT NULL;--> statement-breakpoint
ALTER TABLE "professional_tenants" ADD CONSTRAINT "professional_tenants_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "professional_tenants_unique" ON "professional_tenants" USING btree ("professional_id","tenant_id");--> statement-breakpoint
CREATE INDEX "professional_tenants_professional_id_idx" ON "professional_tenants" USING btree ("professional_id");--> statement-breakpoint
CREATE INDEX "professional_tenants_tenant_id_idx" ON "professional_tenants" USING btree ("tenant_id");