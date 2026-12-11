"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  CalendarDays,
  ClipboardList,
  CreditCard,
  LayoutDashboard,
  Menu,
  Package,
  Puzzle,
  Scissors,
  Settings,
  ShoppingCart,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { APP_VERSION } from "@/lib/version";
import { switchTenantAction } from "@/app/(dashboard)/actions";
import { canAccessReports, canCreateBranch } from "@/lib/plans";

type NavItem = {
  label: string;
  href?: string;
  icon: React.ComponentType<{ className?: string }>;
  soon?: boolean;
  requiresFinance?: boolean;
  requiresPdv?: boolean;
  requiresScheduling?: boolean;
  requiresOwner?: boolean;
  requiresReports?: boolean;
};

const NAV_ITEMS: NavItem[] = [
  {
    label: "PDV",
    href: "/dashboard/pdv",
    icon: ShoppingCart,
    requiresPdv: true,
  },
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  {
    label: "Agendamentos",
    href: "/dashboard/agendamentos",
    icon: CalendarDays,
    requiresScheduling: true,
  },
  { label: "Clientes", href: "/dashboard/clientes", icon: Users },
  { label: "Profissionais", href: "/dashboard/profissionais", icon: Scissors },
  { label: "Serviços", href: "/dashboard/servicos", icon: ClipboardList },
  { label: "Produtos", href: "/dashboard/produtos", icon: Package, requiresPdv: true },
  {
    label: "Financeiro",
    href: "/dashboard/financeiro",
    icon: Wallet,
    requiresFinance: true,
  },
  {
    label: "Relatórios",
    href: "/dashboard/relatorios",
    icon: BarChart3,
    requiresFinance: true,
    requiresReports: true,
  },
  {
    label: "Cobrança",
    href: "/dashboard/cobranca",
    icon: CreditCard,
    requiresOwner: true,
  },
  { label: "Configurações", href: "/dashboard/configuracoes", icon: Settings },
];

function SidebarContent({
  tenantName,
  tenants,
  currentTenantId,
  financeEnabled,
  pdvEnabled,
  schedulingEnabled,
  plan,
  isOwner,
  receptionistMode,
  onNavigate,
}: {
  tenantName: string | null;
  tenants: { id: string; name: string; branchLabel: string; role: string }[];
  currentTenantId: string;
  financeEnabled: boolean;
  pdvEnabled: boolean;
  schedulingEnabled: boolean;
  plan: string;
  isOwner: boolean;
  receptionistMode: boolean;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();

  return (
    <div className="flex h-full flex-col bg-surface text-surface-foreground">
      <div className="border-b border-white/10 px-5 py-4">
        <p className="text-base font-semibold leading-tight">Codaria SaaS</p>
        <p className="mt-0.5 truncate text-xs text-gray-400">
          {tenantName ?? "Sem estabelecimento vinculado"}
        </p>
      </div>

      {receptionistMode ? (
        <div className="border-b border-white/10 px-5 py-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-amber-300">
            Modo recepcionista ativo
          </p>
          <p className="mt-1 text-xs text-gray-400">
            Acesso limitado à agenda e ao caixa do dia.
          </p>
        </div>
      ) : (
      <div className="border-b border-white/10 px-3 py-3">
        <label
          htmlFor="tenant-switcher"
          className="mb-1.5 block px-2 text-[11px] font-semibold uppercase tracking-wide text-gray-400"
        >
          Estabelecimento
        </label>
        <select
          id="tenant-switcher"
          value={currentTenantId}
          onChange={(e) => switchTenantAction(e.target.value)}
          className="w-full rounded-xl border border-white/20 bg-white/5 px-2.5 py-2 text-sm font-medium text-white outline-none focus-visible:ring-2 focus-visible:ring-brand"
        >
          {tenants.map((tenant) => (
            <option key={tenant.id} value={tenant.id}>
              {tenant.name} — {tenant.branchLabel}
              {tenant.role === "owner" ? " (dono)" : ""}
            </option>
          ))}
        </select>
        {canCreateBranch(plan) && (
          <Link
            href="/onboarding"
            onClick={onNavigate}
            className="mt-2 block rounded-lg px-2 py-1.5 text-xs font-medium text-gray-400 hover:bg-white/5 hover:text-white"
          >
            + Nova filial
          </Link>
        )}
      </div>
      )}

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {NAV_ITEMS.map((item) => {
          if (
            receptionistMode &&
            item.href !== "/dashboard/agendamentos" &&
            item.href !== "/dashboard/financeiro" &&
            item.href !== "/dashboard/clientes" &&
            item.href !== "/dashboard/pdv"
          ) {
            return null;
          }
          if (item.requiresFinance && !financeEnabled) return null;
          if (item.requiresPdv && !pdvEnabled) return null;
          if (item.requiresScheduling && !schedulingEnabled) return null;
          if (item.requiresOwner && !isOwner) return null;
          if (item.requiresReports && !canAccessReports(plan)) return null;

          const Icon = item.icon;
          const isModule =
            item.requiresFinance ||
            item.requiresPdv ||
            item.requiresScheduling ||
            item.requiresReports;
          const isActive = item.href === pathname;
          const linkClass = cn(
            "flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors",
            isActive
              ? "bg-white/10 text-white"
              : "text-gray-400 hover:bg-white/5 hover:text-white",
          );

          if (item.soon || !item.href) {
            return (
              <span
                key={item.label}
                title="Módulo em construção"
                className={cn(linkClass, "cursor-not-allowed opacity-60")}
              >
                <Icon className="size-4 shrink-0" />
                {item.label}
                {isModule && (
                  <Puzzle className="size-3.5 shrink-0 text-gray-500" />
                )}
                <span className="ml-auto rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-gray-400">
                  Em breve
                </span>
              </span>
            );
          }

          return (
            <Link
              key={item.label}
              href={item.href}
              onClick={onNavigate}
              className={linkClass}
            >
              <Icon className="size-4 shrink-0" />
              {item.label}
              {isModule && (
                <Puzzle className="ml-auto size-3.5 shrink-0 text-gray-500" />
              )}
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-white/10 px-5 py-3">
        <p className="text-xs text-gray-500">Codaria SaaS v{APP_VERSION}</p>
      </div>
    </div>
  );
}

export default function DashboardShell({
  userName,
  userEmail,
  tenantName,
  tenants,
  currentTenantId,
  financeEnabled,
  pdvEnabled,
  schedulingEnabled,
  plan,
  receptionistMode,
  receptionistModeButton,
  logoutButton,
  children,
}: {
  userName: string | null;
  userEmail: string;
  tenantName: string | null;
  tenants: { id: string; name: string; branchLabel: string; role: string }[];
  currentTenantId: string;
  financeEnabled: boolean;
  pdvEnabled: boolean;
  schedulingEnabled: boolean;
  plan: string;
  receptionistMode: boolean;
  receptionistModeButton: React.ReactNode;
  logoutButton: React.ReactNode;
  children: React.ReactNode;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const initials = receptionistMode
    ? "R"
    : (userName ?? userEmail).slice(0, 2).toUpperCase();
  const isOwner =
    tenants.find((tenant) => tenant.id === currentTenantId)?.role ===
    "owner";

  return (
    <div className="min-h-screen">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 border-r border-white/10 bg-surface md:block">
        <SidebarContent
          tenantName={tenantName}
          tenants={tenants}
          currentTenantId={currentTenantId}
          financeEnabled={financeEnabled}
          pdvEnabled={pdvEnabled}
          schedulingEnabled={schedulingEnabled}
          plan={plan}
          isOwner={isOwner}
          receptionistMode={receptionistMode}
        />
      </aside>

      {menuOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div
            className="absolute inset-0 bg-black/50"
            onClick={() => setMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="absolute inset-y-0 left-0 w-64 bg-surface shadow-xl">
            <button
              type="button"
              onClick={() => setMenuOpen(false)}
              aria-label="Fechar menu"
              className="absolute right-3 top-3 rounded-md p-1.5 text-gray-400 hover:bg-white/5"
            >
              <X className="size-5" />
            </button>
            <SidebarContent
              tenantName={tenantName}
              tenants={tenants}
              currentTenantId={currentTenantId}
              financeEnabled={financeEnabled}
              pdvEnabled={pdvEnabled}
              schedulingEnabled={schedulingEnabled}
              plan={plan}
              isOwner={isOwner}
              receptionistMode={receptionistMode}
              onNavigate={() => setMenuOpen(false)}
            />
          </aside>
        </div>
      )}

      <div className="md:pl-64">
        <header className="sticky top-0 z-30 flex items-center gap-3 border-b bg-background/95 px-4 py-3 backdrop-blur sm:px-6">
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-label="Abrir menu"
            className="rounded-md p-1.5 text-muted-foreground hover:bg-accent md:hidden"
          >
            <Menu className="size-5" />
          </button>

          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">
              {tenantName ?? "Codaria SaaS"}
            </p>
            <p className="truncate text-xs text-muted-foreground">
              {receptionistMode
                ? "Modo recepcionista ativo"
                : (userName ?? userEmail)}
            </p>
          </div>

          <span className="hidden size-8 shrink-0 items-center justify-center rounded-full bg-brand text-xs font-semibold text-brand-foreground sm:flex">
            {initials}
          </span>
          {receptionistModeButton}
          {logoutButton}
        </header>

        <main className="mx-auto w-full max-w-5xl p-4 sm:p-6">{children}</main>
      </div>
    </div>
  );
}
