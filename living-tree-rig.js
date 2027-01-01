/* ==========================================================================
   오늘의숲 · 살아 움직이는 나무(수종) 2차 — living-tree-rig.js (living-tree-2026-12-28-3)
   - B 방식 4종: 벚나무(cherry_b) · 단풍나무(maple_b) · 전나무(pine_b) · 버드나무(willow_b)
     잎/꽃구름 조각(7~8개)이 각자 가지 밑동(피벗)을 축으로 강체 회전(픽셀 구김 0).
     고요 → 왼쪽→오른쪽 산들바람(조각별 시차 + 수종별 스프링) → 고요 → 약한 산들바람.
     피벗·각도·지연·크롭은 assets/living-tree/{종}/b_rig.json 값 그대로입니다.
   - 수종별 개성(SPECIES_CONFIG 주입 구조):
       cherry_b  : 가벼운 회전(1.2~1.7°) · 0.16s 시차 · 벚꽃잎 24
       maple_b   : 빠른 스프링(ω12.0 ζ0.72) · 작은 덩어리별 위상차(0~0.20s) · 5갈래 단풍잎 18
       pine_b    : 느린 묵직한 스프링(ω7.4 ζ0.92) · 층별 회전(1.15~1.40°) · 포자·반딧불·달빛 눈가루
       willow_b  : 긴 잎 커튼이 아래로 쓸림(음의 회전) · 시차 파도(0~0.17s) · 반딧불·빛방울
   - 하트 빛 호흡(3.5s) · 시간대(아침/낮/노을/달빛) 색감 · 오늘의 대표 기분 은은한 빛.
   - 수종 전환: 메뉴 → 🌳 내 나무 바꾸기 시트(1탭 전환) · localStorage.todayforest_tree_species
     · ?species=cherry|maple|pine|willow|classic 미리보기 · 로그인 계정은 set_my_tree_species RPC로 DB 저장
     (RPC가 없거나 실패해도 조용히 localStorage 유지 · 맛보기(guestPreview=1)에서는 DB 쓰기 0).
   - 기존 정원 기능(기록·반짝이·장식·보상 카드·꾸미기·맛보기)은 건드리지 않습니다.
     classic 모드에서는 캔버스를 만들지도, 수종 자산을 받지도 않습니다.
   ========================================================================== */
(() => {
  "use strict";

  const VERSION = "living-tree-2026-12-28-3";
  const STORAGE_KEY = "todayforest_tree_species";

  /* ── 수종 목록(선택 시트 5종) ─────────────────────────────────────────── */
  const SPECIES = {
    cherry_b: { id: "cherry_b", label: "벚나무", icon: "🌸", note: "봄빛 꽃구름이 살랑이는 나무", thumb: "assets/living-tree/cherry/thumb.webp" },
    maple_b: { id: "maple_b", label: "단풍나무", icon: "🍁", note: "팔랑이는 단풍잎이 흩날리는 나무", thumb: "assets/living-tree/maple/thumb.webp" },
    pine_b: { id: "pine_b", label: "전나무", icon: "🌲", note: "층층 가지가 묵직하게 흔들리는 나무", thumb: "assets/living-tree/pine/thumb.webp" },
    willow_b: { id: "willow_b", label: "버드나무", icon: "🌿", note: "긴 잎 커튼이 사락이며 쓸리는 나무", thumb: "assets/living-tree/willow/thumb.webp" },
    classic: { id: "classic", label: "숲나무", icon: "🌳", note: "처음부터 함께한 기존 마음 나무", thumb: "assets/living-tree/classic/thumb.webp" },
  };
  const SPECIES_ORDER = ["cherry_b", "maple_b", "pine_b", "willow_b", "classic"];

  /* ── 수종별 rig 설정(주입 구조) ────────────────────────────────────────── */
  const SPECIES_CONFIG = {
    cherry_b: {
      dir: "assets/living-tree/cherry/",
      content: [63, 170, 806, 1006], heart: [455.91, 757.87],
      zorder: ["TOP", "UL", "UR", "ML", "MR", "LL", "LR", "C"],
      spring: { omega: 10.0, zeta: 0.85 }, windK: 480,
      particles: { kind: "petal", petals: 24, dust: 22 },
      palette: {
        dustCol: [1.0, 0.955, 0.82], glowCol: [1.0, 0.78, 0.36],
        leaf: [[1.0, 0.90, 0.925], [1.0, 0.795, 0.850], [0.955, 0.63, 0.735], [0.94, 0.52, 0.64]],
        fireflyCol: [1.0, 0.92, 0.60], snowCol: [0.94, 0.96, 1.0],
      },
    },
    maple_b: {
      dir: "assets/living-tree/maple/",
      content: [55, 91, 803, 1073], heart: [449.4, 752.4],
      zorder: ["TOP", "UL", "UR", "ML", "MR", "LL", "LR", "C"],
      spring: { omega: 12.0, zeta: 0.72 }, windK: 520,
      particles: { kind: "maple", leaves: 18, dust: 14 },
      palette: {
        dustCol: [1.0, 0.935, 0.76], glowCol: [1.0, 0.74, 0.32],
        leaf: [[1.0, 0.60, 0.44], [1.0, 0.78, 0.50], [0.96, 0.80, 0.40]],
        leafShade: [[0.93, 0.42, 0.34], [0.98, 0.58, 0.36], [0.88, 0.64, 0.28]],
        fireflyCol: [1.0, 0.90, 0.55], snowCol: [0.92, 0.95, 1.0],
      },
    },
    pine_b: {
      dir: "assets/living-tree/pine/",
      content: [117, 55, 743, 1116], heart: [435.0, 852.8],
      zorder: ["TOP", "UL", "UR", "ML", "MR", "LL", "LR"],
      spring: { omega: 7.4, zeta: 0.92 }, windK: 300,
      particles: { kind: "pine", leaves: 0, dust: 24, fireflies: 9, snow: 30 },
      palette: {
        dustCol: [1.0, 0.92, 0.68], glowCol: [1.0, 0.80, 0.40],
        leaf: [], fireflyCol: [1.0, 0.90, 0.55], snowCol: [0.93, 0.96, 1.0],
      },
    },
    willow_b: {
      dir: "assets/living-tree/willow/",
      content: [45, 104, 814, 1073], heart: [473.1, 788.1],
      zorder: ["TOP", "UL", "UR", "C", "ML", "LL", "MR", "LR"],
      spring: { omega: 8.8, zeta: 0.88 }, windK: 300,
      particles: { kind: "willow", leaves: 0, dust: 10, fireflies: 22 },
      palette: {
        dustCol: [1.0, 0.95, 0.70], glowCol: [1.0, 0.82, 0.42],
        leaf: [], fireflyCol: [1.0, 0.92, 0.60], snowCol: [0.92, 0.96, 1.0],
      },
    },
  };
  const RIG_IDS = Object.keys(SPECIES_CONFIG);

  /* ── 공통 타임라인(9.0s 루프): 고요 → 산들바람 1 → 고요 → 약한 산들바람 2 ── */
  const LOOP = 9.0;
  const G1_T0 = 2.0, G1_P = 3.05, G1_T1 = 4.8;
  const G2_T0 = 6.6, G2_P = 7.42, G2_T1 = 9.0, G2_AMP = 0.55;
  const RDT = 1 / 1000;

  function ss01(x) { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); }
  function windForce(t) {
    let f = 0;
    if (t >= G1_T0 && t < G1_P) f += ss01((t - G1_T0) / (G1_P - G1_T0));
    else if (t >= G1_P && t < G1_T1) f += 1 - ss01((t - G1_P) / (G1_T1 - G1_P));
    if (t >= G2_T0 && t < G2_P) f += G2_AMP * ss01((t - G2_T0) / (G2_P - G2_T0));
    else if (t >= G2_P && t < G2_T1) f += G2_AMP * (1 - ss01((t - G2_P) / (G2_T1 - G2_P)));
    return f;
  }

  /* 수종별 감쇠 스프링 응답(ζ·ω 주입) — 고요 구간은 0에 가깝게, 9.0s에서 정확히 0으로 안착 */
  const RESP_CACHE = {};
  function getEngine(species) {
    let eng = RESP_CACHE[species];
    if (eng) return eng;
    const sp = (SPECIES_CONFIG[species] || SPECIES_CONFIG.cherry_b).spring || { omega: 10, zeta: 0.85 };
    const OMEGA = sp.omega, ZETA = sp.zeta;
    const n = Math.round(LOOP / RDT) + 1;
    const RESP = new Float64Array(n), INTR = new Float64Array(n);
    let th = 0, v = 0;
    for (let i = 0; i < n; i++) {
      const t = i * RDT;
      const a = OMEGA * OMEGA * windForce(t) - 2 * ZETA * OMEGA * v - OMEGA * OMEGA * th;
      v += a * RDT; th += v * RDT;
      RESP[i] = th;
    }
    let mx = 0;
    for (let i = 0; i < n; i++) {
      const t = i * RDT;
      RESP[i] = Math.max(RESP[i], 0) * (1 - ss01((t - 8.70) / 0.30));   // 순수 한 방향 + 9.0s 정확히 0
      if (RESP[i] > mx) mx = RESP[i];
    }
    for (let i = 0; i < n; i++) RESP[i] /= mx;
    for (let i = 1; i < n; i++) INTR[i] = INTR[i - 1] + 0.5 * (RESP[i] + RESP[i - 1]) * RDT;
    eng = { RESP, INTR, INT_TOT: INTR[n - 1] };
    RESP_CACHE[species] = eng;
    return eng;
  }
  function respAt(species, t) {
    if (t <= 0 || t >= LOOP) return 0;
    const RESP = getEngine(species).RESP;
    const idx = t / RDT, i0 = Math.floor(idx), f = idx - i0, i1 = Math.min(i0 + 1, RESP.length - 1);
    return RESP[i0] * (1 - f) + RESP[i1] * f;
  }
  function advAt(species, t) {
    const eng = getEngine(species);
    let it;
    if (t <= 0) it = 0;
    else if (t >= LOOP) it = eng.INT_TOT;
    else {
      const idx = t / RDT, i0 = Math.floor(idx), f = idx - i0, i1 = Math.min(i0 + 1, eng.INTR.length - 1);
      it = eng.INTR[i0] * (1 - f) + eng.INTR[i1] * f;
    }
    const K = (SPECIES_CONFIG[species] || {}).windK || 400;
    return K * (it - (t / LOOP) * eng.INT_TOT);
  }

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function rgb(c, a) { return `rgba(${Math.round(c[0] * 255)},${Math.round(c[1] * 255)},${Math.round(c[2] * 255)},${a})`; }

  /* ── 파티클 시드(수종별 고정) ─────────────────────────────────────────── */
  // 벚꽃잎 24장 (1차와 같은 시드·궤적)
  const CHERRY_PETAL_N = 24, PETAL_MARGIN = 130;
  const CHERRY_PETALS = (function () {
    const rnd = mulberry32(20261228), P = [];
    for (let i = 0; i < CHERRY_PETAL_N; i++) {
      const big = i < 5;
      P.push({
        size: big ? 20 + rnd() * 8 : 10 + rnd() * 10,
        phase: ((i + rnd() * 0.85) / CHERRY_PETAL_N) * LOOP,
        x0: rnd(), vx: 140 + rnd() * 60,
        swayA: 12 + rnd() * 22, swayF: 0.6 + rnd() * 0.8, swayP: rnd() * 6.28,
        rot0: rnd() * 6.28, rotSpd: (rnd() - 0.5) * 1.6,
        flipF: 1.0 + rnd() * 1.6, flipP: rnd() * 6.28,
        alpha: 0.55 + rnd() * 0.32, colorMix: rnd(),
      });
    }
    return P;
  })();
  // 단풍잎 18장 (5갈래, 코랄/살구/골드)
  const MAPLE_LEAF_N = 18;
  const MAPLE_LEAVES = (function () {
    const rnd = mulberry32(71228), P = [];
    for (let i = 0; i < MAPLE_LEAF_N; i++) {
      const big = i < 4;
      P.push({
        size: big ? 22 + rnd() * 8 : 12 + rnd() * 10,
        phase: ((i + rnd() * 0.85) / MAPLE_LEAF_N) * LOOP,
        x0: rnd(), vx: 120 + rnd() * 70,
        swayA: 14 + rnd() * 24, swayF: 0.7 + rnd() * 0.9, swayP: rnd() * 6.28,
        rot0: rnd() * 6.28, rotSpd: (rnd() - 0.5) * 2.0,
        flipF: 1.1 + rnd() * 1.8, flipP: rnd() * 6.28,
        alpha: 0.62 + rnd() * 0.30, colorIdx: i % 3,
      });
    }
    return P;
  })();
  // 먼지·포자 (수종별 개수·속도)
  function makeDust(seed, count, speed) {
    const rnd = mulberry32(seed), D = [];
    for (let i = 0; i < count; i++) {
      const bokeh = i >= Math.ceil(count * 0.65);
      D.push({
        x: 0.40 + rnd() * 0.60, y: 0.03 + rnd() * 0.62,
        r: bokeh ? 5 + rnd() * 7 : 1.2 + rnd() * 2.6,
        vx: (-4 - rnd() * 8) * speed, vy: (-3 - rnd() * 7) * speed,
        swA: 8 + rnd() * 18, swF: 0.25 + rnd() * 0.5, swP: rnd() * 6.28,
        a: bokeh ? 0.05 + rnd() * 0.05 : 0.22 + rnd() * 0.34,
        twF: 0.5 + rnd() * 1.1, twP: rnd() * 6.28, bokeh,
      });
    }
    return D;
  }
  const DUST_SETS = {
    cherry_b: makeDust(424242, 22, 1.0),
    maple_b: makeDust(424243, 14, 0.8),
    pine_b: makeDust(424244, 24, 0.62),
    willow_b: makeDust(424245, 10, 0.55),
  };
  // 반딧불·빛방울 (전나무 9 · 버드나무 22) — 느린 리사주 궤적
  function makeFireflies(seed, count) {
    const rnd = mulberry32(seed), F = [];
    for (let i = 0; i < count; i++) {
      F.push({
        cx: 0.10 + rnd() * 0.80, cy: 0.10 + rnd() * 0.56,
        ax: 24 + rnd() * 60, ay: 16 + rnd() * 46,
        wx: 0.20 + rnd() * 0.35, wy: 0.16 + rnd() * 0.30,
        px: rnd() * 6.28, py: rnd() * 6.28,
        r: 3.6 + rnd() * 7.5,
        twF: 0.5 + rnd() * 0.9, twP: rnd() * 6.28,
        a: 0.32 + rnd() * 0.42,
      });
    }
    return F;
  }
  const FIREFLIES = {
    pine_b: makeFireflies(515151, 9),
    willow_b: makeFireflies(525252, 22),
  };
  // 달빛 눈가루 (전나무 30, 밤에만)
  const SNOW_PINE = (function () {
    const rnd = mulberry32(535353), S = [];
    for (let i = 0; i < 30; i++) {
      S.push({
        x: 0.06 + rnd() * 0.88, y: rnd(),
        r: 1.3 + rnd() * 2.3,
        vy: 16 + rnd() * 26, swA: 8 + rnd() * 16, swF: 0.35 + rnd() * 0.5, swP: rnd() * 6.28,
        twF: 0.7 + rnd() * 1.2, twP: rnd() * 6.28, a: 0.45 + rnd() * 0.45,
      });
    }
    return S;
  })();

  /* ── 배치 좌표: 디자인(1080×1350) → 정원 세계(tree-sway-body 360×360) ────
     기존 성장 아틀라스 나무 콘텐츠 자리(가로 26~340 · 세로 18~348, 밑동 y=348)에
     수종별 콘텐츠(텍셀 content bbox)를 높이 330px로 맞춰 밑동을 고정합니다. */
  const TEX_W = 864, TEX_H = 1152;
  const DES_RECT = { x: 56, y: 60, w: 968, h: 1290 };
  const KX = DES_RECT.w / TEX_W, KY = DES_RECT.h / TEX_H;
  const CONTENT_H_CSS = 330;
  const CX0 = -130, CY0 = -95, CX1 = 1210, CY1 = 1472;   // 파티클 여백 포함 디자인 도메인
  const SWAY_BASE = { x: 180, y: 348 };

  const LAYOUT_CACHE = {};
  function getLayout(species) {
    const key = species + "|" + (SPECIES_CONFIG[species].content || []).join(",") + "|" + (SPECIES_CONFIG[species].heart || []).join(",");
    if (LAYOUT_CACHE[key]) return LAYOUT_CACHE[key];
    const cfg = SPECIES_CONFIG[species];
    const c = cfg.content, h = cfg.heart;
    const F = CONTENT_H_CSS / ((c[3] - c[1]) * KY);
    const baseDes = { x: DES_RECT.x + ((c[0] + c[2]) / 2) * KX, y: DES_RECT.y + c[3] * KY };
    const heartDes = { x: DES_RECT.x + h[0] * KX, y: DES_RECT.y + h[1] * KY };
    const canvasW = (CX1 - CX0) * F, canvasH = (CY1 - CY0) * F;
    const OX = -CX0 * F, OY = -CY0 * F;
    const lay = {
      F, OX, OY, baseDes, heartDes, canvasW, canvasH,
      left: SWAY_BASE.x - (OX + baseDes.x * F),
      top: SWAY_BASE.y - (OY + baseDes.y * F),
    };
    LAYOUT_CACHE[key] = lay;
    return lay;
  }

  /* ── 성장 단계(앱의 1~14단계와 같은 구간) ─────────────────────────────── */
  const STAGE_RULES = [
    [0, 1], [2, 3], [4, 6], [7, 10], [11, 15], [16, 21], [22, 30],
    [31, 45], [46, 60], [61, 90], [91, 120], [121, 180], [181, 240], [241, Infinity],
  ];
  function stageForCount(count) {
    const c = Math.max(0, Math.floor(Number(count) || 0));
    for (let i = STAGE_RULES.length - 1; i >= 0; i--) {
      if (c >= STAGE_RULES[i][0]) return i + 1;
    }
    return 1;
  }
  const STAGE_SCALE = [0.46, 0.52, 0.58, 0.64, 0.70, 0.78, 0.88, 0.94, 0.97, 1.0, 1.0, 1.0, 1.0, 1.0];
  function scaleForStage(s) { return STAGE_SCALE[Math.max(1, Math.min(14, s)) - 1]; }
  function bloomForStage(s) { return Math.max(0.35, Math.min(1, 0.35 + (s - 1) * 0.08)); }  // 꽃잎·먼지 양
  function heartForStage(s) { return s <= 2 ? 0 : Math.max(0, Math.min(1, (s - 2) / 6)); }   // 하트 빛

  /* ── 오늘의 기분(18종) → 은은한 빛 색 ─────────────────────────────────── */
  const MOOD_LIGHT = {
    happy: [255, 214, 150], excited: [255, 170, 190], proud: [255, 226, 150], grateful: [255, 196, 170],
    comfortable: [208, 236, 170], calm: [186, 226, 206], good: [226, 238, 190], complex: [196, 196, 236],
    tired: [176, 196, 214], sad: [160, 186, 224], upset: [170, 200, 226], anxious: [190, 184, 220],
    neutral: [214, 220, 210], lonely: [164, 180, 222], frustrated: [204, 196, 196], angry: [246, 160, 140],
    regretful: [226, 186, 150], disappointed: [190, 200, 220],
  };

  /* ── 상태 ─────────────────────────────────────────────────────────────── */
  const state = {
    species: "classic",
    loadingSpecies: "", loadFailed: false,
    cache: null,                 // { key, rig, imgs } — 현재 수종 자산만 유지(메모리 절약)
    rig: null, rigById: null, imgs: {}, scaled: null, layout: null,
    canvas: null, ctx: null, px: 1,
    stage: 1, growth: 0,
    mood: "", moodLight: null,
    visible: true, raf: 0, running: false,
    t0: 0, freezeT: null,
    petalSprite: null, mapleSprites: null, dustSprites: {}, fireflySprites: {}, snowSprite: null,
    reduced: false, lastMoodPoll: 0, resizing: false,
    sheetOpen: false, lastFocus: null, thumbsLoaded: false,
    dbSyncedFromProfile: false,
  };

  const $ = (id) => document.getElementById(id);
  function stageEl() { return $("gardenStage"); }
  function toast(msg) {
    try {
      if (typeof window.__todayForestShowToast === "function") { window.__todayForestShowToast(msg, 3600); return true; }
    } catch (e) { /* noop */ }
    return false;
  }
  function normalizeSpecies(raw) {
    const v = String(raw || "").trim().toLowerCase();
    if (v === "cherry" || v === "cherry_b" || v === "cherryb") return "cherry_b";
    if (v === "maple" || v === "maple_b" || v === "mapleb") return "maple_b";
    if (v === "pine" || v === "pine_b" || v === "pineb" || v === "fir" || v === "fir_b") return "pine_b";
    if (v === "willow" || v === "willow_b" || v === "willowb") return "willow_b";
    if (v === "classic" || v === "default") return "classic";
    return "";
  }
  function isGuestPreview() {
    try {
      if (new URL(window.location.href).searchParams.get("guestPreview") === "1") return true;
    } catch (e) { /* noop */ }
    return document.body.classList.contains("is-guest-preview");
  }
  function urlSpeciesParam() {
    try {
      const v = new URL(window.location.href).searchParams.get("species");
      return v ? normalizeSpecies(v) : "";
    } catch (e) { return ""; }
  }
  function readSavedSpecies() {
    try {
      const v = localStorage.getItem(STORAGE_KEY);
      const n = normalizeSpecies(v);
      if (n) return n;
    } catch (e) { /* 저장소 막힘 → 기본 */ }
    return "";
  }
  function saveSpecies(id) {
    try { localStorage.setItem(STORAGE_KEY, id); } catch (e) { /* noop */ }
  }
  function removeSpeciesParam() {
    try {
      const url = new URL(window.location.href);
      if (!url.searchParams.has("species")) return;
      url.searchParams.delete("species");
      window.history.replaceState(null, "", url.pathname + (url.search ? url.search : "") + (url.hash || ""));
    } catch (e) { /* noop */ }
  }

  /* ── DB 저장(로그인 계정만 · 실패해도 조용히 localStorage 유지) ─────────── */
  let rpcWarned = false;
  function getSupabaseClient() {
    if (window.__todayForestSupabase) return window.__todayForestSupabase;
    return null;
  }
  function signedInUserId() {
    try {
      const snap = window.__todayForestGetGardenSnapshot?.();
      return snap && snap.userId ? String(snap.userId) : "";
    } catch (e) { return ""; }
  }
  function syncSpeciesToDb(speciesId) {
    if (isGuestPreview()) return;                       // 맛보기: DB 쓰기 0
    if (!signedInUserId()) return;                      // 비로그인: 쓰기 없음
    const client = getSupabaseClient();
    if (!client || typeof client.rpc !== "function") return;
    try {
      Promise.resolve(client.rpc("set_my_tree_species", { p_species: speciesId }))
        .then((res) => {
          if (res && res.error && !rpcWarned) {
            rpcWarned = true;
            console.warn("[living-tree] 수종 DB 저장을 건너뜁니다(이 기기에만 유지):", res.error.message || res.error);
          }
        })
        .catch((err) => {
          if (!rpcWarned) {
            rpcWarned = true;
            console.warn("[living-tree] 수종 DB 저장을 건너뜁니다(이 기기에만 유지):", err && err.message ? err.message : err);
          }
        });
    } catch (e) { /* 조용히 무시 */ }
  }
  function receiveDbSpecies(raw) {
    if (state.dbSyncedFromProfile) return;
    const db = normalizeSpecies(raw);
    if (!db) return;
    state.dbSyncedFromProfile = true;
    if (isGuestPreview()) return;
    const fromUrl = urlSpeciesParam();
    const saved = readSavedSpecies();
    if (fromUrl) return;                                // 주소 미리보기가 우선
    if (!saved) {
      // 이 기기에 저장값이 없으면(새 기기·첫 방문) DB의 내 수종으로 맞춥니다.
      if (db !== state.species) applySpecies(db, { persist: true, syncDb: false });
      else saveSpecies(db);
    } else if (saved !== db) {
      // 이 기기 선택을 DB에 다시 반영(지난번 RPC 실패 시 다음 방문에 재시도)
      syncSpeciesToDb(saved);
    }
  }

  /* ── 성장 단계 · 기분 읽기(앱 내부 변수 접근 없이 DOM/공개 스냅샷만) ───── */
  function readGrowthCount() {
    const im = $("treeImage");
    const ds = im && im.dataset ? im.dataset.treeGrowthCount : "";
    if (ds !== undefined && ds !== "" && Number.isFinite(Number(ds))) return Math.max(0, Math.floor(Number(ds)));
    const dc = $("dayCount")?.textContent || "";
    const m = dc.match(/마음\s*(\d+)\s*일째/);
    return m ? Number(m[1]) : 0;
  }
  function refreshGrowth() {
    const c = readGrowthCount();
    if (c !== state.growth) {
      state.growth = c;
      state.stage = stageForCount(c);
      syncHeartFruitLayerScale();
    }
  }
  function refreshMood(force) {
    const now = Date.now();
    if (!force && now - state.lastMoodPoll < 2500) return;
    state.lastMoodPoll = now;
    let key = "";
    try {
      const snap = window.__todayForestGetGardenSnapshot?.();
      key = snap && snap.topMoods && snap.topMoods[0] ? String(snap.topMoods[0].key || "") : "";
    } catch (e) { key = ""; }
    if (key !== state.mood) {
      state.mood = key;
      state.moodLight = MOOD_LIGHT[key] || null;
    }
  }

  /* ── 자산 로딩(선택한 수종 1종만) ──────────────────────────────────────── */
  function loadImage(url) {
    return new Promise((resolve, reject) => {
      const im = new Image();
      im.decoding = "async";
      im.onload = () => resolve(im);
      im.onerror = () => reject(new Error("living-tree image failed: " + url));
      im.src = url;
    });
  }
  function loadAssets(species) {
    if (state.cache && state.cache.key === species) return Promise.resolve(state.cache);
    state.loadingSpecies = species;
    state.loadFailed = false;
    const cfg = SPECIES_CONFIG[species];
    const base = new URL(cfg.dir, document.baseURI).href;
    return (async () => {
      const rigRes = await fetch(new URL("b_rig.json", base).href, { cache: "force-cache" });
      if (!rigRes.ok) throw new Error("living-tree rig HTTP " + rigRes.status);
      const rig = await rigRes.json();
      if (!rig || !Array.isArray(rig.pieces) || rig.pieces.length < 6 || rig.pieces.length > 8) {
        throw new Error("living-tree rig invalid");
      }
      // rig에 들어 있는 수종 메타(content·heart·zorder)를 설정에 반영
      if (Array.isArray(rig.content) && rig.content.length === 4) cfg.content = rig.content.slice(0, 4);
      if (Array.isArray(rig.heart) && rig.heart.length === 2) cfg.heart = rig.heart.slice(0, 2);
      if (Array.isArray(rig.zorder) && rig.zorder.length) cfg.zorder = rig.zorder.slice();
      const imgs = {};
      const jobs = [
        loadImage(base + "b_fixed.webp").then((im) => { imgs.fixed = im; }),
        loadImage(base + "b_wood_top.webp").then((im) => { imgs.woodTop = im; }),
      ];
      for (const p of rig.pieces) {
        jobs.push(loadImage(base + "b_piece_" + p.id + ".webp").then((im) => { imgs["piece_" + p.id] = im; }));
      }
      await Promise.all(jobs);
      // 텍스처 → 디자인 좌표 변환값과 피벗·크롭을 미리 계산
      rig.pieces.forEach((p) => {
        p.dx = DES_RECT.x + p.crop[0] * KX;
        p.dy = DES_RECT.y + p.crop[1] * KY;
        p.dw = p.crop[2] * KX;
        p.dh = p.crop[3] * KY;
        p.px = DES_RECT.x + p.pivot[0] * KX;
        p.py = DES_RECT.y + p.pivot[1] * KY;
      });
      const rigById = {};
      rig.pieces.forEach((p) => { rigById[p.id] = p; });
      const cache = { key: species, rig, rigById, imgs };
      state.cache = cache;
      buildSprites(species);
      return cache;
    })();
  }

  /* ── 파티클 스프라이트(한 번만 그려 두고 매 프레임 빠른 합성) ───────────── */
  function drawPetalShape(c, r, pal) {
    c.beginPath();
    c.moveTo(0, r * 1.04);
    c.bezierCurveTo(-r * 0.46, r * 0.86, -r * 0.86, r * 0.32, -r * 0.82, -r * 0.26);
    c.bezierCurveTo(-r * 0.78, -r * 0.78, -r * 0.34, -r * 1.00, -r * 0.13, -r * 0.76);
    c.quadraticCurveTo(-r * 0.05, -r * 0.62, 0, -r * 0.52);
    c.quadraticCurveTo(r * 0.05, -r * 0.62, r * 0.13, -r * 0.76);
    c.bezierCurveTo(r * 0.34, -r * 1.00, r * 0.78, -r * 0.78, r * 0.82, -r * 0.26);
    c.bezierCurveTo(r * 0.86, r * 0.32, r * 0.46, r * 0.86, 0, r * 1.04);
    c.closePath();
    const c0 = pal.leaf[0], c1 = pal.leaf[1], c2 = pal.leaf[2];
    const mid = [c0[0] * 0.45 + c1[0] * 0.55, c0[1] * 0.45 + c1[1] * 0.55, c0[2] * 0.45 + c1[2] * 0.55];
    const g = c.createLinearGradient(0, -r, 0, r);
    g.addColorStop(0, rgb(c0, 0.94));
    g.addColorStop(0.45, rgb(mid, 0.93));
    g.addColorStop(1, rgb(c2, 0.90));
    c.fillStyle = g;
    c.fill();
    const hg = c.createRadialGradient(-r * 0.12, -r * 0.42, 0, -r * 0.12, -r * 0.42, r * 0.62);
    hg.addColorStop(0, rgb([1, 1, 1], 0.30));
    hg.addColorStop(1, rgb([1, 1, 1], 0));
    c.fillStyle = hg; c.fill();
    c.lineWidth = Math.max(0.8, r * 0.05);
    c.strokeStyle = rgb(pal.leaf[3], 0.26);
    c.stroke();
    c.beginPath();
    c.moveTo(0, r * 0.86);
    c.quadraticCurveTo(r * 0.07, r * 0.1, 0, -r * 0.44);
    c.lineWidth = Math.max(0.7, r * 0.045);
    c.strokeStyle = rgb(pal.leaf[3], 0.22);
    c.stroke();
  }
  const PETAL_SPRITE_R = 40;

  // 5갈래 단풍잎 스프라이트
  function drawMapleLeafShape(c, r, fillTop, fillBot) {
    const lobes = 5, pts = [];
    const P = (deg, rad) => [Math.cos((deg - 90) * Math.PI / 180) * rad, Math.sin((deg - 90) * Math.PI / 180) * rad];
    for (let k = 0; k < lobes; k++) {
      const a = k * 72;
      pts.push(P(a - 36, r * 0.34));    // 골(notch)
      pts.push(P(a - 23, r * 0.66));    // 작은 톱니
      pts.push(P(a - 11, r * 0.58));    // 골
      pts.push(P(a, r * 1.00));         // 잎 끝
      pts.push(P(a + 11, r * 0.58));
      pts.push(P(a + 23, r * 0.66));
    }
    c.beginPath();
    c.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
    c.closePath();
    const g = c.createLinearGradient(0, -r, 0, r);
    g.addColorStop(0, rgb(fillTop, 0.96));
    g.addColorStop(0.55, rgb(fillTop, 0.94));
    g.addColorStop(1, rgb(fillBot, 0.92));
    c.fillStyle = g;
    c.fill();
    // 잎맥
    c.strokeStyle = rgb(fillBot, 0.40);
    c.lineWidth = Math.max(0.8, r * 0.045);
    for (let k = 0; k < lobes; k++) {
      const tip = P(k * 72, r * 0.86);
      c.beginPath(); c.moveTo(0, r * 0.10); c.lineTo(tip[0], tip[1]); c.stroke();
    }
    // 잎자루
    c.beginPath();
    c.moveTo(0, r * 0.10);
    c.quadraticCurveTo(r * 0.07, r * 0.62, r * 0.02, r * 1.06);
    c.lineWidth = Math.max(1.0, r * 0.075);
    c.strokeStyle = rgb(fillBot, 0.78);
    c.stroke();
  }
  const MAPLE_SPRITE_R = 36;

  function buildSprites(species) {
    const cfg = SPECIES_CONFIG[species], pal = cfg.palette;
    const mkDust = (col, stops, size) => {
      const cv = document.createElement("canvas"); cv.width = size; cv.height = size;
      const c = cv.getContext("2d");
      const h = size / 2;
      const g = c.createRadialGradient(h, h, 0, h, h, h);
      g.addColorStop(0, rgb(col, 1));
      g.addColorStop(0.45, rgb(col, stops));
      g.addColorStop(1, rgb(col, 0));
      c.fillStyle = g;
      c.fillRect(0, 0, size, size);
      return cv;
    };
    if (cfg.particles.kind === "petal") {
      if (!state.petalSprite) {
        const S = 192, cv = document.createElement("canvas");
        cv.width = S; cv.height = S;
        const c = cv.getContext("2d");
        c.translate(S / 2, S / 2);
        c.shadowColor = rgb(pal.leaf[1], 0.5);
        c.shadowBlur = PETAL_SPRITE_R * 0.55;
        drawPetalShape(c, PETAL_SPRITE_R, pal);
        state.petalSprite = cv;
      }
    }
    if (cfg.particles.kind === "maple" && !state.mapleSprites) {
      state.mapleSprites = pal.leaf.map((top, i) => {
        const S = 192, cv = document.createElement("canvas");
        cv.width = S; cv.height = S;
        const c = cv.getContext("2d");
        c.translate(S / 2, S / 2 + 4);
        c.shadowColor = rgb(pal.leafShade[i], 0.45);
        c.shadowBlur = MAPLE_SPRITE_R * 0.42;
        drawMapleLeafShape(c, MAPLE_SPRITE_R, top, pal.leafShade[i]);
        return cv;
      });
    }
    if (!state.dustSprites[species]) {
      state.dustSprites[species] = { dust: mkDust(pal.dustCol, 0.45, 64), bokeh: mkDust(pal.dustCol, 0.80, 64) };
    }
    if (cfg.particles.fireflies && !state.fireflySprites[species]) {
      state.fireflySprites[species] = mkDust(pal.fireflyCol, 0.55, 64);
    }
    if (cfg.particles.snow && !state.snowSprite) {
      const cv = document.createElement("canvas"); cv.width = 48; cv.height = 48;
      const c = cv.getContext("2d");
      const g = c.createRadialGradient(24, 24, 0, 24, 24, 24);
      g.addColorStop(0, rgb(pal.snowCol, 1));
      g.addColorStop(0.35, rgb(pal.snowCol, 0.85));
      g.addColorStop(1, rgb(pal.snowCol, 0));
      c.fillStyle = g; c.fillRect(0, 0, 48, 48);
      state.snowSprite = cv;
    }
  }

  /* ── 사전 축소 이미지(화면 배율에 맞춰 한 번만 고품질 리샘플) ───────────── */
  function buildScaled() {
    const cache = state.cache;
    if (!cache || cache.key !== state.species) return;
    const imgs = cache.imgs, rig = cache.rig, lay = state.layout;
    if (!lay || !imgs.fixed || !imgs.woodTop) return;
    const unit = lay.F * state.px;   // design px → device px
    const make = (img, sw, sh, dw, dh) => {
      const cv = document.createElement("canvas");
      cv.width = Math.max(1, Math.round(dw * unit));
      cv.height = Math.max(1, Math.round(dh * unit));
      const c = cv.getContext("2d");
      c.imageSmoothingEnabled = true; c.imageSmoothingQuality = "high";
      c.drawImage(img, 0, 0, sw, sh, 0, 0, cv.width, cv.height);
      return cv;
    };
    const S = {
      fixed: make(imgs.fixed, TEX_W, TEX_H, DES_RECT.w, DES_RECT.h),
      woodTop: make(imgs.woodTop, TEX_W, TEX_H, DES_RECT.w, DES_RECT.h),
      pieces: {},
    };
    for (const p of rig.pieces) {
      S.pieces[p.id] = make(imgs["piece_" + p.id], p.crop[2], p.crop[3], p.dw, p.dh);
    }
    state.scaled = S;
  }

  /* ── 캔버스 준비/배율 ─────────────────────────────────────────────────── */
  function ensureCanvas(species) {
    const lay = getLayout(species);
    state.layout = lay;
    let cv = state.canvas;
    if (!cv) {
      const host = $("treeSwayBody") || $("treeWrap");
      if (!host) return null;
      cv = document.createElement("canvas");
      cv.id = "livingTreeCanvas";
      cv.className = "living-tree-canvas";
      cv.setAttribute("aria-hidden", "true");
      const img = $("treeImage");
      if (img && img.parentNode === host) host.insertBefore(cv, img);
      else host.appendChild(cv);
      state.canvas = cv;
      state.ctx = cv.getContext("2d");
    }
    cv.style.width = lay.canvasW.toFixed(2) + "px";
    cv.style.height = lay.canvasH.toFixed(2) + "px";
    cv.style.left = lay.left.toFixed(2) + "px";
    cv.style.top = lay.top.toFixed(2) + "px";
    resizeCanvas(true);
    return cv;
  }
  function currentWorldScale() {
    const world = $("gardenWorld");
    if (!world) return 1;
    const w = world.getBoundingClientRect().width;
    return w > 0 ? w / 390 : 1;
  }
  function resizeCanvas(force) {
    const cv = state.canvas, lay = state.layout;
    if (!cv || !lay) return;
    const worldScale = currentWorldScale();
    const dpr = Math.min(2.4, Math.max(1, (window.devicePixelRatio || 1) * Math.max(0.5, worldScale)));
    const w = Math.max(1, Math.round(lay.canvasW * dpr));
    const h = Math.max(1, Math.round(lay.canvasH * dpr));
    if (!force && cv.width === w && cv.height === h) return;
    cv.width = w; cv.height = h;
    state.px = cv.width / lay.canvasW;
    state.scaled = null;
    if (state.cache && state.cache.key === state.species && state.rig) buildScaled();
    if (isRigSpecies(state.species) && state.scaled) renderAt(state.freezeT != null ? state.freezeT : currentT());
  }
  function isRigSpecies(id) { return !!SPECIES_CONFIG[id]; }

  /* ── 그리기: 디자인 좌표(1080×1350) ──────────────────────────────────── */
  function drawTree(c, t) {
    const S = state.scaled, rig = state.rigById, cfg = SPECIES_CONFIG[state.species];
    if (!S || !rig) return;
    c.imageSmoothingEnabled = true;
    c.imageSmoothingQuality = "high";
    c.drawImage(S.fixed, DES_RECT.x, DES_RECT.y, DES_RECT.w, DES_RECT.h);
    const order = (cfg && cfg.zorder) || ["TOP", "UL", "UR", "ML", "MR", "LL", "LR", "C"];
    for (let i = 0; i < order.length; i++) {
      const p = rig[order[i]];
      if (!p) continue;
      const th = (p.deg * Math.PI / 180) * respAt(state.species, t - p.delay);
      const im = S.pieces[p.id];
      if (!im) continue;
      if (Math.abs(th) < 1e-6) { c.drawImage(im, p.dx, p.dy, p.dw, p.dh); continue; }
      c.save();
      c.translate(p.px, p.py); c.rotate(th); c.translate(-p.px, -p.py);
      c.drawImage(im, p.dx, p.dy, p.dw, p.dh);
      c.restore();
    }
    c.drawImage(S.woodTop, DES_RECT.x, DES_RECT.y, DES_RECT.w, DES_RECT.h);
  }

  function drawMoodWash(c, t) {
    const ml = state.moodLight;
    if (!ml) return;
    const k = bloomForStage(state.stage);
    const breathe = 0.85 + 0.15 * Math.sin((2 * Math.PI * t) / 7.5);
    const a = 0.085 * k * breathe;
    const cx = 540, cy = 480, R = 470;
    c.save();
    c.globalCompositeOperation = "screen";
    const g = c.createRadialGradient(cx, cy, 0, cx, cy, R);
    g.addColorStop(0, rgb(ml, a));
    g.addColorStop(0.55, rgb(ml, a * 0.5));
    g.addColorStop(1, rgb(ml, 0));
    c.fillStyle = g;
    c.beginPath(); c.arc(cx, cy, R, 0, 6.2832); c.fill();
    c.restore();
  }

  function currentTimeOfDay() { return stageEl()?.dataset?.timeOfDay || "day"; }
  function timeOfDayGlowMul() {
    const slot = currentTimeOfDay();
    if (slot === "night") return 1.35;
    if (slot === "sunset") return 1.15;
    if (slot === "morning") return 1.0;
    return 0.95;
  }

  function drawHeartGlow(c, t) {
    const k = heartForStage(state.stage);
    if (k <= 0) return;
    const lay = state.layout;
    if (!lay) return;
    const hx = lay.heartDes.x, hy = lay.heartDes.y;
    const p = 0.5 + 0.5 * Math.sin((2 * Math.PI * t) / 3.5 - Math.PI / 2);
    const gcol = (SPECIES_CONFIG[state.species] || SPECIES_CONFIG.cherry_b).palette.glowCol;
    const glowAmt = k * timeOfDayGlowMul();
    const layers = [
      [1350 * Math.sqrt(0.00085 * (0.85 + 0.35 * p)), (0.25 + 0.55 * p) * 0.88],
      [1350 * Math.sqrt(0.0085), (0.20 + 0.45 * p) * 0.26],
      [1350 * Math.sqrt(0.030), (0.30 + 0.45 * p) * 0.10],
    ];
    c.save();
    c.globalCompositeOperation = "screen";
    for (const [sig, amp] of layers) {
      const R = sig * 2.3;
      const g = c.createRadialGradient(hx, hy, 0, hx, hy, R);
      for (let i = 0; i <= 6; i++) {
        const rr = i / 6, a = Math.min(1, amp * glowAmt * Math.exp(-(rr * 2.3) * (rr * 2.3)));
        g.addColorStop(rr, rgb(gcol, a.toFixed(4)));
      }
      c.fillStyle = g;
      c.beginPath(); c.arc(hx, hy, R, 0, 6.2832); c.fill();
    }
    c.restore();
  }

  function drawDust(c, t) {
    const W = 1080, H = 1350, g = windForce(t);
    const k = bloomForStage(state.stage);
    const D = DUST_SETS[state.species] || DUST_SETS.cherry_b;
    const sp = state.dustSprites[state.species];
    if (!sp) return;
    const sprites = [sp.dust, sp.bokeh];
    for (let i = 0; i < D.length; i++) {
      const d = D[i];
      const x = ((d.x * W + d.vx * t * 0.6 + d.swA * Math.sin(t * d.swF + d.swP)) % W + W) % W;
      const y = ((d.y * H + d.vy * t * 0.55 + 30 * Math.sin(t * d.swF * 0.7 + d.swP * 1.3)) % H + H) % H;
      const a = d.a * (0.62 + 0.38 * Math.sin(t * d.twF + d.twP)) * (1 + 0.25 * Math.min(g, 1.2)) * k;
      if (a < 0.01) continue;
      const R = d.bokeh ? d.r : d.r * 2.6;
      c.globalAlpha = Math.min(1, a);
      c.drawImage(sprites[d.bokeh ? 1 : 0], x - R, y - R, R * 2, R * 2);
    }
    c.globalAlpha = 1;
  }

  function drawPetals(c, t) {
    const W = 1080, H = 1350, span = W + 2 * PETAL_MARGIN;
    const adv = advAt("cherry_b", t);
    const k = bloomForStage(state.stage);
    const active = Math.max(1, Math.round(CHERRY_PETAL_N * k));
    const sprite = state.petalSprite;
    if (!sprite) return;
    for (let i = 0; i < active; i++) {
      const p = CHERRY_PETALS[i];
      const u = (((t + p.phase) % LOOP) + LOOP) % LOOP;
      const uy = u / LOOP;
      const y = (-0.07 + uy * 1.16) * H + 8 * Math.sin(u * 0.7 + p.swayP);
      let x = p.x0 * span + p.vx * u + p.swayA * Math.sin(u * p.swayF + p.swayP) + adv;
      x = ((x % span) + span) % span - PETAL_MARGIN;
      const rot = p.rot0 + p.rotSpd * u + 0.55 * Math.sin(u * 0.85 + p.swayP);
      const flip = 0.45 + 0.55 * Math.abs(Math.cos(u * p.flipF + p.flipP));
      const alpha = p.alpha * ss01(uy / 0.07) * (1 - ss01((uy - 0.90) / 0.10)) * (0.72 + 0.28 * k);
      if (alpha < 0.01 || x < -110 || x > W + 110) continue;
      const r = p.size * (0.85 + 0.3 * p.colorMix);
      const sz = (r / PETAL_SPRITE_R) * 192;
      c.save();
      c.translate(x, y); c.rotate(rot); c.scale(1, flip);
      c.globalAlpha = alpha;
      c.drawImage(sprite, -sz / 2, -sz / 2, sz, sz);
      c.restore();
    }
    c.globalAlpha = 1;
  }

  function drawMapleLeaves(c, t) {
    const W = 1080, H = 1350, span = W + 2 * PETAL_MARGIN;
    const adv = advAt("maple_b", t);
    const k = bloomForStage(state.stage);
    const active = Math.max(1, Math.round(MAPLE_LEAF_N * k));
    const sprites = state.mapleSprites;
    if (!sprites) return;
    for (let i = 0; i < active; i++) {
      const p = MAPLE_LEAVES[i];
      const u = (((t + p.phase) % LOOP) + LOOP) % LOOP;
      const uy = u / LOOP;
      const y = (-0.07 + uy * 1.16) * H + 10 * Math.sin(u * 0.8 + p.swayP);
      let x = p.x0 * span + p.vx * u + p.swayA * Math.sin(u * p.swayF + p.swayP) + adv;
      x = ((x % span) + span) % span - PETAL_MARGIN;
      const rot = p.rot0 + p.rotSpd * u + 0.70 * Math.sin(u * 1.0 + p.swayP);
      const flip = 0.40 + 0.60 * Math.abs(Math.cos(u * p.flipF + p.flipP));
      const alpha = p.alpha * ss01(uy / 0.07) * (1 - ss01((uy - 0.90) / 0.10)) * (0.72 + 0.28 * k);
      if (alpha < 0.01 || x < -120 || x > W + 120) continue;
      const sz = (p.size / MAPLE_SPRITE_R) * 192;
      c.save();
      c.translate(x, y); c.rotate(rot); c.scale(1, flip);
      c.globalAlpha = alpha;
      c.drawImage(sprites[p.colorIdx % sprites.length], -sz / 2, -sz / 2, sz, sz);
      c.restore();
    }
    c.globalAlpha = 1;
  }

  function drawFireflies(c, t) {
    const F = FIREFLIES[state.species];
    const sprite = state.fireflySprites[state.species];
    if (!F || !sprite) return;
    const W = 1080, H = 1350, k = bloomForStage(state.stage);
    const wind = 0.55 + 0.45 * Math.min(1, windForce(t) * 1.1);
    for (let i = 0; i < F.length; i++) {
      const f = F[i];
      const x = f.cx * W + f.ax * Math.sin(t * f.wx + f.px) + f.ax * 0.45 * Math.sin(t * f.wx * 1.7 + f.py);
      const y = f.cy * H + f.ay * Math.sin(t * f.wy + f.py) + f.ay * 0.40 * Math.cos(t * f.wy * 1.3 + f.px);
      const tw = 0.50 + 0.50 * Math.sin(t * f.twF + f.twP);
      const a = f.a * (0.35 + 0.65 * tw) * (0.75 + 0.25 * k) * wind;
      if (a < 0.02) continue;
      const R = f.r * (1.6 + 0.5 * tw) * 2.2;
      c.globalAlpha = Math.min(1, a);
      c.drawImage(sprite, x - R, y - R, R * 2, R * 2);
    }
    c.globalAlpha = 1;
  }

  function drawPineSnow(c, t) {
    if (currentTimeOfDay() !== "night") return;   // 달빛(밤)에만 보이는 눈가루
    const sprite = state.snowSprite;
    if (!sprite) return;
    const W = 1080, H = 1350, k = bloomForStage(state.stage);
    const active = Math.max(1, Math.round(SNOW_PINE.length * k));
    for (let i = 0; i < active; i++) {
      const s = SNOW_PINE[i];
      const y = ((s.y + (t * s.vy) / H) % 1) * H;
      const x = s.x * W + s.swA * Math.sin(t * s.swF + s.swP) + 0.35 * advAt("pine_b", t);
      const tw = 0.55 + 0.45 * Math.sin(t * s.twF + s.twP);
      const a = s.a * (0.35 + 0.65 * tw) * (0.7 + 0.3 * k);
      if (a < 0.02) continue;
      const R = s.r * 4.2;
      c.globalAlpha = Math.min(1, a);
      c.drawImage(sprite, x - R, y - R, R * 2, R * 2);
    }
    c.globalAlpha = 1;
  }

  function drawParticles(c, t) {
    const kind = (SPECIES_CONFIG[state.species] || {}).particles?.kind || "petal";
    if (kind === "petal") {
      drawDust(c, t); drawPetals(c, t);
    } else if (kind === "maple") {
      drawDust(c, t); drawMapleLeaves(c, t);
    } else if (kind === "pine") {
      drawDust(c, t); drawFireflies(c, t); drawPineSnow(c, t);
    } else if (kind === "willow") {
      drawDust(c, t); drawFireflies(c, t);
    }
  }

  function renderFrame(t) {
    const cv = state.canvas, c = state.ctx, lay = state.layout;
    if (!cv || !c || !lay || !state.rig || !state.scaled) return false;
    const px = state.px;
    const scale = scaleForStage(state.stage);
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalAlpha = 1;
    c.globalCompositeOperation = "source-over";
    c.clearRect(0, 0, cv.width, cv.height);
    c.setTransform(px, 0, 0, px, 0, 0);
    c.translate(SWAY_BASE.x, SWAY_BASE.y);
    c.scale(scale, scale);
    c.translate(-SWAY_BASE.x, -SWAY_BASE.y);
    c.translate(lay.OX, lay.OY);
    c.scale(lay.F, lay.F);
    drawTree(c, t);
    drawMoodWash(c, t);
    drawHeartGlow(c, t);
    drawParticles(c, t);
    state.lastDrawnT = t;
    const st = stageEl();
    if (st && !st.classList.contains("living-tree-ready")) {
      st.classList.add("living-tree-ready");
    }
    return true;
  }
  function renderAt(t) { return renderFrame(t); }
  function currentT() {
    if (state.freezeT != null) return state.freezeT;
    return (performance.now() - state.t0) / 1000 % LOOP;
  }

  /* ── 렌더 루프 ────────────────────────────────────────────────────────── */
  function shouldRun() {
    return isRigSpecies(state.species) && !!state.rig && state.visible
      && !state.reduced && document.visibilityState !== "hidden";
  }
  function loop(now) {
    state.raf = 0;
    if (!shouldRun()) { state.running = false; return; }
    state.running = true;
    const t = state.freezeT != null ? state.freezeT : ((now - state.t0) / 1000) % LOOP;
    renderFrame(t);
    if (Math.floor(now / 250) !== Math.floor((now - 16) / 250)) refreshMood(false);
    state.raf = window.requestAnimationFrame(loop);
  }
  function startLoop() {
    if (state.raf) return;
    if (!shouldRun()) {
      if (isRigSpecies(state.species) && state.rig && state.reduced) renderFrame(5.7);
      return;
    }
    if (!state.t0) state.t0 = performance.now();
    state.raf = window.requestAnimationFrame(loop);
  }
  function stopLoop() {
    if (state.raf) { window.cancelAnimationFrame(state.raf); state.raf = 0; }
    state.running = false;
  }

  /* ── 수종 적용 ────────────────────────────────────────────────────────── */
  function setStageSpeciesClass(species) {
    const st = stageEl();
    if (!st) return;
    st.classList.toggle("living-tree-on", isRigSpecies(species));
    if (!isRigSpecies(species) || state.species !== species) {
      st.classList.remove("living-tree-ready");
    }
    for (const id of RIG_IDS) st.classList.remove("living-tree-species-" + id);
    if (isRigSpecies(species)) {
      st.classList.add("living-tree-species-" + species);
      st.classList.add("living-tree-cherry");   // 1차 CSS 호환(수종 무관 활성 상태)
    } else {
      st.classList.remove("living-tree-cherry");
    }
  }
  /* ── 전나무(pine_b) 마음 열매 레이어 성장 배율 ───────────────────────────
     전나무 캔버스는 밑동 SWAY_BASE(180,348) 기준으로 성장 단계 배율(STAGE_SCALE 0.88~1.0)을 적용해 그려집니다.
     #heartFruitLayer의 전나무 전용 열매 좌표(app.js HEART_FRUIT_POSITIONS_PINE, 배율 1.0 기준)도
     같은 밑동 기준으로 함께 확대·축소해야 마음 30일차(배율 0.88)처럼 작은 단계에서도 열매가 가지 위에 머뭅니다.
     전나무에서만 적용하고 다른 수종(classic·벚나무·단풍·버드나무)의 레이어에는 아무 스타일도 남기지 않습니다. */
  function heartFruitLayerInsetPx(layer) {
    const cs = getComputedStyle(layer);
    const rawLeft = cs.left, rawTop = cs.top;
    let left = parseFloat(rawLeft) || 0;
    let top = parseFloat(rawTop) || 0;
    if (rawLeft.indexOf("%") >= 0 || rawTop.indexOf("%") >= 0) {
      // 레이어가 숨김(display:none)이면 computed inset이 %로 남으므로 부모(tree-sway-body 360×360) 크기로 환산합니다.
      const host = layer.parentElement;
      const hostW = (host && parseFloat(getComputedStyle(host).width)) || 360;
      const hostH = (host && parseFloat(getComputedStyle(host).height)) || hostW || 360;
      if (rawLeft.indexOf("%") >= 0) left = left / 100 * hostW;
      if (rawTop.indexOf("%") >= 0) top = top / 100 * hostH;
    }
    return { left, top };
  }
  function syncHeartFruitLayerScale() {
    const layer = $("heartFruitLayer");
    if (!layer) return;
    if (state.species !== "pine_b") {
      if (layer.dataset.livingTreeFruitScale) {
        layer.style.transform = "";
        layer.style.transformOrigin = "";
        delete layer.dataset.livingTreeFruitScale;
      }
      return;
    }
    const scale = scaleForStage(state.stage);
    const inset = heartFruitLayerInsetPx(layer);
    layer.style.transformOrigin = (SWAY_BASE.x - inset.left).toFixed(2) + "px " + (SWAY_BASE.y - inset.top).toFixed(2) + "px";
    layer.style.transform = Math.abs(scale - 1) < 0.0005 ? "" : "scale(" + scale.toFixed(3) + ")";
    layer.dataset.livingTreeFruitScale = scale.toFixed(3);
  }
  function applySpecies(id, opts) {
    opts = opts || {};
    const target = SPECIES[id] ? id : "classic";
    state.species = target;
    if (opts.persist) saveSpecies(target);
    if (opts.removeParam) removeSpeciesParam();
    refreshGrowth();
    refreshMood(true);

    if (isRigSpecies(target)) {
      const same = state.cache && state.cache.key === target && state.rig;
      if (!same) { state.rig = null; state.rigById = null; state.scaled = null; }
      if (!ensureCanvas(target)) { state.species = "classic"; setStageSpeciesClass("classic"); syncUi(); return false; }
      setStageSpeciesClass(target);
      syncUi();
      const begin = (cache) => {
        if (state.species !== target) return;
        state.rig = cache.rig;
        state.rigById = cache.rigById;
        state.imgs = cache.imgs;
        state.layout = getLayout(target);
        // rig 메타로 content/heart 가 갱신됐을 수 있어 캔버스 위치를 다시 맞춥니다.
        const cv = state.canvas;
        if (cv) {
          cv.style.width = state.layout.canvasW.toFixed(2) + "px";
          cv.style.height = state.layout.canvasH.toFixed(2) + "px";
          cv.style.left = state.layout.left.toFixed(2) + "px";
          cv.style.top = state.layout.top.toFixed(2) + "px";
        }
        state.scaled = null;
        resizeCanvas(true);
        startLoop();
      };
      if (same) {
        begin(state.cache);
      } else {
        loadAssets(target).then((cache) => begin(cache)).catch((err) => {
          if (state.species !== target) return;
          state.loadFailed = true;
          console.warn("[living-tree] 자산을 불러오지 못했습니다:", err && err.message ? err.message : err);
          state.species = "classic";
          setStageSpeciesClass("classic");
          syncHeartFruitLayerScale();
          stopLoop();
          syncUi();
          toast(`${SPECIES[target].label}를 불러오지 못해 기본 숲나무로 보여드려요.`);
          try {
            window.dispatchEvent(new CustomEvent("todayforest:tree-species-changed", { detail: { species: state.species } }));
          } catch (e) { /* noop */ }
        });
      }
    } else {
      stopLoop();
      state.rig = null; state.rigById = null; state.scaled = null;
      setStageSpeciesClass("classic");
      syncUi();
    }
    if (opts.persist !== false && opts.syncDb !== false && opts.fromUser) syncSpeciesToDb(target);
    syncHeartFruitLayerScale();
    try {
      window.dispatchEvent(new CustomEvent("todayforest:tree-species-changed", { detail: { species: state.species } }));
    } catch (e) { /* noop */ }
    return true;
  }

  /* ── 「메뉴 → 🌳 내 나무 바꾸기」 바텀시트 ───────────────────────────────── */
  function ensureSheet() {
    if ($("livingTreeSheet")) return;
    const backdrop = document.createElement("div");
    backdrop.id = "livingTreeBackdrop";
    backdrop.className = "living-tree-backdrop hidden";
    backdrop.setAttribute("aria-hidden", "true");
    const sheet = document.createElement("section");
    sheet.id = "livingTreeSheet";
    sheet.className = "bottom-sheet living-tree-sheet hidden";
    sheet.setAttribute("role", "dialog");
    sheet.setAttribute("aria-modal", "true");
    sheet.setAttribute("aria-labelledby", "livingTreeSheetTitle");
    const cards = SPECIES_ORDER.map((id) => {
      const s = SPECIES[id];
      return '<button type="button" class="living-tree-card" data-tree-species="' + id + '" role="radio" aria-checked="false">' +
        '<span class="living-tree-card-thumb"><img data-thumb="' + s.thumb + '" alt="" width="82" height="100" decoding="async" loading="lazy"></span>' +
        '<span class="living-tree-card-copy"><b><span aria-hidden="true">' + s.icon + '</span> ' + s.label + '</b>' +
        '<small>' + s.note + '</small></span>' +
        '<span class="living-tree-card-badge">사용 중</span>' +
      '</button>';
    }).join("");
    sheet.innerHTML =
      '<div class="sheet-handle"></div>' +
      '<div class="sheet-head">' +
        '<div><p class="sheet-kicker">MY TREE</p><h2 id="livingTreeSheetTitle">내 나무 바꾸기</h2></div>' +
        '<button class="close-button" id="livingTreeSheetClose" type="button" aria-label="내 나무 바꾸기 닫기">×</button>' +
      '</div>' +
      '<p class="living-tree-sheet-lead">마음에 드는 나무를 누르면 바로 바뀌어요. 기록·장식·성장 일수는 그대로 이어져요.</p>' +
      '<div class="living-tree-grid" role="radiogroup" aria-label="나무 5종">' + cards + '</div>' +
      '<p class="living-tree-sheet-note">나무는 언제든 이 메뉴에서 다시 바꿀 수 있어요.</p>';
    document.body.appendChild(backdrop);
    document.body.appendChild(sheet);
    backdrop.addEventListener("click", () => closeSheet());
    sheet.querySelector("#livingTreeSheetClose")?.addEventListener("click", () => closeSheet());
    sheet.addEventListener("click", (ev) => {
      const btn = ev.target && ev.target.closest ? ev.target.closest("[data-tree-species]") : null;
      if (!btn) return;
      const id = btn.getAttribute("data-tree-species");
      if (!id || !SPECIES[id]) return;
      if (id === state.species && !state.loadFailed) { updateSheet(); return; }
      applySpecies(id, { persist: true, removeParam: true, fromUser: true });
      updateSheet();
    });
    document.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape" && state.sheetOpen) closeSheet();
    });
  }
  function loadThumbs() {
    if (state.thumbsLoaded) return;
    state.thumbsLoaded = true;
    document.querySelectorAll("#livingTreeSheet img[data-thumb]").forEach((img) => {
      if (!img.getAttribute("src")) img.setAttribute("src", img.getAttribute("data-thumb"));
    });
  }
  function updateSheet() {
    const sheet = $("livingTreeSheet");
    if (!sheet) return;
    sheet.querySelectorAll("[data-tree-species]").forEach((btn) => {
      const id = btn.getAttribute("data-tree-species");
      const cur = id === state.species;
      btn.classList.toggle("is-current", cur);
      btn.setAttribute("aria-checked", String(cur));
    });
    document.querySelectorAll("[data-tree-menu-current]").forEach((el) => {
      el.textContent = (SPECIES[state.species] || SPECIES.classic).label;
    });
  }
  function openSheet() {
    ensureSheet();
    loadThumbs();
    const backdrop = $("livingTreeBackdrop"), sheet = $("livingTreeSheet");
    if (!sheet || !backdrop) return;
    state.lastFocus = document.activeElement;
    backdrop.classList.remove("hidden");
    sheet.classList.remove("hidden");
    state.sheetOpen = true;
    updateSheet();
    window.requestAnimationFrame(() => {
      try { $("livingTreeSheetClose")?.focus({ preventScroll: true }); } catch (e) { /* noop */ }
    });
  }
  function closeSheet() {
    const backdrop = $("livingTreeBackdrop"), sheet = $("livingTreeSheet");
    if (!sheet || !state.sheetOpen) return;
    sheet.classList.add("hidden");
    backdrop.classList.add("hidden");
    state.sheetOpen = false;
    try { state.lastFocus && state.lastFocus.focus && state.lastFocus.focus({ preventScroll: true }); } catch (e) { /* noop */ }
  }

  function syncUi() {
    updateSheet();
    try {
      window.TodayForestLivingTree && null;
    } catch (e) { /* noop */ }
  }

  /* ── 메뉴 시트 안 버튼 연결 ───────────────────────────────────────────── */
  function bindMenuButton() {
    const btn = $("livingTreeMenuButton");
    if (!btn || btn.dataset.ltBound === "1") return;
    btn.dataset.ltBound = "1";
    btn.addEventListener("click", (ev) => {
      // b1 메뉴 시트의 "버튼 클릭 → 시트 닫기" 버블 리스너가 이어서 메뉴를 닫습니다.
      ev.preventDefault();
      openSheet();
    });
  }

  /* ── DOM 관찰: 성장 단계 · 가시성 · 시간대(색감은 CSS) ─────────────────── */
  function observeDom() {
    const im = $("treeImage");
    if (im && "MutationObserver" in window) {
      new MutationObserver(() => {
        const before = state.growth;
        refreshGrowth();
        if (before !== state.growth && isRigSpecies(state.species) && state.rig && state.freezeT == null) {
          renderAt(state.reduced ? 5.7 : currentT());
        }
      }).observe(im, { attributes: true, attributeFilter: ["data-tree-growth-count", "data-tree-growth-stage"] });
    }
    const dc = $("dayCount");
    if (dc && "MutationObserver" in window) {
      new MutationObserver(() => { refreshGrowth(); }).observe(dc, { childList: true, characterData: true, subtree: true });
    }
    const st = stageEl();
    if (st && "IntersectionObserver" in window) {
      try {
        new IntersectionObserver((entries) => {
          for (const e of entries) state.visible = e.isIntersecting;
          if (shouldRun()) startLoop(); else if (!state.reduced) stopLoop();
        }, { threshold: 0.05 }).observe(st);
      } catch (e) { /* noop */ }
    }
    if (st && "ResizeObserver" in window) {
      try {
        new ResizeObserver(() => {
          if (!isRigSpecies(state.species) || !state.rig) return;
          if (state.resizing) return;
          state.resizing = true;
          window.requestAnimationFrame(() => {
            state.resizing = false;
            resizeCanvas(false);
          });
        }).observe(st);
      } catch (e) { /* noop */ }
    }
    window.addEventListener("resize", () => { if (isRigSpecies(state.species)) resizeCanvas(false); }, { passive: true });
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") stopLoop();
      else if (isRigSpecies(state.species)) startLoop();
    });
    try {
      const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
      state.reduced = !!mq.matches;
      const onMq = (ev) => {
        state.reduced = !!ev.matches;
        if (!isRigSpecies(state.species)) return;
        if (state.reduced) { stopLoop(); renderAt(5.7); } else startLoop();
      };
      if (mq.addEventListener) mq.addEventListener("change", onMq);
      else if (mq.addListener) mq.addListener(onMq);
    } catch (e) { /* noop */ }
    window.addEventListener("todayforest:tree-species-from-db", (ev) => {
      receiveDbSpecies(ev && ev.detail ? ev.detail.species : "");
    });
  }

  function boot() {
    const st = stageEl();
    if (!st) { window.setTimeout(boot, 120); return; }
    state.t0 = performance.now();
    ensureSheet();
    bindMenuButton();
    refreshGrowth();
    observeDom();
    window.setTimeout(() => refreshMood(true), 1200);

    const fromUrl = urlSpeciesParam();
    const saved = readSavedSpecies();
    const initial = fromUrl || saved || "classic";
    if (initial === "classic") {
      state.species = "classic";
      setStageSpeciesClass("classic");
      syncUi();
    } else {
      applySpecies(initial, { persist: false, syncDb: false });
    }
    // 앱이 프로필(tree_species)을 읽어 오면 이어서 맞춥니다(늦게 도착해도 한 번만).
    if (window.__todayForestProfileTreeSpecies !== undefined) {
      receiveDbSpecies(window.__todayForestProfileTreeSpecies);
    }
    window.setTimeout(() => {
      if (!state.dbSyncedFromProfile && window.__todayForestProfileTreeSpecies) {
        receiveDbSpecies(window.__todayForestProfileTreeSpecies);
      }
    }, 2500);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot, { once: true });
  else boot();

  /* ── 공개 API(검수·테스트용) ──────────────────────────────────────────── */
  window.TodayForestLivingTree = Object.freeze({
    version: VERSION,
    get species() { return state.species; },
    get ready() { return !!state.rig && !!state.scaled; },
    get sheetOpen() { return state.sheetOpen; },
    setSpecies(id) {
      const n = normalizeSpecies(id) || (SPECIES[id] ? id : "classic");
      return applySpecies(n, { persist: true, removeParam: true, fromUser: true });
    },
    toggle() {
      return applySpecies(state.species === "classic" ? "cherry_b" : "classic", { persist: true, removeParam: true, fromUser: true });
    },
    speciesList() { return SPECIES_ORDER.map((id) => ({ ...SPECIES[id] })); },
    openSheet, closeSheet,
    debug: Object.freeze({
      renderAt(t) { return renderAt(Number(t)); },
      freeze(t) {
        state.freezeT = (t === null || t === undefined) ? null : Number(t);
        if (state.freezeT != null) renderAt(state.freezeT);
      },
      state() {
        return {
          species: state.species, ready: !!state.rig && !!state.scaled, loadingSpecies: state.loadingSpecies,
          failed: state.loadFailed, stage: state.stage, growth: state.growth, scale: scaleForStage(state.stage),
          mood: state.mood, px: state.px, canvasW: state.canvas ? state.canvas.width : 0,
          canvasH: state.canvas ? state.canvas.height : 0, running: state.running, visible: state.visible,
          reduced: state.reduced, lastDrawnT: state.lastDrawnT ?? null, sheetOpen: state.sheetOpen,
          timeOfDay: currentTimeOfDay(), dbSyncedFromProfile: state.dbSyncedFromProfile,
          layout: state.layout ? { F: state.layout.F, left: state.layout.left, top: state.layout.top, canvasW: state.layout.canvasW, canvasH: state.layout.canvasH, heartDes: state.layout.heartDes } : null,
        };
      },
      respAt(species, t) { return respAt(species || state.species, Number(t)); },
      windForce, advAt(species, t) { return advAt(species || state.species, Number(t)); },
      layout() {
        const cv = state.canvas;
        if (!cv) return null;
        const r = cv.getBoundingClientRect();
        return { x: r.x, y: r.y, w: r.width, h: r.height };
      },
      openSheet, closeSheet,
    }),
  });
})();
