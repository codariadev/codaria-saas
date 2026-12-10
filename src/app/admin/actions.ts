"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { memberships, tenants } from "@/db/schema";
import { createUser, getUserByEmail } from "@/lib/auth";
import { requireAdmin } from "@/lib/admin";
import { decryptText, encryptText } from "@/lib/encryption";
import { getTenantDb } from "@/lib/tenant-db";
import {
  ensureMigrationsBaseline,
  listMissingTables,
  migrateTenantDb,
  provisionDatabase,
  testConnection,
  type BaselineResult,
} from "@/lib/neon";

export type AdminClientFormState = {
  error?: string;
  tempPassword?: string;
} | null;

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function generateTempPassword(): string {
  return randomBytes(9).toString("base64url");
}

export async function createClientAction(
  _prevState: AdminClientFormState,
  formData: FormData,
): Promise<AdminClientFormState> {
  await requireAdmin();

  const name = String(formData.get("name") ?? "").trim();
  const branchLabel =
    String(formData.get("branchLabel") ?? "").trim() || "Matriz";
  const slug = String(formData.get("slug") ?? "").trim().toLowerCase();
  const ownerEmail = String(formData.get("ownerEmail") ?? "")
    .trim()
    .toLowerCase();
  const phone = String(formData.get("phone") ?? "").trim() || null;
  const address = String(formData.get("address") ?? "").trim() || null;
  const dbMode = String(formData.get("dbMode") ?? "shared");
  const databaseUrl = String(formData.get("databaseUrl") ?? "").trim();
  const financeEnabled = formData.get("financeEnabled") === "on";
  const pdvEnabled = formData.get("pdvEnabled") === "on";

  if (pdvEnabled && !financeEnabled) {
    return {
      error: "O PDV precisa do módulo Financeiro habilitado.",
    };
  }

  if (name.length < 2) {
    return { error: "O nome precisa ter ao menos 2 caracteres." };
  }
  if (!SLUG_RE.test(slug)) {
    return {
      error: "Slug inválido. Use só letras minúsculas, números e hífens.",
    };
  }
  if (!EMAIL_RE.test(ownerEmail)) {
    return { error: "E-mail do dono inválido." };
  }
  if (
    dbMode !== "shared" &&
    dbMode !== "dedicated-new" &&
    dbMode !== "dedicated-existing"
  ) {
    return { error: "Modo do banco inválido." };
  }

  const [slugOwner] = await db
    .select({ id: tenants.id })
    .from(tenants)
    .where(eq(tenants.slug, slug));
  if (slugOwner) {
    return { error: "Já existe um estabelecimento com esse slug." };
  }

  let dbUrlEncrypted: string | null = null;

  if (dbMode === "dedicated-existing") {
    if (!databaseUrl) {
      return { error: "Cole a conexão do banco do cliente." };
    }
    let url: URL;
    try {
      url = new URL(databaseUrl);
    } catch {
      return {
        error: "Conexão inválida. Cole uma URL postgresql:// válida.",
      };
    }
    if (url.protocol !== "postgres:" && url.protocol !== "postgresql:") {
      return {
        error: "Conexão inválida. Precisa começar com postgresql://.",
      };
    }
    if (!(await testConnection(databaseUrl))) {
      return {
        error: "Não consegui conectar nesse banco. Confira a conexão e a senha.",
      };
    }
    try {
      await migrateTenantDb(databaseUrl);
    } catch {
      return {
        error:
          "Conectei, mas não consegui aplicar o schema nesse banco. Confira as permissões do usuário.",
      };
    }
    dbUrlEncrypted = encryptText(databaseUrl);
  }

  if (dbMode === "dedicated-new") {
    try {
      const connectionString = await provisionDatabase(slug);
      await migrateTenantDb(connectionString);
      dbUrlEncrypted = encryptText(connectionString);
    } catch (err) {
      return {
        error:
          err instanceof Error
            ? err.message
            : "Não consegui criar o banco no Neon.",
      };
    }
  }


  let owner = await getUserByEmail(ownerEmail);
  let tempPassword: string | undefined;
  if (!owner) {
    tempPassword = generateTempPassword();
    owner = await createUser(ownerEmail, tempPassword);
  }

  const [tenant] = await db
    .insert(tenants)
    .values({
      name,
      branchLabel,
      slug,
      phone,
      address,
      dbMode: dbMode === "shared" ? "shared" : "dedicated",
      dbUrlEncrypted,
      financeEnabled,
      pdvEnabled,
    })
    .returning();

  if (tenant.dbMode === "dedicated") {
    const tenantDb = getTenantDb(tenant);
    await tenantDb.insert(tenants).values({
      id: tenant.id,
      name: tenant.name,
      branchLabel: tenant.branchLabel,
      slug: tenant.slug,
      phone: tenant.phone,
      address: tenant.address,
      dbMode: "dedicated",
      financeEnabled: tenant.financeEnabled,
      pdvEnabled: tenant.pdvEnabled,
    });
  }

  await db.insert(memberships).values({
    userId: owner.id,
    tenantId: tenant.id,
    role: "owner",
  });

  revalidatePath("/admin");
  if (tempPassword) return { tempPassword };
  redirect("/admin");
}

export async function updateClientAction(
  _prevState: AdminClientFormState,
  formData: FormData,
): Promise<AdminClientFormState> {
  await requireAdmin();

  const id = String(formData.get("id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const branchLabel =
    String(formData.get("branchLabel") ?? "").trim() || "Matriz";
  const slug = String(formData.get("slug") ?? "").trim().toLowerCase();
  const phone = String(formData.get("phone") ?? "").trim() || null;
  const address = String(formData.get("address") ?? "").trim() || null;
  const financeEnabled = formData.get("financeEnabled") === "on";
  const pdvEnabled = formData.get("pdvEnabled") === "on";

  if (!id) return { error: "Cliente não encontrado." };
  if (pdvEnabled && !financeEnabled) {
    return {
      error: "O PDV precisa do módulo Financeiro habilitado.",
    };
  }
  if (name.length < 2) {
    return { error: "O nome precisa ter ao menos 2 caracteres." };
  }
  if (!SLUG_RE.test(slug)) {
    return {
      error: "Slug inválido. Use só letras minúsculas, números e hífens.",
    };
  }

  const [tenant] = await db.select().from(tenants).where(eq(tenants.id, id));
  if (!tenant) return { error: "Cliente não encontrado." };

  const [slugOwner] = await db
    .select({ id: tenants.id })
    .from(tenants)
    .where(eq(tenants.slug, slug));
  if (slugOwner && slugOwner.id !== id) {
    return { error: "Já existe outro estabelecimento com esse slug." };
  }


  await db
    .update(tenants)
    .set({
      name,
      branchLabel,
      slug,
      phone,
      address,
      financeEnabled,
      pdvEnabled,
      updatedAt: new Date(),
    })
    .where(eq(tenants.id, id));

  revalidatePath("/admin");
  redirect("/admin");
}

export async function deleteClientAction(tenantId: string): Promise<void> {
  await requireAdmin();

  const [tenant] = await db
    .select()
    .from(tenants)
    .where(eq(tenants.id, tenantId));
  if (!tenant) redirect("/admin");

  if (tenant.dbMode === "dedicated" && tenant.dbUrlEncrypted) {
    const tenantDb = getTenantDb(tenant);
    await tenantDb.delete(tenants).where(eq(tenants.id, tenantId));
  }

  await db.delete(tenants).where(eq(tenants.id, tenantId));

  revalidatePath("/admin");
  redirect("/admin");
}

export type SyncDbState = { ok: boolean; message: string };

function baselineSummary(baseline: BaselineResult): string {
  if (baseline.status === "already-tracked") {
    return `diário já estava em dia (${baseline.total} migrations registradas)`;
  }
  if (baseline.status === "baselined") {
    return `${baseline.registered} de ${baseline.total} migrations registradas no diário`;
  }
  return `tabelas faltando antes da sincronização: ${baseline.missingTables.join(", ")}`;
}

export async function syncClientDbAction(
  tenantId: string,
): Promise<SyncDbState> {
  await requireAdmin();

  const [tenant] = await db.select().from(tenants).where(eq(tenants.id, tenantId));
  if (!tenant) {
    return { ok: false, message: "Cliente não encontrado." };
  }

  try {
    let databaseUrl: string;
    let label: string;
    if (tenant.dbMode === "dedicated") {
      if (!tenant.dbUrlEncrypted) {
        return { ok: false, message: "Cliente dedicado sem conexão configurada." };
      }
      databaseUrl = decryptText(tenant.dbUrlEncrypted);
      label = "dedicado do cliente";
    } else {
      const controlUrl = process.env.DATABASE_URL;
      if (!controlUrl) {
        return { ok: false, message: "DATABASE_URL não configurada no servidor." };
      }
      databaseUrl = controlUrl;
      label = "compartilhado (controle)";
    }
    const baseline = await ensureMigrationsBaseline(databaseUrl);
    await migrateTenantDb(databaseUrl);
    const stillMissing = await listMissingTables(databaseUrl);
    if (stillMissing.length > 0) {
      return {
        ok: false,
        message: `O migrator rodou, mas estas tabelas continuam faltando no banco ${label}: ${stillMissing.join(", ")}. Rode pnpm db:push e clique de novo. (baseline: ${baselineSummary(baseline)})`,
      };
    }
    return {
      ok: true,
      message: `Banco ${label} atualizado com as migrations mais recentes. (baseline: ${baselineSummary(baseline)})`,
    };
  } catch (err) {
    return {
      ok: false,
      message:
        err instanceof Error ? err.message : "Falha ao aplicar as migrations.",
    };
  }
}
