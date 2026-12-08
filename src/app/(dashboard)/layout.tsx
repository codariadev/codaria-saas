import { redirect } from "next/navigation";
import { LogOut } from "lucide-react";
import { destroySession, getCurrentTenant, getCurrentUser } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import DashboardShell from "@/components/dashboard-shell";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();

  if (!user) {
    redirect("/login");
  }

  if (user.mustChangePassword) {
    redirect("/change-password");
  }

  const tenant = await getCurrentTenant();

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
      tenantName={tenant?.name ?? null}
      logoutButton={logoutButton}
    >
      {children}
    </DashboardShell>
  );
}
