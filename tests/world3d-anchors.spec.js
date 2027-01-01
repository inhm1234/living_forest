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
      stone_1: [-8, -12], stone_2: [-5.6, 2], stone_3: [-7.8, -3],
      stream_1: [-2.2, 5.5], stream_2: [17.05, -0.42], stream_3: [-3.09, -14.86],
      hill_1: [-2.85, 10.98], hill_2: [14.23, -5.79], hill_3: [12.5, -14.5],
      moon_1: [19.12, 6.36], moon_2: [17.5, -11.5], moon_3: [21.52, 1.58],
    });
  });

  /* 장식 숲(배경 나무) — forest-world-3d.js 의 WALK_ROUTE_RAW 와 같은 산책로 샘플(고정 픽스처) */
  const WALK_ROUTE_RAW = [
    [-10.4, -16.2], [-6.2, -13.6], [-3.4, -12.0], [-1.2, -9.5], [0.1, -6.3], [-0.3, -2.7], [0.2, 0.9], [1.0, 4.5],
    [2.4, 3.6], [4.0, 2.8], [5.4, 2.8], [6.6, 3.4], [7.71, 3.64], [9.42, 2.82], [11.14, 2.22], [12.85, 1.18], [14.57, 0.36],
    [14.6, -1.6], [15.9, -3.4], [17.2, -5.8], [17.0, -8.2], [14.9, -10.4], [14.3, -12.6],
    [15.4, -14.8], [16.4, -15.6], [18.0, -15.4], [19.8, -14.0], [21.0, -11.6], [21.5, -8.6], [21.4, -5.6],
    [20.3, -2.4], [19.3, 0.7], [19.2, 1.9],
  ];
  const TREE_ASPECT = { 1: 200 / 224, 2: 168 / 224, 3: 137 / 224, 4: 233 / 320, 5: 296 / 320, 6: 246 / 320, 7: 335 / 416, 8: 248 / 416, 9: 356 / 416, 10: 336 / 416, 11: 401 / 512, 12: 451 / 512, 13: 320 / 512, 14: 394 / 512 };
  function walkSamples() {
    const raw = W.catmull(WALK_ROUTE_RAW.map((p) => p.slice()), 18);
    const cum = [0];
    for (let i = 1; i < raw.length; i++) cum.push(cum[i - 1] + Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]));
    const total = cum[cum.length - 1], N = 130, out = [];
    let j = 0;
    for (let k = 0; k < N; k++) {
      const d = total * k / (N - 1);
      while (j < cum.length - 2 && cum[j + 1] < d) j += 1;
      const a = Math.min(1, Math.max(0, (d - cum[j]) / Math.max(1e-9, cum[j + 1] - cum[j])));
      const x = raw[j][0] + (raw[j + 1][0] - raw[j][0]) * a, z = raw[j][1] + (raw[j + 1][1] - raw[j][1]) * a;
      out.push({ x, z, y: Math.max(W.getTerrainHeight(x, z), W.WATER_Y + 0.25) });
    }
    return out;
  }

  test("장식 숲(배경): 결정론 · 앵커 3.5m 밖 · 오솔길/개울 여유 · 하트·리본 스프라이트(7~10단계) 미사용", async () => {
    const walk = walkSamples();
    for (const sector of [0, 1, 2, 17, 123]) {
      const a = W.resolveSectorAnchors(sector);
      const protect = W.SLOT_KEYS.map((k) => ({ x: a[k].x, z: a[k].z, y: a[k].h, w: 2.8, h: 3.4 }));
      const r1 = W.resolveDecoForest(sector, { tier: "low", walk, protect, aspect: TREE_ASPECT });
      const r2 = W.resolveDecoForest(sector, { tier: "low", walk, protect, aspect: TREE_ASPECT });
      expect(r2.items).toEqual(r1.items);
      expect(r1.items.length).toBeGreaterThan(80);
      for (const it of r1.items) {
        for (const k of W.SLOT_KEYS) expect(Math.hypot(a[k].x - it.x, a[k].z - it.z)).toBeGreaterThanOrEqual(W.DECO_LIMITS.ANCHOR_MIN - 1e-6);
        expect(W.distRiver(it.x, it.z)).toBeGreaterThanOrEqual(W.DECO_LIMITS.RIVER_MIN - 1e-6);
        expect(W.distPath(it.x, it.z)).toBeGreaterThanOrEqual(W.DECO_LIMITS.PATH_MIN + it.w * W.DECO_LIMITS.PATH_CLEAR - 1e-6);
        expect([7, 8, 9, 10]).not.toContain(it.stage);
      }
      /* 보호 상자(이용자 자리·빈 자리)를 산책로 어느 지점에서 보아도 18% 넘게 가리는 장식 나무 0 */
      let hits = 0;
      for (const p of protect) for (const c of walk) {
        const dA = Math.hypot(p.x - c.x, p.z - c.z);
        if (dA > W.DECO_LIMITS.GUARD_DIST || dA < 0.8) continue;
        for (const it of r1.items) {
          const dD = Math.hypot(it.x - c.x, it.z - c.z);
          if (dD < 0.9 || dD >= dA - 0.6) continue;
          let ang = Math.atan2(p.x - c.x, p.z - c.z) - Math.atan2(it.x - c.x, it.z - c.z);
          ang = Math.atan2(Math.sin(ang), Math.cos(ang));
          const halfA = Math.atan2(p.w * 0.5, dA), halfD = Math.atan2(it.w * 0.5, dD);
          const ox = Math.min(halfA, Math.abs(ang) + halfD) - Math.max(-halfA, Math.abs(ang) - halfD);
          if (ox <= 0) continue;
          const eyeY = c.y + W.DECO_LIMITS.EYE_H, by = W.getTerrainHeight(it.x, it.z);
          const vTopA = Math.atan2(p.y + p.h - eyeY, dA), vBotA = Math.atan2(p.y - eyeY, dA);
          const vTopD = Math.atan2(by + it.h * 0.93 - eyeY, dD), vBotD = Math.atan2(by - eyeY, dD);
          const oy = Math.min(vTopA, vTopD) - Math.max(vBotA, vBotD);
          if (oy <= 0) continue;
          if ((ox / (2 * halfA + W.DECO_LIMITS.GUARD_MARGIN)) * (oy / Math.max(1e-4, vTopA - vBotA)) > W.DECO_LIMITS.GUARD_OVERLAP) hits += 1;
        }
      }
      expect(hits).toBe(0);
    }
  });

  test("어지러움 완화: 길가(lane) 장식 나무는 산책로·오솔길에서 더 멀리 — 뒷배경(vista/cluster/ridge)은 유지", () => {
    const walk = walkSamples();
    const wd = (x, z) => { let b = 1e9; for (const c of walk) { const d = Math.hypot(c.x - x, c.z - z); if (d < b) b = d; } return b; };
    for (const sector of [0, 1, 2, 17, 123]) {
      const a = W.resolveSectorAnchors(sector);
      const protect = W.SLOT_KEYS.map((k) => ({ x: a[k].x, z: a[k].z, y: a[k].h, w: 2.8, h: 3.4 }));
      for (const tier of ["low", "high"]) {
        const r = W.resolveDecoForest(sector, { tier, walk, protect, aspect: TREE_ASPECT });
        let laneMin = 1e9;
        for (const it of r.items) {
          if (it.layer !== "lane") continue;
          const d = wd(it.x, it.z);
          laneMin = Math.min(laneMin, d);
          expect(d).toBeGreaterThanOrEqual(W.DECO_LIMITS.LANE_WALK_MIN + it.w * W.DECO_LIMITS.LANE_CLEAR - 1e-6);
          expect(W.distPath(it.x, it.z)).toBeGreaterThanOrEqual(W.DECO_LIMITS.LANE_PATH_MIN + it.w * W.DECO_LIMITS.PATH_CLEAR - 1e-6);
        }
        /* 실측 최소 이격 ≥ 약 5.7m (수정 전 3.5m — 근거리 나무가 화면을 휙 스치던 거리) */
        expect(laneMin).toBeGreaterThanOrEqual(W.DECO_LIMITS.LANE_WALK_MIN + 0.5);
        /* 뒷배경 보존: lane 을 뺀 레이어는 종전과 비슷하게 유지(섹터마다 배치가 달라 하한만 확인) */
        if (tier === "low") {
          expect(r.layers.vista).toBeGreaterThan(22);
          expect(r.layers.cluster).toBeGreaterThan(34);
          expect(r.layers.ridge).toBeGreaterThanOrEqual(48);
        } else {
          expect(r.layers.vista).toBeGreaterThan(50);
          expect(r.layers.cluster).toBeGreaterThan(70);
          /* 2027-01-01 배경 나무 v2(수채화 4수종, aspect 0.61~0.88) 교체 후 실측 최소 75 (섹터 0) */
          expect(r.layers.ridge).toBeGreaterThanOrEqual(70);
        }
      }
    }
  });
});
