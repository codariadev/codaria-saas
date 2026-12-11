import Link from "next/link";
import { formatCents } from "@/lib/money";
import {
  getTransactionsSummary,
  listTransactions,
  type TenantRow,
} from "@/lib/finance";
import PaginationControls from "@/components/pagination-controls";
import {
  PAGE_SIZE,
  clampPage,
  pageCount,
  pageOffset,
  parsePageParam,
} from "@/lib/pagination";
import { formatBrDayHeading, todayRangeBrt } from "@/lib/timezone";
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

export default async function DailyCash({
  tenant,
  canDeleteTransactions = true,
  pageParam,
}: {
  tenant: TenantRow;
  canDeleteTransactions?: boolean;
  pageParam?: string;
}) {
  const { from, to } = todayRangeBrt();
  const summary = await getTransactionsSummary(tenant, from, to);
  const total = summary.incomeCount + summary.expenseCount;
  const page = clampPage(parsePageParam(pageParam), total);
  const rows = await listTransactions(tenant, from, to, {
    limit: PAGE_SIZE,
    offset: pageOffset(page),
  });
  const {
    incomeCents,
    expenseCents,
    incomeCount,
    expenseCount,
    balanceCents,
  } = summary;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold">Financeiro</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Caixa do dia — {formatBrDayHeading(from)}.
          </p>
        </div>
        <Link
          href="/dashboard/financeiro/novo"
          className="inline-flex h-9 shrink-0 items-center rounded-xl bg-brand px-4 text-sm font-semibold text-brand-foreground hover:bg-brand/90"
        >
          Novo lançamento
        </Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="border-0 bg-surface text-surface-foreground shadow-lg shadow-black/20">
          <CardHeader>
            <CardTitle className="text-sm font-medium text-gray-400">
              Receitas do dia
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold text-emerald-300">
              {formatCents(incomeCents)}
            </p>
            <p className="mt-1 text-xs text-gray-400">
              {incomeCount}{" "}
              {incomeCount === 1 ? "lançamento" : "lançamentos"}
            </p>
          </CardContent>
        </Card>

        <Card className="border-0 bg-surface text-surface-foreground shadow-lg shadow-black/20">
          <CardHeader>
            <CardTitle className="text-sm font-medium text-gray-400">
              Despesas do dia
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold text-red-300">
              {formatCents(expenseCents)}
            </p>
            <p className="mt-1 text-xs text-gray-400">
              {expenseCount}{" "}
              {expenseCount === 1 ? "lançamento" : "lançamentos"}
            </p>
          </CardContent>
        </Card>

        <Card className="border-0 bg-surface text-surface-foreground shadow-lg shadow-black/20">
          <CardHeader>
            <CardTitle className="text-sm font-medium text-gray-400">
              Saldo do dia
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p
              className={
                balanceCents >= 0
                  ? "text-2xl font-semibold text-emerald-300"
                  : "text-2xl font-semibold text-red-300"
              }
            >
              {formatCents(balanceCents)}
            </p>
            <p className="mt-1 text-xs text-gray-400">
              Receitas menos despesas de hoje.
            </p>
          </CardContent>
        </Card>
      </div>

      <Card className="overflow-hidden border-0 bg-surface text-surface-foreground shadow-lg shadow-black/20">
        <CardContent className="p-0">
          {total === 0 ? (
            <div className="px-4 py-12 text-center">
              <p className="font-medium">Nenhum lançamento hoje</p>
              <p className="mt-1 text-sm text-gray-400">
                Registre uma receita avulsa ou uma despesa para começar o
                caixa do dia.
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
                    <TableCell className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        {canDeleteTransactions && !row.appointmentId && (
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
        page={page}
        totalPages={pageCount(total)}
      />
    </div>
  );
}
