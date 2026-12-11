import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import MercadoPagoConfig, {
  Order,
  Payment,
  PreApproval,
} from "mercadopago";

export type WebhookNotificationType =
  | "payment"
  | "order"
  | "subscription_preapproval"
  | "unknown";

export type WebhookNotification = {
  type: WebhookNotificationType;
  dataId: string;
  bodyType: string | null;
};

export function getMercadoPagoAccessToken(): string {
  const token = process.env.MERCADO_PAGO_ACCESS_TOKEN;
  if (!token) {
    throw new Error("MERCADO_PAGO_ACCESS_TOKEN não configurado.");
  }
  return token;
}

export function getMercadoPagoWebhookSecret(): string {
  const secret = process.env.MERCADO_PAGO_WEBHOOK_SECRET;
  if (!secret) {
    throw new Error("MERCADO_PAGO_WEBHOOK_SECRET não configurado.");
  }
  return secret;
}

export function getAppBaseUrl(): string {
  const url = process.env.APP_URL;
  if (!url) {
    throw new Error("APP_URL não configurada.");
  }
  return url.replace(/\/$/, "");
}

export function mercadopagoClient(): MercadoPagoConfig {
  return new MercadoPagoConfig({
    accessToken: getMercadoPagoAccessToken(),
  });
}

export function verifyWebhookSignature(input: {
  signatureHeader: string | null;
  requestIdHeader: string | null;
  dataId: string | null;
  secret: string;
}): boolean {
  const { signatureHeader, requestIdHeader, dataId, secret } = input;
  if (!signatureHeader || !requestIdHeader || !dataId) {
    return false;
  }
  const parts = signatureHeader
    .split(",")
    .map((part) => part.trim())
    .reduce<Record<string, string>>((acc, part) => {
      const eqIndex = part.indexOf("=");
      if (eqIndex > 0) {
        acc[part.slice(0, eqIndex)] = part.slice(eqIndex + 1);
      }
      return acc;
    }, {});
  const ts = parts["ts"];
  const v1 = parts["v1"];
  if (!ts || !v1) {
    return false;
  }
  const manifest = `id:${dataId.toLowerCase()};request-id:${requestIdHeader};ts:${ts};`;
  const expected = createHmac("sha256", secret)
    .update(manifest)
    .digest("hex");
  const expectedBuffer = Buffer.from(expected, "utf8");
  const receivedBuffer = Buffer.from(v1, "utf8");
  if (expectedBuffer.length !== receivedBuffer.length) {
    return false;
  }
  return timingSafeEqual(expectedBuffer, receivedBuffer);
}

export function parseWebhookNotification(
  searchParams: URLSearchParams,
  body: unknown,
): WebhookNotification {
  const bodyRecord =
    body !== null && typeof body === "object"
      ? (body as Record<string, unknown>)
      : {};
  const bodyData =
    bodyRecord.data !== null && typeof bodyRecord.data === "object"
      ? (bodyRecord.data as Record<string, unknown>)
      : null;
  const dataId =
    searchParams.get("data.id") ??
    (typeof bodyData?.id === "string" ? bodyData.id : null) ??
    (typeof bodyRecord.id === "string" ? bodyRecord.id : null) ??
    "";
  const typeParam = searchParams.get("type");
  const bodyType =
    typeof bodyRecord.type === "string" ? bodyRecord.type : null;
  const typeRaw = typeParam ?? bodyType ?? "";
  let type: WebhookNotificationType = "unknown";
  if (typeRaw === "payment") {
    type = "payment";
  } else if (typeRaw === "order" || typeRaw === "orders_v2") {
    type = "order";
  } else if (
    typeRaw === "subscription_preapproval" ||
    typeRaw === "subscription"
  ) {
    type = "subscription_preapproval";
  }
  return { type, dataId, bodyType };
}

export async function createCheckoutOrder(input: {
  title: string;
  amountCents: number;
  externalReference: string;
  payerEmail: string | null;
  backUrl: string;
  notificationUrl: string;
  maxInstallments?: number;
}): Promise<{ id: string; checkoutUrl: string }> {
  const order = new Order(mercadopagoClient());
  const amount = (input.amountCents / 100).toFixed(2);
  const response = await order.create({
    body: {
      type: "online",
      total_amount: amount,
      external_reference: input.externalReference,
      processing_mode: "manual",
      capture_mode: "automatic_async",
      expiration_time: "P30D",
      description: input.title,
      payer: input.payerEmail ? { email: input.payerEmail } : undefined,
      items: [
        {
          title: input.title,
          quantity: 1,
          unit_price: amount,
        },
      ],
      config: {
        online: {
          callback_url: input.notificationUrl,
          success_url: `${input.backUrl}?pagamento=aprovado`,
          failure_url: `${input.backUrl}?pagamento=falhou`,
          pending_url: `${input.backUrl}?pagamento=pendente`,
          auto_return: "approved",
        },
        ...(input.maxInstallments
          ? { payment_method: { max_installments: input.maxInstallments } }
          : {}),
      },
    },
    requestOptions: {
      idempotencyKey: `${input.externalReference}-${randomUUID()}`,
    },
  });
  if (!response.id || !response.checkout_url) {
    throw new Error("Mercado Pago não devolveu o link de pagamento.");
  }
  return { id: response.id, checkoutUrl: response.checkout_url };
}

export async function createPreapproval(input: {
  reason: string;
  amountCents: number;
  payerEmail: string;
  startDate: Date;
  backUrl: string;
  externalReference: string;
}): Promise<{ id: string; initPoint: string }> {
  const preapproval = new PreApproval(mercadopagoClient());
  const response = await preapproval.create({
    body: {
      reason: input.reason,
      auto_recurring: {
        frequency: 1,
        frequency_type: "months",
        transaction_amount: input.amountCents / 100,
        currency_id: "BRL",
        start_date: input.startDate.toISOString(),
      },
      back_url: input.backUrl,
      payer_email: input.payerEmail,
      external_reference: input.externalReference,
      status: "pending",
    },
  });
  if (!response.id || !response.init_point) {
    throw new Error("Mercado Pago não devolveu o link de autorização.");
  }
  return { id: response.id, initPoint: response.init_point };
}

export async function cancelPreapproval(
  preapprovalId: string,
): Promise<void> {
  const preapproval = new PreApproval(mercadopagoClient());
  await preapproval.update({
    id: preapprovalId,
    body: { status: "cancelled" },
  });
}

export async function getOrder(orderId: string): Promise<{
  id: string;
  status: string;
  status_detail: string | undefined;
  total_amount: number;
  total_paid_amount: number;
  external_reference: string | null;
  last_updated_date: string | undefined;
}> {
  const order = new Order(mercadopagoClient());
  const response = await order.get({ id: orderId });
  return {
    id: String(response.id),
    status: String(response.status ?? ""),
    status_detail:
      typeof response.status_detail === "string"
        ? response.status_detail
        : undefined,
    total_amount: Number(response.total_amount ?? 0),
    total_paid_amount: Number(response.total_paid_amount ?? 0),
    external_reference:
      typeof response.external_reference === "string"
        ? response.external_reference
        : null,
    last_updated_date:
      typeof response.last_updated_date === "string"
        ? response.last_updated_date
        : undefined,
  };
}

export async function getPayment(paymentId: string): Promise<{
  id: string;
  status: string;
  transaction_amount: number;
  external_reference: string | null;
  date_created: string | undefined;
}> {
  const payment = new Payment(mercadopagoClient());
  const response = await payment.get({ id: paymentId });
  return {
    id: String(response.id),
    status: String(response.status ?? ""),
    transaction_amount: Number(response.transaction_amount ?? 0),
    external_reference:
      typeof response.external_reference === "string"
        ? response.external_reference
        : null,
    date_created:
      typeof response.date_created === "string"
        ? response.date_created
        : undefined,
  };
}

export async function getPreapproval(preapprovalId: string): Promise<{
  id: string;
  status: string;
  external_reference: string | null;
}> {
  const preapproval = new PreApproval(mercadopagoClient());
  const response = await preapproval.get({ id: preapprovalId });
  return {
    id: String(response.id),
    status: String(response.status ?? ""),
    external_reference:
      typeof response.external_reference === "string"
        ? response.external_reference
        : null,
  };
}
