-- TODAYFOREST DECORATION RECIPES V2 (2027-01-01)
-- 🧪 특별장식 조합 레시피 3 → 6종 · 운영 DB 데이터 INSERT 전용 (스키마 변경 0 · 함수 교체 0)
--
--  ※ 2027-01-01 3/4 배포부터는 이 파일 대신
--     docs/database/SQL_DAILY_DECORATIONS_AND_MILESTONES_V1.sql 하나만 실행하면 됩니다.
--     (V1 파일이 이 V2 내용을 포함하고, 자유 재료 목록도 새 기본 장식 16종으로 갱신합니다.
--      V1 실행 뒤에 이 V2 파일을 다시 실행하면 자유 재료가 기본 12종으로 되돌아갑니다.)
--
--  ▶ Supabase SQL Editor에 이 파일을 붙여 넣고 한 번 실행하면 됩니다. (여러 번 실행해도 안전 — idempotent)
--  ▶ 바꾸는 것:
--       1) public.garden_decoration_items   3행 (item_kind = 'recipe_result')  — 조합 결과물
--       2) public.garden_decoration_recipes 3행 — 새 조합 레시피
--    기존 3종 레시피(flower_meadow_v1 · moonlit_mushroom_lamp_v1 · mossy_path_v1)와
--    기존 기본 장식 12종 행은 수정하지 않습니다.
--
--  ▶ 적용 전/후 클라이언트 동작
--    · 적용 전: 배포된 클라이언트(app.js loadServerDecorationRecipeKeys)가 운영 DB의 활성 레시피 목록을
--      읽어, 아직 DB에 없는 새 3종은 '준비 중이에요' 카드로만 보여 주고 제작 버튼·목표 칩·보상 힌트에서 뺍니다.
--    · 적용 직후: 같은 클라이언트가 다음 로드부터 새 3종을 바로 만들 수 있습니다
--      (exchange_my_garden_decoration_recipe_v1 은 garden_decoration_recipes 행만 보고 동작).
--      claim_garden_dev_found_item 의 4일차~ "아직 안 만든 레시피 재료 우선" 순서에도 자동 반영됩니다.
--
--  ▶ 재료는 모두 기존 기본 장식 12종만 사용합니다(3단계에서 추가될 새 기본 장식 의존 0).
--       · firefly_lantern_v1   반딧불 정원등       = 반딧불 병 + 숲 리본 + 아무 일반 장식 1개
--       · forest_mailbox_v1    숲 우체통           = 낮은 가지의 봉투 + 작은 표지판 + 아무 일반 장식 1개
--       · hedgehog_house_v1    고슴도치의 작은 집   = 작은 고슴도치 + 낙엽 더미 + 아무 일반 장식 1개
--
--  ▶ 클라이언트 대응(같은 값으로 맞춰 둠)
--       decoration-recipes.js DECORATION_RECIPE_CATALOG (sortOrder 40 · 50 · 60)
--       forest-retention.js CRAFTED · forest-world.js DECORATIONS · garden-alive.js DECO_SPECS
--
--  ▶ 되돌리기(필요할 때만): 먼저 is_enabled = false 로 끄는 것을 권장합니다(이미 만든 사용자 결과물 보존).
--       update public.garden_decoration_recipes set is_enabled = false, updated_at = now()
--        where recipe_key in ('firefly_lantern_v1', 'forest_mailbox_v1', 'hedgehog_house_v1');
--    행 자체를 지우려면 사용자의 crafted_* 발견물(FK)이 없는 것만:
--       delete from public.garden_decoration_recipes
--        where recipe_key in ('firefly_lantern_v1', 'forest_mailbox_v1', 'hedgehog_house_v1');
--       delete from public.garden_decoration_items i
--        where i.item_key in ('crafted_firefly_lantern', 'crafted_forest_mailbox', 'crafted_hedgehog_house')
--          and not exists (select 1 from public.garden_dev_found_items f where f.item_key = i.item_key);

begin;

-- ---------------------------------------------------------------------------
-- 1) 조합 결과물 3종 — garden_decoration_items (recipe_result · 매일 발견 대상 아님 · 기본 자리 없음)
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
-- 2) 조합 레시피 3종 — garden_decoration_recipes (required_items 2종 + 자유 재료 1개)
--    flexible_item_keys = 기존 기본 장식 12종 전체 (decoration-recipes.js BASIC_DECORATION_ITEM_KEYS 와 같은 목록)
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
   1, ARRAY['pink_wildflower', 'white_daisies', 'mushroom_pair', 'mossy_round_rock', 'amber_mushroom', 'leafy_pile', 'tiny_hedgehog', 'tiny_squirrel', 'branch_letter', 'forest_ribbon', 'firefly_jar', 'little_sign']::text[], true, 40, now(), now()),
  ('forest_mailbox_v1', '숲 우체통', '낮은 가지의 봉투와 작은 표지판이 모여 숲의 편지를 기다려요.', 'crafted_forest_mailbox',
   $recipe_json$[{"item_key":"branch_letter","quantity":1},{"item_key":"little_sign","quantity":1}]$recipe_json$::jsonb,
   1, ARRAY['pink_wildflower', 'white_daisies', 'mushroom_pair', 'mossy_round_rock', 'amber_mushroom', 'leafy_pile', 'tiny_hedgehog', 'tiny_squirrel', 'branch_letter', 'forest_ribbon', 'firefly_jar', 'little_sign']::text[], true, 50, now(), now()),
  ('hedgehog_house_v1', '고슴도치의 작은 집', '낙엽 더미 곁에 고슴도치가 포근히 머물 작은 집이 생겨요.', 'crafted_hedgehog_house',
   $recipe_json$[{"item_key":"tiny_hedgehog","quantity":1},{"item_key":"leafy_pile","quantity":1}]$recipe_json$::jsonb,
   1, ARRAY['pink_wildflower', 'white_daisies', 'mushroom_pair', 'mossy_round_rock', 'amber_mushroom', 'leafy_pile', 'tiny_hedgehog', 'tiny_squirrel', 'branch_letter', 'forest_ribbon', 'firefly_jar', 'little_sign']::text[], true, 60, now(), now())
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

commit;

-- ---------------------------------------------------------------------------
-- 3) 적용 확인 (읽기 전용 — 6행이 나오면 성공)
-- ---------------------------------------------------------------------------
select r.sort_order, r.recipe_key, r.display_name, r.result_item_key,
       r.required_items, r.flexible_quantity, r.is_enabled,
       i.display_name as result_name, i.item_kind, i.is_daily_findable
  from public.garden_decoration_recipes r
  join public.garden_decoration_items i on i.item_key = r.result_item_key
 order by r.sort_order;

-- 결과:
--  10 flower_meadow_v1         꽃빛 작은 들판       crafted_flower_meadow
--  20 moonlit_mushroom_lamp_v1 달빛 버섯등          crafted_moonlit_mushroom_lamp
--  30 mossy_path_v1            이끼꽃 숲길          crafted_mossy_path
--  40 firefly_lantern_v1       반딧불 정원등        crafted_firefly_lantern   (신규)
--  50 forest_mailbox_v1        숲 우체통            crafted_forest_mailbox    (신규)
--  60 hedgehog_house_v1        고슴도치의 작은 집  crafted_hedgehog_house    (신규)
