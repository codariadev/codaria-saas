"use server";

import { redirect } from "next/navigation";
import {
  createSession,
  getCurrentUser,
} from "@/lib/auth";
import { createTenantWithOwner } from "@/lib/tenants";
import { isValidSlug } from "@/lib/slug";

export type CreateTenantState = { error?: string } | null;

/**
 * Cria um estabelecimento (filial) e vincula quem criou como "owner".
 * Serve tanto para o primeiro acesso (usuário sem nenhum vínculo) quanto
 * para criar uma filial nova depois. Em caso de erro, devolve a mensagem
 * para o formulário; em caso de sucesso, entra no novo estabelecimento e
 * vai para o dashboard.
 */
export async function createTenantAction(
  _prevState: CreateTenantState,
  formData: FormData,
): Promise<CreateTenantState> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const name = String(formData.get("name") ?? "").trim();
  const slug = String(formData.get("slug") ?? "").trim().toLowerCase();
  const phone = String(formData.get("phone") ?? "").trim() || null;
  const address = String(formData.get("address") ?? "").trim() || null;

  if (name.length < 2) {
    return { error: "Informe o nome do estabelecimento." };
  }

  if (!isValidSlug(slug)) {
    return {
      error:
        "O endereço (slug) só pode ter letras minúsculas, números e hífens.",
    };
  }

  const tenant = await createTenantWithOwner({
    name,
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
