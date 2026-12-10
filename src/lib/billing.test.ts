import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  confirmPreapprovalAuthorization,
  currentMonthlyCycle,
  dueDateForCycle,
  firstMonthlyDueDate,
  mapOrderToPayment,
  monthLabelPtBr,
  monthlyTotalCents,
  nextChargeDate,
  overdueDays,
  planLabel,
} from "@/lib/billing";
import { startOfDayBrt } from "@/lib/timezone";

const { mockGetPreapproval, dbMocks } = vi.hoisted(() => {
  const mockGetPreapproval = vi.fn();
  const selectLimit = vi.fn();
  const selectWhere = vi.fn(() => ({ limit: selectLimit }));
  const selectFrom = vi.fn(() => ({ where: selectWhere }));
  const updateWhere = vi.fn();
  const updateSet = vi.fn(() => ({ where: updateWhere }));
  return {
    mockGetPreapproval,
    dbMocks: { selectLimit, selectWhere, selectFrom, updateWhere, updateSet },
  };
});

vi.mock("@/db", () => ({
  db: {
    select: () => ({ from: dbMocks.selectFrom }),
    update: () => ({ set: dbMocks.updateSet }),
  },
}));

vi.mock("./mercadopago", async (importOriginal) => {
  const original = await importOriginal<typeof import("./mercadopago")>();
  return { ...original, getPreapproval: mockGetPreapproval };
});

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

describe("mapOrderToPayment", () => {
  const baseOrder = {
    id: "ORD01J49MMW3SSBK5PSV3DFR32959",
    total_amount: 200,
    total_paid_amount: 200,
    external_reference: "cobrança-123",
    last_updated_date: "2026-12-10T15:00:00.000Z",
  };

  it("mapeia pedido processado como pagamento aprovado", () => {
    expect(
      mapOrderToPayment({ ...baseOrder, status: "processed", status_detail: "accredited" }),
    ).toEqual({
      id: "ORD01J49MMW3SSBK5PSV3DFR32959",
      status: "approved",
      transaction_amount: 200,
      external_reference: "cobrança-123",
      date_created: "2026-12-10T15:00:00.000Z",
    });
  });

  it("mapeia pedido processado com reembolso parcial como aprovado", () => {
    expect(
      mapOrderToPayment({
        ...baseOrder,
        status: "processed",
        status_detail: "partially_refunded",
      }).status,
    ).toBe("approved");
  });

  it("mapeia pedido com falha como rejeitado", () => {
    expect(
      mapOrderToPayment({ ...baseOrder, status: "failed", status_detail: "rejected_by_issuer" }).status,
    ).toBe("rejected");
  });

  it("mapeia pedido cancelado como cancelado", () => {
    expect(
      mapOrderToPayment({ ...baseOrder, status: "canceled", status_detail: "canceled" }).status,
    ).toBe("cancelled");
  });

  it("mapeia pedido reembolsado como reembolsado", () => {
    expect(
      mapOrderToPayment({ ...baseOrder, status: "refunded", status_detail: "refunded" }).status,
    ).toBe("refunded");
  });

  it("ignora pedido criado, em processamento ou aguardando ação", () => {
    for (const status of ["created", "processing", "action_required"]) {
      expect(
        mapOrderToPayment({ ...baseOrder, status }).status,
      ).toBe("pending");
    }
  });

  it("usa o total do pedido como valor, não o total pago", () => {
    expect(
      mapOrderToPayment({
        ...baseOrder,
        status: "processed",
        total_amount: 200,
        total_paid_amount: 150,
      }).transaction_amount,
    ).toBe(200);
  });

  it("mantém referência externa nula quando o pedido não traz", () => {
    expect(
      mapOrderToPayment({
        ...baseOrder,
        status: "processed",
        external_reference: null,
      }).external_reference,
    ).toBeNull();
  });
});

describe("monthLabelPtBr", () => {
  it("formata mês e ano em português", () => {
    expect(monthLabelPtBr(brt(2026, 12, 10))).toBe("dezembro de 2026");
  });
});

describe("confirmPreapprovalAuthorization", () => {
  const tenantId = "tenant-123";
  const preapprovalId = "1ed59ce00a00480b89fa1adf608c7806";

  function tenantRow(preapprovalIdValue: string | null) {
    return { id: tenantId, mercadoPagoPreapprovalId: preapprovalIdValue };
  }

  beforeEach(() => {
    vi.clearAllMocks();
    dbMocks.selectLimit.mockResolvedValue([tenantRow(null)]);
    dbMocks.updateWhere.mockResolvedValue(undefined);
    mockGetPreapproval.mockResolvedValue({
      id: preapprovalId,
      status: "authorized",
      external_reference: tenantId,
    });
  });

  it("grava o id e retorna true quando autorizada e do tenant", async () => {
    await expect(
      confirmPreapprovalAuthorization(tenantId, preapprovalId),
    ).resolves.toBe(true);
    expect(dbMocks.updateSet).toHaveBeenCalledWith({
      mercadoPagoPreapprovalId: preapprovalId,
    });
    expect(dbMocks.updateWhere).toHaveBeenCalledTimes(1);
  });

  it("retorna true sem gravar quando o id já está salvo", async () => {
    dbMocks.selectLimit.mockResolvedValue([tenantRow(preapprovalId)]);
    await expect(
      confirmPreapprovalAuthorization(tenantId, preapprovalId),
    ).resolves.toBe(true);
    expect(dbMocks.updateSet).not.toHaveBeenCalled();
  });

  it("retorna false sem gravar quando não autorizada", async () => {
    mockGetPreapproval.mockResolvedValue({
      id: preapprovalId,
      status: "pending",
      external_reference: tenantId,
    });
    await expect(
      confirmPreapprovalAuthorization(tenantId, preapprovalId),
    ).resolves.toBe(false);
    expect(dbMocks.updateSet).not.toHaveBeenCalled();
  });

  it("retorna false sem gravar quando é de outro tenant", async () => {
    mockGetPreapproval.mockResolvedValue({
      id: preapprovalId,
      status: "authorized",
      external_reference: "outro-tenant",
    });
    await expect(
      confirmPreapprovalAuthorization(tenantId, preapprovalId),
    ).resolves.toBe(false);
    expect(dbMocks.updateSet).not.toHaveBeenCalled();
  });

  it("retorna false sem gravar quando o tenant não existe", async () => {
    dbMocks.selectLimit.mockResolvedValue([]);
    await expect(
      confirmPreapprovalAuthorization(tenantId, preapprovalId),
    ).resolves.toBe(false);
    expect(dbMocks.updateSet).not.toHaveBeenCalled();
  });

  it("retorna false sem lançar quando a busca falha", async () => {
    mockGetPreapproval.mockRejectedValue(new Error("falha na API"));
    await expect(
      confirmPreapprovalAuthorization(tenantId, preapprovalId),
    ).resolves.toBe(false);
    expect(dbMocks.updateSet).not.toHaveBeenCalled();
  });
});
