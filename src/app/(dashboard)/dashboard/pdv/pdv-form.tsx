"use client";

import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCents } from "@/lib/money";
import { computeSaleTotals, type SaleItem } from "@/lib/pdv";
import {
  completeAppointmentForPdvAction,
  completeWithoutSaleAction,
  finalizeSaleAction,
  listClientPendingAppointmentsAction,
  searchPdvClientsAction,
  searchPdvProductsAction,
  type PdvClientOption,
  type PdvPendingAppointment,
} from "./actions";

export type PdvProduct = {
  id: string;
  name: string;
  priceCents: number;
  quantity: number;
};

const inputClass =
  "border-white/20 bg-white/5 text-white placeholder:text-gray-500";

function formatPendingDate(iso: string): string {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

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
  receptionistMode = false,
  initialItems = [],
  initialItemProducts = [],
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
  receptionistMode?: boolean;
  initialItems?: SaleItem[];
  initialItemProducts?: PdvProduct[];
}) {
  const isStandalone = mode === "standalone";
  const [search, setSearch] = useState("");
  const [suggestions, setSuggestions] = useState<PdvProduct[]>(products);
  const [knownProducts, setKnownProducts] = useState<PdvProduct[]>(() => [
    ...initialItemProducts,
    ...products.filter(
      (product) =>
        !initialItemProducts.some((known) => known.id === product.id),
    ),
  ]);
  const [items, setItems] = useState<SaleItem[]>(initialItems);
  const [clientQuery, setClientQuery] = useState("");
  const [clientResults, setClientResults] = useState<PdvClientOption[]>([]);
  const [selectedClient, setSelectedClient] =
    useState<PdvClientOption | null>(null);
  const [pendingAppointments, setPendingAppointments] = useState<
    PdvPendingAppointment[]
  >([]);
  const [state, formAction, pending] = useActionState(finalizeSaleAction, null);
  const productSearchRef = useRef<HTMLInputElement>(null);
  const productRequestRef = useRef(0);
  const clientRequestRef = useRef(0);

  function focusProductSearch() {
    productSearchRef.current?.focus();
  }

  useEffect(() => {
    focusProductSearch();
  }, []);

  const byId = useMemo(
    () => new Map(knownProducts.map((product) => [product.id, product])),
    [knownProducts],
  );
  const visible = suggestions.slice(0, 3);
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
    ? (selectedClient?.name ?? "Venda avulsa")
    : (clientName ?? "Venda");
  const headerSubtitle = isStandalone
    ? selectedClient
      ? "Venda avulsa — cliente identificado"
      : "Venda avulsa — sem agendamento"
    : `${professionalName ?? ""} — ${dateLabel ?? ""}`;

  function rememberProducts(found: PdvProduct[]) {
    setKnownProducts((current) => {
      const merged = new Map(current.map((product) => [product.id, product]));
      for (const product of found) merged.set(product.id, product);
      return [...merged.values()];
    });
  }

  function handleProductSearch(value: string) {
    setSearch(value);
    const request = ++productRequestRef.current;
    window.setTimeout(async () => {
      if (request !== productRequestRef.current) return;
      const found = await searchPdvProductsAction(value);
      if (request !== productRequestRef.current) return;
      setSuggestions(found.slice(0, 3));
      rememberProducts(found);
    }, 250);
  }

  function handleClientSearch(value: string) {
    setClientQuery(value);
    const request = ++clientRequestRef.current;
    if (value.trim().length < 2) {
      setClientResults([]);
      return;
    }
    window.setTimeout(async () => {
      if (request !== clientRequestRef.current) return;
      const found = await searchPdvClientsAction(value);
      if (request !== clientRequestRef.current) return;
      setClientResults(found);
    }, 250);
  }

  async function selectClient(client: PdvClientOption) {
    setSelectedClient(client);
    setClientQuery("");
    setClientResults([]);
    setPendingAppointments([]);
    focusProductSearch();
    const found = await listClientPendingAppointmentsAction(client.id);
    setPendingAppointments(found);
  }

  function clearClient() {
    setSelectedClient(null);
    setClientQuery("");
    setClientResults([]);
    setPendingAppointments([]);
    focusProductSearch();
  }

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
    focusProductSearch();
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
    focusProductSearch();
  }

  function removeItem(productId: string) {
    setItems((current) =>
      current.filter((item) => item.productId !== productId),
    );
    focusProductSearch();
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
                {selectedClient ? (
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-white/20 bg-white/5 px-3 py-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-white">
                        {selectedClient.name}
                      </p>
                      {selectedClient.phone && (
                        <p className="text-xs text-gray-400">
                          {selectedClient.phone}
                        </p>
                      )}
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={clearClient}
                      className="shrink-0 text-gray-300 hover:bg-white/5 hover:text-white"
                    >
                      Limpar
                    </Button>
                  </div>
                ) : (
                  <div className="relative">
                    <Input
                      id="pdv-client"
                      value={clientQuery}
                      onChange={(event) =>
                        handleClientSearch(event.target.value)
                      }
                      placeholder="Buscar cliente por nome ou telefone..."
                      aria-label="Buscar cliente"
                      className={inputClass}
                    />
                    {clientResults.length > 0 && (
                      <div className="absolute inset-x-0 top-full z-20 mt-1 overflow-hidden rounded-xl border border-white/10 bg-surface shadow-lg shadow-black/40">
                        {clientResults.map((client) => (
                          <button
                            key={client.id}
                            type="button"
                            onClick={() => selectClient(client)}
                            className="block w-full px-3 py-2 text-left hover:bg-white/5"
                          >
                            <span className="block truncate text-sm font-medium text-white">
                              {client.name}
                            </span>
                            {client.phone && (
                              <span className="block text-xs text-gray-400">
                                {client.phone}
                              </span>
                            )}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
                {selectedClient && pendingAppointments.length > 0 && (
                  <div className="mt-3">
                    <p className="text-xs font-medium uppercase tracking-wide text-gray-400">
                      Agendamentos pendentes deste cliente
                    </p>
                    <div className="mt-1 divide-y divide-white/10">
                      {pendingAppointments.map((appointment) => (
                        <div
                          key={appointment.id}
                          className="flex items-center justify-between gap-2 py-2"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-white">
                              {appointment.serviceName} ·{" "}
                              {formatCents(appointment.servicePriceCents)}
                            </p>
                            <p className="text-xs text-gray-400">
                              {appointment.status === "completed"
                                ? "Venda pendente"
                                : "Agendado para hoje"}{" "}
                              · {formatPendingDate(appointment.startsAt)} ·{" "}
                              {appointment.professionalName}
                            </p>
                          </div>
                          {appointment.status === "completed" ? (
                            <Link
                              href={`/dashboard/pdv?appointmentId=${appointment.id}&items=${encodeURIComponent(JSON.stringify(items))}`}
                              className="shrink-0 rounded-md px-2 py-1.5 text-sm font-medium text-brand hover:bg-brand/10"
                            >
                              Abrir venda
                            </Link>
                          ) : (
                            <form action={completeAppointmentForPdvAction}>
                              <input
                                type="hidden"
                                name="appointmentId"
                                value={appointment.id}
                              />
                              <input
                                type="hidden"
                                name="items"
                                value={JSON.stringify(items)}
                              />
                              <Button
                                type="submit"
                                variant="ghost"
                                size="sm"
                                disabled={receptionistMode}
                                title={
                                  receptionistMode
                                    ? "Concluir agendamento é com o dono ou o profissional"
                                    : undefined
                                }
                                className="shrink-0 text-brand hover:bg-brand/10 hover:text-brand"
                              >
                                Concluir e abrir
                              </Button>
                            </form>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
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
                <input
                  type="hidden"
                  name="clientId"
                  value={selectedClient?.id ?? ""}
                />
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
                ref={productSearchRef}
                value={search}
                onChange={(event) => handleProductSearch(event.target.value)}
                placeholder="Buscar produto..."
                aria-label="Buscar produto"
                className={inputClass}
              />
            </div>
          </CardHeader>
          <CardContent className="p-0">
            {visible.length === 0 && search.trim() === "" ? (
              <div className="px-4 py-12 text-center">
                <p className="font-medium">Nenhum produto cadastrado</p>
                <p className="mt-1 text-sm text-gray-400">
                  Cadastre um produto para vender aqui.
                </p>
                <Link
                  href="/dashboard/produtos/novo"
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
