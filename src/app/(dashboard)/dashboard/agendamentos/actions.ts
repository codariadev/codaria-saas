"use server";

import { and, eq, gt, lt } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { appointments, clients, services } from "@/db/schema";
import { getVisibleProfessional } from "@/lib/professionals";
import { getTenantDb } from "@/lib/tenant-db";
import { requireCurrentTenant } from "@/lib/auth";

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

  // A data vem do formulário em formato brasileiro (DD/MM/AAAA).
  const [day, month, year] = fields.date.split("/").map(Number);
  const [hours, minutes] = fields.time.split(":").map(Number);
  const startsAt = new Date(year, month - 1, day, hours, minutes);
  if (Number.isNaN(startsAt.getTime())) {
    return { error: "Data ou horário inválido." };
  }
  if (startsAt < new Date()) {
    return { error: "Não é possível agendar no passado." };
  }

  // O cliente precisa pertencer à filial atual.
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

  // O profissional precisa ser visível nesta filial (regra dos vínculos)
  // e estar ativo — o formulário só mostra os ativos, mas a checagem
  // aqui impede que alguém contorne isso enviando o formulário na mão.
  const professional = await getVisibleProfessional(
    tenant,
    fields.professionalId,
  );
  if (!professional) return { error: "Profissional não encontrado." };
  if (!professional.active) {
    return { error: "Esse profissional está inativo." };
  }

  // O serviço precisa pertencer à filial atual e estar ativo.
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

  // O término é o início + a duração do serviço.
  const endsAt = new Date(
    startsAt.getTime() + service.durationMinutes * 60_000,
  );

  // CONFLITO: dois intervalos se cruzam quando o início de um é antes
  // do fim do outro, e vice-versa. Ex.: existe 14:00–15:00 e o novo é
  // 14:30–15:30 → 14:30 < 15:00 E 15:30 > 14:00 → conflito. Mas um novo
  // 15:00–16:00 não conflita, porque 15:00 não é menor que 15:00 —
  // terminar quando o outro começa é permitido.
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

  // O endereço da lista usa a data em formato ISO (AAAA-MM-DD).
  const isoDate = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  redirect(`/dashboard/agendamentos?data=${isoDate}`);
}

async function setAppointmentStatus(
  id: string,
  status: "completed" | "cancelled",
) {
  const tenant = await requireCurrentTenant();
  const tenantDb = getTenantDb(tenant);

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

  revalidatePath("/dashboard/agendamentos");
  revalidatePath("/dashboard");
}

export async function completeAppointmentAction(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  await setAppointmentStatus(id, "completed");
}

export async function cancelAppointmentAction(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  await setAppointmentStatus(id, "cancelled");
}
