import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { and, asc, eq } from "drizzle-orm";
import {
  appointments,
  clients,
  professionals,
  services,
} from "@/db/schema";
import { isReceptionistModeActive, requireCurrentTenant } from "@/lib/auth";
import { isSchedulingEnabled } from "@/lib/scheduling";
import { getTenantDb } from "@/lib/tenant-db";
import { listVisibleProfessionals } from "@/lib/professionals";
import { brtParts, formatBrTime } from "@/lib/timezone";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import AppointmentForm from "../../form";
import { updateAppointmentAction } from "../../actions";

function toDayParam(date: Date): string {
  const { year, month, day } = brtParts(date);
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export default async function EditAppointmentPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const tenant = await requireCurrentTenant();
  const receptionistMode = await isReceptionistModeActive();
  if (!isSchedulingEnabled(tenant)) {
    redirect(receptionistMode ? "/dashboard/financeiro" : "/dashboard");
  }
  const tenantDb = getTenantDb(tenant);
  const { id } = await params;

  const [appointment] = await tenantDb
    .select()
    .from(appointments)
    .where(
      and(
        eq(appointments.id, id),
        eq(appointments.tenantId, tenant.id),
      ),
    );
  if (!appointment) notFound();
  if (appointment.status !== "scheduled") {
    redirect(`/dashboard/agendamentos?data=${toDayParam(appointment.startsAt)}`);
  }

  const clientsRows = await tenantDb
    .select({ id: clients.id, name: clients.name })
    .from(clients)
    .where(eq(clients.tenantId, tenant.id))
    .orderBy(asc(clients.name));

  const visibleProfessionals = await listVisibleProfessionals(tenant);
  const professionalsRows = visibleProfessionals
    .filter(
      (professional) =>
        professional.active || professional.id === appointment.professionalId,
    )
    .map((professional) => ({
      id: professional.id,
      name: professional.name,
    }));
  if (
    !professionalsRows.some(
      (professional) => professional.id === appointment.professionalId,
    )
  ) {
    const [currentProfessional] = await tenantDb
      .select({ id: professionals.id, name: professionals.name })
      .from(professionals)
      .where(eq(professionals.id, appointment.professionalId));
    if (currentProfessional) professionalsRows.push(currentProfessional);
  }

  const activeServices = await tenantDb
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
  const servicesRows = [...activeServices];
  if (
    !servicesRows.some((service) => service.id === appointment.serviceId)
  ) {
    const [currentService] = await tenantDb
      .select({
        id: services.id,
        name: services.name,
        priceCents: services.priceCents,
        durationMinutes: services.durationMinutes,
      })
      .from(services)
      .where(
        and(
          eq(services.id, appointment.serviceId),
          eq(services.tenantId, tenant.id),
        ),
      );
    if (currentService) servicesRows.push(currentService);
  }

  const dayParam = toDayParam(appointment.startsAt);
  const updateAction = updateAppointmentAction.bind(null, appointment.id);

  return (
    <div className="space-y-6">
      <div>
        <Link
          href={`/dashboard/agendamentos?data=${dayParam}`}
          className="text-sm text-muted-foreground hover:text-foreground"
        >
          ← Voltar para agendamentos
        </Link>
        <h2 className="mt-2 text-2xl font-semibold">Editar agendamento</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Ajuste o cliente, o profissional, o serviço, a data ou o horário.
        </p>
      </div>

      <Card className="border-0 bg-surface text-surface-foreground shadow-lg shadow-black/20">
        <CardHeader>
          <CardTitle>Dados do agendamento</CardTitle>
        </CardHeader>
        <CardContent>
          <AppointmentForm
            clients={clientsRows}
            professionals={professionalsRows}
            services={servicesRows}
            defaultDate={dayParam}
            initialValues={{
              clientId: appointment.clientId,
              professionalId: appointment.professionalId,
              serviceId: appointment.serviceId,
              date: dayParam,
              time: formatBrTime(appointment.startsAt),
              notes: appointment.notes,
            }}
            action={updateAction}
            submitLabel="Salvar alterações"
          />
        </CardContent>
      </Card>
    </div>
  );
}
