"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import {
  cancelPreapprovalAction,
  createManualPaymentAction,
  createPreapprovalAction,
  type BillingActionState,
} from "./actions";

const initialState: BillingActionState = null;

export function PayButton({ paymentId }: { paymentId: string }) {
  const [state, formAction, isPending] = useActionState(
    createManualPaymentAction,
    initialState,
  );
  return (
    <div>
      <form action={formAction}>
        <input type="hidden" name="paymentId" value={paymentId} />
        <Button type="submit" size="sm" disabled={isPending}>
          {isPending ? "Abrindo..." : "Pagar no Mercado Pago"}
        </Button>
      </form>
      {state?.error && (
        <p className="mt-1 text-xs text-destructive">{state.error}</p>
      )}
    </div>
  );
}

export function AuthorizeButton() {
  const [state, formAction, isPending] = useActionState(
    createPreapprovalAction,
    initialState,
  );
  return (
    <div>
      <form action={formAction}>
        <Button type="submit" disabled={isPending}>
          {isPending ? "Abrindo..." : "Autorizar assinatura no cartão"}
        </Button>
      </form>
      {state?.error && (
        <p className="mt-1 text-xs text-destructive">{state.error}</p>
      )}
    </div>
  );
}

export function CancelPreapprovalButton() {
  const [state, formAction, isPending] = useActionState(
    cancelPreapprovalAction,
    initialState,
  );
  return (
    <div>
      <form
        action={formAction}
        onSubmit={(event) => {
          if (
            !window.confirm(
              "Cancelar a assinatura? A mensalidade volta a precisar de pagamento manual até você autorizar de novo.",
            )
          ) {
            event.preventDefault();
          }
        }}
      >
        <Button type="submit" variant="destructive" disabled={isPending} className="text-white">
          {isPending ? "Cancelando..." : "Cancelar assinatura"}
        </Button>
      </form>
      {state?.error && (
        <p className="mt-1 text-xs text-destructive">{state.error}</p>
      )}
    </div>
  );
}
