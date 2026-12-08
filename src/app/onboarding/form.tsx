"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createTenantAction } from "./actions";
import { slugify } from "@/lib/slug";

/**
 * Formulário de criação de estabelecimento. O nome é o do negócio — o
 * mesmo para todas as filiais — e o que diferencia uma filial da outra é
 * a identificação da filial ("Matriz", "Centro"...). O slug é preenchido
 * automaticamente a partir de nome + filial, mas pode ser editado —
 * depois que o usuário mexe no slug, ele para de acompanhar os campos.
 *
 * Ao criar outra filial, o nome do negócio aparece só como texto (não é
 * um campo) e vai no formulário por um input escondido — o `readOnly` no
 * Input do projeto não travava o campo de verdade.
 */
export default function OnboardingForm({
  isFirst,
  businessName,
}: {
  isFirst: boolean;
  businessName?: string | null;
}) {
  const [state, action, pending] = useActionState(createTenantAction, null);
  const [name, setName] = useState(businessName ?? "");
  const [branchLabel, setBranchLabel] = useState("Matriz");
  const [slug, setSlug] = useState(() =>
    businessName ? slugify(`${businessName} Matriz`) : "",
  );
  const [slugTouched, setSlugTouched] = useState(false);

  function updateSlug(nextName: string, nextLabel: string) {
    if (!slugTouched) {
      setSlug(slugify(`${nextName} ${nextLabel}`.trim()));
    }
  }

  function handleNameChange(value: string) {
    setName(value);
    updateSlug(value, branchLabel);
  }

  function handleLabelChange(value: string) {
    setBranchLabel(value);
    updateSlug(name, value);
  }

  return (
    <form action={action} className="space-y-4">
      {state?.error && (
        <p className="rounded-md bg-destructive/10 px-3 py-2 text-center text-sm text-destructive">
          {state.error}
        </p>
      )}

      <div className="space-y-2">
        <Label htmlFor="name" className="text-gray-300">
          Nome do estabelecimento
        </Label>
        {isFirst ? (
          <Input
            id="name"
            name="name"
            required
            minLength={2}
            placeholder="Ex.: Barbearia do Zé"
            value={name}
            onChange={(e) => handleNameChange(e.target.value)}
            className="border-white/20 bg-white/5 text-white placeholder:text-gray-500"
          />
        ) : (
          <>
            <p className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-gray-300">
              {name}
            </p>
            <input type="hidden" name="name" value={name} />
          </>
        )}
        <p className="text-xs text-gray-400">
          {isFirst
            ? "O nome do negócio — o mesmo para todas as filiais."
            : "O nome do negócio é o mesmo em todas as filiais — não dá para mudar aqui."}
        </p>
      </div>

      <div className="space-y-2">
        <Label htmlFor="branchLabel" className="text-gray-300">
          Identificação da filial
        </Label>
        <Input
          id="branchLabel"
          name="branchLabel"
          required
          minLength={2}
          placeholder="Ex.: Matriz, Centro, Trindade"
          value={branchLabel}
          onChange={(e) => handleLabelChange(e.target.value)}
          className="border-white/20 bg-white/5 text-white placeholder:text-gray-500"
        />
        <p className="text-xs text-gray-400">
          É o que diferencia uma filial da outra. A primeira costuma ser a
          Matriz.
        </p>
      </div>

      <div className="space-y-2">
        <Label htmlFor="slug" className="text-gray-300">
          Endereço (slug)
        </Label>
        <Input
          id="slug"
          name="slug"
          required
          placeholder="barbearia-do-ze-matriz"
          value={slug}
          onChange={(e) => {
            setSlugTouched(true);
            setSlug(e.target.value.toLowerCase());
          }}
          className="border-white/20 bg-white/5 text-white placeholder:text-gray-500"
        />
        <p className="text-xs text-gray-400">
          Gerado a partir do nome + filial. Identificador único desta
          filial. Letras minúsculas, números e hífens.
        </p>
      </div>

      <div className="space-y-2">
        <Label htmlFor="phone" className="text-gray-300">
          Telefone / WhatsApp (opcional)
        </Label>
        <Input
          id="phone"
          name="phone"
          type="tel"
          placeholder="(48) 99999-9999"
          className="border-white/20 bg-white/5 text-white placeholder:text-gray-500"
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="address" className="text-gray-300">
          Endereço (opcional)
        </Label>
        <Input
          id="address"
          name="address"
          placeholder="Rua, número, bairro, cidade"
          className="border-white/20 bg-white/5 text-white placeholder:text-gray-500"
        />
      </div>

      <Button
        type="submit"
        className="w-full rounded-xl bg-brand font-semibold text-brand-foreground hover:bg-brand/90"
        disabled={pending}
      >
        {pending
          ? "Criando..."
          : isFirst
            ? "Criar meu estabelecimento"
            : "Criar nova filial"}
      </Button>
    </form>
  );
}
