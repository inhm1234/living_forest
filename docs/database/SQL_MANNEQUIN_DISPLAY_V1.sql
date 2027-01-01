-- TODAYFOREST MANNEQUIN DISPLAY V1 (2027-01-01)
-- 🪆 정원 마네킹 전시대(2단계) + 모두의 숲 구경·💛 응원·숲콩 연동을 한 번에 활성화하는 idempotent SQL
--
--  ▶ 실행 순서 (반드시 이 순서)
--       1) docs/database/SQL_BEAN_SHOP_V1.sql  (1단계 숲콩 상점)
--       2) docs/database/SQL_MANNEQUIN_DISPLAY_V1.sql  (이 파일 · 2단계 전시대)
--    · Supabase SQL Editor에 이 파일을 붙여 넣고 한 번 실행하면 됩니다. (여러 번 실행해도 안전)
--    · 1단계 SQL을 아직 실행하지 않았어도 이 파일은 오류 없이 돌아갑니다.
--      → 전시대 저장·조회·응원 기록은 그대로 동작하고, 숲콩 지급만 1단계 테이블이 생긴 뒤부터 켜집니다.
--      (그 상태에서 저장한 원장 없는 응원은 소급 지급하지 않습니다 — 응원 행 자체는 남습니다.)
--
--  ▶ 이 파일이 하는 일
--       1) (1단계 적용 시) public.garden_bean_ledger.source_type CHECK 확장
--            기존 5종 유지: 'daily_record' · 'milestone_bonus' · 'world_cheer' · 'duplicate_exchange' · 'shop_purchase'
--            추가 2종:     'mannequin_cheer' (응원 보낸 사람 +1) · 'mannequin_cheer_received' (응원 받은 주인 +1)
--            ※ 1단계 테이블이 없으면 이 단계만 건너뜁니다(오류 0).
--       2) 새 테이블 2개
--            · garden_mannequin_displays  (전시대: user_id + slot_index 1~3 · 제목 ≤24 · 메모 ≤40 · 장식 1~3칸 · 프레임 · 공개 여부 · 받은 응원 수)
--            · garden_mannequin_cheers    (응원 기록: PK(owner, slot, cheerer, KST 날짜) → 같은 사람·같은 전시 하루 1회)
--       3) RLS · 권한 (읽기만 select, 쓰기는 SECURITY DEFINER RPC 로만)
--            · displays: 공개(is_public=true) 행은 anon·authenticated 읽기, 본인 행은 authenticated 전체 읽기
--            · cheers  : 본인이 보낸 응원(cheerer_id = auth.uid())만 읽기
--       4) RPC 4개 (전부 SECURITY DEFINER · set search_path · authenticated 만 execute)
--            · get_my_garden_mannequin_v1(p_slot_index integer default 1)
--                내 전시대 1개 조회 (없으면 display: null) — 클라이언트 "준비 완료" 판정용
--            · set_my_garden_mannequin_v1(p_slot_index integer default 1, p_title text default '', p_memo text default '',
--                                         p_item_keys text[] default '{}', p_frame_key text default 'wood',
--                                         p_is_public boolean default true)
--                저장: 길이·중복·3칸 상한 검증, 전부 내 보유 장식(garden_dev_found_items) 확인, 프레임은 기본 'wood' 또는 보유 스킨만
--                (제목·메모·장식이 모두 비어 있으면 그 전시대를 비웁니다 = 삭제)
--            · get_public_garden_mannequin_v1(p_owner_user_id uuid, p_slot_index integer default 1)
--                공개 전시 1개 조회 (anon 허용 · is_public=true 만) — 제목·메모·장식 3칸·프레임·응원 수·오늘 내가 응원했는지
--                ※ 일기·기록 본문·기분은 이 응답 어디에도 없습니다.
--            · cheer_garden_mannequin_v1(p_owner_user_id uuid, p_slot_index integer default 1)
--                응원: 공개 전시 확인 · 본인 전시 불가(CANNOT_CHEER_SELF) · PK 충돌 시 added:false(지급 0)
--                · 응원 보낸 사람 +1 숲콩 (하루 최대 5회 · 1단계 world_cheer 한도와 별도)
--                · 응원 받은 주인 +1 숲콩 (하루 최대 5회)
--                · 1단계 지갑/원장 테이블이 없으면 응원 기록만 남기고 숲콩 지급은 0(오류 0)
--
--  ▶ 이 파일이 하지 않는 일 (안전)
--       · 기존 테이블(garden_records · garden_dev_found_items · garden_world_* · garden_bean_wallet/ledger 데이터)을
--         지우거나 바꾸지 않습니다. 바꾸는 것은 garden_bean_ledger 의 source_type CHECK 허용값 목록에 2종을 더하는 것뿐입니다.
--       · 1단계 SQL 의 함수(get_my_garden_shop_state_v1 등)나 테이블 구조를 덮어쓰지 않습니다.
--       · 다른 사람의 전시에 개인 기록·메모(일기)를 저장하거나 내려보내지 않습니다.
--       · 블로그 작업실 포인트(P)·숲의 기념 조각(localStorage)을 읽거나 바꾸지 않습니다.
--
--  ▶ 적용 전/후 클라이언트 동작 (배포된 app.js · forest-world.js)
--       · 적용 전: get_my_garden_mannequin_v1 / get_public_garden_mannequin_v1 이 없어도(PGRST202/42883/404)
--         오류 토스트 없이 「전시 코너 준비 중이에요」만 보여 줍니다. 저장·응원 RPC 호출 0, 가짜 저장·가짜 응원 0.
--       · 적용 직후: 다음 로드부터 내 정원 오른쪽 위 전시대와 모두의 숲 카드의 「🪆 전시 코너」가 살아납니다.
--       · 클라이언트 선배포 → SQL 적용 순서 안전 (반대도 안전).

-- ---------------------------------------------------------------------------
-- [0] 실행 전 읽기 전용 확인 — 먼저 눈으로 확인하세요.
-- ---------------------------------------------------------------------------
-- [0-a] 1단계 숲콩 SQL 적용 여부 (둘 다 null 이면 1단계 미적용 → 이 파일은 전시대만 활성화)
-- select to_regclass('public.garden_bean_wallet') as wallet_table,
--        to_regclass('public.garden_bean_ledger') as ledger_table;
--
-- [0-b] 지금 garden_bean_ledger.source_type 허용값 (1단계 적용 시 5종)
-- select conname, pg_get_constraintdef(oid) as definition
--   from pg_constraint
--  where conrelid = 'public.garden_bean_ledger'::regclass and contype = 'c';
--
-- [0-c] 이미 적용된 상태인지 확인 (모두 null 이면 첫 적용)
-- select to_regclass('public.garden_mannequin_displays') as displays_table,
--        to_regclass('public.garden_mannequin_cheers') as cheers_table;
--
-- [0-d] 전시대 오브젝트가 쓰는 내 보유 장식 미리보기 (로그인 계정으로 실행)
-- select item_key, count(*) from public.garden_dev_found_items where user_id = auth.uid() group by item_key order by item_key;

begin;

-- ---------------------------------------------------------------------------
-- 1) garden_bean_ledger.source_type CHECK 확장 (1단계 테이블이 있을 때만 · 여러 번 실행해도 안전)
--    기존 5종은 그대로 두고 mannequin_cheer · mannequin_cheer_received 2종을 더합니다.
--    ※ 이 파일 자체는 1단계 테이블을 만들지 않습니다. 1단계 SQL_BEAN_SHOP_V1.sql 을 먼저 실행해 주세요.
-- ---------------------------------------------------------------------------
do $$
declare
  r record;
begin
  if to_regclass('public.garden_bean_ledger') is null then
    raise notice 'garden_bean_ledger 없음(SQL_BEAN_SHOP_V1.sql 미실행) — source_type CHECK 확장을 건너뜁니다. 전시대 저장·조회·응원 기록은 정상 동작합니다.';
    return;
  end if;
  for r in
    select conname
      from pg_constraint
     where conrelid = 'public.garden_bean_ledger'::regclass
       and contype = 'c'
       and pg_get_constraintdef(oid) ilike '%source_type%'
  loop
    execute format('alter table public.garden_bean_ledger drop constraint %I', r.conname);
  end loop;
end $$;

do $$
begin
  if to_regclass('public.garden_bean_ledger') is null then
    return;
  end if;
  alter table public.garden_bean_ledger
    add constraint garden_bean_ledger_source_type_check
    check (source_type = any (array[
      'daily_record'::text,
      'milestone_bonus'::text,
      'world_cheer'::text,
      'duplicate_exchange'::text,
      'shop_purchase'::text,
      'mannequin_cheer'::text,
      'mannequin_cheer_received'::text
    ]));
end $$;

-- ---------------------------------------------------------------------------
-- 2) 새 테이블 2개 (기존 테이블 컬럼 변경 없음 · 모두 create table if not exists)
-- ---------------------------------------------------------------------------
create table if not exists public.garden_mannequin_displays (
  user_id uuid not null references auth.users(id) on delete cascade,
  slot_index smallint not null default 1 check (slot_index between 1 and 3),
  title text not null default '',
  memo text not null default '',
  item_keys text[] not null default '{}'::text[],
  frame_key text not null default 'wood',
  is_public boolean not null default true,
  cheer_count integer not null default 0 check (cheer_count >= 0),
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  primary key (user_id, slot_index)
);

-- 길이·장식 수·프레임 CHECK 는 이름을 붙여 다시 실행해도 같은 정의로 맞춥니다. (memo 40자 · 칸 3개)
do $$
declare
  r record;
begin
  for r in
    select conname
      from pg_constraint
     where conrelid = 'public.garden_mannequin_displays'::regclass
       and contype = 'c'
       and (
         pg_get_constraintdef(oid) ilike '%title%'
         or pg_get_constraintdef(oid) ilike '%memo%'
         or pg_get_constraintdef(oid) ilike '%item_keys%'
         or pg_get_constraintdef(oid) ilike '%frame_key%'
       )
  loop
    execute format('alter table public.garden_mannequin_displays drop constraint %I', r.conname);
  end loop;
end $$;

alter table public.garden_mannequin_displays
  add constraint garden_mannequin_displays_title_check check (char_length(title) <= 24),
  add constraint garden_mannequin_displays_memo_check check (char_length(memo) <= 40),
  add constraint garden_mannequin_displays_items_check check (coalesce(array_length(item_keys, 1), 0) <= 3),
  add constraint garden_mannequin_displays_frame_check
    check (frame_key = any (array['wood'::text, 'glass'::text, 'ivy'::text, 'season_spring'::text, 'season_summer'::text, 'season_autumn'::text, 'season_winter'::text]));

create table if not exists public.garden_mannequin_cheers (
  owner_user_id uuid not null references auth.users(id) on delete cascade,
  slot_index smallint not null default 1 check (slot_index between 1 and 3),
  cheerer_id uuid not null references auth.users(id) on delete cascade,
  cheer_date date not null default ((now() at time zone 'Asia/Seoul')::date),
  created_at timestamp with time zone not null default now(),
  primary key (owner_user_id, slot_index, cheerer_id, cheer_date),
  constraint garden_mannequin_cheers_not_self_check check (cheerer_id <> owner_user_id)
);

comment on table public.garden_mannequin_displays is '🪆 정원 마네킹 전시대(2단계) — 공개 필드(제목·메모·장식 3칸)만. 일기·기록 본문 저장 금지. 쓰기는 RPC 만.';
comment on table public.garden_mannequin_cheers is '🪆 전시 코너 응원 — PK(owner, slot, cheerer, KST날짜) 로 같은 사람·같은 전시 하루 1회. 본인 전시 불가 CHECK.';

create index if not exists garden_mannequin_displays_public_updated_idx
  on public.garden_mannequin_displays (is_public, updated_at desc);

create index if not exists garden_mannequin_cheers_cheerer_date_idx
  on public.garden_mannequin_cheers (cheerer_id, cheer_date);

-- ---------------------------------------------------------------------------
-- 3) RLS · 권한: 읽기만 select, 쓰기는 SECURITY DEFINER RPC 로만
-- ---------------------------------------------------------------------------
alter table public.garden_mannequin_displays enable row level security;
alter table public.garden_mannequin_cheers enable row level security;

drop policy if exists "garden mannequin displays: public read" on public.garden_mannequin_displays;
create policy "garden mannequin displays: public read"
  on public.garden_mannequin_displays as permissive for select to anon, authenticated
  using (is_public = true);

drop policy if exists "garden mannequin displays: read my display" on public.garden_mannequin_displays;
create policy "garden mannequin displays: read my display"
  on public.garden_mannequin_displays as permissive for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "garden mannequin cheers: read my cheers" on public.garden_mannequin_cheers;
create policy "garden mannequin cheers: read my cheers"
  on public.garden_mannequin_cheers as permissive for select to authenticated
  using (auth.uid() = cheerer_id);

revoke all on table public.garden_mannequin_displays from public, anon, authenticated;
revoke all on table public.garden_mannequin_cheers from public, anon, authenticated;

grant select on table public.garden_mannequin_displays to anon, authenticated;
grant select on table public.garden_mannequin_cheers to authenticated;

-- ---------------------------------------------------------------------------
-- 4) RPC ① 내 전시대 조회 — 클라이언트 "준비 완료" 판정용 (없으면 display: null)
-- ---------------------------------------------------------------------------
create or replace function public.get_my_garden_mannequin_v1(p_slot_index integer default 1)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_user_id uuid := auth.uid();
  v_slot smallint := coalesce(p_slot_index, 1)::smallint;
  v_row public.garden_mannequin_displays%rowtype;
begin
  if v_user_id is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '42501';
  end if;
  if v_slot < 1 or v_slot > 3 then
    raise exception 'INVALID_SLOT' using errcode = '22023';
  end if;

  select * into v_row
    from public.garden_mannequin_displays
   where user_id = v_user_id
     and slot_index = v_slot;

  if not found then
    return jsonb_build_object('ok', true, 'slot_index', v_slot, 'display', null);
  end if;

  return jsonb_build_object(
    'ok', true,
    'slot_index', v_slot,
    'display', jsonb_build_object(
      'slot_index', v_row.slot_index,
      'title', v_row.title,
      'memo', v_row.memo,
      'item_keys', to_jsonb(v_row.item_keys),
      'frame_key', v_row.frame_key,
      'is_public', v_row.is_public,
      'cheer_count', v_row.cheer_count,
      'updated_at', v_row.updated_at
    )
  );
end;
$function$;

revoke all on function public.get_my_garden_mannequin_v1(integer) from public, anon, authenticated;
grant execute on function public.get_my_garden_mannequin_v1(integer) to authenticated;

-- ---------------------------------------------------------------------------
-- 5) RPC ② 내 전시대 저장 (검증 → upsert · 모두 비우면 삭제)
--    · 메모 40자 이내 · 제목 24자 이내 · 장식 최대 3칸 · 같은 장식 중복 불가
--    · 장식은 내가 보유한 것(garden_dev_found_items)만 (정원에 놓인 것·보관함 모두 가능)
--    · 프레임: 'wood' 기본 무료, 나머지는 2단계 상점 스킨 구매 기록이 있을 때만
-- ---------------------------------------------------------------------------
create or replace function public.set_my_garden_mannequin_v1(
  p_slot_index integer default 1,
  p_title text default '',
  p_memo text default '',
  p_item_keys text[] default '{}'::text[],
  p_frame_key text default 'wood',
  p_is_public boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_user_id uuid := auth.uid();
  v_slot smallint := coalesce(p_slot_index, 1)::smallint;
  v_title text := btrim(coalesce(p_title, ''));
  v_memo text := btrim(coalesce(p_memo, ''));
  v_keys text[] := '{}'::text[];
  v_key text;
  v_owned integer := 0;
  v_frame text := coalesce(nullif(btrim(coalesce(p_frame_key, '')), ''), 'wood');
  v_frame_item text;
  v_frame_owned integer := 0;
  v_row public.garden_mannequin_displays%rowtype;
begin
  if v_user_id is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '42501';
  end if;
  if v_slot < 1 or v_slot > 3 then
    raise exception 'INVALID_SLOT' using errcode = '22023';
  end if;
  if char_length(v_title) > 24 then
    raise exception 'TITLE_TOO_LONG' using errcode = 'P0001';
  end if;
  if char_length(v_memo) > 40 then
    raise exception 'MEMO_TOO_LONG' using errcode = 'P0001';
  end if;

  -- 장식 키 정리: 빈 값 무시 · 중복 불가 · 최대 3칸
  if p_item_keys is not null then
    foreach v_key in array p_item_keys loop
      v_key := btrim(coalesce(v_key, ''));
      if v_key = '' then
        continue;
      end if;
      if v_key = any(v_keys) then
        raise exception 'DUPLICATE_ITEM' using errcode = 'P0001';
      end if;
      v_keys := array_append(v_keys, v_key);
    end loop;
  end if;
  if coalesce(array_length(v_keys, 1), 0) > 3 then
    raise exception 'TOO_MANY_ITEMS' using errcode = 'P0001';
  end if;

  -- 내가 보유한 장식만 (정원 배치·보관함 모두 보유로 봅니다)
  if coalesce(array_length(v_keys, 1), 0) > 0 then
    select count(distinct d.item_key)::integer into v_owned
      from public.garden_dev_found_items as d
     where d.user_id = v_user_id
       and d.item_key = any(v_keys);
    if v_owned < array_length(v_keys, 1) then
      raise exception 'ITEM_NOT_OWNED' using errcode = 'P0001';
    end if;
  end if;

  -- 프레임 검증 (기본 'wood' 외에는 2단계 상점 스킨 구매 기록 필요)
  if v_frame not in ('wood', 'glass', 'ivy', 'season_spring', 'season_summer', 'season_autumn', 'season_winter') then
    raise exception 'INVALID_FRAME' using errcode = 'P0001';
  end if;
  if v_frame <> 'wood' then
    v_frame_item := case v_frame
      when 'glass' then 'shop_frame_glass_dome'
      when 'ivy' then 'shop_frame_ivy_arch'
      else 'shop_frame_season'
    end;
    if to_regclass('public.garden_shop_purchases') is null then
      raise exception 'FRAME_NOT_OWNED' using errcode = 'P0001';
    end if;
    select count(*)::integer into v_frame_owned
      from public.garden_shop_purchases as p
     where p.user_id = v_user_id
       and p.item_key = v_frame_item
       and p.status = 'completed';
    if v_frame_owned < 1 then
      raise exception 'FRAME_NOT_OWNED' using errcode = 'P0001';
    end if;
  end if;

  -- 제목·메모·장식이 모두 비어 있으면 전시대를 비웁니다(행 삭제)
  if coalesce(array_length(v_keys, 1), 0) = 0 and v_title = '' and v_memo = '' then
    delete from public.garden_mannequin_displays
     where user_id = v_user_id
       and slot_index = v_slot;
    return jsonb_build_object('ok', true, 'cleared', true, 'slot_index', v_slot, 'display', null);
  end if;

  insert into public.garden_mannequin_displays
    (user_id, slot_index, title, memo, item_keys, frame_key, is_public, created_at, updated_at)
  values
    (v_user_id, v_slot, v_title, v_memo, v_keys, v_frame, coalesce(p_is_public, true), now(), now())
  on conflict (user_id, slot_index) do update set
    title = excluded.title,
    memo = excluded.memo,
    item_keys = excluded.item_keys,
    frame_key = excluded.frame_key,
    is_public = excluded.is_public,
    updated_at = now()
  returning * into v_row;

  return jsonb_build_object(
    'ok', true,
    'cleared', false,
    'slot_index', v_slot,
    'display', jsonb_build_object(
      'slot_index', v_row.slot_index,
      'title', v_row.title,
      'memo', v_row.memo,
      'item_keys', to_jsonb(v_row.item_keys),
      'frame_key', v_row.frame_key,
      'is_public', v_row.is_public,
      'cheer_count', v_row.cheer_count,
      'updated_at', v_row.updated_at
    )
  );
end;
$function$;

revoke all on function public.set_my_garden_mannequin_v1(integer, text, text, text[], text, boolean) from public, anon, authenticated;
grant execute on function public.set_my_garden_mannequin_v1(integer, text, text, text[], text, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- 6) RPC ③ 공개 전시 1개 조회 — anon 허용 · is_public=true 만 · 일기/기록 필드 0
-- ---------------------------------------------------------------------------
create or replace function public.get_public_garden_mannequin_v1(
  p_owner_user_id uuid,
  p_slot_index integer default 1
)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_viewer uuid := auth.uid();
  v_owner uuid := p_owner_user_id;
  v_slot smallint := coalesce(p_slot_index, 1)::smallint;
  v_today date := (now() at time zone 'Asia/Seoul')::date;
  v_row public.garden_mannequin_displays%rowtype;
  v_my_cheered_today boolean := false;
begin
  if v_owner is null then
    raise exception 'INVALID_REQUEST' using errcode = '22023';
  end if;
  if v_slot < 1 or v_slot > 3 then
    raise exception 'INVALID_SLOT' using errcode = '22023';
  end if;

  select * into v_row
    from public.garden_mannequin_displays
   where user_id = v_owner
     and slot_index = v_slot
     and is_public = true;

  if not found then
    return jsonb_build_object('ok', true, 'found', false, 'display', null);
  end if;

  if v_viewer is not null then
    select exists (
      select 1
        from public.garden_mannequin_cheers as c
       where c.owner_user_id = v_owner
         and c.slot_index = v_slot
         and c.cheerer_id = v_viewer
         and c.cheer_date = v_today
    ) into v_my_cheered_today;
  end if;

  return jsonb_build_object(
    'ok', true,
    'found', true,
    'display', jsonb_build_object(
      'owner_user_id', v_owner,
      'slot_index', v_row.slot_index,
      'title', v_row.title,
      'memo', v_row.memo,
      'item_keys', to_jsonb(v_row.item_keys),
      'frame_key', v_row.frame_key,
      'is_public', v_row.is_public,
      'cheer_count', v_row.cheer_count,
      'is_self', (v_viewer is not null and v_viewer = v_owner),
      'my_cheered_today', v_my_cheered_today,
      'updated_at', v_row.updated_at
    )
  );
end;
$function$;

revoke all on function public.get_public_garden_mannequin_v1(uuid, integer) from public, anon, authenticated;
grant execute on function public.get_public_garden_mannequin_v1(uuid, integer) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 7) RPC ④ 전시 코너 💛 응원 — 같은 사람·같은 전시 하루 1회 · 본인 전시 불가 · 서로 숲콩 +1(각 하루 5회)
--    · 응원 행은 항상 남기고, 숲콩 지급은 1단계 지갑·원장 테이블이 있을 때만 켜집니다.
--    · 응원 보내기 한도(source_type='mannequin_cheer')는 1단계 world_cheer 하루 5회와 별도로 셉니다.
--    · 응원 받기 한도(source_type='mannequin_cheer_received')도 하루 5번까지입니다.
-- ---------------------------------------------------------------------------
create or replace function public.cheer_garden_mannequin_v1(
  p_owner_user_id uuid,
  p_slot_index integer default 1
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_user_id uuid := auth.uid();
  v_owner uuid := p_owner_user_id;
  v_slot smallint := coalesce(p_slot_index, 1)::smallint;
  v_today date := (now() at time zone 'Asia/Seoul')::date;
  v_display public.garden_mannequin_displays%rowtype;
  v_rows integer := 0;
  v_cheer_count integer := 0;
  v_balance integer := null;
  v_bal integer;
  v_awarded integer := 0;
  v_today_awarded integer := 0;
  v_owner_awarded integer := 0;
  v_owner_today integer := 0;
  v_owner_balance integer := null;
begin
  if v_user_id is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '42501';
  end if;
  if v_owner is null then
    raise exception 'INVALID_REQUEST' using errcode = '22023';
  end if;
  if v_slot < 1 or v_slot > 3 then
    raise exception 'INVALID_SLOT' using errcode = '22023';
  end if;
  if v_owner = v_user_id then
    raise exception 'CANNOT_CHEER_SELF' using errcode = 'P0001';
  end if;

  -- 잠금 순서: 숲콩 지갑 잠금(작은 uuid 먼저 → 큰 uuid) 뒤 전시대 잠금.
  -- 두 사람이 서로의 전시에 동시에 응원해도 교착이 생기지 않습니다.
  if v_user_id::text < v_owner::text then
    perform pg_advisory_xact_lock(hashtext('garden-bean:' || v_user_id::text)::bigint);
    perform pg_advisory_xact_lock(hashtext('garden-bean:' || v_owner::text)::bigint);
  else
    perform pg_advisory_xact_lock(hashtext('garden-bean:' || v_owner::text)::bigint);
    perform pg_advisory_xact_lock(hashtext('garden-bean:' || v_user_id::text)::bigint);
  end if;
  perform pg_advisory_xact_lock(hashtext('garden-mannequin:' || v_owner::text || ':' || v_slot::text)::bigint);

  select * into v_display
    from public.garden_mannequin_displays
   where user_id = v_owner
     and slot_index = v_slot
     and is_public = true;
  if not found then
    raise exception 'MANNEQUIN_NOT_FOUND' using errcode = 'P0001';
  end if;

  insert into public.garden_mannequin_cheers (owner_user_id, slot_index, cheerer_id, cheer_date)
  values (v_owner, v_slot, v_user_id, v_today)
  on conflict (owner_user_id, slot_index, cheerer_id, cheer_date) do nothing;
  get diagnostics v_rows = row_count;

  if v_rows = 0 then
    -- 오늘 이미 응원한 전시: 기록·지급 0, 현재 상태만 돌려줍니다.
    v_cheer_count := v_display.cheer_count;
    if to_regclass('public.garden_bean_wallet') is not null then
      select w.balance into v_balance from public.garden_bean_wallet as w where w.user_id = v_user_id;
    end if;
    if to_regclass('public.garden_bean_ledger') is not null then
      select count(*)::integer into v_today_awarded
        from public.garden_bean_ledger as l
       where l.user_id = v_user_id
         and l.source_type = 'mannequin_cheer'
         and l.source_id like v_today::text || ':%';
    end if;
    return jsonb_build_object(
      'ok', true,
      'added', false,
      'cheer_count', v_cheer_count,
      'awarded', 0,
      'today_awarded', v_today_awarded,
      'daily_limit', 5,
      'balance', v_balance,
      'owner_awarded', 0,
      'owner_today_awarded', null,
      'owner_balance', null
    );
  end if;

  update public.garden_mannequin_displays
     set cheer_count = cheer_count + 1
   where user_id = v_owner
     and slot_index = v_slot
  returning cheer_count into v_cheer_count;

  -- 숲콩 지급 (1단계 SQL_BEAN_SHOP_V1 적용 시에만)
  if to_regclass('public.garden_bean_wallet') is not null
     and to_regclass('public.garden_bean_ledger') is not null then
    -- ① 응원 보낸 사람 +1 (하루 최대 5회)
    insert into public.garden_bean_wallet (user_id) values (v_user_id) on conflict (user_id) do nothing;
    select w.balance into v_bal from public.garden_bean_wallet as w where w.user_id = v_user_id for update;

    select count(*)::integer into v_today_awarded
      from public.garden_bean_ledger as l
     where l.user_id = v_user_id
       and l.source_type = 'mannequin_cheer'
       and l.source_id like v_today::text || ':%';

    if v_today_awarded < 5 then
      insert into public.garden_bean_ledger (user_id, amount, balance_after, source_type, source_id, memo)
      values (v_user_id, 1, v_bal + 1, 'mannequin_cheer', v_today::text || ':' || v_owner::text || ':' || v_slot::text, '전시 코너 응원')
      on conflict (user_id, source_type, source_id) do nothing;
      get diagnostics v_rows = row_count;
      if v_rows > 0 then
        v_bal := v_bal + 1;
        v_awarded := 1;
        v_today_awarded := v_today_awarded + 1;
        update public.garden_bean_wallet
           set balance = v_bal,
               lifetime_earned = lifetime_earned + 1,
               updated_at = now()
         where user_id = v_user_id;
      end if;
    end if;
    v_balance := v_bal;

    -- ② 응원 받은 주인 +1 (하루 최대 5회)
    insert into public.garden_bean_wallet (user_id) values (v_owner) on conflict (user_id) do nothing;
    select w.balance into v_bal from public.garden_bean_wallet as w where w.user_id = v_owner for update;

    select count(*)::integer into v_owner_today
      from public.garden_bean_ledger as l
     where l.user_id = v_owner
       and l.source_type = 'mannequin_cheer_received'
       and l.source_id like v_today::text || ':%';

    if v_owner_today < 5 then
      insert into public.garden_bean_ledger (user_id, amount, balance_after, source_type, source_id, memo)
      values (v_owner, 1, v_bal + 1, 'mannequin_cheer_received', v_today::text || ':' || v_user_id::text || ':' || v_slot::text, '전시 코너 응원 받음')
      on conflict (user_id, source_type, source_id) do nothing;
      get diagnostics v_rows = row_count;
      if v_rows > 0 then
        v_bal := v_bal + 1;
        v_owner_awarded := 1;
        v_owner_today := v_owner_today + 1;
        update public.garden_bean_wallet
           set balance = v_bal,
               lifetime_earned = lifetime_earned + 1,
               updated_at = now()
         where user_id = v_owner;
      end if;
    end if;
    v_owner_balance := v_bal;
  end if;

  return jsonb_build_object(
    'ok', true,
    'added', true,
    'cheer_count', v_cheer_count,
    'awarded', v_awarded,
    'today_awarded', v_today_awarded,
    'daily_limit', 5,
    'balance', v_balance,
    'owner_awarded', v_owner_awarded,
    'owner_today_awarded', v_owner_today,
    'owner_balance', v_owner_balance
  );
end;
$function$;

revoke all on function public.cheer_garden_mannequin_v1(uuid, integer) from public, anon, authenticated;
grant execute on function public.cheer_garden_mannequin_v1(uuid, integer) to authenticated;

commit;

-- ---------------------------------------------------------------------------
-- [확인 1] 새 테이블 2개 · RPC 4개 (테이블 2행 · 함수 4행이면 성공)
-- ---------------------------------------------------------------------------
select to_regclass('public.garden_mannequin_displays') as displays_table,
       to_regclass('public.garden_mannequin_cheers') as cheers_table;

select p.proname, pg_get_function_identity_arguments(p.oid) as args
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public'
   and p.proname in (
     'get_my_garden_mannequin_v1',
     'set_my_garden_mannequin_v1',
     'get_public_garden_mannequin_v1',
     'cheer_garden_mannequin_v1'
   )
 order by p.proname;

-- ---------------------------------------------------------------------------
-- [확인 2] garden_bean_ledger.source_type 허용값 (1단계 적용 시 7종이 보이면 성공)
--          mannequin_cheer · mannequin_cheer_received 가 들어 있는지 확인합니다.
-- ---------------------------------------------------------------------------
select pg_get_constraintdef(oid) as bean_ledger_source_type_check
  from pg_constraint
 where conrelid = to_regclass('public.garden_bean_ledger')
   and contype = 'c'
   and pg_get_constraintdef(oid) ilike '%source_type%';

-- ---------------------------------------------------------------------------
-- [확인 3] 전시대 CHECK 정의 (메모 40자 · 제목 24자 · 칸 3개 · 프레임 허용값)
-- ---------------------------------------------------------------------------
select conname, pg_get_constraintdef(oid) as definition
  from pg_constraint
 where conrelid = 'public.garden_mannequin_displays'::regclass
   and contype = 'c'
 order by conname;

-- ---------------------------------------------------------------------------
-- [확인 4] RLS 정책 (displays 2개 · cheers 1개)
-- ---------------------------------------------------------------------------
select tablename, policyname, roles, cmd, qual
  from pg_policies
 where schemaname = 'public'
   and tablename in ('garden_mannequin_displays', 'garden_mannequin_cheers')
 order by tablename, policyname;

-- ---------------------------------------------------------------------------
-- [되돌리기 — 필요할 때만, 권장 순서]
--   1) 응원·저장만 잠시 끄기 (데이터 보존):
--        revoke execute on function public.cheer_garden_mannequin_v1(uuid, integer) from authenticated;
--        revoke execute on function public.set_my_garden_mannequin_v1(integer, text, text, text[], text, boolean) from authenticated;
--        → 클라이언트는 다음 로드에서 「전시 코너 준비 중이에요」로 돌아갑니다.
--   2) 함수 자체를 지우려면:
--        drop function if exists public.cheer_garden_mannequin_v1(uuid, integer);
--        drop function if exists public.get_public_garden_mannequin_v1(uuid, integer);
--        drop function if exists public.set_my_garden_mannequin_v1(integer, text, text, text[], text, boolean);
--        drop function if exists public.get_my_garden_mannequin_v1(integer);
--   3) 새 테이블 삭제는 전시 데이터가 없을 때만 (되돌릴 수 없음):
--        -- drop table if exists public.garden_mannequin_cheers;
--        -- drop table if exists public.garden_mannequin_displays;
--   4) garden_bean_ledger.source_type CHECK 를 1단계 5종으로 되돌리기
--      (mannequin_cheer · mannequin_cheer_received 원장 행이 없을 때만):
--        -- alter table public.garden_bean_ledger drop constraint if exists garden_bean_ledger_source_type_check;
--        -- alter table public.garden_bean_ledger add constraint garden_bean_ledger_source_type_check
--        --   check (source_type = any (array['daily_record','milestone_bonus','world_cheer','duplicate_exchange','shop_purchase']));
--   5) 1단계 상점까지 완전히 되돌리려면 SQL_BEAN_SHOP_V1.sql 맨 아래 [되돌리기] 를 따릅니다.
