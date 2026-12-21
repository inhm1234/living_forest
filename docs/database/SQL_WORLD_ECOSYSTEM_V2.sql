-- TODAYFOREST WORLD ECOSYSTEM V2 (2026-12-21)
-- 🌌 모두의 숲 무제한 확장 — 12자리 고정 제한 제거 · 무한 섹터 · 1000명+ 대응
--
--   V1(SQL_WORLD_ECOSYSTEM_V1.sql)을 먼저 적용한 DB 위에 실행합니다.
--   * public.garden_world_trees
--       - sector_idx integer (0, 1, 2, ... 무제한) + local_slot_idx smallint (0~11)
--       - slot_id 를 's{sector}_{zone}_{n}' 규격으로 통일 (예: s0_stone_2, s5_hill_2)
--       - 기존 8그루(stone_1, stone_2, ...)는 손실 없이 s0_ 규격으로 마이그레이션되고
--         좌표(x_pct, y_pct)는 섹터 안에서의 상대 위치(0~100) 그대로 보존합니다.
--   * RPC
--       - upsert_my_world_tree(p_slot_id text default null)
--           · p_slot_id 가 있으면 미래 섹터의 빈 자리(s5_hill_2 등)도 배치/이동
--           · p_slot_id 가 NULL/빈 값이면
--               - 내 나무가 이미 있으면 그 자리에서 공개 메타만 새로고침
--               - 내 나무가 없으면 가장 앞선 빈 자리를 자동 배정
--           · 기존 legacy 슬롯명(stone_2)도 0번 섹터 호환으로 받아줍니다.
--       - get_world_trees(p_sector_from int default 0, p_sector_to int default 2)
--           · 지정 섹터 범위(양끝 포함)만 가볍게 조회 (최대 5000행)
--       - get_world_summary()
--           · 총 나무 수(total_trees) · 총 섹터 수(total_sectors = 최대 sector_idx + 1) · 최근 갱신
--       - get_world_tree(p_user_id uuid)   : 특정 나무 1그루(내 나무 찾기)
--       - get_world_random_tree(p_avoid_user_id uuid default null) : 랜덤 나무 1그루(구경용)
--       - cheer_world_tree(p_tree_user_id uuid) : V1 그대로 (변경 없음)
--   * 개인 일기/마음 기록 본문(one_line, detail)은 계속 저장·노출하지 않습니다.
--   * 기존 테이블(auth.users, garden_profiles, garden_records, garden_dev_found_items)은
--       읽기만 하며 전혀 변경하지 않습니다.

begin;

-- ---------------------------------------------------------------------------
-- 1) 스키마 확장 · 기존 데이터 마이그레이션 (무손실)
-- ---------------------------------------------------------------------------

alter table public.garden_world_trees
  drop constraint if exists garden_world_trees_slot_id_check;

alter table public.garden_world_trees
  add column if not exists sector_idx integer,
  add column if not exists local_slot_idx smallint;

-- 기존 legacy 슬롯(stone_1 ... moon_3) → 0번 섹터 규격 s0_*
update public.garden_world_trees
set slot_id = 's0_' || slot_id
where slot_id ~ '^(stone|stream|hill|moon)_[123]$';

-- 규격 슬롯에서 sector_idx · local_slot_idx 를 다시 계산 (멱등)
update public.garden_world_trees t
set sector_idx = substring(t.slot_id from '^s([0-9]{1,7})_')::integer,
    local_slot_idx = (
      array_position(
        array[
          'stone_1', 'stone_2', 'stone_3',
          'stream_1', 'stream_2', 'stream_3',
          'hill_1', 'hill_2', 'hill_3',
          'moon_1', 'moon_2', 'moon_3'
        ],
        substring(t.slot_id from '^s[0-9]{1,7}_(.+)$')
      ) - 1
    )::smallint
where t.slot_id ~ '^s[0-9]{1,7}_(stone|stream|hill|moon)_[123]$';

do $verify$
declare
  v_bad integer;
begin
  select count(*) into v_bad
  from public.garden_world_trees t
  where t.sector_idx is null
     or t.local_slot_idx is null
     or t.sector_idx < 0
     or t.local_slot_idx not between 0 and 11
     or t.slot_id !~ '^s[0-9]{1,7}_(stone|stream|hill|moon)_[123]$'
     or t.slot_id <> (
       's' || t.sector_idx || '_' || (
         array[
           'stone_1', 'stone_2', 'stone_3',
           'stream_1', 'stream_2', 'stream_3',
           'hill_1', 'hill_2', 'hill_3',
           'moon_1', 'moon_2', 'moon_3'
         ]
       )[t.local_slot_idx + 1]
     );
  if v_bad > 0 then
    raise exception 'WORLD_V2_MIGRATION_INVALID_ROWS: %', v_bad;
  end if;
end;
$verify$;

alter table public.garden_world_trees
  alter column sector_idx set default 0,
  alter column sector_idx set not null,
  alter column local_slot_idx set default 0,
  alter column local_slot_idx set not null;

alter table public.garden_world_trees
  drop constraint if exists garden_world_trees_sector_idx_check,
  drop constraint if exists garden_world_trees_local_slot_idx_check,
  drop constraint if exists garden_world_trees_slot_id_v2_check;

alter table public.garden_world_trees
  add constraint garden_world_trees_sector_idx_check
    check (sector_idx >= 0 and sector_idx <= 999999),
  add constraint garden_world_trees_local_slot_idx_check
    check (local_slot_idx between 0 and 11),
  add constraint garden_world_trees_slot_id_v2_check
    check (slot_id ~ '^s[0-9]{1,7}_(stone|stream|hill|moon)_[123]$');

create index if not exists garden_world_trees_sector_slot_idx
  on public.garden_world_trees (sector_idx, local_slot_idx);

comment on column public.garden_world_trees.sector_idx is
  '모두의 숲 가로 섹터 번호 (0부터 무제한). 1개 섹터 = 3200px · 12자리(4구역 × 3).';
comment on column public.garden_world_trees.local_slot_idx is
  '섹터 안 12자리 순번 0~11 (stone_1 .. moon_3).';
comment on column public.garden_world_trees.slot_id is
  '전역 슬롯 id: s{sector_idx}_{zone}_{n} (예: s0_stone_2, s5_hill_2).';
comment on column public.garden_world_trees.x_pct is
  '섹터 안 가로 상대 위치 0~100 (실제 월드 X = (sector_idx + x_pct/100) * 3200px).';
comment on column public.garden_world_trees.y_pct is
  '나무 밑동이 닿는 땅 세로 위치 0~100.';

-- ---------------------------------------------------------------------------
-- 2) 슬롯 파서 (내부 전용 헬퍼)
-- ---------------------------------------------------------------------------

drop function if exists public.garden_world_slot_for(text);
drop function if exists public.garden_world_parse_slot(text);

create or replace function public.garden_world_parse_slot(p_slot_id text)
returns table (
  slot_id text,
  sector_idx integer,
  local_slot_idx smallint,
  zone_key text,
  local_key text,
  x_pct numeric,
  y_pct numeric
)
language sql
immutable
set search_path to 'public', 'pg_temp'
as $function$
  with norm as (
    select
      case
        when btrim(coalesce(p_slot_id, '')) ~ '^(stone|stream|hill|moon)_[123]$'
          then 's0_' || btrim(p_slot_id)
        else btrim(coalesce(p_slot_id, ''))
      end as sid
  ), parsed as (
    select
      n.sid,
      substring(n.sid from '^s([0-9]{1,7})_') as sec_txt,
      substring(n.sid from '^s[0-9]{1,7}_(.+)$') as local_key
    from norm n
    where n.sid ~ '^s[0-9]{1,7}_(stone|stream|hill|moon)_[123]$'
  )
  select
    p.sid as slot_id,
    p.sec_txt::integer as sector_idx,
    v.idx::smallint as local_slot_idx,
    v.zone_key,
    v.local_key,
    v.x,
    v.y
  from parsed p
  join (
    values
      ('stone_1',  'stone',  0,   8.0::numeric, 71.0::numeric),
      ('stone_2',  'stone',  1,  15.0,          80.0),
      ('stone_3',  'stone',  2,  22.0,          68.0),
      ('stream_1', 'stream', 3,  29.0,          69.0),
      ('stream_2', 'stream', 4,  43.0,          80.0),
      ('stream_3', 'stream', 5,  36.0,          65.0),
      ('hill_1',   'hill',   6,  55.0,          65.0),
      ('hill_2',   'hill',   7,  63.0,          77.0),
      ('hill_3',   'hill',   8,  70.0,          67.0),
      ('moon_1',   'moon',   9,  80.0,          67.0),
      ('moon_2',   'moon',  10,  87.0,          79.0),
      ('moon_3',   'moon',  11,  95.0,          68.0)
  ) as v(local_key, zone_key, idx, x, y)
    on v.local_key = p.local_key
  where p.sec_txt::integer between 0 and 999999;
$function$;

revoke all on function public.garden_world_parse_slot(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3) RPC 1 — 내 나무 배치 / 옮겨 심기 / 자동 빈 자리 / 공개 메타 새로고침
-- ---------------------------------------------------------------------------

drop function if exists public.upsert_my_world_tree(text);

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
  updated_at timestamptz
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
      decorations, slot_id, sector_idx, local_slot_idx, x_pct, y_pct, updated_at
    )
    values (
      v_user, v_meta.garden_name, v_meta.tree_stage, v_meta.record_days,
      v_meta.trait_key, v_meta.trait_label, v_meta.decorations,
      v_slot.slot_id, v_slot.sector_idx, v_slot.local_slot_idx,
      v_slot.x_pct, v_slot.y_pct, now()
    )
    on conflict on constraint garden_world_trees_pkey do update set
      garden_name = excluded.garden_name,
      tree_stage = excluded.tree_stage,
      record_days = excluded.record_days,
      trait_key = excluded.trait_key,
      trait_label = excluded.trait_label,
      decorations = excluded.decorations,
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
    t.x_pct, t.y_pct, t.cheer_count, t.updated_at
  from public.garden_world_trees t
  where t.user_id = v_user;
end;
$function$;

revoke all on function public.upsert_my_world_tree(text) from public, anon, authenticated;
grant execute on function public.upsert_my_world_tree(text) to authenticated;

-- ---------------------------------------------------------------------------
-- 4) 읽기 RPC — 섹터 범위 조회 · 요약 · 단건 · 랜덤 (anon/authenticated 허용)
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
  updated_at timestamptz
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
    t.x_pct, t.y_pct, t.cheer_count, t.updated_at
  from public.garden_world_trees t
  cross join bounds b
  where t.sector_idx between b.lo and b.hi
  order by t.sector_idx asc, t.local_slot_idx asc
  limit 5000;
$function$;

drop function if exists public.get_world_summary();
create or replace function public.get_world_summary()
returns table (
  total_trees integer,
  total_sectors integer,
  last_updated timestamptz
)
language sql
stable
set search_path to 'public', 'pg_temp'
as $function$
  select
    count(*)::integer as total_trees,
    coalesce(max(t.sector_idx) + 1, 0)::integer as total_sectors,
    max(t.updated_at) as last_updated
  from public.garden_world_trees t;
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
  updated_at timestamptz
)
language sql
stable
set search_path to 'public', 'pg_temp'
as $function$
  select
    t.user_id, t.garden_name, t.tree_stage, t.record_days, t.trait_key,
    t.trait_label, t.decorations, t.slot_id, t.sector_idx, t.local_slot_idx,
    t.x_pct, t.y_pct, t.cheer_count, t.updated_at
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
  updated_at timestamptz
)
language sql
stable
set search_path to 'public', 'pg_temp'
as $function$
  select
    t.user_id, t.garden_name, t.tree_stage, t.record_days, t.trait_key,
    t.trait_label, t.decorations, t.slot_id, t.sector_idx, t.local_slot_idx,
    t.x_pct, t.y_pct, t.cheer_count, t.updated_at
  from public.garden_world_trees t
  order by
    case when p_avoid_user_id is not null and t.user_id = p_avoid_user_id then 1 else 0 end,
    random()
  limit 1;
$function$;

revoke all on function public.get_world_trees(integer, integer) from public, anon, authenticated;
revoke all on function public.get_world_summary() from public, anon, authenticated;
revoke all on function public.get_world_tree(uuid) from public, anon, authenticated;
revoke all on function public.get_world_random_tree(uuid) from public, anon, authenticated;

grant execute on function public.get_world_trees(integer, integer) to anon, authenticated;
grant execute on function public.get_world_summary() to anon, authenticated;
grant execute on function public.get_world_tree(uuid) to anon, authenticated;
grant execute on function public.get_world_random_tree(uuid) to anon, authenticated;

-- PostgREST 스키마 캐시를 새 함수 시그니처로 갱신합니다.
notify pgrst, 'reload schema';

commit;
