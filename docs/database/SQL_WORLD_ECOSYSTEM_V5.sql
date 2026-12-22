-- TODAYFOREST WORLD ECOSYSTEM V5 (2026-12-22)
-- ❄️ 모두의 숲 2단계 — 겨울 시즌 · 도착한 마음 답장 · 나무 옆 소품 · 특별 날씨/유성우 소원
--
--   V1(SQL_WORLD_ECOSYSTEM_V1.sql) · V2(SQL_WORLD_ECOSYSTEM_V2.sql) ·
--   V3(SQL_WORLD_ECOSYSTEM_V3.sql) · V4(SQL_WORLD_ECOSYSTEM_V4.sql)를 적용한 DB 위에 실행합니다.
--   * 기존 garden_world_trees 8그루 · garden_world_cheers 기록 · garden_records · blog_users 는 100% 보존합니다.
--
--   1) 📮 도착한 마음 답장하기 (reply_world_cheer)
--       - public.garden_world_cheers
--           · id uuid not null default gen_random_uuid()  (답장 대상 식별자, 기존 행에도 자동 채움)
--           · reply_stamp text  ('thanks' · 'strength' · 'warm' · 'together' 중 하나 또는 null)
--           · reply_note text   (최대 40자, null 허용)
--           · replied_at timestamptz (답장한 시각, null 이면 아직 답장 전)
--       - reply_world_cheer(p_cheer_id uuid, p_stamp text, p_note text default null)
--           · SECURITY DEFINER · 받은 나무 주인(tree_user_id = auth.uid())만 답장 가능
--           · cheer 1건당 1회 답장, 다시 호출하면 수정(edited=true)
--           · p_note 는 HTML/URL 정제 후 최대 40자 (원문이 40자를 넘으면 REPLY_NOTE_TOO_LONG)
--           · 반환: cheer_id · reply_stamp · reply_note · replied_at · edited
--       - get_world_tree_notes(p_tree_user_id uuid, p_limit int default 12)
--           · 반환에 cheer_id · reply_stamp · reply_note · replied_at 추가 (기존 컬럼 유지)
--
--   2) 🏕️ 나무 옆 소품 꾸미기 (side_prop)
--       - public.garden_world_trees.side_prop text not null default 'none'
--           ('none' · 'sign' · 'bench' · 'snowman' · 'lantern' · 'tent')
--       - set_my_world_prop(p_prop text)
--           · SECURITY DEFINER · 로그인 본인만 · 해금 조건 서버 검증
--               none    : 무료
--               sign    : 무료 (표지판)
--               bench   : 마음 10일 이상 또는 기록 10건 이상 또는 보낸 마음 3회 이상
--               snowman : 겨울 시즌(12~2월, KST) 한정 무료
--               lantern : 보낸 마음 3회 이상
--               tent    : 마음 30일 이상 또는 보낸 마음 10회 이상
--           · 잠겨 있으면 PROP_LOCKED 예외
--       - get_my_world_props() : 소품별 unlocked · reason (잠금 사유) — 클라이언트 표시와 서버 검증 일치용
--       - get_world_trees · get_world_tree · get_world_random_tree · upsert_my_world_tree
--           반환에 side_prop 추가 (기존 컬럼 순서 유지)
--
--   3) 🌦️ 유성우 소원 빌기 (make_world_wish)
--       - public.garden_world_wishes(user_id, wish_date, wish_text, created_at, PK(user_id, wish_date))
--           RLS: 본인 행만 SELECT
--       - blog_award_forest_point(p_token, p_action, p_ref_id) 에 액션 추가:
--           · forest_world_wish : 모두의 숲 별똥별 소원 +5P (하루 최대 1회)
--       - make_world_wish(p_wish_text text, p_blog_token text default null)
--           · SECURITY DEFINER · 로그인 필요 · KST 하루 1회(이미 빌었으면 added=false, 기존 소원 반환)
--           · 연동 토큰이 있으면 +5P 적립 시도(없거나 잘못돼도 소원 자체는 성공)
--           · 반환: added · wish_text · wish_date · awarded_points · blog_points · wish_count
--       - get_world_wishes_today() : 오늘 소원을 빈 사람 수 · 내 오늘 소원 (누구나 조회)
--
--   * 개인 일기/마음 기록 본문(one_line, detail)은 계속 저장·노출하지 않습니다.
--   * 기존 테이블(auth.users, garden_profiles, garden_records, garden_dev_found_items)은
--       읽기만 하며 전혀 변경하지 않습니다.

begin;

-- ---------------------------------------------------------------------------
-- 1) 📮 garden_world_cheers — 답장 컬럼 + id (기존 행 100% 보존 · NULL/기본값 채움)
-- ---------------------------------------------------------------------------

alter table public.garden_world_cheers
  add column if not exists id uuid not null default gen_random_uuid(),
  add column if not exists reply_stamp text,
  add column if not exists reply_note text,
  add column if not exists replied_at timestamp with time zone;

create unique index if not exists garden_world_cheers_id_key
  on public.garden_world_cheers (id);

alter table public.garden_world_cheers
  drop constraint if exists garden_world_cheers_reply_stamp_check,
  drop constraint if exists garden_world_cheers_reply_note_check;

alter table public.garden_world_cheers
  add constraint garden_world_cheers_reply_stamp_check
    check (reply_stamp is null or reply_stamp in ('thanks', 'strength', 'warm', 'together')),
  add constraint garden_world_cheers_reply_note_check
    check (reply_note is null or char_length(reply_note) between 1 and 40);

comment on column public.garden_world_cheers.id is
  '받은 마음 1건의 식별자 (답장 reply_world_cheer 대상).';
comment on column public.garden_world_cheers.reply_stamp is
  '나무 주인이 남긴 답장 스탬프 키 (thanks · strength · warm · together).';
comment on column public.garden_world_cheers.reply_note is
  '나무 주인이 남긴 짧은 답장 한마디 (선택, 최대 40자).';
comment on column public.garden_world_cheers.replied_at is
  '답장한 시각 (null 이면 아직 답장하지 않은 마음).';

-- ---------------------------------------------------------------------------
-- 2) 🏕️ garden_world_trees.side_prop — 나무 옆 소품
-- ---------------------------------------------------------------------------

alter table public.garden_world_trees
  add column if not exists side_prop text not null default 'none';

alter table public.garden_world_trees
  drop constraint if exists garden_world_trees_side_prop_check;

alter table public.garden_world_trees
  add constraint garden_world_trees_side_prop_check
    check (side_prop in ('none', 'sign', 'bench', 'snowman', 'lantern', 'tent'));

comment on column public.garden_world_trees.side_prop is
  '나무 옆 소품 키 (none · sign · bench · snowman · lantern · tent). 기본 none.';

-- ---------------------------------------------------------------------------
-- 3) 작업실 포인트 적립 — 별똥별 소원(forest_world_wish +5P, 하루 1회) 추가
--    (기존 액션 동작 동일)
-- ---------------------------------------------------------------------------

create or replace function public.blog_award_forest_point(
  p_token text,
  p_action text,
  p_ref_id text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_user public.blog_users;
  v_today date := (now() at time zone 'Asia/Seoul')::date;
  v_action text := btrim(coalesce(p_action, ''));
  v_ref text := nullif(btrim(coalesce(p_ref_id, '')), '');
  v_amount int;
  v_max int;
  v_label text;
  v_daily jsonb;
  v_count int;
  v_new_points int;
begin
  v_user := public._blog_get_session_user(p_token);
  if v_user.id is null then
    return jsonb_build_object('ok', false, 'awarded', 0, 'points', 0, 'reason', '로그인이 필요해요.');
  end if;

  case v_action
    when 'forest_checkin' then
      v_amount := 10; v_max := 1; v_label := '오늘의숲 출석';
    when 'forest_record' then
      v_amount := 15; v_max := 2; v_label := '오늘의숲 마음 기록';
    when 'forest_letter' then
      v_amount := 5; v_max := 3; v_label := '오늘의숲 편지 보내기';
    when 'forest_world_heart' then
      v_amount := 3; v_max := 5; v_label := '모두의 숲 마음 남기기';
    when 'forest_world_treasure' then
      v_amount := 5; v_max := 2; v_label := '모두의 숲 숨은 보물';
    when 'forest_world_wish' then
      v_amount := 5; v_max := 1; v_label := '모두의 숲 별똥별 소원';
    else
      return jsonb_build_object('ok', false, 'awarded', 0, 'points', 0, 'reason', '알 수 없는 활동이에요.');
  end case;

  -- 같은 사용자의 동시 요청을 직렬화한다.
  select * into v_user from public.blog_users where id = v_user.id for update;

  -- p_ref_id가 같으면 같은 활동으로 보고 다시 적립하지 않는다.
  if v_ref is not null and exists (
    select 1 from public.blog_point_logs
    where user_id = v_user.id
      and action = v_action
      and ref_id = v_ref
  ) then
    return jsonb_build_object('ok', true, 'awarded', 0, 'points', v_user.points, 'reason', '이미 적립한 활동이에요.');
  end if;

  -- KST 기준 일일 카운터 (blog_users.daily_earned에 forest_* 키로 누적)
  v_daily := case
    when coalesce(v_user.daily_earned->>'date', '') = v_today::text then v_user.daily_earned
    else jsonb_build_object('date', v_today::text, 'chat', 0, 'post', 0, 'comment', 0)
  end;
  v_count := coalesce((v_daily->>v_action)::int, 0);

  if v_count >= v_max then
    update public.blog_users set daily_earned = v_daily where id = v_user.id;
    return jsonb_build_object('ok', true, 'awarded', 0, 'points', v_user.points, 'reason', '오늘은 이미 한도를 다 채웠어요.');
  end if;

  v_daily := jsonb_set(v_daily, array[v_action], to_jsonb(v_count + 1), true);
  v_new_points := v_user.points + v_amount;

  update public.blog_users
     set points = v_new_points,
         daily_earned = v_daily
   where id = v_user.id;

  insert into public.blog_point_logs (user_id, amount, reason, source, action, ref_id)
  values (v_user.id, v_amount, v_label, 'todayforest', v_action, v_ref);

  return jsonb_build_object('ok', true, 'awarded', v_amount, 'points', v_new_points, 'reason', '');
end;
$$;

revoke all on function public.blog_award_forest_point(text, text, text) from public;
grant execute on function public.blog_award_forest_point(text, text, text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4) 📮 reply_world_cheer — 받은 마음 주인만 답장 (1회 또는 수정)
-- ---------------------------------------------------------------------------

drop function if exists public.reply_world_cheer(uuid, text, text);

create or replace function public.reply_world_cheer(
  p_cheer_id uuid,
  p_stamp text,
  p_note text default null
)
returns table (
  cheer_id uuid,
  reply_stamp text,
  reply_note text,
  replied_at timestamp with time zone,
  edited boolean
)
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_user uuid := auth.uid();
  v_stamp text := lower(btrim(coalesce(p_stamp, '')));
  v_note text;
  v_row public.garden_world_cheers%rowtype;
  v_edited boolean;
  v_at timestamp with time zone;
begin
  if v_user is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;

  if v_stamp = '' or v_stamp not in ('thanks', 'strength', 'warm', 'together') then
    raise exception 'INVALID_REPLY_STAMP';
  end if;

  if p_note is not null and char_length(btrim(p_note)) > 40 then
    raise exception 'REPLY_NOTE_TOO_LONG';
  end if;

  v_note := public.garden_world_clean_note(p_note);

  if p_cheer_id is null then
    raise exception 'CHEER_NOT_FOUND';
  end if;

  select c.* into v_row
  from public.garden_world_cheers c
  where c.id = p_cheer_id
  for update;

  if not found then
    raise exception 'CHEER_NOT_FOUND';
  end if;

  if v_row.tree_user_id <> v_user then
    raise exception 'NOT_TREE_OWNER';
  end if;

  v_edited := v_row.replied_at is not null;
  v_at := now();

  update public.garden_world_cheers c
     set reply_stamp = v_stamp,
         reply_note = v_note,
         replied_at = v_at
   where c.id = p_cheer_id;

  return query select p_cheer_id, v_stamp, v_note, v_at, v_edited;
end;
$function$;

revoke all on function public.reply_world_cheer(uuid, text, text) from public, anon, authenticated;
grant execute on function public.reply_world_cheer(uuid, text, text) to authenticated;

-- 받은 마음함 — 답장 컬럼 포함 (기존 컬럼 유지, cheer_id 추가)
drop function if exists public.get_world_tree_notes(uuid, integer);

create or replace function public.get_world_tree_notes(
  p_tree_user_id uuid,
  p_limit integer default 12
)
returns table (
  garden_name text,
  stamp_key text,
  note text,
  cheer_date date,
  created_at timestamp with time zone,
  cheer_id uuid,
  reply_stamp text,
  reply_note text,
  replied_at timestamp with time zone
)
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
  select
    coalesce(
      (
        select nullif(btrim(wt.garden_name), '')
        from public.garden_world_trees wt
        where wt.user_id = c.cheerer_id
      ),
      (
        select coalesce(
          nullif(btrim(gp.tree_name), ''),
          nullif(btrim(gp.nickname), '')
        )
        from public.garden_profiles gp
        where gp.id = c.cheerer_id
      ),
      '이름 없는 숲'
    ) as garden_name,
    c.stamp_key,
    c.note,
    c.cheer_date,
    c.created_at,
    c.id as cheer_id,
    c.reply_stamp,
    c.reply_note,
    c.replied_at
  from public.garden_world_cheers c
  where c.tree_user_id = p_tree_user_id
  order by c.created_at desc, c.cheer_date desc
  limit least(greatest(coalesce(p_limit, 12), 1), 50);
$function$;

revoke all on function public.get_world_tree_notes(uuid, integer) from public, anon, authenticated;
grant execute on function public.get_world_tree_notes(uuid, integer) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 5) 🏕️ set_my_world_prop · get_my_world_props — 나무 옆 소품 해금/설정
-- ---------------------------------------------------------------------------

drop function if exists public.set_my_world_prop(text);

create or replace function public.set_my_world_prop(p_prop text default 'none')
returns table (side_prop text)
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_user uuid := auth.uid();
  v_prop text := lower(btrim(coalesce(p_prop, 'none')));
  v_tree public.garden_world_trees%rowtype;
  v_sent integer := 0;
  v_records integer := 0;
  v_winter boolean := false;
  v_ok boolean := false;
begin
  if v_user is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;

  if v_prop = '' then
    v_prop := 'none';
  end if;
  if v_prop not in ('none', 'sign', 'bench', 'snowman', 'lantern', 'tent') then
    raise exception 'INVALID_WORLD_PROP';
  end if;

  perform pg_advisory_xact_lock(hashtext('garden-world-prop:' || v_user::text));

  select t.* into v_tree
  from public.garden_world_trees t
  where t.user_id = v_user
  for update;

  if not found then
    raise exception 'WORLD_TREE_NOT_FOUND';
  end if;

  if v_prop in ('none', 'sign') then
    v_ok := true;
  else
    select count(*)::integer into v_sent
    from public.garden_world_cheers c
    where c.cheerer_id = v_user;

    select count(*)::integer into v_records
    from public.garden_records r
    where r.user_id = v_user;

    v_winter := extract(month from (now() at time zone 'Asia/Seoul'))::integer in (12, 1, 2);

    case v_prop
      when 'bench' then
        v_ok := coalesce(v_tree.record_days, 0) >= 10 or v_records >= 10 or v_sent >= 3;
      when 'lantern' then
        v_ok := v_sent >= 3;
      when 'tent' then
        v_ok := coalesce(v_tree.record_days, 0) >= 30 or v_sent >= 10;
      when 'snowman' then
        v_ok := v_winter;
      else
        v_ok := false;
    end case;
  end if;

  if not v_ok then
    raise exception 'PROP_LOCKED';
  end if;

  update public.garden_world_trees t
     set side_prop = v_prop,
         updated_at = now()
   where t.user_id = v_user;

  return query select v_prop;
end;
$function$;

revoke all on function public.set_my_world_prop(text) from public, anon, authenticated;
grant execute on function public.set_my_world_prop(text) to authenticated;

-- 내 소품 해금 상태 (클라이언트 패널 표시용 — set_my_world_prop 과 같은 조건)
drop function if exists public.get_my_world_props();

create or replace function public.get_my_world_props()
returns table (
  prop_key text,
  unlocked boolean,
  reason text
)
language plpgsql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_user uuid := auth.uid();
  v_days integer := 0;
  v_sent integer := 0;
  v_records integer := 0;
  v_winter boolean := false;
begin
  if v_user is null then
    return;
  end if;

  select coalesce(t.record_days, 0)::integer into v_days
  from public.garden_world_trees t
  where t.user_id = v_user;

  select count(*)::integer into v_sent
  from public.garden_world_cheers c
  where c.cheerer_id = v_user;

  select count(*)::integer into v_records
  from public.garden_records r
  where r.user_id = v_user;

  v_winter := extract(month from (now() at time zone 'Asia/Seoul'))::integer in (12, 1, 2);

  return query
  select p.prop_key, p.ok, case when p.ok then '' else p.reason end
  from (
    values
      ('none', true, ''),
      ('sign', true, ''),
      ('bench', (coalesce(v_days, 0) >= 10 or coalesce(v_records, 0) >= 10 or coalesce(v_sent, 0) >= 3),
        '마음 10일 또는 기록 10건, 또는 보낸 마음 3회 이상이면 열려요'),
      ('snowman', v_winter,
        '겨울 시즌(12~2월) 한정 소품이에요'),
      ('lantern', (coalesce(v_sent, 0) >= 3),
        '보낸 마음 3회 이상이면 열려요'),
      ('tent', (coalesce(v_days, 0) >= 30 or coalesce(v_sent, 0) >= 10),
        '마음 30일 이상 또는 보낸 마음 10회 이상이면 열려요')
  ) as p(prop_key, ok, reason);
end;
$function$;

revoke all on function public.get_my_world_props() from public, anon, authenticated;
grant execute on function public.get_my_world_props() to authenticated;

-- 나무 읽기/쓰기 RPC — side_prop 포함 (기존 컬럼 순서 유지)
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
  side_prop text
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
    t.x_pct, t.y_pct, t.cheer_count, t.updated_at, t.side_prop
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
  side_prop text
)
language sql
stable
set search_path to 'public', 'pg_temp'
as $function$
  select
    t.user_id, t.garden_name, t.tree_stage, t.record_days, t.trait_key,
    t.trait_label, t.decorations, t.slot_id, t.sector_idx, t.local_slot_idx,
    t.x_pct, t.y_pct, t.cheer_count, t.updated_at, t.side_prop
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
  side_prop text
)
language sql
stable
set search_path to 'public', 'pg_temp'
as $function$
  select
    t.user_id, t.garden_name, t.tree_stage, t.record_days, t.trait_key,
    t.trait_label, t.decorations, t.slot_id, t.sector_idx, t.local_slot_idx,
    t.x_pct, t.y_pct, t.cheer_count, t.updated_at, t.side_prop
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

-- upsert_my_world_tree — 반환에 side_prop 추가 (side_prop 값은 보존: insert 시 기본 'none', conflict 시 미변경)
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
    t.x_pct, t.y_pct, t.cheer_count, t.updated_at, t.side_prop
  from public.garden_world_trees t
  where t.user_id = v_user;
end;
$function$;

revoke all on function public.upsert_my_world_tree(text) from public, anon, authenticated;
grant execute on function public.upsert_my_world_tree(text) to authenticated;

-- ---------------------------------------------------------------------------
-- 6) 🌠 유성우 소원 — garden_world_wishes · make_world_wish · get_world_wishes_today
-- ---------------------------------------------------------------------------

create table if not exists public.garden_world_wishes (
  user_id uuid not null references auth.users (id) on delete cascade,
  wish_date date not null default ((now() at time zone 'Asia/Seoul')::date),
  wish_text text not null check (char_length(wish_text) between 1 and 40),
  created_at timestamp with time zone not null default now(),
  primary key (user_id, wish_date)
);

comment on table public.garden_world_wishes is
  '모두의 숲 별똥별 소원. 한 사람이 하루(KST)에 소원 한마디를 한 번 빌 수 있습니다.';

create index if not exists garden_world_wishes_date_idx
  on public.garden_world_wishes (wish_date);

alter table public.garden_world_wishes enable row level security;

drop policy if exists garden_world_wishes_own_read on public.garden_world_wishes;
create policy garden_world_wishes_own_read
  on public.garden_world_wishes
  for select
  to authenticated
  using (user_id = auth.uid());

revoke all on table public.garden_world_wishes from public, anon, authenticated;
grant select on table public.garden_world_wishes to authenticated;

drop function if exists public.make_world_wish(text, text);

create or replace function public.make_world_wish(
  p_wish_text text,
  p_blog_token text default null
)
returns table (
  added boolean,
  wish_text text,
  wish_date date,
  awarded_points integer,
  blog_points integer,
  wish_count integer
)
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
#variable_conflict use_column
declare
  v_user uuid := auth.uid();
  v_today date := (now() at time zone 'Asia/Seoul')::date;
  v_raw text := btrim(coalesce(p_wish_text, ''));
  v_text text;
  v_added integer := 0;
  v_out_text text;
  v_award jsonb;
  v_awarded integer := 0;
  v_points integer;
  v_count integer := 0;
begin
  if v_user is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;

  if v_raw = '' then
    raise exception 'EMPTY_WISH';
  end if;
  if char_length(v_raw) > 40 then
    raise exception 'WISH_TOO_LONG';
  end if;

  v_text := public.garden_world_clean_note(v_raw);
  if v_text is null then
    raise exception 'EMPTY_WISH';
  end if;

  insert into public.garden_world_wishes (user_id, wish_date, wish_text)
  values (v_user, v_today, v_text)
  on conflict on constraint garden_world_wishes_pkey do nothing;
  get diagnostics v_added = row_count;

  if v_added > 0 and p_blog_token is not null and btrim(p_blog_token) <> '' then
    begin
      v_award := public.blog_award_forest_point(
        p_blog_token,
        'forest_world_wish',
        v_today::text
      );
      if v_award is not null then
        v_awarded := coalesce((v_award->>'awarded')::integer, 0);
        if (v_award->>'points') is not null then
          v_points := (v_award->>'points')::integer;
        end if;
      end if;
    exception when others then
      v_awarded := 0;
      v_points := null;
    end;
  end if;

  select w.wish_text into v_out_text
  from public.garden_world_wishes w
  where w.user_id = v_user and w.wish_date = v_today;

  select count(*)::integer into v_count
  from public.garden_world_wishes w
  where w.wish_date = v_today;

  return query select (v_added > 0), coalesce(v_out_text, v_text), v_today, v_awarded, v_points, v_count;
end;
$function$;

revoke all on function public.make_world_wish(text, text) from public, anon, authenticated;
grant execute on function public.make_world_wish(text, text) to authenticated;

drop function if exists public.get_world_wishes_today();

create or replace function public.get_world_wishes_today()
returns table (
  wish_date date,
  wish_count integer,
  my_wish text,
  my_wish_created_at timestamp with time zone
)
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
  with today as (
    select (now() at time zone 'Asia/Seoul')::date as d
  )
  select
    (select d from today) as wish_date,
    (
      select count(*)::integer from public.garden_world_wishes w
      where w.wish_date = (select d from today)
    ) as wish_count,
    (
      select w.wish_text from public.garden_world_wishes w
      where w.user_id = auth.uid() and w.wish_date = (select d from today)
    ) as my_wish,
    (
      select w.created_at from public.garden_world_wishes w
      where w.user_id = auth.uid() and w.wish_date = (select d from today)
    ) as my_wish_created_at;
$function$;

revoke all on function public.get_world_wishes_today() from public, anon, authenticated;
grant execute on function public.get_world_wishes_today() to anon, authenticated;

-- PostgREST 스키마 캐시를 새 함수 시그니처로 갱신합니다.
notify pgrst, 'reload schema';

commit;
