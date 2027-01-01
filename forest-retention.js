/* =========================================================
 * 오늘의숲 · 계절·도감 재방문 장치 (forest-retention.js) v1
 *
 * - 새 DB 테이블·서버 요청 0. 기존 정원 스냅샷(window.__todayForestGetGardenSnapshot)과
 *   기본 장식 카탈로그(16종 + 특별장식 6종 = 22종)만으로 동작합니다.
 * - ① B-1 메뉴 시트 상단: 「오늘의 숲 도감」 미니 스트립
 *      ❄️ 12월 · 비 내리는 겨울 숲 / 작은 것 13/18 수집 / 다음 수집 힌트 /
 *      💛 모두의 숲에 마음 스탬프를 하나 남기면 내 나무가 더 반가워요(→ 모두의 숲 열기)
 * - ② 숲 도감 다이얼로그: 계절 한 줄 + 다음 수집 힌트 한 줄
 * - ③ 로그인 사용자: 오늘 마음 기록을 저장하고 보상 카드·토스트가 끝난 뒤
 *      「내일의 숲」 가벼운 카드 1회(하루 1회, 14초 자동 닫힘)
 *      — 다음 수집 힌트 + 모두의 숲 마음 스탬프 한 줄 + [🌍 모두의 숲 가기]
 * - ④ 손님 맛보기: onboarding-flow의 '내일의 숲' 안내 카드에 계절·수집 한 줄 추가
 *
 * app.js는 건드리지 않습니다. (B-1 상태·이벤트·DOM 변경만 관찰)
 * ========================================================= */
(function () {
  "use strict";

  var BASIC = [
    { key: "pink_wildflower", name: "분홍 들꽃" },
    { key: "white_daisies", name: "하얀 데이지" },
    { key: "mushroom_pair", name: "작은 버섯 두 개" },
    { key: "mossy_round_rock", name: "이끼 낀 둥근 돌" },
    { key: "amber_mushroom", name: "주황 버섯" },
    { key: "leafy_pile", name: "낙엽 더미" },
    { key: "tiny_hedgehog", name: "작은 고슴도치" },
    { key: "tiny_squirrel", name: "작은 다람쥐" },
    { key: "branch_letter", name: "낮은 가지의 봉투" },
    { key: "forest_ribbon", name: "숲 리본" },
    { key: "firefly_jar", name: "반딧불 병" },
    { key: "little_sign", name: "작은 표지판" },
    // V3(2027-01-01): 매일 기본 장식 4종 추가 (12 → 16종)
    { key: "acorn_mug", name: "도토리 찻잔" },
    { key: "stone_stepping", name: "조약돌 디딤돌" },
    { key: "paper_windmill", name: "종이 바람개비" },
    { key: "mini_bench", name: "작은 나무 벤치" }
  ];

  var CRAFTED = [
    { key: "crafted_flower_meadow", name: "꽃빛 작은 들판", ingredients: "분홍 들꽃 + 하얀 데이지" },
    { key: "crafted_moonlit_mushroom_lamp", name: "달빛 버섯등", ingredients: "작은 버섯 두 개 + 주황 버섯" },
    { key: "crafted_mossy_path", name: "이끼꽃 숲길", ingredients: "이끼 낀 둥근 돌 + 낙엽 더미" },
    { key: "crafted_firefly_lantern", name: "반딧불 정원등", ingredients: "반딧불 병 + 숲 리본" },
    { key: "crafted_forest_mailbox", name: "숲 우체통", ingredients: "낮은 가지의 봉투 + 작은 표지판" },
    { key: "crafted_hedgehog_house", name: "고슴도치의 작은 집", ingredients: "작은 고슴도치 + 낙엽 더미" }
  ];

  var NOTE_ID = "frRetentionNote";
  var NOTE_AUTO_HIDE_MS = 14000;
  var SPARKLE_WAIT_MS = 20000;
  var NOTE_STORE_PREFIX = "todayforest-retention-note-v1";
  var STRIP_ID = "frMenuStrip";
  var CODEX_LINE_ID = "frCodexLine";
  var GUEST_LINE_ID = "frGuestLine";

  var state = {
    pendingAt: 0,
    noteVisible: false,
    noteDismissed: false,
    noteTimer: 0,
    hideTimer: 0,
    tickTimer: 0,
    renderedFor: "",
    codexWatching: false,
    menuWatching: false
  };

  function byId(id) {
    return document.getElementById(id);
  }

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function kstNow() {
    var now = new Date();
    var parts = {};
    try {
      new Intl.DateTimeFormat("en-US", {
        timeZone: "Asia/Seoul", year: "numeric", month: "numeric", day: "2-digit"
      }).formatToParts(now).forEach(function (part) {
        parts[part.type] = part.value;
      });
    } catch (e) {
      parts = { year: String(now.getFullYear()), month: String(now.getMonth() + 1), day: String(now.getDate()) };
    }
    var month = Number(parts.month) || (now.getMonth() + 1);
    var pad = function (value) { return String(value).padStart(2, "0"); };
    return {
      month: month,
      dateKey: String(parts.year || now.getFullYear()) + "-" + pad(month) + "-" + pad(parts.day || now.getDate())
    };
  }

  /* ---------- 계절 분위기 ---------- */
  function seasonMeta() {
    var k = kstNow();
    var m = k.month;
    var season;
    if (m === 12 || m <= 2) season = { icon: "❄️", label: "겨울", verb: "눈 내리는" };
    else if (m <= 5) season = { icon: "🌸", label: "봄", verb: "꽃 피는" };
    else if (m <= 8) season = { icon: "🌿", label: "여름", verb: "초록이 짙은" };
    else season = { icon: "🍂", label: "가을", verb: "낙엽 지는" };
    var stage = byId("gardenStage");
    if (stage && stage.classList.contains("weather-rain")) season.verb = "비 내리는";
    return {
      icon: season.icon,
      month: m,
      line: season.icon + " " + m + "월 · " + season.verb + " " + season.label + " 숲"
    };
  }

  /* ---------- 수집 현황(기존 카탈로그 + 스냅샷만 사용) ---------- */
  function gardenSnapshot() {
    try {
      return typeof window.__todayForestGetGardenSnapshot === "function"
        ? window.__todayForestGetGardenSnapshot()
        : null;
    } catch (e) {
      return null;
    }
  }

  function ownedKeyMap() {
    var map = {};
    var snap = gardenSnapshot();
    if (snap && Array.isArray(snap.foundItemKeys)) {
      snap.foundItemKeys.forEach(function (key) { if (key) map[String(key)] = true; });
    } else {
      var nodes = document.querySelectorAll(".found-item[data-found-item]");
      for (var i = 0; i < nodes.length; i += 1) {
        map[nodes[i].getAttribute("data-found-item")] = true;
      }
    }
    return map;
  }

  function collectionMeta() {
    var owned = ownedKeyMap();
    var basicFound = [], craftedFound = [];
    BASIC.forEach(function (item) { if (owned[item.key]) basicFound.push(item); });
    CRAFTED.forEach(function (item) { if (owned[item.key]) craftedFound.push(item); });
    var total = BASIC.length + CRAFTED.length;
    var collected = basicFound.length + craftedFound.length;
    var nextBasic = BASIC.filter(function (item) { return !owned[item.key]; })[0] || null;
    var nextCrafted = CRAFTED.filter(function (item) { return !owned[item.key]; })[0] || null;
    var next = null;
    if (nextBasic) {
      next = { kind: "basic", name: nextBasic.name, text: "🌼 다음 수집 힌트 · " + nextBasic.name };
    } else if (nextCrafted) {
      next = {
        kind: "crafted",
        name: nextCrafted.name,
        ingredients: nextCrafted.ingredients,
        text: "✨ 다음 특별장식 · " + nextCrafted.name + " (" + nextCrafted.ingredients + ")"
      };
    }
    var snap = gardenSnapshot();
    return {
      collected: collected,
      total: total,
      percent: total > 0 ? Math.round((collected / total) * 100) : 0,
      next: next,
      guest: Boolean(snap && snap.guest),
      userId: (snap && snap.userId) || ""
    };
  }

  /* ---------- ① B-1 메뉴 시트 미니 스트립 ---------- */
  function renderMenuStrip(strip) {
    if (!strip) return;
    var season = seasonMeta();
    var col = collectionMeta();
    var hintText;
    var worldText;
    if (col.guest) {
      hintText = "카카오로 시작하면 오늘 피어난 작은 것이 내 숲 도감에 차곡차곡 남아요";
      worldText = "🌍 모두의 숲 구경하기";
    } else if (col.next) {
      hintText = col.next.text;
      worldText = "💛 모두의 숲에 마음 스탬프를 하나 남기면 내 나무가 더 반가워요";
    } else {
      hintText = "✨ 모든 작은 것을 모았어요 · 내일도 숲친구가 찾아올 수 있어요";
      worldText = "💛 모두의 숲에 마음 스탬프를 하나 남기면 내 나무가 더 반가워요";
    }
    strip.innerHTML =
      '<div class="fr-strip-head">' +
        '<span class="fr-strip-season">' + escapeHtml(season.line) + "</span>" +
        '<span class="fr-strip-count">작은 것 <b>' + col.collected + "</b>/" + col.total + " 수집</span>" +
      "</div>" +
      '<div class="fr-strip-bar" role="progressbar" aria-label="작은 것 수집 ' + col.percent + '%" aria-valuemin="0" aria-valuemax="' + col.total + '" aria-valuenow="' + col.collected + '">' +
        '<span style="width:' + col.percent + '%"></span>' +
      "</div>" +
      '<p class="fr-strip-hint">' + escapeHtml(hintText) + "</p>" +
      '<button type="button" class="fr-strip-world" data-fr-world>' + escapeHtml(worldText) + ' <i aria-hidden="true">›</i></button>';
  }

  function ensureMenuStrip() {
    var sheet = byId("b1MenuSheet");
    if (!sheet) return null;
    var strip = byId(STRIP_ID);
    if (!strip) {
      strip = document.createElement("section");
      strip.id = STRIP_ID;
      strip.className = "fr-strip";
      strip.setAttribute("aria-label", "오늘의 숲 도감 요약");
      var list = byId("b1MenuList");
      if (list && list.parentNode) list.parentNode.insertBefore(strip, list);
      else sheet.appendChild(strip);
      strip.addEventListener("click", function (event) {
        var target = event.target && event.target.closest ? event.target.closest("[data-fr-world]") : null;
        if (!target) return;
        var close = byId("b1MenuClose");
        if (close) close.click();
        var world = byId("openForestWorld");
        if (world) world.click();
      });
    }
    renderMenuStrip(strip);
    return strip;
  }

  function watchMenuSheet() {
    if (state.menuWatching) return;
    var sheet = byId("b1MenuSheet");
    if (!sheet || !("MutationObserver" in window)) return;
    ensureMenuStrip();
    state.menuWatching = true;
    var observer = new MutationObserver(function () {
      if (!sheet.classList.contains("hidden")) renderMenuStrip(byId(STRIP_ID));
    });
    observer.observe(sheet, { attributes: true, attributeFilter: ["class"] });
  }

  /* ---------- ② 숲 도감 다이얼로그 한 줄 ---------- */
  // 도감의 수집률은 서버 RPC(발견 누적) 기준이라, 힌트도 도감이 실제로 그린 도감 카드
  // (is-unlocked)에서 읽어야 도감 화면 숫자와 서로 맞습니다.
  function codexUnlockedNames(dialog) {
    var names = {};
    if (!dialog) return names;
    var cards = dialog.querySelectorAll(".forest-codex-card.is-unlocked h4");
    for (var i = 0; i < cards.length; i += 1) {
      var name = String(cards[i].textContent || "").trim();
      if (name) names[name] = true;
    }
    return names;
  }

  function renderCodexLine(line) {
    if (!line) return;
    var dialog = byId("forestCodexDialog");
    var season = seasonMeta();
    var hint = "";
    if (dialog && (dialog.querySelector(".forest-codex-loading") || dialog.querySelector(".forest-codex-error"))) {
      hint = "";
    } else {
      var names = codexUnlockedNames(dialog);
      var nextBasic = BASIC.filter(function (item) { return !names[item.name]; })[0] || null;
      var nextCrafted = CRAFTED.filter(function (item) { return !names[item.name]; })[0] || null;
      if (nextBasic) hint = "🌼 다음 수집 힌트 · " + nextBasic.name;
      else if (nextCrafted) hint = "✨ 다음 특별장식 · " + nextCrafted.name + " (" + nextCrafted.ingredients + ")";
      else hint = "✨ 모든 작은 것을 모았어요 · 내일은 숲친구를 기다려요";
    }
    line.innerHTML =
      '<span class="fr-codex-season">' + escapeHtml(season.line) + "</span>" +
      (hint ? '<span class="fr-codex-hint">' + escapeHtml(hint) + "</span>" : "");
  }

  function ensureCodexLine() {
    var dialog = byId("forestCodexDialog");
    if (!dialog) return null;
    var line = byId(CODEX_LINE_ID);
    if (!line) {
      line = document.createElement("div");
      line.id = CODEX_LINE_ID;
      line.className = "fr-codex-line";
      var progress = dialog.querySelector(".forest-codex-progress");
      if (progress && progress.parentNode) progress.parentNode.insertBefore(line, progress);
      else {
        var body = dialog.querySelector(".forest-codex-body");
        if (body && body.parentNode) body.parentNode.insertBefore(line, body);
        else dialog.appendChild(line);
      }
    }
    renderCodexLine(line);
    return line;
  }

  function watchCodexDialog() {
    if (state.codexWatching) return;
    var dialog = byId("forestCodexDialog");
    if (!dialog) return;
    ensureCodexLine();
    state.codexWatching = true;
    if (!("MutationObserver" in window)) return;
    var refresh = function () {
      if (!dialog.hidden) renderCodexLine(byId(CODEX_LINE_ID));
    };
    var observer = new MutationObserver(refresh);
    observer.observe(dialog, { attributes: true, attributeFilter: ["hidden"] });
    var body = dialog.querySelector("[data-codex-body]");
    if (body) observer.observe(body, { childList: true, subtree: false });
  }

  /* ---------- ③ 오늘 마음 저장 뒤 「내일의 숲」 카드(로그인 사용자) ---------- */
  function buildNote() {
    if (byId(NOTE_ID)) return;
    var note = document.createElement("section");
    note.id = NOTE_ID;
    note.className = "fr-note";
    note.setAttribute("role", "status");
    note.setAttribute("aria-live", "polite");
    note.hidden = true;
    note.innerHTML =
      '<div class="fr-note-row">' +
        '<span class="fr-note-icon" id="frNoteIcon" aria-hidden="true">❄️</span>' +
        '<div class="fr-note-copy">' +
          '<p class="fr-note-title" id="frNoteTitle"></p>' +
          '<p class="fr-note-sub" id="frNoteSub">모두의 숲에 마음 스탬프 하나 남기면 내 나무가 더 반가워요</p>' +
        "</div>" +
        '<button type="button" class="fr-note-close" id="frNoteClose" aria-label="안내 닫기">×</button>' +
      "</div>" +
      '<div class="fr-note-actions">' +
        '<button type="button" class="fr-note-chip" id="frNoteWorld">' +
          '<span class="fr-note-chip-ic" aria-hidden="true">🌍</span>' +
          '<span class="fr-note-chip-label">모두의 숲 가기</span>' +
        "</button>" +
      "</div>";
    document.body.appendChild(note);

    var close = byId("frNoteClose");
    if (close) close.addEventListener("click", function () { hideNote(true); });
    var world = byId("frNoteWorld");
    if (world) {
      world.addEventListener("click", function () {
        hideNote(true);
        var button = byId("openForestWorld");
        if (button) button.click();
      });
    }
  }

  function noteStorageKey(userId, dateKey) {
    return NOTE_STORE_PREFIX + ":" + (userId || "user") + ":" + dateKey;
  }

  function noteShownToday(userId, dateKey) {
    try {
      return window.localStorage.getItem(noteStorageKey(userId, dateKey)) === "1";
    } catch (e) {
      return false;
    }
  }

  function markNoteShown(userId, dateKey) {
    try {
      window.localStorage.setItem(noteStorageKey(userId, dateKey), "1");
    } catch (e) {
      // 저장소가 막혀 있어도 현재 세션에서는 한 번만 보여줍니다.
    }
  }

  function anySheetOpen() {
    var sheets = document.querySelectorAll(".bottom-sheet");
    for (var i = 0; i < sheets.length; i += 1) {
      if (!sheets[i].classList.contains("hidden")) return true;
    }
    var overlay = byId("sheetOverlay");
    if (overlay && !overlay.classList.contains("hidden")) return true;
    var backdrop = byId("b1MenuBackdrop");
    if (backdrop && !backdrop.classList.contains("hidden")) return true;
    return false;
  }

  function hiddenOrFalse(el) {
    if (!el) return true;
    if (el.hidden) return true;
    if (el.classList.contains("hidden")) return true;
    return false;
  }

  function toastVisible() {
    var toast = byId("toast");
    return Boolean(toast && !toast.classList.contains("hidden"));
  }

  function revealVisible() {
    var reveal = byId("foundItemRewardReveal");
    return Boolean(reveal && !reveal.hidden && reveal.classList.contains("is-visible"));
  }

  function sparkleVisible() {
    var sparkle = byId("foundItemSparkle");
    return Boolean(sparkle && !sparkle.hidden);
  }

  function worldOpen() {
    var world = byId("forestWorldOverlay");
    return Boolean(world && !world.classList.contains("hidden"));
  }

  function appreciation() {
    return document.body.classList.contains("garden-b1-appr");
  }

  function decorating() {
    return document.body.classList.contains("is-garden-decorating");
  }

  function firstWalkVisible() {
    var tutorial = byId("firstWalkTutorial");
    return Boolean(tutorial && !tutorial.classList.contains("hidden"));
  }

  function encounterVisible() {
    var card = byId("animalEncounterCard");
    return Boolean(card && !card.hidden);
  }

  function showNote(col, userId, dateKey) {
    buildNote();
    var note = byId(NOTE_ID);
    if (!note) return;
    var season = seasonMeta();
    var icon = byId("frNoteIcon");
    if (icon) icon.textContent = season.icon;
    var title = byId("frNoteTitle");
    if (title) {
      var line;
      if (col.next) {
        line = (col.next.kind === "crafted"
          ? "✨ 오늘의 마음을 남겼어요 · 다음 목표 「" + col.next.name + "」 재료: " + col.next.ingredients
          : "✨ 오늘의 마음을 남겼어요 · 내일 한 줄 더 남기면 「" + col.next.name + "」 같은 새 작은 것이 기다려요");
      } else {
        line = "✨ 오늘의 마음을 남겼어요 · 모든 작은 것을 모았어요. 내일도 숲친구가 찾아올 수 있어요";
      }
      title.textContent = line;
    }
    var sub = byId("frNoteSub");
    if (sub) sub.textContent = "모두의 숲에 마음 스탬프 하나 남기면 내 나무가 더 반가워요";
    note.hidden = false;
    void note.offsetWidth;
    note.classList.add("is-visible");
    document.body.classList.add("fr-note-open");
    state.noteVisible = true;
    if (state.noteTimer) window.clearTimeout(state.noteTimer);
    state.noteTimer = window.setTimeout(function () {
      state.noteTimer = 0;
      hideNote(true);
    }, NOTE_AUTO_HIDE_MS);
    markNoteShown(userId, dateKey);
  }

  function finishHideNote() {
    var note = byId(NOTE_ID);
    state.hideTimer = 0;
    if (note && !state.noteVisible) note.hidden = true;
  }

  function hideNote(permanent) {
    if (state.noteTimer) {
      window.clearTimeout(state.noteTimer);
      state.noteTimer = 0;
    }
    state.noteVisible = false;
    document.body.classList.remove("fr-note-open");
    if (permanent) state.noteDismissed = true;
    var note = byId(NOTE_ID);
    if (!note) return;
    note.classList.remove("is-visible");
    if (note.hidden) return;
    if (state.hideTimer) window.clearTimeout(state.hideTimer);
    state.hideTimer = window.setTimeout(finishHideNote, 260);
  }

  function noteGateOpen(snap) {
    var app = byId("gardenApp");
    if (!app || app.classList.contains("hidden")) return false;
    if (document.body.classList.contains("is-guest-preview")) return false;
    if (!document.body.classList.contains("garden-b1")) return false;
    if (toastVisible() || revealVisible()) return false;
    if (anySheetOpen() || worldOpen()) return false;
    if (appreciation() || decorating()) return false;
    if (firstWalkVisible() || encounterVisible()) return false;
    return Boolean(snap && snap.userId);
  }

  function syncNote() {
    if (!state.pendingAt) return;
    var snap = gardenSnapshot();
    if (!snap || snap.guest || !snap.userId) {
      state.pendingAt = 0;
      return;
    }
    if (state.noteVisible) {
      if (anySheetOpen() || worldOpen() || appreciation() || decorating()) hideNote(false);
      return;
    }
    if (state.noteDismissed) return;
    var elapsed = Date.now() - state.pendingAt;
    if (elapsed < 500) return;
    var k = kstNow();
    if (noteShownToday(snap.userId, k.dateKey)) {
      state.pendingAt = 0;
      return;
    }
    // 오늘의 발견 반짝이를 먼저 눌러볼 시간을 잠시 드립니다(최대 20초).
    if (sparkleVisible() && elapsed < SPARKLE_WAIT_MS) return;
    if (elapsed > 45000) {
      state.pendingAt = 0;
      return;
    }
    if (!noteGateOpen(snap)) return;
    var col = collectionMeta();
    state.pendingAt = 0;
    showNote(col, snap.userId, k.dateKey);
  }

  function onRecordSaved() {
    var snap = gardenSnapshot();
    if (!snap || snap.guest || !snap.userId) return;
    var k = kstNow();
    if (noteShownToday(snap.userId, k.dateKey)) return;
    state.noteDismissed = false;
    state.pendingAt = Date.now();
  }

  /* ---------- ④ 손님 맛보기: onboarding-flow '내일의 숲' 안내에 계절·수집 한 줄 ---------- */
  function renderGuestLine() {
    var note = byId("ofTomorrowNote");
    if (!note) return;
    var line = byId(GUEST_LINE_ID);
    if (!line) {
      line = document.createElement("p");
      line.id = GUEST_LINE_ID;
      line.className = "fr-guest-line";
      var row = note.querySelector(".of-note-row");
      if (row && row.parentNode) row.parentNode.insertBefore(line, row.nextSibling);
      else note.appendChild(line);
    }
    var season = seasonMeta();
    var col = collectionMeta();
    var hint = col.next ? (col.next.kind === "crafted" ? "다음 특별장식: " + col.next.name : "다음 힌트: " + col.next.name) : "모든 작은 것을 모았어요";
    line.textContent = season.line + " · 맛보기 수집 " + col.collected + "/" + col.total + " · " + hint;
  }

  function watchGuestNote() {
    var note = byId("ofTomorrowNote");
    if (!note || note.dataset.frBound === "1") return;
    note.dataset.frBound = "1";
    renderGuestLine();
    if (!("MutationObserver" in window)) return;
    var observer = new MutationObserver(function () {
      if (!note.hidden) renderGuestLine();
    });
    observer.observe(note, { attributes: true, attributeFilter: ["hidden", "class"] });
  }

  /* ---------- 초기화 ---------- */
  function init() {
    buildNote();
    watchMenuSheet();
    watchCodexDialog();
    watchGuestNote();

    window.addEventListener("todayforest:garden-record-saved", onRecordSaved);
    window.addEventListener("todayforest:garden-session-ready", function () {
      ensureMenuStrip();
      ensureCodexLine();
      renderGuestLine();
    });

    if (!state.tickTimer) {
      state.tickTimer = window.setInterval(function () {
        syncNote();
        var note = byId("ofTomorrowNote");
        if (note && !note.hidden) renderGuestLine();
        // 늦게 생성되는 메뉴 시트·도감 다이얼로그·안내 카드를 한 번씩 잡습니다.
        if (!state.menuWatching) watchMenuSheet();
        if (!state.codexWatching) watchCodexDialog();
        if (note && note.dataset.frBound !== "1") watchGuestNote();
      }, 600);
    }
    syncNote();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
  window.addEventListener("load", function () {
    ensureMenuStrip();
    ensureCodexLine();
    renderGuestLine();
  }, { once: true });
})();
