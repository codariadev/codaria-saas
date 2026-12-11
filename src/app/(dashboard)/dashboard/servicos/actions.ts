"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { services } from "@/db/schema";
import { and, eq } from "drizzle-orm";
import { receptionistActionError, requireCurrentTenant } from "@/lib/auth";
import { getTenantDb } from "@/lib/tenant-db";
import { parsePriceToCents } from "@/lib/money";
import { parseCommissionPercent } from "@/lib/finance";

export type ServiceFormState = { error?: string } | null;

function readFields(formData: FormData) {
  return {
    name: String(formData.get("name") ?? "").trim(),
    description: String(formData.get("description") ?? "").trim() || null,
    price: parsePriceToCents(String(formData.get("price") ?? "")),
    duration: Number(String(formData.get("duration") ?? "")),
    active: formData.get("active") === "on",
  };
}

function validate(fields: ReturnType<typeof readFields>): string | null {
  if (fields.name.length < 2) return "Informe o nome do serviço.";
  if (fields.price === null) return "Informe um preço válido, ex.: 49,90.";
  if (!Number.isInteger(fields.duration) || fields.duration <= 0) {
    return "A duração precisa ser maior que zero (em minutos).";
  }
  return null;
}

export async function createServiceAction(
  _prevState: ServiceFormState,
  formData: FormData,
): Promise<ServiceFormState> {
  const blocked = await receptionistActionError("create-service");
  if (blocked) return { error: blocked };
  const tenant = await requireCurrentTenant();
  const tenantDb = getTenantDb(tenant);
  const fields = readFields(formData);

  const error = validate(fields);
  if (error) return { error };

  const commissionPercent = parseCommissionPercent(formData);
  if (commissionPercent === undefined) {
    return {
      error: "Comissão inválida. Use um número inteiro de 0 a 100.",
    };
  }

  await tenantDb.insert(services).values({
    tenantId: tenant.id,
    name: fields.name,
    description: fields.description,
    priceCents: fields.price as number,
    durationMinutes: fields.duration,
    active: fields.active,
    commissionPercent,
  });

  redirect("/dashboard/servicos");
}

export async function updateServiceAction(
  _prevState: ServiceFormState,
  formData: FormData,
): Promise<ServiceFormState> {
  const blocked = await receptionistActionError("update-service");
  if (blocked) return { error: blocked };
  const tenant = await requireCurrentTenant();
  const tenantDb = getTenantDb(tenant);
  const id = String(formData.get("id") ?? "");

  const [existing] = await tenantDb
    .select()
    .from(services)
    .where(and(eq(services.id, id), eq(services.tenantId, tenant.id)));
  if (!existing) return { error: "Serviço não encontrado." };

  const fields = readFields(formData);
  const error = validate(fields);
  if (error) return { error };

  const commissionPercent = parseCommissionPercent(formData);
  if (commissionPercent === undefined) {
    return {
      error: "Comissão inválida. Use um número inteiro de 0 a 100.",
    };
  }

  await tenantDb
    .update(services)
    .set({
      name: fields.name,
      description: fields.description,
      priceCents: fields.price as number,
      durationMinutes: fields.duration,
      active: fields.active,
      commissionPercent,
      updatedAt: new Date(),
    })
    .where(eq(services.id, id));

  redirect("/dashboard/servicos");
}

export async function deleteServiceAction(formData: FormData) {
  if (await receptionistActionError("delete-service")) return;
  const tenant = await requireCurrentTenant();
  const tenantDb = getTenantDb(tenant);
  const id = String(formData.get("id") ?? "");

  await tenantDb
    .delete(services)
    .where(and(eq(services.id, id), eq(services.tenantId, tenant.id)));

  revalidatePath("/dashboard/servicos");
}
