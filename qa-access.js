/* 오늘의숲 · QA/미리보기 주소 파라미터 게이트 (qa-access-v3)
 *
 * 운영(todayforest.pages.dev)에서는 계정 상태·화면을 꾸미는 QA·미리보기 파라미터를 모두 닫습니다.
 *   - localhost(127.0.0.1·::1·*.localhost·file:)와 Cloudflare 미리보기 배포(dev.todayforest.pages.dev 등
 *     *.pages.dev 중 운영 도메인 제외), 개발 빌드(TODAYFOREST_ENVIRONMENT !== "production")에서는 그대로 동작합니다.
 *   - 운영에서도 공개 기능인 guestPreview · world · world3d(1|0) · shopPreview · mannequinPreview 는 유지합니다.
 *     · shopPreview=1 은 DB 쓰기가 없는 숲콩 상점 미리보기(가짜 잔액 28 · 찜 체험 · 구매 확인 모달)로,
 *       로그인·서버 RPC 없이도 운영 주소에서 화면을 확인할 수 있습니다.
 *     · mannequinPreview=1 은 DB 쓰기가 없는 2단계 전시대 미리보기(예시 전시 3칸+한 줄 메모 · 편집 시트 ·
 *       방문 카드 전시 코너 체험)로, 로그인·서버 RPC 없이도 운영 주소에서 화면을 확인할 수 있습니다.
 *     · world3d=debug 는 world3d=1 로 바꾸고 debug 패널은 닫습니다.
 *     · timePreview 는 guestPreview=1 과 함께일 때만 허용합니다(손님이 밤 숲을 구경, 쓰기 없음).
 *   - 운영에서 허용되지 않는 파라미터는 history.replaceState 로 주소에서 지워,
 *     뒤에 실행되는 모든 스크립트·모듈이 그 값을 보지 못하게 합니다.
 *   - window.TODAYFOREST_QA_ACCESS = { enabled, internalTraffic, get(name), has(name) } 를 제공합니다.
 */
(function () {
  "use strict";

  var PRODUCTION_HOST = "todayforest.pages.dev";

  // 운영에서 닫는 QA·미리보기 파라미터 전체 목록 (공개 예외: guestPreview, world, world3d, timePreview 조건부)
  var GATED_PARAMS = [
    "qa", "firstDayQa", "growthQa", "growthFrame", "growthMoment", "growthFrom",
    "forestQaTrees", "forestQaPeriod", "ootFriendQa", "specialFriendReceiveDebug", "debug",
    "welcomePreview", "tutorialPreview", "adPreview",
    "animalPreview", "visitorKind", "interactionPreview", "statusPreview",
    "growthPreview", "weatherPreview", "timePreview",
    "heartFruitCountPreview", "heartFruitReveal", "receivedPreview",
    "retentionTest", "retentionReset", "retentionCleanup",
    "firstMeeting", "forestFriendPreview", "forestFriendCinematic", "specialFriendStatePreview",
    "seasonPreview", "weather", "season", "world3d",
    "analyticsDebug", "sheetsDebug"
  ];
  // 목록에 아직 없는 이름까지 포함해 '미리보기·QA·디버그' 꼴의 파라미터를 모두 닫습니다.
  var GATED_NAME_PATTERN = /^(qa|debug|weather|season)$|(Preview|Qa|Debug)$/;

  var host = String(window.location.hostname || "").toLowerCase();
  var protocol = String(window.location.protocol || "").toLowerCase();
  var isLocal = host === "localhost" || host === "127.0.0.1" || host === "::1" || host === "[::1]"
    || host.slice(-10) === ".localhost" || protocol === "file:";
  var isPagesPreview = /\.pages\.dev$/.test(host) && host !== PRODUCTION_HOST;
  var isAutomation = (function () {
    try { return window.navigator && window.navigator.webdriver === true; } catch (e) { return false; }
  })();

  // 개발 빌드(scripts/build-development.sh)는 todayforest-supabase-config.js 에 development 를 심지만
  // 이 스크립트는 모듈이 아니므로, app.js 가 환경을 확인해 window.TODAYFOREST_QA_ACCESS.allow() 를 부를 수 있습니다.
  var enabled = isLocal || isPagesPreview;

  var initial = new URLSearchParams(window.location.search || "");
  var guestPreview = initial.get("guestPreview") === "1";

  function getRaw(name) {
    return initial.get(name);
  }

  function read(name) {
    if (api.enabled) return getRaw(name);
    if (name === "guestPreview" || name === "world" || name === "shopPreview" || name === "mannequinPreview" || name === "owlPreview") return getRaw(name);
    if (name === "world3d") {
      var value = getRaw(name);
      return value === "debug" ? "1" : value;
    }
    if (name === "timePreview") return guestPreview ? getRaw(name) : null;
    return null;
  }

  function has(name) {
    return read(name) !== null;
  }

  if (!enabled) {
    // 예전에 이 브라우저에 켜 둔 로컬 QA 플래그(?qa=1 로 저장됨)도 운영에서는 무시·정리합니다.
    try { window.localStorage.removeItem("todayforest-local-qa-mode-v1"); } catch (e) { /* 저장소가 막힌 환경은 그대로 */ }
    var changed = false;
    var namesToCheck = {};
    GATED_PARAMS.forEach(function (name) { namesToCheck[name] = true; });
    initial.forEach(function (value, name) {
      if (GATED_NAME_PATTERN.test(name)) namesToCheck[name] = true;
    });
    Object.keys(namesToCheck).forEach(function (name) {
      if (!initial.has(name)) return;
      if (name === "guestPreview" || name === "world" || name === "shopPreview" || name === "mannequinPreview" || name === "owlPreview") return;
      if (name === "world3d") {
        if (initial.get(name) !== "debug") return;
        initial.set(name, "1");
        changed = true;
        return;
      }
      if (name === "timePreview" && guestPreview) return;
      initial.delete(name);
      changed = true;
    });
    if (changed) {
      var qs = initial.toString();
      try {
        window.history.replaceState(null, "", window.location.pathname + (qs ? "?" + qs : "") + (window.location.hash || ""));
      } catch (e) { /* 주소 정리가 막혀도 read() 가 계속 게이트합니다 */ }
    }
  }

  var api = {
    version: "qa-access-v3",
    enabled: enabled,
    local: isLocal,
    pagesPreview: isPagesPreview,
    automation: isAutomation,
    // internalTraffic: GA4·통계에 내부 트래픽(로컬·개발 빌드·미리보기 배포·자동화)으로 처리해야 하는 환경
    internalTraffic: isLocal || isPagesPreview || isAutomation,
    guestPreview: guestPreview,
    get: read,
    has: has,
    // 개발 빌드(TODAYFOREST_ENVIRONMENT !== "production")가 모듈에서 호출합니다.
    allow: function () {
      if (!api.enabled) {
        api.enabled = true;
        api.internalTraffic = true;
      }
    }
  };
  window.TODAYFOREST_QA_ACCESS = api;
})();
