/* =========================================================
 * 오늘의숲 · 「모두의 숲」 3D 진입 부트 — world3d-boot.js (world3d-v2 · 2단계 토글)
 *
 *  2단계: 2D 가 기본이고, 월드 상단 HUD 의 「🌲 3D 숲 / 🗺️ 2D 숲」 알약 버튼으로
 *         언제든 3D 빌보드 오솔길 숲 ↔ 기존 2D 숲을 오갑니다.
 *   · 이 파일은 app.html lateModules 끝에서 지연 로드됩니다.
 *     2D 기본 방문자는 버튼을 누르기 전까지 three.js(0.65MB) · 3D 모듈 · 3D 에셋(2.83MB)을
 *     0바이트도 내려받지 않습니다(토글 CSS 는 이 스크립트가 <style> 로 주입 — 추가 요청 0).
 *   · 우선순위: ?world3d=1(강제 3D) / ?world3d=0(강제 2D) > localStorage(todayforest_world_mode) > 기본 2d
 *   · 사용자가 고른 모드는 localStorage 에 저장되어 다음 방문에도 유지됩니다(2d 로 되돌리면 3D 에셋 0).
 *   · 실패(WebGL 없음 · 로딩 실패 · 컨텍스트 유실 · 초기화 오류 · 저성능)하면
 *     캔버스만 걷어내고 기존 2D 숲으로 자동 폴백 + 토글 안내를 유지합니다.
 *   · DB 쓰기 0 · app.js/forest-world.js/index.html 0줄 수정.
 * ========================================================= */
(function () {
  "use strict";

  var VERSION = "world3d-v16";
  var ASSET_BASE = "./assets/world3d/v1/";
  var STORE_KEY = "todayforest_world_mode";
  var TOGGLE_ID = "world3dToggle";
  var STYLE_ID = "world3dToggleStyle";
  var RELEASE_STAGE = 2;     // 2 = 옵트인 토글 (3단계에서 기본 3D 승격 검토)
  var INTERACT = true;       // 나무 탭 → 숨겨진 2D .world-tree 합성 클릭 → 기존 관찰 카드·마음 남기기

  var params = new URLSearchParams(window.location.search);
  var raw = params.get("world3d");
  var debugFlag = params.get("debug") === "1" || raw === "debug";
  var forced3D = raw === "1" || raw === "debug";
  var forced2D = raw === "0";

  function readPref() {
    try {
      var v = window.localStorage.getItem(STORE_KEY);
      return v === "3d" || v === "2d" ? v : "";
    } catch (e) { return ""; }
  }
  function writePref(v) {
    try { window.localStorage.setItem(STORE_KEY, v); } catch (e) { /* 사파리 프라이빗 등 저장 불가 → 이번 세션만 */ }
  }

  /* 초기 모드: 쿼리 파라미터가 최우선, 없으면 저장값, 기본은 안전하게 2d */
  var preferred = forced3D ? "3d" : forced2D ? "2d" : (readPref() === "3d" ? "3d" : "2d");
  var state = "closed";        // closed | 2d | waiting | loading | active | fallback
  var lastFailReason = "";
  var webglSupport = null;     // null = 아직 확인 안 함(2D 기본 방문자는 확인조차 하지 않음)
  var controller = null;
  var enterPromise = null;
  var waitingTimer = 0;
  var waitingCancel = null;
  var hintTimer = 0;
  var hintOriginal = "";
  var loadTextOriginal = "";
  var styleLoaded = false;
  var threeLoaded = false;

  function $(id) { return document.getElementById(id); }
  function isReducedMotion() {
    try { return window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { return false; }
  }
  function isCoarse() {
    try { return window.matchMedia("(pointer: coarse)").matches || window.innerWidth < 620; } catch (e) { return false; }
  }
  function worldStates() {
    try { return window.TodayForestWorld && typeof window.TodayForestWorld.states === "function" ? window.TodayForestWorld.states() : null; } catch (e) { return null; }
  }
  function isWorldOpen() { var st = worldStates(); return !!(st && st.open); }
  function isWorldLoaded() { var st = worldStates(); return !!(st && st.open && st.loaded); }
  function track(name, detail) {
    try {
      if (window.TODAYFOREST_ANALYTICS && window.TODAYFOREST_ANALYTICS.enabled && typeof window.gtag === "function") {
        var payload = { app_area: "world" };
        if (detail) Object.keys(detail).forEach(function (k) { payload[k] = detail[k]; });
        window.gtag("event", name, payload);
      }
    } catch (e) { /* 분석 실패는 흐름에 영향 없음 */ }
  }
  function toast(msg) {
    var el = $("worldToast");
    if (!el) return;
    window.clearTimeout(toast._t);
    el.textContent = msg;
    el.classList.remove("hidden", "is-visible");
    window.requestAnimationFrame(function () { el.classList.add("is-visible"); });
    toast._t = window.setTimeout(function () {
      el.classList.remove("is-visible");
      window.setTimeout(function () { el.classList.add("hidden"); }, 220);
    }, 3800);
  }
  function showLoading3D(on) {
    var el = $("worldLoading");
    if (!el) return;
    var p = el.querySelector("p");
    if (on) {
      if (p) { if (!loadTextOriginal) loadTextOriginal = p.textContent; p.textContent = "3D 숲을 그리는 중…"; }
      el.classList.remove("hidden");
    } else {
      el.classList.add("hidden");
      if (p && loadTextOriginal) { p.textContent = loadTextOriginal; loadTextOriginal = ""; }
    }
  }
  function applyHint3D(on) {
    var el = $("worldHint");
    if (!el) return;
    if (on) {
      if (!hintOriginal) hintOriginal = el.textContent;
      el.textContent = isCoarse()
        ? "땅을 톡 누르면 걸어가요 · 좌우로 둘러보기 · 나무를 톡 누르면 관찰 카드가 열려요"
        : "땅을 클릭하면 걸어가요 · 좌우로 둘러보기 · 나무를 클릭하면 관찰 카드가 열려요";
      el.classList.remove("is-hidden");
      window.clearTimeout(hintTimer);
    } else if (hintOriginal) {
      el.textContent = hintOriginal;
      hintOriginal = "";
      if (isWorldOpen()) {
        /* 2D 로 돌아오면 원래 안내 문구를 잠깐 보여주고 세계 오픈 때처럼 자동으로 숨김 */
        el.classList.remove("is-hidden");
        window.clearTimeout(hintTimer);
        hintTimer = window.setTimeout(function () { el.classList.add("is-hidden"); }, 4200);
      }
    }
  }

  /* ---------- 능력 감지 ---------- */
  function detectWebGL() {
    try {
      var c = document.createElement("canvas");
      var gl = c.getContext("webgl2") || c.getContext("webgl") || c.getContext("experimental-webgl");
      if (!gl) return false;
      try { var ext = gl.getExtension("WEBGL_lose_context"); if (ext) ext.loseContext(); } catch (e) { /* ignore */ }
      return true;
    } catch (e) { return false; }
  }
  function canUse3D() {
    if (webglSupport === null) webglSupport = detectWebGL();
    return webglSupport;
  }
  function pickTier() {
    var low = false;
    try {
      if (navigator.deviceMemory && navigator.deviceMemory <= 2) low = true;
      if (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 2) low = true;
      if (isReducedMotion()) low = true;
    } catch (e) { /* ignore */ }
    return low ? "low" : "high";
  }

  /* ---------- 동적 로더 ---------- */
  function withTimeout(promise, ms, reason) {
    return new Promise(function (resolve, reject) {
      var t = window.setTimeout(function () { reject({ reason: reason }); }, ms);
      Promise.resolve(promise).then(function (v) { window.clearTimeout(t); resolve(v); }, function (e) { window.clearTimeout(t); reject(e && e.reason ? e : { reason: reason, cause: e }); });
    });
  }
  function loadStyle(href) {
    if (styleLoaded) return Promise.resolve();
    return new Promise(function (resolve, reject) {
      var l = document.createElement("link");
      l.rel = "stylesheet"; l.href = href;
      l.onload = function () { styleLoaded = true; resolve(); };
      l.onerror = function () { reject({ reason: "style" }); };
      document.head.appendChild(l);
    });
  }
  function loadScript(src) {
    if (threeLoaded && window.THREE) return Promise.resolve();
    return new Promise(function (resolve, reject) {
      var s = document.createElement("script");
      s.src = src; s.async = true;
      s.onload = function () { threeLoaded = true; resolve(); };
      s.onerror = function () { reject({ reason: "three" }); };
      document.head.appendChild(s);
    });
  }

  /* ---------- 토글 버튼 (2D 에서도 보이므로 CSS 도 여기서 주입 — 네트워크 요청 0) ---------- */
  var TOGGLE_CSS =
    "#" + TOGGLE_ID + "{" +
      "display:inline-flex;align-items:center;justify-content:center;gap:5px;" +
      "height:38px;padding:0 14px;border-radius:999px;" +
      "border:1px solid #fff7dd;color:#6a5320;" +
      "background:linear-gradient(180deg,#fffdf4,#fff1cc);" +
      "box-shadow:0 6px 16px rgba(50,80,64,.12);" +
      "font-family:inherit;font-size:12.5px;font-weight:900;letter-spacing:-.02em;line-height:1;" +
      "white-space:nowrap;cursor:pointer;user-select:none;-webkit-user-select:none;" +
      "-webkit-tap-highlight-color:transparent;" +
      "backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);" +
      "transition:transform .14s ease,background .14s ease,box-shadow .14s ease,opacity .14s ease;" +
    "}" +
    "#" + TOGGLE_ID + " b{font:inherit;letter-spacing:inherit;}" +
    "#" + TOGGLE_ID + ":hover{background:linear-gradient(180deg,#fffef9,#ffedbf);}" +
    "#" + TOGGLE_ID + ":active{transform:scale(.95);}" +
    "#" + TOGGLE_ID + ":focus-visible{outline:2px solid #4f8a6c;outline-offset:2px;}" +
    "#" + TOGGLE_ID + "[data-mode=\"3d\"]{border-color:#f0fbff;color:#2c5d7c;background:linear-gradient(180deg,#f1faff,#d8eeff);}" +
    "#" + TOGGLE_ID + "[data-mode=\"3d\"]:hover{background:linear-gradient(180deg,#fbfeff,#cdebff);}" +
    "#" + TOGGLE_ID + ".is-loading{animation:world3d-toggle-pulse .8s ease-in-out infinite alternate;cursor:progress;}" +
    "#" + TOGGLE_ID + ".is-unavailable{opacity:.78;}" +
    "@keyframes world3d-toggle-pulse{from{opacity:.55}to{opacity:1}}" +
    ".world-mode-toggle-ico{font-size:1.12em;line-height:1;}" +
    ".world-overlay[data-time=\"night\"] #" + TOGGLE_ID + "{background:linear-gradient(180deg,#3d4c7c,#33406e);border-color:rgba(190,205,255,.34);color:#ffe9b8;}" +
    ".world-overlay[data-time=\"night\"] #" + TOGGLE_ID + "[data-mode=\"3d\"]{background:linear-gradient(180deg,#2f5a78,#274b66);color:#d9f2ff;}" +
    "@media (max-width:720px){" +
      "#" + TOGGLE_ID + "{height:32px;padding:0 7px;gap:2px;font-size:10px;letter-spacing:-.03em;}" +
      ".world-top-actions{gap:2px;}" +
    "}" +
    /* 2026-12-28: 모바일 상단 바 — 숨김(확대 −/＋) 뒤 남는 토글을 36px로 키우고 라벨 "2D 숲/3D 숲" 통일 */
    "@media (max-width:560px){" +
      "#" + TOGGLE_ID + "{height:36px;padding:0 8px;gap:2px;font-size:11px;letter-spacing:-.02em;}" +
      ".world-top-actions{gap:3px;}" +
    "}" +
    "@media (max-width:380px){" +
      /* 아주 좁은 폰(360dp 등): 기존 「내 나무로/심기」는 아이콘만 남겨 제목·토글이 겹치지 않게 */
      "#worldMyTreeButton b{display:none;}" +
      "#worldMyTreeButton.world-my-tree-button{width:36px;height:36px;padding:0;justify-content:center;}" +
      "#" + TOGGLE_ID + "{padding:0 8px;}" +
    "}" +
    "@media (max-width:760px),(hover:none) and (pointer:coarse){" +
      "#" + TOGGLE_ID + "{backdrop-filter:none;-webkit-backdrop-filter:none;box-shadow:0 4px 12px rgba(40,68,52,.16);}" +
    "}" +
    "@media (prefers-reduced-motion:reduce){" +
      "#" + TOGGLE_ID + "{transition:none;}" +
      "#" + TOGGLE_ID + ".is-loading{animation:none;}" +
    "}";

  function ensureStyle() {
    if ($(STYLE_ID)) return;
    var st = document.createElement("style");
    st.id = STYLE_ID;
    st.textContent = TOGGLE_CSS;
    document.head.appendChild(st);
  }

  function updateToggle() {
    var btn = $(TOGGLE_ID);
    if (!btn) return;
    var ico = btn.querySelector(".world-mode-toggle-ico");
    var txt = btn.querySelector(".world-mode-toggle-txt");
    var is3d = state === "active";
    var busy = state === "loading" || state === "waiting";
    btn.setAttribute("data-mode", is3d ? "3d" : "2d");
    btn.setAttribute("data-state", state);
    btn.classList.toggle("is-loading", busy);
    btn.classList.toggle("is-unavailable", state === "fallback" && lastFailReason === "webgl");
    if (busy) { btn.disabled = true; btn.setAttribute("aria-busy", "true"); }
    else { btn.disabled = false; btn.removeAttribute("aria-busy"); }
    if (ico) ico.textContent = is3d ? "🗺️" : "🌲";
    if (txt) txt.textContent = is3d ? "2D 숲" : "3D 숲";
    btn.setAttribute("aria-label", is3d
      ? "3D 숲 보는 중 · 눌러서 2D 숲으로 보기"
      : busy ? "3D 숲 여는 중" : "2D 숲 보는 중 · 눌러서 3D 숲으로 보기");
    btn.title = is3d ? "2D 숲으로 보기" : "3D 숲으로 보기";
  }

  function ensureToggle() {
    var existing = $(TOGGLE_ID);
    if (existing) return existing;
    var actions = document.querySelector("#worldShell .world-top-actions");
    if (!actions) return null;
    ensureStyle();
    var btn = document.createElement("button");
    btn.type = "button";
    btn.id = TOGGLE_ID;
    btn.className = "world-mode-toggle";
    btn.setAttribute("data-mode", "2d");
    btn.setAttribute("data-state", state);
    btn.innerHTML = '<span class="world-mode-toggle-ico" aria-hidden="true">🌲</span><b class="world-mode-toggle-txt">3D 숲</b>';
    btn.addEventListener("click", onToggleClick);
    /* 우측 「내 나무로/내 나무 심기」 바로 옆, UI 숨기기(👁)·확대(−/＋)·닫기(×) 앞 */
    var eyeBtn = $("worldUiHide");
    if (eyeBtn && eyeBtn.parentNode === actions) actions.insertBefore(btn, eyeBtn);
    else {
      var zoomOut = $("worldZoomOut");
      if (zoomOut && zoomOut.parentNode === actions) actions.insertBefore(btn, zoomOut);
      else actions.appendChild(btn);
    }
    updateToggle();
    return btn;
  }

  function onToggleClick() {
    if (state === "loading" || state === "waiting") return;
    if (state === "active") { leave3D(); return; }
    if (!isWorldOpen()) return;
    track("world3d_toggle", { stage: RELEASE_STAGE, to: "3d" });
    preferred = "3d";
    writePref("3d");
    requestEnter(false);
  }

  /* ---------- 정리 · 폴백 ---------- */
  function cleanup3D() {
    try { if (controller && typeof controller.dispose === "function") controller.dispose(); } catch (e) { /* ignore */ }
    controller = null;
    try { if (window.TodayForestWorld3D) window.TodayForestWorld3D = undefined; } catch (e) { /* ignore */ }
    var shell = $("worldShell");
    if (shell) shell.classList.remove("is-world3d");
    if (document.body) document.body.classList.remove("world3d-active");
    var host = $("world3dHost");
    if (host && host.parentNode) host.parentNode.removeChild(host);
    applyHint3D(false);
    showLoading3D(false);
  }
  function fallbackMessage(reason) {
    return ({
      webgl: "이 기기에서는 3D 숲을 보여드릴 수 없어요. 2D 숲으로 보여드릴게요.",
      assets: "3D 숲 그림을 불러오지 못했어요. 2D 숲으로 보여드릴게요.",
      timeout: "3D 숲이 늦게 열려 2D 숲으로 보여드릴게요.",
      "context-lost": "3D 숲을 이어 그리지 못해 2D 숲으로 돌아왔어요.",
      slow: "이 기기에서는 2D 숲이 더 부드러워요.",
    })[reason] || "3D 숲을 열지 못해 2D 숲으로 보여드릴게요.";
  }
  function failEnter(reason, err) {
    if (err) { try { console.warn("[world3d] fallback: " + reason + " — " + ((err.cause && err.cause.stack) || (err.stack) || err)); } catch (e) { /* ignore */ } }
    cleanup3D();
    enterPromise = null;
    state = "fallback";
    lastFailReason = reason;
    if (reason === "webgl") webglSupport = false;
    preferred = "2d";
    /* 실패를 다음 방문에도 반복하지 않도록 2d 로 되돌림 (?world3d=1 강제일 때는 저장값을 건드리지 않음) */
    if (!forced3D) writePref("2d");
    updateToggle();
    toast(fallbackMessage(reason));
    track("world3d_fallback", { reason: reason, stage: RELEASE_STAGE });
  }
  function runtimeFallback(reason) {
    if (state !== "active") return;
    failEnter(reason);
  }
  function leave3D() {
    if (state !== "active") return;
    cleanup3D();
    enterPromise = null;
    state = "2d";
    preferred = "2d";
    writePref("2d");
    window.clearTimeout(hintTimer);
    updateToggle();
    track("world3d_toggle", { stage: RELEASE_STAGE, to: "2d" });
  }

  /* ---------- 진입 ---------- */
  function enter3D() {
    if (enterPromise) return enterPromise;
    state = "loading";
    updateToggle();
    showLoading3D(true);
    enterPromise = (function () {
      if (!canUse3D()) return Promise.reject({ reason: "webgl" });
      return withTimeout(loadStyle("./forest-world-3d.css?v=" + VERSION), 8000, "style")
        .then(function () { return withTimeout(loadScript(ASSET_BASE + "three.min.js"), 15000, "three"); })
        .then(function () { return withTimeout(import("./forest-world-3d.js?v=" + VERSION), 15000, "module"); })
        .then(function (mod) {
          var shell = $("worldShell"), viewport = $("worldViewport");
          if (!shell || !viewport || !window.TodayForestWorld) throw { reason: "dom" };
          var host = $("world3dHost");
          if (!host) {
            host = document.createElement("div");
            host.id = "world3dHost";
            host.className = "world3d-host";
            host.setAttribute("aria-hidden", "true");
            viewport.appendChild(host);
          }
          return withTimeout(mod.create({
            host: host,
            api: window.TodayForestWorld,
            flags: {
              interact: INTERACT,
              tier: pickTier(),
              debug: debugFlag,
              reducedMotion: isReducedMotion(),
              onError: function (reason) { runtimeFallback(reason); },
            },
          }), 15000, "init");
        })
        .then(function (ctrl) {
          controller = ctrl;
          var st = worldStates();
          var sector = st && typeof st.activeSector === "number" ? st.activeSector : 0;
          return withTimeout(ctrl.enter({ sector: sector }), 22000, "first-frame").then(function () { return ctrl; });
        })
        .then(function (ctrl) {
          var stats = null;
          try { stats = ctrl.stats(); } catch (e) { /* ignore */ }
          if (stats && stats.textureFailures && stats.textureFailures.length >= 3) throw { reason: "assets" };
          var shell = $("worldShell");
          if (shell) shell.classList.add("is-world3d");
          if (document.body) document.body.classList.add("world3d-active");
          applyHint3D(true);
          window.TodayForestWorld3D = ctrl;
          state = "active";
          showLoading3D(false);
          if (!isWorldOpen()) { try { ctrl.pause(); } catch (e) { /* ignore */ } }
          track("world3d_open", { stage: RELEASE_STAGE });
          updateToggle();
          return ctrl;
        });
    })().catch(function (err) {
      enterPromise = null;
      failEnter(err && err.reason ? err.reason : "error", err);
      throw err;
    });
    return enterPromise;
  }
  function requestEnter(auto) {
    if (state === "active" || state === "loading") return;
    if (!isWorldOpen()) return;
    if (!canUse3D()) {
      preferred = "2d";
      if (!forced3D && !forced2D) writePref("2d");
      state = "fallback";
      lastFailReason = "webgl";
      updateToggle();
      toast(fallbackMessage("webgl"));
      track("world3d_fallback", { reason: "webgl", stage: RELEASE_STAGE, auto: auto ? 1 : 0 });
      return;
    }
    if (!isWorldLoaded()) {
      state = "waiting";
      updateToggle();
      waitLoadedThenEnter();
      return;
    }
    enter3D().catch(function () { /* failEnter() 이 이미 처리 */ });
  }
  function cancelWaiting() {
    if (waitingCancel) { var f = waitingCancel; waitingCancel = null; f(); }
  }
  function waitLoadedThenEnter() {
    if (state !== "waiting") return;
    var done = false;
    function go() {
      if (done) return;
      done = true;
      window.clearTimeout(waitingTimer);
      window.removeEventListener("todayforest:world-loaded", go);
      waitingCancel = null;
      if (state !== "waiting") return;
      if (!isWorldOpen()) { state = "2d"; updateToggle(); return; }
      enter3D().catch(function () { /* failEnter() 이 이미 처리 */ });
    }
    waitingCancel = function () { done = true; window.clearTimeout(waitingTimer); window.removeEventListener("todayforest:world-loaded", go); };
    window.addEventListener("todayforest:world-loaded", go);
    waitingTimer = window.setTimeout(go, 2600);
    if (isWorldLoaded()) go();
  }

  /* ---------- 월드 열림/닫힘 ---------- */
  function onWorldOpened() {
    ensureToggle();
    if (state === "active" || state === "loading" || state === "waiting") { updateToggle(); return; }
    state = "2d";
    updateToggle();
    if (preferred === "3d") requestEnter(true);
  }
  function onWorldClosed() {
    cancelWaiting();
    if (state === "waiting") { state = "2d"; updateToggle(); }
    if (state === "active" && controller) { try { controller.pause(); } catch (e) { /* ignore */ } }
  }

  window.addEventListener("todayforest:world-opened", onWorldOpened);
  window.addEventListener("todayforest:world-closed", onWorldClosed);

  /* 부트 시점에 이미 월드가 열려 있는 드문 경우 (월드 자동 오픈이 먼저 끝난 경우) */
  try {
    if (isWorldOpen()) onWorldOpened();
  } catch (e) { /* ignore */ }
})();
