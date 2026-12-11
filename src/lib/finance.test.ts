import { describe, expect, it } from "vitest";
import { computeCommission, parseCommissionPercent } from "@/lib/finance";

describe("computeCommission", () => {
  it("single: 10% + 10% em R$ 50,00 dá R$ 5,00", () => {
    expect(computeCommission(5000, 10, 10, "single")).toEqual({
      commissionPercent: 10,
      commissionCents: 500,
    });
  });

  it("stacked: 10% + 10% em R$ 50,00 dá R$ 9,50 (19%)", () => {
    expect(computeCommission(5000, 10, 10, "stacked")).toEqual({
      commissionPercent: 19,
      commissionCents: 950,
    });
  });

  it("stacked: 20% do profissional + 10% do serviço em R$ 50,00 dá R$ 14,00 (28%)", () => {
    expect(computeCommission(5000, 10, 20, "stacked")).toEqual({
      commissionPercent: 28,
      commissionCents: 1400,
    });
  });

  it("stacked sem profissional: só o adicional do serviço", () => {
    expect(computeCommission(5000, 10, null, "stacked")).toEqual({
      commissionPercent: 10,
      commissionCents: 500,
    });
  });

  it("stacked sem serviço: só o fixo do profissional", () => {
    expect(computeCommission(5000, null, 10, "stacked")).toEqual({
      commissionPercent: 10,
      commissionCents: 500,
    });
  });

  it("stacked sem nenhum: zero", () => {
    expect(computeCommission(5000, null, null, "stacked")).toEqual({
      commissionPercent: 0,
      commissionCents: 0,
    });
  });

  it("single sem profissional: usa o percentual do serviço", () => {
    expect(computeCommission(5000, 10, null, "single")).toEqual({
      commissionPercent: 10,
      commissionCents: 500,
    });
  });

  it("single sem serviço: usa o percentual do profissional", () => {
    expect(computeCommission(5000, null, 20, "single")).toEqual({
      commissionPercent: 20,
      commissionCents: 1000,
    });
  });

  it("single sem nenhum: zero", () => {
    expect(computeCommission(5000, null, null, "single")).toEqual({
      commissionPercent: 0,
      commissionCents: 0,
    });
  });

  it("single: profissional tem prioridade sobre o serviço", () => {
    expect(computeCommission(5000, 10, 20, "single")).toEqual({
      commissionPercent: 20,
      commissionCents: 1000,
    });
  });

  it("valor zero não gera comissão em nenhum modo", () => {
    expect(computeCommission(0, 10, 10, "single")).toEqual({
      commissionPercent: 10,
      commissionCents: 0,
    });
    expect(computeCommission(0, 10, 10, "stacked")).toEqual({
      commissionPercent: 0,
      commissionCents: 0,
    });
  });

  it("arredonda centavos no single", () => {
    expect(computeCommission(3333, 10, null, "single")).toEqual({
      commissionPercent: 10,
      commissionCents: 333,
    });
  });

  it("arredonda centavos no stacked e recalcula o percentual efetivo", () => {
    expect(computeCommission(3333, 10, 10, "stacked")).toEqual({
      commissionPercent: 19,
      commissionCents: 633,
    });
  });

  it("dono não gera comissão para si mesmo no single", () => {
    expect(computeCommission(5000, 10, 40, "single", true)).toEqual({
      commissionPercent: 0,
      commissionCents: 0,
    });
  });

  it("dono não gera comissão para si mesmo no stacked", () => {
    expect(computeCommission(5000, 10, 40, "stacked", true)).toEqual({
      commissionPercent: 0,
      commissionCents: 0,
    });
  });

  it("profissional comum continua gerando comissão nos dois modos", () => {
    expect(computeCommission(5000, 10, 40, "single", false)).toEqual({
      commissionPercent: 40,
      commissionCents: 2000,
    });
    expect(computeCommission(5000, 10, 40, "stacked", false)).toEqual({
      commissionPercent: 46,
      commissionCents: 2300,
    });
  });
});

describe("parseCommissionPercent", () => {
  function formWith(value: string | null): FormData {
    const form = new FormData();
    if (value !== null) form.set("commissionPercent", value);
    return form;
  }

  it("aceita inteiro entre 0 e 100", () => {
    expect(parseCommissionPercent(formWith("10"))).toBe(10);
    expect(parseCommissionPercent(formWith("0"))).toBe(0);
    expect(parseCommissionPercent(formWith("100"))).toBe(100);
  });

  it("vazio ou ausente vira null", () => {
    expect(parseCommissionPercent(formWith(""))).toBeNull();
    expect(parseCommissionPercent(formWith(null))).toBeNull();
  });

  it("ignora espaços nas bordas", () => {
    expect(parseCommissionPercent(formWith(" 25 "))).toBe(25);
  });

  it("rejeita decimal", () => {
    expect(parseCommissionPercent(formWith("10.5"))).toBeUndefined();
  });

  it("rejeita negativo e acima de 100", () => {
    expect(parseCommissionPercent(formWith("-1"))).toBeUndefined();
    expect(parseCommissionPercent(formWith("101"))).toBeUndefined();
  });

  it("rejeita texto", () => {
    expect(parseCommissionPercent(formWith("abc"))).toBeUndefined();
  });
});
