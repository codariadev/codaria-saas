import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  parseWebhookNotification,
  verifyWebhookSignature,
} from "@/lib/mercadopago";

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
