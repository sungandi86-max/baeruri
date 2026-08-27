alter table public.saturday_meetings
  drop constraint if exists saturday_meetings_meeting_date_key;

drop index if exists public.saturday_meetings_meeting_date_active_uidx;
create unique index saturday_meetings_meeting_date_active_uidx
  on public.saturday_meetings(meeting_date)
  where status <> 'cancelled';
