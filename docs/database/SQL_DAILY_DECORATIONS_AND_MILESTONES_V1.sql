-- TODAYFOREST DAILY DECORATIONS & MILESTONES V1 (2027-01-01)
-- 🎁 3/4 + 2/4를 한 번에 활성화하는 idempotent SQL
--
--  ▶ Supabase SQL Editor에 이 파일을 붙여 넣고 한 번 실행하면 됩니다. (여러 번 실행해도 안전)
--  ▶ 이 파일이 하는 일
--       1) public.garden_decoration_items    기본 장식 4행 추가 (12 → 16종)
--            · acorn_mug      도토리 찻잔       (slot back_garden_left,  sort 130)
--            · stone_stepping 조약돌 디딤돌    (slot path_left,         sort 140)
--            · paper_windmill 종이 바람개비    (slot back_garden_right, sort 150)
--            · mini_bench     작은 나무 벤치   (slot meadow_right,      sort 160)
--       2) public.garden_decoration_items    조합 결과물 3행 (recipe_result)  ← 2/4 V2 포함
--       3) public.garden_decoration_recipes  조합 레시피 3행 (40·50·60)       ← 2/4 V2 포함
--       4) public.garden_decoration_recipes  기존 6종 레시피의 flexible_item_keys 를 새 기본 장식 16종으로 갱신
--       5) public.garden_decoration_milestones 테이블 신규 (A안 3·7·14·30일 확정 선물 받은 기록)
--       6) public.claim_my_garden_milestone_reward_v1(p_days integer) 함수 신규
--
--  ▶ 이 파일이 하지 않는 일 (안전)
--       · public.claim_garden_dev_found_item 함수를 덮어쓰지 않습니다.
--         (새 기본 장식 4종은 is_daily_findable = true · item_kind = 'basic' 이라
--          기존 함수의 candidates 목록에 자동으로 들어갑니다. 함수 교체 불필요)
--       · 기존 테이블의 컬럼·제약을 바꾸지 않습니다.
--         (단, garden_dev_found_items.record_id 에 FK 가 있는 예외 환경에서만 NOT NULL 을 풀어
--          마일스톤 선물 행이 NULL record_id 를 쓸 수 있게 합니다 — 아래 DO 블록 참고)
--       · 유저 데이터를 지우거나 바꾸지 않습니다.
--
--  ▶ A안 확정 선물 (누적 기록 일수 = KST 날짜로 서로 다른 마음 기록 일수, 하루 놓쳐도 줄지 않음)
--        ·  3일 → firefly_jar                   (반딧불 병)
--        ·  7일 → acorn_mug                     (도토리 찻잔)
--        · 14일 → mini_bench                    (작은 나무 벤치)
--        · 30일 → crafted_moonlit_mushroom_lamp (달빛 버섯등)
--     이미 가진 장식이면 보관함(inventory)에 하나 더 쌓여 특별장식 조합 재료로 쓸 수 있고,
--     처음 받는 장식이면 정원(placed)에 바로 놓입니다.
--
--  ▶ 적용 전/후 클라이언트 동작 (배포된 app.js)
--        · 적용 전: garden_decoration_milestones 테이블 조회가 실패하면 지급 RPC를 부르지 않고
--          기록 일수 기반 진행 칩("다음 확정 선물까지 N일")만 보여 줍니다. 가짜 지급 없음.
--        · 적용 직후: 다음 로드에서 그동안 3·7·14·30일에 닿은 확정 선물이 순서대로 한 번에 도착합니다.
--
--  ▶ 지급 함수의 record_id 처리
--        garden_dev_found_items.record_id 는 NOT NULL + UNIQUE 라서 하루 기록 1개에 장식 2개를
--        넣을 수 없습니다. 그래서 마일스톤 선물 행은 실제 기록과 겹치지 않는 새 uuid(gen_random_uuid())를
--        record_id 로 씁니다(일일 발견 RPC의 "이 기록은 이미 받음" 판정과 충돌하지 않음).
--        FK 가 걸린 예외 환경이면 아래 DO 블록이 NOT NULL 을 풀고 함수는 NULL record_id 를 씁니다.
--
--  ▶ 되돌리기(필요할 때만, 권장 순서)
--        -- 1) 지급만 먼저 끄기: 함수 삭제 (이미 받은 장식·기록은 남음)
--        drop function if exists public.claim_my_garden_milestone_reward_v1(integer);
--        -- 2) 새 기본 장식 4종을 발견 후보에서 빼기(이미 가진 사람의 장식은 보존)
--        update public.garden_decoration_items set is_daily_findable = false, updated_at = now()
--         where item_key in ('acorn_mug', 'stone_stepping', 'paper_windmill', 'mini_bench');
--        -- 3) 2/4 레시피 3종 끄기
--        update public.garden_decoration_recipes set is_enabled = false, updated_at = now()
--         where recipe_key in ('firefly_lantern_v1', 'forest_mailbox_v1', 'hedgehog_house_v1');
--        -- 4) 자유 재료 목록을 기존 12종으로 되돌리려면 docs/database/SQL_DECORATION_RECIPES_V2.sql 을 다시 실행
--             (V1을 다시 실행하면 16종으로 돌아옵니다.)

-- ---------------------------------------------------------------------------
-- [0] 실행 전 읽기 전용 확인 — 운영 DB의 기존 claim_garden_dev_found_item 정의를 먼저 눈으로 확인하세요.
--     (이 파일은 이 함수를 수정하지 않습니다. storage_state 반환 여부 등이 리포 SQL과 다를 수 있음)
-- ---------------------------------------------------------------------------
-- select pg_get_functiondef('public.claim_garden_dev_found_item(uuid)'::regprocedure) as existing_claim_function;
--
-- [0-b] 마일스톤 테이블·컬럼 확인 (있으면 이미 적용된 상태)
-- select to_regclass('public.garden_decoration_milestones') as milestone_table;

begin;

-- ---------------------------------------------------------------------------
-- 1) 새 기본 장식 4종 — garden_decoration_items (basic · 매일 발견 대상 · 기존 12개 슬롯 재사용)
--    default_placement_slot 은 garden_dev_found_items.placement_slot CHECK(12종) 안의 값이어야 합니다.
-- ---------------------------------------------------------------------------
insert into public.garden_decoration_items (
  item_key,
  display_name,
  item_kind,
  is_active,
  created_at,
  updated_at,
  is_daily_findable,
  default_placement_slot,
  daily_find_sort_order
) values
  ('acorn_mug', '도토리 찻잔', 'basic', true, now(), now(), true, 'back_garden_left', 130),
  ('stone_stepping', '조약돌 디딤돌', 'basic', true, now(), now(), true, 'path_left', 140),
  ('paper_windmill', '종이 바람개비', 'basic', true, now(), now(), true, 'back_garden_right', 150),
  ('mini_bench', '작은 나무 벤치', 'basic', true, now(), now(), true, 'meadow_right', 160)
on conflict (item_key) do update set
  display_name = excluded.display_name,
  item_kind = excluded.item_kind,
  is_active = excluded.is_active,
  is_daily_findable = excluded.is_daily_findable,
  default_placement_slot = excluded.default_placement_slot,
  daily_find_sort_order = excluded.daily_find_sort_order,
  updated_at = excluded.updated_at;

-- ---------------------------------------------------------------------------
-- 2) 조합 결과물 3종 — garden_decoration_items (2/4 V2 포함 · recipe_result · 매일 발견 대상 아님)
-- ---------------------------------------------------------------------------
insert into public.garden_decoration_items (
  item_key,
  display_name,
  item_kind,
  is_active,
  created_at,
  updated_at,
  is_daily_findable,
  default_placement_slot,
  daily_find_sort_order
) values
  ('crafted_firefly_lantern', '반딧불 정원등', 'recipe_result', true, now(), now(), false, NULL, 0),
  ('crafted_forest_mailbox', '숲 우체통', 'recipe_result', true, now(), now(), false, NULL, 0),
  ('crafted_hedgehog_house', '고슴도치의 작은 집', 'recipe_result', true, now(), now(), false, NULL, 0)
on conflict (item_key) do update set
  display_name = excluded.display_name,
  item_kind = excluded.item_kind,
  is_active = excluded.is_active,
  is_daily_findable = excluded.is_daily_findable,
  default_placement_slot = excluded.default_placement_slot,
  daily_find_sort_order = excluded.daily_find_sort_order,
  updated_at = excluded.updated_at;

-- ---------------------------------------------------------------------------
-- 3) 조합 레시피 3종 — garden_decoration_recipes (2/4 V2 포함 · 지정 재료 2종 + 자유 재료 1개)
-- ---------------------------------------------------------------------------
insert into public.garden_decoration_recipes (
  recipe_key,
  display_name,
  description,
  result_item_key,
  required_items,
  flexible_quantity,
  flexible_item_keys,
  is_enabled,
  sort_order,
  created_at,
  updated_at
) values
  ('firefly_lantern_v1', '반딧불 정원등', '반딧불 병에 숲 리본을 매달아 정원 길을 밝히는 작은 등이 돼요.', 'crafted_firefly_lantern',
   $recipe_json$[{"item_key":"firefly_jar","quantity":1},{"item_key":"forest_ribbon","quantity":1}]$recipe_json$::jsonb,
   1, ARRAY['pink_wildflower', 'white_daisies', 'mushroom_pair', 'mossy_round_rock', 'amber_mushroom', 'leafy_pile', 'tiny_hedgehog', 'tiny_squirrel', 'branch_letter', 'forest_ribbon', 'firefly_jar', 'little_sign', 'acorn_mug', 'stone_stepping', 'paper_windmill', 'mini_bench']::text[], true, 40, now(), now()),
  ('forest_mailbox_v1', '숲 우체통', '낮은 가지의 봉투와 작은 표지판이 모여 숲의 편지를 기다려요.', 'crafted_forest_mailbox',
   $recipe_json$[{"item_key":"branch_letter","quantity":1},{"item_key":"little_sign","quantity":1}]$recipe_json$::jsonb,
   1, ARRAY['pink_wildflower', 'white_daisies', 'mushroom_pair', 'mossy_round_rock', 'amber_mushroom', 'leafy_pile', 'tiny_hedgehog', 'tiny_squirrel', 'branch_letter', 'forest_ribbon', 'firefly_jar', 'little_sign', 'acorn_mug', 'stone_stepping', 'paper_windmill', 'mini_bench']::text[], true, 50, now(), now()),
  ('hedgehog_house_v1', '고슴도치의 작은 집', '낙엽 더미 곁에 고슴도치가 포근히 머물 작은 집이 생겨요.', 'crafted_hedgehog_house',
   $recipe_json$[{"item_key":"tiny_hedgehog","quantity":1},{"item_key":"leafy_pile","quantity":1}]$recipe_json$::jsonb,
   1, ARRAY['pink_wildflower', 'white_daisies', 'mushroom_pair', 'mossy_round_rock', 'amber_mushroom', 'leafy_pile', 'tiny_hedgehog', 'tiny_squirrel', 'branch_letter', 'forest_ribbon', 'firefly_jar', 'little_sign', 'acorn_mug', 'stone_stepping', 'paper_windmill', 'mini_bench']::text[], true, 60, now(), now())
on conflict (recipe_key) do update set
  display_name = excluded.display_name,
  description = excluded.description,
  result_item_key = excluded.result_item_key,
  required_items = excluded.required_items,
  flexible_quantity = excluded.flexible_quantity,
  flexible_item_keys = excluded.flexible_item_keys,
  is_enabled = excluded.is_enabled,
  sort_order = excluded.sort_order,
  updated_at = excluded.updated_at;

-- ---------------------------------------------------------------------------
-- 4) 기존 6종 레시피의 자유 재료(flexible_item_keys)를 새 기본 장식 16종 전체로 갱신
--    decoration-recipes.js BASIC_DECORATION_ITEM_KEYS 와 같은 목록입니다.
-- ---------------------------------------------------------------------------
update public.garden_decoration_recipes
   set flexible_item_keys = ARRAY['pink_wildflower', 'white_daisies', 'mushroom_pair', 'mossy_round_rock', 'amber_mushroom', 'leafy_pile', 'tiny_hedgehog', 'tiny_squirrel', 'branch_letter', 'forest_ribbon', 'firefly_jar', 'little_sign', 'acorn_mug', 'stone_stepping', 'paper_windmill', 'mini_bench']::text[],
       updated_at = now()
 where recipe_key in ('flower_meadow_v1', 'moonlit_mushroom_lamp_v1', 'mossy_path_v1', 'firefly_lantern_v1', 'forest_mailbox_v1', 'hedgehog_house_v1');

-- ---------------------------------------------------------------------------
-- 5) A안 확정 선물 받은 기록 — 새 테이블 (기존 테이블 변경 0)
-- ---------------------------------------------------------------------------
create table if not exists public.garden_decoration_milestones (
  user_id uuid not null,
  milestone_days integer not null check (milestone_days in (3, 7, 14, 30)),
  item_key text not null references public.garden_decoration_items(item_key),
  found_item_id uuid not null,
  claimed_at timestamp with time zone not null default now(),
  primary key (user_id, milestone_days)
);

alter table public.garden_decoration_milestones enable row level security;

drop policy if exists "garden decoration milestone: read my claims" on public.garden_decoration_milestones;
create policy "garden decoration milestone: read my claims"
  on public.garden_decoration_milestones as permissive for select to authenticated
  using (auth.uid() = user_id);

grant select on table public.garden_decoration_milestones to authenticated;

-- 예외 환경 대비: garden_dev_found_items.record_id 에 FK 가 걸려 있으면 NOT NULL 만 풀어
-- 마일스톤 선물 행이 NULL record_id 를 쓸 수 있게 합니다. (FK 가 없으면 아무것도 바꾸지 않음)
do $$
declare
  v_has_record_fk boolean := false;
begin
  select exists (
    select 1
      from pg_constraint c
      join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any(c.conkey)
     where c.conrelid = 'public.garden_dev_found_items'::regclass
       and c.contype = 'f'
       and a.attname = 'record_id'
  ) into v_has_record_fk;
  if v_has_record_fk then
    execute 'alter table public.garden_dev_found_items alter column record_id drop not null';
    raise notice 'garden_dev_found_items.record_id FK detected: NOT NULL relaxed for milestone rewards';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 6) A안 확정 선물 지급 RPC — 누적 기록 일수(KST 서로 다른 기록 날짜) 기준
--    · 멱등: 같은 p_days 를 여러 번 불러도 한 번만 지급하고, 이후에는 기존 결과를 duplicate=true 로 돌려줍니다.
--    · 클라이언트는 이 함수를 garden_decoration_milestones 테이블 조회가 성공했을 때만 호출합니다.
-- ---------------------------------------------------------------------------
create or replace function public.claim_my_garden_milestone_reward_v1(p_days integer)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_user_id uuid := auth.uid();
  v_item_key text;
  v_slot text;
  v_total_days bigint := 0;
  v_storage_state text := 'placed';
  v_existing public.garden_decoration_milestones%rowtype;
  v_found public.garden_dev_found_items%rowtype;
  v_has_record_fk boolean := false;
  v_record_id uuid := null;
begin
  if v_user_id is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;

  if p_days is null or p_days not in (3, 7, 14, 30) then
    raise exception 'INVALID_MILESTONE_DAYS';
  end if;

  -- decoration-recipes.js DAILY_MILESTONES 와 같은 item_key 입니다.
  v_item_key := case p_days
    when 3 then 'firefly_jar'
    when 7 then 'acorn_mug'
    when 14 then 'mini_bench'
    when 30 then 'crafted_moonlit_mushroom_lamp'
  end;

  perform pg_advisory_xact_lock(
    hashtext('garden-milestone:' || v_user_id::text)::bigint
  );

  -- 이미 받은 확정 선물이면 기존 결과를 그대로 돌려줍니다(중복 지급 없음).
  select *
    into v_existing
  from public.garden_decoration_milestones as milestone
  where milestone.user_id = v_user_id
    and milestone.milestone_days = p_days;

  if found then
    select *
      into v_found
    from public.garden_dev_found_items as found
    where found.id = v_existing.found_item_id;

    return jsonb_build_object(
      'ok', true,
      'duplicate', true,
      'milestone_days', p_days,
      'item_id', v_existing.found_item_id::text,
      'item_key', v_existing.item_key,
      'storage_state', coalesce(v_found.storage_state, 'inventory'),
      'placement_slot', coalesce(v_found.placement_slot, 'front_bed_left'),
      'record_id', v_found.record_id,
      'found_at', coalesce(v_found.found_at, v_existing.claimed_at)
    );
  end if;

  -- 누적 기록 일수: KST 날짜 기준 서로 다른 마음 기록 날짜 수 (하루를 놓쳐도 줄지 않음)
  select count(distinct (record.created_at at time zone 'Asia/Seoul')::date)::bigint
    into v_total_days
  from public.garden_records as record
  where record.user_id = v_user_id;

  if v_total_days < p_days then
    raise exception 'MILESTONE_NOT_REACHED';
  end if;

  select catalog.default_placement_slot
    into v_slot
  from public.garden_decoration_items as catalog
  where catalog.item_key = v_item_key
    and catalog.is_active = true;

  if not found then
    raise exception 'MILESTONE_ITEM_NOT_CONFIGURED';
  end if;

  -- 조합 결과물(crafted_*)은 기본 자리가 없으므로 조합 교환 RPC 와 같은 기본 슬롯을 씁니다.
  v_slot := coalesce(v_slot, 'front_bed_left');

  -- 하루 발견과 같은 규칙: 처음 받는 종류는 정원에, 이미 가진 종류(중복)는 보관함에(조합 재료로 사용 가능)
  if exists (
    select 1
    from public.garden_dev_found_items as owned
    where owned.user_id = v_user_id
      and owned.item_key = v_item_key
  ) then
    v_storage_state := 'inventory';
  else
    v_storage_state := 'placed';
  end if;

  -- 하루 기록 1개(record_id UNIQUE)와 겹치지 않게 새 uuid 를 씁니다. FK 환경이면 NULL.
  select exists (
    select 1
      from pg_constraint c
      join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any(c.conkey)
     where c.conrelid = 'public.garden_dev_found_items'::regclass
       and c.contype = 'f'
       and a.attname = 'record_id'
  ) into v_has_record_fk;

  if v_has_record_fk then
    v_record_id := null;
  else
    v_record_id := gen_random_uuid();
  end if;

  insert into public.garden_dev_found_items as inserted (
    user_id,
    record_id,
    item_key,
    placement_slot,
    storage_state,
    found_at
  )
  values (
    v_user_id,
    v_record_id,
    v_item_key,
    v_slot,
    v_storage_state,
    now()
  )
  returning inserted.* into v_found;

  insert into public.garden_decoration_milestones (
    user_id,
    milestone_days,
    item_key,
    found_item_id,
    claimed_at
  )
  values (
    v_user_id,
    p_days,
    v_item_key,
    v_found.id,
    now()
  )
  on conflict (user_id, milestone_days) do nothing;

  return jsonb_build_object(
    'ok', true,
    'duplicate', false,
    'milestone_days', p_days,
    'item_id', v_found.id::text,
    'item_key', v_found.item_key,
    'storage_state', v_found.storage_state,
    'placement_slot', v_found.placement_slot,
    'record_id', v_found.record_id,
    'found_at', v_found.found_at
  );
end;
$function$;

grant execute on function public.claim_my_garden_milestone_reward_v1(integer) to authenticated;

commit;

-- ---------------------------------------------------------------------------
-- [확인 1] 기본 장식 16종 (130~160 새 4종 포함 · 16행이면 성공)
-- ---------------------------------------------------------------------------
select daily_find_sort_order, item_key, display_name, default_placement_slot, is_daily_findable
  from public.garden_decoration_items
 where item_kind = 'basic'
   and is_active = true
 order by daily_find_sort_order;

-- ---------------------------------------------------------------------------
-- [확인 2] 레시피 6종 + 자유 재료 16종 (6행 · flexible_key_count = 16 이면 성공)
-- ---------------------------------------------------------------------------
select r.sort_order, r.recipe_key, r.display_name, r.result_item_key,
       jsonb_array_length(r.required_items) as required_count,
       r.flexible_quantity,
       cardinality(r.flexible_item_keys) as flexible_key_count,
       r.is_enabled
  from public.garden_decoration_recipes r
 order by r.sort_order;

-- ---------------------------------------------------------------------------
-- [확인 3] 마일스톤 테이블·함수 (테이블 0행 · proname 1행이면 성공)
-- ---------------------------------------------------------------------------
select count(*) as milestone_claim_count from public.garden_decoration_milestones;
select p.proname, pg_get_function_identity_arguments(p.oid) as args
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public'
   and p.proname = 'claim_my_garden_milestone_reward_v1';
