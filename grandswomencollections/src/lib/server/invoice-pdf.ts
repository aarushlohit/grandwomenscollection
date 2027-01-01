import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { calculateGstBreakdown } from "@/lib/order-tracking";

export interface InvoiceOrderInput {
  id: string;
  invoiceNumber?: string;
  channel: string;
  status: string;
  paymentStatus: string;
  razorpayPaymentId?: string;
  amountPaise: number;
  subtotalPaise: number;
  shippingPaise: number;
  refundedAmountPaise?: number;
  couponCode?: string | null;
  customerEmail?: string;
  shippingAddress?: {
    name?: string;
    phone?: string;
    line1?: string;
    line2?: string;
    city?: string;
    state?: string;
    postalCode?: string;
  } | null;
  items: Array<{
    title: string;
    quantity: number;
    size: string;
    color: string;
    pricePaise: number;
    lineTotalPaise: number;
  }>;
  createdAt: string;
  paidAt?: string;
}

function safeAscii(value: string): string {
  // pdf-lib StandardFonts use WinAnsi encoding — sanitize unsupported glyphs (e.g. ₹, emojis).
  return value
    .replaceAll("₹", "INR ")
    .replaceAll("–", "-")
    .replaceAll("—", "-")
    .replaceAll("×", "x")
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, "");
}

function formatInr(amountInr: number): string {
  return `INR ${amountInr.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatIstDate(iso: string): string {
  try {
    return new Date(iso).toLocaleString("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  } catch {
    return iso.slice(0, 10);
  }
}

export async function generateInvoicePdf(order: InvoiceOrderInput): Promise<Uint8Array> {
  const gstin = process.env.STORE_GSTIN?.trim() || "";
  const gstRateRaw = Number(process.env.STORE_GST_RATE_PERCENT ?? (gstin ? 5 : 0));
  const gstRate = Number.isFinite(gstRateRaw) && gstRateRaw >= 0 && gstRateRaw <= 28 ? gstRateRaw : 0;
  const hsnCode = process.env.STORE_DEFAULT_HSN?.trim() || "5007";

  const totalInr = order.amountPaise / 100;
  const subtotalInr = order.subtotalPaise / 100;
  const shippingInr = order.shippingPaise / 100;
  const refundedInr = (order.refundedAmountPaise ?? 0) / 100;
  const gst = calculateGstBreakdown(totalInr, order.shippingAddress?.state, gstin, gstRate);

  const doc = await PDFDocument.create();
  const page = doc.addPage([595.28, 841.89]); // A4
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const serif = await doc.embedFont(StandardFonts.TimesRoman);

  const ink = rgb(0.11, 0.08, 0.06);
  const muted = rgb(0.42, 0.37, 0.32);
  const gold = rgb(0.62, 0.45, 0.19);
  const cream = rgb(0.97, 0.96, 0.93);
  const border = rgb(0.87, 0.83, 0.76);
  const green = rgb(0.08, 0.45, 0.28);
  const rose = rgb(0.68, 0.16, 0.22);

  // Header band
  page.drawRectangle({ x: 0, y: 730, width: 595.28, height: 112, color: ink });
  page.drawText("GRAND", { x: 44, y: 785, size: 30, font: serif, color: cream });
  page.drawText("WOMEN'S COLLECTIONS", { x: 45, y: 767, size: 8.5, font: bold, color: rgb(0.9, 0.76, 0.48) });
  page.drawText("Pondicherry, India  |  +91 91710 05823  |  amudhaarivazhagan65@gmail.com", {
    x: 45,
    y: 749,
    size: 8.2,
    font,
    color: rgb(0.84, 0.8, 0.73),
  });
  if (gstin) {
    page.drawText(safeAscii(`GSTIN: ${gstin}`), {
      x: 45,
      y: 737,
      size: 7.8,
      font: bold,
      color: rgb(0.9, 0.76, 0.48),
    });
  }

  const docTitle = gst.isGstInvoice ? "TAX INVOICE" : "ORDER RECEIPT";
  page.drawText(docTitle, {
    x: 551 - bold.widthOfTextAtSize(docTitle, 14),
    y: 790,
    size: 14,
    font: bold,
    color: rgb(0.9, 0.76, 0.48),
  });
  const invoiceNo = safeAscii(order.invoiceNumber || order.id);
  page.drawText(`No: ${invoiceNo}`, {
    x: 551 - font.widthOfTextAtSize(`No: ${invoiceNo}`, 9.5),
    y: 772,
    size: 9.5,
    font,
    color: cream,
  });
  const dateText = `Date: ${formatIstDate(order.paidAt || order.createdAt)}`;
  page.drawText(dateText, {
    x: 551 - font.widthOfTextAtSize(dateText, 9),
    y: 757,
    size: 9,
    font,
    color: rgb(0.84, 0.8, 0.73),
  });

  // Payment status pill
  const isRefunded = order.paymentStatus === "refunded" || order.paymentStatus === "partially_refunded";
  const isPaid = order.paymentStatus === "paid";
  const badgeText = safeAscii(
    order.paymentStatus === "refunded"
      ? "REFUNDED"
      : order.paymentStatus === "partially_refunded"
        ? "PARTIALLY REFUNDED"
        : isPaid
          ? "PAID"
          : "PENDING CONFIRMATION",
  );
  const badgeColor = isRefunded ? rose : isPaid ? green : gold;
  const badgeWidth = bold.widthOfTextAtSize(badgeText, 7.5) + 16;
  page.drawRectangle({
    x: 551 - badgeWidth,
    y: 737,
    width: badgeWidth,
    height: 15,
    color: badgeColor,
  });
  page.drawText(badgeText, {
    x: 551 - badgeWidth + 8,
    y: 741.5,
    size: 7.5,
    font: bold,
    color: rgb(1, 1, 1),
  });

  // Info boxes
  let y = 696;
  page.drawText("BILL TO / SHIP TO", { x: 44, y, size: 8, font: bold, color: gold });
  page.drawText("ORDER & PAYMENT DETAILS", { x: 325, y, size: 8, font: bold, color: gold });
  y -= 16;

  const addr = order.shippingAddress;
  const leftLines = [
    addr?.name || "Customer",
    addr?.line1 || "",
    addr?.line2 || "",
    [addr?.city, addr?.state, addr?.postalCode].filter(Boolean).join(", "),
    addr?.phone ? `Phone: ${addr.phone}` : "",
    order.customerEmail ? `Email: ${order.customerEmail}` : "",
  ].filter(Boolean);

  leftLines.forEach((line, idx) => {
    page.drawText(safeAscii(line).slice(0, 52), {
      x: 44,
      y: y - idx * 13,
      size: idx === 0 ? 10 : 9,
      font: idx === 0 ? bold : font,
      color: idx === 0 ? ink : muted,
    });
  });

  const rightLines = [
    `Order ID: ${order.id}`,
    `Channel: ${order.channel === "razorpay" ? "Online (Razorpay)" : "WhatsApp Boutique Order"}`,
    order.razorpayPaymentId ? `Payment Ref: ${order.razorpayPaymentId}` : "",
    order.couponCode ? `Promo Code: ${order.couponCode}` : "",
    `Status: ${order.status.replaceAll("_", " ").toUpperCase()}`,
  ].filter(Boolean);

  rightLines.forEach((line, idx) => {
    page.drawText(safeAscii(line).slice(0, 48), {
      x: 325,
      y: y - idx * 13,
      size: 9,
      font,
      color: muted,
    });
  });

  // Items Table
  y = Math.min(y - leftLines.length * 13, y - rightLines.length * 13) - 24;
  page.drawRectangle({ x: 44, y: y - 4, width: 507, height: 22, color: cream });
  page.drawLine({ start: { x: 44, y: y - 4 }, end: { x: 551, y: y - 4 }, thickness: 0.8, color: border });

  page.drawText("ITEM", { x: 52, y: y + 4, size: 8, font: bold, color: ink });
  if (gst.isGstInvoice) {
    page.drawText("HSN", { x: 280, y: y + 4, size: 8, font: bold, color: ink });
  }
  page.drawText("QTY", { x: 335, y: y + 4, size: 8, font: bold, color: ink });
  page.drawText("RATE", { x: 385, y: y + 4, size: 8, font: bold, color: ink });
  page.drawText("AMOUNT", { x: 543 - bold.widthOfTextAtSize("AMOUNT", 8), y: y + 4, size: 8, font: bold, color: ink });

  const drawFooter = (targetPage: typeof page) => {
    targetPage.drawLine({ start: { x: 44, y: 76 }, end: { x: 551, y: 76 }, thickness: 0.6, color: border });
    targetPage.drawText(
      "This is a computer-generated receipt/invoice from Grand Women's Collections. No physical signature is required.",
      { x: 44, y: 58, size: 7.8, font, color: muted },
    );
    targetPage.drawText(
      "Thank you for choosing handpicked heritage craftsmanship. For tracking or support: gwcdesigns.in/track",
      { x: 44, y: 45, size: 7.8, font, color: gold },
    );
  };

  let currentPage = page;
  const drawTableHeader = (targetPage: typeof page, headerY: number) => {
    targetPage.drawRectangle({ x: 44, y: headerY - 4, width: 507, height: 22, color: cream });
    targetPage.drawLine({ start: { x: 44, y: headerY - 4 }, end: { x: 551, y: headerY - 4 }, thickness: 0.8, color: border });
    targetPage.drawText("ITEM", { x: 52, y: headerY + 4, size: 8, font: bold, color: ink });
    if (gst.isGstInvoice) {
      targetPage.drawText("HSN", { x: 280, y: headerY + 4, size: 8, font: bold, color: ink });
    }
    targetPage.drawText("QTY", { x: 335, y: headerY + 4, size: 8, font: bold, color: ink });
    targetPage.drawText("RATE", { x: 385, y: headerY + 4, size: 8, font: bold, color: ink });
    targetPage.drawText("AMOUNT", { x: 543 - bold.widthOfTextAtSize("AMOUNT", 8), y: headerY + 4, size: 8, font: bold, color: ink });
  };

  y -= 24;
  for (const item of order.items) {
    if (y < 140) {
      drawFooter(currentPage);
      currentPage = doc.addPage([595.28, 841.89]);
      currentPage.drawText(safeAscii(`${docTitle} (cont.)  |  ${invoiceNo}`), {
        x: 44,
        y: 800,
        size: 10,
        font: bold,
        color: muted,
      });
      drawTableHeader(currentPage, 766);
      y = 742;
    }

    const title = safeAscii(item.title).slice(0, 40);
    const meta = safeAscii(`${item.color} | ${item.size}`).slice(0, 38);
    const rate = formatInr(item.pricePaise / 100);
    const lineTotal = formatInr((item.lineTotalPaise || item.pricePaise * item.quantity) / 100);

    currentPage.drawText(title, { x: 52, y, size: 9.2, font: bold, color: ink });
    currentPage.drawText(meta, { x: 52, y: y - 11, size: 7.8, font, color: muted });
    if (gst.isGstInvoice) {
      currentPage.drawText(safeAscii(hsnCode), { x: 280, y: y - 3, size: 8.5, font, color: muted });
    }
    currentPage.drawText(String(item.quantity), { x: 340, y: y - 3, size: 9, font, color: ink });
    currentPage.drawText(rate, { x: 385, y: y - 3, size: 8.5, font, color: muted });
    currentPage.drawText(lineTotal, {
      x: 543 - bold.widthOfTextAtSize(lineTotal, 8.8),
      y: y - 3,
      size: 8.8,
      font: bold,
      color: ink,
    });
    y -= 28;
    currentPage.drawLine({ start: { x: 44, y: y + 8 }, end: { x: 551, y: y + 8 }, thickness: 0.4, color: border });
  }

  // Move totals onto a fresh page if space is tight above the footer.
  if (y < 210) {
    drawFooter(currentPage);
    currentPage = doc.addPage([595.28, 841.89]);
    currentPage.drawText(safeAscii(`${docTitle} Summary  |  ${invoiceNo}`), {
      x: 44,
      y: 800,
      size: 10,
      font: bold,
      color: muted,
    });
    y = 760;
  }

  // Totals block
  y -= 10;
  const drawTotalRow = (label: string, val: string, isBold = false, color = ink) => {
    const usedFont = isBold ? bold : font;
    const size = isBold ? 10.5 : 9;
    currentPage.drawText(label, { x: 340, y, size, font: usedFont, color: isBold ? color : muted });
    currentPage.drawText(val, { x: 543 - usedFont.widthOfTextAtSize(val, size), y, size, font: usedFont, color });
    y -= isBold ? 18 : 14;
  };

  drawTotalRow("Subtotal", formatInr(subtotalInr));
  drawTotalRow("Shipping", shippingInr === 0 ? "Complimentary" : formatInr(shippingInr));
  if (gst.isGstInvoice) {
    drawTotalRow(`Taxable Value (incl. ${gst.ratePercent}% GST)`, formatInr(gst.taxableAmountInr));
    if (gst.isIntraState) {
      drawTotalRow(`CGST (${gst.ratePercent / 2}%)`, formatInr(gst.cgstInr));
      drawTotalRow(`SGST (${gst.ratePercent / 2}%)`, formatInr(gst.sgstInr));
    } else {
      drawTotalRow(`IGST (${gst.ratePercent}%)`, formatInr(gst.igstInr));
    }
  }

  currentPage.drawLine({ start: { x: 336, y: y + 8 }, end: { x: 551, y: y + 8 }, thickness: 0.9, color: gold });
  drawTotalRow("Grand Total", formatInr(totalInr), true, ink);

  if (refundedInr > 0) {
    drawTotalRow("Refunded Amount", `- ${formatInr(refundedInr)}`, true, rose);
    drawTotalRow("Net Paid", formatInr(Math.max(0, totalInr - refundedInr)), true, ink);
  }

  drawFooter(currentPage);

  return doc.save();
}
