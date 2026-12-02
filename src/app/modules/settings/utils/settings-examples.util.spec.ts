import { describe, expect, it } from "vitest";

import { PointsDiscountLimit } from "../model/settings.model";
import {
  maxPointsDiscountExample,
  noShowExample,
  slotTimesExample,
} from "./settings-examples.util";

describe("noShowExample", () => {
  it("matches the page's example: EGP 340 at 20% → EGP 68 fee, EGP 272 refunded", () => {
    expect(noShowExample(20)).toEqual({ total: 340, fee: 68, refund: 272 });
  });

  it("handles the ends: 0% refunds everything, 100% nothing", () => {
    expect(noShowExample(0)).toEqual({ total: 340, fee: 0, refund: 340 });
    expect(noShowExample(100)).toEqual({ total: 340, fee: 340, refund: 0 });
  });

  it("rounds to piasters", () => {
    expect(noShowExample(33)).toEqual({ total: 340, fee: 112.2, refund: 227.8 });
  });
});

describe("maxPointsDiscountExample", () => {
  it("is a share of the booking for a percentage limit (50% of 340 → 170)", () => {
    expect(maxPointsDiscountExample(PointsDiscountLimit.Percent, 50)).toBe(170);
  });

  it("is the amount itself for a fixed limit, but never more than the booking", () => {
    expect(maxPointsDiscountExample(PointsDiscountLimit.Fixed, 50)).toBe(50);
    expect(maxPointsDiscountExample(PointsDiscountLimit.Fixed, 900)).toBe(340);
  });

  it("is null with no limit or no usable value yet", () => {
    expect(maxPointsDiscountExample(PointsDiscountLimit.None, null)).toBeNull();
    expect(maxPointsDiscountExample(PointsDiscountLimit.Percent, null)).toBeNull();
    expect(maxPointsDiscountExample(PointsDiscountLimit.Fixed, 0)).toBeNull();
  });
});

describe("slotTimesExample", () => {
  it("counts from 7:00 in steps of the slot length", () => {
    expect(slotTimesExample(30)).toEqual(["7:00", "7:30", "8:00"]);
    expect(slotTimesExample(45)).toEqual(["7:00", "7:45", "8:30"]);
    expect(slotTimesExample(5, 4)).toEqual(["7:00", "7:05", "7:10", "7:15"]);
  });

  it("is empty while the length isn't a usable number", () => {
    expect(slotTimesExample(NaN)).toEqual([]);
    expect(slotTimesExample(0)).toEqual([]);
  });
});
