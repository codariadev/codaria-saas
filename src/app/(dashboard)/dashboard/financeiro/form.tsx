"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { TransactionFormState } from "./actions";

export type FinanceProfessional = {
  id: string;
  name: string;
};

const inputClass =
  "border-white/20 bg-white/5 text-white placeholder:text-gray-500";
const labelClass = "text-gray-300";
const selectClass =
  "w-full rounded-xl border border-white/20 bg-white/5 px-3 py-2 text-sm text-white outline-none focus-visible:ring-2 focus-visible:ring-brand";

function isoToBr(iso: string): string {
  const [year, month, day] = iso.split("-");
  return `${day}/${month}/${year}`;
}
function maskDate(value: string): string {
  const digits = value.replace(/\D/g, "").slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

export default function TransactionForm({
  professionals,
  defaultDate,
  dailyCash = false,
  action,
  submitLabel,
}: {
  professionals: FinanceProfessional[];
  defaultDate: string;
  dailyCash?: boolean;
  action: (
    prevState: TransactionFormState,
    formData: FormData,
  ) => Promise<TransactionFormState>;
  submitLabel: string;
}) {
  const [state, formAction, pending] = useActionState(action, null);
  const [dateText, setDateText] = useState(isoToBr(defaultDate));

  return (
    <form action={formAction} className="space-y-4">
      {state?.error && (
        <p className="rounded-md bg-destructive/10 px-3 py-2 text-center text-sm text-destructive">
          {state.error}
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="type" className={labelClass}>
            Tipo
          </Label>
          <select
            id="type"
            name="type"
            required
            defaultValue=""
            className={selectClass}
          >
            <option value="" className="bg-surface text-white">
              Selecione o tipo
            </option>
            <option value="income" className="bg-surface text-white">
              Receita
            </option>
            <option value="expense" className="bg-surface text-white">
              Despesa
            </option>
          </select>
        </div>

        <div className="space-y-2">
          <Label htmlFor="amount" className={labelClass}>
            Valor (R$)
          </Label>
          <Input
            id="amount"
            name="amount"
            required
            inputMode="decimal"
            placeholder="49,90"
            className={inputClass}
          />
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="description" className={labelClass}>
          Descrição
        </Label>
        <Input
          id="description"
          name="description"
          required
          minLength={2}
          placeholder="Ex.: Venda de produto, Aluguel do salão"
          className={inputClass}
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="category" className={labelClass}>
          Categoria (opcional)
        </Label>
        <Input
          id="category"
          name="category"
          placeholder="Ex.: Aluguel, Produtos, Venda avulsa"
          className={inputClass}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {!dailyCash && (
        <div className="space-y-2">
          <Label htmlFor="date" className={labelClass}>
            Data
          </Label>
          <Input
            id="date"
            name="date"
            required
            type="text"
            inputMode="numeric"
            placeholder="DD/MM/AAAA"
            value={dateText}
            onChange={(e) => setDateText(maskDate(e.target.value))}
            maxLength={10}
            className={inputClass}
          />
        </div>
        )}

        <div className="space-y-2">
          <Label htmlFor="professionalId" className={labelClass}>
            Profissional (opcional)
          </Label>
          <select
            id="professionalId"
            name="professionalId"
            defaultValue=""
            className={selectClass}
          >
            <option value="" className="bg-surface text-white">
              Nenhum (não vincular)
            </option>
            {professionals.map((professional) => (
              <option
                key={professional.id}
                value={professional.id}
                className="bg-surface text-white"
              >
                {professional.name}
              </option>
            ))}
          </select>
          <p className="text-xs text-gray-400">
            Vincule a quem fez a venda ou o atendimento.
          </p>
        </div>
      </div>

      {dailyCash && (
        <p className="text-xs text-gray-400">
          No plano Essencial o Financeiro é o caixa do dia: o lançamento
          entra com a data de hoje.
        </p>
      )}

      <Button
        type="submit"
        className="w-full rounded-xl bg-brand font-semibold text-brand-foreground hover:bg-brand/90"
        disabled={pending}
      >
        {pending ? "Salvando..." : submitLabel}
      </Button>
    </form>
  );
}
