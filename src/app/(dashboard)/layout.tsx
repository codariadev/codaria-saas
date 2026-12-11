import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { LogOut } from "lucide-react";
import {
  destroySession,
  getCurrentTenant,
  getCurrentUser,
  getUserTenants,
} from "@/lib/auth";
import { isBillingBlocked } from "@/lib/billing";
import { Button } from "@/components/ui/button";
import DashboardShell from "@/components/dashboard-shell";
import BillingAlert from "./billing-alert";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();

  if (!user) {
    redirect("/api/auth/limpar-sessao");
  }

  if (user.mustChangePassword) {
    redirect("/change-password");
  }

  if (user.isAdmin) {
    redirect("/admin");
  }
  
  const userTenants = await getUserTenants(user.id);
  
  if (userTenants.length === 0) {
    redirect("/onboarding");
  }

  const tenant = await getCurrentTenant();

  const pathname = (await headers()).get("x-pathname") ?? "";
  if (
    tenant &&
    pathname !== "" &&
    pathname !== "/dashboard/cobranca" &&
    !pathname.startsWith("/dashboard/cobranca/") &&
    (await isBillingBlocked(tenant))
  ) {
    redirect("/dashboard/cobranca");
  }

  async function logout() {
    "use server";
    await destroySession();
    redirect("/login");
  }

  const logoutButton = (
    <form action={logout}>
      <Button type="submit" variant="ghost" size="sm">
        <LogOut className="size-4" />
        <span className="hidden sm:inline">Sair</span>
      </Button>
    </form>
  );

  return (
    <DashboardShell
      userName={user.name}
      userEmail={user.email}
      tenantName={
        tenant ? `${tenant.name} - ${tenant.branchLabel}` : null
      }
      tenants={userTenants.map((t) => ({
        id: t.tenant.id,
        name: t.tenant.name,
        branchLabel: t.tenant.branchLabel,
        role: t.role,
      }))}

      currentTenantId={tenant?.id ?? userTenants[0].tenant.id}
      financeEnabled={tenant?.financeEnabled ?? false}
      pdvEnabled={tenant?.pdvEnabled ?? false}
      schedulingEnabled={tenant?.schedulingEnabled ?? false}
      plan={tenant?.plan ?? "essencial"}
      logoutButton={logoutButton}
    >
      {tenant ? <BillingAlert tenant={tenant} /> : null}
      {children}
    </DashboardShell>
  );
}
