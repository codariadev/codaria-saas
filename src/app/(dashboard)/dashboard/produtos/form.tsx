"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { centsToInput } from "@/lib/money";
import type { ProductFormState } from "./actions";

export type ProductInitial = {
  id: string;
  name: string;
  quantity: number;
  costCents: number;
  priceCents: number;
  minQuantity: number;
};

const inputClass =
  "border-white/20 bg-white/5 text-white placeholder:text-gray-500";
const labelClass = "text-gray-300";

export default function ProductForm({
  initial,
  action,
  submitLabel,
}: {
  initial?: ProductInitial | null;
  action: (
    prevState: ProductFormState,
    formData: FormData,
  ) => Promise<ProductFormState>;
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
          placeholder="Ex.: Shampoo neutro 500ml"
          defaultValue={initial?.name ?? ""}
          className={inputClass}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="quantity" className={labelClass}>
            Quantidade em estoque
          </Label>
          <Input
            id="quantity"
            name="quantity"
            required
            type="number"
            min={0}
            step={1}
            placeholder="0"
            defaultValue={initial?.quantity ?? 0}
            className={inputClass}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="minQuantity" className={labelClass}>
            Estoque mínimo
          </Label>
          <Input
            id="minQuantity"
            name="minQuantity"
            required
            type="number"
            min={0}
            step={1}
            placeholder="0"
            defaultValue={initial?.minQuantity ?? 0}
            className={inputClass}
          />
          <p className="text-xs text-gray-400">
            Quando a quantidade chegar a esse valor, o produto aparece como
            estoque baixo.
          </p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="cost" className={labelClass}>
            Preço de custo (R$)
          </Label>
          <Input
            id="cost"
            name="cost"
            required
            inputMode="decimal"
            placeholder="12,90"
            defaultValue={initial ? centsToInput(initial.costCents) : ""}
            className={inputClass}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="price" className={labelClass}>
            Preço de venda (R$)
          </Label>
          <Input
            id="price"
            name="price"
            required
            inputMode="decimal"
            placeholder="29,90"
            defaultValue={initial ? centsToInput(initial.priceCents) : ""}
            className={inputClass}
          />
        </div>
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
