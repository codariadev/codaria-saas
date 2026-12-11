"use server";

import { and, eq, gt, lt } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { appointments, clients, services } from "@/db/schema";
import { getVisibleProfessional } from "@/lib/professionals";
import { getTenantDb } from "@/lib/tenant-db";
import { requireCurrentTenant } from "@/lib/auth";
import { recordAppointmentIncome } from "@/lib/finance";
import { shouldUsePdvFlow } from "@/lib/pdv";
import { isSchedulingEnabled } from "@/lib/scheduling";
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
  const fields = readFields(formData);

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
  if (startsAt < new Date()) {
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
  if (!professional.active) {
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
  if (!service.active) return { error: "Esse serviço está inativo." };

  const endsAt = new Date(
    startsAt.getTime() + service.durationMinutes * 60_000,
  );

  const [conflict] = await tenantDb
    .select({ id: appointments.id })
    .from(appointments)
    .where(
      and(
        eq(appointments.tenantId, tenant.id),
        eq(appointments.professionalId, fields.professionalId),
        eq(appointments.status, "scheduled"),
        lt(appointments.startsAt, endsAt),
        gt(appointments.endsAt, startsAt),
      ),
    );
  if (conflict) {
    return {
      error: "Esse profissional já tem um agendamento nesse horário.",
    };
  }

  await tenantDb.insert(appointments).values({
    tenantId: tenant.id,
    clientId: fields.clientId,
    professionalId: fields.professionalId,
    serviceId: fields.serviceId,
    startsAt,
    endsAt,
    status: "scheduled",
    notes: fields.notes,
  });

  const { year, month, day } = brtParts(startsAt);
  const isoDate = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  redirect(`/dashboard/agendamentos?data=${isoDate}`);
}

async function setAppointmentStatus(
  id: string,
  status: "completed" | "cancelled",
) {
  const tenant = await requireCurrentTenant();
  const tenantDb = getTenantDb(tenant);
  if (!isSchedulingEnabled(tenant)) redirect("/dashboard");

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
