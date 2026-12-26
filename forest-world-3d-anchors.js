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
  stone_2: [-6.8, 1.5],
  stone_3: [-7.8, -3.5],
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
