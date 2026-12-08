"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { memberships, tenants } from "@/db/schema";
import { createUser, getUserByEmail } from "@/lib/auth";
import { requireAdmin } from "@/lib/admin";
import { encryptText } from "@/lib/encryption";
import {
  migrateTenantDb,
  provisionDatabase,
  testConnection,
} from "@/lib/neon";

export type AdminClientFormState = {
  error?: string;
  /** Só quando o dono não tinha conta: a senha temporária, mostrada uma vez. */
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

  // O banco do cliente é preparado ANTES de criar o tenant: se
  // provisionar, migrar ou conectar falhar, nada é criado pela metade.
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

  // Dono: usa a conta existente ou cria uma com senha temporária
  // (troca obrigatória no primeiro acesso, como no create-user).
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
    })
    .returning();

  await db.insert(memberships).values({
    userId: owner.id,
    tenantId: tenant.id,
    role: "owner",
  });

  revalidatePath("/admin");
  // Com senha temporária não há redirect: o form mostra a senha
  // uma vez, com link para a lista.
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

  if (!id) return { error: "Cliente não encontrado." };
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
    .set({ name, branchLabel, slug, phone, address, updatedAt: new Date() })
    .where(eq(tenants.id, id));

  revalidatePath("/admin");
  redirect("/admin");
}
