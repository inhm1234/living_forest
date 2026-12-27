/* 모두의 숲 3D 함께 걷기 — 실시간 여행자 · 익명 발자국 · 모습 숨기기 계약 검증 (DB·브라우저 호출 0, 순수 Node)
   실행: npx playwright test tests/world3d-together.spec.js  (CI 스모크 4개와 별도) */
const { test, expect } = require("@playwright/test");
const fs = require("fs");
const path = require("path");
const { pathToFileURL } = require("url");

const ROOT = path.join(__dirname, "..");
const MOD = pathToFileURL(path.join(ROOT, "forest-world-3d.js")).href;
const MIN = 60 * 1000, DAY = 24 * 60 * MIN;

test.describe("world3d together (real-time · footprints · hide)", () => {
  let M, SRC, CSS, SQL;
  test.beforeAll(async () => {
    M = await import(MOD);
    SRC = fs.readFileSync(path.join(ROOT, "forest-world-3d.js"), "utf8");
    CSS = fs.readFileSync(path.join(ROOT, "forest-world-3d.css"), "utf8");
    SQL = fs.readFileSync(path.join(ROOT, "docs", "database", "SQL_WORLD_FOOTPRINTS_V1.sql"), "utf8");
  });

  test("계약 상수: 12명 · 1~2초 송신 · 5초 자동 숨김 · 5m 격자 · 30분 버킷 · 7일 보존 · 12초 기록 간격", () => {
    const C = M.TOGETHER_CONSTANTS;
    expect(C.TOGETHER_MAX_VISITORS).toBe(12);
    expect(C.TOGETHER_SEND_MS).toBeGreaterThanOrEqual(1000);
    expect(C.TOGETHER_SEND_MS).toBeLessThanOrEqual(2000);
    expect(C.TOGETHER_IDLE_MS).toBe(5000);
    expect(C.TOGETHER_STALE_MS).toBeGreaterThan(5000);
    expect(C.FOOT_GRID).toBeGreaterThanOrEqual(4);
    expect(C.FOOT_GRID).toBeLessThanOrEqual(6);
    expect(C.FOOT_BUCKET_MIN).toBe(30);
    expect(C.FOOT_STORE_DAYS).toBe(7);
    expect(C.FOOT_RECORD_MIN_MS).toBeGreaterThanOrEqual(10000);
    expect(C.FOOT_RECORD_MIN_MS).toBeLessThanOrEqual(15000);
    expect(C.HIDE_STORE_KEY).toBe("todayforest_world3d_hide_me");
  });

  test("발자국 격자: 5m 칸으로 내림(음수 포함) · 이동 범위 전체가 -9..9 안", () => {
    expect(M.footprintCellOf(0.1, -0.1)).toEqual({ cx: 0, cz: -1 });
    expect(M.footprintCellOf(4.99, 5.0)).toEqual({ cx: 0, cz: 1 });
    expect(M.footprintCellOf(5.0, 9.99)).toEqual({ cx: 1, cz: 1 });
    expect(M.footprintCellOf(-5.01, -10.2)).toEqual({ cx: -2, cz: -3 });
    for (let x = -22; x <= 26; x += 0.5) for (let z = -21; z <= 24; z += 0.5) {
      const c = M.footprintCellOf(x, z);
      expect(c.cx).toBeGreaterThanOrEqual(-9); expect(c.cx).toBeLessThanOrEqual(9);
      expect(c.cz).toBeGreaterThanOrEqual(-9); expect(c.cz).toBeLessThanOrEqual(9);
    }
  });

  test("「누군가 …」 문구는 버킷 폭(30분) 안에서만 말하고 정확한 분을 지어내지 않는다", () => {
    const now = Date.parse("2026-12-27T15:10:00+09:00");
    const bucket = (minutesAgoStart) => now - minutesAgoStart * MIN;   // 버킷 시작 시각
    expect(M.footprintBucketText(bucket(0), now)).toBe("누군가 30분 안에 이 길을 지났어요");
    expect(M.footprintBucketText(bucket(29), now)).toBe("누군가 30분 안에 이 길을 지났어요");
    expect(M.footprintBucketText(bucket(30), now)).toBe("누군가 1시간 안팎 전에 지났어요");
    expect(M.footprintBucketText(bucket(59), now)).toBe("누군가 1시간 안팎 전에 지났어요");
    expect(M.footprintBucketText(bucket(60), now)).toBe("누군가 약 1시간 전에 지났어요");
    expect(M.footprintBucketText(bucket(119), now)).toBe("누군가 약 2시간 전에 지났어요");
    expect(M.footprintBucketText(bucket(300), now)).toBe("누군가 약 5시간 전에 지났어요");
    /* 같은 KST 날짜의 오래된 버킷 → 오늘 */
    expect(M.footprintBucketText(Date.parse("2026-12-27T00:00:00+09:00"), now)).toBe("누군가 오늘 이 길을 걸었어요");
    /* 어제 버킷 */
    expect(M.footprintBucketText(Date.parse("2026-12-26T15:00:00+09:00"), now)).toBe("누군가 어제 이 길을 걸었어요");
    /* 그제 이전 → 며칠 전 */
    expect(M.footprintBucketText(Date.parse("2026-12-24T15:00:00+09:00"), now)).toBe("누군가 며칠 전 이 길을 걸었어요");
    /* 어떤 경우에도 정확한 "N분 전" 을 지어내지 않음 */
    for (let m = 0; m <= 7 * 24 * 60; m += 17) expect(M.footprintBucketText(now - m * MIN, now)).not.toMatch(/\d+분\s*전/);
  });

  test("실시간 송신 필드: 표시명·색조·섹터·좌표·방향·걷기 + 임시 키뿐 (user_id·이메일·일기·포인트 없음)", () => {
    const m = SRC.match(/function buildTogetherPayload\(walking\) \{[\s\S]*?\n  \}/);
    expect(m).toBeTruthy();
    const keys = [...m[0].matchAll(/(?:^|[,{]\s*)([a-z_]+)\s*:/g)].map((x) => x[1]).sort();
    expect(keys).toEqual(["d", "k", "n", "s", "v", "w", "x", "z"]);
    for (const banned of ["user_id", "userId", "email", "one_line", "detail", "points", "record"]) expect(m[0].includes(banned)).toBe(false);
  });

  test("guestPreview=1 은 쓰기 0 (발자국 RPC 게이트) · 모습 숨기기 기본값=보이기 · 채널은 섹터별 · 전송은 broadcast 만", () => {
    expect(SRC).toMatch(/function canLeaveFootprint\(\) \{[\s\S]*?!guestPreviewMode[\s\S]*?\}/);
    expect(SRC).toMatch(/guestPreviewMode = urlGuest \|\|/);
    expect(SRC).toContain("client.rpc(\"world3d_leave_footprint\"");
    expect(SRC).toMatch(/const togetherCfg = \{ silent: debugPanel,/);
    expect(SRC).toMatch(/try \{ hideMe = window\.localStorage\.getItem\(HIDE_STORE_KEY\) === "1"; \}/);
    expect(SRC).toContain("TOGETHER_CHANNEL_PREFIX + sector");
    expect(SRC).toContain("client.from(\"garden_world_footprints\").select(\"cell_x,cell_z,bucket_at\")");
    /* 발자국 테이블에 대한 직접 INSERT/UPDATE 호출 없음 (쓰기는 RPC 하나) */
    expect(SRC).not.toMatch(/from\("garden_world_footprints"\)\.insert/);
    /* Realtime 은 broadcast 이벤트만 (postgres_changes 0) */
    expect(SRC).not.toContain("postgres_changes");
    expect(SRC).toMatch(/ch\.send\(\{ type: "broadcast", event, payload \}\)/);
  });

  test("발자국 SQL: RLS 최근 7일만 SELECT · 직접 쓰기 권한 회수 · RPC SECURITY DEFINER · 30분 버킷 · hit_count 30 상한 · 7일 정리", () => {
    expect(SQL).toContain("create table if not exists public.garden_world_footprints");
    expect(SQL).toContain("using (bucket_at > now() - interval '7 days')");
    expect(SQL).toContain("revoke all on table public.garden_world_footprints from public, anon, authenticated;");
    expect(SQL).toContain("grant select on table public.garden_world_footprints to anon, authenticated;");
    expect(SQL).toContain("security definer");
    expect(SQL).toContain("grant execute on function public.world3d_leave_footprint(integer, integer, integer) to anon, authenticated;");
    expect(SQL).toContain("interval '30 minutes'");
    expect(SQL).toContain("least(public.garden_world_footprints.hit_count + 1, 30)");
    expect(SQL).toContain("where bucket_at <= now() - interval '7 days'");
    /* 사용자 식별·본문 컬럼 없음 */
    for (const banned of ["user_id", "nickname", "garden_name", "one_line", "detail", "raw_x", "raw_z"]) expect(SQL.includes(banned)).toBe(false);
  });

  test("CSS: 모습 숨기기 토글은 3D 활성에서만 보이고 좁은 폰에서 하단 CTA 위에 배치 · 2D 코어 무수정 확인", () => {
    expect(CSS).toContain(".world-shell.is-world3d .world3d-hide-toggle { display: inline-flex; }");
    expect(CSS).toMatch(/@media \(max-width: 720px\) \{\s*\.world3d-hide-toggle \{[\s\S]*?bottom: calc\(112px \+ env\(safe-area-inset-bottom\)\)/);
    expect(CSS).toContain(".world3d-hide-toggle[data-hidden=\"1\"]");
  });
});
