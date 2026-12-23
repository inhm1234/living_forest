/* ==========================================================================
 * 오늘의숲 · PWA 새 버전 감지 + 업데이트 버튼 (pwa-update.js)
 *
 * - 페이지가 열릴 때 `version.json`의 배포 버전을 기억해 두고, 주기적(2분) ·
 *   화면 복귀 · 네트워크 복구 시 `no-store`로 다시 확인합니다.
 * - 서비스워커가 새로 교체(controllerchange / sw-activated)된 경우도 새 배포로 봅니다.
 * - 새 버전이 확인되면 하단 3버튼 위에 "새 버전이 있어요 · 업데이트" 글래스 토스트를
 *   띄우고, 한 번 누르면 대기 중인 서비스워커를 깨우고 페이지를 새로고침합니다.
 * - 평소(최신 버전)에는 토스트가 [hidden] 상태로 절대 보이지 않습니다.
 * - 감상 모드(👁️ body.garden-b1-appr) · 꾸미기 모드에서는 숨깁니다.
 * - 기존 서비스워커(sw.js)의 설치·활성화·푸시 동작은 그대로 두고 메시지만 더합니다.
 * ========================================================================== */
(function () {
  "use strict";

  var VERSION_URL = "./version.json";
  var POLL_MS = 120000;      // 2분마다 가볍게 확인 (version.json은 no-cache)
  var MIN_GAP_MS = 15000;    // visibilitychange·focus 등이 겹쳐도 과도하게 요청하지 않음
  var RELOAD_FALLBACK_MS = 600;

  var state = {
    baseVersion: null,
    latestVersion: null,
    source: null,
    available: false,
    updating: false,
    checking: null,
    lastCheck: 0,
    initialController: false,
    timer: 0,
    observer: null,
    renderQueued: false,
  };

  var els = { toast: null, label: null, action: null };

  function qs(id) { return document.getElementById(id); }

  /* ── 숨김 조건: 감상 모드 · 꾸미기 모드 ─────────────────────────────── */
  function isSuppressed() {
    var body = document.body;
    if (!body) return false;
    var cls = body.classList;
    if (cls.contains("garden-b1-appr")) return true;
    if (cls.contains("is-garden-decorating")) return true;
    var layer = qs("foundItemsLayer");
    if (layer && layer.classList.contains("is-decorating")) return true;
    var stage = qs("gardenStage");
    if (stage && stage.classList.contains("is-garden-decorating")) return true;
    var app = qs("gardenApp");
    if (app && app.classList.contains("is-heart-fruit-ceremony")) return true;
    return false;
  }

  /* ── 토스트 UI ─────────────────────────────────────────────────────── */
  function ensureToast() {
    if (els.toast) return els.toast;
    var btn = document.createElement("button");
    btn.type = "button";
    btn.id = "pwaUpdateToast";
    btn.className = "pwa-update-toast";
    btn.hidden = true;
    btn.setAttribute("aria-label", "새 버전이 있어요. 눌러서 업데이트");
    btn.setAttribute("aria-live", "polite");
    btn.innerHTML =
      '<span class="pwa-update-spark" aria-hidden="true">✦</span>' +
      '<span class="pwa-update-label" id="pwaUpdateLabel">새 버전이 있어요</span>' +
      '<span class="pwa-update-dot" aria-hidden="true">·</span>' +
      '<strong class="pwa-update-action" id="pwaUpdateAction">업데이트</strong>';
    btn.addEventListener("click", function (event) {
      event.preventDefault();
      event.stopPropagation();
      requestUpdate();
    });
    document.body.appendChild(btn);
    els.toast = btn;
    els.label = btn.querySelector("#pwaUpdateLabel");
    els.action = btn.querySelector("#pwaUpdateAction");
    return btn;
  }

  function render() {
    state.renderQueued = false;
    var toast = ensureToast();
    if (!toast) return;
    var show = state.available && !isSuppressed();
    if (toast.hidden === show) {
      if (show) {
        toast.hidden = false;
      } else {
        toast.hidden = true;
      }
    }
    toast.classList.toggle("is-available", state.available);
  }

  function queueRender() {
    if (state.renderQueued) return;
    state.renderQueued = true;
    if (window.requestAnimationFrame) window.requestAnimationFrame(render);
    else window.setTimeout(render, 16);
  }

  /* ── 새 버전 감지 ──────────────────────────────────────────────────── */
  function markUpdateAvailable(source) {
    if (state.available) return;
    state.available = true;
    state.latestVersion = state.latestVersion || "newer";
    state.source = state.source || source || "version";
    render();
  }

  function normalizeVersion(value) {
    if (typeof value !== "string") return null;
    var text = value.trim();
    if (!text) return null;
    return text.slice(0, 120);
  }

  function fetchVersion() {
    if (typeof window.fetch !== "function") return Promise.resolve(null);
    return window.fetch(VERSION_URL + "?t=" + Date.now(), {
      cache: "no-store",
      credentials: "same-origin",
    })
      .then(function (response) {
        if (!response || !response.ok) return null;
        return response.json();
      })
      .then(function (data) {
        return data && typeof data === "object" ? normalizeVersion(data.version) : null;
      })
      .catch(function () { return null; });
  }

  function checkForUpdate(force) {
    var now = Date.now();
    if (!force && now - state.lastCheck < MIN_GAP_MS) return Promise.resolve(false);
    if (state.checking) return state.checking;
    state.lastCheck = now;
    state.checking = fetchVersion().then(function (version) {
      state.checking = null;
      if (!version) return false;
      if (!state.baseVersion) {
        // 첫 확인이 네트워크 문제로 실패했던 경우: 지금 버전을 기준으로 삼습니다.
        state.baseVersion = version;
        return false;
      }
      if (version !== state.baseVersion) {
        state.latestVersion = version;
        markUpdateAvailable("version");
        return true;
      }
      return false;
    });
    return state.checking;
  }

  function primeBaseVersion() {
    return fetchVersion().then(function (version) {
      if (version && !state.baseVersion) state.baseVersion = version;
      return version;
    });
  }

  /* ── 업데이트 실행: skipWaiting + 새로고침 ────────────────────────── */
  function requestUpdate() {
    if (state.updating) return;
    state.updating = true;
    var toast = els.toast;
    if (toast) {
      toast.classList.add("is-updating");
      toast.setAttribute("aria-busy", "true");
      if (els.label) els.label.textContent = "새 버전 준비 중";
      if (els.action) els.action.textContent = "잠시만요";
    }

    var reloaded = false;
    function reloadNow() {
      if (reloaded) return;
      reloaded = true;
      try { window.location.reload(); } catch (e) { window.location.href = window.location.href; }
    }

    var sw = "serviceWorker" in navigator ? navigator.serviceWorker : null;
    if (sw && typeof sw.getRegistration === "function") {
      sw.getRegistration().then(function (registration) {
        var waiting = registration && (registration.waiting || registration.installing);
        if (!waiting) {
          window.setTimeout(reloadNow, 60);
          return;
        }
        var done = false;
        function finish() { if (done) return; done = true; reloadNow(); }
        sw.addEventListener("controllerchange", finish, { once: true });
        try { waiting.postMessage({ type: "todayforest:skip-waiting" }); } catch (e) { /* 무시 */ }
        if (typeof waiting.addEventListener === "function") {
          waiting.addEventListener("statechange", function () {
            if (waiting.state === "activated") finish();
          });
        }
        window.setTimeout(finish, RELOAD_FALLBACK_MS);
      }).catch(function () {
        reloadNow();
      });
    } else {
      reloadNow();
    }
  }

  /* ── 서비스워커 교체 감지 ─────────────────────────────────────────── */
  /* 페이지를 열 때 이미 서비스워커가 제어하고 있었는지(재방문·PWA 재실행)를 기억합니다.
     최초 방문에서 일어나는 첫 설치(claim + sw-activated)는 새 버전이 아니므로 무시합니다. */
  function bindServiceWorker() {
    if (!("serviceWorker" in navigator)) return;
    state.initialController = Boolean(navigator.serviceWorker.controller);
    navigator.serviceWorker.addEventListener("controllerchange", function () {
      if (!state.initialController) return; // 첫 설치 · 새 버전 아님
      markUpdateAvailable("sw-controller");
    });
    navigator.serviceWorker.addEventListener("message", function (event) {
      var data = event && event.data;
      if (data && data.type === "todayforest:sw-activated" && state.initialController) {
        markUpdateAvailable("sw-activated");
      }
    });
  }

  /* ── 관찰자: 모드 클래스 변경 시 토스트 표시를 즉시 반영 ──────────── */
  function bindObservers() {
    if (!window.MutationObserver) return;
    var observer = new MutationObserver(queueRender);
    state.observer = observer;
    if (document.body) observer.observe(document.body, { attributes: true, attributeFilter: ["class"] });
    ["gardenStage", "foundItemsLayer", "gardenApp"].forEach(function (id) {
      var el = qs(id);
      if (el) observer.observe(el, { attributes: true, attributeFilter: ["class"] });
    });
  }

  function startPolling() {
    if (state.timer) return;
    state.timer = window.setInterval(function () { void checkForUpdate(false); }, POLL_MS);
  }

  function init() {
    ensureToast();
    bindServiceWorker();
    bindObservers();
    primeBaseVersion();
    startPolling();

    document.addEventListener("visibilitychange", function () {
      if (!document.hidden) void checkForUpdate(false);
    });
    window.addEventListener("pageshow", function () { void checkForUpdate(false); });
    window.addEventListener("online", function () { void checkForUpdate(true); });
    window.addEventListener("focus", function () { void checkForUpdate(false); });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }

  window.TodayForestPwaUpdate = {
    checkNow: function () { return checkForUpdate(true); },
    debugState: function () {
      return {
        baseVersion: state.baseVersion,
        latestVersion: state.latestVersion,
        available: state.available,
        suppressed: isSuppressed(),
        source: state.source,
        updating: state.updating,
        initialController: state.initialController,
        hidden: els.toast ? els.toast.hidden : null,
        text: els.toast ? (els.toast.textContent || "").replace(/\s+/g, " ").trim() : null,
      };
    },
  };
})();
