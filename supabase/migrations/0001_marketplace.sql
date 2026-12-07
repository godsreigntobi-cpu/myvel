-- Apply with Supabase CLI. Money is integer minor units (kobo/cents).
create extension if not exists pgcrypto;
create type public.app_role as enum ('reader','author','admin');
create type public.novel_status as enum ('draft','pending_review','changes_requested','approved','published','rejected','archived');
create type public.submission_status as enum ('awaiting_payment','pending_review','changes_requested','approved','rejected');
create type public.transaction_kind as enum ('publishing_fee','book_purchase','chapter_purchase','refund');
create type public.payment_provider as enum ('stripe','paystack','apple','google_play');
create type public.payment_status as enum ('pending','paid','failed','refunded');

create table public.user_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '', avatar_key text, created_at timestamptz not null default now()
);
create table public.user_roles (
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.app_role not null, created_at timestamptz not null default now(), primary key(user_id,role)
);
create table public.author_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  pen_name text not null, bio text not null default '', country_code char(2), rights_accepted_at timestamptz,
  payout_status text not null default 'not_configured' check(payout_status in ('not_configured','pending','verified','restricted')),
  created_at timestamptz not null default now()
);
-- A narrow public view exposes author-facing profile fields without payout/KYC state.
create view public.author_directory as
  select user_id, pen_name, bio from public.author_profiles;
grant select on public.author_directory to anon, authenticated;
create table public.genres (
  id uuid primary key default gen_random_uuid(), name text not null unique, slug text not null unique
);
create table public.novels (
  id uuid primary key default gen_random_uuid(), author_id uuid not null references public.author_profiles(user_id),
  genre_id uuid references public.genres(id), title text not null, slug text not null, synopsis text not null default '',
  language_code text not null default 'en', cover_key text, status public.novel_status not null default 'draft',
  currency char(3) not null default 'NGN', full_price_minor bigint not null default 0 check(full_price_minor >= 0),
  content_rating text not null default 'general', published_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique(author_id,slug)
);
create table public.chapters (
  id uuid primary key default gen_random_uuid(), novel_id uuid not null references public.novels(id) on delete cascade,
  chapter_number integer not null check(chapter_number > 0), title text not null, body text not null,
  word_count integer not null default 0 check(word_count >= 0), is_sample boolean not null default false,
  price_minor bigint check(price_minor is null or price_minor >= 0), created_at timestamptz not null default now(),
  unique(novel_id,chapter_number)
);
create table public.manuscript_assets (
  id uuid primary key default gen_random_uuid(), novel_id uuid not null references public.novels(id) on delete cascade,
  storage_key text not null, format text not null check(format in ('epub','docx','txt')), checksum_sha256 text,
  parse_status text not null default 'uploaded' check(parse_status in ('uploaded','processing','parsed','failed')),
  created_at timestamptz not null default now()
);
create table public.transactions (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id),
  kind public.transaction_kind not null, provider public.payment_provider not null, provider_reference text,
  amount_minor bigint not null check(amount_minor >= 0), currency char(3) not null,
  status public.payment_status not null default 'pending', idempotency_key text not null,
  related_novel_id uuid references public.novels(id), metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(), unique(user_id,idempotency_key), unique(provider,provider_reference)
);
create table public.submissions (
  id uuid primary key default gen_random_uuid(), novel_id uuid not null references public.novels(id),
  author_id uuid not null references public.author_profiles(user_id), transaction_id uuid not null unique references public.transactions(id),
  version integer not null default 1 check(version > 0), status public.submission_status not null default 'awaiting_payment',
  submitted_at timestamptz, reviewed_by uuid references auth.users(id), review_notes text, created_at timestamptz not null default now()
);
create table public.provider_events (
  provider public.payment_provider not null, event_id text not null, received_at timestamptz not null default now(),
  payload jsonb not null default '{}'::jsonb, primary key(provider,event_id)
);
create table public.purchases (
  id uuid primary key default gen_random_uuid(), buyer_id uuid not null references auth.users(id),
  novel_id uuid not null references public.novels(id), chapter_id uuid references public.chapters(id),
  transaction_id uuid not null unique references public.transactions(id), author_id uuid not null references public.author_profiles(user_id),
  gross_minor bigint not null check(gross_minor >= 0), platform_fee_minor bigint not null check(platform_fee_minor >= 0),
  author_net_minor bigint not null check(author_net_minor >= 0), currency char(3) not null,
  created_at timestamptz not null default now(), check(platform_fee_minor + author_net_minor = gross_minor)
);
create unique index one_full_book_purchase_per_reader on public.purchases(buyer_id,novel_id) where chapter_id is null;
create unique index one_chapter_purchase_per_reader on public.purchases(buyer_id,chapter_id) where chapter_id is not null;
create table public.library_items (
  user_id uuid not null references auth.users(id) on delete cascade, novel_id uuid not null references public.novels(id) on delete cascade,
  last_read_chapter_id uuid references public.chapters(id) on delete set null, last_position integer not null default 0 check(last_position >= 0),
  added_at timestamptz not null default now(), primary key(user_id,novel_id)
);
create table public.bookmarks (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  chapter_id uuid not null references public.chapters(id) on delete cascade, position integer not null check(position >= 0),
  note text, created_at timestamptz not null default now()
);
create table public.wallets (
  id uuid primary key default gen_random_uuid(), author_id uuid not null references public.author_profiles(user_id),
  currency char(3) not null, status text not null default 'active' check(status in ('active','restricted','closed')),
  created_at timestamptz not null default now(), unique(author_id,currency)
);
create table public.payout_requests (
  id uuid primary key default gen_random_uuid(), wallet_id uuid not null references public.wallets(id),
  amount_minor bigint not null check(amount_minor > 0), currency char(3) not null,
  status text not null default 'requested' check(status in ('requested','processing','paid','rejected','failed')),
  provider_reference text, requested_at timestamptz not null default now(), processed_at timestamptz
);
create table public.wallet_entries (
  id uuid primary key default gen_random_uuid(), wallet_id uuid not null references public.wallets(id),
  purchase_id uuid references public.purchases(id), payout_request_id uuid references public.payout_requests(id),
  entry_type text not null check(entry_type in ('sale_credit','refund_debit','payout_debit','adjustment')),
  amount_minor bigint not null check(amount_minor <> 0), created_at timestamptz not null default now(),
  check(num_nonnulls(purchase_id,payout_request_id) <= 1)
);
create table public.moderation_actions (
  id uuid primary key default gen_random_uuid(), submission_id uuid not null references public.submissions(id),
  admin_id uuid not null references auth.users(id), action text not null check(action in ('approve','reject','request_changes')),
  reason text not null default '', created_at timestamptz not null default now()
);

-- Enable RLS on every table. Client access is intentionally narrow; server routes authorize sensitive operations.
alter table public.user_profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.author_profiles enable row level security;
alter table public.genres enable row level security;
alter table public.novels enable row level security;
alter table public.chapters enable row level security;
alter table public.manuscript_assets enable row level security;
alter table public.transactions enable row level security;
alter table public.submissions enable row level security;
alter table public.provider_events enable row level security;
alter table public.purchases enable row level security;
alter table public.library_items enable row level security;
alter table public.bookmarks enable row level security;
alter table public.wallets enable row level security;
alter table public.wallet_entries enable row level security;
alter table public.payout_requests enable row level security;
alter table public.moderation_actions enable row level security;
create policy "profiles readable by owner" on public.user_profiles for select to authenticated using(id = auth.uid());
create policy "profiles editable by owner" on public.user_profiles for update to authenticated using(id = auth.uid()) with check(id = auth.uid());
create policy "genres are public" on public.genres for select to anon,authenticated using(true);
create policy "published catalog is public" on public.novels for select to anon,authenticated using(status = 'published');
create policy "authors read own novel metadata" on public.novels for select to authenticated using(author_id = auth.uid());
create policy "read own library" on public.library_items for select to authenticated using(user_id = auth.uid());
create policy "manage own library" on public.library_items for all to authenticated using(user_id = auth.uid()) with check(user_id = auth.uid());
create policy "read own bookmarks" on public.bookmarks for select to authenticated using(user_id = auth.uid());
create policy "manage own bookmarks" on public.bookmarks for all to authenticated using(user_id = auth.uid()) with check(user_id = auth.uid());
-- No client policies for roles, chapters, manuscript files, payments, wallets, submissions, or moderation.

-- Webhook-only atomic transition: exact amount/currency, replay protection, and submission state update.
create or replace function public.finalize_publishing_payment(
  p_provider public.payment_provider, p_event_id text, p_transaction_id uuid,
  p_amount_minor bigint, p_currency char(3), p_payload jsonb
) returns boolean language plpgsql security definer set search_path = public as $$
declare t public.transactions%rowtype;
begin
  insert into public.provider_events(provider,event_id,payload)
  values(p_provider,p_event_id,coalesce(p_payload,'{}'::jsonb)) on conflict(provider,event_id) do nothing;
  if not found then return false; end if;
  select * into t from public.transactions where id = p_transaction_id for update;
  if not found or t.kind <> 'publishing_fee' or t.provider <> p_provider then raise exception 'payment transaction mismatch'; end if;
  if t.amount_minor <> p_amount_minor or upper(t.currency) <> upper(p_currency) then raise exception 'payment amount/currency mismatch'; end if;
  if t.status = 'paid' then return true; end if;
  update public.transactions set status = 'paid' where id = t.id;
  update public.submissions set status = 'pending_review', submitted_at = now() where transaction_id = t.id and status = 'awaiting_payment';
  update public.novels set status = 'pending_review', updated_at = now() where id = t.related_novel_id;
  return true;
end;
$$;
revoke all on function public.finalize_publishing_payment(public.payment_provider,text,uuid,bigint,char,jsonb) from public,anon,authenticated;
grant execute on function public.finalize_publishing_payment(public.payment_provider,text,uuid,bigint,char,jsonb) to service_role;
