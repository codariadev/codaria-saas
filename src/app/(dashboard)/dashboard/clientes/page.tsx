import Link from "next/link";
import { asc, count, eq } from "drizzle-orm";
import { clients } from "@/db/schema";
import { isReceptionistModeActive, requireCurrentTenant } from "@/lib/auth";
import { getTenantDb } from "@/lib/tenant-db";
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
import { deleteClientAction } from "./actions";

export default async function ClientsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const tenant = await requireCurrentTenant();
  const receptionistMode = await isReceptionistModeActive();
  const { page: pageParam } = await searchParams;
  const tenantDb = getTenantDb(tenant);
  const [{ value: total }] = await tenantDb
    .select({ value: count() })
    .from(clients)
    .where(eq(clients.tenantId, tenant.id));
  const page = clampPage(parsePageParam(pageParam), total);
  const rows = await tenantDb
    .select()
    .from(clients)
    .where(eq(clients.tenantId, tenant.id))
    .orderBy(asc(clients.name))
    .limit(PAGE_SIZE)
    .offset(pageOffset(page));

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold">Clientes</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {total === 0
              ? "Nenhum cliente cadastrado ainda."
              : `${total} ${total === 1 ? "cliente" : "clientes"} em ${tenant.name}.`}
          </p>
        </div>
        <Link
          href="/dashboard/clientes/novo"
          className="inline-flex h-9 shrink-0 items-center rounded-xl bg-brand px-4 text-sm font-semibold text-brand-foreground hover:bg-brand/90"
        >
          Novo cliente
        </Link>
      </div>

      <Card className="overflow-hidden border-0 bg-surface text-surface-foreground shadow-lg shadow-black/20">
        <CardContent className="p-0">
          {total === 0 ? (
            <div className="px-4 py-12 text-center">
              <p className="font-medium">Nenhum cliente por aqui ainda</p>
              <p className="mt-1 text-sm text-gray-400">
                Cadastre o primeiro cliente para agendar horários para ele.
              </p>
              <Link
                href="/dashboard/clientes/novo"
                className="mt-4 inline-flex h-9 items-center rounded-xl bg-brand px-4 text-sm font-semibold text-brand-foreground hover:bg-brand/90"
              >
                Cadastrar primeiro cliente
              </Link>
            </div>
          ) : (
            <Table className="w-full text-sm">
              <TableHeader>
                <TableRow className="border-b border-white/10 text-left text-xs uppercase tracking-wide text-gray-400">
                  <TableHead className="px-4 py-3 font-medium">Nome</TableHead>
                  <TableHead className="hidden px-4 py-3 font-medium sm:table-cell">
                    Telefone
                  </TableHead>
                  <TableHead className="hidden px-4 py-3 font-medium md:table-cell">
                    E-mail
                  </TableHead>
                  <TableHead className="px-4 py-3 text-right font-medium">
                    Ações
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((client) => (
                  <TableRow
                    key={client.id}
                    className="border-b border-white/10 last:border-0"
                  >
                    <TableCell className="px-4 py-3">
                      <p className="font-medium text-white">{client.name}</p>
                      {client.notes && (
                        <p className="mt-0.5 line-clamp-1 text-xs text-gray-400">
                          {client.notes}
                        </p>
                      )}
                      <p className="mt-0.5 text-xs text-gray-400 sm:hidden">
                        {client.phone ?? "Sem telefone"}
                      </p>
                    </TableCell>
                    <TableCell className="hidden px-4 py-3 text-gray-300 sm:table-cell">
                      {client.phone ?? "—"}
                    </TableCell>
                    <TableCell className="hidden px-4 py-3 text-gray-300 md:table-cell">
                      {client.email ?? "—"}
                    </TableCell>
                    <TableCell className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <Link
                          href={`/dashboard/clientes/${client.id}/editar`}
                          className="rounded-md px-2 py-1.5 text-sm text-gray-300 hover:bg-white/5 hover:text-white"
                        >
                          Editar
                        </Link>
                        {!receptionistMode && (
                          <DeleteButton
                            id={client.id}
                            label="o cliente"
                            action={deleteClientAction}
                          />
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
        basePath="/dashboard/clientes"
        page={page}
        totalPages={pageCount(total)}
      />
    </div>
  );
}
