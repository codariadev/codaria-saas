
/**
 * Dinheiro em centavos: o banco guarda `price_cents` (integer) para não
 * ter erro de ponto flutuante. R$ 49,90 vira 4990.
 */

/** "49,90" ou "49.90" → 4990. Retorna null quando não é um valor válido. */
export function parsePriceToCents(value: string): number | null {
  const normalized = value.trim().replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return null;
  const cents = Math.round(parseFloat(normalized) * 100);
  if (!Number.isFinite(cents) || cents < 0) return null;
  return cents;
}

/** 4990 → "R$ 49,90". */
export function formatCents(cents: number): string {
  return (cents / 100).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

/** 4990 → "49,90" (para preencher o campo de preço na edição). */
export function centsToInput(cents: number): string {
  return (cents / 100).toFixed(2).replace(".", ",");
}
