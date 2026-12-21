-- TODAYFOREST WORLD ECOSYSTEM V1 (2026-12-21)
-- 🌍 오늘의숲 공유 생태계 월드 「모두의 숲」
--
--   * public.garden_world_trees  : 모두의 숲에 세워진 나무의 '공개 메타'만 담습니다.
--       정원 이름(나무 이름) · 나무 단계 · 총 마음 일수 · 기분 성향 특성 · 대표 장식 3개 ·
--       자리(슬롯) · 응원 물방울 수.
--       **개인 일기/마음 기록 본문(one_line, detail)은 절대 저장·노출하지 않습니다.**
--   * public.garden_world_cheers : 같은 사람이 같은 나무에 하루(KST) 한 번만 응원하도록 기록합니다.
--   * 쓰기는 SECURITY DEFINER RPC 두 개(upsert_my_world_tree, cheer_world_tree)로만 가능합니다.
--       - upsert_my_world_tree(p_slot_id): 내 공개 메타를 서버에서 다시 계산해 자리를 배치/이동
--       - cheer_world_tree(p_tree_user_id): 다른 사람 나무에 따뜻한 물 주기(응원) +1
--   * SELECT 는 anon / authenticated 모두 허용(맛보기 구경용). 직접 INSERT/UPDATE/DELETE 정책 없음.
--   * 초기 마이그레이션에서 기존 garden_profiles + garden_records 공개 메타만 읽어 8그루를 시드합니다.
--
-- 주의: 기존 테이블(auth.users, garden_profiles, garden_records, garden_dev_found_items)은
--       읽기만 하며 전혀 변경하지 않습니다.

-- ---------------------------------------------------------------------------
-- 1) 헬퍼 함수 (내부 전용 — 실행 권한은 아래에서 모두 회수)
-- ---------------------------------------------------------------------------

-- 성장 단계: 앱의 stageRules 와 동일한 경계 (0~1 → 1단계 ... 241+ → 14단계)
create or replace function public.garden_world_stage_for(p_records integer)
returns smallint
language sql
immutable
as $function$
  select (case
    when coalesce(p_records, 0) <= 1 then 1
    when p_records <= 3 then 2
    when p_records <= 6 then 3
    when p_records <= 10 then 4
    when p_records <= 15 then 5
    when p_records <= 21 then 6
    when p_records <= 30 then 7
    when p_records <= 45 then 8
    when p_records <= 60 then 9
    when p_records <= 90 then 10
    when p_records <= 120 then 11
    when p_records <= 180 then 12
    when p_records <= 240 then 13
    else 14
  end)::smallint;
$function$;

-- 기분 성향 특성: 최근/전체에서 가장 자주 고른 대표 기분 하나로 4가지 개성을 정합니다.
--   ☀️ 햇살 꽃나무   : happy / excited / proud / grateful
--   🌙 달빛 깃든 나무 : tired / sad / upset / anxious / complex / lonely / frustrated / angry / regretful / disappointed
--   🌿 이끼 고목     : calm / comfortable / neutral
--   ✨ 반짝이는 열매나무 : good (기본값)
create or replace function public.garden_world_trait_for(p_mood text)
returns table (trait_key text, trait_label text)
language sql
immutable
as $function$
  select
    case
      when p_mood in ('happy', 'excited', 'proud', 'grateful') then 'sunny_bloom'
      when p_mood in ('calm', 'comfortable', 'neutral') then 'mossy_elder'
      when p_mood in ('tired', 'sad', 'upset', 'anxious', 'complex', 'lonely', 'frustrated', 'angry', 'regretful', 'disappointed') then 'moonlit'
      else 'sparkling_fruit'
    end,
    case
      when p_mood in ('happy', 'excited', 'proud', 'grateful') then '☀️ 햇살 꽃나무'
      when p_mood in ('calm', 'comfortable', 'neutral') then '🌿 이끼 고목'
      when p_mood in ('tired', 'sad', 'upset', 'anxious', 'complex', 'lonely', 'frustrated', 'angry', 'regretful', 'disappointed') then '🌙 달빛 깃든 나무'
      else '✨ 반짝이는 열매나무'
    end;
$function$;

-- 월드 자리(슬롯) 12개: 4개 구역 × 3자리.
-- x_pct(0~100) = 월드 가로 위치, y_pct(0~100) = 나무 밑동이 닿는 땅 위치(클수록 앞쪽).
--   돌길 뜰   : stone_1  · stone_2  · stone_3
--   개울가     : stream_1 · stream_2 · stream_3
--   햇살 언덕 : hill_1   · hill_2   · hill_3
--   달빛 숲   : moon_1   · moon_2   · moon_3
create or replace function public.garden_world_slot_for(p_slot_id text)
returns table (x_pct numeric, y_pct numeric)
language sql
immutable
as $function$
  select v.x, v.y
  from (values
    ('stone_1',  8.0::numeric, 71.0::numeric),
    ('stone_2', 15.0, 80.0),
    ('stone_3', 22.0, 68.0),
    ('stream_1', 29.0, 69.0),
    ('stream_2', 43.0, 80.0),
    ('stream_3', 36.0, 65.0),
    ('hill_1', 55.0, 65.0),
    ('hill_2', 63.0, 77.0),
    ('hill_3', 70.0, 67.0),
    ('moon_1', 80.0, 67.0),
    ('moon_2', 87.0, 79.0),
    ('moon_3', 95.0, 68.0)
  ) as v(slot_id, x, y)
  where v.slot_id = p_slot_id;
$function$;

-- 한 사람의 '공개 메타'만 계산합니다. (본문 one_line / detail 미포함)
create or replace function public.garden_world_meta(p_user_id uuid)
returns table (
  garden_name text,
  tree_stage smallint,
  record_days integer,
  trait_key text,
  trait_label text,
  decorations text[]
)
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
  with prof as (
    select p.nickname, p.tree_name
    from public.garden_profiles p
    where p.id = p_user_id
  ), stats as (
    select
      count(*)::integer as records,
      count(distinct (r.created_at at time zone 'Asia/Seoul')::date)::integer as days,
      (
        select m.mood_key
        from (
          select split_part(r2.mood, '|', 1) as mood_key
          from public.garden_records r2
          where r2.user_id = p_user_id
            and coalesce(r2.mood, '') <> ''
        ) m
        group by m.mood_key
        order by count(*) desc, m.mood_key collate "C"
        limit 1
      ) as top_mood
    from public.garden_records r
    where r.user_id = p_user_id
  ), tr as (
    select t.trait_key, t.trait_label
    from stats s
    cross join lateral public.garden_world_trait_for(s.top_mood) t
  ), deco as (
    select coalesce(array_agg(d.item_key), array[]::text[]) as decorations
    from (
      select f.item_key
      from public.garden_dev_found_items f
      where f.user_id = p_user_id
        and f.item_key ~ '^[a-z0-9_]{1,60}$'
      group by f.item_key
      order by max(coalesce(f.found_at, f.created_at)) desc, f.item_key
      limit 3
    ) d
  )
  select
    coalesce(
      (select nullif(btrim(prof.tree_name), '') from prof),
      (select nullif(btrim(prof.nickname), '') from prof),
      '이름 없는 숲'
    ),
    public.garden_world_stage_for((select records from stats)),
    (select days from stats),
    (select trait_key from tr),
    (select trait_label from tr),
    (select decorations from deco);
$function$;

-- ---------------------------------------------------------------------------
-- 2) 테이블
-- ---------------------------------------------------------------------------

create table if not exists public.garden_world_trees (
  user_id uuid primary key references auth.users (id) on delete cascade,
  garden_name text not null default '이름 없는 숲'
    check (char_length(garden_name) between 1 and 40),
  tree_stage smallint not null default 1
    check (tree_stage between 1 and 14),
  record_days integer not null default 0
    check (record_days >= 0),
  trait_key text not null default 'sparkling_fruit'
    check (trait_key in ('sunny_bloom', 'moonlit', 'mossy_elder', 'sparkling_fruit')),
  trait_label text not null default '✨ 반짝이는 열매나무'
    check (char_length(trait_label) between 1 and 40),
  decorations text[] not null default array[]::text[]
    check (coalesce(array_length(decorations, 1), 0) <= 3),
  slot_id text not null unique
    check (slot_id ~ '^(stone|stream|hill|moon)_[123]$'),
  x_pct numeric(5, 2) not null check (x_pct between 0 and 100),
  y_pct numeric(5, 2) not null check (y_pct between 30 and 100),
  cheer_count integer not null default 0 check (cheer_count >= 0),
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now()
);

comment on table public.garden_world_trees is
  '🌍 모두의 숲 공개 월드 나무 메타. 개인 일기/마음 기록 본문은 저장하지 않습니다.';

create table if not exists public.garden_world_cheers (
  tree_user_id uuid not null references public.garden_world_trees (user_id) on delete cascade,
  cheerer_id uuid not null references auth.users (id) on delete cascade,
  cheer_date date not null default ((now() at time zone 'Asia/Seoul')::date),
  created_at timestamp with time zone not null default now(),
  primary key (tree_user_id, cheerer_id, cheer_date)
);

comment on table public.garden_world_cheers is
  '모두의 숲 응원(따뜻한 물 주기) 기록. 같은 사람이 같은 나무에 하루(KST) 한 번만 응원할 수 있습니다.';

-- ---------------------------------------------------------------------------
-- 3) RLS · 권한
--    SELECT: anon / authenticated 허용 (공개 월드 구경)
--    쓰기  : SECURITY DEFINER RPC 로만 (직접 쓰기 정책 없음)
-- ---------------------------------------------------------------------------

alter table public.garden_world_trees enable row level security;
alter table public.garden_world_cheers enable row level security;

drop policy if exists garden_world_trees_public_read on public.garden_world_trees;
create policy garden_world_trees_public_read
  on public.garden_world_trees
  for select
  to anon, authenticated
  using (true);

-- 응원 기록은 내가 누른 것만 볼 수 있습니다. (남의 응원자 식별자 비노출)
drop policy if exists garden_world_cheers_own_read on public.garden_world_cheers;
create policy garden_world_cheers_own_read
  on public.garden_world_cheers
  for select
  to authenticated
  using (cheerer_id = auth.uid());

revoke all on table public.garden_world_trees from public, anon, authenticated;
grant select on table public.garden_world_trees to anon, authenticated;

revoke all on table public.garden_world_cheers from public, anon, authenticated;
grant select on table public.garden_world_cheers to authenticated;

revoke all on function public.garden_world_stage_for(integer) from public, anon, authenticated;
revoke all on function public.garden_world_trait_for(text) from public, anon, authenticated;
revoke all on function public.garden_world_slot_for(text) from public, anon, authenticated;
revoke all on function public.garden_world_meta(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4) RPC 1 — 내 나무 배치 / 옮겨 심기 / 공개 메타 새로고침
-- ---------------------------------------------------------------------------

create or replace function public.upsert_my_world_tree(p_slot_id text)
returns table (
  user_id uuid,
  garden_name text,
  tree_stage smallint,
  record_days integer,
  trait_key text,
  trait_label text,
  decorations text[],
  slot_id text,
  x_pct numeric,
  y_pct numeric,
  cheer_count integer,
  updated_at timestamp with time zone
)
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_user uuid := auth.uid();
  v_slot record;
  v_meta record;
  v_taken boolean := false;
begin
  if v_user is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;

  select * into v_slot from public.garden_world_slot_for(p_slot_id);
  if not found then
    raise exception 'INVALID_WORLD_SLOT';
  end if;

  -- 같은 자리에 두 사람이 동시에 심지 못하도록 자리 단위로 직렬화합니다.
  perform pg_advisory_xact_lock(hashtext('garden-world-slot:' || p_slot_id));

  select exists(
    select 1 from public.garden_world_trees t
    where t.slot_id = p_slot_id and t.user_id <> v_user
  ) into v_taken;
  if v_taken then
    raise exception 'WORLD_SLOT_TAKEN';
  end if;

  select * into v_meta from public.garden_world_meta(v_user);

  begin
    insert into public.garden_world_trees as t (
      user_id, garden_name, tree_stage, record_days, trait_key, trait_label,
      decorations, slot_id, x_pct, y_pct, updated_at
    )
    values (
      v_user, v_meta.garden_name, v_meta.tree_stage, v_meta.record_days,
      v_meta.trait_key, v_meta.trait_label, v_meta.decorations,
      p_slot_id, v_slot.x_pct, v_slot.y_pct, now()
    )
    on conflict on constraint garden_world_trees_pkey do update set
      garden_name = excluded.garden_name,
      tree_stage = excluded.tree_stage,
      record_days = excluded.record_days,
      trait_key = excluded.trait_key,
      trait_label = excluded.trait_label,
      decorations = excluded.decorations,
      slot_id = excluded.slot_id,
      x_pct = excluded.x_pct,
      y_pct = excluded.y_pct,
      updated_at = now();
  exception when unique_violation then
    raise exception 'WORLD_SLOT_TAKEN';
  end;

  return query
  select
    t.user_id, t.garden_name, t.tree_stage, t.record_days, t.trait_key,
    t.trait_label, t.decorations, t.slot_id, t.x_pct, t.y_pct,
    t.cheer_count, t.updated_at
  from public.garden_world_trees t
  where t.user_id = v_user;
end;
$function$;

revoke all on function public.upsert_my_world_tree(text) from public, anon, authenticated;
grant execute on function public.upsert_my_world_tree(text) to authenticated;

-- ---------------------------------------------------------------------------
-- 5) RPC 2 — 다른 사람 나무에 따뜻한 물 주기 (응원)
-- ---------------------------------------------------------------------------

create or replace function public.cheer_world_tree(p_tree_user_id uuid)
returns table (cheer_count integer, added boolean)
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_user uuid := auth.uid();
  v_today date := (now() at time zone 'Asia/Seoul')::date;
  v_count integer;
  v_added integer := 0;
begin
  if v_user is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;

  if p_tree_user_id = v_user then
    raise exception 'CANNOT_CHEER_SELF';
  end if;

  perform pg_advisory_xact_lock(hashtext('garden-world-cheer:' || p_tree_user_id::text));

  select t.cheer_count into v_count
  from public.garden_world_trees t
  where t.user_id = p_tree_user_id
  for update;

  if not found then
    raise exception 'WORLD_TREE_NOT_FOUND';
  end if;

  insert into public.garden_world_cheers (tree_user_id, cheerer_id, cheer_date)
  values (p_tree_user_id, v_user, v_today)
  on conflict do nothing;
  get diagnostics v_added = row_count;

  if v_added > 0 then
    update public.garden_world_trees t
    set cheer_count = t.cheer_count + 1,
        updated_at = now()
    where t.user_id = p_tree_user_id
    returning t.cheer_count into v_count;
  end if;

  return query select v_count, v_added > 0;
end;
$function$;

revoke all on function public.cheer_world_tree(uuid) from public, anon, authenticated;
grant execute on function public.cheer_world_tree(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 6) 초기 시드 — 기존 유저 8그루 (공개 메타만, 본문 제외)
--    이미 자리가 있는 유저는 건너뜁니다(on conflict do nothing).
-- ---------------------------------------------------------------------------

with assignment(user_id, slot_id) as (
  values
    ('2029663f-4af7-48df-a32e-47f855c9f1e1'::uuid, 'stone_2'),  -- 인형민 · 예힁 (68일)
    ('53b7b678-47d0-405f-b840-d43e96c502c6'::uuid, 'stone_1'),  -- inhm1234 · 테스트
    ('566ae3d3-c4e6-4f49-8459-14c7d0387e28'::uuid, 'stream_1'), -- yehuida · 10년뒤스페이스10배
    ('9581e0c5-e20e-4fb2-82f0-c43932044165'::uuid, 'stream_2'), -- rhwlstjr01 · 음
    ('58d08323-39dc-4470-81d1-835fdfeeb230'::uuid, 'hill_1'),   -- 화이팅! · 대박의나무
    ('ed91e33f-f49e-4f62-ac10-ffd97119d2f9'::uuid, 'hill_2'),   -- 새 친구 · 홍길도
    ('ae7dc44f-a816-4f72-8830-5763008d379b'::uuid, 'moon_1'),   -- dudwodpdu · 라기나무
    ('6b61511c-65d9-41dc-bcd0-ff217239dc21'::uuid, 'moon_2')    -- dbsghi · 윤나무
)
insert into public.garden_world_trees (
  user_id, garden_name, tree_stage, record_days, trait_key, trait_label,
  decorations, slot_id, x_pct, y_pct
)
select
  a.user_id,
  m.garden_name,
  m.tree_stage,
  m.record_days,
  m.trait_key,
  m.trait_label,
  m.decorations,
  a.slot_id,
  s.x_pct,
  s.y_pct
from assignment a
join public.garden_profiles p on p.id = a.user_id
cross join lateral public.garden_world_meta(a.user_id) m
cross join lateral public.garden_world_slot_for(a.slot_id) s
on conflict (user_id) do nothing;
