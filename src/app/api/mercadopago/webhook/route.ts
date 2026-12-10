import { NextRequest, NextResponse } from "next/server";
import { applyMpOrder, applyMpPayment, applyMpPreapproval } from "@/lib/billing";
import {
  getMercadoPagoWebhookSecret,
  getOrder,
  getPayment,
  getPreapproval,
  parseWebhookNotification,
  verifyWebhookSignature,
} from "@/lib/mercadopago";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  let body: unknown = null;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "corpo inválido" }, { status: 400 });
  }
  const searchParams = request.nextUrl.searchParams;
  const notification = parseWebhookNotification(searchParams, body);
  if (!notification.dataId) {
    return NextResponse.json({ error: "sem id" }, { status: 400 });
  }
  let secret: string;
  try {
    secret = getMercadoPagoWebhookSecret();
  } catch {
    console.error("MERCADO_PAGO_WEBHOOK_SECRET não configurado.");
    return NextResponse.json(
      { error: "webhook não configurado" },
      { status: 500 },
    );
  }
  const valid = verifyWebhookSignature({
    signatureHeader: request.headers.get("x-signature"),
    requestIdHeader: request.headers.get("x-request-id"),
    dataId: notification.dataId,
    secret,
  });
  if (!valid) {
    return NextResponse.json({ error: "assinatura inválida" }, { status: 401 });
  }
  try {
    if (notification.type === "order") {
      const order = await getOrder(notification.dataId);
      await applyMpOrder(order);
      return NextResponse.json({ received: true });
    }
    if (notification.type === "payment") {
      const payment = await getPayment(notification.dataId);
      await applyMpPayment(payment);
      return NextResponse.json({ received: true });
    }
    if (notification.type === "subscription_preapproval") {
      const preapproval = await getPreapproval(notification.dataId);
      await applyMpPreapproval(preapproval);
      return NextResponse.json({ received: true });
    }
    return NextResponse.json({ received: true });
  } catch (error) {
    console.error("Falha ao processar webhook do Mercado Pago:", error);
    return NextResponse.json({ received: true });
  }
}
