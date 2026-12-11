"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { clients } from "@/db/schema";
import { and, eq } from "drizzle-orm";
import {
  isReceptionistModeActive,
  receptionistActionError,
  requireCurrentTenant,
} from "@/lib/auth";
import { isBillingBlocked } from "@/lib/billing";
import { getTenantDb } from "@/lib/tenant-db";

export type ClientFormState = { error?: string } | null;

function readFields(formData: FormData) {
  return {
    name: String(formData.get("name") ?? "").trim(),
    phone: String(formData.get("phone") ?? "").trim() || null,
    email: String(formData.get("email") ?? "").trim() || null,
    notes: String(formData.get("notes") ?? "").trim() || null,
  };
}

function validate(fields: ReturnType<typeof readFields>): string | null {
  if (fields.name.length < 2) return "Informe o nome do cliente.";
  if (fields.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fields.email)) {
    return "Informe um e-mail válido ou deixe o campo vazio.";
  }
  return null;
}

export async function createClientAction(
  _prevState: ClientFormState,
  formData: FormData,
): Promise<ClientFormState> {
  const blocked = await receptionistActionError("create-client");
  if (blocked) return { error: blocked };
  const tenant = await requireCurrentTenant();
  if (
    (await isReceptionistModeActive()) &&
    (await isBillingBlocked(tenant))
  ) {
    return {
      error:
        "Sistema bloqueado por mensalidade atrasada. Chame o dono do estabelecimento.",
    };
  }
  const tenantDb = getTenantDb(tenant);
  const fields = readFields(formData);

  const error = validate(fields);
  if (error) return { error };

  await tenantDb.insert(clients).values({
    tenantId: tenant.id,
    name: fields.name,
    phone: fields.phone,
    email: fields.email,
    notes: fields.notes,
  });

  redirect("/dashboard/clientes");
}

export async function updateClientAction(
  _prevState: ClientFormState,
  formData: FormData,
): Promise<ClientFormState> {
  const blocked = await receptionistActionError("update-client");
  if (blocked) return { error: blocked };
  const tenant = await requireCurrentTenant();
  if (
    (await isReceptionistModeActive()) &&
    (await isBillingBlocked(tenant))
  ) {
    return {
      error:
        "Sistema bloqueado por mensalidade atrasada. Chame o dono do estabelecimento.",
    };
  }
  const tenantDb = getTenantDb(tenant);
  const id = String(formData.get("id") ?? "");

  const [existing] = await tenantDb
    .select()
    .from(clients)
    .where(and(eq(clients.id, id), eq(clients.tenantId, tenant.id)));
  if (!existing) return { error: "Cliente não encontrado." };

  const fields = readFields(formData);
  const error = validate(fields);
  if (error) return { error };

  await tenantDb
    .update(clients)
    .set({
      name: fields.name,
      phone: fields.phone,
      email: fields.email,
      notes: fields.notes,
      updatedAt: new Date(),
    })
    .where(eq(clients.id, id));

  redirect("/dashboard/clientes");
}

export async function deleteClientAction(formData: FormData) {
  if (await receptionistActionError("delete-client")) return;
  const tenant = await requireCurrentTenant();
  const tenantDb = getTenantDb(tenant);
  const id = String(formData.get("id") ?? "");

  await tenantDb
    .delete(clients)
    .where(and(eq(clients.id, id), eq(clients.tenantId, tenant.id)));

  revalidatePath("/dashboard/clientes");
}
