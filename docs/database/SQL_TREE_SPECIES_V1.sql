-- TODAYFOREST TREE SPECIES V1 (2026-12-28)
-- 🌳 오늘의숲 수종 2차 — 내 나무 수종을 계정에 저장하고 모두의 숲 공개 조회에 싣습니다.
--
--   기존 SQL_WORLD_ECOSYSTEM_V1~V5 를 적용한 DB 위에 실행합니다.
--   * 기존 데이터(garden_profiles · garden_records · garden_world_trees 8그루 · cheers · wishes 등)는 100% 보존합니다.
--   * 모든 변경은 additive(기본값 classic) — 기존 클라이언트/기존 행에 영향 0.
--
--   1) public.garden_profiles.tree_species text not null default 'classic'
--        CHECK (classic · cherry_b · maple_b · pine_b · willow_b)
--        → 내 정원 수종(스킨). 기존 회원은 모두 'classic'(기존 숲나무)으로 채워집니다.
--   2) public.garden_world_trees.tree_species text not null default 'classic'
--        → 모두의 숲 공개 메타에 수종 포함(2D/3D 월드가 나중에 수종별 스프라이트를 고를 수 있게 준비).
--   3) set_my_tree_species(p_species text) — SECURITY DEFINER · 로그인 본인(auth.uid())만
--        · 범위 밖 값은 INVALID_TREE_SPECIES 예외로 거절
--        · garden_profiles.tree_species 저장 + 내 garden_world_trees 행이 있으면 함께 갱신
--        · 직접 UPDATE 권한은 열지 않습니다(기존과 동일하게 RPC 로만 쓰기).
--   4) get_world_trees · get_world_tree · get_world_random_tree — 기존 반환 컬럼 순서를 그대로 두고
--        맨 끝에 tree_species text 만 추가(기존 클라이언트는 모르는 컬럼을 무시하므로 안전).
--   5) upsert_my_world_tree — 반환 시그니처는 그대로 두고, 새 행/갱신 시
--        garden_profiles.tree_species 를 garden_world_trees.tree_species 로 복사.
--
--   되돌리기: 클라이언트가 tree_species 사용을 멈추면 끝(컬럼은 남아도 무해). 컬럼 삭제는 하지 않습니다.

begin;

-- ---------------------------------------------------------------------------
-- 1) garden_profiles.tree_species — 내 정원 수종
-- ---------------------------------------------------------------------------

alter table public.garden_profiles
  add column if not exists tree_species text not null default 'classic';

alter table public.garden_profiles
  drop constraint if exists garden_profiles_tree_species_check;

alter table public.garden_profiles
  add constraint garden_profiles_tree_species_check
    check (tree_species in ('classic', 'cherry_b', 'maple_b', 'pine_b', 'willow_b'));

comment on column public.garden_profiles.tree_species is
  '내 정원 나무 수종 키 (classic · cherry_b · maple_b · pine_b · willow_b). 기본 classic.';

-- ---------------------------------------------------------------------------
-- 2) garden_world_trees.tree_species — 모두의 숲 공개 메타(수종)
-- ---------------------------------------------------------------------------

alter table public.garden_world_trees
  add column if not exists tree_species text not null default 'classic';

alter table public.garden_world_trees
  drop constraint if exists garden_world_trees_tree_species_check;

alter table public.garden_world_trees
  add constraint garden_world_trees_tree_species_check
    check (tree_species in ('classic', 'cherry_b', 'maple_b', 'pine_b', 'willow_b'));

comment on column public.garden_world_trees.tree_species is
  '모두의 숲 나무 수종 키 (classic · cherry_b · maple_b · pine_b · willow_b). 기본 classic.';

-- 기존 행 중 garden_profiles 에 이미 수종이 있는 경우를 맞춰 둡니다(신규 컬럼이라 전부 classic 상태).
update public.garden_world_trees t
   set tree_species = p.tree_species
  from public.garden_profiles p
 where p.id = t.user_id
   and p.tree_species is not null
   and t.tree_species <> p.tree_species;

-- ---------------------------------------------------------------------------
-- 3) set_my_tree_species — 내 나무 수종 바꾸기(로그인 본인만)
-- ---------------------------------------------------------------------------

drop function if exists public.set_my_tree_species(text);

create or replace function public.set_my_tree_species(p_species text)
returns void
language plpgsql
security definer
set search_path = 'public', 'pg_temp'
as $function$
declare
  v_user uuid := auth.uid();
  v_species text := btrim(coalesce(p_species, ''));
begin
  if v_user is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;

  if v_species not in ('classic', 'cherry_b', 'maple_b', 'pine_b', 'willow_b') then
    raise exception 'INVALID_TREE_SPECIES';
  end if;

  update public.garden_profiles
     set tree_species = v_species,
         updated_at = now()
   where id = v_user;

  if not found then
    raise exception 'GARDEN_PROFILE_NOT_FOUND';
  end if;

  -- 모두의 숲에 내 나무가 이미 세워져 있으면 공개 메타의 수종도 함께 맞춥니다.
  update public.garden_world_trees
     set tree_species = v_species
   where user_id = v_user;
end;
$function$;

revoke all on function public.set_my_tree_species(text) from public, anon, authenticated;
grant execute on function public.set_my_tree_species(text) to authenticated;

-- ---------------------------------------------------------------------------
-- 4) 읽기 RPC — 반환 맨 끝에 tree_species 추가 (기존 컬럼 순서 유지 · additive)
-- ---------------------------------------------------------------------------

drop function if exists public.get_world_trees(integer, integer);
create or replace function public.get_world_trees(
  p_sector_from integer default 0,
  p_sector_to integer default 2
)
returns table (
  user_id uuid,
  garden_name text,
  tree_stage smallint,
  record_days integer,
  trait_key text,
  trait_label text,
  decorations text[],
  slot_id text,
  sector_idx integer,
  local_slot_idx smallint,
  x_pct numeric,
  y_pct numeric,
  cheer_count integer,
  updated_at timestamp with time zone,
  side_prop text,
  tree_species text
)
language sql
stable
set search_path to 'public', 'pg_temp'
as $function$
  with bounds as (
    select
      greatest(0, least(least(coalesce(p_sector_from, 0), coalesce(p_sector_to, 2)), 999999)) as lo,
      greatest(0, least(greatest(coalesce(p_sector_from, 0), coalesce(p_sector_to, 2)), 999999)) as hi
  )
  select
    t.user_id, t.garden_name, t.tree_stage, t.record_days, t.trait_key,
    t.trait_label, t.decorations, t.slot_id, t.sector_idx, t.local_slot_idx,
    t.x_pct, t.y_pct, t.cheer_count, t.updated_at, t.side_prop, t.tree_species
  from public.garden_world_trees t
  cross join bounds b
  where t.sector_idx between b.lo and b.hi
  order by t.sector_idx asc, t.local_slot_idx asc
  limit 5000;
$function$;

drop function if exists public.get_world_tree(uuid);
create or replace function public.get_world_tree(p_user_id uuid)
returns table (
  user_id uuid,
  garden_name text,
  tree_stage smallint,
  record_days integer,
  trait_key text,
  trait_label text,
  decorations text[],
  slot_id text,
  sector_idx integer,
  local_slot_idx smallint,
  x_pct numeric,
  y_pct numeric,
  cheer_count integer,
  updated_at timestamp with time zone,
  side_prop text,
  tree_species text
)
language sql
stable
set search_path to 'public', 'pg_temp'
as $function$
  select
    t.user_id, t.garden_name, t.tree_stage, t.record_days, t.trait_key,
    t.trait_label, t.decorations, t.slot_id, t.sector_idx, t.local_slot_idx,
    t.x_pct, t.y_pct, t.cheer_count, t.updated_at, t.side_prop, t.tree_species
  from public.garden_world_trees t
  where t.user_id = p_user_id;
$function$;

drop function if exists public.get_world_random_tree(uuid);
create or replace function public.get_world_random_tree(p_avoid_user_id uuid default null)
returns table (
  user_id uuid,
  garden_name text,
  tree_stage smallint,
  record_days integer,
  trait_key text,
  trait_label text,
  decorations text[],
  slot_id text,
  sector_idx integer,
  local_slot_idx smallint,
  x_pct numeric,
  y_pct numeric,
  cheer_count integer,
  updated_at timestamp with time zone,
  side_prop text,
  tree_species text
)
language sql
stable
set search_path to 'public', 'pg_temp'
as $function$
  select
    t.user_id, t.garden_name, t.tree_stage, t.record_days, t.trait_key,
    t.trait_label, t.decorations, t.slot_id, t.sector_idx, t.local_slot_idx,
    t.x_pct, t.y_pct, t.cheer_count, t.updated_at, t.side_prop, t.tree_species
  from public.garden_world_trees t
  order by
    case when p_avoid_user_id is not null and t.user_id = p_avoid_user_id then 1 else 0 end,
    random()
  limit 1;
$function$;

revoke all on function public.get_world_trees(integer, integer) from public, anon, authenticated;
revoke all on function public.get_world_tree(uuid) from public, anon, authenticated;
revoke all on function public.get_world_random_tree(uuid) from public, anon, authenticated;

grant execute on function public.get_world_trees(integer, integer) to anon, authenticated;
grant execute on function public.get_world_tree(uuid) to anon, authenticated;
grant execute on function public.get_world_random_tree(uuid) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 5) upsert_my_world_tree — tree_species 를 garden_profiles 에서 복사(반환 시그니처 동일)
-- ---------------------------------------------------------------------------

create or replace function public.upsert_my_world_tree(p_slot_id text default null)
returns table (
  user_id uuid,
  garden_name text,
  tree_stage smallint,
  record_days integer,
  trait_key text,
  trait_label text,
  decorations text[],
  slot_id text,
  sector_idx integer,
  local_slot_idx smallint,
  x_pct numeric,
  y_pct numeric,
  cheer_count integer,
  updated_at timestamp with time zone,
  side_prop text
)
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_user uuid := auth.uid();
  v_slot record;
  v_meta record;
  v_target_slot text;
  v_taken boolean := false;
begin
  if v_user is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;

  if p_slot_id is null or btrim(p_slot_id) = '' then
    -- 1) 내 나무가 이미 있으면 그 자리를 유지한 채 공개 메타만 새로고침
    select t.slot_id into v_target_slot
    from public.garden_world_trees t
    where t.user_id = v_user;

    if v_target_slot is null then
      -- 2) 아직 나무가 없으면 가장 앞선 빈 자리를 자동 배정 (동시 배정 직렬화)
      perform pg_advisory_xact_lock(hashtext('garden-world-auto-assign'));

      select 's' || c.sec || '_' || c.local_key
      into v_target_slot
      from (
        select g.sec, l.local_slot_idx, l.local_key
        from generate_series(
          0,
          (select coalesce(max(t.sector_idx) + 1, 0) from public.garden_world_trees t)
        ) as g(sec)
        cross join (
          values
            (0, 'stone_1'), (1, 'stone_2'), (2, 'stone_3'),
            (3, 'stream_1'), (4, 'stream_2'), (5, 'stream_3'),
            (6, 'hill_1'), (7, 'hill_2'), (8, 'hill_3'),
            (9, 'moon_1'), (10, 'moon_2'), (11, 'moon_3')
        ) as l(local_slot_idx, local_key)
        left join public.garden_world_trees t
          on t.sector_idx = g.sec
         and t.local_slot_idx = l.local_slot_idx
         and t.user_id <> v_user
        where t.user_id is null
        order by g.sec asc, l.local_slot_idx asc
        limit 1
      ) c;
    end if;
  else
    select * into v_slot from public.garden_world_parse_slot(p_slot_id);
    if not found then
      raise exception 'INVALID_WORLD_SLOT';
    end if;
    v_target_slot := v_slot.slot_id;
  end if;

  if v_target_slot is null then
    raise exception 'INVALID_WORLD_SLOT';
  end if;

  select * into v_slot from public.garden_world_parse_slot(v_target_slot);
  if not found then
    raise exception 'INVALID_WORLD_SLOT';
  end if;

  -- 같은 자리에 두 사람이 동시에 심지 못하도록 자리 단위로 직렬화합니다.
  perform pg_advisory_xact_lock(hashtext('garden-world-slot:' || v_target_slot));

  select exists(
    select 1 from public.garden_world_trees t
    where t.slot_id = v_target_slot and t.user_id <> v_user
  ) into v_taken;
  if v_taken then
    raise exception 'WORLD_SLOT_TAKEN';
  end if;

  select * into v_meta from public.garden_world_meta(v_user);

  begin
    insert into public.garden_world_trees as t (
      user_id, garden_name, tree_stage, record_days, trait_key, trait_label,
      decorations, slot_id, sector_idx, local_slot_idx, x_pct, y_pct, updated_at, tree_species
    )
    values (
      v_user, v_meta.garden_name, v_meta.tree_stage, v_meta.record_days,
      v_meta.trait_key, v_meta.trait_label, v_meta.decorations,
      v_slot.slot_id, v_slot.sector_idx, v_slot.local_slot_idx,
      v_slot.x_pct, v_slot.y_pct, now(),
      coalesce((select p.tree_species from public.garden_profiles p where p.id = v_user), 'classic')
    )
    on conflict on constraint garden_world_trees_pkey do update set
      garden_name = excluded.garden_name,
      tree_stage = excluded.tree_stage,
      record_days = excluded.record_days,
      trait_key = excluded.trait_key,
      trait_label = excluded.trait_label,
      decorations = excluded.decorations,
      tree_species = excluded.tree_species,
      slot_id = excluded.slot_id,
      sector_idx = excluded.sector_idx,
      local_slot_idx = excluded.local_slot_idx,
      x_pct = excluded.x_pct,
      y_pct = excluded.y_pct,
      updated_at = now();
  exception when unique_violation then
    raise exception 'WORLD_SLOT_TAKEN';
  end;

  return query
  select
    t.user_id, t.garden_name, t.tree_stage, t.record_days, t.trait_key,
    t.trait_label, t.decorations, t.slot_id, t.sector_idx, t.local_slot_idx,
    t.x_pct, t.y_pct, t.cheer_count, t.updated_at, t.side_prop
  from public.garden_world_trees t
  where t.user_id = v_user;
end;
$function$;

revoke all on function public.upsert_my_world_tree(text) from public, anon, authenticated;
grant execute on function public.upsert_my_world_tree(text) to authenticated;

-- PostgREST 스키마 캐시를 새 함수 시그니처로 갱신합니다.
notify pgrst, 'reload schema';

commit;
