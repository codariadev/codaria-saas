"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { switchTenant } from "@/lib/auth";

export async function switchTenantAction(tenantId: string) {
  const ok = await switchTenant(tenantId);
  if (!ok) return;
  revalidatePath("/dashboard");
  revalidatePath("/", "layout");
  redirect("/dashboard");
}
