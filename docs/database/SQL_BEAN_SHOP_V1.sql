-- TODAYFOREST FOREST BEAN SHOP V1 (2027-01-01)
-- 🫘 숲콩 + 가구/장식 상점(1단계)을 한 번에 활성화하는 idempotent SQL
--
--  ▶ Supabase SQL Editor에 이 파일을 붙여 넣고 한 번 실행하면 됩니다. (여러 번 실행해도 안전)
--  ▶ 이 파일이 하는 일
--       1) public.garden_decoration_items.item_kind CHECK 에 'shop' 추가
--            (기존 허용값 'basic' · 'recipe_result' · 'event' 는 그대로 유지)
--       2) public.garden_decoration_items 상점 장식 10종 추가
--            item_kind = 'shop' · is_daily_findable = false · default_placement_slot = 기존 12슬롯 중 하나
--            → 매일 반짝이 랜덤 풀(claim_garden_dev_found_item: item_kind='basic' AND is_daily_findable)에서 자동 제외
--       3) 새 테이블 5개
--            · garden_bean_wallet     (내 숲콩 지갑: balance · lifetime_earned · lifetime_spent)
--            · garden_bean_ledger     (숲콩 원장: ±amount · balance_after · source_type · source_id, UNIQUE(user, source_type, source_id))
--            · garden_shop_items      (상점 진열: item_key · price_beans · category · sort_order · is_active · available_from/until)
--            · garden_shop_purchases  (구매 기록: UNIQUE(user_id, client_request_id) 멱등 키 · found_item_id)
--            · garden_shop_wishes     (목표 찜: user_id PK 1명 1개)
--       4) 상점 진열 10행 (소형 10·15·20 / 가구 30·40·55·60 / 특별 80·100·120 — 합 530 숲콩)
--       5) RPC 6개 (전부 SECURITY DEFINER · set search_path · authenticated 만 execute)
--            · get_my_garden_shop_state_v1()                       지갑·상점·찜·오늘 현황 조회 (준비 여부 판정)
--            · claim_my_garden_bean_daily_v1(p_record_id uuid)     오늘 첫 기록 +10 · 누적 3/7/14/30일 보너스 +15/+25/+40/+80
--            · claim_my_garden_bean_from_cheers_v1()               모두의 숲 마음 남기기 +1 (하루 최대 5회)
--            · exchange_my_garden_duplicate_for_beans_v1(p_found_item_id uuid)  보관함 중복 기본장식 1개 → 숲콩 +3
--            · buy_garden_shop_item_v1(p_item_key text, p_client_request_id text)  숲콩 차감 → 보관함 입고 (멱등)
--            · set_my_garden_shop_wish_v1(p_item_key text default null)  목표 찜 저장/해제 (1명 1개)
--
--  ▶ 소급 지급 (기존 유저 1회)
--       SQL 적용 뒤 처음으로 claim_my_garden_bean_daily_v1 을 부르면
--         · 그날 기록이 있으면 +10
--         · 이미 넘긴 누적 3/7/14/30일 보너스(+15/+25/+40/+80, 최대 160)를 한 번에 지급
--       예) 30일 이상 기록한 계정 → 160 + 오늘 기록 10 = 170 숲콩.
--       (지난 날들의 매일 +10 은 소급하지 않습니다 — 과도한 일시 지급 방지)
--       클라이언트는 앱을 열 때 오늘 기록이 있고 오늘 daily_record 원장이 없으면 이 RPC 를 자동 호출합니다.
--
--  ▶ 이 파일이 하지 않는 일 (안전)
--       · public.claim_garden_dev_found_item 함수를 덮어쓰지 않습니다.
--         (상점 아이템은 item_kind='shop' · is_daily_findable=false 라 후보에 자동 제외)
--       · 기존 기록·장식·친구·모두의 숲·블로그 포인트(blog_users.points)·숲의 기념 조각(localStorage)을
--         읽거나 바꾸지 않습니다. 숲콩은 완전히 별도 원장입니다.
--       · 기존 유저 데이터를 지우거나 바꾸지 않습니다. (상점 아이템 행·진열 10행만 upsert)
--
--  ▶ 적용 전/후 클라이언트 동작 (배포된 app.js)
--       · 적용 전: get_my_garden_shop_state_v1 이 없어도 오류 토스트 없이
--         「상점 준비 중이에요」 + 미리보기 카탈로그(가격·효과·찜하기 UI 체험)만 보여 줍니다.
--         구매·교환 RPC 호출 0회, 가짜 숲콩 차감 0회.
--       · 적용 직후: 다음 로드에서 잔액(소급 포함)을 읽어 정원 상단에 🫘 잔액 칩과 🎯 찜 배너를 보여 줍니다.
--       · 클라이언트 선배포 → SQL 적용 순서 안전 (반대도 안전).

-- ---------------------------------------------------------------------------
-- [0] 실행 전 읽기 전용 확인 — 먼저 눈으로 확인하세요.
-- ---------------------------------------------------------------------------
-- [0-a] 기존 일일 발견 RPC 정의 (이 파일은 이 함수를 수정하지 않습니다)
--   후보 조건에 item_kind = 'basic' AND is_daily_findable = true 가 있는지 확인합니다.
-- select pg_get_functiondef('public.claim_garden_dev_found_item(uuid)'::regprocedure) as existing_claim_function;
--
-- [0-b] garden_decoration_items 의 item_kind CHECK 제약 확인 (기존 허용값에 shop 이 없어야 정상)
-- select conname, pg_get_constraintdef(oid) as definition
--   from pg_constraint
--  where conrelid = 'public.garden_decoration_items'::regclass and contype = 'c';
--
-- [0-c] 이미 적용된 상태인지 확인 (모두 null 이면 첫 적용)
-- select to_regclass('public.garden_bean_wallet') as wallet_table,
--        to_regclass('public.garden_bean_ledger') as ledger_table,
--        to_regclass('public.garden_shop_items') as shop_items_table,
--        to_regclass('public.garden_shop_purchases') as purchases_table,
--        to_regclass('public.garden_shop_wishes') as wishes_table;
--
-- [0-d] 상점 아이템이 매일 반짝이 후보에 들어가지 않는지 적용 후 확인 (16행 · 모두 shop=false)
-- select item_kind, count(*) from public.garden_decoration_items where is_active = true group by item_kind order by item_kind;

begin;

-- ---------------------------------------------------------------------------
-- 1) item_kind CHECK 에 'shop' 추가 (기존 행 영향 0 · 여러 번 실행해도 안전)
--    이름이 다른 item_kind CHECK 가 있어도 함께 정리한 뒤 4개 허용값으로 다시 만듭니다.
-- ---------------------------------------------------------------------------
do $$
declare
  r record;
begin
  for r in
    select conname
      from pg_constraint
     where conrelid = 'public.garden_decoration_items'::regclass
       and contype = 'c'
       and pg_get_constraintdef(oid) ilike '%item_kind%'
  loop
    execute format('alter table public.garden_decoration_items drop constraint %I', r.conname);
  end loop;
end $$;

alter table public.garden_decoration_items
  add constraint garden_decoration_items_item_kind_check
  check (item_kind = any (array['basic'::text, 'recipe_result'::text, 'event'::text, 'shop'::text]));

-- ---------------------------------------------------------------------------
-- 2) 상점 장식 10종 — garden_decoration_items
--    item_kind='shop' · is_daily_findable=false → 매일 반짝이 랜덤 풀에서 자동 제외
--    default_placement_slot 은 garden_dev_found_items.placement_slot CHECK(12종) 안의 값
-- ---------------------------------------------------------------------------
insert into public.garden_decoration_items (
  item_key, display_name, item_kind, is_active, created_at, updated_at,
  is_daily_findable, default_placement_slot, daily_find_sort_order
) values
  ('shop_pinecone_candle',   '솔방울 촛불',        'shop', true, now(), now(), false, 'path_left',         0),
  ('shop_watering_can',      '청록 물뿌리개',      'shop', true, now(), now(), false, 'meadow_left',       0),
  ('shop_bird_bath',         '참새 목욕 그릇',     'shop', true, now(), now(), false, 'meadow_right',      0),
  ('shop_swing_bench',       '그네 나무 벤치',     'shop', true, now(), now(), false, 'meadow_right',      0),
  ('shop_birch_tea_table',   '자작나무 티 테이블', 'shop', true, now(), now(), false, 'front_bed_right',   0),
  ('shop_straw_parasol',     '밀짚 파라솔',        'shop', true, now(), now(), false, 'back_garden_right', 0),
  ('shop_rope_hammock',      '나무 그늘 해먹',     'shop', true, now(), now(), false, 'back_garden_left',  0),
  ('shop_moss_arch_gate',    '이끼 달빛 아치문',   'shop', true, now(), now(), false, 'back_garden_left',  0),
  ('shop_pond_bridge',       '작은 연못과 나뭇다리','shop', true, now(), now(), false, 'path_right',        0),
  ('shop_glass_greenhouse',  '작은 유리 온실',     'shop', true, now(), now(), false, 'front_bed_left',    0)
on conflict (item_key) do update set
  display_name = excluded.display_name,
  item_kind = excluded.item_kind,
  is_active = excluded.is_active,
  is_daily_findable = excluded.is_daily_findable,
  default_placement_slot = excluded.default_placement_slot,
  daily_find_sort_order = excluded.daily_find_sort_order,
  updated_at = excluded.updated_at;

-- ---------------------------------------------------------------------------
-- 3) 새 테이블 5개 (기존 테이블 컬럼 변경 없음 · 모두 create table if not exists)
-- ---------------------------------------------------------------------------
create table if not exists public.garden_bean_wallet (
  user_id uuid not null references auth.users(id) on delete cascade,
  balance integer not null default 0 check (balance >= 0),
  lifetime_earned integer not null default 0 check (lifetime_earned >= 0),
  lifetime_spent integer not null default 0 check (lifetime_spent >= 0),
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  primary key (user_id)
);

create table if not exists public.garden_bean_ledger (
  id bigint generated by default as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  amount integer not null check (amount <> 0),
  balance_after integer not null check (balance_after >= 0),
  source_type text not null
    check (source_type in ('daily_record', 'milestone_bonus', 'world_cheer', 'duplicate_exchange', 'shop_purchase')),
  source_id text not null,
  memo text not null default '',
  created_at timestamp with time zone not null default now(),
  constraint garden_bean_ledger_user_source_key unique (user_id, source_type, source_id)
);

create index if not exists garden_bean_ledger_user_created_idx
  on public.garden_bean_ledger (user_id, created_at desc);

create table if not exists public.garden_shop_items (
  item_key text not null references public.garden_decoration_items(item_key) on update cascade,
  price_beans integer not null check (price_beans > 0),
  category text not null default 'small' check (category in ('small', 'furniture', 'special', 'display')),
  sort_order integer not null default 0,
  is_active boolean not null default true,
  available_from date,
  available_until date,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  primary key (item_key)
);

create table if not exists public.garden_shop_purchases (
  id bigint generated by default as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  client_request_id text not null,
  item_key text not null references public.garden_shop_items(item_key),
  price_beans integer not null check (price_beans > 0),
  balance_after integer check (balance_after is null or balance_after >= 0),
  found_item_id uuid references public.garden_dev_found_items(id) on delete set null,
  status text not null default 'processing' check (status in ('processing', 'completed')),
  created_at timestamp with time zone not null default now(),
  completed_at timestamp with time zone,
  constraint garden_shop_purchases_user_request_key unique (user_id, client_request_id)
);

create index if not exists garden_shop_purchases_user_created_idx
  on public.garden_shop_purchases (user_id, created_at desc);

create table if not exists public.garden_shop_wishes (
  user_id uuid not null references auth.users(id) on delete cascade,
  item_key text not null references public.garden_shop_items(item_key),
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  primary key (user_id)
);

comment on table public.garden_bean_wallet is '🫘 숲콩 지갑 — 쓰기는 RPC 만. 블로그 작업실 포인트·숲의 기념 조각과 무관.';
comment on table public.garden_bean_ledger is '🫘 숲콩 원장 — UNIQUE(user_id, source_type, source_id) 로 지급·차감 멱등.';
comment on table public.garden_shop_items is '🫘 숲콩 상점 진열 — price_beans 가 가격의 진실(클라이언트 배포 없이 조정 가능).';
comment on table public.garden_shop_purchases is '🫘 숲콩 상점 구매 — UNIQUE(user_id, client_request_id) 로 이중 결제 방지.';
comment on table public.garden_shop_wishes is '🫘 숲콩 상점 목표 찜 — 1명 1개.';

-- 예외 환경 대비: garden_dev_found_items.record_id 에 FK 가 걸려 있으면 NOT NULL 만 풀어
-- 상점 구매 행이 NULL record_id 를 쓸 수 있게 합니다. (FK 가 없으면 아무것도 바꾸지 않음)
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
  end if;
end $$;

-- RLS · 권한: 읽기만 select, 쓰기는 SECURITY DEFINER RPC 로만
alter table public.garden_bean_wallet enable row level security;
alter table public.garden_bean_ledger enable row level security;
alter table public.garden_shop_items enable row level security;
alter table public.garden_shop_purchases enable row level security;
alter table public.garden_shop_wishes enable row level security;

drop policy if exists "garden bean wallet: read my wallet" on public.garden_bean_wallet;
create policy "garden bean wallet: read my wallet"
  on public.garden_bean_wallet as permissive for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "garden bean ledger: read my ledger" on public.garden_bean_ledger;
create policy "garden bean ledger: read my ledger"
  on public.garden_bean_ledger as permissive for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "garden shop items: public read" on public.garden_shop_items;
create policy "garden shop items: public read"
  on public.garden_shop_items as permissive for select to anon, authenticated
  using (true);

drop policy if exists "garden shop purchases: read my purchases" on public.garden_shop_purchases;
create policy "garden shop purchases: read my purchases"
  on public.garden_shop_purchases as permissive for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "garden shop wishes: read my wish" on public.garden_shop_wishes;
create policy "garden shop wishes: read my wish"
  on public.garden_shop_wishes as permissive for select to authenticated
  using (auth.uid() = user_id);

revoke all on table public.garden_bean_wallet from public, anon, authenticated;
revoke all on table public.garden_bean_ledger from public, anon, authenticated;
revoke all on table public.garden_shop_items from public, anon, authenticated;
revoke all on table public.garden_shop_purchases from public, anon, authenticated;
revoke all on table public.garden_shop_wishes from public, anon, authenticated;

grant select on table public.garden_bean_wallet to authenticated;
grant select on table public.garden_bean_ledger to authenticated;
grant select on table public.garden_shop_items to anon, authenticated;
grant select on table public.garden_shop_purchases to authenticated;
grant select on table public.garden_shop_wishes to authenticated;

-- ---------------------------------------------------------------------------
-- 4) 상점 진열 10행 — 가격·분류·정렬 (합계 530 숲콩)
--    다시 실행해도 가격·분류·정렬·활성만 갱신하고, 운영에서 바꾼 판매 기간(available_from/until)은 보존합니다.
-- ---------------------------------------------------------------------------
insert into public.garden_shop_items (item_key, price_beans, category, sort_order, is_active) values
  ('shop_pinecone_candle',  10,  'small',     10,  true),
  ('shop_watering_can',     15,  'small',     20,  true),
  ('shop_bird_bath',        20,  'small',     30,  true),
  ('shop_swing_bench',      30,  'furniture', 40,  true),
  ('shop_birch_tea_table',  40,  'furniture', 50,  true),
  ('shop_straw_parasol',    55,  'furniture', 60,  true),
  ('shop_rope_hammock',     60,  'furniture', 70,  true),
  ('shop_moss_arch_gate',   80,  'special',   80,  true),
  ('shop_pond_bridge',      100, 'special',   90,  true),
  ('shop_glass_greenhouse', 120, 'special',   100, true)
on conflict (item_key) do update set
  price_beans = excluded.price_beans,
  category = excluded.category,
  sort_order = excluded.sort_order,
  is_active = excluded.is_active,
  updated_at = now();

-- ---------------------------------------------------------------------------
-- 5) 지갑·상점 상태 조회 RPC
--    클라이언트가 이 함수 호출에 성공하면 상점 준비 완료(serverReady=true)로 판단합니다.
--    함수가 없거나 실패하면 클라이언트는 '상점 준비 중' 미리보기만 보여 주고 구매·교체 RPC 를 부르지 않습니다.
-- ---------------------------------------------------------------------------
create or replace function public.get_my_garden_shop_state_v1()
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_user_id uuid := auth.uid();
  v_today date := (now() at time zone 'Asia/Seoul')::date;
  v_wallet public.garden_bean_wallet%rowtype;
  v_wish text;
  v_items jsonb := '[]'::jsonb;
  v_daily_claimed boolean := false;
  v_cheers_awarded integer := 0;
begin
  if v_user_id is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '42501';
  end if;

  select * into v_wallet from public.garden_bean_wallet where user_id = v_user_id;
  select w.item_key into v_wish from public.garden_shop_wishes w where w.user_id = v_user_id;

  select coalesce(jsonb_agg(jsonb_build_object(
           'item_key', s.item_key,
           'price_beans', s.price_beans,
           'category', s.category,
           'sort_order', s.sort_order,
           'is_active', s.is_active,
           'available_from', s.available_from,
           'available_until', s.available_until
         ) order by s.sort_order, s.item_key), '[]'::jsonb)
    into v_items
    from public.garden_shop_items as s
   where s.is_active = true;

  select exists (
    select 1 from public.garden_bean_ledger l
     where l.user_id = v_user_id
       and l.source_type = 'daily_record'
       and l.source_id = v_today::text
  ) into v_daily_claimed;

  select count(*)::integer into v_cheers_awarded
    from public.garden_bean_ledger l
   where l.user_id = v_user_id
     and l.source_type = 'world_cheer'
     and l.source_id like v_today::text || ':%';

  return jsonb_build_object(
    'ok', true,
    'wallet', jsonb_build_object(
      'balance', coalesce(v_wallet.balance, 0),
      'lifetime_earned', coalesce(v_wallet.lifetime_earned, 0),
      'lifetime_spent', coalesce(v_wallet.lifetime_spent, 0)
    ),
    'shop_items', v_items,
    'wish', v_wish,
    'today', jsonb_build_object(
      'date', v_today::text,
      'daily_record_claimed', v_daily_claimed,
      'cheers_awarded', v_cheers_awarded,
      'cheers_limit', 5
    )
  );
end;
$function$;

revoke all on function public.get_my_garden_shop_state_v1() from public, anon, authenticated;
grant execute on function public.get_my_garden_shop_state_v1() to authenticated;

-- ---------------------------------------------------------------------------
-- 6) 매일 첫 기록 +10 · 누적 3/7/14/30일 보너스 +15/+25/+40/+80
--    · 멱등 키: daily_record = KST날짜 / milestone_bonus = day_3|day_7|day_14|day_30
--    · 누적 일수는 A안 확정 선물 RPC 와 같은 식: KST 날짜로 서로 다른 기록 날짜 수
--    · 오늘 기록이 아니거나 내 기록이 아니면 지급하지 않습니다(TODAY_RECORD_NOT_FOUND).
--    · 기존 유저 소급: SQL 적용 뒤 처음 성공한 호출에서 그동안 넘긴 누적 보너스를 한 번에 지급.
-- ---------------------------------------------------------------------------
create or replace function public.claim_my_garden_bean_daily_v1(p_record_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_user_id uuid := auth.uid();
  v_today date := (now() at time zone 'Asia/Seoul')::date;
  v_wallet public.garden_bean_wallet%rowtype;
  v_bal integer;
  v_gain integer := 0;
  v_daily integer := 0;
  v_days bigint := 0;
  v_rows integer := 0;
  v_ms jsonb := '[]'::jsonb;
  r record;
begin
  if v_user_id is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '42501';
  end if;

  if p_record_id is null or not exists (
    select 1 from public.garden_records g
     where g.id = p_record_id
       and g.user_id = v_user_id
       and (g.created_at at time zone 'Asia/Seoul')::date = v_today
  ) then
    raise exception 'TODAY_RECORD_NOT_FOUND' using errcode = 'P0001';
  end if;

  perform pg_advisory_xact_lock(hashtext('garden-bean:' || v_user_id::text)::bigint);

  insert into public.garden_bean_wallet (user_id) values (v_user_id) on conflict (user_id) do nothing;
  select * into v_wallet from public.garden_bean_wallet where user_id = v_user_id for update;
  v_bal := v_wallet.balance;

  -- 매일 첫 기록 +10 (source_id = KST 날짜 → 하루 1회)
  insert into public.garden_bean_ledger (user_id, amount, balance_after, source_type, source_id, memo)
  values (v_user_id, 10, v_bal + 10, 'daily_record', v_today::text, '오늘의 첫 마음')
  on conflict (user_id, source_type, source_id) do nothing;
  get diagnostics v_rows = row_count;
  if v_rows > 0 then
    v_bal := v_bal + 10;
    v_gain := v_gain + 10;
    v_daily := 10;
  end if;

  -- 누적 3·7·14·30일 보너스 (A안 확정 선물과 같은 "서로 다른 KST 기록 날짜" 수)
  select count(distinct (g.created_at at time zone 'Asia/Seoul')::date)::bigint
    into v_days
    from public.garden_records as g
   where g.user_id = v_user_id;

  for r in select * from (values (3, 15), (7, 25), (14, 40), (30, 80)) as m(d, amt)
  loop
    if v_days >= r.d then
      insert into public.garden_bean_ledger (user_id, amount, balance_after, source_type, source_id, memo)
      values (v_user_id, r.amt, v_bal + r.amt, 'milestone_bonus', 'day_' || r.d, r.d || '일 기록 보너스')
      on conflict (user_id, source_type, source_id) do nothing;
      get diagnostics v_rows = row_count;
      if v_rows > 0 then
        v_bal := v_bal + r.amt;
        v_gain := v_gain + r.amt;
        v_ms := v_ms || jsonb_build_array(jsonb_build_object('days', r.d, 'amount', r.amt));
      end if;
    end if;
  end loop;

  if v_gain > 0 then
    update public.garden_bean_wallet
       set balance = v_bal,
           lifetime_earned = lifetime_earned + v_gain,
           updated_at = now()
     where user_id = v_user_id;
  end if;

  return jsonb_build_object(
    'ok', true,
    'daily_awarded', v_daily,
    'milestone_awarded', v_ms,
    'awarded_total', v_gain,
    'balance', v_bal,
    'total_days', v_days
  );
end;
$function$;

revoke all on function public.claim_my_garden_bean_daily_v1(uuid) from public, anon, authenticated;
grant execute on function public.claim_my_garden_bean_daily_v1(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 7) 모두의 숲에서 마음 남기기 → 숲콩 +1 (하루 최대 5회)
--    · 근거: garden_world_cheers 에서 오늘(KST) 내가 남긴 응원 행
--    · 멱등 키: world_cheer = 'YYYY-MM-DD:<나무 주인 user_id>'
--    · 이미 오늘 5개를 받았으면 더 지급하지 않습니다.
-- ---------------------------------------------------------------------------
create or replace function public.claim_my_garden_bean_from_cheers_v1()
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_user_id uuid := auth.uid();
  v_today date := (now() at time zone 'Asia/Seoul')::date;
  v_wallet public.garden_bean_wallet%rowtype;
  v_bal integer;
  v_gain integer := 0;
  v_today_count integer := 0;
  v_rows integer := 0;
  v_cheer record;
begin
  if v_user_id is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '42501';
  end if;

  perform pg_advisory_xact_lock(hashtext('garden-bean:' || v_user_id::text)::bigint);

  insert into public.garden_bean_wallet (user_id) values (v_user_id) on conflict (user_id) do nothing;
  select * into v_wallet from public.garden_bean_wallet where user_id = v_user_id for update;
  v_bal := v_wallet.balance;

  select count(*)::integer into v_today_count
    from public.garden_bean_ledger l
   where l.user_id = v_user_id
     and l.source_type = 'world_cheer'
     and l.source_id like v_today::text || ':%';

  for v_cheer in
    select c.tree_user_id
      from public.garden_world_cheers c
     where c.cheerer_id = v_user_id
       and c.cheer_date = v_today
     order by c.created_at asc, c.tree_user_id::text asc
  loop
    exit when v_today_count >= 5;
    insert into public.garden_bean_ledger (user_id, amount, balance_after, source_type, source_id, memo)
    values (v_user_id, 1, v_bal + 1, 'world_cheer', v_today::text || ':' || v_cheer.tree_user_id::text, '모두의 숲 마음 남기기')
    on conflict (user_id, source_type, source_id) do nothing;
    get diagnostics v_rows = row_count;
    if v_rows > 0 then
      v_bal := v_bal + 1;
      v_gain := v_gain + 1;
      v_today_count := v_today_count + 1;
    end if;
  end loop;

  if v_gain > 0 then
    update public.garden_bean_wallet
       set balance = v_bal,
           lifetime_earned = lifetime_earned + v_gain,
           updated_at = now()
     where user_id = v_user_id;
  end if;

  return jsonb_build_object(
    'ok', true,
    'awarded', v_gain,
    'today_awarded', v_today_count,
    'daily_limit', 5,
    'balance', v_bal
  );
end;
$function$;

revoke all on function public.claim_my_garden_bean_from_cheers_v1() from public, anon, authenticated;
grant execute on function public.claim_my_garden_bean_from_cheers_v1() to authenticated;

-- ---------------------------------------------------------------------------
-- 8) 보관함 중복 기본장식 1개 → 숲콩 +3
--    · 보관함(storage_state='inventory')의 item_kind='basic' 행만 교환 가능
--    · 조합 특별장식(crafted_*)·상점장식(shop_*)은 교환 불가 → 우회(구매→환전) 차단
--    · 교환하면 그 행은 삭제되어 조합 재료에서도 빠집니다(유저 선택).
--    · 멱등 키: duplicate_exchange = found_item_id
-- ---------------------------------------------------------------------------
create or replace function public.exchange_my_garden_duplicate_for_beans_v1(p_found_item_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_user_id uuid := auth.uid();
  v_found public.garden_dev_found_items%rowtype;
  v_catalog public.garden_decoration_items%rowtype;
  v_wallet public.garden_bean_wallet%rowtype;
  v_bal integer;
  v_rows integer := 0;
  v_existing_id bigint;
begin
  if v_user_id is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '42501';
  end if;
  if p_found_item_id is null then
    raise exception 'INVALID_REQUEST' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtext('garden-bean:' || v_user_id::text)::bigint);

  -- 이미 교환된 행(재시도)인지 먼저 확인 — 삭제된 뒤에도 같은 결과를 돌려줍니다.
  select l.id into v_existing_id
    from public.garden_bean_ledger l
   where l.user_id = v_user_id
     and l.source_type = 'duplicate_exchange'
     and l.source_id = p_found_item_id::text;
  if v_existing_id is not null then
    select * into v_wallet from public.garden_bean_wallet where user_id = v_user_id;
    return jsonb_build_object(
      'ok', true,
      'duplicate', true,
      'awarded', 0,
      'balance', coalesce(v_wallet.balance, 0),
      'found_item_id', p_found_item_id::text
    );
  end if;

  select * into v_found
    from public.garden_dev_found_items
   where id = p_found_item_id
     and user_id = v_user_id
   for update;

  if not found then
    raise exception 'ITEM_NOT_FOUND' using errcode = 'P0001';
  end if;

  if v_found.storage_state is distinct from 'inventory' then
    raise exception 'ITEM_NOT_IN_INVENTORY' using errcode = 'P0001';
  end if;

  select * into v_catalog
    from public.garden_decoration_items
   where item_key = v_found.item_key;

  if v_catalog.item_kind is distinct from 'basic' then
    raise exception 'ITEM_NOT_EXCHANGEABLE' using errcode = 'P0001';
  end if;

  insert into public.garden_bean_wallet (user_id) values (v_user_id) on conflict (user_id) do nothing;
  select * into v_wallet from public.garden_bean_wallet where user_id = v_user_id for update;
  v_bal := v_wallet.balance + 3;

  delete from public.garden_dev_found_items
   where id = v_found.id
     and user_id = v_user_id
     and storage_state = 'inventory';
  get diagnostics v_rows = row_count;
  if v_rows = 0 then
    raise exception 'ITEM_NOT_FOUND' using errcode = 'P0001';
  end if;

  insert into public.garden_bean_ledger (user_id, amount, balance_after, source_type, source_id, memo)
  values (v_user_id, 3, v_bal, 'duplicate_exchange', v_found.id::text, coalesce(v_catalog.display_name, v_found.item_key) || ' 1개 교환');

  update public.garden_bean_wallet
     set balance = v_bal,
         lifetime_earned = lifetime_earned + 3,
         updated_at = now()
   where user_id = v_user_id;

  return jsonb_build_object(
    'ok', true,
    'duplicate', false,
    'awarded', 3,
    'balance', v_bal,
    'found_item_id', v_found.id::text,
    'item_key', v_found.item_key
  );
end;
$function$;

revoke all on function public.exchange_my_garden_duplicate_for_beans_v1(uuid) from public, anon, authenticated;
grant execute on function public.exchange_my_garden_duplicate_for_beans_v1(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 9) 상점 구매 — 멱등(client_request_id) · 가격 명시 차감 · 보관함(inventory) 입고
--    · purchases UNIQUE(user_id, client_request_id) + ledger UNIQUE(user, 'shop_purchase', client_request_id)
--    · 같은 client_request_id 로 다시 불러도 차감은 한 번만, 기존 결과를 duplicate=true 로 돌려줍니다.
--    · category='display'(2단계 전시대 스킨)는 보관함 입고 없이 구매(언락) 기록만 남깁니다.
-- ---------------------------------------------------------------------------
create or replace function public.buy_garden_shop_item_v1(p_item_key text, p_client_request_id text)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_user_id uuid := auth.uid();
  v_today date := (now() at time zone 'Asia/Seoul')::date;
  v_item_key text := btrim(coalesce(p_item_key, ''));
  v_request_id text := btrim(coalesce(p_client_request_id, ''));
  v_shop public.garden_shop_items%rowtype;
  v_catalog public.garden_decoration_items%rowtype;
  v_wallet public.garden_bean_wallet%rowtype;
  v_existing public.garden_shop_purchases%rowtype;
  v_found public.garden_dev_found_items%rowtype;
  v_purchase_id bigint;
  v_found_item_id uuid := null;
  v_found_at timestamptz := null;
  v_record_id uuid := null;
  v_slot text;
  v_balance_after integer;
  v_rows integer := 0;
  v_has_record_fk boolean := false;
begin
  if v_user_id is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '42501';
  end if;
  if v_item_key = '' or v_request_id = '' then
    raise exception 'INVALID_REQUEST' using errcode = '22023';
  end if;
  if char_length(v_request_id) > 120 then
    raise exception 'INVALID_REQUEST' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtext('garden-bean:' || v_user_id::text)::bigint);

  -- ① 멱등: 같은 요청이 이미 완료됐으면 기존 결과를 그대로 돌려줍니다(이중 차감 0).
  select * into v_existing
    from public.garden_shop_purchases
   where user_id = v_user_id
     and client_request_id = v_request_id;

  if found then
    if v_existing.status = 'completed' then
      if v_existing.found_item_id is not null then
        select * into v_found
          from public.garden_dev_found_items
         where id = v_existing.found_item_id;
      end if;
      return jsonb_build_object(
        'ok', true,
        'duplicate', true,
        'item_key', v_existing.item_key,
        'price_beans', v_existing.price_beans,
        'balance', v_existing.balance_after,
        'found_item_id', v_existing.found_item_id,
        'found_at', v_found.found_at,
        'record_id', v_found.record_id,
        'storage_state', case when v_existing.found_item_id is null then null else coalesce(v_found.storage_state, 'inventory') end,
        'placement_slot', v_found.placement_slot
      );
    end if;
    raise exception 'PURCHASE_IN_PROGRESS' using errcode = '55000';
  end if;

  -- ② 판매 중인 상품인지 확인 (활성 · 판매 기간)
  select * into v_shop
    from public.garden_shop_items
   where item_key = v_item_key
     and is_active = true;

  if not found then
    raise exception 'SHOP_ITEM_NOT_AVAILABLE' using errcode = 'P0001';
  end if;
  if v_shop.available_from is not null and v_today < v_shop.available_from then
    raise exception 'SHOP_ITEM_NOT_AVAILABLE' using errcode = 'P0001';
  end if;
  if v_shop.available_until is not null and v_today > v_shop.available_until then
    raise exception 'SHOP_ITEM_NOT_AVAILABLE' using errcode = 'P0001';
  end if;

  select * into v_catalog
    from public.garden_decoration_items
   where item_key = v_item_key
     and is_active = true;

  if not found then
    raise exception 'SHOP_ITEM_NOT_AVAILABLE' using errcode = 'P0001';
  end if;

  v_slot := coalesce(v_catalog.default_placement_slot, 'front_bed_left');

  -- ③ 잔액 확인
  insert into public.garden_bean_wallet (user_id) values (v_user_id) on conflict (user_id) do nothing;
  select * into v_wallet from public.garden_bean_wallet where user_id = v_user_id for update;

  if v_wallet.balance < v_shop.price_beans then
    raise exception 'INSUFFICIENT_BEANS' using errcode = 'P0001', detail = (v_shop.price_beans - v_wallet.balance)::text;
  end if;

  v_balance_after := v_wallet.balance - v_shop.price_beans;

  -- ④ 구매 처리 행 선점 (같은 요청 동시 도착 방지)
  insert into public.garden_shop_purchases (user_id, client_request_id, item_key, price_beans, status)
  values (v_user_id, v_request_id, v_shop.item_key, v_shop.price_beans, 'processing')
  on conflict (user_id, client_request_id) do nothing
  returning id into v_purchase_id;

  if v_purchase_id is null then
    select * into v_existing
      from public.garden_shop_purchases
     where user_id = v_user_id
       and client_request_id = v_request_id;
    if v_existing.status = 'completed' then
      return jsonb_build_object(
        'ok', true,
        'duplicate', true,
        'item_key', v_existing.item_key,
        'price_beans', v_existing.price_beans,
        'balance', v_existing.balance_after,
        'found_item_id', v_existing.found_item_id
      );
    end if;
    raise exception 'PURCHASE_IN_PROGRESS' using errcode = '55000';
  end if;

  -- ⑤ 차감 + 원장 (amount 음수 = 사용)
  insert into public.garden_bean_ledger (user_id, amount, balance_after, source_type, source_id, memo)
  values (v_user_id, -v_shop.price_beans, v_balance_after, 'shop_purchase', v_request_id, v_catalog.display_name)
  on conflict (user_id, source_type, source_id) do nothing;
  get diagnostics v_rows = row_count;
  if v_rows = 0 then
    raise exception 'PURCHASE_ALREADY_RECORDED' using errcode = '55000';
  end if;

  update public.garden_bean_wallet
     set balance = v_balance_after,
         lifetime_spent = lifetime_spent + v_shop.price_beans,
         updated_at = now()
   where user_id = v_user_id;

  -- ⑥ 보관함 입고 (display 카테고리는 언락만)
  if v_shop.category <> 'display' then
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

    insert into public.garden_dev_found_items (
      user_id, record_id, item_key, placement_slot, position_x, position_y, storage_state, found_at
    )
    values (
      v_user_id, v_record_id, v_item_key, v_slot, null, null, 'inventory', now()
    )
    returning id, found_at into v_found_item_id, v_found_at;
  end if;

  update public.garden_shop_purchases
     set status = 'completed',
         balance_after = v_balance_after,
         found_item_id = v_found_item_id,
         completed_at = now()
   where id = v_purchase_id;

  return jsonb_build_object(
    'ok', true,
    'duplicate', false,
    'item_key', v_item_key,
    'item_name', v_catalog.display_name,
    'category', v_shop.category,
    'price_beans', v_shop.price_beans,
    'balance', v_balance_after,
    'found_item_id', v_found_item_id,
    'found_at', v_found_at,
    'record_id', v_record_id,
    'storage_state', case when v_found_item_id is null then null else 'inventory' end,
    'placement_slot', case when v_found_item_id is null then null else v_slot end
  );
end;
$function$;

revoke all on function public.buy_garden_shop_item_v1(text, text) from public, anon, authenticated;
grant execute on function public.buy_garden_shop_item_v1(text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 10) 목표 찜 저장/해제 (1명 1개 — 새로 찜하면 이전 찜 대체)
-- ---------------------------------------------------------------------------
create or replace function public.set_my_garden_shop_wish_v1(p_item_key text default null)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_user_id uuid := auth.uid();
  v_key text := nullif(btrim(coalesce(p_item_key, '')), '');
begin
  if v_user_id is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '42501';
  end if;

  if v_key is null then
    delete from public.garden_shop_wishes where user_id = v_user_id;
    return jsonb_build_object('ok', true, 'item_key', null);
  end if;

  if not exists (
    select 1 from public.garden_shop_items
     where item_key = v_key and is_active = true
  ) then
    raise exception 'SHOP_ITEM_NOT_AVAILABLE' using errcode = 'P0001';
  end if;

  insert into public.garden_shop_wishes (user_id, item_key, created_at, updated_at)
  values (v_user_id, v_key, now(), now())
  on conflict (user_id) do update set
    item_key = excluded.item_key,
    updated_at = now();

  return jsonb_build_object('ok', true, 'item_key', v_key);
end;
$function$;

revoke all on function public.set_my_garden_shop_wish_v1(text) from public, anon, authenticated;
grant execute on function public.set_my_garden_shop_wish_v1(text) to authenticated;

commit;

-- ---------------------------------------------------------------------------
-- [확인 1] 상점 장식 10행 + 진열 10행 (둘 다 shop · daily_findable=false · 10행이면 성공)
-- ---------------------------------------------------------------------------
select d.item_key, d.display_name, d.item_kind, d.is_daily_findable,
       d.default_placement_slot, s.price_beans, s.category, s.sort_order, s.is_active
  from public.garden_decoration_items d
  join public.garden_shop_items s on s.item_key = d.item_key
 where d.item_kind = 'shop'
 order by s.sort_order;

-- ---------------------------------------------------------------------------
-- [확인 2] item_kind 허용값 (basic · recipe_result · event · shop 이 보이면 성공)
-- ---------------------------------------------------------------------------
select pg_get_constraintdef(oid) as item_kind_check
  from pg_constraint
 where conrelid = 'public.garden_decoration_items'::regclass
   and conname = 'garden_decoration_items_item_kind_check';

-- ---------------------------------------------------------------------------
-- [확인 3] 새 테이블 5개 · RPC 6개 (테이블 0행 · 함수 6행이면 성공)
-- ---------------------------------------------------------------------------
select count(*) as bean_wallet_count from public.garden_bean_wallet;
select p.proname, pg_get_function_identity_arguments(p.oid) as args
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public'
   and p.proname in (
     'get_my_garden_shop_state_v1',
     'claim_my_garden_bean_daily_v1',
     'claim_my_garden_bean_from_cheers_v1',
     'exchange_my_garden_duplicate_for_beans_v1',
     'buy_garden_shop_item_v1',
     'set_my_garden_shop_wish_v1'
   )
 order by p.proname;

-- ---------------------------------------------------------------------------
-- [되돌리기 — 필요할 때만, 권장 순서]
--   1) 상점 판매만 잠시 닫기: 이미 산 장식·잔액·원장은 그대로 남습니다.
--        update public.garden_shop_items set is_active = false, updated_at = now();
--   2) 지급·구매만 끄기 (데이터 보존):
--        revoke execute on function public.buy_garden_shop_item_v1(text, text) from authenticated;
--        revoke execute on function public.claim_my_garden_bean_daily_v1(uuid) from authenticated;
--        revoke execute on function public.claim_my_garden_bean_from_cheers_v1() from authenticated;
--        revoke execute on function public.exchange_my_garden_duplicate_for_beans_v1(uuid) from authenticated;
--   3) 함수 자체를 지우려면:
--        drop function if exists public.buy_garden_shop_item_v1(text, text);
--        drop function if exists public.claim_my_garden_bean_daily_v1(uuid);
--        drop function if exists public.claim_my_garden_bean_from_cheers_v1();
--        drop function if exists public.exchange_my_garden_duplicate_for_beans_v1(uuid);
--        drop function if exists public.set_my_garden_shop_wish_v1(text);
--        drop function if exists public.get_my_garden_shop_state_v1();
--   4) 새 테이블 삭제는 사용자 데이터가 없을 때만 (되돌릴 수 없음):
--        -- drop table if exists public.garden_shop_wishes;
--        -- drop table if exists public.garden_shop_purchases;
--        -- drop table if exists public.garden_shop_items;
--        -- drop table if exists public.garden_bean_ledger;
--        -- drop table if exists public.garden_bean_wallet;
--   5) item_kind CHECK 를 원래대로 (상점 행이 없을 때만):
--        -- alter table public.garden_decoration_items drop constraint if exists garden_decoration_items_item_kind_check;
--        -- alter table public.garden_decoration_items add constraint garden_decoration_items_item_kind_check
--        --   check (item_kind = any (array['basic','recipe_result','event']));
