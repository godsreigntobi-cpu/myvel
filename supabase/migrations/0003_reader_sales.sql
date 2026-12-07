-- Reader checkout, author pricing, moderated submission without an upfront listing fee,
-- and an immutable author earnings ledger. Apply after 0001 and 0002.

alter table public.submissions alter column transaction_id drop not null;
create unique index if not exists one_open_submission_per_novel
  on public.submissions(novel_id) where status in ('awaiting_payment','pending_review');

create or replace function public.create_novel_draft(
  p_title text,
  p_genre_slug text,
  p_synopsis text,
  p_chapter_title text,
  p_chapter_body text,
  p_full_price_minor bigint,
  p_paid_chapter_title text,
  p_paid_chapter_body text
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_genre_id uuid;
  v_novel_id uuid := gen_random_uuid();
  v_slug_base text;
begin
  if v_user_id is null then raise exception 'Authentication required'; end if;
  if not exists (select 1 from public.user_roles where user_id = v_user_id and role = 'author') then
    raise exception 'Complete writer onboarding first';
  end if;
  if length(trim(coalesce(p_title,''))) < 2 or length(trim(p_title)) > 180 then
    raise exception 'Novel title must be between 2 and 180 characters';
  end if;
  if p_full_price_minor < 100000 or p_full_price_minor > 100000000 then
    raise exception 'Set a price between NGN 1,000 and NGN 1,000,000';
  end if;
  if length(trim(coalesce(p_chapter_body,''))) < 200 then
    raise exception 'Add at least 200 characters for the sample chapter';
  end if;
  if length(trim(coalesce(p_paid_chapter_body,''))) < 200 then
    raise exception 'Add at least 200 characters for the first paid chapter';
  end if;
  select id into v_genre_id from public.genres where slug = p_genre_slug;
  if v_genre_id is null then raise exception 'Choose a valid genre'; end if;

  v_slug_base := trim(both '-' from regexp_replace(lower(trim(p_title)), '[^a-z0-9]+', '-', 'g'));
  insert into public.novels(id, author_id, genre_id, title, slug, synopsis, status, currency, full_price_minor)
  values (
    v_novel_id, v_user_id, v_genre_id, trim(p_title),
    coalesce(nullif(v_slug_base,''),'novel') || '-' || substr(replace(v_novel_id::text,'-',''),1,8),
    left(coalesce(p_synopsis,''), 5000), 'draft', 'NGN', p_full_price_minor
  );

  insert into public.chapters(novel_id, chapter_number, title, body, word_count, is_sample)
  values (
    v_novel_id, 1, coalesce(nullif(trim(p_chapter_title),''),'Chapter One'), trim(p_chapter_body),
    cardinality(regexp_split_to_array(trim(p_chapter_body), '\s+')), true
  );
  insert into public.chapters(novel_id, chapter_number, title, body, word_count, is_sample)
  values (
    v_novel_id, 2, coalesce(nullif(trim(p_paid_chapter_title),''),'Chapter Two'), trim(p_paid_chapter_body),
    cardinality(regexp_split_to_array(trim(p_paid_chapter_body), '\s+')), false
  );
  return v_novel_id;
end;
$$;
revoke all on function public.create_novel_draft(text,text,text,text,text,bigint,text,text) from public, anon;
grant execute on function public.create_novel_draft(text,text,text,text,text,bigint,text,text) to authenticated;

create or replace function public.get_author_novel_chapters(p_novel_id uuid)
returns table(id uuid, chapter_number integer, title text, body text, word_count integer, is_sample boolean)
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (select 1 from public.novels where id = p_novel_id and author_id = auth.uid()) then
    raise exception 'Novel not found';
  end if;
  return query select c.id,c.chapter_number,c.title,c.body,c.word_count,c.is_sample
    from public.chapters c where c.novel_id = p_novel_id order by c.chapter_number;
end;
$$;
revoke all on function public.get_author_novel_chapters(uuid) from public, anon;
grant execute on function public.get_author_novel_chapters(uuid) to authenticated;

create or replace function public.add_novel_chapter(
  p_novel_id uuid, p_title text, p_body text, p_is_sample boolean default false
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_chapter_id uuid := gen_random_uuid();
  v_number integer;
begin
  if not exists (select 1 from public.novels where id = p_novel_id and author_id = auth.uid()
    and status in ('draft','changes_requested')) then
    raise exception 'Only your unpublished novels can be edited';
  end if;
  if length(trim(coalesce(p_title,''))) < 2 or length(trim(p_title)) > 180
     or length(trim(coalesce(p_body,''))) < 200 or length(p_body) > 200000 then
    raise exception 'Chapter title or text is outside the allowed length';
  end if;
  if p_is_sample and exists (select 1 from public.chapters where novel_id = p_novel_id and is_sample) then
    raise exception 'This novel already has a free sample chapter';
  end if;
  select coalesce(max(chapter_number),0) + 1 into v_number from public.chapters where novel_id = p_novel_id;
  if v_number > 200 then raise exception 'This novel has reached the chapter limit'; end if;
  insert into public.chapters(id,novel_id,chapter_number,title,body,word_count,is_sample)
  values(v_chapter_id,p_novel_id,v_number,trim(p_title),trim(p_body),
    cardinality(regexp_split_to_array(trim(p_body),'\s+')),coalesce(p_is_sample,false));
  return v_chapter_id;
end;
$$;
revoke all on function public.add_novel_chapter(uuid,text,text,boolean) from public, anon;
grant execute on function public.add_novel_chapter(uuid,text,text,boolean) to authenticated;

create or replace function public.request_author_payout(p_amount_minor bigint)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_wallet public.wallets%rowtype;
  v_available bigint;
  v_request_id uuid;
begin
  if v_user_id is null then raise exception 'Authentication required'; end if;
  if p_amount_minor < 50000 then raise exception 'Minimum payout is NGN 500'; end if;
  select * into v_wallet from public.wallets where author_id = v_user_id and currency = 'NGN' and status = 'active' for update;
  if not found then raise exception 'No NGN earnings are available yet'; end if;
  select coalesce(sum(amount_minor),0)
    into v_available from public.wallet_entries where wallet_id = v_wallet.id;
  v_available := v_available - coalesce((
    select sum(amount_minor) from public.payout_requests
    where wallet_id = v_wallet.id and status in ('requested','processing')
  ),0);
  if p_amount_minor > v_available then raise exception 'Payout request exceeds your available balance'; end if;
  insert into public.payout_requests(wallet_id,amount_minor,currency)
    values(v_wallet.id,p_amount_minor,'NGN') returning id into v_request_id;
  return v_request_id;
end;
$$;
revoke all on function public.request_author_payout(bigint) from public, anon;
grant execute on function public.request_author_payout(bigint) to authenticated;

create or replace function public.moderate_novel_submission(
  p_novel_id uuid,
  p_admin_id uuid,
  p_action text,
  p_reason text default ''
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_novel public.novels%rowtype;
  v_submission public.submissions%rowtype;
  v_submission_status public.submission_status;
  v_novel_status public.novel_status;
begin
  if not exists (select 1 from public.user_roles where user_id = p_admin_id and role = 'admin') then
    raise exception 'Admin role required';
  end if;
  if p_action not in ('approve','reject','request_changes') then raise exception 'Invalid moderation action'; end if;
  select * into v_novel from public.novels where id = p_novel_id for update;
  if not found or v_novel.status <> 'pending_review' then raise exception 'Novel is not awaiting review'; end if;
  select * into v_submission from public.submissions
    where novel_id = p_novel_id and status = 'pending_review'
    order by version desc limit 1 for update;
  if not found then raise exception 'Open submission not found'; end if;

  if p_action = 'approve' then
    if v_novel.full_price_minor <= 0
       or not exists (select 1 from public.chapters where novel_id = p_novel_id and is_sample)
       or not exists (select 1 from public.chapters where novel_id = p_novel_id and not is_sample) then
      raise exception 'A published paid novel needs a price, sample, and paid chapter';
    end if;
    v_submission_status := 'approved';
    v_novel_status := 'published';
  elsif p_action = 'reject' then
    v_submission_status := 'rejected';
    v_novel_status := 'rejected';
  else
    v_submission_status := 'changes_requested';
    v_novel_status := 'changes_requested';
  end if;

  update public.submissions set status = v_submission_status, reviewed_by = p_admin_id,
    review_notes = left(coalesce(p_reason,''),2000) where id = v_submission.id;
  update public.novels set status = v_novel_status,
    published_at = case when p_action = 'approve' then now() else published_at end,
    updated_at = now() where id = p_novel_id;
  insert into public.moderation_actions(submission_id,admin_id,action,reason)
    values(v_submission.id,p_admin_id,p_action,left(coalesce(p_reason,''),2000));
end;
$$;
revoke all on function public.moderate_novel_submission(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.moderate_novel_submission(uuid,uuid,text,text) to service_role;

create unique index if not exists one_payout_debit_per_request
  on public.wallet_entries(payout_request_id) where entry_type = 'payout_debit';

create or replace function public.complete_manual_author_payout(
  p_request_id uuid, p_admin_id uuid, p_transfer_reference text
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_request public.payout_requests%rowtype;
  v_wallet public.wallets%rowtype;
  v_balance bigint;
begin
  if not exists (select 1 from public.user_roles where user_id = p_admin_id and role = 'admin') then
    raise exception 'Admin role required';
  end if;
  if length(trim(coalesce(p_transfer_reference,''))) < 3 or length(p_transfer_reference) > 160 then
    raise exception 'Enter the completed bank transfer reference';
  end if;
  select * into v_request from public.payout_requests where id = p_request_id for update;
  if not found then raise exception 'Payout request not found'; end if;
  if v_request.status = 'paid' then return; end if;
  if v_request.status not in ('requested','processing') then raise exception 'Payout request is not payable'; end if;
  select * into v_wallet from public.wallets where id = v_request.wallet_id for update;
  select coalesce(sum(amount_minor),0) into v_balance
    from public.wallet_entries where wallet_id = v_wallet.id;
  v_balance := v_balance - coalesce((
    select sum(amount_minor) from public.payout_requests
    where wallet_id = v_wallet.id and id <> v_request.id and status in ('requested','processing')
  ),0);
  if v_request.amount_minor > v_balance then raise exception 'Author wallet no longer covers this payout'; end if;

  update public.payout_requests set status = 'paid', provider_reference = trim(p_transfer_reference), processed_at = now()
    where id = v_request.id;
  insert into public.wallet_entries(wallet_id,payout_request_id,entry_type,amount_minor)
    values(v_wallet.id,v_request.id,'payout_debit',-v_request.amount_minor)
    on conflict do nothing;
end;
$$;
revoke all on function public.complete_manual_author_payout(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.complete_manual_author_payout(uuid,uuid,text) to service_role;

create or replace function public.finalize_book_purchase(
  p_provider public.payment_provider,
  p_event_id text,
  p_transaction_id uuid,
  p_amount_minor bigint,
  p_currency char(3),
  p_payload jsonb
) returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  t public.transactions%rowtype;
  n public.novels%rowtype;
  v_purchase_id uuid;
  v_wallet_id uuid;
  v_platform_fee bigint;
  v_author_net bigint;
begin
  insert into public.provider_events(provider,event_id,payload)
  values(p_provider,p_event_id,coalesce(p_payload,'{}'::jsonb))
  on conflict(provider,event_id) do nothing;
  if not found then return false; end if;

  select * into t from public.transactions where id = p_transaction_id for update;
  if not found or t.kind <> 'book_purchase' or t.provider <> p_provider then
    raise exception 'payment transaction mismatch';
  end if;
  if t.amount_minor <> p_amount_minor or upper(t.currency) <> upper(p_currency) then
    raise exception 'payment amount/currency mismatch';
  end if;
  if t.status = 'paid' then return true; end if;
  if t.related_novel_id is null then raise exception 'purchase has no novel'; end if;

  select * into n from public.novels where id = t.related_novel_id for update;
  if not found or n.status <> 'published' or n.author_id = t.user_id then
    raise exception 'novel is not purchasable';
  end if;
  if n.full_price_minor <> t.amount_minor or upper(n.currency) <> upper(t.currency) then
    raise exception 'novel price changed during checkout';
  end if;

  v_platform_fee := floor(t.amount_minor * 0.20)::bigint;
  v_author_net := t.amount_minor - v_platform_fee;
  insert into public.purchases(
    buyer_id, novel_id, transaction_id, author_id, gross_minor,
    platform_fee_minor, author_net_minor, currency
  ) values (
    t.user_id, n.id, t.id, n.author_id, t.amount_minor,
    v_platform_fee, v_author_net, upper(t.currency)
  ) returning id into v_purchase_id;

  insert into public.wallets(author_id,currency)
  values(n.author_id,upper(t.currency))
  on conflict(author_id,currency) do update set currency = excluded.currency
  returning id into v_wallet_id;

  insert into public.wallet_entries(wallet_id,purchase_id,entry_type,amount_minor)
  values(v_wallet_id,v_purchase_id,'sale_credit',v_author_net);
  update public.transactions set status = 'paid' where id = t.id;
  return true;
end;
$$;
revoke all on function public.finalize_book_purchase(public.payment_provider,text,uuid,bigint,char,jsonb) from public,anon,authenticated;
grant execute on function public.finalize_book_purchase(public.payment_provider,text,uuid,bigint,char,jsonb) to service_role;
