import { formatCurrency } from "@/lib/utils";

export const DEFAULT_WHATSAPP_NUMBER = "919171005823";

export function getWhatsAppNumber(): string {
  const raw = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER ?? DEFAULT_WHATSAPP_NUMBER;
  const digits = raw.replace(/\D/g, "");
  return digits.length >= 10 ? digits : DEFAULT_WHATSAPP_NUMBER;
}

export interface WhatsAppOrderItem {
  title: string;
  slug?: string;
  quantity: number;
  size: string;
  color: string;
  unitPrice: number;
}

export interface WhatsAppCustomerDetails {
  name?: string;
  phone?: string;
  line1?: string;
  line2?: string;
  city?: string;
  state?: string;
  postalCode?: string;
}

export interface WhatsAppOrderInput {
  items: WhatsAppOrderItem[];
  subtotal: number;
  shipping: number;
  total: number;
  couponCode?: string;
  customer?: WhatsAppCustomerDetails;
  orderId?: string | null;
  siteOrigin?: string;
}

export function calculateShipping(subtotal: number): number {
  return subtotal >= 15000 ? 0 : 500;
}

export function buildWhatsAppOrderMessage(input: WhatsAppOrderInput): string {
  const lines: string[] = [
    "Hello Grand Women's Collections! I would like to place an order:",
    "",
  ];

  if (input.orderId) {
    lines.push(`*Order Ref:* ${input.orderId}`);
    lines.push("");
  }

  lines.push("*Items:*");
  input.items.forEach((item, index) => {
    const lineTotal = item.unitPrice * item.quantity;
    lines.push(
      `${index + 1}. ${item.title} (${item.color}, ${item.size}) × ${item.quantity} — ${formatCurrency(lineTotal)}`,
    );
    if (item.slug && input.siteOrigin) {
      lines.push(`   ${input.siteOrigin.replace(/\/$/, "")}/shop/${item.slug}`);
    }
  });

  lines.push("");
  lines.push(`*Subtotal:* ${formatCurrency(input.subtotal)}`);
  lines.push(
    `*Shipping:* ${input.shipping === 0 ? "Complimentary" : formatCurrency(input.shipping)}`,
  );
  if (input.couponCode?.trim()) {
    lines.push(`*Promo Code:* ${input.couponCode.trim().toUpperCase()} (please confirm discount)`);
  }
  lines.push(`*Estimated Total:* ${formatCurrency(input.total)}`);

  const customer = input.customer;
  if (customer && (customer.name?.trim() || customer.phone?.trim() || customer.line1?.trim())) {
    lines.push("");
    lines.push("*Delivery Details:*");
    if (customer.name?.trim()) lines.push(`Name: ${customer.name.trim()}`);
    if (customer.phone?.trim()) lines.push(`Phone: ${customer.phone.trim()}`);
    const addressParts = [
      customer.line1?.trim(),
      customer.line2?.trim(),
      [customer.city?.trim(), customer.state?.trim()].filter(Boolean).join(", "),
      customer.postalCode?.trim(),
    ].filter(Boolean);
    if (addressParts.length > 0) {
      lines.push(`Address: ${addressParts.join(", ")}`);
    }
  }

  lines.push("");
  lines.push("Please confirm availability and share payment details (UPI / COD).");
  return lines.join("\n");
}

export function buildWhatsAppOrderUrl(input: WhatsAppOrderInput): string {
  const number = getWhatsAppNumber();
  const message = buildWhatsAppOrderMessage(input);
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
}
