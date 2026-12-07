# Myvel MVP starter

Cross-platform novel marketplace starter: Expo (iOS/Android), Next.js (web/API), and Supabase/PostgreSQL.

## What's here

- `supabase/migrations/0001_marketplace.sql`–`0004_reader_subscriptions.sql` — schema, RLS, reader purchases and premium subscriptions, 80/20 author/platform split, payout requests, and admin review.
- Web Paystack/Stripe checkout routes — authenticated purchase initiation, signed provider webhooks, provider-side payment verification, and atomic author-ledger credits.
- Secure chapter API — returns sample chapters publicly and paid chapters only to the author or a confirmed buyer.
- Writer Studio — set a price, add chapters, pay Myvel's publishing fee before review, and view available earnings/request a payout.
- Admin review page at `/admin` — approve or reject submitted novels before they appear in the paid catalog.
- `apps/web/app/api/webhooks/stripe/route.ts` and `paystack/route.ts` — provider verification and idempotent finalization.
- `apps/mobile/src/components/ReaderScreen.tsx` — customizable reader UI. It expects chapter text from an authenticated content API; never pass manuscript storage URLs to it.
- `.env.example` — local environment variable names. Never commit service-role or payment secret keys.
- Reader catalog, novel detail, sample e-reader, sign-in, author dashboard, and new-novel form. Payment purchases are web-only; native app billing is not wired yet.

## Run the screen prototypes

Install Node.js 22.13 or newer, then from this folder run `npm install`.

- Web: `npm run dev:web`, then open `http://localhost:3000`.
- Mobile: `npm run dev:mobile`; open the project in Expo Go or an emulator.
- Mobile web preview: `npm run dev:mobile:web`.

Paid books appear after an author pays Myvel's one-time US$27 publishing fee and an admin approves the manuscript. The fee defaults to `PUBLISHING_FEE_MINOR=2700` and `PUBLISHING_FEE_CURRENCY=USD` (minor currency units). Readers can buy an individual novel or subscribe for ₦2,000/month to read all premium novels while active; free classics and samples remain free. The starter author form creates a sample plus one paid chapter; additional chapters can be added in Writer Studio. The current mobile manifest targets Expo SDK 58 and its matching React Native version; use `npx expo install --fix` if Expo reports a dependency alignment warning.

## Setup

Apply `0001_marketplace.sql` through `0004_reader_subscriptions.sql` in order in the Supabase SQL Editor. The third migration changes the author draft RPC signature. Configure the Vercel environment variables and redeploy: `NEXT_PUBLIC_SITE_URL=https://myvel-six.vercel.app`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `PUBLISHING_FEE_MINOR=2700`, `PUBLISHING_FEE_CURRENCY=USD`, `PAYSTACK_SECRET_KEY`, `PAYSTACK_READER_MONTHLY_PLAN_CODE`, `STRIPE_SECRET_KEY`, and `STRIPE_WEBHOOK_SECRET`. Create a Paystack plan with a ₦2,000 monthly interval and use its plan code for `PAYSTACK_READER_MONTHLY_PLAN_CODE`; the app checks the plan amount, currency, and interval before checkout. `PUBLISHING_FEE_MINOR` is in minor units, so `2700` means US$27. Stripe reader checkout creates the NGN 2,000/month recurring price in the checkout session. Never expose the service-role key or payment keys to browser/mobile code.

In Supabase Auth URL Configuration, set the Site URL to `https://myvel-six.vercel.app` and allow `https://myvel-six.vercel.app/**`. The Confirm signup template link should be `<a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=signup">Confirm your email</a>`; `{{ .SiteURL }}` uses the Auth Site URL, so it must not be `localhost`. Configure Paystack's webhook URL as `https://myvel-six.vercel.app/api/webhooks/paystack` and Stripe's as `https://myvel-six.vercel.app/api/webhooks/stripe`. Enable Paystack `subscription.create`, `charge.success`, `invoice.payment_failed`, `subscription.not_renew`, and `subscription.disable`; enable Stripe `checkout.session.completed`, `checkout.session.async_payment_succeeded`, and `customer.subscription.created`, `.updated`, and `.deleted`. Set the webhook signing secrets in Vercel. Use live keys only after completing a test subscription, cancellation, individual purchase, and refund in provider test mode.

To grant the first admin, sign that account up, then run this in Supabase SQL Editor with the correct email: `insert into public.user_roles(user_id, role) select id, 'admin'::public.app_role from auth.users where email = 'YOUR_ADMIN_EMAIL' on conflict do nothing;`. The admin can review submissions at `/admin`. Myvel takes 20% of paid web sales; authors accrue 80% in their NGN ledger. Payout requests currently enter a manual queue—bank detail collection and automatic Paystack Transfers are not implemented, so do not mark a request paid until you have actually sent and reconciled the transfer.

Before releasing mobile sales, configure StoreKit and Google Play Billing for digital books and validate store receipts server-side. Complete payment, tax, copyright, privacy, age-rating, and store-policy reviews before accepting public submissions or running live payments.

`wallet_entries` is an immutable ledger. Payment webhooks verify provider signatures and provider-side payment details before they unlock purchases or credit wallets. Reader premium access is recorded from verified subscription webhooks only. Reconcile payment and subscription state against provider dashboards. Never treat a client-supplied callback as proof of payment. Web sign-up/sign-in and author draft saving use the Supabase anon key plus RLS-protected functions; checkout and verified webhook processing require server-only service-role and payment-provider keys.

