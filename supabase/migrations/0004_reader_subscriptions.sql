-- Reader premium access is granted only from verified provider webhooks.
create table public.reader_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  provider public.payment_provider not null check (provider in ('stripe','paystack')),
  provider_subscription_id text not null,
  provider_customer_id text,
  status text not null check (status in ('active','non_renewing','attention','cancelled','expired')),
  current_period_end timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(provider, provider_subscription_id)
);
create index reader_subscriptions_entitlement_idx
  on public.reader_subscriptions(user_id, current_period_end desc)
  where status in ('active','non_renewing','attention');
alter table public.reader_subscriptions enable row level security;
revoke all on public.reader_subscriptions from public, anon, authenticated;
grant all on public.reader_subscriptions to service_role;

-- Paystack's subscription.create event identifies the customer by email, before
-- the first charge.success event can confirm the billing period.
create table public.reader_subscription_checkouts (
  email text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.reader_subscription_checkouts enable row level security;
revoke all on public.reader_subscription_checkouts from public, anon, authenticated;
grant all on public.reader_subscription_checkouts to service_role;

