import { describe, expect, it } from "vitest";
import { centsToInput, formatCents, parsePriceToCents } from "@/lib/money";

describe("parsePriceToCents", () => {
  it("aceita vírgula decimal brasileira", () => {
    expect(parsePriceToCents("49,90")).toBe(4990);
  });

  it("aceita ponto decimal", () => {
    expect(parsePriceToCents("49.90")).toBe(4990);
  });

  it("aceita valor inteiro", () => {
    expect(parsePriceToCents("50")).toBe(5000);
  });

  it("aceita uma casa decimal", () => {
    expect(parsePriceToCents("49,9")).toBe(4990);
  });

  it("aceita centavos menores que um real", () => {
    expect(parsePriceToCents("0,50")).toBe(50);
    expect(parsePriceToCents("0,10")).toBe(10);
  });

  it("aceita zero", () => {
    expect(parsePriceToCents("0")).toBe(0);
  });

  it("ignora espaços nas bordas", () => {
    expect(parsePriceToCents(" 49,90 ")).toBe(4990);
  });

  it("rejeita vazio e texto", () => {
    expect(parsePriceToCents("")).toBeNull();
    expect(parsePriceToCents("abc")).toBeNull();
  });

  it("rejeita três casas decimais", () => {
    expect(parsePriceToCents("49,999")).toBeNull();
  });

  it("rejeita negativo", () => {
    expect(parsePriceToCents("-10")).toBeNull();
  });

  it("rejeita separador de milhar", () => {
    expect(parsePriceToCents("1.000,90")).toBeNull();
  });

  it("rejeita dois pontos decimais", () => {
    expect(parsePriceToCents("49.90.10")).toBeNull();
  });
});

describe("formatCents", () => {
  it("formata 4990 como R$ 49,90", () => {
    const formatted = formatCents(4990);
    expect(formatted).toMatch(/^R\$/);
    expect(formatted).toContain("49,90");
  });

  it("formata zero", () => {
    expect(formatCents(0)).toContain("0,00");
  });

  it("formata um real", () => {
    expect(formatCents(100)).toContain("1,00");
  });
});

describe("centsToInput", () => {
  it("converte centavos para o formato do input", () => {
    expect(centsToInput(4990)).toBe("49,90");
    expect(centsToInput(100)).toBe("1,00");
    expect(centsToInput(0)).toBe("0,00");
    expect(centsToInput(5)).toBe("0,05");
  });
});
