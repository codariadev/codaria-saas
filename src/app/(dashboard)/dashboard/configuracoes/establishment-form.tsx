"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { EstablishmentFormState } from "./actions";

const inputClass =
  "border-white/20 bg-white/5 text-white placeholder:text-gray-500";
const labelClass = "text-gray-300";

export default function EstablishmentForm({
  name,
  phone,
  address,
  action,
}: {
  name: string;
  phone: string | null;
  address: string | null;
  action: (
    prevState: EstablishmentFormState,
    formData: FormData,
  ) => Promise<EstablishmentFormState>;
}) {
  const [state, formAction, pending] = useActionState(action, null);

  return (
    <form action={formAction} className="space-y-4">
      {state?.error && (
        <p className="rounded-md bg-destructive/10 px-3 py-2 text-center text-sm text-destructive">
          {state.error}
        </p>
      )}

      <div className="space-y-2">
        <Label htmlFor="name" className={labelClass}>
          Nome do negócio
        </Label>
        <Input
          id="name"
          name="name"
          required
          minLength={2}
          placeholder="Ex.: Barbearia do Zé"
          defaultValue={name}
          className={inputClass}
        />
        <p className="text-xs text-gray-400">
          Vale só para esta filial. O rótulo da filial e o endereço (slug)
          não mudam aqui.
        </p>
      </div>

      <div className="space-y-2">
        <Label htmlFor="phone" className={labelClass}>
          Telefone (opcional)
        </Label>
        <Input
          id="phone"
          name="phone"
          inputMode="tel"
          placeholder="Ex.: (48) 99999-9999"
          defaultValue={phone ?? ""}
          className={inputClass}
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="address" className={labelClass}>
          Endereço (opcional)
        </Label>
        <textarea
          id="address"
          name="address"
          rows={3}
          placeholder="Rua, número, bairro, cidade"
          defaultValue={address ?? ""}
          className="flex min-h-9 w-full rounded-md border border-white/20 bg-white/5 px-3 py-2 text-sm text-white outline-none placeholder:text-gray-500 focus-visible:ring-2 focus-visible:ring-brand"
        />
      </div>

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
