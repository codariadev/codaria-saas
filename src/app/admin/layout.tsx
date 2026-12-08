import { redirect } from "next/navigation";
import { LogOut } from "lucide-react";
import { destroySession } from "@/lib/auth";
import { requireAdmin } from "@/lib/admin";
import { Button } from "@/components/ui/button";

/**
 * Layout da área do admin (o dono do SaaS).
 *
 * Diferente do layout do dashboard, aqui NÃO há contexto de
 * estabelecimento: o admin gerencia todos os clientes, então não
 * chamamos requireCurrentTenant() nem usamos o DashboardShell.
 */
export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireAdmin();

  async function logout() {
    "use server";
    await destroySession();
    redirect("/login");
  }

  return (
    <div className="min-h-screen">
      <header className="border-b border-white/10 bg-surface text-surface-foreground">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-4">
          <div>
            <p className="text-base font-semibold leading-tight">
              Codaria SaaS{" "}
              <span className="ml-1 rounded-full bg-brand/20 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-brand">
                Admin
              </span>
            </p>
            <p className="mt-0.5 truncate text-xs text-gray-400">
              {user.name ?? user.email}
            </p>
          </div>
          <form action={logout}>
            <Button type="submit" variant="ghost" size="sm">
              <LogOut className="size-4" />
              <span className="hidden sm:inline">Sair</span>
            </Button>
          </form>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-8">{children}</main>
    </div>
  );
}
