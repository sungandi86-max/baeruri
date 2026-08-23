create extension if not exists pg_net with schema extensions;

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  device_label text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_used_at timestamptz
);

create index push_subscriptions_member_active_idx
  on public.push_subscriptions (member_id, is_active, updated_at desc);

alter table public.push_subscriptions enable row level security;

create policy "members can read own push subscriptions"
  on public.push_subscriptions for select to authenticated
  using (member_id = public.current_member_id());

create policy "members can create own push subscriptions"
  on public.push_subscriptions for insert to authenticated
  with check (member_id = public.current_member_id() and public.is_approved_member());

create policy "members can update own push subscriptions"
  on public.push_subscriptions for update to authenticated
  using (member_id = public.current_member_id())
  with check (member_id = public.current_member_id() and public.is_approved_member());

create policy "members can delete own push subscriptions"
  on public.push_subscriptions for delete to authenticated
  using (member_id = public.current_member_id());

revoke all on table public.push_subscriptions from anon, authenticated;
grant select, insert, update, delete on table public.push_subscriptions to authenticated;

create table public.push_delivery_log (
  id uuid primary key default gen_random_uuid(),
  notification_id uuid not null references public.notifications(id) on delete cascade,
  subscription_id uuid not null references public.push_subscriptions(id) on delete cascade,
  status text not null default 'processing' check (status in ('processing', 'sent', 'failed', 'expired')),
  provider_status integer,
  error_code text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  delivered_at timestamptz,
  unique (notification_id, subscription_id)
);

create index push_delivery_log_notification_idx
  on public.push_delivery_log (notification_id, created_at desc);

create index push_delivery_log_subscription_idx
  on public.push_delivery_log (subscription_id);

alter table public.push_delivery_log enable row level security;
revoke all on table public.push_delivery_log from anon, authenticated;

create or replace function public.queue_web_push_delivery()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  dispatch_url text;
begin
  if new.type not in (
    'court_match_assigned',
    'court_match_player_added',
    'court_queue_top4',
    'announcement_published'
  ) then
    return new;
  end if;

  begin
    select decrypted_secret into dispatch_url
    from vault.decrypted_secrets
    where name = 'web_push_dispatch_url'
    limit 1;

    if nullif(dispatch_url, '') is null then
      return new;
    end if;

    perform net.http_post(
      url := dispatch_url,
      headers := jsonb_build_object('Content-Type', 'application/json'),
      body := jsonb_build_object('notification_id', new.id),
      timeout_milliseconds := 5000
    );
  exception
    when others then
      raise warning 'web push dispatch enqueue failed for notification %: %', new.id, sqlerrm;
  end;

  return new;
end;
$function$;

revoke execute on function public.queue_web_push_delivery() from public;
revoke execute on function public.queue_web_push_delivery() from anon, authenticated;

create trigger notifications_queue_web_push
  after insert on public.notifications
  for each row
  execute function public.queue_web_push_delivery();
