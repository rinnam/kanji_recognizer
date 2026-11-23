# Feature Specification: Membership Tiers, SePay VietQR Billing & Admin Portal

**Feature Branch**: `005-membership-billing-admin`

**Created**: 2026-11-23

**Status**: Completed

**Input**: Deliver tiered membership plans (`free`, `plus`, `pro`) with KS Coin rewards and daily feature quotas, bank-transfer-only VietQR checkout powered by SePay webhook verification, and a role-guarded Admin Portal for managing users, subscriptions, plans, lessons, flashcards, grammar, shadowing videos, and audit logs.

**Reference Artifacts**: [Implementation Plan](plan.md) · [Tasks](tasks.md)

## User Scenarios & Testing *(mandatory)*

### User Story 1 - View membership tiers, quotas, and redeem KS Coin rewards (Priority: P1)

A learner inspects their active membership tier (`free`, `plus`, `pro`), daily feature quotas, streak milestones, and KS Coin balance on `/plan` (`GET /api/membership/summary`), claims eligible daily study/challenge/game rewards, and redeems KS Coins for items such as speaking tickets or a 7-day Plus trial.

**Why this priority**: Membership tiers and KS Coin gamification govern access to AI features while motivating consistent daily study.

**Independent Test**: Sign in as a Free user, open `/plan`, verify tier quotas and KS Coin balance from `GET /api/membership/summary`, claim a daily goal or streak reward, and redeem an item from the KS Shop (`redeemKsShopItem`) to verify balance and entitlement updates.

**Acceptance Scenarios**:

1. **Given** an authenticated learner viewing `/plan`, **When** `GET /api/membership/summary` resolves, **Then** the UI displays current tier, expiration, remaining daily quotas, and KS Coin balance.
2. **Given** a learner who completed their daily goal, daily challenge, streak milestone (`3`/`7`/`14`/`30` days), or arcade game, **When** they claim the reward, **Then** the server records the claim idempotently for `dateKey` and credits KS Coins once.
3. **Given** a learner redeeming a shop item (`ticket_life`, `ticket_work`, `combo_life_4`, or `trial_plus_7d`), **When** sufficient KS Coins exist, **Then** coins are deducted atomically and the ticket or trial entitlement activates immediately.

---

### User Story 2 - Upgrade membership via bank-only SePay VietQR checkout (Priority: P1)

A learner chooses `plus` or `pro` (`monthly` or `yearly`), opens the bank-transfer-only checkout flow (`/billing` / `CheckoutFlowModal.tsx`), receives a VietQR payment reference (`POST /api/membership/checkout/initiate`), completes transfer, and has their membership upgraded automatically and idempotently when the SePay webhook (`POST /api/hooks/sepay-payment`) arrives.

**Why this priority**: Automated bank-transfer verification provides reliable, zero-manual-intervention subscription upgrades.

**Independent Test**: Initiate a checkout order via `POST /api/membership/checkout/initiate`, inspect bank-only VietQR details on `/billing`, send a signed SePay webhook payload to `POST /api/hooks/sepay-payment` matching the order reference and amount, replay the identical webhook to verify idempotency, and confirm `GET /api/membership/checkout/status/:orderId` and `GET /api/membership/summary` reflect the upgraded tier.

**Acceptance Scenarios**:

1. **Given** an authenticated learner initiating checkout for `plus` or `pro`, **When** `POST /api/membership/checkout/initiate` executes, **Then** a pending order with a unique payment reference and bank-transfer VietQR details is created (`201`).
2. **Given** an incoming SePay webhook at `POST /api/hooks/sepay-payment` with a valid `SEPAY_WEBHOOK_API_KEY` header, **When** `processSepayWebhook` matches the order code and amount, **Then** the order marks as paid and upgrades the user's tier/expiration idempotently.
3. **Given** an invalid or missing `Authorization` header on `POST /api/hooks/sepay-payment` when `SEPAY_WEBHOOK_API_KEY` is configured, **When** the request arrives, **Then** the server rejects it with `401 Invalid webhook API key`.

---

### User Story 3 - Administer users, subscriptions, plans, and learning content (Priority: P2)

An administrator authenticates via `/admin/login` (`POST /api/auth/admin/login`), accesses the Admin Portal (`/admin`), inspects overview metrics, manages user roles, bans, subscriptions, KS Coin adjustments, plan configurations, and maintains lessons (with materials), flashcards, grammar catalogs, and shadowing videos with audit logging.

**Why this priority**: Operational tooling enables administrators to manage content, inspect payment orders, and enforce moderation without direct database edits.

**Independent Test**: Sign in as an admin seeded via `seed-admin.ts`, open `/admin`, verify `GET /api/admin/overview`, inspect user and subscription tabs, create/update a lesson or grammar point, and verify a non-admin token receives `403` on all `/api/admin/*` routes.

**Acceptance Scenarios**:

1. **Given** a user with `role === 'admin'` signing in at `/admin/login`, **When** they open `/admin`, **Then** `AdminShell.tsx` loads overview metrics (`AdminOverviewTab`), users (`AdminUsersTab`), subscriptions (`AdminSubscriptionsTab`), plans (`AdminPlanConfigPanel`), and content tabs (`AdminLessonsTab`, `AdminFlashcardsTab`, `AdminGrammarTab`, `AdminShadowingTab`).
2. **Given** an admin updating a user's role, ban status, subscription, KS Coin points, or plan quotas, **When** the mutation succeeds, **Then** `audit-log.ts` records the administrative action with actor, target, and metadata.
3. **Given** a standard `user` token calling any `/api/admin/*` route, **When** `admin-guard.ts` evaluates the request, **Then** access is denied with `403`.

### Edge Cases

- Duplicate SePay webhook deliveries for the same transaction ID or order code do not extend subscription duration twice or double-credit rewards.
- Checkout UI restricts payment method strictly to bank transfer (`bank_transfer`) so unsupported wallets are never presented as active checkout rails.
- Non-admin users navigating directly to `/admin` are redirected cleanly to `/admin/login`.
- Uploading lesson materials in `/admin` enforces the 24 MB body limit configured on `POST /api/admin/lessons/:id/materials/file`.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: `membership.routes.ts` and `membership.service.ts` MUST manage tier entitlements (`free`, `plus`, `pro`), daily feature quotas, study heartbeats, KS Coin balances, daily reward claims, and KS Shop redemptions.
- **FR-002**: Checkout endpoints (`POST /api/membership/checkout/initiate`, `GET /api/membership/checkout/status/:orderId`, `POST /api/membership/checkout/confirm`) MUST support bank-only VietQR orders.
- **FR-003**: `POST /api/hooks/sepay-payment` MUST validate `SEPAY_WEBHOOK_API_KEY` (`Apikey` or `Bearer`), verify transaction details, and apply subscription upgrades idempotently.
- **FR-004**: `admin.routes.ts`, `admin.controller.ts`, and `admin.service.ts` MUST expose overview, order, subscription, plan configuration, user moderation (`role`, `ban`, `subscription`, `points`), and full content CRUD endpoints (lessons, materials, shadowing, grammar, grammar star/blitz, flashcards).
- **FR-005**: Every `/api/admin/*` route MUST enforce admin authorization via `admin-guard.ts` and record sensitive mutations via `audit-log.ts`.
- **FR-006**: `seed-admin.ts` and `seed-demo-tiers.ts` MUST seed admin and demo tier records safely in development/staging environments.

### Key Entities

- **Membership Subscription & Plan Config**: `userId`, `tier` (`'free' | 'plus' | 'pro'`), `billingCycle` (`'monthly' | 'yearly'`), `expiresAt`, `quotas`, `ksPoints`.
- **Checkout Order**: `orderId`, `userId`, `tier`, `billingCycle`, `provider` (`'bank_transfer'`), `amountVnd`, `status`, `sepayTransactionId`, `createdAt`, `paidAt`.
- **Audit Log Entry**: `id`, `adminUserId`, `action`, `targetType`, `targetId`, `detailsJson`, `createdAt`.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Replaying an identical SePay webhook payload produces the exact same user tier and expiration timestamp with zero duplicate order state transitions.
- **SC-002**: Non-admin tokens and unauthenticated requests fail 100% of `/api/admin/*` endpoints with `401`/`403`.
- **SC-003**: Learners see immediate tier and quota updates across `/plan`, `/billing`, and gated features (such as shadowing custom links and AI speaking) upon payment confirmation.
- **SC-004**: Administrators can create, edit, and delete lessons, flashcards, grammar points, and shadowing entries entirely through `/admin` without manual SQL edits.
