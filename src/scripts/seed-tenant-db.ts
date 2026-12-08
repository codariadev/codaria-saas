import { eq } from "drizzle-orm";
import { db } from "@/db";
import { tenants } from "@/db/schema";
import { getTenantDb } from "@/lib/tenant-db";

// Cria a linha do tenant dentro do banco do cliente dedicado.
// As tabelas de negócio têm chave estrangeira para tenants(id), então
// sem essa linha nenhum profissional, serviço ou cliente pode ser
// criado no banco do cliente. Uso único, para clientes dedicados
// criados antes da correção no admin:
//   pnpm tsx --env-file=.env.local src/scripts/seed-tenant-db.ts <tenant-id>

async function main() {
  const tenantId = process.argv[2];
  if (!tenantId) {
    console.error("Uso: pnpm seed-tenant-db <tenant-id>");
    process.exit(1);
  }

  const [tenant] = await db
    .select()
    .from(tenants)
    .where(eq(tenants.id, tenantId));

  if (!tenant) {
    console.error("Tenant não encontrado:", tenantId);
    process.exit(1);
  }

  if (tenant.dbMode !== "dedicated" || !tenant.dbUrlEncrypted) {
    console.log("Tenant é compartilhado, nada a fazer.");
    process.exit(0);
  }

  const tenantDb = getTenantDb(tenant);
  await tenantDb
    .insert(tenants)
    .values({
      id: tenant.id,
      name: tenant.name,
      branchLabel: tenant.branchLabel,
      slug: tenant.slug,
      phone: tenant.phone,
      address: tenant.address,
      dbMode: "dedicated",
    })
    .onConflictDoNothing();

  console.log(
    "Linha do tenant criada no banco do cliente:",
    tenant.id,
    tenant.name,
    "-",
    tenant.branchLabel,
  );
  process.exit(0);
}

main();
