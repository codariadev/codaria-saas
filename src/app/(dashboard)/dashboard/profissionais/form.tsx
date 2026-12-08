"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { ProfessionalFormState } from "./actions";

export type ProfessionalInitial = {
  id: string;
  name: string;
  phone: string | null;
  active: boolean;
};

const inputClass =
  "border-white/20 bg-white/5 text-white placeholder:text-gray-500";
const labelClass = "text-gray-300";

/** Formulário de profissional, usado para criar e para editar. */
export default function ProfessionalForm({
  initial,
  action,
  submitLabel,
}: {
  initial?: ProfessionalInitial | null;
  action: (
    prevState: ProfessionalFormState,
    formData: FormData,
  ) => Promise<ProfessionalFormState>;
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
          placeholder="Ex.: Carlos Silva"
          defaultValue={initial?.name ?? ""}
          className={inputClass}
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="phone" className={labelClass}>
          Telefone / WhatsApp (opcional)
        </Label>
        <Input
          id="phone"
          name="phone"
          type="tel"
          placeholder="(48) 99999-9999"
          defaultValue={initial?.phone ?? ""}
          className={inputClass}
        />
      </div>

      <label className="flex cursor-pointer items-center gap-2 text-sm text-gray-300">
        <input
          type="checkbox"
          name="active"
          defaultChecked={initial?.active ?? true}
          className="size-4 accent-[#a78bfa]"
        />
        Profissional ativo (aparece no agendamento)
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
