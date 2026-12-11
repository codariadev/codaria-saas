"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { tenants } from "@/db/schema";
import {
  getCurrentTenantRole,
  receptionistActionError,
  requireCurrentTenant,
} from "@/lib/auth";

export type EstablishmentFormState = { error?: string } | null;

export async function updateEstablishmentAction(
  _prevState: EstablishmentFormState,
  formData: FormData,
): Promise<EstablishmentFormState> {
  const blocked = await receptionistActionError("update-establishment");
  if (blocked) return { error: blocked };
  const tenant = await requireCurrentTenant();
  const role = await getCurrentTenantRole();
  if (role !== "owner") {
    return { error: "Só o dono pode alterar os dados do estabelecimento." };
  }

  const name = String(formData.get("name") ?? "").trim();
  const phone = String(formData.get("phone") ?? "").trim() || null;
  const address = String(formData.get("address") ?? "").trim() || null;

  if (name.length < 2) {
    return { error: "Informe o nome do estabelecimento." };
  }

  await db
    .update(tenants)
    .set({ name, phone, address, updatedAt: new Date() })
    .where(eq(tenants.id, tenant.id));

  revalidatePath("/dashboard/configuracoes");
  revalidatePath("/dashboard");
  return null;
}
