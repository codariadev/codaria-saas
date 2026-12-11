"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { products } from "@/db/schema";
import { and, eq } from "drizzle-orm";
import { receptionistActionError, requireCurrentTenant } from "@/lib/auth";
import { getTenantDb } from "@/lib/tenant-db";
import { parsePriceToCents } from "@/lib/money";
import { parseQuantity } from "@/lib/stock";

export type ProductFormState = { error?: string } | null;

function readFields(formData: FormData) {
  return {
    name: String(formData.get("name") ?? "").trim(),
    quantity: parseQuantity(String(formData.get("quantity") ?? "")),
    costCents: parsePriceToCents(String(formData.get("cost") ?? "")),
    priceCents: parsePriceToCents(String(formData.get("price") ?? "")),
    minQuantity: parseQuantity(String(formData.get("minQuantity") ?? "")),
  };
}

function validate(fields: ReturnType<typeof readFields>): string | null {
  if (fields.name.length < 2) return "Informe o nome do produto.";
  if (fields.quantity === null) {
    return "Informe uma quantidade válida (número inteiro maior ou igual a zero).";
  }
  if (fields.costCents === null) {
    return "Informe um preço de custo válido, ex.: 12,90.";
  }
  if (fields.priceCents === null) {
    return "Informe um preço de venda válido, ex.: 29,90.";
  }
  if (fields.minQuantity === null) {
    return "Informe um estoque mínimo válido (número inteiro maior ou igual a zero).";
  }
  return null;
}

export async function createProductAction(
  _prevState: ProductFormState,
  formData: FormData,
): Promise<ProductFormState> {
  const blocked = await receptionistActionError("create-product");
  if (blocked) return { error: blocked };
  const tenant = await requireCurrentTenant();
  if (!tenant.pdvEnabled) {
    return {
      error: "O módulo Produtos e PDV não está incluído no plano deste estabelecimento.",
    };
  }
  const tenantDb = getTenantDb(tenant);
  const fields = readFields(formData);

  const error = validate(fields);
  if (error) return { error };

  await tenantDb.insert(products).values({
    tenantId: tenant.id,
    name: fields.name,
    quantity: fields.quantity as number,
    costCents: fields.costCents as number,
    priceCents: fields.priceCents as number,
    minQuantity: fields.minQuantity as number,
  });

  redirect("/dashboard/produtos");
}

export async function updateProductAction(
  _prevState: ProductFormState,
  formData: FormData,
): Promise<ProductFormState> {
  const blocked = await receptionistActionError("update-product");
  if (blocked) return { error: blocked };
  const tenant = await requireCurrentTenant();
  if (!tenant.pdvEnabled) {
    return {
      error: "O módulo Produtos e PDV não está incluído no plano deste estabelecimento.",
    };
  }
  const tenantDb = getTenantDb(tenant);
  const id = String(formData.get("id") ?? "");

  const [existing] = await tenantDb
    .select()
    .from(products)
    .where(and(eq(products.id, id), eq(products.tenantId, tenant.id)));
  if (!existing) return { error: "Produto não encontrado." };

  const fields = readFields(formData);
  const error = validate(fields);
  if (error) return { error };

  await tenantDb
    .update(products)
    .set({
      name: fields.name,
      quantity: fields.quantity as number,
      costCents: fields.costCents as number,
      priceCents: fields.priceCents as number,
      minQuantity: fields.minQuantity as number,
      updatedAt: new Date(),
    })
    .where(eq(products.id, id));

  redirect("/dashboard/produtos");
}

export async function deleteProductAction(formData: FormData) {
  if (await receptionistActionError("delete-product")) return;
  const tenant = await requireCurrentTenant();
  if (!tenant.pdvEnabled) return;
  const tenantDb = getTenantDb(tenant);
  const id = String(formData.get("id") ?? "");

  await tenantDb
    .delete(products)
    .where(and(eq(products.id, id), eq(products.tenantId, tenant.id)));

  revalidatePath("/dashboard/produtos");
}
