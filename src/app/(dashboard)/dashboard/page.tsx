import { count, eq } from "drizzle-orm";
import { CalendarDays, ClipboardList, Users } from "lucide-react";
import { db } from "@/db";
import { memberships } from "@/db/schema";
import { getCurrentTenant, getCurrentUser } from "@/lib/auth";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const MODULES = [
  {
    title: "Agendamentos",
    description:
      "Ainda não há agendamentos — o módulo de agenda chega no próximo marco.",
    icon: CalendarDays,
  },
  {
    title: "Clientes",
    description:
      "Nenhum cliente cadastrado — o cadastro de clientes chega no próximo marco.",
    icon: Users,
  },
  {
    title: "Serviços",
    description:
      "Nenhum serviço cadastrado — o catálogo de serviços chega no próximo marco.",
    icon: ClipboardList,
  },
];

export default async function DashboardPage() {
  const user = await getCurrentUser();
  const tenant = await getCurrentTenant();

  // Contagem real: quantos vínculos (usuários) tem este estabelecimento.
  // Sem tenant vinculado, não há equipe para contar.
  let teamCount: number | null = null;
  if (tenant) {
    const [row] = await db
      .select({ value: count() })
      .from(memberships)
      .where(eq(memberships.tenantId, tenant.id));
    teamCount = row?.value ?? 0;
  }

  const memberSince = user?.createdAt
    ? user.createdAt.toLocaleDateString("pt-BR")
    : "—";

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-semibold">
          Olá, {user?.name ?? user?.email ?? "bem-vindo"}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {tenant
            ? `Você está no estabelecimento ${tenant.name}.`
            : "Você ainda não está vinculado a nenhum estabelecimento."}
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Estabelecimento
            </CardTitle>
          </CardHeader>
          <CardContent>
            {tenant ? (
              <>
                <p className="text-2xl font-semibold">{tenant.name}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Criado em {tenant.createdAt.toLocaleDateString("pt-BR")}
                </p>
              </>
            ) : (
              <>
                <p className="text-lg font-semibold">Nenhum vínculo</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  O cadastro de estabelecimento ainda não existe — é o próximo
                  passo antes dos módulos de negócio.
                </p>
              </>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Equipe
            </CardTitle>
          </CardHeader>
          <CardContent>
            {teamCount === null ? (
              <>
                <p className="text-lg font-semibold">—</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Vincule um estabelecimento para ver a equipe.
                </p>
              </>
            ) : (
              <>
                <p className="text-2xl font-semibold">
                  {teamCount} {teamCount === 1 ? "pessoa" : "pessoas"}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Usuários deste estabelecimento.
                </p>
              </>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Sua conta
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold">{memberSince}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Membro desde esta data.
            </p>
          </CardContent>
        </Card>
      </div>

      <div>
        <h3 className="text-lg font-semibold">Módulos</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          Os módulos de negócio ainda estão em construção. Nada aqui mostra
          número inventado — cada um aparece quando existir de verdade.
        </p>
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          {MODULES.map((module) => {
            const Icon = module.icon;
            return (
              <Card key={module.title}>
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <Icon className="size-5 text-muted-foreground" />
                    <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                      Em breve
                    </span>
                  </div>
                  <CardTitle className="mt-2">{module.title}</CardTitle>
                </CardHeader>
                <CardContent>
                  <CardDescription>{module.description}</CardDescription>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>
    </div>
  );
}
