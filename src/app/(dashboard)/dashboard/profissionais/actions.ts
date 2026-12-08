"use server"

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { professionalTenants, professionals } from "@/db/schema";
import { eq } from "drizzle-orm";
import {
  getCurrentUser,
  getUserTenants,
  requireCurrentTenant,
} from "@/lib/auth";
import { getVisibleProfessional } from "@/lib/professionals";

export type ProfessionalFormState = { error?: string } | null;

function readFields(formData: FormData) {
  return {
    name: String(formData.get("name") ?? "").trim(),
    phone: String(formData.get("phone") ?? "").trim() || null,
    active: formData.get("active") === "on",
  };
}

async function readSelectedTenantIds(
  formData: FormData,
): Promise<string[]> {
  const user = await getCurrentUser();
  if (!user) return [];
  const ownedTenantIds = (await getUserTenants(user.id)).map(
    (t) => t.tenant.id,
  );
  const selected = [...new Set(formData.getAll("tenantIds").map(String))];
  return selected.filter((id) => ownedTenantIds.includes(id));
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

  const selectedTenantIds = await readSelectedTenantIds(formData);
  const tenantIds =
    selectedTenantIds.length > 0 ? selectedTenantIds : [tenant.id];

  const [created] = await db
    .insert(professionals)
    .values({
      tenantId: tenant.id,
      name: fields.name,
      phone: fields.phone,
      active: fields.active,
    })
    .returning();

  await db.insert(professionalTenants).values(
    tenantIds.map((tenantId) => ({
      professionalId: created.id,
      tenantId,
    })),
  );

  redirect("/dashboard/profissionais");
}

export async function updateProfessionalAction(
  _prevState: ProfessionalFormState,
  formData: FormData,
): Promise<ProfessionalFormState> {
  const tenant = await requireCurrentTenant();
  const id = String(formData.get("id") ?? "");

  const existing = await getVisibleProfessional(tenant.id, id);
  if (!existing) return { error: "Profissional não encontrado." };

  const fields = readFields(formData);
  if (fields.name.length < 2) {
    return { error: "Informe o nome do profissional." };
  }

  const selectedTenantIds = await readSelectedTenantIds(formData);
  if (selectedTenantIds.length === 0) {
    return {
      error: "Selecione ao menos uma filial onde o profissional atende.",
    };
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

  await db
    .delete(professionalTenants)
    .where(eq(professionalTenants.professionalId, id));
  await db.insert(professionalTenants).values(
    selectedTenantIds.map((tenantId) => ({
      professionalId: id,
      tenantId,
    })),
  );

  redirect("/dashboard/profissionais");
}

export async function deleteProfessionalAction(formData: FormData) {
  const tenant = await requireCurrentTenant();
  const id = String(formData.get("id") ?? "");

  const existing = await getVisibleProfessional(tenant.id, id);
  if (!existing) {
    revalidatePath("/dashboard/profissionais");
    return;
  }

  await db.delete(professionals).where(eq(professionals.id, id));

  revalidatePath("/dashboard/profissionais");
}