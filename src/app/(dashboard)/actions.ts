"use server";

import { redirect } from "next/navigation";
import { switchTenant } from "@/lib/auth";

/**
 * Troca o estabelecimento atual (seletor da sidebar). Só aceita um tenant
 * que seja vínculo do usuário — `switchTenant` confere isso. Depois da
 * troca, volta para o dashboard já no novo estabelecimento.
 */
export async function switchTenantAction(tenantId: string) {
  const ok = await switchTenant(tenantId);
  if (!ok) return;
  redirect("/dashboard");
}
