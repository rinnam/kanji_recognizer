# Data Model: Membership Tiers, SePay Billing & Admin Portal (`005-membership-billing-admin`)

## 1. Membership & Quota Entities

- **`membership_plans`**:
  - `tier` (PK: `'free' | 'plus' | 'pro'`), `name`, `monthly_price_vnd`, `yearly_price_vnd`, `quotas_json`, `updated_at`
- **`user_subscriptions`**:
  - `user_id` (PK/FK -> `users.id`), `tier`, `billing_cycle` (`'monthly' | 'yearly'`), `status`, `expires_at`, `updated_at`
- **`ks_wallets` & `ks_transactions`**:
  - `user_id`, `balance`, `delta`, `reason` (`'daily_goal' | 'daily_challenge' | 'streak' | 'game' | 'redeem' | 'admin_adjust'`), `date_key`, `created_at`

## 2. Checkout & SePay Webhook Entities

- **`checkout_orders`**:
  - `id` (order ID / reference code PK), `user_id`, `tier`, `billing_cycle`, `provider` (`'bank_transfer'`), `amount_vnd`, `status` (`'pending' | 'paid' | 'expired'`), `sepay_tx_id` (unique nullable), `paid_at`, `created_at`, `updated_at`

## 3. Admin Governance Entities

- **`admin_audit_logs`**:
  - `id` (UUID PK), `admin_user_id`, `action`, `target_type`, `target_id`, `metadata_json`, `created_at`
