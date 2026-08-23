alter table public.saturday_meetings
  alter column court_count set default 2;

do $$
begin
  if exists (
    select 1
    from public.saturday_meetings as sm
    join public.court_matches as cm on cm.meeting_id = sm.id
    where sm.court_count > 3
      and cm.court_number > 3
      and cm.status in ('waiting', 'playing')
  ) then
    raise exception '4번 이상 코트의 활성 경기를 종료한 뒤 migration을 다시 실행해주세요.';
  end if;
end;
$$;

update public.saturday_meetings
set court_count = 3
where court_count > 3;

alter table public.saturday_meetings
  drop constraint if exists saturday_meetings_court_count_check;

alter table public.saturday_meetings
  add constraint saturday_meetings_court_count_check
  check (court_count between 1 and 3);

create or replace function public.prevent_active_court_count_reduction()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  active_court_number integer;
begin
  if new.court_count < old.court_count then
    select min(cm.court_number)
    into active_court_number
    from public.court_matches as cm
    where cm.meeting_id = new.id
      and cm.court_number > new.court_count
      and cm.status in ('waiting', 'playing');

    if active_court_number is not null then
      raise exception '%번 코트 경기를 종료한 뒤 코트 수를 줄여주세요.', active_court_number;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists saturday_meetings_prevent_active_court_reduction
on public.saturday_meetings;

create trigger saturday_meetings_prevent_active_court_reduction
before update of court_count on public.saturday_meetings
for each row
execute function public.prevent_active_court_count_reduction();

do $$
begin
  if not exists (
    select 1
    from pg_catalog.pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'saturday_meetings'
  ) then
    execute 'alter publication supabase_realtime add table public.saturday_meetings';
  end if;
end;
$$;
