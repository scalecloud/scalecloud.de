export const MAX_QUANTITY = 999;

export function parseQuantity(raw: string | null | undefined): number | null {
  if (raw === null || raw === undefined) {
    return 1;
  }
  const quantity = Number(raw);
  return Number.isInteger(quantity) && quantity >= 1 && quantity <= MAX_QUANTITY ? quantity : null;
}
