import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createCheckoutOrder,
  parseWebhookNotification,
  verifyWebhookSignature,
} from "@/lib/mercadopago";

const { mockOrderCreate } = vi.hoisted(() => {
  return { mockOrderCreate: vi.fn() };
});

vi.mock("mercadopago", () => ({
  default: vi.fn(),
  Order: class {
    create = mockOrderCreate;
  },
  Payment: vi.fn(),
  PreApproval: vi.fn(),
}));

const SECRET = "segredo-de-teste-do-webhook";
const DATA_ID = "12345678901";
const REQUEST_ID = "req-abc-123";
const TS = "1700000000";

function sign(dataId: string, requestId: string, ts: string, secret: string) {
  const manifest = `id:${dataId.toLowerCase()};request-id:${requestId};ts:${ts};`;
  return createHmac("sha256", secret).update(manifest).digest("hex");
}

describe("verifyWebhookSignature", () => {
  it("aceita uma assinatura válida do Mercado Pago", () => {
    const v1 = sign(DATA_ID, REQUEST_ID, TS, SECRET);
    expect(
      verifyWebhookSignature({
        signatureHeader: `ts=${TS},v1=${v1}`,
        requestIdHeader: REQUEST_ID,
        dataId: DATA_ID,
        secret: SECRET,
      }),
    ).toBe(true);
  });

  it("aceita pedido com id em maiúsculas, assinado com id em minúsculas", () => {
    const orderId = "ORDTST01M9GKN9EAPT7PSTKHJNFK6DQK";
    const v1 = sign(orderId, REQUEST_ID, TS, SECRET);
    expect(
      verifyWebhookSignature({
        signatureHeader: `ts=${TS},v1=${v1}`,
        requestIdHeader: REQUEST_ID,
        dataId: orderId,
        secret: SECRET,
      }),
    ).toBe(true);
  });

  it("aceita as partes da assinatura em qualquer ordem", () => {
    const v1 = sign(DATA_ID, REQUEST_ID, TS, SECRET);
    expect(
      verifyWebhookSignature({
        signatureHeader: `v1=${v1},ts=${TS}`,
        requestIdHeader: REQUEST_ID,
        dataId: DATA_ID,
        secret: SECRET,
      }),
    ).toBe(true);
  });

  it("rejeita assinatura feita com outro segredo", () => {
    const v1 = sign(DATA_ID, REQUEST_ID, TS, "outro-segredo");
    expect(
      verifyWebhookSignature({
        signatureHeader: `ts=${TS},v1=${v1}`,
        requestIdHeader: REQUEST_ID,
        dataId: DATA_ID,
        secret: SECRET,
      }),
    ).toBe(false);
  });

  it("rejeita assinatura de outro id", () => {
    const v1 = sign("99999999999", REQUEST_ID, TS, SECRET);
    expect(
      verifyWebhookSignature({
        signatureHeader: `ts=${TS},v1=${v1}`,
        requestIdHeader: REQUEST_ID,
        dataId: DATA_ID,
        secret: SECRET,
      }),
    ).toBe(false);
  });

  it("rejeita assinatura com hash adulterado", () => {
    const v1 = sign(DATA_ID, REQUEST_ID, TS, SECRET);
    const tampered = `${v1.slice(0, -1)}${v1.endsWith("0") ? "1" : "0"}`;
    expect(
      verifyWebhookSignature({
        signatureHeader: `ts=${TS},v1=${tampered}`,
        requestIdHeader: REQUEST_ID,
        dataId: DATA_ID,
        secret: SECRET,
      }),
    ).toBe(false);
  });

  it("rejeita quando falta o cabeçalho de assinatura", () => {
    expect(
      verifyWebhookSignature({
        signatureHeader: null,
        requestIdHeader: REQUEST_ID,
        dataId: DATA_ID,
        secret: SECRET,
      }),
    ).toBe(false);
  });

  it("rejeita quando falta o request-id", () => {
    const v1 = sign(DATA_ID, REQUEST_ID, TS, SECRET);
    expect(
      verifyWebhookSignature({
        signatureHeader: `ts=${TS},v1=${v1}`,
        requestIdHeader: null,
        dataId: DATA_ID,
        secret: SECRET,
      }),
    ).toBe(false);
  });

  it("rejeita quando falta o id do dado", () => {
    const v1 = sign(DATA_ID, REQUEST_ID, TS, SECRET);
    expect(
      verifyWebhookSignature({
        signatureHeader: `ts=${TS},v1=${v1}`,
        requestIdHeader: REQUEST_ID,
        dataId: null,
        secret: SECRET,
      }),
    ).toBe(false);
  });
});

describe("createCheckoutOrder", () => {
  beforeEach(() => {
    process.env.MERCADO_PAGO_ACCESS_TOKEN = "token-de-teste";
    mockOrderCreate.mockResolvedValue({
      id: "ORDTESTE123",
      checkout_url:
        "https://www.mercadopago.com/checkout/v1/redirect?order_id=ORDTESTE123",
    });
  });

  afterEach(() => {
    delete process.env.MERCADO_PAGO_ACCESS_TOKEN;
    vi.clearAllMocks();
  });

  it("inclui max_installments 3 no pedido quando informado", async () => {
    const result = await createCheckoutOrder({
      title: "Taxa de implementação",
      amountCents: 150000,
      externalReference: "cobranca-123",
      payerEmail: "comprador@teste.com",
      backUrl: "https://exemplo.com/dashboard/cobranca",
      notificationUrl: "https://exemplo.com/api/mercadopago/webhook",
      maxInstallments: 3,
    });
    expect(result).toEqual({
      id: "ORDTESTE123",
      checkoutUrl:
        "https://www.mercadopago.com/checkout/v1/redirect?order_id=ORDTESTE123",
    });
    expect(mockOrderCreate).toHaveBeenCalledTimes(1);
    const body = mockOrderCreate.mock.calls[0][0].body;
    expect(body.config.payment_method).toEqual({ max_installments: 3 });
  });

  it("não inclui payment_method no config quando maxInstallments não é informado", async () => {
    await createCheckoutOrder({
      title: "Mensalidade — Essencial",
      amountCents: 20000,
      externalReference: "cobranca-456",
      payerEmail: "comprador@teste.com",
      backUrl: "https://exemplo.com/dashboard/cobranca",
      notificationUrl: "https://exemplo.com/api/mercadopago/webhook",
    });
    const body = mockOrderCreate.mock.calls[0][0].body;
    expect(body.config).not.toHaveProperty("payment_method");
  });

  it("usa uma chave de idempotência nova a cada tentativa", async () => {
    const input = {
      title: "Mensalidade — Essencial",
      amountCents: 20000,
      externalReference: "cobranca-789",
      payerEmail: "comprador@teste.com",
      backUrl: "https://exemplo.com/dashboard/cobranca",
      notificationUrl: "https://exemplo.com/api/mercadopago/webhook",
    };
    await createCheckoutOrder(input);
    await createCheckoutOrder(input);
    const firstKey =
      mockOrderCreate.mock.calls[0][0].requestOptions.idempotencyKey;
    const secondKey =
      mockOrderCreate.mock.calls[1][0].requestOptions.idempotencyKey;
    expect(firstKey).toMatch(/^cobranca-789-/);
    expect(secondKey).toMatch(/^cobranca-789-/);
    expect(firstKey).not.toBe(secondKey);
    expect(mockOrderCreate.mock.calls[0][0].body.external_reference).toBe(
      "cobranca-789",
    );
    expect(mockOrderCreate.mock.calls[1][0].body.external_reference).toBe(
      "cobranca-789",
    );
  });
});

describe("parseWebhookNotification", () => {
  it("lê pagamento da query string", () => {
    const params = new URLSearchParams(
      "data.id=12345678901&type=payment",
    );
    expect(parseWebhookNotification(params, { action: "payment.created" })).toEqual(
      { type: "payment", dataId: "12345678901", bodyType: null },
    );
  });

  it("lê assinatura do tipo do corpo quando a query não traz o tipo", () => {
    const params = new URLSearchParams("data.id=abc123");
    expect(
      parseWebhookNotification(params, {
        type: "subscription_preapproval",
        data: { id: "abc123" },
      }),
    ).toEqual({
      type: "subscription_preapproval",
      dataId: "abc123",
      bodyType: "subscription_preapproval",
    });
  });

  it("usa o id do corpo quando a query não traz data.id", () => {
    const params = new URLSearchParams("type=payment");
    expect(
      parseWebhookNotification(params, { data: { id: "777" } }),
    ).toEqual({ type: "payment", dataId: "777", bodyType: null });
  });

  it("lê pedido da query string", () => {
    const params = new URLSearchParams(
      "data.id=ORD01J49MMW3SSBK5PSV3DFR32959&type=order",
    );
    expect(parseWebhookNotification(params, { action: "order.updated" })).toEqual(
      { type: "order", dataId: "ORD01J49MMW3SSBK5PSV3DFR32959", bodyType: null },
    );
  });

  it("lê pedido do corpo quando a query não traz o tipo", () => {
    const params = new URLSearchParams(
      "data.id=ORD01J49MMW3SSBK5PSV3DFR32959",
    );
    expect(
      parseWebhookNotification(params, {
        type: "order",
        action: "order.processed",
        data: { id: "ORD01J49MMW3SSBK5PSV3DFR32959" },
      }),
    ).toEqual({
      type: "order",
      dataId: "ORD01J49MMW3SSBK5PSV3DFR32959",
      bodyType: "order",
    });
  });

  it("aceita o tópico orders_v2 como pedido", () => {
    const params = new URLSearchParams(
      "data.id=ORD01J49MMW3SSBK5PSV3DFR32959&type=orders_v2",
    );
    expect(parseWebhookNotification(params, {})).toEqual({
      type: "order",
      dataId: "ORD01J49MMW3SSBK5PSV3DFR32959",
      bodyType: null,
    });
  });

  it("marca tipo desconhecido quando não reconhece o tipo", () => {
    const params = new URLSearchParams("data.id=1&type=merchant_order");
    expect(parseWebhookNotification(params, {})).toEqual({
      type: "unknown",
      dataId: "1",
      bodyType: null,
    });
  });
});
