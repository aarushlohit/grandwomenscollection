import { describe, expect, it } from "vitest";
import { mergeCartItems } from "@/lib/server/cart-store";
import { safeNextPath } from "@/lib/safe-redirect";

describe("mergeCartItems", () => {
  it("preserves previous items, sums matching variants, and appends distinct items", () => {
    const previous = [
      { productId: "prd-1", quantity: 1, size: "Free Size" as const, color: "Gold" as const },
      { productId: "prd-2", quantity: 2, size: "M" as const, color: "Ivory" as const },
    ];
    const incoming = [
      { productId: "prd-1", quantity: 2, size: "Free Size" as const, color: "Gold" as const },
      { productId: "prd-1", quantity: 1, size: "Free Size" as const, color: "Rose" as const },
      { productId: "prd-3", quantity: 1, size: "L" as const, color: "Emerald" as const },
    ];

    const result = mergeCartItems(previous, incoming);
    expect(result.previousCount).toBe(2);
    expect(result.appendedCount).toBe(3);
    expect(result.items).toEqual([
      { productId: "prd-1", quantity: 3, size: "Free Size", color: "Gold" },
      { productId: "prd-2", quantity: 2, size: "M", color: "Ivory" },
      { productId: "prd-1", quantity: 1, size: "Free Size", color: "Rose" },
      { productId: "prd-3", quantity: 1, size: "L", color: "Emerald" },
    ]);
  });

  it("clamps summed quantity to 20", () => {
    const result = mergeCartItems(
      [{ productId: "prd-1", quantity: 15, size: "Free Size", color: "Gold" }],
      [{ productId: "prd-1", quantity: 10, size: "Free Size", color: "Gold" }],
    );
    expect(result.items[0]?.quantity).toBe(20);
  });
});

describe("safeNextPath", () => {
  it("allows internal storefront routes and preserves query strings", () => {
    expect(safeNextPath("/checkout")).toBe("/checkout");
    expect(safeNextPath("/checkout?coupon=FESTIVE10")).toBe("/checkout?coupon=FESTIVE10");
    expect(safeNextPath("/orders")).toBe("/orders");
    expect(safeNextPath("/")).toBe("/");
  });

  it("blocks open-redirect and non-allowlisted targets", () => {
    expect(safeNextPath("https://evil.example/checkout")).toBe("/profile");
    expect(safeNextPath("//evil.example")).toBe("/profile");
    expect(safeNextPath("/\\evil.example")).toBe("/profile");
    expect(safeNextPath("javascript:alert(1)")).toBe("/profile");
    expect(safeNextPath("/admin")).toBe("/profile");
  });
});
