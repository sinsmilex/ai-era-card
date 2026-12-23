import { describe, expect, it } from "vitest";
import { standingFrom } from "./standing";

describe("standingFrom", () => {
  it("awards nothing until there are enough people to compare", () => {
    expect(standingFrom(99, 0).label).toBeNull();
  });

  it("marks the top 1% and top 10% by distinct owners", () => {
    expect(standingFrom(100, 0).label).toBe("TOP 1%");
    expect(standingFrom(100, 1).label).toBe("TOP 10%");
    expect(standingFrom(100, 10).label).toBeNull();
    expect(standingFrom(10_000, 99).prestige).toBe(2);
    expect(standingFrom(10_000, 100).prestige).toBe(1);
  });
});
