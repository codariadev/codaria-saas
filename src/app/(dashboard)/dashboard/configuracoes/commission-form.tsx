"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { toggleCommissionAction } from "../financeiro/actions";

export default function CommissionForm({
  commissionEnabled,
}: {
  commissionEnabled: boolean;
}) {
  const [state, formAction, pending] = useActionState(
    toggleCommissionAction,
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
