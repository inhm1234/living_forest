/* =========================================================
 * 오늘의숲 · B-1 UI (garden-b1-ui.js)
 *
 * - 풀스크린 정원 + 하늘 위 1줄 HUD + 👁️ 감상 모드 + 하단 3버튼 + 메뉴 바텀 시트
 * - 기존 버튼의 ID·데이터 속성·이벤트 리스너를 그대로 둔 채 자리만 옮겨 씁니다.
 *   (accountButton, openHeartFruits, forestDailyChip, forestSoundToggle,
 *    openGardenDecorate, openForestWorld, openRecords, openRecord,
 *    openLetters, openFriends, openOneOfTenShortcut, openSpecialFriendShortcut,
 *    openMoreMenu, moreMenuPanel …)
 * - 빈 하늘 탭 같은 숨겨진 제스처는 넣지 않습니다. 감상 모드는 오직 👁️ 버튼으로만.
 * ========================================================= */
(function () {
  "use strict";

  var state = { ready: false, appr: false, sheetOpen: false };
  var els = { menuButton: null };

  function byId(id) {
    return document.getElementById(id);
  }

  /* ---------- 좌상단 미니 알약: 예힁 · 69일 / 🍎 69 ---------- */
  function normalizeAccountName() {
    var el = byId("accountName");
    if (!el) return;
    var raw = (el.textContent || "").trim();
    var match = raw.match(/^(.*?)\s*의\s*정원$/);
    if (match && match[1]) el.textContent = match[1];
  }

  function syncDayPill() {
    var dayEl = byId("b1Day");
    var dayCount = byId("dayCount");
    if (!dayEl || !dayCount) return;
    var match = (dayCount.textContent || "").match(/(\d+)\s*일/);
    var text = match ? "· " + match[1] + "일" : "";
    if (dayEl.textContent !== text) dayEl.textContent = text;
  }

  function setupPills() {
    var pills = byId("b1Pills");
    if (!pills) return;
    var account = byId("accountButton");
    if (account) {
      if (!byId("b1Day")) {
        var day = document.createElement("span");
        day.id = "b1Day";
        day.className = "b1-day";
        day.setAttribute("aria-hidden", "true");
        var chevron = account.querySelector(".account-chevron");
        if (chevron && chevron.parentNode === account) account.insertBefore(day, chevron);
        else account.appendChild(day);
      }
      if (account.parentNode !== pills) pills.appendChild(account);
    }
    var fruits = byId("openHeartFruits");
    if (fruits && fruits.parentNode !== pills) pills.appendChild(fruits);
    normalizeAccountName();
    syncDayPill();
  }

  /* ---------- 우상단 글래스 아이콘 1줄 ---------- */
  function ensureApprToggle() {
    if (byId("b1ApprToggle")) return;
    var tools = byId("b1Tools");
    if (!tools) return;
    var button = document.createElement("button");
    button.type = "button";
    button.id = "b1ApprToggle";
    button.className = "b1-tool b1-appr-toggle";
    button.setAttribute("aria-pressed", "false");
    button.setAttribute("aria-label", "감상 모드로 보기");
    button.title = "감상 모드";
    button.innerHTML =
      '<span class="b1-em" aria-hidden="true">👁️</span>' +
      '<span class="b1-appr-label">보기</span>';
    button.addEventListener("click", function (event) {
      event.stopPropagation();
      setAppr(!state.appr);
    });
    tools.appendChild(button);
  }

  function orderTools() {
    var tools = byId("b1Tools");
    if (!tools) return;
    ensureApprToggle();
    var order = [
      "forestDailyChip",
      "forestSoundToggle",
      "openGardenDecorate",
      "openForestWorld",
      "b1ApprToggle",
    ];
    var desired = order.map(byId).filter(Boolean);
    // 이미 같은 순서면 DOM을 건드리지 않습니다. (재배치가 다시 MutationObserver를 깨우는
    // 자기 순환을 막고, 버튼이 mousedown~mouseup 사이에 분리되지 않게 합니다.)
    var current = Array.prototype.slice.call(tools.children);
    var sameOrder = current.length === desired.length && desired.every(function (el, index) {
      return current[index] === el;
    });
    if (!sameOrder) {
      desired.forEach(function (el) {
        el.classList.add("b1-tool");
        tools.appendChild(el);
      });
    }
    desired.forEach(function (el) { el.classList.add("b1-tool"); });
    var mission = byId("forestDailyChip");
    if (mission) {
      mission.classList.add("b1-tool-mission");
      mission.title = "오늘의 숲 미션";
    }
    var sound = byId("forestSoundToggle");
    if (sound) sound.classList.add("b1-tool-sound");
    var deco = byId("openGardenDecorate");
    if (deco) deco.classList.add("b1-tool-deco");
    var world = byId("openForestWorld");
    if (world) world.classList.add("b1-tool-world");
  }

  /* ---------- 안내 칩 줄 ---------- */
  function setupInfoRow() {
    var row = byId("b1InfoRow");
    if (!row) return;
    var status = byId("gardenStatusBar");
    if (status && status.parentNode !== row) row.appendChild(status);
    var goal = byId("gardenGoalChip");
    if (goal && goal.parentNode !== row) row.appendChild(goal);
  }

  /* ---------- A안 확정 선물 진행 칩 줄 (안내 칩 줄 바로 아래) ---------- */
  function setupMilestoneRow() {
    var hud = byId("b1Hud");
    var milestoneRow = byId("gardenMilestoneRow");
    var infoRow = byId("b1InfoRow");
    if (!hud || !milestoneRow || milestoneRow.parentNode === hud) return;
    if (infoRow && infoRow.parentNode === hud) {
      infoRow.insertAdjacentElement("afterend", milestoneRow);
    } else {
      hud.appendChild(milestoneRow);
    }
  }

  /* ---------- 🫘 숲콩 상점·찜 칩 줄 (확정 선물 줄 바로 아래) ---------- */
  function setupBeanRow() {
    var hud = byId("b1Hud");
    var beanRow = byId("gardenBeanRow");
    var milestoneRow = byId("gardenMilestoneRow");
    if (!hud || !beanRow || beanRow.parentNode === hud) return;
    if (milestoneRow && milestoneRow.parentNode === hud) {
      milestoneRow.insertAdjacentElement("afterend", beanRow);
    } else {
      hud.appendChild(beanRow);
    }
  }

  /* ---------- 특별친구 정보 팝오버 자리(헤더 슬롯이 숨어도 뜨도록 HUD로 옮김) ---------- */
  function syncSpecialSlot() {
    var holder = byId("b1SpecialSlot");
    if (!holder) return;
    var slot = document.querySelector(".forest-unicorn-header-slot");
    if (slot && slot.parentNode !== holder) holder.appendChild(slot);
  }

  /* ---------- 하단 3버튼: 기록 · 오늘 마음 남기기/완료 · 메뉴 ---------- */
  function setupActions() {
    var app = byId("gardenApp");
    if (!app || byId("b1Actions")) return;
    var actions = document.createElement("div");
    actions.id = "b1Actions";
    actions.className = "b1-actions";
    actions.setAttribute("role", "group");
    actions.setAttribute("aria-label", "정원 주요 행동");

    var records = byId("openRecords");
    var record = byId("openRecord");
    if (records) actions.appendChild(records);
    if (record) actions.appendChild(record);

    var menuButton = document.createElement("button");
    menuButton.type = "button";
    menuButton.id = "b1MenuButton";
    menuButton.className = "b1-menu-button";
    menuButton.setAttribute("aria-haspopup", "dialog");
    menuButton.setAttribute("aria-controls", "b1MenuSheet");
    menuButton.setAttribute("aria-expanded", "false");
    menuButton.setAttribute("aria-label", "메뉴 열기");
    menuButton.innerHTML =
      '<span class="b1-side-ico" aria-hidden="true">☰</span>' +
      '<span class="b1-side-lbl">메뉴</span>' +
      '<i class="b1-menu-dot" id="b1MenuDot" hidden></i>';
    menuButton.addEventListener("click", function (event) {
      event.stopPropagation();
      if (state.sheetOpen) closeMenuSheet();
      else openMenuSheet();
    });
    actions.appendChild(menuButton);
    els.menuButton = menuButton;

    var ad = byId("gardenAdFitSection");
    if (ad && ad.parentNode === app) app.insertBefore(actions, ad);
    else app.appendChild(actions);
  }

  function syncRecordLabels() {
    var record = byId("openRecord");
    if (record) {
      var label = record.querySelector(".nav-label");
      if (label && label.textContent === "마음 남기기") label.textContent = "오늘 마음 남기기";
    }
    var records = byId("openRecords");
    if (records) {
      var recordsLabel = records.querySelector(".nav-label");
      if (recordsLabel && recordsLabel.textContent !== "기록") recordsLabel.textContent = "기록";
    }
  }

  /* ---------- 메뉴 바텀 시트 안으로 기존 버튼 이동 ---------- */
  function setupMenuSheet() {
    var list = byId("b1MenuList");
    if (!list) return;
    function rowOf(name) {
      return list.querySelector('[data-b1-row="' + name + '"]');
    }
    var letters = byId("openLetters");
    var lettersRow = rowOf("letters");
    if (letters && lettersRow && letters.parentNode !== lettersRow) lettersRow.appendChild(letters);

    var friends = byId("openFriends");
    var friendsRow = rowOf("friends");
    if (friends && friendsRow && friends.parentNode !== friendsRow) friendsRow.appendChild(friends);

    var oot = document.querySelector("#gardenApp .secondary-action-oot-card") ||
      document.querySelector(".secondary-action-oot-card");
    var ootRow = rowOf("oot");
    if (oot && ootRow && oot.parentNode !== ootRow) ootRow.appendChild(oot);

    var special = byId("openSpecialFriendShortcut");
    var specialRow = rowOf("special");
    if (special && specialRow && special.parentNode !== specialRow) specialRow.appendChild(special);
    // 특별친구 버튼은 자체 핸들러에서 stopPropagation을 하므로 시트 닫기를 따로 붙입니다.
    if (special && special.dataset.b1CloseBound !== "1") {
      special.dataset.b1CloseBound = "1";
      special.addEventListener("click", function () {
        window.setTimeout(function () { closeMenuSheet({ restoreFocus: false }); }, 0);
      });
    }

    var more = byId("openMoreMenu");
    var moreRow = rowOf("more");
    if (more && moreRow && more.parentNode !== moreRow) moreRow.appendChild(more);

    var panel = byId("moreMenuPanel");
    var submenu = byId("b1MoreSubmenu");
    if (panel && submenu && panel.parentNode !== submenu) submenu.appendChild(panel);
  }

  /* ---------- 메뉴 시트 열기/닫기 ---------- */
  function openMenuSheet() {
    var sheet = byId("b1MenuSheet");
    var backdrop = byId("b1MenuBackdrop");
    if (!sheet || !backdrop) return;
    if (state.appr) setAppr(false);
    backdrop.classList.remove("hidden");
    sheet.classList.remove("hidden");
    state.sheetOpen = true;
    if (els.menuButton) els.menuButton.setAttribute("aria-expanded", "true");
    var closeButton = byId("b1MenuClose");
    if (closeButton) {
      window.requestAnimationFrame(function () {
        try { closeButton.focus({ preventScroll: true }); } catch (e) { closeButton.focus(); }
      });
    }
  }

  function closeMenuSheet(options) {
    var sheet = byId("b1MenuSheet");
    var backdrop = byId("b1MenuBackdrop");
    if (!sheet || !state.sheetOpen) return;
    sheet.classList.add("hidden");
    backdrop.classList.add("hidden");
    state.sheetOpen = false;
    if (els.menuButton) els.menuButton.setAttribute("aria-expanded", "false");
    var panel = byId("moreMenuPanel");
    var more = byId("openMoreMenu");
    if (panel && !panel.classList.contains("hidden")) {
      panel.classList.add("hidden");
      if (more) {
        more.classList.remove("is-open");
        more.setAttribute("aria-expanded", "false");
      }
    }
    if ((!options || options.restoreFocus !== false) && els.menuButton) {
      try { els.menuButton.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
    }
  }

  function bindMenuSheet() {
    var sheet = byId("b1MenuSheet");
    if (!sheet || sheet.dataset.b1Bound === "1") return;
    sheet.dataset.b1Bound = "1";

    var closeButton = byId("b1MenuClose");
    if (closeButton) closeButton.addEventListener("click", function () { closeMenuSheet(); });
    var backdrop = byId("b1MenuBackdrop");
    if (backdrop) backdrop.addEventListener("click", function () { closeMenuSheet(); });

    sheet.addEventListener("click", function (event) {
      var target = event.target;
      if (!target || !target.closest) return;
      if (target.closest("#ootOpenInvites")) {
        closeMenuSheet({ restoreFocus: false });
        return;
      }
      if (target.closest("#openMoreMenu") || target.closest("#moreMenuPanel")) return;
      if (target.closest(".secondary-action-oot-tools")) return;
      if (target.closest("button, a")) closeMenuSheet({ restoreFocus: false });
    });

    var panel = byId("moreMenuPanel");
    if (panel) {
      panel.addEventListener("click", function (event) {
        if (!event.target.closest || !event.target.closest("button")) return;
        window.setTimeout(function () { closeMenuSheet({ restoreFocus: false }); }, 0);
      });
    }

    document.addEventListener("keydown", function (event) {
      if (event.key !== "Escape") return;
      if (state.sheetOpen) {
        closeMenuSheet();
        return;
      }
      if (state.appr) setAppr(false);
    });
  }

  /* ---------- 원오브텐 대전 초대 알림 점 ---------- */
  function syncOotDot() {
    var link = byId("ootOpenInvites");
    var hasInvites = Boolean(link && !link.hidden && !link.classList.contains("hidden"));
    var dot = byId("b1MenuDot");
    if (dot) dot.hidden = !hasInvites;
    if (els.menuButton) els.menuButton.classList.toggle("has-oot", hasInvites);
    var card = document.querySelector(".b1-menu-row-oot .secondary-action-oot-card");
    if (card) card.classList.toggle("has-oot", hasInvites);
  }

  /* ---------- 👁️ 감상 모드 ---------- */
  function setAppr(on) {
    state.appr = Boolean(on);
    document.body.classList.toggle("garden-b1-appr", state.appr);
    var button = byId("b1ApprToggle");
    if (button) {
      button.setAttribute("aria-pressed", String(state.appr));
      button.setAttribute("aria-label", state.appr ? "감상 모드에서 나가기" : "감상 모드로 보기");
      button.title = state.appr ? "감상 모드에서 나가기" : "감상 모드";
    }
    if (state.appr && state.sheetOpen) closeMenuSheet({ restoreFocus: false });
  }

  /* ---------- 초기화 ---------- */
  function buildHud() {
    var stage = byId("gardenStage");
    if (!stage) return false;
    if (byId("b1Hud")) return true;
    var hud = document.createElement("div");
    hud.id = "b1Hud";
    hud.className = "b1-hud";
    hud.innerHTML =
      '<div class="b1-top">' +
        '<div class="b1-pills" id="b1Pills" aria-label="내 정원 요약"></div>' +
        '<div class="b1-tools" id="b1Tools" role="group" aria-label="빠른 도구"></div>' +
      "</div>" +
      '<div class="b1-info-row" id="b1InfoRow"></div>' +
      '<div class="b1-special-slot" id="b1SpecialSlot"></div>';
    stage.appendChild(hud);
    return true;
  }

  function bindObservers() {
    var nameEl = byId("accountName");
    var dayEl = byId("dayCount");
    var pillObserver = new MutationObserver(function () {
      normalizeAccountName();
      syncDayPill();
    });
    if (nameEl) pillObserver.observe(nameEl, { childList: true, characterData: true, subtree: true });
    if (dayEl) pillObserver.observe(dayEl, { childList: true, characterData: true, subtree: true });

    var record = byId("openRecord");
    var recordLabel = record ? record.querySelector(".nav-label") : null;
    if (recordLabel) {
      var recordObserver = new MutationObserver(function () { syncRecordLabels(); });
      recordObserver.observe(recordLabel, { childList: true, characterData: true, subtree: true });
    }

    var ootLink = byId("ootOpenInvites");
    if (ootLink) {
      var ootObserver = new MutationObserver(function () { syncOotDot(); });
      ootObserver.observe(ootLink, { attributes: true, attributeFilter: ["hidden", "class", "style"] });
    }

    // 늦게 주입되는 미션 칩·사운드 토글·특별친구 슬롯을 놓치지 않도록 감시
    var app = byId("gardenApp");
    var headerActions = document.querySelector("#gardenApp .garden-header .header-actions");
    var pending = false;
    function resync() {
      if (pending) return;
      pending = true;
      window.requestAnimationFrame(function () {
        pending = false;
        orderTools();
        setupInfoRow();
        setupMilestoneRow();
        setupBeanRow();
        setupMenuSheet();
        syncSpecialSlot();
        syncOotDot();
      });
    }
    if (app && "MutationObserver" in window) {
      var appObserver = new MutationObserver(function (mutations) {
        for (var i = 0; i < mutations.length; i += 1) {
          var added = mutations[i].addedNodes;
          for (var j = 0; j < added.length; j += 1) {
            var node = added[j];
            if (node.nodeType !== 1) continue;
            if (
              node.id === "forestDailyChip" ||
              node.id === "gardenMilestoneRow" ||
              node.id === "gardenBeanRow" ||
              node.id === "forestSoundToggle" ||
              node.id === "forestHudTools" ||
              node.classList.contains("forest-daily-row") ||
              node.classList.contains("forest-unicorn-header-slot") ||
              node.querySelector && node.querySelector("#forestDailyChip, #forestSoundToggle, .forest-unicorn-header-slot")
            ) {
              resync();
              return;
            }
          }
        }
      });
      appObserver.observe(app, { childList: true, subtree: true });
    }
    if (headerActions) {
      var headerObserver = new MutationObserver(function () { syncSpecialSlot(); });
      headerObserver.observe(headerActions, { childList: true, subtree: false });
    }
  }

  function init() {
    if (state.ready) return;
    var app = byId("gardenApp");
    var stage = byId("gardenStage");
    if (!app || !stage) return;

    document.body.classList.add("garden-b1");
    buildHud();
    setupPills();
    orderTools();
    setupInfoRow();
    setupMilestoneRow();
    setupBeanRow();
    setupActions();
    setupMenuSheet();
    bindMenuSheet();
    syncRecordLabels();
    syncOotDot();
    syncSpecialSlot();
    bindObservers();

    state.ready = true;

    // 늦게 로드되는 모듈(특별친구·원오브텐 알림·일일 미션)이 붙은 뒤 한 번 더 맞춥니다.
    window.setTimeout(function () {
      orderTools();
      setupPills();
      setupInfoRow();
      setupBeanRow();
      setupMenuSheet();
      syncSpecialSlot();
      syncOotDot();
      syncRecordLabels();
    }, 900);
    window.setTimeout(function () {
      orderTools();
      syncSpecialSlot();
      syncOotDot();
    }, 2500);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
  window.addEventListener("load", function () { init(); }, { once: true });
})();
