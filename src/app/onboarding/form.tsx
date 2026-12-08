"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createTenantAction } from "./actions";
import { slugify } from "@/lib/slug";

/**
 * Formulário de criação de estabelecimento. O slug é preenchido
 * automaticamente a partir do nome, mas pode ser editado — depois que o
 * usuário mexe no slug, ele para de acompanhar o nome.
 */
export default function OnboardingForm({ isFirst }: { isFirst: boolean }) {
  const [state, action, pending] = useActionState(createTenantAction, null);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);

  function handleNameChange(value: string) {
    setName(value);
    if (!slugTouched) {
      setSlug(slugify(value));
    }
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
        <p className="text-xs text-gray-400">
          O nome do negócio — o mesmo para todas as filiais.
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
          placeholder="barbearia-do-ze"
          value={slug}
          onChange={(e) => {
            setSlugTouched(true);
            setSlug(e.target.value.toLowerCase());
          }}
          className="border-white/20 bg-white/5 text-white placeholder:text-gray-500"
        />
        <p className="text-xs text-gray-400">
          Identificador único desta filial. Letras minúsculas, números e
          hífens.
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
