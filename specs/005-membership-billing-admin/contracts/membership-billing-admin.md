# Membership, Billing & Admin Contracts (`005-membership-billing-admin`)

## Membership & KS Coin Boundary

- `GET /api/membership/summary` requires Bearer authentication and returns the learner's active tier (`free` | `plus` | `pro`), expiration timestamp, daily quota remaining counts, and KS Coin balance.
- Reward claims (`claimDailyGoalReward`, `claimDailyChallengeReward`, `claimStreakMilestoneReward`, `claimDailyGameReward`) and shop redemptions (`redeemKsShopItem`) execute transactionally and enforce once-per-day/milestone idempotency per `dateKey`.

## Bank-Only SePay VietQR Checkout & Webhook Boundary

- `POST /api/membership/checkout/initiate` creates a pending order for `plus` or `pro` (`monthly` | `yearly`) using `bank_transfer` VietQR checkout; unsupported e-wallet tabs are excluded from the checkout UI.
- `GET /api/membership/checkout/status/:orderId` polls order settlement status for the owning user.
- `POST /api/hooks/sepay-payment` verifies the `Authorization` header (`Apikey <key>` or `Bearer <key>`) against `SEPAY_WEBHOOK_API_KEY` when configured, rejects invalid keys with `401`, matches the order reference/amount, and activates the user's tier idempotently so duplicate webhook retries never double-extend expiration.

## Admin RBAC & Audit Boundary

- Every `/api/admin/*` endpoint (`admin.routes.ts`) runs `admin-guard.ts` to verify a valid JWT with `role === 'admin'` (`401` / `403` otherwise).
- Administrative mutations (user role/ban/subscription/points updates, plan config updates, order updates, and content CRUD) write structured records via `audit-log.ts`.
- Lesson material uploads (`POST /api/admin/lessons/:id/materials/file`) enforce a 24 MB body limit.
