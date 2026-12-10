import { describe, expect, it } from "vitest";
import { activityText, barPercent, changeLabel, dailyPace, percentChange, stockSegments, trendPaths } from "./dashboard-figures";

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

describe("percentChange", () => {
  it("rounds to whole percents and gives the direction", () => {
    expect(percentChange(112, 100)).toEqual({ kind: "up", percent: 12 });
    expect(percentChange(50, 100)).toEqual({ kind: "down", percent: 50 });
    expect(percentChange(100, 100)).toEqual({ kind: "flat" });
    expect(percentChange(1004, 1000)).toEqual({ kind: "flat" });
  });

  it("does not invent a figure when there is nothing earlier", () => {
    expect(percentChange(500, 0)).toEqual({ kind: "none" });
    expect(percentChange(0, 0)).toEqual({ kind: "none" });
  });

  it("has words for each case", () => {
    expect(changeLabel({ kind: "up", percent: 12 }, "last week")).toBe("Up 12% on last week");
    expect(changeLabel({ kind: "down", percent: 3 }, "last week")).toBe("Down 3% on last week");
    expect(changeLabel({ kind: "flat" }, "last week")).toBe("Same as last week");
    expect(changeLabel({ kind: "none" }, "last week")).toMatch(/No earlier/);
  });
});

describe("trendPaths", () => {
  it("puts the biggest day at the top and zero on the baseline", () => {
    const { line, max } = trendPaths([0, 100, 50], 200, 100, 0);
    expect(max).toBe(100);
    expect(line).toBe("M0 100 L100 0 L200 50");
  });

  it("keeps an all-zero series flat on the baseline and closes the area", () => {
    const { line, area } = trendPaths([0, 0, 0], 100, 50, 0);
    expect(line).toBe("M0 50 L50 50 L100 50");
    expect(area.endsWith("Z")).toBe(true);
  });

  it("copes with no data and with one day", () => {
    expect(trendPaths([], 100, 50).area).toBe("");
    expect(trendPaths([5], 100, 50, 0).line).toBe("M50 0");
  });
});

describe("activityText", () => {
  it("reads each status as something that happened", () => {
    expect(activityText("pending_payment")).toBe("Order placed");
    expect(activityText("dispatched")).toBe("Sent out");
    expect(activityText("mystery")).toBe("mystery");
  });
});
