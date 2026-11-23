# Implementation Status: Spec 005 — Membership Tiers, SePay Billing & Admin Portal

- **T001–T002 (Security Primitives & Seeds)**: Completed. `admin-guard.ts`, `audit-log.ts`, `admin-schema.service.ts`, `seed-admin.ts`, and `seed-demo-tiers.ts` are implemented.
- **T003–T004 (US1 — Membership Tiers, Quotas & KS Coins)**: Completed. Tier entitlements, daily quotas, heartbeat rewards, streak/challenge/game claims, KS Shop (`membership.service.ts`, `membership.routes.ts`), and `mobile/app/plan.tsx` + `membership-store.ts` are implemented.
- **T005–T006 (US2 — Bank-Only SePay VietQR Checkout)**: Completed. Checkout initiation, status polling, authenticated idempotent `POST /api/hooks/sepay-payment` webhook handler, and bank-only UI (`mobile/app/billing.tsx`, `CheckoutFlowModal.tsx`) are implemented.
- **T007–T008 (US3 — Admin Portal & Content CRUD)**: Completed. Full admin API (`admin.routes.ts`, `admin.controller.ts`, `admin.service.ts`, `validators/admin.ts`) and Admin console (`mobile/app/admin/`, `AdminShell.tsx`, and 8 feature tabs/panels in `mobile/src/features/admin/`) are implemented.
