-- Копия тем и конспектов хозяина другу, без прогресса хозяина.
-- Запускать можно повторно (после новых тем): у друга остаются его отметки
-- «выучено», повтор, решённые задачи, фото, шаги маршрута, места тем на карте
-- и его собственные записи; новое и исправленное от хозяина добавляется.
-- Вызывать только из SQL Editor (с сайта эта функция недоступна):
--   select * from public.share_copy('<id хозяина>', '<id друга>');
create or replace function public.share_copy(src uuid, dst uuid)
returns table (doc text, action text)
language plpgsql security definer set search_path = '' as $$
declare
  r record;
  cur jsonb;
  res jsonb;
  prog constant text[] := array['learned', 'rep', 'solved', 'photos'];
begin
  if src = dst then raise exception 'src = dst'; end if;
  if not exists (select 1 from auth.users u where u.id = dst) then raise exception 'нет такого пользователя'; end if;
  for r in select d.path, d.data from public.docs d where d.owner = src order by d.path loop
    select d.data into cur from public.docs d where d.owner = dst and d.path = r.path;
    if r.path like 'topics/%' then
      res := jsonb_set(r.data, '{steps}', coalesce(cur -> 'steps',
        (select coalesce(jsonb_object_agg(k, false), '{}'::jsonb) from jsonb_object_keys(coalesce(r.data -> 'steps', '{}'::jsonb)) k)));
      if cur ? 'pos' then res := jsonb_set(res, '{pos}', cur -> 'pos'); end if;
    else
      res := (r.data - 'items') || jsonb_build_object('items',
        coalesce((select jsonb_object_agg(i.key, i.value) from jsonb_each(coalesce(cur -> 'items', '{}'::jsonb)) i
                   where not (coalesce(r.data -> 'items', '{}'::jsonb) ? i.key)), '{}'::jsonb)
        || coalesce((select jsonb_object_agg(i.key,
                (i.value - prog) || coalesce((select jsonb_object_agg(p.key, p.value)
                   from jsonb_each(cur -> 'items' -> i.key) p where p.key = any(prog)), '{}'::jsonb))
             from jsonb_each(coalesce(r.data -> 'items', '{}'::jsonb)) i), '{}'::jsonb));
    end if;
    insert into public.docs (owner, path, data) values (dst, r.path, res)
      on conflict (owner, path) do update set data = excluded.data;
    doc := r.path; action := case when cur is null then 'new' else 'updated' end;
    return next;
  end loop;
end $$;
revoke execute on function public.share_copy(uuid, uuid) from public, anon, authenticated;
