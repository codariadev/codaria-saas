"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatCents } from "@/lib/money";
import type { AdminPendingCharge } from "@/lib/admin";
import {
  updateBillingChargeAction,
  type UpdateBillingChargeState,
} from "./actions";

const initialState: UpdateBillingChargeState = null;

const inputClass =
  "border-white/20 bg-white/5 text-white placeholder:text-gray-500";
const labelClass = "text-gray-300";

function kindLabel(kind: string): string {
  return kind === "implementation" ? "Implementação" : "Mensalidade";
}

function ChargeEditForm({
  charge,
  showBranch,
}: {
  charge: AdminPendingCharge;
  showBranch: boolean;
}) {
  const [state, formAction, isPending] = useActionState(
    updateBillingChargeAction,
    initialState,
  );

  return (
    <div className="space-y-3 rounded-xl border border-white/10 p-4">
      <div>
        <p className="font-medium text-white">{charge.description}</p>
        <p className="mt-0.5 text-xs text-gray-400">
          {kindLabel(charge.kind)}
          {showBranch ? ` · Filial ${charge.branchLabel}` : ""} · Vencimento{" "}
          {charge.dueDateLabel}
          {charge.overdueDays > 0
            ? ` · ${charge.overdueDays} ${charge.overdueDays === 1 ? "dia" : "dias"} de atraso`
            : ""}
        </p>
      </div>

      <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-4">
        <div>
          <dt className="text-xs text-gray-400">Valor base</dt>
          <dd className="text-gray-200">{formatCents(charge.amountCents)}</dd>
        </div>
        <div>
          <dt className="text-xs text-gray-400">Multa</dt>
          <dd className="text-gray-200">{formatCents(charge.fineCents)}</dd>
        </div>
        <div>
          <dt className="text-xs text-gray-400">Juros</dt>
          <dd className="text-gray-200">
            {formatCents(charge.interestCents)}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-gray-400">Total</dt>
          <dd className="font-medium text-white">
            {formatCents(charge.totalCents)}
          </dd>
        </div>
      </dl>

      <form action={formAction} className="space-y-3">
        <input type="hidden" name="chargeId" value={charge.id} />
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <Label htmlFor={`amount-${charge.id}`} className={labelClass}>
              Valor base (R$)
            </Label>
            <Input
              id={`amount-${charge.id}`}
              name="amount"
              defaultValue={charge.amountInput}
              placeholder="Ex.: 200,00"
              required
              className={inputClass}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor={`dueDate-${charge.id}`} className={labelClass}>
              Vencimento
            </Label>
            <Input
              id={`dueDate-${charge.id}`}
              name="dueDate"
              defaultValue={charge.dueDateLabel}
              placeholder="DD/MM/AAAA"
              required
              className={inputClass}
            />
          </div>
        </div>
        <label className="flex cursor-pointer items-start gap-2 text-sm text-gray-300">
          <input
            type="checkbox"
            name="lateFeeWaived"
            defaultChecked={charge.lateFeeWaived}
            className="mt-0.5 size-4 accent-brand"
          />
          <span>
            Perdoar multa e juros
            <span className="block text-xs text-gray-400">
              O cliente paga só o valor base, mesmo com atraso.
            </span>
          </span>
        </label>
        {state?.error && (
          <p className="text-sm text-destructive">{state.error}</p>
        )}
        {state?.ok && !isPending && (
          <p className="text-sm text-emerald-300">Cobrança atualizada.</p>
        )}
        <Button type="submit" disabled={isPending} className="w-full">
          {isPending ? "Salvando..." : "Salvar cobrança"}
        </Button>
      </form>
    </div>
  );
}

export function PendingChargesForm({
  charges,
  showBranch,
}: {
  charges: AdminPendingCharge[];
  showBranch: boolean;
}) {
  if (charges.length === 0) {
    return (
      <p className="py-6 text-center text-sm text-gray-400">
        Nenhuma cobrança pendente para este cliente.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Cobranças pendentes do cliente. Edite valor, vencimento ou perdoe
        multa e juros — o efeito é imediato na página de cobrança dele.
      </p>
      {charges.map((charge) => (
        <ChargeEditForm
          key={charge.id}
          charge={charge}
          showBranch={showBranch}
        />
      ))}
    </div>
  );
}
