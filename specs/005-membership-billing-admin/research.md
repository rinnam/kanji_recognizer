# Research Decisions: Membership, SePay Billing & Admin Portal (`005-membership-billing-admin`)

| Decision | Rationale and evidence | Alternative considered |
| --- | --- | --- |
| Restrict checkout UI and API flow to bank-transfer VietQR (`bank_transfer`) backed by SePay webhooks (`POST /api/hooks/sepay-payment`). | Instant bank-to-bank VietQR settlement with zero merchant wallet onboarding friction and automated webhook reconciliation. | Supporting multiple third-party e-wallet SDKs added maintenance overhead and unverified callback surfaces. |
| Deduplicate SePay webhooks by transaction ID and order status inside a DB transaction (`processSepayWebhook`). | Guarantees payment retries from SePay never extend subscription expiry twice or double-credit tiers. | Stateless webhook handlers without order-status guards risk duplicate upgrades on network retries. |
| Enforce admin RBAC with a dedicated `admin-guard.ts` middleware and `audit-log.ts` trail. | Separates administrative privilege checks from standard user routes and ensures accountability for user/plan/order mutations. | Inline role checks scattered across handlers risk missing guard coverage on newly added routes. |
