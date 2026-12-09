import { describe, expect, it } from "vitest";
import { barPercent, dailyPace, stockSegments } from "./dashboard-figures";

describe("dailyPace", () => {
  it("turns 7 and 30 day totals into a per-day average", () => {
    const [today, avg7, avg30] = dailyPace({ today: 10_000, last7: 70_000, last30: 300_000 });
    expect(today.value).toBe(10_000);
    expect(avg7.value).toBe(10_000);
    expect(avg30.value).toBe(10_000);
  });

  it("rounds to whole pesewas", () => {
    expect(dailyPace({ today: 0, last7: 100, last30: 100 })[1].value).toBe(14);
  });
});

describe("barPercent", () => {
  it("scales against the largest value", () => {
    expect(barPercent(50, 100)).toBe(50);
    expect(barPercent(100, 100)).toBe(100);
  });
  it("shows a sliver for small non-zero values and nothing for zero", () => {
    expect(barPercent(1, 1000)).toBe(3);
    expect(barPercent(0, 1000)).toBe(0);
  });
  it("copes with nothing to compare against", () => {
    expect(barPercent(5, 0)).toBe(0);
  });
});

describe("stockSegments", () => {
  it("splits live products and the parts add to the total", () => {
    const { total, segments } = stockSegments({ live: 16, low: 4, out: 2 });
    expect(total).toBe(16);
    expect(segments.map((s) => s.count)).toEqual([10, 4, 2]);
    expect(segments.reduce((sum, s) => sum + s.percent, 0)).toBeCloseTo(100);
  });
  it("never goes negative if the counts disagree", () => {
    const { segments } = stockSegments({ live: 3, low: 4, out: 2 });
    expect(segments[0].count).toBe(0);
  });
  it("is all zeros with no live products", () => {
    const { total, segments } = stockSegments({ live: 0, low: 0, out: 0 });
    expect(total).toBe(0);
    expect(segments.every((s) => s.percent === 0)).toBe(true);
  });
});
