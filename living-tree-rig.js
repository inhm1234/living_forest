/* ==========================================================================
   오늘의숲 · 살아 움직이는 나무(수종) 1차 — living-tree-rig.js (living-tree-2026-12-28-1)
   - B 방식 벚나무: 꽃구름 8조각이 각자 가지 밑동(피벗)을 축으로 강체 회전(픽셀 구김 0).
     고요 → 왼쪽→오른쪽 산들바람(조각별 0.00~0.16s 시차, 1.2°~1.7°, 감쇠 스프링 복귀) → 고요 → 약한 산들바람.
     파라미터(각도·지연·피벗·크롭)는 assets/living-tree/cherry/b_rig.json 그대로, 검증된 시제품과 동일합니다.
   - 하트 빛 호흡(3.5s) · 꽃잎/먼지 파티클 · 시간대(아침/낮/노을/달빛) 색감 · 오늘의 대표 기분 은은한 빛.
   - 수종 전환: localStorage.todayforest_tree_species ('classic' | 'cherry_b') · ?species=cherry 미리보기.
   - 기존 정원 기능(기록·반짝이·장식·보상 카드·꾸미기·맛보기)은 건드리지 않습니다.
     classic 모드에서는 캔버스를 만들지도, 자산을 받지도 않습니다.
   ========================================================================== */
(() => {
  "use strict";

  const VERSION = "living-tree-2026-12-28-1";
  const STORAGE_KEY = "todayforest_tree_species";
  const ASSET_BASE = "assets/living-tree/cherry/";
  const RIG_URL = ASSET_BASE + "b_rig.json";

  const SPECIES = {
    classic: { id: "classic", label: "숲나무", icon: "🌳", note: "기본 마음 나무", ready: true },
    cherry_b: { id: "cherry_b", label: "벚나무", icon: "🌸", note: "살랑이는 꽃구름", ready: true },
    maple_b: { id: "maple_b", label: "단풍나무", icon: "🍁", note: "준비 중", ready: false },
    fir_b: { id: "fir_b", label: "전나무", icon: "🌲", note: "준비 중", ready: false },
    willow_b: { id: "willow_b", label: "버드나무", icon: "🌿", note: "준비 중", ready: false },
  };
  const SPECIES_ORDER = ["classic", "cherry_b", "maple_b", "fir_b", "willow_b"];

  /* ── 시제품 그대로의 타임라인(9.0s 루프) · 감쇠 스프링 응답 ───────────── */
  const LOOP = 9.0;
  const G1_T0 = 2.0, G1_P = 3.05, G1_T1 = 4.8;
  const G2_T0 = 6.6, G2_P = 7.42, G2_T1 = 9.0, G2_AMP = 0.55;
  const ZETA = 0.85, OMEGA = 10.0, RDT = 1 / 1000;
  const WIND_K = 480;
  const Z_ORDER = ["TOP", "UL", "UR", "ML", "MR", "LL", "LR", "C"];

  function ss01(x) { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); }
  function windForce(t) {
    let f = 0;
    if (t >= G1_T0 && t < G1_P) f += ss01((t - G1_T0) / (G1_P - G1_T0));
    else if (t >= G1_P && t < G1_T1) f += 1 - ss01((t - G1_P) / (G1_T1 - G1_P));
    if (t >= G2_T0 && t < G2_P) f += G2_AMP * ss01((t - G2_T0) / (G2_P - G2_T0));
    else if (t >= G2_P && t < G2_T1) f += G2_AMP * (1 - ss01((t - G2_P) / (G2_T1 - G2_P)));
    return f;
  }
  const RESP = new Float64Array(Math.round(LOOP / RDT) + 1);
  const INTR = new Float64Array(RESP.length);
  (function buildResponse() {
    let th = 0, v = 0;
    for (let i = 0; i < RESP.length; i++) {
      const t = i * RDT;
      const a = OMEGA * OMEGA * windForce(t) - 2 * ZETA * OMEGA * v - OMEGA * OMEGA * th;
      v += a * RDT; th += v * RDT;
      RESP[i] = th;
    }
    let mx = 0;
    for (let i = 0; i < RESP.length; i++) {
      const t = i * RDT;
      RESP[i] = Math.max(RESP[i], 0) * (1 - ss01((t - 8.70) / 0.30));   // 순수 한 방향 + 9.0s 정확히 0
      if (RESP[i] > mx) mx = RESP[i];
    }
    for (let i = 0; i < RESP.length; i++) RESP[i] /= mx;
    for (let i = 1; i < RESP.length; i++) INTR[i] = INTR[i - 1] + 0.5 * (RESP[i] + RESP[i - 1]) * RDT;
  })();
  const INT_TOT = INTR[INTR.length - 1];
  function respAt(t) {
    if (t <= 0 || t >= LOOP) return 0;
    const idx = t / RDT, i0 = Math.floor(idx), f = idx - i0, i1 = Math.min(i0 + 1, RESP.length - 1);
    return RESP[i0] * (1 - f) + RESP[i1] * f;
  }
  function intAt(t) {
    if (t <= 0) return 0;
    if (t >= LOOP) return INT_TOT;
    const idx = t / RDT, i0 = Math.floor(idx), f = idx - i0, i1 = Math.min(i0 + 1, INTR.length - 1);
    return INTR[i0] * (1 - f) + INTR[i1] * f;
  }
  function advAt(t) { return WIND_K * (intAt(t) - (t / LOOP) * INT_TOT); }

  /* ── 팔레트 · 파티클 시드(시제품과 동일) ──────────────────────────────── */
  const PAL = {
    dustCol: [1.0, 0.955, 0.82],
    glowCol: [1.0, 0.78, 0.36],
    petal: [[1.0, 0.90, 0.925], [1.0, 0.795, 0.850], [0.955, 0.63, 0.735], [0.94, 0.52, 0.64]],
  };
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const PETAL_N = 24, PETAL_MARGIN = 130;
  const PETALS = (function () {
    const rnd = mulberry32(20261228), P = [];
    for (let i = 0; i < PETAL_N; i++) {
      const big = i < 5;
      P.push({
        size: big ? 20 + rnd() * 8 : 10 + rnd() * 10,
        phase: ((i + rnd() * 0.85) / PETAL_N) * LOOP,
        x0: rnd(),
        vx: 140 + rnd() * 60,
        swayA: 12 + rnd() * 22, swayF: 0.6 + rnd() * 0.8, swayP: rnd() * 6.28,
        rot0: rnd() * 6.28, rotSpd: (rnd() - 0.5) * 1.6,
        flipF: 1.0 + rnd() * 1.6, flipP: rnd() * 6.28,
        alpha: 0.55 + rnd() * 0.32, colorMix: rnd(),
      });
    }
    return P;
  })();
  const DUST = (function () {
    const rnd = mulberry32(424242), D = [];
    for (let i = 0; i < 22; i++) {
      const bokeh = i >= 14;
      D.push({
        x: 0.42 + rnd() * 0.58, y: 0.03 + rnd() * 0.62,
        r: bokeh ? 5 + rnd() * 7 : 1.2 + rnd() * 2.6,
        vx: -4 - rnd() * 8, vy: -3 - rnd() * 7,
        swA: 8 + rnd() * 18, swF: 0.25 + rnd() * 0.5, swP: rnd() * 6.28,
        a: bokeh ? 0.05 + rnd() * 0.05 : 0.22 + rnd() * 0.34,
        twF: 0.5 + rnd() * 1.1, twP: rnd() * 6.28, bokeh,
      });
    }
    return D;
  })();
  const HEART_D = { x: 56 + 968 * (455.91 / 864), y: 60 + 1290 * (757.87 / 1152) };

  /* ── 배치 좌표: 디자인(1080×1350) → 정원 세계(tree-sway-body 360×360) ────
      기존 성장 아틀라스(500×500 → 360×360)에서 나무 콘텐츠가 차지하던 자리
      (가로 26~340px · 세로 18~348px · 밑동 y=348px)에 벚나무 콘텐츠(텍셀 63..806 × 170..1006)를 맞춥니다. */
  const TEX_W = 864, TEX_H = 1152;
  const DES_RECT = { x: 56, y: 60, w: 968, h: 1290 };
  const CONTENT = { x0: 63, x1: 806, y0: 170, y1: 1006 };
  const CONTENT_H_CSS = 330;     // 기존 나무(1:1 아틀라스 360px 상자에서 약 330px)
  const F = CONTENT_H_CSS / ((CONTENT.y1 - CONTENT.y0) * (DES_RECT.h / TEX_H));  // design → CSS
  const CX0 = -130, CY0 = -95, CX1 = 1210, CY1 = 1472;   // 꽃잎 도메인(시제품 여백 130 design px 포함)
  const CANVAS_W = (CX1 - CX0) * F, CANVAS_H = (CY1 - CY0) * F;
  const OX = -CX0 * F, OY = -CY0 * F;
  const BASE_DES = {
    x: DES_RECT.x + ((CONTENT.x0 + CONTENT.x1) / 2) * (DES_RECT.w / TEX_W),
    y: DES_RECT.y + CONTENT.y1 * (DES_RECT.h / TEX_H),
  };
  const SWAY_BASE = { x: 180, y: 348 };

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
  // 1차: 정식 어린나무 그림 전까지는 같은 벚나무 rig를 단계에 맞춰 키웁니다(2차에서 단계별 그림으로 교체 예정).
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
    ready: false, loading: false, loadFailed: false,
    rig: null, imgs: {}, scaled: null,
    canvas: null, ctx: null, px: 1,
    stage: 1, growth: 0,
    mood: "", moodLight: null,
    visible: true, raf: 0, running: false,
    t0: 0, freezeT: null,
    ui: null,
    petalSprite: null, dustSprite: null, dustBokeh: null,
    reduced: false,
    lastMoodPoll: 0,
    resizing: false,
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
    if (v === "classic" || v === "default") return "classic";
    return "";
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
      if (v && SPECIES[v] && !SPECIES[v].ready) return v;   // 아직 준비 중인 수종이 저장돼 있으면 안내만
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

  /* ── 자산 로딩 ────────────────────────────────────────────────────────── */
  function loadImage(url) {
    return new Promise((resolve, reject) => {
      const im = new Image();
      im.decoding = "async";
      im.onload = () => resolve(im);
      im.onerror = () => reject(new Error("living-tree image failed: " + url));
      im.src = url;
    });
  }
  function loadAssets() {
    if (state.ready) return Promise.resolve(true);
    if (state.loading) return state.loadingPromise || Promise.resolve(false);
    state.loading = true;
    state.loadingPromise = (async () => {
      try {
        const base = new URL(ASSET_BASE, document.baseURI).href;
        const rigRes = await fetch(new URL(RIG_URL, document.baseURI).href, { cache: "force-cache" });
        if (!rigRes.ok) throw new Error("living-tree rig HTTP " + rigRes.status);
        const rig = await rigRes.json();
        if (!rig || !Array.isArray(rig.pieces) || rig.pieces.length !== 8) throw new Error("living-tree rig invalid");
        const jobs = [
          loadImage(base + "b_fixed.webp").then((im) => { state.imgs.fixed = im; }),
          loadImage(base + "b_wood_top.webp").then((im) => { state.imgs.woodTop = im; }),
        ];
        for (const p of rig.pieces) {
          jobs.push(loadImage(base + "b_piece_" + p.id + ".webp").then((im) => { state.imgs["piece_" + p.id] = im; }));
        }
        await Promise.all(jobs);
        // 텍스처 → 디자인 좌표 변환값과 피벗·크롭을 미리 계산
        const kx = DES_RECT.w / TEX_W, ky = DES_RECT.h / TEX_H;
        rig.pieces.forEach((p) => {
          p.dx = DES_RECT.x + p.crop[0] * kx;
          p.dy = DES_RECT.y + p.crop[1] * ky;
          p.dw = p.crop[2] * kx;
          p.dh = p.crop[3] * ky;
          p.px = DES_RECT.x + p.pivot[0] * kx;
          p.py = DES_RECT.y + p.pivot[1] * ky;
        });
        state.rig = rig;
        state.rigById = {};
        rig.pieces.forEach((p) => { state.rigById[p.id] = p; });
        buildSprites();
        state.scaled = null;
        state.ready = true;
        state.loadFailed = false;
        state.loading = false;
        return true;
      } catch (err) {
        console.warn("[living-tree] 자산을 불러오지 못했습니다:", err && err.message ? err.message : err);
        state.loading = false;
        state.loadFailed = true;
        return false;
      }
    })();
    return state.loadingPromise;
  }

  /* ── 파티클 스프라이트(꽃잎·먼지를 한 번만 그려 두고 매 프레임 빠르게 합성) ── */
  function rgb(c, a) { return `rgba(${Math.round(c[0] * 255)},${Math.round(c[1] * 255)},${Math.round(c[2] * 255)},${a})`; }
  function drawPetalShape(c, r, P) {
    c.beginPath();
    c.moveTo(0, r * 1.04);
    c.bezierCurveTo(-r * 0.46, r * 0.86, -r * 0.86, r * 0.32, -r * 0.82, -r * 0.26);
    c.bezierCurveTo(-r * 0.78, -r * 0.78, -r * 0.34, -r * 1.00, -r * 0.13, -r * 0.76);
    c.quadraticCurveTo(-r * 0.05, -r * 0.62, 0, -r * 0.52);
    c.quadraticCurveTo(r * 0.05, -r * 0.62, r * 0.13, -r * 0.76);
    c.bezierCurveTo(r * 0.34, -r * 1.00, r * 0.78, -r * 0.78, r * 0.82, -r * 0.26);
    c.bezierCurveTo(r * 0.86, r * 0.32, r * 0.46, r * 0.86, 0, r * 1.04);
    c.closePath();
    const c0 = P.petal[0], c1 = P.petal[1], c2 = P.petal[2];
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
    c.strokeStyle = rgb(P.petal[3], 0.26);
    c.stroke();
    c.beginPath();
    c.moveTo(0, r * 0.86);
    c.quadraticCurveTo(r * 0.07, r * 0.1, 0, -r * 0.44);
    c.lineWidth = Math.max(0.7, r * 0.045);
    c.strokeStyle = rgb(P.petal[3], 0.22);
    c.stroke();
  }
  const PETAL_SPRITE_R = 40;
  function buildSprites() {
    if (!state.petalSprite) {
      const S = 192, cv = document.createElement("canvas");
      cv.width = S; cv.height = S;
      const c = cv.getContext("2d");
      c.translate(S / 2, S / 2);
      c.shadowColor = rgb(PAL.petal[1], 0.5);
      c.shadowBlur = PETAL_SPRITE_R * 0.55;
      drawPetalShape(c, PETAL_SPRITE_R, PAL);
      state.petalSprite = cv;
    }
    const makeDust = (stops, size) => {
      const cv = document.createElement("canvas"); cv.width = size; cv.height = size;
      const c = cv.getContext("2d");
      const h = size / 2;
      const g = c.createRadialGradient(h, h, 0, h, h, h);
      const col = PAL.dustCol;
      g.addColorStop(0, rgb(col, 1));
      g.addColorStop(0.45, rgb(col, stops));
      g.addColorStop(1, rgb(col, 0));
      c.fillStyle = g;
      c.fillRect(0, 0, size, size);
      return cv;
    };
    if (!state.dustSprite) state.dustSprite = makeDust(0.45, 64);
    if (!state.dustBokeh) state.dustBokeh = makeDust(0.80, 64);
  }

  /* ── 사전 축소 이미지(화면 배율에 맞춰 한 번만 고품질 리샘플) ───────────── */
  function buildScaled() {
    const imgs = state.imgs, rig = state.rig;
    if (!rig || !imgs.fixed || !imgs.woodTop) return;
    const unit = F * state.px;   // design px → device px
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
  function ensureCanvas() {
    if (state.canvas) return state.canvas;
    const host = $("treeSwayBody") || $("treeWrap");
    if (!host) return null;
    const cv = document.createElement("canvas");
    cv.id = "livingTreeCanvas";
    cv.className = "living-tree-canvas";
    cv.setAttribute("aria-hidden", "true");
    cv.style.width = CANVAS_W.toFixed(2) + "px";
    cv.style.height = CANVAS_H.toFixed(2) + "px";
    cv.style.left = (SWAY_BASE.x - (OX + BASE_DES.x * F)).toFixed(2) + "px";
    cv.style.top = (SWAY_BASE.y - (OY + BASE_DES.y * F)).toFixed(2) + "px";
    const img = $("treeImage");
    if (img && img.parentNode === host) host.insertBefore(cv, img);
    else host.appendChild(cv);
    state.canvas = cv;
    state.ctx = cv.getContext("2d");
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
    const cv = state.canvas;
    if (!cv) return;
    const worldScale = currentWorldScale();
    const dpr = Math.min(2.4, Math.max(1, (window.devicePixelRatio || 1) * Math.max(0.5, worldScale)));
    const w = Math.max(1, Math.round(CANVAS_W * dpr));
    const h = Math.max(1, Math.round(CANVAS_H * dpr));
    if (!force && cv.width === w && cv.height === h) return;
    cv.width = w; cv.height = h;
    state.px = cv.width / CANVAS_W;
    state.scaled = null;
    if (state.ready) buildScaled();
    if (state.species === "cherry_b" && state.ready) renderAt(state.freezeT != null ? state.freezeT : currentT());
  }

  /* ── 그리기: 디자인 좌표(1080×1350) ──────────────────────────────────── */
  function drawTree(c, t) {
    const S = state.scaled, rig = state.rigById;
    if (!S || !rig) return;
    c.imageSmoothingEnabled = true;
    c.imageSmoothingQuality = "high";
    c.drawImage(S.fixed, DES_RECT.x, DES_RECT.y, DES_RECT.w, DES_RECT.h);
    for (let i = 0; i < Z_ORDER.length; i++) {
      const p = rig[Z_ORDER[i]];
      if (!p) continue;
      const th = (p.deg * Math.PI / 180) * respAt(t - p.delay);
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

  function timeOfDayGlowMul() {
    const slot = stageEl()?.dataset?.timeOfDay || "day";
    if (slot === "night") return 1.35;
    if (slot === "sunset") return 1.15;
    if (slot === "morning") return 1.0;
    return 0.95;
  }

  function drawHeartGlow(c, t) {
    const k = heartForStage(state.stage);
    if (k <= 0) return;
    const p = 0.5 + 0.5 * Math.sin((2 * Math.PI * t) / 3.5 - Math.PI / 2);
    const gcol = PAL.glowCol;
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
      const g = c.createRadialGradient(HEART_D.x, HEART_D.y, 0, HEART_D.x, HEART_D.y, R);
      for (let i = 0; i <= 6; i++) {
        const rr = i / 6, a = Math.min(1, amp * glowAmt * Math.exp(-(rr * 2.3) * (rr * 2.3)));
        g.addColorStop(rr, rgb(gcol, a.toFixed(4)));
      }
      c.fillStyle = g;
      c.beginPath(); c.arc(HEART_D.x, HEART_D.y, R, 0, 6.2832); c.fill();
    }
    c.restore();
  }

  function drawDust(c, t) {
    const W = 1080, H = 1350, g = windForce(t);
    const k = bloomForStage(state.stage);
    const sprites = [state.dustSprite, state.dustBokeh];
    for (let i = 0; i < DUST.length; i++) {
      const d = DUST[i];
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
    const adv = advAt(t);
    const k = bloomForStage(state.stage);
    const active = Math.max(1, Math.round(PETAL_N * k));
    const sprite = state.petalSprite;
    for (let i = 0; i < active; i++) {
      const p = PETALS[i];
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

  function renderFrame(t) {
    const cv = state.canvas, c = state.ctx;
    if (!cv || !c || !state.ready || !state.scaled) return false;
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
    c.translate(OX, OY);
    c.scale(F, F);
    drawTree(c, t);
    drawMoodWash(c, t);
    drawHeartGlow(c, t);
    drawDust(c, t);
    drawPetals(c, t);
    state.lastDrawnT = t;
    return true;
  }
  function renderAt(t) { return renderFrame(t); }
  function currentT() {
    if (state.freezeT != null) return state.freezeT;
    return (performance.now() - state.t0) / 1000 % LOOP;
  }

  /* ── 렌더 루프 ────────────────────────────────────────────────────────── */
  function shouldRun() {
    return state.species === "cherry_b" && state.ready && state.visible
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
      // 움직임 최소화 설정 등에서는 정지 화면 한 장만 그립니다(고요 구간).
      if (state.species === "cherry_b" && state.ready && state.reduced) renderFrame(5.7);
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
  function setCherryClass(on) {
    const st = stageEl();
    if (st) st.classList.toggle("living-tree-cherry", on);
  }
  function applySpecies(id, opts) {
    opts = opts || {};
    const target = SPECIES[id] ? id : "classic";
    if (SPECIES[target] && !SPECIES[target].ready) {
      // 준비 중인 수종: 가짜로 표시하지 않고 안내만
      toast(`${SPECIES[target].label}는 다음 업데이트에서 만나요. 지금은 숲나무와 벚나무를 볼 수 있어요.`);
      syncUi();
      return false;
    }
    state.species = target;
    if (opts.persist) saveSpecies(target);
    if (opts.removeParam) removeSpeciesParam();
    refreshGrowth();
    refreshMood(true);
    if (target === "cherry_b") {
      if (!ensureCanvas()) { state.species = "classic"; syncUi(); return false; }
      setCherryClass(true);
      syncUi();
      const begin = () => {
        if (state.species !== "cherry_b") return;
        state.scaled = null;
        resizeCanvas(true);
        startLoop();
      };
      if (state.ready) begin();
      else loadAssets().then((ok) => {
        if (state.species !== "cherry_b") return;
        if (!ok) {
          // 자산 실패 → 기존 나무로 안전하게 되돌림
          state.species = "classic";
          setCherryClass(false);
          syncUi();
          toast("벚나무를 불러오지 못해 기본 숲나무로 보여드려요.");
          return;
        }
        begin();
      });
    } else {
      stopLoop();
      setCherryClass(false);
      syncUi();
    }
    try {
      window.dispatchEvent(new CustomEvent("todayforest:tree-species-changed", { detail: { species: state.species } }));
    } catch (e) { /* noop */ }
    return true;
  }
  function toggleSpecies() {
    return applySpecies(state.species === "cherry_b" ? "classic" : "cherry_b", { persist: true, removeParam: true });
  }

  /* ── 수종 전환 UI ─────────────────────────────────────────────────────── */
  function mountUi() {
    const st = stageEl();
    if (!st || state.ui) return;
    if ($("livingTreeSwitch")) { state.ui = { root: $("livingTreeSwitch") }; syncUi(); return; }
    const wrap = document.createElement("div");
    wrap.className = "living-tree-switch";
    wrap.id = "livingTreeSwitch";
    wrap.setAttribute("role", "group");
    wrap.setAttribute("aria-label", "나무 수종 바꾸기");
    wrap.innerHTML =
      '<button type="button" class="living-tree-switch-main" id="livingTreeSwitchMain">' +
        '<span class="living-tree-switch-icon" id="livingTreeSwitchIcon" aria-hidden="true">🌸</span>' +
        '<span class="living-tree-switch-label" id="livingTreeSwitchLabel">벚나무</span>' +
      '</button>' +
      '<button type="button" class="living-tree-switch-more" id="livingTreeSwitchMore" aria-label="수종 목록 보기" aria-expanded="false" aria-controls="livingTreePopover">⋯</button>';
    const pop = document.createElement("div");
    pop.className = "living-tree-popover";
    pop.id = "livingTreePopover";
    pop.hidden = true;
    pop.setAttribute("role", "dialog");
    pop.setAttribute("aria-label", "나무 수종 목록");
    const options = SPECIES_ORDER.map((id) => {
      const s = SPECIES[id];
      return '<button type="button" class="living-tree-option" data-tree-species="' + id + '">' +
        '<b><span aria-hidden="true">' + s.icon + '</span>' + s.label + '</b>' +
        '<small data-option-note="' + id + '">' + s.note + '</small>' +
      '</button>';
    }).join("");
    pop.innerHTML =
      '<div class="living-tree-popover-title"><b>나무 수종</b><small>1차 · 벚나무 공개</small></div>' +
      '<div class="living-tree-options">' + options + '</div>' +
      '<p class="living-tree-popover-note" id="livingTreePopoverNote">기록·장식·성장 일수는 나무를 바꿔도 그대로 이어져요.</p>';
    st.appendChild(wrap);
    st.appendChild(pop);
    state.ui = {
      root: wrap, main: wrap.querySelector("#livingTreeSwitchMain"), icon: wrap.querySelector("#livingTreeSwitchIcon"),
      label: wrap.querySelector("#livingTreeSwitchLabel"), more: wrap.querySelector("#livingTreeSwitchMore"),
      pop, note: pop.querySelector("#livingTreePopoverNote"),
    };
    state.ui.main.addEventListener("click", () => { toggleSpecies(); });
    state.ui.more.addEventListener("click", (ev) => {
      ev.stopPropagation();
      const open = state.ui.pop.hidden;
      state.ui.pop.hidden = !open;
      state.ui.more.setAttribute("aria-expanded", String(open));
      if (open) refreshUiOptions();
    });
    pop.addEventListener("click", (ev) => {
      const btn = ev.target && ev.target.closest ? ev.target.closest("[data-tree-species]") : null;
      if (!btn) return;
      const id = btn.getAttribute("data-tree-species");
      if (!id) return;
      if (!SPECIES[id] || !SPECIES[id].ready) { applySpecies(id, {}); return; }
      if (id === state.species) { closePopover(); return; }
      applySpecies(id, { persist: true, removeParam: true });
      closePopover();
    });
    document.addEventListener("pointerdown", (ev) => {
      if (!state.ui || state.ui.pop.hidden) return;
      if (ev.target && (state.ui.root.contains(ev.target) || state.ui.pop.contains(ev.target))) return;
      closePopover();
    }, true);
    document.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape" && state.ui && !state.ui.pop.hidden) closePopover();
    });
    syncUi();
  }
  function closePopover() {
    if (!state.ui) return;
    state.ui.pop.hidden = true;
    state.ui.more.setAttribute("aria-expanded", "false");
  }
  function refreshUiOptions() {
    if (!state.ui) return;
    state.ui.pop.querySelectorAll("[data-tree-species]").forEach((btn) => {
      const id = btn.getAttribute("data-tree-species");
      const s = SPECIES[id];
      const cur = id === state.species;
      btn.classList.toggle("is-current", cur);
      btn.classList.toggle("is-soon", !s.ready);
      btn.setAttribute("aria-pressed", String(cur));
      btn.removeAttribute("aria-disabled");
      btn.dataset.soon = s.ready ? "0" : "1";
      btn.title = s.ready ? "" : "준비 중 · 다음 업데이트에서 만나요";
      const note = btn.querySelector("[data-option-note]");
      if (note) note.textContent = cur ? "지금 나무" : (s.ready ? s.note : "준비 중");
    });
  }
  function syncUi() {
    if (!state.ui) return;
    const cherry = state.species === "cherry_b";
    const cur = SPECIES[state.species] || SPECIES.classic;
    state.ui.icon.textContent = cherry ? "🌳" : "🌸";
    state.ui.label.textContent = cherry ? "숲나무" : "벚나무";
    state.ui.main.setAttribute("aria-label", cherry ? "기본 숲나무로 되돌리기" : "살랑이는 벚나무로 바꾸기");
    state.ui.main.setAttribute("aria-pressed", String(cherry));
    state.ui.main.title = cherry ? "눌러서 기본 숲나무로" : "눌러서 살랑이는 벚나무로";
    state.ui.more.title = "나무 수종 목록";
    state.ui.more.setAttribute("aria-label", `나무 수종 목록 (지금: ${cur.label})`);
    refreshUiOptions();
  }

  /* ── DOM 관찰: 성장 단계 · 가시성 · 시간대(색감은 CSS) ─────────────────── */
  function observeDom() {
    const im = $("treeImage");
    if (im && "MutationObserver" in window) {
      new MutationObserver(() => {
        const before = state.growth;
        refreshGrowth();
        if (before !== state.growth && state.species === "cherry_b" && state.ready && state.freezeT == null) {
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
          if (state.species !== "cherry_b" || !state.ready) return;
          if (state.resizing) return;
          state.resizing = true;
          window.requestAnimationFrame(() => {
            state.resizing = false;
            resizeCanvas(false);
          });
        }).observe(st);
      } catch (e) { /* noop */ }
    }
    window.addEventListener("resize", () => { if (state.species === "cherry_b") resizeCanvas(false); }, { passive: true });
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") stopLoop();
      else if (state.species === "cherry_b") startLoop();
    });
    try {
      const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
      state.reduced = !!mq.matches;
      const onMq = (ev) => {
        state.reduced = !!ev.matches;
        if (state.species !== "cherry_b") return;
        if (state.reduced) { stopLoop(); renderAt(5.7); } else startLoop();
      };
      if (mq.addEventListener) mq.addEventListener("change", onMq);
      else if (mq.addListener) mq.addListener(onMq);
    } catch (e) { /* noop */ }
  }

  function boot() {
    const st = stageEl();
    if (!st) { window.setTimeout(boot, 120); return; }
    state.t0 = performance.now();
    mountUi();
    refreshGrowth();
    observeDom();
    // 오늘의 기분은 기록/집계가 준비된 뒤에 읽습니다(실패해도 조용히 무시).
    window.setTimeout(() => refreshMood(true), 1200);

    const fromUrl = urlSpeciesParam();
    const saved = readSavedSpecies();
    const initial = fromUrl || saved || "classic";
    if (initial === "cherry_b" || initial === "classic") applySpecies(initial, { persist: false });
    else {
      // 저장된 수종이 아직 준비 중(단풍 등)이면 기본 숲나무로 보여 주고 한 번만 안내
      state.species = "classic";
      setCherryClass(false); syncUi();
      toast(`${SPECIES[initial] ? SPECIES[initial].label : "새 수종"}는 다음 업데이트에서 만나요. 지금은 숲나무로 보여드려요.`);
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot, { once: true });
  else boot();

  /* ── 공개 API(검수·테스트용) ──────────────────────────────────────────── */
  window.TodayForestLivingTree = Object.freeze({
    version: VERSION,
    get species() { return state.species; },
    get ready() { return state.ready; },
    setSpecies(id) { return applySpecies(normalizeSpecies(id) || (SPECIES[id] ? id : "classic"), { persist: true, removeParam: true }); },
    toggle() { return toggleSpecies(); },
    speciesList() { return SPECIES_ORDER.map((id) => ({ ...SPECIES[id] })); },
    debug: Object.freeze({
      renderAt(t) { return renderAt(Number(t)); },
      freeze(t) {
        state.freezeT = (t === null || t === undefined) ? null : Number(t);
        if (state.freezeT != null) renderAt(state.freezeT);
      },
      state() {
        return {
          species: state.species, ready: state.ready, loading: state.loading, failed: state.loadFailed,
          stage: state.stage, growth: state.growth, scale: scaleForStage(state.stage),
          mood: state.mood, px: state.px, canvasW: state.canvas ? state.canvas.width : 0,
          canvasH: state.canvas ? state.canvas.height : 0, running: state.running, visible: state.visible,
          reduced: state.reduced, lastDrawnT: state.lastDrawnT ?? null,
        };
      },
      consts: { LOOP, F, CANVAS_W, CANVAS_H, OX, OY, BASE_DES, SWAY_BASE },
      respAt, windForce, advAt,
      layout() {
        const cv = state.canvas;
        if (!cv) return null;
        const r = cv.getBoundingClientRect();
        return { x: r.x, y: r.y, w: r.width, h: r.height };
      },
    }),
  });
})();
