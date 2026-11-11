-- Meeting-scoped text chat. All reads and writes are RPC-only; Realtime carries
-- opaque invalidations, never message content or participant identity.
create schema if not exists baeruri_chat_private;
revoke all on schema baeruri_chat_private from public, anon, authenticated;

create or replace function baeruri_chat_private.current_time()
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $function$
  select clock_timestamp()
$function$;

create table public.meeting_chat_messages (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references public.saturday_meetings(id) on delete cascade,
  sender_auth_user_id uuid not null references auth.users(id) on delete cascade,
  sender_member_id uuid references public.members(id) on delete set null,
  sender_display_name text not null check (char_length(sender_display_name) between 1 and 80),
  body text not null check (btrim(body) <> ''),
  body_length integer generated always as (char_length(body)) stored,
  check (body_length <= 1000 and body_length >= 1),
  message_kind text not null default 'message' check (message_kind in ('message', 'announcement')),
  client_message_id uuid not null,
  created_at timestamptz not null default clock_timestamp(),
  deleted_at timestamptz,
  deleted_by uuid references public.members(id) on delete set null,
  unique (meeting_id, sender_auth_user_id, client_message_id)
);
create index meeting_chat_messages_page_idx
  on public.meeting_chat_messages (meeting_id, created_at desc, id desc);
create index meeting_chat_messages_sender_rate_idx
  on public.meeting_chat_messages (sender_auth_user_id, created_at desc);

create table public.meeting_chat_read_states (
  meeting_id uuid not null references public.saturday_meetings(id) on delete cascade,
  auth_user_id uuid not null references auth.users(id) on delete cascade,
  last_read_at timestamptz not null default '-infinity'::timestamptz,
  updated_at timestamptz not null default clock_timestamp(),
  primary key (meeting_id, auth_user_id)
);

alter table public.meeting_chat_messages enable row level security;
alter table public.meeting_chat_read_states enable row level security;
alter table public.meeting_chat_messages force row level security;
alter table public.meeting_chat_read_states force row level security;
revoke all on table public.meeting_chat_messages from public, anon, authenticated;
revoke all on table public.meeting_chat_read_states from public, anon, authenticated;

create trigger baeruri_client_write_contract
before insert or update or delete or truncate on public.meeting_chat_messages
for each statement execute function public.guard_client_table_write();
create trigger baeruri_client_write_contract
before insert or update or delete or truncate on public.meeting_chat_read_states
for each statement execute function public.guard_client_table_write();

create or replace function baeruri_chat_private.meeting_window(p_meeting_id uuid)
returns table (
  meeting_start timestamptz,
  meeting_end timestamptz,
  retention_cutoff timestamptz,
  meeting_status text
)
language sql
stable
security definer
set search_path = ''
as $function$
  select
    (m.meeting_date + coalesce(m.start_time, time '00:00')) at time zone 'Asia/Seoul',
    (m.meeting_date + coalesce(m.end_time, time '23:59:59')
      + case when end_time < start_time then interval '1 day' else interval '0' end)
      at time zone 'Asia/Seoul',
    ((m.meeting_date + coalesce(m.end_time, time '23:59:59')
      + case when end_time < start_time then interval '1 day' else interval '0' end)
      at time zone 'Asia/Seoul') + interval '24 hours',
    m.status
  from public.saturday_meetings m
  where m.id = p_meeting_id
$function$;

create or replace function baeruri_chat_private.access_for(
  p_meeting_id uuid,
  p_auth_user_id uuid
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  w record;
  now_at timestamptz := baeruri_chat_private.current_time();
  operator_member public.members;
  formal_member public.members;
  guest_member public.members;
  eligible boolean := false;
  guest_gate boolean := false;
  actor_kind text := 'none';
begin
  if p_auth_user_id is null then
    return jsonb_build_object('can_read', false, 'can_write', false, 'reason', 'authentication_required');
  end if;

  select * into w from baeruri_chat_private.meeting_window(p_meeting_id);
  if w.meeting_start is null then
    return jsonb_build_object('can_read', false, 'can_write', false, 'reason', 'meeting_not_found');
  end if;
  if w.meeting_status in ('cancelled', 'canceled') then
    return jsonb_build_object('can_read', false, 'can_write', false, 'reason', 'meeting_cancelled');
  end if;

  select m.* into operator_member
  from public.members m
  where m.auth_user_id = p_auth_user_id
    and m.approval_status = 'approved' and m.status = 'active'
    and m.role in ('operator', 'representative_operator')
  limit 1;
  if operator_member.id is not null then
    eligible := true;
    actor_kind := 'operator';
  end if;

  if not eligible then
    select m.* into formal_member
    from public.members m
    join public.attendance a on a.member_id = m.id
    where m.auth_user_id = p_auth_user_id
      and m.member_type in ('sponsor', 'non_sponsor')
      and m.approval_status = 'approved' and m.status = 'active'
      and a.meeting_id = p_meeting_id and a.attendance_type = 'attending'
    limit 1;
    if formal_member.id is not null then
      eligible := true;
      actor_kind := 'member';
    end if;
  end if;

  if not eligible then
    select m.* into guest_member
    from public.meeting_guest_admissions a
    join public.members m on m.id = a.member_id
    join public.guest_applications ga
      on ga.meeting_id = a.meeting_id and ga.member_id = a.member_id
    join public.attendance at
      on at.meeting_id = a.meeting_id and at.member_id = a.member_id
    where a.auth_user_id = p_auth_user_id and a.meeting_id = p_meeting_id
      and m.guest_meeting_id = p_meeting_id
      and m.member_type = 'guest' and m.approval_status = 'approved' and m.status = 'active'
      and ga.status in ('approved', 'attended')
      and at.attendance_type = 'attending'
    limit 1;
    if guest_member.id is not null then
      eligible := true;
      guest_gate := true;
      actor_kind := 'guest';
    end if;
  end if;

  if not eligible then
    return jsonb_build_object('can_read', false, 'can_write', false, 'reason', 'attendance_required');
  end if;
  if guest_gate and now_at < w.meeting_start - interval '6 hours' then
    return jsonb_build_object('can_read', false, 'can_write', false, 'reason', 'guest_window_not_open', 'opens_at', w.meeting_start - interval '6 hours');
  end if;
  if now_at >= w.retention_cutoff then
    return jsonb_build_object('can_read', false, 'can_write', false, 'reason', 'chat_expired', 'actor_kind', actor_kind);
  end if;
  return jsonb_build_object(
    'can_read', true,
    'can_write', now_at < w.meeting_end,
    'read_only', now_at >= w.meeting_end,
    'reason', case when now_at < w.meeting_end then 'active' else 'meeting_ended' end,
    'actor_kind', actor_kind,
    'meeting_start', w.meeting_start,
    'meeting_end', w.meeting_end,
    'retention_cutoff', w.retention_cutoff
  );
end
$function$;

create or replace function public.get_meeting_chat_access(p_meeting_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $function$
  select baeruri_chat_private.access_for(p_meeting_id, auth.uid())
$function$;

create or replace function public.list_meeting_chat_rooms()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare result jsonb;
begin
  if auth.uid() is null then raise exception 'MEETING_CHAT_AUTH_REQUIRED' using errcode = '42501'; end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'meeting_id', m.id, 'title', m.title, 'meeting_date', m.meeting_date,
    'access', baeruri_chat_private.access_for(m.id, auth.uid())
  ) order by m.meeting_date desc), '[]'::jsonb)
  into result
  from public.saturday_meetings m
  where (baeruri_chat_private.access_for(m.id, auth.uid())->>'can_read')::boolean;
  return result;
end
$function$;

create or replace function public.list_meeting_chat_messages(
  p_meeting_id uuid,
  p_before_created_at text default null,
  p_before_id uuid default null,
  p_limit integer default 50
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare result jsonb; access jsonb;
begin
  if p_limit < 1 or p_limit > 50 then raise exception 'MEETING_CHAT_INVALID_LIMIT' using errcode = '22023'; end if;
  if (p_before_created_at is null) <> (p_before_id is null) then raise exception 'MEETING_CHAT_INVALID_CURSOR' using errcode = '22023'; end if;
  access := baeruri_chat_private.access_for(p_meeting_id, auth.uid());
  if not coalesce((access->>'can_read')::boolean, false) then raise exception 'MEETING_CHAT_ACCESS_DENIED' using errcode = '42501'; end if;
  select coalesce(jsonb_agg(to_jsonb(page_rows) order by page_rows.created_at, page_rows.id), '[]'::jsonb)
  into result
  from (
    select m.id, m.meeting_id,
      case when m.deleted_at is null then m.sender_display_name else null end as sender_display_name,
      case when m.deleted_at is null then m.body else null end as body,
      m.message_kind, m.created_at, m.deleted_at is not null as is_deleted
    from public.meeting_chat_messages m
    where m.meeting_id = p_meeting_id
      and (p_before_created_at is null or (m.created_at, m.id) < (p_before_created_at::timestamptz, p_before_id))
    order by m.created_at desc, m.id desc
    limit p_limit
  ) page_rows;
  return result;
end
$function$;

create or replace function public.send_meeting_chat_message(
  p_meeting_id uuid,
  p_body text,
  p_client_message_id uuid,
  p_message_kind text default 'message'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  access jsonb;
  existing public.meeting_chat_messages;
  saved public.meeting_chat_messages;
  sender public.members;
  locked_meeting_id uuid;
  normalized_body text := btrim(p_body);
  now_at timestamptz;
begin
  if p_client_message_id is null then raise exception 'MEETING_CHAT_CLIENT_ID_REQUIRED' using errcode = '22023'; end if;
  if p_body is null or char_length(normalized_body) < 1 or char_length(normalized_body) > 1000 then
    raise exception 'MEETING_CHAT_INVALID_BODY' using errcode = '22023';
  end if;
  if p_message_kind is null or p_message_kind not in ('message', 'announcement') then
    raise exception 'MEETING_CHAT_INVALID_KIND' using errcode = '22023';
  end if;
  if auth.uid() is null then raise exception 'MEETING_CHAT_AUTH_REQUIRED' using errcode = '42501'; end if;

  -- Serialize every accepted/retried send for one Auth identity before both
  -- authorization, idempotency and rate accounting. A queued request therefore
  -- rechecks revocation and meeting-end boundaries after acquiring the lock.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('baeruri.meeting_chat.sender.' || auth.uid()::text, 0)
  );
  -- Existing guest decisions and attendance mutations lock the meeting first.
  -- They never acquire this sender lock, so sender -> meeting cannot form a
  -- cycle. The canonical row lock conflicts with their meeting UPDATE lock.
  select m.id into locked_meeting_id
  from public.saturday_meetings m
  where m.id = p_meeting_id
  for no key update;
  if locked_meeting_id is null then raise exception 'MEETING_CHAT_MEETING_NOT_FOUND' using errcode = 'P0002'; end if;
  now_at := baeruri_chat_private.current_time();
  access := baeruri_chat_private.access_for(p_meeting_id, auth.uid());
  if not coalesce((access->>'can_read')::boolean, false) then raise exception 'MEETING_CHAT_ACCESS_DENIED' using errcode = '42501'; end if;
  if not coalesce((access->>'can_write')::boolean, false) then raise exception 'MEETING_CHAT_READ_ONLY' using errcode = '55000'; end if;
  if p_message_kind = 'announcement' and access->>'actor_kind' <> 'operator' then
    raise exception 'MEETING_CHAT_OPERATOR_REQUIRED' using errcode = '42501';
  end if;

  select * into existing from public.meeting_chat_messages
  where meeting_id = p_meeting_id and sender_auth_user_id = auth.uid()
    and client_message_id = p_client_message_id;
  if existing.id is not null then
    if existing.body <> normalized_body or existing.message_kind <> p_message_kind then
      raise exception 'MEETING_CHAT_IDEMPOTENCY_CONFLICT' using errcode = 'PT409';
    end if;
    return jsonb_build_object('id', existing.id, 'created_at', existing.created_at, 'message_kind', existing.message_kind);
  end if;

  if (select count(*) from public.meeting_chat_messages
      where sender_auth_user_id = auth.uid() and created_at > now_at - interval '10 seconds') >= 5 then
    raise exception 'MEETING_CHAT_RATE_LIMITED' using errcode = 'PT429';
  end if;

  select m.* into sender from public.members m
  where m.auth_user_id = auth.uid() and m.approval_status = 'approved' and m.status = 'active'
  order by (m.role in ('operator', 'representative_operator')) desc limit 1;
  if sender.id is null then
    select m.* into sender from public.meeting_guest_admissions a
    join public.members m on m.id = a.member_id
    where a.auth_user_id = auth.uid() and a.meeting_id = p_meeting_id limit 1;
  end if;
  if sender.id is null then raise exception 'MEETING_CHAT_SENDER_NOT_FOUND' using errcode = '42501'; end if;

  insert into public.meeting_chat_messages(
    meeting_id, sender_auth_user_id, sender_member_id, sender_display_name,
    body, message_kind, client_message_id, created_at
  ) values (
    p_meeting_id, auth.uid(), sender.id, sender.name,
    normalized_body, p_message_kind, p_client_message_id, now_at
  ) returning * into saved;
  return jsonb_build_object('id', saved.id, 'created_at', saved.created_at, 'message_kind', saved.message_kind);
end
$function$;

create or replace function public.mark_meeting_chat_read(
  p_meeting_id uuid,
  p_last_read_at text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare access jsonb; saved public.meeting_chat_read_states; bounded timestamptz;
begin
  access := baeruri_chat_private.access_for(p_meeting_id, auth.uid());
  if not coalesce((access->>'can_read')::boolean, false) then raise exception 'MEETING_CHAT_ACCESS_DENIED' using errcode = '42501'; end if;
  if p_last_read_at is null then raise exception 'MEETING_CHAT_READ_CURSOR_REQUIRED' using errcode = '22023'; end if;
  bounded := least(p_last_read_at::timestamptz, baeruri_chat_private.current_time());
  insert into public.meeting_chat_read_states(meeting_id, auth_user_id, last_read_at, updated_at)
  values(p_meeting_id, auth.uid(), bounded, baeruri_chat_private.current_time())
  on conflict (meeting_id, auth_user_id) do update
    set last_read_at = greatest(public.meeting_chat_read_states.last_read_at, excluded.last_read_at),
        updated_at = baeruri_chat_private.current_time()
  returning * into saved;
  return jsonb_build_object('meeting_id', saved.meeting_id, 'last_read_at', saved.last_read_at);
end
$function$;

create or replace function public.get_meeting_chat_unread_count(p_meeting_id uuid)
returns integer
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare access jsonb; result integer;
begin
  access := baeruri_chat_private.access_for(p_meeting_id, auth.uid());
  if not coalesce((access->>'can_read')::boolean, false) then raise exception 'MEETING_CHAT_ACCESS_DENIED' using errcode = '42501'; end if;
  select count(*)::integer into result
  from public.meeting_chat_messages m
  where m.meeting_id = p_meeting_id and m.deleted_at is null
    and m.sender_auth_user_id <> auth.uid()
    and m.created_at > coalesce((select r.last_read_at from public.meeting_chat_read_states r
      where r.meeting_id = p_meeting_id and r.auth_user_id = auth.uid()), '-infinity'::timestamptz);
  return result;
end
$function$;

create or replace function public.delete_meeting_chat_message(
  p_meeting_id uuid,
  p_message_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare access jsonb;
begin
  access := baeruri_chat_private.access_for(p_meeting_id, auth.uid());
  if access->>'actor_kind' <> 'operator' or not coalesce((access->>'can_read')::boolean, false) then
    raise exception 'MEETING_CHAT_OPERATOR_REQUIRED' using errcode = '42501';
  end if;
  update public.meeting_chat_messages
  set deleted_at = coalesce(deleted_at, baeruri_chat_private.current_time()),
      deleted_by = coalesce(deleted_by, public.current_member_id())
  where id = p_message_id and meeting_id = p_meeting_id;
  if not found then raise exception 'MEETING_CHAT_MESSAGE_NOT_FOUND' using errcode = 'P0002'; end if;
end
$function$;

create or replace function public.purge_expired_meeting_chats()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare read_count integer := 0; message_count integer := 0; now_at timestamptz := baeruri_chat_private.current_time();
begin
  delete from public.meeting_chat_read_states r
  using public.saturday_meetings m
  where r.meeting_id = m.id
    and now_at >= ((m.meeting_date + coalesce(m.end_time, time '23:59:59')
      + case when end_time < start_time then interval '1 day' else interval '0' end)
      at time zone 'Asia/Seoul') + interval '24 hours';
  get diagnostics read_count = row_count;
  delete from public.meeting_chat_messages c
  using public.saturday_meetings m
  where c.meeting_id = m.id
    and now_at >= ((m.meeting_date + coalesce(m.end_time, time '23:59:59')
      + case when end_time < start_time then interval '1 day' else interval '0' end)
      at time zone 'Asia/Seoul') + interval '24 hours';
  get diagnostics message_count = row_count;
  return jsonb_build_object('messages_deleted', message_count, 'read_states_deleted', read_count);
end
$function$;

create or replace function baeruri_chat_private.broadcast_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare target_meeting uuid := coalesce(new.meeting_id, old.meeting_id);
begin
  perform realtime.send(
    jsonb_build_object('meeting_id', target_meeting, 'event', lower(tg_op)),
    'meeting_chat_changed',
    'meeting:' || target_meeting::text || ':chat',
    true
  );
  return coalesce(new, old);
end
$function$;

create or replace function baeruri_chat_private.topic_meeting_id(p_topic text)
returns uuid
language plpgsql
immutable
security definer
set search_path = ''
as $function$
begin
  if p_topic !~ '^meeting:[0-9a-fA-F-]{36}:chat$' then return null; end if;
  return split_part(p_topic, ':', 2)::uuid;
exception when invalid_text_representation then
  return null;
end
$function$;

-- Narrow policy-safe wrapper: authenticated callers learn only whether their
-- current Auth identity may receive an opaque invalidation for this topic.
-- Private schema/functions remain inaccessible to client roles.
create or replace function public.can_receive_meeting_chat_realtime(p_topic text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select auth.uid() is not null
    and coalesce((baeruri_chat_private.access_for(
      baeruri_chat_private.topic_meeting_id(p_topic), auth.uid()
    )->>'can_read')::boolean, false)
$function$;

create trigger meeting_chat_broadcast
after insert or update or delete on public.meeting_chat_messages
for each row execute function baeruri_chat_private.broadcast_change();

create or replace function baeruri_chat_private.send_access_invalidation(p_meeting_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if p_meeting_id is null then return; end if;
  perform realtime.send(
    jsonb_build_object('meeting_id', p_meeting_id, 'event', 'access_changed'),
    'meeting_chat_changed',
    'meeting:' || p_meeting_id::text || ':chat',
    true
  );
end
$function$;

create or replace function baeruri_chat_private.broadcast_eligibility_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare target_meeting uuid;
begin
  if tg_table_name = 'saturday_meetings' then
    target_meeting := case when tg_op = 'DELETE' then old.id else new.id end;
  else
    target_meeting := case when tg_op = 'DELETE' then old.meeting_id else new.meeting_id end;
  end if;
  if target_meeting is not null then
    perform realtime.send(
      jsonb_build_object('meeting_id', target_meeting, 'event', 'access_changed'),
      'meeting_chat_changed',
      'meeting:' || target_meeting::text || ':chat',
      true
    );
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end
$function$;

create or replace function baeruri_chat_private.broadcast_member_access_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare target_meeting uuid; target_member uuid := case when tg_op = 'DELETE' then old.id else new.id end;
begin
  for target_meeting in
    select distinct scoped.meeting_id
    from (
      select a.meeting_id from public.attendance a where a.member_id = target_member
      union
      select g.meeting_id from public.meeting_guest_admissions g where g.member_id = target_member
    ) scoped
  loop
    perform baeruri_chat_private.send_access_invalidation(target_meeting);
  end loop;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end
$function$;

create trigger meeting_chat_meeting_access_invalidation
after update of meeting_date, start_time, end_time, status or delete on public.saturday_meetings
for each row execute function baeruri_chat_private.broadcast_eligibility_change();
create trigger meeting_chat_attendance_access_invalidation
after insert or update or delete on public.attendance
for each row execute function baeruri_chat_private.broadcast_eligibility_change();
create trigger meeting_chat_guest_application_access_invalidation
after insert or update or delete on public.guest_applications
for each row execute function baeruri_chat_private.broadcast_eligibility_change();
create trigger meeting_chat_guest_admission_access_invalidation
after insert or update or delete on public.meeting_guest_admissions
for each row execute function baeruri_chat_private.broadcast_eligibility_change();
create trigger meeting_chat_member_access_invalidation
after update of auth_user_id, role, approval_status, status or delete on public.members
for each row execute function baeruri_chat_private.broadcast_member_access_change();

-- Private Broadcast authorization. The payload itself contains only an opaque
-- meeting identifier and mutation kind; message bodies are fetched via RPC.
drop policy if exists meeting_chat_realtime_receive on realtime.messages;
create policy meeting_chat_realtime_receive
on realtime.messages for select to authenticated
using (
  realtime.messages.extension = 'broadcast'
  and realtime.topic() like 'meeting:%:chat'
  and public.can_receive_meeting_chat_realtime(realtime.topic())
);

revoke all on all functions in schema baeruri_chat_private from public, anon, authenticated;
revoke all on function public.get_meeting_chat_access(uuid) from public, anon, authenticated;
revoke all on function public.list_meeting_chat_rooms() from public, anon, authenticated;
revoke all on function public.list_meeting_chat_messages(uuid,text,uuid,integer) from public, anon, authenticated;
revoke all on function public.send_meeting_chat_message(uuid,text,uuid,text) from public, anon, authenticated;
revoke all on function public.mark_meeting_chat_read(uuid,text) from public, anon, authenticated;
revoke all on function public.get_meeting_chat_unread_count(uuid) from public, anon, authenticated;
revoke all on function public.delete_meeting_chat_message(uuid,uuid) from public, anon, authenticated;
revoke all on function public.purge_expired_meeting_chats() from public, anon, authenticated;
revoke all on function public.can_receive_meeting_chat_realtime(text) from public, anon, authenticated;

grant execute on function public.get_meeting_chat_access(uuid) to authenticated;
grant execute on function public.list_meeting_chat_rooms() to authenticated;
grant execute on function public.list_meeting_chat_messages(uuid,text,uuid,integer) to authenticated;
grant execute on function public.send_meeting_chat_message(uuid,text,uuid,text) to authenticated;
grant execute on function public.mark_meeting_chat_read(uuid,text) to authenticated;
grant execute on function public.get_meeting_chat_unread_count(uuid) to authenticated;
grant execute on function public.delete_meeting_chat_message(uuid,uuid) to authenticated;
grant execute on function public.can_receive_meeting_chat_realtime(text) to authenticated;

-- pg_cron invokes the definer purge function as the database owner. Clients
-- receive no EXECUTE grant.
select cron.schedule(
  'baeruri-purge-expired-meeting-chats',
  '*/15 * * * *',
  'select public.purge_expired_meeting_chats()'
);

notify pgrst, 'reload schema';
