"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatCents } from "@/lib/money";
import type { AppointmentFormState } from "./actions";

export type AppointmentClient = {
  id: string;
  name: string;
};

export type AppointmentProfessional = {
  id: string;
  name: string;
};

export type AppointmentInitialValues = {
  clientId: string;
  professionalId: string;
  serviceId: string;
  date: string;
  time: string;
  notes: string | null;
};

export type AppointmentService = {
  id: string;
  name: string;
  priceCents: number;
  durationMinutes: number;
};

const inputClass =
  "border-white/20 bg-white/5 text-white placeholder:text-gray-500";
const labelClass = "text-gray-300";
const selectClass =
  "w-full rounded-xl border border-white/20 bg-white/5 px-3 py-2 text-sm text-white outline-none focus-visible:ring-2 focus-visible:ring-brand";

/** Soma minutos a um horário "HH:MM" e devolve "HH:MM" (ou null). */
function addMinutesToTime(time: string, minutes: number): string | null {
  if (!/^\d{2}:\d{2}$/.test(time)) return null;
  const [hours, mins] = time.split(":").map(Number);
  const total = hours * 60 + mins + minutes;
  const endHours = Math.floor(total / 60) % 24;
  const endMins = total % 60;
  return `${String(endHours).padStart(2, "0")}:${String(endMins).padStart(2, "0")}`;
}

/** "2026-12-08" → "08/12/2026". */
function isoToBr(iso: string): string {
  const [year, month, day] = iso.split("-");
  return `${day}/${month}/${year}`;
}

/** Aplica a máscara DD/MM/AAAA enquanto digita. */
function maskDate(value: string): string {
  const digits = value.replace(/\D/g, "").slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

/** Aplica a máscara HH:MM (24h) enquanto digita. */
function maskTime(value: string): string {
  const digits = value.replace(/\D/g, "").slice(0, 4);
  if (digits.length <= 2) return digits;
  return `${digits.slice(0, 2)}:${digits.slice(2)}`;
}

/**
 * Formulário de agendamento. O término é mostrado na hora, calculado da
 * duração do serviço escolhido; a validação de conflito de horário fica
 * no back (createAppointmentAction).
 *
 * Data e horário são campos de texto com máscara (DD/MM/AAAA e HH:MM),
 * e não os seletores nativos do navegador: o seletor nativo segue o
 * idioma do navegador/sistema (no seu caso, inglês) e ignora o
 * lang="pt-BR", então ele sempre mostrava mês/dia/ano e 12h com AM/PM.
 * Com a máscara, o formato brasileiro é garantido em qualquer navegador.
 */
export default function AppointmentForm({
  clients,
  professionals,
  services,
  defaultDate,
  initialValues,
  action,
  submitLabel,
}: {
  clients: AppointmentClient[];
  professionals: AppointmentProfessional[];
  services: AppointmentService[];
  defaultDate: string;
  initialValues?: AppointmentInitialValues;
  action: (
    prevState: AppointmentFormState,
    formData: FormData,
  ) => Promise<AppointmentFormState>;
  submitLabel: string;
}) {
  const [state, formAction, pending] = useActionState(action, null);
  const [serviceId, setServiceId] = useState(initialValues?.serviceId ?? "");
  const [dateText, setDateText] = useState(
    isoToBr(initialValues?.date ?? defaultDate),
  );
  const [time, setTime] = useState(initialValues?.time ?? "");

  const selectedService = services.find((s) => s.id === serviceId);
  const endTime = selectedService
    ? addMinutesToTime(time, selectedService.durationMinutes)
    : null;

  return (
    <form action={formAction} className="space-y-4">
      {state?.error && (
        <p className="rounded-md bg-destructive/10 px-3 py-2 text-center text-sm text-destructive">
          {state.error}
        </p>
      )}

      <div className="space-y-2">
        <Label htmlFor="clientId" className={labelClass}>
          Cliente
        </Label>
        <select
          id="clientId"
          name="clientId"
          required
          defaultValue={initialValues?.clientId ?? ""}
          className={selectClass}
        >
          <option value="" className="bg-surface text-white">
            Selecione o cliente
          </option>
          {clients.map((client) => (
            <option
              key={client.id}
              value={client.id}
              className="bg-surface text-white"
            >
              {client.name}
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-2">
        <Label htmlFor="professionalId" className={labelClass}>
          Profissional
        </Label>
        <select
          id="professionalId"
          name="professionalId"
          required
          defaultValue={initialValues?.professionalId ?? ""}
          className={selectClass}
        >
          <option value="" className="bg-surface text-white">
            Selecione o profissional
          </option>
          {professionals.map((professional) => (
            <option
              key={professional.id}
              value={professional.id}
              className="bg-surface text-white"
            >
              {professional.name}
            </option>
          ))}
        </select>
        <p className="text-xs text-gray-400">
          Só aparecem os profissionais ativos desta filial.
        </p>
      </div>

      <div className="space-y-2">
        <Label htmlFor="serviceId" className={labelClass}>
          Serviço
        </Label>
        <select
          id="serviceId"
          name="serviceId"
          required
          value={serviceId}
          onChange={(e) => setServiceId(e.target.value)}
          className={selectClass}
        >
          <option value="" className="bg-surface text-white">
            Selecione o serviço
          </option>
          {services.map((service) => (
            <option
              key={service.id}
              value={service.id}
              className="bg-surface text-white"
            >
              {service.name} · {service.durationMinutes} min ·{" "}
              {formatCents(service.priceCents)}
            </option>
          ))}
        </select>
      </div>

      {selectedService && (
        <p className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-gray-300">
          {selectedService.durationMinutes} min ·{" "}
          {formatCents(selectedService.priceCents)}
          {endTime
            ? ` · Término às ${endTime}`
            : " · escolha o horário para ver o término"}
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="date" className={labelClass}>
            Data
          </Label>
          <Input
            id="date"
            name="date"
            required
            type="text"
            inputMode="numeric"
            placeholder="DD/MM/AAAA"
            value={dateText}
            onChange={(e) => setDateText(maskDate(e.target.value))}
            maxLength={10}
            className={inputClass}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="time" className={labelClass}>
            Horário de início
          </Label>
          <Input
            id="time"
            name="time"
            required
            type="text"
            inputMode="numeric"
            placeholder="HH:MM"
            value={time}
            onChange={(e) => setTime(maskTime(e.target.value))}
            maxLength={5}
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
          defaultValue={initialValues?.notes ?? ""}
          placeholder="Algum detalhe do atendimento"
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
