import { describe, expect, it } from "vitest";
import {
  isSafeHref,
  isSafeImageUrl,
  isSafeOriginHeader,
  isValidResourceId,
  serializeJsonLd,
} from "@/lib/server/security";

describe("security helpers", () => {
  it("allows only trusted image hosts and local /images/ paths", () => {
    expect(isSafeImageUrl("")).toBe(true);
    expect(isSafeImageUrl("/images/hero.png")).toBe(true);
    expect(
      isSafeImageUrl("https://res.cloudinary.com/bjn7ygnn/image/upload/v1/grand-womens/a.jpg"),
    ).toBe(true);
    expect(isSafeImageUrl("https://images.unsplash.com/photo-123")).toBe(true);

    expect(isSafeImageUrl("https://evil.example/tracker.png")).toBe(false);
    expect(isSafeImageUrl("http://res.cloudinary.com/a.jpg")).toBe(false);
    expect(isSafeImageUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeImageUrl("//evil.example/a.jpg")).toBe(false);
    expect(isSafeImageUrl("/images/../secret")).toBe(false);
  });

  it("validates Origin against normalized forwarded Host header", () => {
    expect(
      isSafeOriginHeader("https://grandwomenscollection.vercel.app", "grandwomenscollection.vercel.app, proxy"),
    ).toBe(true);
    expect(
      isSafeOriginHeader("https://evil.example", "grandwomenscollection.vercel.app"),
    ).toBe(false);
    expect(isSafeOriginHeader("not-a-url", "grandwomenscollection.vercel.app")).toBe(false);
    expect(isSafeOriginHeader(null, "grandwomenscollection.vercel.app")).toBe(false);
  });

  it("validates resource IDs, internal hrefs, and JSON-LD escaping", () => {
    expect(isValidResourceId("prd-e6f6196b")).toBe(true);
    expect(isValidResourceId("cat_123")).toBe(true);
    expect(isValidResourceId("../users")).toBe(false);
    expect(isValidResourceId("a/b")).toBe(false);

    expect(isSafeHref("/shop")).toBe(true);
    expect(isSafeHref("#craft")).toBe(true);
    expect(isSafeHref("//evil.example")).toBe(false);
    expect(isSafeHref("javascript:alert(1)")).toBe(false);

    expect(serializeJsonLd({ title: "</script><script>alert(1)</script>" })).not.toContain("</script>");
  });
});
