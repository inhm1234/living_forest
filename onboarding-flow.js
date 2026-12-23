/* =========================================================
 * 오늘의숲 · 첫 방문 30초 온보딩 보조 (onboarding-flow.js)
 *
 * - 로그인 전 '숲 맛보기'(guestPreview) 첫 방문자만 대상으로 합니다.
 *   로그인 사용자·기존 정원·첫날의 작은 산책(first-walk)은 건드리지 않습니다.
 * - ① 첫 기록 전: 하단 '오늘 마음 남기기'에 은은한 1회 펄스 + 짧은 힌트 칩
 *      (기록을 남기면 자동 해제, 감상·꾸미기·시트 열림 중 숨김)
 * - ② 첫 기록 보상 카드: '내일 한 줄 더 남기면…' 1줄 기대감 추가
 * - ③ 보상 카드가 사라진 뒤: '내일의 숲' 가벼운 안내(숲 소리 / 모두의 숲 구경)
 *
 * app.js를 수정하지 않고 DOM 상태(is-guest-preview · .record-complete ·
 * .found-item-reward-reveal)만 관찰해 동작합니다. DB·네트워크 요청 0.
 * ========================================================= */
(function () {
  "use strict";

  var LAYER_ID = "ofGuestLayer";
  var NEXT_LINE_ID = "ofNextLine";
  var NOTE_AUTO_HIDE_MS = 16000;

  var els = {
    layer: null,
    hint: null,
    note: null,
    noteClose: null,
    noteSound: null,
    noteWorld: null,
    nextLine: null
  };

  var state = {
    guest: false,
    enteredAt: 0,
    sheetSeen: false,
    rewardSeen: false,
    noteVisible: false,
    noteDismissed: false,
    noteTimer: null,
    hideTimer: null,
    frame: 0,
    tickTimer: 0
  };

  function byId(id) {
    return document.getElementById(id);
  }

  function guestActive() {
    var app = byId("gardenApp");
    return document.body.classList.contains("is-guest-preview") && !!app && !app.classList.contains("hidden");
  }

  function recorded() {
    var button = byId("openRecord");
    if (!button) return false;
    return button.classList.contains("record-complete") || /완료/.test(button.textContent || "");
  }

  function revealState() {
    var reveal = byId("foundItemRewardReveal");
    if (!reveal) return { visible: false, hasAction: false };
    return {
      visible: !reveal.hidden && reveal.classList.contains("is-visible"),
      hasAction: reveal.classList.contains("has-action")
    };
  }

  function anySheetOpen() {
    var sheets = document.querySelectorAll(".bottom-sheet");
    for (var i = 0; i < sheets.length; i += 1) {
      if (!sheets[i].classList.contains("hidden")) return true;
    }
    var backdrop = byId("b1MenuBackdrop");
    if (backdrop && !backdrop.classList.contains("hidden")) return true;
    var overlay = byId("sheetOverlay");
    if (overlay && !overlay.classList.contains("hidden")) return true;
    return false;
  }

  function worldOpen() {
    var world = byId("forestWorldOverlay");
    return !!world && !world.classList.contains("hidden");
  }

  function toastVisible() {
    var toast = byId("toast");
    return !!toast && !toast.classList.contains("hidden");
  }

  function appreciation() {
    return document.body.classList.contains("garden-b1-appr");
  }

  function decorating() {
    return document.body.classList.contains("is-garden-decorating");
  }

  /* ---------- DOM 준비 ---------- */
  function buildLayer() {
    if (byId(LAYER_ID)) return;
    var layer = document.createElement("div");
    layer.id = LAYER_ID;
    layer.className = "of-layer";
    layer.innerHTML =
      '<div class="of-hint" id="ofFirstHint" role="status" aria-live="polite">' +
        '<span class="of-hint-icon" aria-hidden="true">🌱</span>' +
        '<span class="of-hint-text">기분 고르고 한 줄만 남기면 돼요</span>' +
      "</div>" +
      '<div class="of-note" id="ofTomorrowNote" role="status" aria-live="polite" hidden>' +
        '<div class="of-note-row">' +
          '<span class="of-note-icon" aria-hidden="true">🌙</span>' +
          '<p class="of-note-text">내일도 한 줄 남기면 <b>2일차 보상</b>이, 3일째엔 <b>특별한 친구</b>가 찾아와요</p>' +
          '<button type="button" class="of-note-close" id="ofNoteClose" aria-label="안내 닫기">×</button>' +
        "</div>" +
        '<div class="of-note-actions">' +
          '<button type="button" class="of-note-chip" id="ofNoteSound" aria-pressed="false">' +
            '<span class="of-note-chip-ic" aria-hidden="true">🔊</span>' +
            '<span class="of-note-chip-label">숲 소리 켜기</span>' +
          "</button>" +
          '<button type="button" class="of-note-chip" id="ofNoteWorld">' +
            '<span class="of-note-chip-ic" aria-hidden="true">🌍</span>' +
            '<span class="of-note-chip-label">모두의 숲 구경</span>' +
          "</button>" +
        "</div>" +
      "</div>";
    document.body.appendChild(layer);

    els.layer = layer;
    els.hint = byId("ofFirstHint");
    els.note = byId("ofTomorrowNote");
    els.noteClose = byId("ofNoteClose");
    els.noteSound = byId("ofNoteSound");
    els.noteWorld = byId("ofNoteWorld");

    if (els.noteClose) {
      els.noteClose.addEventListener("click", function () {
        hideNote(true);
      });
    }
    if (els.noteSound) {
      els.noteSound.addEventListener("click", function () {
        var toggle = byId("forestSoundToggle");
        if (toggle) toggle.click();
        updateSoundChip();
      });
    }
    if (els.noteWorld) {
      els.noteWorld.addEventListener("click", function () {
        hideNote(true);
        var worldButton = byId("openForestWorld");
        if (worldButton) worldButton.click();
      });
    }
  }

  function buildNextLine() {
    if (byId(NEXT_LINE_ID)) {
      els.nextLine = byId(NEXT_LINE_ID);
      return;
    }
    var destination = byId("foundItemRewardDestination");
    if (!destination || !destination.parentNode) return;
    var line = document.createElement("p");
    line.id = NEXT_LINE_ID;
    line.className = "of-next-line";
    line.hidden = true;
    line.textContent = "🌙 내일 한 줄 더 남기면 2일차 보상이, 3일째엔 특별한 친구가 찾아와요";
    var actions = byId("foundItemRewardActions");
    if (actions && actions.parentNode === destination.parentNode) {
      destination.parentNode.insertBefore(line, actions);
    } else {
      destination.parentNode.appendChild(line);
    }
    els.nextLine = line;
  }

  /* ---------- 오늘의 숲 안내 카드 ---------- */
  function updateSoundChip() {
    var toggle = byId("forestSoundToggle");
    var chip = els.noteSound;
    if (!chip) return;
    var on = !!toggle && toggle.getAttribute("aria-pressed") === "true";
    chip.setAttribute("aria-pressed", String(on));
    chip.classList.toggle("is-on", on);
    var icon = chip.querySelector(".of-note-chip-ic");
    var label = chip.querySelector(".of-note-chip-label");
    if (icon) icon.textContent = on ? "🎵" : "🔊";
    if (label) label.textContent = on ? "숲 소리 켜짐" : "숲 소리 켜기";
  }

  function showNote() {
    if (!els.note || state.noteVisible) return;
    if (state.hideTimer) {
      window.clearTimeout(state.hideTimer);
      state.hideTimer = null;
    }
    els.note.hidden = false;
    void els.note.offsetWidth;
    els.note.classList.add("is-visible");
    document.body.classList.add("of-note-open");
    state.noteVisible = true;
    updateSoundChip();
    if (state.noteTimer) window.clearTimeout(state.noteTimer);
    state.noteTimer = window.setTimeout(function () {
      state.noteTimer = null;
      hideNote(true);
    }, NOTE_AUTO_HIDE_MS);
  }

  function finishHideNote() {
    if (!els.note) return;
    state.hideTimer = null;
    if (!state.noteVisible) els.note.hidden = true;
  }

  function hideNote(permanent) {
    if (state.noteTimer) {
      window.clearTimeout(state.noteTimer);
      state.noteTimer = null;
    }
    state.noteVisible = false;
    if (permanent) state.noteDismissed = true;
    document.body.classList.remove("of-note-open");
    if (!els.note) return;
    els.note.classList.remove("is-visible");
    if (els.note.hidden) return;
    if (state.hideTimer) window.clearTimeout(state.hideTimer);
    // 즉시 숨기되, 다시 보여야 하는 경우(감상 모드 복귀 등)를 위해 짧게 유예합니다.
    state.hideTimer = window.setTimeout(finishHideNote, 260);
  }

  function setNextLineVisible(visible) {
    if (!els.nextLine) return;
    if (els.nextLine.hidden === !visible) return;
    els.nextLine.hidden = !visible;
  }

  /* ---------- 상태 동기화 ---------- */
  function sync() {
    var active = guestActive();
    if (active && !state.guest) {
      state.guest = true;
      state.enteredAt = Date.now();
      state.sheetSeen = false;
      state.rewardSeen = false;
      state.noteDismissed = false;
      state.noteVisible = false;
    }
    if (!active) {
      if (state.guest) {
        state.guest = false;
        hideNote(true);
      }
      document.body.classList.remove("of-guest-nudge");
      setNextLineVisible(false);
      return;
    }

    var isRecorded = recorded();
    var reveal = revealState();
    var sheetOpen = anySheetOpen();
    if (sheetOpen) state.sheetSeen = true;

    // ① 첫 기록 유도: 손님 맛보기 + 아직 기록 전 + 시트·보상·감상·꾸미기 모두 없을 때
    var nudge = !isRecorded && !sheetOpen && !reveal.visible && !worldOpen()
      && !appreciation() && !decorating()
      && (state.sheetSeen || Date.now() - state.enteredAt > 900);
    document.body.classList.toggle("of-guest-nudge", nudge);

    // ② 보상 카드 안 '내일의 기대' 줄
    setNextLineVisible(reveal.visible && reveal.hasAction);

    if (reveal.visible && reveal.hasAction) state.rewardSeen = true;

    // ③ 보상 카드가 사라진 뒤 '내일의 숲' 가벼운 안내
    if (state.noteVisible) {
      updateSoundChip();
      if (sheetOpen || worldOpen() || appreciation() || decorating()) hideNote(false);
    } else if (state.rewardSeen && !state.noteDismissed && !reveal.visible
      && !sheetOpen && !toastVisible() && !worldOpen() && !appreciation() && !decorating()) {
      showNote();
    }
  }

  function scheduleSync() {
    if (state.frame) return;
    state.frame = window.requestAnimationFrame(function () {
      state.frame = 0;
      sync();
    });
  }

  function startTick() {
    if (state.tickTimer) return;
    state.tickTimer = window.setInterval(function () {
      if (state.guest) sync();
    }, 700);
  }

  function bindObservers() {
    if (!("MutationObserver" in window)) return;
    var observer = new MutationObserver(scheduleSync);
    var targets = [
      document.body,
      byId("gardenApp"),
      byId("openRecord"),
      byId("guestRecordSheet"),
      byId("foundItemRewardReveal"),
      byId("toast"),
      byId("b1MenuSheet"),
      byId("b1MenuBackdrop"),
      byId("sheetOverlay"),
      byId("forestWorldOverlay"),
      byId("forestSoundToggle")
    ];
    targets.forEach(function (target) {
      if (!target) return;
      observer.observe(target, {
        attributes: true,
        attributeFilter: ["class", "hidden", "aria-pressed"]
      });
    });
    window.addEventListener("click", scheduleSync, true);
    window.addEventListener("keydown", function (event) {
      if (event.key === "Escape") scheduleSync();
    });
  }

  function init() {
    buildLayer();
    buildNextLine();
    bindObservers();
    startTick();
    sync();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
  window.addEventListener("load", function () {
    scheduleSync();
  }, { once: true });
})();
