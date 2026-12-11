import Link from "next/link";
import { redirect } from "next/navigation";
import { and, asc, eq } from "drizzle-orm";
import { clients, services } from "@/db/schema";
import { isReceptionistModeActive, requireCurrentTenant } from "@/lib/auth";
import { isSchedulingEnabled } from "@/lib/scheduling";
import { getTenantDb } from "@/lib/tenant-db";
import { listVisibleProfessionals } from "@/lib/professionals";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import AppointmentForm from "../form";
import { createAppointmentAction } from "../actions";

function toDayParam(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function parseDayParam(value: string | undefined): string {
  const today = toDayParam(new Date());
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return today;
  const [year, month, day] = value.split("-").map(Number);
  const parsed = new Date(year, month - 1, day);
  return Number.isNaN(parsed.getTime()) ? today : value;
}

export default async function NewAppointmentPage({
  searchParams,
}: {
  searchParams: Promise<{ data?: string }>;
}) {
  const tenant = await requireCurrentTenant();
  const receptionistMode = await isReceptionistModeActive();
  if (!isSchedulingEnabled(tenant)) {
    redirect(receptionistMode ? "/dashboard/financeiro" : "/dashboard");
  }
  const tenantDb = getTenantDb(tenant);
  const { data } = await searchParams;
  const defaultDate = parseDayParam(data);

  const clientsRows = await tenantDb
    .select({ id: clients.id, name: clients.name })
    .from(clients)
    .where(eq(clients.tenantId, tenant.id))
    .orderBy(asc(clients.name));

  const professionalsRows = (await listVisibleProfessionals(tenant))
    .filter((p) => p.active)
    .map((p) => ({ id: p.id, name: p.name }));

  const servicesRows = await tenantDb
    .select({
      id: services.id,
      name: services.name,
      priceCents: services.priceCents,
      durationMinutes: services.durationMinutes,
    })
    .from(services)
    .where(
      and(
        eq(services.tenantId, tenant.id),
        eq(services.active, true),
      ),
    )
    .orderBy(asc(services.name));

  const missing: { label: string; href: string }[] = [];
  if (clientsRows.length === 0) {
    missing.push({ label: "um cliente", href: "/dashboard/clientes/novo" });
  }
  if (professionalsRows.length === 0) {
    missing.push({
      label: "um profissional ativo",
      href: "/dashboard/profissionais/novo",
    });
  }
  if (servicesRows.length === 0) {
    missing.push({ label: "um serviço", href: "/dashboard/servicos/novo" });
  }

  return (
    <div className="space-y-6">
      <div>
        <Link
          href={`/dashboard/agendamentos?data=${defaultDate}`}
          className="text-sm text-muted-foreground hover:text-foreground"
        >
          ← Voltar para agendamentos
        </Link>
        <h2 className="mt-2 text-2xl font-semibold">Novo agendamento</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Escolha o cliente, o profissional, o serviço, a data e o horário.
          O término é calculado da duração do serviço.
        </p>
      </div>

      {missing.length > 0 && (
        <div className="rounded-xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-sm text-red-600">
          <p className="font-medium">Antes de agendar, falta cadastrar:</p>
          <ul className="mt-1 list-disc pl-5">
            {missing.map((item) => (
              <li key={item.label}>
                {receptionistMode ? (
                  item.label
                ) : (
                  <Link href={item.href} className="underline">
                    {item.label}
                  </Link>
                )}
              </li>
            ))}
          </ul>
          {receptionistMode && (
            <p className="mt-2">
              Peça ao dono para sair do modo recepcionista e fazer esse
              cadastro.
            </p>
          )}
        </div>
      )}

      <Card className="border-0 bg-surface text-surface-foreground shadow-lg shadow-black/20">
        <CardHeader>
          <CardTitle>Dados do agendamento</CardTitle>
        </CardHeader>
        <CardContent>
          <AppointmentForm
            clients={clientsRows}
            professionals={professionalsRows}
            services={servicesRows}
            defaultDate={defaultDate}
            action={createAppointmentAction}
            submitLabel="Criar agendamento"
          />
        </CardContent>
      </Card>
    </div>
  );
}
