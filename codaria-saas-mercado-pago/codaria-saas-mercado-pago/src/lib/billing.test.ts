import { describe, expect, it } from "vitest";
import {
  currentMonthlyCycle,
  dueDateForCycle,
  firstMonthlyDueDate,
  monthLabelPtBr,
  monthlyTotalCents,
  nextChargeDate,
  overdueDays,
  planLabel,
} from "@/lib/billing";
import { startOfDayBrt } from "@/lib/timezone";

function brt(
  year: number,
  month: number,
  day: number,
  hour = 12,
): Date {
  return new Date(Date.UTC(year, month - 1, day, hour + 3, 0, 0));
}

describe("monthlyTotalCents", () => {
  it("cobra só o plano Essencial", () => {
    expect(
      monthlyTotalCents({
        plan: "essencial",
        whatsappEnabled: false,
        dbMode: "dedicated",
      }),
    ).toBe(20000);
  });

  it("soma o WhatsApp no Essencial", () => {
    expect(
      monthlyTotalCents({
        plan: "essencial",
        whatsappEnabled: true,
        dbMode: "dedicated",
      }),
    ).toBe(24900);
  });

  it("cobra só o plano Profissional", () => {
    expect(
      monthlyTotalCents({
        plan: "profissional",
        whatsappEnabled: false,
        dbMode: "dedicated",
      }),
    ).toBe(35000);
  });

  it("soma WhatsApp e acréscimo do banco compartilhado no Profissional", () => {
    expect(
      monthlyTotalCents({
        plan: "profissional",
        whatsappEnabled: true,
        dbMode: "shared",
      }),
    ).toBe(62900);
  });

  it("soma o acréscimo do banco compartilhado no Essencial", () => {
    expect(
      monthlyTotalCents({
        plan: "essencial",
        whatsappEnabled: false,
        dbMode: "shared",
      }),
    ).toBe(43000);
  });
});

describe("planLabel", () => {
  it("rotula os dois planos e usa Essencial como padrão", () => {
    expect(planLabel("essencial")).toBe("Essencial");
    expect(planLabel("profissional")).toBe("Profissional");
    expect(planLabel("outro")).toBe("Essencial");
  });
});

describe("dueDateForCycle", () => {
  it("usa o dia da contratação no mês", () => {
    expect(dueDateForCycle(10, 2026, 12)).toEqual(startOfDayBrt(2026, 12, 10));
  });

  it("limita o dia 31 para 28 em fevereiro de 2026", () => {
    expect(dueDateForCycle(31, 2026, 2)).toEqual(startOfDayBrt(2026, 2, 28));
  });

  it("limita o dia 31 para 30 em abril", () => {
    expect(dueDateForCycle(31, 2026, 4)).toEqual(startOfDayBrt(2026, 4, 30));
  });
});

describe("firstMonthlyDueDate", () => {
  it("é o mês seguinte à contratação, no mesmo dia", () => {
    expect(firstMonthlyDueDate(brt(2026, 12, 10))).toEqual(
      startOfDayBrt(2027, 1, 10),
    );
  });

  it("vai para janeiro do ano seguinte quando a contratação é em dezembro", () => {
    expect(firstMonthlyDueDate(brt(2026, 12, 31))).toEqual(
      startOfDayBrt(2027, 1, 31),
    );
  });

  it("limita o dia 31 para 28 em fevereiro", () => {
    expect(firstMonthlyDueDate(brt(2026, 1, 31))).toEqual(
      startOfDayBrt(2026, 2, 28),
    );
  });
});

describe("currentMonthlyCycle", () => {
  it("não existe ciclo no mês da contratação", () => {
    const cycle = currentMonthlyCycle(brt(2026, 12, 10), brt(2026, 12, 20));
    expect(cycle.exists).toBe(false);
    expect(cycle.dueDate).toEqual(startOfDayBrt(2027, 1, 10));
    expect(cycle.cycleKey).toBe("2027-01");
  });

  it("existe no dia do primeiro vencimento", () => {
    const cycle = currentMonthlyCycle(brt(2026, 12, 10), brt(2027, 1, 10));
    expect(cycle.exists).toBe(true);
    expect(cycle.dueDate).toEqual(startOfDayBrt(2027, 1, 10));
    expect(cycle.cycleKey).toBe("2027-01");
  });

  it("usa o dia da contratação no mês corrente, com limite do mês", () => {
    const cycle = currentMonthlyCycle(brt(2026, 1, 31), brt(2026, 3, 1));
    expect(cycle.exists).toBe(true);
    expect(cycle.dueDate).toEqual(startOfDayBrt(2026, 3, 31));
    expect(cycle.cycleKey).toBe("2026-03");
  });
});

describe("nextChargeDate", () => {
  it("é o próximo aniversário quando ainda não chegou o dia", () => {
    expect(nextChargeDate(brt(2026, 12, 10), brt(2026, 12, 20))).toEqual(
      startOfDayBrt(2027, 1, 10),
    );
  });

  it("pula para o mês seguinte quando o aniversário já passou hoje", () => {
    expect(nextChargeDate(brt(2026, 12, 10), brt(2027, 1, 10, 12))).toEqual(
      startOfDayBrt(2027, 2, 10),
    );
  });
});

describe("overdueDays", () => {
  it("conta os dias corridos desde o vencimento", () => {
    expect(overdueDays(brt(2026, 12, 10), brt(2026, 12, 25))).toBe(15);
  });

  it("é zero no dia do vencimento", () => {
    expect(overdueDays(brt(2026, 12, 10), brt(2026, 12, 10, 20))).toBe(0);
  });

  it("é zero antes do vencimento", () => {
    expect(overdueDays(brt(2026, 12, 10), brt(2026, 12, 5))).toBe(0);
  });

  it("conta 1 dia na virada do dia seguinte, mesmo com poucas horas", () => {
    expect(overdueDays(brt(2026, 12, 10, 23), brt(2026, 12, 11, 1))).toBe(1);
  });
});

describe("monthLabelPtBr", () => {
  it("formata mês e ano em português", () => {
    expect(monthLabelPtBr(brt(2026, 12, 10))).toBe("dezembro de 2026");
  });
});
