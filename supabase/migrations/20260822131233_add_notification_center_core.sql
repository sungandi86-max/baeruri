create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_member_id uuid not null references public.members(id) on delete cascade,
  actor_member_id uuid references public.members(id) on delete set null,
  type text not null,
  title text not null,
  message text,
  target_type text,
  target_id uuid,
  target_route text,
  metadata jsonb not null default '{}'::jsonb,
  dedupe_key text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists notifications_recipient_created_idx
  on public.notifications (recipient_member_id, created_at desc);
create index if not exists notifications_recipient_read_idx
  on public.notifications (recipient_member_id, read_at);
create unique index if not exists notifications_dedupe_key_uidx
  on public.notifications (dedupe_key)
  where dedupe_key is not null;

alter table public.notifications enable row level security;

drop policy if exists notifications_select_own on public.notifications;
create policy notifications_select_own
  on public.notifications for select
  to authenticated
  using (recipient_member_id = public.current_member_id());

drop policy if exists notifications_update_own on public.notifications;
create policy notifications_update_own
  on public.notifications for update
  to authenticated
  using (recipient_member_id = public.current_member_id())
  with check (recipient_member_id = public.current_member_id());

revoke all on public.notifications from anon;
revoke all on public.notifications from authenticated;
grant select on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;

create or replace function public.create_member_notification(
  target_recipient_member_id uuid,
  notification_type text,
  notification_title text,
  notification_message text default null,
  notification_target_route text default null,
  notification_target_type text default null,
  notification_target_id uuid default null,
  notification_metadata jsonb default '{}'::jsonb,
  notification_dedupe_key text default null,
  notification_actor_member_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  created_id uuid;
begin
  if target_recipient_member_id is null then
    return null;
  end if;

  insert into public.notifications (
    recipient_member_id, actor_member_id, type, title, message,
    target_route, target_type, target_id, metadata, dedupe_key
  ) values (
    target_recipient_member_id, notification_actor_member_id,
    notification_type, notification_title, notification_message,
    notification_target_route, notification_target_type,
    notification_target_id, coalesce(notification_metadata, '{}'::jsonb),
    notification_dedupe_key
  )
  on conflict (dedupe_key) where dedupe_key is not null do nothing
  returning id into created_id;

  return created_id;
end;
$$;

revoke all on function public.create_member_notification(uuid,text,text,text,text,text,uuid,jsonb,text,uuid) from public, anon, authenticated;

create or replace function public.notify_baeruri_operators(
  notification_type text,
  notification_title text,
  notification_message text default null,
  notification_target_route text default null,
  notification_target_type text default null,
  notification_target_id uuid default null,
  notification_metadata jsonb default '{}'::jsonb,
  notification_dedupe_prefix text default null,
  notification_actor_member_id uuid default null
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  operator_row record;
  created_count integer := 0;
  new_id uuid;
begin
  for operator_row in
    select m.id
    from public.members m
    where m.approval_status = 'approved'
      and m.status = 'active'
      and m.role in ('operator','representative_operator')
  loop
    new_id := public.create_member_notification(
      operator_row.id,
      notification_type,
      notification_title,
      notification_message,
      notification_target_route,
      notification_target_type,
      notification_target_id,
      notification_metadata,
      case when notification_dedupe_prefix is null then null else notification_dedupe_prefix || ':' || operator_row.id::text end,
      notification_actor_member_id
    );
    if new_id is not null then
      created_count := created_count + 1;
    end if;
  end loop;
  return created_count;
end;
$$;

revoke all on function public.notify_baeruri_operators(text,text,text,text,text,uuid,jsonb,text,uuid) from public, anon, authenticated;

create or replace function public.mark_notification_read(target_notification_id uuid)
returns public.notifications
language plpgsql
security definer
set search_path = ''
as $$
declare
  result_row public.notifications;
  current_member uuid;
begin
  current_member := public.current_member_id();
  if current_member is null then
    raise exception 'approved member required';
  end if;

  update public.notifications
  set read_at = coalesce(read_at, now())
  where id = target_notification_id
    and recipient_member_id = current_member
  returning * into result_row;

  if result_row.id is null then
    raise exception 'notification not found';
  end if;

  return result_row;
end;
$$;

grant execute on function public.mark_notification_read(uuid) to authenticated;

create or replace function public.mark_all_notifications_read()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_member uuid;
  affected integer;
begin
  current_member := public.current_member_id();
  if current_member is null then
    raise exception 'approved member required';
  end if;

  update public.notifications
  set read_at = now()
  where recipient_member_id = current_member
    and read_at is null;
  get diagnostics affected = row_count;
  return affected;
end;
$$;

grant execute on function public.mark_all_notifications_read() to authenticated;

create or replace function public.notify_operators_on_member_signup()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.approval_status = 'pending' then
    perform public.notify_baeruri_operators(
      'join_request_created',
      '새 가입 신청이 들어왔어요',
      coalesce(nullif(btrim(new.name), ''), '새 회원') || '님이 배루리 가입을 신청했어요.',
      '가입신청',
      'member',
      new.id,
      jsonb_build_object('member_id', new.id),
      'join-request:' || new.id::text,
      new.id
    );
  end if;
  return new;
end;
$$;

revoke all on function public.notify_operators_on_member_signup() from public, anon, authenticated;

drop trigger if exists members_notify_signup on public.members;
create trigger members_notify_signup
after insert on public.members
for each row execute function public.notify_operators_on_member_signup();

create or replace function public.approve_member(target_member_id uuid, target_member_type text)
returns public.members
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_member public.members;
  updated_member public.members;
  actor_id uuid;
begin
  if not public.is_baeruri_operator() then
    raise exception 'operator permission required';
  end if;
  actor_id := public.current_member_id();

  if target_member_type not in ('guest', 'sponsor', 'non_sponsor') then
    raise exception 'invalid member type';
  end if;

  select * into target_member
  from public.members
  where id = target_member_id and approval_status = 'pending'
  for update;

  if target_member.id is null then
    raise exception 'pending member not found';
  end if;

  if nullif(btrim(target_member.name), '') is null
    or target_member.birth_date is null
    or target_member.birth_year <> extract(year from target_member.birth_date)::integer
    or target_member.gender not in ('female', 'male')
    or target_member.level not in ('S', 'A', 'B', 'C', 'D', 'E')
    or nullif(btrim(target_member.avatar_path), '') is null then
    raise exception 'complete member profile required';
  end if;

  update public.members
  set approval_status = 'approved',
      member_type = target_member_type,
      sponsor_type = case when target_member_type in ('sponsor','non_sponsor') then target_member_type else null end,
      approved_at = now(),
      updated_at = now()
  where id = target_member.id
  returning * into updated_member;

  perform public.create_member_notification(
    updated_member.id,
    'member_approved',
    '배루리 가입이 승인되었어요',
    '이제 배루리 앱을 이용할 수 있어요.',
    '홈',
    'member',
    updated_member.id,
    jsonb_build_object('member_type', updated_member.member_type),
    'member-approved:' || updated_member.id::text,
    actor_id
  );

  return updated_member;
end;
$$;

grant execute on function public.approve_member(uuid,text) to authenticated;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'notifications'
  ) then
    alter publication supabase_realtime add table public.notifications;
  end if;
end $$;
