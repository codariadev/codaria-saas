"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { ClientFormState } from "./actions";

export type ClientInitial = {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  notes: string | null;
};

const inputClass =
  "border-white/20 bg-white/5 text-white placeholder:text-gray-500";
const labelClass = "text-gray-300";

/** Formulário de cliente, usado para criar e para editar. */
export default function ClientForm({
  initial,
  action,
  submitLabel,
}: {
  initial?: ClientInitial | null;
  action: (
    prevState: ClientFormState,
    formData: FormData,
  ) => Promise<ClientFormState>;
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
          placeholder="Ex.: Maria Souza"
          defaultValue={initial?.name ?? ""}
          className={inputClass}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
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

        <div className="space-y-2">
          <Label htmlFor="email" className={labelClass}>
            E-mail (opcional)
          </Label>
          <Input
            id="email"
            name="email"
            type="email"
            placeholder="cliente@email.com"
            defaultValue={initial?.email ?? ""}
            className={inputClass}
          />
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="notes" className={labelClass}>
          Observações (opcional)
        </Label>
        <textarea
          id="notes"
          name="notes"
          rows={3}
          placeholder="Preferências, alergias, observações..."
          defaultValue={initial?.notes ?? ""}
          className="flex min-h-9 w-full rounded-md border border-white/20 bg-white/5 px-3 py-2 text-sm text-white outline-none placeholder:text-gray-500 focus-visible:ring-2 focus-visible:ring-brand"
        />
      </div>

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
