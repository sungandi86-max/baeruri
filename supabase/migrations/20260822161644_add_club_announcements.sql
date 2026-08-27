create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  content text not null check (char_length(btrim(content)) between 1 and 5000),
  audience text not null default 'all' check (audience in ('all','regular','guest')),
  is_pinned boolean not null default false,
  meeting_id uuid references public.saturday_meetings(id) on delete set null,
  author_member_id uuid not null references public.members(id) on delete restrict,
  status text not null default 'published' check (status in ('published','archived')),
  published_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists announcements_status_published_idx
  on public.announcements(status, is_pinned desc, published_at desc);
create index if not exists announcements_audience_idx
  on public.announcements(audience, status, published_at desc);
create index if not exists announcements_meeting_idx
  on public.announcements(meeting_id)
  where meeting_id is not null;

alter table public.announcements enable row level security;

drop policy if exists announcements_select_visible on public.announcements;
create policy announcements_select_visible
on public.announcements
for select
to authenticated
using (
  public.is_baeruri_operator()
  or (
    status = 'published'
    and public.is_approved_member()
    and (
      audience = 'all'
      or (audience = 'regular' and exists (
        select 1 from public.members m
        where m.id = public.current_member_id()
          and m.member_type in ('sponsor','non_sponsor')
      ))
      or (audience = 'guest' and exists (
        select 1 from public.members m
        where m.id = public.current_member_id()
          and m.member_type = 'guest'
      ))
    )
  )
);

revoke insert, update, delete on public.announcements from authenticated;
grant select on public.announcements to authenticated;

create or replace function public.announcement_audience_matches(target_member_id uuid, target_audience text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.members m
    where m.id = target_member_id
      and m.approval_status = 'approved'
      and m.status = 'active'
      and (
        target_audience = 'all'
        or (target_audience = 'regular' and m.member_type in ('sponsor','non_sponsor'))
        or (target_audience = 'guest' and m.member_type = 'guest')
      )
  );
$$;

revoke all on function public.announcement_audience_matches(uuid,text) from public;
grant execute on function public.announcement_audience_matches(uuid,text) to authenticated;

create or replace function public.fanout_announcement_notification(target_announcement_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.announcements;
  inserted_count integer := 0;
  actor_id uuid;
begin
  if not public.is_baeruri_operator() then
    raise exception 'operator permission required';
  end if;

  select * into a
  from public.announcements
  where id = target_announcement_id
  for update;

  if a.id is null then
    raise exception 'announcement not found';
  end if;

  if a.status <> 'published' then
    raise exception 'announcement is not published';
  end if;

  actor_id := public.current_member_id();

  insert into public.notifications (
    recipient_member_id,
    actor_member_id,
    type,
    title,
    message,
    target_type,
    target_id,
    target_route,
    metadata,
    dedupe_key
  )
  select
    m.id,
    actor_id,
    'announcement_published',
    '새 공지사항이 등록되었어요',
    a.title,
    'announcement',
    a.id,
    '공지사항',
    jsonb_build_object('announcement_id', a.id, 'meeting_id', a.meeting_id),
    'announcement:' || a.id::text || ':' || m.id::text
  from public.members m
  where m.approval_status = 'approved'
    and m.status = 'active'
    and (
      a.audience = 'all'
      or (a.audience = 'regular' and m.member_type in ('sponsor','non_sponsor'))
      or (a.audience = 'guest' and m.member_type = 'guest')
    )
  on conflict (dedupe_key) where dedupe_key is not null do nothing;

  get diagnostics inserted_count = row_count;
  return inserted_count;
end;
$$;

revoke all on function public.fanout_announcement_notification(uuid) from public;
grant execute on function public.fanout_announcement_notification(uuid) to authenticated;

create or replace function public.create_announcement(
  announcement_title text,
  announcement_content text,
  announcement_audience text default 'all',
  announcement_is_pinned boolean default false,
  target_meeting_id uuid default null,
  send_notification boolean default false
)
returns public.announcements
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid;
  result_row public.announcements;
begin
  if not public.is_baeruri_operator() then
    raise exception 'operator permission required';
  end if;
  if announcement_audience not in ('all','regular','guest') then
    raise exception 'invalid announcement audience';
  end if;
  actor_id := public.current_member_id();
  if actor_id is null then
    raise exception 'approved operator required';
  end if;

  insert into public.announcements (
    title, content, audience, is_pinned, meeting_id, author_member_id,
    status, published_at, created_at, updated_at
  ) values (
    btrim(announcement_title), btrim(announcement_content), announcement_audience,
    coalesce(announcement_is_pinned,false), target_meeting_id, actor_id,
    'published', now(), now(), now()
  )
  returning * into result_row;

  if coalesce(send_notification,false) or coalesce(announcement_is_pinned,false) then
    perform public.fanout_announcement_notification(result_row.id);
  end if;

  return result_row;
end;
$$;

revoke all on function public.create_announcement(text,text,text,boolean,uuid,boolean) from public;
grant execute on function public.create_announcement(text,text,text,boolean,uuid,boolean) to authenticated;

create or replace function public.update_announcement(
  target_announcement_id uuid,
  announcement_title text,
  announcement_content text,
  announcement_audience text,
  announcement_is_pinned boolean,
  target_meeting_id uuid default null
)
returns public.announcements
language plpgsql
security definer
set search_path = ''
as $$
declare
  result_row public.announcements;
begin
  if not public.is_baeruri_operator() then
    raise exception 'operator permission required';
  end if;
  if announcement_audience not in ('all','regular','guest') then
    raise exception 'invalid announcement audience';
  end if;

  update public.announcements
  set title = btrim(announcement_title),
      content = btrim(announcement_content),
      audience = announcement_audience,
      is_pinned = coalesce(announcement_is_pinned,false),
      meeting_id = target_meeting_id,
      updated_at = now()
  where id = target_announcement_id
  returning * into result_row;

  if result_row.id is null then
    raise exception 'announcement not found';
  end if;
  return result_row;
end;
$$;

revoke all on function public.update_announcement(uuid,text,text,text,boolean,uuid) from public;
grant execute on function public.update_announcement(uuid,text,text,text,boolean,uuid) to authenticated;

create or replace function public.archive_announcement(target_announcement_id uuid)
returns public.announcements
language plpgsql
security definer
set search_path = ''
as $$
declare
  result_row public.announcements;
begin
  if not public.is_baeruri_operator() then
    raise exception 'operator permission required';
  end if;
  update public.announcements
  set status = 'archived',
      is_pinned = false,
      updated_at = now()
  where id = target_announcement_id
  returning * into result_row;
  if result_row.id is null then
    raise exception 'announcement not found';
  end if;
  return result_row;
end;
$$;

revoke all on function public.archive_announcement(uuid) from public;
grant execute on function public.archive_announcement(uuid) to authenticated;
