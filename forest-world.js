/* =========================================================
 * 오늘의숲 · 🌍 모두의 숲 (공유 생태계 월드) — forest-world.js
 *
 *  · 정원 나무·장식·동물 에셋을 그대로 써서 레이어를 분리한 2.5D 파스텔 월드를 그립니다.
 *  · 하늘(아침·낮·노을·밤) → 구름 → 원경 산 → 중경 언덕·개울 → 나무/장식(Y좌표 정렬 + 밑동 그림자)
 *    → 새·나비·반딧불·동물 → 전경 풀잎 순서로 겹칩니다.
 *  · 공개 메타(정원 이름·나무 단계·총 마음 일수·기분 성향 특성·대표 장식 3개)만 서버에서 읽고,
 *    개인 마음 기록 본문은 절대 다루지 않습니다.
 *  · 쓰기는 Supabase SECURITY DEFINER RPC 두 개로만:
 *      upsert_my_world_tree(p_slot_id)  ·  cheer_world_tree(p_tree_user_id)
 *  · 모듈은 app.html 에서 지연 로드되며, 월드를 열기 전까지는 어떤 요청도 보내지 않습니다.
 * ========================================================= */
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "./todayforest-supabase-config.js";

const WORLD_MODULE_VERSION = "forest-world-v1-0";
const WORLD_W = 3200;
const WORLD_H = 1700;

/* 앱(app.js)의 stageRules 와 같은 이름 */
const STAGE_LABELS = {
  1: "아주 작은 새싹",
  2: "깨어나는 새싹",
  3: "줄기를 올린 새싹",
  4: "처음 나무가 된 마음",
  5: "건강하게 자라는 어린 나무",
  6: "완성을 준비하는 마음 나무",
  7: "첫 완성 마음 나무",
  8: "완성 뒤에도 자라는 마음 나무",
  9: "꽃과 생기가 피어난 나무",
  10: "작은 정원을 품은 나무",
  11: "깊고 안정된 마음 나무",
  12: "초록이 머무는 마음 정원",
  13: "작은 숲이 시작된 마음",
  14: "완성된 마음의 숲",
};

const TRAITS = {
  sunny_bloom: {
    icon: "☀️",
    label: "햇살 꽃나무",
    cls: "is-sunny",
    particle: "✿",
    desc: "햇살을 듬뿍 머금은 꽃나무예요. 바람이 지날 때마다 꽃잎이 살랑여요.",
  },
  moonlit: {
    icon: "🌙",
    label: "달빛 깃든 나무",
    cls: "is-moonlit",
    particle: "✦",
    desc: "달빛처럼 잔잔한 기운이 감도는 나무예요. 고요한 밤이 특히 잘 어울려요.",
  },
  mossy_elder: {
    icon: "🌿",
    label: "이끼 고목",
    cls: "is-mossy",
    particle: "🍃",
    desc: "이끼와 풀이 포근히 감싼 오래된 나무예요. 곁에 있으면 마음이 차분해져요.",
  },
  sparkling_fruit: {
    icon: "✨",
    label: "반짝이는 열매나무",
    cls: "is-fruit",
    particle: "✧",
    desc: "반짝이는 열매가 열린 나무예요. 지나가는 새가 자주 들러요.",
  },
};

const DECORATIONS = {
  pink_wildflower: { name: "분홍 들꽃", asset: "assets/decorations/pink-wildflower.png" },
  white_daisies: { name: "하얀 데이지", asset: "assets/decorations/white-daisies.png" },
  mushroom_pair: { name: "작은 버섯 두 개", asset: "assets/decorations/mushroom-pair.png" },
  mossy_round_rock: { name: "이끼 낀 둥근 돌", asset: "assets/decorations/mossy-round-rock.png" },
  amber_mushroom: { name: "주황 버섯", asset: "assets/decorations/amber-mushroom.png" },
  leafy_pile: { name: "낙엽 더미", asset: "assets/decorations/leafy-pile.png" },
  tiny_hedgehog: { name: "작은 고슴도치", asset: "assets/decorations/tiny-hedgehog.png" },
  tiny_squirrel: { name: "작은 다람쥐", asset: "assets/decorations/tiny-squirrel.png" },
  branch_letter: { name: "낮은 가지의 봉투", asset: "assets/decorations/branch-letter.png" },
  forest_ribbon: { name: "숲 리본", asset: "assets/decorations/forest-ribbon.png" },
  firefly_jar: { name: "반딧불 병", asset: "assets/decorations/firefly-jar.png" },
  little_sign: { name: "작은 표지판", asset: "assets/decorations/little-sign.png" },
  crafted_flower_meadow: { name: "꽃빛 작은 들판", asset: "assets/decorations/trade-flower-meadow.webp" },
  crafted_moonlit_mushroom_lamp: { name: "달빛 버섯등", asset: "assets/decorations/trade-moonlit-mushroom-lamp.webp" },
  crafted_mossy_path: { name: "이끼꽃 숲길", asset: "assets/decorations/trade-mossy-path.webp" },
};

const TIME_META = {
  morning: { icon: "🌅", label: "아침" },
  day: { icon: "☀️", label: "낮" },
  sunset: { icon: "🌇", label: "노을" },
  night: { icon: "🌙", label: "밤" },
};

const ZONES = [
  { key: "stone", label: "돌길 뜰", icon: "🪨", x: 15, y: 74 },
  { key: "stream", label: "개울가", icon: "💧", x: 38, y: 74 },
  { key: "hill", label: "햇살 언덕", icon: "☀️", x: 62, y: 72 },
  { key: "moon", label: "달빛 숲", icon: "🌙", x: 86, y: 74 },
];

/* 서버 garden_world_slot_for() 와 같은 12자리 (4구역 × 3) */
const SLOTS = [
  { id: "stone_1", zone: "stone", x: 8, y: 71 },
  { id: "stone_2", zone: "stone", x: 15, y: 80 },
  { id: "stone_3", zone: "stone", x: 22, y: 68 },
  { id: "stream_1", zone: "stream", x: 29, y: 69 },
  { id: "stream_2", zone: "stream", x: 43, y: 80 },
  { id: "stream_3", zone: "stream", x: 36, y: 65 },
  { id: "hill_1", zone: "hill", x: 55, y: 65 },
  { id: "hill_2", zone: "hill", x: 63, y: 77 },
  { id: "hill_3", zone: "hill", x: 70, y: 67 },
  { id: "moon_1", zone: "moon", x: 80, y: 67 },
  { id: "moon_2", zone: "moon", x: 87, y: 79 },
  { id: "moon_3", zone: "moon", x: 95, y: 68 },
];

const SLOT_BY_ID = new Map(SLOTS.map((slot) => [slot.id, slot]));

const BUTTERFLY_SPOTS = [
  { x: 13, y: 83, hue: 330, dur: 7.5 },
  { x: 23, y: 73, hue: 45, dur: 8.8 },
  { x: 31, y: 77, hue: 280, dur: 9.4 },
  { x: 44, y: 84, hue: 20, dur: 7.9 },
  { x: 57, y: 71, hue: 335, dur: 8.2 },
  { x: 66, y: 81, hue: 50, dur: 9.8 },
  { x: 79, y: 72, hue: 265, dur: 8.6 },
  { x: 90, y: 76, hue: 300, dur: 9.1 },
];

const FIREFLY_SPOTS = [
  { x: 81, y: 66, d: 6.2 }, { x: 84, y: 73, d: 7.4 }, { x: 87, y: 84, d: 5.6 },
  { x: 90, y: 69, d: 8.1 }, { x: 92, y: 79, d: 6.8 }, { x: 94, y: 86, d: 7.7 },
  { x: 78, y: 78, d: 7.1 }, { x: 86, y: 62, d: 8.4 }, { x: 96, y: 72, d: 6.4 },
  { x: 83, y: 89, d: 7.9 }, { x: 91, y: 64, d: 5.9 }, { x: 88, y: 94, d: 8.7 },
  { x: 30, y: 75, d: 7.3 }, { x: 35, y: 83, d: 6.6 }, { x: 41, y: 74, d: 8.2 },
  { x: 46, y: 86, d: 7.0 }, { x: 34, y: 93, d: 6.1 }, { x: 44, y: 95, d: 8.0 },
  { x: 19, y: 69, d: 7.6 }, { x: 60, y: 73, d: 8.9 },
];

const ANIMALS = [
  {
    key: "squirrel",
    asset: "assets/visitors/forest-squirrel-ground-idle.svg",
    from: "6%",
    to: "24%",
    y: 86.5,
    size: 86,
    dur: 34,
    delay: -6,
    label: "다람쥐가 숲길을 걸어요",
  },
  {
    key: "hedgehog",
    asset: "assets/visitors/forest-hedgehog-idle.svg",
    from: "45%",
    to: "70%",
    y: 88.5,
    size: 92,
    dur: 48,
    delay: -20,
    label: "고슴도치가 개울가를 산책해요",
  },
  {
    key: "unicorn",
    asset: "assets/friends/forest-unicorn-idle.webp",
    from: "77%",
    to: "96%",
    y: 87,
    size: 148,
    dur: 58,
    delay: -30,
    label: "유니콘이 달빛 숲을 거닐어요",
  },
];

const state = {
  initialized: false,
  built: false,
  open: false,
  loaded: false,
  loading: false,
  error: "",
  trees: [],
  me: { userId: "", guest: true, loggedIn: false, name: "나의 나무" },
  zoom: 0.7,
  minZoom: 0.5,
  maxZoom: 1.25,
  panX: 0,
  panY: 0,
  time: "day",
  activeZone: "stone",
  placementMode: false,
  selectedUserId: "",
  pendingSlotId: "",
  cheerBusy: false,
  placeBusy: false,
  dragging: false,
  dragMoved: false,
  dragPointerId: null,
  dragStartX: 0,
  dragStartY: 0,
  dragStartPanX: 0,
  dragStartPanY: 0,
  suppressClickUntil: 0,
  toastTimer: 0,
  hintTimer: 0,
  reducedMotion: false,
  apiPromise: null,
  lastTrigger: null,
};

let els = {};

/* ---------------- 작은 도우미 ---------------- */

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function escapeHtml(value) {
  return String(value == null ? "" : value).replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[ch]));
}

/* 받침에 따라 조사(이/가, 을/를)를 자연스럽게 붙입니다. */
function josaFor(name, kind) {
  const text = String(name || "").trim();
  const last = text.charCodeAt(text.length - 1);
  const isHangul = last >= 0xac00 && last <= 0xd7a3;
  if (!isHangul) return kind === "subject" ? "이(가)" : "을(를)";
  const hasBatchim = (last - 0xac00) % 28 !== 0;
  if (kind === "subject") return hasBatchim ? "이" : "가";
  return hasBatchim ? "을" : "를";
}

function hashString(value) {
  let hash = 0;
  const text = String(value || "");
  for (let i = 0; i < text.length; i += 1) {
    hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
  }
  return hash;
}

function seeded(seed) {
  let value = (seed >>> 0) || 1;
  return () => {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

function traitFor(key, fallbackLabel) {
  const base = TRAITS[key] || TRAITS.sparkling_fruit;
  return {
    ...base,
    key: TRAITS[key] ? key : "sparkling_fruit",
    fullLabel: fallbackLabel || `${base.icon} ${base.label}`,
  };
}

function stageFor(stage) {
  const n = clamp(Math.round(Number(stage) || 1), 1, 14);
  return { stage: n, label: STAGE_LABELS[n] || STAGE_LABELS[1], asset: `assets/garden/tree_growth_v2/source/tree_stage${String(n).padStart(2, "0")}.webp` };
}

function kstTimeSlot() {
  const hour = Number(new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Seoul", hour: "2-digit", hourCycle: "h23",
  }).format(new Date()));
  const h = hour === 24 ? 0 : hour;
  if (h >= 6 && h < 10) return "morning";
  if (h >= 10 && h < 17) return "day";
  if (h >= 17 && h < 20) return "sunset";
  return "night";
}

function resolveTimeSlot() {
  const gardenStage = document.querySelector("#gardenStage");
  const datasetSlot = gardenStage?.dataset?.timeOfDay || "";
  if (TIME_META[datasetSlot]) return datasetSlot;
  const param = new URL(window.location.href).searchParams.get("timePreview") || "";
  if (TIME_META[param]) return param;
  return kstTimeSlot();
}

function readSnapshot() {
  try {
    if (typeof window.__todayForestGetGardenSnapshot === "function") {
      return window.__todayForestGetGardenSnapshot() || null;
    }
  } catch (e) { /* 앱 스냅샷을 못 읽으면 게스트로 취급합니다. */ }
  return null;
}

function readMe() {
  const snap = readSnapshot();
  const userId = String(snap?.userId || "");
  const guest = snap ? Boolean(snap.guest) : true;
  const loggedIn = Boolean(userId) && !guest;
  return {
    userId,
    guest: guest || !userId,
    loggedIn,
    name: String(snap?.treeName || snap?.profileName || "나의 나무"),
    recordDays: Number.isFinite(Number(snap?.recordDays)) ? Number(snap.recordDays) : null,
    stageNumber: Number.isFinite(Number(snap?.stageNumber)) ? Number(snap.stageNumber) : null,
  };
}

function toast(message, duration = 3400) {
  if (!els.toast) return;
  window.clearTimeout(state.toastTimer);
  els.toast.textContent = message;
  els.toast.classList.remove("hidden", "is-visible");
  // 다음 프레임에 클래스를 얹어 전환 애니메이션이 동작하게 합니다.
  window.requestAnimationFrame(() => els.toast.classList.add("is-visible"));
  state.toastTimer = window.setTimeout(() => {
    els.toast.classList.remove("is-visible");
    window.setTimeout(() => els.toast.classList.add("hidden"), 220);
  }, duration);
}

async function getClient() {
  if (window.__todayForestSupabase) return window.__todayForestSupabase;
  if (!state.apiPromise) {
    state.apiPromise = import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm")
      .then(({ createClient }) => createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, flowType: "pkce" },
      }))
      .catch((error) => {
        state.apiPromise = null;
        throw error;
      });
  }
  return state.apiPromise;
}

/* ---------------- 월드 DOM 구성 ---------------- */

function worldTemplate() {
  return `
  <section class="world-overlay hidden" id="forestWorldOverlay" role="dialog" aria-modal="true" aria-labelledby="forestWorldTitle">
    <div class="world-shell">
      <header class="world-topbar">
        <div class="world-title-wrap">
          <p class="world-eyebrow">TOGETHER FOREST</p>
          <h2 id="forestWorldTitle"><span aria-hidden="true">🌍</span> 모두의 숲</h2>
          <p class="world-sub" id="worldSub">모두의 나무가 함께 자라는 작은 생태계</p>
        </div>
        <div class="world-top-actions">
          <span class="world-time-badge" id="worldTimeBadge" aria-live="polite">☀️ 낮</span>
          <button type="button" class="world-icon-button world-my-tree-button" id="worldMyTreeButton" aria-label="내 나무 찾기"><span aria-hidden="true">🌱</span><b>내 나무</b></button>
          <button type="button" class="world-icon-button" id="worldZoomOut" aria-label="숲 멀리 보기">−</button>
          <button type="button" class="world-icon-button" id="worldZoomIn" aria-label="숲 가까이 보기">＋</button>
          <button type="button" class="world-icon-button world-close-button" id="worldClose" aria-label="모두의 숲 닫기">×</button>
        </div>
      </header>

      <div class="world-viewport" id="worldViewport" tabindex="0" aria-label="모두의 숲 캔버스. 끌어서 둘러보고, 나무를 눌러 관찰할 수 있어요.">
        <div class="world-stage" id="worldStage" data-time="day">
          <div class="world-sky" aria-hidden="true">
            <span class="world-sky-glow"></span>
            <span class="world-sun"></span>
            <span class="world-moon"></span>
            <span class="world-stars" id="worldStars"></span>
          </div>
          <div class="world-clouds" id="worldClouds" aria-hidden="true"></div>
          <div class="world-far" id="worldFar" aria-hidden="true"></div>
          <div class="world-mid" id="worldMid" aria-hidden="true"></div>
          <div class="world-animals-layer" id="worldAnimals"></div>
          <div class="world-entities" id="worldEntities"></div>
          <div class="world-critters" id="worldCritters" aria-hidden="true"></div>
          <div class="world-foreground" id="worldForeground" aria-hidden="true"></div>
          <div class="world-tint" aria-hidden="true"></div>
        </div>
      </div>

      <div class="world-loading" id="worldLoading">
        <span class="world-loading-sprout" aria-hidden="true">🌱</span>
        <p>모두의 숲을 불러오는 중…</p>
      </div>
      <div class="world-error hidden" id="worldError" role="alert">
        <p class="world-error-icon" aria-hidden="true">🍂</p>
        <p class="world-error-title">모두의 숲을 불러오지 못했어요</p>
        <p class="world-error-desc" id="worldErrorDesc">잠시 뒤 다시 시도해 주세요.</p>
        <button type="button" class="world-retry-button" id="worldRetryButton">다시 불러오기</button>
      </div>

      <div class="world-hint" id="worldHint">끌어서 둘러보고, 나무를 눌러 인사해 보세요</div>

      <div class="world-place-bar hidden" id="worldPlaceBar" role="status">
        <span aria-hidden="true">🌱</span>
        <p id="worldPlaceText">빈 자리를 골라 내 나무를 심어 보세요</p>
        <button type="button" id="worldPlaceCancel">취소</button>
      </div>

      <nav class="world-zone-nav" aria-label="숲 구역으로 이동">
        ${ZONES.map((zone) => `<button type="button" class="world-zone-button" data-world-zone="${zone.key}"><span aria-hidden="true">${zone.icon}</span><b>${zone.label}</b></button>`).join("")}
      </nav>

      <div class="world-prompt hidden" id="worldPrompt" role="dialog" aria-modal="false" aria-labelledby="worldPromptText">
        <p id="worldPromptText"></p>
        <div class="world-prompt-actions">
          <button type="button" class="world-prompt-ok" id="worldPromptOk">여기에 심기</button>
          <button type="button" class="world-prompt-cancel" id="worldPromptCancel">취소</button>
        </div>
      </div>

      <aside class="world-card hidden" id="worldVisitCard" role="dialog" aria-modal="false" aria-labelledby="worldCardName">
        <button type="button" class="world-card-close" id="worldCardClose" aria-label="나무 관찰 카드 닫기">×</button>
        <div class="world-card-head">
          <div class="world-card-portrait" id="worldCardPortrait" data-trait="sparkling_fruit" aria-hidden="true"><img id="worldCardPortraitImg" alt="" draggable="false"></div>
          <div class="world-card-headtext">
            <p class="world-card-kicker" id="worldCardKicker">함께 자라는 나무</p>
            <h3 class="world-card-name" id="worldCardName"></h3>
            <p class="world-card-trait" id="worldCardTrait"></p>
          </div>
        </div>
        <p class="world-card-desc" id="worldCardDesc"></p>
        <div class="world-card-stats">
          <div><span aria-hidden="true">🌳</span><b id="worldCardStage"></b><small>나무 단계</small></div>
          <div><span aria-hidden="true">📅</span><b id="worldCardDays"></b><small>함께한 마음</small></div>
          <div><span aria-hidden="true">💧</span><b id="worldCardCheers"></b><small>응원 물방울</small></div>
        </div>
        <div class="world-card-decos-wrap">
          <p class="world-card-decos-title">대표 장식</p>
          <div class="world-card-decos" id="worldCardDecos"></div>
        </div>
        <div class="world-card-actions">
          <button type="button" class="world-card-cheer" id="worldCardCheer">💧 따뜻한 물 주기 (응원)</button>
          <button type="button" class="world-card-move" id="worldCardMove">🌱 내 나무 옮겨 심기</button>
        </div>
        <p class="world-card-foot" id="worldCardFoot">마음 기록 본문은 보이지 않아요. 정원 이름·나무 단계·일수·기분 성향만 함께해요.</p>
      </aside>

      <div class="world-toast hidden" id="worldToast" role="status" aria-live="polite"></div>
    </div>
  </section>`;
}

function buildStaticScenery() {
  if (state.built) return;

  const stars = els.stars;
  if (stars) {
    const rnd = seeded(20261221);
    let html = "";
    for (let i = 0; i < 46; i += 1) {
      const x = (rnd() * 100).toFixed(2);
      const y = (rnd() * 44).toFixed(2);
      const size = (1.6 + rnd() * 2.8).toFixed(2);
      const delay = (rnd() * 5).toFixed(2);
      html += `<i style="left:${x}%;top:${y}%;width:${size}px;height:${size}px;animation-delay:-${delay}s"></i>`;
    }
    stars.innerHTML = html;
  }

  const clouds = els.clouds;
  if (clouds) {
    const defs = [
      { top: 9, scale: 1.15, dur: 150, delay: -20, op: 0.9 },
      { top: 17, scale: 0.8, dur: 190, delay: -80, op: 0.78 },
      { top: 25, scale: 1.35, dur: 230, delay: -130, op: 0.72 },
      { top: 33, scale: 0.68, dur: 175, delay: -50, op: 0.62 },
      { top: 6, scale: 0.92, dur: 210, delay: -160, op: 0.8 },
    ];
    clouds.innerHTML = defs.map((d) =>
      `<span class="world-cloud" style="top:${d.top}%;--scale:${d.scale};--dur:${d.dur}s;--delay:${d.delay}s;--op:${d.op}"><i></i><i></i><i></i></span>`
    ).join("");
  }

  // 원경 산 — 파스텔 수채화 능선
  if (els.far) {
    els.far.innerHTML = `
    <svg class="world-svg world-far-svg" viewBox="0 0 3200 1700" preserveAspectRatio="none" aria-hidden="true">
      <path class="wf-far-1" d="M0 760 C 170 660 300 598 470 664 C 620 570 820 520 1010 640 C 1180 540 1370 480 1570 600 C 1740 510 1920 500 2110 618 C 2280 528 2470 496 2660 604 C 2860 512 3040 540 3200 640 L3200 1060 L0 1060 Z"/>
      <path class="wf-far-2" d="M0 840 C 200 760 380 690 560 748 C 760 660 960 640 1160 742 C 1380 650 1600 632 1820 728 C 2060 640 2300 652 2520 740 C 2740 652 2960 672 3200 752 L3200 1120 L0 1120 Z"/>
      <path class="wf-far-3" d="M0 918 C 220 860 440 822 700 866 C 980 806 1240 806 1500 862 C 1820 800 2120 810 2420 858 C 2700 804 2960 820 3200 868 L3200 1220 L0 1220 Z"/>
    </svg>`;
  }

  // 중경 — 언덕 · 돌길 · 개울 · 햇살 언덕 · 달빛 숲
  if (els.mid) {
    const rnd = seeded(8821);
    let tufts = "";
    for (let i = 0; i < 70; i += 1) {
      const x = (rnd() * 3200).toFixed(0);
      const y = (880 + rnd() * 760).toFixed(0);
      const s = (0.7 + rnd() * 0.9).toFixed(2);
      tufts += `<path d="M${x} ${y} q -9 -16 -14 -24 M${x} ${y} q 0 -22 2 -32 M${x} ${y} q 10 -15 16 -22" stroke="var(--wf-tuft)" stroke-width="${(3 * s).toFixed(1)}" stroke-linecap="round" fill="none" opacity="${(0.28 + rnd() * 0.3).toFixed(2)}"/>`;
    }
    let flowerDots = "";
    const flowerColors = ["var(--wf-flower-1)", "var(--wf-flower-2)", "var(--wf-flower-3)"];
    for (let i = 0; i < 46; i += 1) {
      const zonePick = rnd();
      let x;
      if (zonePick < 0.34) x = 120 + rnd() * 640;        // 돌길 뜰
      else if (zonePick < 0.66) x = 1680 + rnd() * 600;   // 햇살 언덕
      else x = 2480 + rnd() * 640;                        // 달빛 숲
      const y = 930 + rnd() * 480;
      const r = 3.2 + rnd() * 4.2;
      flowerDots += `<circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="${r.toFixed(1)}" fill="${flowerColors[i % 3]}" opacity="0.85"/>`;
    }
    let sparkles = "";
    [[1088, 948], [1150, 1064], [1168, 1152], [1096, 1276], [1158, 1352], [1124, 1476], [1112, 1580], [1058, 888], [1206, 1220]].forEach((p, i) => {
      sparkles += `<ellipse class="wf-stream-sparkle" cx="${p[0]}" cy="${p[1]}" rx="${(14 + (i % 3) * 6)}" ry="${(4 + (i % 2) * 2)}" style="animation-delay:-${(i * 0.7).toFixed(1)}s"/>`;
    });
    let stones = "";
    const stonePts = [[392, 894], [356, 966], [428, 1040], [346, 1124], [408, 1208], [300, 1298], [356, 1392], [230, 1476], [290, 1568], [150, 1650]];
    stonePts.forEach((p, i) => {
      stones += `<ellipse cx="${p[0]}" cy="${p[1]}" rx="${(46 - (i % 3) * 8)}" ry="${(18 - (i % 2) * 4)}" fill="var(--wf-stepping)" opacity="0.82"/>`;
    });
    els.mid.innerHTML = `
    <svg class="world-svg world-mid-svg" viewBox="0 0 3200 1700" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="wfGroundGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="var(--wf-ground-1)"/>
          <stop offset="0.55" stop-color="var(--wf-ground-2)"/>
          <stop offset="1" stop-color="var(--wf-ground-3)"/>
        </linearGradient>
        <linearGradient id="wfStreamGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="var(--wf-stream-1)"/>
          <stop offset="1" stop-color="var(--wf-stream-2)"/>
        </linearGradient>
        <linearGradient id="wfPathGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="var(--wf-path-1)"/>
          <stop offset="1" stop-color="var(--wf-path-2)"/>
        </linearGradient>
        <radialGradient id="wfSunPool" cx="50%" cy="50%" r="50%">
          <stop offset="0" stop-color="var(--wf-sunpool)" stop-opacity="0.85"/>
          <stop offset="1" stop-color="var(--wf-sunpool)" stop-opacity="0"/>
        </radialGradient>
        <radialGradient id="wfMoonPool" cx="50%" cy="50%" r="50%">
          <stop offset="0" stop-color="var(--wf-moonpool)" stop-opacity="0.8"/>
          <stop offset="1" stop-color="var(--wf-moonpool)" stop-opacity="0"/>
        </radialGradient>
        <linearGradient id="wfFrontShade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="var(--wf-shade)" stop-opacity="0"/>
          <stop offset="1" stop-color="var(--wf-shade)" stop-opacity="0.34"/>
        </linearGradient>
      </defs>

      <!-- 중경 앞쪽 언덕 능선 -->
      <path class="wf-hill-soft" d="M0 892 C 360 836 700 890 1070 862 C 1460 832 1820 884 2240 854 C 2620 826 2960 878 3200 850 L3200 1700 L0 1700 Z"/>
      <path fill="url(#wfGroundGrad)" d="M0 950 C 380 902 720 950 1080 930 C 1460 908 1820 946 2240 922 C 2620 900 2960 942 3200 916 L3200 1700 L0 1700 Z"/>

      <!-- 뒤쪽 덤불 실루엣 -->
      <g class="wf-bushes" opacity="0.72">
        <ellipse cx="160" cy="900" rx="170" ry="52"/><ellipse cx="430" cy="884" rx="130" ry="44"/>
        <ellipse cx="760" cy="912" rx="190" ry="50"/><ellipse cx="1440" cy="900" rx="210" ry="54"/>
        <ellipse cx="1930" cy="884" rx="170" ry="48"/><ellipse cx="2300" cy="906" rx="150" ry="44"/>
        <ellipse cx="2680" cy="890" rx="190" ry="52"/><ellipse cx="3010" cy="904" rx="170" ry="50"/>
      </g>

      <!-- 햇살 언덕 빛무리 -->
      <ellipse cx="2000" cy="1060" rx="520" ry="190" fill="url(#wfSunPool)"/>
      <!-- 달빛 숲 빛무리 -->
      <ellipse cx="2840" cy="1030" rx="520" ry="200" fill="url(#wfMoonPool)"/>

      <!-- 달빛 숲 뒤편 나무 그늘 (둥근 수채화 실루엣) -->
      <g class="wf-moon-grove">
        <ellipse cx="2660" cy="846" rx="88" ry="70"/><rect x="2650" y="846" width="18" height="70" rx="8"/>
        <ellipse cx="2850" cy="812" rx="110" ry="84"/><rect x="2838" y="820" width="22" height="86" rx="9"/>
        <ellipse cx="3050" cy="838" rx="96" ry="76"/><rect x="3038" y="838" width="20" height="78" rx="8"/>
        <ellipse cx="3170" cy="870" rx="70" ry="58"/><rect x="3160" y="862" width="16" height="66" rx="7"/>
      </g>

      <!-- 개울가: 물길 + 반짝임 -->
      <path d="M1008 836 C 1120 940 1250 1022 1150 1162 C 1062 1290 1220 1420 1120 1700" fill="none" stroke="var(--wf-bank)" stroke-width="164" stroke-linecap="round" opacity="0.5"/>
      <path d="M1008 836 C 1120 940 1250 1022 1150 1162 C 1062 1290 1220 1420 1120 1700" fill="none" stroke="url(#wfStreamGrad)" stroke-width="112" stroke-linecap="round"/>
      <path class="wf-stream-shine" d="M1008 836 C 1120 940 1250 1022 1150 1162 C 1062 1290 1220 1420 1120 1700" fill="none" stroke="rgba(255,255,255,0.62)" stroke-width="10" stroke-linecap="round" stroke-dasharray="36 120"/>
      <g class="wf-sparkles">${sparkles}</g>

      <!-- 돌길 뜰: 구불구불한 흙길과 디딤돌 -->
      <path d="M420 856 C 248 966 566 1086 358 1236 C 198 1358 362 1506 118 1700" fill="none" stroke="var(--wf-bank)" stroke-width="168" stroke-linecap="round" opacity="0.42"/>
      <path d="M420 856 C 248 966 566 1086 358 1236 C 198 1358 362 1506 118 1700" fill="none" stroke="url(#wfPathGrad)" stroke-width="128" stroke-linecap="round"/>
      <g class="wf-stepping-stones">${stones}</g>

      <!-- 햇살 언덕 둥근 능선 -->
      <path class="wf-hill-crown" d="M1610 1030 C 1760 906 2190 900 2360 1008 C 2230 1090 1730 1098 1610 1030 Z"/>

      <!-- 풀 숨결과 들꽃 -->
      <g class="wf-tufts">${tufts}</g>
      <g class="wf-flowers">${flowerDots}</g>

      <!-- 앞쪽 그늘 -->
      <rect x="0" y="1420" width="3200" height="280" fill="url(#wfFrontShade)"/>
    </svg>`;
  }

  // 전경 풀잎 (살랑 흔들림)
  if (els.foreground) {
    const rnd = seeded(5541);
    let clusters = "";
    const clusterCount = 26;
    for (let i = 0; i < clusterCount; i += 1) {
      const baseX = (i / clusterCount) * 3300 - 40 + rnd() * 70;
      const blades = 5 + Math.floor(rnd() * 4);
      let paths = "";
      for (let b = 0; b < blades; b += 1) {
        const dx = (b - blades / 2) * (16 + rnd() * 8);
        const h = 96 + rnd() * 120;
        const sway = 22 + rnd() * 34;
        const x0 = baseX + dx;
        paths += `<path d="M${x0.toFixed(0)} 300 C ${(x0 - 8).toFixed(0)} ${(300 - h * 0.45).toFixed(0)}, ${(x0 + sway * 0.3).toFixed(0)} ${(300 - h * 0.8).toFixed(0)}, ${(x0 + sway).toFixed(0)} ${(300 - h).toFixed(0)}" />`;
      }
      clusters += `<g class="wf-blade-cluster" style="animation-delay:-${(rnd() * 4).toFixed(2)}s;animation-duration:${(4.2 + rnd() * 2.6).toFixed(2)}s">${paths}</g>`;
    }
    els.foreground.innerHTML = `
    <svg class="world-svg world-foreground-svg" viewBox="0 0 3200 300" preserveAspectRatio="none" aria-hidden="true">
      <g class="wf-blades">${clusters}</g>
      <path class="wf-foreground-band" d="M0 300 L0 246 C 180 220 320 262 520 236 C 760 206 960 258 1220 232 C 1480 206 1700 258 1960 230 C 2240 202 2460 252 2720 228 C 2920 210 3080 238 3200 224 L3200 300 Z"/>
    </svg>`;
  }

  // 생태계 친구들: 새 · 나비 · 반딧불 · 동물
  if (els.critters) {
    const birds = [
      { top: 13, size: 74, dur: 42, delay: -6, flip: false, op: 0.85 },
      { top: 22, size: 56, dur: 56, delay: -30, flip: false, op: 0.68 },
      { top: 31, size: 62, dur: 49, delay: -18, flip: true, op: 0.75 },
    ];
    const birdsHtml = birds.map((b) =>
      `<span class="world-bird ${b.flip ? "is-flip" : ""}" style="top:${b.top}%;--size:${b.size}px;--dur:${b.dur}s;--delay:${b.delay}s;--op:${b.op}"><img src="assets/visitors/forest-bird-idle.svg" alt="" draggable="false" loading="lazy"></span>`
    ).join("");

    const butterfliesHtml = BUTTERFLY_SPOTS.map((b, i) =>
      `<span class="world-butterfly" style="left:${b.x}%;top:${b.y}%;--hue:${b.hue};--dur:${b.dur}s;--delay:-${(i * 0.9).toFixed(1)}s"><i class="wing wing-left"></i><i class="wing wing-right"></i></span>`
    ).join("");

    const firefliesHtml = FIREFLY_SPOTS.map((f, i) =>
      `<span class="world-firefly" style="left:${f.x}%;top:${f.y}%;--dur:${(3.4 + (i % 5) * 0.6).toFixed(1)}s;--delay:-${(f.d * 0.7).toFixed(1)}s"><i></i></span>`
    ).join("");

    els.critters.innerHTML = `
      <div class="world-birds">${birdsHtml}</div>
      <div class="world-butterflies">${butterfliesHtml}</div>
      <div class="world-fireflies">${firefliesHtml}</div>`;

    if (els.animals) {
      els.animals.innerHTML = ANIMALS.map((a) =>
        `<span class="world-animal-route world-animal-${a.key}" style="--from:${a.from};--to:${a.to};top:${a.y}%;--size:${a.size}px;--dur:${a.dur}s;--delay:${a.delay}s" aria-label="${escapeHtml(a.label)}"><span class="world-animal-body"><img src="${a.asset}" alt="" draggable="false" loading="lazy"></span></span>`
      ).join("");
    }
  }

  state.built = true;
}

/* ---------------- 나무 · 빈 자리 렌더링 ---------------- */

function treeArtSize(tree) {
  const stage = Number(tree.tree_stage) || 1;
  const depth = 0.78 + clamp((Number(tree.y_pct) - 64) / 16, 0, 1) * 0.3;
  let stageFactor = 1;
  if (stage <= 3) stageFactor = 1.18;
  else if (stage <= 6) stageFactor = 1.08;
  return Math.round(430 * depth * stageFactor);
}

function decorationsMarkup(tree) {
  const keys = Array.isArray(tree.decorations) ? tree.decorations.slice(0, 3) : [];
  return keys.map((key, index) => {
    const deco = DECORATIONS[key];
    if (!deco) return "";
    return `<span class="world-tree-deco world-tree-deco-${index + 1}"><img src="${deco.asset}" alt="" draggable="false" loading="lazy"></span>`;
  }).join("");
}

function particlesMarkup(tree, trait) {
  const rnd = seeded(hashString(tree.user_id || tree.garden_name || "tree"));
  let html = "";
  for (let i = 0; i < 5; i += 1) {
    const left = (rnd() * 70 - 35).toFixed(1);
    const top = (rnd() * 30 - 8).toFixed(1);
    const delay = (rnd() * 4).toFixed(2);
    const dur = (3.4 + rnd() * 2.4).toFixed(2);
    const drift = (rnd() * 44 - 22).toFixed(0);
    html += `<i class="world-particle" style="--px:${left};--py:${top};--delay:-${delay}s;--dur:${dur}s;--drift:${drift}px">${trait.particle}</i>`;
  }
  return html;
}

function buildTreeElement(tree) {
  const trait = traitFor(tree.trait_key, tree.trait_label);
  const stage = stageFor(tree.tree_stage);
  const isMe = state.me.loggedIn && tree.user_id === state.me.userId;
  const art = treeArtSize(tree);
  const seed = hashString(tree.user_id || tree.slot_id);
  const swayDur = (4.8 + (seed % 20) / 10).toFixed(1);
  const swayDelay = -((seed % 30) / 10).toFixed(1);
  const el = document.createElement("button");
  el.type = "button";
  el.className = `world-tree ${trait.cls}${isMe ? " is-me" : ""}${state.selectedUserId === tree.user_id ? " is-selected" : ""}`;
  el.dataset.userId = tree.user_id;
  el.dataset.slotId = tree.slot_id;
  el.dataset.trait = trait.key;
  el.style.left = `${tree.x_pct}%`;
  el.style.top = `${tree.y_pct}%`;
  el.style.zIndex = String(Math.round(tree.y_pct * 10));
  el.style.setProperty("--art", `${art}px`);
  el.style.setProperty("--sway-dur", `${swayDur}s`);
  el.style.setProperty("--sway-delay", `${swayDelay}s`);
  el.setAttribute("aria-label", `${tree.garden_name} — ${trait.label}, 마음 ${tree.record_days}일째${isMe ? ", 내 나무" : ""}. 눌러서 관찰하기`);
  el.innerHTML = `
    <span class="world-tree-anchor">
    <span class="world-tree-aura" aria-hidden="true"></span>
    <span class="world-tree-shadow" aria-hidden="true"></span>
    <span class="world-tree-plate" aria-hidden="true">
      <span class="world-tree-sway">
        <img class="world-tree-sprite" src="${stage.asset}" alt="" draggable="false" decoding="async">
      </span>
    </span>
    <span class="world-tree-particles" aria-hidden="true">${particlesMarkup(tree, trait)}</span>
    <span class="world-tree-decos" aria-hidden="true">${decorationsMarkup(tree)}</span>
    <span class="world-tree-tag"><span class="world-tree-tag-trait" aria-hidden="true">${trait.icon}</span><b>${escapeHtml(tree.garden_name)}</b>${isMe ? '<em>내 나무</em>' : ""}<small>마음 ${Math.max(0, Number(tree.record_days) || 0)}일째</small>${Number(tree.cheer_count) > 0 ? `<span class="world-tree-cheer" data-tree-cheer>💧 ${Number(tree.cheer_count)}</span>` : '<span class="world-tree-cheer" data-tree-cheer hidden></span>'}</span>
    </span>`;
  return el;
}

function buildSlotElement(slot) {
  const el = document.createElement("button");
  el.type = "button";
  el.className = "world-slot";
  el.dataset.slotId = slot.id;
  el.dataset.zone = slot.zone;
  el.style.left = `${slot.x}%`;
  el.style.top = `${slot.y}%`;
  el.style.zIndex = String(Math.round(slot.y * 10));
  const zone = ZONES.find((z) => z.key === slot.zone);
  el.setAttribute("aria-label", `${zone?.label || "숲"}의 빈 자리 — 눌러서 내 나무 심기`);
  el.innerHTML = `
    <span class="world-slot-anchor">
    <span class="world-slot-ring" aria-hidden="true"></span>
    <span class="world-slot-plus" aria-hidden="true">＋</span>
    <span class="world-slot-label">빈 자리</span>
    </span>`;
  return el;
}

function renderEntities() {
  if (!els.entities) return;
  const occupied = new Map();
  state.trees.forEach((tree) => {
    const slot = SLOT_BY_ID.get(tree.slot_id);
    if (slot) occupied.set(slot.id, tree.user_id);
  });
  const items = [];
  state.trees.forEach((tree) => items.push({ y: Number(tree.y_pct), kind: "tree", tree }));
  SLOTS.forEach((slot) => {
    if (!occupied.has(slot.id)) items.push({ y: slot.y, kind: "slot", slot });
  });
  items.sort((a, b) => a.y - b.y);
  const frag = document.createDocumentFragment();
  items.forEach((item) => {
    frag.appendChild(item.kind === "tree" ? buildTreeElement(item.tree) : buildSlotElement(item.slot));
  });
  els.entities.replaceChildren(frag);
  syncPlacementClasses();
  updateSubtitle();
}

function syncPlacementClasses() {
  const placing = state.placementMode || Boolean(state.pendingSlotId);
  els.stage?.classList.toggle("is-placing", placing);
  els.placeBar?.classList.toggle("hidden", !state.placementMode);
  if (els.placeBar && state.placementMode) {
    const myTree = myTreeRow();
    els.placeText.textContent = myTree
      ? `“${myTree.garden_name}”${josaFor(myTree.garden_name, "object")} 옮길 빈 자리를 골라 주세요`
      : "빈 자리를 골라 내 나무를 심어 보세요";
  }
  updateMyTreeButton();
}

function updateMyTreeButton() {
  if (!els.myTreeButton) return;
  const mine = myTreeRow();
  const label = els.myTreeButton.querySelector("b");
  if (label) label.textContent = mine ? "내 나무" : "내 자리";
  els.myTreeButton.classList.toggle("is-placing", state.placementMode);
}

function updateSubtitle() {
  const count = state.trees.length;
  let text;
  if (!state.me.loggedIn) {
    text = `맛보기로 구경 중이에요 · 지금 ${count}그루의 나무가 자라고 있어요`;
  } else if (myTreeRow()) {
    text = `지금 ${count}그루의 나무가 함께 자라고 있어요`;
  } else {
    text = `빈 자리를 눌러 첫 나무가 되어 보세요 · 지금 ${count}그루`;
  }
  if (els.sub) els.sub.textContent = text;
}

/* ---------------- 카메라(팬 · 줌) ---------------- */

function viewportSize() {
  return {
    vw: els.viewport?.clientWidth || window.innerWidth,
    vh: els.viewport?.clientHeight || window.innerHeight,
  };
}

function refreshZoomBounds() {
  const { vw, vh } = viewportSize();
  state.minZoom = Math.max(vw / WORLD_W, vh / WORLD_H, 0.42);
  state.maxZoom = 1.28;
  state.zoom = clamp(state.zoom, state.minZoom, state.maxZoom);
}

function clampPan() {
  const { vw, vh } = viewportSize();
  const sw = WORLD_W * state.zoom;
  const sh = WORLD_H * state.zoom;
  state.panX = sw <= vw ? (vw - sw) / 2 : clamp(state.panX, vw - sw, 0);
  state.panY = sh <= vh ? (vh - sh) / 2 : clamp(state.panY, vh - sh, 0);
}

function applyCamera(animate = false) {
  if (!els.stage) return;
  els.stage.style.transition = animate && !state.reducedMotion
    ? "transform 0.55s cubic-bezier(0.22, 0.8, 0.24, 1)"
    : "none";
  els.stage.style.transform = `translate3d(${state.panX.toFixed(2)}px, ${state.panY.toFixed(2)}px, 0) scale(${state.zoom.toFixed(4)})`;
}

function focusOnPercent(xPct, yPct, { zoom = 0, animate = true, anchorY = 0.52, zoneKey = "" } = {}) {
  const { vw, vh } = viewportSize();
  const nextZoom = zoom ? clamp(zoom, state.minZoom, state.maxZoom) : state.zoom;
  state.zoom = nextZoom;
  state.panX = vw * 0.5 - (xPct / 100) * WORLD_W * nextZoom;
  state.panY = vh * anchorY - (yPct / 100) * WORLD_H * nextZoom;
  clampPan();
  applyCamera(animate);
  state.activeZone = zoneKey || nearestZoneKey(xPct);
  updateActiveZone();
}

function centerZoom(step) {
  const { vw, vh } = viewportSize();
  const oldZoom = state.zoom;
  const nextZoom = clamp(oldZoom + step, state.minZoom, state.maxZoom);
  if (nextZoom === oldZoom) return;
  const anchorX = vw / 2;
  const anchorY = vh / 2;
  state.panX = anchorX - (anchorX - state.panX) * (nextZoom / oldZoom);
  state.panY = anchorY - (anchorY - state.panY) * (nextZoom / oldZoom);
  state.zoom = nextZoom;
  clampPan();
  applyCamera(false);
  updateActiveZone();
}

function currentCenterXPct() {
  const { vw } = viewportSize();
  const worldX = (vw / 2 - state.panX) / state.zoom;
  return (worldX / WORLD_W) * 100;
}

function nearestZoneKey(xPct) {
  let best = ZONES[0];
  let bestDist = Infinity;
  ZONES.forEach((zone) => {
    const dist = Math.abs(zone.x - xPct);
    if (dist < bestDist) { best = zone; bestDist = dist; }
  });
  return best.key;
}

function activeZoneKey() {
  return state.activeZone || nearestZoneKey(currentCenterXPct());
}

function updateActiveZone() {
  const key = activeZoneKey();
  els.zoneButtons?.forEach((btn) => {
    const active = btn.dataset.worldZone === key;
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-pressed", active ? "true" : "false");
  });
}

/* 사용자가 직접 끌고 난 뒤에만 보이는 중심 기준으로 구역 표시를 다시 고릅니다. */
function syncActiveZoneFromView() {
  state.activeZone = nearestZoneKey(currentCenterXPct());
  updateActiveZone();
}

function focusZone(zoneKey, animate = true) {
  const zone = ZONES.find((z) => z.key === zoneKey);
  if (!zone) return;
  focusOnPercent(zone.x, zone.y, { animate, anchorY: 0.5, zoneKey });
}

/* ---------------- 시간대 · 테마 ---------------- */

function applyTimeSlot(slot) {
  const key = TIME_META[slot] ? slot : "day";
  state.time = key;
  if (els.stage) els.stage.dataset.time = key;
  if (els.overlay) els.overlay.dataset.time = key;
  if (els.timeBadge) els.timeBadge.textContent = `${TIME_META[key].icon} ${TIME_META[key].label}`;
}

/* ---------------- 데이터 ---------------- */

function normalizeTree(row) {
  return {
    user_id: String(row.user_id || ""),
    garden_name: String(row.garden_name || "이름 없는 숲").slice(0, 40),
    tree_stage: clamp(Math.round(Number(row.tree_stage) || 1), 1, 14),
    record_days: Math.max(0, Math.round(Number(row.record_days) || 0)),
    trait_key: TRAITS[row.trait_key] ? row.trait_key : "sparkling_fruit",
    trait_label: String(row.trait_label || TRAITS.sparkling_fruit.icon + " " + TRAITS.sparkling_fruit.label).slice(0, 40),
    decorations: Array.isArray(row.decorations) ? row.decorations.filter((k) => DECORATIONS[k]).slice(0, 3) : [],
    slot_id: SLOT_BY_ID.has(row.slot_id) ? row.slot_id : "",
    x_pct: clamp(Number(row.x_pct) || 50, 0, 100),
    y_pct: clamp(Number(row.y_pct) || 70, 30, 100),
    cheer_count: Math.max(0, Math.round(Number(row.cheer_count) || 0)),
    updated_at: row.updated_at || "",
  };
}

function myTreeRow() {
  if (!state.me.loggedIn) return null;
  return state.trees.find((tree) => tree.user_id === state.me.userId) || null;
}

function treeRow(userId) {
  return state.trees.find((tree) => tree.user_id === userId) || null;
}

async function fetchTrees() {
  const client = await getClient();
  const { data, error } = await client
    .from("garden_world_trees")
    .select("user_id,garden_name,tree_stage,record_days,trait_key,trait_label,decorations,slot_id,x_pct,y_pct,cheer_count,updated_at")
    .order("slot_id", { ascending: true });
  if (error) throw error;
  return (Array.isArray(data) ? data : []).map(normalizeTree).filter((tree) => tree.user_id && tree.slot_id);
}

function showLoading() {
  els.loading?.classList.remove("hidden");
  els.error?.classList.add("hidden");
}

function hideLoading() {
  els.loading?.classList.add("hidden");
}

function showError(message) {
  hideLoading();
  els.error?.classList.remove("hidden");
  if (els.errorDesc) els.errorDesc.textContent = message || "잠시 뒤 다시 시도해 주세요.";
}

async function loadWorld({ focus = "auto" } = {}) {
  if (state.loading) return;
  state.loading = true;
  state.error = "";
  showLoading();
  try {
    const trees = await fetchTrees();
    state.trees = trees;
    state.loaded = true;
    hideLoading();
    renderEntities();
    if (focus === "auto") {
      const mine = myTreeRow();
      if (mine) focusOnPercent(mine.x_pct, mine.y_pct, { zoom: state.zoom, animate: false, anchorY: 0.55 });
      else focusZone("stone", false);
    }
    window.dispatchEvent(new CustomEvent("todayforest:world-loaded", { detail: { count: trees.length } }));
    void syncMyTreeMeta();
  } catch (error) {
    console.warn("TodayForest world load failed:", error);
    showError(error?.message ? "잠시 뒤 다시 시도해 주세요." : "잠시 뒤 다시 시도해 주세요.");
  } finally {
    state.loading = false;
  }
}

/* 내 공개 메타(일수·단계·대표 장식)가 바뀌었으면 서버가 다시 계산하도록 조용히 동기화합니다. */
async function syncMyTreeMeta() {
  const mine = myTreeRow();
  if (!mine || !state.me.loggedIn) return;
  const snap = readSnapshot();
  if (!snap) return;
  const snapDays = Number(snap.recordDays);
  const snapStage = Number(snap.stageNumber);
  const nameChanged = snap.treeName && snap.treeName !== mine.garden_name;
  const daysChanged = Number.isFinite(snapDays) && snapDays !== mine.record_days;
  const stageChanged = Number.isFinite(snapStage) && snapStage !== mine.tree_stage;
  if (!nameChanged && !daysChanged && !stageChanged) return;
  try {
    const row = await callUpsert(mine.slot_id);
    if (row) {
      state.trees = state.trees.map((t) => (t.user_id === row.user_id ? normalizeTree(row) : t));
      renderEntities();
    }
  } catch (e) { /* 동기화 실패는 다음에 다시 시도합니다. */ }
}

async function callUpsert(slotId) {
  const client = await getClient();
  const { data, error } = await client.rpc("upsert_my_world_tree", { p_slot_id: slotId });
  if (error) throw error;
  const rows = Array.isArray(data) ? data : (data ? [data] : []);
  return rows[0] ? normalizeTree(rows[0]) : null;
}

async function callCheer(treeUserId) {
  const client = await getClient();
  const { data, error } = await client.rpc("cheer_world_tree", { p_tree_user_id: treeUserId });
  if (error) throw error;
  const rows = Array.isArray(data) ? data : (data ? [data] : []);
  return rows[0] || null;
}

/* ---------------- 관찰 카드 ---------------- */

function closeVisitCard() {
  state.selectedUserId = "";
  els.card?.classList.add("hidden");
  els.entities?.querySelectorAll(".world-tree.is-selected").forEach((el) => el.classList.remove("is-selected"));
}

function decorChipMarkup(key) {
  const deco = DECORATIONS[key];
  if (!deco) return "";
  return `<span class="world-card-deco"><img src="${deco.asset}" alt="" loading="lazy"><b>${escapeHtml(deco.name)}</b></span>`;
}

function openVisitCard(userId) {
  const tree = treeRow(userId);
  if (!tree) return;
  const isMe = state.me.loggedIn && tree.user_id === state.me.userId;
  const trait = traitFor(tree.trait_key, tree.trait_label);
  const stage = stageFor(tree.tree_stage);
  state.selectedUserId = tree.user_id;
  state.pendingSlotId = "";
  els.prompt?.classList.add("hidden");

  els.entities?.querySelectorAll(".world-tree").forEach((el) => {
    el.classList.toggle("is-selected", el.dataset.userId === tree.user_id);
  });

  els.cardKicker.textContent = isMe ? "내가 키우는 나무" : "함께 자라는 나무";
  els.cardName.textContent = tree.garden_name;
  els.cardTrait.textContent = tree.trait_label || `${trait.icon} ${trait.label}`;
  els.cardTrait.dataset.trait = trait.key;
  if (els.cardPortrait) els.cardPortrait.dataset.trait = trait.key;
  if (els.cardPortraitImg) els.cardPortraitImg.src = stage.asset;
  els.cardDesc.textContent = trait.desc;
  els.cardStage.textContent = `${tree.tree_stage}단계 · ${stage.label}`;
  els.cardDays.textContent = `마음 ${tree.record_days}일째`;
  els.cardCheers.textContent = `${tree.cheer_count}방울`;
  const decos = (tree.decorations || []).filter((key) => DECORATIONS[key]);
  els.cardDecos.innerHTML = decos.length
    ? decos.map(decorChipMarkup).join("")
    : '<span class="world-card-deco-empty">아직 대표 장식이 없어요</span>';

  els.cardCheer.hidden = isMe;
  els.cardMove.hidden = !isMe;
  if (els.cardCheer) {
    els.cardCheer.disabled = state.cheerBusy;
    els.cardCheer.textContent = state.me.loggedIn ? "💧 따뜻한 물 주기 (응원)" : "💧 따뜻한 물 주기 (로그인 필요)";
    els.cardCheer.classList.remove("is-done");
  }
  els.cardMove.hidden = !isMe;
  els.cardFoot.textContent = isMe
    ? "내 나무는 다른 친구들의 모두의 숲에서도 이 모습으로 보여요. 마음 기록 본문은 보이지 않아요."
    : "마음 기록 본문은 보이지 않아요. 정원 이름·나무 단계·일수·기분 성향만 함께해요.";

  els.card.classList.remove("hidden");
  els.card.scrollTop = 0;

  // 카드가 화면 밖 나무를 가리지 않도록 선택한 나무를 왼편으로 부드럽게 맞춰 줍니다.
  const { vw } = viewportSize();
  const isNarrow = vw <= 720;
  if (!isNarrow) {
    const targetPanX = vw * 0.36 - (tree.x_pct / 100) * WORLD_W * state.zoom;
    const targetPanY = viewportSize().vh * 0.56 - (tree.y_pct / 100) * WORLD_H * state.zoom;
    state.panX = targetPanX;
    state.panY = targetPanY;
    clampPan();
    applyCamera(true);
  } else {
    const targetPanY = viewportSize().vh * 0.3 - (tree.y_pct / 100) * WORLD_H * state.zoom;
    state.panY = targetPanY;
    clampPan();
    applyCamera(true);
  }
  state.activeZone = nearestZoneKey(tree.x_pct);
  updateActiveZone();
}

function refreshCardCounts() {
  if (!state.selectedUserId || els.card?.classList.contains("hidden")) return;
  const tree = treeRow(state.selectedUserId);
  if (tree) els.cardCheers.textContent = `${tree.cheer_count}방울`;
}

/* ---------------- 응원 · 물주기 ---------------- */

function playCheerEffect(treeEl) {
  if (!treeEl) return;
  if (state.reducedMotion) {
    treeEl.classList.add("is-cheered");
    window.setTimeout(() => treeEl.classList.remove("is-cheered"), 700);
    return;
  }
  const fx = document.createElement("span");
  fx.className = "world-cheer-fx";
  fx.setAttribute("aria-hidden", "true");
  for (let i = 0; i < 8; i += 1) {
    const drop = document.createElement("i");
    drop.style.setProperty("--dx", `${Math.round(Math.random() * 120 - 60)}px`);
    drop.style.setProperty("--delay", `${i * 55}ms`);
    fx.appendChild(drop);
  }
  const plus = document.createElement("b");
  plus.textContent = "💧 +1";
  fx.appendChild(plus);
  const host = treeEl.querySelector(".world-tree-anchor") || treeEl;
  host.appendChild(fx);
  treeEl.classList.add("is-cheered");
  window.setTimeout(() => {
    fx.remove();
    treeEl.classList.remove("is-cheered");
  }, 1700);
}

function updateTreeCheerDom(tree) {
  const el = els.entities?.querySelector(`.world-tree[data-user-id="${tree.user_id}"]`);
  if (!el) return;
  el.classList.add("is-cheered");
  let badge = el.querySelector("[data-tree-cheer]");
  if (!badge) {
    badge = document.createElement("span");
    badge.className = "world-tree-cheer";
    badge.dataset.treeCheer = "";
    el.querySelector(".world-tree-tag")?.appendChild(badge);
  }
  if (tree.cheer_count > 0) {
    badge.hidden = false;
    badge.textContent = `💧 ${tree.cheer_count}`;
  }
  window.setTimeout(() => el.classList.remove("is-cheered"), 900);
}

async function handleCheer() {
  const tree = treeRow(state.selectedUserId);
  if (!tree || state.cheerBusy) return;
  if (!state.me.loggedIn) {
    toast("맛보기로 구경 중이에요. 로그인하면 다른 친구 나무에 따뜻한 물을 줄 수 있어요 💧");
    return;
  }
  if (tree.user_id === state.me.userId) {
    toast("내 나무에는 스스로 물을 주지 않아도 매일 자라고 있어요 🌱");
    return;
  }
  state.cheerBusy = true;
  if (els.cardCheer) els.cardCheer.disabled = true;
  try {
    const result = await callCheer(tree.user_id);
    if (result) {
      tree.cheer_count = Math.max(0, Number(result.cheer_count) || tree.cheer_count);
      const added = Boolean(result.added);
      const treeEl = els.entities?.querySelector(`.world-tree[data-user-id="${tree.user_id}"]`);
      updateTreeCheerDom(tree);
      refreshCardCounts();
      els.cardCheers.textContent = `${tree.cheer_count}방울`;
      if (added) {
        playCheerEffect(treeEl);
        els.cardCheer.textContent = "💧 오늘 마음 전달 완료";
        els.cardCheer.classList.add("is-done");
        toast(`“${tree.garden_name}”에게 따뜻한 물을 줬어요. 응원 물방울이 ${tree.cheer_count}방울이 됐어요 💧`);
      } else {
        els.cardCheer.textContent = "💧 오늘은 이미 물을 줬어요";
        els.cardCheer.classList.add("is-done");
        toast("오늘은 이미 따뜻한 물을 줬어요. 내일 또 응원해요 💧");
      }
    }
  } catch (error) {
    const msg = String(error?.message || "");
    if (msg.includes("NOT_AUTHENTICATED")) {
      toast("로그인하면 따뜻한 물을 줄 수 있어요 💧");
    } else if (msg.includes("CANNOT_CHEER_SELF")) {
      toast("내 나무는 다른 친구가 응원해 줄 거예요 🌱");
    } else if (msg.includes("WORLD_TREE_NOT_FOUND")) {
      toast("나무가 옮겨졌어요. 숲을 새로 불러올게요.");
      void loadWorld({ focus: "keep" });
    } else {
      toast("응원을 전하지 못했어요. 잠시 뒤 다시 시도해 주세요.");
    }
  } finally {
    state.cheerBusy = false;
    if (els.cardCheer) els.cardCheer.disabled = false;
  }
}

/* ---------------- 내 나무 배치 · 옮겨 심기 ---------------- */

function enterPlacementMode() {
  if (!state.me.loggedIn) {
    toast("맛보기로 구경 중이에요. 로그인하면 이 숲의 빈 자리에 내 나무를 심을 수 있어요 🌱");
    return;
  }
  const emptyCount = SLOTS.filter((slot) => !state.trees.some((t) => t.slot_id === slot.id)).length;
  if (emptyCount === 0) {
    toast("지금은 빈 자리가 없어요. 친구들이 자리를 비우면 다시 심을 수 있어요.");
    return;
  }
  state.placementMode = true;
  state.pendingSlotId = "";
  els.prompt?.classList.add("hidden");
  closeVisitCard();
  syncPlacementClasses();
  toast("숲의 빛나는 빈 자리를 눌러 주세요 🌱");
}

function exitPlacementMode() {
  state.placementMode = false;
  state.pendingSlotId = "";
  els.prompt?.classList.add("hidden");
  syncPlacementClasses();
}

function askAboutSlot(slotId) {
  const slot = SLOT_BY_ID.get(slotId);
  if (!slot) return;
  if (!state.me.loggedIn) {
    toast("맛보기로 구경 중이에요. 로그인하면 이 자리에 내 나무를 심을 수 있어요 🌱");
    return;
  }
  if (state.placementMode) {
    void placeMyTree(slotId);
    return;
  }
  const occupied = state.trees.some((t) => t.slot_id === slotId);
  if (occupied) return;
  const mine = myTreeRow();
  const zone = ZONES.find((z) => z.key === slot.zone);
  state.pendingSlotId = slotId;
  els.promptText.textContent = mine
    ? `${zone?.label || "숲"}의 이 빈 자리로 “${mine.garden_name}”${josaFor(mine.garden_name, "object")} 옮겨 심을까요?`
    : `${zone?.label || "숲"}의 이 빈 자리에 “${state.me.name}”${josaFor(state.me.name, "object")} 심을까요?`;
  els.promptOk.textContent = mine ? "여기로 옮기기" : "여기에 심기";
  els.prompt.classList.remove("hidden");
  syncPlacementClasses();
  const { vw, vh } = viewportSize();
  state.panX = vw * 0.5 - (slot.x / 100) * WORLD_W * state.zoom;
  state.panY = vh * 0.45 - (slot.y / 100) * WORLD_H * state.zoom;
  clampPan();
  applyCamera(true);
  updateActiveZone();
}

function cancelSlotPrompt() {
  state.pendingSlotId = "";
  els.prompt?.classList.add("hidden");
  syncPlacementClasses();
}

async function placeMyTree(slotId) {
  if (state.placeBusy) return;
  if (!state.me.loggedIn) {
    toast("로그인하면 내 나무를 심을 수 있어요 🌱");
    return;
  }
  const slot = SLOT_BY_ID.get(slotId);
  if (!slot) return;
  if (state.trees.some((t) => t.slot_id === slotId && t.user_id !== state.me.userId)) {
    toast("방금 다른 친구가 이 자리에 나무를 심었어요. 다른 빈 자리를 골라 주세요.");
    void loadWorld({ focus: "keep" });
    return;
  }
  state.placeBusy = true;
  if (els.promptOk) els.promptOk.disabled = true;
  try {
    const row = await callUpsert(slotId);
    if (row) {
      const exists = state.trees.some((t) => t.user_id === row.user_id);
      state.trees = exists
        ? state.trees.map((t) => (t.user_id === row.user_id ? row : t))
        : [...state.trees, row];
      state.placementMode = false;
      state.pendingSlotId = "";
      els.prompt?.classList.add("hidden");
      renderEntities();
      syncPlacementClasses();
      focusOnPercent(row.x_pct, row.y_pct, { animate: true, anchorY: 0.55 });
      const treeEl = els.entities?.querySelector(`.world-tree[data-user-id="${row.user_id}"]`);
      if (treeEl) {
        treeEl.classList.add("is-just-placed");
        window.setTimeout(() => treeEl.classList.remove("is-just-placed"), 1500);
      }
      toast(`“${row.garden_name}”${josaFor(row.garden_name, "subject")} ${ZONES.find((z) => z.key === slot.zone)?.label || "숲"}에 뿌리를 내렸어요 🌱`);
      window.dispatchEvent(new CustomEvent("todayforest:world-tree-placed", { detail: { slotId, userId: row.user_id } }));
    }
  } catch (error) {
    const msg = String(error?.message || "");
    if (msg.includes("WORLD_SLOT_TAKEN")) {
      toast("방금 다른 친구가 이 자리에 나무를 심었어요. 다른 빈 자리를 골라 주세요.");
      void loadWorld({ focus: "keep" });
    } else if (msg.includes("INVALID_WORLD_SLOT")) {
      toast("이 자리에는 심을 수 없어요. 다른 빈 자리를 골라 주세요.");
    } else if (msg.includes("NOT_AUTHENTICATED")) {
      toast("로그인이 풀렸어요. 다시 로그인한 뒤 심어 주세요 🌱");
    } else {
      toast("나무를 심지 못했어요. 잠시 뒤 다시 시도해 주세요.");
    }
  } finally {
    state.placeBusy = false;
    if (els.promptOk) els.promptOk.disabled = false;
  }
}

function goToMyTree() {
  if (!state.me.loggedIn) {
    toast("맛보기로 구경 중이에요. 로그인하면 나만의 나무를 키울 수 있어요 🌱");
    return;
  }
  const mine = myTreeRow();
  if (!mine) {
    enterPlacementMode();
    return;
  }
  closeVisitCard();
  focusOnPercent(mine.x_pct, mine.y_pct, { animate: true, anchorY: 0.55 });
  window.setTimeout(() => openVisitCard(mine.user_id), 380);
}

/* ---------------- 열기 · 닫기 ---------------- */

function onKeyDown(event) {
  if (!state.open) return;
  if (event.key === "Escape") {
    if (!els.prompt?.classList.contains("hidden")) { cancelSlotPrompt(); return; }
    if (state.placementMode) { exitPlacementMode(); return; }
    if (!els.card?.classList.contains("hidden")) { closeVisitCard(); return; }
    closeWorld();
    return;
  }
  if (els.card?.classList.contains("hidden") && !els.prompt?.classList.contains("hidden")) return;
  if (event.target && /INPUT|TEXTAREA/.test(event.target.tagName || "")) return;
  if (event.key === "ArrowLeft") { state.panX += 180; clampPan(); applyCamera(false); syncActiveZoneFromView(); event.preventDefault(); }
  if (event.key === "ArrowRight") { state.panX -= 180; clampPan(); applyCamera(false); syncActiveZoneFromView(); event.preventDefault(); }
  if (event.key === "=" || event.key === "+") { centerZoom(0.08); event.preventDefault(); }
  if (event.key === "-") { centerZoom(-0.08); event.preventDefault(); }
}

async function openWorld(trigger = null) {
  if (state.open) return;
  state.lastTrigger = trigger || document.activeElement;
  state.me = readMe();
  state.open = true;
  state.selectedUserId = "";
  state.pendingSlotId = "";
  state.placementMode = false;
  state.error = "";
  document.body.classList.add("forest-world-open");
  els.overlay?.classList.remove("hidden");
  buildStaticScenery();
  applyTimeSlot(resolveTimeSlot());
  refreshZoomBounds();
  state.zoom = clamp(viewportSize().vh / 1180, 0.52, 0.92);
  clampPan();
  applyCamera(false);
  renderEntities();
  syncPlacementClasses();
  els.card?.classList.add("hidden");
  els.hint?.classList.remove("is-hidden");
  window.clearTimeout(state.hintTimer);
  state.hintTimer = window.setTimeout(() => els.hint?.classList.add("is-hidden"), 5200);
  window.requestAnimationFrame(() => els.closeButton?.focus({ preventScroll: true }));
  window.dispatchEvent(new CustomEvent("todayforest:world-opened"));
  await loadWorld({ focus: "auto" });
}

function closeWorld() {
  if (!state.open) return;
  state.open = false;
  state.placementMode = false;
  state.pendingSlotId = "";
  closeVisitCard();
  els.prompt?.classList.add("hidden");
  els.overlay?.classList.add("hidden");
  document.body.classList.remove("forest-world-open");
  window.dispatchEvent(new CustomEvent("todayforest:world-closed"));
  const trigger = state.lastTrigger;
  if (trigger && typeof trigger.focus === "function") {
    try { trigger.focus({ preventScroll: true }); } catch (e) { /* 무시 */ }
  }
}

/* ---------------- 이벤트 연결 ---------------- */

function bindPointerPan() {
  const viewport = els.viewport;
  if (!viewport) return;
  viewport.addEventListener("pointerdown", (event) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    state.dragging = true;
    state.dragMoved = false;
    state.dragPointerId = event.pointerId;
    state.dragStartX = event.clientX;
    state.dragStartY = event.clientY;
    state.dragStartPanX = state.panX;
    state.dragStartPanY = state.panY;
    viewport.classList.add("is-pressed");
  });
  viewport.addEventListener("pointermove", (event) => {
    if (!state.dragging || event.pointerId !== state.dragPointerId) return;
    const dx = event.clientX - state.dragStartX;
    const dy = event.clientY - state.dragStartY;
    if (!state.dragMoved && Math.hypot(dx, dy) > 7) {
      state.dragMoved = true;
      viewport.classList.add("is-dragging");
      try { viewport.setPointerCapture(event.pointerId); } catch (e) { /* 무시 */ }
    }
    if (!state.dragMoved) return;
    state.panX = state.dragStartPanX + dx;
    state.panY = state.dragStartPanY + dy;
    clampPan();
    applyCamera(false);
  });
  const endDrag = (event) => {
    if (!state.dragging || (event && event.pointerId !== state.dragPointerId)) return;
    if (state.dragMoved) {
      state.suppressClickUntil = Date.now() + 260;
      syncActiveZoneFromView();
    }
    state.dragging = false;
    state.dragMoved = false;
    state.dragPointerId = null;
    viewport.classList.remove("is-pressed", "is-dragging");
    try { if (event && viewport.hasPointerCapture?.(event.pointerId)) viewport.releasePointerCapture(event.pointerId); } catch (e) { /* 무시 */ }
  };
  viewport.addEventListener("pointerup", endDrag);
  viewport.addEventListener("pointercancel", endDrag);
  viewport.addEventListener("click", (event) => {
    if (Date.now() < state.suppressClickUntil) {
      event.preventDefault();
      event.stopPropagation();
    }
  }, true);
  viewport.addEventListener("wheel", (event) => {
    if (!event.ctrlKey && !event.metaKey) return;
    event.preventDefault();
    centerZoom(event.deltaY < 0 ? 0.08 : -0.08);
  }, { passive: false });
}

function bindControls() {
  els.closeButton?.addEventListener("click", closeWorld);
  els.retryButton?.addEventListener("click", () => void loadWorld({ focus: "auto" }));
  els.zoomIn?.addEventListener("click", () => centerZoom(0.1));
  els.zoomOut?.addEventListener("click", () => centerZoom(-0.1));
  els.myTreeButton?.addEventListener("click", goToMyTree);
  els.cardClose?.addEventListener("click", closeVisitCard);
  els.cardCheer?.addEventListener("click", () => void handleCheer());
  els.cardMove?.addEventListener("click", enterPlacementMode);
  els.placeCancel?.addEventListener("click", exitPlacementMode);
  els.promptOk?.addEventListener("click", () => { if (state.pendingSlotId) void placeMyTree(state.pendingSlotId); });
  els.promptCancel?.addEventListener("click", cancelSlotPrompt);
  els.hint?.addEventListener("click", () => els.hint?.classList.add("is-hidden"));

  els.zoneButtons?.forEach((btn) => {
    btn.addEventListener("click", () => {
      closeVisitCard();
      focusZone(btn.dataset.worldZone, true);
    });
  });

  // 나무 · 빈 자리 클릭 (위임)
  els.entities?.addEventListener("click", (event) => {
    if (Date.now() < state.suppressClickUntil) return;
    const slotEl = event.target.closest(".world-slot");
    if (slotEl) {
      askAboutSlot(slotEl.dataset.slotId);
      return;
    }
    const treeEl = event.target.closest(".world-tree");
    if (treeEl) {
      openVisitCard(treeEl.dataset.userId);
    }
  });

  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("resize", () => {
    if (!state.open) return;
    const centerBefore = currentCenterXPct();
    refreshZoomBounds();
    const { vw, vh } = viewportSize();
    state.panX = vw * 0.5 - (centerBefore / 100) * WORLD_W * state.zoom;
    state.panY = vh * 0.5 - (0.5) * WORLD_H * state.zoom;
    clampPan();
    applyCamera(false);
    updateActiveZone();
  });
  window.addEventListener("todayforest:garden-time-changed", (event) => {
    const slot = event?.detail?.slot;
    if (state.open && TIME_META[slot]) applyTimeSlot(slot);
  });
  window.addEventListener("todayforest:garden-record-saved", () => {
    if (state.open) void loadWorld({ focus: "keep" });
  });
  window.addEventListener("todayforest:garden-session-ready", () => {
    state.me = readMe();
    if (state.open) { updateSubtitle(); syncPlacementClasses(); }
  });
}

function bindEntryButtons() {
  document.addEventListener("click", (event) => {
    const entry = event.target.closest?.("#openForestWorld, [data-more-action=\"world\"]");
    if (!entry) return;
    event.preventDefault();
    event.stopPropagation();
    const panel = document.querySelector("#moreMenuPanel");
    if (panel) panel.classList.add("hidden");
    const moreBtn = document.querySelector("#openMoreMenu");
    if (moreBtn) moreBtn.setAttribute("aria-expanded", "false");
    void openWorld(entry);
  }, true);
}

function init() {
  if (state.initialized) return;
  state.initialized = true;
  try {
    state.reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch (e) { state.reducedMotion = false; }

  const holder = document.createElement("div");
  holder.id = "forestWorldRoot";
  holder.innerHTML = worldTemplate();
  document.body.appendChild(holder);

  els = {
    overlay: document.querySelector("#forestWorldOverlay"),
    viewport: document.querySelector("#worldViewport"),
    stage: document.querySelector("#worldStage"),
    stars: document.querySelector("#worldStars"),
    clouds: document.querySelector("#worldClouds"),
    far: document.querySelector("#worldFar"),
    mid: document.querySelector("#worldMid"),
    entities: document.querySelector("#worldEntities"),
    animals: document.querySelector("#worldAnimals"),
    critters: document.querySelector("#worldCritters"),
    foreground: document.querySelector("#worldForeground"),
    loading: document.querySelector("#worldLoading"),
    error: document.querySelector("#worldError"),
    errorDesc: document.querySelector("#worldErrorDesc"),
    retryButton: document.querySelector("#worldRetryButton"),
    hint: document.querySelector("#worldHint"),
    sub: document.querySelector("#worldSub"),
    timeBadge: document.querySelector("#worldTimeBadge"),
    myTreeButton: document.querySelector("#worldMyTreeButton"),
    zoomIn: document.querySelector("#worldZoomIn"),
    zoomOut: document.querySelector("#worldZoomOut"),
    closeButton: document.querySelector("#worldClose"),
    placeBar: document.querySelector("#worldPlaceBar"),
    placeText: document.querySelector("#worldPlaceText"),
    placeCancel: document.querySelector("#worldPlaceCancel"),
    zoneButtons: Array.from(document.querySelectorAll(".world-zone-button")),
    prompt: document.querySelector("#worldPrompt"),
    promptText: document.querySelector("#worldPromptText"),
    promptOk: document.querySelector("#worldPromptOk"),
    promptCancel: document.querySelector("#worldPromptCancel"),
    card: document.querySelector("#worldVisitCard"),
    cardClose: document.querySelector("#worldCardClose"),
    cardKicker: document.querySelector("#worldCardKicker"),
    cardPortrait: document.querySelector("#worldCardPortrait"),
    cardPortraitImg: document.querySelector("#worldCardPortraitImg"),
    cardName: document.querySelector("#worldCardName"),
    cardTrait: document.querySelector("#worldCardTrait"),
    cardDesc: document.querySelector("#worldCardDesc"),
    cardStage: document.querySelector("#worldCardStage"),
    cardDays: document.querySelector("#worldCardDays"),
    cardCheers: document.querySelector("#worldCardCheers"),
    cardDecos: document.querySelector("#worldCardDecos"),
    cardCheer: document.querySelector("#worldCardCheer"),
    cardMove: document.querySelector("#worldCardMove"),
    cardFoot: document.querySelector("#worldCardFoot"),
    toast: document.querySelector("#worldToast"),
  };

  bindEntryButtons();
  bindControls();
  bindPointerPan();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init, { once: true });
} else {
  init();
}

window.TodayForestWorld = {
  version: WORLD_MODULE_VERSION,
  open: (trigger) => openWorld(trigger),
  close: closeWorld,
  refresh: () => (state.open ? loadWorld({ focus: "keep" }) : Promise.resolve()),
  focusZone: (key) => focusZone(key, true),
  setTimeSlot: (slot) => applyTimeSlot(slot),
  states: () => ({
    open: state.open,
    loaded: state.loaded,
    loading: state.loading,
    trees: state.trees.length,
    zoom: state.zoom,
    panX: state.panX,
    panY: state.panY,
    time: state.time,
    placementMode: state.placementMode,
    selectedUserId: state.selectedUserId,
    loggedIn: state.me.loggedIn,
    isGuest: state.me.guest,
  }),
  __slots: SLOTS,
  __zones: ZONES,
};
