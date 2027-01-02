-- 오늘의숲: 느린 편지 출발지·도착지(시·군) 및 우체통 스킨 DB 저장
-- Supabase SQL Editor에서 1회 실행해 주세요. (재실행 안전 / idempotent)

alter table public.garden_profiles
  add column if not exists home_region_id text not null default 'siheung';

alter table public.garden_profiles
  add column if not exists mailbox_skin text not null default 'wood';

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'garden_profiles_mailbox_skin_check'
      and conrelid = 'public.garden_profiles'::regclass
  ) then
    alter table public.garden_profiles
      add constraint garden_profiles_mailbox_skin_check
      check (mailbox_skin in ('wood', 'flower', 'brick', 'moon'));
  end if;
end $$;

create or replace function public.get_my_garden_mail_settings()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_home text;
  v_skin text;
begin
  if v_uid is null then
    return jsonb_build_object('home_region_id', 'siheung', 'mailbox_skin', 'wood');
  end if;

  select coalesce(p.home_region_id, 'siheung'),
         coalesce(p.mailbox_skin, 'wood')
    into v_home, v_skin
    from public.garden_profiles p
   where p.id = v_uid;

  return jsonb_build_object(
    'home_region_id', coalesce(v_home, 'siheung'),
    'mailbox_skin', coalesce(v_skin, 'wood')
  );
end;
$$;

create or replace function public.set_my_garden_home_region(p_region_id text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_clean text := lower(trim(coalesce(p_region_id, '')));
begin
  if v_uid is null then
    raise exception '로그인이 필요해요.';
  end if;
  if v_clean = '' or length(v_clean) > 32 then
    raise exception '올바른 지역을 선택해 주세요.';
  end if;

  update public.garden_profiles
     set home_region_id = v_clean,
         updated_at = now()
   where id = v_uid;

  return v_clean;
end;
$$;

create or replace function public.set_my_garden_mailbox_skin(p_skin text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_clean text := lower(trim(coalesce(p_skin, '')));
begin
  if v_uid is null then
    raise exception '로그인이 필요해요.';
  end if;
  if v_clean not in ('wood', 'flower', 'brick', 'moon') then
    raise exception '지원하지 않는 우체통 스킨이에요.';
  end if;

  update public.garden_profiles
     set mailbox_skin = v_clean,
         updated_at = now()
   where id = v_uid;

  return v_clean;
end;
$$;

create or replace function public.get_friend_garden_mail_settings(p_friend_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_allowed boolean := false;
  v_home text;
  v_skin text;
begin
  if v_uid is null or p_friend_id is null then
    return jsonb_build_object('home_region_id', null, 'mailbox_skin', 'wood');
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
    return jsonb_build_object('home_region_id', null, 'mailbox_skin', 'wood');
  end if;

  select p.home_region_id, coalesce(p.mailbox_skin, 'wood')
    into v_home, v_skin
    from public.garden_profiles p
   where p.id = p_friend_id;

  return jsonb_build_object(
    'home_region_id', v_home,
    'mailbox_skin', coalesce(v_skin, 'wood')
  );
end;
$$;

grant execute on function public.get_my_garden_mail_settings() to authenticated;
grant execute on function public.set_my_garden_home_region(text) to authenticated;
grant execute on function public.set_my_garden_mailbox_skin(text) to authenticated;
grant execute on function public.get_friend_garden_mail_settings(uuid) to authenticated;
