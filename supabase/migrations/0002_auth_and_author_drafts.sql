-- Run after 0001_marketplace.sql in the Supabase SQL editor or with Supabase CLI.
-- New accounts begin as readers. The only client-callable role upgrade is to author.
insert into public.genres(name,slug) values
  ('Contemporary Fiction','contemporary-fiction'),
  ('Romance','romance'),
  ('Mystery & Thriller','mystery-thriller'),
  ('Fantasy','fantasy'),
  ('Science Fiction','science-fiction'),
  ('Young Adult','young-adult'),
  ('Literary Fiction','literary-fiction'),
  ('Horror','horror')
on conflict (slug) do nothing;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.user_profiles(id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'display_name',''))
  on conflict (id) do nothing;
  insert into public.user_roles(user_id, role)
  values (new.id, 'reader')
  on conflict (user_id, role) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_myvel on auth.users;
create trigger on_auth_user_created_myvel
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

create or replace function public.become_author(p_pen_name text, p_rights_accepted boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare v_user_id uuid := auth.uid();
begin
  if v_user_id is null then raise exception 'Authentication required'; end if;
  if not coalesce(p_rights_accepted, false) then raise exception 'Rights declaration must be accepted'; end if;
  if length(trim(coalesce(p_pen_name,''))) < 2 or length(trim(p_pen_name)) > 80 then
    raise exception 'Writer name must be between 2 and 80 characters';
  end if;

  insert into public.author_profiles(user_id, pen_name, rights_accepted_at)
  values (v_user_id, trim(p_pen_name), now())
  on conflict (user_id) do update
    set pen_name = excluded.pen_name,
        rights_accepted_at = now();

  insert into public.user_roles(user_id, role) values (v_user_id, 'author')
  on conflict (user_id, role) do nothing;
end;
$$;
revoke all on function public.become_author(text,boolean) from public, anon;
grant execute on function public.become_author(text,boolean) to authenticated;

create or replace function public.create_novel_draft(
  p_title text,
  p_genre_slug text,
  p_synopsis text,
  p_chapter_title text,
  p_chapter_body text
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
  select id into v_genre_id from public.genres where slug = p_genre_slug;
  if v_genre_id is null then raise exception 'Choose a valid genre'; end if;

  v_slug_base := trim(both '-' from regexp_replace(lower(trim(p_title)), '[^a-z0-9]+', '-', 'g'));
  insert into public.novels(id, author_id, genre_id, title, slug, synopsis, status)
  values (
    v_novel_id, v_user_id, v_genre_id, trim(p_title),
    coalesce(nullif(v_slug_base,''),'novel') || '-' || substr(replace(v_novel_id::text,'-',''),1,8),
    left(coalesce(p_synopsis,''), 5000), 'draft'
  );

  if length(trim(coalesce(p_chapter_body,''))) > 0 then
    insert into public.chapters(novel_id, chapter_number, title, body, word_count, is_sample)
    values (
      v_novel_id, 1, coalesce(nullif(trim(p_chapter_title),''),'Chapter One'), trim(p_chapter_body),
      cardinality(regexp_split_to_array(trim(p_chapter_body), '\s+')), true
    );
  end if;
  return v_novel_id;
end;
$$;
revoke all on function public.create_novel_draft(text,text,text,text,text) from public, anon;
grant execute on function public.create_novel_draft(text,text,text,text,text) to authenticated;
