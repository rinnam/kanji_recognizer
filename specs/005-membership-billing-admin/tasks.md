# Tasks: Membership Tiers, SePay VietQR Billing & Admin Portal

Use the [spec](spec.md) and [plan](plan.md). All paths are relative to the repository root.

## Phase 1: Setup & Security Primitives

- [X] T001 Implement admin role guard, audit logging, and admin schema bootstrap in `backend/src/utils/admin-guard.ts`, `backend/src/utils/audit-log.ts`, and `backend/src/services/admin-schema.service.ts`.
- [X] T002 Implement seed scripts for admin accounts and demo membership tiers in `backend/src/scripts/seed-admin.ts` and `backend/src/scripts/seed-demo-tiers.ts`.

## Phase 2: US1 — Membership Tiers, Quotas & KS Coins (P1)

- [X] T003 [US1] Implement tier entitlements, daily feature quota checks, study heartbeat rewards, streak/challenge/game claims, and KS Shop redemption in `backend/src/services/membership.service.ts` and `backend/src/routes/membership.routes.ts`.
- [X] T004 [US1] Build plan comparison, quota summary, and KS Coin redemption UI in `mobile/app/plan.tsx` and `mobile/src/features/membership/membership-store.ts`.

## Phase 3: US2 — Bank-Only SePay VietQR Checkout & Webhook (P1)

- [X] T005 [US2] Implement checkout initiation, order status polling, manual confirmation, and authenticated idempotent `POST /api/hooks/sepay-payment` webhook handler in `backend/src/routes/membership.routes.ts` and `backend/src/services/membership.service.ts`.
- [X] T006 [US2] Build bank-transfer-only VietQR checkout flow and polling modal in `mobile/app/billing.tsx` and `mobile/src/features/membership/CheckoutFlowModal.tsx`.

## Phase 4: US3 — Admin Portal & Content Management (P2)

- [X] T007 [US3] Implement Zod validators, admin controller, service, and routes for overview, orders, subscriptions, plans, users, lessons/materials, shadowing, grammar, and flashcards in `backend/src/validators/admin.ts`, `backend/src/controllers/admin.controller.ts`, `backend/src/services/admin.service.ts`, and `backend/src/routes/admin.routes.ts`.
- [X] T008 [US3] Build Admin login and management console tabs (`Overview`, `Users`, `Subscriptions`, `Plans`, `Lessons`, `Flashcards`, `Grammar`, `Shadowing`) in `mobile/app/admin/login.tsx`, `mobile/app/admin/index.tsx`, `mobile/src/components/AdminShell.tsx`, and `mobile/src/features/admin/`.
