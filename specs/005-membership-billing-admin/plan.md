# Implementation Plan: Membership Tiers, SePay VietQR Billing & Admin Portal

**Branch**: `005-membership-billing-admin` | **Date**: 2026-11-23 | **Spec**: [Membership, Billing & Admin Spec](spec.md)

## Summary

Implement server-enforced membership tiers (`free`, `plus`, `pro`), KS Coin reward and shop redemption loops, bank-transfer-only SePay VietQR checkout with authenticated idempotent webhook processing, and the role-guarded Admin Portal across `mobile/` and `backend/`.

## Technical Context

- **Membership & Billing**: Fastify routes (`membership.routes.ts`), transactional service (`membership.service.ts`), Zod schemas, SePay webhook key verification (`SEPAY_WEBHOOK_API_KEY`), and Expo client store/UI (`membership-store.ts`, `CheckoutFlowModal.tsx`, `plan.tsx`, `billing.tsx`).
- **Admin Portal**: Role guard (`admin-guard.ts`), audit logger (`audit-log.ts`), schema bootstrap (`admin-schema.service.ts`), full CRUD controller/service/validators (`admin.controller.ts`, `admin.service.ts`, `validators/admin.ts`), and responsive `AdminShell.tsx` with 7 management tabs.
- **Seeding**: `backend/src/scripts/seed-admin.ts` and `backend/src/scripts/seed-demo-tiers.ts`.

## Constitution Check

| Gate | Status | Implementation Verification |
| --- | --- | --- |
| One interface | Passed | `/plan`, `/billing`, and `/admin` share consistent responsive styling across web and mobile. |
| Thin adapters | Passed | Client `membership-store.ts` and `admin-api.ts` act solely as typed API clients; all quota/billing logic stays server-side. |
| Local-first and sync | Passed | Server entitlements sync cleanly upon login and checkout completion without disrupting offline library data. |
| Recoverable data | Passed | Orders, subscriptions, and audit logs preserve full timestamps and transaction identifiers in PostgreSQL. |
| Parity evidence | Passed | Verified bank-only checkout UI, SePay webhook upgrade idempotency, KS Coin claims, and admin RBAC rejection of non-admins. |
| Server-enforced boundaries | Passed | `admin-guard.ts`, `SEPAY_WEBHOOK_API_KEY` check, Zod validation, and `audit-log.ts` enforce all security boundaries on the backend. |

## Project Structure

### Documentation (this feature)

- [Feature Specification](spec.md)
- [Task Breakdown](tasks.md)

### Source Code (repository root)

- `mobile/app/plan.tsx`, `mobile/app/billing.tsx`: Membership plan selector, KS Shop, and bank-only VietQR checkout page.
- `mobile/src/features/membership/`: `membership-store.ts`, `CheckoutFlowModal.tsx`.
- `mobile/app/admin/login.tsx`, `mobile/app/admin/index.tsx`: Admin authentication and management console.
- `mobile/src/components/AdminShell.tsx` and `mobile/src/features/admin/`: `admin-api.ts`, `admin-theme.ts`, `AdminOverviewTab.tsx`, `AdminUsersTab.tsx`, `AdminSubscriptionsTab.tsx`, `AdminPlanConfigPanel.tsx`, `AdminLessonsTab.tsx`, `AdminFlashcardsTab.tsx`, `AdminGrammarTab.tsx`, `AdminShadowingTab.tsx`, `AdminConfirmModal.tsx`, `AdminSwitch.tsx`.
- `backend/src/routes/membership.routes.ts`, `backend/src/services/membership.service.ts`: Membership tiers, KS Coins, checkout, and SePay webhook handler.
- `backend/src/routes/admin.routes.ts`, `backend/src/controllers/admin.controller.ts`, `backend/src/services/admin.service.ts`, `backend/src/services/admin-schema.service.ts`, `backend/src/validators/admin.ts`: Admin API and schema management.
- `backend/src/utils/admin-guard.ts`, `backend/src/utils/audit-log.ts`: Admin RBAC guard and audit logger.
- `backend/src/scripts/seed-admin.ts`, `backend/src/scripts/seed-demo-tiers.ts`: Admin and demo tier seed scripts.
