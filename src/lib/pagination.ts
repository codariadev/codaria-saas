export const PAGE_SIZE = 10;

export function parsePageParam(value: string | undefined): number {
  if (!value) return 1;
  const page = Number(value);
  if (!Number.isInteger(page) || page < 1) return 1;
  return page;
}

export function pageCount(totalItems: number, pageSize = PAGE_SIZE): number {
  if (totalItems <= 0) return 1;
  return Math.ceil(totalItems / pageSize);
}

export function clampPage(
  page: number,
  totalItems: number,
  pageSize = PAGE_SIZE,
): number {
  return Math.min(Math.max(page, 1), pageCount(totalItems, pageSize));
}

export function pageOffset(page: number, pageSize = PAGE_SIZE): number {
  return (Math.max(page, 1) - 1) * pageSize;
}
