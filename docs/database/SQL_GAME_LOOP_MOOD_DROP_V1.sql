-- TODAYFOREST GAME LOOP MOOD DROP V1 (2026-12-21)
-- 오늘의숲 게임성 Phase 2-A:
--   * 오늘 고른 기분(primary mood)에 어울리는 기본 장식 가중치
--   * 1일차: 기분에 맞는 기본 장식 1종 확정 지급
--   * 2~3일차: '꽃빛 작은 들판'(pink_wildflower + white_daisies + 자유 1) 재료를
--              겹치지 않게 모아 주고, 3일차에는 기분에 맞는 새 기본 장식을 지급
--   * 4일차 이후: 기존 조합 재료 우선 로직 유지 + 기분 일치를 tie-breaker로 보강
-- 시그니처(RETURNS TABLE 포함)는 기존 함수와 똑같이 유지합니다.
-- decoration-recipes.js의 MOOD_DECORATION_PREFERENCES와 기분별 순서를 항상 맞춰 주세요.

create or replace function public.claim_garden_dev_found_item(p_record_id uuid)
returns table(id uuid, item_key text, placement_slot text, found_at timestamp with time zone, position_x numeric, position_y numeric)
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_user_id uuid := auth.uid();
  v_item_key text;
  v_slot text;
  v_storage_state text;
  v_found public.garden_dev_found_items%rowtype;
  v_record public.garden_records%rowtype;
  v_record_number bigint := 0;
  v_primary_mood text := '';
  v_mood_preferences text[] := array[]::text[];
begin
  if v_user_id is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;

  -- 같은 사용자의 동시 요청을 한 건씩 처리합니다.
  perform pg_advisory_xact_lock(
    hashtext('garden-dev-found:' || v_user_id::text)::bigint
  );

  select record.*
    into v_record
  from public.garden_records as record
  where record.id = p_record_id
    and record.user_id = v_user_id
    and (record.created_at at time zone 'Asia/Seoul')::date
      = (now() at time zone 'Asia/Seoul')::date;

  if not found then
    raise exception 'TODAY_RECORD_NOT_FOUND';
  end if;

  -- 같은 오늘 기록으로 이미 받았다면 기존 결과를 그대로 반환합니다.
  select found.*
    into v_found
  from public.garden_dev_found_items as found
  where found.record_id = p_record_id
    and found.user_id = v_user_id
  limit 1;

  if found then
    return query
    select
      v_found.id,
      v_found.item_key,
      v_found.placement_slot,
      v_found.found_at,
      v_found.position_x,
      v_found.position_y;
    return;
  end if;

  -- 오늘 기록이 이미 저장되어 있으므로 전체 기록 수 1 = 첫날 기록입니다.
  select count(*)::bigint
    into v_record_number
  from public.garden_records as record
  where record.user_id = v_user_id;

  v_primary_mood := split_part(coalesce(v_record.mood, ''), '|', 1);

  -- 기분별 기본 장식 선호 순서 (decoration-recipes.js MOOD_DECORATION_PREFERENCES와 동일)
  v_mood_preferences := case v_primary_mood
    when 'happy' then array['pink_wildflower','white_daisies','amber_mushroom','forest_ribbon','tiny_squirrel']
    when 'excited' then array['pink_wildflower','forest_ribbon','amber_mushroom','white_daisies','firefly_jar']
    when 'proud' then array['white_daisies','pink_wildflower','little_sign','forest_ribbon','amber_mushroom']
    when 'grateful' then array['white_daisies','pink_wildflower','branch_letter','forest_ribbon']
    when 'comfortable' then array['mossy_round_rock','white_daisies','leafy_pile','mushroom_pair','tiny_hedgehog']
    when 'calm' then array['mossy_round_rock','leafy_pile','mushroom_pair','amber_mushroom','firefly_jar']
    when 'good' then array['white_daisies','pink_wildflower','amber_mushroom','leafy_pile','little_sign']
    when 'complex' then array['leafy_pile','mossy_round_rock','branch_letter','firefly_jar','little_sign']
    when 'tired' then array['mushroom_pair','mossy_round_rock','tiny_hedgehog','firefly_jar']
    when 'sad' then array['white_daisies','branch_letter','tiny_hedgehog','firefly_jar']
    when 'upset' then array['mushroom_pair','tiny_hedgehog','leafy_pile','branch_letter']
    when 'anxious' then array['mossy_round_rock','firefly_jar','tiny_squirrel','mushroom_pair']
    when 'neutral' then array['leafy_pile','white_daisies','little_sign','mossy_round_rock','amber_mushroom']
    when 'lonely' then array['pink_wildflower','tiny_squirrel','branch_letter','forest_ribbon','firefly_jar']
    when 'frustrated' then array['leafy_pile','little_sign','mossy_round_rock','forest_ribbon']
    when 'angry' then array['mossy_round_rock','leafy_pile','white_daisies','firefly_jar']
    when 'regretful' then array['amber_mushroom','branch_letter','leafy_pile','white_daisies']
    when 'disappointed' then array['white_daisies','tiny_hedgehog','branch_letter','tiny_squirrel']
    else array[]::text[]
  end;

  with first_recipe_requirements as (
    select
      requirement.value ->> 'item_key' as item_key,
      sum(
        greatest(
          0,
          coalesce((requirement.value ->> 'quantity')::integer, 0)
        )
      )::bigint as required_quantity
    from public.garden_decoration_recipes as recipe
    cross join lateral jsonb_array_elements(recipe.required_items) as requirement(value)
    where recipe.is_enabled = true
      and not exists (
        select 1
        from public.garden_decoration_recipe_exchanges as exchange
        where exchange.user_id = v_user_id
          and exchange.recipe_key = recipe.recipe_key
          and exchange.status = 'completed'
      )
      and nullif(requirement.value ->> 'item_key', '') is not null
    group by requirement.value ->> 'item_key'
  ),
  inventory_counts as (
    select
      found.item_key,
      count(*)::bigint as inventory_quantity
    from public.garden_dev_found_items as found
    where found.user_id = v_user_id
      and found.storage_state = 'inventory'
    group by found.item_key
  ),
  owned_counts as (
    select
      found.item_key,
      count(*)::bigint as owned_quantity
    from public.garden_dev_found_items as found
    where found.user_id = v_user_id
    group by found.item_key
  ),
  starter_recipe_required as (
    select distinct
      requirement.value ->> 'item_key' as item_key
    from public.garden_decoration_recipes as recipe
    cross join lateral jsonb_array_elements(recipe.required_items) as requirement(value)
    where recipe.recipe_key = 'flower_meadow_v1'
      and recipe.is_enabled = true
      and nullif(requirement.value ->> 'item_key', '') is not null
  ),
  candidates as (
    select
      catalog.item_key,
      catalog.default_placement_slot,
      catalog.daily_find_sort_order as sort_order,
      coalesce(recipe_need.required_quantity, 0) as required_quantity,
      coalesce(inventory.inventory_quantity, 0) as inventory_quantity,
      coalesce(owned.owned_quantity, 0) as owned_quantity,
      coalesce(counts.claim_count, 0) as claim_count,
      array_position(v_mood_preferences, catalog.item_key) as mood_rank,
      case
        when starter_required.item_key is not null
          and coalesce(owned.owned_quantity, 0) = 0
        then 0 else 1
      end as starter_missing_rank
    from public.garden_decoration_items as catalog
    left join public.garden_decoration_claim_counts as counts
      on counts.user_id = v_user_id
      and counts.item_key = catalog.item_key
    left join first_recipe_requirements as recipe_need
      on recipe_need.item_key = catalog.item_key
    left join inventory_counts as inventory
      on inventory.item_key = catalog.item_key
    left join owned_counts as owned
      on owned.item_key = catalog.item_key
    left join starter_recipe_required as starter_required
      on starter_required.item_key = catalog.item_key
    where catalog.is_active = true
      and catalog.is_daily_findable = true
      and catalog.item_kind = 'basic'
      and catalog.default_placement_slot is not null
  )
  select
    candidate.item_key,
    candidate.default_placement_slot
    into
    v_item_key,
    v_slot
  from candidates as candidate
  order by
    case
      when v_record_number = 1 then
        case when candidate.mood_rank is not null then 0 else 1 end
      when v_record_number in (2, 3) then candidate.starter_missing_rank
      else case when candidate.required_quantity > candidate.inventory_quantity then 0 else 1 end
    end asc,
    case
      when v_record_number = 1 then candidate.owned_quantity
      when v_record_number in (2, 3) then case when candidate.mood_rank is not null then 0 else 1 end
      else -greatest(candidate.required_quantity - candidate.inventory_quantity, 0)
    end asc,
    case
      when v_record_number = 1 then coalesce(candidate.mood_rank, 9999)
      when v_record_number in (2, 3) then candidate.owned_quantity
      else case when candidate.mood_rank is not null then 0 else 1 end
    end asc,
    case
      when v_record_number = 1 then candidate.claim_count
      when v_record_number in (2, 3) then coalesce(candidate.mood_rank, 9999)
      else case when candidate.claim_count = 0 then 0 else 1 end
    end asc,
    case
      when v_record_number in (2, 3) then 0::bigint
      else candidate.claim_count
    end asc,
    md5(
      v_user_id::text || ':' ||
      p_record_id::text || ':' ||
      candidate.item_key
    ) asc,
    candidate.sort_order asc,
    candidate.item_key asc
  limit 1;

  if v_item_key is null or v_slot is null then
    raise exception 'DAILY_FINDABLE_ITEM_NOT_CONFIGURED';
  end if;

  -- 같은 종류를 이미 가지고 있으면 중복 발견품은 자동으로 보관함에 넣습니다.
  v_storage_state := case
    when exists (
      select 1
      from public.garden_dev_found_items as owned
      where owned.user_id = v_user_id
        and owned.item_key = v_item_key
    ) then 'inventory'
    else 'placed'
  end;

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
    p_record_id,
    v_item_key,
    v_slot,
    v_storage_state,
    now()
  )
  returning inserted.* into v_found;

  insert into public.garden_decoration_claim_counts (
    user_id,
    item_key,
    claim_count,
    first_claimed_at,
    last_claimed_at,
    updated_at
  )
  values (
    v_user_id,
    v_item_key,
    1,
    v_found.found_at,
    v_found.found_at,
    now()
  )
  on conflict on constraint garden_decoration_claim_counts_pkey do update
  set claim_count = public.garden_decoration_claim_counts.claim_count + 1,
      first_claimed_at = coalesce(
        public.garden_decoration_claim_counts.first_claimed_at,
        excluded.first_claimed_at
      ),
      last_claimed_at = excluded.last_claimed_at,
      updated_at = now();

  return query
  select
    v_found.id,
    v_found.item_key,
    v_found.placement_slot,
    v_found.found_at,
    v_found.position_x,
    v_found.position_y;
end;
$function$;
