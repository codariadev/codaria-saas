import { describe, expect, it } from "vitest";
import {
  brtParts,
  currentMonthBrt,
  dayRangeBrt,
  formatBrDate,
  formatBrDayHeading,
  formatBrTime,
  monthRangeBrt,
  parseBrDateTime,
  startOfDayBrt,
  todayRangeBrt,
} from "@/lib/timezone";

describe("parseBrDateTime", () => {
  it("converte 15:00 BRT para 18:00 UTC", () => {
    expect(parseBrDateTime("09/12/2026", "15:00")?.toISOString()).toBe(
      "2026-12-09T18:00:00.000Z",
    );
  });

  it("converte 14:00 BRT para 17:00 UTC", () => {
    expect(parseBrDateTime("09/12/2026", "14:00")?.toISOString()).toBe(
      "2026-12-09T17:00:00.000Z",
    );
  });

  it("15:00 BRT não é passado às 14:08 BRT", () => {
    const now = new Date("2026-12-09T17:08:00.000Z");
    expect(
      parseBrDateTime("09/12/2026", "15:00")!.getTime(),
    ).toBeGreaterThan(now.getTime());
  });

  it("14:00 BRT é passado às 14:08 BRT", () => {
    const now = new Date("2026-12-09T17:08:00.000Z");
    expect(
      parseBrDateTime("09/12/2026", "14:00")!.getTime(),
    ).toBeLessThan(now.getTime());
  });

  it("rejeita 31 de fevereiro", () => {
    expect(parseBrDateTime("31/02/2026", "10:00")).toBeNull();
  });

  it("rejeita 29 de fevereiro em ano não bissexto", () => {
    expect(parseBrDateTime("29/02/2026", "10:00")).toBeNull();
  });

  it("aceita 29 de fevereiro em ano bissexto", () => {
    expect(parseBrDateTime("29/02/2028", "10:00")).not.toBeNull();
  });

  it("rejeita hora 24:00", () => {
    expect(parseBrDateTime("09/12/2026", "24:00")).toBeNull();
  });

  it("rejeita minuto 60", () => {
    expect(parseBrDateTime("09/12/2026", "10:60")).toBeNull();
  });

  it("rejeita formato de data fora do padrão DD/MM/AAAA", () => {
    expect(parseBrDateTime("2026-12-09", "10:00")).toBeNull();
    expect(parseBrDateTime("9/12/2026", "10:00")).toBeNull();
  });

  it("rejeita campos vazios", () => {
    expect(parseBrDateTime("", "10:00")).toBeNull();
    expect(parseBrDateTime("09/12/2026", "")).toBeNull();
  });

  it("ignora espaços nas bordas", () => {
    expect(parseBrDateTime(" 09/12/2026 ", " 15:00 ")).not.toBeNull();
  });
});

describe("startOfDayBrt", () => {
  it("meia-noite BRT é 03:00 UTC", () => {
    expect(startOfDayBrt(2026, 12, 9).toISOString()).toBe(
      "2026-12-09T03:00:00.000Z",
    );
  });
});

describe("dayRangeBrt", () => {
  it("cobre exatamente o dia em BRT", () => {
    const { from, to } = dayRangeBrt(2026, 12, 9);
    expect(from.toISOString()).toBe("2026-12-09T03:00:00.000Z");
    expect(to.toISOString()).toBe("2026-12-10T03:00:00.000Z");
    expect(to.getTime() - from.getTime()).toBe(24 * 60 * 60 * 1000);
  });
});

describe("monthRangeBrt", () => {
  it("dezembro vai até 1 de janeiro do ano seguinte", () => {
    const { from, to } = monthRangeBrt(2026, 12);
    expect(from.toISOString()).toBe("2026-12-01T03:00:00.000Z");
    expect(to.toISOString()).toBe("2027-01-01T03:00:00.000Z");
  });

  it("fevereiro vai até 1 de março", () => {
    const { from, to } = monthRangeBrt(2026, 2);
    expect(from.toISOString()).toBe("2026-02-01T03:00:00.000Z");
    expect(to.toISOString()).toBe("2026-03-01T03:00:00.000Z");
  });
});

describe("brtParts", () => {
  it("02:00 UTC ainda é o dia anterior em BRT", () => {
    expect(brtParts(new Date("2026-12-09T02:00:00.000Z"))).toEqual({
      year: 2026,
      month: 12,
      day: 8,
    });
  });

  it("03:00 UTC já é o dia novo em BRT", () => {
    expect(brtParts(new Date("2026-12-09T03:00:00.000Z"))).toEqual({
      year: 2026,
      month: 12,
      day: 9,
    });
  });

  it("virada de ano em BRT", () => {
    expect(brtParts(new Date("2027-01-01T02:59:59.000Z"))).toEqual({
      year: 2026,
      month: 12,
      day: 31,
    });
  });
});

describe("todayRangeBrt", () => {
  it("o instante atual está dentro do intervalo e o intervalo dura 24h", () => {
    const { from, to } = todayRangeBrt();
    expect(to.getTime() - from.getTime()).toBe(24 * 60 * 60 * 1000);
    expect(from.getTime()).toBeLessThanOrEqual(Date.now());
    expect(Date.now()).toBeLessThan(to.getTime());
  });
});

describe("currentMonthBrt", () => {
  it("é o ano e mês atuais em BRT", () => {
    const { year, month } = brtParts(new Date());
    expect(currentMonthBrt()).toEqual({ year, month });
  });
});

describe("formatadores", () => {
  it("formatBrTime mostra 15:00 para 18:00 UTC", () => {
    expect(formatBrTime(new Date("2026-12-09T18:00:00.000Z"))).toBe("15:00");
  });

  it("formatBrTime mostra 23:30 para 02:30 UTC do dia seguinte", () => {
    expect(formatBrTime(new Date("2026-12-09T02:30:00.000Z"))).toBe("23:30");
  });

  it("formatBrDate mostra 09/12/2026 para 18:00 UTC", () => {
    expect(formatBrDate(new Date("2026-12-09T18:00:00.000Z"))).toBe(
      "09/12/2026",
    );
  });

  it("formatBrDayHeading contém o dia por extenso", () => {
    expect(formatBrDayHeading(new Date("2026-12-09T18:00:00.000Z"))).toContain(
      "9 de dezembro de 2026",
    );
  });
});
