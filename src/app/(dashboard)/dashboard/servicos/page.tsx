import Link from "next/link";
import { asc, count, eq } from "drizzle-orm";
import { services } from "@/db/schema";
import { requireCurrentTenant } from "@/lib/auth";
import { getTenantDb } from "@/lib/tenant-db";
import { formatCents } from "@/lib/money";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import DeleteButton from "@/components/delete-button";
import PaginationControls from "@/components/pagination-controls";
import {
  PAGE_SIZE,
  clampPage,
  pageCount,
  pageOffset,
  parsePageParam,
} from "@/lib/pagination";
import { deleteServiceAction } from "./actions";

export default async function ServicesPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const tenant = await requireCurrentTenant();
  const { page: pageParam } = await searchParams;
  const tenantDb = getTenantDb(tenant);
  const [{ value: total }] = await tenantDb
    .select({ value: count() })
    .from(services)
    .where(eq(services.tenantId, tenant.id));
  const page = clampPage(parsePageParam(pageParam), total);
  const rows = await tenantDb
    .select()
    .from(services)
    .where(eq(services.tenantId, tenant.id))
    .orderBy(asc(services.name))
    .limit(PAGE_SIZE)
    .offset(pageOffset(page));

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold">Serviços</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {total === 0
              ? "Nenhum serviço cadastrado ainda."
              : `${total} ${total === 1 ? "serviço" : "serviços"} em ${tenant.name}.`}
          </p>
        </div>
        <Link
          href="/dashboard/servicos/novo"
          className="inline-flex h-9 shrink-0 items-center rounded-xl bg-brand px-4 text-sm font-semibold text-brand-foreground hover:bg-brand/90"
        >
          Novo serviço
        </Link>
      </div>

      <Card className="overflow-hidden border-0 bg-surface text-surface-foreground shadow-lg shadow-black/20">
        <CardContent className="p-0">
          {total === 0 ? (
            <div className="px-4 py-12 text-center">
              <p className="font-medium">Nenhum serviço por aqui ainda</p>
              <p className="mt-1 text-sm text-gray-400">
                Cadastre o primeiro serviço para ele aparecer no agendamento.
              </p>
              <Link
                href="/dashboard/servicos/novo"
                className="mt-4 inline-flex h-9 items-center rounded-xl bg-brand px-4 text-sm font-semibold text-brand-foreground hover:bg-brand/90"
              >
                Cadastrar primeiro serviço
              </Link>
            </div>
          ) : (
            <Table className="w-full text-sm">
              <TableHeader>
                <TableRow className="border-b border-white/10 text-left text-xs uppercase tracking-wide text-gray-400">
                  <TableHead className="px-4 py-3 font-medium">
                    Serviço
                  </TableHead>
                  <TableHead className="hidden px-4 py-3 font-medium sm:table-cell">
                    Preço
                  </TableHead>
                  <TableHead className="hidden px-4 py-3 font-medium sm:table-cell">
                    Duração
                  </TableHead>
                  <TableHead className="px-4 py-3 font-medium">Status</TableHead>
                  <TableHead className="px-4 py-3 text-right font-medium">
                    Ações
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((service) => (
                  <TableRow
                    key={service.id}
                    className="border-b border-white/10 last:border-0"
                  >
                    <TableCell className="px-4 py-3">
                      <p className="font-medium text-white">{service.name}</p>
                      {service.description && (
                        <p className="mt-0.5 line-clamp-1 text-xs text-gray-400">
                          {service.description}
                        </p>
                      )}
                      <p className="mt-0.5 text-xs text-gray-400 sm:hidden">
                        {formatCents(service.priceCents)} ·{" "}
                        {service.durationMinutes} min
                      </p>
                    </TableCell>
                    <TableCell className="hidden px-4 py-3 sm:table-cell">
                      {formatCents(service.priceCents)}
                    </TableCell>
                    <TableCell className="hidden px-4 py-3 sm:table-cell">
                      {service.durationMinutes} min
                    </TableCell>
                    <TableCell className="px-4 py-3">
                      <span
                        className={
                          service.active
                            ? "rounded-full bg-emerald-400/15 px-2 py-0.5 text-xs font-medium text-emerald-300"
                            : "rounded-full bg-white/10 px-2 py-0.5 text-xs font-medium text-gray-400"
                        }
                      >
                        {service.active ? "Ativo" : "Inativo"}
                      </span>
                    </TableCell>
                    <TableCell className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <Link
                          href={`/dashboard/servicos/${service.id}/editar`}
                          className="rounded-md px-2 py-1.5 text-sm text-gray-300 hover:bg-white/5 hover:text-white"
                        >
                          Editar
                        </Link>
                        <DeleteButton
                          id={service.id}
                          label="o serviço"
                          action={deleteServiceAction}
                        />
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
        basePath="/dashboard/servicos"
        page={page}
        totalPages={pageCount(total)}
      />
    </div>
  );
}
