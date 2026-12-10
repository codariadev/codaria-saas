export type SaleItem = {
  productId: string;
  quantity: number;
};

export type SaleTotals = {
  serviceCents: number;
  productsCents: number;
  totalCents: number;
};

export function shouldUsePdvFlow(tenant: {
  financeEnabled: boolean;
  pdvEnabled: boolean;
}): boolean {
  return tenant.financeEnabled && tenant.pdvEnabled;
}

export function parseSaleItems(value: string): SaleItem[] | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    return null;
  }
  if (!Array.isArray(parsed)) return null;
  const merged = new Map<string, number>();
  for (const entry of parsed) {
    if (typeof entry !== "object" || entry === null) return null;
    const { productId, quantity } = entry as {
      productId: unknown;
      quantity: unknown;
    };
    if (typeof productId !== "string" || productId.trim() === "") return null;
    if (
      typeof quantity !== "number" ||
      !Number.isSafeInteger(quantity) ||
      quantity <= 0
    ) {
      return null;
    }
    merged.set(productId, (merged.get(productId) ?? 0) + quantity);
  }
  return [...merged.entries()].map(([productId, quantity]) => ({
    productId,
    quantity,
  }));
}

export function computeSaleTotals(
  servicePriceCents: number,
  items: { priceCents: number; quantity: number }[],
): SaleTotals {
  const productsCents = items.reduce(
    (sum, item) => sum + item.priceCents * item.quantity,
    0,
  );
  return {
    serviceCents: servicePriceCents,
    productsCents,
    totalCents: servicePriceCents + productsCents,
  };
}
