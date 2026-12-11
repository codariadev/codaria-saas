import { and, desc, eq, gte, isNull, lt, sql } from "drizzle-orm";
import {
  appointments,
  clients,
  professionals,
  services,
  tenants,
  transactions,
} from "@/db/schema";
import type { db } from "@/db";
import { getTenantDb } from "@/lib/tenant-db";
import { listVisibleProfessionals } from "@/lib/professionals";
import { monthRangeBrt } from "@/lib/timezone";

export type TenantRow = typeof tenants.$inferSelect;

type FinanceExecutor =
  | typeof db
  | Parameters<Parameters<typeof db.transaction>[0]>[0];

export { formatCents } from "@/lib/money";

export type CommissionMode = "single" | "stacked";

export type CommissionResult = {
  commissionPercent: number;
  commissionCents: number;
};

export function computeCommission(
  amountCents: number,
  servicePercent: number | null,
  professionalPercent: number | null,
  mode: CommissionMode,
  isOwner = false,
): CommissionResult {
  if (isOwner) {
    return { commissionPercent: 0, commissionCents: 0 };
  }
  if (mode === "stacked") {
    const basePercent = professionalPercent ?? 0;
    const baseCents = Math.round((amountCents * basePercent) / 100);
    const extraPercent = servicePercent ?? 0;
    const extraCents = Math.round(
      ((amountCents - baseCents) * extraPercent) / 100,
    );
    const totalCents = baseCents + extraCents;
    const percent =
      amountCents > 0
        ? Math.round((totalCents / amountCents) * 100)
        : 0;
    return { commissionPercent: percent, commissionCents: totalCents };
  }
  const percent = professionalPercent ?? servicePercent ?? 0;
  return {
    commissionPercent: percent,
    commissionCents: Math.round((amountCents * percent) / 100),
  };
}

export function parseCommissionPercent(
  formData: FormData,
): number | null | undefined {
  const raw = String(formData.get("commissionPercent") ?? "").trim();
  if (!raw) return null;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 0 || n > 100) return undefined;
  return n;
}

export type TransactionRow = {
  id: string;
  type: "income" | "expense";
  amountCents: number;
  description: string;
  category: string | null;
  date: Date;
  appointmentId: string | null;
  professionalId: string | null;
  professionalName: string | null;
  commissionPercent: number | null;
  commissionCents: number | null;
};

export async function listTransactions(
  tenant: TenantRow,
  from: Date,
  to: Date,
  pagination?: { limit: number; offset: number },
): Promise<TransactionRow[]> {
  const tenantDb = getTenantDb(tenant);
  const query = tenantDb
    .select({
      id: transactions.id,
      type: transactions.type,
      amountCents: transactions.amountCents,
      description: transactions.description,
      category: transactions.category,
      date: transactions.date,
      appointmentId: transactions.appointmentId,
      professionalId: transactions.professionalId,
      professionalName: professionals.name,
      commissionPercent: transactions.commissionPercent,
      commissionCents: transactions.commissionCents,
    })
    .from(transactions)
    .leftJoin(professionals, eq(transactions.professionalId, professionals.id))
    .where(
      and(
        eq(transactions.tenantId, tenant.id),
        gte(transactions.date, from),
        lt(transactions.date, to),
      ),
    )
    .orderBy(desc(transactions.date), desc(transactions.createdAt))
    .$dynamic();
  const rows = pagination
    ? await query.limit(pagination.limit).offset(pagination.offset)
    : await query;

  return rows.map((row) => ({
    ...row,
    type: row.type as "income" | "expense",
  }));
}

export type MonthlySummary = {
  incomeCents: number;
  expenseCents: number;
  balanceCents: number;
  commissionCents: number;
  incomeCount: number;
  expenseCount: number;
};

export async function getTransactionsSummary(
  tenant: TenantRow,
  from: Date,
  to: Date,
): Promise<MonthlySummary> {
  const tenantDb = getTenantDb(tenant);
  const [row] = await tenantDb
    .select({
      incomeCents: sql<number>`coalesce(sum(case when ${transactions.type} = 'income' then ${transactions.amountCents} else 0 end), 0)::int`,
      expenseCents: sql<number>`coalesce(sum(case when ${transactions.type} = 'expense' then ${transactions.amountCents} else 0 end), 0)::int`,
      commissionCents: sql<number>`coalesce(sum(case when ${transactions.type} = 'income' then coalesce(${transactions.commissionCents}, 0) else 0 end), 0)::int`,
      incomeCount: sql<number>`count(*) filter (where ${transactions.type} = 'income')::int`,
      expenseCount: sql<number>`count(*) filter (where ${transactions.type} = 'expense')::int`,
    })
    .from(transactions)
    .where(
      and(
        eq(transactions.tenantId, tenant.id),
        gte(transactions.date, from),
        lt(transactions.date, to),
      ),
    );
  const incomeCents = row?.incomeCents ?? 0;
  const expenseCents = row?.expenseCents ?? 0;
  return {
    incomeCents,
    expenseCents,
    balanceCents: incomeCents - expenseCents,
    commissionCents: row?.commissionCents ?? 0,
    incomeCount: row?.incomeCount ?? 0,
    expenseCount: row?.expenseCount ?? 0,
  };
}

export async function getMonthlySummary(
  tenant: TenantRow,
  year: number,
  month: number,
): Promise<MonthlySummary> {
  const { from, to } = monthRangeBrt(year, month);
  return getTransactionsSummary(tenant, from, to);
}

export type CommissionRow = {
  professionalId: string;
  professionalName: string;
  appointmentsCount: number;
  revenueCents: number;
  commissionCents: number;
};

export async function getCommissionsToPay(
  tenant: TenantRow,
  from: Date,
  to: Date,
): Promise<CommissionRow[]> {
  const tenantDb = getTenantDb(tenant);

  const completed = await tenantDb
    .select({ professionalId: appointments.professionalId })
    .from(appointments)
    .where(
      and(
        eq(appointments.tenantId, tenant.id),
        eq(appointments.status, "completed"),
        gte(appointments.startsAt, from),
        lt(appointments.startsAt, to),
      ),
    );
  const counts = new Map<string, number>();
  for (const row of completed) {
    counts.set(row.professionalId, (counts.get(row.professionalId) ?? 0) + 1);
  }

  const rows = await listTransactions(tenant, from, to);
  const byProfessional = new Map<
    string,
    { revenueCents: number; commissionCents: number }
  >();
  for (const row of rows) {
    if (row.type !== "income" || !row.professionalId) continue;
    const agg = byProfessional.get(row.professionalId) ?? {
      revenueCents: 0,
      commissionCents: 0,
    };
    agg.revenueCents += row.amountCents;
    agg.commissionCents += row.commissionCents ?? 0;
    byProfessional.set(row.professionalId, agg);
  }

  const visible = await listVisibleProfessionals(tenant);
  return visible
    .map((professional) => {
      const agg = byProfessional.get(professional.id) ?? {
        revenueCents: 0,
        commissionCents: 0,
      };
      return {
        professionalId: professional.id,
        professionalName: professional.name,
        appointmentsCount: counts.get(professional.id) ?? 0,
        revenueCents: agg.revenueCents,
        commissionCents: agg.commissionCents,
      };
    })
    .filter((row) => row.appointmentsCount > 0 || row.revenueCents > 0)
    .sort((a, b) => b.commissionCents - a.commissionCents);
}

export type ServiceRevenueRow = {
  serviceId: string | null;
  serviceName: string;
  appointmentsCount: number;
  revenueCents: number;
};

export async function getRevenueByService(
  tenant: TenantRow,
  from: Date,
  to: Date,
): Promise<ServiceRevenueRow[]> {
  const tenantDb = getTenantDb(tenant);

  const rows = await tenantDb
    .select({
      serviceId: services.id,
      serviceName: services.name,
      amountCents: transactions.amountCents,
    })
    .from(transactions)
    .innerJoin(appointments, eq(transactions.appointmentId, appointments.id))
    .innerJoin(services, eq(appointments.serviceId, services.id))
    .where(
      and(
        eq(transactions.tenantId, tenant.id),
        eq(transactions.type, "income"),
        gte(transactions.date, from),
        lt(transactions.date, to),
      ),
    );

  const byService = new Map<
    string,
    { name: string; count: number; revenue: number }
  >();
  for (const row of rows) {
    const agg = byService.get(row.serviceId) ?? {
      name: row.serviceName,
      count: 0,
      revenue: 0,
    };
    agg.count += 1;
    agg.revenue += row.amountCents;
    byService.set(row.serviceId, agg);
  }

  const result: ServiceRevenueRow[] = [...byService.entries()].map(
    ([serviceId, agg]) => ({
      serviceId,
      serviceName: agg.name,
      appointmentsCount: agg.count,
      revenueCents: agg.revenue,
    }),
  );

  const manual = await tenantDb
    .select({ amountCents: transactions.amountCents })
    .from(transactions)
    .where(
      and(
        eq(transactions.tenantId, tenant.id),
        eq(transactions.type, "income"),
        isNull(transactions.appointmentId),
        gte(transactions.date, from),
        lt(transactions.date, to),
      ),
    );
  const manualTotal = manual.reduce(
    (sum, row) => sum + row.amountCents,
    0,
  );
  if (manualTotal > 0) {
    result.push({
      serviceId: null,
      serviceName: "Outros (avulso)",
      appointmentsCount: manual.length,
      revenueCents: manualTotal,
    });
  }

  return result.sort((a, b) => b.revenueCents - a.revenueCents);
}

export async function recordAppointmentIncome(
  tenant: TenantRow,
  appointmentId: string,
): Promise<void> {
  await recordAppointmentIncomeWithDb(
    getTenantDb(tenant),
    tenant,
    appointmentId,
  );
}

export async function recordAppointmentIncomeWithDb(
  executor: FinanceExecutor,
  tenant: TenantRow,
  appointmentId: string,
): Promise<void> {
  if (!tenant.financeEnabled) return;

  const [already] = await executor
    .select({ id: transactions.id })
    .from(transactions)
    .where(eq(transactions.appointmentId, appointmentId));
  if (already) return;

  const [row] = await executor
    .select({
      id: appointments.id,
      startsAt: appointments.startsAt,
      status: appointments.status,
      serviceName: services.name,
      priceCents: services.priceCents,
      serviceCommissionPercent: services.commissionPercent,
      professionalId: professionals.id,
      professionalCommissionPercent: professionals.commissionPercent,
      professionalUserId: professionals.userId,
      clientName: clients.name,
    })
    .from(appointments)
    .innerJoin(services, eq(appointments.serviceId, services.id))
    .innerJoin(professionals, eq(appointments.professionalId, professionals.id))
    .innerJoin(clients, eq(appointments.clientId, clients.id))
    .where(
      and(
        eq(appointments.id, appointmentId),
        eq(appointments.tenantId, tenant.id),
      ),
    );
  if (!row || row.status !== "completed") return;

  const { commissionPercent, commissionCents } = tenant.commissionEnabled
    ? computeCommission(
        row.priceCents,
        row.serviceCommissionPercent,
        row.professionalCommissionPercent,
        tenant.commissionMode === "stacked" ? "stacked" : "single",
        row.professionalUserId !== null,
      )
    : { commissionPercent: 0, commissionCents: 0 };

  await executor.insert(transactions).values({
    tenantId: tenant.id,
    type: "income",
    amountCents: row.priceCents,
    description: `${row.serviceName} — ${row.clientName}`,
    category: "Agendamento",
    date: row.startsAt,
    appointmentId: row.id,
    professionalId: row.professionalId,
    commissionPercent,
    commissionCents,
  });
}
