"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { updateCommissionSettingsAction } from "../financeiro/actions";

export default function CommissionForm({
  commissionEnabled,
  commissionMode,
}: {
  commissionEnabled: boolean;
  commissionMode: string;
}) {
  const [state, formAction, pending] = useActionState(
    updateCommissionSettingsAction,
    null,
  );

  return (
    <form action={formAction} className="space-y-4">
      {state?.error && (
        <p className="rounded-md bg-destructive/10 px-3 py-2 text-center text-sm text-destructive">
          {state.error}
        </p>
      )}

      <label className="flex cursor-pointer items-start gap-2 text-sm text-gray-300">
        <input
          type="checkbox"
          name="enabled"
          defaultChecked={commissionEnabled}
          className="mt-0.5 size-4 accent-brand"
        />
        <span>
          <span className="font-medium text-white">
            Calcular comissão nos atendimentos
          </span>
          <span className="block text-xs text-gray-400">
            Desligada, nenhuma comissão é calculada — mesmo com % configurado
            no serviço ou no profissional. Os valores já gravados não mudam.
          </span>
        </span>
      </label>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-white">
          Como a comissão é calculada
        </legend>
        <label className="flex cursor-pointer items-start gap-2 text-sm text-gray-300">
          <input
            type="radio"
            name="mode"
            value="single"
            defaultChecked={commissionMode !== "stacked"}
            className="mt-0.5 size-4 accent-brand"
          />
          <span>
            <span className="font-medium text-white">Taxa única</span>
            <span className="block text-xs text-gray-400">
              Vale o % do profissional quando preenchido, senão o % do
              serviço. Um só % por atendimento.
            </span>
          </span>
        </label>
        <label className="flex cursor-pointer items-start gap-2 text-sm text-gray-300">
          <input
            type="radio"
            name="mode"
            value="stacked"
            defaultChecked={commissionMode === "stacked"}
            className="mt-0.5 size-4 accent-brand"
          />
          <span>
            <span className="font-medium text-white">Fixa + adicional</span>
            <span className="block text-xs text-gray-400">
              O % do profissional é a comissão fixa sobre o valor cheio, e o
              % do serviço é um adicional sobre o que sobrou. Bom para
              incentivar serviços com pouca procura.
            </span>
          </span>
        </label>
      </fieldset>

      <Button
        type="submit"
        className="w-full rounded-xl bg-brand font-semibold text-brand-foreground hover:bg-brand/90"
        disabled={pending}
      >
        {pending ? "Salvando..." : "Salvar"}
      </Button>
    </form>
  );
}
