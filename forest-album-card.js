/* =========================================================
 * 오늘의숲 · 내 숲 회고 앨범 카드 (forest-album-card.js)
 *
 * - 정원 메뉴(설정) · 마음 기록 · 오늘의 숲 시트에서 「📖 내 숲 회고 카드」를 열면
 *   지금까지 키운 나무 단계 · 총 기록 일수 · 가장 많았던 기분 Top 3 · 모은 장식 수를
 *   한 장의 감성 카드(Canvas)로 담아 줍니다.
 * - 이미지(PNG) 저장과 텍스트 복사로 공유할 수 있고,
 *   30일을 완주한 계정에는 「30일의 숲 · 시즌 기록 배지」가 함께 그려집니다.
 * - DB 쓰기 없음: 앱이 읽어 둔 정원 스냅샷(__todayForestGetGardenSnapshot)만 사용합니다.
 * ========================================================= */
(function () {
  "use strict";

  var CANVAS_W = 720;
  var CANVAS_H = 1100;

  var state = {
    open: false,
    summary: null,
  };

  var els = {
    scrim: null,
    sheet: null,
    canvas: null,
    text: null,
    status: null,
  };

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, function (ch) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch];
    });
  }

  function snapshot() {
    try {
      if (typeof window.__todayForestGetGardenSnapshot === "function") {
        return window.__todayForestGetGardenSnapshot() || null;
      }
    } catch (e) { /* 스냅샷을 읽지 못하면 빈 카드로 그립니다. */ }
    return null;
  }

  function kstNowParts() {
    try {
      var parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit",
      }).formatToParts(new Date());
      var map = {};
      parts.forEach(function (part) { map[part.type] = part.value; });
      return { year: map.year, month: map.month, day: map.day };
    } catch (e) {
      var iso = new Date().toISOString().slice(0, 10).split("-");
      return { year: iso[0], month: iso[1], day: iso[2] };
    }
  }
  function dateLabel() {
    var parts = kstNowParts();
    return parts.year + "." + parts.month + "." + parts.day;
  }
  function dateCompact() {
    var parts = kstNowParts();
    return parts.year + parts.month + parts.day;
  }

  function buildSummary() {
    var snap = snapshot() || {};
    var growth = Math.max(0, Number(snap.growth) || 0);
    var recordDays = snap.recordDays != null ? Math.max(0, Number(snap.recordDays) || 0) : Math.max(0, Number(snap.recordsCount) || 0);
    var streak = Math.max(0, Number(snap.streak) || 0);
    var decorationsCount = Math.max(0, Number(snap.decorationsCount) || 0);
    var topMoods = Array.isArray(snap.topMoods) ? snap.topMoods.filter(function (mood) { return mood && mood.label; }).slice(0, 3) : [];
    var stageLabel = String(snap.stageLabel || snap.stageShortLabel || (growth === 0 ? "마음을 기다리는 새싹" : "자라고 있는 나무"));
    var treeName = String(snap.treeName || snap.profileName || (snap.guest ? "맛보기 나무" : "나의 정원"));
    var thirtyDayComplete = snap.thirtyDayComplete != null ? Boolean(snap.thirtyDayComplete) : recordDays >= 30;
    return {
      guest: Boolean(snap.guest),
      treeName: treeName,
      stageLabel: stageLabel,
      growth: growth,
      recordDays: recordDays,
      streak: streak,
      decorationsCount: decorationsCount,
      topMoods: topMoods,
      thirtyDayComplete: thirtyDayComplete,
      dateLabel: dateLabel(),
    };
  }

  function buildText(summary) {
    var s = summary || buildSummary();
    var moods = s.topMoods.length
      ? s.topMoods.map(function (mood) { return (mood.icon || "🌿") + " " + mood.label + " " + mood.count + "번"; }).join(" · ")
      : "아직 남긴 마음이 없어요";
    var lines = [
      "🌳 내 숲 회고 카드 · " + s.dateLabel,
      s.treeName + "의 정원",
      "지금 나의 나무: " + s.stageLabel + " (마음 " + s.growth + "일째)",
      "총 기록 일수: " + s.recordDays + "일",
      "연속 기록: " + s.streak + "일",
      "모은 장식: " + s.decorationsCount + "개",
      "가장 많았던 기분 Top 3: " + moods,
      s.thirtyDayComplete ? "🏅 30일의 숲 · 시즌 기록 배지 완주" : "30일을 채우면 시즌 기록 배지가 함께해요",
      "당신의 오늘을 숲이 기억해요 · https://todayforest.pages.dev",
    ];
    return lines.join("\n");
  }

  /* ---------- Canvas 그리기 ---------- */
  function roundRect(ctx, x, y, w, h, r) {
    var radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  function drawTreeEmblem(ctx, cx, cy) {
    var grad = ctx.createRadialGradient(cx - 30, cy - 40, 20, cx, cy, 150);
    grad.addColorStop(0, "#ffffff");
    grad.addColorStop(0.55, "#eef9f0");
    grad.addColorStop(1, "#d8efe0");
    ctx.save();
    ctx.shadowColor = "rgba(90, 128, 104, 0.22)";
    ctx.shadowBlur = 36;
    ctx.shadowOffsetY = 12;
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, 138, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.9)";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(cx, cy, 138, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "132px \"Apple Color Emoji\", \"Noto Color Emoji\", \"Segoe UI Emoji\", sans-serif";
    ctx.fillText("🌳", cx, cy + 4);
    ctx.font = "44px \"Apple Color Emoji\", \"Noto Color Emoji\", \"Segoe UI Emoji\", sans-serif";
    ctx.fillText("✨", cx + 96, cy - 84);
    ctx.fillText("🌿", cx - 102, cy + 64);
    ctx.restore();
  }

  function drawStatBox(ctx, x, y, w, h, icon, label, value) {
    ctx.save();
    roundRect(ctx, x, y, w, h, 26);
    ctx.fillStyle = "rgba(255, 255, 255, 0.82)";
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.95)";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "26px \"Apple Color Emoji\", \"Noto Color Emoji\", \"Segoe UI Emoji\", sans-serif";
    ctx.fillText(icon, x + w / 2, y + 26);
    ctx.fillStyle = "#3c5851";
    ctx.font = "900 34px Pretendard, \"Apple SD Gothic Neo\", \"Noto Sans KR\", sans-serif";
    ctx.fillText(value, x + w / 2, y + 62);
    ctx.fillStyle = "#84988d";
    ctx.font = "800 16px Pretendard, \"Apple SD Gothic Neo\", \"Noto Sans KR\", sans-serif";
    ctx.fillText(label, x + w / 2, y + 90);
    ctx.restore();
  }

  function drawCard(summary) {
    var canvas = els.canvas;
    if (!canvas) return;
    canvas.width = CANVAS_W;
    canvas.height = CANVAS_H;
    var ctx = canvas.getContext("2d");
    if (!ctx) return;
    var s = summary || buildSummary();
    var fontBase = "Pretendard, \"Apple SD Gothic Neo\", \"Noto Sans KR\", sans-serif";
    var emojiFont = "\"Apple Color Emoji\", \"Noto Color Emoji\", \"Segoe UI Emoji\", sans-serif";

    // 배경
    var bg = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
    bg.addColorStop(0, "#fff9ee");
    bg.addColorStop(0.52, "#f1faf3");
    bg.addColorStop(1, "#e7f1fb");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    // 부드러운 빛망울
    var glows = [
      { x: 90, y: 130, r: 190, color: "rgba(188, 232, 204, 0.38)" },
      { x: 650, y: 240, r: 160, color: "rgba(255, 223, 194, 0.42)" },
      { x: 610, y: 870, r: 220, color: "rgba(214, 214, 255, 0.32)" },
      { x: 70, y: 760, r: 150, color: "rgba(255, 244, 205, 0.4)" },
    ];
    glows.forEach(function (glow) {
      ctx.fillStyle = glow.color;
      ctx.beginPath();
      ctx.arc(glow.x, glow.y, glow.r, 0, Math.PI * 2);
      ctx.fill();
    });

    // 유리 프레임
    ctx.save();
    roundRect(ctx, 24, 24, CANVAS_W - 48, CANVAS_H - 48, 46);
    ctx.fillStyle = "rgba(255, 255, 255, 0.28)";
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.92)";
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.restore();

    // 헤더
    ctx.textBaseline = "alphabetic";
    ctx.textAlign = "left";
    ctx.fillStyle = "#8b9c8f";
    ctx.font = "900 18px " + fontBase;
    ctx.fillText("TODAYFOREST · 내 숲 회고 카드", 56, 84);
    ctx.textAlign = "right";
    ctx.fillStyle = "#93a297";
    ctx.font = "800 18px " + fontBase;
    ctx.fillText(s.dateLabel, CANVAS_W - 56, 84);

    // 나무 이름
    ctx.textAlign = "left";
    ctx.fillStyle = "#35504a";
    ctx.font = "900 44px " + fontBase;
    ctx.fillText(s.treeName + "의 정원", 56, 156);
    ctx.fillStyle = "#7c9185";
    ctx.font = "800 20px " + fontBase;
    var treeLine = "지금 나의 나무 · " + s.stageLabel;
    ctx.fillText(treeLine, 56, 196);

    // 나무 문장
    drawTreeEmblem(ctx, CANVAS_W / 2, 380);

    // 단계 이름표
    ctx.save();
    ctx.font = "900 22px " + fontBase;
    var pillText = "지금 나의 나무 · " + s.stageLabel;
    var pillW = Math.min(CANVAS_W - 100, ctx.measureText(pillText).width + 54);
    var pillX = (CANVAS_W - pillW) / 2;
    var pillY = 540;
    ctx.shadowColor = "rgba(90, 128, 104, 0.16)";
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 6;
    roundRect(ctx, pillX, pillY, pillW, 48, 24);
    ctx.fillStyle = "rgba(255, 255, 255, 0.9)";
    ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.fillStyle = "#4c6a5c";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(pillText, CANVAS_W / 2, pillY + 25);
    ctx.restore();

    // 통계 3칸
    var statY = 626;
    var statH = 108;
    var gap = 14;
    var statW = (CANVAS_W - 112 - gap * 2) / 3;
    drawStatBox(ctx, 56, statY, statW, statH, "📖", "총 기록 일수", s.recordDays + "일");
    drawStatBox(ctx, 56 + statW + gap, statY, statW, statH, "🌸", "모은 장식", s.decorationsCount + "개");
    drawStatBox(ctx, 56 + (statW + gap) * 2, statY, statW, statH, "🍃", "연속 기록", s.streak + "일");

    // 기분 Top 3
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = "#49625a";
    ctx.font = "900 22px " + fontBase;
    ctx.fillText("가장 많았던 기분 Top 3", 56, 796);

    var moodTop = 824;
    if (!s.topMoods.length) {
      ctx.fillStyle = "#8ea096";
      ctx.font = "800 20px " + fontBase;
      ctx.fillText("아직 남긴 마음이 없어요. 첫 한 줄을 남겨보세요 🌱", 56, moodTop + 34);
    } else {
      var maxCount = Math.max(1, Number(s.topMoods[0].count) || 1);
      s.topMoods.forEach(function (mood, index) {
        var rowY = moodTop + index * 48;
        ctx.fillStyle = "rgba(255, 255, 255, 0.72)";
        roundRect(ctx, 48, rowY - 6, CANVAS_W - 96, 42, 21);
        ctx.fill();

        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.font = "24px " + emojiFont;
        ctx.fillText(mood.icon || "🌿", 66, rowY + 15);
        ctx.fillStyle = "#48605a";
        ctx.font = "900 20px " + fontBase;
        ctx.fillText(mood.label, 102, rowY + 16);

        var barX = 262;
        var barW = 318;
        var barY = rowY + 8;
        ctx.fillStyle = "rgba(196, 220, 204, 0.45)";
        roundRect(ctx, barX, barY, barW, 14, 7);
        ctx.fill();
        var ratio = Math.max(0.08, Math.min(1, (Number(mood.count) || 0) / maxCount));
        var fillGrad = ctx.createLinearGradient(barX, 0, barX + barW, 0);
        fillGrad.addColorStop(0, "#a8dcb4");
        fillGrad.addColorStop(1, "#7cc294");
        ctx.fillStyle = fillGrad;
        roundRect(ctx, barX, barY, barW * ratio, 14, 7);
        ctx.fill();

        ctx.textAlign = "right";
        ctx.fillStyle = "#70867b";
        ctx.font = "800 18px " + fontBase;
        ctx.fillText((Number(mood.count) || 0) + "번", CANVAS_W - 66, rowY + 16);
      });
    }

    // 30일 완주 배지
    if (s.thirtyDayComplete) {
      var badgeText = "🏅 30일의 숲 · 시즌 기록 배지 완주";
      ctx.save();
      ctx.font = "900 21px " + fontBase;
      var badgeW = Math.min(CANVAS_W - 120, ctx.measureText(badgeText).width + 64);
      var badgeX = (CANVAS_W - badgeW) / 2;
      var badgeY = 976;
      var badgeGrad = ctx.createLinearGradient(badgeX, badgeY, badgeX + badgeW, badgeY + 48);
      badgeGrad.addColorStop(0, "#fff5cf");
      badgeGrad.addColorStop(1, "#e7f8e6");
      ctx.shadowColor = "rgba(170, 148, 80, 0.26)";
      ctx.shadowBlur = 18;
      ctx.shadowOffsetY = 8;
      roundRect(ctx, badgeX, badgeY, badgeW, 48, 24);
      ctx.fillStyle = badgeGrad;
      ctx.fill();
      ctx.strokeStyle = "rgba(255, 228, 150, 0.95)";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.shadowColor = "transparent";
      ctx.fillStyle = "#75642c";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(badgeText, CANVAS_W / 2, badgeY + 25);
      ctx.restore();
    } else {
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#9db0a4";
      ctx.font = "800 17px " + fontBase;
      ctx.fillText("30일을 채우면 「30일의 숲」 시즌 기록 배지가 함께해요", CANVAS_W / 2, 1004);
    }

    // 푸터
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = "#93a499";
    ctx.font = "800 16px " + fontBase;
    ctx.fillText("당신의 오늘을 숲이 기억해요 · todayforest.pages.dev", CANVAS_W / 2, 1058);
  }

  /* ---------- 시트 만들기 ---------- */
  function injectSheet() {
    if (document.getElementById("forestAlbumSheet")) return;
    var scrim = document.createElement("div");
    scrim.className = "forest-album-scrim hidden";
    scrim.id = "forestAlbumScrim";
    scrim.setAttribute("aria-hidden", "true");
    scrim.addEventListener("click", close);
    document.body.appendChild(scrim);

    var sheet = document.createElement("section");
    sheet.className = "forest-album-sheet hidden";
    sheet.id = "forestAlbumSheet";
    sheet.setAttribute("role", "dialog");
    sheet.setAttribute("aria-modal", "true");
    sheet.setAttribute("aria-labelledby", "forestAlbumSheetTitle");
    sheet.innerHTML =
      '<div class="sheet-handle"></div>' +
      '<div class="forest-album-head">' +
        '<div>' +
          '<p class="forest-album-kicker">MY FOREST ALBUM</p>' +
          '<h2 id="forestAlbumSheetTitle">📖 내 숲 회고 카드</h2>' +
        '</div>' +
        '<button type="button" class="forest-album-close" id="forestAlbumClose" aria-label="내 숲 회고 카드 닫기">×</button>' +
      '</div>' +
      '<div class="forest-album-stage">' +
        '<canvas class="forest-album-canvas" id="forestAlbumCanvas" width="720" height="1100" role="img" aria-label="내 숲 회고 카드"></canvas>' +
      '</div>' +
      '<div class="forest-album-actions">' +
        '<button type="button" class="forest-album-save" id="forestAlbumSaveButton"><span aria-hidden="true">🖼️</span> 이미지로 저장</button>' +
        '<button type="button" class="forest-album-copy" id="forestAlbumCopyButton"><span aria-hidden="true">📋</span> 텍스트 복사</button>' +
      '</div>' +
      '<p class="forest-album-status" id="forestAlbumStatus" role="status" aria-live="polite"></p>' +
      '<div class="forest-album-text-wrap">' +
        '<b>텍스트로 공유하기</b>' +
        '<pre class="forest-album-text" id="forestAlbumText"></pre>' +
      '</div>';
    document.body.appendChild(sheet);

    els.scrim = scrim;
    els.sheet = sheet;
    els.canvas = sheet.querySelector("#forestAlbumCanvas");
    els.text = sheet.querySelector("#forestAlbumText");
    els.status = sheet.querySelector("#forestAlbumStatus");

    sheet.querySelector("#forestAlbumClose").addEventListener("click", close);
    sheet.querySelector("#forestAlbumSaveButton").addEventListener("click", saveImage);
    sheet.querySelector("#forestAlbumCopyButton").addEventListener("click", copyText);

    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && state.open) close();
    });
  }

  function injectEntries() {
    // 설정(계정 메뉴) 안에 회고 카드 진입 버튼
    if (!document.getElementById("forestAlbumOpenFromAccount")) {
      var accountList = document.querySelector("#accountMenuSheet .account-menu-list");
      if (accountList) {
        var button = document.createElement("button");
        button.type = "button";
        button.className = "account-menu-action forest-album-account-action";
        button.id = "forestAlbumOpenFromAccount";
        button.innerHTML =
          '<span class="account-menu-action-icon" aria-hidden="true">📖</span>' +
          '<span class="account-menu-action-copy"><b>내 숲 회고 카드</b><small>지금까지 키운 나무와 마음을 한 장에 담아요.</small></span>' +
          '<span class="account-menu-action-arrow" aria-hidden="true">›</span>';
        button.addEventListener("click", function () {
          window.setTimeout(open, 40);
        });
        var signOut = accountList.querySelector("#signOutButton");
        if (signOut && signOut.parentNode === accountList) accountList.insertBefore(button, signOut);
        else accountList.appendChild(button);
      }
    }
    // 마음 기록 시트 상단에 회고 카드 진입 버튼
    if (!document.getElementById("forestAlbumOpenFromRecords")) {
      var recordsSheet = document.getElementById("recordsSheet");
      var recordsSummary = recordsSheet ? recordsSheet.querySelector("#recordsSummary") : null;
      if (recordsSheet) {
        var entry = document.createElement("button");
        entry.type = "button";
        entry.className = "forest-album-records-entry";
        entry.id = "forestAlbumOpenFromRecords";
        entry.innerHTML = '<span aria-hidden="true">📖</span> 내 숲 회고 카드로 한 장에 담아보기';
        entry.addEventListener("click", function () {
          window.setTimeout(open, 40);
        });
        if (recordsSummary && recordsSummary.parentNode === recordsSheet) {
          recordsSheet.insertBefore(entry, recordsSummary.nextSibling);
        } else {
          var head = recordsSheet.querySelector(".sheet-head");
          if (head && head.parentNode === recordsSheet) recordsSheet.insertBefore(entry, head.nextSibling);
          else recordsSheet.appendChild(entry);
        }
      }
    }
  }

  /* ---------- 열기 / 닫기 ---------- */
  function setStatus(message) {
    if (els.status) els.status.textContent = message || "";
  }

  function open() {
    injectSheet();
    injectEntries();
    if (!els.sheet || !els.canvas) return;
    // 앱의 다른 바텀시트와 겹치지 않게 닫아 줍니다.
    var overlay = document.getElementById("sheetOverlay");
    if (overlay && !overlay.classList.contains("hidden")) {
      try { overlay.click(); } catch (e) { /* 앱 정리 클릭이 막혀도 카드는 열립니다. */ }
    }
    state.summary = buildSummary();
    drawCard(state.summary);
    if (els.text) els.text.textContent = buildText(state.summary);
    setStatus("");
    els.scrim?.classList.remove("hidden");
    els.sheet.classList.remove("hidden");
    state.open = true;
    window.setTimeout(function () {
      els.sheet.querySelector("#forestAlbumClose")?.focus();
    }, 50);
    try {
      window.dispatchEvent(new CustomEvent("todayforest:album-card-opened", { detail: state.summary }));
    } catch (e) { /* 이벤트가 실패해도 카드는 열려 있습니다. */ }
  }

  function close() {
    els.scrim?.classList.add("hidden");
    els.sheet?.classList.add("hidden");
    state.open = false;
  }

  /* ---------- 공유 ---------- */
  function triggerDownload(href, filename) {
    var anchor = document.createElement("a");
    anchor.href = href;
    anchor.download = filename;
    anchor.rel = "noopener";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  }

  function saveImage() {
    if (!els.canvas) return;
    var filename = "todayforest-album-card-" + dateCompact() + ".png";
    try {
      if (typeof els.canvas.toBlob === "function") {
        els.canvas.toBlob(function (blob) {
          if (!blob) {
            triggerDownload(els.canvas.toDataURL("image/png"), filename);
            setStatus("이미지로 저장했어요 🖼️");
            return;
          }
          var url = URL.createObjectURL(blob);
          triggerDownload(url, filename);
          window.setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
          setStatus("이미지로 저장했어요 🖼️ (" + filename + ")");
        }, "image/png");
        return;
      }
      triggerDownload(els.canvas.toDataURL("image/png"), filename);
      setStatus("이미지로 저장했어요 🖼️");
    } catch (e) {
      setStatus("이미지를 저장하지 못했어요. 텍스트 복사로 남겨 보세요.");
    }
  }

  function fallbackCopy(text) {
    try {
      var area = document.createElement("textarea");
      area.value = text;
      area.setAttribute("readonly", "");
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      var ok = document.execCommand("copy");
      area.remove();
      setStatus(ok ? "텍스트를 복사했어요 ✓" : "복사가 막혀 있어요. 아래 텍스트를 길게 눌러 복사해 주세요.");
    } catch (e) {
      setStatus("복사가 막혀 있어요. 아래 텍스트를 길게 눌러 복사해 주세요.");
    }
  }

  function copyText() {
    var text = els.text ? els.text.textContent : buildText(state.summary || buildSummary());
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      navigator.clipboard.writeText(text).then(function () {
        setStatus("텍스트를 복사했어요 ✓");
      }).catch(function () {
        fallbackCopy(text);
      });
      return;
    }
    fallbackCopy(text);
  }

  function init() {
    injectSheet();
    injectEntries();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
  window.addEventListener("todayforest:garden-session-ready", function () {
    injectEntries();
  });

  window.TodayForestAlbumCard = {
    open: open,
    close: close,
    getSummary: buildSummary,
    getText: function () { return buildText(state.summary || buildSummary()); },
    getCanvas: function () { return els.canvas || null; },
    isOpen: function () { return state.open; },
  };
})();
