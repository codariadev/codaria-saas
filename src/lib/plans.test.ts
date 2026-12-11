import { describe, expect, it } from "vitest";
import {
  activeProfessionalLimit,
  applyPlanModuleLimits,
  canAccessReports,
  canCreateBranch,
  canCreateBranchForExistingPlans,
  countActiveProfessionals,
  exceedsActiveProfessionalLimit,
  financeScope,
  isModuleAllowedForPlan,
  normalizePlan,
} from "@/lib/plans";

describe("normalizePlan", () => {
  it("reconhece o Profissional", () => {
    expect(normalizePlan("profissional")).toBe("profissional");
  });

  it("trata qualquer outro valor como Essencial", () => {
    expect(normalizePlan("essencial")).toBe("essencial");
    expect(normalizePlan(null)).toBe("essencial");
    expect(normalizePlan(undefined)).toBe("essencial");
    expect(normalizePlan("outro")).toBe("essencial");
  });
});

describe("canCreateBranch", () => {
  it("Essencial não cria filial", () => {
    expect(canCreateBranch("essencial")).toBe(false);
  });

  it("Profissional cria filial", () => {
    expect(canCreateBranch("profissional")).toBe(true);
  });
});

describe("canCreateBranchForExistingPlans", () => {
  it("primeiro estabelecimento sempre pode ser criado", () => {
    expect(canCreateBranchForExistingPlans([])).toBe(true);
  });

  it("cliente só com filial Essencial não cria outra", () => {
    expect(canCreateBranchForExistingPlans(["essencial"])).toBe(false);
  });

  it("cliente Profissional cria nova filial", () => {
    expect(canCreateBranchForExistingPlans(["profissional"])).toBe(true);
  });

  it("cliente com alguma filial Profissional cria nova filial", () => {
    expect(
      canCreateBranchForExistingPlans(["essencial", "profissional"]),
    ).toBe(true);
  });
});

describe("limite de equipe", () => {
  it("Essencial permite até 2 profissionais ativos", () => {
    expect(activeProfessionalLimit("essencial")).toBe(2);
    expect(exceedsActiveProfessionalLimit("essencial", 2)).toBe(false);
    expect(exceedsActiveProfessionalLimit("essencial", 3)).toBe(true);
  });

  it("Profissional não tem limite de equipe", () => {
    expect(activeProfessionalLimit("profissional")).toBeNull();
    expect(exceedsActiveProfessionalLimit("profissional", 50)).toBe(false);
  });

  it("conta só os ativos, incluindo o dono profissional", () => {
    expect(
      countActiveProfessionals([
        { active: true },
        { active: true },
        { active: false },
      ]),
    ).toBe(2);
  });
});

describe("módulos por plano", () => {
  it("Essencial não tem Produtos+PDV nem WhatsApp", () => {
    expect(isModuleAllowedForPlan("essencial", "pdv")).toBe(false);
    expect(isModuleAllowedForPlan("essencial", "whatsapp")).toBe(false);
  });

  it("Financeiro e Agendamento são livres nos dois planos", () => {
    expect(isModuleAllowedForPlan("essencial", "finance")).toBe(true);
    expect(isModuleAllowedForPlan("essencial", "scheduling")).toBe(true);
    expect(isModuleAllowedForPlan("profissional", "finance")).toBe(true);
    expect(isModuleAllowedForPlan("profissional", "scheduling")).toBe(true);
  });

  it("Profissional tem todos os módulos", () => {
    expect(isModuleAllowedForPlan("profissional", "pdv")).toBe(true);
    expect(isModuleAllowedForPlan("profissional", "whatsapp")).toBe(true);
  });

  it("salvar Essencial força PDV e WhatsApp desligados", () => {
    expect(
      applyPlanModuleLimits("essencial", {
        pdvEnabled: true,
        whatsappEnabled: true,
      }),
    ).toEqual({ pdvEnabled: false, whatsappEnabled: false });
  });

  it("salvar Profissional mantém PDV e WhatsApp como marcados", () => {
    expect(
      applyPlanModuleLimits("profissional", {
        pdvEnabled: true,
        whatsappEnabled: false,
      }),
    ).toEqual({ pdvEnabled: true, whatsappEnabled: false });
  });
});

describe("financeScope e relatórios", () => {
  it("Essencial tem Financeiro mínimo, em caixa do dia", () => {
    expect(financeScope("essencial")).toBe("daily");
  });

  it("Profissional tem Financeiro completo", () => {
    expect(financeScope("profissional")).toBe("full");
  });

  it("Relatórios só no Profissional", () => {
    expect(canAccessReports("essencial")).toBe(false);
    expect(canAccessReports("profissional")).toBe(true);
  });
});
