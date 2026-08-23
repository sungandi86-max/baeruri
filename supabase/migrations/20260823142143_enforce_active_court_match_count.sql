do $$
begin
  if exists (
    select 1
    from public.court_matches as cm
    join public.saturday_meetings as sm on sm.id = cm.meeting_id
    where cm.status in ('waiting', 'playing')
      and cm.court_number > sm.court_count
  ) then
    raise exception '운영 코트 수를 초과한 활성 경기를 종료한 뒤 migration을 다시 실행해주세요.';
  end if;
end;
$$;

create or replace function public.ensure_active_court_match_within_meeting_count()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  meeting_court_count integer;
begin
  if new.status in ('waiting', 'playing') then
    select sm.court_count
    into meeting_court_count
    from public.saturday_meetings as sm
    where sm.id = new.meeting_id
    for update;

    if meeting_court_count is null then
      raise exception '정모 코트 정보를 확인할 수 없어요.';
    end if;

    if new.court_number > meeting_court_count then
      raise exception '현재 운영 코트 수는 %코트예요. 코트 수를 먼저 늘려주세요.', meeting_court_count;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists court_matches_validate_court_count
on public.court_matches;

create trigger court_matches_validate_court_count
before insert or update of meeting_id, court_number, status
on public.court_matches
for each row
execute function public.ensure_active_court_match_within_meeting_count();
