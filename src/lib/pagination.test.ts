import { describe, expect, it } from "vitest";
import {
  PAGE_SIZE,
  clampPage,
  pageCount,
  pageOffset,
  parsePageParam,
} from "@/lib/pagination";

describe("parsePageParam", () => {
  it("usa 10 itens por página", () => {
    expect(PAGE_SIZE).toBe(10);
  });

  it("aceita página válida", () => {
    expect(parsePageParam("3")).toBe(3);
  });

  it("cai para a primeira página quando o parâmetro falta ou é inválido", () => {
    expect(parsePageParam(undefined)).toBe(1);
    expect(parsePageParam("")).toBe(1);
    expect(parsePageParam("abc")).toBe(1);
    expect(parsePageParam("0")).toBe(1);
    expect(parsePageParam("-2")).toBe(1);
    expect(parsePageParam("1.5")).toBe(1);
  });
});

describe("pageCount", () => {
  it("conta páginas de 10 em 10", () => {
    expect(pageCount(0)).toBe(1);
    expect(pageCount(1)).toBe(1);
    expect(pageCount(10)).toBe(1);
    expect(pageCount(11)).toBe(2);
    expect(pageCount(800)).toBe(80);
  });
});

describe("clampPage", () => {
  it("limita a página ao intervalo válido", () => {
    expect(clampPage(1, 800)).toBe(1);
    expect(clampPage(80, 800)).toBe(80);
    expect(clampPage(81, 800)).toBe(80);
    expect(clampPage(999, 25)).toBe(3);
    expect(clampPage(5, 0)).toBe(1);
  });
});

describe("pageOffset", () => {
  it("calcula o deslocamento da página", () => {
    expect(pageOffset(1)).toBe(0);
    expect(pageOffset(2)).toBe(10);
    expect(pageOffset(80)).toBe(790);
  });
});
