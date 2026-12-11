import Link from "next/link";
import { and, count, eq, gte, lt } from "drizzle-orm";
import {
  CalendarDays,
  ClipboardList,
  Scissors,
  Users,
  Wallet,
} from "lucide-react";
import { db } from "@/db";
import {
  appointments,
  clients,
  memberships,
  services,
} from "@/db/schema";
import {
  countTeamMembers,
  listVisibleProfessionals,
} from "@/lib/professionals";
import { getTenantDb } from "@/lib/tenant-db";
import { getCurrentTenant, getCurrentUser } from "@/lib/auth";
import { formatCents } from "@/lib/money";
import { getMonthlySummary, listTransactions } from "@/lib/finance";
import { financeScope } from "@/lib/plans";
import {
  currentMonthBrt,
  formatBrDate,
  todayRangeBrt,
} from "@/lib/timezone";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default async function DashboardPage() {
  const user = await getCurrentUser();
  const tenant = await getCurrentTenant();

  let teamCount: number | null = null;
  let servicesCount = 0;
  let professionalsCount = 0;
  let clientsCount = 0;
  let todayAppointments = 0;
  let monthBalanceCents: number | null = null;
  let dayBalanceCents: number | null = null;

  if (tenant) {
    const [team] = await db
      .select({ value: count() })
      .from(memberships)
      .where(eq(memberships.tenantId, tenant.id));
    const usersCount = team?.value ?? 0;

    const tenantDb = getTenantDb(tenant);

    const [svc] = await tenantDb
      .select({ value: count() })
      .from(services)
      .where(eq(services.tenantId, tenant.id));
    servicesCount = svc?.value ?? 0;

    const visibleProfessionals = await listVisibleProfessionals(tenant);
    professionalsCount = visibleProfessionals.length;
    teamCount = countTeamMembers(usersCount, visibleProfessionals);

    const [cli] = await tenantDb
      .select({ value: count() })
      .from(clients)
      .where(eq(clients.tenantId, tenant.id));
    clientsCount = cli?.value ?? 0;

    const { from: today, to: tomorrow } = todayRangeBrt();
    const [apt] = await tenantDb
      .select({ value: count() })
      .from(appointments)
      .where(
        and(
          eq(appointments.tenantId, tenant.id),
          eq(appointments.status, "scheduled"),
          gte(appointments.startsAt, today),
          lt(appointments.startsAt, tomorrow),
        ),
      );
    todayAppointments = apt?.value ?? 0;
  }

  if (tenant?.financeEnabled) {
    if (financeScope(tenant.plan) === "daily") {
      const { from, to } = todayRangeBrt();
      const rows = await listTransactions(tenant, from, to);
      dayBalanceCents = rows.reduce(
        (sum, row) =>
          sum + (row.type === "income" ? row.amountCents : -row.amountCents),
        0,
      );
    } else {
      const { year, month } = currentMonthBrt();
      const summary = await getMonthlySummary(tenant, year, month);
      monthBalanceCents = summary.balanceCents;
    }
  }

  const memberSince = user?.createdAt
    ? formatBrDate(user.createdAt)
    : "—";

  const modules = [
    {
      title: "Agendamentos de hoje",
      description: tenant?.schedulingEnabled
        ? todayAppointments === 0
          ? "Nenhum agendamento para hoje."
          : `${todayAppointments} ${todayAppointments === 1 ? "agendamento" : "agendamentos"} para hoje.`
        : "Módulo não incluído no plano deste estabelecimento.",
      icon: CalendarDays,
      href: tenant?.schedulingEnabled
        ? "/dashboard/agendamentos"
        : undefined,
      soon: false,
      count: todayAppointments,
    },
    {
      title: "Clientes",
      description:
        clientsCount === 0
          ? "Nenhum cliente cadastrado — cadastre o primeiro."
          : `${clientsCount} ${clientsCount === 1 ? "cliente" : "clientes"} cadastrados.`,
      icon: Users,
      href: "/dashboard/clientes",
      soon: false,
      count: clientsCount,
    },
    {
      title: "Profissionais",
      description:
        professionalsCount === 0
          ? "Nenhum profissional cadastrado — cadastre o primeiro."
          : `${professionalsCount} ${professionalsCount === 1 ? "profissional" : "profissionais"} cadastrados.`,
      icon: Scissors,
      href: "/dashboard/profissionais",
      soon: false,
      count: professionalsCount,
    },
    {
      title: "Serviços",
      description:
        servicesCount === 0
          ? "Nenhum serviço cadastrado — cadastre o primeiro."
          : `${servicesCount} ${servicesCount === 1 ? "serviço" : "serviços"} cadastrados.`,
      icon: ClipboardList,
      href: "/dashboard/servicos",
      soon: false,
      count: servicesCount,
    },
    {
      title: "Financeiro",
      description:
        tenant?.financeEnabled && dayBalanceCents !== null
          ? `Saldo do dia: ${formatCents(dayBalanceCents)}.`
          : tenant?.financeEnabled && monthBalanceCents !== null
            ? `Saldo do mês: ${formatCents(monthBalanceCents)}.`
            : "Módulo não incluído no plano deste estabelecimento.",
      icon: Wallet,
      href: tenant?.financeEnabled ? "/dashboard/financeiro" : undefined,
      soon: false,
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-semibold">
          Olá, {user?.name ?? tenant?.name ?? "bem-vindo"}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {tenant
            ? `Você está no estabelecimento ${tenant.name} - ${tenant.branchLabel}.`
            : "Você ainda não está vinculado a nenhum estabelecimento."}
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="border-0 bg-surface text-surface-foreground shadow-lg shadow-black/20">
          <CardHeader>
            <CardTitle className="text-sm font-medium text-gray-400">
              Estabelecimento
            </CardTitle>
          </CardHeader>
          <CardContent>
            {tenant ? (
              <div className="grid grid-cols-2 text-center m-0 p-0 ">
                <p className="text-2xl font-semibold">{tenant.name}</p>
                <p className="mt-1 text-sm text-gray-300">
                  {tenant.branchLabel}
                </p>
                <p className="mt-3 text-xs text-gray-400">
                  Criado em {formatBrDate(tenant.createdAt)}
                </p>
              </div>
            ) : (
              <>
                <p className="text-lg font-semibold">Nenhum vínculo</p>
                <p className="mt-1 text-xs text-gray-400">
                  Crie seu primeiro estabelecimento no onboarding.
                </p>
              </>
            )}
          </CardContent>
        </Card>

        <Card className="border-0 bg-surface text-surface-foreground shadow-lg shadow-black/20">
          <CardHeader>
            <CardTitle className="text-sm font-medium text-gray-400">
              Equipe
            </CardTitle>
          </CardHeader>
          <CardContent>
            {teamCount === null ? (
              <>
                <p className="text-lg font-semibold">—</p>
                <p className="mt-1 text-xs text-gray-400">
                  Vincule um estabelecimento para ver a equipe.
                </p>
              </>
            ) : (
              <>
                <p className="text-2xl font-semibold">
                  {teamCount} {teamCount === 1 ? "pessoa" : "pessoas"}
                </p>
                <p className="mt-1 text-xs text-gray-400">
                  Profissionais deste estabelecimento.
                </p>
              </>
            )}
          </CardContent>
        </Card>

        <Card className="border-0 bg-surface text-surface-foreground shadow-lg shadow-black/20">
          <CardHeader>
            <CardTitle className="text-sm font-medium text-gray-400">
              Sua conta
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold">{memberSince}</p>
            <p className="mt-1 text-xs text-gray-400">
              Membro desde esta data.
            </p>
          </CardContent>
        </Card>
      </div>

      <div>
        <h3 className="text-lg font-semibold">Módulos</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          Números reais do estabelecimento atual — nada aqui é inventado.
        </p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
          {modules.map((module, index) => {
            const Icon = module.icon;
            const lastRowHasTwo = modules.length % 3 === 2;
            const isLastRowPair = lastRowHasTwo && index >= modules.length - 2;
            const spanClass = isLastRowPair ? "lg:col-span-3" : "lg:col-span-2";

            const card = (
              <Card className="h-full border-0 bg-surface text-surface-foreground shadow-lg shadow-black/20">
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <Icon className="size-5 text-gray-400" />
                  </div>
                  <CardTitle className="mt-2">{module.title}</CardTitle>
                </CardHeader>
                <CardContent>
                  <CardDescription className="text-gray-400">
                    {module.description}
                  </CardDescription>
                </CardContent>
              </Card>
            );

            if (!module.href) {
              return (
                <div key={module.title} className={spanClass}>
                  {card}
                </div>
              );
            }

            return (
              <Link
                key={module.title}
                href={module.href}
                className={`block ${spanClass}`}
              >
                {card}
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
