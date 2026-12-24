# Paymob card and wallet payments

The dashboard now follows the `OdelSalon_Paymob_Wallet_Admin_API_Contract` (2026-12).

## What changed

- **No payment review.** Customers pay by card or mobile wallet through Paymob (or with points) and the booking is Confirmed at once. The `payment-reviews` module, its page, its sidebar item and the `Booking.Review` permission are gone. The old `/main/bookings/payment-reviews` address redirects to the bookings list.
- **Enums.** Payment method: `0` Card, `1` Wallet, `2` Points. Booking status: `1` Confirmed, `4` Completed, `5` Missed, `6` Cancelled; `7` / `8` appear only on failed-refund rows.
- **Bookings list.** A payment-method filter (`paymentMethods`); the *Refund waiting* chip and filter are gone.
- **Booking details.** One *Card / Wallet payment* section. The wallet type is shown exactly as the server sends it.
- **Failed refunds** (was *Failed card refunds*). Rows carry `paymentMethod` and `manualRefundOnly`; a manual-only wallet has no retry, only *Mark as refunded manually* after refunding it in the Paymob dashboard.
- **Settings.** Two switches: card and wallet. Both off is allowed (customers pay with points) and only warns.
- **Branches.** The InstaPay account and wallet number fields are gone.
- **Overview, notifications, reports.** No payment-review numbers; notification types `3`, `4`, `6`, `7`, `8`; reports show Card, Wallet and Points.

## Checked

`npm test` (3035 passing, 4 expected failures), lint, `build`, `check:prod-bundle`, `check:providers`, and a look at the main screens on the mock data in both languages.

## Not checked

- A real Paymob payment or refund: it can't be made from the dashboard.
- Real booking and payment responses from staging: it had no bookings when it was looked at, so the `paymentMethods` filter has not been tried against it either.

## Release

`develop` only. Do not merge to `master` until the production backend has the new contract: the old production dashboard reads fields the new backend no longer sends.
