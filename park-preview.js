/* =========================================================
 * 오늘의숲 · ?parkPreview=1 미니파크 융합 프로토타입 — park-preview.js (park-preview-v1 · 2027-01-01)
 *
 *  형민님 승인(2027-01-01 19:20): "오늘의숲 안에 ?parkPreview=1 미니파크 융합 프로토타입
 *  (캐릭터 이동 + 수채화 가구 배치 + 모자/소품 교체) 만들어서 띄워 줘."
 *
 *  · 기존 라이브 화면(/, /app, 모두의 숲, 숲콩 상점, 2D 전시대)은 건드리지 않는 별도 체험 페이지입니다.
 *    app.html 은 ?parkPreview=1 이 붙었을 때만 이 페이지(park-preview.html)로 바로 넘깁니다.
 *  · DB 쓰기 0 · Supabase/GA4/시트 호출 0 · noindex · sitemap 미포함.
 *  · 저장은 이 기기의 localStorage(todayforest_park_preview_v1)에만 합니다(새로고침해도 유지).
 *  · 자산 재활용: 수채화 나무(assets/world3d/v2/tree_*.webp) · 여행자 캐릭터(assets/world3d/v1/character_traveler.webp)
 *    · 숲콩 상점 수채화 가구 10종(assets/decorations/shop-*-wc.webp) · 같은 번들 Three.js(r158, assets/world3d/v1/three.min.js).
 *
 *  핵심 인터랙션 4가지
 *   1) 걷기: 잔디를 탭하면 링이 퍼지고 여행자가 통통 걸어갑니다(좌우 반전·바운스·그림자·깊이 정렬).
 *   2) 가구: 10종 트레이에서 고르고 잔디를 탭하면 그림자와 함께 설치. 놓인 가구를 탭하면 옮기기/치우기.
 *   3) 옷장: 모자(4)·망토 색(4)·소품(4)을 바꾸면 캔버스 합성으로 걷는 캐릭터에 즉시 반영.
 *   4) 마네킹: 아치문 앞 나무 마네킹에 지금 코디를 세우고, 마네킹을 탭하면 "오늘의 코디 · 💛 응원 +1" 말풍선.
 * ========================================================= */
(function () {
  "use strict";

  var VERSION = "park-preview-v1-2027-01-01-1";
  var STORE_KEY = "todayforest_park_preview_v1";
  var SRC_W = 296, SRC_H = 560;
  var CHAR_H = 2.25;
  var MAN_H = 2.55;
  var PARK_R = 5.8, WALK_R = 4.62, PLACE_R = 4.9;
  var FOV = 32, PITCH = 40 * Math.PI / 180;
  var WALK_SPEED = 2.35;
  var MANNEQUIN_X = -2.85, MANNEQUIN_Z = 1.55;

  /* ---------------- 작은 유틸 ---------------- */
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smoothstep(a, b, x) { var t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function rgbToHsv(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    var mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn, h = 0;
    if (d > 0) {
      if (mx === r) h = ((g - b) / d) % 6;
      else if (mx === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60; if (h < 0) h += 360;
    }
    return [h, mx === 0 ? 0 : d / mx, mx];
  }
  function josa(word, withB, withoutB) {
    var ch = String(word || "").slice(-1);
    var code = ch.charCodeAt(0);
    if (code < 0xAC00 || code > 0xD7A3) return withoutB;
    return ((code - 0xAC00) % 28) > 0 ? withB : withoutB;
  }
  function loadImg(src) {
    return new Promise(function (res) {
      var im = new Image();
      im.onload = function () { res(im); };
      im.onerror = function () { res(null); };
      im.src = src;
    });
  }
  function svgToImage(svg) {
    return new Promise(function (res) {
      var im = new Image();
      im.onload = function () { res(im); };
      im.onerror = function () { res(null); };
      im.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
    });
  }
  function $(id) { return document.getElementById(id); }

  /* ---------------- 카탈로그 ---------------- */
  var FURNITURE = [
    { key: "pinecone_candle", name: "솔방울 촛불", asset: "assets/decorations/shop-pinecone-candle-wc.webp", w: 421, h: 512, worldH: 1.24 },
    { key: "watering_can", name: "청록 물뿌리개", asset: "assets/decorations/shop-watering-can-wc.webp", w: 512, h: 392, worldH: 0.86 },
    { key: "bird_bath", name: "참새 목욕 그릇", asset: "assets/decorations/shop-bird-bath-wc.webp", w: 453, h: 512, worldH: 1.34 },
    { key: "swing_bench", name: "그네 나무 벤치", asset: "assets/decorations/shop-swing-bench-wc.webp", w: 454, h: 512, worldH: 1.98 },
    { key: "birch_tea_table", name: "자작나무 티 테이블", asset: "assets/decorations/shop-birch-tea-table-wc.webp", w: 512, h: 508, worldH: 1.5 },
    { key: "straw_parasol", name: "밀짚 파라솔", asset: "assets/decorations/shop-straw-parasol-wc.webp", w: 510, h: 512, worldH: 1.98 },
    { key: "rope_hammock", name: "나무 그늘 해먹", asset: "assets/decorations/shop-rope-hammock-wc.webp", w: 512, h: 300, worldH: 1.14 },
    { key: "moss_arch_gate", name: "이끼 달빛 아치문", asset: "assets/decorations/shop-moss-arch-gate-wc.webp", w: 512, h: 483, worldH: 2.34 },
    { key: "pond_bridge", name: "작은 연못과 나뭇다리", asset: "assets/decorations/shop-pond-bridge-wc.webp", w: 512, h: 299, worldH: 1.24 },
    { key: "glass_greenhouse", name: "작은 유리 온실", asset: "assets/decorations/shop-glass-greenhouse-wc.webp", w: 512, h: 461, worldH: 2.78 }
  ];
  var FURN_BY_KEY = {};
  FURNITURE.forEach(function (f) { FURN_BY_KEY[f.key] = f; });

  var TREES = [
    { file: "tree_12.webp", w: 451, h: 512, x: -5.15, z: -2.3, hh: 3.6, phase: 0.3 },
    { file: "tree_14.webp", w: 394, h: 512, x: -3.3, z: -4.75, hh: 3.35, phase: 1.4 },
    { file: "tree_09.webp", w: 356, h: 416, x: -0.25, z: -5.4, hh: 3.9, phase: 2.2 },
    { file: "tree_13.webp", w: 320, h: 512, x: 3.0, z: -4.8, hh: 3.45, phase: 3.1 },
    { file: "tree_11.webp", w: 401, h: 512, x: 5.2, z: -2.15, hh: 3.25, phase: 4.0 },
    { file: "tree_06.webp", w: 246, h: 320, x: 5.45, z: 0.45, hh: 2.75, phase: 5.2 },
    { file: "tree_05.webp", w: 296, h: 320, x: -5.4, z: 0.55, hh: 2.9, phase: 0.9 },
    { file: "tree_04.webp", w: 233, h: 320, x: -2.25, z: 4.25, hh: 1.5, phase: 2.7 },
    { file: "tree_01.webp", w: 200, h: 224, x: 2.15, z: 4.3, hh: 1.3, phase: 1.1 },
    { file: "tree_03.webp", w: 137, h: 224, x: 4.75, z: 2.2, hh: 1.35, phase: 3.6 }
  ];

  var DEFAULT_PLACED = [
    { k: "glass_greenhouse", x: -3.45, z: -2.35 },
    { k: "moss_arch_gate", x: -0.55, z: -4.0 },
    { k: "swing_bench", x: 2.15, z: -3.5 },
    { k: "birch_tea_table", x: 2.55, z: -1.05 },
    { k: "pond_bridge", x: 1.05, z: 1.85 },
    { k: "pinecone_candle", x: -2.3, z: -0.5 },
    { k: "bird_bath", x: -0.95, z: -2.15 }
  ];
  var CHAR_START = { x: 0.25, z: 0.0 };

  var OUTFIT_OPTS = {
    hat: [
      { id: "cone", name: "초록 고깔" },
      { id: "wreath", name: "벚꽃 화관" },
      { id: "beret", name: "베레모" },
      { id: "straw", name: "밀짚모자" }
    ],
    cloak: [
      { id: "sage", name: "세이지 그린" },
      { id: "pink", name: "벚꽃 핑크" },
      { id: "butter", name: "버터 옐로" },
      { id: "navy", name: "밤하늘 네이비" }
    ],
    prop: [
      { id: "lantern", name: "작은 랜턴" },
      { id: "candle", name: "솔방울 촛불" },
      { id: "can", name: "청록 물뿌리개" },
      { id: "bouquet", name: "꽃다발" }
    ]
  };
  function optName(cat, id) {
    var list = OUTFIT_OPTS[cat] || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i].name;
    return id;
  }

  var CLOAK_RGB = { sage: [143, 169, 138], pink: [233, 160, 180], butter: [238, 201, 110], navy: [63, 77, 125] };
  var CLOAK_PAL = {
    sage: { base: "#9db894", dark: "#7c9a78", light: "#c2d6b8", line: "#6b7f66" },
    pink: { base: "#eaa9bb", dark: "#d2879c", light: "#f9cbd7", line: "#a8707e" },
    butter: { base: "#efd080", dark: "#dcb45f", light: "#f9e8b4", line: "#a98c4a" },
    navy: { base: "#55639a", dark: "#3f4d7d", light: "#7c88b8", line: "#39435f" }
  };
  var CLOAK_POLY = [
    [52, 192], [70, 170], [108, 186], [128, 212], [158, 220], [186, 216], [214, 228], [246, 250],
    [292, 258], [292, 304], [254, 320], [246, 374], [238, 414], [205, 442], [150, 454], [105, 448],
    [46, 430], [18, 394], [14, 320], [26, 258]
  ];

  /* ---------------- 저장 상태 ---------------- */
  function defaultState() {
    return {
      v: 1,
      placed: DEFAULT_PLACED.map(function (p, i) { return { id: "d" + i, k: p.k, x: p.x, z: p.z }; }),
      outfit: { hat: "cone", cloak: "sage", prop: "lantern" },
      mannequin: { set: false, hat: "cone", cloak: "sage", prop: "lantern" },
      cheers: 0
    };
  }
  function hasOpt(cat, id) {
    var list = OUTFIT_OPTS[cat] || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return true;
    return false;
  }
  function sanitizeState(raw) {
    var st = defaultState();
    if (!raw || typeof raw !== "object") return st;
    if (Array.isArray(raw.placed)) {
      st.placed = [];
      raw.placed.forEach(function (p, i) {
        if (!p || !FURN_BY_KEY[p.k]) return;
        var x = Number(p.x), z = Number(p.z);
        if (!isFinite(x) || !isFinite(z)) return;
        st.placed.push({ id: "s" + i + "_" + p.k, k: p.k, x: clamp(x, -PLACE_R, PLACE_R), z: clamp(z, -PLACE_R, PLACE_R) });
      });
    }
    if (raw.outfit) {
      if (hasOpt("hat", raw.outfit.hat)) st.outfit.hat = raw.outfit.hat;
      if (hasOpt("cloak", raw.outfit.cloak)) st.outfit.cloak = raw.outfit.cloak;
      if (hasOpt("prop", raw.outfit.prop)) st.outfit.prop = raw.outfit.prop;
    }
    if (raw.mannequin && raw.mannequin.set) {
      st.mannequin = {
        set: true,
        hat: hasOpt("hat", raw.mannequin.hat) ? raw.mannequin.hat : st.outfit.hat,
        cloak: hasOpt("cloak", raw.mannequin.cloak) ? raw.mannequin.cloak : st.outfit.cloak,
        prop: hasOpt("prop", raw.mannequin.prop) ? raw.mannequin.prop : st.outfit.prop
      };
    }
    st.cheers = clamp(Number(raw.cheers) || 0, 0, 99999);
    return st;
  }
  function loadState() {
    try {
      var raw = window.localStorage.getItem(STORE_KEY);
      if (!raw) return defaultState();
      return sanitizeState(JSON.parse(raw));
    } catch (e) { return defaultState(); }
  }
  var saveTimer = 0;
  function saveState() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      try {
        window.localStorage.setItem(STORE_KEY, JSON.stringify({
          v: 1, placed: state.placed.map(function (p) { return { k: p.k, x: +p.x.toFixed(2), z: +p.z.toFixed(2) }; }),
          outfit: state.outfit, mannequin: state.mannequin, cheers: state.cheers
        }));
      } catch (e) { /* 저장소가 막힌 환경은 이번 세션만 유지 */ }
    }, 60);
  }
  var state = loadState();
  var idSeq = 100;

  /* ---------------- 캐릭터/마네킹 스프라이트 합성 ---------------- */
  var srcImg = null, srcData = null;
  var cloakMask = null, hatKill = null, keepMask = null;
  var baseCache = {};
  var hatImgs = {};          // 캐릭터용 (wreath/beret/straw) — 296×560 좌표 그대로
  var manHatImgs = {};       // 마네킹용 (cone/wreath/beret/straw) — 마네킹 머리에 맞게 변환
  var manCloakImgs = {};     // 마네킹 망토 오버레이 (4색)
  var manBaseImg = null, manArmImg = null;
  var bouquetImg = null;
  var furnImgs = {};         // key → HTMLImageElement (소품 합성에도 재사용)

  function pointInPoly(px, py, poly) {
    var inside = false;
    for (var i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      var xi = poly[i][0], yi = poly[i][1], xj = poly[j][0], yj = poly[j][1];
      if (((yi > py) !== (yj > py)) && (px < (xj - xi) * (py - yi) / (yj - yi) + xi)) inside = !inside;
    }
    return inside;
  }

  function prepareSource(img) {
    var c = document.createElement("canvas");
    c.width = SRC_W; c.height = SRC_H;
    var cx = c.getContext("2d", { willReadFrequently: true });
    cx.drawImage(img, 0, 0, SRC_W, SRC_H);
    srcData = cx.getImageData(0, 0, SRC_W, SRC_H);
    var d = srcData.data, N = SRC_W * SRC_H;
    cloakMask = new Uint8Array(N);
    hatKill = new Uint8Array(N);
    keepMask = new Uint8Array(N);
    var x, y, i, p;
    /* 1) 초록 고깔(머리 위) 제거 마스크 — 머리카락·얼굴(살색/갈색)은 보존 */
    for (y = 0; y < 200; y++) {
      for (x = 0; x < 245; x++) {
        i = y * SRC_W + x; p = i * 4;
        if (d[p + 3] <= 8) continue;
        var hsv = rgbToHsv(d[p], d[p + 1], d[p + 2]);
        if (hsv[0] >= 42 && hsv[0] <= 175 && hsv[1] > 0.08 && hsv[2] > 0.18) hatKill[i] = 1;
      }
    }
    /* 2) 망토(노란 천) 색조 변환 영역 */
    for (y = 0; y < SRC_H; y++) {
      for (x = 0; x < SRC_W; x++) {
        i = y * SRC_W + x;
        if (d[i * 4 + 3] <= 8) continue;
        if (pointInPoly(x, y, CLOAK_POLY)) cloakMask[i] = 1;
      }
    }
    /* 3) 모자 제거 뒤 본체와 이어진 픽셀만 유지(가장 큰 연결 요소 = 몸통) */
    var stack = new Int32Array(N);
    var sp = 0;
    var start = 330 * SRC_W + 150;
    if (d[start * 4 + 3] > 16) {
      keepMask[start] = 1; stack[sp++] = start;
      while (sp > 0) {
        var cur = stack[--sp];
        var cxx = cur % SRC_W, cyy = (cur / SRC_W) | 0;
        var nb = [cur - 1, cur + 1, cur - SRC_W, cur + SRC_W];
        for (var k = 0; k < 4; k++) {
          var n = nb[k];
          if (n < 0 || n >= N) continue;
          if (k === 0 && cxx === 0) continue;
          if (k === 1 && cxx === SRC_W - 1) continue;
          if (keepMask[n] || hatKill[n]) continue;
          if (d[n * 4 + 3] <= 16) continue;
          keepMask[n] = 1; stack[sp++] = n;
        }
      }
    } else {
      keepMask.fill(1);
    }
  }

  function getBaseCanvas(removeHat, removeLantern, cloak) {
    var key = (removeHat ? "h" : "H") + (removeLantern ? "l" : "L") + cloak;
    if (baseCache[key]) return baseCache[key];
    var out = new ImageData(new Uint8ClampedArray(srcData.data), SRC_W, SRC_H);
    var d = out.data;
    var tgt = CLOAK_RGB[cloak] || CLOAK_RGB.sage;
    for (var y = 0; y < SRC_H; y++) {
      for (var x = 0; x < SRC_W; x++) {
        var i = y * SRC_W + x, p = i * 4;
        var a = d[p + 3];
        if (a <= 0) continue;
        if (removeHat && !keepMask[i]) { d[p + 3] = 0; continue; }
        if (removeLantern) {
          if (x >= 233 && y >= 290) { d[p + 3] = 0; continue; }
          if (x >= 230 && y >= 281 && y < 290) {
            var hs = rgbToHsv(d[p], d[p + 1], d[p + 2]);
            if (!(hs[0] >= 18 && hs[0] <= 40 && hs[1] < 0.45 && hs[2] > 0.78)) { d[p + 3] = 0; continue; }
          }
        }
        if (cloakMask[i] && !(x >= 236 && y >= 288)) {
          var r = d[p], g = d[p + 1], b = d[p + 2];
          var hsv = rgbToHsv(r, g, b);
          var h = hsv[0], s = hsv[1], v = hsv[2];
          var w = smoothstep(27, 33, h) * (1 - smoothstep(58, 66, h)) * smoothstep(0.12, 0.24, s) * smoothstep(0.38, 0.52, v);
          if (h < 35 && s < 0.47 && v > 0.76) w = 0;   // 손(살색)은 망토 색을 입히지 않음
          if (w > 0) {
            var L = 0.299 * r + 0.587 * g + 0.114 * b, k = L / 198;
            var nr = Math.min(255, tgt[0] * k), ng = Math.min(255, tgt[1] * k), nb = Math.min(255, tgt[2] * k);
            d[p] = r * (1 - w) + nr * w;
            d[p + 1] = g * (1 - w) + ng * w;
            d[p + 2] = b * (1 - w) + nb * w;
          }
        }
      }
    }
    var c = document.createElement("canvas");
    c.width = SRC_W; c.height = SRC_H;
    c.getContext("2d").putImageData(out, 0, 0);
    baseCache[key] = c;
    return c;
  }

  /* ---------------- SVG 아트 (모자·꽃다발·마네킹) ---------------- */
  var SVG_DEFS =
    "<defs>" +
    '<radialGradient id="petalP" cx="50%" cy="42%" r="62%"><stop offset="0" stop-color="#fff2f6"/><stop offset=".55" stop-color="#ffc4d8"/><stop offset="1" stop-color="#ec84a8"/></radialGradient>' +
    '<radialGradient id="petalW" cx="50%" cy="42%" r="62%"><stop offset="0" stop-color="#ffffff"/><stop offset=".6" stop-color="#fff3e6"/><stop offset="1" stop-color="#f2d3b8"/></radialGradient>' +
    '<linearGradient id="leafG" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#b6d398"/><stop offset="1" stop-color="#6f9a5f"/></linearGradient>' +
    '<radialGradient id="beretG" cx="38%" cy="30%" r="78%"><stop offset="0" stop-color="#e37e91"/><stop offset=".55" stop-color="#c9586b"/><stop offset="1" stop-color="#a03e55"/></radialGradient>' +
    '<radialGradient id="strawG" cx="45%" cy="38%" r="72%"><stop offset="0" stop-color="#f8e5b4"/><stop offset=".6" stop-color="#ecd08f"/><stop offset="1" stop-color="#d2ab65"/></radialGradient>' +
    '<linearGradient id="crownG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f8e6b8"/><stop offset=".6" stop-color="#edd190"/><stop offset="1" stop-color="#d7b16c"/></linearGradient>' +
    '<linearGradient id="coneG" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#a9c58e"/><stop offset=".55" stop-color="#86a873"/><stop offset="1" stop-color="#678a5b"/></linearGradient>' +
    "</defs>";

  function flowerMarkup(cx, cy, r, rot, pal) {
    var s = '<g transform="translate(' + cx + " " + cy + ") rotate(" + rot + ')">';
    for (var i = 0; i < 5; i++) {
      s += '<ellipse cx="0" cy="' + (-r * 0.5).toFixed(1) + '" rx="' + (r * 0.36).toFixed(1) + '" ry="' + (r * 0.52).toFixed(1) +
        '" fill="url(#petal' + pal + ')" stroke="#d47f9c" stroke-width="1.1" transform="rotate(' + (i * 72) + ')"/>';
    }
    s += '<circle r="' + (r * 0.24).toFixed(1) + '" fill="#ffe28e" stroke="#d9a94a" stroke-width="1"/>';
    for (var j = 0; j < 5; j++) {
      var a = j * 72 * Math.PI / 180;
      s += '<circle cx="' + (Math.cos(a) * r * 0.14).toFixed(1) + '" cy="' + (Math.sin(a) * r * 0.14).toFixed(1) + '" r="1.2" fill="#c9862e"/>';
    }
    return s + "</g>";
  }
  function leafMarkup(x, y, rot, ry, rx) {
    return '<ellipse cx="' + x + '" cy="' + y + '" rx="' + rx + '" ry="' + ry + '" transform="rotate(' + rot + " " + x + " " + y +
      ')" fill="url(#leafG)" stroke="#5f8a55" stroke-width="1.1"/>';
  }

  function wreathBody() {
    var s = '<path d="M98 134 C 118 110, 140 95, 165 89 C 190 84, 216 93, 236 114" fill="none" stroke="#7fa36a" stroke-width="5" stroke-linecap="round"/>';
    var leaves = [[110, 122, -55, 7, 3.2], [128, 105, -38, 7, 3.2], [150, 91, -16, 7.5, 3.3], [176, 83, 0, 7.5, 3.3], [200, 86, 24, 7, 3.2],
      [220, 97, 52, 7, 3.2], [234, 114, 78, 6.5, 3], [140, 99, 28, 6.5, 2.8], [188, 85, -28, 6.5, 2.8], [210, 92, 10, 6.5, 2.8]];
    for (var i = 0; i < leaves.length; i++) s += leafMarkup(leaves[i][0], leaves[i][1], leaves[i][2], leaves[i][3], leaves[i][4]);
    s += '<path d="M230 116 C 237 138, 239 158, 231 179" fill="none" stroke="#ef8fb1" stroke-width="6" stroke-linecap="round"/>';
    s += '<path d="M235 114 C 248 132, 253 151, 251 170" fill="none" stroke="#f7b0c8" stroke-width="6" stroke-linecap="round"/>';
    var fl = [[106, 126, 11, 10, "P"], [126, 108, 13, 40, "P"], [150, 95, 12, 15, "W"], [175, 88, 14, 30, "P"],
      [199, 92, 11, 60, "P"], [219, 101, 13, 20, "W"], [233, 114, 10, 45, "P"]];
    for (var k = 0; k < fl.length; k++) s += flowerMarkup(fl[k][0], fl[k][1], fl[k][2], fl[k][3], fl[k][4]);
    s += '<circle cx="94" cy="142" r="5" fill="#f498b5" stroke="#d47f9c" stroke-width="1.2"/>';
    s += '<circle cx="243" cy="125" r="5" fill="#f7b0c8" stroke="#d47f9c" stroke-width="1.2"/>';
    return s;
  }
  function beretBody() {
    return '<g transform="rotate(-10 160 72)">' +
      '<ellipse cx="158" cy="64" rx="72" ry="43" fill="url(#beretG)" stroke="#7a2f45" stroke-width="3.2"/>' +
      '<ellipse cx="126" cy="48" rx="27" ry="12" fill="#ffffff" opacity=".16" transform="rotate(-18 126 48)"/>' +
      '<ellipse cx="192" cy="80" rx="34" ry="13" fill="#8c3349" opacity=".28" transform="rotate(8 192 80)"/>' +
      '<path d="M92 82 C 116 100, 204 102, 228 80 C 222 108, 100 110, 92 82 Z" fill="#a34059" stroke="#7a2f45" stroke-width="2.6" stroke-linejoin="round"/>' +
      '<path d="M155 22 C 152 14, 158 8, 166 11" fill="none" stroke="#7a2f45" stroke-width="4" stroke-linecap="round"/>' +
      "</g>";
  }
  function strawBody() {
    var radial = "";
    for (var i = 0; i < 36; i++) {
      var a = i * 10 * Math.PI / 180;
      var x1 = 163 + Math.cos(a) * 40, y1 = 96 + Math.sin(a) * 10;
      var x2 = 163 + Math.cos(a) * 110, y2 = 96 + Math.sin(a) * 27;
      radial += '<line x1="' + x1.toFixed(1) + '" y1="' + y1.toFixed(1) + '" x2="' + x2.toFixed(1) + '" y2="' + y2.toFixed(1) + '"/>';
    }
    return '<defs><clipPath id="brimClip"><ellipse cx="163" cy="93" rx="111" ry="27"/></clipPath></defs>' +
      '<ellipse cx="163" cy="97" rx="111" ry="27" fill="#c69d5b"/>' +
      '<ellipse cx="163" cy="93" rx="111" ry="27" fill="url(#strawG)" stroke="#8a6a3d" stroke-width="3"/>' +
      '<g clip-path="url(#brimClip)" stroke="#c39a58" stroke-width="1.5" opacity=".6">' + radial + "</g>" +
      '<path d="M103 91 C 104 56, 130 34, 163 34 C 196 34, 222 56, 223 91 C 198 105, 128 105, 103 91 Z" fill="url(#crownG)" stroke="#8a6a3d" stroke-width="3" stroke-linejoin="round"/>' +
      '<path d="M104 90 C 130 104, 196 104, 222 90 L 221 81 C 196 95, 130 95, 105 81 Z" fill="#7fb1a2" stroke="#5d8a7d" stroke-width="2"/>' +
      '<path d="M214 84 C 228 78, 238 86, 230 96 C 224 102, 216 98, 214 90 Z" fill="#7fb1a2" stroke="#5d8a7d" stroke-width="2"/>' +
      '<path d="M216 92 C 210 100, 204 108, 200 116" fill="none" stroke="#5d8a7d" stroke-width="5" stroke-linecap="round"/>';
  }
  function coneBody() {
    return '<path d="M58 148 C 68 124, 84 98, 102 66 C 118 38, 138 22, 158 12 C 150 30, 154 40, 172 44 C 202 50, 226 78, 238 118 C 216 140, 156 154, 100 154 C 80 154, 66 152, 58 148 Z" fill="url(#coneG)" stroke="#4f6d3d" stroke-width="3" stroke-linejoin="round"/>' +
      '<path d="M100 154 C 120 122, 140 82, 158 36" fill="none" stroke="#5d7d50" stroke-width="2.4" opacity=".6"/>' +
      '<path d="M176 44 C 168 70, 168 104, 178 136" fill="none" stroke="#5d7d50" stroke-width="2.4" opacity=".5"/>';
  }
  function bouquetBody() {
    var s = "";
    s += '<g stroke="#6f9a5f" stroke-width="4" stroke-linecap="round" fill="none">' +
      '<path d="M258 288 C 250 268, 240 250, 224 232"/><path d="M258 288 C 254 264, 250 244, 244 222"/>' +
      '<path d="M258 288 C 258 266, 260 246, 262 224"/><path d="M258 288 C 264 270, 272 252, 282 238"/></g>';
    s += '<path d="M258 296 C 240 284, 208 262, 190 242 C 196 222, 214 208, 236 204 C 256 222, 266 250, 268 276 Z" fill="#ecd9b2" stroke="#a98a5c" stroke-width="2.6" stroke-linejoin="round"/>';
    s += '<path d="M203 244 C 224 246, 246 258, 262 282" fill="none" stroke="#cfb282" stroke-width="2.2"/>';
    s += '<path d="M250 286 C 238 276, 230 282, 236 292 C 242 298, 250 294, 252 288 Z" fill="#f29bb8" stroke="#c96f8d" stroke-width="1.8"/>';
    s += '<path d="M254 288 C 266 280, 274 288, 268 298 C 262 302, 254 296, 252 290 Z" fill="#f29bb8" stroke="#c96f8d" stroke-width="1.8"/>';
    s += leafMarkup(198, 224, -52, 12, 5.5) + leafMarkup(232, 200, 6, 12, 5.5) + leafMarkup(270, 216, 48, 12, 5.5) + leafMarkup(214, 236, -20, 10, 5);
    var fl = [[204, 236, 13, 10, "P"], [224, 212, 14, 35, "W"], [246, 206, 15, 20, "P"], [266, 224, 13, 50, "W"], [250, 232, 12, 12, "P"], [278, 238, 10, 40, "P"]];
    for (var k = 0; k < fl.length; k++) s += flowerMarkup(fl[k][0], fl[k][1], fl[k][2], fl[k][3], fl[k][4]);
    return s;
  }
  function svgDoc(body) {
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 296 560" width="296" height="560">' + SVG_DEFS + body + "</svg>";
  }
  function hatBody(key) {
    if (key === "wreath") return wreathBody();
    if (key === "beret") return beretBody();
    if (key === "straw") return strawBody();
    return coneBody();
  }
  function hatSvgWithTransform(key, tx, ty, sc) {
    return svgDoc('<g transform="translate(' + tx + " " + ty + ") scale(" + sc + ')">' + hatBody(key) + "</g>");
  }

  function mannequinDefs() {
    return "<defs>" +
      '<linearGradient id="mWood" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f2d9ae"/><stop offset=".55" stop-color="#ddbb8a"/><stop offset="1" stop-color="#c39b68"/></linearGradient>' +
      '<radialGradient id="mHead" cx="40%" cy="32%" r="75%"><stop offset="0" stop-color="#f7e2bd"/><stop offset=".6" stop-color="#e3c293"/><stop offset="1" stop-color="#c79f6c"/></radialGradient>' +
      "</defs>";
  }
  function mannequinBaseSvg() {
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 296 560" width="296" height="560">' + mannequinDefs() +
      /* 받침대 */
      '<path d="M70 522 L70 508 A78 17 0 0 0 226 508 L226 522 A78 17 0 0 1 70 522 Z" fill="#c69c6b" stroke="#7a5a3a" stroke-width="3"/>' +
      '<ellipse cx="148" cy="508" rx="78" ry="17" fill="url(#mWood)" stroke="#7a5a3a" stroke-width="3"/>' +
      /* 다리 */
      '<path d="M120 424 L113 506 L131 506 L134 424 Z" fill="url(#mWood)" stroke="#7a5a3a" stroke-width="3" stroke-linejoin="round"/>' +
      '<path d="M162 424 L165 506 L183 506 L176 424 Z" fill="url(#mWood)" stroke="#7a5a3a" stroke-width="3" stroke-linejoin="round"/>' +
      /* 몸통 */
      '<path d="M100 288 C 100 266, 122 252, 148 252 C 174 252, 196 266, 196 288 C 196 320, 178 338, 172 362 C 168 386, 188 400, 194 424 C 170 440, 126 440, 102 424 C 108 400, 128 386, 124 362 C 118 338, 100 320, 100 288 Z" fill="url(#mWood)" stroke="#7a5a3a" stroke-width="3.2" stroke-linejoin="round"/>' +
      '<path d="M126 362 C 140 370, 156 370, 170 362" fill="none" stroke="#b08a5c" stroke-width="2.6" opacity=".75"/>' +
      /* 왼팔 */
      '<g stroke-linecap="round" fill="none"><path d="M100 294 C 88 322, 84 352, 88 378" stroke="#7a5a3a" stroke-width="15"/><path d="M100 294 C 88 322, 84 352, 88 378" stroke="#e2c091" stroke-width="9"/></g>' +
      '<circle cx="99" cy="292" r="11" fill="url(#mWood)" stroke="#7a5a3a" stroke-width="3"/>' +
      '<circle cx="88" cy="381" r="9" fill="url(#mWood)" stroke="#7a5a3a" stroke-width="3"/>' +
      /* 목 */
      '<rect x="140" y="236" width="16" height="22" rx="6" fill="url(#mWood)" stroke="#7a5a3a" stroke-width="3"/>' +
      /* 머리 */
      '<ellipse cx="148" cy="204" rx="36" ry="43" fill="url(#mHead)" stroke="#7a5a3a" stroke-width="3.2"/>' +
      '<path d="M128 178 C 138 171, 158 171, 168 178" fill="none" stroke="#c9a271" stroke-width="2" opacity=".6"/>' +
      '<ellipse cx="127" cy="214" rx="7" ry="4.4" fill="#f1a3a8" opacity=".55"/>' +
      '<ellipse cx="169" cy="214" rx="7" ry="4.4" fill="#f1a3a8" opacity=".55"/>' +
      '<circle cx="137" cy="205" r="3.5" fill="#5d4430"/><circle cx="159" cy="205" r="3.5" fill="#5d4430"/>' +
      '<path d="M141 219 C 145 224, 151 224, 155 219" fill="none" stroke="#7a5a3a" stroke-width="2.6" stroke-linecap="round"/>' +
      "</svg>";
  }
  function mannequinArmSvg() {
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 296 560" width="296" height="560">' + mannequinDefs() +
      '<g stroke-linecap="round" fill="none"><path d="M196 294 C 206 318, 212 344, 216 368" stroke="#7a5a3a" stroke-width="15"/><path d="M196 294 C 206 318, 212 344, 216 368" stroke="#e2c091" stroke-width="9"/></g>' +
      '<circle cx="197" cy="292" r="11" fill="url(#mWood)" stroke="#7a5a3a" stroke-width="3"/>' +
      '<circle cx="217" cy="371" r="9.5" fill="url(#mWood)" stroke="#7a5a3a" stroke-width="3"/>' +
      "</svg>";
  }
  function mannequinCloakSvg(cloak) {
    var pal = CLOAK_PAL[cloak] || CLOAK_PAL.sage;
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 296 560" width="296" height="560">' +
      '<defs><linearGradient id="mcG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + pal.light + '"/><stop offset=".45" stop-color="' + pal.base + '"/><stop offset="1" stop-color="' + pal.dark + '"/></linearGradient>' +
      '<radialGradient id="mcFold" cx="50%" cy="30%" r="70%"><stop offset="0" stop-color="#ffffff" stop-opacity=".22"/><stop offset="1" stop-color="#000000" stop-opacity=".10"/></radialGradient></defs>' +
      '<path d="M148 246 C 178 246, 202 264, 210 294 L 234 428 C 196 448, 100 448, 62 428 L 86 294 C 94 264, 118 246, 148 246 Z" fill="url(#mcG)" stroke="' + pal.line + '" stroke-width="3" stroke-linejoin="round"/>' +
      '<path d="M148 246 C 178 246, 202 264, 210 294 L 234 428 C 196 448, 100 448, 62 428 L 86 294 C 94 264, 118 246, 148 246 Z" fill="url(#mcFold)"/>' +
      '<g fill="none" stroke="' + pal.dark + '" stroke-width="2.6" stroke-linecap="round" opacity=".65">' +
      '<path d="M122 302 C 114 342, 106 392, 102 434"/><path d="M172 302 C 180 342, 188 392, 194 434"/><path d="M147 308 C 145 352, 147 398, 149 440"/></g>' +
      '<path d="M114 264 C 122 240, 174 240, 182 264 C 172 282, 124 282, 114 264 Z" fill="' + pal.base + '" stroke="' + pal.line + '" stroke-width="2.8"/>' +
      '<path d="M128 264 C 138 253, 158 253, 168 264" fill="none" stroke="' + pal.dark + '" stroke-width="2.4" stroke-linecap="round"/>' +
      '<circle cx="148" cy="286" r="5" fill="#f7e6c2" stroke="' + pal.line + '" stroke-width="2"/>' +
      "</svg>";
  }

  /* 캐릭터/마네킹 캔버스 */
  var charCanvas = null, charCtx = null, charTex = null;
  var manCanvas = null, manCtx = null, manTex = null;

  function drawPropInto(ctx, prop, targetX, targetY, sc) {
    ctx.save();
    ctx.translate(targetX, targetY);
    ctx.scale(sc, sc);
    ctx.translate(-258, -284);
    if (prop === "lantern") {
      if (srcImg) ctx.drawImage(srcImg, 230, 282, 66, 130, 230, 282, 66, 130);
    } else if (prop === "candle") {
      var ci = furnImgs.pinecone_candle;
      if (ci) ctx.drawImage(ci, 206, 282, 86, 104);
    } else if (prop === "can") {
      var wi = furnImgs.watering_can;
      if (wi) ctx.drawImage(wi, 186, 300, 104, 79.6);
    } else if (prop === "bouquet" && bouquetImg) {
      ctx.drawImage(bouquetImg, 0, 0, SRC_W, SRC_H);
    }
    ctx.restore();
  }

  function drawCharacterSprite(outfit) {
    if (!charCtx) return;
    var removeHat = outfit.hat !== "cone";
    var removeLantern = outfit.prop !== "lantern";
    charCtx.clearRect(0, 0, SRC_W, SRC_H);
    charCtx.drawImage(getBaseCanvas(removeHat, removeLantern, outfit.cloak), 0, 0);
    if (removeHat && hatImgs[outfit.hat]) charCtx.drawImage(hatImgs[outfit.hat], 0, 0, SRC_W, SRC_H);
    if (removeLantern) drawPropInto(charCtx, outfit.prop, 258, 284, 1);
    if (charTex) charTex.needsUpdate = true;
  }

  function drawMannequinSprite(man) {
    if (!manCtx) return;
    manCtx.clearRect(0, 0, SRC_W, SRC_H);
    if (manBaseImg) manCtx.drawImage(manBaseImg, 0, 0, SRC_W, SRC_H);
    if (man && man.set) {
      if (manCloakImgs[man.cloak]) manCtx.drawImage(manCloakImgs[man.cloak], 0, 0, SRC_W, SRC_H);
      if (manArmImg) manCtx.drawImage(manArmImg, 0, 0, SRC_W, SRC_H);
      if (manHatImgs[man.hat]) manCtx.drawImage(manHatImgs[man.hat], 0, 0, SRC_W, SRC_H);
      drawPropInto(manCtx, man.prop, 217, 371, 0.72);
    }
    if (manTex) manTex.needsUpdate = true;
  }

  /* ---------------- 텍스처 생성 ---------------- */
  var THREE = window.THREE;
  var renderer, scene, camera, canvasEl;
  var billboards = [], pickables = [], items = [], trees = [], petals = [], sparkles = [];
  var shadowTex, footTex, petalTex, sparkTex, glowTex, ringGeo;
  var camDist = 20, camTX = 0, camTY = 1.05, camTZ = -0.35;
  var lift = 0, liftTarget = 0;

  function makeCanvasTex(size, draw) {
    var c = document.createElement("canvas");
    c.width = size; c.height = size;
    draw(c.getContext("2d"), size);
    var t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  function makeShadowTex() {
    return makeCanvasTex(128, function (ctx, s) {
      var g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
      g.addColorStop(0, "rgba(34,62,44,0.62)");
      g.addColorStop(0.55, "rgba(34,62,44,0.34)");
      g.addColorStop(1, "rgba(34,62,44,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, s, s);
    });
  }
  function makeGlowTex() {
    return makeCanvasTex(128, function (ctx, s) {
      var g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
      g.addColorStop(0, "rgba(255,238,170,0.9)");
      g.addColorStop(0.5, "rgba(255,224,150,0.42)");
      g.addColorStop(1, "rgba(255,224,150,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, s, s);
    });
  }
  function makeFootTex() {
    return makeCanvasTex(64, function (ctx, s) {
      ctx.fillStyle = "rgba(255,255,255,0.95)";
      /* 작은 발자국 두 개 (왼발·오른발) */
      ctx.beginPath();
      ctx.ellipse(21, 30, 6.5, 10, -0.28, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(43, 36, 6.5, 10, 0.28, 0, Math.PI * 2);
      ctx.fill();
    });
  }
  function makePetalTex() {
    return makeCanvasTex(64, function (ctx, s) {
      var g = ctx.createRadialGradient(28, 22, 2, 32, 32, 30);
      g.addColorStop(0, "#fff2f6");
      g.addColorStop(0.55, "#ffc6da");
      g.addColorStop(1, "#ee8fb0");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(32, 6);
      ctx.bezierCurveTo(52, 14, 56, 38, 32, 58);
      ctx.bezierCurveTo(8, 38, 12, 14, 32, 6);
      ctx.fill();
    });
  }
  function makeSparkTex() {
    return makeCanvasTex(64, function (ctx, s) {
      ctx.translate(32, 32);
      var g = ctx.createRadialGradient(0, 0, 0, 0, 0, 30);
      g.addColorStop(0, "rgba(255,255,236,1)");
      g.addColorStop(0.35, "rgba(255,240,178,0.85)");
      g.addColorStop(1, "rgba(255,240,178,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      for (var i = 0; i < 8; i++) {
        var a = i * Math.PI / 4;
        var r = i % 2 === 0 ? 30 : 9;
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
    });
  }

  function worldToTex(x, z, size) {
    return [(x / (PARK_R * 2) + 0.5) * size, (z / (PARK_R * 2) + 0.5) * size];
  }
  function makeGroundTex() {
    var S = 1024;
    var c = document.createElement("canvas");
    c.width = S; c.height = S;
    var ctx = c.getContext("2d");
    var rnd = mulberry32(20270101);
    /* 잔디 베이스 — 가운데가 밝은 수채화 초록 */
    var g = ctx.createRadialGradient(S * 0.46, S * 0.46, S * 0.05, S * 0.5, S * 0.5, S * 0.52);
    g.addColorStop(0, "#c6e4ac");
    g.addColorStop(0.55, "#b3d89a");
    g.addColorStop(1, "#97c485");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, S, S);
    /* 수채화 번짐 얼룩 */
    for (var i = 0; i < 300; i++) {
      var x = rnd() * S, y = rnd() * S, r = 20 + rnd() * 120;
      var light = rnd() > 0.5;
      var rg = ctx.createRadialGradient(x, y, 0, x, y, r);
      rg.addColorStop(0, light ? "rgba(224,243,196,0.16)" : "rgba(110,164,104,0.14)");
      rg.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = rg;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
    /* 오솔길 — 앞(width bottom)에서 아치문 앞으로 살랑 휘어지는 크림빛 흙길 */
    function pathStroke(w, color, alpha) {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = color;
      ctx.lineWidth = w;
      ctx.lineCap = "round";
      ctx.beginPath();
      var p0 = worldToTex(0.55, 5.8, S);
      var c1 = worldToTex(1.15, 3.3, S);
      var c2 = worldToTex(-0.55, 1.4, S);
      var c3 = worldToTex(0.45, -0.6, S);
      var c4 = worldToTex(-0.85, -2.2, S);
      var p1 = worldToTex(-0.55, -4.25, S);
      ctx.moveTo(p0[0], p0[1]);
      ctx.bezierCurveTo(c1[0], c1[1], c2[0], c2[1], c3[0], c3[1]);
      ctx.bezierCurveTo(c4[0], c4[1], p1[0] - 30, p1[1] + 70, p1[0], p1[1]);
      ctx.stroke();
      ctx.restore();
    }
    pathStroke(150, "#f2e6c8", 0.32);
    pathStroke(118, "#efe0be", 0.55);
    pathStroke(88, "#f5ebd2", 0.86);
    pathStroke(56, "#fbf4e2", 0.5);
    /* 디딤돌 조약돌 */
    var stones = [[0.62, 5.0], [0.95, 4.3], [0.98, 3.5], [0.72, 2.8], [0.32, 2.1], [0.18, 1.3], [0.34, 0.5], [0.42, -0.3], [0.12, -1.1], [-0.28, -1.9], [-0.46, -2.7], [-0.5, -3.5]];
    for (var si = 0; si < stones.length; si++) {
      var sp = worldToTex(stones[si][0], stones[si][1], S);
      var rw = 26 + rnd() * 12, rh = 17 + rnd() * 8;
      ctx.save();
      ctx.translate(sp[0], sp[1]);
      ctx.rotate((rnd() - 0.5) * 0.8);
      ctx.fillStyle = "rgba(190,170,134,0.35)";
      ctx.beginPath(); ctx.ellipse(2, 3, rw + 3, rh + 3, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = si % 2 ? "#f7efdd" : "#f1e6cf";
      ctx.beginPath(); ctx.ellipse(0, 0, rw, rh, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.5)";
      ctx.beginPath(); ctx.ellipse(-rw * 0.2, -rh * 0.25, rw * 0.45, rh * 0.4, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    /* 풀결 점·작은 들꽃 */
    for (var gi = 0; gi < 260; gi++) {
      var gx = rnd() * S, gy = rnd() * S;
      ctx.strokeStyle = "rgba(88,138,84,0.22)";
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx + (rnd() - 0.5) * 8, gy - 6 - rnd() * 8); ctx.stroke();
    }
    var flowerCols = ["#ffffff", "#fff6c9", "#ffd9e6", "#e6f1ff"];
    for (var fi = 0; fi < 150; fi++) {
      var fx = rnd() * S, fy = rnd() * S;
      var fr = 2.4 + rnd() * 3.2;
      var col = flowerCols[(rnd() * flowerCols.length) | 0];
      ctx.fillStyle = "rgba(255,255,255,0.85)";
      for (var pi = 0; pi < 5; pi++) {
        var pa = pi * Math.PI * 2 / 5 + rnd();
        ctx.beginPath(); ctx.arc(fx + Math.cos(pa) * fr, fy + Math.sin(pa) * fr, fr * 0.72, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = col === "#fff6c9" ? "#f3cf62" : "#f6d573";
      ctx.beginPath(); ctx.arc(fx, fy, fr * 0.62, 0, Math.PI * 2); ctx.fill();
    }
    var t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }
  function makeRimTex() {
    var c = document.createElement("canvas");
    c.width = 64; c.height = 128;
    var ctx = c.getContext("2d");
    var g = ctx.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0, "#a9cf93");
    g.addColorStop(0.16, "#93bd82");
    g.addColorStop(0.28, "#d9c5a3");
    g.addColorStop(0.62, "#c6ab86");
    g.addColorStop(1, "#a98c6b");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 128);
    var rnd = mulberry32(77);
    for (var i = 0; i < 26; i++) {
      ctx.fillStyle = rnd() > 0.5 ? "rgba(255,255,255,0.10)" : "rgba(90,70,50,0.10)";
      ctx.beginPath(); ctx.ellipse(rnd() * 64, 30 + rnd() * 96, 6 + rnd() * 12, 3 + rnd() * 7, rnd() * 3, 0, Math.PI * 2); ctx.fill();
    }
    var t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = THREE.RepeatWrapping;
    t.repeat.set(10, 1);
    return t;
  }

  function makeSprite(tex, w, h, order) {
    var geo = new THREE.PlaneGeometry(1, 1);
    geo.translate(0, 0.5, 0);
    var mat = new THREE.MeshBasicMaterial({ map: tex || null, transparent: true, depthWrite: false, depthTest: true, opacity: 1 });
    var m = new THREE.Mesh(geo, mat);
    m.rotation.x = -PITCH;
    m.scale.set(w, h, 1);
    m.renderOrder = order == null ? 5 : order;
    m.userData.baseW = w;
    m.userData.baseH = h;
    scene.add(m);
    billboards.push(m);
    return m;
  }
  function makeShadow(w, d, opacity) {
    var geo = new THREE.PlaneGeometry(1, 1);
    var mat = new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: opacity == null ? 0.9 : opacity });
    var m = new THREE.Mesh(geo, mat);
    m.rotation.x = -Math.PI / 2;
    m.scale.set(w, d, 1);
    m.position.y = 0.02;
    m.renderOrder = 1;
    scene.add(m);
    return m;
  }

  /* ---------------- 씬 구성 ---------------- */
  var charState = { x: CHAR_START.x, z: CHAR_START.z, tx: CHAR_START.x, tz: CHAR_START.z, moving: false, phase: 0, flip: 1, hop: 0, stepAcc: 0, nextStepAt: 0 };
  var charMesh = null, charShadow = null, charBaseW = 1, charBaseH = CHAR_H;
  var manMesh = null, manShadow = null, manGlow = null, manBaseW = 1, manBaseH = MAN_H, manPop = 0;
  var selectionRing = null;
  var ringPool = [], footPool = [];

  function buildScene() {
    canvasEl = $("parkCanvas");
    renderer = new THREE.WebGLRenderer({ canvas: canvasEl, antialias: true, alpha: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 200);

    shadowTex = makeShadowTex();
    glowTex = makeGlowTex();
    footTex = makeFootTex();
    petalTex = makePetalTex();
    sparkTex = makeSparkTex();

    /* 잔디 언덕 */
    var groundTex = makeGroundTex();
    var ground = new THREE.Mesh(
      new THREE.CircleGeometry(PARK_R, 72),
      new THREE.MeshBasicMaterial({ map: groundTex })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.renderOrder = 0;
    scene.add(ground);

    var rim = new THREE.Mesh(
      new THREE.CylinderGeometry(PARK_R, PARK_R * 0.94, 0.9, 72, 1, true),
      new THREE.MeshBasicMaterial({ map: makeRimTex() })
    );
    rim.position.y = -0.45;
    scene.add(rim);

    var under = makeShadow(PARK_R * 2.7, PARK_R * 2.5, 0.55);
    under.position.set(0, -0.92, 0);
    under.rotation.x = -Math.PI / 2;

    /* 배경 나무 (수채화 v2 14종 중 10그루) */
    var texLoader = new THREE.TextureLoader();
    TREES.forEach(function (td) {
      var tex = texLoader.load("assets/world3d/v2/" + td.file);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      var m = makeSprite(tex, td.hh * td.w / td.h, td.hh, 4);
      m.position.set(td.x, 0, td.z);
      var sh = makeShadow(td.hh * 0.72, td.hh * 0.3, 0.82);
      sh.position.set(td.x + 0.1, 0.016, td.z + 0.05);
      trees.push({ mesh: m, shadow: sh, phase: td.phase });
    });

    ringGeo = new THREE.RingGeometry(0.34, 0.5, 40);

    /* 마네킹 (아치문 앞 나무 전시대) */
    manMesh = makeSprite(manTex, MAN_H * SRC_W / SRC_H, MAN_H, 4);
    manBaseW = MAN_H * SRC_W / SRC_H; manBaseH = MAN_H;
    manMesh.position.set(MANNEQUIN_X, 0, MANNEQUIN_Z);
    manMesh.userData.kind = "mannequin";
    pickables.push(manMesh);
    manShadow = makeShadow(1.5, 0.72, 0.85);
    manShadow.position.set(MANNEQUIN_X, 0.017, MANNEQUIN_Z + 0.08);
    manGlow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false, opacity: 0 }));
    manGlow.rotation.x = -Math.PI / 2;
    manGlow.scale.set(2.6, 2.0, 1);
    manGlow.position.set(MANNEQUIN_X, 0.05, MANNEQUIN_Z);
    manGlow.renderOrder = 2;
    scene.add(manGlow);

    /* 선택 링 */
    selectionRing = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.76, 40), new THREE.MeshBasicMaterial({ color: "#ffd977", transparent: true, opacity: 0.95, depthWrite: false }));
    selectionRing.rotation.x = -Math.PI / 2;
    selectionRing.position.y = 0.05;
    selectionRing.renderOrder = 3;
    selectionRing.visible = false;
    scene.add(selectionRing);

    /* 캐릭터 */
    charBaseH = CHAR_H; charBaseW = CHAR_H * SRC_W / SRC_H;
    charMesh = makeSprite(charTex, charBaseW, charBaseH, 4);
    charMesh.position.set(charState.x, 0, charState.z);
    charShadow = makeShadow(1.15, 0.5, 0.9);
    charShadow.position.set(charState.x, 0.02, charState.z);

    /* 꽃잎 (떠다니는 벚꽃잎 14장) */
    var prnd = mulberry32(424242);
    for (var i = 0; i < 14; i++) {
      var p = makeSprite(petalTex, 0.16 + prnd() * 0.1, 0.16 + prnd() * 0.1, 6);
      p.material.opacity = 0.55 + prnd() * 0.35;
      var px = (prnd() * 2 - 1) * PARK_R * 0.95, pz = (prnd() * 2 - 1) * PARK_R * 0.85, py = 0.8 + prnd() * 4.2;
      p.position.set(px, py, pz);
      petals.push({ mesh: p, x: px, y: py, z: pz, vy: 0.22 + prnd() * 0.2, sway: 0.3 + prnd() * 0.4, ph: prnd() * 6.28, spin: (prnd() - 0.5) * 1.4 });
    }
    /* 반짝이 (아치문·온실·마네킹 주변) */
    var spts = [[-0.55, 1.9, -4.0], [-0.1, 1.2, -3.9], [-3.45, 2.2, -2.35], [-3.0, 1.4, -2.2], [MANNEQUIN_X, 1.9, MANNEQUIN_Z], [MANNEQUIN_X + 0.5, 1.1, MANNEQUIN_Z + 0.1],
      [2.15, 2.0, -3.5], [2.55, 1.5, -1.05], [-2.3, 1.4, -0.5], [0.75, 1.2, 1.45]];
    for (var si = 0; si < spts.length; si++) {
      var sp = makeSprite(sparkTex, 0.3, 0.3, 6);
      sp.position.set(spts[si][0] + (si % 3 - 1) * 0.25, spts[si][1], spts[si][2]);
      sparkles.push({ mesh: sp, ph: si * 1.37, sp: 0.8 + (si % 5) * 0.35, base: 0.85 });
    }

    /* 저장된 가구 */
    state.placed.forEach(function (it) { addFurnitureMesh(it, true); });

    drawCharacterSprite(state.outfit);
    drawMannequinSprite(state.mannequin);

    layoutCamera();
    window.addEventListener("resize", layoutCamera);
    window.addEventListener("orientationchange", function () { setTimeout(layoutCamera, 120); });
    document.addEventListener("visibilitychange", function () {
      if (document.hidden) { if (rafId) { cancelAnimationFrame(rafId); rafId = 0; } }
      else if (!rafId) { lastNow = 0; rafId = requestAnimationFrame(tick); }
    });
  }

  function addFurnitureMesh(item, silent) {
    var def = FURN_BY_KEY[item.k];
    if (!def) return;
    var tex = furnTex[item.k];
    var w = def.worldH * def.w / def.h;
    var mesh = makeSprite(tex || null, w, def.worldH, 4);
    mesh.position.set(item.x, 0, item.z);
    mesh.userData.kind = "furniture";
    mesh.userData.parkId = item.id;
    pickables.push(mesh);
    var sh = makeShadow(w * 0.86, w * 0.4, 0.85);
    sh.position.set(item.x, 0.016, item.z + 0.06);
    item._mesh = mesh; item._shadow = sh;
    item._pop = silent ? 0 : 1;
    item._remove = -1;
    items.push(item);
  }

  var furnTex = {};
  function loadFurnTextures() {
    var loader = new THREE.TextureLoader();
    FURNITURE.forEach(function (f) {
      if (!furnImgs[f.key]) return;
      var t = loader.load(f.asset);
      t.colorSpace = THREE.SRGBColorSpace;
      t.minFilter = THREE.LinearMipmapLinearFilter;
      t.anisotropy = 4;
      furnTex[f.key] = t;
    });
  }

  function layoutCamera() {
    if (!renderer || !canvasEl) return;
    var w = canvasEl.clientWidth || window.innerWidth;
    var h = canvasEl.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    var t = Math.tan(FOV * Math.PI / 360);
    var fitW = 8.35, fitH = 11.6;
    camDist = Math.max(fitW / (2 * t * camera.aspect), fitH / (2 * t));
    camera.updateProjectionMatrix();
  }

  /* ---------------- 상호작용 상태 ---------------- */
  var activeTab = "walk";
  var pendingPlace = null;     // 가구 트레이에서 고른 key (놓기 대기)
  var selectedId = null;
  var movingId = null;
  var defaultHintShown = true;
  var bubbleTimer = 0, bubbleVisible = false, toastTimer = 0;

  var appEl, hintEl, hintTextEl, hintCancelEl, toastEl, bubbleEl, bubbleTitleEl, bubbleLineEl, bubbleHeartsEl;
  var selBarEl, selNameEl, selMoveBtn, selRemoveBtn, selCloseBtn, sheetEl, sheetInnerEl, tabsEl, mqBtnBound = false;

  function setupDom() {
    canvasEl = $("parkCanvas");
    appEl = $("parkApp");
    hintEl = $("parkHint"); hintTextEl = $("parkHintText"); hintCancelEl = $("parkHintCancel");
    toastEl = $("parkToast");
    bubbleEl = $("parkBubble"); bubbleTitleEl = $("parkBubbleTitle"); bubbleLineEl = $("parkBubbleLine"); bubbleHeartsEl = $("parkBubbleHearts");
    selBarEl = $("parkSelBar"); selNameEl = $("parkSelName"); selMoveBtn = $("parkSelMove"); selRemoveBtn = $("parkSelRemove"); selCloseBtn = $("parkSelClose");
    sheetEl = $("parkSheet"); sheetInnerEl = $("parkSheetInner"); tabsEl = document.querySelector(".park-tabs");

    tabsEl.addEventListener("click", function (ev) {
      var b = ev.target.closest("[data-park-tab]");
      if (!b) return;
      var tab = b.getAttribute("data-park-tab");
      setTab(tab === activeTab && tab !== "walk" ? "walk" : tab);
    });
    sheetInnerEl.addEventListener("click", function (ev) {
      var f = ev.target.closest("[data-furn]");
      if (f) {
        var k = f.getAttribute("data-furn");
        pendingPlace = (pendingPlace === k) ? null : k;
        movingId = null; setSelected(null);
        renderSheet(); updateHint();
        return;
      }
      var w = ev.target.closest("[data-ward]");
      if (w) { applyOutfit(w.getAttribute("data-ward"), w.getAttribute("data-val")); return; }
      if (ev.target.closest("#parkMqBtn")) { setMannequinFromOutfit(); return; }
    });
    selMoveBtn.addEventListener("click", function () {
      if (!selectedId) return;
      movingId = selectedId;
      selBarEl.hidden = true;
      updateHint();
    });
    selRemoveBtn.addEventListener("click", function () {
      if (!selectedId) return;
      var it = findItem(selectedId);
      if (it) removeItem(it);
    });
    selCloseBtn.addEventListener("click", function () { setSelected(null); updateHint(); });
    hintCancelEl.addEventListener("click", function () {
      pendingPlace = null; movingId = null; setSelected(null);
      renderSheet(); updateHint();
    });

    canvasEl.addEventListener("click", function (ev) {
      handleTap(ev.clientX, ev.clientY);
    });
    setTimeout(function () { defaultHintShown = false; updateHint(); }, 7000);
    updateHint();
  }

  function setTab(tab) {
    if (tab === activeTab) { renderSheet(); updateHint(); return; }
    activeTab = tab;
    pendingPlace = null;
    movingId = null;
    setSelected(null);
    liftTarget = tab === "walk" ? 0 : 1;
    var btns = tabsEl.querySelectorAll("[data-park-tab]");
    for (var i = 0; i < btns.length; i++) {
      var on = btns[i].getAttribute("data-park-tab") === tab;
      btns[i].classList.toggle("is-active", on);
      btns[i].setAttribute("aria-selected", on ? "true" : "false");
    }
    appEl.setAttribute("data-tab", tab);
    renderSheet();
    updateHint();
  }

  function iconHatSvg(id) {
    if (id === "cone") {
      return '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 4 C 13 10, 9 16, 7 22 C 12 25, 20 25, 25 22 C 23 16, 19 10, 16 4 Z" fill="#8fae7c" stroke="#5d7d50" stroke-width="2" stroke-linejoin="round"/><path d="M6 23 C 11 27, 21 27, 26 23" fill="none" stroke="#5d7d50" stroke-width="2.4" stroke-linecap="round"/></svg>';
    }
    if (id === "wreath") {
      return '<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="8.5" fill="none" stroke="#8fb07a" stroke-width="3"/><g fill="#f6a5c0" stroke="#d47f9c" stroke-width="1"><circle cx="16" cy="7.5" r="3.2"/><circle cx="24" cy="12" r="3"/><circle cx="24.5" cy="20" r="3"/><circle cx="16" cy="24.5" r="3.2"/><circle cx="7.5" cy="20" r="3"/><circle cx="8" cy="12" r="3"/></g><g fill="#ffe28e"><circle cx="16" cy="7.5" r="1.1"/><circle cx="24" cy="12" r="1"/><circle cx="24.5" cy="20" r="1"/><circle cx="16" cy="24.5" r="1.1"/><circle cx="7.5" cy="20" r="1"/><circle cx="8" cy="12" r="1"/></g></svg>';
    }
    if (id === "beret") {
      return '<svg viewBox="0 0 32 32" aria-hidden="true"><ellipse cx="16" cy="17" rx="12" ry="7.5" fill="#c9586b" stroke="#7a2f45" stroke-width="1.8"/><path d="M15 9 C 14 6, 16 5, 18 6" fill="none" stroke="#7a2f45" stroke-width="1.8" stroke-linecap="round"/><path d="M5 19 C 9 23, 23 23, 27 19" fill="none" stroke="#9a3a52" stroke-width="2.6" stroke-linecap="round"/></svg>';
    }
    return '<svg viewBox="0 0 32 32" aria-hidden="true"><ellipse cx="16" cy="21" rx="14" ry="4.5" fill="#ecd08f" stroke="#8a6a3d" stroke-width="1.8"/><path d="M8 20 C 8 12, 12 7, 16 7 C 20 7, 24 12, 24 20 Z" fill="#f3dca4" stroke="#8a6a3d" stroke-width="1.8"/><path d="M8 19 C 12 22, 20 22, 24 19" fill="none" stroke="#7fb1a2" stroke-width="2.4"/></svg>';
  }
  function iconPropHtml(id) {
    if (id === "lantern") {
      return '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 3 C 12 5, 12 7, 16 7 C 20 7, 20 5, 16 3 Z" fill="none" stroke="#8a6a3d" stroke-width="1.8"/><rect x="10" y="8" width="12" height="16" rx="3" fill="#ffe6a3" stroke="#8a6a3d" stroke-width="1.8"/><path d="M10 12 H22 M10 20 H22" stroke="#8a6a3d" stroke-width="1.5"/><path d="M12 24 H20 L18 28 H14 Z" fill="#b98f5e" stroke="#8a6a3d" stroke-width="1.5"/></svg>';
    }
    if (id === "candle") return '<img src="assets/decorations/shop-pinecone-candle-wc.webp" alt="" loading="lazy">';
    if (id === "can") return '<img src="assets/decorations/shop-watering-can-wc.webp" alt="" loading="lazy">';
    return '<svg viewBox="0 0 32 32" aria-hidden="true"><g fill="#f6a5c0" stroke="#d47f9c" stroke-width="1"><circle cx="11" cy="10" r="3.4"/><circle cx="18" cy="7" r="3.2"/><circle cx="22" cy="12" r="3"/></g><path d="M17 20 L9 13 M17 20 L16 9 M17 20 L23 14" stroke="#6f9a5f" stroke-width="1.8" stroke-linecap="round"/><path d="M13 18 L21 18 L17 28 Z" fill="#ecd9b2" stroke="#a98a5c" stroke-width="1.8" stroke-linejoin="round"/></svg>';
  }
  function iconCloakSwatch(id) {
    var c = { sage: "#9db894", pink: "#eaa9bb", butter: "#efd080", navy: "#55639a" }[id] || "#9db894";
    return '<span class="park-swatch" style="background:' + c + '"></span>';
  }

  function renderSheet() {
    if (!sheetEl) return;
    if (activeTab === "walk") {
      sheetEl.hidden = true;
      sheetInnerEl.innerHTML = "";
      return;
    }
    sheetEl.hidden = false;
    var html = "";
    if (activeTab === "furniture") {
      html += '<div class="park-sheet-head"><span class="park-sheet-title">수채화 가구</span><span class="park-sheet-sub">하나 골라 잔디를 탭하면 놓여요</span></div><div class="park-grid">';
      FURNITURE.forEach(function (f) {
        var picked = pendingPlace === f.key;
        html += '<button type="button" class="park-item' + (picked ? " is-picked" : "") + '" data-furn="' + f.key + '" aria-pressed="' + (picked ? "true" : "false") + '">' +
          '<img src="' + f.asset + '" alt="" loading="lazy"><span class="park-item-name">' + f.name + "</span></button>";
      });
      html += "</div>";
    } else if (activeTab === "wardrobe") {
      var o = state.outfit;
      var groups = [
        { cat: "hat", title: "모자 · 머리장식", opts: OUTFIT_OPTS.hat, ico: iconHatSvg },
        { cat: "cloak", title: "옷 · 망토 색조", opts: OUTFIT_OPTS.cloak, ico: iconCloakSwatch },
        { cat: "prop", title: "들고 있는 소품", opts: OUTFIT_OPTS.prop, ico: iconPropHtml }
      ];
      var any = false;
      groups.forEach(function (g) {
        if (!any) { html += '<div class="park-sheet-head"><span class="park-sheet-title">여행자 옷장</span><span class="park-sheet-sub">바꾸면 걷는 캐릭터에 바로 반영돼요</span></div>'; any = true; }
        html += '<div class="park-ward-group"><div class="park-ward-head">' + g.title + '</div><div class="park-ward-row">';
        g.opts.forEach(function (op) {
          var picked = o[g.cat] === op.id;
          html += '<button type="button" class="park-wchip' + (picked ? " is-picked" : "") + '" data-ward="' + g.cat + '" data-val="' + op.id + '" aria-pressed="' + (picked ? "true" : "false") + '">' +
            '<span class="park-wico">' + g.ico(op.id) + "</span><span>" + op.name + "</span></button>";
        });
        html += "</div></div>";
      });
    } else if (activeTab === "mannequin") {
      var of = state.outfit, mn = state.mannequin;
      html += '<div class="park-sheet-head"><span class="park-sheet-title">나무 마네킹 전시대</span><span class="park-sheet-sub">입은 코디 그대로 전시해요</span></div>' +
        '<div class="park-mq-card">' +
        '<div class="park-mq-outfit">' +
        '<span class="park-mq-chip">👒 <b>' + optName("hat", of.hat) + "</b></span>" +
        '<span class="park-mq-chip">🧥 <b>' + optName("cloak", of.cloak) + "</b></span>" +
        '<span class="park-mq-chip">🎒 <b>' + optName("prop", of.prop) + "</b></span>" +
        "</div>" +
        '<button type="button" class="park-mq-btn' + (mn.set ? " is-redone" : "") + '" id="parkMqBtn">' + (mn.set ? "🪆 다시 마네킹에 세우기" : "🪆 내 코디를 마네킹에 세우기") + "</button>" +
        '<div class="park-mq-note">' + (mn.set ? "마네킹 옆을 탭하면 💛 응원을 보낼 수 있어요" + (state.cheers > 0 ? " · 지금까지 " + state.cheers + "번" : "") : "모자·망토·소품이 마네킹에 그대로 얹혀요") + "</div>" +
        "</div>";
    }
    sheetInnerEl.innerHTML = html;
  }

  function updateHint() {
    if (!hintEl) return;
    if (pendingPlace) {
      hintTextEl.textContent = "「" + (FURN_BY_KEY[pendingPlace] ? FURN_BY_KEY[pendingPlace].name : pendingPlace) + "」 놓을 곳을 잔디에서 탭하세요";
      hintCancelEl.hidden = false;
      hintEl.classList.remove("is-hidden");
      return;
    }
    if (movingId) {
      hintTextEl.textContent = "옮길 새 위치를 잔디에서 탭하세요";
      hintCancelEl.hidden = false;
      hintEl.classList.remove("is-hidden");
      return;
    }
    hintCancelEl.hidden = true;
    if (defaultHintShown && activeTab === "walk") {
      hintTextEl.textContent = "잔디를 톡 누르면 걸어가요";
      hintEl.classList.remove("is-hidden");
    } else {
      hintEl.classList.add("is-hidden");
    }
  }

  function toast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.hidden = false;
    toastEl.classList.remove("is-out");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toastEl.classList.add("is-out");
      setTimeout(function () { toastEl.hidden = true; }, 280);
    }, 1700);
  }

  /* ---------------- 놓인 가구 조작 ---------------- */
  function findItem(id) {
    for (var i = 0; i < state.placed.length; i++) if (state.placed[i].id === id) return state.placed[i];
    return null;
  }
  function setSelected(id, opts) {
    selectedId = id;
    var it = id ? findItem(id) : null;
    if (it && it._mesh) {
      selectionRing.visible = true;
      selectionRing.position.set(it.x, 0.05, it.z);
      selNameEl.textContent = FURN_BY_KEY[it.k] ? FURN_BY_KEY[it.k].name : it.k;
      selBarEl.hidden = false;
    } else {
      selectionRing.visible = false;
      selBarEl.hidden = true;
      if (id) selectedId = null;
    }
    if (opts && opts.toast) toast(opts.toast);
  }

  function placeItem(k, x, z) {
    var def = FURN_BY_KEY[k];
    if (!def) return null;
    var item = { id: "p" + (++idSeq), k: k, x: x, z: z };
    state.placed.push(item);
    addFurnitureMesh(item, false);
    item._pop = 0;
    spawnRing(x, z, "#ffd27a", true);
    saveState();
    toast("「" + def.name + "」" + josa(def.name, "을", "를") + " 놓았어요");
    return item;
  }
  function moveItemTo(item, x, z) {
    item.x = x; item.z = z;
    if (item._mesh) item._mesh.position.set(x, 0, z);
    if (item._shadow) item._shadow.position.set(x, 0.016, z + 0.06);
    item._pop = 0;
    spawnRing(x, z, "#ffd27a", true);
    selectionRing.position.set(x, 0.05, z);
    saveState();
    toast("옮겼어요");
  }
  function removeItem(item) {
    for (var i = 0; i < state.placed.length; i++) if (state.placed[i] === item) { state.placed.splice(i, 1); break; }
    for (var j = 0; j < items.length; j++) if (items[j] === item) { items.splice(j, 1); break; }
    if (item._mesh) {
      var idx = pickables.indexOf(item._mesh); if (idx >= 0) pickables.splice(idx, 1);
      scene.remove(item._mesh); var bidx = billboards.indexOf(item._mesh); if (bidx >= 0) billboards.splice(bidx, 1);
      if (item._mesh.geometry) item._mesh.geometry.dispose();
      if (item._mesh.material) item._mesh.material.dispose();
    }
    if (item._shadow) { scene.remove(item._shadow); if (item._shadow.geometry) item._shadow.geometry.dispose(); if (item._shadow.material) item._shadow.material.dispose(); }
    spawnRing(item.x, item.z, "#ffb0b8", false);
    setSelected(null);
    saveState();
    toast("가구를 치웠어요");
  }

  function applyOutfit(cat, val) {
    if (!hasOpt(cat, val)) return;
    if (state.outfit[cat] === val) return;
    state.outfit[cat] = val;
    drawCharacterSprite(state.outfit);
    charState.hop = 1;
    spawnRing(charState.x, charState.z, "#ff9ec2", false);
    saveState();
    renderSheet();
    var pickedName = optName(cat, val);
    toast(cat === "cloak" ? pickedName + " 망토로 바꿨어요" : cat === "hat" ? pickedName + josa(pickedName, "을", "를") + " 썼어요" : pickedName + josa(pickedName, "을", "를") + " 들려 줬어요");
  }

  function setMannequinFromOutfit() {
    state.mannequin = { set: true, hat: state.outfit.hat, cloak: state.outfit.cloak, prop: state.outfit.prop };
    drawMannequinSprite(state.mannequin);
    manPop = 1;
    spawnRing(MANNEQUIN_X, MANNEQUIN_Z, "#ff9ec2", true);
    burstSparkle(MANNEQUIN_X, MANNEQUIN_Z);
    saveState();
    renderSheet();
    toast("마네킹에 오늘의 코디를 세웠어요!");
  }

  /* ---------------- 캔버스 탭 판정 ---------------- */
  var raycaster = null, groundPlane = null, ndc = null, hitPt = null;
  function ensureRay() {
    if (raycaster) return;
    raycaster = new THREE.Raycaster();
    groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    ndc = new THREE.Vector2();
    hitPt = new THREE.Vector3();
  }
  function setNdc(cx, cy) {
    var rect = canvasEl.getBoundingClientRect();
    ndc.x = ((cx - rect.left) / rect.width) * 2 - 1;
    ndc.y = -((cy - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(ndc, camera);
  }
  function pickGround(cx, cy) {
    ensureRay();
    setNdc(cx, cy);
    var pt = raycaster.ray.intersectPlane(groundPlane, hitPt);
    return pt ? { x: pt.x, z: pt.z } : null;
  }
  function pickObject(cx, cy) {
    ensureRay();
    setNdc(cx, cy);
    var hits = raycaster.intersectObjects(pickables, false);
    if (!hits.length) return null;
    /* 투명 픽셀은 걸러내고 실제 알파가 있는 지점만 고릅니다 */
    for (var i = 0; i < hits.length; i++) {
      var h = hits[i];
      if (h.uv && h.object.material && h.object.material.map && h.object.material.map.image) {
        var img = h.object.material.map.image;
        try {
          var cw = img.width, ch = img.height;
          var px = Math.floor(clamp(h.uv.x, 0, 0.999) * cw), py = Math.floor(clamp(1 - h.uv.y, 0, 0.999) * ch);
          var probe = probeCanvas.getContext("2d");
          probeCanvas.width = 1; probeCanvas.height = 1;
          probe.clearRect(0, 0, 1, 1);
          probe.drawImage(img, px, py, 1, 1, 0, 0, 1, 1);
          var alpha = probe.getImageData(0, 0, 1, 1).data[3];
          if (alpha > 40) return h.object;
        } catch (e) { return h.object; }
      } else {
        return h.object;
      }
    }
    return null;
  }
  var probeCanvas = document.createElement("canvas");

  function clampPark(x, z, r) {
    var d = Math.sqrt(x * x + z * z);
    if (d > r) { x = x / d * r; z = z / d * r; }
    return { x: x, z: z };
  }

  function handleTap(cx, cy) {
    var g = pickGround(cx, cy);
    if (pendingPlace) {
      if (!g) return;
      var pt = clampPark(g.x, g.z, PLACE_R);
      if (Math.hypot(pt.x - MANNEQUIN_X, pt.z - MANNEQUIN_Z) < 0.6) { toast("마네킹 자리에는 놓을 수 없어요"); return; }
      var k = pendingPlace;
      pendingPlace = null;
      placeItem(k, pt.x, pt.z);
      renderSheet(); updateHint();
      return;
    }
    if (movingId) {
      var itm = findItem(movingId);
      movingId = null;
      if (itm && g) {
        var mp = clampPark(g.x, g.z, PLACE_R);
        moveItemTo(itm, mp.x, mp.z);
      }
      updateHint();
      setSelected(selectedId);
      return;
    }
    var obj = pickObject(cx, cy);
    if (obj) {
      if (obj.userData.kind === "mannequin") {
        setSelected(null);
        defaultHintShown = false;
        showBubble();
        updateHint();
        return;
      }
      if (obj.userData.kind === "furniture") {
        defaultHintShown = false;
        setSelected(obj.userData.parkId);
        updateHint();
        return;
      }
    }
    setSelected(null);
    if (g) {
      var t = clampPark(g.x, g.z, WALK_R);
      defaultHintShown = false;
      walkTo(t.x, t.z);
      updateHint();
    }
  }

  function walkTo(x, z) {
    charState.tx = x; charState.tz = z;
    charState.moving = true;
    spawnRing(x, z, "#ffc94d", false);
  }

  /* ---------------- 효과 ---------------- */
  function spawnRing(x, z, color, big) {
    var r = null;
    for (var i = 0; i < ringPool.length; i++) if (!ringPool[i].active) { r = ringPool[i]; break; }
    if (!r) {
      var m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: "#fff6c9", transparent: true, opacity: 0.9, depthWrite: false }));
      m.rotation.x = -Math.PI / 2;
      m.renderOrder = 3;
      scene.add(m);
      r = { mesh: m, active: false, t: 0, dur: 0.62, max: 1.8 };
      ringPool.push(r);
    }
    r.active = true; r.t = 0; r.max = big ? 2.3 : 1.7;
    r.mesh.position.set(x, 0.05, z);
    r.mesh.material.color.set(color || "#fff6c9");
    r.mesh.material.opacity = 0.92;
    r.mesh.scale.set(0.5, 0.5, 1);
    r.mesh.visible = true;
  }

  function spawnFoot(x, z, flip) {
    var f = null;
    for (var i = 0; i < footPool.length; i++) if (!footPool[i].active) { f = footPool[i]; break; }
    if (!f) {
      if (footPool.length >= 22) { f = footPool[0]; }
      else {
        var geo = new THREE.PlaneGeometry(0.4, 0.4);
        var mat = new THREE.MeshBasicMaterial({ map: footTex, transparent: true, opacity: 0.95, depthWrite: false });
        var m = new THREE.Mesh(geo, mat);
        m.rotation.x = -Math.PI / 2;
        m.renderOrder = 3;
        scene.add(m);
        f = { mesh: m, active: false, t: 0 };
        footPool.push(f);
      }
    }
    f.active = true; f.t = 0;
    f.mesh.position.set(x, 0.035, z);
    f.mesh.rotation.z = (Math.random() - 0.5) * 0.5 + (flip < 0 ? Math.PI : 0);
    f.mesh.material.opacity = 0.95;
    f.mesh.visible = true;
  }

  function burstSparkle(x, z) {
    for (var i = 0; i < 5; i++) {
      var sp = makeSprite(sparkTex, 0.32, 0.32, 7);
      sp.position.set(x + (Math.random() - 0.5) * 1.3, 0.9 + Math.random() * 1.1, z + (Math.random() - 0.5) * 0.5);
      sp.userData.fx = { t: 0, dur: 0.9 + Math.random() * 0.4, vy: 0.5 + Math.random() * 0.5, vx: (Math.random() - 0.5) * 0.6 };
      sparkles.push({ mesh: sp, ph: 0, sp: 6, base: 1, temp: true });
    }
  }

  function projectToScreen(x, y, z) {
    var v = new THREE.Vector3(x, y, z);
    v.project(camera);
    var rect = canvasEl.getBoundingClientRect();
    return { x: (v.x * 0.5 + 0.5) * rect.width, y: (-v.y * 0.5 + 0.5) * rect.height };
  }

  function showBubble() {
    if (!bubbleEl) return;
    var dressed = state.mannequin && state.mannequin.set;
    if (dressed) {
      bubbleTitleEl.textContent = "오늘의 코디";
      bubbleLineEl.textContent = "💛 응원 +1";
      state.cheers = clamp((state.cheers || 0) + 1, 0, 99999);
      saveState();
      if (activeTab === "mannequin") renderSheet();
    } else {
      bubbleTitleEl.textContent = "아직 코디 전";
      bubbleLineEl.textContent = "옷장에서 골라 세워 주세요";
    }
    manPop = 1;
    /* 하트 몇 송이 */
    bubbleHeartsEl.innerHTML = "";
    for (var i = 0; i < 4; i++) {
      var h = document.createElement("span");
      h.className = "park-heart";
      h.textContent = i % 2 ? "💛" : "💗";
      h.style.setProperty("--hx", ((i - 1.5) * 16 + (Math.random() - 0.5) * 8).toFixed(0) + "px");
      h.style.animationDelay = (i * 0.07).toFixed(2) + "s";
      bubbleHeartsEl.appendChild(h);
    }
    bubbleEl.hidden = false;
    bubbleEl.classList.remove("is-out");
    bubbleVisible = true;
    positionBubble();
    clearTimeout(bubbleTimer);
    bubbleTimer = setTimeout(function () {
      bubbleEl.classList.add("is-out");
      bubbleVisible = false;
      setTimeout(function () { if (!bubbleVisible) bubbleEl.hidden = true; }, 220);
    }, 2300);
  }
  function positionBubble() {
    if (!bubbleVisible) return;
    var p = projectToScreen(MANNEQUIN_X, MAN_H + 0.3, MANNEQUIN_Z);
    var w = window.innerWidth || 390;
    var half = (bubbleEl.offsetWidth || 130) / 2;
    var pad = 8;
    var left = clamp(p.x, half + pad, Math.max(half + pad, w - half - pad));
    var tail = clamp(p.x - left, -(half - 18), half - 18);
    bubbleEl.style.left = left.toFixed(1) + "px";
    bubbleEl.style.top = (p.y - 4).toFixed(1) + "px";
    bubbleEl.style.setProperty("--tail", tail.toFixed(1) + "px");
  }

  /* ---------------- 매 프레임 갱신 ---------------- */
  var timeNow = 0, lastNow = 0, rafId = 0;
  function tick(now) {
    rafId = requestAnimationFrame(tick);
    if (!lastNow) lastNow = now;
    var dt = Math.min(0.05, (now - lastNow) / 1000);
    lastNow = now;
    timeNow += dt;
    updateCamera(dt);
    updateCharacter(dt);
    updateScene(dt);
    updateBillboards();
    renderer.render(scene, camera);
  }

  function updateCamera(dt) {
    lift += (liftTarget - lift) * Math.min(1, dt * 6);
    var wantX = charState.x * 0.16;
    var wantZ = -0.35 + charState.z * 0.1;
    var wantY = 1.05 - lift * 1.55;
    var k = Math.min(1, dt * 4);
    camTX += (wantX - camTX) * k;
    camTY += (wantY - camTY) * k;
    camTZ += (wantZ - camTZ) * k;
    camera.position.set(camTX, camTY + Math.sin(PITCH) * camDist, camTZ + Math.cos(PITCH) * camDist);
    camera.lookAt(camTX, camTY, camTZ);
    camera.updateMatrixWorld();
  }

  function updateCharacter(dt) {
    var cs = charState;
    if (cs.moving) {
      var dx = cs.tx - cs.x, dz = cs.tz - cs.z;
      var dist = Math.sqrt(dx * dx + dz * dz);
      var step = WALK_SPEED * dt;
      if (dist <= step + 0.001) {
        cs.x = cs.tx; cs.z = cs.tz; cs.moving = false;
      } else {
        cs.x += dx / dist * step;
        cs.z += dz / dist * step;
        if (dx < -0.04) cs.flip = -1; else if (dx > 0.04) cs.flip = 1;
        cs.phase += dt * 10.2;
        cs.stepAcc += step;
        if (cs.stepAcc >= 0.42) {
          cs.stepAcc = 0;
          var side = (cs.phase % (Math.PI * 2)) < Math.PI ? 1 : -1;
          spawnFoot(cs.x + side * 0.09 * cs.flip, cs.z + 0.05, cs.flip);
        }
      }
    }
    var bob = 0, tilt = 0, sq = 1;
    if (cs.moving) {
      bob = Math.abs(Math.sin(cs.phase)) * 0.115;
      tilt = Math.sin(cs.phase) * 0.062;
      sq = 1 + Math.sin(cs.phase * 2) * 0.012;
    } else {
      bob = 0.012 + Math.sin(timeNow * 2.1) * 0.014;
    }
    if (cs.hop > 0) {
      cs.hop = Math.max(0, cs.hop - dt * 3.6);
      bob += Math.sin((1 - cs.hop) * Math.PI) * 0.14;
      sq *= 1 + Math.sin(cs.hop * Math.PI) * 0.05;
    }
    if (charMesh) {
      charMesh.position.set(cs.x, bob, cs.z);
      charMesh.scale.set(charBaseW * cs.flip, charBaseH * sq, 1);
      charMesh.rotation.z = tilt;
    }
    if (charShadow) {
      charShadow.position.set(cs.x, 0.02, cs.z);
      var shs = 1 - clamp(bob * 1.2, 0, 0.16);
      charShadow.scale.set(1.15 * shs, 0.5 * shs, 1);
    }
    if (selectionRing && selectionRing.visible) {
      var sel = findItem(selectedId);
      if (sel) selectionRing.position.set(sel.x, 0.05, sel.z);
      var pulse = 1 + Math.sin(timeNow * 5) * 0.04;
      selectionRing.scale.set(pulse, pulse, 1);
    }
  }

  function updateScene(dt) {
    /* 나무 산들바람 */
    for (var i = 0; i < trees.length; i++) {
      var tr = trees[i];
      tr.mesh.rotation.z = Math.sin(timeNow * 0.75 + tr.phase) * 0.013;
    }
    /* 가구 팝 등장 */
    for (var j = 0; j < items.length; j++) {
      var it = items[j];
      if (!it._mesh) continue;
      if (it._pop < 1) {
        it._pop = Math.min(1, it._pop + dt * 3.4);
        var p = it._pop;
        var s = p < 1 ? (0.55 + 0.45 * Math.sin(p * Math.PI * 0.5)) * (1 + Math.sin(p * Math.PI) * 0.08) : 1;
        var bw = it._mesh.userData.baseW, bh = it._mesh.userData.baseH;
        it._mesh.scale.set(bw * s, bh * s, 1);
      }
    }
    /* 마네킹 팝 */
    if (manMesh) {
      if (manPop > 0) manPop = Math.max(0, manPop - dt * 2.8);
      var ms = 1 + Math.sin(manPop * Math.PI) * 0.06;
      manMesh.scale.set(manBaseW * ms, manBaseH * (1 + Math.sin(manPop * Math.PI) * 0.05), 1);
      manMesh.rotation.z = state.mannequin && state.mannequin.set ? Math.sin(timeNow * 1.6) * 0.012 : 0;
      manGlow.material.opacity = state.mannequin && state.mannequin.set ? 0.55 + Math.sin(timeNow * 2.2) * 0.12 + manPop * 0.3 : 0;
    }
    /* 링 */
    for (var r = 0; r < ringPool.length; r++) {
      var rg = ringPool[r];
      if (!rg.active) continue;
      rg.t += dt;
      var pr = rg.t / rg.dur;
      if (pr >= 1) { rg.active = false; rg.mesh.visible = false; continue; }
      var sc = lerp(0.5, rg.max, 1 - Math.pow(1 - pr, 2.2));
      rg.mesh.scale.set(sc, sc, 1);
      rg.mesh.material.opacity = 0.92 * (1 - pr) * (1 - pr * 0.3);
    }
    /* 발자국 */
    for (var f = 0; f < footPool.length; f++) {
      var fp = footPool[f];
      if (!fp.active) continue;
      fp.t += dt;
      var life = 1 - fp.t / 2.8;
      if (life <= 0) { fp.active = false; fp.mesh.visible = false; continue; }
      fp.mesh.material.opacity = 0.92 * life;
    }
    /* 꽃잎 */
    for (var k = 0; k < petals.length; k++) {
      var pt = petals[k];
      pt.y -= pt.vy * dt;
      if (pt.y < 0.12) { pt.y = 4.4 + Math.random() * 0.8; pt.x = (Math.random() * 2 - 1) * PARK_R * 0.9; pt.z = (Math.random() * 2 - 1) * PARK_R * 0.8; }
      pt.mesh.position.set(pt.x + Math.sin(timeNow * 0.9 + pt.ph) * pt.sway, pt.y, pt.z + Math.cos(timeNow * 0.7 + pt.ph) * pt.sway * 0.6);
      pt.mesh.rotation.z = timeNow * pt.spin + pt.ph;
    }
    /* 반짝이 */
    for (var s = sparkles.length - 1; s >= 0; s--) {
      var sk = sparkles[s];
      if (sk.temp) {
        var fx = sk.mesh.userData.fx;
        fx.t += dt;
        sk.mesh.position.y += fx.vy * dt;
        sk.mesh.position.x += fx.vx * dt;
        sk.mesh.material.opacity = Math.max(0, 1 - fx.t / fx.dur);
        sk.mesh.rotation.z += dt * 2;
        if (fx.t >= fx.dur) {
          scene.remove(sk.mesh);
          var bi = billboards.indexOf(sk.mesh); if (bi >= 0) billboards.splice(bi, 1);
          sparkles.splice(s, 1);
        }
        continue;
      }
      var tw = 0.5 + 0.5 * Math.sin(timeNow * sk.sp + sk.ph);
      sk.mesh.material.opacity = sk.base * (0.25 + 0.75 * tw * tw);
      sk.mesh.rotation.z = timeNow * 0.4 + sk.ph;
      var baseScale = 0.78 + 0.22 * tw;
      sk.mesh.scale.set(0.3 * baseScale, 0.3 * baseScale, 1);
    }
    if (bubbleVisible) positionBubble();
  }

  function updateBillboards() {
    var cx = camera.position.x, cy = camera.position.y, cz = camera.position.z;
    for (var i = 0; i < billboards.length; i++) {
      var m = billboards[i];
      if (!m.visible) continue;
      var dz = cz - m.position.z;
      var rx = -Math.atan2(cy - m.position.y, Math.max(0.01, dz));
      m.rotation.x = rx;
    }
  }

  /* ---------------- 시작 ---------------- */
  function boot() {
    try {
      if (!THREE) throw new Error("three-missing");
      setupDom();
      canvasEl = $("parkCanvas");
      charCanvas = document.createElement("canvas"); charCanvas.width = SRC_W; charCanvas.height = SRC_H;
      charCtx = charCanvas.getContext("2d");
      manCanvas = document.createElement("canvas"); manCanvas.width = SRC_W; manCanvas.height = SRC_H;
      manCtx = manCanvas.getContext("2d");
      charTex = new THREE.CanvasTexture(charCanvas);
      charTex.colorSpace = THREE.SRGBColorSpace; charTex.generateMipmaps = true;
      charTex.minFilter = THREE.LinearMipmapLinearFilter; charTex.magFilter = THREE.LinearFilter;
      manTex = new THREE.CanvasTexture(manCanvas);
      manTex.colorSpace = THREE.SRGBColorSpace; manTex.generateMipmaps = true;
      manTex.minFilter = THREE.LinearMipmapLinearFilter; manTex.magFilter = THREE.LinearFilter;

      var jobs = [];
      jobs.push(loadImg("assets/world3d/v1/character_traveler.webp").then(function (im) { return { k: "char", im: im }; }));
      FURNITURE.forEach(function (f) {
        jobs.push(loadImg(f.asset).then(function (im) { return { k: "f:" + f.key, im: im }; }));
      });
      jobs.push(svgToImage(hatSvgWithTransform("wreath", 0, 0, 1)).then(function (im) { return { k: "hat:wreath", im: im }; }));
      jobs.push(svgToImage(hatSvgWithTransform("beret", 0, 0, 1)).then(function (im) { return { k: "hat:beret", im: im }; }));
      jobs.push(svgToImage(hatSvgWithTransform("straw", 0, 0, 1)).then(function (im) { return { k: "hat:straw", im: im }; }));
      jobs.push(svgToImage(svgDoc(bouquetBody())).then(function (im) { return { k: "bouquet", im: im }; }));
      jobs.push(svgToImage(mannequinBaseSvg()).then(function (im) { return { k: "manBase", im: im }; }));
      jobs.push(svgToImage(mannequinArmSvg()).then(function (im) { return { k: "manArm", im: im }; }));
      ["sage", "pink", "butter", "navy"].forEach(function (c) {
        jobs.push(svgToImage(mannequinCloakSvg(c)).then(function (im) { return { k: "manCloak:" + c, im: im }; }));
      });
      ["cone", "wreath", "beret", "straw"].forEach(function (h) {
        /* 마네킹 머리(중심 148,204 · 머리끝 161)에 맞춰 캐릭터용 모자(기준 160,92)를 0.62배로 옮겨 그립니다 */
        jobs.push(svgToImage(hatSvgWithTransform(h, 48.8, 104, 0.62)).then(function (im) { return { k: "manHat:" + h, im: im }; }));
      });

      Promise.all(jobs).then(function (list) {
        list.forEach(function (o) {
          if (!o.im) return;
          if (o.k === "char") srcImg = o.im;
          else if (o.k.indexOf("f:") === 0) furnImgs[o.k.slice(2)] = o.im;
          else if (o.k.indexOf("hat:") === 0) hatImgs[o.k.slice(4)] = o.im;
          else if (o.k === "bouquet") bouquetImg = o.im;
          else if (o.k === "manBase") manBaseImg = o.im;
          else if (o.k === "manArm") manArmImg = o.im;
          else if (o.k.indexOf("manCloak:") === 0) manCloakImgs[o.k.slice(9)] = o.im;
          else if (o.k.indexOf("manHat:") === 0) manHatImgs[o.k.slice(7)] = o.im;
        });
        if (!srcImg) throw new Error("character-missing");
        prepareSource(srcImg);
        loadFurnTextures();
        buildScene();
        drawCharacterSprite(state.outfit);
        drawMannequinSprite(state.mannequin);
        renderer.render(scene, camera);
        lastNow = 0;
        rafId = requestAnimationFrame(tick);
        window.__parkPreviewReady = true;
      });
    } catch (err) {
      var fb = $("parkFallback");
      if (fb) fb.hidden = false;
      if (window.console && console.warn) console.warn("[park-preview] init failed", err);
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();

  /* 테스트·검증용 최소 공개 API (읽기/디버그) */
  window.TodayForestParkPreview = {
    version: VERSION,
    isReady: function () { return Boolean(window.__parkPreviewReady); },
    getState: function () {
      return {
        placed: state.placed.map(function (p) { return { id: p.id, k: p.k, x: p.x, z: p.z }; }),
        outfit: { hat: state.outfit.hat, cloak: state.outfit.cloak, prop: state.outfit.prop },
        mannequin: { set: state.mannequin.set, hat: state.mannequin.hat, cloak: state.mannequin.cloak, prop: state.mannequin.prop },
        cheers: state.cheers, tab: activeTab, pendingPlace: pendingPlace, selectedId: selectedId, movingId: movingId
      };
    },
    getCharPos: function () { return { x: charState.x, z: charState.z, moving: charState.moving }; },
    getMannequinScreen: function () { var p = projectToScreen(MANNEQUIN_X, 1.15, MANNEQUIN_Z); return { x: p.x, y: p.y }; },
    getCharScreen: function () { var p = projectToScreen(charState.x, CHAR_H * 0.5, charState.z); return { x: p.x, y: p.y }; },
    getScreenAt: function (x, y, z) { var p = projectToScreen(x, y, z); return { x: p.x, y: p.y }; },
    getItemScreen: function (id) {
      var it = findItem(id);
      if (!it || !it._mesh) return null;
      var v = new THREE.Vector3(0, 0.72, 0);
      it._mesh.updateWorldMatrix(true, false);
      it._mesh.localToWorld(v);
      var p = projectToScreen(v.x, v.y, v.z);
      return { x: p.x, y: p.y };
    },
  };
})();
