/* 오늘의숲 · 🌳 '모두의 숲 앞문'(?guestPreview=1&world=1 · ?world=1&world3d=1) 도우미 (world-front-door-v3)
   [게스트] guestPreview=1&world=1 로 들어온 비로그인 게스트
   1) 650ms 뒤 자동으로 뜨는 맛보기 기록 시트를 건너뛰고
   2) 모두의 숲(TodayForestWorld)이 준비되면 자동으로 열고
   3) 숲 위에 '내 나무 심기' 게스트 CTA 바를 한 번 주입합니다.
   [로그인 사용자] world=1 또는 world3d=1 로 들어온 로그인 사용자(guestPreview=1 링크 포함)
   1) 초기 정원 로드가 끝나면 모두의 숲을 한 번만 자동으로 열고( world3d=1 이면 3D 모드)
   2) 닫기(X)를 눌러도 다시 열리지 않게 1회성 플래그로 처리하며
   3) 모두의 숲과 3D 부트가 준비된 뒤 주소에서 world·world3d 쿼리를 정리합니다.
   로그인 사용자·일반 진입(guestPreview=1만)에서는 아무것도 하지 않습니다.
   DB·네트워크 호출 0 · app.js 무수정 · Supabase를 직접 부르지 않습니다. */
(function () {
  "use strict";

  var params = new URLSearchParams(window.location.search);
  var guestWorldRequested = params.get("guestPreview") === "1" && params.get("world") === "1";
  var signedInWorldRequested = params.get("world") === "1" || params.get("world3d") === "1";
  if (!guestWorldRequested && !signedInWorldRequested) return;

  var CTA_ID = "worldGuestCta";
  var HIDE_CLASS = "is-guest-cta-hidden";
  var OPEN_DEADLINE_MS = 12000;

  var worldOpened = false;   // 모두의 숲을 한 번이라도 자동으로 열었는지
  var allowSheet = false;    // '한 줄 남기고 30초 맛보기'로 시트를 의도적으로 연 뒤에는 닫지 않음
  var ctaInjected = false;

  function isGuestPreview() {
    return document.body.classList.contains("is-guest-preview") &&
      !document.body.classList.contains("is-auth-entry");
  }

  function isWorldOverlayOpen() {
    var overlay = document.getElementById("forestWorldOverlay");
    return Boolean(overlay && !overlay.classList.contains("hidden"));
  }

  function track(name, detail) {
    try {
      if (window.TODAYFOREST_ANALYTICS && window.TODAYFOREST_ANALYTICS.enabled && typeof window.gtag === "function") {
        var payload = { app_area: "world" };
        if (detail) Object.keys(detail).forEach(function (key) { payload[key] = detail[key]; });
        window.gtag("event", name, payload);
      }
    } catch (e) { /* 분석 실패는 흐름에 영향 없음 */ }
  }

  /* ---------- 1) 맛보기 기록 시트 건너뛰기 ---------- */
  function closeGuestSheetIfOpen() {
    var sheet = document.getElementById("guestRecordSheet");
    if (!sheet || sheet.classList.contains("hidden")) return false;
    var close = document.getElementById("guestRecordClose");
    if (!close) return false;
    close.click();
    return true;
  }

  function watchGuestSheet() {
    var sheet = document.getElementById("guestRecordSheet");
    if (sheet && "MutationObserver" in window) {
      var observer = new MutationObserver(function () {
        if (!allowSheet) closeGuestSheetIfOpen();
      });
      observer.observe(sheet, { attributes: true, attributeFilter: ["class"] });
    }
    // startGuestPreview 뒤 650ms에 열리므로, 그 전후로 몇 초 동안은 주기적으로도 확인해 바로 닫습니다.
    var until = Date.now() + 5000;
    var timer = window.setInterval(function () {
      if (Date.now() > until) { window.clearInterval(timer); return; }
      if (!allowSheet) closeGuestSheetIfOpen();
    }, 100);
  }

  /* ---------- 2) 모두의 숲 자동 오픈 ---------- */
  function openWorldWhenReady() {
    var deadline = Date.now() + OPEN_DEADLINE_MS;
    var attempt = function () {
      if (isWorldOverlayOpen()) { onWorldOpened(); return; }
      var api = window.TodayForestWorld;
      var entry = document.getElementById("openForestWorld");
      if (api && entry) {
        if (!allowSheet) closeGuestSheetIfOpen();
        entry.click(); // forest-world.js의 기존 document 캡처 리스너 → openWorld()
        window.setTimeout(function () {
          if (isWorldOverlayOpen()) onWorldOpened();
          else if (Date.now() < deadline) window.setTimeout(attempt, 300);
        }, 300);
        return;
      }
      if (Date.now() > deadline) return;
      window.setTimeout(attempt, 120);
    };
    attempt();
  }

  function onWorldOpened() {
    if (!worldOpened) {
      worldOpened = true;
      track("world_front_door_open");
    }
    if (!allowSheet) closeGuestSheetIfOpen();
    injectCta();
    syncCtaVisibility();
  }

  /* ---------- 3) 게스트 CTA 알약 바 ---------- */
  /* 2단계: 2줄 카드(~141px) → 한 줄 알약(~52px). [🌱 내 나무 심기] + [30초 맛보기] */
  var CTA_HTML =
    '<div class="world-guest-cta" id="' + CTA_ID + '" role="region" aria-label="내 나무 심기 · 30초 맛보기 안내">' +
      '<button type="button" class="world-guest-cta-primary" id="worldGuestStart">🌱 내 나무 심기</button>' +
      '<button type="button" class="world-guest-cta-quiet" id="worldGuestRecord">30초 맛보기</button>' +
    '</div>';

  function injectCta() {
    if (ctaInjected || document.getElementById(CTA_ID)) { ctaInjected = true; return; }
    var placeBar = document.getElementById("worldPlaceBar");
    if (!placeBar || !placeBar.parentNode) return;
    // #worldPlaceBar 바로 뒤 = #forestWorldOverlay(z 300) 스태킹 컨텍스트 안. 유니콘 z(501/1045/1230)와 무관.
    placeBar.insertAdjacentHTML("afterend", CTA_HTML);
    ctaInjected = true;

    var start = document.getElementById("worldGuestStart");
    if (start) {
      start.addEventListener("click", function () {
        track("world_guest_cta_click", { cta: "start" });
        var kakao = document.getElementById("guestPreviewKakao"); // app.js가 기존 로그인 리스너를 바인딩한 버튼
        if (kakao) kakao.click();
        else window.location.assign("/app.html");
      });
    }

    var record = document.getElementById("worldGuestRecord");
    if (record) {
      record.addEventListener("click", function () {
        track("world_guest_cta_click", { cta: "record" });
        allowSheet = true;
        try {
          if (window.TodayForestWorld && typeof window.TodayForestWorld.close === "function") {
            window.TodayForestWorld.close();
          }
        } catch (e) { /* 닫기 실패해도 기록 시트는 엽니다 */ }
        var openRecord = document.getElementById("openRecord"); // 게스트 캡처 리스너가 맛보기 기록 시트를 엽니다
        if (openRecord) openRecord.click();
      });
    }

    observeOverlayState();
  }

  /* 나무 카드·빈 자리 프롬프트·모달이 열려 있으면 CTA 바를 숨깁니다. */
  function syncCtaVisibility() {
    var overlay = document.getElementById("forestWorldOverlay");
    if (!overlay) return;
    var card = document.getElementById("worldVisitCard");
    var prompt = document.getElementById("worldPrompt");
    var modal = overlay.querySelector(".world-modal:not(.hidden)");
    var blocked = Boolean(
      (card && !card.classList.contains("hidden")) ||
      (prompt && !prompt.classList.contains("hidden")) ||
      modal
    );
    overlay.classList.toggle(HIDE_CLASS, blocked);
  }

  function observeOverlayState() {
    var overlay = document.getElementById("forestWorldOverlay");
    if (!overlay || overlay.__guestCtaObserved || !("MutationObserver" in window)) return;
    overlay.__guestCtaObserved = true;
    var observer = new MutationObserver(function () { syncCtaVisibility(); });
    observer.observe(overlay, { subtree: true, attributes: true, attributeFilter: ["class"] });
  }

  /* ---------- 4) 로그인 사용자: world=1 / world3d=1 한 번 자동 열기 ---------- */
  var LOGIN_OPEN_DEADLINE_MS = 15000;
  var loginAttempted = false;  // 이번 화면에서 자동 열기를 한 번 시도했는지(닫기 X 뒤 재실행 금지)
  var loginOpened = false;

  function isSignedInGardenReady() {
    if (isGuestPreview()) return false;
    var body = document.body;
    if (!body) return false;
    if (body.classList.contains("is-auth-entry") ||
        body.classList.contains("is-public-home") ||
        body.classList.contains("is-shared-memory-entry")) return false;
    var app = document.getElementById("gardenApp");
    if (!app || app.classList.contains("hidden")) return false; // 초기 정원 로드·온보딩 전에는 기다립니다.
    var snapshot = null;
    try {
      snapshot = typeof window.__todayForestGetGardenSnapshot === "function"
        ? window.__todayForestGetGardenSnapshot()
        : null;
    } catch (e) { snapshot = null; }
    return Boolean(snapshot && !snapshot.guest && snapshot.userId);
  }

  function clearWorldQueryParams() {
    try {
      var url = new URL(window.location.href);
      var changed = false;
      if (url.searchParams.has("world")) { url.searchParams.delete("world"); changed = true; }
      if (url.searchParams.has("world3d")) { url.searchParams.delete("world3d"); changed = true; }
      if (changed) {
        window.history.replaceState(null, "", url.pathname + (url.search ? url.search : "") + (url.hash || ""));
      }
    } catch (e) { /* 주소 정리가 막혀도 화면 흐름에는 영향 없음 */ }
  }

  // world3d-boot.js가 world3d=1을 읽어 3D로 들어가고 토글을 만들 때까지 기다렸다가 주소만 정리합니다.
  // (주소를 먼저 지우면 3D 부트가 world3d=1을 보지 못합니다.)
  function cleanupUrlAfterSignedInOpen() {
    var deadline = Date.now() + 5000;
    var check = function () {
      if (document.getElementById("world3dToggle") || Date.now() >= deadline) {
        clearWorldQueryParams();
        return;
      }
      window.setTimeout(check, 120);
    };
    check();
  }

  function onSignedInWorldOpened() {
    if (loginOpened) return;
    loginOpened = true;
    track("world_front_door_open", { source: "signed_in" });
    cleanupUrlAfterSignedInOpen();
  }

  function openSignedInWorldWhenReady() {
    if (loginAttempted || loginOpened) return;
    var deadline = Date.now() + LOGIN_OPEN_DEADLINE_MS;
    var attempt = function () {
      if (loginAttempted || loginOpened) return;
      if (isWorldOverlayOpen()) { onSignedInWorldOpened(); return; }
      if (!isSignedInGardenReady()) {
        if (Date.now() < deadline) window.setTimeout(attempt, 150);
        return;
      }
      var api = window.TodayForestWorld;
      var entry = document.getElementById("openForestWorld");
      if (api && entry) {
        loginAttempted = true; // 닫기(X)를 눌러도 다시 열리지 않게 1회성입니다.
        entry.click(); // forest-world.js의 기존 document 캡처 리스너 → openWorld()
        window.setTimeout(function () {
          if (isWorldOverlayOpen()) onSignedInWorldOpened();
        }, 250);
        return;
      }
      if (Date.now() < deadline) window.setTimeout(attempt, 150);
    };
    attempt();
  }

  /* ---------- 시작 ---------- */
  function boot() {
    watchGuestSheet();
    openWorldWhenReady();
  }

  function waitForGuestPreview() {
    var deadline = Date.now() + 8000;
    var check = function () {
      if (isGuestPreview()) { boot(); return; }
      if (Date.now() > deadline) return;
      window.setTimeout(check, 120);
    };
    check();
  }

  window.addEventListener("todayforest:world-opened", function () {
    if (isGuestPreview()) { onWorldOpened(); return; }
    if (signedInWorldRequested && loginAttempted) onSignedInWorldOpened();
  });

  function start() {
    if (guestWorldRequested) waitForGuestPreview();
    if (signedInWorldRequested) openSignedInWorldWhenReady();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start, { once: true });
  } else {
    start();
  }
})();
