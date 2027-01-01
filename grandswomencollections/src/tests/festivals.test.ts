import { describe, expect, it } from "vitest";
import { getActiveFestival } from "@/lib/festivals";

describe("getActiveFestival", () => {
  it("activates New Year decoration on Jan 1, 2027 and Dec 31, 2026", () => {
    const jan1 = getActiveFestival(new Date("2027-01-01T09:00:00Z"), "auto");
    expect(jan1?.id).toBe("new-year");
    expect(jan1?.greeting).toBe("Happy New Year 2027");

    const dec31 = getActiveFestival(new Date("2026-12-31T12:00:00Z"), "auto");
    expect(dec31?.id).toBe("new-year");
    expect(dec31?.greeting).toBe("Happy New Year 2027");
  });

  it("activates Pongal, Deepavali, Christmas, and turns off on regular days", () => {
    expect(getActiveFestival(new Date("2027-01-14T06:00:00Z"), "auto")?.id).toBe("pongal");
    expect(getActiveFestival(new Date("2027-10-29T06:00:00Z"), "auto")?.id).toBe("diwali");
    expect(getActiveFestival(new Date("2027-12-25T06:00:00Z"), "auto")?.id).toBe("christmas");
    expect(getActiveFestival(new Date("2027-06-15T06:00:00Z"), "auto")).toBeNull();
  });

  it("respects admin override modes", () => {
    expect(getActiveFestival(new Date("2027-01-01T09:00:00Z"), "none")).toBeNull();
    expect(getActiveFestival(new Date("2027-06-15T06:00:00Z"), "diwali")?.id).toBe("diwali");
  });
});
