create or replace function public.update_pending_profile(
  target_name text,
  target_birth_date date,
  target_gender text,
  target_level text,
  target_avatar_path text,
  target_referral_source text,
  target_referral_source_detail text default null
)
returns public.members
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_auth_user uuid := auth.uid();
  normalized_referral_detail text := nullif(btrim(target_referral_source_detail), '');
  result_row public.members;
begin
  if current_auth_user is null then
    raise exception 'authenticated user required';
  end if;

  if nullif(btrim(target_name), '') is null
    or target_birth_date is null
    or target_birth_date < date '1900-01-01'
    or target_birth_date > current_date
    or target_gender not in ('female', 'male')
    or target_level not in ('S', 'A', 'B', 'C', 'D', 'E')
    or nullif(btrim(target_avatar_path), '') is null
    or target_referral_source is null
    or target_referral_source not in ('somoim', 'instagram', 'member_referral', 'other')
    or (target_referral_source = 'other' and normalized_referral_detail is null)
    or (target_referral_source <> 'other' and normalized_referral_detail is not null) then
    raise exception 'complete profile required';
  end if;

  update public.members
  set name = btrim(target_name),
      birth_date = target_birth_date,
      birth_year = extract(year from target_birth_date)::integer,
      gender = target_gender,
      level = target_level,
      avatar_path = btrim(target_avatar_path),
      referral_source = target_referral_source,
      referral_source_detail = case
        when target_referral_source = 'other' then normalized_referral_detail
        else null
      end,
      updated_at = now()
  where auth_user_id = current_auth_user
    and approval_status = 'pending'
  returning * into result_row;

  if result_row.id is null then
    raise exception 'pending profile not found';
  end if;

  return result_row;
end;
$$;

create or replace function public.approve_member(
  target_member_id uuid,
  target_member_type text
)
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

  if target_member_type is null
    or target_member_type not in ('guest', 'sponsor', 'non_sponsor') then
    raise exception 'invalid member type';
  end if;

  select *
  into target_member
  from public.members
  where id = target_member_id
    and approval_status = 'pending'
  for update;

  if target_member.id is null then
    raise exception 'pending member not found';
  end if;

  if nullif(btrim(target_member.name), '') is null
    or target_member.birth_date is null
    or target_member.birth_year <> extract(year from target_member.birth_date)::integer
    or target_member.gender not in ('female', 'male')
    or target_member.level not in ('S', 'A', 'B', 'C', 'D', 'E')
    or nullif(btrim(target_member.avatar_path), '') is null
    or target_member.referral_source is null
    or target_member.referral_source not in ('somoim', 'instagram', 'member_referral', 'other')
    or (
      target_member.referral_source = 'other'
      and nullif(btrim(target_member.referral_source_detail), '') is null
    )
    or (
      target_member.referral_source <> 'other'
      and target_member.referral_source_detail is not null
    ) then
    raise exception 'complete member profile required';
  end if;

  update public.members
  set approval_status = 'approved',
      member_type = target_member_type,
      sponsor_type = case
        when target_member_type in ('sponsor', 'non_sponsor') then target_member_type
        else null
      end,
      approved_at = now(),
      updated_at = now()
  where id = target_member.id
  returning * into updated_member;

  if to_regprocedure('public.create_member_notification(uuid,text,text,text,text,text,uuid,jsonb,text,uuid)') is not null then
    execute 'select public.create_member_notification($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)'
    using
      updated_member.id,
      'member_approved',
      '배루리 가입이 승인되었어요',
      '이제 배루리 앱을 이용할 수 있어요.',
      '홈',
      'member',
      updated_member.id,
      jsonb_build_object('member_type', updated_member.member_type),
      'member-approved:' || updated_member.id::text,
      actor_id;
  end if;

  return updated_member;
end;
$$;

revoke execute on function public.update_pending_profile(text, date, text, text, text, text, text) from public;
revoke execute on function public.update_pending_profile(text, date, text, text, text, text, text) from anon;
grant execute on function public.update_pending_profile(text, date, text, text, text, text, text) to authenticated;

revoke execute on function public.approve_member(uuid, text) from public;
revoke execute on function public.approve_member(uuid, text) from anon;
grant execute on function public.approve_member(uuid, text) to authenticated;
