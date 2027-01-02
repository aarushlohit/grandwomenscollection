import crypto from "node:crypto";
import { PDFDocument } from "pdf-lib";
import { describe, expect, it, afterEach } from "vitest";
import {
  calculateGstBreakdown,
  formatInvoiceNumberFromSeq,
  getTrackingStepIndex,
  isSafeTrackingUrl,
} from "@/lib/order-tracking";
import { optimizeImageUrl } from "@/lib/image-transform";
import {
  RazorpayApiError,
  createRazorpayOrder,
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature,
} from "@/lib/server/razorpay";
import { generateInvoicePdf } from "@/lib/server/invoice-pdf";

describe("orders, invoicing, tracking, and razorpay helpers", () => {
  const originalKeySecret = process.env.RAZORPAY_KEY_SECRET;
  const originalWebhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;

  afterEach(() => {
    if (originalKeySecret === undefined) delete process.env.RAZORPAY_KEY_SECRET;
    else process.env.RAZORPAY_KEY_SECRET = originalKeySecret;
    if (originalWebhookSecret === undefined) delete process.env.RAZORPAY_WEBHOOK_SECRET;
    else process.env.RAZORPAY_WEBHOOK_SECRET = originalWebhookSecret;
  });

  it("formats Indian financial-year sequential invoice numbers in IST", () => {
    // Jan 2027 is FY 2026-27
    expect(formatInvoiceNumberFromSeq(1, new Date("2027-01-02T00:00:00Z"))).toBe("GWC/2026-27/0001");
    // May 2027 is FY 2027-28
    expect(formatInvoiceNumberFromSeq(42, new Date("2027-05-10T00:00:00Z"))).toBe("GWC/2027-28/0042");
  });

  it("splits GST properly into CGST/SGST for Pondicherry and IGST outside", () => {
    const intra = calculateGstBreakdown(1050, "Puducherry", "34ABCDE1234F1Z5", 5);
    expect(intra.isGstInvoice).toBe(true);
    expect(intra.isIntraState).toBe(true);
    expect(intra.taxableAmountInr).toBe(1000);
    expect(intra.cgstInr).toBe(25);
    expect(intra.sgstInr).toBe(25);
    expect(intra.igstInr).toBe(0);

    const inter = calculateGstBreakdown(1050, "Tamil Nadu", "34ABCDE1234F1Z5", 5);
    expect(inter.isIntraState).toBe(false);
    expect(inter.igstInr).toBe(50);

    const nonGst = calculateGstBreakdown(1050, "Tamil Nadu", "", 5);
    expect(nonGst.isGstInvoice).toBe(false);
    expect(nonGst.totalTaxInr).toBe(0);
  });

  it("validates tracking URLs strictly to https://", () => {
    expect(isSafeTrackingUrl("")).toBe(true);
    expect(isSafeTrackingUrl("https://www.dtdc.in/trace.asp")).toBe(true);
    expect(isSafeTrackingUrl("http://insecure.example/track")).toBe(false);
    expect(isSafeTrackingUrl("javascript:alert(1)")).toBe(false);
  });

  it("maps order tracking stepper positions accurately", () => {
    expect(getTrackingStepIndex("whatsapp_pending")).toBe(0);
    expect(getTrackingStepIndex("confirmed")).toBe(1);
    expect(getTrackingStepIndex("packed")).toBe(2);
    expect(getTrackingStepIndex("shipped")).toBe(3);
    expect(getTrackingStepIndex("delivered")).toBe(4);
    expect(getTrackingStepIndex("refunded")).toBe(-1);
  });

  it("verifies Razorpay payment and webhook HMAC signatures safely", () => {
    process.env.RAZORPAY_KEY_SECRET = "test_rzp_secret_123";
    process.env.RAZORPAY_WEBHOOK_SECRET = "test_wh_secret_456";

    const goodSig = crypto
      .createHmac("sha256", "test_rzp_secret_123")
      .update("order_ABC|pay_XYZ")
      .digest("hex");
    expect(
      verifyRazorpayPaymentSignature({
        razorpayOrderId: "order_ABC",
        razorpayPaymentId: "pay_XYZ",
        razorpaySignature: goodSig,
      }),
    ).toBe(true);
    expect(
      verifyRazorpayPaymentSignature({
        razorpayOrderId: "order_ABC",
        razorpayPaymentId: "pay_TAMPERED",
        razorpaySignature: goodSig,
      }),
    ).toBe(false);

    const rawBody = '{"event":"payment.captured"}';
    const goodWh = crypto.createHmac("sha256", "test_wh_secret_456").update(rawBody).digest("hex");
    expect(verifyRazorpayWebhookSignature(rawBody, goodWh)).toBe(true);
    expect(verifyRazorpayWebhookSignature(rawBody, "deadbeef")).toBe(false);
  });

  it("rejects Razorpay order creation below 100 paise", async () => {
    await expect(
      createRazorpayOrder({ amountPaise: 99, currency: "INR", receipt: "rcpt_min_check" }),
    ).rejects.toMatchObject({ status: 400, name: RazorpayApiError.name });
  });

  it("optimizes Cloudinary delivery URLs without double-transforming", () => {
    const raw = "https://res.cloudinary.com/demo/image/upload/v123/saree.jpg";
    expect(optimizeImageUrl(raw, 800)).toBe(
      "https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,w_800,c_limit/v123/saree.jpg",
    );
    expect(optimizeImageUrl(optimizeImageUrl(raw, 800), 800)).toBe(optimizeImageUrl(raw, 800));
    expect(optimizeImageUrl("/images/local.png", 800)).toBe("/images/local.png");
  });

  it("generates a valid PDF invoice buffer cleanly with pdf-lib", async () => {
    const pdf = await generateInvoicePdf({
      id: "ord_test_1",
      invoiceNumber: "GWC/2026-27/0001",
      channel: "razorpay",
      status: "confirmed",
      paymentStatus: "paid",
      razorpayPaymentId: "pay_123",
      amountPaise: 1200000,
      subtotalPaise: 1200000,
      shippingPaise: 0,
      refundedAmountPaise: 0,
      customerEmail: "buyer@example.com",
      shippingAddress: {
        name: "Ananya Rao",
        phone: "+91 9876543210",
        line1: "12 MG Road",
        city: "Pondicherry",
        state: "Puducherry",
        postalCode: "605001",
      },
      items: [
        {
          title: "Kanchipuram Silk Saree — ₹12,000",
          quantity: 1,
          size: "Free Size",
          color: "Gold",
          pricePaise: 1200000,
          lineTotalPaise: 1200000,
        },
      ],
      createdAt: "2027-01-02T00:00:00Z",
    });
    expect(pdf.byteLength).toBeGreaterThan(800);
    expect(Buffer.from(pdf.slice(0, 5)).toString("ascii")).toBe("%PDF-");
  });

  it("paginates invoice PDFs cleanly across multiple pages for 25 items", async () => {
    const items = Array.from({ length: 25 }, (_, i) => ({
      title: `Handloom Silk Saree #${i + 1}`,
      quantity: 1,
      size: "Free Size",
      color: i % 2 === 0 ? "Gold" : "Maroon",
      pricePaise: 500000,
      lineTotalPaise: 500000,
    }));
    const pdf = await generateInvoicePdf({
      id: "ord_multipage",
      invoiceNumber: "GWC/2026-27/0099",
      channel: "razorpay",
      status: "confirmed",
      paymentStatus: "paid",
      razorpayPaymentId: "pay_multi",
      amountPaise: 25 * 500000,
      subtotalPaise: 25 * 500000,
      shippingPaise: 0,
      refundedAmountPaise: 0,
      customerEmail: "multi@example.com",
      shippingAddress: {
        name: "Meenakshi Sundaram",
        phone: "+91 9876543210",
        line1: "45 Mission Street",
        city: "Pondicherry",
        state: "Puducherry",
        postalCode: "605001",
      },
      items,
      createdAt: "2027-01-02T00:00:00Z",
    });
    const doc = await PDFDocument.load(pdf);
    expect(doc.getPageCount()).toBeGreaterThanOrEqual(2);
    expect(pdf.byteLength).toBeGreaterThan(1500);
  });
});
