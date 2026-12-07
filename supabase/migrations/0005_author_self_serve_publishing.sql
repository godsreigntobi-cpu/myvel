-- Metadata needed to present independent books and private manuscript uploads.
alter table public.novels add column if not exists author_pen_name text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('novel-covers', 'novel-covers', true, 5242880, array['image/jpeg','image/png','image/webp']),
  ('manuscripts', 'manuscripts', false, 26214400, array['application/epub+zip','application/vnd.openxmlformats-officedocument.wordprocessingml.document','text/plain'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "public cover images are readable" on storage.objects;
create policy "public cover images are readable" on storage.objects
  for select to anon, authenticated using (bucket_id = 'novel-covers');

-- Uploads are performed by the authenticated server route with the service role.
-- No browser policy is granted for manuscript objects, so raw source files stay private.
