"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { professionals } from "@/db/schema";
import { and, eq } from "drizzle-orm";
import { requireCurrentTenant } from "@/lib/auth";

export type ProfessionalFormState = { error?: string } | null;

function readFields(formData: FormData) {
  return {
    name: String(formData.get("name") ?? "").trim(),
    phone: String(formData.get("phone") ?? "").trim() || null,
    active: formData.get("active") === "on",
  };
}

export async function createProfessionalAction(
  _prevState: ProfessionalFormState,
  formData: FormData,
): Promise<ProfessionalFormState> {
  const tenant = await requireCurrentTenant();
  const fields = readFields(formData);

  if (fields.name.length < 2) {
    return { error: "Informe o nome do profissional." };
  }

  await db.insert(professionals).values({
    tenantId: tenant.id,
    name: fields.name,
    phone: fields.phone,
    active: fields.active,
  });

  redirect("/dashboard/profissionais");
}

export async function updateProfessionalAction(
  _prevState: ProfessionalFormState,
  formData: FormData,
): Promise<ProfessionalFormState> {
  const tenant = await requireCurrentTenant();
  const id = String(formData.get("id") ?? "");

  // Confere que o profissional existe E pertence a este estabelecimento.
  const [existing] = await db
    .select()
    .from(professionals)
    .where(
      and(
        eq(professionals.id, id),
        eq(professionals.tenantId, tenant.id),
      ),
    );
  if (!existing) return { error: "Profissional não encontrado." };

  const fields = readFields(formData);
  if (fields.name.length < 2) {
    return { error: "Informe o nome do profissional." };
  }

  await db
    .update(professionals)
    .set({
      name: fields.name,
      phone: fields.phone,
      active: fields.active,
      updatedAt: new Date(),
    })
    .where(eq(professionals.id, id));

  redirect("/dashboard/profissionais");
}

export async function deleteProfessionalAction(formData: FormData) {
  const tenant = await requireCurrentTenant();
  const id = String(formData.get("id") ?? "");

  await db
    .delete(professionals)
    .where(
      and(eq(professionals.id, id), eq(professionals.tenantId, tenant.id)),
    );

  revalidatePath("/dashboard/profissionais");
}
