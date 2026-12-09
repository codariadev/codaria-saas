export const APP_TIME_ZONE = "America/Sao_Paulo";

const BRT_OFFSET_MS = 3 * 60 * 60 * 1000;

export type BrtParts = { year: number; month: number; day: number };

export function brtParts(date: Date): BrtParts {
  const shifted = new Date(date.getTime() - BRT_OFFSET_MS);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
  };
}

export function startOfDayBrt(
  year: number,
  month: number,
  day: number,
): Date {
  return new Date(Date.UTC(year, month - 1, day, 3, 0, 0));
}

export function dayRangeBrt(
  year: number,
  month: number,
  day: number,
): { from: Date; to: Date } {
  const from = startOfDayBrt(year, month, day);
  return { from, to: new Date(from.getTime() + 24 * 60 * 60 * 1000) };
}

export function monthRangeBrt(
  year: number,
  month: number,
): { from: Date; to: Date } {
  const from = startOfDayBrt(year, month, 1);
  const to =
    month === 12
      ? startOfDayBrt(year + 1, 1, 1)
      : startOfDayBrt(year, month + 1, 1);
  return { from, to };
}

export function todayRangeBrt(): { from: Date; to: Date } {
  const { year, month, day } = brtParts(new Date());
  return dayRangeBrt(year, month, day);
}

export function currentMonthBrt(): { year: number; month: number } {
  const { year, month } = brtParts(new Date());
  return { year, month };
}

export function parseBrDateTime(date: string, time: string): Date | null {
  const dateMatch = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(date.trim());
  const timeMatch = /^(\d{2}):(\d{2})$/.exec(time.trim());
  if (!dateMatch || !timeMatch) return null;
  const [, day, month, year] = dateMatch;
  const [, hours, minutes] = timeMatch;
  if (Number(hours) > 23 || Number(minutes) > 59) return null;
  const instant = new Date(
    `${year}-${month}-${day}T${hours}:${minutes}:00-03:00`,
  );
  if (Number.isNaN(instant.getTime())) return null;
  const parts = brtParts(instant);
  if (
    parts.day !== Number(day) ||
    parts.month !== Number(month) ||
    parts.year !== Number(year)
  ) {
    return null;
  }
  return instant;
}

export function formatBrTime(date: Date): string {
  return date.toLocaleTimeString("pt-BR", {
    timeZone: APP_TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatBrDate(date: Date): string {
  return date.toLocaleDateString("pt-BR", { timeZone: APP_TIME_ZONE });
}

export function formatBrDayHeading(date: Date): string {
  return date.toLocaleDateString("pt-BR", {
    timeZone: APP_TIME_ZONE,
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}
