import { beforeAll, describe, expect, it } from "vitest";
import {
  effectiveFinanceScope,
  isReceptionistActionAllowed,
  isReceptionistRouteAllowed,
  receptionistHomePath,
} from "@/lib/receptionist";
import {
  decodeReceptionistToken,
  encodeReceptionistToken,
  isReceptionistTokenFor,
} from "@/lib/session";

beforeAll(() => {
  process.env.SESSION_SECRET = "segredo-de-teste-recepcionista";
});

describe("rotas do modo recepcionista", () => {
  it("libera agenda, clientes, PDV e caixa do dia", () => {
    expect(isReceptionistRouteAllowed("/dashboard/agendamentos")).toBe(true);
    expect(isReceptionistRouteAllowed("/dashboard/agendamentos/novo")).toBe(
      true,
    );
    expect(
      isReceptionistRouteAllowed(
        "/dashboard/agendamentos/abc-123/editar",
      ),
    ).toBe(true);
    expect(isReceptionistRouteAllowed("/dashboard/financeiro")).toBe(true);
    expect(isReceptionistRouteAllowed("/dashboard/financeiro/novo")).toBe(
      true,
    );
    expect(isReceptionistRouteAllowed("/dashboard/pdv")).toBe(true);
    expect(isReceptionistRouteAllowed("/dashboard/clientes")).toBe(true);
    expect(isReceptionistRouteAllowed("/dashboard/clientes/novo")).toBe(
      true,
    );
    expect(
      isReceptionistRouteAllowed("/dashboard/clientes/abc-123/editar"),
    ).toBe(true);
  });

  it("bloqueia dashboard completo e áreas do dono", () => {
    expect(isReceptionistRouteAllowed("/dashboard")).toBe(false);
    expect(isReceptionistRouteAllowed("/dashboard/servicos")).toBe(false);
    expect(isReceptionistRouteAllowed("/dashboard/profissionais")).toBe(
      false,
    );
    expect(isReceptionistRouteAllowed("/dashboard/produtos")).toBe(false);
    expect(isReceptionistRouteAllowed("/dashboard/relatorios")).toBe(false);
    expect(isReceptionistRouteAllowed("/dashboard/configuracoes")).toBe(
      false,
    );
    expect(isReceptionistRouteAllowed("/dashboard/cobranca")).toBe(false);
    expect(isReceptionistRouteAllowed("/onboarding")).toBe(false);
  });

  it("não libera rota parecida fora da agenda e do financeiro", () => {
    expect(isReceptionistRouteAllowed("/dashboard/agendamentos2")).toBe(
      false,
    );
    expect(isReceptionistRouteAllowed("/dashboard/financeiro2")).toBe(false);
    expect(isReceptionistRouteAllowed("/dashboard/pdv2")).toBe(false);
    expect(isReceptionistRouteAllowed("/dashboard/clientes2")).toBe(false);
  });

  it("abre na agenda quando o módulo está ativo", () => {
    expect(
      receptionistHomePath({
        schedulingEnabled: true,
        financeEnabled: true,
      }),
    ).toBe("/dashboard/agendamentos");
    expect(
      receptionistHomePath({
        schedulingEnabled: false,
        financeEnabled: true,
      }),
    ).toBe("/dashboard/financeiro");
  });
});

describe("ações do modo recepcionista", () => {
  it("permite operar a agenda sem concluir", () => {
    expect(isReceptionistActionAllowed("create-appointment")).toBe(true);
    expect(isReceptionistActionAllowed("update-appointment")).toBe(true);
    expect(isReceptionistActionAllowed("cancel-appointment")).toBe(true);
    expect(isReceptionistActionAllowed("complete-appointment")).toBe(false);
  });

  it("permite lançar no caixa, mas não excluir lançamento", () => {
    expect(isReceptionistActionAllowed("create-transaction")).toBe(true);
    expect(isReceptionistActionAllowed("delete-transaction")).toBe(false);
    expect(isReceptionistActionAllowed("update-commission-settings")).toBe(
      false,
    );
  });

  it("permite vender no PDV sem concluir o atendimento", () => {
    expect(isReceptionistActionAllowed("finalize-sale")).toBe(true);
    expect(isReceptionistActionAllowed("complete-without-sale")).toBe(true);
    expect(isReceptionistActionAllowed("complete-appointment")).toBe(false);
  });

  it("permite adicionar e alterar cliente, sem excluir", () => {
    expect(isReceptionistActionAllowed("create-client")).toBe(true);
    expect(isReceptionistActionAllowed("update-client")).toBe(true);
    expect(isReceptionistActionAllowed("delete-client")).toBe(false);
  });

  it("bloqueia cadastros, cobrança, configurações e filiais", () => {
    expect(isReceptionistActionAllowed("update-service")).toBe(false);
    expect(isReceptionistActionAllowed("delete-professional")).toBe(false);
    expect(isReceptionistActionAllowed("create-product")).toBe(false);
    expect(isReceptionistActionAllowed("update-establishment")).toBe(false);
    expect(isReceptionistActionAllowed("billing")).toBe(false);
    expect(isReceptionistActionAllowed("create-branch")).toBe(false);
    expect(isReceptionistActionAllowed("switch-branch")).toBe(false);
  });

  it("permite sair do modo e fazer logout", () => {
    expect(isReceptionistActionAllowed("toggle-receptionist-mode")).toBe(
      true,
    );
    expect(isReceptionistActionAllowed("logout")).toBe(true);
  });
});

describe("financeiro no modo recepcionista", () => {
  it("força caixa do dia nos dois planos", () => {
    expect(effectiveFinanceScope("essencial", true)).toBe("daily");
    expect(effectiveFinanceScope("profissional", true)).toBe("daily");
  });

  it("fora do modo mantém o escopo do plano", () => {
    expect(effectiveFinanceScope("essencial", false)).toBe("daily");
    expect(effectiveFinanceScope("profissional", false)).toBe("full");
  });
});

describe("cookie do modo recepcionista", () => {
  it("aceita token válido amarrado ao usuário e à filial", () => {
    const token = encodeReceptionistToken("user-1", "tenant-1");
    expect(decodeReceptionistToken(token)).toMatchObject({
      userId: "user-1",
      tenantId: "tenant-1",
    });
    expect(isReceptionistTokenFor(token, "user-1", "tenant-1")).toBe(true);
  });

  it("rejeita token adulterado", () => {
    const token = encodeReceptionistToken("user-1", "tenant-1");
    const tampered = token.replace("tenant-1", "tenant-2");
    expect(decodeReceptionistToken(tampered)).toBeNull();
    expect(isReceptionistTokenFor(tampered, "user-1", "tenant-2")).toBe(
      false,
    );
  });

  it("rejeita token de outro usuário ou de outra filial", () => {
    const token = encodeReceptionistToken("user-1", "tenant-1");
    expect(isReceptionistTokenFor(token, "user-2", "tenant-1")).toBe(false);
    expect(isReceptionistTokenFor(token, "user-1", "tenant-2")).toBe(false);
  });

  it("rejeita token expirado e token de sessão comum", () => {
    const expired = encodeReceptionistToken("user-1", "tenant-1", -60);
    expect(decodeReceptionistToken(expired)).toBeNull();
    expect(decodeReceptionistToken("user-1.tenant-1.9999999999.assinatura")).toBeNull();
    expect(decodeReceptionistToken(undefined)).toBeNull();
  });
});
