# Validation Quickstart: Membership, SePay Billing & Admin Portal

Ensure `DATABASE_URL`, `JWT_SECRET`, and `SEPAY_WEBHOOK_API_KEY` are configured in `backend/.env`.

## 1. Seed Admin & Demo Tiers (Development/Staging Only)

```powershell
npx tsx --prefix backend backend/src/scripts/seed-admin.ts
npx tsx --prefix backend backend/src/scripts/seed-demo-tiers.ts
```

## 2. Start Backend & Client

```powershell
npm run dev --prefix backend
npm run web --prefix mobile
```

## 3. Manual Verification Checklist

1. **Membership & KS Coins (`US1`)**: Open `/plan`, verify tier quotas and KS Coin balance, claim a daily reward, and redeem an item from the KS Shop.
2. **Bank-Only VietQR & SePay Webhook (`US2`)**: Open `/billing`, initiate a `plus` or `pro` checkout order, confirm only bank-transfer VietQR is displayed, dispatch a test `POST /api/hooks/sepay-payment` webhook with `Authorization: Apikey <SEPAY_WEBHOOK_API_KEY>`, replay it once to confirm idempotency, and verify the tier upgrades.
3. **Admin Portal (`US3`)**: Sign in at `/admin/login` with the seeded admin account, verify `/admin` tabs (`Overview`, `Users`, `Subscriptions`, `Plans`, `Lessons`, `Flashcards`, `Grammar`, `Shadowing`), and confirm a regular `user` token receives `403` on `/api/admin/overview`.
