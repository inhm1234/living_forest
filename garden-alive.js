/* ==========================================================================
 * 오늘의숲 · 메인 정원 생동감 모듈 (garden-alive.js) v2
 *
 * 1) 레이어 정리 — 장식·방문 동물을 발밑 Y좌표 기준으로 나무 뒤/앞에 배치(z-index)
 * 2) 배치한 장식(.found-item) 하나하나에 성격에 맞는 자연스러운 애니메이션 부여
 *    - 꽃·꽃 들판: 바람에 살랑 스웨이        - 낙엽 더미(빵 바구니): 포근한 숨결 + 온기
 *    - 버섯: 은은한 호흡 + 포자 반짝임        - 반딧불 병·달빛 버섯등: 발광 + 반딧불
 *    - 리본·가지 봉투: 위쪽 고정 진자 흔들림  - 작은 다람쥐·고슴도치: 수채화 6프레임 동작 스프라이트(JSON 지속시간 루프) + 탭 반응
 *    - 돌·표지판·이끼꽃 숲길: 정지 + 햇빛 일렁임
 * 3) 은은한 빛내림·공기 입자·겨울 눈송이·바닥 풀빛 그라데이션
 * 4) 소리 안내 칩 (기본 음소거 상태에서 한 번에 켜기)
 *
 * 기존 app.js·garden-b1-ui.js·garden-life-motion.js 의 상태/이벤트는 건드리지 않고
 * 화면 위에 얹기만 합니다. 무거운 에셋 없이 CSS transform/opacity만 사용.
 * ========================================================================== */
(function () {
  "use strict";

  var WORLD_W = 390;
  var WORLD_H = 540;
  var SOUND_CHIP_KEY = "todayforest-sound-chip-dismissed-v1";

  var state = {
    ready: false,
    reduced: false,
    lite: false,
    winter: false,
    season: "winter",
    seasonPreview: false,
    layoutScheduled: false,
    chipFlash: false,
  };

  var els = {
    stage: null,
    world: null,
    treeWrap: null,
    treeImage: null,
    foundItemsLayer: null,
    sunbeams: null,
    pollen: null,
    weather: null,
    groundVeil: null,
    soundChip: null,
    seasonVeil: null,
    shimmers: null,
    fireflies: null,
    butterflies: null,
  };

  function $(id) { return document.getElementById(id); }
  function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }
  function rand(min, max) { return min + Math.random() * (max - min); }
  function safeGet(key) { try { return window.localStorage.getItem(key) || ""; } catch (e) { return ""; } }
  function safeSet(key, value) { try { window.localStorage.setItem(key, value); } catch (e) { /* 무시 */ } }

  // 레이아웃을 새로고침해도 같은 자리에 입자가 떠다니도록 고정 시드 난수를 씁니다.
  function seeded(seed) {
    var s = seed >>> 0;
    return function () {
      s += 0x6D2B79F5;
      var t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hashString(str) {
    var h = 2166136261 >>> 0;
    var text = String(str || "");
    for (var i = 0; i < text.length; i += 1) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  /* 사계절 판정 — forest-seasons.js(TodayForestSeason)가 있으면 그 값을 따르고,
     없으면 같은 규칙(한국 시간 달)으로 직접 계산합니다. ?season= 미리보기 포함. */
  function currentSeason() {
    var api = window.TodayForestSeason;
    if (api && typeof api.current === "function") {
      try {
        var info = api.current();
        if (info && info.key) return info;
      } catch (e) { /* 아래 직접 계산으로 */ }
    }
    var m = new Date().getMonth() + 1;
    try {
      var parts = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Seoul", month: "numeric" }).formatToParts(new Date());
      m = Number((parts.find(function (p) { return p.type === "month"; }) || {}).value || m);
    } catch (e2) { /* 기기 달 사용 */ }
    var key = (m === 12 || m === 1 || m === 2) ? "winter" : (m <= 5 ? "spring" : (m <= 8 ? "summer" : "autumn"));
    return { key: key, preview: false, month: m };
  }

  function isWinterSeason() {
    return currentSeason().key === "winter";
  }

  function isGardenVisible() {
    var app = $("gardenApp");
    return Boolean(app && !app.classList.contains("hidden") && !document.hidden);
  }

  function isDecorating() {
    var layer = els.foundItemsLayer;
    return Boolean(
      (layer && layer.classList.contains("is-decorating")) ||
      (els.stage && els.stage.classList.contains("is-garden-decorating"))
    );
  }

  /* ── 1. 정원의 공기·빛 (은은한 햇살·공기 입자·눈송이·바닥 그라데이션) ────── */
  function buildSky() {
    if (!els.world) return;

    var beams = document.createElement("div");
    beams.className = "garden-alive-layer garden-alive-sunbeams";
    beams.setAttribute("aria-hidden", "true");
    [["ga-beam-one", 14, 86, 18, 13],
     ["ga-beam-two", 40, 64, 21, 17],
     ["ga-beam-three", 64, 104, 16, 21]].forEach(function (b) {
      var beam = document.createElement("i");
      beam.className = "ga-beam " + b[0];
      beam.style.left = b[1] + "%";
      beam.style.width = b[2] + "px";
      beam.style.setProperty("--ga-beam-rot", b[3] + "deg");
      beam.style.animationDuration = b[4] + "s";
      beams.appendChild(beam);
    });
    els.world.appendChild(beams);
    els.sunbeams = beams;

    var pollen = document.createElement("div");
    pollen.className = "garden-alive-layer garden-alive-pollen";
    pollen.setAttribute("aria-hidden", "true");
    var rng = seeded(77003);
    var pCount = state.lite ? 4 : 8;
    for (var i = 0; i < pCount; i += 1) {
      var mote = document.createElement("i");
      mote.className = "ga-pollen";
      mote.style.setProperty("--ga-x", (12 + rng() * 76).toFixed(1) + "%");
      mote.style.setProperty("--ga-y", (32 + rng() * 44).toFixed(1) + "%");
      mote.style.setProperty("--ga-size", (2.6 + rng() * 3.4).toFixed(1) + "px");
      mote.style.setProperty("--ga-dx", (rng() * 46 - 20).toFixed(1) + "px");
      mote.style.setProperty("--ga-dy", (-(30 + rng() * 40)).toFixed(1) + "px");
      mote.style.setProperty("--ga-dur", (9 + rng() * 7).toFixed(2) + "s");
      mote.style.setProperty("--ga-delay", (-rng() * 14).toFixed(2) + "s");
      pollen.appendChild(mote);
    }
    els.world.appendChild(pollen);
    els.pollen = pollen;

    var weather = document.createElement("div");
    weather.className = "garden-alive-layer garden-alive-weather";
    weather.setAttribute("aria-hidden", "true");
    /* 2027-01-01 사계절 파티클: 봄 벚꽃잎 · 여름 윤슬 가루 · 가을 단풍잎 · 겨울 눈송이 (CSS transform/opacity만) */
    var SEASON_FALL = {
      spring: { cls: "is-petal", count: state.lite ? 5 : 9, size: [6, 10.5], dur: [13, 24], drift: [-72, 66], opacity: [0.55, 0.85] },
      summer: { cls: "is-glint", count: state.lite ? 4 : 7, size: [3, 5.5], dur: [9, 16], drift: [-40, 40], opacity: [0.35, 0.7] },
      autumn: { cls: "is-leaf", count: state.lite ? 5 : 9, size: [7, 11.5], dur: [14, 26], drift: [-80, 80], opacity: [0.6, 0.88] },
      winter: { cls: "is-snow", count: state.lite ? 6 : 10, size: [4, 8], dur: [14, 24], drift: [-30, 60], opacity: [0.6, 0.9] },
    };
    var spec = SEASON_FALL[state.season] || SEASON_FALL.winter;
    var wRng = seeded(31415);
    for (var j = 0; j < spec.count; j += 1) {
      var item = document.createElement("i");
      item.className = "ga-fall " + spec.cls;
      item.style.setProperty("--ga-x", (4 + wRng() * 92).toFixed(1) + "%");
      item.style.setProperty("--ga-size", (spec.size[0] + wRng() * (spec.size[1] - spec.size[0])).toFixed(1) + "px");
      item.style.setProperty("--ga-dur", (spec.dur[0] + wRng() * (spec.dur[1] - spec.dur[0])).toFixed(2) + "s");
      item.style.setProperty("--ga-delay", (-wRng() * 24).toFixed(2) + "s");
      item.style.setProperty("--ga-drift", (spec.drift[0] + wRng() * (spec.drift[1] - spec.drift[0])).toFixed(1) + "px");
      item.style.setProperty("--ga-opacity", (spec.opacity[0] + wRng() * (spec.opacity[1] - spec.opacity[0])).toFixed(2));
      item.style.setProperty("--ga-spin", ((wRng() < 0.5 ? -1 : 1) * (180 + wRng() * 240)).toFixed(0) + "deg");
      weather.appendChild(item);
    }
    els.world.appendChild(weather);
    els.weather = weather;

    /* 계절 빛결 안개(정원 배경 위, z-index 1 — 시간대 빛 위에 은은하게 깔립니다) */
    if (els.stage && !els.seasonVeil) {
      var veil = document.createElement("div");
      veil.className = "garden-alive-season-veil";
      veil.setAttribute("aria-hidden", "true");
      var timeAtmo = els.stage.querySelector(".time-atmosphere");
      if (timeAtmo && timeAtmo.parentNode === els.stage) els.stage.insertBefore(veil, timeAtmo);
      else els.stage.appendChild(veil);
      els.seasonVeil = veil;
    }
    if (state.season === "summer") buildSummerExtras();
  }

  /* 여름 전용 가벼운 장식: 햇살 윤슬(반짝임) · 낮 나비 · 밤 반딧불 (이미지 0, CSS만) */
  function buildSummerExtras() {
    if (!els.world) return;
    var shimmers = document.createElement("div");
    shimmers.className = "garden-alive-layer garden-alive-shimmers";
    shimmers.setAttribute("aria-hidden", "true");
    var rng = seeded(52026);
    var n = state.lite ? 5 : 8;
    for (var i = 0; i < n; i += 1) {
      var s = document.createElement("i");
      s.className = "ga-shimmer";
      s.style.setProperty("--gs-x", (6 + rng() * 88).toFixed(1) + "%");
      s.style.setProperty("--gs-y", (10 + rng() * 52).toFixed(1) + "%");
      s.style.setProperty("--gs-size", (6 + rng() * 7).toFixed(1) + "px");
      s.style.setProperty("--gs-dur", (2.6 + rng() * 2.8).toFixed(2) + "s");
      s.style.setProperty("--gs-delay", (-rng() * 5).toFixed(2) + "s");
      shimmers.appendChild(s);
    }
    els.world.appendChild(shimmers);
    els.shimmers = shimmers;

    var flies = document.createElement("div");
    flies.className = "garden-alive-layer garden-alive-fireflies";
    flies.setAttribute("aria-hidden", "true");
    var frng = seeded(52027);
    for (var f = 0; f < (state.lite ? 4 : 6); f += 1) {
      var fly = document.createElement("i");
      fly.style.setProperty("--gf-x", (12 + frng() * 76).toFixed(1) + "%");
      fly.style.setProperty("--gf-y", (46 + frng() * 38).toFixed(1) + "%");
      fly.style.setProperty("--gf-dur", (5.5 + frng() * 4).toFixed(2) + "s");
      fly.style.setProperty("--gf-delay", (-frng() * 6).toFixed(2) + "s");
      flies.appendChild(fly);
    }
    els.world.appendChild(flies);
    els.fireflies = flies;

    var butterflies = document.createElement("div");
    butterflies.className = "garden-alive-layer garden-alive-butterflies";
    butterflies.setAttribute("aria-hidden", "true");
    var brng = seeded(52028);
    var bCount = state.lite ? 1 : 2;
    for (var b = 0; b < bCount; b += 1) {
      var bf = document.createElement("span");
      bf.className = "ga-butterfly" + (b === 1 ? " is-two" : "");
      bf.style.setProperty("--gb-x", (b === 0 ? 24 : 66) + "%");
      bf.style.setProperty("--gb-y", (b === 0 ? 40 : 56) + "%");
      bf.style.setProperty("--gb-dur", (11 + brng() * 6).toFixed(2) + "s");
      bf.style.setProperty("--gb-delay", (-brng() * 6).toFixed(2) + "s");
      butterflies.appendChild(bf);
    }
    els.world.appendChild(butterflies);
    els.butterflies = butterflies;
  }

  // 정원 좌표계 아래 남는 민트 바닥: 굵은 풀 SVG 없이 아주 은은한 풀빛 그라데이션과
  // 느리게 숨 쉬는 빛무리만 깔아 정원이 바닥에 자연스럽게 이어지게 합니다.
  function buildGroundVeil() {
    if (!els.stage || els.groundVeil) return;
    var wrap = document.createElement("div");
    wrap.className = "garden-alive-ground-veil";
    wrap.setAttribute("aria-hidden", "true");
    var one = document.createElement("i");
    one.className = "ga-soft-glow is-one";
    var two = document.createElement("i");
    two.className = "ga-soft-glow is-two";
    wrap.appendChild(one);
    wrap.appendChild(two);
    els.stage.appendChild(wrap);
    els.groundVeil = wrap;
  }

  function syncAtmosphere() {
    if (!els.stage || !els.sunbeams) return;
    var period = els.stage.dataset.lifePeriod || els.stage.dataset.timeOfDay || "day";
    if (els.sunbeams.dataset.lifePeriod !== period) els.sunbeams.dataset.lifePeriod = period;
    if (els.weather) els.weather.dataset.lifePeriod = period;
  }

  /* ── 2. 배치한 장식 하나하나의 생명력 ─────────────────────────────────────
   * 모든 아이템 키(app.js foundItemCatalog + decoration-recipes 결과물)에 대해
   * 성격에 맞는 모션 종류와 폭·주기를 정합니다. 아직 모르는 새 장식은
   * 조용히 빛만 일렁이는 'static'으로 자연스럽게 떨어집니다. */
  var DECO_SPECS = {
    // 동물 — 숨쉬기 + 갸웃 + 짧은 이동 후 제자리(배치 위치 ±8~16px), 탭 반응
    tiny_squirrel: { kind: "animal", dur: [13.5, 17.5], hop: [8, 12], hopY: [3, 4.2], tilt: [1.8, 2.6] },
    tiny_hedgehog: { kind: "animal", dur: [12.5, 16.5], hop: [10, 15], hopY: [4, 5.4], tilt: [2.2, 3.2] },
    // 식물 — 밑동 고정 스웨이
    pink_wildflower: { kind: "flower", amp: [1.9, 2.5], dur: [4.4, 6.2] },
    white_daisies: { kind: "flower", amp: [1.8, 2.4], dur: [4.8, 6.6] },
    crafted_flower_meadow: { kind: "flower", amp: [1.0, 1.4], dur: [6.6, 8.6] },
    // 버섯 — 호흡 + 포자 반짝임 + 가끔 미세한 갸웃
    mushroom_pair: { kind: "mushroom", amp: [0.7, 1.1], dur: [5.4, 7.0], motes: 2 },
    amber_mushroom: { kind: "mushroom", amp: [0.8, 1.2], dur: [4.8, 6.6], motes: 2 },
    // 빛·마법 — 발광 호흡 + 떠다니는 반딧불
    firefly_jar: { kind: "glow", dur: [3.8, 5.4], motes: 3 },
    crafted_moonlit_mushroom_lamp: { kind: "glow", dur: [4.4, 6.2], motes: 4 },
    crafted_firefly_lantern: { kind: "glow", dur: [4.2, 6.0], motes: 4 },
    // 매달린 소품 — 위쪽 고정 진자
    forest_ribbon: { kind: "hang", amp: [1.5, 2.3], dur: [3.4, 5.0] },
    branch_letter: { kind: "hang", amp: [1.1, 1.7], dur: [4.2, 5.8] },
    // 낙엽 더미(빵 바구니) — 포근한 숨결 + 아주 여린 온기
    leafy_pile: { kind: "warm", dur: [5.8, 7.6], motes: 2 },
    crafted_hedgehog_house: { kind: "warm", dur: [6.4, 8.4], motes: 3 },
    // 정적 소품 — 움직이지 않고 햇빛만 일렁임
    mossy_round_rock: { kind: "static", dur: [9, 13] },
    little_sign: { kind: "static", dur: [8, 12] },
    // V3(2027-01-01) 새 기본 장식 4종
    // 도토리 찻잔 — 따뜻한 김 점이 피어오르는 온기
    acorn_mug: { kind: "warm", dur: [6.2, 8.4], motes: 2 },
    // 조약돌 디딤돌 · 작은 나무 벤치 — 정적 소품
    stone_stepping: { kind: "static", dur: [11, 15] },
    mini_bench: { kind: "static", dur: [9, 13] },
    // 종이 바람개비 — 꽃처럼 밑동을 축으로 산들바람에 살랑
    paper_windmill: { kind: "flower", amp: [2.6, 3.6], dur: [3.2, 4.6] },
    crafted_mossy_path: { kind: "static", dur: [10, 14] },
    crafted_forest_mailbox: { kind: "static", dur: [9, 13] },
    // 🫘 V4(2027-01-01) 숲콩 상점 1단계 10종
    // 촛불 — 은은한 호흡과 따뜻한 불빛 점
    shop_pinecone_candle: { kind: "glow", dur: [4.8, 6.6], motes: 2 },
    // 물뿌리개·목욕 그릇·그네 벤치·티 테이블·해먹 — 정지 소품(햇빛만 일렁임)
    shop_watering_can: { kind: "static", dur: [10, 14] },
    shop_bird_bath: { kind: "glow", dur: [5.4, 7.2], motes: 2 },
    shop_swing_bench: { kind: "static", dur: [9, 13] },
    shop_birch_tea_table: { kind: "static", dur: [9, 13] },
    shop_rope_hammock: { kind: "static", dur: [8, 12] },
    // 밀짚 파라솔 — 꽃처럼 산들바람에 살랑
    shop_straw_parasol: { kind: "flower", amp: [1.2, 1.9], dur: [4.8, 6.6] },
    // 아치문 — 반짝이는 달빛 점
    shop_moss_arch_gate: { kind: "glow", dur: [5.0, 7.0], motes: 3 },
    // 작은 연못과 나뭇다리 — 물결 위 반짝임
    shop_pond_bridge: { kind: "glow", dur: [4.4, 6.2], motes: 3 },
    // 작은 유리 온실 — 유리 너머 따뜻한 발광
    shop_glass_greenhouse: { kind: "glow", dur: [4.8, 6.6], motes: 4 },
  };
  var DEFAULT_DECO_SPEC = { kind: "static", dur: [9, 13] };

  // 반딧불·포자·온기 빛 점이 떠다닐 자리([left%, top%, 크기px])
  var MOTE_SPOTS = {
    firefly_jar: [[27, 46, 3.6], [74, 34, 3.2], [50, 16, 3.8], [64, 60, 2.8]],
    crafted_moonlit_mushroom_lamp: [[16, 34, 4.2], [84, 28, 3.8], [28, 58, 3.4], [72, 62, 3.6]],
    crafted_firefly_lantern: [[32, 48, 3.8], [68, 42, 3.4], [50, 38, 3.6], [60, 64, 2.8]],
    crafted_hedgehog_house: [[54, 58, 3.6], [42, 54, 2.8], [64, 52, 2.8]],
    amber_mushroom: [[30, 26, 2.8], [66, 22, 2.6]],
    mushroom_pair: [[35, 22, 2.8], [68, 38, 2.5]],
    leafy_pile: [[38, 46, 5.2], [62, 40, 4.6]],
    acorn_mug: [[50, 26, 3.0], [58, 36, 2.4]],
    shop_pinecone_candle: [[50, 24, 3.0], [56, 32, 2.4]],
    shop_bird_bath: [[46, 34, 2.8], [58, 40, 2.4]],
    shop_moss_arch_gate: [[30, 40, 3.6], [70, 36, 3.2], [50, 22, 3.4]],
    shop_pond_bridge: [[35, 52, 3.4], [62, 48, 3.2], [48, 44, 2.8]],
    shop_glass_greenhouse: [[38, 36, 3.6], [62, 30, 3.2], [50, 48, 3.0]],
    __default: [[24, 30, 3.2], [70, 26, 3.0], [48, 18, 2.8], [60, 60, 2.8]],
  };

  var DECO_CLASSES = [
    "ga-deco",
    "ga-deco-flower", "ga-deco-warm", "ga-deco-mushroom", "ga-deco-glow",
    "ga-deco-hang", "ga-deco-animal", "ga-deco-static",
  ];

  /* ── 2-b. 수채화 6프레임 동작 스프라이트 (다람쥐·고슴도치) ─────────────────
   * tiny_squirrel · tiny_hedgehog 자리에만 적용합니다. 192px 셀 시트(1152×192, 6칸)를
   * JSON(squirrel-sheet.json · hedgehog-sheet.json)의 프레임 지속시간 그대로 재생하고,
   * 원본 정적 img는 opacity:0으로 시각적으로만 숨겨 레이아웃 크기·드래그/탭 히트박스는
   * 그대로 둡니다. 시트 로드에 실패하면 기존 img·모션이 fallback으로 그대로 보입니다. */
  var SPRITE_SPECS = {
    tiny_squirrel: {
      sheet: "assets/decorations/sprites/tiny-squirrel-sheet-v1.webp",
      durations: [560, 340, 400, 260, 260, 460],
      total: 2280,
    },
    tiny_hedgehog: {
      sheet: "assets/decorations/sprites/tiny-hedgehog-sheet-v1.webp",
      durations: [560, 360, 340, 380, 520, 440],
      total: 2600,
    },
  };
  var spriteLoad = {}; // key -> "loading" | "ok" | "error"
  var spriteLoop = { raf: 0 };

  function createSpriteNode(item) {
    if (item.querySelector(".ga-sprite")) return;
    var sprite = document.createElement("span");
    sprite.className = "ga-sprite";
    sprite.setAttribute("aria-hidden", "true");
    var strip = document.createElement("i");
    strip.className = "ga-sprite-strip";
    sprite.appendChild(strip);
    item.appendChild(sprite);
  }

  function loadSpriteSheet(key) {
    var spec = SPRITE_SPECS[key];
    if (!spec || spriteLoad[key]) return;
    spriteLoad[key] = "loading";
    var probe = new Image();
    probe.onload = function () {
      spriteLoad[key] = "ok";
      syncAllSprites();
    };
    probe.onerror = function () {
      spriteLoad[key] = "error"; // 원본 img + 기존 모션 fallback 유지
      syncAllSprites();
    };
    probe.src = spec.sheet;
  }

  function setSpriteFrame(item, frame) {
    var spec = SPRITE_SPECS[item.getAttribute("data-found-item")];
    var f = spec ? clamp(frame, 0, spec.durations.length - 1) : 0;
    if (item.dataset.gaFrame !== String(f)) {
      item.dataset.gaFrame = String(f);
      item.style.setProperty("--ga-frame", String(f));
    }
  }

  function syncSprite(item) {
    var key = item.getAttribute("data-found-item") || "";
    var spec = SPRITE_SPECS[key];
    if (!spec) return;
    if (!spriteLoad[key]) loadSpriteSheet(key);
    if (spriteLoad[key] === "error") return;
    createSpriteNode(item);
    if (spriteLoad[key] !== "ok" || item.classList.contains("ga-has-sprite")) return;
    item.classList.add("ga-has-sprite");
    var seed = hashString(String(item.dataset.foundItemId || "") + "|sprite|" + key);
    item._gaSpritePhase = seed % spec.total; // 장식마다 다른 위상에서 시작
    item._gaSpriteStart = 0;
    setSpriteFrame(item, 0);
  }

  function syncAllSprites() {
    var layer = els.foundItemsLayer;
    if (!layer) return;
    layer.querySelectorAll(".found-item[data-found-item]").forEach(syncSprite);
    startSpriteLoop();
  }

  function pauseAllSprites() {
    var layer = els.foundItemsLayer;
    if (!layer) return;
    layer.querySelectorAll(".found-item.ga-has-sprite").forEach(function (item) {
      setSpriteFrame(item, 0); // 1번 기본 프레임 정지
      item._gaSpriteStart = 0; // 다시 재생할 때 1번 프레임부터
    });
  }

  function spriteLoopTick(now) {
    spriteLoop.raf = 0;
    if (!isGardenVisible()) return; // 다음 레이아웃·가시성 이벤트에서 재시작
    var layer = els.foundItemsLayer;
    if (!layer) return;
    var items = layer.querySelectorAll(".found-item.ga-has-sprite");
    if (!items.length) return;
    if (isDecorating() || state.reduced) {
      pauseAllSprites();
      return; // 꾸미기 종료·모션 설정 변경 이벤트에서 재시작
    }
    for (var i = 0; i < items.length; i += 1) {
      var item = items[i];
      var spec = SPRITE_SPECS[item.getAttribute("data-found-item")];
      if (!spec) continue;
      if (!item._gaSpriteStart) item._gaSpriteStart = now - (item._gaSpritePhase || 0);
      var elapsed = (now - item._gaSpriteStart) % spec.total;
      if (elapsed < 0) elapsed += spec.total;
      var acc = 0;
      var frame = spec.durations.length - 1;
      for (var f = 0; f < spec.durations.length; f += 1) {
        acc += spec.durations[f];
        if (elapsed < acc) { frame = f; break; }
      }
      setSpriteFrame(item, frame);
    }
    spriteLoop.raf = window.requestAnimationFrame(spriteLoopTick);
  }

  function startSpriteLoop() {
    if (spriteLoop.raf) return;
    if (!isGardenVisible() || isDecorating() || state.reduced) {
      pauseAllSprites();
      return;
    }
    spriteLoop.raf = window.requestAnimationFrame(spriteLoopTick);
  }

  function buildMotes(item, key, spec, kind, rng) {
    var want = spec.motes || 0;
    var existing = item.querySelector(".ga-deco-motes");
    if (!want) {
      if (existing) existing.parentNode.removeChild(existing);
      return;
    }
    if (existing) return; // 이미 붙어 있으면 그대로 둡니다.
    var motes = document.createElement("span");
    motes.className = "ga-deco-motes" + (kind === "warm" ? " is-steam" : "");
    motes.setAttribute("aria-hidden", "true");
    var spots = MOTE_SPOTS[key] || MOTE_SPOTS.__default;
    for (var i = 0; i < want; i += 1) {
      var spot = spots[i % spots.length];
      var dot = document.createElement("i");
      dot.style.setProperty("--mx", spot[0] + "%");
      dot.style.setProperty("--my", spot[1] + "%");
      dot.style.setProperty("--msize", (spot[2] || 3.4).toFixed(1) + "px");
      var mdur = (kind === "warm" ? 6.8 : 4.6) + rng() * 3.4;
      dot.style.setProperty("--mdur", mdur.toFixed(2) + "s");
      dot.style.setProperty("--mdelay", (-(rng() * mdur)).toFixed(2) + "s");
      dot.style.setProperty("--mdx", (rng() * 10 - 5).toFixed(1) + "px");
      dot.style.setProperty("--mdy", (-(6 + rng() * (kind === "warm" ? 12 : 8))).toFixed(1) + "px");
      dot.style.setProperty("--mpeak", (kind === "warm" ? 0.5 + rng() * 0.2 : 0.55 + rng() * 0.35).toFixed(2));
      motes.appendChild(dot);
    }
    item.appendChild(motes);
  }

  // 장식마다 고유한 주기·위상·진폭을 넣습니다(같은 장식이 여러 개여도 서로 다르게 움직임).
  function applyDecorationLife() {
    var layer = els.foundItemsLayer;
    if (!layer) return;
    var items = layer.querySelectorAll(".found-item");
    for (var n = 0; n < items.length; n += 1) {
      var item = items[n];
      var key = item.getAttribute("data-found-item") || "";
      var spec = DECO_SPECS[key] || DEFAULT_DECO_SPEC;
      var kind = spec.kind;

      if (item.dataset.gaKind !== kind || !item.classList.contains("ga-deco-" + kind)) {
        for (var c = 0; c < DECO_CLASSES.length; c += 1) item.classList.remove(DECO_CLASSES[c]);
        item.classList.add("ga-deco", "ga-deco-" + kind);
        item.dataset.gaKind = kind;
      }

      var seed = hashString(String(item.dataset.foundItemId || "") + "|" + key);
      var rng = seeded(seed || 1);
      var durRange = spec.dur || [5, 7];
      var dur = durRange[0] + rng() * (durRange[1] - durRange[0]);
      item.style.setProperty("--ga-dur", dur.toFixed(2) + "s");
      item.style.setProperty("--ga-delay", (-(rng() * dur)).toFixed(2) + "s");

      if (spec.amp) {
        var amp = spec.amp[0] + rng() * (spec.amp[1] - spec.amp[0]);
        item.style.setProperty("--ga-amp", amp.toFixed(2) + "deg");
      }
      if (kind === "animal") {
        var tilt = spec.tilt[0] + rng() * (spec.tilt[1] - spec.tilt[0]);
        var hop = spec.hop[0] + rng() * (spec.hop[1] - spec.hop[0]);
        var hopY = spec.hopY[0] + rng() * (spec.hopY[1] - spec.hopY[0]);
        var dir = rng() < 0.5 ? -1 : 1;
        item.style.setProperty("--ga-tilt", tilt.toFixed(2) + "deg");
        item.style.setProperty("--ga-hop-x", (hop * dir).toFixed(1) + "px");
        item.style.setProperty("--ga-hop-y", hopY.toFixed(2) + "px");
      }

      buildMotes(item, key, spec, kind, rng);
      syncSprite(item);
    }
    startSpriteLoop();
  }

  function spawnBurst(item) {
    var old = item.querySelector(".ga-deco-burst");
    if (old) old.parentNode.removeChild(old);
    var burst = document.createElement("span");
    burst.className = "ga-deco-burst";
    burst.setAttribute("aria-hidden", "true");
    var count = 4;
    for (var i = 0; i < count; i += 1) {
      var p = document.createElement("i");
      var angle = (Math.PI * 2 * i) / count + rand(-0.35, 0.35);
      var dist = rand(13, 22);
      p.style.setProperty("--bpx", (Math.cos(angle) * dist).toFixed(1) + "px");
      p.style.setProperty("--bpy", (Math.sin(angle) * dist - 8).toFixed(1) + "px");
      p.style.setProperty("--bsize", (4.5 + Math.random() * 2.5).toFixed(1) + "px");
      p.style.setProperty("--bdelay", (i * 0.04).toFixed(2) + "s");
      burst.appendChild(p);
    }
    item.appendChild(burst);
    window.setTimeout(function () {
      if (burst.parentNode === item) item.removeChild(burst);
    }, 1400);
  }

  // 동물 장식(작은 다람쥐·작은 고슴도치)을 탭하면 살짝 튕기며 반짝임 + 효과음으로 반응합니다.
  function reactAnimal(item) {
    if (!item) return;
    var key = item.getAttribute("data-found-item") || "";
    item.classList.remove("is-ga-happy");
    void item.offsetWidth; // 같은 장식을 연달아 눌러도 처음부터 다시 튀게 합니다.
    item.classList.add("is-ga-happy");
    spawnBurst(item);
    window.clearTimeout(item._gaHappyTimer);
    item._gaHappyTimer = window.setTimeout(function () {
      item.classList.remove("is-ga-happy");
    }, 1050);

    var api = window.TodayForestAmbience;
    if (api) {
      try {
        if (key === "tiny_squirrel" && typeof api.playSquirrelChirp === "function") {
          api.playSquirrelChirp();
        } else if (typeof api.playNote === "function") {
          api.playNote(key === "tiny_hedgehog" ? 3 : 4);
        }
      } catch (e) { /* 소리가 나지 않아도 반응은 남습니다. */ }
    }
  }

  function bindDecorationTaps() {
    var layer = els.foundItemsLayer;
    if (!layer || layer.dataset.gaTapBound === "1") return;
    layer.dataset.gaTapBound = "1";
    layer.addEventListener("click", function (event) {
      if (isDecorating()) return;
      var item = event.target && event.target.closest ? event.target.closest(".found-item.ga-deco-animal") : null;
      if (!item || !layer.contains(item)) return;
      event.stopPropagation();
      reactAnimal(item);
    });
  }

  /* ── 3. 레이어 Y정렬 ──────────────────────────────────────────────────── */
  function scheduleLayout() {
    if (state.layoutScheduled) return;
    state.layoutScheduled = true;
    requestAnimationFrame(function () {
      state.layoutScheduled = false;
      layoutActors();
    });
  }

  function layoutActors() {
    var world = els.world;
    if (!world) return;
    var wr = world.getBoundingClientRect();
    if (!wr.width || !wr.height) return;

    // offsetTop/offsetHeight는 장식 등장 애니메이션(transform)과 world 배율에 영향을 받지 않는
    // 정원 세계(390×540) 기준 레이아웃 좌표라서 발밑 Y를 정확하게 잡을 수 있습니다.
    function footWorldY(el) {
      if (el.offsetHeight > 0) return el.offsetTop + el.offsetHeight;
      var r = el.getBoundingClientRect();
      return ((r.bottom - wr.top) / wr.height) * WORLD_H;
    }

    // 꾸미기 중에는 모든 장식이 손 조작할 수 있게 레이어 전체가 맨 위(z 2000)에 있습니다.
    var layer = els.foundItemsLayer;
    var decorating = Boolean(layer && layer.classList.contains("is-decorating"));
    if (layer) {
      layer.querySelectorAll(".found-item").forEach(function (el) {
        if (el.classList.contains("is-moving")) return;
        var fy = clamp(footWorldY(el), 0, WORLD_H);
        var y = Math.round(fy);
        var slotMatch = el.className.match(/found-item-([a-z_]+)/);
        var slot = slotMatch ? slotMatch[1] : "";
        var custom = el.classList.contains("has-custom-position");
        // 하늘 높이 놓인 것(발 위치가 나무 아래쪽 위, y<235)만 나무 뒤 평면으로 보내고,
        // 나무 위에 올린 편지·리본·꽃 장식은 모두 나무 앞에서 보이도록 Y순으로 정렬합니다.
        var behind = !decorating && (fy < 235 || (!custom && /back_garden/.test(slot) && fy < 235));
        el.style.zIndex = behind ? String(10 + Math.min(280, y)) : String(500 + y + 1);
        el.dataset.gaPlane = behind ? "back" : "front";
      });
    }

    world.querySelectorAll(".animal-v2-visitor, .animal-v2-trace").forEach(function (el) {
      var y = Math.round(clamp(footWorldY(el), 0, WORLD_H));
      el.style.setProperty("--ga-z", String(500 + y + 2));
    });

    syncAtmosphere();
    startSpriteLoop();
  }

  /* ── 4. 소리 안내 칩 ──────────────────────────────────────────────────── */
  function soundEnabled() {
    var api = window.TodayForestAmbience;
    return Boolean(api && typeof api.isEnabled === "function" && api.isEnabled());
  }

  function ensureSoundChip() {
    if (els.soundChip || !els.stage) return;
    var btn = document.createElement("button");
    btn.type = "button";
    btn.id = "gardenAliveSoundChip";
    btn.className = "ga-sound-chip";
    btn.setAttribute("aria-label", "숲 소리 켜기");
    btn.innerHTML = '<span class="ga-sound-chip-icon" aria-hidden="true">🔊</span><span class="ga-sound-chip-text">숲 소리 켜기</span>';
    btn.addEventListener("click", function (event) {
      event.stopPropagation();
      if (window.TodayForestAmbience && typeof window.TodayForestAmbience.setEnabled === "function") {
        state.chipFlash = true;
        window.TodayForestAmbience.setEnabled(true);
      }
      safeSet(SOUND_CHIP_KEY, "1");
      btn.hidden = false;
      btn.classList.add("is-on");
      btn.querySelector(".ga-sound-chip-icon").textContent = "🎵";
      btn.querySelector(".ga-sound-chip-text").textContent = "숲 소리가 켜졌어요";
      btn.setAttribute("aria-label", "숲 소리가 켜졌어요");
      window.setTimeout(function () {
        state.chipFlash = false;
        btn.hidden = true;
      }, 1500);
    });
    els.stage.appendChild(btn);
    els.soundChip = btn;
    syncSoundChip();

    // 상단 소리 토글(🔇/🔊)과 상태를 맞춥니다.
    var toggle = $("forestSoundToggle");
    if (toggle && window.MutationObserver && !toggle.dataset.gaChipObserved) {
      toggle.dataset.gaChipObserved = "1";
      var last = toggle.dataset.soundState;
      new MutationObserver(function () {
        var nowState = toggle.dataset.soundState;
        if (last === "on" && nowState === "off") safeSet(SOUND_CHIP_KEY, "1"); // 직접 끈 경우 안내 칩을 다시 띄우지 않습니다.
        last = nowState;
        syncSoundChip();
      }).observe(toggle, { attributes: true, attributeFilter: ["data-sound-state", "class"] });
    }
  }

  function syncSoundChip() {
    var chip = els.soundChip;
    if (!chip) return;
    if (state.chipFlash) return; // 방금 켠 피드백("숲 소리가 켜졌어요")을 잠깐 보여 줍니다.
    var enabled = soundEnabled();
    var dismissed = safeGet(SOUND_CHIP_KEY) === "1";
    if (enabled || dismissed) {
      chip.classList.remove("is-on");
      chip.hidden = true;
      return;
    }
    chip.classList.remove("is-on");
    chip.hidden = false;
    chip.querySelector(".ga-sound-chip-icon").textContent = "🔊";
    chip.querySelector(".ga-sound-chip-text").textContent = "숲 소리 켜기";
    chip.setAttribute("aria-label", "숲 소리 켜기");
  }

  /* ── 5. 초기화 & 관찰자 ────────────────────────────────────────────────── */
  function bindObservers() {
    if (!window.MutationObserver) return;
    // 장식 목록이 다시 그려질 때마다(발견·꾸미기 시작/취소·저장·편지 선물) 생명력을 다시 입힙니다.
    if (els.foundItemsLayer) {
      new MutationObserver(function () {
        applyDecorationLife();
        scheduleLayout();
      }).observe(els.foundItemsLayer, { childList: true, attributes: true, attributeFilter: ["class"] });
    }
    if (els.stage) {
      new MutationObserver(function () {
        scheduleLayout();
        syncAtmosphere();
        syncSoundChip();
      }).observe(els.stage, { attributes: true, attributeFilter: ["class", "data-time-of-day", "data-life-period", "data-tree-stage"] });
    }
    if (els.treeImage) {
      new MutationObserver(function () {
        scheduleLayout();
      }).observe(els.treeImage, { attributes: true, attributeFilter: ["src", "data-tree-growth-stage", "style", "class"] });
    }
    var app = $("gardenApp");
    if (app) {
      new MutationObserver(function () {
        if (isGardenVisible()) scheduleLayout();
      }).observe(app, { attributes: true, attributeFilter: ["class"] });
    }
  }

  function onResize() {
    scheduleLayout();
  }

  function init() {
    if (state.ready) return;
    els.stage = $("gardenStage");
    els.world = $("gardenWorld");
    els.treeWrap = $("treeWrap");
    els.treeImage = $("treeImage");
    els.foundItemsLayer = $("foundItemsLayer");
    if (!els.stage || !els.world || !els.treeImage) return;
    state.ready = true;

    state.lite = (function () {
      var memory = Number(navigator.deviceMemory || 0);
      var cores = Number(navigator.hardwareConcurrency || 0);
      return (memory > 0 && memory <= 2) || (cores > 0 && cores <= 2);
    })();
    var seasonInfo = currentSeason();
    state.season = seasonInfo.key;
    state.seasonPreview = Boolean(seasonInfo.preview);
    state.winter = state.season === "winter";
    if (els.stage) els.stage.dataset.season = state.season;
    try {
      var mq = window.matchMedia("(prefers-reduced-motion: reduce)");
      state.reduced = mq.matches;
      if (mq.addEventListener) {
        mq.addEventListener("change", function (e) {
          state.reduced = e.matches;
          if (state.reduced) pauseAllSprites();
          else startSpriteLoop();
        });
      }
    } catch (e) { state.reduced = false; }

    buildSky();
    buildGroundVeil();
    ensureSoundChip();
    bindDecorationTaps();
    applyDecorationLife();
    layoutActors();
    syncAtmosphere();
    bindObservers();

    document.addEventListener("visibilitychange", function () {
      if (!document.hidden) scheduleLayout();
    });
    window.addEventListener("resize", onResize, { passive: true });
    window.addEventListener("pageshow", function () {
      applyDecorationLife();
      scheduleLayout();
      syncAtmosphere();
      syncSoundChip();
    });
    window.addEventListener("todayforest:garden-session-ready", function () {
      applyDecorationLife();
      scheduleLayout();
      syncSoundChip();
    });
    window.addEventListener("todayforest:garden-time-changed", syncAtmosphere);
    window.addEventListener("todayforest:world-closed", function () {
      scheduleLayout();
    });

    // 늦게 로드된 모듈(안부 편지 등)이 토글을 옮길 수 있어 한 번 더 맞춥니다.
    window.setTimeout(function () { syncSoundChip(); applyDecorationLife(); scheduleLayout(); }, 1500);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }

  window.TodayForestGardenAlive = {
    refresh: function () { applyDecorationLife(); scheduleLayout(); syncAtmosphere(); syncSoundChip(); },
    reactAnimal: function (item) {
      if (typeof item === "string") item = els.foundItemsLayer ? els.foundItemsLayer.querySelector('.found-item[data-found-item-id="' + item.replace(/"/g, '\\"') + '"]') : null;
      reactAnimal(item);
    },
    debugState: function () {
      var items = els.foundItemsLayer ? Array.prototype.slice.call(els.foundItemsLayer.querySelectorAll(".found-item")) : [];
      var categories = {};
      var motes = 0;
      items.forEach(function (el) {
        var kind = el.dataset.gaKind || "none";
        categories[kind] = (categories[kind] || 0) + 1;
        motes += el.querySelectorAll(".ga-deco-motes i").length;
      });
      return {
        ready: state.ready,
        winter: state.winter,
        season: state.season,
        seasonPreview: state.seasonPreview,
        reduced: state.reduced,
        lite: state.lite,
        decorating: isDecorating(),
        decorations: { total: items.length, categories: categories, motes: motes },
        sprites: items.filter(function (el) { return el.classList.contains("ga-has-sprite"); }).map(function (el) {
          var key = el.getAttribute("data-found-item") || "";
          var spec = SPRITE_SPECS[key];
          return { key: key, frame: Number(el.dataset.gaFrame || 0), frames: spec ? spec.durations.length : 0 };
        }),
        spriteSheets: spriteLoad,
        soundChip: els.soundChip ? { hidden: els.soundChip.hidden, text: (els.soundChip.textContent || "").trim() } : null,
        atmosphere: {
          beams: els.sunbeams ? els.sunbeams.children.length : 0,
          pollen: els.pollen ? els.pollen.children.length : 0,
          weather: els.weather ? els.weather.children.length : 0,
          winter: state.winter,
          season: state.season,
          kinds: els.weather ? Array.prototype.map.call(els.weather.children, function (el) {
            var m = String(el.className).match(/is-(petal|glint|leaf|snow|mote)/);
            return m ? m[1] : "none";
          }) : [],
          shimmers: els.shimmers ? els.shimmers.children.length : 0,
          fireflies: els.fireflies ? els.fireflies.children.length : 0,
          butterflies: els.butterflies ? els.butterflies.children.length : 0,
          seasonVeil: Boolean(els.seasonVeil),
          groundVeil: Boolean(els.groundVeil),
        },
        period: els.sunbeams ? els.sunbeams.dataset.lifePeriod : null,
      };
    },
  };
})();
