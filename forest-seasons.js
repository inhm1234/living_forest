/* 오늘의숲 · 사계절 판정 공용 도우미 (forest-seasons.js · seasons-v1-2027-01-01-1)
 *
 *  - 계절은 한국 시간(Asia/Seoul)의 달로 정해집니다.
 *      spring 3~5월 · summer 6~8월 · autumn 9~11월 · winter 12~2월
 *  - 검증·미리보기용 주소 파라미터 ?season=spring|summer|autumn|winter 로
 *    실제 달과 상관없이 그 계절 화면을 볼 수 있습니다(운영 일반 접속에는 영향 없음).
 *  - 정원(garden-alive.js) · 2D 모두의 숲(forest-world.js) · 3D 모두의 숲(forest-world-3d.js)이
 *    모두 이 하나의 판정을 읽습니다.
 *  - DB·네트워크 호출 0. window.TodayForestSeason 하나만 노출합니다.
 */
(function (global) {
  "use strict";

  var KEYS = ["spring", "summer", "autumn", "winter"];
  var META = {
    spring: { key: "spring", label: "봄", icon: "🌸", verb: "꽃 피는", months: [3, 4, 5] },
    summer: { key: "summer", label: "여름", icon: "🌿", verb: "초록이 짙은", months: [6, 7, 8] },
    autumn: { key: "autumn", label: "가을", icon: "🍂", verb: "낙엽 지는", months: [9, 10, 11] },
    winter: { key: "winter", label: "겨울", icon: "❄️", verb: "눈 내리는", months: [12, 1, 2] }
  };

  function kstMonth(now) {
    var date = now instanceof Date ? now : new Date();
    try {
      var parts = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Seoul", month: "numeric" }).formatToParts(date);
      var month = Number((parts.find(function (p) { return p.type === "month"; }) || {}).value || 0);
      if (month >= 1 && month <= 12) return month;
    } catch (e) { /* Intl 미지원 환경은 아래로 */ }
    return date.getMonth() + 1;
  }

  function fromMonth(month) {
    var m = Number(month);
    if (m === 12 || m === 1 || m === 2) return "winter";
    if (m >= 3 && m <= 5) return "spring";
    if (m >= 6 && m <= 8) return "summer";
    return "autumn";
  }

  /* ?season=spring|summer|autumn|winter 미리보기 값. 없으면 "" */
  function previewKey() {
    try {
      var value = String(new URL(global.location.href).searchParams.get("season") || "").toLowerCase();
      return KEYS.indexOf(value) >= 0 ? value : "";
    } catch (e) { return ""; }
  }

  /* 지금 보여 줄 계절: { key, meta, month, preview, isWinter } */
  function current(now) {
    var month = kstMonth(now);
    var preview = previewKey();
    var key = preview || fromMonth(month);
    return { key: key, meta: META[key], month: month, preview: Boolean(preview), isWinter: key === "winter" };
  }

  function isWinter(now) { return current(now).key === "winter"; }

  function meta(key) { return META[key] || null; }

  global.TodayForestSeason = Object.freeze({
    version: "seasons-v1-2027-01-01-1",
    KEYS: KEYS.slice(),
    META: META,
    kstMonth: kstMonth,
    fromMonth: fromMonth,
    previewKey: previewKey,
    current: current,
    isWinter: isWinter,
    meta: meta
  });
})(window);
