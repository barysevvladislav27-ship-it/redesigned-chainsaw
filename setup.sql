-- «Моя учёба»: настройка базы в Supabase.
-- Скопируй весь этот файл в SQL Editor и нажми Run. Запускать повторно можно: записи не пропадут.

-- 1. Таблица с записями. У каждой записи есть хозяин.
create table if not exists public.docs (
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  path text not null check (path ~ '^(topics|content)/[A-Za-z0-9_-]{1,80}$'),
  data jsonb not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) < 600000),
  updated_at timestamptz not null default now(),
  primary key (owner, path)
);

-- 2. Защита: видеть и менять записи может только их хозяин после входа.
alter table public.docs enable row level security;
drop policy if exists "own docs" on public.docs;
create policy "own docs" on public.docs
  for all to authenticated
  using (owner = (select auth.uid()))
  with check (owner = (select auth.uid()));
revoke all on public.docs from anon, authenticated;
grant select, insert, update, delete on public.docs to authenticated;

-- 3. Время изменения ставит сама база.
create or replace function public.docs_touch() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := clock_timestamp();
  return new;
end $$;
drop trigger if exists docs_touch on public.docs;
create trigger docs_touch before insert or update on public.docs
  for each row execute function public.docs_touch();

-- 4. «Дописать в запись»: вложенные части объединяются, остальное заменяется.
--    Так изменения с телефона и компьютера меньше мешают друг другу.
create or replace function public.jsonb_deep_merge(a jsonb, b jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select case
    when jsonb_typeof(a) = 'object' and jsonb_typeof(b) = 'object' then (
      select coalesce(jsonb_object_agg(k.name,
        case
          when not (b ? k.name) then a -> k.name
          when not (a ? k.name) then b -> k.name
          else public.jsonb_deep_merge(a -> k.name, b -> k.name)
        end), '{}'::jsonb)
      from (select jsonb_object_keys(a) as name union select jsonb_object_keys(b)) as k
    )
    else b
  end
$$;

create or replace function public.merge_doc(p_path text, p_patch jsonb)
returns table (data jsonb, updated_at timestamptz)
language plpgsql security invoker set search_path = '' as $$
begin
  return query
    update public.docs as d
       set data = public.jsonb_deep_merge(d.data, p_patch)
     where d.owner = (select auth.uid()) and d.path = p_path
    returning d.data, d.updated_at;
  if not found then
    raise exception 'no_document' using errcode = 'P0002';
  end if;
end $$;
revoke execute on function public.merge_doc(text, jsonb) from public, anon;
grant execute on function public.merge_doc(text, jsonb) to authenticated;
grant execute on function public.jsonb_deep_merge(jsonb, jsonb) to authenticated;

-- 5. Кнопка «Проверить связь»: отдаёт случайный набор букв и цифр, никаких твоих данных.
create or replace function public.connection_test() returns text
language sql volatile set search_path = '' as $$
  select string_agg(md5(random()::text), '') from generate_series(1, 3000)
$$;
grant execute on function public.connection_test() to anon, authenticated;

-- 6. Фото: закрытое хранилище, у каждого пользователя своя папка.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "own photos read" on storage.objects;
create policy "own photos read" on storage.objects for select to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "own photos add" on storage.objects;
create policy "own photos add" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "own photos delete" on storage.objects;
create policy "own photos delete" on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
