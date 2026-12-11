import Link from "next/link";
import { isReceptionistModeActive, requireCurrentTenant } from "@/lib/auth";
import { formatCents } from "@/lib/money";
import { getMonthlySummary, listTransactions } from "@/lib/finance";
import PaginationControls from "@/components/pagination-controls";
import {
  PAGE_SIZE,
  clampPage,
  pageCount,
  pageOffset,
  parsePageParam,
} from "@/lib/pagination";
import {
  currentMonthBrt,
  formatBrDate,
  monthRangeBrt,
} from "@/lib/timezone";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import TransactionActions from "./transaction-actions";
import DailyCash from "./daily-cash";
import { effectiveFinanceScope } from "@/lib/receptionist";

function parseMonthParam(raw: string | undefined): {
  year: number;
  month: number;
} {
  const now = currentMonthBrt();
  const fallback = { year: now.year, month: now.month };
  if (!raw) return fallback;
  const match = /^(\d{4})-(\d{2})$/.exec(raw);
  if (!match) return fallback;
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12) return fallback;
  return { year, month };
}

function monthParam(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, "0")}`;
}

function shiftMonth(
  year: number,
  month: number,
  delta: number,
): { year: number; month: number } {
  const date = new Date(year, month - 1 + delta, 1);
  return { year: date.getFullYear(), month: date.getMonth() + 1 };
}

function monthLabel(year: number, month: number): string {
  const label = new Date(year, month - 1, 1).toLocaleDateString("pt-BR", {
    month: "long",
    year: "numeric",
  });
  return label.charAt(0).toUpperCase() + label.slice(1);
}

function formatDate(date: Date): string {
  return formatBrDate(date);
}

export default async function FinancePage({
  searchParams,
}: {
  searchParams: Promise<{ mes?: string; page?: string }>;
}) {
  const tenant = await requireCurrentTenant();
  const receptionistMode = await isReceptionistModeActive();
  const { mes, page: pageParam } = await searchParams;
  const { year, month } = parseMonthParam(mes);

  if (!tenant.financeEnabled) {
    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-2xl font-semibold">Financeiro</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Receitas, despesas e comissões do estabelecimento.
          </p>
        </div>

        <Card className="border-0 bg-surface text-surface-foreground shadow-lg shadow-black/20">
          <CardContent className="px-4 py-12 text-center">
            <p className="font-medium">
              O módulo Financeiro não está incluído no plano deste
              estabelecimento
            </p>
            <p className="mt-1 text-sm text-gray-400">
              Quem define os módulos é o Lucas, na hora da contratação do
              sistema. Fale com ele para incluir o Financeiro no seu plano.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (effectiveFinanceScope(tenant.plan, receptionistMode) === "daily") {
    return (
      <DailyCash
        tenant={tenant}
        canDeleteTransactions={!receptionistMode}
        pageParam={pageParam}
      />
    );
  }

  const { from, to } = monthRangeBrt(year, month);
  const summary = await getMonthlySummary(tenant, year, month);
  const total = summary.incomeCount + summary.expenseCount;
  const page = clampPage(parsePageParam(pageParam), total);
  const rows = await listTransactions(tenant, from, to, {
    limit: PAGE_SIZE,
    offset: pageOffset(page),
  });

  const prev = shiftMonth(year, month, -1);
  const next = shiftMonth(year, month, 1);
  const prevParam = monthParam(prev.year, prev.month);
  const nextParam = monthParam(next.year, next.month);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold">Financeiro</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {total === 0
              ? `Nenhum lançamento em ${monthLabel(year, month)}.`
              : `${total} ${total === 1 ? "lançamento" : "lançamentos"} em ${monthLabel(year, month)}.`}
          </p>
        </div>
        <Link
          href="/dashboard/financeiro/novo"
          className="inline-flex h-9 shrink-0 items-center rounded-xl bg-brand px-4 text-sm font-semibold text-brand-foreground hover:bg-brand/90"
        >
          Novo lançamento
        </Link>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1">
          <Link
            href={`/dashboard/financeiro?mes=${prevParam}`}
            aria-label="Mês anterior"
            className="rounded-lg px-3 py-1.5 text-sm font-medium text-gray-500 hover:bg-white/5 hover:text-black"
          >
            ←
          </Link>
          <Link
            href="/dashboard/financeiro"
            className="rounded-lg px-3 py-1.5 text-sm font-medium text-gray-500 hover:bg-white/5 hover:text-black"
          >
            Este mês
          </Link>
          <Link
            href={`/dashboard/financeiro?mes=${nextParam}`}
            aria-label="Próximo mês"
            className="rounded-lg px-3 py-1.5 text-sm font-medium text-gray-500 hover:bg-white/5 hover:text-black"
          >
            →
          </Link>
        </div>
        <p className="text-sm font-medium text-white">
          {monthLabel(year, month)}
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="border-0 bg-surface text-surface-foreground shadow-lg shadow-black/20">
          <CardHeader>
            <CardTitle className="text-sm font-medium text-gray-400">
              Receitas
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold text-emerald-300">
              {formatCents(summary.incomeCents)}
            </p>
            <p className="mt-1 text-xs text-gray-400">
              {summary.incomeCount}{" "}
              {summary.incomeCount === 1 ? "lançamento" : "lançamentos"}
            </p>
          </CardContent>
        </Card>

        <Card className="border-0 bg-surface text-surface-foreground shadow-lg shadow-black/20">
          <CardHeader>
            <CardTitle className="text-sm font-medium text-gray-400">
              Despesas
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold text-red-300">
              {formatCents(summary.expenseCents)}
            </p>
            <p className="mt-1 text-xs text-gray-400">
              {summary.expenseCount}{" "}
              {summary.expenseCount === 1 ? "lançamento" : "lançamentos"}
            </p>
          </CardContent>
        </Card>

        <Card className="border-0 bg-surface text-surface-foreground shadow-lg shadow-black/20">
          <CardHeader>
            <CardTitle className="text-sm font-medium text-gray-400">
              Saldo
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p
              className={
                summary.balanceCents >= 0
                  ? "text-2xl font-semibold text-emerald-300"
                  : "text-2xl font-semibold text-red-300"
              }
            >
              {formatCents(summary.balanceCents)}
            </p>
            <p className="mt-1 text-xs text-gray-400">
              Receitas menos despesas do mês.
            </p>
          </CardContent>
        </Card>

        <Card className="border-0 bg-surface text-surface-foreground shadow-lg shadow-black/20">
          <CardHeader>
            <CardTitle className="text-sm font-medium text-gray-400">
              Comissões a pagar
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold text-white">
              {formatCents(summary.commissionCents)}
            </p>
            <p className="mt-1 text-xs text-gray-400">
              Soma das comissões do mês.
            </p>
          </CardContent>
        </Card>
      </div>

      <Card className="overflow-hidden border-0 bg-surface text-surface-foreground shadow-lg shadow-black/20">
        <CardContent className="p-0">
          {total === 0 ? (
            <div className="px-4 py-12 text-center">
              <p className="font-medium">Nenhum lançamento neste mês</p>
              <p className="mt-1 text-sm text-gray-400">
                Registre uma receita avulsa ou uma despesa para começar.
              </p>
              <Link
                href="/dashboard/financeiro/novo"
                className="mt-4 inline-flex h-9 items-center rounded-xl bg-brand px-4 text-sm font-semibold text-brand-foreground hover:bg-brand/90"
              >
                Criar lançamento
              </Link>
            </div>
          ) : (
            <Table className="w-full text-sm">
              <TableHeader>
                <TableRow className="border-b border-white/10 text-left text-xs uppercase tracking-wide text-gray-400">
                  <TableHead className="px-4 py-3 font-medium">
                    Data
                  </TableHead>
                  <TableHead className="px-4 py-3 font-medium">
                    Descrição
                  </TableHead>
                  <TableHead className="hidden px-4 py-3 font-medium md:table-cell">
                    Profissional
                  </TableHead>
                  <TableHead className="px-4 py-3 font-medium">
                    Tipo
                  </TableHead>
                  <TableHead className="px-4 py-3 text-right font-medium">
                    Valor
                  </TableHead>
                  <TableHead className="hidden px-4 py-3 text-right font-medium md:table-cell">
                    Comissão
                  </TableHead>
                  <TableHead className="px-4 py-3 text-right font-medium">
                    Ações
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow
                    key={row.id}
                    className="border-b border-white/10 last:border-0"
                  >
                    <TableCell className="whitespace-nowrap px-4 py-3">
                      <p className="font-medium text-white">
                        {formatDate(row.date)}
                      </p>
                    </TableCell>
                    <TableCell className="px-4 py-3">
                      <p className="font-medium text-white">
                        {row.description}
                      </p>
                      {row.category && (
                        <p className="mt-0.5 text-xs text-gray-400">
                          {row.category}
                        </p>
                      )}
                    </TableCell>
                    <TableCell className="hidden px-4 py-3 md:table-cell">
                      <p className="text-gray-300">
                        {row.professionalName ?? "—"}
                      </p>
                    </TableCell>
                    <TableCell className="px-4 py-3">
                      <span
                        className={
                          row.type === "income"
                            ? "rounded-full bg-emerald-400/15 px-2 py-0.5 text-xs font-medium text-emerald-300"
                            : "rounded-full bg-red-400/15 px-2 py-0.5 text-xs font-medium text-red-300"
                        }
                      >
                        {row.type === "income" ? "Receita" : "Despesa"}
                      </span>
                    </TableCell>
                    <TableCell className="px-4 py-3 text-right">
                      <p
                        className={
                          row.type === "income"
                            ? "font-medium text-emerald-300"
                            : "font-medium text-red-300"
                        }
                      >
                        {row.type === "income" ? "+" : "−"}{" "}
                        {formatCents(row.amountCents)}
                      </p>
                    </TableCell>
                    <TableCell className="hidden px-4 py-3 text-right md:table-cell">
                      {row.type === "income" &&
                      row.commissionCents !== null ? (
                        <>
                          <p className="font-medium text-white">
                            {formatCents(row.commissionCents)}
                          </p>
                          <p className="mt-0.5 text-xs text-gray-400">
                            {row.commissionPercent}%
                          </p>
                        </>
                      ) : (
                        <p className="text-gray-400">—</p>
                      )}
                    </TableCell>
                    <TableCell className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        {!row.appointmentId && (
                          <TransactionActions id={row.id} />
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <PaginationControls
        basePath="/dashboard/financeiro"
        params={{ mes: monthParam(year, month) }}
        page={page}
        totalPages={pageCount(total)}
      />
    </div>
  );
}
