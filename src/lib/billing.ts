import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { billingPayments, tenants } from "@/db/schema";
import { getPreapproval } from "./mercadopago";
import { brtParts, dayRangeBrt, startOfDayBrt } from "@/lib/timezone";

export type PlanId = "essencial" | "profissional";
export type BillingMethod = "manual" | "recorrente";
export type BillingPaymentKind = "monthly" | "implementation";
export type BillingPaymentStatus =
  | "pending"
  | "paid"
  | "failed"
  | "cancelled";

export type TenantBillingInput = {
  plan: string;
  whatsappEnabled: boolean;
  dbMode: string;
};

export type BillingPaymentRow = typeof billingPayments.$inferSelect;

export const PLAN_PRICES_CENTS: Record<PlanId, number> = {
  essencial: 20000,
  profissional: 35000,
};

export const PLAN_LABELS: Record<PlanId, string> = {
  essencial: "Essencial",
  profissional: "Profissional",
};

export const WHATSAPP_MODULE_CENTS = 4900;
export const SHARED_DB_SURCHARGE_CENTS = 23000;
export const OVERDUE_BLOCK_DAYS = 15;
export const DUE_SOON_DAYS = 5;
export const LATE_FINE_RATE = 0.02;
export const LATE_INTEREST_MONTHLY_RATE = 0.01;

export function planPriceCents(plan: string): number {
  return PLAN_PRICES_CENTS[plan as PlanId] ?? PLAN_PRICES_CENTS.essencial;
}

export function planLabel(plan: string): string {
  return PLAN_LABELS[plan as PlanId] ?? PLAN_LABELS.essencial;
}

export function monthlyTotalCents(input: TenantBillingInput): number {
  let total = planPriceCents(input.plan);
  if (input.whatsappEnabled) {
    total += WHATSAPP_MODULE_CENTS;
  }
  if (input.dbMode === "shared") {
    total += SHARED_DB_SURCHARGE_CENTS;
  }
  return total;
}

export function lastDayOfMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function cycleKey(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, "0")}`;
}

export function dueDateForCycle(
  anchorDay: number,
  year: number,
  month: number,
): Date {
  const day = Math.min(anchorDay, lastDayOfMonth(year, month));
  return startOfDayBrt(year, month, day);
}

export function firstMonthlyDueDate(createdAt: Date): Date {
  const parts = brtParts(createdAt);
  const nextMonth = parts.month === 12 ? 1 : parts.month + 1;
  const nextYear = parts.month === 12 ? parts.year + 1 : parts.year;
  return dueDateForCycle(parts.day, nextYear, nextMonth);
}

export function currentMonthlyCycle(
  createdAt: Date,
  now: Date,
): { exists: boolean; dueDate: Date; cycleKey: string } {
  const first = firstMonthlyDueDate(createdAt);
  const anchorDay = brtParts(createdAt).day;
  const nowParts = brtParts(now);
  if (now.getTime() < first.getTime()) {
    return {
      exists: false,
      dueDate: first,
      cycleKey: cycleKey(
        brtParts(first).year,
        brtParts(first).month,
      ),
    };
  }
  const dueDate = dueDateForCycle(anchorDay, nowParts.year, nowParts.month);
  return {
    exists: true,
    dueDate,
    cycleKey: cycleKey(nowParts.year, nowParts.month),
  };
}

export function nextChargeDate(createdAt: Date, now: Date): Date {
  const anchorDay = brtParts(createdAt).day;
  const nowParts = brtParts(now);
  let candidate = dueDateForCycle(anchorDay, nowParts.year, nowParts.month);
  if (candidate.getTime() <= now.getTime()) {
    const nextMonth = nowParts.month === 12 ? 1 : nowParts.month + 1;
    const nextYear = nowParts.month === 12 ? nowParts.year + 1 : nowParts.year;
    candidate = dueDateForCycle(anchorDay, nextYear, nextMonth);
  }
  return candidate;
}

export function overdueDays(dueDate: Date, now: Date): number {
  const due = brtParts(dueDate);
  const today = brtParts(now);
  const dueDay = Date.UTC(due.year, due.month - 1, due.day);
  const todayDay = Date.UTC(today.year, today.month - 1, today.day);
  return Math.max(0, Math.floor((todayDay - dueDay) / 86400000));
}

export function daysUntilDue(dueDate: Date, now: Date): number {
  const due = brtParts(dueDate);
  const today = brtParts(now);
  const dueDay = Date.UTC(due.year, due.month - 1, due.day);
  const todayDay = Date.UTC(today.year, today.month - 1, today.day);
  return Math.floor((dueDay - todayDay) / 86400000);
}

export function isDueSoon(dueDate: Date, now: Date): boolean {
  const days = daysUntilDue(dueDate, now);
  return days >= 0 && days <= DUE_SOON_DAYS;
}

export function shouldCreateMonthlyCharge(
  dueDate: Date,
  now: Date,
): boolean {
  return daysUntilDue(dueDate, now) <= DUE_SOON_DAYS;
}

export function lateFineCents(
  amountCents: number,
  daysOverdue: number,
): number {
  if (daysOverdue <= 0) {
    return 0;
  }
  return Math.round(amountCents * LATE_FINE_RATE);
}

export function lateInterestCents(
  amountCents: number,
  daysOverdue: number,
): number {
  if (daysOverdue <= 0) {
    return 0;
  }
  return Math.round(
    (amountCents * LATE_INTEREST_MONTHLY_RATE * daysOverdue) / 30,
  );
}

export type AmountDue = {
  originalCents: number;
  fineCents: number;
  interestCents: number;
  totalCents: number;
  overdueDays: number;
};

export function amountDueCents(
  amountCents: number,
  dueDate: Date,
  now: Date,
): AmountDue {
  const days = overdueDays(dueDate, now);
  const fineCents = lateFineCents(amountCents, days);
  const interestCents = lateInterestCents(amountCents, days);
  return {
    originalCents: amountCents,
    fineCents,
    interestCents,
    totalCents: amountCents + fineCents + interestCents,
    overdueDays: days,
  };
}

export function amountDueForRow(
  row: Pick<
    BillingPaymentRow,
    "amountCents" | "dueDate" | "method" | "status" | "lateFeeWaived"
  >,
  now: Date,
): AmountDue {
  if (
    row.method !== "manual" ||
    row.status !== "pending" ||
    row.lateFeeWaived
  ) {
    return {
      originalCents: row.amountCents,
      fineCents: 0,
      interestCents: 0,
      totalCents: row.amountCents,
      overdueDays: overdueDays(row.dueDate, now),
    };
  }
  return amountDueCents(row.amountCents, row.dueDate, now);
}

export function isBlockedByOverdueDays(daysOverdue: number): boolean {
  return daysOverdue > OVERDUE_BLOCK_DAYS;
}

export function monthLabelPtBr(dueDate: Date): string {
  return dueDate.toLocaleDateString("pt-BR", {
    month: "long",
    year: "numeric",
    timeZone: "America/Sao_Paulo",
  });
}

export function monthlyDescription(plan: string, dueDate: Date): string {
  return `Mensalidade — ${planLabel(plan)} — ${monthLabelPtBr(dueDate)}`;
}

export async function getMonthlyChargeForCycle(
  tenantId: string,
  dueDate: Date,
): Promise<BillingPaymentRow | null> {
  const rows = await db
    .select()
    .from(billingPayments)
    .where(
      and(
        eq(billingPayments.tenantId, tenantId),
        eq(billingPayments.kind, "monthly"),
        eq(billingPayments.dueDate, dueDate),
      ),
    )
    .limit(1);
  return rows[0] ?? null;
}

export async function listBillingPayments(
  tenantId: string,
): Promise<BillingPaymentRow[]> {
  return db
    .select()
    .from(billingPayments)
    .where(eq(billingPayments.tenantId, tenantId))
    .orderBy(asc(billingPayments.dueDate));
}

export type BillingStatus = {
  currentMonthly: BillingPaymentRow | null;
  currentMonthlyDue: AmountDue | null;
  oldestOverdueDue: AmountDue | null;
  nextDueDate: Date;
  daysUntilDue: number;
  dueSoon: boolean;
  overdueDays: number;
  blocked: boolean;
  oldestOverdueDueDate: Date | null;
};

export async function getBillingStatus(
  tenant: typeof tenants.$inferSelect,
  now: Date,
): Promise<BillingStatus> {
  const cycle = currentMonthlyCycle(tenant.createdAt, now);
  const rows = await listBillingPayments(tenant.id);
  const currentMonthly =
    rows.find(
      (row) =>
        row.kind === "monthly" &&
        row.dueDate.getTime() === cycle.dueDate.getTime(),
    ) ?? null;
  const paidCurrent =
    currentMonthly !== null && currentMonthly.status === "paid";
  const todayParts = brtParts(now);
  const startOfToday = dayRangeBrt(
    todayParts.year,
    todayParts.month,
    todayParts.day,
  ).from;
  const pendingMonthlyOverdue = rows
    .filter(
      (row) =>
        row.kind === "monthly" &&
        row.status === "pending" &&
        row.dueDate.getTime() < startOfToday.getTime(),
    )
    .sort((a, b) => a.dueDate.getTime() - b.dueDate.getTime());
  const oldestOverdueDueDate =
    pendingMonthlyOverdue.length > 0
      ? pendingMonthlyOverdue[0].dueDate
      : null;
  const subscriptionActive =
    tenant.billingMethod === "recorrente" &&
    Boolean(tenant.mercadoPagoPreapprovalId);
  const overdue =
    cycle.exists && !paidCurrent && !subscriptionActive
      ? overdueDays(cycle.dueDate, now)
      : 0;
  const oldestOverdue =
    oldestOverdueDueDate === null
      ? 0
      : overdueDays(oldestOverdueDueDate, now);
  const blocked =
    isBlockedByOverdueDays(oldestOverdue) ||
    (cycle.exists &&
      !subscriptionActive &&
      isBlockedByOverdueDays(overdue) &&
      !paidCurrent);
  return {
    currentMonthly,
    currentMonthlyDue:
      currentMonthly === null
        ? null
        : amountDueForRow(currentMonthly, now),
    oldestOverdueDue:
      pendingMonthlyOverdue.length === 0
        ? null
        : amountDueForRow(pendingMonthlyOverdue[0], now),
    nextDueDate: cycle.dueDate,
    daysUntilDue: daysUntilDue(cycle.dueDate, now),
    dueSoon:
      tenant.billingMethod === "manual" &&
      isDueSoon(cycle.dueDate, now),
    overdueDays: Math.max(overdue, oldestOverdue),
    blocked,
    oldestOverdueDueDate,
  };
}

export async function isBillingBlocked(
  tenant: typeof tenants.$inferSelect,
  now: Date = new Date(),
): Promise<boolean> {
  if (tenant.billingMethod !== "manual") {
    const rows = await listBillingPayments(tenant.id);
    const pendingMonthlyOverdue = rows.filter(
      (row) =>
        row.kind === "monthly" &&
        row.status === "pending" &&
        isBlockedByOverdueDays(overdueDays(row.dueDate, now)),
    );
    return pendingMonthlyOverdue.length > 0;
  }
  const status = await getBillingStatus(tenant, now);
  return status.blocked;
}

export async function ensureMonthlyCharge(
  tenant: typeof tenants.$inferSelect,
  now: Date,
): Promise<BillingPaymentRow | null> {
  const cycle = currentMonthlyCycle(tenant.createdAt, now);
  const canCreate =
    tenant.billingMethod === "manual"
      ? shouldCreateMonthlyCharge(cycle.dueDate, now)
      : tenant.billingMethod === "recorrente" &&
        cycle.exists &&
        daysUntilDue(cycle.dueDate, now) < 0;
  if (!canCreate) {
    return null;
  }
  const existing = await getMonthlyChargeForCycle(
    tenant.id,
    cycle.dueDate,
  );
  if (existing) {
    return existing;
  }
  const amountCents = monthlyTotalCents(tenant);
  await db
    .insert(billingPayments)
    .values({
      tenantId: tenant.id,
      kind: "monthly",
      amountCents,
      method: "manual",
      status: "pending",
      dueDate: cycle.dueDate,
      description: monthlyDescription(tenant.plan, cycle.dueDate),
    })
    .onConflictDoNothing();
  return getMonthlyChargeForCycle(tenant.id, cycle.dueDate);
}

export type MpPaymentLike = {
  id: string;
  status: string;
  transaction_amount: number;
  external_reference: string | null;
  date_created?: string;
};

export type PaymentApplyOutcome =
  | "paid"
  | "already-paid"
  | "failed"
  | "amount-mismatch"
  | "ignored"
  | "unknown-reference";

export async function applyMpPayment(
  payment: MpPaymentLike,
): Promise<PaymentApplyOutcome> {
  const ref = payment.external_reference;
  if (!ref) {
    return "unknown-reference";
  }
  const byId = await db
    .select()
    .from(billingPayments)
    .where(eq(billingPayments.id, ref))
    .limit(1);
  if (byId.length > 0) {
    const row = byId[0];
    if (row.status === "paid") {
      return "already-paid";
    }
    if (payment.status === "approved") {
      const actualCents = Math.round(payment.transaction_amount * 100);
      const paidAt = new Date();
      const due = amountDueForRow(row, paidAt);
      if (actualCents < row.amountCents || actualCents > due.totalCents) {
        return "amount-mismatch";
      }
      await db
        .update(billingPayments)
        .set({
          status: "paid",
          amountCents: actualCents,
          paidAt,
          mercadoPagoId: payment.id,
        })
        .where(eq(billingPayments.id, row.id));
      return "paid";
    }
    if (
      payment.status === "rejected" ||
      payment.status === "cancelled" ||
      payment.status === "refunded" ||
      payment.status === "charged_back"
    ) {
      await db
        .update(billingPayments)
        .set({ status: "failed", mercadoPagoId: payment.id })
        .where(eq(billingPayments.id, row.id));
      return "failed";
    }
    return "ignored";
  }
  const tenantRows = await db
    .select()
    .from(tenants)
    .where(eq(tenants.id, ref))
    .limit(1);
  if (tenantRows.length === 0) {
    return "unknown-reference";
  }
  const tenant = tenantRows[0];
  const paidAt = payment.date_created
    ? new Date(payment.date_created)
    : new Date();
  const anchorDay = brtParts(tenant.createdAt).day;
  const paidParts = brtParts(paidAt);
  const dueDate = dueDateForCycle(anchorDay, paidParts.year, paidParts.month);
  if (payment.status !== "approved") {
    if (
      payment.status === "rejected" ||
      payment.status === "cancelled" ||
      payment.status === "refunded" ||
      payment.status === "charged_back"
    ) {
      const failedExisting = await getMonthlyChargeForCycle(
        tenant.id,
        dueDate,
      );
      if (!failedExisting) {
        await db
          .insert(billingPayments)
          .values({
            tenantId: tenant.id,
            kind: "monthly",
            amountCents: monthlyTotalCents(tenant),
            method: "recorrente",
            status: "pending",
            dueDate,
            description: monthlyDescription(tenant.plan, dueDate),
          })
          .onConflictDoNothing();
      }
      return "failed";
    }
    return "ignored";
  }
  const existing = await getMonthlyChargeForCycle(tenant.id, dueDate);
  const actualCents = Math.round(payment.transaction_amount * 100);
  if (existing) {
    if (existing.status === "paid") {
      return "already-paid";
    }
    await db
      .update(billingPayments)
      .set({
        status: "paid",
        amountCents: actualCents,
        paidAt,
        mercadoPagoId: payment.id,
      })
      .where(eq(billingPayments.id, existing.id));
    return "paid";
  }
  await db.insert(billingPayments).values({
    tenantId: tenant.id,
    kind: "monthly",
    amountCents: actualCents,
    method: "recorrente",
    status: "paid",
    mercadoPagoId: payment.id,
    dueDate,
    paidAt,
    description: monthlyDescription(tenant.plan, dueDate),
  });
  return "paid";
}

export type MpOrderLike = {
  id: string;
  status: string;
  status_detail?: string;
  total_amount: number;
  total_paid_amount: number;
  external_reference: string | null;
  last_updated_date?: string;
};

export function mapOrderToPayment(order: MpOrderLike): MpPaymentLike {
  let status = "pending";
  if (order.status === "processed") {
    status = "approved";
  } else if (order.status === "failed") {
    status = "rejected";
  } else if (order.status === "canceled") {
    status = "cancelled";
  } else if (order.status === "refunded") {
    status = "refunded";
  }
  return {
    id: order.id,
    status,
    transaction_amount: order.total_amount,
    external_reference: order.external_reference,
    date_created: order.last_updated_date,
  };
}

export async function applyMpOrder(
  order: MpOrderLike,
): Promise<PaymentApplyOutcome> {
  return applyMpPayment(mapOrderToPayment(order));
}

export async function confirmPreapprovalAuthorization(
  tenantId: string,
  preapprovalId: string,
): Promise<boolean> {
  try {
    const preapproval = await getPreapproval(preapprovalId);
    if (
      preapproval.status !== "authorized" ||
      preapproval.external_reference !== tenantId
    ) {
      return false;
    }
    const tenantRows = await db
      .select()
      .from(tenants)
      .where(eq(tenants.id, tenantId))
      .limit(1);
    if (tenantRows.length === 0) {
      return false;
    }
    const tenant = tenantRows[0];
    if (tenant.mercadoPagoPreapprovalId !== preapprovalId) {
      await db
        .update(tenants)
        .set({ mercadoPagoPreapprovalId: preapprovalId })
        .where(eq(tenants.id, tenantId));
    }
    return true;
  } catch (error) {
    console.error(
      "Falha ao confirmar autorização da assinatura no Mercado Pago:",
      error,
    );
    return false;
  }
}

export type MpPreapprovalLike = {
  id: string;
  status: string;
  external_reference: string | null;
};

export async function applyMpPreapproval(
  preapproval: MpPreapprovalLike,
): Promise<"ok" | "unknown-tenant"> {
  const ref = preapproval.external_reference;
  if (!ref) {
    return "unknown-tenant";
  }
  const tenantRows = await db
    .select()
    .from(tenants)
    .where(eq(tenants.id, ref))
    .limit(1);
  if (tenantRows.length === 0) {
    return "unknown-tenant";
  }
  const tenant = tenantRows[0];
  if (preapproval.status === "authorized") {
    if (tenant.mercadoPagoPreapprovalId !== preapproval.id) {
      await db
        .update(tenants)
        .set({ mercadoPagoPreapprovalId: preapproval.id })
        .where(eq(tenants.id, tenant.id));
    }
    return "ok";
  }
  if (
    preapproval.status === "cancelled" ||
    preapproval.status === "paused"
  ) {
    if (tenant.mercadoPagoPreapprovalId === preapproval.id) {
      await db
        .update(tenants)
        .set({ mercadoPagoPreapprovalId: null })
        .where(eq(tenants.id, tenant.id));
    }
    return "ok";
  }
  return "ok";
}
