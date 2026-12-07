-- Общие материалы для друзей (с 07.12.2026).
-- У каждого друга своя копия записей хозяина (master). Как только у хозяина
-- что-то меняется, триггер сразу переносит это друзьям. Прогресс друга
-- (выучено, повтор, решённые задачи, сделанная домашка, фото, шаги маршрута,
-- места тем на карте) и его собственные записи остаются.
-- Добавить друга (из SQL Editor; с сайта эти функции недоступны):
--   select public.share_add_friend('<id хозяина>', '<id друга>');
-- Убрать друга из рассылки (его записи останутся): delete from public.share_friends where friend = '<id друга>';
-- Разослать всё заново: select public.share_resync();

drop function if exists public.share_copy(uuid, uuid);

create table if not exists public.share_friends (
  friend uuid primary key references auth.users (id) on delete cascade,
  master uuid not null references auth.users (id) on delete cascade,
  check (friend <> master)
);
alter table public.share_friends enable row level security;
revoke all on public.share_friends from anon, authenticated;

-- Поля пункта, которые у каждого свои.
create or replace function public.share_prog() returns text[]
language sql immutable set search_path = '' as $$ select array['learned', 'rep', 'solved', 'photos', 'done'] $$;

-- Запись без личного: так сравниваем, поменялось ли что-то для друзей.
create or replace function public.share_strip(p_path text, d jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select case
    when d is null then null
    when p_path like 'topics/%' then d - 'steps' - 'pos'
    else (d - 'items') || jsonb_build_object('items', coalesce((
      select jsonb_object_agg(i.key, case when jsonb_typeof(i.value) = 'object' then i.value - public.share_prog() else i.value end)
      from jsonb_each(coalesce(d -> 'items', '{}'::jsonb)) i), '{}'::jsonb))
  end
$$;

-- Запись хозяина src + запись друга cur → новая запись друга.
create or replace function public.share_merge(p_path text, src jsonb, cur jsonb, removed text[]) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare res jsonb; prog text[] := public.share_prog();
begin
  if p_path like 'topics/%' then
    res := src || jsonb_build_object(
      'steps', coalesce(cur -> 'steps', (select coalesce(jsonb_object_agg(k, false), '{}'::jsonb)
                                           from jsonb_object_keys(coalesce(src -> 'steps', '{}'::jsonb)) k)),
      'links', coalesce(cur -> 'links', '{}'::jsonb) || coalesce(src -> 'links', '{}'::jsonb));
    if cur ? 'pos' then res := res || jsonb_build_object('pos', cur -> 'pos'); end if;
    return res;
  end if;
  return (src - 'items') || jsonb_build_object('items',
    coalesce((select jsonb_object_agg(i.key, i.value) from jsonb_each(coalesce(cur -> 'items', '{}'::jsonb)) i
               where not (coalesce(src -> 'items', '{}'::jsonb) ? i.key) and not (i.key = any(coalesce(removed, '{}')))), '{}'::jsonb)
    || coalesce((select jsonb_object_agg(i.key, case
           when jsonb_typeof(i.value) <> 'object' then i.value
           else (i.value - prog) || coalesce((select jsonb_object_agg(p.key, p.value) from jsonb_each(
                  case when jsonb_typeof(cur -> 'items' -> i.key) = 'object' then cur -> 'items' -> i.key else '{}'::jsonb end) p
                  where p.key = any(prog)), '{}'::jsonb)
         end)
         from jsonb_each(coalesce(src -> 'items', '{}'::jsonb)) i), '{}'::jsonb));
end $$;

create or replace function public.share_apply(dst uuid, p_path text, src jsonb, removed text[]) returns void
language plpgsql security definer set search_path = '' as $$
declare cur jsonb; res jsonb;
begin
  select d.data into cur from public.docs d where d.owner = dst and d.path = p_path for update;
  res := public.share_merge(p_path, src, cur, removed);
  if cur is distinct from res then
    insert into public.docs (owner, path, data) values (dst, p_path, res)
      on conflict (owner, path) do update set data = excluded.data;
  end if;
end $$;

create or replace function public.share_sync() returns trigger
language plpgsql security definer set search_path = '' as $$
declare f uuid; removed text[];
begin
  if tg_op = 'DELETE' then
    delete from public.docs d using public.share_friends s
     where s.master = old.owner and d.owner = s.friend and d.path = old.path;
    return null;
  end if;
  if not exists (select 1 from public.share_friends s where s.master = new.owner) then return null; end if;
  if tg_op = 'UPDATE' then
    if public.share_strip(old.path, old.data) is not distinct from public.share_strip(new.path, new.data) then return null; end if;
    select array_agg(k) into removed from jsonb_object_keys(coalesce(old.data -> 'items', '{}'::jsonb)) k
     where not (coalesce(new.data -> 'items', '{}'::jsonb) ? k);
  end if;
  for f in select s.friend from public.share_friends s where s.master = new.owner loop
    perform public.share_apply(f, new.path, new.data, removed);
  end loop;
  return null;
end $$;

drop trigger if exists share_sync on public.docs;
create trigger share_sync after insert or update or delete on public.docs
  for each row execute function public.share_sync();

create or replace function public.share_add_friend(p_master uuid, p_friend uuid) returns int
language plpgsql security definer set search_path = '' as $$
declare r record; n int := 0;
begin
  insert into public.share_friends (friend, master) values (p_friend, p_master)
    on conflict (friend) do update set master = excluded.master;
  for r in select d.path, d.data from public.docs d where d.owner = p_master loop
    perform public.share_apply(p_friend, r.path, r.data, null);
    n := n + 1;
  end loop;
  return n;
end $$;

create or replace function public.share_resync() returns int
language plpgsql security definer set search_path = '' as $$
declare s record; n int := 0;
begin
  for s in select * from public.share_friends loop
    n := n + public.share_add_friend(s.master, s.friend);
  end loop;
  return n;
end $$;

revoke execute on function public.share_prog(), public.share_strip(text, jsonb), public.share_merge(text, jsonb, jsonb, text[]),
  public.share_apply(uuid, text, jsonb, text[]), public.share_sync(), public.share_add_friend(uuid, uuid), public.share_resync()
  from public, anon, authenticated;
