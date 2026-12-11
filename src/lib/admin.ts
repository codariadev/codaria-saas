import { redirect } from "next/navigation";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { memberships, tenants, users } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";

export type AdminTenantRow = {
  id: string;
  name: string;
  branchLabel: string;
  slug: string;
  phone: string | null;
  address: string | null;
  dbMode: "shared" | "dedicated";
  financeEnabled: boolean;
  pdvEnabled: boolean;
  schedulingEnabled: boolean;
  plan: "essencial" | "profissional";
  whatsappEnabled: boolean;
  billingMethod: "manual" | "recorrente";
  mercadoPagoPreapprovalId: string | null;
  ownerEmail: string;
  createdAt: Date;
};

export async function listAllTenants(): Promise<AdminTenantRow[]> {
  const rows = await db
    .select({
      id: tenants.id,
      name: tenants.name,
      branchLabel: tenants.branchLabel,
      slug: tenants.slug,
      phone: tenants.phone,
      address: tenants.address,
      dbMode: tenants.dbMode,
      financeEnabled: tenants.financeEnabled,
      pdvEnabled: tenants.pdvEnabled,
      schedulingEnabled: tenants.schedulingEnabled,
      plan: tenants.plan,
      whatsappEnabled: tenants.whatsappEnabled,
      billingMethod: tenants.billingMethod,
      mercadoPagoPreapprovalId: tenants.mercadoPagoPreapprovalId,
      ownerEmail: users.email,
      createdAt: tenants.createdAt,
    })
    .from(tenants)
    .leftJoin(
      memberships,
      and(
        eq(memberships.tenantId, tenants.id),
        eq(memberships.role, "owner"),
      ),
    )
    .leftJoin(users, eq(memberships.userId, users.id))
    .orderBy(asc(tenants.createdAt));

  return rows.map((row) => ({
    ...row,
    dbMode: row.dbMode === "dedicated" ? "dedicated" : "shared",
    plan: row.plan === "profissional" ? "profissional" : "essencial",
    billingMethod:
      row.billingMethod === "recorrente" ? "recorrente" : "manual",
    ownerEmail: row.ownerEmail ?? "Sem dono",
  }));
}

export async function requireAdmin() {
  const user = await getCurrentUser();
  if (!user) redirect("/api/auth/limpar-sessao");
  if (user.mustChangePassword) redirect("/change-password");
  if (!user.isAdmin) redirect("/dashboard");
  return user;
}
