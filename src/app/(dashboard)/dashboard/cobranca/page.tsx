import { getCurrentTenantRole, requireCurrentTenant } from "@/lib/auth";
import {
  amountDueForRow,
  confirmPreapprovalAuthorization,
  ensureMonthlyCharge,
  getBillingStatus,
  listBillingPayments,
  monthlyTotalCents,
  planLabel,
  type BillingPaymentRow,
} from "@/lib/billing";
import { formatCents } from "@/lib/money";
import { formatBrDate } from "@/lib/timezone";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  AuthorizeButton,
  CancelPreapprovalButton,
  PayButton,
} from "./billing-actions";

const cardClass =
  "border-0 bg-surface text-surface-foreground shadow-lg shadow-black/20";

function statusLabel(status: BillingPaymentRow["status"]): string {
  switch (status) {
    case "pending":
      return "Pendente";
    case "paid":
      return "Paga";
    case "failed":
      return "Falhou";
    case "cancelled":
      return "Cancelada";
    default:
      return status;
  }
}

function kindLabel(kind: BillingPaymentRow["kind"]): string {
  return kind === "monthly" ? "Mensalidade" : "Implementação";
}

function preapprovalIdFromParams(params: {
  preapproval_id?: string;
  assinatura?: string;
}): string | null {
  if (params.preapproval_id) {
    return params.preapproval_id;
  }
  const malformed = params.assinatura?.split("?preapproval_id=")[1];
  if (!malformed) {
    return null;
  }
  return malformed.split("&")[0] ?? null;
}

export default async function BillingPage({
  searchParams,
}: {
  searchParams: Promise<{
    pagamento?: string;
    assinatura?: string;
    preapproval_id?: string;
  }>;
}) {
  const tenant = await requireCurrentTenant();
  const role = await getCurrentTenantRole();
  const params = await searchParams;
  if (role !== "owner") {
    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-2xl font-semibold">Cobrança</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Mensalidade do Codaria SaaS e cobranças de implantação.
          </p>
        </div>
        <Card className={cardClass}>
          <CardContent className="px-4 py-12 text-center">
            <p className="font-medium">
              Só o dono do estabelecimento pode ver e gerenciar a cobrança.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }
  const now = new Date();
  await ensureMonthlyCharge(tenant, now);
  const preapprovalId = preapprovalIdFromParams(params);
  const subscriptionConfirmed =
    preapprovalId !== null
      ? await confirmPreapprovalAuthorization(tenant.id, preapprovalId)
      : false;
  const subscriptionActive =
    Boolean(tenant.mercadoPagoPreapprovalId) || subscriptionConfirmed;
  const status = await getBillingStatus(tenant, now);
  const payments = await listBillingPayments(tenant.id);
  const pendingPayments = payments.filter((row) => row.status === "pending");
  const pendingWithDue = pendingPayments.map((row) => ({
    row,
    due: amountDueForRow(row, now),
  }));
  const overdueDue =
    status.oldestOverdueDue ?? status.currentMonthlyDue;
  const totalCents = monthlyTotalCents(tenant);
  const pagamento = params.pagamento;
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-semibold">Cobrança</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Mensalidade do Codaria SaaS e cobranças de implantação.
        </p>
      </div>
      {pagamento === "aprovado" && (
        <p className="rounded-md bg-emerald-400/10 px-3 py-2 text-sm text-emerald-300">
          Pagamento aprovado. O comprovante aparece no histórico abaixo.
        </p>
      )}
      {pagamento === "falhou" && (
        <p className="rounded-md bg-red-400/10 px-3 py-2 text-sm text-red-300">
          O pagamento não foi concluído. Tente pagar de novo abaixo.
        </p>
      )}
      {pagamento === "pendente" && (
        <p className="rounded-md bg-amber-400/10 px-3 py-2 text-sm text-amber-300">
          O pagamento está pendente de confirmação no Mercado Pago. Assim que
          confirmar, ele aparece como pago no histórico.
        </p>
      )}
      {subscriptionConfirmed && (
        <p className="rounded-md bg-emerald-400/10 px-3 py-2 text-sm text-emerald-300">
          Assinatura autorizada. A mensalidade passa a ser cobrada
          automaticamente no cartão todo mês.
        </p>
      )}
      {tenant.billingMethod === "manual" &&
        status.dueSoon &&
        !status.blocked &&
        status.overdueDays === 0 && (
          <p className="rounded-md bg-amber-400/10 px-3 py-2 text-sm text-amber-300">
            {status.daysUntilDue === 0
              ? "A mensalidade vence hoje."
              : status.daysUntilDue === 1
                ? "A mensalidade vence amanhã."
                : `A mensalidade vence em ${status.daysUntilDue} dias.`}{" "}
            Pague antes do vencimento para evitar a multa de 2% e os juros
            de 1% ao mês.
          </p>
        )}
      {status.blocked && (
        <p className="rounded-md bg-red-400/10 px-3 py-2 text-sm font-medium text-red-300">
          Mensalidade atrasada há {status.overdueDays} dias. O acesso ao
          restante do sistema está bloqueado até o pagamento da mensalidade
          atrasada.
        </p>
      )}
      {!status.blocked && status.overdueDays > 0 && (
        <p className="rounded-md bg-amber-400/10 px-3 py-2 text-sm text-amber-300">
          Mensalidade atrasada há {status.overdueDays}{" "}
          {status.overdueDays === 1 ? "dia" : "dias"}.
          {tenant.billingMethod === "manual" &&
            overdueDue !== null &&
            overdueDue.totalCents > overdueDue.originalCents && (
              <>
                {" "}
                Valor atual: {formatCents(overdueDue.totalCents)} (original{" "}
                {formatCents(overdueDue.originalCents)} + multa{" "}
                {formatCents(overdueDue.fineCents)} + juros{" "}
                {formatCents(overdueDue.interestCents)}).
              </>
            )}{" "}
          O acesso ao sistema é bloqueado quando o atraso superar 15 dias.
        </p>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        <Card className={cardClass}>
          <CardHeader>
            <CardTitle className="text-sm font-medium text-gray-400">
              Seu plano
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <p>
              <span className="text-gray-400">Plano: </span>
              {planLabel(tenant.plan)}
            </p>
            <p>
              <span className="text-gray-400">WhatsApp: </span>
              {tenant.whatsappEnabled ? "Ativo (R$ 49,00/mês)" : "Inativo"}
            </p>
            <p>
              <span className="text-gray-400">Banco de dados: </span>
              {tenant.dbMode === "shared"
                ? "Compartilhado (acréscimo de R$ 230,00/mês)"
                : "Dedicado"}
            </p>
            <p>
              <span className="text-gray-400">Método: </span>
              {tenant.billingMethod === "recorrente"
                ? "Recorrente (assinatura no cartão)"
                : "Manual (Pix/cartão todo mês)"}
            </p>
            <p className="text-base font-semibold">
              Total mensal: {formatCents(totalCents)}
            </p>
            <p>
              <span className="text-gray-400">Próximo vencimento: </span>
              {formatBrDate(status.nextDueDate)}
            </p>
          </CardContent>
        </Card>
        {tenant.billingMethod === "recorrente" && (
          <Card className={cardClass}>
            <CardHeader>
              <CardTitle className="text-sm font-medium text-gray-400">
                Assinatura no cartão
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              {subscriptionActive ? (
                <>
                  <p>
                    Assinatura ativa. A mensalidade é cobrada
                    automaticamente no cartão todo mês, no valor de{" "}
                    {formatCents(totalCents)}.
                  </p>
                  <p className="text-gray-400">
                    Se o plano ou os módulos mudarem, a assinatura é
                    cancelada e você precisa autorizar de novo com o novo
                    valor.
                  </p>
                  <CancelPreapprovalButton />
                </>
              ) : (
                <>
                  <p>
                    Nenhuma assinatura ativa. Autorize a cobrança
                    recorrente no cartão para não precisar pagar todo mês.
                  </p>
                  <AuthorizeButton />
                </>
              )}
            </CardContent>
          </Card>
        )}
      </div>
      <Card className={`overflow-hidden ${cardClass}`}>
        <CardHeader>
          <CardTitle className="text-sm font-medium text-gray-400">
            Cobranças pendentes
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {pendingPayments.length === 0 ? (
            <div className="px-4 py-12 text-center">
              <p className="font-medium">Nenhuma cobrança no momento</p>
              <p className="mt-1 text-sm text-gray-400">
                A próxima mensalidade vence em{" "}
                {formatBrDate(status.nextDueDate)}.
              </p>
            </div>
          ) : (
            <Table className="w-full text-sm">
              <TableHeader>
                <TableRow className="border-b border-white/10 text-left text-xs uppercase tracking-wide text-gray-400">
                  <TableHead className="px-4 py-3 font-medium">
                    Tipo
                  </TableHead>
                  <TableHead className="px-4 py-3 font-medium">
                    Descrição
                  </TableHead>
                  <TableHead className="px-4 py-3 font-medium">
                    Vencimento
                  </TableHead>
                  <TableHead className="px-4 py-3 font-medium">
                    Valor
                  </TableHead>
                  <TableHead className="px-4 py-3 text-right font-medium" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {pendingWithDue.map(({ row, due }) => (
                  <TableRow
                    key={row.id}
                    className="border-b border-white/10 last:border-0"
                  >
                    <TableCell className="px-4 py-3">
                      {kindLabel(row.kind)}
                    </TableCell>
                    <TableCell className="px-4 py-3">
                      <p className="font-medium text-white">
                        {row.description}
                      </p>
                    </TableCell>
                    <TableCell className="px-4 py-3">
                      {formatBrDate(row.dueDate)}
                    </TableCell>
                    <TableCell className="px-4 py-3">
                      {formatCents(due.totalCents)}
                      {due.totalCents > due.originalCents && (
                        <p className="mt-0.5 text-xs text-gray-400">
                          Original {formatCents(due.originalCents)}
                          {due.fineCents > 0 && (
                            <> + multa {formatCents(due.fineCents)}</>
                          )}
                          {due.interestCents > 0 && (
                            <> + juros {formatCents(due.interestCents)}</>
                          )}
                        </p>
                      )}
                    </TableCell>
                    <TableCell className="px-4 py-3 text-right">
                      <PayButton paymentId={row.id} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
      <Card className={`overflow-hidden ${cardClass}`}>
        <CardHeader>
          <CardTitle className="text-sm font-medium text-gray-400">
            Histórico de pagamentos
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {payments.length === 0 ? (
            <div className="px-4 py-12 text-center">
              <p className="font-medium">Nenhum pagamento registrado ainda</p>
              <p className="mt-1 text-sm text-gray-400">
                Pagamentos aprovados no Mercado Pago entram aqui assim que o
                webhook confirma.
              </p>
            </div>
          ) : (
            <Table className="w-full text-sm">
              <TableHeader>
                <TableRow className="border-b border-white/10 text-left text-xs uppercase tracking-wide text-gray-400">
                  <TableHead className="px-4 py-3 font-medium">
                    Tipo
                  </TableHead>
                  <TableHead className="px-4 py-3 font-medium">
                    Descrição
                  </TableHead>
                  <TableHead className="px-4 py-3 font-medium">
                    Vencimento
                  </TableHead>
                  <TableHead className="px-4 py-3 font-medium">
                    Valor
                  </TableHead>
                  <TableHead className="px-4 py-3 font-medium">
                    Status
                  </TableHead>
                  <TableHead className="px-4 py-3 font-medium">
                    Pago em
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {payments.map((row) => (
                  <TableRow
                    key={row.id}
                    className="border-b border-white/10 last:border-0"
                  >
                    <TableCell className="px-4 py-3">
                      {kindLabel(row.kind)}
                    </TableCell>
                    <TableCell className="px-4 py-3">
                      <p className="font-medium text-white">
                        {row.description}
                      </p>
                    </TableCell>
                    <TableCell className="px-4 py-3">
                      {formatBrDate(row.dueDate)}
                    </TableCell>
                    <TableCell className="px-4 py-3">
                      {formatCents(row.amountCents)}
                    </TableCell>
                    <TableCell className="px-4 py-3">
                      {statusLabel(row.status)}
                    </TableCell>
                    <TableCell className="px-4 py-3">
                      {row.paidAt ? formatBrDate(row.paidAt) : "—"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
