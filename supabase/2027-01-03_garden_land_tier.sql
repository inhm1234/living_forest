-- 오늘의숲: 정원 땅 넓히기 단계(1~3단계) DB 저장 및 친구 정원 연동
-- Supabase SQL Editor에서 1회 실행해 주세요. (재실행 안전 / idempotent)

alter table public.garden_profiles
  add column if not exists garden_land_tier smallint not null default 1;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'garden_profiles_garden_land_tier_check'
      and conrelid = 'public.garden_profiles'::regclass
  ) then
    alter table public.garden_profiles
      add constraint garden_profiles_garden_land_tier_check
      check (garden_land_tier in (1, 2, 3));
  end if;
end $$;

create or replace function public.get_my_garden_land_tier()
returns smallint
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_tier smallint;
begin
  if v_uid is null then
    return 1;
  end if;

  select coalesce(p.garden_land_tier, 1)
    into v_tier
    from public.garden_profiles p
   where p.id = v_uid;

  return coalesce(v_tier, 1);
end;
$$;

create or replace function public.set_my_garden_land_tier(p_tier smallint)
returns smallint
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception '로그인이 필요해요.';
  end if;

  if p_tier is null or p_tier not in (1, 2, 3) then
    raise exception '정원 크기는 1~3단계만 선택할 수 있어요.';
  end if;

  update public.garden_profiles
     set garden_land_tier = p_tier,
         updated_at = now()
   where id = v_uid;

  return p_tier;
end;
$$;

create or replace function public.get_friend_garden_land_tier(p_friend_id uuid)
returns smallint
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_allowed boolean := false;
  v_tier smallint;
begin
  if v_uid is null or p_friend_id is null then
    return 1;
  end if;

  if v_uid = p_friend_id then
    v_allowed := true;
  else
    select exists (
      select 1
        from public.garden_friendships f
       where (f.user_id = v_uid and f.friend_id = p_friend_id)
          or (f.user_id = p_friend_id and f.friend_id = v_uid)
    )
    into v_allowed;
  end if;

  if not v_allowed then
    return 1;
  end if;

  select coalesce(p.garden_land_tier, 1)
    into v_tier
    from public.garden_profiles p
   where p.id = p_friend_id;

  return coalesce(v_tier, 1);
end;
$$;

grant execute on function public.get_my_garden_land_tier() to authenticated;
grant execute on function public.set_my_garden_land_tier(smallint) to authenticated;
grant execute on function public.get_friend_garden_land_tier(uuid) to authenticated;
