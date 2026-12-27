-- TODAYFOREST WORLD3D FOOTPRINTS V1 (2026-12-27)
-- 🐾 오늘의숲 3D 「모두의 숲」 — 익명 발자국 흔적 (먼저 다녀간 사람의 길)
--
--   * public.garden_world_footprints
--       · 좌표를 5m 격자로 내린 칸(cell_x, cell_z) + 30분 버킷(bucket_at) + 누적 횟수(hit_count)만 저장합니다.
--       · 사용자 ID · 닉네임 · 정확한 좌표 · 정확한 시각 · 일기/마음 본문은 **절대 저장하지 않습니다.**
--       · 한 칸·한 버킷에 여러 사람이 지나면 hit_count 만 1씩 오르며 최대 30 으로 제한됩니다(도배 억제).
--   * SELECT: anon / authenticated 누구나 — RLS 가 최근 7일 버킷(bucket_at > now() - 7 days)만 돌려줍니다.
--   * 직접 INSERT/UPDATE/DELETE 정책 없음 · 테이블 쓰기 권한 회수 →
--       쓰기는 SECURITY DEFINER RPC world3d_leave_footprint(p_sector, p_cell_x, p_cell_z) 로만 가능합니다.
--       (anon 도 실행 가능 = 로그인 없이도 익명 기록 요청은 받지만, 앱은 guestPreview 에서 이 RPC 를 부르지 않습니다.)
--   * 보존 7일: RPC 가 호출될 때마다 bucket_at <= now() - interval '7 days' 행을 정리하고,
--       SELECT RLS 도 7일 지난 행을 가립니다(pg_cron 없이 동작).
--   * Supabase Realtime publication 변경 없음(실시간 위치는 broadcast 채널로만 오가며 DB 에 저장하지 않음).
--   * 기존 테이블(garden_world_trees · garden_world_cheers · garden_profiles · garden_records · oot_presence_sessions 등)은
--       읽지도, 바꾸지도 않습니다.
--
-- 적용 순서: 이 파일 하나만 Supabase SQL Editor 에서 실행 (여러 번 실행해도 안전).

-- ---------------------------------------------------------------------------
-- 1) 테이블
-- ---------------------------------------------------------------------------

create table if not exists public.garden_world_footprints (
  sector smallint not null,
  cell_x smallint not null,
  cell_z smallint not null,
  bucket_at timestamp with time zone not null,
  hit_count smallint not null default 1,
  created_at timestamp with time zone not null default now(),
  constraint garden_world_footprints_pkey primary key (sector, cell_x, cell_z, bucket_at),
  constraint garden_world_footprints_sector_check check (sector >= 0 and sector <= 999),
  constraint garden_world_footprints_cell_x_check check (cell_x >= -9 and cell_x <= 9),
  constraint garden_world_footprints_cell_z_check check (cell_z >= -9 and cell_z <= 9),
  constraint garden_world_footprints_hit_count_check check (hit_count >= 1 and hit_count <= 30)
);

create index if not exists garden_world_footprints_bucket_at_idx
  on public.garden_world_footprints using btree (bucket_at);

create index if not exists garden_world_footprints_sector_bucket_idx
  on public.garden_world_footprints using btree (sector, bucket_at desc);

comment on table public.garden_world_footprints is
  '3D 모두의 숲 익명 발자국. 5m 격자 칸(cell_x, cell_z) + 30분 버킷(bucket_at)별 방문 횟수만 저장 — 사용자 ID·닉네임·정확한 좌표/시각 없음. 보존 7일(RPC 안에서 정리 + SELECT RLS).';

comment on column public.garden_world_footprints.cell_x is '5m 격자 x 칸 인덱스 (floor(x / 5), -9..9)';
comment on column public.garden_world_footprints.cell_z is '5m 격자 z 칸 인덱스 (floor(z / 5), -9..9)';
comment on column public.garden_world_footprints.bucket_at is '30분 버킷 시작 시각(UTC timestamptz). 정확한 방문 시각이 아니라 버킷입니다.';
comment on column public.garden_world_footprints.hit_count is '같은 칸·버킷의 방문 횟수(1..30 상한). 사람 수나 정확한 횟수를 표시하지 않습니다.';

-- ---------------------------------------------------------------------------
-- 2) RLS · 권한
--    SELECT: anon / authenticated 누구나 · 최근 7일 버킷만
--    쓰기  : SECURITY DEFINER RPC 로만 (직접 쓰기 정책 없음 · 테이블 쓰기 권한 회수)
-- ---------------------------------------------------------------------------

alter table public.garden_world_footprints enable row level security;

drop policy if exists garden_world_footprints_recent_read on public.garden_world_footprints;
create policy garden_world_footprints_recent_read
  on public.garden_world_footprints
  for select
  to anon, authenticated
  using (bucket_at > now() - interval '7 days');

revoke all on table public.garden_world_footprints from public, anon, authenticated;
grant select on table public.garden_world_footprints to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3) RPC — 익명 발자국 남기기 (rate limit: 30분 버킷별 hit_count 상한 30 · 7일 정리)
--    · 좌표는 클라이언트가 5m 격자 칸 인덱스로 내려서 보냅니다. 서버는 범위만 검증합니다.
--    · 시각은 서버의 now() 로 30분 버킷에 내림 — 정확한 방문 시각은 어디에도 남지 않습니다.
--    · 반환값 없음(void) — 누구의 기록인지 되돌려주지 않습니다.
-- ---------------------------------------------------------------------------

create or replace function public.world3d_leave_footprint(
  p_sector integer,
  p_cell_x integer,
  p_cell_z integer
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_bucket timestamp with time zone;
begin
  if p_sector is null or p_sector < 0 or p_sector > 999 then
    raise exception 'WORLD3D_FOOTPRINT_RANGE';
  end if;
  if p_cell_x is null or p_cell_z is null
     or p_cell_x < -9 or p_cell_x > 9
     or p_cell_z < -9 or p_cell_z > 9 then
    raise exception 'WORLD3D_FOOTPRINT_RANGE';
  end if;

  v_bucket := date_trunc('hour', now())
    + (floor(extract(minute from now()) / 30) * interval '30 minutes');

  insert into public.garden_world_footprints (sector, cell_x, cell_z, bucket_at, hit_count)
  values (p_sector, p_cell_x, p_cell_z, v_bucket, 1)
  on conflict on constraint garden_world_footprints_pkey do update
    set hit_count = least(public.garden_world_footprints.hit_count + 1, 30);

  -- 보존 기간 7일: 지난 버킷 정리 (pg_cron 없이 RPC 호출 시마다)
  delete from public.garden_world_footprints
  where bucket_at <= now() - interval '7 days';
end;
$function$;

revoke all on function public.world3d_leave_footprint(integer, integer, integer) from public, anon, authenticated;
grant execute on function public.world3d_leave_footprint(integer, integer, integer) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4) 확인용 읽기 (적용 후 SQL Editor 에서 그대로 실행해 확인)
-- ---------------------------------------------------------------------------
-- select table_name from information_schema.tables where table_schema='public' and table_name='garden_world_footprints';
-- select policy_name, cmd, roles, qual from pg_policies where tablename='garden_world_footprints';
-- select has_table_privilege('anon','public.garden_world_footprints','select') as anon_select,
--        has_table_privilege('anon','public.garden_world_footprints','insert') as anon_insert,
--        has_function_privilege('anon','public.world3d_leave_footprint(integer,integer,integer)','execute') as anon_rpc;
