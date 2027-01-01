/* =========================================================
 * 오늘의숲 · 매일 즐길 거리 (forest-daily-activities.js)
 *
 * ① 오늘의 정원 미션 3가지 (📋 오늘의 숲 칩 → 체크리스트 시트)
 *    1. 나무 쓰다듬기  2. 동물 친구 편지 답장하기  3. 오늘의 마음 한 줄 남기기
 *    - 3개를 모두 마치면 축하 연출 + 숲의 기념 조각 1개 (로컬 저장 · 추억처럼 모아 두는 조각, 조합 재료 아님)
 * ② 하루 1회 「오늘의 숲 씨앗」 뽑기 — 따뜻한 숲 한마디 + 기분 팁 + 숲의 기념 조각 1개
 * ③ 원오브텐(1/10) 바로가기 — 🎲 원오브텐 한 판
 *
 * - 서버(DB)에는 아무것도 쓰지 않습니다. 모든 기록은 브라우저 localStorage에만 남고,
 *   로그인 사용자의 기존 활동(마음 기록·숲 편지 답장)은 blog-points-link.js가 따로 적립합니다.
 * ========================================================= */
(function () {
  "use strict";

  var STORAGE_PREFIX = "todayforest-daily-activities-v1";
  var FRAGMENT_STORE_PREFIX = "todayforest-animal-letter-v1";
  var MISSION_DEFS = [
    { id: "pet", icon: "🌳", title: "1. 나무 쓰다듬기", hint: "나무를 살며시 눌러 인사해요", actionLabel: "나무로 가기" },
    { id: "letter", icon: "💌", title: "2. 동물 친구 편지 답장하기", hint: "숲친구가 물고 온 오늘의 안부에 답해요", actionLabel: "편지 열기" },
    { id: "record", icon: "✏️", title: "3. 오늘의 마음 한 줄 남기기", hint: "짧아도 괜찮아요. 오늘을 한 줄로 남겨요", actionLabel: "마음 남기기" },
  ];

  var SEED_MESSAGES = [
    { icon: "🌱", line: "작은 시작도 숲에서는 큰 그루가 돼요.", tip: "오늘은 물 한 잔을 천천히 마셔보는 건 어때요?" },
    { icon: "🍃", line: "바람이 잎 끝을 살랑 흔들면, 마음도 한 번 쉬어가요.", tip: "5분만 창문을 열고 숨을 길게 내쉬어 봐요." },
    { icon: "☀️", line: "햇살은 재촉하지 않아도 꼭 필요한 곳을 데워줘요.", tip: "오늘 잘한 일 하나를 종이에 적어 보세요." },
    { icon: "🌧️", line: "비 오는 날의 흙은 더 깊이 숨을 쉬고 있어요.", tip: "따뜻한 차 한 모금으로 손끝부터 녹여 보세요." },
    { icon: "🌙", line: "달빛은 조용한 사람의 하루를 오래 기억해요.", tip: "잠들기 전 오늘의 기분을 한 단어로 남겨 봐요." },
    { icon: "🍂", line: "떨어지는 잎은 끝이 아니라 다음 계절의 시작이에요.", tip: "미뤄 둔 작은 일 하나만 오늘 끝내 보세요." },
    { icon: "🌷", line: "꽃은 자기 속도로 피어도 충분히 예뻐요.", tip: "좋아하는 노래 한 곡을 끝까지 들어 보세요." },
    { icon: "🍀", line: "행운은 작은 것에 먼저 눈을 주는 마음에 찾아와요.", tip: "오늘 길가에서 눈에 담은 것 하나를 떠올려 보세요." },
    { icon: "🌳", line: "서툰 하루도 갈고닦으면 나이테가 됩니다.", tip: "어깨를 한 번 올렸다 힘을 빼고 스트레칭해요." },
    { icon: "✨", line: "반짝임은 멀리 있지 않아요. 지금 곁에 있어요.", tip: "지금 마음에 드는 작은 것 하나를 꼭 안아 보세요." },
    { icon: "🕊️", line: "천천히 걷는 길도 목적지를 향하고 있어요.", tip: "오늘은 한 번에 한 가지 일에만 집중해 봐요." },
    { icon: "🌿", line: "숲은 서두르지 않아도 계절을 놓치지 않아요.", tip: "점심 뒤 10분, 가볍게 걸어 보는 건 어때요?" },
    { icon: "💚", line: "오늘의 당신을 이미 충분히 잘 살고 있어요.", tip: "스스로에게 수고했다고 한 번 말해 주세요." },
    { icon: "🌾", line: "조용한 날에 마음의 뿌리가 더 깊어져요.", tip: "좋아하는 향이나 차로 공간을 포근하게 바꿔 봐요." },
  ];

  var state = {
    scopeKey: "",
    store: null,
    sheetOpen: false,
    initialized: false,
    scopeTimer: 0,
    pollTimer: 0,
    confettiTimer: 0,
    lastCelebratedDate: "",
  };

  function safeGet(key) {
    try { return window.localStorage.getItem(key) || ""; } catch (e) { return ""; }
  }
  function safeSet(key, value) {
    try { window.localStorage.setItem(key, value); } catch (e) { /* 저장소가 막혀도 화면은 동작합니다. */ }
  }
  function kstDateKey(value) {
    var date = value ? new Date(value) : new Date();
    try {
      return new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit",
      }).format(date);
    } catch (e) {
      return date.toISOString().slice(0, 10);
    }
  }
  function hashString(value) {
    var hash = 0;
    var text = String(value || "");
    for (var i = 0; i < text.length; i += 1) {
      hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
    }
    return hash;
  }
  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, function (ch) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch];
    });
  }
  function toast(message, duration) {
    try {
      if (typeof window.__todayForestShowToast === "function") {
        window.__todayForestShowToast(message, duration || 4200);
        return;
      }
    } catch (e) { /* 앱 토스트를 못 쓰면 아래 콘솔에만 남깁니다. */ }
  }

  function snapshot() {
    try {
      if (typeof window.__todayForestGetGardenSnapshot === "function") {
        return window.__todayForestGetGardenSnapshot() || null;
      }
    } catch (e) { /* 앱 상태를 읽지 못하면 다음 확인에서 다시 시도합니다. */ }
    return null;
  }

  function scopeKeyFromSnapshot(snap) {
    if (!snap) return "";
    if (snap.guest) return "guest";
    if (snap.userId) return "u-" + snap.userId;
    return "";
  }

  /* ---------- 저장소 ---------- */
  function storageKeyFor(scopeKey) {
    return STORAGE_PREFIX + ":" + scopeKey;
  }
  function fragmentKeyFor(scopeKey) {
    return FRAGMENT_STORE_PREFIX + ":" + scopeKey;
  }

  function defaultStore(today) {
    return {
      version: 1,
      dateKey: today,
      missions: { pet: false, letter: false, record: false },
      seed: { dateKey: "", index: 0, openedAt: "" },
      reward: { dateKey: "" },
    };
  }

  function loadStore(scopeKey) {
    var today = kstDateKey();
    var raw = safeGet(storageKeyFor(scopeKey));
    var parsed = null;
    try { parsed = raw ? JSON.parse(raw) : null; } catch (e) { parsed = null; }
    var store = defaultStore(today);
    if (parsed && typeof parsed === "object") {
      store.missions = {
        pet: Boolean(parsed.missions && parsed.missions.pet),
        letter: Boolean(parsed.missions && parsed.missions.letter),
        record: Boolean(parsed.missions && parsed.missions.record),
      };
      store.seed = {
        dateKey: String((parsed.seed && parsed.seed.dateKey) || ""),
        index: Math.max(0, Number(parsed.seed && parsed.seed.index) || 0),
        openedAt: String((parsed.seed && parsed.seed.openedAt) || ""),
      };
      store.reward = { dateKey: String((parsed.reward && parsed.reward.dateKey) || "") };
      // 날짜가 바뀌면 오늘의 미션·씨앗은 새로 시작합니다.
      if (parsed.dateKey !== today) {
        store.dateKey = today;
        store.missions = { pet: false, letter: false, record: false };
        if (store.seed.dateKey !== today) store.seed = { dateKey: "", index: 0, openedAt: "" };
      }
    }
    return store;
  }

  function saveStore() {
    if (!state.scopeKey || !state.store) return;
    try {
      window.localStorage.setItem(storageKeyFor(state.scopeKey), JSON.stringify(state.store));
    } catch (e) { /* 저장이 막혀도 이번 화면의 진행은 이어집니다. */ }
  }

  // 숲친구 편지(forest-letter-friend.js)가 쓰는 '숲의 기념 조각' 지갑과 같은 곳에 +1 합니다.
  // (특별장식 조합 재료는 보관함의 일반 장식이고, 이 조각은 추억처럼 모아 두는 기록용 조각입니다.)
  function addFragment(amount) {
    if (!state.scopeKey) return 0;
    var key = fragmentKeyFor(state.scopeKey);
    var store = { version: 1, letters: [], rewards: [], fragments: 0 };
    try {
      var parsed = JSON.parse(safeGet(key) || "null");
      if (parsed && typeof parsed === "object") {
        store.letters = Array.isArray(parsed.letters) ? parsed.letters : [];
        store.rewards = Array.isArray(parsed.rewards) ? parsed.rewards : [];
        store.fragments = Math.max(0, Number(parsed.fragments) || 0);
      }
    } catch (e) { /* 새 지갑으로 시작합니다. */ }
    store.fragments += Math.max(0, Number(amount) || 0);
    safeSet(key, JSON.stringify(store));
    return store.fragments;
  }
  function getFragments() {
    if (!state.scopeKey) return 0;
    try {
      var parsed = JSON.parse(safeGet(fragmentKeyFor(state.scopeKey)) || "null");
      return parsed ? Math.max(0, Number(parsed.fragments) || 0) : 0;
    } catch (e) {
      return 0;
    }
  }

  /* ---------- DOM 만들기 ---------- */
  function injectChip() {
    if (document.getElementById("forestDailyChip")) return;
    var garden = document.getElementById("gardenApp");
    if (!garden) return;
    var row = document.createElement("div");
    row.className = "forest-daily-row";
    row.id = "forestDailyRow";
    var chip = document.createElement("button");
    chip.type = "button";
    chip.className = "forest-daily-chip";
    chip.id = "forestDailyChip";
    chip.setAttribute("aria-haspopup", "dialog");
    chip.setAttribute("aria-controls", "forestDailySheet");
    chip.setAttribute("aria-label", "오늘의 숲 미션과 씨앗 열기");
    chip.innerHTML =
      '<span aria-hidden="true">📋</span>' +
      '<span class="forest-daily-chip-label">오늘의 숲</span>' +
      '<span class="forest-daily-chip-count" id="forestDailyChipCount">0/3</span>';
    chip.addEventListener("click", function () { openSheet(); });
    row.appendChild(chip);
    var goalRow = document.getElementById("gardenGoalRow");
    if (goalRow && goalRow.parentNode) goalRow.parentNode.insertBefore(row, goalRow.nextSibling);
    else {
      var stage = document.getElementById("gardenStage");
      if (stage && stage.parentNode) stage.parentNode.insertBefore(row, stage);
      else garden.appendChild(row);
    }
  }

  function injectSheet() {
    if (document.getElementById("forestDailySheet")) return;
    var scrim = document.createElement("div");
    scrim.className = "forest-act-scrim hidden";
    scrim.id = "forestDailyScrim";
    scrim.setAttribute("aria-hidden", "true");
    scrim.addEventListener("click", closeSheet);
    document.body.appendChild(scrim);

    var sheet = document.createElement("section");
    sheet.className = "forest-act-sheet hidden";
    sheet.id = "forestDailySheet";
    sheet.setAttribute("role", "dialog");
    sheet.setAttribute("aria-modal", "true");
    sheet.setAttribute("aria-labelledby", "forestDailySheetTitle");
    sheet.innerHTML =
      '<div class="sheet-handle"></div>' +
      '<div class="forest-act-head">' +
        '<div>' +
          '<p class="forest-act-kicker">TODAY\'S LITTLE THINGS</p>' +
          '<h2 id="forestDailySheetTitle">📋 오늘의 숲</h2>' +
        '</div>' +
        '<button type="button" class="forest-act-close" id="forestDailyClose" aria-label="오늘의 숲 닫기">×</button>' +
      '</div>' +
      '<p class="forest-act-progress-line">' +
        '<span id="forestDailyProgressText">오늘 3가지 중 0가지 완료</span>' +
        '<span class="forest-act-progress-bar" aria-hidden="true"><i id="forestDailyProgressBar"></i></span>' +
      '</p>' +
      '<div class="forest-act-missions" id="forestDailyMissions"></div>' +
      '<div class="forest-act-reward hidden" id="forestDailyReward">' +
        '<p class="forest-act-reward-title"><span aria-hidden="true">🎉</span>오늘의 숲을 모두 돌봤어요!</p>' +
        '<p id="forestDailyRewardText">숲의 기념 조각 +1을 받았어요. 기념 조각은 모아 두는 추억 조각이고, 조합 재료는 보관함의 일반 장식을 써요. 로그인했다면 오늘의 기록·편지 활동으로 작업실 포인트도 함께 쌓여요.</p>' +
        '<div class="forest-act-reward-actions">' +
          '<button type="button" class="forest-act-mini-button" id="forestDailyRewardPoints">🌿 작업실 포인트 보기</button>' +
          '<button type="button" class="forest-act-mini-button" id="forestDailyRewardAlbum">📖 회고 카드 보기</button>' +
        '</div>' +
      '</div>' +
      '<div class="forest-act-section-head">' +
        '<h3>🌰 오늘의 숲 씨앗</h3>' +
        '<small>하루에 한 번, 작은 한마디를 꺼내요</small>' +
      '</div>' +
      '<div class="forest-act-seed-card">' +
        '<button type="button" class="forest-act-seed-button" id="forestSeedButton">' +
          '<span class="forest-act-seed-art" aria-hidden="true">🌰</span>' +
          '<span class="forest-act-seed-copy"><b>오늘의 씨앗 뽑기</b><small>따뜻한 숲 한마디 + 기분 팁 + 숲의 기념 조각 1개</small></span>' +
        '</button>' +
        '<div class="forest-act-seed-result hidden" id="forestSeedResult" role="status" aria-live="polite"></div>' +
      '</div>' +
      '<p class="forest-act-seed-retry-note" id="forestSeedNote">씨앗은 하루에 한 번 열 수 있어요.</p>' +
      '<div class="forest-act-links">' +
        '<button type="button" class="forest-act-link" id="forestAlbumOpenFromDaily">' +
          '<span aria-hidden="true">📖</span><b>내 숲 회고 카드</b><small>지금까지의 숲을 한 장에 담아요</small>' +
        '</button>' +
        '<a class="forest-act-link" id="forestOneOfTenLink" href="one-of-ten.html">' +
          '<span aria-hidden="true">🎲</span><b>원오브텐 한 판</b><small>숲친구와 가볍게 한 판 어때요</small>' +
        '</a>' +
      '</div>';
    document.body.appendChild(sheet);

    sheet.querySelector("#forestDailyClose").addEventListener("click", closeSheet);
    sheet.querySelector("#forestDailyMissions").addEventListener("click", handleMissionClick);
    sheet.querySelector("#forestSeedButton").addEventListener("click", drawSeed);
    sheet.querySelector("#forestAlbumOpenFromDaily").addEventListener("click", function () {
      closeSheet();
      if (window.TodayForestAlbumCard && typeof window.TodayForestAlbumCard.open === "function") {
        window.setTimeout(function () { window.TodayForestAlbumCard.open(); }, 60);
      }
    });
    sheet.querySelector("#forestDailyRewardPoints").addEventListener("click", function () {
      if (window.TodayForestBlogPoints && typeof window.TodayForestBlogPoints.openSheet === "function") {
        closeSheet();
        window.setTimeout(function () { window.TodayForestBlogPoints.openSheet(); }, 60);
      } else {
        toast("작업실 포인트 연동은 설정에서 확인할 수 있어요.");
      }
    });
    sheet.querySelector("#forestDailyRewardAlbum").addEventListener("click", function () {
      closeSheet();
      if (window.TodayForestAlbumCard && typeof window.TodayForestAlbumCard.open === "function") {
        window.setTimeout(function () { window.TodayForestAlbumCard.open(); }, 60);
      }
    });

    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && state.sheetOpen) closeSheet();
    });
  }

  /* ---------- 미션 로직 ---------- */
  function countDone() {
    if (!state.store) return 0;
    return MISSION_DEFS.reduce(function (total, def) {
      return total + (state.store.missions[def.id] ? 1 : 0);
    }, 0);
  }

  function syncFromSnapshot() {
    if (!state.store) return;
    var snap = snapshot();
    if (!snap) return;
    if (snap.todayRecorded && !state.store.missions.record) {
      completeMission("record", { silent: true });
    }
    if (!state.store.missions.letter) {
      try {
        var letterState = window.TodayForestAnimalLetters && window.TodayForestAnimalLetters.debugState
          ? window.TodayForestAnimalLetters.debugState()
          : null;
        var today = kstDateKey();
        var repliedToday = letterState && Array.isArray(letterState.letters) && letterState.letters.some(function (letter) {
          return letter && letter.repliedAt && kstDateKey(letter.repliedAt) === today;
        });
        if (repliedToday) completeMission("letter", { silent: true });
      } catch (e) { /* 편지 모듈을 아직 읽지 못했으면 다음 확인에서 다시 봅니다. */ }
    }
  }

  function completeMission(id, options) {
    var opts = options || {};
    if (!state.store || !state.store.missions || !(id in state.store.missions)) return;
    if (state.store.missions[id]) return;
    state.store.missions[id] = true;
    saveStore();
    render();
    if (!opts.silent) {
      var def = MISSION_DEFS.filter(function (item) { return item.id === id; })[0];
      if (def) toast("✅ 오늘의 숲 미션 완료 · " + def.title.replace(/^\d+\.\s*/, ""), 2800);
    }
    checkAllComplete();
  }

  function checkAllComplete() {
    if (!state.store) return;
    var today = kstDateKey();
    if (countDone() < MISSION_DEFS.length) return;
    if (state.store.reward.dateKey === today) return;
    state.store.reward.dateKey = today;
    saveStore();
    var total = addFragment(1);
    state.lastCelebratedDate = today;
    render();
    celebrate(total);
  }

  function celebrate(totalFragments) {
    spawnConfetti();
    toast("🎉 오늘의 숲 미션 모두 완료! 숲의 기념 조각 +1 (지금 " + totalFragments + "개)", 4600);
    if (state.sheetOpen) {
      var reward = document.getElementById("forestDailyReward");
      if (reward) {
        reward.classList.remove("is-pop");
        void reward.offsetWidth;
        reward.classList.add("is-pop");
      }
    }
    try {
      window.dispatchEvent(new CustomEvent("todayforest:daily-missions-complete", {
        detail: { dateKey: kstDateKey(), fragments: totalFragments },
      }));
    } catch (e) { /* 이벤트가 실패해도 보상은 이미 저장됐습니다. */ }
  }

  function spawnConfetti() {
    var existing = document.getElementById("forestDailyConfetti");
    if (existing) existing.remove();
    var layer = document.createElement("div");
    layer.className = "forest-act-confetti";
    layer.id = "forestDailyConfetti";
    layer.setAttribute("aria-hidden", "true");
    var icons = ["🎉", "✨", "🌿", "💚", "🍃", "⭐"];
    var reduceMotion = false;
    try { reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) {}
    var count = reduceMotion ? 8 : 18;
    for (var i = 0; i < count; i += 1) {
      var span = document.createElement("span");
      span.textContent = icons[i % icons.length];
      span.style.left = Math.round(Math.random() * 96) + "%";
      span.style.setProperty("--fc-size", Math.round(16 + Math.random() * 14) + "px");
      span.style.setProperty("--fc-dur", (1.5 + Math.random() * 0.9).toFixed(2) + "s");
      span.style.setProperty("--fc-delay", (Math.random() * 0.5).toFixed(2) + "s");
      span.style.setProperty("--fc-rot", Math.round(90 + Math.random() * 260) + "deg");
      layer.appendChild(span);
    }
    document.body.appendChild(layer);
    window.clearTimeout(state.confettiTimer);
    state.confettiTimer = window.setTimeout(function () {
      if (layer.parentNode) layer.parentNode.removeChild(layer);
    }, 3200);
  }

  /* ---------- 씨앗 뽑기 ---------- */
  function seedOpenedToday() {
    return Boolean(state.store && state.store.seed && state.store.seed.dateKey === kstDateKey() && state.store.seed.openedAt);
  }

  function drawSeed() {
    if (!state.store || seedOpenedToday()) return;
    var today = kstDateKey();
    var index = hashString(state.scopeKey + ":" + today + ":seed") % SEED_MESSAGES.length;
    state.store.seed = { dateKey: today, index: index, openedAt: new Date().toISOString() };
    saveStore();
    var total = addFragment(1);
    render();
    if (window.TodayForestAmbience && typeof window.TodayForestAmbience.playSparkle === "function") {
      window.TodayForestAmbience.playSparkle();
    }
    toast("🌰 오늘의 씨앗을 열었어요 · 숲의 기념 조각 +1", 3200);
    try {
      window.dispatchEvent(new CustomEvent("todayforest:daily-seed-opened", {
        detail: { dateKey: today, index: index, fragments: total },
      }));
    } catch (e) { /* 이벤트가 실패해도 결과는 저장됐습니다. */ }
  }

  /* ---------- 렌더 ---------- */
  function render() {
    var today = kstDateKey();
    var done = countDone();
    var chip = document.getElementById("forestDailyChip");
    if (chip) {
      var count = document.getElementById("forestDailyChipCount");
      if (count) count.textContent = done + "/3";
      chip.classList.toggle("is-complete", done >= 3);
      chip.dataset.dailyCount = String(done);
      chip.setAttribute("aria-label", "오늘의 숲 미션 " + done + "개 완료, 씨앗과 회고 카드 열기");
    }

    var missionsEl = document.getElementById("forestDailyMissions");
    if (missionsEl) {
      var html = MISSION_DEFS.map(function (def) {
        var isDone = Boolean(state.store && state.store.missions[def.id]);
        return (
          '<button type="button" class="forest-act-mission' + (isDone ? " is-done" : "") + '" data-mission="' + def.id + '"' +
            ' aria-label="' + escapeHtml(def.title + (isDone ? " 완료" : " 하러 가기")) + '">' +
            '<span class="forest-act-mission-icon" aria-hidden="true">' + (isDone ? "✓" : def.icon) + '</span>' +
            '<span class="forest-act-mission-copy"><b>' + escapeHtml(def.title) + '</b><small>' + escapeHtml(def.hint) + '</small></span>' +
            '<span class="forest-act-mission-state">' + (isDone ? "완료 ✓" : escapeHtml(def.actionLabel)) + '</span>' +
          '</button>'
        );
      }).join("");
      if (missionsEl.dataset.signature !== html) {
        missionsEl.innerHTML = html;
        missionsEl.dataset.signature = html;
      }
    }

    var progressText = document.getElementById("forestDailyProgressText");
    if (progressText) progressText.textContent = "오늘 3가지 중 " + done + "가지 완료";
    var progressBar = document.getElementById("forestDailyProgressBar");
    if (progressBar) progressBar.style.width = Math.round((done / 3) * 100) + "%";

    var reward = document.getElementById("forestDailyReward");
    if (reward) {
      var rewarded = Boolean(state.store && state.store.reward.dateKey === today);
      reward.classList.toggle("hidden", done < 3);
      var rewardText = document.getElementById("forestDailyRewardText");
      if (rewardText) {
        rewardText.textContent = rewarded
          ? "오늘의 보상으로 숲의 기념 조각 +1을 받았어요. (지금 " + getFragments() + "개) 기념 조각은 추억처럼 모아 두는 조각이고, 조합 재료는 보관함의 일반 장식이에요. 로그인했다면 오늘의 기록·편지 활동으로 작업실 포인트도 함께 쌓여요."
          : "숲의 기념 조각 +1을 받았어요. 조합 재료는 보관함의 일반 장식을 써요. 로그인했다면 오늘의 기록·편지 활동으로 작업실 포인트도 함께 쌓여요.";
      }
    }

    var seedButton = document.getElementById("forestSeedButton");
    var seedResult = document.getElementById("forestSeedResult");
    var seedNote = document.getElementById("forestSeedNote");
    var opened = seedOpenedToday();
    if (seedButton) {
      seedButton.disabled = opened;
      seedButton.setAttribute("aria-disabled", String(opened));
    }
    if (opened && seedResult) {
      var message = SEED_MESSAGES[(state.store.seed.index || 0) % SEED_MESSAGES.length];
      seedResult.innerHTML =
        '<span class="forest-act-seed-icon" aria-hidden="true">' + message.icon + '</span>' +
        '<p class="forest-act-seed-line">' + escapeHtml(message.line) + '</p>' +
        '<p class="forest-act-seed-tip">' + escapeHtml(message.tip) + '</p>' +
        '<span class="forest-act-seed-reward">🌿 숲의 기념 조각 +1 · 지금 ' + getFragments() + '개</span>';
      seedResult.classList.remove("hidden");
      if (seedNote) seedNote.textContent = "오늘의 씨앗을 열었어요. 내일 새로운 씨앗이 기다리고 있어요.";
    } else if (seedResult) {
      seedResult.classList.add("hidden");
      seedResult.innerHTML = "";
      if (seedNote) seedNote.textContent = "씨앗은 하루에 한 번 열 수 있어요.";
    }
  }

  /* ---------- 시트 열기/닫기 ---------- */
  function openSheet() {
    var scrim = document.getElementById("forestDailyScrim");
    var sheet = document.getElementById("forestDailySheet");
    if (!sheet) return;
    syncFromSnapshot();
    render();
    if (scrim) scrim.classList.remove("hidden");
    sheet.classList.remove("hidden");
    state.sheetOpen = true;
    window.setTimeout(function () {
      sheet.querySelector("#forestDailyClose")?.focus();
    }, 50);
  }

  function closeSheet() {
    var scrim = document.getElementById("forestDailyScrim");
    var sheet = document.getElementById("forestDailySheet");
    if (scrim) scrim.classList.add("hidden");
    if (sheet) sheet.classList.add("hidden");
    state.sheetOpen = false;
  }

  function handleMissionClick(event) {
    var button = event.target.closest ? event.target.closest(".forest-act-mission") : null;
    if (!button) return;
    var id = button.dataset.mission;
    if (!id || !state.store) return;
    if (state.store.missions[id]) return;
    if (id === "pet") {
      closeSheet();
      window.setTimeout(function () {
        if (window.TodayForestAmbience && typeof window.TodayForestAmbience.showPetHint === "function") {
          window.TodayForestAmbience.showPetHint();
        }
        document.getElementById("gardenStage")?.scrollIntoView({ behavior: "smooth", block: "center" });
      }, 120);
      return;
    }
    if (id === "letter") {
      closeSheet();
      window.setTimeout(function () {
        var carrier = document.getElementById("animalLetterCarrier");
        if (carrier && carrier.offsetParent !== null) carrier.click();
        else document.getElementById("openLetters")?.click();
      }, 120);
      return;
    }
    if (id === "record") {
      closeSheet();
      window.setTimeout(function () {
        document.getElementById("openRecord")?.click();
      }, 120);
    }
  }

  /* ---------- 범위(계정) 연결 ---------- */
  function refreshScope() {
    var snap = snapshot();
    var nextKey = scopeKeyFromSnapshot(snap);
    if (!nextKey) return false;
    if (nextKey !== state.scopeKey) {
      state.scopeKey = nextKey;
      state.store = loadStore(nextKey);
      saveStore();
    }
    if (state.store && state.store.dateKey !== kstDateKey()) {
      state.store = loadStore(nextKey);
      saveStore();
    }
    syncFromSnapshot();
    render();
    return true;
  }

  function init() {
    if (state.initialized) return;
    state.initialized = true;
    injectChip();
    injectSheet();
    refreshScope();
    render();

    window.addEventListener("todayforest:tree-petted", function () {
      if (refreshScope()) completeMission("pet");
    });
    window.addEventListener("todayforest:animal-letter-reward", function () {
      if (refreshScope()) completeMission("letter");
    });
    window.addEventListener("todayforest:garden-record-saved", function () {
      refreshScope();
      completeMission("record");
    });
    window.addEventListener("todayforest:garden-session-ready", function () {
      injectChip();
      refreshScope();
      render();
    });
    window.addEventListener("pageshow", function () {
      refreshScope();
    });

    // 계정 상태가 늦게 준비되거나, 맛보기 기록처럼 이벤트 없이 상태만 바뀌는 경우를 확인합니다.
    state.pollTimer = window.setInterval(function () {
      if (document.hidden) return;
      injectChip();
      refreshScope();
    }, 1500);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }

  window.TodayForestDailyActivities = {
    open: openSheet,
    close: closeSheet,
    getState: function () { return state.store ? JSON.parse(JSON.stringify(state.store)) : null; },
    debugState: function () {
      return {
        scopeKey: state.scopeKey,
        today: kstDateKey(),
        store: state.store ? JSON.parse(JSON.stringify(state.store)) : null,
        fragments: getFragments(),
        done: countDone(),
      };
    },
  };
})();
