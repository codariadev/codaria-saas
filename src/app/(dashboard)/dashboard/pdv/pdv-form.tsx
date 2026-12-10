"use client";

import { useActionState, useMemo, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCents } from "@/lib/money";
import { computeSaleTotals, type SaleItem } from "@/lib/pdv";
import { completeWithoutSaleAction, finalizeSaleAction } from "./actions";

export type PdvProduct = {
  id: string;
  name: string;
  priceCents: number;
  quantity: number;
};

export type PdvClient = {
  id: string;
  name: string;
};

const inputClass =
  "border-white/20 bg-white/5 text-white placeholder:text-gray-500";

const selectClass =
  "w-full rounded-xl border border-white/20 bg-white/5 px-2.5 py-2 text-sm font-medium text-white outline-none focus-visible:ring-2 focus-visible:ring-brand";

export default function PdvForm({
  mode,
  appointmentId,
  clientName,
  serviceName,
  servicePriceCents,
  professionalName,
  dateLabel,
  dayParam,
  products,
  clients,
}: {
  mode: "appointment" | "standalone";
  appointmentId?: string;
  clientName?: string;
  serviceName?: string;
  servicePriceCents?: number;
  professionalName?: string;
  dateLabel?: string;
  dayParam?: string;
  products: PdvProduct[];
  clients?: PdvClient[];
}) {
  const isStandalone = mode === "standalone";
  const [search, setSearch] = useState("");
  const [items, setItems] = useState<SaleItem[]>([]);
  const [clientId, setClientId] = useState("");
  const [state, formAction, pending] = useActionState(finalizeSaleAction, null);

  const byId = useMemo(
    () => new Map(products.map((product) => [product.id, product])),
    [products],
  );
  const visible = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return products;
    return products.filter((product) =>
      product.name.toLowerCase().includes(query),
    );
  }, [products, search]);
  const totals = useMemo(
    () =>
      computeSaleTotals(
        servicePriceCents ?? 0,
        items.map((item) => ({
          priceCents: byId.get(item.productId)?.priceCents ?? 0,
          quantity: item.quantity,
        })),
      ),
    [servicePriceCents, items, byId],
  );
  const headerClient = isStandalone
    ? (clients?.find((client) => client.id === clientId)?.name ??
      "Venda avulsa")
    : (clientName ?? "Venda");
  const headerSubtitle = isStandalone
    ? "Venda avulsa — sem agendamento"
    : `${professionalName ?? ""} — ${dateLabel ?? ""}`;

  function addProduct(product: PdvProduct) {
    if (product.quantity <= 0) return;
    setItems((current) => {
      const found = current.find((item) => item.productId === product.id);
      if (found) {
        if (found.quantity >= product.quantity) return current;
        return current.map((item) =>
          item.productId === product.id
            ? { ...item, quantity: item.quantity + 1 }
            : item,
        );
      }
      return [...current, { productId: product.id, quantity: 1 }];
    });
  }

  function changeQuantity(productId: string, delta: number) {
    setItems((current) => {
      const found = current.find((item) => item.productId === productId);
      if (!found) return current;
      const stock = byId.get(productId)?.quantity ?? 0;
      const next = found.quantity + delta;
      if (next <= 0) {
        return current.filter((item) => item.productId !== productId);
      }
      if (next > stock) return current;
      return current.map((item) =>
        item.productId === productId ? { ...item, quantity: next } : item,
      );
    });
  }

  function removeItem(productId: string) {
    setItems((current) =>
      current.filter((item) => item.productId !== productId),
    );
  }

  const finalizeDisabled = pending || (isStandalone && items.length === 0);

  return (
    <div className="pb-24 lg:pb-0">
      <div className="grid gap-4 lg:grid-cols-5">
        <Card className="border-0 bg-surface text-surface-foreground shadow-lg shadow-black/20 lg:order-2 lg:col-span-2 lg:sticky lg:top-4 lg:self-start">
          <CardHeader>
            <CardTitle className="text-base text-white">
              {headerClient}
            </CardTitle>
            <p className="mt-0.5 text-xs text-gray-400">{headerSubtitle}</p>
          </CardHeader>
          <CardContent className="space-y-4">
            {isStandalone && (
              <div>
                <label
                  htmlFor="pdv-client"
                  className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-gray-400"
                >
                  Cliente (opcional)
                </label>
                <select
                  id="pdv-client"
                  value={clientId}
                  onChange={(event) => setClientId(event.target.value)}
                  className={selectClass}
                >
                  <option value="">Venda avulsa (sem cliente)</option>
                  {(clients ?? []).map((client) => (
                    <option key={client.id} value={client.id}>
                      {client.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-gray-400">
                Itens da venda
              </p>
              {!isStandalone && (
                <div className="mt-1 flex items-center justify-between gap-2 border-b border-white/10 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-white">
                      {serviceName}
                    </p>
                    <p className="text-xs text-gray-400">Serviço</p>
                  </div>
                  <p className="shrink-0 text-sm font-medium text-white">
                    {formatCents(servicePriceCents ?? 0)}
                  </p>
                </div>
              )}
              {items.length === 0 ? (
                <p className="py-3 text-sm text-gray-400">
                  Nenhum produto adicionado. Use a busca para adicionar.
                </p>
              ) : (
                items.map((item) => {
                  const product = byId.get(item.productId);
                  if (!product) return null;
                  return (
                    <div
                      key={item.productId}
                      className="flex items-center gap-2 border-b border-white/10 py-3 last:border-0"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-white">
                          {product.name}
                        </p>
                        <p className="text-xs text-gray-400">
                          {formatCents(product.priceCents)} cada
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Diminuir quantidade de ${product.name}`}
                          onClick={() => changeQuantity(item.productId, -1)}
                          className="text-gray-300 hover:bg-white/5 hover:text-white"
                        >
                          −
                        </Button>
                        <span className="w-6 text-center text-sm font-medium text-white">
                          {item.quantity}
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Aumentar quantidade de ${product.name}`}
                          onClick={() => changeQuantity(item.productId, 1)}
                          disabled={item.quantity >= product.quantity}
                          className="text-gray-300 hover:bg-white/5 hover:text-white"
                        >
                          +
                        </Button>
                      </div>
                      <p className="w-20 shrink-0 text-right text-sm font-medium text-white">
                        {formatCents(product.priceCents * item.quantity)}
                      </p>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Remover ${product.name} da venda`}
                        onClick={() => removeItem(item.productId)}
                        className="shrink-0 text-gray-400 hover:bg-white/5 hover:text-white"
                      >
                        ×
                      </Button>
                    </div>
                  );
                })
              )}
            </div>

            <div className="space-y-1 text-sm">
              {!isStandalone && (
                <div className="flex justify-between text-gray-300">
                  <span>Serviço</span>
                  <span>{formatCents(totals.serviceCents)}</span>
                </div>
              )}
              <div className="flex justify-between text-gray-300">
                <span>Produtos</span>
                <span>{formatCents(totals.productsCents)}</span>
              </div>
              <div className="flex justify-between border-t border-white/10 pt-2 text-base font-semibold text-white">
                <span>Total</span>
                <span>{formatCents(totals.totalCents)}</span>
              </div>
            </div>

            {state?.error && (
              <p className="rounded-md bg-destructive/10 px-3 py-2 text-center text-sm text-destructive">
                {state.error}
              </p>
            )}

            <form id="pdv-finalize" action={formAction} className="space-y-2">
              <input
                type="hidden"
                name="appointmentId"
                value={appointmentId ?? ""}
              />
              {isStandalone && (
                <input type="hidden" name="clientId" value={clientId} />
              )}
              <input
                type="hidden"
                name="items"
                value={JSON.stringify(items)}
              />
              <Button
                type="submit"
                className="w-full rounded-xl bg-brand font-semibold text-brand-foreground hover:bg-brand/90"
                disabled={finalizeDisabled}
              >
                {pending ? "Finalizando..." : "Finalizar venda"}
              </Button>
            </form>

            {!isStandalone && (
              <form action={completeWithoutSaleAction}>
                <input
                  type="hidden"
                  name="appointmentId"
                  value={appointmentId ?? ""}
                />
                <Button
                  type="submit"
                  variant="outline"
                  className="w-full rounded-xl border-white/10 bg-white/5 text-gray-300 hover:bg-white/10 hover:text-white"
                >
                  Concluir sem vender
                </Button>
              </form>
            )}

            {isStandalone ? (
              <Link
                href="/dashboard"
                className="block text-center text-sm text-gray-400 hover:text-white"
              >
                Voltar para o Dashboard
              </Link>
            ) : (
              <Link
                href={`/dashboard/agendamentos?data=${dayParam ?? ""}`}
                className="block text-center text-sm text-gray-400 hover:text-white"
              >
                Voltar sem finalizar
              </Link>
            )}
          </CardContent>
        </Card>

        <Card className="border-0 bg-surface text-surface-foreground shadow-lg shadow-black/20 lg:order-1 lg:col-span-3">
          <CardHeader>
            <CardTitle className="text-base text-white">Produtos</CardTitle>
            <div className="mt-3">
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Buscar produto..."
                aria-label="Buscar produto"
                className={inputClass}
              />
            </div>
          </CardHeader>
          <CardContent className="p-0">
            {products.length === 0 ? (
              <div className="px-4 py-12 text-center">
                <p className="font-medium">Nenhum produto cadastrado</p>
                <p className="mt-1 text-sm text-gray-400">
                  Cadastre produtos no Estoque para vender aqui.
                </p>
                <Link
                  href="/dashboard/estoque/novo"
                  className="mt-4 inline-flex h-9 items-center rounded-xl bg-brand px-4 text-sm font-semibold text-brand-foreground hover:bg-brand/90"
                >
                  Cadastrar produto
                </Link>
              </div>
            ) : visible.length === 0 ? (
              <p className="px-4 py-12 text-center text-sm text-gray-400">
                Nenhum produto com esse nome.
              </p>
            ) : (
              visible.map((product) => {
                const inSale =
                  items.find((item) => item.productId === product.id)
                    ?.quantity ?? 0;
                const soldOut =
                  product.quantity <= 0 || inSale >= product.quantity;
                return (
                  <div
                    key={product.id}
                    className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3 last:border-0"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-white">
                        {product.name}
                        {inSale > 0 && (
                          <span className="ml-2 rounded-full bg-brand/20 px-2 py-0.5 text-xs font-medium text-brand">
                            {inSale} na venda
                          </span>
                        )}
                      </p>
                      <p className="mt-0.5 text-xs text-gray-400">
                        {product.quantity > 0
                          ? `${product.quantity} em estoque`
                          : "Esgotado"}{" "}
                        · {formatCents(product.priceCents)}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => addProduct(product)}
                      disabled={soldOut}
                      className="shrink-0 text-brand hover:bg-brand/10 hover:text-brand"
                    >
                      + Adicionar
                    </Button>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-10 border-t border-white/10 bg-surface px-4 py-3 shadow-lg shadow-black/40 lg:hidden">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs text-gray-400">Total</p>
            <p className="text-lg font-semibold text-white">
              {formatCents(totals.totalCents)}
            </p>
          </div>
          <Button
            type="submit"
            form="pdv-finalize"
            className="h-11 rounded-xl bg-brand px-6 font-semibold text-brand-foreground hover:bg-brand/90"
            disabled={finalizeDisabled}
          >
            {pending ? "Finalizando..." : "Finalizar venda"}
          </Button>
        </div>
      </div>
    </div>
  );
}
