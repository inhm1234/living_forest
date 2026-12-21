-- TODAYFOREST WORLD ECOSYSTEM V4 (2026-12-22)
-- 🌟 모두의 숲 1단계 — 마음 보상 · 이웃 · 숨은 보물 · 공동 마음 축제
--
--   V1(SQL_WORLD_ECOSYSTEM_V1.sql) · V2(SQL_WORLD_ECOSYSTEM_V2.sql) ·
--   V3(SQL_WORLD_ECOSYSTEM_V3.sql)를 적용한 DB 위에 실행합니다.
--   * 기존 garden_world_trees 8그루 · garden_world_cheers 기록 · garden_records 는 100% 보존합니다.
--
--   1) 💛 마음 남기기 작은 보상 (작업실 포인트 연동)
--       - blog_award_forest_point(p_token, p_action, p_ref_id) 에 두 액션을 추가합니다.
--           · forest_world_heart    : 모두의 숲 마음 남기기 +3P (하루 최대 5회 = 15P)
--           · forest_world_treasure : 모두의 숲 숨은 보물   +5P (하루 최대 2회)
--       - cheer_world_tree(p_tree_user_id, p_stamp_key, p_note, p_blog_token)
--           · p_blog_token 은 오늘의숲 앱이 가진 작업실 연동 토큰(localStorage.blog_session_token)입니다.
--           · 마음을 남긴 added=true 이고 작업실 연동 토큰이 있을 때만 +3P 적립을 시도합니다.
--             연동이 없거나 토큰이 만료됐으면 에러 없이 조용히 건너뜁니다(보상 0).
--           · 반환에 awarded_points · blog_points · sent_hearts_count · hearts_today 를 더합니다.
--       - get_world_my_stats() : 내가 누적 보낸 마음(sent_hearts_count) · 오늘 보낸 마음 ·
--                                내 나무가 받은 마음(cheer_count)을 돌려줍니다.
--   2) 🤝 이웃(친구)
--       - public.garden_world_neighbors(user_id, target_user_id, created_at, PK) — 자기 자신 금지.
--       - RLS: 본인 행만 SELECT/INSERT/DELETE. 쓰기는 RPC 로도 가능합니다.
--       - toggle_world_neighbor(p_target_user_id) : 이웃 추가/해제 → is_neighbor · is_mutual(맞이웃) · neighbor_count
--       - get_my_world_neighbors() : 내 이웃 목록 + 나무 위치 + is_mutual
--   3) 🎁 숨은 보물 · 방랑 손님
--       - garden_world_treasures_for(p_date) : KST 날짜로 결정되는 오늘의 보물 1~2개
--           (황금 도토리 · 희귀 나비 · 작은 여우) — 모든 유저가 같은 날 같은 곳에서 만납니다.
--           열려 있는 섹터(= max(sector_idx)+1+1, 최소 2, 최대 1000) 안의 랜덤 위치.
--       - get_world_treasures() : 오늘의 보물 목록 + 내가 받았는지(claimed_by_me) · 받은 사람 수
--       - public.garden_world_treasure_claims(user_id, claim_date, treasure_key, PK)
--       - claim_world_treasure(p_treasure_key, p_blog_token) : 하루 1회/보물당 1회 수령,
--           연동 시 작업실 +5P(forest_world_treasure).
--   4) ✨ 공동 숲 마음 축제 게이지
--       - get_world_summary() 반환 확장:
--           total_trees · total_sectors · last_updated ·
--           total_hearts(전체 누적) · weekly_hearts(이번 주 KST 월요일~) ·
--           weekly_heart_goal(50) · festival_active(weekly_hearts >= 50)
--
--   * 개인 일기/마음 기록 본문(one_line, detail)은 계속 저장·노출하지 않습니다.
--   * 기존 테이블(auth.users, garden_profiles, garden_records, garden_dev_found_items)은
--       읽기만 하며 전혀 변경하지 않습니다.

begin;

-- ---------------------------------------------------------------------------
-- 1) 작업실 포인트 적립 — 모두의 숲 보상 액션 2개 추가 (기존 액션 동작 동일)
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
-- 2) 💛 마음 남기기 RPC 확장 — 작은 보상(+3P, 하루 5회) + 내 통계 반환
--    기존 1~3인자 호출(p_tree_user_id, p_stamp_key, p_note) 그대로 호환됩니다.
-- ---------------------------------------------------------------------------

drop function if exists public.cheer_world_tree(uuid, text, text);

create or replace function public.cheer_world_tree(
  p_tree_user_id uuid,
  p_stamp_key text default 'warm',
  p_note text default null,
  p_blog_token text default null
)
returns table (
  cheer_count integer,
  added boolean,
  stamp_key text,
  note text,
  awarded_points integer,
  blog_points integer,
  sent_hearts_count integer,
  hearts_today integer
)
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_user uuid := auth.uid();
  v_today date := (now() at time zone 'Asia/Seoul')::date;
  v_stamp text;
  v_note text;
  v_out_stamp text;
  v_out_note text;
  v_count integer;
  v_added integer := 0;
  v_award jsonb;
  v_awarded integer := 0;
  v_points integer;
  v_sent integer := 0;
  v_today_sent integer := 0;
begin
  if v_user is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;

  if p_tree_user_id = v_user then
    raise exception 'CANNOT_CHEER_SELF';
  end if;

  v_stamp := lower(btrim(coalesce(p_stamp_key, '')));
  if v_stamp = '' then
    v_stamp := 'warm';
  end if;
  if v_stamp not in ('warm', 'comfort', 'sun', 'moon', 'sparkle', 'leaf', 'blossom') then
    raise exception 'INVALID_STAMP';
  end if;

  v_note := public.garden_world_clean_note(p_note);

  perform pg_advisory_xact_lock(hashtext('garden-world-cheer:' || p_tree_user_id::text));

  select t.cheer_count into v_count
  from public.garden_world_trees t
  where t.user_id = p_tree_user_id
  for update;

  if not found then
    raise exception 'WORLD_TREE_NOT_FOUND';
  end if;

  insert into public.garden_world_cheers (tree_user_id, cheerer_id, cheer_date, stamp_key, note)
  values (p_tree_user_id, v_user, v_today, v_stamp, v_note)
  on conflict do nothing;
  get diagnostics v_added = row_count;

  if v_added > 0 then
    update public.garden_world_trees t
    set cheer_count = t.cheer_count + 1,
        updated_at = now()
    where t.user_id = p_tree_user_id
    returning t.cheer_count into v_count;
    v_out_stamp := v_stamp;
    v_out_note := v_note;

    -- 💛 작은 보상: 작업실 연동 토큰이 있으면 forest_world_heart +3P (하루 5회 한도는 blog_award_forest_point가 관리)
    --    연동이 없거나 보상 적립에 문제가 생겨도 마음 남기기 자체는 항상 성공합니다.
    if p_blog_token is not null and btrim(p_blog_token) <> '' then
      begin
        v_award := public.blog_award_forest_point(
          p_blog_token,
          'forest_world_heart',
          v_today::text || ':' || p_tree_user_id::text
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
  else
    -- 오늘 이미 마음을 남겼다면 그때 남긴 스탬프/한마디를 그대로 돌려줍니다.
    select c.stamp_key, c.note
    into v_out_stamp, v_out_note
    from public.garden_world_cheers c
    where c.tree_user_id = p_tree_user_id
      and c.cheerer_id = v_user
      and c.cheer_date = v_today;
    if v_out_stamp is null then
      v_out_stamp := v_stamp;
      v_out_note := v_note;
    end if;
  end if;

  select count(*)::integer into v_sent
  from public.garden_world_cheers c
  where c.cheerer_id = v_user;

  select count(*)::integer into v_today_sent
  from public.garden_world_cheers c
  where c.cheerer_id = v_user and c.cheer_date = v_today;

  return query select v_count, v_added > 0, v_out_stamp, v_out_note, v_awarded, v_points, v_sent, v_today_sent;
end;
$function$;

revoke all on function public.cheer_world_tree(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.cheer_world_tree(uuid, text, text, text) to authenticated;

-- 내 마음 통계 (보낸 마음 마일스톤 · 받은 마음 표시용)
drop function if exists public.get_world_my_stats();

create or replace function public.get_world_my_stats()
returns table (
  sent_hearts_count integer,
  sent_hearts_today integer,
  received_hearts_count integer
)
language plpgsql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_user uuid := auth.uid();
  v_today date := (now() at time zone 'Asia/Seoul')::date;
begin
  if v_user is null then
    return query select 0, 0, 0;
    return;
  end if;

  return query
  select
    (select count(*)::integer from public.garden_world_cheers c where c.cheerer_id = v_user),
    (select count(*)::integer from public.garden_world_cheers c where c.cheerer_id = v_user and c.cheer_date = v_today),
    (select coalesce(sum(t.cheer_count), 0)::integer from public.garden_world_trees t where t.user_id = v_user);
end;
$function$;

revoke all on function public.get_world_my_stats() from public, anon, authenticated;
grant execute on function public.get_world_my_stats() to authenticated;

-- ---------------------------------------------------------------------------
-- 3) 🤝 이웃(친구) 테이블 · RLS · RPC
-- ---------------------------------------------------------------------------

create table if not exists public.garden_world_neighbors (
  user_id uuid not null references auth.users (id) on delete cascade,
  target_user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamp with time zone not null default now(),
  primary key (user_id, target_user_id),
  constraint garden_world_neighbors_no_self check (user_id <> target_user_id)
);

comment on table public.garden_world_neighbors is
  '모두의 숲 이웃(친구) 관계. 내가 등록한 이웃만 볼 수 있고, 서로 등록하면 맞이웃(is_mutual)입니다.';

create index if not exists garden_world_neighbors_target_idx
  on public.garden_world_neighbors (target_user_id);

alter table public.garden_world_neighbors enable row level security;

drop policy if exists garden_world_neighbors_own_read on public.garden_world_neighbors;
create policy garden_world_neighbors_own_read
  on public.garden_world_neighbors
  for select
  to authenticated
  using (user_id = auth.uid());

drop policy if exists garden_world_neighbors_own_insert on public.garden_world_neighbors;
create policy garden_world_neighbors_own_insert
  on public.garden_world_neighbors
  for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and user_id <> target_user_id
    and exists (
      select 1 from public.garden_world_trees t
      where t.user_id = target_user_id
    )
  );

drop policy if exists garden_world_neighbors_own_delete on public.garden_world_neighbors;
create policy garden_world_neighbors_own_delete
  on public.garden_world_neighbors
  for delete
  to authenticated
  using (user_id = auth.uid());

revoke all on table public.garden_world_neighbors from public, anon, authenticated;
grant select, insert, delete on table public.garden_world_neighbors to authenticated;

-- 이웃 추가/해제 토글 — is_mutual(맞이웃) 반환
drop function if exists public.toggle_world_neighbor(uuid);

create or replace function public.toggle_world_neighbor(p_target_user_id uuid)
returns table (
  is_neighbor boolean,
  is_mutual boolean,
  neighbor_count integer
)
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_user uuid := auth.uid();
  v_deleted integer := 0;
  v_exists boolean := false;
begin
  if v_user is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;
  if p_target_user_id is null then
    raise exception 'WORLD_TREE_NOT_FOUND';
  end if;
  if p_target_user_id = v_user then
    raise exception 'CANNOT_NEIGHBOR_SELF';
  end if;

  perform pg_advisory_xact_lock(hashtext('garden-world-neighbor:' || v_user::text));

  if not exists (
    select 1 from public.garden_world_trees t where t.user_id = p_target_user_id
  ) then
    raise exception 'WORLD_TREE_NOT_FOUND';
  end if;

  delete from public.garden_world_neighbors n
  where n.user_id = v_user and n.target_user_id = p_target_user_id;
  get diagnostics v_deleted = row_count;

  if v_deleted = 0 then
    insert into public.garden_world_neighbors (user_id, target_user_id)
    values (v_user, p_target_user_id)
    on conflict do nothing;
  end if;

  select exists(
    select 1 from public.garden_world_neighbors n
    where n.user_id = v_user and n.target_user_id = p_target_user_id
  ) into v_exists;

  return query
  select
    v_exists,
    v_exists and exists(
      select 1 from public.garden_world_neighbors m
      where m.user_id = p_target_user_id and m.target_user_id = v_user
    ),
    (select count(*)::integer from public.garden_world_neighbors n where n.user_id = v_user);
end;
$function$;

revoke all on function public.toggle_world_neighbor(uuid) from public, anon, authenticated;
grant execute on function public.toggle_world_neighbor(uuid) to authenticated;

-- 내 이웃 목록 (나무 위치·맞이웃 여부 포함)
drop function if exists public.get_my_world_neighbors();

create or replace function public.get_my_world_neighbors()
returns table (
  target_user_id uuid,
  garden_name text,
  trait_key text,
  trait_label text,
  tree_stage smallint,
  record_days integer,
  cheer_count integer,
  slot_id text,
  sector_idx integer,
  local_slot_idx smallint,
  x_pct numeric,
  y_pct numeric,
  is_mutual boolean,
  created_at timestamp with time zone
)
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
  select
    n.target_user_id,
    t.garden_name,
    t.trait_key,
    t.trait_label,
    t.tree_stage,
    t.record_days,
    t.cheer_count,
    t.slot_id,
    t.sector_idx,
    t.local_slot_idx,
    t.x_pct,
    t.y_pct,
    exists (
      select 1 from public.garden_world_neighbors m
      where m.user_id = n.target_user_id and m.target_user_id = n.user_id
    ) as is_mutual,
    n.created_at
  from public.garden_world_neighbors n
  join public.garden_world_trees t on t.user_id = n.target_user_id
  where n.user_id = auth.uid()
  order by exists (
      select 1 from public.garden_world_neighbors m
      where m.user_id = n.target_user_id and m.target_user_id = n.user_id
    ) desc, n.created_at desc;
$function$;

revoke all on function public.get_my_world_neighbors() from public, anon, authenticated;
grant execute on function public.get_my_world_neighbors() to authenticated;

-- ---------------------------------------------------------------------------
-- 4) 🎁 숨은 보물 · 방랑 손님 — 날짜(KST) 결정적 배치 · 수령 기록 · RPC
-- ---------------------------------------------------------------------------

create table if not exists public.garden_world_treasure_claims (
  user_id uuid not null references auth.users (id) on delete cascade,
  claim_date date not null default ((now() at time zone 'Asia/Seoul')::date),
  treasure_key text not null
    check (treasure_key ~ '^t[0-9]{8}_[12]$'),
  created_at timestamp with time zone not null default now(),
  primary key (user_id, claim_date, treasure_key)
);

comment on table public.garden_world_treasure_claims is
  '모두의 숲 숨은 보물/방랑 손님 수령 기록. 같은 날 같은 보물은 한 사람당 한 번만 받을 수 있습니다.';

create index if not exists garden_world_treasure_claims_date_key_idx
  on public.garden_world_treasure_claims (claim_date, treasure_key);

alter table public.garden_world_treasure_claims enable row level security;

drop policy if exists garden_world_treasure_claims_own_read on public.garden_world_treasure_claims;
create policy garden_world_treasure_claims_own_read
  on public.garden_world_treasure_claims
  for select
  to authenticated
  using (user_id = auth.uid());

revoke all on table public.garden_world_treasure_claims from public, anon, authenticated;
grant select on table public.garden_world_treasure_claims to authenticated;

-- 날짜 문자열 → 양의 정수 해시 (내부 전용)
create or replace function public.garden_world_hash(p_text text)
returns integer
language sql
immutable
set search_path to 'public', 'pg_temp'
as $function$
  select (('x' || substr(md5(coalesce(p_text, '')), 1, 8))::bit(32)::int & 2147483647);
$function$;

revoke all on function public.garden_world_hash(text) from public, anon, authenticated;

-- KST 날짜로 결정되는 오늘의 보물 1~2개 — 모든 유저가 같은 날 같은 곳에서 만납니다.
--   treasure_key : t{YYYYMMDD}_{1|2}
--   kind         : golden_acorn(황금 도토리 🌰) · rare_butterfly(희귀 나비 🦋) · little_fox(작은 여우 🦊)
--   sector_idx   : 열려 있는 섹터(최대 sector_idx+2, 최소 2, 최대 1000) 안에서 결정
drop function if exists public.garden_world_treasures_for(date);

create or replace function public.garden_world_treasures_for(p_date date)
returns table (
  treasure_key text,
  kind text,
  label text,
  icon text,
  sector_idx integer,
  x_pct numeric,
  y_pct numeric
)
language sql
stable
set search_path to 'public', 'pg_temp'
as $function$
  with ctx as (
    select
      coalesce(p_date, (now() at time zone 'Asia/Seoul')::date) as d,
      greatest(
        2,
        least(
          1000,
          coalesce((select max(t.sector_idx) + 1 from public.garden_world_trees t), 0) + 1
        )
      )::integer as open_sectors
  ), count_calc as (
    select
      c.d,
      c.open_sectors,
      1 + (public.garden_world_hash('tf-treasure-count:' || c.d::text) % 2) as n
    from ctx c
  ), idx as (
    select cc.d, cc.open_sectors, g.i
    from count_calc cc
    cross join lateral generate_series(1, cc.n) as g(i)
  ), calc as (
    select
      i.d,
      i.i,
      public.garden_world_hash('tf-treasure-kind:' || i.d::text || ':' || i.i) % 3 as k,
      public.garden_world_hash('tf-treasure-sector:' || i.d::text || ':' || i.i) % i.open_sectors as sec,
      public.garden_world_hash('tf-treasure-x:' || i.d::text || ':' || i.i) % 85 as xr,
      public.garden_world_hash('tf-treasure-y:' || i.d::text || ':' || i.i) % 15 as yr
    from idx i
  )
  select
    't' || to_char(c.d, 'YYYYMMDD') || '_' || c.i as treasure_key,
    case c.k when 0 then 'golden_acorn' when 1 then 'rare_butterfly' else 'little_fox' end as kind,
    case c.k when 0 then '황금 도토리' when 1 then '희귀 나비' else '작은 여우' end as label,
    case c.k when 0 then '🌰' when 1 then '🦋' else '🦊' end as icon,
    c.sec as sector_idx,
    (8 + c.xr)::numeric as x_pct,
    (74 + c.yr)::numeric as y_pct
  from calc c
  order by c.i asc;
$function$;

revoke all on function public.garden_world_treasures_for(date) from public, anon, authenticated;

-- 오늘의 보물 목록 (누구나 조회)
drop function if exists public.get_world_treasures();

create or replace function public.get_world_treasures()
returns table (
  treasure_key text,
  kind text,
  label text,
  icon text,
  sector_idx integer,
  x_pct numeric,
  y_pct numeric,
  claim_date date,
  claimed_by_me boolean,
  claimed_total integer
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
    t.treasure_key,
    t.kind,
    t.label,
    t.icon,
    t.sector_idx,
    t.x_pct,
    t.y_pct,
    (select d from today) as claim_date,
    exists (
      select 1 from public.garden_world_treasure_claims c
      where c.user_id = auth.uid()
        and c.claim_date = (select d from today)
        and c.treasure_key = t.treasure_key
    ) as claimed_by_me,
    (
      select count(*)::integer from public.garden_world_treasure_claims c
      where c.claim_date = (select d from today)
        and c.treasure_key = t.treasure_key
    ) as claimed_total
  from public.garden_world_treasures_for((select d from today)) t;
$function$;

revoke all on function public.get_world_treasures() from public, anon, authenticated;
grant execute on function public.get_world_treasures() to anon, authenticated;

-- 숨은 보물 수령 — 하루 1회/보물당 1회 · 연동 시 작업실 +5P
drop function if exists public.claim_world_treasure(text, text);

create or replace function public.claim_world_treasure(
  p_treasure_key text,
  p_blog_token text default null
)
returns table (
  claimed boolean,
  treasure_key text,
  kind text,
  label text,
  awarded_points integer,
  blog_points integer,
  claimed_total integer
)
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_user uuid := auth.uid();
  v_today date := (now() at time zone 'Asia/Seoul')::date;
  v_key text := btrim(coalesce(p_treasure_key, ''));
  v_t record;
  v_added integer := 0;
  v_total integer := 0;
  v_award jsonb;
  v_awarded integer := 0;
  v_points integer;
begin
  if v_user is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;

  select * into v_t
  from public.garden_world_treasures_for(v_today) t
  where t.treasure_key = v_key;

  if not found then
    raise exception 'TREASURE_NOT_FOUND';
  end if;

  insert into public.garden_world_treasure_claims (user_id, claim_date, treasure_key)
  values (v_user, v_today, v_key)
  on conflict do nothing;
  get diagnostics v_added = row_count;

  if v_added > 0 and p_blog_token is not null and btrim(p_blog_token) <> '' then
    begin
      v_award := public.blog_award_forest_point(
        p_blog_token,
        'forest_world_treasure',
        v_today::text || ':' || v_key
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

  select count(*)::integer into v_total
  from public.garden_world_treasure_claims c
  where c.claim_date = v_today and c.treasure_key = v_key;

  return query select (v_added > 0), v_t.treasure_key, v_t.kind, v_t.label, v_awarded, v_points, v_total;
end;
$function$;

revoke all on function public.claim_world_treasure(text, text) from public, anon, authenticated;
grant execute on function public.claim_world_treasure(text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 5) ✨ 공동 숲 마음 축제 — get_world_summary 확장 (기존 컬럼 유지)
--    total_hearts   : 전체 누적 마음 수 (garden_world_cheers 행 수)
--    weekly_hearts  : 이번 주(KST 월요일 00:00~) 모인 마음 수
--    weekly_heart_goal : 50
--    festival_active   : weekly_hearts >= weekly_heart_goal
-- ---------------------------------------------------------------------------

drop function if exists public.get_world_summary();

create or replace function public.get_world_summary()
returns table (
  total_trees integer,
  total_sectors integer,
  last_updated timestamptz,
  total_hearts integer,
  weekly_hearts integer,
  weekly_heart_goal integer,
  festival_active boolean
)
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
  select
    t.total_trees,
    t.total_sectors,
    t.last_updated,
    h.total_hearts,
    h.weekly_hearts,
    50 as weekly_heart_goal,
    (h.weekly_hearts >= 50) as festival_active
  from (
    select
      count(*)::integer as total_trees,
      coalesce(max(t.sector_idx) + 1, 0)::integer as total_sectors,
      max(t.updated_at) as last_updated
    from public.garden_world_trees t
  ) t
  cross join lateral (
    select
      (select count(*)::integer from public.garden_world_cheers) as total_hearts,
      (
        select count(*)::integer
        from public.garden_world_cheers c
        where c.cheer_date >= date_trunc('week', now() at time zone 'Asia/Seoul')::date
      ) as weekly_hearts
  ) h;
$function$;

revoke all on function public.get_world_summary() from public, anon, authenticated;
grant execute on function public.get_world_summary() to anon, authenticated;

-- PostgREST 스키마 캐시를 새 함수 시그니처로 갱신합니다.
notify pgrst, 'reload schema';

commit;
