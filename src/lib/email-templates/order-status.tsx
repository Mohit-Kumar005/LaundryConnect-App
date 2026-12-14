import React from "react";
import {
  Body,
  Container,
  Head,
  Heading,
  Hr,
  Html,
  Preview,
  Section,
  Text,
} from "@react-email/components";
import type { TemplateEntry } from "./registry";

export interface OrderEmailData {
  event?: string;
  customerName?: string;
  orderNumber?: string;
  shopName?: string;
  statusLabel?: string;
  total?: string;
  paymentLabel?: string;
  pickupDate?: string;
  deliveryDate?: string;
  items?: { name: string; quantity: number; lineTotal: string }[];
  cancellationReason?: string;
  receipt?: boolean;
}

const EVENT_COPY: Record<string, { subject: string; heading: string; body: string }> = {
  order_placed: {
    subject: "We received your order",
    heading: "Order confirmed",
    body: "Your laundry order has been placed and is waiting for the shop to accept it.",
  },
  order_accepted: {
    subject: "Your order was accepted",
    heading: "Order accepted",
    body: "The shop has accepted your order and will pick up your laundry as scheduled.",
  },
  order_rejected: {
    subject: "Your order could not be accepted",
    heading: "Order rejected",
    body: "Unfortunately the shop could not accept your order. Any online payment has been refunded in full.",
  },
  picked_up: {
    subject: "Your laundry was picked up",
    heading: "Pickup completed",
    body: "Your laundry has been collected and is on its way to the shop.",
  },
  ready: {
    subject: "Your order is ready",
    heading: "Order ready",
    body: "Your laundry is freshly cleaned and ready. It will be out for delivery soon.",
  },
  out_for_delivery: {
    subject: "Your order is out for delivery",
    heading: "Out for delivery",
    body: "Your laundry is on its way to you.",
  },
  delivered: {
    subject: "Your order was delivered",
    heading: "Delivered — thank you!",
    body: "Your laundry has been delivered. Your receipt is below.",
  },
  cancelled: {
    subject: "Your order was cancelled",
    heading: "Order cancelled",
    body: "Your order has been cancelled. Any online payment has been refunded in full.",
  },
  payment_confirmed: {
    subject: "Payment received",
    heading: "Payment confirmed",
    body: "We have received your online payment for this order.",
  },
};

const OrderStatusEmail = (props: OrderEmailData) => {
  const copy = EVENT_COPY[props.event ?? ""] ?? EVENT_COPY["order_placed"]!;
  const isReceipt = props.event === "delivered";
  return (
    <Html lang="en" dir="ltr">
      <Head />
      <Preview>
        {copy.subject}
        {props.orderNumber ? ` — ${props.orderNumber}` : ""}
      </Preview>
      <Body style={main}>
        <Container style={container}>
          <Text style={brand}>LaundryConnect</Text>
          <Heading style={h1}>{copy.heading}</Heading>
          <Text style={text}>Hi {props.customerName || "there"},</Text>
          <Text style={text}>{copy.body}</Text>
          <Section style={box}>
            <Text style={row}>
              <strong>Order:</strong> {props.orderNumber ?? "—"}
            </Text>
            {props.shopName ? (
              <Text style={row}>
                <strong>Shop:</strong> {props.shopName}
              </Text>
            ) : null}
            {props.pickupDate ? (
              <Text style={row}>
                <strong>Pickup:</strong> {props.pickupDate}
              </Text>
            ) : null}
            {props.deliveryDate ? (
              <Text style={row}>
                <strong>Delivery:</strong> {props.deliveryDate}
              </Text>
            ) : null}
            {props.paymentLabel ? (
              <Text style={row}>
                <strong>Payment:</strong> {props.paymentLabel}
              </Text>
            ) : null}
            {props.cancellationReason ? (
              <Text style={row}>
                <strong>Reason:</strong> {props.cancellationReason}
              </Text>
            ) : null}
          </Section>
          {isReceipt && props.items && props.items.length > 0 ? (
            <Section>
              <Hr style={hr} />
              <Heading as="h2" style={h2}>
                Receipt
              </Heading>
              {props.items.map((item, i) => (
                <Text style={row} key={i}>
                  {item.quantity} × {item.name} — {item.lineTotal}
                </Text>
              ))}
              <Hr style={hr} />
              <Text style={total}>
                <strong>Total: {props.total ?? ""}</strong>
              </Text>
            </Section>
          ) : props.total ? (
            <Text style={total}>
              <strong>Total: {props.total}</strong>
            </Text>
          ) : null}
          <Text style={footer}>
            You received this email because of activity on your LaundryConnect order.
          </Text>
        </Container>
      </Body>
    </Html>
  );
};

export const template = {
  component: OrderStatusEmail as unknown as TemplateEntry["component"],
  subject: (data: Record<string, unknown>) => {
    const d = data as OrderEmailData;
    const copy = EVENT_COPY[d.event ?? ""] ?? EVENT_COPY["order_placed"]!;
    return `${copy.subject}${d.orderNumber ? ` — ${d.orderNumber}` : ""}`;
  },
  displayName: "Order status update",
  previewData: {
    event: "delivered",
    customerName: "Asha",
    orderNumber: "LC-2026-0001",
    shopName: "FreshFold Laundry",
    total: "₹349.00",
    paymentLabel: "Paid online",
    items: [{ name: "Shirt — Wash & Iron", quantity: 3, lineTotal: "₹120.00" }],
    receipt: true,
  } satisfies OrderEmailData,
} satisfies TemplateEntry;

const main = { backgroundColor: "#ffffff", fontFamily: "Arial, sans-serif" };
const container = { padding: "24px 25px", maxWidth: "560px" };
const brand = { color: "#0e7490", fontWeight: "bold" as const, fontSize: "14px", margin: "0 0 16px" };
const h1 = { color: "#111827", fontSize: "22px", margin: "0 0 12px" };
const h2 = { color: "#111827", fontSize: "16px", margin: "0 0 8px" };
const text = { color: "#374151", fontSize: "14px", lineHeight: "22px" };
const box = {
  backgroundColor: "#f0fdfa",
  borderRadius: "8px",
  padding: "12px 16px",
  margin: "16px 0",
};
const row = { color: "#374151", fontSize: "14px", margin: "4px 0" };
const total = { color: "#111827", fontSize: "15px", margin: "12px 0" };
const hr = { borderColor: "#e5e7eb", margin: "16px 0" };
const footer = { color: "#9ca3af", fontSize: "12px", marginTop: "24px" };
