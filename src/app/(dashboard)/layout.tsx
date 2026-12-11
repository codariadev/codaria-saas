import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { LogOut } from "lucide-react";
import {
  destroySession,
  getCurrentTenant,
  getCurrentUser,
  getUserTenants,
  isReceptionistModeActive,
} from "@/lib/auth";
import {
  isReceptionistRouteAllowed,
  receptionistHomePath,
} from "@/lib/receptionist";
import { isBillingBlocked } from "@/lib/billing";
import { Button } from "@/components/ui/button";
import DashboardShell from "@/components/dashboard-shell";
import BillingAlert from "./billing-alert";
import ReceptionistModeButton from "./receptionist-mode";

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
  const receptionistMode = tenant
    ? await isReceptionistModeActive()
    : false;
  const currentRole =
    userTenants.find((t) => t.tenant.id === tenant?.id)?.role ?? null;
  const canUseReceptionistMode =
    currentRole === "owner" &&
    Boolean(tenant?.schedulingEnabled || tenant?.financeEnabled);

  const pathname = (await headers()).get("x-pathname") ?? "";
  const billingBlocked = tenant ? await isBillingBlocked(tenant) : false;
  if (
    receptionistMode &&
    tenant &&
    pathname !== "" &&
    !isReceptionistRouteAllowed(pathname)
  ) {
    redirect(receptionistHomePath(tenant));
  }
  if (
    !receptionistMode &&
    tenant &&
    pathname !== "" &&
    pathname !== "/dashboard/cobranca" &&
    !pathname.startsWith("/dashboard/cobranca/") &&
    billingBlocked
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
      receptionistMode={receptionistMode}
      receptionistModeButton={
        canUseReceptionistMode ? (
          <ReceptionistModeButton active={receptionistMode} />
        ) : null
      }
      logoutButton={logoutButton}
    >
      {tenant && !receptionistMode ? <BillingAlert tenant={tenant} /> : null}
      {receptionistMode && billingBlocked ? (
        <div className="rounded-2xl border border-red-400/30 bg-red-400/10 px-5 py-8 text-center">
          <p className="font-semibold text-red-200">
            Sistema bloqueado por mensalidade atrasada
          </p>
          <p className="mx-auto mt-2 max-w-md text-sm text-red-100/80">
            Chame o dono do estabelecimento. Ele precisa sair do modo
            recepcionista com a senha dele e regularizar a cobrança.
          </p>
        </div>
      ) : (
        children
      )}
    </DashboardShell>
  );
}
