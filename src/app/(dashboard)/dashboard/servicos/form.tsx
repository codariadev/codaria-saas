"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { centsToInput } from "@/lib/money";
import type { ServiceFormState } from "./actions";

export type ServiceInitial = {
  id: string;
  name: string;
  description: string | null;
  priceCents: number;
  durationMinutes: number;
  active: boolean;
  commissionPercent: number | null;
};

const inputClass =
  "border-white/20 bg-white/5 text-white placeholder:text-gray-500";
const labelClass = "text-gray-300";

export default function ServiceForm({
  initial,
  action,
  submitLabel,
}: {
  initial?: ServiceInitial | null;
  action: (
    prevState: ServiceFormState,
    formData: FormData,
  ) => Promise<ServiceFormState>;
  submitLabel: string;
}) {
  const [state, formAction, pending] = useActionState(action, null);

  return (
    <form action={formAction} className="space-y-4">
      {initial && <input type="hidden" name="id" value={initial.id} />}

      {state?.error && (
        <p className="rounded-md bg-destructive/10 px-3 py-2 text-center text-sm text-destructive">
          {state.error}
        </p>
      )}

      <div className="space-y-2">
        <Label htmlFor="name" className={labelClass}>
          Nome
        </Label>
        <Input
          id="name"
          name="name"
          required
          minLength={2}
          placeholder="Ex.: Corte social"
          defaultValue={initial?.name ?? ""}
          className={inputClass}
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="description" className={labelClass}>
          Descrição (opcional)
        </Label>
        <textarea
          id="description"
          name="description"
          rows={3}
          placeholder="Detalhes do serviço"
          defaultValue={initial?.description ?? ""}
          className="flex min-h-9 w-full rounded-md border border-white/20 bg-white/5 px-3 py-2 text-sm text-white outline-none placeholder:text-gray-500 focus-visible:ring-2 focus-visible:ring-brand"
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="space-y-2">
          <Label htmlFor="price" className={labelClass}>
            Preço (R$)
          </Label>
          <Input
            id="price"
            name="price"
            required
            inputMode="decimal"
            placeholder="49,90"
            defaultValue={
              initial ? centsToInput(initial.priceCents) : ""
            }
            className={inputClass}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="duration" className={labelClass}>
            Duração (minutos)
          </Label>
          <Input
            id="duration"
            name="duration"
            required
            type="number"
            min={1}
            step={1}
            placeholder="60"
            defaultValue={initial?.durationMinutes ?? 60}
            className={inputClass}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="commissionPercent" className={labelClass}>
            Comissão (%)
          </Label>
          <Input
            id="commissionPercent"
            name="commissionPercent"
            type="number"
            min={0}
            max={100}
            step={1}
            placeholder="Ex.: 10"
            defaultValue={initial?.commissionPercent ?? ""}
            className={inputClass}
          />
          <p className="text-xs text-gray-400">
            Se vazio, vale a comissão do profissional. Se nenhum tiver, a
            comissão é zero.
          </p>
        </div>
      </div>

      <label className="flex cursor-pointer items-center gap-2 text-sm text-gray-300">
        <input
          type="checkbox"
          name="active"
          defaultChecked={initial?.active ?? true}
          className="size-4 accent-brand"
        />
        Serviço ativo (aparece no agendamento)
      </label>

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
