import Link from "next/link";
import type { tenants } from "@/db/schema";
import { getCurrentTenantRole } from "@/lib/auth";
import { getBillingStatus } from "@/lib/billing";
import { formatCents } from "@/lib/money";
import { formatBrDate } from "@/lib/timezone";

export default async function BillingAlert({
  tenant,
}: {
  tenant: typeof tenants.$inferSelect;
}) {
  if (tenant.billingMethod !== "manual") {
    return null;
  }
  const role = await getCurrentTenantRole();
  if (role !== "owner") {
    return null;
  }
  const now = new Date();
  const status = await getBillingStatus(tenant, now);
  if (status.blocked || (!status.dueSoon && status.overdueDays === 0)) {
    return null;
  }
  const due = status.oldestOverdueDue ?? status.currentMonthlyDue;
  return (
    <p className="mb-4 rounded-md bg-amber-400/10 px-3 py-2 text-sm text-amber-300">
      {status.overdueDays > 0 ? (
        <>
          Mensalidade atrasada há {status.overdueDays}{" "}
          {status.overdueDays === 1 ? "dia" : "dias"}
          {due !== null && due.totalCents > due.originalCents && (
            <>
              {" — "}valor atual {formatCents(due.totalCents)} (original{" "}
              {formatCents(due.originalCents)} + multa{" "}
              {formatCents(due.fineCents)} + juros{" "}
              {formatCents(due.interestCents)})
            </>
          )}
          .{" "}
        </>
      ) : status.daysUntilDue === 0 ? (
        <>A mensalidade vence hoje. </>
      ) : status.daysUntilDue === 1 ? (
        <>A mensalidade vence amanhã. </>
      ) : (
        <>
          A mensalidade vence em {status.daysUntilDue} dias (
          {formatBrDate(status.nextDueDate)}).{" "}
        </>
      )}
      <Link href="/dashboard/cobranca" className="font-medium underline">
        Ver cobrança
      </Link>
    </p>
  );
}
