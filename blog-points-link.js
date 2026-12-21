/* 오늘의숲 활동 ↔ 상상둥의 작업실 포인트 연동
 *
 * - 작업실(https://inhm1234.github.io) 계정을 한 번 연결해 두면(localStorage.blog_session_token),
 *   오늘의숲 활동마다 Supabase RPC blog_award_forest_point로 작업실 포인트가 적립됩니다.
 *     forest_checkin : 앱 진입/연결 시 +10P (하루 1회)
 *     forest_record  : 마음 기록 저장 직후 +15P (하루 2회, 날짜 ref로 중복 방지)
 *     forest_letter  : 숲 편지 전송 직후 +5P (하루 3회, 편지 id로 중복 방지)
 * - 실제로 적립(awarded > 0)됐을 때만 화면 하단에 작은 토스트를 띄웁니다.
 */
(function () {
  "use strict";

  var STORAGE_TOKEN = "blog_session_token";
  var STORAGE_ACCOUNT = "blog_session_account";
  var WORKSHOP_URL = "https://inhm1234.github.io/lounge/";

  var state = {
    token: "",
    account: null,
    points: null,
    connected: false,
    busy: false,
  };
  var toastTimer = 0;
  var els = {};
  var initialized = false;

  function safeStorageGet(key) {
    try { return window.localStorage.getItem(key) || ""; } catch (e) { return ""; }
  }
  function safeStorageSet(key, value) {
    try { window.localStorage.setItem(key, value); } catch (e) {}
  }
  function safeStorageRemove(key) {
    try { window.localStorage.removeItem(key); } catch (e) {}
  }

  function readAccount() {
    var raw = safeStorageGet(STORAGE_ACCOUNT);
    if (!raw) return null;
    try {
      var parsed = JSON.parse(raw);
      if (parsed && (parsed.username || parsed.nickname)) return parsed;
    } catch (e) {}
    return null;
  }

  function kstDateKey() {
    try {
      return new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Seoul",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(new Date());
    } catch (e) {
      return new Date().toISOString().slice(0, 10);
    }
  }

  function isPreviewQuery() {
    try {
      var q = new URLSearchParams(window.location.search);
      return q.has("welcomePreview") || q.has("firstDayQa") || q.has("tutorialPreview") || q.has("adPreview");
    } catch (e) {
      return false;
    }
  }

  function getClient() {
    return window.__todayForestSupabase || null;
  }

  function waitForClient(timeoutMs) {
    return new Promise(function (resolve) {
      var start = Date.now();
      (function poll() {
        var client = getClient();
        if (client || Date.now() - start >= timeoutMs) {
          resolve(client);
          return;
        }
        window.setTimeout(poll, 60);
      })();
    });
  }

  var publicConfigPromise = null;
  function loadPublicConfig() {
    if (!publicConfigPromise) {
      publicConfigPromise = fetch("./todayforest-supabase-config.js", { cache: "no-store" })
        .then(function (res) { return res.text(); })
        .then(function (text) {
          var url = (text.match(/SUPABASE_URL\s*=\s*"([^"]+)"/) || [])[1] || "";
          var key = (text.match(/SUPABASE_PUBLISHABLE_KEY\s*=\s*"([^"]+)"/) || [])[1] || "";
          return { url: url, key: key };
        })
        .catch(function () { return null; });
    }
    return publicConfigPromise;
  }

  async function rpc(name, params) {
    var client = await waitForClient(6000);
    if (client && typeof client.rpc === "function") {
      var result = await client.rpc(name, params);
      if (result.error) throw result.error;
      return result.data;
    }
    var cfg = await loadPublicConfig();
    if (!cfg || !cfg.url || !cfg.key) throw new Error("포인트 서버에 연결하지 못했어요.");
    var response = await fetch(cfg.url + "/rest/v1/rpc/" + name, {
      method: "POST",
      headers: {
        apikey: cfg.key,
        Authorization: "Bearer " + cfg.key,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(params || {}),
    });
    var text = await response.text();
    var data = null;
    try { data = text ? JSON.parse(text) : null; } catch (e) {}
    if (!response.ok) {
      var detail = data && (data.message || data.error_description || data.hint);
      throw new Error(detail || ("요청을 마치지 못했어요. (" + response.status + ")"));
    }
    return data;
  }

  function toast(message) {
    if (!els.toast) {
      els.toast = document.createElement("div");
      els.toast.className = "bfp-toast";
      els.toast.id = "bfpToast";
      els.toast.setAttribute("role", "status");
      els.toast.setAttribute("aria-live", "polite");
      document.body.appendChild(els.toast);
    }
    els.toast.textContent = message;
    els.toast.classList.add("is-visible");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () {
      els.toast.classList.remove("is-visible");
    }, 3800);
  }

  function accountLabel() {
    if (!state.account) return "";
    return state.account.nickname || state.account.username || "";
  }

  function renderStatus() {
    var label = accountLabel();
    var connectedText = state.connected
      ? (label ? label + " · " : "") + (state.points != null ? "보유 " + state.points + " P" : "연결됨")
      : "";

    var authStatus = document.getElementById("bfpAuthStatus");
    if (authStatus) {
      authStatus.textContent = state.connected
        ? connectedText
        : "오늘의숲 활동으로 작업실 포인트 받기";
    }
    var accountStatus = document.getElementById("bfpAccountStatus");
    if (accountStatus) {
      accountStatus.textContent = state.connected
        ? connectedText
        : "오늘의숲 활동으로 작업실 포인트를 받아요.";
    }
    [els.openFromAuth, els.openFromAccount].forEach(function (button) {
      if (!button) return;
      button.classList.toggle("is-linked", Boolean(state.connected));
      if (button.tagName === "BUTTON" && button.classList.contains("bfp-chip")) {
        var strong = button.querySelector("b");
        if (strong) strong.textContent = state.connected ? "작업실 포인트 연결됨" : "작업실 포인트 연동";
      }
    });

    if (els.linkedName) {
      els.linkedName.textContent = label
        ? label + (state.account && state.account.username ? " (@" + state.account.username + ")" : "")
        : "작업실 계정";
    }
    if (els.balance) {
      els.balance.textContent = state.points != null ? state.points + " P" : "— P";
    }
    if (els.connectView) els.connectView.classList.toggle("hidden", Boolean(state.connected));
    if (els.linkedView) els.linkedView.classList.toggle("hidden", !state.connected);
  }

  function setMessage(node, text, isError) {
    if (!node) return;
    node.textContent = text || "";
    node.classList.toggle("is-error", Boolean(isError));
  }

  function clearLinkState() {
    safeStorageRemove(STORAGE_TOKEN);
    safeStorageRemove(STORAGE_ACCOUNT);
    state.token = "";
    state.account = null;
    state.points = null;
    state.connected = false;
  }

  async function award(action, refId) {
    var token = safeStorageGet(STORAGE_TOKEN);
    if (!token) return null;
    try {
      var res = await rpc("blog_award_forest_point", {
        p_token: token,
        p_action: action,
        p_ref_id: refId ? String(refId) : null,
      });
      if (!res) return null;
      if (res.ok === false) {
        if (String(res.reason || "").indexOf("로그인") !== -1) {
          clearLinkState();
          renderStatus();
        }
        return res;
      }
      state.token = token;
      state.connected = true;
      state.points = Number(res.points) || 0;
      renderStatus();
      var awarded = Number(res.awarded) || 0;
      if (awarded > 0) {
        toast("🌿 상상둥의 작업실 +" + awarded + "P 적립! (보유 " + state.points + " P)");
      }
      return res;
    } catch (error) {
      console.warn("TodayForest workshop point award skipped:", error);
      return null;
    }
  }

  function openSheet() {
    if (!els.sheet) return;
    var openAppSheet = document.querySelector(".bottom-sheet:not(.hidden):not(#blogPointsSheet)");
    if (openAppSheet) {
      var closer = openAppSheet.querySelector("[data-close]");
      if (closer) closer.click();
    }
    setMessage(els.connectMsg, "", false);
    setMessage(els.linkedMsg, "", false);
    els.scrim.classList.remove("hidden");
    els.sheet.classList.remove("hidden");
    renderStatus();
    window.setTimeout(function () {
      if (!state.connected && els.username) els.username.focus();
    }, 80);
  }

  function closeSheet() {
    if (!els.sheet || els.sheet.classList.contains("hidden")) return;
    els.sheet.classList.add("hidden");
    if (els.scrim) els.scrim.classList.add("hidden");
  }

  async function connect(username, password) {
    var cleanUser = String(username || "").trim();
    if (!cleanUser) {
      setMessage(els.connectMsg, "작업실 아이디를 적어 주세요.", true);
      els.username && els.username.focus();
      return;
    }
    if (!password) {
      setMessage(els.connectMsg, "작업실 비밀번호를 적어 주세요.", true);
      els.password && els.password.focus();
      return;
    }

    state.busy = true;
    if (els.connectSubmit) {
      els.connectSubmit.disabled = true;
      els.connectSubmit.textContent = "작업실 계정 확인 중이에요";
    }
    setMessage(els.connectMsg, "", false);

    try {
      var data = await rpc("blog_login", { p_username: cleanUser, p_password: password });
      if (!data || !data.token || !data.user) throw new Error("로그인하지 못했어요.");

      safeStorageSet(STORAGE_TOKEN, data.token);
      var account = { username: data.user.username, nickname: data.user.nickname };
      safeStorageSet(STORAGE_ACCOUNT, JSON.stringify(account));
      state.token = data.token;
      state.account = account;
      state.points = Number(data.user.points) || 0;
      state.connected = true;
      renderStatus();

      if (els.password) els.password.value = "";
      await award("forest_checkin", null);
      if (els.sheet) {
        var balanceNow = state.points != null ? state.points + " P" : "";
        setMessage(els.linkedMsg, "연결됐어요. 이제 오늘의숲 활동이 작업실 포인트로 쌓여요." + (balanceNow ? " (보유 " + balanceNow + ")" : ""), false);
      }
      renderStatus();
    } catch (error) {
      var detail = String(error && error.message ? error.message : "").trim();
      setMessage(els.connectMsg, detail || "작업실 계정을 연결하지 못했어요.", true);
    } finally {
      state.busy = false;
      if (els.connectSubmit) {
        els.connectSubmit.disabled = false;
        els.connectSubmit.textContent = "연결하고 출석 포인트 받기";
      }
    }
  }

  async function unlink() {
    var token = safeStorageGet(STORAGE_TOKEN);
    if (token) {
      rpc("blog_logout", { p_token: token }).catch(function () {});
    }
    clearLinkState();
    renderStatus();
    setMessage(els.connectMsg, "", false);
    toast("작업실 포인트 연동을 해제했어요.");
  }

  function handleRecordSaved() {
    return award("forest_record", kstDateKey());
  }

  function handleLetterSent(event) {
    var detail = (event && event.detail) || {};
    return award("forest_letter", detail.letterId || null);
  }

  function init() {
    if (initialized) return;
    initialized = true;

    state.token = safeStorageGet(STORAGE_TOKEN);
    state.account = readAccount();
    state.connected = Boolean(state.token);

    els.openFromAuth = document.getElementById("bfpOpenFromAuth");
    els.openFromAccount = document.getElementById("bfpOpenFromAccount");
    els.sheet = document.getElementById("blogPointsSheet");
    els.scrim = document.getElementById("blogPointsScrim");
    els.connectView = document.getElementById("bfpConnectView");
    els.linkedView = document.getElementById("bfpLinkedView");
    els.connectForm = document.getElementById("bfpConnectForm");
    els.username = document.getElementById("bfpUsername");
    els.password = document.getElementById("bfpPassword");
    els.connectSubmit = document.getElementById("bfpConnectSubmit");
    els.connectMsg = document.getElementById("bfpConnectMsg");
    els.linkedName = document.getElementById("bfpLinkedName");
    els.balance = document.getElementById("bfpBalance");
    els.linkedMsg = document.getElementById("bfpLinkedMsg");
    els.unlink = document.getElementById("bfpUnlink");
    els.toast = document.getElementById("bfpToast");

    // "만들기" 링크는 작업실 회원가입(쉼터 로그인·가입 모달)으로 보낸다.
    document.querySelectorAll(".bfp-signup a").forEach(function (link) {
      link.setAttribute("href", WORKSHOP_URL);
      link.setAttribute("target", "_blank");
      link.setAttribute("rel", "noopener");
    });

    [els.openFromAuth, els.openFromAccount].forEach(function (button) {
      if (!button) return;
      button.addEventListener("click", function (event) {
        event.preventDefault();
        openSheet();
      });
    });
    document.querySelectorAll("[data-bfp-close]").forEach(function (button) {
      button.addEventListener("click", closeSheet);
    });
    els.scrim && els.scrim.addEventListener("click", closeSheet);
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape") closeSheet();
    });
    els.connectForm && els.connectForm.addEventListener("submit", function (event) {
      event.preventDefault();
      if (state.busy) return;
      connect(els.username ? els.username.value : "", els.password ? els.password.value : "");
    });
    els.unlink && els.unlink.addEventListener("click", unlink);

    window.addEventListener("todayforest:garden-record-saved", handleRecordSaved);
    window.addEventListener("todayforest:garden-letter-sent", handleLetterSent);

    renderStatus();

    window.TodayForestBlogPoints = {
      award: award,
      openSheet: openSheet,
      closeSheet: closeSheet,
      // 모두의 숲 보상(+3P/+5P)처럼 다른 모듈이 적립한 뒤 잔액 표시를 맞춥니다.
      syncBalance: function (points) {
        if (points == null || !Number.isFinite(Number(points))) return;
        state.points = Number(points);
        if (state.token) state.connected = true;
        renderStatus();
      },
      getState: function () {
        return { connected: state.connected, points: state.points, account: state.account };
      },
    };

    // 앱 진입 시(연결된 경우에만) 출석 포인트를 확인한다. 미리보기 모드에서는 DB를 쓰지 않는다.
    if (state.token && !isPreviewQuery()) {
      award("forest_checkin", null);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
