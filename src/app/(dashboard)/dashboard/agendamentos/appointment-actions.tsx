"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { AppointmentStatus } from "@/db/schema";
import {
  cancelAppointmentAction,
  completeAppointmentAction,
} from "./actions";

export default function AppointmentActions({
  id,
  status,
}: {
  id: string;
  status: AppointmentStatus;
}) {
  const [confirmingCancel, setConfirmingCancel] = useState(false);

  if (status !== "scheduled") return null;

  return (
    <>
      <form action={completeAppointmentAction}>
        <input type="hidden" name="id" value={id} />
        <Button
          type="submit"
          variant="ghost"
          size="sm"
          className="text-emerald-300 hover:bg-emerald-400/10 hover:text-emerald-200"
        >
          Concluir
        </Button>
      </form>
      <form
        action={async (formData: FormData) => {
          if (!confirmingCancel) {
            setConfirmingCancel(true);
            return;
          }
          await cancelAppointmentAction(formData);
        }}
      >
        <input type="hidden" name="id" value={id} />
        <Button
          type="submit"
          variant="ghost"
          size="sm"
          className={
            confirmingCancel
              ? "text-destructive hover:bg-destructive/10 hover:text-destructive"
              : "text-gray-400 hover:bg-white/5 hover:text-white"
          }
        >
          {confirmingCancel ? "Confirmar cancelamento?" : "Cancelar"}
        </Button>
      </form>
    </>
  );
}
