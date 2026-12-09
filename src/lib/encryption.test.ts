import { randomBytes } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { decryptText, encryptText } from "@/lib/encryption";

function setTestKey(): string {
  const key = randomBytes(32).toString("hex");
  process.env.ENCRYPTION_KEY = key;
  return key;
}

describe("encryption", () => {
  const originalKey = process.env.ENCRYPTION_KEY;

  beforeEach(() => {
    setTestKey();
  });

  afterEach(() => {
    if (originalKey === undefined) delete process.env.ENCRYPTION_KEY;
    else process.env.ENCRYPTION_KEY = originalKey;
  });

  it("round-trip devolve o texto original", () => {
    const plain = "postgresql://user:pass@host:5432/db";
    expect(decryptText(encryptText(plain))).toBe(plain);
  });

  it("round-trip funciona com string vazia", () => {
    expect(decryptText(encryptText(""))).toBe("");
  });

  it("duas criptografias do mesmo texto são diferentes", () => {
    const plain = "postgresql://user:pass@host:5432/db";
    expect(encryptText(plain)).not.toBe(encryptText(plain));
  });

  it("o valor cifrado não contém o texto claro", () => {
    const cipher = encryptText("postgresql://user:pass@host:5432/db");
    expect(cipher).not.toContain("postgresql://");
    expect(cipher).not.toContain("user:pass");
  });

  it("rejeita valor adulterado", () => {
    const cipher = encryptText("postgresql://user:pass@host:5432/db");
    const bytes = Buffer.from(cipher, "base64");
    bytes[bytes.length - 1] ^= 1;
    expect(() => decryptText(bytes.toString("base64"))).toThrow();
  });

  it("rejeita decifrar com outra chave", () => {
    const cipher = encryptText("segredo");
    setTestKey();
    expect(() => decryptText(cipher)).toThrow();
  });

  it("rejeita criptografar sem ENCRYPTION_KEY", () => {
    delete process.env.ENCRYPTION_KEY;
    expect(() => encryptText("segredo")).toThrow();
  });

  it("rejeita chave com tamanho errado", () => {
    process.env.ENCRYPTION_KEY = "abcd";
    expect(() => encryptText("segredo")).toThrow();
  });
});
