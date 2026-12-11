"use server";

import { and, eq, gt, lt, ne } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { appointments, clients, services } from "@/db/schema";
import { getVisibleProfessional } from "@/lib/professionals";
import { getTenantDb } from "@/lib/tenant-db";
import {
  isReceptionistModeActive,
  receptionistActionError,
  requireCurrentTenant,
} from "@/lib/auth";
import { recordAppointmentIncome } from "@/lib/finance";
import { shouldUsePdvFlow } from "@/lib/pdv";
import { isSchedulingEnabled } from "@/lib/scheduling";
import { isBillingBlocked } from "@/lib/billing";
import { brtParts, parseBrDateTime } from "@/lib/timezone";

export type AppointmentFormState = { error?: string } | null;

function readFields(formData: FormData) {
  return {
    clientId: String(formData.get("clientId") ?? ""),
    professionalId: String(formData.get("professionalId") ?? ""),
    serviceId: String(formData.get("serviceId") ?? ""),
    date: String(formData.get("date") ?? ""),
    time: String(formData.get("time") ?? ""),
    notes: String(formData.get("notes") ?? "").trim() || null,
  };
}

type Tenant = Awaited<ReturnType<typeof requireCurrentTenant>>;
type ExistingAppointment = {
  id: string;
  clientId: string;
  professionalId: string;
  serviceId: string;
  startsAt: Date;
  status: string;
};

async function validateAppointment(input: {
  tenant: Tenant;
  fields: ReturnType<typeof readFields>;
  existing?: ExistingAppointment;
}) {
  const { tenant, fields, existing } = input;
  const tenantDb = getTenantDb(tenant);

  if (!fields.clientId || !fields.professionalId || !fields.serviceId) {
    return { error: "Preencha todos os campos." };
  }
  if (!/^\d{2}\/\d{2}\/\d{4}$/.test(fields.date)) {
    return { error: "Data inválida. Use o formato DD/MM/AAAA." };
  }
  if (!/^\d{2}:\d{2}$/.test(fields.time)) {
    return { error: "Horário inválido. Use o formato HH:MM." };
  }

  const startsAt = parseBrDateTime(fields.date, fields.time);
  if (!startsAt) {
    return { error: "Data ou horário inválido." };
  }
  const unchangedStart =
    existing !== undefined &&
    existing.startsAt.getTime() === startsAt.getTime();
  if (startsAt < new Date() && !unchangedStart) {
    return { error: "Não é possível agendar no passado." };
  }

  const [client] = await tenantDb
    .select({ id: clients.id })
    .from(clients)
    .where(
      and(
        eq(clients.id, fields.clientId),
        eq(clients.tenantId, tenant.id),
      ),
    );
  if (!client) return { error: "Cliente não encontrado." };

  const professional = await getVisibleProfessional(
    tenant,
    fields.professionalId,
  );
  if (!professional) return { error: "Profissional não encontrado." };
  if (
    !professional.active &&
    fields.professionalId !== existing?.professionalId
  ) {
    return { error: "Esse profissional está inativo." };
  }

  const [service] = await tenantDb
    .select({
      id: services.id,
      durationMinutes: services.durationMinutes,
      active: services.active,
    })
    .from(services)
    .where(
      and(
        eq(services.id, fields.serviceId),
        eq(services.tenantId, tenant.id),
      ),
    );
  if (!service) return { error: "Serviço não encontrado." };
  if (!service.active && fields.serviceId !== existing?.serviceId) {
    return { error: "Esse serviço está inativo." };
  }

  const endsAt = new Date(
    startsAt.getTime() + service.durationMinutes * 60_000,
  );

  const conflictConditions = [
    eq(appointments.tenantId, tenant.id),
    eq(appointments.professionalId, fields.professionalId),
    eq(appointments.status, "scheduled"),
    lt(appointments.startsAt, endsAt),
    gt(appointments.endsAt, startsAt),
  ];
  if (existing) {
    conflictConditions.push(ne(appointments.id, existing.id));
  }
  const [conflict] = await tenantDb
    .select({ id: appointments.id })
    .from(appointments)
    .where(and(...conflictConditions));
  if (conflict) {
    return {
      error: "Esse profissional já tem um agendamento nesse horário.",
    };
  }

  return {
    values: {
      clientId: fields.clientId,
      professionalId: fields.professionalId,
      serviceId: fields.serviceId,
      startsAt,
      endsAt,
      notes: fields.notes,
    },
  };
}

function redirectToAppointmentDay(startsAt: Date): never {
  const { year, month, day } = brtParts(startsAt);
  const isoDate = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  redirect(`/dashboard/agendamentos?data=${isoDate}`);
}

async function receptionistBillingError(
  tenant: Tenant,
): Promise<string | null> {
  if (!(await isReceptionistModeActive())) return null;
  if (!(await isBillingBlocked(tenant))) return null;
  return "Sistema bloqueado por mensalidade atrasada. Chame o dono do estabelecimento.";
}

export async function createAppointmentAction(
  _prevState: AppointmentFormState,
  formData: FormData,
): Promise<AppointmentFormState> {
  const tenant = await requireCurrentTenant();
  const tenantDb = getTenantDb(tenant);
  if (!isSchedulingEnabled(tenant)) {
    return {
      error: "O módulo Agendamento não está habilitado para este estabelecimento.",
    };
  }
  const billingError = await receptionistBillingError(tenant);
  if (billingError) return { error: billingError };

  const validated = await validateAppointment({
    tenant,
    fields: readFields(formData),
  });
  if ("error" in validated) return { error: validated.error };

  await tenantDb.insert(appointments).values({
    tenantId: tenant.id,
    ...validated.values,
    status: "scheduled",
  });

  redirectToAppointmentDay(validated.values.startsAt);
}

export async function updateAppointmentAction(
  id: string,
  _prevState: AppointmentFormState,
  formData: FormData,
): Promise<AppointmentFormState> {
  const tenant = await requireCurrentTenant();
  const tenantDb = getTenantDb(tenant);
  if (!isSchedulingEnabled(tenant)) {
    return {
      error: "O módulo Agendamento não está habilitado para este estabelecimento.",
    };
  }
  const billingError = await receptionistBillingError(tenant);
  if (billingError) return { error: billingError };

  const [existing] = await tenantDb
    .select({
      id: appointments.id,
      clientId: appointments.clientId,
      professionalId: appointments.professionalId,
      serviceId: appointments.serviceId,
      startsAt: appointments.startsAt,
      status: appointments.status,
    })
    .from(appointments)
    .where(
      and(
        eq(appointments.id, id),
        eq(appointments.tenantId, tenant.id),
      ),
    );
  if (!existing) return { error: "Agendamento não encontrado." };
  if (existing.status !== "scheduled") {
    return { error: "Só é possível editar agendamento ainda agendado." };
  }

  const validated = await validateAppointment({
    tenant,
    fields: readFields(formData),
    existing,
  });
  if ("error" in validated) return { error: validated.error };

  await tenantDb
    .update(appointments)
    .set({ ...validated.values, updatedAt: new Date() })
    .where(
      and(
        eq(appointments.id, id),
        eq(appointments.tenantId, tenant.id),
        eq(appointments.status, "scheduled"),
      ),
    );

  revalidatePath("/dashboard/agendamentos");
  revalidatePath("/dashboard");
  redirectToAppointmentDay(validated.values.startsAt);
}

async function setAppointmentStatus(
  id: string,
  status: "completed" | "cancelled",
) {
  if (status === "completed") {
    const blocked = await receptionistActionError("complete-appointment");
    if (blocked) {
      revalidatePath("/dashboard/agendamentos");
      return;
    }
  }

  const tenant = await requireCurrentTenant();
  const tenantDb = getTenantDb(tenant);
  if (!isSchedulingEnabled(tenant)) redirect("/dashboard");
  if (await receptionistBillingError(tenant)) {
    revalidatePath("/dashboard/agendamentos");
    return;
  }

  const [existing] = await tenantDb
    .select({ id: appointments.id, status: appointments.status })
    .from(appointments)
    .where(
      and(
        eq(appointments.id, id),
        eq(appointments.tenantId, tenant.id),
      ),
    );

  if (!existing || existing.status !== "scheduled") {
    revalidatePath("/dashboard/agendamentos");
    return;
  }

  await tenantDb
    .update(appointments)
    .set({ status, updatedAt: new Date() })
    .where(eq(appointments.id, id));

  if (status === "completed" && shouldUsePdvFlow(tenant)) {
    revalidatePath("/dashboard/agendamentos");
    revalidatePath("/dashboard");
    redirect(`/dashboard/pdv?appointmentId=${id}`);
  }

  if (status === "completed") {
    await recordAppointmentIncome(tenant, id);
  }

  revalidatePath("/dashboard/agendamentos");
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/financeiro");
}

export async function completeAppointmentAction(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  await setAppointmentStatus(id, "completed");
}

export async function cancelAppointmentAction(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  await setAppointmentStatus(id, "cancelled");
}
