import Link from "next/link";
import { redirect } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { requireCurrentTenant } from "@/lib/auth";
import { getTenantDb } from "@/lib/tenant-db";
import { getSaleAppointment } from "@/lib/appointments";
import { clients, products, transactions } from "@/db/schema";
import { brtParts, formatBrDayHeading, formatBrTime } from "@/lib/timezone";
import { Card, CardContent } from "@/components/ui/card";
import PdvForm from "./pdv-form";

export default async function PdvPage({
  searchParams,
}: {
  searchParams: Promise<{ appointmentId?: string }>;
}) {
  const tenant = await requireCurrentTenant();
  const { appointmentId } = await searchParams;
  const tenantDb = getTenantDb(tenant);

  const allProducts = await tenantDb
    .select({
      id: products.id,
      name: products.name,
      priceCents: products.priceCents,
      quantity: products.quantity,
    })
    .from(products)
    .where(eq(products.tenantId, tenant.id))
    .orderBy(asc(products.name));

  if (!appointmentId) {
    if (!tenant.financeEnabled || !tenant.pdvEnabled) redirect("/dashboard");
    const allClients = await tenantDb
      .select({
        id: clients.id,
        name: clients.name,
      })
      .from(clients)
      .where(eq(clients.tenantId, tenant.id))
      .orderBy(asc(clients.name));
    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-2xl font-semibold">PDV</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Venda avulsa de produtos, sem agendamento.
          </p>
        </div>
        <PdvForm mode="standalone" products={allProducts} clients={allClients} />
      </div>
    );
  }

  if (!tenant.financeEnabled || !tenant.pdvEnabled) redirect("/dashboard/agendamentos");

  const sale = await getSaleAppointment(tenant, appointmentId);
  if (!sale || sale.status !== "completed") {
    redirect("/dashboard/agendamentos");
  }

  const [existing] = await tenantDb
    .select({ id: transactions.id })
    .from(transactions)
    .where(eq(transactions.appointmentId, appointmentId));

  const { year, month, day } = brtParts(sale.startsAt);
  const dayParam = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  const dateLabel = `${formatBrDayHeading(sale.startsAt)} às ${formatBrTime(sale.startsAt)}`;

  if (existing) {
    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-2xl font-semibold">PDV</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {sale.clientName} — {sale.serviceName} — {dateLabel}
          </p>
        </div>
        <Card className="border-0 bg-surface text-surface-foreground shadow-lg shadow-black/20">
          <CardContent className="px-4 py-12 text-center">
            <p className="font-medium">Venda já finalizada</p>
            <p className="mt-1 text-sm text-gray-400">
              A venda deste agendamento já foi registrada no Financeiro. Não
              é possível finalizá-la novamente.
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <Link
                href="/dashboard/financeiro"
                className="inline-flex h-9 items-center rounded-xl bg-brand px-4 text-sm font-semibold text-brand-foreground hover:bg-brand/90"
              >
                Ver no Financeiro
              </Link>
              <Link
                href={`/dashboard/agendamentos?data=${dayParam}`}
                className="inline-flex h-9 items-center rounded-xl border border-white/10 bg-white/5 px-4 text-sm font-medium text-gray-300 hover:bg-white/10"
              >
                Voltar para Agendamentos
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-semibold">PDV</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Finalize a venda do agendamento concluído.
        </p>
      </div>
      <PdvForm
        mode="appointment"
        appointmentId={sale.id}
        clientName={sale.clientName}
        serviceName={sale.serviceName}
        servicePriceCents={sale.servicePriceCents}
        professionalName={sale.professionalName}
        dateLabel={dateLabel}
        dayParam={dayParam}
        products={allProducts}
      />
    </div>
  );
}
