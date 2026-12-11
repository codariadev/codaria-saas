import Link from "next/link";
import { redirect } from "next/navigation";
import { formatCents } from "@/lib/money";
import { isReceptionistModeActive, requireCurrentTenant } from "@/lib/auth";
import { isSchedulingEnabled } from "@/lib/scheduling";
import {
  countAppointments,
  listAppointmentStarts,
  listAppointments,
  type AppointmentRow,
} from "@/lib/appointments";
import PaginationControls from "@/components/pagination-controls";
import {
  PAGE_SIZE,
  clampPage,
  pageCount,
  pageOffset,
  parsePageParam,
} from "@/lib/pagination";
import type { AppointmentStatus } from "@/db/schema";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";
import {
  brtParts,
  formatBrDayHeading,
  formatBrTime,
  startOfDayBrt,
} from "@/lib/timezone";
import AppointmentActions from "./appointment-actions";

const STATUS_LABEL: Record<AppointmentStatus, string> = {
  scheduled: "Agendado",
  completed: "Concluído",
  cancelled: "Cancelado",
};

const STATUS_CLASS: Record<AppointmentStatus, string> = {
  scheduled: "bg-brand/20 text-brand",
  completed: "bg-emerald-400/15 text-emerald-300",
  cancelled: "bg-white/10 text-gray-400",
};

function parseDayParam(value: string | undefined): Date {
  const { year, month, day } = brtParts(new Date());
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return startOfDayBrt(year, month, day);
  }
  const [y, m, d] = value.split("-").map(Number);
  if (m < 1 || m > 12 || d < 1 || d > 31) {
    return startOfDayBrt(year, month, day);
  }
  return startOfDayBrt(y, m, d);
}

function toDayParam(date: Date): string {
  const { year, month, day } = brtParts(date);
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 24 * 60 * 60 * 1000);
}

function formatTime(date: Date): string {
  return formatBrTime(date);
}

function formatDayHeading(date: Date): string {
  return formatBrDayHeading(date);
}

function capitalizeFirst(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function AppointmentTable({
  rows,
  receptionistMode,
}: {
  rows: AppointmentRow[];
  receptionistMode: boolean;
}) {
  return (
    <Table className="w-full text-sm">
      <TableHeader>
        <TableRow className="border-b border-white/10 text-left text-xs uppercase tracking-wide text-gray-400">
          <TableHead className="px-4 py-3 font-medium">Horário</TableHead>
          <TableHead className="px-4 py-3 font-medium">Cliente</TableHead>
          <TableHead className="hidden px-4 py-3 font-medium sm:table-cell">
            Serviço
          </TableHead>
          <TableHead className="px-4 py-3 font-medium">Status</TableHead>
          <TableHead className="px-4 py-3 text-right font-medium">
            Ações
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((appointment) => (
          <TableRow
            key={appointment.id}
            className="border-b border-white/10 last:border-0"
          >
            <TableCell className="whitespace-nowrap px-4 py-3">
              <p className="font-medium text-white">
                {formatTime(appointment.startsAt)} –{" "}
                {formatTime(appointment.endsAt)}
              </p>
            </TableCell>
            <TableCell className="px-4 py-3">
              <p className="font-medium text-white">
                {appointment.client.name}
              </p>
              <p className="mt-0.5 text-xs text-gray-400">
                {appointment.professional.name}
              </p>
              <p className="mt-0.5 text-xs text-gray-400 sm:hidden">
                {appointment.service.name}
              </p>
            </TableCell>
            <TableCell className="hidden px-4 py-3 sm:table-cell">
              <p className="text-gray-300">{appointment.service.name}</p>
              <p className="mt-0.5 text-xs text-gray-400">
                {formatCents(appointment.service.priceCents)}
              </p>
            </TableCell>
            <TableCell className="px-4 py-3">
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 text-xs font-medium",
                  STATUS_CLASS[appointment.status],
                )}
              >
                {STATUS_LABEL[appointment.status]}
              </span>
              {appointment.salePending && (
                <p className="mt-1">
                  <span className="rounded-full bg-amber-400/15 px-2 py-0.5 text-xs font-medium text-amber-300">
                    Venda pendente
                  </span>
                </p>
              )}
            </TableCell>
            <TableCell className="px-4 py-3">
              <div className="flex items-center justify-end gap-1">
                <AppointmentActions
                  id={appointment.id}
                  status={appointment.status}
                  salePending={appointment.salePending}
                  receptionistMode={receptionistMode}
                />
              </div>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

export default async function AppointmentsPage({
  searchParams,
}: {
  searchParams: Promise<{ data?: string; vista?: string; page?: string }>;
}) {
  const tenant = await requireCurrentTenant();
  const receptionistMode = await isReceptionistModeActive();
  if (!isSchedulingEnabled(tenant)) {
    redirect(receptionistMode ? "/dashboard/financeiro" : "/dashboard");
  }
  const { data, vista, page: pageParam } = await searchParams;
  const view = vista === "semana" ? "semana" : "dia";
  const day = parseDayParam(data);

  const from = day;
  const to = addDays(day, view === "semana" ? 7 : 1);
  const total = await countAppointments(tenant, from, to);
  const page = clampPage(parsePageParam(pageParam), total);
  const rows = await listAppointments(tenant, from, to, {
    limit: PAGE_SIZE,
    offset: pageOffset(page),
  });
  const dayCounts = new Map<string, number>();
  if (view === "semana") {
    for (const startsAt of await listAppointmentStarts(tenant, from, to)) {
      const key = toDayParam(startsAt);
      dayCounts.set(key, (dayCounts.get(key) ?? 0) + 1);
    }
  }

  const step = view === "semana" ? 7 : 1;
  const prevParam = toDayParam(addDays(day, -step));
  const nextParam = toDayParam(addDays(day, step));
  const dayParam = toDayParam(day);

  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(day, i));
  const rowsByDay = new Map<string, AppointmentRow[]>();
  for (const row of rows) {
    const key = toDayParam(row.startsAt);
    const list = rowsByDay.get(key) ?? [];
    list.push(row);
    rowsByDay.set(key, list);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold">Agendamentos</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {view === "dia"
              ? total === 0
                ? `Nenhum agendamento em ${formatDayHeading(day)}.`
                : `${total} ${total === 1 ? "agendamento" : "agendamentos"} em ${formatDayHeading(day)}.`
              : `${total} ${total === 1 ? "agendamento" : "agendamentos"} nos próximos 7 dias.`}
          </p>
        </div>
        <Link
          href={`/dashboard/agendamentos/novo?data=${dayParam}`}
          className="inline-flex h-9 shrink-0 items-center rounded-xl bg-brand px-4 text-sm font-semibold text-brand-foreground hover:bg-brand/90"
        >
          Novo agendamento
        </Link>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex rounded-xl border border-white/10 bg-white/5 p-1">
          <Link
            href={`/dashboard/agendamentos?data=${dayParam}&vista=dia`}
            className={cn(
              "rounded-lg px-3 py-1.5 text-sm font-medium",
              view === "dia"
                ? "bg-brand text-brand-foreground"
                : "text-gray-500 hover:text-black",
            )}
          >
            Dia
          </Link>
          <Link
            href={`/dashboard/agendamentos?data=${dayParam}&vista=semana`}
            className={cn(
              "rounded-lg px-3 py-1.5 text-sm font-medium",
              view === "semana"
                ? "bg-brand text-brand-foreground"
                : "text-gray-500 hover:text-black",
            )}
          >
            Semana
          </Link>
        </div>

        <div className="flex items-center gap-1">
          <Link
            href={`/dashboard/agendamentos?data=${prevParam}&vista=${view}`}
            aria-label={view === "semana" ? "Semana anterior" : "Dia anterior"}
            className="rounded-lg px-3 py-1.5 text-sm font-medium text-gray-500 hover:bg-white/5 hover:text-black"
          >
            ←
          </Link>
          <Link
            href={`/dashboard/agendamentos?vista=${view}`}
            className="rounded-lg px-3 py-1.5 text-sm font-medium text-gray-500 hover:bg-white/5 hover:text-black"
          >
            Hoje
          </Link>
          <Link
            href={`/dashboard/agendamentos?data=${nextParam}&vista=${view}`}
            aria-label={view === "semana" ? "Próxima semana" : "Próximo dia"}
            className="rounded-lg px-3 py-1.5 text-sm font-medium text-gray-500 hover:bg-white/5 hover:text-black"
          >
            →
          </Link>
        </div>

        <p className="text-sm font-medium text-white">
          {view === "dia"
            ? capitalizeFirst(formatDayHeading(day))
            : `${capitalizeFirst(formatDayHeading(day))} — 7 dias`}
        </p>
      </div>

      {view === "dia" ? (
        <Card className="overflow-hidden border-0 bg-surface text-surface-foreground shadow-lg shadow-black/20">
          <CardContent className="p-0">
            {total === 0 ? (
              <div className="px-4 py-12 text-center">
                <p className="font-medium">Nenhum agendamento neste dia</p>
                <p className="mt-1 text-sm text-gray-400">
                  Crie o primeiro agendamento desta filial para este dia.
                </p>
                <Link
                  href={`/dashboard/agendamentos/novo?data=${dayParam}`}
                  className="mt-4 inline-flex h-9 items-center rounded-xl bg-brand px-4 text-sm font-semibold text-brand-foreground hover:bg-brand/90"
                >
                  Criar agendamento
                </Link>
              </div>
            ) : (
              <AppointmentTable rows={rows} receptionistMode={receptionistMode} />
            )}
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {weekDays.map((weekDay) => {
            const dayRows = rowsByDay.get(toDayParam(weekDay)) ?? [];
            const dayTotal = dayCounts.get(toDayParam(weekDay)) ?? 0;
            return (
              <Card
                key={toDayParam(weekDay)}
                className="overflow-hidden border-0 bg-surface text-surface-foreground shadow-lg shadow-black/20"
              >
                <div className="border-b border-white/10 px-4 py-3">
                  <p className="text-sm font-semibold text-white">
                    {capitalizeFirst(formatDayHeading(weekDay))}
                  </p>
                  <p className="mt-0.5 text-xs text-gray-400">
                    {dayTotal === 0
                      ? "Sem agendamentos"
                      : `${dayTotal} ${dayTotal === 1 ? "agendamento" : "agendamentos"}`}
                  </p>
                </div>
                <CardContent className="p-0">
                  {dayRows.length > 0 && (
                    <AppointmentTable
                      rows={dayRows}
                      receptionistMode={receptionistMode}
                    />
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <PaginationControls
        basePath="/dashboard/agendamentos"
        params={{ data: dayParam, vista: view }}
        page={page}
        totalPages={pageCount(total)}
      />
    </div>
  );
}
