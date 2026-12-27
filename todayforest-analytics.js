(() => {
  "use strict";

  const query = new URLSearchParams(window.location.search);
  const isDevPath = /\/dev(?:\/|$)/.test(window.location.pathname);
  // QA·미리보기 모드, 자동화(webdriver), 로컬·개발 빌드·미리보기 배포는 내부 트래픽이라 GA4에 넣지 않습니다.
  // 운영에서 guestPreview=1 로 들어온 손님 방문은 실제 방문이므로 그대로 집계합니다.
  const qaAccess = window.TODAYFOREST_QA_ACCESS || null;
  const isWebdriver = Boolean(window.navigator && window.navigator.webdriver === true);
  const isLocalHost = qaAccess
    ? Boolean(qaAccess.internalTraffic)
    : (isWebdriver || /^(localhost|127\.0\.0\.1)$/i.test(String(window.location.hostname || "")));
  const isQaPage = query.get("qa") === "1" || query.has("firstDayQa") || query.has("welcomePreview")
    || query.has("tutorialPreview") || query.has("adPreview");
  const config = window.TODAYFOREST_ANALYTICS || {
    measurementId: "G-YC872G7MH1",
    enabled: !isDevPath && !isQaPage && !isLocalHost,
    debug: query.get("analyticsDebug") === "1",
    build: isDevPath ? "dev" : "operation",
  };

  window.TODAYFOREST_ANALYTICS = config;

  function safeValue(value) {
    if (value === null || value === undefined) return undefined;
    if (typeof value === "number" && Number.isFinite(value)) return value;
    if (typeof value === "boolean") return value ? "yes" : "no";
    return String(value).slice(0, 40);
  }

  function track(eventName, params = {}) {
    try {
      const payload = {
        app_area: "one_of_ten",
        build: config.build || "unknown",
      };

      Object.entries(params).forEach(([key, value]) => {
        const normalized = safeValue(value);
        if (normalized !== undefined) payload[key] = normalized;
      });

      if (config.enabled && typeof window.gtag === "function") {
        window.gtag("event", eventName, payload);
      }

      if (config.debug) {
        window.__todayForestAnalyticsEvents = window.__todayForestAnalyticsEvents || [];
        window.__todayForestAnalyticsEvents.push({ eventName, payload, at: new Date().toISOString() });
        console.info("[TodayForest analytics]", eventName, payload);
      }
    } catch (error) {
      console.warn("TodayForest analytics skipped:", error);
    }
  }

  function trackOnce(eventName, dedupeKey, params = {}) {
    const normalizedKey = String(dedupeKey || "").trim();
    if (!normalizedKey) {
      track(eventName, params);
      return true;
    }

    const storageKey = `todayforest:analytics:${eventName}:${normalizedKey}`;
    try {
      if (window.sessionStorage.getItem(storageKey) === "1") return false;
      window.sessionStorage.setItem(storageKey, "1");
    } catch {
      // 저장소 사용이 막힌 환경에서도 이벤트 자체는 전송합니다.
    }

    track(eventName, params);
    return true;
  }

  window.trackTodayForestEvent = window.trackTodayForestEvent || track;
  window.trackTodayForestEventOnce = window.trackTodayForestEventOnce || trackOnce;

  if (!config.enabled || !config.measurementId || typeof window.gtag === "function") return;

  window.dataLayer = window.dataLayer || [];
  window.gtag = function () { window.dataLayer.push(arguments); };
  window.gtag("js", new Date());
  window.gtag("config", config.measurementId, { send_page_view: true });

  const tag = document.createElement("script");
  tag.async = true;
  tag.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(config.measurementId)}`;
  document.head.appendChild(tag);
})();
