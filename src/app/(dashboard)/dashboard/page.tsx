import Link from "next/link";
import { and, count, eq, gte, lt } from "drizzle-orm";
import { CalendarDays, ClipboardList, Scissors, Users } from "lucide-react";
import { db } from "@/db";
import {
  appointments,
  clients,
  memberships,
  services,
} from "@/db/schema";
import { countVisibleProfessionals } from "@/lib/professionals";
import { getCurrentTenant, getCurrentUser } from "@/lib/auth";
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

  if (tenant) {
    const [team] = await db
      .select({ value: count() })
      .from(memberships)
      .where(eq(memberships.tenantId, tenant.id));
    const usersCount = team?.value ?? 0;

    const [svc] = await db
      .select({ value: count() })
      .from(services)
      .where(eq(services.tenantId, tenant.id));
    servicesCount = svc?.value ?? 0;

    professionalsCount = await countVisibleProfessionals(tenant.id);
    teamCount = usersCount + professionalsCount;

    const [cli] = await db
      .select({ value: count() })
      .from(clients)
      .where(eq(clients.tenantId, tenant.id));
    clientsCount = cli?.value ?? 0;

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    const [apt] = await db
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

  const memberSince = user?.createdAt
    ? user.createdAt.toLocaleDateString("pt-BR")
    : "—";

  const modules = [
    {
      title: "Agendamentos de hoje",
      description:
        todayAppointments === 0
          ? "Nenhum agendamento para hoje — a tela de agendamento chega no próximo marco."
          : `${todayAppointments} ${todayAppointments === 1 ? "agendamento" : "agendamentos"} para hoje.`,
      icon: CalendarDays,
      href: null as string | null,
      soon: true,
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
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-semibold">
          Olá, {user?.name ?? user?.email ?? "bem-vindo"}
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
              <>
                <p className="text-2xl font-semibold">{tenant.name}</p>
                <p className="mt-1 text-sm text-gray-300">
                  {tenant.branchLabel}
                </p>
                <p className="mt-1 text-xs text-gray-400">
                  Criado em {tenant.createdAt.toLocaleDateString("pt-BR")}
                </p>
              </>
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
                  Usuários e profissionais deste estabelecimento.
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
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {modules.map((module) => {
            const Icon = module.icon;
            const card = (
              <Card className="h-full border-0 bg-surface text-surface-foreground shadow-lg shadow-black/20">
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <Icon className="size-5 text-gray-400" />
                    {module.soon ? (
                      <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-gray-300">
                        Em breve
                      </span>
                    ) : (
                      <span className="rounded-full bg-brand/20 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-brand">
                        {module.count}
                      </span>
                    )}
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
              return <div key={module.title}>{card}</div>;
            }

            return (
              <Link key={module.title} href={module.href} className="block">
                {card}
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
