import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  amountDueCents,
  amountDueForRow,
  confirmPreapprovalAuthorization,
  currentMonthlyCycle,
  daysUntilDue,
  dueDateForCycle,
  ensureMonthlyCharge,
  firstMonthlyDueDate,
  getBillingStatus,
  isBlockedByOverdueDays,
  isDueSoon,
  lateFineCents,
  lateInterestCents,
  listBillingPayments,
  mapOrderToPayment,
  monthLabelPtBr,
  monthlyTotalCents,
  nextChargeDate,
  overdueDays,
  planLabel,
  shouldCreateMonthlyCharge,
} from "@/lib/billing";
import { startOfDayBrt } from "@/lib/timezone";

const { mockGetPreapproval, dbMocks } = vi.hoisted(() => {
  const mockGetPreapproval = vi.fn();
  const selectLimit = vi.fn();
  const selectOrderBy = vi.fn();
  const selectWhere = vi.fn(() => ({
    limit: selectLimit,
    orderBy: selectOrderBy,
  }));
  const selectFrom = vi.fn(() => ({ where: selectWhere }));
  const updateWhere = vi.fn();
  const updateSet = vi.fn(() => ({ where: updateWhere }));
  const insertOnConflict = vi.fn();
  const insertValues = vi.fn(() => ({
    onConflictDoNothing: insertOnConflict,
  }));
  return {
    mockGetPreapproval,
    dbMocks: {
      selectLimit,
      selectOrderBy,
      selectWhere,
      selectFrom,
      updateWhere,
      updateSet,
      insertOnConflict,
      insertValues,
    },
  };
});

vi.mock("@/db", () => ({
  db: {
    select: () => ({ from: dbMocks.selectFrom }),
    update: () => ({ set: dbMocks.updateSet }),
    insert: () => ({ values: dbMocks.insertValues }),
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

describe("daysUntilDue", () => {
  it("conta 5 dias quando faltam 5 dias para o vencimento", () => {
    expect(daysUntilDue(brt(2026, 12, 10), brt(2026, 12, 5))).toBe(5);
  });

  it("é zero no dia do vencimento", () => {
    expect(daysUntilDue(brt(2026, 12, 10), brt(2026, 12, 10))).toBe(0);
  });

  it("é negativo depois do vencimento", () => {
    expect(daysUntilDue(brt(2026, 12, 10), brt(2026, 12, 11))).toBe(-1);
  });

  it("conta 10 dias quando faltam 10 dias para o vencimento", () => {
    expect(daysUntilDue(brt(2026, 12, 10), brt(2026, 11, 30))).toBe(10);
  });
});

describe("isDueSoon", () => {
  it("é falso quando faltam 6 dias para o vencimento", () => {
    expect(isDueSoon(brt(2026, 12, 10), brt(2026, 12, 4))).toBe(false);
  });

  it("é verdadeiro quando faltam 5 dias para o vencimento", () => {
    expect(isDueSoon(brt(2026, 12, 10), brt(2026, 12, 5))).toBe(true);
  });

  it("é verdadeiro no dia do vencimento", () => {
    expect(isDueSoon(brt(2026, 12, 10), brt(2026, 12, 10))).toBe(true);
  });

  it("é falso depois do vencimento", () => {
    expect(isDueSoon(brt(2026, 12, 10), brt(2026, 12, 11))).toBe(false);
  });
});

describe("shouldCreateMonthlyCharge", () => {
  it("não cria a cobrança quando faltam 6 dias para o vencimento", () => {
    expect(
      shouldCreateMonthlyCharge(brt(2026, 12, 10), brt(2026, 12, 4)),
    ).toBe(false);
  });

  it("cria a cobrança quando faltam 5 dias para o vencimento", () => {
    expect(
      shouldCreateMonthlyCharge(brt(2026, 12, 10), brt(2026, 12, 5)),
    ).toBe(true);
  });

  it("cria a cobrança no dia do vencimento", () => {
    expect(
      shouldCreateMonthlyCharge(brt(2026, 12, 10), brt(2026, 12, 10)),
    ).toBe(true);
  });

  it("cria a cobrança quando já venceu", () => {
    expect(
      shouldCreateMonthlyCharge(brt(2026, 12, 10), brt(2026, 12, 11)),
    ).toBe(true);
  });
});

describe("lateFineCents", () => {
  it("é zero sem atraso", () => {
    expect(lateFineCents(20000, 0)).toBe(0);
  });

  it("cobra 2% do valor com 1 dia de atraso", () => {
    expect(lateFineCents(20000, 1)).toBe(400);
  });

  it("cobra 2% do valor com 15 dias de atraso", () => {
    expect(lateFineCents(20000, 15)).toBe(400);
  });
});

describe("lateInterestCents", () => {
  it("é zero sem atraso", () => {
    expect(lateInterestCents(20000, 0)).toBe(0);
  });

  it("cobra 1% ao mês pro rata die com 1 dia de atraso", () => {
    expect(lateInterestCents(20000, 1)).toBe(7);
  });

  it("cobra metade do juro mensal com 15 dias de atraso", () => {
    expect(lateInterestCents(20000, 15)).toBe(100);
  });

  it("cobra o juro mensal cheio com 30 dias de atraso", () => {
    expect(lateInterestCents(20000, 30)).toBe(200);
  });
});

describe("amountDueCents", () => {
  it("não soma nada no dia do vencimento", () => {
    expect(
      amountDueCents(20000, brt(2026, 12, 10), brt(2026, 12, 10)),
    ).toEqual({
      originalCents: 20000,
      fineCents: 0,
      interestCents: 0,
      totalCents: 20000,
      overdueDays: 0,
    });
  });

  it("soma multa e 1 dia de juros com 1 dia de atraso", () => {
    expect(
      amountDueCents(20000, brt(2026, 12, 10), brt(2026, 12, 11)),
    ).toEqual({
      originalCents: 20000,
      fineCents: 400,
      interestCents: 7,
      totalCents: 20407,
      overdueDays: 1,
    });
  });

  it("soma multa e 15 dias de juros com 15 dias de atraso", () => {
    expect(
      amountDueCents(20000, brt(2026, 12, 10), brt(2026, 12, 25)),
    ).toEqual({
      originalCents: 20000,
      fineCents: 400,
      interestCents: 100,
      totalCents: 20500,
      overdueDays: 15,
    });
  });

  it("continua somando juros depois de 15 dias, até o pagamento", () => {
    expect(
      amountDueCents(20000, brt(2026, 12, 10), brt(2027, 1, 9)),
    ).toEqual({
      originalCents: 20000,
      fineCents: 400,
      interestCents: 200,
      totalCents: 20600,
      overdueDays: 30,
    });
  });
});

describe("amountDueForRow", () => {
  it("soma multa e juros na cobrança manual pendente com atraso", () => {
    expect(
      amountDueForRow(
        {
          amountCents: 20000,
          dueDate: brt(2026, 12, 10),
          method: "manual",
          status: "pending",
          lateFeeWaived: false,
        },
        brt(2026, 12, 25),
      ),
    ).toEqual({
      originalCents: 20000,
      fineCents: 400,
      interestCents: 100,
      totalCents: 20500,
      overdueDays: 15,
    });
  });

  it("não soma nada na cobrança manual pendente sem atraso", () => {
    expect(
      amountDueForRow(
        {
          amountCents: 20000,
          dueDate: brt(2026, 12, 10),
          method: "manual",
          status: "pending",
          lateFeeWaived: false,
        },
        brt(2026, 12, 5),
      ),
    ).toEqual({
      originalCents: 20000,
      fineCents: 0,
      interestCents: 0,
      totalCents: 20000,
      overdueDays: 0,
    });
  });

  it("não soma nada na cobrança recorrente, mesmo com atraso", () => {
    expect(
      amountDueForRow(
        {
          amountCents: 20000,
          dueDate: brt(2026, 12, 10),
          method: "recorrente",
          status: "pending",
          lateFeeWaived: false,
        },
        brt(2026, 12, 25),
      ),
    ).toEqual({
      originalCents: 20000,
      fineCents: 0,
      interestCents: 0,
      totalCents: 20000,
      overdueDays: 15,
    });
  });

  it("não soma nada na cobrança já paga, mesmo com atraso", () => {
    expect(
      amountDueForRow(
        {
          amountCents: 20000,
          dueDate: brt(2026, 12, 10),
          method: "manual",
          status: "paid",
          lateFeeWaived: false,
        },
        brt(2026, 12, 25),
      ),
    ).toEqual({
      originalCents: 20000,
      fineCents: 0,
      interestCents: 0,
      totalCents: 20000,
      overdueDays: 15,
    });
  });

  it("não soma multa nem juros quando o perdão está marcado, mesmo com atraso", () => {
    expect(
      amountDueForRow(
        {
          amountCents: 20000,
          dueDate: brt(2026, 12, 10),
          method: "manual",
          status: "pending",
          lateFeeWaived: true,
        },
        brt(2026, 12, 25),
      ),
    ).toEqual({
      originalCents: 20000,
      fineCents: 0,
      interestCents: 0,
      totalCents: 20000,
      overdueDays: 15,
    });
  });

  it("volta a somar multa e juros quando o perdão é desmarcado", () => {
    const row = {
      amountCents: 20000,
      dueDate: brt(2026, 12, 10),
      method: "manual",
      status: "pending",
      lateFeeWaived: true,
    };
    expect(amountDueForRow(row, brt(2026, 12, 25)).totalCents).toBe(20000);
    expect(
      amountDueForRow({ ...row, lateFeeWaived: false }, brt(2026, 12, 25))
        .totalCents,
    ).toBe(20500);
  });
});

describe("isBlockedByOverdueDays", () => {
  it("não bloqueia com 14 dias de atraso", () => {
    expect(isBlockedByOverdueDays(14)).toBe(false);
  });

  it("não bloqueia com 15 dias exatos de atraso", () => {
    expect(isBlockedByOverdueDays(15)).toBe(false);
  });

  it("bloqueia quando o atraso supera 15 dias", () => {
    expect(isBlockedByOverdueDays(16)).toBe(true);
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

describe("getBillingStatus", () => {
  function tenantFixture(
    overrides: Partial<Parameters<typeof getBillingStatus>[0]> = {},
  ): Parameters<typeof getBillingStatus>[0] {
    return {
      id: "tenant-123",
      name: "Salão Teste",
      branchLabel: "Matriz",
      slug: "salao-teste-matriz",
      phone: null,
      address: null,
      dbMode: "dedicated",
      dbUrlEncrypted: null,
      financeEnabled: true,
      pdvEnabled: false,
      schedulingEnabled: true,
      commissionEnabled: true,
      commissionMode: "single",
      plan: "essencial",
      whatsappEnabled: false,
      billingMethod: "recorrente",
      mercadoPagoPreapprovalId: "1ed59ce00a00480b89fa1adf608c7806",
      createdAt: brt(2026, 11, 10),
      updatedAt: brt(2026, 11, 10),
      ...overrides,
    };
  }

  function monthlyRowFixture(
    overrides: Partial<
      Awaited<ReturnType<typeof listBillingPayments>>[number]
    > = {},
  ): Awaited<ReturnType<typeof listBillingPayments>>[number] {
    return {
      id: "cobrança-123",
      tenantId: "tenant-123",
      kind: "monthly",
      amountCents: 20000,
      method: "recorrente",
      status: "pending",
      mercadoPagoId: null,
      dueDate: startOfDayBrt(2026, 12, 10),
      paidAt: null,
      description: "Mensalidade — Essencial — dezembro de 2026",
      lateFeeWaived: false,
      createdAt: brt(2026, 12, 10),
      updatedAt: brt(2026, 12, 10),
      ...overrides,
    };
  }

  beforeEach(() => {
    vi.clearAllMocks();
    dbMocks.selectOrderBy.mockResolvedValue([]);
  });

  it("não conta atraso do ciclo com assinatura ativa, mesmo passando de 15 dias", async () => {
    const status = await getBillingStatus(tenantFixture(), brt(2026, 12, 26));
    expect(status.overdueDays).toBe(0);
    expect(status.blocked).toBe(false);
  });

  it("conta atraso e bloqueia pela cobrança pendente vencida, mesmo com assinatura ativa", async () => {
    dbMocks.selectOrderBy.mockResolvedValue([monthlyRowFixture()]);
    const at15Days = await getBillingStatus(tenantFixture(), brt(2026, 12, 25));
    expect(at15Days.overdueDays).toBe(15);
    expect(at15Days.blocked).toBe(false);
    const at16Days = await getBillingStatus(tenantFixture(), brt(2026, 12, 26));
    expect(at16Days.overdueDays).toBe(16);
    expect(at16Days.blocked).toBe(true);
  });

  it("conta atraso do ciclo no recorrente sem assinatura ativa", async () => {
    const status = await getBillingStatus(
      tenantFixture({ mercadoPagoPreapprovalId: null }),
      brt(2026, 12, 26),
    );
    expect(status.overdueDays).toBe(16);
    expect(status.blocked).toBe(true);
  });

  it("conta atraso do ciclo no manual, mesmo com id de assinatura salvo", async () => {
    const status = await getBillingStatus(
      tenantFixture({ billingMethod: "manual" }),
      brt(2026, 12, 26),
    );
    expect(status.overdueDays).toBe(16);
    expect(status.blocked).toBe(true);
  });
});

describe("ensureMonthlyCharge", () => {
  function tenantFixture(
    overrides: Partial<Parameters<typeof ensureMonthlyCharge>[0]> = {},
  ): Parameters<typeof ensureMonthlyCharge>[0] {
    return {
      id: "tenant-123",
      name: "Salão Teste",
      branchLabel: "Matriz",
      slug: "salao-teste-matriz",
      phone: null,
      address: null,
      dbMode: "dedicated",
      dbUrlEncrypted: null,
      financeEnabled: true,
      pdvEnabled: false,
      schedulingEnabled: true,
      commissionEnabled: true,
      commissionMode: "single",
      plan: "essencial",
      whatsappEnabled: false,
      billingMethod: "recorrente",
      mercadoPagoPreapprovalId: "1ed59ce00a00480b89fa1adf608c7806",
      createdAt: brt(2026, 11, 10),
      updatedAt: brt(2026, 11, 10),
      ...overrides,
    };
  }

  function monthlyRowFixture(
    overrides: Partial<
      Awaited<ReturnType<typeof listBillingPayments>>[number]
    > = {},
  ): Awaited<ReturnType<typeof listBillingPayments>>[number] {
    return {
      id: "cobrança-123",
      tenantId: "tenant-123",
      kind: "monthly",
      amountCents: 20000,
      method: "manual",
      status: "pending",
      mercadoPagoId: null,
      dueDate: startOfDayBrt(2026, 12, 10),
      paidAt: null,
      description: "Mensalidade — Essencial — dezembro de 2026",
      lateFeeWaived: false,
      createdAt: brt(2026, 12, 11),
      updatedAt: brt(2026, 12, 11),
      ...overrides,
    };
  }

  beforeEach(() => {
    vi.clearAllMocks();
    dbMocks.selectLimit.mockResolvedValue([]);
    dbMocks.insertOnConflict.mockResolvedValue(undefined);
  });

  it("cria pendência manual no recorrente quando o ciclo já venceu", async () => {
    const created = monthlyRowFixture();
    dbMocks.selectLimit
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([created]);
    const charge = await ensureMonthlyCharge(
      tenantFixture(),
      brt(2026, 12, 11),
    );
    expect(charge).toEqual(created);
    expect(dbMocks.insertValues).toHaveBeenCalledTimes(1);
    expect(dbMocks.insertValues).toHaveBeenCalledWith({
      tenantId: "tenant-123",
      kind: "monthly",
      amountCents: 20000,
      method: "manual",
      status: "pending",
      dueDate: startOfDayBrt(2026, 12, 10),
      description: "Mensalidade — Essencial — dezembro de 2026",
    });
  });

  it("não cria pendência no recorrente antes de vencer", async () => {
    await expect(
      ensureMonthlyCharge(tenantFixture(), brt(2026, 12, 7)),
    ).resolves.toBeNull();
    await expect(
      ensureMonthlyCharge(tenantFixture(), brt(2026, 12, 10)),
    ).resolves.toBeNull();
    expect(dbMocks.insertValues).not.toHaveBeenCalled();
  });

  it("retorna a cobrança paga do ciclo no recorrente sem duplicar", async () => {
    const paid = monthlyRowFixture({
      method: "recorrente",
      status: "paid",
      paidAt: brt(2026, 12, 10),
    });
    dbMocks.selectLimit.mockResolvedValue([paid]);
    const charge = await ensureMonthlyCharge(
      tenantFixture(),
      brt(2026, 12, 11),
    );
    expect(charge).toEqual(paid);
    expect(dbMocks.insertValues).not.toHaveBeenCalled();
  });

  it("manual continua gerando dentro da janela de 5 dias", async () => {
    const created = monthlyRowFixture();
    dbMocks.selectLimit
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([created]);
    const charge = await ensureMonthlyCharge(
      tenantFixture({ billingMethod: "manual" }),
      brt(2026, 12, 7),
    );
    expect(charge).toEqual(created);
    expect(dbMocks.insertValues).toHaveBeenCalledTimes(1);
  });

  it("manual continua sem gerar fora da janela de 5 dias", async () => {
    await expect(
      ensureMonthlyCharge(
        tenantFixture({ billingMethod: "manual" }),
        brt(2026, 12, 4),
      ),
    ).resolves.toBeNull();
    expect(dbMocks.insertValues).not.toHaveBeenCalled();
  });
});
