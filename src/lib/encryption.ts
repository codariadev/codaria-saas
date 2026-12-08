import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

/**
 * Criptografia da conexão do banco do cliente (AES-256-GCM).
 *
 * A conexão nunca fica em texto claro no banco: o que vai para
 * `tenants.db_url_encrypted` é o resultado de `encryptText`.
 *
 * Chave em `ENCRYPTION_KEY` no .env — 32 bytes em hex (64 caracteres).
 * Gerar com: openssl rand -hex 32
 *
 * Só usar no servidor: nunca importar este arquivo num componente
 * "use client".
 */
const ALGORITHM = "aes-256-gcm";

function getKey(): Buffer {
  const hex = process.env.ENCRYPTION_KEY;
  if (!hex) {
    throw new Error("ENCRYPTION_KEY não configurada no .env");
  }
  const key = Buffer.from(hex, "hex");
  if (key.length !== 32) {
    throw new Error(
      "ENCRYPTION_KEY deve ter 32 bytes (64 caracteres hex). Gere com: openssl rand -hex 32",
    );
  }
  return key;
}

export function encryptText(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv(ALGORITHM, getKey(), iv);
  const encrypted = Buffer.concat([
    cipher.update(plain, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]).toString("base64");
}

export function decryptText(cipherText: string): string {
  const data = Buffer.from(cipherText, "base64");
  const iv = data.subarray(0, 12);
  const tag = data.subarray(12, 28);
  const encrypted = data.subarray(28);
  const decipher = createDecipheriv(ALGORITHM, getKey(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([
    decipher.update(encrypted),
    decipher.final(),
  ]).toString("utf8");
}
