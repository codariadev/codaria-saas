"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";

/**
 * Botão de excluir com confirmação. Recebe a server action de exclusão
 * (que lê o `id` do FormData) e só envia depois do `confirm` do navegador.
 */
export default function DeleteButton({
  id,
  label,
  action,
}: {
  id: string;
  label: string;
  action: (formData: FormData) => Promise<void>;
}) {
  const [confirming, setConfirming] = useState(false);

  return (
    <form
      action={async (formData: FormData) => {
        if (!confirming) {
          setConfirming(true);
          return;
        }
        await action(formData);
      }}
    >
      <input type="hidden" name="id" value={id} />
      <Button
        type="submit"
        variant="ghost"
        size="sm"
        className={
          confirming
            ? "text-destructive hover:bg-destructive/10 hover:text-destructive"
            : "text-gray-400 hover:bg-white/5 hover:text-white"
        }
      >
        {confirming ? `Excluir ${label}?` : "Excluir"}
      </Button>
    </form>
  );
}
