"use client";

import Link from "next/link";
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
  salePending,
  receptionistMode = false,
}: {
  id: string;
  status: AppointmentStatus;
  salePending?: boolean;
  receptionistMode?: boolean;
}) {
  const [confirmingCancel, setConfirmingCancel] = useState(false);

  if (status === "completed" && salePending && !receptionistMode) {
    return (
      <Link
        href={`/dashboard/pdv?appointmentId=${id}`}
        className="inline-flex h-7 items-center rounded-lg px-2.5 text-[0.8rem] font-medium text-amber-300 hover:bg-amber-400/10 hover:text-amber-200"
      >
        Abrir PDV
      </Link>
    );
  }

  if (status !== "scheduled") return null;

  return (
    <>
      <Link
        href={`/dashboard/agendamentos/${id}/editar`}
        className="inline-flex h-7 items-center rounded-lg px-2.5 text-[0.8rem] font-medium text-gray-300 hover:bg-white/5 hover:text-white"
      >
        Editar
      </Link>
      {!receptionistMode && (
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
      )}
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
