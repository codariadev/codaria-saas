"use client";

import { useActionState, useState } from "react";
import { ConciergeBell, LockKeyhole } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toggleReceptionistModeAction } from "./actions";

export default function ReceptionistModeButton({
  active,
}: {
  active: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [state, formAction, pending] = useActionState(
    toggleReceptionistModeAction,
    null,
  );

  return (
    <>
      {active && (
        <span className="hidden shrink-0 rounded-full bg-amber-400/15 px-2.5 py-1 text-xs font-semibold text-amber-300 lg:inline-flex">
          Modo recepcionista ativo
        </span>
      )}
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => setOpen(true)}
        className={active ? "text-amber-300 hover:text-amber-200" : undefined}
      >
        {active ? (
          <LockKeyhole className="size-4" />
        ) : (
          <ConciergeBell className="size-4" />
        )}
        <span className="hidden sm:inline">
          {active ? "Sair do modo" : "Modo recepcionista"}
        </span>
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {active
                ? "Sair do modo recepcionista"
                : "Ativar modo recepcionista"}
            </DialogTitle>
            <DialogDescription>
              {active
                ? "Digite a senha do dono para voltar ao acesso completo."
                : "Digite a senha do dono para liberar só a agenda, os clientes, o PDV e o caixa do dia."}
            </DialogDescription>
          </DialogHeader>

          <form action={formAction} className="space-y-4">
            {state?.error && (
              <p className="rounded-md bg-destructive/10 px-3 py-2 text-center text-sm text-destructive">
                {state.error}
              </p>
            )}
            <div className="space-y-2">
              <Label htmlFor="receptionist-password" className="text-gray-300">
                Senha do dono
              </Label>
              <Input
                id="receptionist-password"
                name="password"
                type="password"
                required
                autoComplete="current-password"
                autoFocus
                className="border-white/20 bg-white/5 text-white placeholder:text-gray-500"
              />
            </div>
            <Button
              type="submit"
              disabled={pending}
              className="w-full rounded-xl bg-brand font-semibold text-brand-foreground hover:bg-brand/90"
            >
              {pending
                ? "Confirmando..."
                : active
                  ? "Sair do modo"
                  : "Ativar modo"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
