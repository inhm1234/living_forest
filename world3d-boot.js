/* =========================================================
 * 오늘의숲 · 「모두의 숲」 3D 진입 부트 — world3d-boot.js (world3d-v1)
 *
 *  1단계 숨김 모드: URL 에 ?world3d=1 이 있을 때만 동작합니다.
 *   · 이 파일은 app.html lateModules 끝에서 지연 로드되며, 플래그가 없으면
 *     리스너조차 등록하지 않고 즉시 끝납니다(2D 방문자: 네트워크 0바이트·DOM 변경 0).
 *   · three.js(0.65MB) · 3D 모듈 · 3D 에셋은 월드가 실제로 열린 뒤에만 내려받습니다.
 *   · 실패(WebGL 없음 · 로딩 실패 · 컨텍스트 유실 · 초기화 오류)하면
 *     캔버스만 걷어내고 기존 2D 숲으로 자동 폴백합니다.
 *   · DB 쓰기 0 · app.js/forest-world.js/index.html 0줄 수정.
 * ========================================================= */
(function () {
  "use strict";

  var VERSION = "world3d-v1";
  var ASSET_BASE = "./assets/world3d/v1/";
  var RELEASE_STAGE = 1;     // 1 = ?world3d=1 숨김 모드만 (2·3단계에서 확장)
  var INTERACT = true;       // 나무 탭 → 숨겨진 2D .world-tree 합성 클릭 → 기존 관찰 카드·마음 남기기

  var params = new URLSearchParams(window.location.search);
  var raw = params.get("world3d");
  var debugFlag = params.get("debug") === "1" || raw === "debug";
  var forced = raw === "1" || raw === "debug";
  if (!forced) return;       // ← 1단계: 플래그 없으면 여기서 끝. 아무것도 등록하지 않음.

  var state = "idle";        // idle | waiting | loading | active | fallback
  var controller = null;
  var enterPromise = null;
  var waitingTimer = 0;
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
        ? "위아래로 끌어 숲 속 산책 · 좌우로 둘러보기 · 나무를 톡"
        : "위아래로 끌어 숲 속으로 · 좌우로 살짝 둘러보기 · 나무를 클릭";
      el.classList.remove("is-hidden");
    } else if (hintOriginal) {
      el.textContent = hintOriginal;
      hintOriginal = "";
    }
  }

  /* ---------- 능력 감지 ---------- */
  function canUse3D() {
    try {
      var c = document.createElement("canvas");
      var gl = c.getContext("webgl2") || c.getContext("webgl") || c.getContext("experimental-webgl");
      if (!gl) return false;
      try { var ext = gl.getExtension("WEBGL_lose_context"); if (ext) ext.loseContext(); } catch (e) { /* ignore */ }
      return true;
    } catch (e) { return false; }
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

  /* ---------- 정리 · 폴백 ---------- */
  function cleanup3D() {
    try { if (controller && typeof controller.dispose === "function") controller.dispose(); } catch (e) { /* ignore */ }
    controller = null;
    try { if (window.TodayForestWorld3D) window.TodayForestWorld3D = undefined; } catch (e) { /* ignore */ }
    var shell = $("worldShell");
    if (shell) shell.classList.remove("is-world3d");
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
  function fallback(reason, err) {
    if (state === "fallback") return;
    state = "fallback";
    if (err) { try { console.warn("[world3d] fallback: " + reason + " — " + ((err.cause && err.cause.stack) || (err.stack) || err)); } catch (e) { /* ignore */ } }
    cleanup3D();
    toast(fallbackMessage(reason));
    track("world3d_fallback", { reason: reason });
  }
  function runtimeFallback(reason) {
    if (state !== "active") return;
    fallback(reason);
  }

  /* ---------- 진입 ---------- */
  function enter3D() {
    if (enterPromise) return enterPromise;
    enterPromise = (function () {
      if (!canUse3D()) return Promise.reject({ reason: "webgl" });
      state = "loading";
      showLoading3D(true);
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
          var st = null;
          try { st = window.TodayForestWorld.states(); } catch (e) { /* ignore */ }
          var sector = st && typeof st.activeSector === "number" ? st.activeSector : 0;
          return withTimeout(ctrl.enter({ sector: sector }), 22000, "first-frame").then(function () { return ctrl; });
        })
        .then(function (ctrl) {
          var stats = null;
          try { stats = ctrl.stats(); } catch (e) { /* ignore */ }
          if (stats && stats.textureFailures && stats.textureFailures.length >= 3) throw { reason: "assets" };
          var shell = $("worldShell");
          if (shell) shell.classList.add("is-world3d");
          applyHint3D(true);
          window.TodayForestWorld3D = ctrl;
          state = "active";
          showLoading3D(false);
          track("world3d_open", { stage: RELEASE_STAGE });
          return ctrl;
        });
    })().catch(function (err) {
      enterPromise = null;
      fallback(err && err.reason ? err.reason : "error", err);
      throw err;
    });
    return enterPromise;
  }
  function tryEnter() {
    if (state !== "waiting") return;
    state = "loading";
    enter3D().catch(function () { /* fallback() 이 이미 처리 */ });
  }
  function waitLoadedThenEnter() {
    if (state !== "waiting") return;
    var done = false;
    function go() {
      if (done) return;
      done = true;
      window.clearTimeout(waitingTimer);
      window.removeEventListener("todayforest:world-loaded", go);
      tryEnter();
    }
    window.addEventListener("todayforest:world-loaded", go);
    waitingTimer = window.setTimeout(go, 2600);
    try {
      var st = window.TodayForestWorld && window.TodayForestWorld.states();
      if (st && st.open && st.loaded) go();
    } catch (e) { /* ignore */ }
  }

  window.addEventListener("todayforest:world-opened", function () {
    if (state === "active") return;            // 재오픈: controller 가 world-opened 를 직접 받아 재개합니다.
    if (state === "fallback" || state === "loading") return;
    if (state === "idle") state = "waiting";
    if (state === "waiting") waitLoadedThenEnter();
  });

  /* 부트 시점에 이미 월드가 열려 있는 드문 경우 */
  try {
    var st0 = window.TodayForestWorld && window.TodayForestWorld.states();
    if (st0 && st0.open && state === "idle") { state = "waiting"; waitLoadedThenEnter(); }
  } catch (e) { /* ignore */ }
})();
