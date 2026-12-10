import { describe, expect, it } from "vitest";
import { getStockStatus, parseQuantity } from "@/lib/stock";

describe("getStockStatus", () => {
  it("retorna ok quando a quantidade está acima do mínimo", () => {
    expect(getStockStatus(10, 5)).toBe("ok");
    expect(getStockStatus(6, 5)).toBe("ok");
  });

  it("retorna low quando a quantidade está no mínimo", () => {
    expect(getStockStatus(5, 5)).toBe("low");
  });

  it("retorna low quando a quantidade está abaixo do mínimo", () => {
    expect(getStockStatus(3, 5)).toBe("low");
    expect(getStockStatus(1, 5)).toBe("low");
  });

  it("retorna out quando a quantidade é zero", () => {
    expect(getStockStatus(0, 5)).toBe("out");
    expect(getStockStatus(0, 0)).toBe("out");
  });

  it("retorna ok com mínimo zero e quantidade positiva", () => {
    expect(getStockStatus(1, 0)).toBe("ok");
  });
});

describe("parseQuantity", () => {
  it("aceita inteiro positivo", () => {
    expect(parseQuantity("10")).toBe(10);
    expect(parseQuantity("0")).toBe(0);
  });

  it("ignora espaços nas bordas", () => {
    expect(parseQuantity("  7  ")).toBe(7);
  });

  it("rejeita decimal", () => {
    expect(parseQuantity("10,5")).toBeNull();
    expect(parseQuantity("10.5")).toBeNull();
  });

  it("rejeita negativo", () => {
    expect(parseQuantity("-1")).toBeNull();
  });

  it("rejeita vazio e texto", () => {
    expect(parseQuantity("")).toBeNull();
    expect(parseQuantity("dez")).toBeNull();
  });
});
