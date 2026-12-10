import { createHmac, timingSafeEqual } from "node:crypto";
import MercadoPagoConfig, {
  Payment,
  PreApproval,
  Preference,
} from "mercadopago";

export type WebhookNotificationType =
  | "payment"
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
  const manifest = `id:${dataId};request-id:${requestIdHeader};ts:${ts};`;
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
  } else if (
    typeRaw === "subscription_preapproval" ||
    typeRaw === "subscription"
  ) {
    type = "subscription_preapproval";
  }
  return { type, dataId, bodyType };
}

export async function createCheckoutPreference(input: {
  title: string;
  amountCents: number;
  externalReference: string;
  payerEmail: string | null;
  backUrl: string;
  notificationUrl: string;
}): Promise<{ id: string; initPoint: string }> {
  const preference = new Preference(mercadopagoClient());
  const unitPrice = input.amountCents / 100;
  const response = await preference.create({
    body: {
      items: [
        {
          id: input.externalReference,
          title: input.title,
          quantity: 1,
          unit_price: unitPrice,
          currency_id: "BRL",
        },
      ],
      payer: input.payerEmail ? { email: input.payerEmail } : undefined,
      back_urls: {
        success: `${input.backUrl}?pagamento=aprovado`,
        failure: `${input.backUrl}?pagamento=falhou`,
        pending: `${input.backUrl}?pagamento=pendente`,
      },
      auto_return: "approved",
      notification_url: input.notificationUrl,
      external_reference: input.externalReference,
    },
  });
  if (!response.id || !response.init_point) {
    throw new Error("Mercado Pago não devolveu o link de pagamento.");
  }
  return { id: response.id, initPoint: response.init_point };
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
