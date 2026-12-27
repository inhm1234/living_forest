/* =========================================================
 * 오늘의숲 · 「모두의 숲」 3D 빌보드 — 지형 수식 + 자리 앵커 (순수 수학, THREE 의존 0)
 *
 *  · forest-world-3d.js 와 테스트(tests/world3d-anchors.spec.js)가 함께 씁니다.
 *  · DB의 slot_id(localKey = zone_N)가 유일한 진실이고, 3D의 (x, z)는
 *    resolveSectorAnchors(sector) 로 결정론적으로 파생되는 값입니다(저장하지 않음).
 *  · 좌표계: 섹터 로컬 90×90, 원점 = 섹터 중앙. x 오른쪽(+), z 앞(카메라 쪽, +) / 숲 안쪽(−).
 *    숲 안쪽(-z)으로 걸어 들어가는 깊이 탐색이 기본입니다.
 *  · 지형·강·오솔길은 모든 섹터에서 동일한 해석 함수(수채화 3D 데모의 지형을 그대로 사용).
 * ========================================================= */

export const SECTOR3D = 90;
export const HALF = 45;
export const WATER_Y = -0.5;

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/* 2D forest-world.js hashString(31진 다항 해시)과 같은 방식 */
export function hashString(str) {
  let h = 0;
  for (let i = 0; i < str.length; i += 1) h = (Math.imul(h, 31) + str.charCodeAt(i)) | 0;
  return h >>> 0;
}
export function hash2(x, y) { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); }
export function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi), b = hash2(xi + 1, yi), c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x, y) {
  return vnoise(x, y) * 0.55 + vnoise(x * 2.1 + 5.2, y * 2.1 + 1.3) * 0.3 + vnoise(x * 4.3 + 9.1, y * 4.3 + 7.7) * 0.15;
}

/* ---------------- 1. 지형 (수채화 3D 데모 지형 그대로) ---------------- */

export function riverX(z) { return 8.5 + 4.2 * Math.sin(z * 0.075 + 0.5) + 1.2 * Math.sin(z * 0.19 - 0.3); }
export function riverSlope(z) {
  return 4.2 * 0.075 * Math.cos(z * 0.075 + 0.5) + 1.2 * 0.19 * Math.cos(z * 0.19 - 0.3);
}
export function distRiver(x, z) {
  const s = riverSlope(z);
  return Math.abs(x - riverX(z)) / Math.sqrt(1 + s * s);
}
export function baseHills(x, z) {
  let h = 1.75 * Math.sin(x * 0.052 + 0.8) * Math.cos(z * 0.047 - 0.3)
    + 1.25 * Math.sin((x * 0.75 - z * 0.65) * 0.043 + 1.7)
    + 0.60 * Math.sin(x * 0.14 + 2.0) * Math.sin(z * 0.12 + 0.5)
    + 0.30 * Math.sin(x * 0.31 + 0.3) * Math.cos(z * 0.27 + 1.1)
    + 0.12 * Math.sin(x * 0.71) * Math.sin(z * 0.63);
  h += 3.0 * Math.exp(-(((x + 15) * (x + 15) + (z + 13) * (z + 13))) / 110);
  h += 2.2 * Math.exp(-(((x + 20) * (x + 20) + (z - 12) * (z - 12))) / 95);
  h += 1.6 * Math.exp(-(((x + 6) * (x + 6) + (z - 8) * (z - 8))) / 60);
  const r = Math.hypot(x, z), ang = Math.atan2(z, x);
  h += smooth(31, 46, r) * (5.5 + 2.0 * Math.sin(ang * 5 + 1.2) + 1.1 * Math.sin(ang * 9 - 0.6));
  return h;
}
export function getTerrainHeight(x, z) {
  const d = distRiver(x, z);
  const t = smooth(1.0, 8.2, d);
  const bed = -1.9 + 2.3 * t;
  const w = 1 - smooth(3.0, 15.0, d);
  return baseHills(x, z) * (1 - w) + bed * w;
}

/* 오솔길 (섹터 로컬): 숲 입구(+z) → 돌길 뜰 → 개울가 → 숲 안쪽(-z) */
export const PATH_MAIN_RAW = [[0.5, 28], [0.9, 20], [0.4, 13], [0.9, 8], [1.0, 4.5], [0.3, 1.0], [-0.2, -2.5], [0.3, -5.8], [-1.0, -9.2], [-3.6, -12.2], [-8.2, -15.2], [-14.5, -18], [-22, -20.5]];
export const PATH_BRANCH_RAW = [[1.0, 4.5], [2.8, 3.4], [4.4, 2.3], [5.6, 1.3]];
export function catmull(pts, per) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let j = 0; j < per; j++) {
      const t = j / per, t2 = t * t, t3 = t2 * t;
      out.push([
        0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
        0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
      ]);
    }
  }
  out.push(pts[pts.length - 1].slice());
  return out;
}
export const PATH = catmull(PATH_MAIN_RAW, 14).concat(catmull(PATH_BRANCH_RAW, 10));
export function distPath(x, z) {
  let best = 1e9;
  for (let i = 0; i < PATH.length; i++) {
    const dx = PATH[i][0] - x, dz = PATH[i][1] - z;
    const d = dx * dx + dz * dz;
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}

/* ---------------- 2. 자리 앵커 (2D slot → 3D 숲 속 좌표) ---------------- */

/* 2D LOCAL_SLOTS 와 같은 12키·같은 순서 (forest-world.js:114-127) */
export const SLOT_KEYS = [
  "stone_1", "stone_2", "stone_3",
  "stream_1", "stream_2", "stream_3",
  "hill_1", "hill_2", "hill_3",
  "moon_1", "moon_2", "moon_3",
];
export const SLOT_ZONES = {
  stone_1: "stone", stone_2: "stone", stone_3: "stone",
  stream_1: "stream", stream_2: "stream", stream_3: "stream",
  hill_1: "hill", hill_2: "hill", hill_3: "hill",
  moon_1: "moon", moon_2: "moon", moon_3: "moon",
};

/* 홈 좌표: 2D의 가로 띠를 버리고 깊이(z)와 좌우(x)로 흩어진 유기적 숲 군락.
   구역 의미는 유지 — stone = 서쪽 숲 / stream = 개울 좌·우 둔덕 / hill = 중앙-동 언덕 / moon = 동쪽 능선 숲.
   고정된 '앞줄 명당' 없이 각 구역 안에서 깊이가 섞여 있어 시선을 조금만 돌리면 누구든 앞뒤로 겹칩니다. */
export const SLOT_HOMES = {
  stone_1: [-8.0, -12.0],
  stone_2: [-5.6, 2.0],
  stone_3: [-7.8, -3.0],
  stream_1: [-2.2, 5.5],
  stream_2: [14.5, 0.5],
  stream_3: [-3.2, -13.5],
  hill_1: [-4.8, 10.5],
  hill_2: [13.5, -6.5],
  hill_3: [12.5, -14.5],
  moon_1: [18.0, 6.5],
  moon_2: [17.5, -11.5],
  moon_3: [19.0, 1.5],
};

/* 구역 버튼(돌길 뜰·개울가·햇살 언덕·달빛 숲) → 카메라가 향할 대표 좌표 */
export const ZONE_FOCUS = {
  stone: [-11.5, -5.0],
  stream: [3.5, -2.0],
  hill: [11.0, -4.0],
  moon: [22.0, -4.0],
};

/* 숲 안쪽 깊이 탐색 범위(카메라 타깃 z) — 입구(+z)에서 숲 깊숙이(-z) */
export const WALK_Z_MAX = 24.0;   // 입구 쪽(남쪽, +z) 한계
export const WALK_Z_MIN = -21.0;  // 숲 깊은 안쪽(-z) 한계
export const WALK_X_MIN = -22.0;
export const WALK_X_MAX = 26.0;

export const ANCHOR_LIMITS = {
  X_BAND: [-26.0, 27.5],
  Z_BAND: [-23.0, 20.5],
  RIVER_MIN: 5.9,
  PATH_MIN: 2.4,
  H_BAND: [-0.35, 4.2],
  MIN_SPACING: 4.4,
  N_CAND: 240,
  HOME_RX: 6.5,
  HOME_RZ: 6.5,
};

export function anchorPlaceable(rawX, rawZ, placed) {
  const L = ANCHOR_LIMITS;
  /* 저장·표시와 같은 0.01 단위로 반올림한 뒤 판정(반올림 오차로 여유가 깨지지 않게) */
  const x = Math.round(rawX * 100) / 100, z = Math.round(rawZ * 100) / 100;
  if (x < L.X_BAND[0] || x > L.X_BAND[1] || z < L.Z_BAND[0] || z > L.Z_BAND[1]) return false;
  if (distRiver(x, z) < L.RIVER_MIN) return false;
  if (distPath(x, z) < L.PATH_MIN) return false;
  const h = getTerrainHeight(x, z);
  if (h < L.H_BAND[0] || h > L.H_BAND[1]) return false;
  if (placed) {
    for (let i = 0; i < placed.length; i++) {
      const dx = placed[i].x - x, dz = placed[i].z - z;
      if (dx * dx + dz * dz < L.MIN_SPACING * L.MIN_SPACING) return false;
    }
  }
  return true;
}

/* 결정론 후보: 홈 주변 타원에 mulberry32(seed)로 N점 → 홈과 가까운 순 */
function candidates(sector, slotKey) {
  const L = ANCHOR_LIMITS;
  const home = SLOT_HOMES[slotKey];
  const rnd = mulberry32(hashString(`anc:${sector}:${slotKey}`));
  const pts = [];
  for (let i = 0; i < L.N_CAND; i++) {
    const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd());
    const x = home[0] + Math.cos(a) * r * L.HOME_RX;
    const z = home[1] + Math.sin(a) * r * L.HOME_RZ;
    pts.push([Math.hypot(x - home[0], z - home[1]), i, x, z]);
  }
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  return pts;
}

const anchorCache = new Map();

/* 섹터의 12자리 앵커(결정론). 반환: { key: { key, zone, x, z, h, moved, home:[x,z] } } */
export function resolveSectorAnchors(sector) {
  const sec = Math.max(0, Math.round(Number(sector) || 0));
  const cached = anchorCache.get(sec);
  if (cached) return cached;
  const placed = [];
  const out = {};
  for (const key of SLOT_KEYS) {
    const home = SLOT_HOMES[key];
    let chosen = null;
    if (anchorPlaceable(home[0], home[1], placed)) chosen = [home[0], home[1], 0];
    else {
      const list = candidates(sec, key);
      for (let i = 0; i < list.length; i++) {
        if (anchorPlaceable(list[i][2], list[i][3], placed)) { chosen = [list[i][2], list[i][3], i + 1]; break; }
      }
    }
    if (!chosen) chosen = [home[0], home[1], -1];
    const x = Math.round(chosen[0] * 100) / 100, z = Math.round(chosen[1] * 100) / 100;
    placed.push({ x, z });
    out[key] = { key, zone: SLOT_ZONES[key], x, z, h: getTerrainHeight(x, z), moved: chosen[2], home };
  }
  if (anchorCache.size > 1100) anchorCache.clear();
  anchorCache.set(sec, out);
  return out;
}

/* sector_idx + localKey → 절대 slot_id (2D forest-world.js slotIdFor 와 동일 규칙) */
export function slotIdFor(sector, localKey) { return `s${Math.max(0, Math.round(Number(sector) || 0))}_${localKey}`; }

/* slot_id(| s0_stone_2 | 레거시 stone_2) → { sector, localKey, zone } */
export function parseSlotId(raw) {
  const text = String(raw || "").trim();
  if (!text) return null;
  let m = text.match(/^s(\d{1,7})_(stone|stream|hill|moon)_([123])$/);
  let sector = 0, localKey = "";
  if (m) { sector = Number(m[1]); localKey = `${m[2]}_${m[3]}`; }
  else {
    m = text.match(/^(stone|stream|hill|moon)_([123])$/);
    if (!m) return null;
    localKey = `${m[1]}_${m[2]}`;
  }
  if (!(localKey in SLOT_ZONES)) return null;
  return { sector, localKey, zone: SLOT_ZONES[localKey] };
}

/* 나무 단계(1~14) → 3D 빌보드 높이(단위). 2D 스프라이트 단계 비율을 3D 숲 스케일로 옮긴 값. */
const STAGE_HEIGHT = { 1: 0.72, 2: 1.02, 3: 1.7, 4: 2.4, 5: 3.0, 6: 3.5, 7: 3.9, 8: 4.4, 9: 4.9, 10: 5.4, 11: 5.8, 12: 6.3, 13: 6.8, 14: 7.2 };
export function heightForStage(stage) {
  const n = clamp(Math.round(Number(stage) || 1), 1, 14);
  return STAGE_HEIGHT[n];
}

/* =====================================================================
 * 3. 장식 숲 — 이용자 나무 뒤·옆을 채우는 결정론적 배경 나무 배치 (THREE 의존 0)
 *
 *  · 이용자 나무 12자리(앵커)와 완전히 분리된 "배경"입니다. 저장·DB·관찰 카드와 무관하고,
 *    3D 쪽에서도 realTrees 에 넣지 않으므로 탭해도 관찰 카드가 열리지 않습니다(허위 인상 금지).
 *  · 같은 섹터·같은 tier → 언제 계산해도 같은 숲(시드 = hash("deco:섹터:tier")).
 *  · 배치 규칙(모두 하드 제약):
 *      1) 앵커 12자리 밑동 반경 ANCHOR_MIN(3.5m) 안에는 절대 서지 않음
 *      2) 개울 중심선 RIVER_MIN · 오솔길 PATH_MIN · 산책로 WALK_MIN 이상 떨어짐(밑동 기준)
 *      3) 물에 잠기거나 능선 꼭대기를 넘는 지형(H_MIN 미만) 제외
 *      4) 보호 상자(protect) 가림 검사 — 산책로 어느 지점에서 보아도 이용자 나무 화면 사각형의
 *         18% 이상을 앞에서 가리는 자리에는 서지 않음(빈 자리는 링+이름표 보호 상자)
 *      5) 장식 나무끼리 최소 간격(밑동)은 두되, 잎은 서로 겹칠 수 있게 군락(cluster)으로 묶어 배치
 *  · 레이어: lane(오솔길 양옆) → cluster(군락) → scatter(산개) → ridge(테두리 능선 안개 숲)
 * ===================================================================== */
export const DECO_LIMITS = {
  R_MAX: 42.5, R_RING: 43.2,
  RIVER_MIN: 5.6, PATH_MIN: 2.45, WALK_MIN: 2.2, ANCHOR_MIN: 3.5,
  WALK_CLEAR: 0.52,         // 산책로 카메라 여유 = WALK_MIN + w * WALK_CLEAR (캐노피 반지름 + 2m — 큰 나무가 카메라를 덮지 않게)
  PATH_CLEAR: 0.16,
  /* 어지러움 완화(2026-12-27): 오솔길 바로 곁(lane 레이어) 나무만 더 멀리 — 가까운 나무가 화면을 휙 스치는
     시차(parallax)를 줄입니다. 뒷배경(vista·cluster·scatter·ridge)은 종전 여유(WALK_MIN·PATH_MIN) 그대로.
     유효 이격 = LANE_WALK_MIN + w * LANE_CLEAR (기존 WALK_MIN 2.2 + w*0.52 → 약 +1.7~2.4m 멀어짐) */
  LANE_WALK_MIN: 4.75,
  LANE_CLEAR: 0.42,
  LANE_PATH_MIN: 3.6,       // lane 레이어의 2D 오솔길(PATH) 이격 = LANE_PATH_MIN + w * PATH_CLEAR (기존 2.45)
  VISTA_CLEAR: 0.85,        // 시선 산개( vista ) 최소 거리 = 4.5 + w * VISTA_CLEAR
  H_MIN: -0.35,
  EYE_H: 3.0,               // forest-world-3d.js 의 EYE_H 와 같은 값
  GUARD_DIST: 20,           // 이 거리 안의 산책로 지점에서만 가림 검사
  GUARD_OVERLAP: 0.18,      // 보호 사각형의 이 비율 이상을 가리면 금지(게임의 FADE_OVERLAP 0.20 과 같은 결)
  GUARD_MARGIN: 0.012,      // 방위각 여유(rad)
  SPACING: { low: 1.95, high: 1.75 },     // 장식 나무 밑동 최소 간격
  RIDGE_SPACING: { low: 3.1, high: 2.7 },
};

export const DECO_LAYOUT = {
  /* 장식 나무는 "하트·리본이 그려진 7~10단계" 스프라이트를 쓰지 않습니다 — 그 스프라이트(마음 리본)는
     실제 이용자 나무 전용 표식으로 남겨, 배경 나무가 다른 사람의 나무처럼 보이지 않게 합니다.
     (4·5·6 = 작은 나무 / 11~14 = 큰 나무) */
  low: {
    stages: [4, 5, 6, 11, 12, 13],
    laneStages: [4, 5, 5, 6, 6, 11],
    smallStages: [4, 5, 5, 6, 6],
    leaderStages: [11, 12, 13],
    farStages: [11, 12, 13],
    laneChance: 0.46, laneBoth: 0.24, laneOff: [4.6, 8.8], laneScale: [0.72, 0.96],
    vistaChance: 0.42, vistaRays: 2, vistaDist: [6.5, 43], vistaScale: [0.80, 1.08],
    clusters: 23, clusterSize: [2, 4], clusterRad: [1.5, 4.4], leaderScale: [0.86, 1.06],
    scatter: 24, ridge: 54, ridgeScale: [0.94, 1.20],
    maxCount: 340,
  },
  high: {
    stages: [4, 5, 6, 11, 12, 13, 14],
    laneStages: [4, 5, 6, 6, 11, 12],
    smallStages: [4, 5, 5, 6, 6, 11],
    leaderStages: [11, 12, 13, 14],
    farStages: [11, 12, 13, 14],
    laneChance: 0.66, laneBoth: 0.34, laneOff: [4.6, 9.0], laneScale: [0.74, 1.00],
    vistaChance: 0.74, vistaRays: 3, vistaDist: [6.0, 43], vistaScale: [0.78, 1.15],
    clusters: 42, clusterSize: [2, 5], clusterRad: [1.5, 5.0], leaderScale: [0.88, 1.10],
    scatter: 66, ridge: 112, ridgeScale: [0.95, 1.32],
    maxCount: 660,
  },
};

/* 장식 나무 한 그루가 산책로의 어떤 지점에서 보아도 protect(이용자 나무·빈 자리)의
   화면 사각형을 GUARD_OVERLAP 비율 이상 앞에서 가리면 true. */
export function decoBlocksView(x, z, w, h, protect, walk) {
  const L = DECO_LIMITS;
  const baseY = getTerrainHeight(x, z);
  for (let i = 0; i < protect.length; i++) {
    const p = protect[i];
    for (let k = 0; k < walk.length; k++) {
      const c = walk[k];
      const ax = p.x - c.x, az = p.z - c.z;
      const dA = Math.hypot(ax, az);
      if (dA > L.GUARD_DIST || dA < 0.8) continue;
      const dD = Math.hypot(x - c.x, z - c.z);
      if (dD < 0.9 || dD >= dA - 0.6) continue;            // 대상보다 뒤에 있으면 가리지 않음
      let da = Math.atan2(ax, az) - Math.atan2(x - c.x, z - c.z);
      da = Math.atan2(Math.sin(da), Math.cos(da));
      const halfA = Math.atan2(p.w * 0.5, dA), halfD = Math.atan2(w * 0.5, dD);
      const ox = Math.min(halfA, Math.abs(da) + halfD) - Math.max(-halfA, Math.abs(da) - halfD);
      if (ox <= 0) continue;
      const eyeY = c.y + L.EYE_H;
      const vTopA = Math.atan2(p.y + p.h - eyeY, dA), vBotA = Math.atan2(p.y - eyeY, dA);
      const vTopD = Math.atan2(baseY + h * 0.93 - eyeY, dD), vBotD = Math.atan2(baseY - eyeY, dD);
      const oy = Math.min(vTopA, vTopD) - Math.max(vBotA, vBotD);
      if (oy <= 0) continue;
      const frac = (ox / (2 * halfA + L.GUARD_MARGIN)) * (oy / Math.max(1e-4, vTopA - vBotA));
      if (frac > L.GUARD_OVERLAP) return true;
    }
  }
  return false;
}

/* 섹터 하나의 장식 숲. opts:
     tier: "low" | "high"
     walk: [{x,z,y}]  산책로 균일 샘플(발밑 지형 높이 y 포함) — 카메라가 서는 자리
     protect: [{x,z,y,w,h}]  가리면 안 되는 보호 상자(이용자 나무·빈 자리). 없으면 앵커 12자리 기본 상자
     aspect: {stage: w/h}  단계별 스프라이트 가로/세로 비 (없으면 1) */
export function resolveDecoForest(sector, opts = {}) {
  const sec = Math.max(0, Math.round(Number(sector) || 0));
  const tier = opts.tier === "high" ? "high" : "low";
  const L = DECO_LAYOUT[tier];
  const LIM = DECO_LIMITS;
  const walk = Array.isArray(opts.walk) ? opts.walk : [];
  const aspect = opts.aspect || {};
  const anchors = resolveSectorAnchors(sec);
  const anchorPts = SLOT_KEYS.map((k) => ({ x: anchors[k].x, z: anchors[k].z }));
  const protect = (opts.protect && opts.protect.length) ? opts.protect
    : SLOT_KEYS.map((k) => ({ x: anchors[k].x, z: anchors[k].z, y: anchors[k].h, w: 2.8, h: 4.6 }));
  /* 보호 상자마다 20m 안의 산책로 샘플만 미리 추린다(가드 루프 비용 절감) */
  const packs = protect.map((p) => ({ x: p.x, z: p.z, y: p.y, w: p.w, h: p.h, pts: walk.filter((c) => Math.hypot(p.x - c.x, p.z - c.z) <= LIM.GUARD_DIST) }));
  const R = mulberry32(hashString(`deco:${sec}:${tier}`));
  const SP = LIM.SPACING[tier];
  const placed = [];
  const grid = new Map();
  const CELL = 4;
  const gkey = (ix, iz) => ix * 4096 + iz;
  function nearPlaced(x, z, minD) {
    const ix = Math.floor(x / CELL), iz = Math.floor(z / CELL);
    const m2 = minD * minD;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const arr = grid.get(gkey(ix + a, iz + b));
      if (!arr) continue;
      for (let j = 0; j < arr.length; j++) { const dx = arr[j][0] - x, dz = arr[j][1] - z; if (dx * dx + dz * dz < m2) return true; }
    }
    return false;
  }
  function walkDist(x, z) {
    let best = 1e9;
    for (let i = 0; i < walk.length; i++) { const dx = walk[i].x - x, dz = walk[i].z - z; const d = dx * dx + dz * dz; if (d < best) best = d; }
    return Math.sqrt(best);
  }
  const rejects = { bounds: 0, river: 0, path: 0, walk: 0, height: 0, anchor: 0, spacing: 0, guard: 0 };
  function canPlace(x, z, w, h, sp, lane) {
    if (!(x === x) || !(z === z)) return false;
    /* 기록되는 좌표(0.01 단위)와 같은 값으로 판정 — 반올림 오차로 여유가 깨지지 않게 */
    x = Math.round(x * 100) / 100; z = Math.round(z * 100) / 100;
    if (Math.abs(x) > LIM.R_MAX || Math.abs(z) > LIM.R_MAX) { rejects.bounds++; return false; }
    if (x * x + z * z > LIM.R_RING * LIM.R_RING) { rejects.bounds++; return false; }
    if (distRiver(x, z) < LIM.RIVER_MIN) { rejects.river++; return false; }
    /* lane(길가) 레이어만 오솔길·산책로에서 더 멀리 — 나머지 레이어는 종전 여유 그대로 */
    const pathNeed = (lane ? LIM.LANE_PATH_MIN : LIM.PATH_MIN) + w * LIM.PATH_CLEAR;
    if (distPath(x, z) < pathNeed) { rejects.path++; return false; }
    if (walk.length && walkDist(x, z) < (lane ? LIM.LANE_WALK_MIN + w * LIM.LANE_CLEAR : LIM.WALK_MIN + w * LIM.WALK_CLEAR)) { rejects.walk++; return false; }
    if (getTerrainHeight(x, z) < LIM.H_MIN) { rejects.height++; return false; }
    for (let i = 0; i < anchorPts.length; i++) {
      const dx = anchorPts[i].x - x, dz = anchorPts[i].z - z;
      if (dx * dx + dz * dz < LIM.ANCHOR_MIN * LIM.ANCHOR_MIN) { rejects.anchor++; return false; }
    }
    if (nearPlaced(x, z, sp || SP)) { rejects.spacing++; return false; }
    if (packs.length && walk.length && decoBlocksView(x, z, w, h, packs, walk)) { rejects.guard++; return false; }
    return true;
  }
  function record(x, z, stage, scale, layer, extra) {
    const h = heightForStage(stage) * scale;
    const w = h * (aspect[stage] || 1);
    placed.push([x, z]);
    const key = gkey(Math.floor(x / CELL), Math.floor(z / CELL));
    let arr = grid.get(key); if (!arr) { arr = []; grid.set(key, arr); }
    arr.push([x, z]);
    const it = {
      x: Math.round(x * 100) / 100, z: Math.round(z * 100) / 100, stage, scale: Math.round(scale * 1000) / 1000,
      h: Math.round(h * 100) / 100, w: Math.round(w * 100) / 100, layer,
      phase: Math.round(R() * 628) / 100, sway: Math.round((0.11 + h * 0.028) * 1000) / 1000,
      tint: Math.floor(R() * 8),
      flip: R() < 0.5 ? 1 : 0,
    };
    items.push(it);
    return it;
  }
  function pickStage(pool, bias) {
    /* bias<1 → 큰 나무 쪽, bias>1 → 작은 나무 쪽 */
    const t = Math.pow(R(), bias === undefined ? 1 : bias);
    return pool[Math.min(pool.length - 1, Math.floor(t * pool.length))];
  }
  const items = [];
  const layers = { lane: 0, vista: 0, cluster: 0, scatter: 0, ridge: 0 };

  /* ---- 1) lane: 오솔길 양옆 (산책로를 따라 자연스럽게 이어지는 길가 나무) ---- */
  if (walk.length > 3) {
    for (let k = 1; k < walk.length - 1; k++) {
      const c = walk[k], c0 = walk[k - 1], c1 = walk[k + 1];
      let tx = c1.x - c0.x, tz = c1.z - c0.z; const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
      const sides = R() < L.laneBoth ? [-1, 1] : (R() < 0.5 ? [-1] : [1]);
      for (const side of sides) {
        if (R() > L.laneChance) continue;
        const nx = -tz * side, nz = tx * side;
        let done = false;
        for (let attempt = 0; attempt < 7 && !done; attempt++) {
          const off = L.laneOff[0] + Math.pow(R(), 1.15) * (L.laneOff[1] - L.laneOff[0]);
          const x = c.x + nx * off + (R() - 0.5) * 0.7, z = c.z + nz * off + (R() - 0.5) * 0.7;
          const stage = pickStage(L.laneStages, 0.82);
          const sc = L.laneScale[0] + R() * (L.laneScale[1] - L.laneScale[0]);
          const h = heightForStage(stage) * sc, w = h * (aspect[stage] || 1);
          if (canPlace(x, z, w, h, undefined, true)) { record(x, z, stage, sc, "lane"); layers.lane += 1; done = true; }
        }
      }
    }
  }

  /* ---- 1.5) vista: 산책로에서 바라보는 시선 방향(좌우 ±90°)으로 거리대를 바꿔 채우는 풍경 나무.
     오솔길을 걷다 고개를 돌리면 어느 방향에서든 개울 건너·언덕 위·숲 안쪽에 나무가 겹겹이 이어지게 합니다. ---- */
  if (walk.length > 3) {
    for (let k = 0; k < walk.length; k++) {
      if (R() > L.vistaChance) continue;
      const c = walk[k], c0 = walk[Math.max(0, k - 1)], c1 = walk[Math.min(walk.length - 1, k + 1)];
      const head = Math.atan2(c1.x - c0.x, c1.z - c0.z);      // 진행 방향(yaw)
      const rays = 1 + Math.floor(R() * L.vistaRays);
      for (let j = 0; j < rays && items.length < L.maxCount; j++) {
        const ang = head + (R() * 2 - 1) * 1.57;                  // 좌우 ±90°
        const stage = pickStage(L.stages, 0.9);
        const sc = L.vistaScale[0] + R() * (L.vistaScale[1] - L.vistaScale[0]);
        const h = heightForStage(stage) * sc, w = h * (aspect[stage] || 1);
        const dMin = 4.5 + w * LIM.VISTA_CLEAR;
        if (dMin >= L.vistaDist[1]) continue;
        const dist = dMin + Math.pow(R(), 0.9) * (L.vistaDist[1] - dMin);
        const x = c.x + Math.sin(ang) * dist, z = c.z + Math.cos(ang) * dist;
        if (canPlace(x, z, w, h)) { record(x, z, stage, sc, "vista"); layers.vista += 1; }
      }
    }
  }

  /* ---- 2) cluster: 숲 군락(큰 나무 1 + 작은 나무 여럿이 겹쳐 서는 자연스러운 숲) ---- */
  {
    let made = 0, tries = 0;
    while (made < L.clusters && tries < L.clusters * 30 && items.length < L.maxCount) {
      tries += 1;
      const a = R() * Math.PI * 2, r = Math.sqrt(R()) * 40;
      const cx = Math.cos(a) * r, cz = Math.sin(a) * r;
      if (distRiver(cx, cz) < 6.8 || distPath(cx, cz) < 3.1) continue;
      if (walk.length && walkDist(cx, cz) < 2.8) continue;
      if (getTerrainHeight(cx, cz) < LIM.H_MIN + 0.1) continue;
      let nearAnchor = false;
      for (let i = 0; i < anchorPts.length; i++) { if (Math.hypot(anchorPts[i].x - cx, anchorPts[i].z - cz) < 4.6) { nearAnchor = true; break; } }
      if (nearAnchor) continue;
      const n = L.clusterSize[0] + Math.floor(R() * (L.clusterSize[1] - L.clusterSize[0] + 1));
      let put = 0;
      for (let j = 0; j < n; j++) {
        const aa = R() * Math.PI * 2, rr = j === 0 ? 0 : L.clusterRad[0] + R() * (L.clusterRad[1] - L.clusterRad[0]);
        const x = cx + Math.cos(aa) * rr, z = cz + Math.sin(aa) * rr;
        const stage = j === 0 ? pickStage(L.leaderStages, 0.7) : pickStage(L.smallStages, 1.1);
        const sc = j === 0 ? L.leaderScale[0] + R() * (L.leaderScale[1] - L.leaderScale[0]) : 0.74 + R() * 0.30;
        const h = heightForStage(stage) * sc, w = h * (aspect[stage] || 1);
        if (canPlace(x, z, w, h)) { record(x, z, stage, sc, "cluster"); layers.cluster += 1; put += 1; }
      }
      if (put > 0) made += 1;
    }
  }

  /* ---- 3) scatter: 빈 곳을 채우는 홑나무 ---- */
  {
    let made = 0, tries = 0;
    while (made < L.scatter && tries < L.scatter * 14 && items.length < L.maxCount) {
      tries += 1;
      const a = R() * Math.PI * 2, r = Math.sqrt(R()) * 41.5;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      const stage = pickStage(L.stages, 0.95);
      const sc = 0.80 + R() * 0.32;
      const h = heightForStage(stage) * sc, w = h * (aspect[stage] || 1);
      if (canPlace(x, z, w, h)) { record(x, z, stage, sc, "scatter"); layers.scatter += 1; made += 1; }
    }
  }

  /* ---- 4) ridge: 테두리 안개 숲(능선을 따라 이어지는 먼 나무 선) ---- */
  {
    const RSP = LIM.RIDGE_SPACING[tier];
    let made = 0, tries = 0;
    while (made < L.ridge && tries < L.ridge * 30 && items.length < L.maxCount + L.ridge) {
      tries += 1;
      const a = R() * Math.PI * 2, r = 26.5 + R() * 16.0;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (Math.abs(x) > LIM.R_MAX || Math.abs(z) > LIM.R_MAX) continue;
      if (z > 14 && x > -13 && x < 14) continue;                       // 남쪽 입구 길목은 비워 둠
      const stage = pickStage(L.farStages, 0.9);
      const sc = L.ridgeScale[0] + R() * (L.ridgeScale[1] - L.ridgeScale[0]);
      const h = heightForStage(stage) * sc, w = h * (aspect[stage] || 1);
      if (canPlace(x, z, w, h, RSP)) { record(x, z, stage, sc, "ridge"); layers.ridge += 1; made += 1; }
    }
  }

  return { sector: sec, tier, items, layers, total: items.length, rejects };
}
