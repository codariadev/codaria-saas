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
  commissionPercent: number | null;
  userId: string | null;
};

export type ProfessionalBranch = {
  id: string;
  name: string;
  branchLabel: string;
};

const inputClass =
  "border-white/20 bg-white/5 text-white placeholder:text-gray-500";
const labelClass = "text-gray-300";

export default function ProfessionalForm({
  initial,
  branches,
  selectedTenantIds,
  canMarkOwner,
  action,
  submitLabel,
}: {
  initial?: ProfessionalInitial | null;
  branches: ProfessionalBranch[];
  selectedTenantIds: string[];
  canMarkOwner: boolean;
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
          placeholder="Ex.: 40"
          defaultValue={initial?.commissionPercent ?? ""}
          className={inputClass}
        />
        <p className="text-xs text-gray-400">
          Se vazio, vale a comissão do serviço. Se preenchido, passa por
          cima da comissão do serviço.
        </p>
      </div>

      {branches.length > 1 ? (
        <div className="space-y-2">
          <Label className={labelClass}>Filiais onde atende</Label>
          <div className="space-y-2 rounded-xl border border-white/10 bg-white/5 p-3">
            {branches.map((branch) => (
              <label
                key={branch.id}
                className="flex cursor-pointer items-center gap-2 text-sm text-gray-300"
              >
                <input
                  type="checkbox"
                  name="tenantIds"
                  value={branch.id}
                  defaultChecked={selectedTenantIds.includes(branch.id)}
                  className="size-4 accent-brand"
                />
                {branch.name} — {branch.branchLabel}
              </label>
            ))}
          </div>
          <p className="text-xs text-gray-400">
            O profissional só aparece nas filiais marcadas aqui.
          </p>
        </div>
      ) : (
        <>
          {selectedTenantIds.map((id) => (
            <input key={id} type="hidden" name="tenantIds" value={id} />
          ))}
          <p className="text-xs text-gray-400">Atende nesta filial.</p>
        </>
      )}

      <label className="flex cursor-pointer items-center gap-2 text-sm text-gray-300">
        <input
          type="checkbox"
          name="active"
          defaultChecked={initial?.active ?? true}
          className="size-4 accent-brand"
        />
        Profissional ativo (aparece no agendamento)
      </label>

      {canMarkOwner && (
        <div className="space-y-1">
          <label className="flex cursor-pointer items-center gap-2 text-sm text-gray-300">
            <input
              type="checkbox"
              name="isOwner"
              defaultChecked={Boolean(initial?.userId)}
              className="size-4 accent-brand"
            />
            Este profissional é o dono do estabelecimento
          </label>
          <p className="text-xs text-gray-400">
            O dono aparece no agendamento e não gera comissão para si mesmo.
          </p>
        </div>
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
