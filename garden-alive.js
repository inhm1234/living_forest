/* ==========================================================================
 * 오늘의숲 · 메인 정원 생동감 모듈 (garden-alive.js)
 *
 * 1) 레이어 정리 — 장식·방문 동물을 발밑 Y좌표 기준으로 나무 뒤/앞에 배치(z-index)
 * 2) 흔들리는 들꽃·클로버·풀, 빛내림(햇살·노을·달빛), 꽃가루, 겨울 눈송이·낙엽
 * 3) 나무를 타고 노는 다람쥐 (땅 통통 → 줄기 타기 → 가지에서 꼬리 흔들며 쉬기, 탭 반응)
 * 4) 소리 안내 칩 (기본 음소거 상태에서 한 번에 켜기)
 *
 * 기존 app.js·garden-b1-ui.js·garden-life-motion.js 의 상태/이벤트는 건드리지 않고
 * 화면 위에 얹기만 합니다. 무거운 에셋 없이 인라인 SVG + CSS transform/opacity만 사용.
 * ========================================================================== */
(function () {
  "use strict";

  var WORLD_W = 390;
  var WORLD_H = 540;
  var SOUND_CHIP_KEY = "todayforest-sound-chip-dismissed-v1";
  var SQUIRREL_HINT_KEY = "todayforest-alive-squirrel-hint-v1";
  var SQ_HAPPY_HINT_KEY = "todayforest-alive-heart-hint-v1";

  var state = {
    ready: false,
    reduced: false,
    lite: false,
    winter: false,
    layoutScheduled: false,
    chipFlash: false,
    sqHintTimer: 0,
  };

  var els = {
    stage: null,
    world: null,
    treeWrap: null,
    treeImage: null,
    foundItemsLayer: null,
    floraBack: null,
    floraFront: null,
    sunbeams: null,
    pollen: null,
    weather: null,
    meadow: null,
    squirrel: null,
    sqTurn: null,
    sqBubble: null,
    sqParticles: null,
    soundChip: null,
  };

  function $(id) { return document.getElementById(id); }
  function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function rand(min, max) { return min + Math.random() * (max - min); }
  function easeInOut(t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }
  function safeGet(key) { try { return window.localStorage.getItem(key) || ""; } catch (e) { return ""; } }
  function safeSet(key, value) { try { window.localStorage.setItem(key, value); } catch (e) { /* 무시 */ } }

  // 레이아웃을 새로고침해도 같은 자리에 꽃이 피도록 고정 시드 난수를 씁니다.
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

  function isWinterSeason() {
    try {
      var parts = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Seoul", month: "numeric" }).formatToParts(new Date());
      var month = Number((parts.find(function (p) { return p.type === "month"; }) || {}).value || new Date().getMonth() + 1);
      return month === 12 || month === 1 || month === 2;
    } catch (e) {
      var m = new Date().getMonth() + 1;
      return m === 12 || m === 1 || m === 2;
    }
  }

  function isGardenVisible() {
    var app = $("gardenApp");
    return Boolean(app && !app.classList.contains("hidden") && !document.hidden);
  }

  /* ── 인라인 SVG 스프라이트 (들꽃·풀·클로버·낙엽) ───────────────────────── */
  var FLORA = {
    "ga-grass": { vb: "0 0 40 40", ratio: 1 },
    "ga-clover": { vb: "0 0 40 44", ratio: 1.1 },
    "ga-daisy": { vb: "0 0 44 56", ratio: 1.27 },
    "ga-pink": { vb: "0 0 44 54", ratio: 1.23 },
    "ga-yellow": { vb: "0 0 40 50", ratio: 1.25 },
    "ga-fern": { vb: "0 0 48 56", ratio: 1.17 },
    "ga-leaf": { vb: "0 0 24 24", ratio: 1 }
  };

  function spriteMarkup() {
    return '' +
      '<svg id="gardenAliveSprite" aria-hidden="true" focusable="false" style="position:absolute;width:0;height:0;overflow:hidden">' +
      '<defs>' +
      // 풀포기
      '<symbol id="ga-grass" viewBox="0 0 40 40">' +
        '<path d="M20 40C19 29 15 21 8 12c8 4 12 12 13 20 1-10 5-19 11-26-4 10-6 21-6 34Z" fill="#84c07c"/>' +
        '<path d="M20 40c0-9-2-17-5-24 5 6 7 14 7 24Z" fill="#a6d694" opacity=".92"/>' +
        '<path d="M24 40c3-9 7-15 13-19-5 7-7 12-9 19Z" fill="#6cab6d"/>' +
      '</symbol>' +
      // 클로버
      '<symbol id="ga-clover" viewBox="0 0 40 44">' +
        '<path d="M20 42c0-8 0-14 0-20" stroke="#6fa56c" stroke-width="2.4" fill="none" stroke-linecap="round"/>' +
        '<path d="M11 30C5 28 3 24 4 20c4 3 7 6 9 9Z" fill="#86c98a"/>' +
        '<ellipse cx="13" cy="17" rx="8" ry="7.4" fill="#7cc283"/><ellipse cx="27" cy="17" rx="8" ry="7.4" fill="#90d292"/>' +
        '<ellipse cx="20" cy="9" rx="8" ry="7" fill="#9fdc9c"/><circle cx="20" cy="16" r="2.2" fill="#5fa368"/>' +
        '<path d="M14 14c1.5-1.8 3.5-2.6 5.6-2.8" fill="none" stroke="#e4f7df" stroke-width="1.6" stroke-linecap="round" opacity=".8"/>' +
      '</symbol>' +
      // 흰 데이지
      '<symbol id="ga-daisy" viewBox="0 0 44 56">' +
        '<path d="M22 54c-1-12 2-22 0-32" stroke="#77b07a" stroke-width="2.4" fill="none" stroke-linecap="round"/>' +
        '<path d="M21 42c-7-2-10-6-11-11 5 2 9 5 11 9Z" fill="#8cc98c"/>' +
        '<path d="M23 46c6-1 10-4 12-8-5 1-9 3-12 6Z" fill="#7dbf82"/>' +
        '<g fill="#fffdf6" stroke="#e7dcc4" stroke-width="1">' +
          '<ellipse cx="22" cy="8" rx="4" ry="7"/><ellipse cx="33" cy="13" rx="4" ry="7" transform="rotate(45 33 13)"/>' +
          '<ellipse cx="36" cy="23" rx="4" ry="7" transform="rotate(90 36 23)"/><ellipse cx="30" cy="32" rx="4" ry="7" transform="rotate(135 30 32)"/>' +
          '<ellipse cx="14" cy="32" rx="4" ry="7" transform="rotate(225 14 32)"/><ellipse cx="8" cy="23" rx="4" ry="7" transform="rotate(90 8 23)"/>' +
          '<ellipse cx="11" cy="13" rx="4" ry="7" transform="rotate(-45 11 13)"/>' +
        '</g>' +
        '<circle cx="22" cy="22" r="5.4" fill="#ffd76a" stroke="#f0bd4b" stroke-width="1"/>' +
        '<circle cx="20" cy="20.5" r="1.4" fill="#fff3c0"/>' +
      '</symbol>' +
      // 분홍 들꽃
      '<symbol id="ga-pink" viewBox="0 0 44 54">' +
        '<path d="M22 52c-1-11 2-20 0-28" stroke="#78b07c" stroke-width="2.4" fill="none" stroke-linecap="round"/>' +
        '<path d="M21 42c-6-1-9-4-11-8 5 1 8 4 11 6Z" fill="#8cc98c"/>' +
        '<path d="M23 38c5-2 8-5 9-9-4 2-7 4-9 7Z" fill="#7dbf82"/>' +
        '<g fill="#ffb9cf" stroke="#f191b1" stroke-width="1.1">' +
          '<circle cx="22" cy="12" r="6"/><circle cx="31" cy="17" r="6"/><circle cx="29" cy="27" r="6"/>' +
          '<circle cx="15" cy="27" r="6"/><circle cx="13" cy="17" r="6"/>' +
        '</g>' +
        '<circle cx="22" cy="21" r="4.6" fill="#ffe38a" stroke="#f0c258" stroke-width="1"/>' +
        '<circle cx="20.5" cy="19.6" r="1.2" fill="#fff6cf"/>' +
      '</symbol>' +
      // 노란 꽃
      '<symbol id="ga-yellow" viewBox="0 0 40 50">' +
        '<path d="M20 48c-1-10 1-17 0-24" stroke="#7ab47c" stroke-width="2.2" fill="none" stroke-linecap="round"/>' +
        '<path d="M19 40c-5-1-8-4-9-8 4 1 7 3 9 6Z" fill="#8cc98c"/>' +
        '<g fill="#ffe58a" stroke="#eec25a" stroke-width="1">' +
          '<ellipse cx="20" cy="11" rx="4.2" ry="6"/><ellipse cx="28" cy="17" rx="4.2" ry="6" transform="rotate(60 28 17)"/>' +
          '<ellipse cx="25" cy="26" rx="4.2" ry="6" transform="rotate(130 25 26)"/><ellipse cx="15" cy="26" rx="4.2" ry="6" transform="rotate(-130 15 26)"/>' +
          '<ellipse cx="12" cy="17" rx="4.2" ry="6" transform="rotate(-60 12 17)"/>' +
        '</g>' +
        '<circle cx="20" cy="20" r="4" fill="#f5a94c" stroke="#e0913a" stroke-width="1"/>' +
      '</symbol>' +
      // 고사리 잎
      '<symbol id="ga-fern" viewBox="0 0 48 56">' +
        '<path d="M24 56C24 42 28 28 42 12" stroke="#6fa873" stroke-width="2.6" fill="none" stroke-linecap="round"/>' +
        '<g fill="#8ac98c">' +
          '<ellipse cx="31" cy="30" rx="6.5" ry="3.2" transform="rotate(-35 31 30)"/>' +
          '<ellipse cx="22" cy="30" rx="6" ry="3" transform="rotate(20 22 30)"/>' +
          '<ellipse cx="35" cy="22" rx="6" ry="3" transform="rotate(-45 35 22)"/>' +
          '<ellipse cx="26" cy="21" rx="5.2" ry="2.8" transform="rotate(10 26 21)"/>' +
          '<ellipse cx="39" cy="15" rx="4.8" ry="2.5" transform="rotate(-52 39 15)"/>' +
          '<ellipse cx="32" cy="13" rx="4.2" ry="2.3" transform="rotate(0 32 13)"/>' +
        '</g>' +
        '<path d="M24 56C24 42 28 28 42 12" stroke="#a7dc9c" stroke-width="1.2" fill="none" opacity=".8"/>' +
      '</symbol>' +
      // 떨어지는 가을 잎
      '<symbol id="ga-leaf" viewBox="0 0 24 24">' +
        '<path d="M3 12C8 3 18 2 21 4c-1 8-7 16-16 16Z" fill="#e8b76d" stroke="#c9944f" stroke-width="1.2" stroke-linejoin="round"/>' +
        '<path d="M5 18c4-5 9-9 14-13" stroke="#c9944f" stroke-width="1" fill="none" stroke-linecap="round" opacity=".8"/>' +
      '</symbol>' +
      '</defs></svg>';
  }

  function injectSprite() {
    if ($("gardenAliveSprite")) return;
    var holder = document.createElement("div");
    holder.innerHTML = spriteMarkup();
    document.body.insertBefore(holder.firstChild, document.body.firstChild);
  }

  function makeFlora(container, symbol, opt) {
    var meta = FLORA[symbol] || FLORA["ga-grass"];
    var el = document.createElement("span");
    el.className = "ga-flora";
    el.setAttribute("aria-hidden", "true");
    el.style.left = opt.left + "%";
    el.style.bottom = opt.bottom + "%";
    el.style.width = opt.size + "px";
    el.style.height = Math.round(opt.size * meta.ratio) + "px";
    el.style.setProperty("--ga-sway", opt.sway.toFixed(2) + "s");
    el.style.setProperty("--ga-delay", (-opt.delay).toFixed(2) + "s");
    el.style.setProperty("--ga-amp", (opt.amp).toFixed(1) + "deg");
    el.innerHTML = '<svg viewBox="' + meta.vb + '" aria-hidden="true"><use href="#' + symbol + '"></use></svg>';
    container.appendChild(el);
    return el;
  }

  /* ── 1. 정원 안 들꽃·풀 (나무 뒤쪽 / 앞쪽) ─────────────────────────────── */
  function buildFlora() {
    if (!els.world) return;
    var rng = seeded(20261223);
    var back = document.createElement("div");
    back.className = "garden-alive-layer garden-alive-flora-back";
    back.setAttribute("aria-hidden", "true");
    els.world.insertBefore(back, els.world.firstChild);
    els.floraBack = back;

    var front = document.createElement("div");
    front.className = "garden-alive-layer garden-alive-flora-front";
    front.setAttribute("aria-hidden", "true");
    els.world.appendChild(front);
    els.floraFront = front;

    // 뒤쪽 가장자리: 키 큰 고사리·풀포기로 정원의 경계를 부드럽게 만듭니다.
    var backSpecs = [
      { sym: "ga-fern", left: 3.5, bottom: 8, size: 32 },
      { sym: "ga-grass", left: 9, bottom: 5, size: 24 },
      { sym: "ga-grass", left: 15, bottom: 9, size: 20 },
      { sym: "ga-clover", left: 6, bottom: 12, size: 20 },
      { sym: "ga-fern", left: 94, bottom: 9, size: 30, flip: true },
      { sym: "ga-grass", left: 88, bottom: 5, size: 25 },
      { sym: "ga-grass", left: 82, bottom: 9, size: 19 },
      { sym: "ga-clover", left: 90, bottom: 13, size: 19 },
      { sym: "ga-grass", left: 45, bottom: 3, size: 18 },
      { sym: "ga-grass", left: 56, bottom: 4, size: 17 }
    ];
    backSpecs.forEach(function (spec, i) {
      var el = makeFlora(back, spec.sym, {
        left: spec.left + (rng() - 0.5) * 2,
        bottom: spec.bottom + rng() * 2,
        size: spec.size,
        sway: 4.6 + rng() * 2.6,
        delay: rng() * 4,
        amp: 3.0 + rng() * 2.2
      });
      if (spec.flip) el.style.transform = "scaleX(-1)";
    });

    // 앞쪽 아래: 들꽃과 클로버가 바람에 살랑입니다. (장식·다람쥐보다 앞 레이어)
    var flowerPool = ["ga-daisy", "ga-pink", "ga-yellow", "ga-clover", "ga-grass", "ga-daisy", "ga-grass", "ga-pink", "ga-fern", "ga-clover", "ga-yellow", "ga-grass"];
    var count = state.lite ? 8 : flowerPool.length;
    for (var i = 0; i < count; i += 1) {
      var left = 3 + (i / (count - 1)) * 94 + (rng() - 0.5) * 3;
      // 가운데 길(표지판·버섯 근처)은 살짝 비워 둡니다.
      if (left > 42 && left < 60 && i % 2 === 0) left = left < 51 ? left - 7 : left + 7;
      var sym = flowerPool[i % flowerPool.length];
      var isFlower = sym === "ga-daisy" || sym === "ga-pink" || sym === "ga-yellow";
      makeFlora(front, sym, {
        left: clamp(left, 2, 98),
        bottom: -1 + rng() * 4,
        size: (isFlower ? 20 : 19) + rng() * 9,
        sway: 4.2 + rng() * 2.8,
        delay: rng() * 5,
        amp: (isFlower ? 3.2 : 2.4) + rng() * 2.2
      });
    }
  }

  // 정원 좌표계 아래에 남는 모바일 하단 여백을 앞쪽 풀숲으로 잇습니다.
  function buildMeadow() {
    if (!els.stage || els.meadow) return;
    var wrap = document.createElement("div");
    wrap.className = "garden-alive-meadow";
    wrap.setAttribute("aria-hidden", "true");
    var rng = seeded(90210);
    var syms = ["ga-grass", "ga-clover", "ga-grass", "ga-fern", "ga-grass", "ga-daisy", "ga-grass", "ga-pink", "ga-grass", "ga-clover", "ga-yellow", "ga-grass", "ga-fern", "ga-grass"];
    var n = state.lite ? 8 : syms.length;
    for (var i = 0; i < n; i += 1) {
      var blade = document.createElement("span");
      blade.className = "ga-meadow-blade";
      var xPct = (i / (n - 1)) * 100 + (rng() - 0.5) * 4;
      // 반딧불 병(약 80% 지점) 앞은 낮은 풀로 비워 두어 장식을 가리지 않습니다.
      var lowZone = xPct > 72 && xPct < 88;
      var w = 26 + rng() * 22;
      var h = lowZone ? 22 + rng() * 12 : 38 + rng() * 40;
      blade.style.setProperty("--ga-x", xPct.toFixed(1) + "%");
      blade.style.setProperty("--ga-w", w.toFixed(0) + "px");
      blade.style.setProperty("--ga-h", h.toFixed(0) + "px");
      blade.style.setProperty("--ga-sway", (5.4 + rng() * 2.8).toFixed(2) + "s");
      blade.style.setProperty("--ga-delay", (-rng() * 5).toFixed(2) + "s");
      var meta = FLORA[syms[i]] || FLORA["ga-grass"];
      blade.innerHTML = '<svg viewBox="' + meta.vb + '" aria-hidden="true"><use href="#' + syms[i] + '"></use></svg>';
      wrap.appendChild(blade);
    }
    els.stage.appendChild(wrap);
    els.meadow = wrap;
  }

  /* ── 2. 빛내림 · 꽃가루 · 눈송이/낙엽 ─────────────────────────────────── */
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
      mote.style.setProperty("--ga-dx", (rng() * 46 - 20).toFixed(0) + "px");
      mote.style.setProperty("--ga-dy", (-(30 + rng() * 40)).toFixed(0) + "px");
      mote.style.setProperty("--ga-dur", (9 + rng() * 7).toFixed(1) + "s");
      mote.style.setProperty("--ga-delay", (-rng() * 14).toFixed(1) + "s");
      pollen.appendChild(mote);
    }
    els.world.appendChild(pollen);
    els.pollen = pollen;

    var weather = document.createElement("div");
    weather.className = "garden-alive-layer garden-alive-weather";
    weather.setAttribute("aria-hidden", "true");
    var wRng = seeded(31415);
    var total = state.lite ? 6 : 11;
    for (var j = 0; j < total; j += 1) {
      var item = document.createElement("i");
      var snow = state.winter ? (j < (state.lite ? 5 : 8)) : false;
      item.className = "ga-fall " + (snow ? "is-snow" : "is-leaf");
      item.style.setProperty("--ga-x", (4 + wRng() * 92).toFixed(1) + "%");
      item.style.setProperty("--ga-size", (snow ? 4 + wRng() * 4 : 9 + wRng() * 5).toFixed(1) + "px");
      item.style.setProperty("--ga-dur", (snow ? 14 + wRng() * 10 : 16 + wRng() * 9).toFixed(1) + "s");
      item.style.setProperty("--ga-delay", (-wRng() * 22).toFixed(1) + "s");
      item.style.setProperty("--ga-drift", (wRng() * 90 - 30).toFixed(0) + "px");
      item.style.setProperty("--ga-spin", (120 + wRng() * 260).toFixed(0) + "deg");
      item.style.setProperty("--ga-opacity", snow ? (0.6 + wRng() * 0.3).toFixed(2) : (0.55 + wRng() * 0.3).toFixed(2));
      if (!snow) item.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#ga-leaf"></use></svg>';
      weather.appendChild(item);
    }
    els.world.appendChild(weather);
    els.weather = weather;
  }

  function syncAtmosphere() {
    if (!els.stage || !els.sunbeams) return;
    var period = els.stage.dataset.lifePeriod || els.stage.dataset.timeOfDay || "day";
    if (els.sunbeams.dataset.lifePeriod !== period) els.sunbeams.dataset.lifePeriod = period;
    if (els.weather) els.weather.dataset.lifePeriod = period;
  }

  /* ── 3. 다람쥐 ─────────────────────────────────────────────────────────── */
  var SQ = {
    el: null, turn: null, bubble: null, particles: null,
    x: 210, y: 370, baseX: 210, baseY: 370,
    mode: "perch", dir: 1,
    startX: 210, startY: 370, tx: 210, ty: 370,
    t0: 0, dur: 1, acts: [], actIndex: 0,
    rafId: 0, happyUntil: 0, talkUntil: 0,
    geo: null, initialized: false
  };

  function squirrelMarkup() {
    return '' +
      '<span class="ga-sq-shadow" aria-hidden="true"></span>' +
      '<span class="ga-sq-turn">' +
        '<span class="ga-sq-bounce">' +
          '<svg class="ga-sq-svg" viewBox="0 0 112 120" aria-hidden="true" focusable="false">' +
            '<defs>' +
              '<linearGradient id="gaSqFur" x1="0" y1="0" x2="1" y2="1">' +
                '<stop offset="0" stop-color="#f0bd86"/><stop offset=".55" stop-color="#d8965f"/><stop offset="1" stop-color="#b8743f"/>' +
              '</linearGradient>' +
              '<linearGradient id="gaSqTail" x1="0" y1="0" x2="1" y2="1">' +
                '<stop offset="0" stop-color="#f4c894"/><stop offset=".5" stop-color="#de9c62"/><stop offset="1" stop-color="#b8743f"/>' +
              '</linearGradient>' +
              '<radialGradient id="gaSqBelly" cx="46%" cy="34%" r="72%">' +
                '<stop offset="0" stop-color="#fff3dc"/><stop offset="1" stop-color="#f0cda0"/>' +
              '</radialGradient>' +
            '</defs>' +
            // 꼬리 (몸 뒤, 오른쪽에서 위로 감아 올라감)
            '<g class="ga-sq-tail">' +
              '<path d="M62 103C86 110 108 93 104 66 101 43 85 28 66 33 51 37 43 53 50 67c6 12 21 16 32 8-1 12-9 20-20 22Z" fill="url(#gaSqTail)" stroke="#8a654d" stroke-width="2.6" stroke-linejoin="round"/>' +
              '<path d="M70 92c12-3 21-13 21-26 0-10-7-18-16-19 5 4 8 11 8 19 0 11-6 20-17 23Z" fill="#f8d3a6" opacity=".8"/>' +
              '<path d="M84 39c8 8 10 18 8 26" fill="none" stroke="#fff4e0" stroke-width="3.2" stroke-linecap="round" opacity=".4"/>' +
            '</g>' +
            // 몸통
            '<g class="ga-sq-body">' +
              '<ellipse cx="64" cy="105" rx="11" ry="5.4" fill="#c98a55" stroke="#8a654d" stroke-width="2.2"/>' +
              '<ellipse cx="54" cy="82" rx="22" ry="26" fill="url(#gaSqFur)" stroke="#8a654d" stroke-width="2.6"/>' +
              '<ellipse cx="47" cy="86" rx="13.5" ry="19" fill="url(#gaSqBelly)" opacity=".96"/>' +
              '<ellipse cx="42" cy="106" rx="10" ry="5.4" fill="#d99a64" stroke="#8a654d" stroke-width="2.2"/>' +
              '<path d="M30 104c2 3 5 4 8 4M46 105c2 2 5 3 7 2" fill="none" stroke="#8a654d" stroke-width="1.5" stroke-linecap="round" opacity=".6"/>' +
              // 앞발
              '<path class="ga-sq-arm ga-sq-arm-back" d="M46 84c-7 3-13 2-18-2" fill="none" stroke="#8a654d" stroke-width="5.6" stroke-linecap="round"/>' +
              '<path d="M46 84c-7 3-13 2-18-2" fill="none" stroke="#d99a64" stroke-width="2.8" stroke-linecap="round"/>' +
              '<g class="ga-sq-head">' +
                '<path d="M30 30 27 12l16 12Z" fill="#d8945d" stroke="#8a654d" stroke-width="2.2" stroke-linejoin="round"/>' +
                '<path d="M30 24l0-7 7 7Z" fill="#f6bcae"/>' +
                '<path d="M50 26 62 13l1 21Z" fill="#d8945d" stroke="#8a654d" stroke-width="2.2" stroke-linejoin="round"/>' +
                '<path d="M53 25l7-8-1 10Z" fill="#f6bcae"/>' +
                '<circle cx="44" cy="44" r="21" fill="url(#gaSqFur)" stroke="#8a654d" stroke-width="2.6"/>' +
                '<ellipse cx="30" cy="50" rx="11" ry="8.6" fill="#fff0d8"/>' +
                '<ellipse cx="20.5" cy="47.5" rx="3.3" ry="2.6" fill="#6d4f48"/>' +
                '<path d="M22 51c2 3 6 4 9 3" fill="none" stroke="#8a654d" stroke-width="1.6" stroke-linecap="round"/>' +
                '<circle cx="34" cy="40" r="3.4" fill="#3f3c39"/><circle cx="35.1" cy="38.8" r="1.15" fill="#fff"/>' +
                '<ellipse cx="37" cy="53" rx="6.4" ry="4.2" fill="#eba79a" opacity=".5"/>' +
                '<path d="M46 28c4-2 8-2 11 0" fill="none" stroke="#fff4e2" stroke-width="3" stroke-linecap="round" opacity=".4"/>' +
              '</g>' +
              // 도토리 (땅에 앉았을 때만)
              '<g class="ga-sq-acorn">' +
                '<ellipse cx="24" cy="75" rx="4.8" ry="5.8" fill="#dca863" stroke="#8a654d" stroke-width="1.6"/>' +
                '<path d="M18 72c4-3 8-3 12 0" fill="none" stroke="#a9743f" stroke-width="3" stroke-linecap="round"/>' +
                '<path d="M25 68l1-3" stroke="#8a654d" stroke-width="1.6" stroke-linecap="round"/>' +
              '</g>' +
              '<path d="M50 62c6 4 8 14 6 26" fill="none" stroke="#fff2dc" stroke-width="4" stroke-linecap="round" opacity=".2"/>' +
            '</g>' +
          '</svg>' +
        '</span>' +
      '</span>' +
      '<span class="ga-sq-bubble" aria-hidden="true"></span>' +
      '<span class="ga-sq-particles" aria-hidden="true"></span>';
  }

  function buildSquirrel() {
    if (!els.world || SQ.el) return;
    var btn = document.createElement("button");
    btn.type = "button";
    btn.id = "gardenAliveSquirrel";
    btn.className = "garden-alive-squirrel is-perch";
    btn.setAttribute("aria-label", "다람쥐와 놀기");
    btn.title = "다람쥐와 놀기";
    btn.innerHTML = squirrelMarkup();
    btn.addEventListener("click", function (event) {
      event.stopPropagation();
      tapSquirrel();
    });
    btn.addEventListener("pointerdown", function (event) { event.stopPropagation(); });
    els.world.appendChild(btn);
    els.squirrel = btn;
    SQ.el = btn;
    SQ.turn = btn.querySelector(".ga-sq-turn");
    SQ.bubble = btn.querySelector(".ga-sq-bubble");
    SQ.particles = btn.querySelector(".ga-sq-particles");
  }

  function measureTree() {
    var world = els.world, tree = els.treeImage;
    if (!world || !tree) return;
    var wr = world.getBoundingClientRect();
    var tr = tree.getBoundingClientRect();
    if (!wr.width || !wr.height || !tr.width || !tr.height) return;
    var k = WORLD_H / wr.height; // 화면 px → 정원 세계(390×540) px
    var treeW = tr.width * k;
    var treeH = tr.height * k;
    var treeLeft = (tr.left - wr.left) * k;
    var treeBottom = (tr.bottom - wr.top) * k;
    var cx = treeLeft + treeW * 0.5;
    var baseY = treeBottom - treeH * 0.04; // 나무 아틀라스 밑동 앵커(y=480/500)
    var stageNo = Number(tree.dataset.treeGrowthStage || 0);
    if (!stageNo) {
      var m = (($("dayCount") || {}).textContent || "").match(/(\d+)/);
      stageNo = m ? (Number(m[1]) >= 22 ? 8 : Number(m[1]) >= 16 ? 6 : 4) : 4;
    }
    var canClimb = stageNo >= 6 && treeH > 240;
    var groundY = clamp(baseY + 14, 300, WORLD_H - 34);
    SQ.geo = {
      cx: cx, baseY: baseY, treeH: treeH, treeW: treeW, treeLeft: treeLeft, treeBottom: treeBottom,
      canClimb: canClimb,
      groundY: groundY,
      perch: { x: clamp(cx + treeW * 0.04, 30, WORLD_W - 30), y: clamp(baseY - treeH * 0.27, 60, groundY) },
      branch: { x: clamp(cx - treeW * 0.045, 30, WORLD_W - 30), y: clamp(baseY - treeH * 0.38, 60, groundY) },
      groundLeft: clamp(cx - treeW * 0.3, 60, WORLD_W - 60),
      groundRight: clamp(cx + treeW * 0.28, 60, WORLD_W - 60)
    };

    // 아직 첫 동작 전이면 나무 줄기 위에 앉아 있게 합니다.
    if (!SQ.initialized) {
      var start = canClimb ? SQ.geo.perch : { x: SQ.geo.groundLeft + 20, y: SQ.geo.groundY };
      SQ.x = SQ.baseX = SQ.startX = SQ.tx = start.x;
      SQ.y = SQ.baseY = SQ.startY = SQ.ty = start.y;
      SQ.mode = canClimb ? "perch" : "sit";
      SQ.acts = buildActs();
      SQ.actIndex = 0;
      SQ.initialized = true;
      applySquirrelMode();
      renderSquirrel(0);
    }
  }

  function buildActs() {
    var g = SQ.geo;
    if (!g) return [];
    if (!g.canClimb) {
      return [
        { mode: "sit", dur: 4200 },
        { mode: "hop", x: g.groundRight, y: g.groundY, dur: 2400 },
        { mode: "sit", dur: 3200 },
        { mode: "hop", x: g.groundLeft + 10, y: g.groundY, dur: 2800 },
        { mode: "sit", dur: 3600 },
        { mode: "hop", x: g.groundLeft + 30, y: g.groundY, dur: 1700 }
      ];
    }
    var leftA = g.groundLeft + rand(0, 22);
    var rightA = g.groundRight - rand(0, 22);
    return [
      { mode: "perch", x: g.perch.x, y: g.perch.y, dur: rand(4200, 6200) },
      { mode: "climb", x: g.cx + g.treeW * 0.075, y: g.groundY, dur: 1100 },
      { mode: "hop", x: leftA, y: g.groundY, dur: rand(2100, 2700) },
      { mode: "sit", x: leftA, y: g.groundY, dur: rand(2800, 4200) },
      { mode: "hop", x: rightA, y: g.groundY, dur: rand(2400, 3100) },
      { mode: "climb", x: g.perch.x, y: g.perch.y, dur: 1500 },
      { mode: "perch", x: g.perch.x, y: g.perch.y, dur: rand(3600, 5200) },
      { mode: "climb", x: g.branch.x, y: g.branch.y, dur: 950 },
      { mode: "perch", x: g.branch.x, y: g.branch.y, dur: rand(4200, 6000) },
      { mode: "climb", x: g.branch.x + 18, y: g.branch.y - 12, dur: 700 },
      { mode: "perch", x: g.branch.x + 18, y: g.branch.y - 12, dur: rand(2200, 3400) },
      { mode: "climb", x: g.cx + g.treeW * 0.07, y: g.groundY, dur: 1250 }
    ];
  }

  function applySquirrelMode() {
    var el = SQ.el;
    if (!el) return;
    var m = SQ.mode;
    el.classList.toggle("is-climb", m === "climb");
    el.classList.toggle("is-run", m === "hop");
    el.classList.toggle("is-perch", m === "perch");
    el.classList.toggle("is-ground", m === "sit" || (m === "hop" && SQ.geo && Math.abs(SQ.baseY - SQ.geo.groundY) < 20));
  }

  function renderSquirrel(arc) {
    var el = SQ.el;
    if (!el) return;
    var rx = SQ.baseX;
    var ry = SQ.baseY - (arc || 0);
    el.style.transform = "translate3d(" + rx.toFixed(2) + "px," + ry.toFixed(2) + "px,0)";
    el.style.zIndex = String(500 + Math.round(SQ.baseY) + 3);
    if (SQ.turn) SQ.turn.style.transform = SQ.dir < 0 ? "scaleX(-1)" : "scaleX(1)";
  }

  function beginAct(act, now) {
    SQ.mode = act.mode;
    SQ.startX = SQ.baseX;
    SQ.startY = SQ.baseY;
    SQ.tx = act.x == null ? SQ.baseX : act.x;
    SQ.ty = act.y == null ? SQ.baseY : act.y;
    SQ.t0 = now;
    SQ.dur = Math.max(120, act.dur || 1000);
    if (act.mode === "hop" || act.mode === "climb") {
      if (Math.abs(SQ.tx - SQ.startX) > 4) SQ.dir = SQ.tx < SQ.startX ? 1 : -1;
    }
    applySquirrelMode();
  }

  function nextAct(now) {
    if (!SQ.acts.length) return;
    SQ.actIndex = (SQ.actIndex + 1) % SQ.acts.length;
    if (SQ.actIndex === 0) SQ.acts = buildActs();
    beginAct(SQ.acts[SQ.actIndex], now);
  }

  function tick(now) {
    SQ.rafId = 0;
    if (!SQ.el || state.reduced || !isGardenVisible()) return;
    if (!SQ.geo) measureTree();
    if (!SQ.geo) { SQ.rafId = requestAnimationFrame(tick); return; }

    SQ.lastNow = now;
    var elapsed = now - SQ.t0;
    var p = clamp(elapsed / SQ.dur, 0, 1);
    var arc = 0;

    if (SQ.mode === "hop" || SQ.mode === "climb") {
      var e = easeInOut(p);
      SQ.baseX = lerp(SQ.startX, SQ.tx, e);
      SQ.baseY = lerp(SQ.startY, SQ.ty, e);
      if (SQ.mode === "hop") {
        var hops = Math.max(2, Math.round(Math.abs(SQ.tx - SQ.startX) / 32));
        var phase = p * hops;
        var frac = phase - Math.floor(phase);
        arc = p < 1 ? Math.sin(Math.PI * frac) * 11 : 0;
      } else {
        SQ.baseX += Math.sin(elapsed * 0.021) * 1.7;
      }
    } else {
      SQ.baseX = SQ.tx;
      SQ.baseY = SQ.ty;
    }

    renderSquirrel(arc);

    var happy = SQ.happyUntil > now;
    if (SQ.el.classList.contains("is-happy") !== happy) SQ.el.classList.toggle("is-happy", happy);
    var talking = SQ.talkUntil > now;
    if (SQ.el.classList.contains("is-talking") !== talking) SQ.el.classList.toggle("is-talking", talking);

    if (p >= 1 && (SQ.mode === "hop" || SQ.mode === "climb" || SQ.mode === "perch" || SQ.mode === "sit")) {
      // 시트/퍼치는 제자리에서 다음 동작으로 넘어갑니다.
      if (SQ.mode === "hop" || SQ.mode === "climb") {
        SQ.baseX = SQ.tx; SQ.baseY = SQ.ty;
      }
      nextAct(now);
    }
    SQ.rafId = requestAnimationFrame(tick);
  }

  function startSquirrelLoop() {
    if (state.reduced || SQ.rafId || !SQ.initialized) return;
    if (!isGardenVisible()) return;
    // 멈췄던 시간만큼 동작 시계를 밀어 두어 다시 보일 때 위치가 튀지 않게 합니다.
    var now = performance.now();
    if (SQ.lastNow) SQ.t0 += now - SQ.lastNow;
    else SQ.t0 = now;
    SQ.lastNow = now;
    SQ.rafId = requestAnimationFrame(tick);
  }

  function stopSquirrelLoop() {
    if (SQ.rafId) cancelAnimationFrame(SQ.rafId);
    SQ.rafId = 0;
  }

  function tapSquirrel() {
    if (!SQ.el) return;
    var now = performance.now();
    SQ.happyUntil = now + 1500;
    var line = "꼬리를 살랑살랑 흔들어요!";
    var lines = [
      "꼬리를 살랑살랑 흔들어요!",
      "도토리 하나 주웠어요 🌰",
      "같이 나무 타요 🌿",
      "따뜻한 마음 고마워요 💛"
    ];
    if (safeGet(SQ_HAPPY_HINT_KEY) !== "1") {
      line = "💛 마음을 남기면 숲이 더 포근해져요";
      safeSet(SQ_HAPPY_HINT_KEY, "1");
    } else {
      line = lines[Math.floor(Math.random() * lines.length)];
    }
    showSquirrelBubble(line, 2600);
    spawnSquirrelParticles();

    if (window.TodayForestAmbience) {
      try {
        if (typeof window.TodayForestAmbience.playSquirrelChirp === "function") {
          window.TodayForestAmbience.playSquirrelChirp();
        } else if (typeof window.TodayForestAmbience.playNote === "function") {
          window.TodayForestAmbience.playNote(4);
        }
      } catch (e) { /* 소리가 나지 않아도 반응은 남습니다. */ }
    }
    // 레드 모션 설정에서도 탭 반응(말풍선·파티클)은 보여 줍니다.
    if (SQ.el && !SQ.rafId) {
      SQ.el.classList.add("is-happy");
      window.setTimeout(function () { if (SQ.el) SQ.el.classList.remove("is-happy"); }, 1400);
    }
  }

  function showSquirrelBubble(text, duration) {
    if (!SQ.el || !SQ.bubble) return;
    SQ.bubble.textContent = text;
    SQ.talkUntil = performance.now() + (duration || 2400);
    SQ.el.classList.add("is-talking");
    window.clearTimeout(SQ.talkTimer);
    SQ.talkTimer = window.setTimeout(function () {
      SQ.talkUntil = 0;
      if (SQ.el) SQ.el.classList.remove("is-talking");
    }, duration || 2400);
  }

  function spawnSquirrelParticles() {
    if (!SQ.particles) return;
    var icons = ["💛", "✨", "🌰", "🍃", "💚"];
    for (var i = 0; i < 5; i += 1) {
      var p = document.createElement("span");
      p.className = "ga-sq-particle";
      p.textContent = icons[i % icons.length];
      p.style.setProperty("--ga-px", Math.round(rand(-26, 26)) + "px");
      p.style.setProperty("--ga-prot", Math.round(rand(-24, 24)) + "deg");
      p.style.setProperty("--ga-pdelay", (i * 0.05).toFixed(2) + "s");
      SQ.particles.appendChild(p);
    }
    window.clearTimeout(SQ.particleTimer);
    SQ.particleTimer = window.setTimeout(function () {
      if (SQ.particles) SQ.particles.innerHTML = "";
    }, 1500);
  }

  function maybeShowSquirrelHint() {
    if (state.reduced || safeGet(SQUIRREL_HINT_KEY) === "1") return;
    window.clearTimeout(state.sqHintTimer);
    state.sqHintTimer = window.setTimeout(function () {
      if (!isGardenVisible() || !SQ.el) return;
      safeSet(SQUIRREL_HINT_KEY, "1");
      showSquirrelBubble("다람쥐를 눌러보세요!", 3000);
    }, 2600);
  }

  /* ── 4. 레이어 Y정렬 ──────────────────────────────────────────────────── */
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
  }

  /* ── 5. 소리 안내 칩 ──────────────────────────────────────────────────── */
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
    if (enabled) {
      chip.classList.remove("is-on");
      chip.hidden = true;
      return;
    }
    if (dismissed) {
      chip.hidden = true;
      return;
    }
    chip.classList.remove("is-on");
    chip.hidden = false;
    chip.querySelector(".ga-sound-chip-icon").textContent = "🔊";
    chip.querySelector(".ga-sound-chip-text").textContent = "숲 소리 켜기";
    chip.setAttribute("aria-label", "숲 소리 켜기");
  }

  /* ── 6. 초기화 & 관찰자 ────────────────────────────────────────────────── */
  function bindObservers() {
    if (!window.MutationObserver) return;
    // 장식 목록이 다시 그려질 때마다 Y정렬을 다시 계산합니다.
    if (els.foundItemsLayer) {
      new MutationObserver(function () {
        scheduleLayout();
      }).observe(els.foundItemsLayer, { childList: true });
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
        SQ.initialized = false;
        measureTree();
        scheduleLayout();
      }).observe(els.treeImage, { attributes: true, attributeFilter: ["src", "data-tree-growth-stage", "style", "class"] });
    }
    var app = $("gardenApp");
    if (app) {
      new MutationObserver(function () {
        if (isGardenVisible()) {
          measureTree();
          scheduleLayout();
          startSquirrelLoop();
          maybeShowSquirrelHint();
        } else {
          stopSquirrelLoop();
        }
      }).observe(app, { attributes: true, attributeFilter: ["class"] });
    }
    var toggle = $("forestSoundToggle");
    if (toggle && !toggle.dataset.gaChipObserved) {
      // 아직 토글이 없을 수도 있어 늦게 한 번 더 확인합니다.
    }
  }

  function onResize() {
    measureTree();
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
    state.winter = isWinterSeason();
    try {
      var mq = window.matchMedia("(prefers-reduced-motion: reduce)");
      state.reduced = mq.matches;
      if (mq.addEventListener) {
        mq.addEventListener("change", function (e) {
          state.reduced = e.matches;
          if (state.reduced) stopSquirrelLoop(); else startSquirrelLoop();
        });
      }
    } catch (e) { state.reduced = false; }

    injectSprite();
    buildFlora();
    buildMeadow();
    buildSky();
    buildSquirrel();
    ensureSoundChip();
    measureTree();
    layoutActors();
    syncAtmosphere();
    bindObservers();

    document.addEventListener("visibilitychange", function () {
      if (document.hidden) stopSquirrelLoop();
      else { measureTree(); scheduleLayout(); startSquirrelLoop(); }
    });
    window.addEventListener("resize", onResize, { passive: true });
    window.addEventListener("pageshow", function () {
      measureTree();
      scheduleLayout();
      syncAtmosphere();
      syncSoundChip();
      startSquirrelLoop();
    });
    window.addEventListener("todayforest:garden-session-ready", function () {
      measureTree();
      scheduleLayout();
      syncSoundChip();
      startSquirrelLoop();
    });
    window.addEventListener("todayforest:garden-time-changed", syncAtmosphere);
    window.addEventListener("todayforest:world-closed", function () {
      measureTree();
      scheduleLayout();
      startSquirrelLoop();
    });

    if (isGardenVisible()) {
      startSquirrelLoop();
      maybeShowSquirrelHint();
    }
    // 늦게 로드된 모듈(안부 편지 등)이 토글을 옮길 수 있어 한 번 더 맞춥니다.
    window.setTimeout(function () { syncSoundChip(); scheduleLayout(); }, 1500);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }

  window.TodayForestGardenAlive = {
    refresh: function () { measureTree(); scheduleLayout(); syncAtmosphere(); syncSoundChip(); },
    tapSquirrel: tapSquirrel,
    debugState: function () {
      return {
        ready: state.ready,
        winter: state.winter,
        reduced: state.reduced,
        lite: state.lite,
        squirrel: {
          mode: SQ.mode, x: +SQ.baseX.toFixed(1), y: +SQ.baseY.toFixed(1), dir: SQ.dir,
          acts: SQ.acts.length, actIndex: SQ.actIndex, running: Boolean(SQ.rafId),
          canClimb: SQ.geo ? SQ.geo.canClimb : null
        },
        soundChip: els.soundChip ? { hidden: els.soundChip.hidden, text: (els.soundChip.textContent || "").trim() } : null,
        flora: {
          back: els.floraBack ? els.floraBack.children.length : 0,
          front: els.floraFront ? els.floraFront.children.length : 0,
          meadow: els.meadow ? els.meadow.children.length : 0,
          weather: els.weather ? els.weather.children.length : 0
        },
        period: els.sunbeams ? els.sunbeams.dataset.lifePeriod : null
      };
    }
  };
})();
