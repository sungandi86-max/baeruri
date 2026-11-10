create or replace function public.link_manual_plan_to_started_match()
returns trigger language plpgsql security definer set search_path to ''
as $body$
declare matched_plan uuid;
begin
  if new.status not in ('playing','finished') then return new; end if;
  if tg_op='UPDATE' and old.status in ('playing','finished') then return new; end if;
  select p.id into matched_plan
  from public.court_manual_plans p
  where p.meeting_id=new.meeting_id and p.status='pending'
    and p.created_at <= coalesce(new.started_at,new.created_at,now())
    and (
      (p.players[1:2] @> array[new.player1_member_id,new.player2_member_id]
       and p.players[3:4] @> array[new.player3_member_id,new.player4_member_id])
      or
      (p.players[1:2] @> array[new.player3_member_id,new.player4_member_id]
       and p.players[3:4] @> array[new.player1_member_id,new.player2_member_id])
    )
  order by p.created_at,p.id limit 1 for update of p;
  if matched_plan is not null then
    update public.court_manual_plans
       set status='started',court_number=new.court_number,match_id=new.id,updated_at=now()
     where id=matched_plan and status='pending';
  end if;
  return new;
end;
$body$;
drop trigger if exists court_matches_link_manual_plan on public.court_matches;
create trigger court_matches_link_manual_plan
after insert or update of status on public.court_matches
for each row execute function public.link_manual_plan_to_started_match();
revoke all on function public.link_manual_plan_to_started_match() from public;
-- Repair only the uniquely verified 1-court planned/playing duplicate.
update public.court_manual_plans p set status='started',
 court_number=cm.court_number,match_id=cm.id,updated_at=now()
from public.court_matches cm
where p.id='778e60a8-f4a4-42bd-b071-3b00dc400643'::uuid
 and cm.id='ab0b897b-7ae5-420d-b677-30f8fd49d795'::uuid
 and p.meeting_id=cm.meeting_id
 and p.status='pending'
 and cm.status='playing'
 and p.created_at<=cm.started_at
 and (
   (p.players[1:2] @> array[cm.player1_member_id,cm.player2_member_id]
    and p.players[3:4] @> array[cm.player3_member_id,cm.player4_member_id])
   or
   (p.players[1:2] @> array[cm.player3_member_id,cm.player4_member_id]
    and p.players[3:4] @> array[cm.player1_member_id,cm.player2_member_id])
 );
