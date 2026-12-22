import { describe, expect, it } from "vitest";

import {
  BookingStatus,
  BookingTab,
  BookingType,
  PaymentMethod,
  RefundStatus,
} from "./booking.model";

// The numbers are the API's: if one drifts, every request / badge silently means something else.
describe("booking enums match the API contract", () => {
  it("tab: 0 All, 1 Today, 2 Upcoming, 3 Past", () => {
    expect([BookingTab.All, BookingTab.Today, BookingTab.Upcoming, BookingTab.Past]).toEqual([
      0, 1, 2, 3,
    ]);
  });

  it("status: 1 Confirmed, 4 Completed, 5 NoShow, 6 Cancelled, 7 AwaitingPayment, 8 PaymentExpired", () => {
    expect([
      BookingStatus.Confirmed,
      BookingStatus.Completed,
      BookingStatus.NoShow,
      BookingStatus.Cancelled,
      BookingStatus.AwaitingPayment,
      BookingStatus.PaymentExpired,
    ]).toEqual([1, 4, 5, 6, 7, 8]);
  });

  it("type: 0 Regular, 1 VIP, 2 Home", () => {
    expect([BookingType.Regular, BookingType.Vip, BookingType.Home]).toEqual([0, 1, 2]);
  });

  it("payment method: 0 Card, 1 Wallet, 2 Points", () => {
    expect([PaymentMethod.Card, PaymentMethod.Wallet, PaymentMethod.Points]).toEqual([0, 1, 2]);
  });

  it("refund status: 0 Waiting, 1 Sent", () => {
    expect([RefundStatus.Waiting, RefundStatus.Sent]).toEqual([0, 1]);
  });
});
