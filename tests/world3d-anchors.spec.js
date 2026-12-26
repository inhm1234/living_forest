/* 모두의 숲 3D 빌보드 — 자리 앵커 결정론 검증 (DB·브라우저 호출 0, 순수 Node)
   실행: npx playwright test tests/world3d-anchors.spec.js  (CI 스모크 4개와 별도) */
const { test, expect } = require("@playwright/test");
const path = require("path");
const { pathToFileURL } = require("url");

const MOD = pathToFileURL(path.join(__dirname, "..", "forest-world-3d-anchors.js")).href;

test.describe("world3d anchors", () => {
  let W;
  test.beforeAll(async () => { W = await import(MOD); });

  test("1000섹터 × 12자리 전수: 제약 만족 · 최소간격 · 실패 0", () => {
    const L = W.ANCHOR_LIMITS;
    let fails = 0, minSpacing = Infinity;
    for (let s = 0; s < 1000; s++) {
      const a = W.resolveSectorAnchors(s);
      const arr = W.SLOT_KEYS.map((k) => a[k]);
      for (const x of arr) {
        if (x.moved < 0) fails++;
        if (x.x < L.X_BAND[0] || x.x > L.X_BAND[1] || x.z < L.Z_BAND[0] || x.z > L.Z_BAND[1]) fails++;
        if (W.distRiver(x.x, x.z) < L.RIVER_MIN - 1e-9) fails++;
        if (W.distPath(x.x, x.z) < L.PATH_MIN - 1e-9) fails++;
        const h = W.getTerrainHeight(x.x, x.z);
        if (h < L.H_BAND[0] - 1e-9 || h > L.H_BAND[1] + 1e-9) fails++;
      }
      for (let i = 0; i < arr.length; i++) for (let j = i + 1; j < arr.length; j++) {
        const d = Math.hypot(arr[i].x - arr[j].x, arr[i].z - arr[j].z);
        minSpacing = Math.min(minSpacing, d);
        if (d < L.MIN_SPACING - 1e-9) fails++;
      }
    }
    expect(fails).toBe(0);
    expect(minSpacing).toBeGreaterThanOrEqual(L.MIN_SPACING - 1e-9);
  });

  test("결정론: 같은 섹터를 두 번 계산 → 완전 일치 · 12키 순서 = 2D LOCAL_SLOTS", () => {
    const a = W.resolveSectorAnchors(0);
    const b = W.resolveSectorAnchors(0);
    expect(W.SLOT_KEYS).toEqual(["stone_1", "stone_2", "stone_3", "stream_1", "stream_2", "stream_3", "hill_1", "hill_2", "hill_3", "moon_1", "moon_2", "moon_3"]);
    for (const k of W.SLOT_KEYS) expect([a[k].x, a[k].z]).toEqual([b[k].x, b[k].z]);
  });

  test("slot_id 파싱: s0_stone_2 / 레거시 stone_2 동일", () => {
    expect(W.parseSlotId("s0_stone_2")).toEqual({ sector: 0, localKey: "stone_2", zone: "stone" });
    expect(W.parseSlotId("stone_2")).toEqual({ sector: 0, localKey: "stone_2", zone: "stone" });
    expect(W.parseSlotId("s12_moon_3").sector).toBe(12);
    expect(W.slotIdFor(3, "hill_1")).toBe("s3_hill_1");
  });

  test("회귀 가드: 섹터 0의 12앵커 좌표 스냅샷", () => {
    const a = W.resolveSectorAnchors(0);
    const snap = Object.fromEntries(W.SLOT_KEYS.map((k) => [k, [a[k].x, a[k].z]]));
    expect(snap).toEqual({
      stone_1: [-8, -12], stone_2: [-6.8, 1.5], stone_3: [-7.8, -3.5],
      stream_1: [-2.2, 5.5], stream_2: [17.05, -0.42], stream_3: [-3.09, -14.86],
      hill_1: [-2.85, 10.98], hill_2: [14.23, -5.79], hill_3: [12.5, -14.5],
      moon_1: [19.12, 6.36], moon_2: [17.5, -11.5], moon_3: [21.52, 1.58],
    });
  });
});
