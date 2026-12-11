"use server";

import { redirect } from "next/navigation";
import {
  createSession,
  getCurrentUser,
  getUserTenants,
  receptionistActionError,
} from "@/lib/auth";
import { canCreateBranchForExistingPlans } from "@/lib/plans";
import { createTenantWithOwner } from "@/lib/tenants";
import { isValidSlug } from "@/lib/slug";

export type CreateTenantState = { error?: string } | null;

export async function createTenantAction(
  _prevState: CreateTenantState,
  formData: FormData,
): Promise<CreateTenantState> {
  const blocked = await receptionistActionError("create-branch");
  if (blocked) return { error: blocked };
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const ownedTenants = (await getUserTenants(user.id)).filter(
    (t) => t.role === "owner",
  );
  if (
    !canCreateBranchForExistingPlans(
      ownedTenants.map((t) => t.tenant.plan),
    )
  ) {
    return {
      error:
        "O plano Essencial inclui uma filial só. Para abrir outra filial, é preciso subir para o plano Profissional — fale com o Lucas.",
    };
  }

  const name = String(formData.get("name") ?? "").trim();
  const branchLabel = String(formData.get("branchLabel")?? "").trim();
  const slug = String(formData.get("slug") ?? "").trim().toLowerCase();
  const phone = String(formData.get("phone") ?? "").trim() || null;
  const address = String(formData.get("address") ?? "").trim() || null;

  if (name.length < 2) {
    return { error: "Informe o nome do estabelecimento." };
  }

  if (branchLabel.length < 2) {
    return { error: "Informe a identificação da filial (ex.: Matriz)."}
  }

  if (!isValidSlug(slug)) {
    return {
      error:
        "O endereço (slug) só pode ter letras minúsculas, números e hífens.",
    };
  }

  const tenant = await createTenantWithOwner({
    name,
    branchLabel,
    slug,
    phone,
    address,
    ownerId: user.id,
  });

  if (!tenant) {
    return {
      error:
        "Já existe um estabelecimento com esse endereço (slug). Escolha outro.",
    };
  }

  await createSession(user.id, tenant.id);
  redirect("/dashboard");
}
