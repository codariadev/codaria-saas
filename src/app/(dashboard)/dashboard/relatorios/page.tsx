import Link from "next/link";
import { requireCurrentTenant } from "@/lib/auth";
import { formatCents } from "@/lib/money";
import {
  getCommissionsToPay,
  getMonthlySummary,
  getRevenueByService,
} from "@/lib/finance";
import { currentMonthBrt, monthRangeBrt } from "@/lib/timezone";
import { canAccessReports } from "@/lib/plans";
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

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ mes?: string }>;
}) {
  const tenant = await requireCurrentTenant();
  const { mes } = await searchParams;
  const { year, month } = parseMonthParam(mes);

  if (!tenant.financeEnabled) {
    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-2xl font-semibold">Relatórios</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Comissões a pagar e receita por serviço.
          </p>
        </div>

        <Card className="border-0 bg-surface text-surface-foreground shadow-lg shadow-black/20">
          <CardContent className="px-4 py-12 text-center">
            <p className="font-medium">
              Os relatórios fazem parte do módulo Financeiro, que não está
              incluído no plano deste estabelecimento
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

  if (!canAccessReports(tenant.plan)) {
    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-2xl font-semibold">Relatórios</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Comissões a pagar e receita por serviço.
          </p>
        </div>

        <Card className="border-0 bg-surface text-surface-foreground shadow-lg shadow-black/20">
          <CardContent className="px-4 py-12 text-center">
            <p className="font-medium">
              Os Relatórios fazem parte do plano Profissional
            </p>
            <p className="mt-1 text-sm text-gray-400">
              No plano Essencial o Financeiro é o caixa do dia. Fale com o
              Lucas para subir para o Profissional e liberar os
              Relatórios.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const { from, to } = monthRangeBrt(year, month);
  const summary = await getMonthlySummary(tenant, year, month);
  const commissions = await getCommissionsToPay(tenant, from, to);
  const byService = await getRevenueByService(tenant, from, to);

  const prev = shiftMonth(year, month, -1);
  const next = shiftMonth(year, month, 1);
  const prevParam = monthParam(prev.year, prev.month);
  const nextParam = monthParam(next.year, next.month);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-semibold">Relatórios</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Comissões a pagar e receita por serviço.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1">
          <Link
            href={`/dashboard/relatorios?mes=${prevParam}`}
            aria-label="Mês anterior"
            className="rounded-lg px-3 py-1.5 text-sm font-medium text-gray-500 hover:bg-white/5 hover:text-black"
          >
            ←
          </Link>
          <Link
            href="/dashboard/relatorios"
            className="rounded-lg px-3 py-1.5 text-sm font-medium text-gray-500 hover:bg-white/5 hover:text-black"
          >
            Este mês
          </Link>
          <Link
            href={`/dashboard/relatorios?mes=${nextParam}`}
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

      <div className="grid gap-4 sm:grid-cols-3">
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
      </div>

      <Card className="overflow-hidden border-0 bg-surface text-surface-foreground shadow-lg shadow-black/20">
        <CardHeader>
          <CardTitle>Comissões a pagar</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {!tenant.commissionEnabled && (
            <p className="mx-4 mt-1 rounded-md bg-amber-400/10 px-3 py-2 text-sm text-amber-300">
              A comissão está desligada neste estabelecimento.
            </p>
          )}
          {commissions.length === 0 ? (
            <div className="px-4 py-12 text-center">
              <p className="font-medium">Nenhuma comissão neste mês</p>
              <p className="mt-1 text-sm text-gray-400">
                Conclua agendamentos para gerar comissões.
              </p>
            </div>
          ) : (
            <Table className="w-full text-sm">
              <TableHeader>
                <TableRow className="border-b border-white/10 text-left text-xs uppercase tracking-wide text-gray-400">
                  <TableHead className="px-4 py-3 font-medium">
                    Profissional
                  </TableHead>
                  <TableHead className="px-4 py-3 text-right font-medium">
                    Atendimentos
                  </TableHead>
                  <TableHead className="px-4 py-3 text-right font-medium">
                    Receita
                  </TableHead>
                  <TableHead className="px-4 py-3 text-right font-medium">
                    Comissão
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {commissions.map((row) => (
                  <TableRow
                    key={row.professionalId}
                    className="border-b border-white/10 last:border-0"
                  >
                    <TableCell className="px-4 py-3">
                      <p className="font-medium text-white">
                        {row.professionalName}
                      </p>
                    </TableCell>
                    <TableCell className="px-4 py-3 text-right">
                      <p className="text-gray-300">
                        {row.appointmentsCount}
                      </p>
                    </TableCell>
                    <TableCell className="px-4 py-3 text-right">
                      <p className="font-medium text-white">
                        {formatCents(row.revenueCents)}
                      </p>
                    </TableCell>
                    <TableCell className="px-4 py-3 text-right">
                      <p className="font-medium text-emerald-300">
                        {formatCents(row.commissionCents)}
                      </p>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card className="overflow-hidden border-0 bg-surface text-surface-foreground shadow-lg shadow-black/20">
        <CardHeader>
          <CardTitle>Receita por serviço</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {byService.length === 0 ? (
            <div className="px-4 py-12 text-center">
              <p className="font-medium">Nenhuma receita neste mês</p>
              <p className="mt-1 text-sm text-gray-400">
                Conclua agendamentos ou registre receitas avulsas.
              </p>
            </div>
          ) : (
            <Table className="w-full text-sm">
              <TableHeader>
                <TableRow className="border-b border-white/10 text-left text-xs uppercase tracking-wide text-gray-400">
                  <TableHead className="px-4 py-3 font-medium">
                    Serviço
                  </TableHead>
                  <TableHead className="px-4 py-3 text-right font-medium">
                    Atendimentos
                  </TableHead>
                  <TableHead className="px-4 py-3 text-right font-medium">
                    Receita
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {byService.map((row) => (
                  <TableRow
                    key={row.serviceId ?? "outros"}
                    className="border-b border-white/10 last:border-0"
                  >
                    <TableCell className="px-4 py-3">
                      <p className="font-medium text-white">
                        {row.serviceName}
                      </p>
                    </TableCell>
                    <TableCell className="px-4 py-3 text-right">
                      <p className="text-gray-300">
                        {row.appointmentsCount}
                      </p>
                    </TableCell>
                    <TableCell className="px-4 py-3 text-right">
                      <p className="font-medium text-emerald-300">
                        {formatCents(row.revenueCents)}
                      </p>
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
