"use client";

import { useActionState, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { AdminClientFormState } from "./actions";

export type AdminClientInitial = {
  id: string;
  name: string;
  branchLabel: string;
  slug: string;
  phone: string | null;
  address: string | null;
  dbMode: "shared" | "dedicated";
  financeEnabled: boolean;
  pdvEnabled: boolean;
  schedulingEnabled: boolean;
  plan?: "essencial" | "profissional";
  whatsappEnabled?: boolean;
  billingMethod?: "manual" | "recorrente";
  mercadoPagoPreapprovalId?: string | null;
  ownerEmail: string;
};

export type AdminClientPreset = {
  name: string;
  ownerEmail: string;
  financeEnabled: boolean;
  pdvEnabled: boolean;
  schedulingEnabled: boolean;
  plan: "essencial" | "profissional";
  whatsappEnabled: boolean;
  billingMethod: "manual" | "recorrente";
};

const inputClass =
  "border-white/20 bg-white/5 text-white placeholder:text-gray-500";
const labelClass = "text-gray-300";

function slugify(value: string) {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

export default function ClientForm({
  initial,
  preset,
  action,
  submitLabel,
  onClose,
}: {
  initial?: AdminClientInitial | null;
  preset?: AdminClientPreset | null;
  action: (
    prevState: AdminClientFormState,
    formData: FormData,
  ) => Promise<AdminClientFormState>;
  submitLabel: string;
  onClose?: () => void;
}) {
  const [state, formAction, pending] = useActionState(action, null);

  useEffect(() => {
    if (state?.ok) onClose?.();
  }, [state, onClose]);

  const editing = Boolean(initial);

  const [name, setName] = useState(initial?.name ?? preset?.name ?? "");
  const [branchLabel, setBranchLabel] = useState(
    initial?.branchLabel ?? "Matriz",
  );
  const [slug, setSlug] = useState(
    initial?.slug ??
      (preset ? slugify(`${preset.name} Matriz`) : ""),
  );
  const [slugTouched, setSlugTouched] = useState(false);
  const [dbMode, setDbMode] = useState(
    initial?.dbMode === "dedicated" ? "dedicated-existing" : "shared",
  );
  const [financeEnabled, setFinanceEnabled] = useState(
    initial?.financeEnabled ?? preset?.financeEnabled ?? true,
  );
  const [pdvEnabled, setPdvEnabled] = useState(
    initial?.pdvEnabled ?? preset?.pdvEnabled ?? false,
  );
  const [schedulingEnabled, setSchedulingEnabled] = useState(
    initial?.schedulingEnabled ?? preset?.schedulingEnabled ?? true,
  );
  const [plan, setPlan] = useState<"essencial" | "profissional">(
    initial?.plan ?? preset?.plan ?? "essencial",
  );
  const [whatsappEnabled, setWhatsappEnabled] = useState(
    initial?.whatsappEnabled ?? preset?.whatsappEnabled ?? false,
  );
  const [billingMethod, setBillingMethod] = useState<
    "manual" | "recorrente"
  >(initial?.billingMethod ?? preset?.billingMethod ?? "manual");

  function syncSlug(nextName: string, nextLabel: string) {
    if (!slugTouched) {
      setSlug(slugify(`${nextName} ${nextLabel}`));
    }
  }

  return (
    <form action={formAction} className="space-y-4">
      {initial && <input type="hidden" name="id" value={initial.id} />}

      {state?.error && (
        <p className="rounded-md bg-destructive/10 px-3 py-2 text-center text-sm text-destructive">
          {state.error}
        </p>
      )}

      {state?.tempPassword && (
        <div className="rounded-md bg-emerald-400/10 px-3 py-2 text-sm text-emerald-300">
          <p className="font-medium">Cliente criado.</p>
          <p className="mt-1">
            O dono ainda não tinha conta, então uma foi criada. Anote a
            senha temporária e passe para ele — ele troca no primeiro
            acesso:{" "}
            <span className="font-mono font-semibold">
              {state.tempPassword}
            </span>
          </p>
          <p className="mt-2">
            {onClose ? (
              <button
                type="button"
                onClick={onClose}
                className="underline hover:text-emerald-200"
              >
                Fechar
              </button>
            ) : (
              <a href="/admin" className="underline hover:text-emerald-200">
                Voltar para a lista de clientes
              </a>
            )}
          </p>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="name" className={labelClass}>
            Nome do estabelecimento
          </Label>
          <Input
            id="name"
            name="name"
            required
            minLength={2}
            placeholder="Ex.: Barbearia do João"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              syncSlug(e.target.value, branchLabel);
            }}
            className={inputClass}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="branchLabel" className={labelClass}>
            Filial
          </Label>
          <Input
            id="branchLabel"
            name="branchLabel"
            required
            placeholder="Matriz"
            value={branchLabel}
            onChange={(e) => {
              setBranchLabel(e.target.value);
              syncSlug(name, e.target.value);
            }}
            className={inputClass}
          />
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="slug" className={labelClass}>
          Slug
        </Label>
        <Input
          id="slug"
          name="slug"
          required
          placeholder="barbearia-do-joao-matriz"
          value={slug}
          onChange={(e) => {
            setSlugTouched(true);
            setSlug(slugify(e.target.value));
          }}
          className={inputClass}
        />
        <p className="text-xs text-gray-400">
          Identificador único do estabelecimento. É gerado do nome e da
          filial, mas pode ser editado.
        </p>
      </div>

      {editing ? (
        <div className="space-y-2">
          <Label className={labelClass}>Dono</Label>
          <p className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-gray-300">
            {initial?.ownerEmail}
          </p>
          <p className="text-xs text-gray-400">
            A troca de dono (transferência do estabelecimento) não é feita
            por aqui.
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          <Label htmlFor="ownerEmail" className={labelClass}>
            E-mail do dono
          </Label>
          <Input
            id="ownerEmail"
            name="ownerEmail"
            type="email"
            required
            placeholder="dono@barbearia.com"
            defaultValue={preset?.ownerEmail ?? ""}
            className={inputClass}
          />
          <p className="text-xs text-gray-400">
            Se o e-mail ainda não tiver conta, uma é criada com senha
            temporária e troca obrigatória no primeiro acesso.
          </p>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="phone" className={labelClass}>
            Telefone (opcional)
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
          <Label htmlFor="address" className={labelClass}>
            Endereço (opcional)
          </Label>
          <Input
            id="address"
            name="address"
            placeholder="Rua, número, bairro, cidade"
            defaultValue={initial?.address ?? ""}
            className={inputClass}
          />
        </div>
      </div>

      {editing ? (
        <div className="space-y-2">
          <Label className={labelClass}>Banco de dados</Label>
          <p className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-gray-300">
            {initial?.dbMode === "dedicated" ? "Dedicado" : "Compartilhado"}
          </p>
          <p className="text-xs text-gray-400">
            O modo do banco é definido na criação e não pode ser alterado
            por aqui — migrar os dados de um banco para outro é uma
            operação separada.
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          <Label className={labelClass}>Banco de dados</Label>
          <div className="space-y-2 rounded-xl border border-white/10 bg-white/5 p-3">
            <label className="flex cursor-pointer items-start gap-2 text-sm text-gray-300">
              <input
                type="radio"
                name="dbMode"
                value="shared"
                checked={dbMode === "shared"}
                onChange={() => setDbMode("shared")}
                className="mt-0.5 size-4 accent-brand"
              />
              <span>
                <span className="font-medium text-white">Compartilhado</span>
                <span className="block text-xs text-gray-400">
                  Usa o seu Neon, junto com os outros clientes. É o padrão.
                </span>
              </span>
            </label>

            <label className="flex cursor-pointer items-start gap-2 text-sm text-gray-300">
              <input
                type="radio"
                name="dbMode"
                value="dedicated-new"
                checked={dbMode === "dedicated-new"}
                onChange={() => setDbMode("dedicated-new")}
                className="mt-0.5 size-4 accent-brand"
              />
              <span>
                <span className="font-medium text-white">
                  Dedicado — criar novo
                </span>
                <span className="block text-xs text-gray-400">
                  O sistema cria um banco só desse cliente no Neon e aplica
                  as migrations.
                </span>
              </span>
            </label>

            <label className="flex cursor-pointer items-start gap-2 text-sm text-gray-300">
              <input
                type="radio"
                name="dbMode"
                value="dedicated-existing"
                checked={dbMode === "dedicated-existing"}
                onChange={() => setDbMode("dedicated-existing")}
                className="mt-0.5 size-4 accent-brand"
              />
              <span>
                <span className="font-medium text-white">
                  Dedicado — conexão existente
                </span>
                <span className="block text-xs text-gray-400">
                  O cliente já tem o banco dele — cole a conexão abaixo.
                </span>
              </span>
            </label>
          </div>

          {dbMode === "dedicated-existing" && (
            <div className="space-y-2">
              <Label htmlFor="databaseUrl" className={labelClass}>
                Conexão do banco do cliente
              </Label>
              <Input
                id="databaseUrl"
                name="databaseUrl"
                required
                autoComplete="off"
                placeholder="postgresql://usuario:senha@host:5432/banco?sslmode=require"
                className={inputClass}
              />
              <p className="text-xs text-gray-400">
                A conexão é testada e guardada criptografada. Nunca aparece
                na lista de clientes.
              </p>
            </div>
          )}

          {dbMode === "dedicated-new" && (
            <p className="text-xs text-gray-400">
              O banco é criado no seu projeto Neon na hora de salvar, e as
              migrations são aplicadas nele antes de liberar o cliente.
            </p>
          )}
        </div>
      )}

      <div className="space-y-2">
        <Label className={labelClass}>Plano</Label>
        <div className="space-y-2 rounded-xl border border-white/10 bg-white/5 p-3">
          <label className="flex cursor-pointer items-start gap-2 text-sm text-gray-300">
            <input
              type="radio"
              name="plan"
              value="essencial"
              checked={plan === "essencial"}
              onChange={() => {
                setPlan("essencial");
                setPdvEnabled(false);
                setWhatsappEnabled(false);
              }}
              className="mt-0.5 size-4 accent-brand"
            />
            <span>
              <span className="font-medium text-white">Essencial</span>
              <span className="block text-xs text-gray-400">
                R$ 200,00/mês. Preço base — uma filial, equipe de até 2
                profissionais ativos e Financeiro em caixa do dia.
                Produtos+PDV, WhatsApp e Relatórios são do Profissional.
              </span>
            </span>
          </label>
          <label className="flex cursor-pointer items-start gap-2 text-sm text-gray-300">
            <input
              type="radio"
              name="plan"
              value="profissional"
              checked={plan === "profissional"}
              onChange={() => setPlan("profissional")}
              className="mt-0.5 size-4 accent-brand"
            />
            <span>
              <span className="font-medium text-white">Profissional</span>
              <span className="block text-xs text-gray-400">
                R$ 350,00/mês. Preço base — filiais e equipe sem limite,
                Financeiro completo e Relatórios. Os módulos são
                escolhidos abaixo.
              </span>
            </span>
          </label>
        </div>
      </div>

      <div className="space-y-2">
        <Label className={labelClass}>Método de cobrança</Label>
        <div className="space-y-2 rounded-xl border border-white/10 bg-white/5 p-3">
          <label className="flex cursor-pointer items-start gap-2 text-sm text-gray-300">
            <input
              type="radio"
              name="billingMethod"
              value="manual"
              checked={billingMethod === "manual"}
              onChange={() => setBillingMethod("manual")}
              className="mt-0.5 size-4 accent-brand"
            />
            <span>
              <span className="font-medium text-white">Manual</span>
              <span className="block text-xs text-gray-400">
                O cliente paga todo mês via Pix ou cartão na página de
                cobrança.
              </span>
            </span>
          </label>
          <label className="flex cursor-pointer items-start gap-2 text-sm text-gray-300">
            <input
              type="radio"
              name="billingMethod"
              value="recorrente"
              checked={billingMethod === "recorrente"}
              onChange={() => setBillingMethod("recorrente")}
              className="mt-0.5 size-4 accent-brand"
            />
            <span>
              <span className="font-medium text-white">Recorrente</span>
              <span className="block text-xs text-gray-400">
                Assinatura automática no cartão do cliente, todo mês.
              </span>
            </span>
          </label>
        </div>
        {editing && initial?.mercadoPagoPreapprovalId && (
          <p className="text-xs text-amber-300">
            Este cliente tem assinatura recorrente ativa. Trocar o plano, o
            WhatsApp ou o método cancela a assinatura e o dono precisa
            autorizar de novo na página de cobrança.
          </p>
        )}
      </div>

      <div className="space-y-2">
        <label className="flex cursor-pointer items-start gap-2 text-sm text-gray-300">
          <input
            type="checkbox"
            name="whatsappEnabled"
            checked={whatsappEnabled && plan === "profissional"}
            disabled={plan === "essencial"}
            onChange={(e) => setWhatsappEnabled(e.target.checked)}
            className="mt-0.5 size-4 accent-brand disabled:cursor-not-allowed disabled:opacity-40"
          />
          <span>
            <span className="font-medium text-white">
              Módulo WhatsApp — R$ 49,00/mês
            </span>
            <span className="block text-xs text-gray-400">
              Confirmação e lembrete de agendamento no WhatsApp do cliente.
              O custo por mensagem da Meta é pago pelo cliente, direto na
              conta dele.
            </span>
            {plan === "essencial" && (
              <span className="block text-xs text-amber-300">
                Disponível no plano Profissional.
              </span>
            )}
          </span>
        </label>
      </div>

      <div className="space-y-2">
        <label className="flex cursor-pointer items-start gap-2 text-sm text-gray-300">
          <input
            type="checkbox"
            name="financeEnabled"
            checked={financeEnabled}
            onChange={(e) => {
              setFinanceEnabled(e.target.checked);
              if (!e.target.checked) setPdvEnabled(false);
            }}
            className="mt-0.5 size-4 accent-brand"
          />
          <span>
            <span className="font-medium text-white">
              Módulo Financeiro
            </span>
            <span className="block text-xs text-gray-400">
              Desmarcado, o cliente não vê o Financeiro nem os
              Relatórios.
            </span>
          </span>
        </label>
      </div>

      <div className="space-y-2">
        <label className="flex cursor-pointer items-start gap-2 text-sm text-gray-300">
          <input
            type="checkbox"
            name="pdvEnabled"
            checked={pdvEnabled && plan === "profissional"}
            disabled={!financeEnabled || plan === "essencial"}
            onChange={(e) => setPdvEnabled(e.target.checked)}
            className="mt-0.5 size-4 accent-brand disabled:cursor-not-allowed disabled:opacity-40"
          />
          <span>
            <span className="font-medium text-white">
              Módulo Produtos e PDV
            </span>
            <span className="block text-xs text-gray-400">
              Inclui o cadastro de produtos e o PDV (venda no balcão e no
              fechamento do agendamento). Precisa do módulo Financeiro
              habilitado, porque o PDV grava a receita nele.
            </span>
            {plan === "essencial" ? (
              <span className="block text-xs text-amber-300">
                Disponível no plano Profissional.
              </span>
            ) : (
              !financeEnabled && (
                <span className="block text-xs text-amber-300">
                  Habilite o módulo Financeiro para incluir o PDV.
                </span>
              )
            )}
          </span>
        </label>
      </div>

      <div className="space-y-2">
        <label className="flex cursor-pointer items-start gap-2 text-sm text-gray-300">
          <input
            type="checkbox"
            name="schedulingEnabled"
            checked={schedulingEnabled}
            onChange={(e) => setSchedulingEnabled(e.target.checked)}
            className="mt-0.5 size-4 accent-brand"
          />
          <span>
            <span className="font-medium text-white">
              Módulo Agendamento
            </span>
            <span className="block text-xs text-gray-400">
              Agenda de horários com cliente, profissional e serviço.
              Desmarcado, o cliente não vê Agendamentos nem consegue criar
              novos agendamentos.
            </span>
          </span>
        </label>
      </div>

      <div className="flex items-center gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Salvando..." : submitLabel}
        </Button>
        {onClose && (
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
        )}
      </div>
    </form>
  );
}
