import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { monthlyTotalCents } from "@/lib/billing";
import { isSchedulingEnabled } from "@/lib/scheduling";

describe("isSchedulingEnabled", () => {
  it("libera o agendamento quando a flag está ligada", () => {
    expect(isSchedulingEnabled({ schedulingEnabled: true })).toBe(true);
  });

  it("bloqueia o agendamento quando a flag está desligada", () => {
    expect(isSchedulingEnabled({ schedulingEnabled: false })).toBe(false);
  });
});

describe("texto do plano no /admin", () => {
  function adminFormSource(): string {
    return readFileSync(
      new URL("../app/admin/form.tsx", import.meta.url),
      "utf-8",
    );
  }

  it("não descreve o Essencial como pacote sem módulos", () => {
    expect(adminFormSource()).not.toContain("sem Produtos e PDV");
    expect(adminFormSource()).not.toContain("sem Relatórios");
    expect(adminFormSource()).not.toContain("sem WhatsApp");
  });

  it("não descreve o Profissional como pacote fechado", () => {
    expect(adminFormSource()).not.toContain("Tudo, menos o WhatsApp");
  });

  it("apresenta o plano só como preço base", () => {
    expect(adminFormSource()).toContain("Preço base");
  });
});

describe("migração da flag de agendamento", () => {
  it("cria a coluna com default true", () => {
    const sql = readFileSync(
      new URL(
        "../../drizzle/0015_scheduling_enabled.sql",
        import.meta.url,
      ),
      "utf-8",
    );
    expect(sql).toContain(
      'ALTER TABLE "tenants" ADD COLUMN "scheduling_enabled" boolean DEFAULT true NOT NULL',
    );
  });
});

describe("monthlyTotalCents com módulos", () => {
  it("Essencial sem módulos custa só o preço base", () => {
    expect(
      monthlyTotalCents({
        plan: "essencial",
        whatsappEnabled: false,
        dbMode: "dedicated",
      }),
    ).toBe(20000);
  });

  it("Profissional sem módulos custa só o preço base", () => {
    expect(
      monthlyTotalCents({
        plan: "profissional",
        whatsappEnabled: false,
        dbMode: "dedicated",
      }),
    ).toBe(35000);
  });

  it("soma só o WhatsApp ao preço base", () => {
    expect(
      monthlyTotalCents({
        plan: "essencial",
        whatsappEnabled: true,
        dbMode: "dedicated",
      }),
    ).toBe(24900);
  });

  it("soma WhatsApp e acréscimo do banco compartilhado ao preço base", () => {
    expect(
      monthlyTotalCents({
        plan: "profissional",
        whatsappEnabled: true,
        dbMode: "shared",
      }),
    ).toBe(62900);
  });
});
