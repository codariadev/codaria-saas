import { describe, expect, it } from "vitest";
import {
  computeSaleTotals,
  parseSaleItems,
  shouldUsePdvFlow,
} from "@/lib/pdv";

describe("parseSaleItems", () => {
  it("aceita uma lista válida de itens", () => {
    expect(
      parseSaleItems(
        JSON.stringify([
          { productId: "a", quantity: 2 },
          { productId: "b", quantity: 1 },
        ]),
      ),
    ).toEqual([
      { productId: "a", quantity: 2 },
      { productId: "b", quantity: 1 },
    ]);
  });

  it("aceita lista vazia (venda só com o serviço)", () => {
    expect(parseSaleItems("[]")).toEqual([]);
  });

  it("rejeita JSON inválido", () => {
    expect(parseSaleItems("não-json")).toBeNull();
  });

  it("rejeita valor que não é lista", () => {
    expect(parseSaleItems(JSON.stringify({ productId: "a" }))).toBeNull();
  });

  it("rejeita quantidade zero, negativa ou fracionada", () => {
    expect(
      parseSaleItems(JSON.stringify([{ productId: "a", quantity: 0 }])),
    ).toBeNull();
    expect(
      parseSaleItems(JSON.stringify([{ productId: "a", quantity: -1 }])),
    ).toBeNull();
    expect(
      parseSaleItems(JSON.stringify([{ productId: "a", quantity: 1.5 }])),
    ).toBeNull();
  });

  it("rejeita item sem productId", () => {
    expect(
      parseSaleItems(JSON.stringify([{ quantity: 1 }])),
    ).toBeNull();
    expect(
      parseSaleItems(JSON.stringify([{ productId: "  ", quantity: 1 }])),
    ).toBeNull();
  });

  it("soma itens duplicados do mesmo produto", () => {
    expect(
      parseSaleItems(
        JSON.stringify([
          { productId: "a", quantity: 2 },
          { productId: "a", quantity: 3 },
        ]),
      ),
    ).toEqual([{ productId: "a", quantity: 5 }]);
  });
});

describe("computeSaleTotals", () => {
  it("só o serviço, sem produtos", () => {
    expect(computeSaleTotals(5000, [])).toEqual({
      serviceCents: 5000,
      productsCents: 0,
      totalCents: 5000,
    });
  });

  it("serviço de R$ 50,00 + 2 produtos de R$ 29,90 dá R$ 109,80", () => {
    expect(
      computeSaleTotals(5000, [{ priceCents: 2990, quantity: 2 }]),
    ).toEqual({
      serviceCents: 5000,
      productsCents: 5980,
      totalCents: 10980,
    });
  });

  it("soma vários produtos com quantidades diferentes", () => {
    expect(
      computeSaleTotals(5000, [
        { priceCents: 2990, quantity: 2 },
        { priceCents: 1500, quantity: 3 },
      ]),
    ).toEqual({
      serviceCents: 5000,
      productsCents: 10480,
      totalCents: 15480,
    });
  });

  it("venda avulsa: sem serviço, só produtos", () => {
    expect(
      computeSaleTotals(0, [{ priceCents: 2990, quantity: 2 }]),
    ).toEqual({
      serviceCents: 0,
      productsCents: 5980,
      totalCents: 5980,
    });
  });
});

describe("shouldUsePdvFlow", () => {
  it("usa o PDV quando Financeiro e PDV estão habilitados", () => {
    expect(
      shouldUsePdvFlow({ financeEnabled: true, pdvEnabled: true }),
    ).toBe(true);
  });

  it("não usa o PDV quando só o Financeiro está habilitado", () => {
    expect(
      shouldUsePdvFlow({ financeEnabled: true, pdvEnabled: false }),
    ).toBe(false);
  });

  it("não usa o PDV quando só o PDV está habilitado", () => {
    expect(
      shouldUsePdvFlow({ financeEnabled: false, pdvEnabled: true }),
    ).toBe(false);
  });

  it("não usa o PDV quando nenhum módulo está habilitado", () => {
    expect(
      shouldUsePdvFlow({ financeEnabled: false, pdvEnabled: false }),
    ).toBe(false);
  });
});
