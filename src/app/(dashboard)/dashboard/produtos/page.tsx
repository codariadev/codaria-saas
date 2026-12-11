import Link from "next/link";
import { redirect } from "next/navigation";
import { and, asc, count, eq, lte } from "drizzle-orm";
import { products } from "@/db/schema";
import { requireCurrentTenant } from "@/lib/auth";
import { getTenantDb } from "@/lib/tenant-db";
import { formatCents } from "@/lib/money";
import { getStockStatus, type StockStatus } from "@/lib/stock";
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
import { deleteProductAction } from "./actions";

const statusBadge: Record<StockStatus, { label: string; className: string }> = {
  ok: {
    label: "Em estoque",
    className:
      "rounded-full bg-emerald-400/15 px-2 py-0.5 text-xs font-medium text-emerald-300",
  },
  low: {
    label: "Estoque baixo",
    className:
      "rounded-full bg-amber-400/15 px-2 py-0.5 text-xs font-medium text-amber-300",
  },
  out: {
    label: "Esgotado",
    className:
      "rounded-full bg-red-400/15 px-2 py-0.5 text-xs font-medium text-red-300",
  },
};

export default async function StockPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const tenant = await requireCurrentTenant();
  if (!tenant.pdvEnabled) redirect("/dashboard");
  const { page: pageParam } = await searchParams;
  const tenantDb = getTenantDb(tenant);
  const [{ value: total }] = await tenantDb
    .select({ value: count() })
    .from(products)
    .where(eq(products.tenantId, tenant.id));
  const [{ value: lowCount }] = await tenantDb
    .select({ value: count() })
    .from(products)
    .where(
      and(
        eq(products.tenantId, tenant.id),
        lte(products.quantity, products.minQuantity),
      ),
    );
  const page = clampPage(parsePageParam(pageParam), total);
  const rows = await tenantDb
    .select()
    .from(products)
    .where(eq(products.tenantId, tenant.id))
    .orderBy(asc(products.name))
    .limit(PAGE_SIZE)
    .offset(pageOffset(page));

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold">Produtos</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {total === 0
              ? "Nenhum produto cadastrado ainda."
              : `${total} ${total === 1 ? "produto" : "produtos"} em ${tenant.name}.`}
            {lowCount > 0 &&
              ` ${lowCount} ${lowCount === 1 ? "precisa" : "precisam"} de atenção.`}
          </p>
        </div>
        <Link
          href="/dashboard/produtos/novo"
          className="inline-flex h-9 shrink-0 items-center rounded-xl bg-brand px-4 text-sm font-semibold text-brand-foreground hover:bg-brand/90"
        >
          Novo produto
        </Link>
      </div>

      <Card className="overflow-hidden border-0 bg-surface text-surface-foreground shadow-lg shadow-black/20">
        <CardContent className="p-0">
          {total === 0 ? (
            <div className="px-4 py-12 text-center">
              <p className="font-medium">Nenhum produto por aqui ainda</p>
              <p className="mt-1 text-sm text-gray-400">
                Cadastre o primeiro produto para controlar a quantidade em
                estoque.
              </p>
              <Link
                href="/dashboard/produtos/novo"
                className="mt-4 inline-flex h-9 items-center rounded-xl bg-brand px-4 text-sm font-semibold text-brand-foreground hover:bg-brand/90"
              >
                Cadastrar primeiro produto
              </Link>
            </div>
          ) : (
            <Table className="w-full text-sm">
              <TableHeader>
                <TableRow className="border-b border-white/10 text-left text-xs uppercase tracking-wide text-gray-400">
                  <TableHead className="px-4 py-3 font-medium">
                    Produto
                  </TableHead>
                  <TableHead className="hidden px-4 py-3 font-medium sm:table-cell">
                    Quantidade
                  </TableHead>
                  <TableHead className="hidden px-4 py-3 font-medium sm:table-cell">
                    Custo
                  </TableHead>
                  <TableHead className="hidden px-4 py-3 font-medium sm:table-cell">
                    Preço de venda
                  </TableHead>
                  <TableHead className="px-4 py-3 font-medium">Status</TableHead>
                  <TableHead className="px-4 py-3 text-right font-medium">
                    Ações
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((product) => {
                  const status = getStockStatus(
                    product.quantity,
                    product.minQuantity,
                  );
                  const badge = statusBadge[status];
                  return (
                    <TableRow
                      key={product.id}
                      className="border-b border-white/10 last:border-0"
                    >
                      <TableCell className="px-4 py-3">
                        <p className="font-medium text-white">{product.name}</p>
                        <p className="mt-0.5 text-xs text-gray-400 sm:hidden">
                          {product.quantity} un. ·{" "}
                          {formatCents(product.priceCents)}
                        </p>
                      </TableCell>
                      <TableCell className="hidden px-4 py-3 sm:table-cell">
                        {product.quantity} un.
                        <span className="block text-xs text-gray-400">
                          Mínimo: {product.minQuantity}
                        </span>
                      </TableCell>
                      <TableCell className="hidden px-4 py-3 sm:table-cell">
                        {formatCents(product.costCents)}
                      </TableCell>
                      <TableCell className="hidden px-4 py-3 sm:table-cell">
                        {formatCents(product.priceCents)}
                      </TableCell>
                      <TableCell className="px-4 py-3">
                        <span className={badge.className}>{badge.label}</span>
                      </TableCell>
                      <TableCell className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <Link
                            href={`/dashboard/produtos/${product.id}/editar`}
                            className="rounded-md px-2 py-1.5 text-sm text-gray-300 hover:bg-white/5 hover:text-white"
                          >
                            Editar
                          </Link>
                          <DeleteButton
                            id={product.id}
                            label="o produto"
                            action={deleteProductAction}
                          />
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <PaginationControls
        basePath="/dashboard/produtos"
        page={page}
        totalPages={pageCount(total)}
      />
    </div>
  );
}
