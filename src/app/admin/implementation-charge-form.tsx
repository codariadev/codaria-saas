"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatCents } from "@/lib/money";
import {
  createImplementationChargeAction,
  type ImplementationChargeState,
} from "./actions";

const initialState: ImplementationChargeState = null;

const inputClass =
  "border-white/20 bg-white/5 text-white placeholder:text-gray-500";
const labelClass = "text-gray-300";

function nextAnniversaryBr(createdAt: Date): string {
  const brt = new Date(createdAt.getTime() - 3 * 60 * 60 * 1000);
  const anchorDay = brt.getUTCDate();
  const month = brt.getUTCMonth() + 1;
  const year = brt.getUTCFullYear();
  const nextMonth = month === 12 ? 1 : month + 1;
  const nextYear = month === 12 ? year + 1 : year;
  const lastDay = new Date(Date.UTC(nextYear, nextMonth, 0)).getUTCDate();
  const day = Math.min(anchorDay, lastDay);
  return `${String(day).padStart(2, "0")}/${String(nextMonth).padStart(2, "0")}/${nextYear}`;
}

export function ImplementationChargeForm({
  tenantId,
  tenantName,
  branchLabel,
  createdAt,
  onDone,
}: {
  tenantId: string;
  tenantName: string;
  branchLabel: string;
  createdAt: Date | string;
  onDone: () => void;
}) {
  const [state, formAction, isPending] = useActionState(
    createImplementationChargeAction,
    initialState,
  );
  const [copied, setCopied] = useState(false);
  const defaultDueDate = nextAnniversaryBr(new Date(createdAt));
  if (state?.checkoutUrl) {
    return (
      <div className="space-y-4">
        <p className="text-sm">
          Cobrança de {formatCents(state.amountCents ?? 0)} criada para{" "}
          <span className="font-medium">
            {tenantName} — {branchLabel}
          </span>
          , com vencimento em {state.dueDate}.
        </p>
        <div className="space-y-1">
          <Label className={labelClass}>Link de pagamento</Label>
          <div className="flex gap-2">
            <Input value={state.checkoutUrl} readOnly className={inputClass} />
            <Button
              type="button"
              variant="outline"
              onClick={async () => {
                await navigator.clipboard.writeText(state.checkoutUrl ?? "");
                setCopied(true);
              }}
            >
              {copied ? "Copiado" : "Copiar"}
            </Button>
          </div>
        </div>
        <p className="text-sm text-muted-foreground">
          Copie o link e envie manualmente ao cliente (por exemplo, no
          WhatsApp). O sistema não envia nada sozinho. O cliente paga na
          página de cobrança dele ou pelo link.
        </p>
        <Button type="button" onClick={onDone} className="w-full">
          Concluir
        </Button>
      </div>
    );
  }
  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="tenantId" value={tenantId} />
      <p className="text-sm text-muted-foreground">
        Taxa única de implantação para{" "}
        <span className="font-medium">
          {tenantName} — {branchLabel}
        </span>
        . O valor é variável: digite o combinado com o cliente.
      </p>
      <div className="space-y-1">
        <Label htmlFor="amount" className={labelClass}>Valor (R$)</Label>
        <Input
          id="amount"
          name="amount"
          placeholder="Ex.: 350,00"
          required
          className={inputClass}
        />
      </div>
      <div className="space-y-1">
        <Label htmlFor="dueDate" className={labelClass}>Vencimento</Label>
        <Input
          id="dueDate"
          name="dueDate"
          defaultValue={defaultDueDate}
          placeholder="DD/MM/AAAA"
          required
          className={inputClass}
        />
      </div>
      <div className="space-y-1">
        <Label htmlFor="description" className={labelClass}>Descrição</Label>
        <Input
          id="description"
          name="description"
          defaultValue="Taxa de implantação — Codaria SaaS"
          required
          className={inputClass}
        />
      </div>
      {state?.error && (
        <p className="text-sm text-destructive">{state.error}</p>
      )}
      <Button type="submit" disabled={isPending} className="w-full">
        {isPending ? "Gerando..." : "Gerar cobrança e link de pagamento"}
      </Button>
    </form>
  );
}
