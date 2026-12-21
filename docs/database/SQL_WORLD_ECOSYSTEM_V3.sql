-- TODAYFOREST WORLD ECOSYSTEM V3 (2026-12-21)
-- 💛 모두의 숲 「마음 남기기」 정체성 개편 — 물 주기 → 따뜻한 마음 남기기 & 받은 마음함
--
--   V1(SQL_WORLD_ECOSYSTEM_V1.sql) · V2(SQL_WORLD_ECOSYSTEM_V2.sql)를 적용한 DB 위에 실행합니다.
--   * 기존 public.garden_world_cheers / garden_world_trees.cheer_count 기록은 100% 보존합니다.
--   * public.garden_world_cheers
--       - stamp_key text not null default 'warm'
--           마음 스탬프 키: warm(기존 기록 호환) · comfort · sun · moon · sparkle · leaf · blossom
--       - note text (선택, 최대 40자)
--           짧은 한마디. HTML 태그·URL·제어문자는 서버에서 정제합니다.
--       - 같은 사람이 같은 나무에 하루(KST) 한 번 남기는 규칙과 PK는 그대로입니다.
--   * RPC
--       - cheer_world_tree(p_tree_user_id uuid, p_stamp_key text default 'warm', p_note text default null)
--           · 기존 1인자 호출(p_tree_user_id만 전달)도 default 로 그대로 동작합니다.
--           · p_stamp_key가 비어 있으면 'warm', 허용되지 않은 값이면 INVALID_STAMP 예외.
--           · p_note 는 태그/URL 제거·공백 정리 뒤 40자로 잘라 저장(빈 값이면 null).
--           · 반환: (cheer_count, added, stamp_key, note) — added=false면 오늘 이미 남긴 스탬프/한마디.
--       - get_world_tree_notes(p_tree_user_id uuid, p_limit int default 12)
--           · 이 나무에 모인 따뜻한 마음을 최신순으로 반환합니다.
--           · 반환 컬럼: garden_name(마음을 남긴 분의 정원 이름) · stamp_key · note ·
--             cheer_date · created_at — 이메일/사용자 id 등 개인정보는 반환하지 않습니다.
--   * 개인 일기/마음 기록 본문(one_line, detail)은 계속 저장·노출하지 않습니다.
--   * 기존 테이블(auth.users, garden_profiles, garden_records, garden_dev_found_items)은
--       읽기만 하며 전혀 변경하지 않습니다.

begin;

-- ---------------------------------------------------------------------------
-- 1) garden_world_cheers 확장 (기존 행 호환 · 무손실)
-- ---------------------------------------------------------------------------

alter table public.garden_world_cheers
  add column if not exists stamp_key text not null default 'warm',
  add column if not exists note text;

alter table public.garden_world_cheers
  drop constraint if exists garden_world_cheers_stamp_key_check,
  drop constraint if exists garden_world_cheers_note_check;

alter table public.garden_world_cheers
  add constraint garden_world_cheers_stamp_key_check
    check (stamp_key in ('warm', 'comfort', 'sun', 'moon', 'sparkle', 'leaf', 'blossom')),
  add constraint garden_world_cheers_note_check
    check (note is null or char_length(note) between 1 and 40);

create index if not exists garden_world_cheers_tree_created_idx
  on public.garden_world_cheers (tree_user_id, created_at desc);

comment on table public.garden_world_cheers is
  '모두의 숲 따뜻한 마음 남기기 기록. 같은 사람이 같은 나무에 하루(KST) 한 번 마음(스탬프·짧은 한마디)을 남길 수 있습니다.';
comment on column public.garden_world_cheers.stamp_key is
  '마음 스탬프 키 (warm legacy · comfort · sun · moon · sparkle · leaf · blossom).';
comment on column public.garden_world_cheers.note is
  '짧은 한마디 (선택, 최대 40자, 서버에서 HTML/URL 정제).';
comment on column public.garden_world_trees.cheer_count is
  '이 나무에 지금까지 도착한 따뜻한 마음 수.';

-- ---------------------------------------------------------------------------
-- 2) 짧은 한마디 정제 헬퍼 (내부 전용 — 실행 권한 회수)
--    HTML 태그 · URL · 제어문자 제거, 연속 공백 정리, 40자 제한.
-- ---------------------------------------------------------------------------

create or replace function public.garden_world_clean_note(p_note text)
returns text
language sql
immutable
set search_path to 'public', 'pg_temp'
as $function$
  select nullif(
    btrim(
      left(
        btrim(
          regexp_replace(
            regexp_replace(
              regexp_replace(
                regexp_replace(
                  coalesce(p_note, ''),
                  '[[:cntrl:]]', ' ', 'g'
                ),
                '<[^>]*>', ' ', 'g'
              ),
              '(https?://|www\.[A-Za-z0-9])[^[:space:]<>]*', ' ', 'gi'
            ),
            '[[:space:]]+', ' ', 'g'
          )
        ),
        40
      )
    ),
    ''
  );
$function$;

revoke all on function public.garden_world_clean_note(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3) RPC — 다른 사람 나무에 따뜻한 마음 남기기 (스탬프 + 짧은 한마디)
--    기존 1인자 시그니처(uuid)는 drop 후 default 인자로 호환 유지합니다.
-- ---------------------------------------------------------------------------

drop function if exists public.cheer_world_tree(uuid);

create or replace function public.cheer_world_tree(
  p_tree_user_id uuid,
  p_stamp_key text default 'warm',
  p_note text default null
)
returns table (
  cheer_count integer,
  added boolean,
  stamp_key text,
  note text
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

  return query select v_count, v_added > 0, v_out_stamp, v_out_note;
end;
$function$;

revoke all on function public.cheer_world_tree(uuid, text, text) from public, anon, authenticated;
grant execute on function public.cheer_world_tree(uuid, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 4) RPC — 받은 마음함 (누가 · 어떤 스탬프 · 짧은 한마디 · 날짜)
--    공개 메타(정원 이름)만 반환하며 이메일/사용자 id 는 노출하지 않습니다.
-- ---------------------------------------------------------------------------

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
  created_at timestamptz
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
    c.created_at
  from public.garden_world_cheers c
  where c.tree_user_id = p_tree_user_id
  order by c.created_at desc, c.cheer_date desc
  limit least(greatest(coalesce(p_limit, 12), 1), 50);
$function$;

revoke all on function public.get_world_tree_notes(uuid, integer) from public, anon, authenticated;
grant execute on function public.get_world_tree_notes(uuid, integer) to anon, authenticated;

-- PostgREST 스키마 캐시를 새 함수 시그니처로 갱신합니다.
notify pgrst, 'reload schema';

commit;
