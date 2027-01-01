import { afterEach, describe, expect, it } from "vitest";
import {
  isSafeHref,
  isSafeImageUrl,
  isSafeOriginHeader,
  isSameOrigin,
  isValidResourceId,
  serializeJsonLd,
} from "@/lib/server/security";
import { extractCloudinaryPublicId } from "@/lib/server/cloudinary";

describe("security helpers", () => {
  const origCloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const origFolder = process.env.CLOUDINARY_UPLOAD_FOLDER;

  afterEach(() => {
    if (origCloudName === undefined) delete process.env.CLOUDINARY_CLOUD_NAME;
    else process.env.CLOUDINARY_CLOUD_NAME = origCloudName;
    if (origFolder === undefined) delete process.env.CLOUDINARY_UPLOAD_FOLDER;
    else process.env.CLOUDINARY_UPLOAD_FOLDER = origFolder;
  });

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

  it("validates Origin protocol and host against forwarded Host header", () => {
    expect(
      isSafeOriginHeader("https://grandwomenscollection.vercel.app", "grandwomenscollection.vercel.app, proxy", true),
    ).toBe(true);
    expect(
      isSafeOriginHeader("http://gwcdesigns.in", "gwcdesigns.in", true),
    ).toBe(false);
    expect(
      isSafeOriginHeader("https://evil.example", "grandwomenscollection.vercel.app", true),
    ).toBe(false);
    expect(isSafeOriginHeader("not-a-url", "grandwomenscollection.vercel.app", true)).toBe(false);
    expect(isSafeOriginHeader(null, "grandwomenscollection.vercel.app", true)).toBe(false);

    expect(
      isSameOrigin(new Request("https://gwcdesigns.in/api/cart", { method: "POST", headers: { "sec-fetch-site": "same-site" } })),
    ).toBe(false);
    expect(
      isSameOrigin(new Request("https://gwcdesigns.in/api/cart", { method: "POST", headers: { "sec-fetch-site": "cross-site" } })),
    ).toBe(false);
    expect(
      isSameOrigin(new Request("https://gwcdesigns.in/api/cart", { method: "POST", headers: { "sec-fetch-site": "same-origin" } })),
    ).toBe(true);
  });

  it("restricts Cloudinary deletion public IDs to the managed upload folder", () => {
    process.env.CLOUDINARY_CLOUD_NAME = "bjn7ygnn";
    process.env.CLOUDINARY_UPLOAD_FOLDER = "grand-womens/products";
    expect(
      extractCloudinaryPublicId("https://res.cloudinary.com/bjn7ygnn/image/upload/v123/grand-womens/products/saree1.jpg"),
    ).toBe("grand-womens/products/saree1");
    expect(
      extractCloudinaryPublicId("https://res.cloudinary.com/bjn7ygnn/image/upload/v123/other-folder/logo.png"),
    ).toBeNull();
    expect(
      extractCloudinaryPublicId("https://res.cloudinary.com/bjn7ygnn/image/upload/v123/grand-womens/products/%2e%2e/secret.png"),
    ).toBeNull();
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
