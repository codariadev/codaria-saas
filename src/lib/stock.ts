export type StockStatus = "ok" | "low" | "out";

export function getStockStatus(
  quantity: number,
  minQuantity: number,
): StockStatus {
  if (quantity <= 0) return "out";
  if (quantity <= minQuantity) return "low";
  return "ok";
}

export function parseQuantity(value: string): number | null {
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const parsed = Number(trimmed);
  if (!Number.isSafeInteger(parsed)) return null;
  return parsed;
}
