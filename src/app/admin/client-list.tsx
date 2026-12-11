"use client";

import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import ClientForm, { type AdminClientInitial } from "./form";
import { ImplementationChargeForm } from "./implementation-charge-form";
import { PendingChargesForm } from "./charges-form";
import {
  createClientAction,
  deleteClientAction,
  syncClientDbAction,
  updateClientAction,
  type SyncDbState,
} from "./actions";
import type { AdminPendingCharge, AdminTenantRow } from "@/lib/admin";
import { formatBrDate } from "@/lib/timezone";

export type AdminClientGroup = {
  key: string;
  name: string;
  ownerEmail: string;
  branches: AdminTenantRow[];
};

type ModalState =
  | { mode: "create" }
  | {
      mode: "create-branch";
      name: string;
      ownerEmail: string;
      financeEnabled: boolean;
      pdvEnabled: boolean;
      schedulingEnabled: boolean;
      plan: "essencial" | "profissional";
      whatsappEnabled: boolean;
      billingMethod: "manual" | "recorrente";
    }
  | { mode: "edit"; tenant: AdminTenantRow }
  | { mode: "implementation-charge"; tenant: AdminTenantRow }
  | { mode: "charges"; clientKey: string }
  | null;

export default function AdminClientList({
  clients,
  chargesByTenant,
}: {
  clients: AdminClientGroup[];
  chargesByTenant: Record<string, AdminPendingCharge[]>;
}) {
  const [modal, setModal] = useState<ModalState>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [syncingKey, setSyncingKey] = useState<string | null>(null);
  const [syncResult, setSyncResult] = useState<Record<string, SyncDbState>>(
    {},
  );
  const open = modal !== null;

  async function handleDelete(branchId: string) {
    if (confirmDeleteId !== branchId) {
      setConfirmDeleteId(branchId);
      return;
    }
    setConfirmDeleteId(null);
    await deleteClientAction(branchId);
  }

  async function handleSync(clientKey: string, branchId: string) {
    setSyncingKey(clientKey);
    const result = await syncClientDbAction(branchId);
    setSyncResult((prev) => ({ ...prev, [clientKey]: result }));
    setSyncingKey(null);
  }

  const chargesClient =
    modal?.mode === "charges"
      ? (clients.find((client) => client.key === modal.clientKey) ?? null)
      : null;
  const charges = chargesClient
    ? chargesClient.branches.flatMap(
        (branch) => chargesByTenant[branch.id] ?? [],
      )
    : [];

  const title =
    modal?.mode === "edit"
      ? `Editar cliente — ${modal.tenant.name} — ${modal.tenant.branchLabel}`
      : modal?.mode === "create-branch"
        ? `Nova filial — ${modal.name}`
        : modal?.mode === "implementation-charge"
          ? `Gerar cobrança de implementação — ${modal.tenant.name} — ${modal.tenant.branchLabel}`
          : modal?.mode === "charges"
            ? `Cobranças pendentes — ${chargesClient?.name ?? ""}`
            : "Novo cliente";

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-end">
        <Button onClick={() => setModal({ mode: "create" })}>
          Novo cliente
        </Button>
      </div>

      {clients.length === 0 ? (
        <Card className="border-0 bg-surface text-surface-foreground shadow-lg shadow-black/20">
          <CardContent className="px-4 py-12 text-center">
            <p className="font-medium">Nenhum cliente por aqui ainda</p>
            <p className="mt-1 text-sm text-gray-400">
              Use o botão acima para criar o primeiro cliente.
            </p>
          </CardContent>
        </Card>
      ) : (
        clients.map((client) => (
          <Card
            key={client.key}
            className="overflow-hidden border-0 bg-surface text-surface-foreground shadow-lg shadow-black/20"
          >
            <CardHeader>
              <div className="flex items-center justify-between gap-3">
                <div>
                  <CardTitle>{client.name}</CardTitle>
                  <p className="mt-1 text-sm text-gray-400">
                    {client.ownerEmail} · {client.branches.length}{" "}
                    {client.branches.length === 1 ? "filial" : "filiais"}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="default"
                    size="sm"
                    onClick={() =>
                      setModal({ mode: "charges", clientKey: client.key })
                    }
                  >
                    Cobranças
                  </Button>
                  <Button
                    variant="default"
                    size="sm"
                    disabled={syncingKey === client.key}
                    onClick={() =>
                      handleSync(client.key, client.branches[0]?.id ?? "")
                    }
                  >
                    {syncingKey === client.key
                      ? "Sincronizando…"
                      : "Sincronizar banco"}
                  </Button>
                  <Button
                    variant="default"
                    size="sm"
                    disabled={client.branches[0]?.plan === "essencial"}
                    title={
                      client.branches[0]?.plan === "essencial"
                        ? "Plano Essencial inclui uma filial só. Suba para o Profissional antes de criar outra."
                        : undefined
                    }
                    onClick={() =>
                      setModal({
                        mode: "create-branch",
                        name: client.name,
                        ownerEmail: client.ownerEmail,
                        financeEnabled:
                          client.branches[0]?.financeEnabled ?? true,
                        pdvEnabled:
                          client.branches[0]?.pdvEnabled ?? false,
                        schedulingEnabled:
                          client.branches[0]?.schedulingEnabled ?? true,
                        plan:
                          client.branches[0]?.plan ?? "essencial",
                        whatsappEnabled:
                          client.branches[0]?.whatsappEnabled ?? false,
                        billingMethod:
                          client.branches[0]?.billingMethod ?? "manual",
                      })
                    }
                  >
                    + Nova filial
                  </Button>
                </div>
              </div>
              {syncResult[client.key] && (
                <p
                  className={
                    syncResult[client.key]?.ok
                      ? "mt-3 text-sm text-emerald-300"
                      : "mt-3 text-sm text-red-300"
                  }
                >
                  {syncResult[client.key]?.message}
                </p>
              )}
            </CardHeader>
            <CardContent className="p-0">
              <Table className="w-full text-sm">
                <TableHeader>
                  <TableRow className="border-b border-white/10 text-xs uppercase text-center text-gray-400">
                    <TableHead className="px-4 py-3 font-medium text-center">
                      Filial
                    </TableHead>
                    <TableHead className="px-4 py-3 font-medium text-center">
                      Banco
                    </TableHead>
                    <TableHead className="hidden px-4 py-3 font-medium md:table-cell text-center">
                      Plano
                    </TableHead>
                    <TableHead className="hidden px-4 py-3 font-medium md:table-cell text-center">
                      Cobrança
                    </TableHead>
                    <TableHead className="hidden px-4 py-3 font-medium md:table-cell text-center">
                      Módulos
                    </TableHead>
                    <TableHead className="hidden px-4 py-3 font-medium md:table-cell text-center">
                      Criada em
                    </TableHead>
                    <TableHead className="px-4 py-3 text-center font-medium">
                      Ações
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {client.branches.map((branch) => (
                    <TableRow
                      key={branch.id}
                      className="border-b border-white/10 last:border-0 text-center"
                    >
                      <TableCell className="px-4 py-3 text-left">
                        <p className="font-medium text-white">
                          {branch.branchLabel}
                        </p>
                        <p className="mt-0.5 text-xs text-gray-400">
                          {branch.slug}
                        </p>
                      </TableCell>
                      <TableCell className="px-4 py-3">
                        <span
                          className={
                            branch.dbMode === "dedicated"
                              ? "rounded-full bg-emerald-400/15 px-2 py-0.5 text-xs font-medium text-emerald-300"
                              : "rounded-full bg-white/10 px-2 py-0.5 text-xs font-medium text-gray-400"
                          }
                        >
                          {branch.dbMode === "dedicated"
                            ? "Dedicado"
                            : "Compartilhado"}
                        </span>
                      </TableCell>
                      <TableCell className="hidden px-4 py-3 md:table-cell">
                        <span
                          className={
                            branch.plan === "profissional"
                              ? "rounded-full bg-emerald-400/15 px-2 py-0.5 text-xs font-medium text-emerald-300"
                              : "rounded-full bg-white/10 px-2 py-0.5 text-xs font-medium text-gray-400"
                          }
                        >
                          {branch.plan === "profissional"
                            ? "Profissional"
                            : "Essencial"}
                        </span>
                      </TableCell>
                      <TableCell className="hidden px-4 py-3 md:table-cell">
                        <span
                          className={
                            branch.billingMethod === "recorrente"
                              ? "rounded-full text-center bg-emerald-400/15 px-2 py-0.5 text-xs font-medium text-emerald-300"
                              : "rounded-full bg-white/10 px-2 py-0.5 text-xs font-medium text-gray-400"
                          }
                        >
                          {branch.billingMethod === "recorrente"
                            ? branch.mercadoPagoPreapprovalId
                              ? "Automática"
                              : "Recorrente"
                            : "Manual"}
                        </span>
                      </TableCell>
                      <TableCell className="px-4 py-3 md:table-cell flex">
                        <div className="flex flex-col gap-2">
                        <span
                          className={
                            branch.whatsappEnabled
                              ? "rounded-full bg-emerald-400/15 px-2 py-0.5 text-xs font-medium text-emerald-300"
                              : "rounded-full bg-white/10 px-2 py-0.5 text-xs font-medium text-gray-400"
                          }
                        >
                          {branch.whatsappEnabled ? "Whatsapp" : "Whatsapp"}
                        </span>
                        <span
                          className={
                            branch.financeEnabled
                              ? "rounded-full bg-emerald-400/15 px-2 py-0.5 text-xs font-medium text-emerald-300"
                              : "rounded-full bg-white/10 px-2 py-0.5 text-xs font-medium text-gray-400"
                          }
                        >
                          {branch.financeEnabled ? "Financeiro" : "Financeiro"}
                        </span>
                        <span
                          className={
                            branch.pdvEnabled
                              ? "rounded-full bg-emerald-400/15 px-2 py-0.5 text-xs font-medium text-emerald-300"
                              : "rounded-full bg-white/10 px-2 py-0.5 text-xs font-medium text-gray-400"
                          }
                        >
                          {branch.pdvEnabled ? "PDV" : "PDV"}
                        </span>
                        <span
                          className={
                            branch.schedulingEnabled
                              ? "rounded-full bg-emerald-400/15 px-2 py-0.5 text-xs font-medium text-emerald-300"
                              : "rounded-full bg-white/10 px-2 py-0.5 text-xs font-medium text-gray-400"
                          }
                        >
                          {branch.schedulingEnabled ? "Agendamentos" : "Agendamentos"}
                        </span>
                        </div>
                      </TableCell>
                      <TableCell className="hidden px-4 py-3 text-gray-300 md:table-cell">
                        {formatBrDate(new Date(branch.createdAt))}
                      </TableCell>
                      <TableCell className="text-center grid grid-cols-2 gap-4">
                        <Button
                          type="button"
                          onClick={() =>
                            setModal({ mode: "edit", tenant: branch })
                          }
                          className="px-5 rounded-md py-1.5 text-sm text-gray-300 hover:bg-white/5 hover:text-white"
                          variant="editing"
                        >
                          Editar
                        </Button>
                        <Button
                          type="button"
                          variant="destructive"
                          onClick={() => handleDelete(branch.id)}
                          className={
                            confirmDeleteId === branch.id
                              ? "rounded-md px-2 py-1.5 text-sm font-medium text-red-300 hover:bg-red-400/10 w-full"
                              : "rounded-md px-2 py-1.5 text-sm text-gray-300 hover:bg-white/5 hover:text-white w-full"
                          }
                        >
                          {confirmDeleteId === branch.id
                            ? "Confirmar exclusão?"
                            : "Excluir"}
                        </Button>
                        <Button
                          type="button"
                          onClick={() =>
                            setModal({
                              mode: "implementation-charge",
                              tenant: branch,
                            })
                          }
                          className="col-span-2 w-full rounded-md px-2 py-1.5 text-sm text-gray-300 hover:bg-white/5 hover:text-white"
                          variant="payment"
                        >
                          Cobrança
                        </Button>
                        {confirmDeleteId === branch.id && (
                          <p className="mt-1 text-xs text-red-300">
                            Apaga a filial e todos os dados dela. Não tem
                            volta.
                          </p>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        ))
      )}

      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (!next) setModal(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
          </DialogHeader>
          {modal?.mode === "charges" ? (
            <PendingChargesForm
              charges={charges}
              showBranch={(chargesClient?.branches.length ?? 0) > 1}
            />
          ) : modal?.mode === "implementation-charge" ? (
            <ImplementationChargeForm
              tenantId={modal.tenant.id}
              tenantName={modal.tenant.name}
              branchLabel={modal.tenant.branchLabel}
              createdAt={modal.tenant.createdAt}
              onDone={() => setModal(null)}
            />
          ) : modal?.mode === "edit" ? (
            <ClientForm
              initial={modal.tenant as AdminClientInitial}
              action={updateClientAction}
              submitLabel="Salvar alterações"
              onClose={() => setModal(null)}
            />
          ) : modal?.mode === "create-branch" ? (
            <ClientForm
              preset={{
                name: modal.name,
                ownerEmail: modal.ownerEmail,
                financeEnabled: modal.financeEnabled,
                pdvEnabled: modal.pdvEnabled,
                schedulingEnabled: modal.schedulingEnabled,
                plan: modal.plan,
                whatsappEnabled: modal.whatsappEnabled,
                billingMethod: modal.billingMethod,
              }}
              action={createClientAction}
              submitLabel="Criar filial"
              onClose={() => setModal(null)}
            />
          ) : modal ? (
            <ClientForm
              action={createClientAction}
              submitLabel="Criar cliente"
              onClose={() => setModal(null)}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
