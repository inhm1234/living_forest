/* =========================================================
 * 오늘의숲 · 🌌 모두의 숲 (무한 확장 생태계 월드) — forest-world.js
 *
 *  · 1개 섹터(3200×1700) = 4구역 × 3자리(12자리). 섹터는 가로로 무한히 이어집니다.
 *    (sector_idx 0, 1, 2, ... · slot_id = s{sector}_{zone}_{n})
 *  · 배경(하늘/구름/원경/중경/돌길·개울·언덕·달빛/소품/전경)은 섹터 타일이 이음새 없이 반복됩니다.
 *  · 뷰포트 가상화: 현재 화면에 보이는 섹터(±1 여유)만 풀(pool) 타일에 배정해 그 섹터의
 *    나무·빈 자리만 DOM에 렌더링합니다. 멀리 벗어난 섹터의 타일은 park(display:none)되어
 *    나무가 1,000그루를 넘어도 DOM과 애니메이션이 가볍습니다.
 *  · 공개 메타(정원 이름·나무 단계·총 마음 일수·기분 성향 특성·대표 장식 3개)만 서버에서 읽고,
 *    개인 마음 기록 본문은 절대 다루지 않습니다.
 *  · 정체성: 물을 붓는 방식이 아니라 ‘따뜻한 마음 남기기’입니다.
 *      남의 나무에는 6가지 마음 스탬프(🌿☀️🌙✨🍃🌸)와 짧은 한마디(선택, 40자)를 남기고,
 *      내 나무에는 도착한 마음들을 모아 봅니다.
 *  · 쓰기는 Supabase SECURITY DEFINER RPC 로만:
 *      upsert_my_world_tree(p_slot_id | null)  ·  cheer_world_tree(p_tree_user_id, p_stamp_key, p_note, p_blog_token)
 *      toggle_world_neighbor(p_target_user_id) · claim_world_treasure(p_treasure_key, p_blog_token)
 *      읽기는 get_world_* · 받은 마음함은 get_world_tree_notes · 내 통계는 get_world_my_stats
 *      이웃 목록은 get_my_world_neighbors · 오늘의 숨은 보물은 get_world_treasures
 *  · 1단계 확장: 💛 마음 보상(작업실 +3P, 하루 5회 · 마일스톤 3단계 · 받은 마음 오라)
 *      🤝 이웃/맞이웃 · 🎁 날짜 결정적 숨은 보물(황금 도토리·희귀 나비·작은 여우, +5P)
 *      ✨ 공동 숲 마음 축제 게이지(이번 주 50개 목표 · 오로라/반딧불)
 *  · 모듈은 app.html 에서 지연 로드되며, 월드를 열기 전까지는 어떤 요청도 보내지 않습니다.
 * ========================================================= */
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "./todayforest-supabase-config.js";

const WORLD_MODULE_VERSION = "forest-world-v5-0";
const SECTOR_W = 3200;
const WORLD_H = 1700;
const MIN_SECTORS = 2;      // 8그루만 있어도 옆 섹터(개척지)까지는 걸어가 볼 수 있게
const MAX_SECTORS = 1000;   // 무한 확장 안전 상한 (섹터 0 ~ 999)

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
  pink_wildflower: { name: "분홍 들꽃", asset: "assets/decorations/pink-wildflower.webp" },
  white_daisies: { name: "하얀 데이지", asset: "assets/decorations/white-daisies.webp" },
  mushroom_pair: { name: "작은 버섯 두 개", asset: "assets/decorations/mushroom-pair.webp" },
  mossy_round_rock: { name: "이끼 낀 둥근 돌", asset: "assets/decorations/mossy-round-rock.webp" },
  amber_mushroom: { name: "주황 버섯", asset: "assets/decorations/amber-mushroom.webp" },
  leafy_pile: { name: "낙엽 더미", asset: "assets/decorations/leafy-pile.webp" },
  tiny_hedgehog: { name: "작은 고슴도치", asset: "assets/decorations/tiny-hedgehog.webp" },
  tiny_squirrel: { name: "작은 다람쥐", asset: "assets/decorations/tiny-squirrel.webp" },
  branch_letter: { name: "낮은 가지의 봉투", asset: "assets/decorations/branch-letter.webp" },
  forest_ribbon: { name: "숲 리본", asset: "assets/decorations/forest-ribbon.webp" },
  firefly_jar: { name: "반딧불 병", asset: "assets/decorations/firefly-jar.webp" },
  little_sign: { name: "작은 표지판", asset: "assets/decorations/little-sign.webp" },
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

/* 섹터 안 4개 구역 (x는 섹터 안 상대 %) */
const ZONES = [
  { key: "stone", label: "돌길 뜰", icon: "🪨", x: 15, y: 74 },
  { key: "stream", label: "개울가", icon: "🌊", x: 38, y: 74 },
  { key: "hill", label: "햇살 언덕", icon: "☀️", x: 62, y: 72 },
  { key: "moon", label: "달빛 숲", icon: "🌙", x: 86, y: 74 },
];

/* 섹터 안 12자리 (4구역 × 3) — 서버 garden_world_parse_slot() 과 같은 좌표 */
const LOCAL_SLOTS = [
  { key: "stone_1", zone: "stone", idx: 0, x: 8, y: 71 },
  { key: "stone_2", zone: "stone", idx: 1, x: 15, y: 80 },
  { key: "stone_3", zone: "stone", idx: 2, x: 22, y: 68 },
  { key: "stream_1", zone: "stream", idx: 3, x: 29, y: 69 },
  { key: "stream_2", zone: "stream", idx: 4, x: 43, y: 80 },
  { key: "stream_3", zone: "stream", idx: 5, x: 36, y: 65 },
  { key: "hill_1", zone: "hill", idx: 6, x: 55, y: 65 },
  { key: "hill_2", zone: "hill", idx: 7, x: 63, y: 77 },
  { key: "hill_3", zone: "hill", idx: 8, x: 70, y: 67 },
  { key: "moon_1", zone: "moon", idx: 9, x: 80, y: 67 },
  { key: "moon_2", zone: "moon", idx: 10, x: 87, y: 79 },
  { key: "moon_3", zone: "moon", idx: 11, x: 95, y: 68 },
];

const LOCAL_SLOT_BY_KEY = new Map(LOCAL_SLOTS.map((slot) => [slot.key, slot]));

/* 6가지 마음 스탬프 (서버 허용 키와 1:1) — 'warm'은 기존 기록 호환용 기본값 */
const HEART_STAMPS = [
  { key: "comfort", icon: "🌿", label: "오늘도 수고했어요" },
  { key: "sun", icon: "☀️", label: "따뜻한 햇살" },
  { key: "moon", icon: "🌙", label: "편한 밤 되세요" },
  { key: "sparkle", icon: "✨", label: "반짝이는 하루" },
  { key: "leaf", icon: "🍃", label: "응원해요" },
  { key: "blossom", icon: "🌸", label: "예쁜 숲이에요" },
];
const HEART_STAMP_WARM = { key: "warm", icon: "💛", label: "따뜻한 마음" };
const HEART_STAMP_MAP = new Map([
  [HEART_STAMP_WARM.key, HEART_STAMP_WARM],
  ...HEART_STAMPS.map((stamp) => [stamp.key, stamp]),
]);
const HEART_NOTE_MAX = 40;
const HEART_NOTES_LIMIT = 8;

/* 💛 마음 나누기 마일스톤 3단계 (누적 보낸 마음 수 기준) */
const MILESTONES = [
  { key: "lamp", count: 3, icon: "🏮", name: "온기 등불", desc: "마음을 3번 나누면 내 나무 곁에 온기 등불이 켜져요." },
  { key: "mailbox", count: 10, icon: "📮", name: "마음 우체통", desc: "마음을 10번 나누면 마음 우체통이 놓여요." },
  { key: "garland", count: 30, icon: "🎐", name: "별빛 가랜드", desc: "마음을 30번 나누면 별빛 가랜드가 반짝여요." },
];

/* 🎁 날짜(KST)로 결정되는 숨은 보물 · 방랑 손님 3종 */
const TREASURE_KINDS = {
  golden_acorn: { key: "golden_acorn", icon: "🌰", label: "황금 도토리", cls: "is-acorn", found: "반짝이는 황금 도토리를 발견했어요!" },
  rare_butterfly: { key: "rare_butterfly", icon: "🦋", label: "희귀 나비", cls: "is-butterfly", found: "희귀 나비가 손끝에 앉았어요!" },
  little_fox: { key: "little_fox", icon: "🦊", label: "작은 여우", cls: "is-fox", found: "작은 여우가 꼬리를 흔들며 인사해요!" },
};

/* 받은 마음(cheer_count)이 쌓일수록 나무 주변 빛무리·꽃잎/별빛 오라가 풍성해집니다. */
const HEART_LOVE_TIERS = [
  { key: 4, min: 30, cls: "loved-4", label: "별빛 오라" },
  { key: 3, min: 15, cls: "loved-3", label: "꽃잎 오라" },
  { key: 2, min: 5, cls: "loved-2", label: "빛무리" },
  { key: 1, min: 1, cls: "loved-1", label: "온기" },
  { key: 0, min: 0, cls: "loved-0", label: "" },
];
const HEART_LOVE_CLASSES = HEART_LOVE_TIERS.map((tier) => tier.cls);

function heartTierFor(count) {
  const n = Math.max(0, Math.round(Number(count) || 0));
  return HEART_LOVE_TIERS.find((tier) => n >= tier.min) || HEART_LOVE_TIERS[HEART_LOVE_TIERS.length - 1];
}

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
  backdropBuilt: false,
  open: false,
  loaded: false,
  loading: false,
  error: "",
  trees: [],
  treeMap: new Map(),
  treesBySector: new Map(),
  summary: { totalTrees: 0, totalSectors: 0, totalHearts: 0, weeklyHearts: 0, weeklyGoal: 50, festivalActive: false },
  myStats: { sentHearts: 0, sentToday: 0, receivedHearts: 0, loaded: false },
  neighbors: new Map(),
  neighborsLoaded: false,
  neighborsBusy: false,
  treasures: [],
  treasuresLoaded: false,
  treasuresBusy: false,
  modal: "",
  festivalNotified: false,
  milestoneToastShown: "",
  loadedSectors: new Set(),
  loadingSectors: new Set(),
  worldSectors: MIN_SECTORS,
  renderedChips: 0,
  tiles: [],
  mountedRange: { min: -1, max: -1 },
  visibleRange: { min: -1, max: -1 },
  primarySector: -1,
  activeSector: 0,
  chipScrolledSector: -1,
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
  selectedStamp: HEART_STAMPS[0].key,
  heartNotes: new Map(),
  heartNotesReq: 0,
  placeBusy: false,
  randomBusy: false,
  dragging: false,
  dragMoved: false,
  dragPointerId: null,
  dragPointerType: "mouse",
  dragStartX: 0,
  dragStartY: 0,
  dragStartPanX: 0,
  dragStartPanY: 0,
  dragLastX: 0,
  dragLastY: 0,
  dragLastT: 0,
  dragVX: 0,
  dragVY: 0,
  pinchActive: false,
  pinchStartDist: 1,
  pinchStartZoom: 1,
  pinchWorldX: 0,
  pinchWorldY: 0,
  lastTapT: 0,
  lastTapX: 0,
  lastTapY: 0,
  vw: 0,
  vh: 0,
  vpLeft: 0,
  vpTop: 0,
  suppressClickUntil: 0,
  toastTimer: 0,
  hintTimer: 0,
  reducedMotion: false,
  apiPromise: null,
  lastTrigger: null,
};

let els = {};

/* 카메라 rAF 루프 · 관성 · 줌 트윈 · 멀티터치 포인터 (DOM 읽기 없이 메모리만 사용) */
let cameraRaf = 0;
let cameraTween = null;
let cameraMomentum = null;
let activePointers = new Map();
let randomToken = 0;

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

/* 받침에 따라 조사(이/가, 을/를)를 자연스럽게 붙입니다. (숫자 끝자리는 한국어 읽기를 따름) */
const DIGIT_BATCHIM = { 0: true, 1: true, 2: false, 3: true, 4: false, 5: false, 6: true, 7: true, 8: true, 9: false };
function josaFor(name, kind) {
  const text = String(name || "").trim();
  const last = text.charCodeAt(text.length - 1);
  let hasBatchim;
  if (last >= 0x30 && last <= 0x39) {
    hasBatchim = Boolean(DIGIT_BATCHIM[last - 0x30]);
  } else if (last >= 0xac00 && last <= 0xd7a3) {
    hasBatchim = (last - 0xac00) % 28 !== 0;
  } else {
    return kind === "subject" ? "이(가)" : "을(를)";
  }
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

/* ---------------- 슬롯 파싱 · 좌표 ---------------- */

function parseSlotId(raw) {
  const text = String(raw || "").trim();
  if (!text) return null;
  let sector = 0;
  let zone = "";
  let num = "";
  let m = text.match(/^s(\d{1,7})_(stone|stream|hill|moon)_([123])$/);
  if (m) {
    sector = Number(m[1]);
    zone = m[2];
    num = m[3];
  } else {
    /* legacy 호환: stone_2 → 0번 섹터 */
    m = text.match(/^(stone|stream|hill|moon)_([123])$/);
    if (!m) return null;
    zone = m[1];
    num = m[2];
  }
  const localKey = `${zone}_${num}`;
  const local = LOCAL_SLOT_BY_KEY.get(localKey);
  if (!local || !Number.isFinite(sector) || sector < 0 || sector >= MAX_SECTORS) return null;
  return {
    sector,
    local,
    localKey,
    slotId: `s${sector}_${localKey}`,
    x: local.x,
    y: local.y,
    zone: local.zone,
    localIdx: local.idx,
  };
}

function slotIdFor(sector, localKey) {
  return `s${sector}_${localKey}`;
}

function worldWidth() {
  return state.worldSectors * SECTOR_W;
}

function absTreeX(tree) {
  return (tree.sector_idx + tree.x_pct / 100) * SECTOR_W;
}

function absTreeY(tree) {
  return (tree.y_pct / 100) * WORLD_H;
}

/* ---------------- 월드 DOM 구성 ---------------- */

function worldTemplate() {
  return `
  <section class="world-overlay hidden" id="forestWorldOverlay" role="dialog" aria-modal="true" aria-labelledby="forestWorldTitle">
    <div class="world-shell" id="worldShell" data-time="day">
      <header class="world-topbar">
        <div class="world-title-wrap">
          <p class="world-eyebrow">TOGETHER FOREST</p>
          <h2 id="forestWorldTitle"><span aria-hidden="true">🌍</span> 모두의 숲</h2>
          <p class="world-sub" id="worldSub">모두의 나무가 함께 자라는 작은 생태계</p>
        </div>
        <div class="world-top-actions">
          <span class="world-time-badge" id="worldTimeBadge" aria-live="polite">☀️ 낮</span>
          <button type="button" class="world-icon-button world-my-tree-button" id="worldMyTreeButton" aria-label="내 나무로 이동"><span aria-hidden="true">🌱</span><b>내 나무로</b></button>
          <button type="button" class="world-icon-button" id="worldZoomOut" aria-label="숲 멀리 보기">−</button>
          <button type="button" class="world-icon-button" id="worldZoomIn" aria-label="숲 가까이 보기">＋</button>
          <button type="button" class="world-icon-button world-close-button" id="worldClose" aria-label="모두의 숲 닫기">×</button>
        </div>
      </header>

      <div class="world-explorer-bar" id="worldExplorerBar">
        <span class="world-total-badge" id="worldTotalBadge" aria-live="polite">🌳 0그루의 숲</span>
        <button type="button" class="world-sector-step" id="worldSectorPrev" aria-label="이전 숲으로">‹</button>
        <div class="world-sector-strip" id="worldSectorStrip" role="group" aria-label="숲 섹터 선택"></div>
        <button type="button" class="world-sector-step" id="worldSectorNext" aria-label="다음 숲으로">›</button>
        <button type="button" class="world-random-button" id="worldRandomButton" aria-label="랜덤 나무 구경"><span aria-hidden="true">🎲</span><b><span class="world-random-long">랜덤 나무 구경</span><span class="world-random-short">랜덤</span></b></button>
      </div>

      <div class="world-eco-bar" id="worldEcoBar" aria-label="숲 소식 · 이웃 · 마음 축제">
        <button type="button" class="world-eco-chip world-neighbor-button" id="worldNeighborButton" aria-haspopup="dialog" aria-controls="worldNeighborModal"><span aria-hidden="true">👥</span><b>이웃</b><em id="worldNeighborCount">0</em></button>
        <button type="button" class="world-eco-chip world-festival-pill" id="worldFestivalPill" aria-haspopup="dialog" aria-controls="worldFestivalModal" aria-label="공동 숲 마음 축제">
          <span class="world-festival-label"><span aria-hidden="true">✨</span> 숲 마음 <b id="worldFestivalCount">0</b>/<span id="worldFestivalGoal">50</span></span>
          <span class="world-festival-track" aria-hidden="true"><i id="worldFestivalFill"></i></span>
        </button>
        <button type="button" class="world-eco-chip world-milestone-chip" id="worldMilestoneButton" aria-haspopup="dialog" aria-controls="worldMilestoneModal"><span aria-hidden="true" id="worldMilestoneIcon">💛</span><b>보낸 마음</b><em id="worldSentCount">0</em></button>
      </div>

      <div class="world-viewport" id="worldViewport" tabindex="0" aria-label="모두의 숲 캔버스. 끌어서 둘러보고, 나무를 눌러 관찰할 수 있어요.">
        <div class="world-backdrop" aria-hidden="true">
          <div class="world-sky">
            <span class="world-sky-glow"></span>
            <span class="world-sun"></span>
            <span class="world-moon"></span>
            <span class="world-stars" id="worldStars"></span>
          </div>
          <div class="world-clouds" id="worldClouds"></div>
          <div class="world-aurora" id="worldAurora" aria-hidden="true"><i></i><i></i><i></i></div>
          <div class="world-festival-fireflies" id="worldFestivalFireflies" aria-hidden="true"></div>
        </div>
        <div class="world-stage" id="worldStage" data-time="day" style="width:${MIN_SECTORS * SECTOR_W}px">
          <div class="world-sectors" id="worldSectors"></div>
        </div>
        <div class="world-tint" aria-hidden="true"></div>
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

      <div class="world-hint" id="worldHint">끌어서 둘러보고, 나무를 눌러 인사해 보세요 · 옆으로 끌면 다음 숲</div>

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
          <div><span aria-hidden="true">💛</span><b id="worldCardCheers"></b><small>받은 마음</small></div>
        </div>
        <div class="world-card-neighbor-wrap" id="worldCardNeighborWrap" hidden>
          <button type="button" class="world-card-neighbor" id="worldCardNeighbor" aria-pressed="false">🤝 이웃 추가</button>
        </div>
        <div class="world-card-milestones" id="worldCardMilestones" hidden></div>
        <div class="world-card-decos-wrap">
          <p class="world-card-decos-title">대표 장식</p>
          <div class="world-card-decos" id="worldCardDecos"></div>
        </div>
        <div class="world-heart-compose" id="worldHeartCompose">
          <p class="world-heart-title"><span aria-hidden="true">💛</span> 마음 남기기</p>
          <div class="world-heart-stamps" id="worldCardStamps" role="group" aria-label="마음 스탬프 고르기">
            ${HEART_STAMPS.map((stamp) => `<button type="button" class="world-heart-stamp${stamp.key === state.selectedStamp ? " is-selected" : ""}" data-heart-stamp="${stamp.key}" aria-pressed="${stamp.key === state.selectedStamp}"><span aria-hidden="true">${stamp.icon}</span><b>${stamp.label}</b></button>`).join("")}
          </div>
          <label class="world-heart-note-label" for="worldCardNote">짧은 한마디 <small>선택 · 최대 40자</small></label>
          <div class="world-heart-note-wrap">
            <input type="text" id="worldCardNote" class="world-heart-note" maxlength="40" placeholder="전하고 싶은 한마디를 남겨 보세요" autocomplete="off" enterkeyhint="send" />
            <span class="world-heart-count" id="worldCardNoteCount" aria-hidden="true">0/40</span>
          </div>
          <button type="button" class="world-card-cheer" id="worldCardCheer">💛 마음 남기기</button>
        </div>
        <div class="world-card-actions" id="worldCardActions">
          <button type="button" class="world-card-move" id="worldCardMove">🌱 내 나무 옮겨 심기</button>
        </div>
        <div class="world-heart-notes" id="worldHeartNotesWrap">
          <p class="world-heart-notes-title" id="worldCardNotesTitle"><span aria-hidden="true">💛</span> 이 나무에 모인 마음들</p>
          <ul class="world-heart-notes-list" id="worldCardNotes" aria-live="polite"></ul>
          <p class="world-heart-notes-empty" id="worldCardNotesEmpty" hidden>아직 도착한 마음이 없어요.</p>
        </div>
        <p class="world-card-foot" id="worldCardFoot">마음 기록 본문은 보이지 않아요. 정원 이름·나무 단계·일수·기분 성향만 함께해요.</p>
      </aside>

      <div class="world-modal hidden" id="worldNeighborModal" role="dialog" aria-modal="true" aria-labelledby="worldNeighborTitle">
        <div class="world-modal-card">
          <button type="button" class="world-modal-close" id="worldNeighborClose" aria-label="내 이웃 닫기">×</button>
          <p class="world-modal-kicker">MY NEIGHBORS</p>
          <h3 class="world-modal-title" id="worldNeighborTitle"><span aria-hidden="true">👥</span> 내 이웃</h3>
          <p class="world-modal-desc">이웃의 나무로 바로 찾아갈 수 있어요. 서로 이웃이면 💛 맞이웃!</p>
          <ul class="world-neighbor-list" id="worldNeighborList"></ul>
          <p class="world-neighbor-empty hidden" id="worldNeighborEmpty">아직 이웃이 없어요. 마음에 드는 나무 카드에서 「🤝 이웃 추가」를 눌러 보세요.</p>
        </div>
      </div>

      <div class="world-modal hidden" id="worldMilestoneModal" role="dialog" aria-modal="true" aria-labelledby="worldMilestoneTitle">
        <div class="world-modal-card">
          <button type="button" class="world-modal-close" id="worldMilestoneClose" aria-label="마음 보상 닫기">×</button>
          <p class="world-modal-kicker">HEART MILESTONES</p>
          <h3 class="world-modal-title" id="worldMilestoneTitle"><span aria-hidden="true">💛</span> 마음 나누기 보상</h3>
          <p class="world-modal-desc" id="worldMilestoneDesc"></p>
          <ul class="world-milestone-list" id="worldMilestoneList"></ul>
          <p class="world-modal-note">작업실 포인트를 연동하면 마음을 남길 때마다 +3P(하루 최대 5번)가 함께 쌓여요.</p>
        </div>
      </div>

      <div class="world-modal hidden" id="worldFestivalModal" role="dialog" aria-modal="true" aria-labelledby="worldFestivalTitle">
        <div class="world-modal-card">
          <button type="button" class="world-modal-close" id="worldFestivalClose" aria-label="공동 숲 마음 축제 닫기">×</button>
          <p class="world-modal-kicker">FOREST HEART FESTIVAL</p>
          <h3 class="world-modal-title" id="worldFestivalTitle"><span aria-hidden="true">✨</span> 공동 숲 마음 축제</h3>
          <div id="worldFestivalBody"></div>
        </div>
      </div>

      <div class="world-toast hidden" id="worldToast" role="status" aria-live="polite"></div>
    </div>
  </section>`;
}

/* ---------------- 배경: 하늘 · 구름 · 별 (화면 고정) ---------------- */

function buildBackdrop() {
  if (state.backdropBuilt) return;

  if (els.stars) {
    const rnd = seeded(20261221);
    let html = "";
    for (let i = 0; i < 46; i += 1) {
      const x = (rnd() * 100).toFixed(2);
      const y = (rnd() * 44).toFixed(2);
      const size = (1.6 + rnd() * 2.8).toFixed(2);
      const delay = (rnd() * 5).toFixed(2);
      html += `<i style="left:${x}%;top:${y}%;width:${size}px;height:${size}px;animation-delay:-${delay}s"></i>`;
    }
    els.stars.innerHTML = html;
  }

  if (els.clouds) {
    const defs = [
      { top: 9, scale: 1.15, dur: 150, delay: -20, op: 0.9 },
      { top: 17, scale: 0.8, dur: 190, delay: -80, op: 0.78 },
      { top: 25, scale: 1.35, dur: 230, delay: -130, op: 0.72 },
      { top: 33, scale: 0.68, dur: 175, delay: -50, op: 0.62 },
      { top: 6, scale: 0.92, dur: 210, delay: -160, op: 0.8 },
    ];
    els.clouds.innerHTML = defs.map((d) =>
      `<span class="world-cloud" style="top:${d.top}%;--scale:${d.scale};--dur:${d.dur}s;--delay:${d.delay}s;--op:${d.op}"><i></i><i></i><i></i></span>`
    ).join("");
  }

  if (els.festivalFireflies) {
    const rnd = seeded(50722);
    let html = "";
    for (let i = 0; i < 16; i += 1) {
      const x = (6 + rnd() * 88).toFixed(2);
      const y = (34 + rnd() * 52).toFixed(2);
      const dur = (3.2 + rnd() * 2.8).toFixed(2);
      const delay = (rnd() * 4).toFixed(2);
      html += `<span style="left:${x}%;top:${y}%;--dur:${dur}s;--delay:-${delay}s"></span>`;
    }
    els.festivalFireflies.innerHTML = html;
  }

  state.backdropBuilt = true;
}

/* ---------------- 섹터 타일 배경 마크업 (이음새 없는 주기 타일) ---------------- */

function buildFarMarkup() {
  return `
    <svg class="world-svg world-far-svg" viewBox="0 0 3200 1700" preserveAspectRatio="none" aria-hidden="true">
      <path class="wf-far-1" d="M0 720 C 160 660 320 566 490 664 C 650 568 830 520 1010 640 C 1180 540 1370 480 1570 600 C 1740 510 1920 500 2110 618 C 2280 528 2470 496 2660 604 C 2860 590 3040 780 3200 720 L3200 1120 L0 1120 Z"/>
      <path class="wf-far-2" d="M0 820 C 180 760 360 710 560 750 C 780 680 1000 650 1220 730 C 1440 660 1680 650 1900 720 C 2120 655 2360 660 2580 735 C 2700 690 3020 880 3200 820 L3200 1180 L0 1180 Z"/>
      <path class="wf-far-3" d="M0 910 C 200 860 420 830 660 866 C 940 806 1220 806 1500 862 C 1820 800 2120 810 2420 858 C 2720 800 3000 960 3200 910 L3200 1220 L0 1220 Z"/>
    </svg>`;
}

function buildMidMarkup(sfx) {
  const rnd = seeded(8821);
  let tufts = "";
  for (let i = 0; i < 70; i += 1) {
    const x = (20 + rnd() * 3160).toFixed(0);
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
  return `
    <svg class="world-svg world-mid-svg" viewBox="0 0 3200 1700" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="wfGroundGrad${sfx}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="var(--wf-ground-1)"/>
          <stop offset="0.55" stop-color="var(--wf-ground-2)"/>
          <stop offset="1" stop-color="var(--wf-ground-3)"/>
        </linearGradient>
        <linearGradient id="wfStreamGrad${sfx}" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="var(--wf-stream-1)"/>
          <stop offset="1" stop-color="var(--wf-stream-2)"/>
        </linearGradient>
        <linearGradient id="wfPathGrad${sfx}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="var(--wf-path-1)"/>
          <stop offset="1" stop-color="var(--wf-path-2)"/>
        </linearGradient>
        <radialGradient id="wfSunPool${sfx}" cx="50%" cy="50%" r="50%">
          <stop offset="0" stop-color="var(--wf-sunpool)" stop-opacity="0.85"/>
          <stop offset="1" stop-color="var(--wf-sunpool)" stop-opacity="0"/>
        </radialGradient>
        <radialGradient id="wfMoonPool${sfx}" cx="50%" cy="50%" r="50%">
          <stop offset="0" stop-color="var(--wf-moonpool)" stop-opacity="0.8"/>
          <stop offset="1" stop-color="var(--wf-moonpool)" stop-opacity="0"/>
        </radialGradient>
        <linearGradient id="wfFrontShade${sfx}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="var(--wf-shade)" stop-opacity="0"/>
          <stop offset="1" stop-color="var(--wf-shade)" stop-opacity="0.34"/>
        </linearGradient>
      </defs>

      <!-- 중경 앞쪽 언덕 능선 (섹터 경계 y·접선이 이어지는 주기 곡선) -->
      <path class="wf-hill-soft" d="M0 880 C 340 836 700 890 1070 862 C 1460 832 1820 884 2240 854 C 2600 834 2860 924 3200 880 L3200 1700 L0 1700 Z"/>
      <path fill="url(#wfGroundGrad${sfx})" d="M0 950 C 380 902 720 950 1080 930 C 1460 908 1820 946 2240 922 C 2620 900 2820 998 3200 950 L3200 1700 L0 1700 Z"/>

      <!-- 뒤쪽 덤불 실루엣 (양끝 반쪽 덤불이 섹터 경계에서 하나로 이어짐) -->
      <g class="wf-bushes" opacity="0.72">
        <ellipse cx="0" cy="900" rx="150" ry="50"/><ellipse cx="430" cy="884" rx="130" ry="44"/>
        <ellipse cx="760" cy="912" rx="190" ry="50"/><ellipse cx="1440" cy="900" rx="210" ry="54"/>
        <ellipse cx="1930" cy="884" rx="170" ry="48"/><ellipse cx="2300" cy="906" rx="150" ry="44"/>
        <ellipse cx="2680" cy="890" rx="190" ry="52"/><ellipse cx="3200" cy="900" rx="150" ry="50"/>
      </g>

      <!-- 햇살 언덕 빛무리 -->
      <ellipse cx="2000" cy="1060" rx="520" ry="190" fill="url(#wfSunPool${sfx})"/>
      <!-- 달빛 숲 빛무리 -->
      <ellipse cx="2840" cy="1030" rx="360" ry="200" fill="url(#wfMoonPool${sfx})"/>

      <!-- 달빛 숲 뒤편 나무 그늘 (둥근 수채화 실루엣) -->
      <g class="wf-moon-grove">
        <ellipse cx="2660" cy="846" rx="88" ry="70"/><rect x="2650" y="846" width="18" height="70" rx="8"/>
        <ellipse cx="2850" cy="812" rx="110" ry="84"/><rect x="2838" y="820" width="22" height="86" rx="9"/>
        <ellipse cx="3040" cy="838" rx="96" ry="76"/><rect x="3028" y="838" width="20" height="78" rx="8"/>
        <ellipse cx="3120" cy="870" rx="64" ry="56"/><rect x="3110" y="862" width="16" height="66" rx="7"/>
      </g>

      <!-- 개울가: 물길 + 반짝임 -->
      <path d="M1008 836 C 1120 940 1250 1022 1150 1162 C 1062 1290 1220 1420 1120 1700" fill="none" stroke="var(--wf-bank)" stroke-width="164" stroke-linecap="round" opacity="0.5"/>
      <path d="M1008 836 C 1120 940 1250 1022 1150 1162 C 1062 1290 1220 1420 1120 1700" fill="none" stroke="url(#wfStreamGrad${sfx})" stroke-width="112" stroke-linecap="round"/>
      <path class="wf-stream-shine" d="M1008 836 C 1120 940 1250 1022 1150 1162 C 1062 1290 1220 1420 1120 1700" fill="none" stroke="rgba(255,255,255,0.62)" stroke-width="10" stroke-linecap="round" stroke-dasharray="36 120"/>
      <g class="wf-sparkles">${sparkles}</g>

      <!-- 돌길 뜰: 구불구불한 흙길과 디딤돌 -->
      <path d="M420 856 C 248 966 566 1086 358 1236 C 198 1358 362 1506 118 1700" fill="none" stroke="var(--wf-bank)" stroke-width="168" stroke-linecap="round" opacity="0.42"/>
      <path d="M420 856 C 248 966 566 1086 358 1236 C 198 1358 362 1506 118 1700" fill="none" stroke="url(#wfPathGrad${sfx})" stroke-width="128" stroke-linecap="round"/>
      <g class="wf-stepping-stones">${stones}</g>

      <!-- 햇살 언덕 둥근 능선 -->
      <path class="wf-hill-crown" d="M1610 1030 C 1760 906 2190 900 2360 1008 C 2230 1090 1730 1098 1610 1030 Z"/>

      <!-- 풀 숨결과 들꽃 -->
      <g class="wf-tufts">${tufts}</g>
      <g class="wf-flowers">${flowerDots}</g>

      <!-- 앞쪽 그늘 -->
      <rect x="0" y="1420" width="3200" height="280" fill="url(#wfFrontShade${sfx})"/>
    </svg>`;
}

function buildPropsMarkup(sfx) {
  const rnd = seeded(20261222);

  const flowerKinds = ["pink", "cream", "yellow", "lilac"];
  const flowerUses = [];
  const addFlowerPatch = (cx, cy, rx, ry, count) => {
    for (let i = 0; i < count; i += 1) {
      const angle = rnd() * Math.PI * 2;
      const radius = Math.sqrt(rnd());
      const x = cx + Math.cos(angle) * rx * radius;
      const y = cy + Math.sin(angle) * ry * radius;
      const s = 0.68 + rnd() * 0.62;
      const kind = flowerKinds[Math.floor(rnd() * flowerKinds.length)];
      flowerUses.push(`<use href="#wf-flower-${kind}${sfx}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${s.toFixed(2)})"/>`);
    }
  };
  // 햇살 언덕 꽃밭 (앞쪽 풀밭 + 능선 뒤편)
  addFlowerPatch(1660, 1210, 120, 38, 16);
  addFlowerPatch(2260, 1280, 120, 40, 16);
  addFlowerPatch(1940, 1450, 160, 46, 20);
  addFlowerPatch(2300, 1450, 130, 42, 14);
  addFlowerPatch(1700, 1460, 130, 40, 12);
  addFlowerPatch(1715, 985, 130, 34, 12);
  addFlowerPatch(2260, 1010, 115, 30, 10);
  addFlowerPatch(2075, 975, 95, 26, 8);

  const flowerDef = (id, colorVar) => `
      <g id="wf-flower-${id}${sfx}">
        <path class="wf-flower-stem" d="M0 0 C -1.5 -9 1.5 -17 0 -26"/>
        <g fill="var(${colorVar})" stroke="rgba(255,255,255,0.45)" stroke-width="1">
          <circle cx="-5.2" cy="-29" r="4.8"/><circle cx="5.2" cy="-29" r="4.8"/><circle cx="0" cy="-35" r="5"/>
          <circle cx="-3.8" cy="-23.5" r="4.2"/><circle cx="3.8" cy="-23.5" r="4.2"/>
        </g>
        <circle fill="var(--wf-flower-core)" cx="0" cy="-29" r="3.2"/>
      </g>`;

  // 개울 위 징검다리
  const streamStones = [[1036, 1238, 26, 13], [1078, 1252, 28, 14], [1122, 1258, 30, 15], [1166, 1250, 28, 14], [1206, 1234, 25, 12]];
  const streamStonesHtml = streamStones.map(([x, y, rx, ry]) =>
    `<g class="wf-stream-stone" transform="translate(${x} ${y})"><ellipse class="wf-stone-ripple" cx="0" cy="3" rx="${rx + 8}" ry="${ry + 4}"/><ellipse class="wf-stone-body" cx="0" cy="0" rx="${rx}" ry="${ry}"/><ellipse class="wf-stone-highlight" cx="${(-rx * 0.22).toFixed(1)}" cy="${(-ry * 0.28).toFixed(1)}" rx="${(rx * 0.58).toFixed(1)}" ry="${(ry * 0.46).toFixed(1)}"/></g>`
  ).join("");

  // 개울 물결 반짝임
  const streamGlints = [[1062, 1085], [1190, 1160], [1078, 1326], [1176, 1412], [1058, 1500], [1196, 1560], [1072, 1640], [1140, 925], [1222, 1005], [1136, 1092]];
  const glintsHtml = streamGlints.map(([x, y], i) =>
    `<ellipse class="wf-prop-sparkle" cx="${x}" cy="${y}" rx="${(10 + (i % 3) * 5).toFixed(0)}" ry="${(3 + (i % 2) * 1.6).toFixed(1)}" style="animation-delay:-${(i * 0.6).toFixed(1)}s"/>`
  ).join("");

  return `
    <svg class="world-svg world-props-svg" viewBox="0 0 3200 1700" aria-hidden="true">
      <defs>
        <radialGradient id="wfLampGlow${sfx}" cx="50%" cy="50%" r="50%">
          <stop offset="0" stop-color="var(--wf-lamp-glow)" stop-opacity="0.95"/>
          <stop offset="0.55" stop-color="var(--wf-lamp-glow)" stop-opacity="0.45"/>
          <stop offset="1" stop-color="var(--wf-lamp-glow)" stop-opacity="0"/>
        </radialGradient>
        <radialGradient id="wfMushGlow${sfx}" cx="50%" cy="50%" r="50%">
          <stop offset="0" stop-color="var(--wf-mush-glow)" stop-opacity="0.9"/>
          <stop offset="0.6" stop-color="var(--wf-mush-glow)" stop-opacity="0.38"/>
          <stop offset="1" stop-color="var(--wf-mush-glow)" stop-opacity="0"/>
        </radialGradient>
        <radialGradient id="wfMoonMist${sfx}" cx="50%" cy="50%" r="50%">
          <stop offset="0" stop-color="var(--wf-mist)" stop-opacity="0.46"/>
          <stop offset="0.55" stop-color="var(--wf-mist)" stop-opacity="0.18"/>
          <stop offset="1" stop-color="var(--wf-mist)" stop-opacity="0"/>
        </radialGradient>
        ${flowerDef("pink", "--wf-flower-2")}
        ${flowerDef("cream", "--wf-flower-1")}
        ${flowerDef("yellow", "--wf-flower-3")}
        ${flowerDef("lilac", "--wf-flower-4")}
        <g id="wfLantern${sfx}">
          <circle class="wf-lamp-glow" cx="0" cy="-60" r="82" fill="url(#wfLampGlow${sfx})"/>
          <ellipse class="wf-prop-shadow" cx="2" cy="2" rx="22" ry="7"/>
          <rect class="wf-wood-dark" x="-5" y="-48" width="10" height="48" rx="4"/>
          <rect x="-15" y="-80" width="30" height="30" rx="8" fill="var(--wf-lamp)" stroke="var(--wf-wood-dark)" stroke-width="2.5"/>
          <circle cx="0" cy="-65" r="8" fill="#fffbe6" opacity="0.9"/>
          <path class="wf-wood-dark" d="M-22 -80 L0 -97 L22 -80 Z"/>
          <circle class="wf-wood-dark" cx="0" cy="-99" r="3.5"/>
          <ellipse class="wf-prop-shadow" cx="0" cy="1" rx="17" ry="5"/>
        </g>
        <g id="wfMushroomLamp${sfx}">
          <circle class="wf-lamp-glow" cx="0" cy="-44" r="90" fill="url(#wfMushGlow${sfx})"/>
          <ellipse class="wf-prop-shadow" cx="0" cy="2" rx="46" ry="10"/>
          <path class="wf-mush-stem" d="M-6 0 C -5 -18 -7 -30 -4 -42 L 8 -42 C 10 -28 8 -14 10 0 Z"/>
          <path class="wf-mush-cap" d="M-30 -42 C -30 -66 -14 -78 2 -78 C 18 -78 34 -66 34 -42 C 22 -48 10 -46 2 -42 C -8 -46 -20 -48 -30 -42 Z"/>
          <circle class="wf-mush-dot" cx="-8" cy="-58" r="4.5"/><circle class="wf-mush-dot" cx="12" cy="-64" r="5"/><circle class="wf-mush-dot" cx="22" cy="-52" r="3.5"/>
          <path class="wf-mush-stem" d="M-34 -4 C -33 -14 -34 -20 -32 -26 L -22 -26 C -20 -18 -21 -10 -20 -4 Z"/>
          <path class="wf-mush-cap2" d="M-50 -26 C -50 -42 -40 -48 -30 -48 C -20 -48 -10 -42 -10 -26 C -18 -31 -24 -29 -30 -26 C -38 -29 -44 -30 -50 -26 Z"/>
          <path class="wf-mush-stem" d="M26 -3 C 27 -11 26 -16 28 -21 L 35 -21 C 36 -15 35 -9 36 -3 Z"/>
          <path class="wf-mush-cap2" d="M16 -21 C 16 -33 23 -38 31 -38 C 39 -38 46 -33 46 -21 C 40 -25 35 -23 31 -21 C 25 -23 21 -24 16 -21 Z"/>
          <path class="wf-prop-grass" d="M-52 2 q -4 -12 -8 -18 M-48 2 q 2 -12 6 -16 M44 2 q 4 -12 8 -16 M40 2 q -2 -10 -6 -14"/>
        </g>
        <g id="wfBench${sfx}">
          <ellipse class="wf-prop-shadow" cx="0" cy="4" rx="80" ry="12"/>
          <rect class="wf-wood-dark" x="-60" y="-22" width="9" height="26" rx="3"/>
          <rect class="wf-wood-dark" x="51" y="-22" width="9" height="26" rx="3"/>
          <rect class="wf-wood-dark" x="-64" y="-58" width="8" height="26" rx="3"/>
          <rect class="wf-wood-dark" x="56" y="-58" width="8" height="26" rx="3"/>
          <rect class="wf-bench" x="-72" y="-86" width="144" height="30" rx="8" stroke="var(--wf-wood-dark)" stroke-width="2.5"/>
          <path class="wf-wood-mark" d="M-62 -76 H62 M-62 -66 H62"/>
          <rect class="wf-bench" x="-74" y="-38" width="148" height="17" rx="6" stroke="var(--wf-wood-dark)" stroke-width="2.5"/>
          <path class="wf-wood-mark" d="M-66 -30 H66"/>
        </g>
        <g id="wfReeds${sfx}">
          <path class="wf-reed-stem" d="M0 0 C -2 -26 -4 -48 -6 -70 M7 0 C 8 -24 10 -44 10 -64 M-8 0 C -10 -20 -14 -36 -18 -52 M15 0 C 18 -18 21 -34 24 -46"/>
          <ellipse class="wf-reed-head" cx="-6" cy="-74" rx="4.2" ry="12" transform="rotate(-8 -6 -74)"/>
          <ellipse class="wf-reed-head" cx="10" cy="-68" rx="4" ry="11" transform="rotate(4 10 -68)"/>
          <path class="wf-reed-leaf" d="M0 0 C 14 -10 22 -16 30 -18 M-4 0 C -16 -8 -24 -12 -32 -14"/>
        </g>
      </defs>

      <!-- 달빛 숲: 은은한 안개 (타일 경계 안에서 0으로 사라지는 타원) -->
      <ellipse class="wf-mist" cx="2820" cy="1130" rx="380" ry="240" fill="url(#wfMoonMist${sfx})"/>
      <ellipse class="wf-mist" cx="2760" cy="1420" rx="400" ry="170" fill="url(#wfMoonMist${sfx})" opacity="0.75"/>
      <ellipse class="wf-mist" cx="2780" cy="1105" rx="420" ry="95" fill="url(#wfMoonMist${sfx})" opacity="0.55"/>

      <!-- ===== 돌길 뜰: 나무 이정표 · 등불 ===== -->
      <g class="wf-prop wf-signpost" transform="translate(540 1012)">
        <ellipse class="wf-prop-shadow" cx="4" cy="2" rx="30" ry="9"/>
        <path class="wf-prop-grass" d="M-22 2 q -5 -14 -10 -22 M-15 3 q 2 -14 5 -20 M20 2 q 5 -13 10 -19"/>
        <rect class="wf-wood-dark" x="-7" y="-112" width="14" height="114" rx="6"/>
        <circle class="wf-wood-light" cx="0" cy="-114" r="9"/>
        <path class="wf-wood-light" d="M-74 -106 L-16 -106 Q-8 -106 -8 -98 L-8 -90 Q-8 -82 -16 -82 L-74 -82 L-90 -94 Z"/>
        <path class="wf-wood-mark" d="M-72 -98 H-28 M-64 -90 H-38"/>
        <path class="wf-wood-light" d="M16 -74 L70 -74 Q78 -74 78 -66 L78 -58 Q78 -50 70 -50 L16 -50 L0 -62 Z"/>
        <path class="wf-wood-mark" d="M24 -66 H60 M32 -58 H54"/>
      </g>
      <use href="#wfLantern${sfx}" transform="translate(668 1322) scale(0.92)"/>
      <use href="#wfLantern${sfx}" transform="translate(176 1382) scale(0.84)"/>

      <!-- ===== 개울가: 징검다리 · 물결 반짝임 · 갈대 ===== -->
      <g class="wf-stream-stones">${streamStonesHtml}</g>
      <g class="wf-prop-sparkles">${glintsHtml}</g>
      <use href="#wfReeds${sfx}" transform="translate(1010 1190) scale(0.95)"/>
      <use href="#wfReeds${sfx}" transform="translate(1228 1440) scale(1.05)"/>
      <use href="#wfReeds${sfx}" transform="translate(1015 1420) scale(0.85)"/>

      <!-- ===== 햇살 언덕: 꽃밭 · 나무 벤치 ===== -->
      <g class="wf-flower-field">${flowerUses.join("")}</g>
      <use href="#wfBench${sfx}" transform="translate(1775 1300)"/>

      <!-- ===== 달빛 숲: 버섯등 ===== -->
      <use href="#wfMushroomLamp${sfx}" transform="translate(2465 1220) scale(0.95)"/>
      <use href="#wfMushroomLamp${sfx}" transform="translate(2845 1215) scale(0.88)"/>
      <use href="#wfMushroomLamp${sfx}" transform="translate(2705 1435) scale(1.05)"/>
      <use href="#wfMushroomLamp${sfx}" transform="translate(3008 1310) scale(0.92)"/>
      <use href="#wfMushroomLamp${sfx}" transform="translate(3090 1408) scale(0.95)"/>
    </svg>`;
}

function buildForegroundMarkup() {
  const rnd = seeded(5541);
  let clusters = "";
  const clusterCount = 26;
  for (let i = 0; i < clusterCount; i += 1) {
    const baseX = 120 + (i / clusterCount) * 2960 + rnd() * 40;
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
  return `
    <svg class="world-svg world-foreground-svg" viewBox="0 0 3200 300" preserveAspectRatio="none" aria-hidden="true">
      <g class="wf-blades">${clusters}</g>
      <path class="wf-foreground-band" d="M0 300 L0 236 C 180 214 320 262 520 240 C 760 214 960 258 1220 234 C 1480 212 1700 258 1960 230 C 2240 206 2460 252 2720 228 C 2860 218 3020 258 3200 236 L3200 300 Z"/>
    </svg>`;
}

function crittersMarkup() {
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

  return `
      <div class="world-birds">${birdsHtml}</div>
      <div class="world-butterflies">${butterfliesHtml}</div>
      <div class="world-fireflies">${firefliesHtml}</div>`;
}

function animalsMarkup() {
  // 산책 경로는 left 대신 transform으로 움직여 레이아웃 리플로우를 없앱니다.
  return ANIMALS.map((a) => {
    const fromPx = ((parseFloat(a.from) / 100) * SECTOR_W).toFixed(1);
    const toPx = ((parseFloat(a.to) / 100) * SECTOR_W).toFixed(1);
    return `<span class="world-animal-route world-animal-${a.key}" style="--from-px:${fromPx}px;--to-px:${toPx}px;top:${a.y}%;--size:${a.size}px;--dur:${a.dur}s;--delay:${a.delay}s" aria-label="${escapeHtml(a.label)}"><span class="world-animal-body"><img src="${a.asset}" alt="" draggable="false" loading="lazy"></span></span>`;
  }).join("");
}

/* ---------------- 섹터 타일 풀(가상화) ---------------- */

function tileInnerHtml(tileIndex) {
  const sfx = `-t${tileIndex}`;
  return `
    <div class="world-far world-sector-far" aria-hidden="true">${buildFarMarkup()}</div>
    <div class="world-mid world-sector-mid" aria-hidden="true">${buildMidMarkup(sfx)}</div>
    <div class="world-props world-sector-props" aria-hidden="true">${buildPropsMarkup(sfx)}</div>
    <div class="world-sector-animals" aria-hidden="true">${animalsMarkup()}</div>
    <div class="world-entities world-sector-entities"></div>
    <div class="world-sector-critters" aria-hidden="true">${crittersMarkup()}</div>
    <div class="world-foreground world-sector-foreground" aria-hidden="true">${buildForegroundMarkup()}</div>`;
}

function ensureTilePool() {
  if (!els.sectors) return;
  const { vw, vh } = viewportSize();
  const { vh: measuredH } = { vh };
  const minZoom = Math.max(0.42, Math.min(1, Math.max(vw / (MIN_SECTORS * SECTOR_W), measuredH / WORLD_H)));
  const visibleSpan = Math.ceil((vw / Math.max(0.42, minZoom)) / SECTOR_W) + 1;
  const needed = clamp(visibleSpan + 3, 4, 7);
  while (state.tiles.length < needed) {
    const index = state.tiles.length;
    const tile = document.createElement("div");
    tile.className = "world-sector is-parked";
    tile.dataset.tile = String(index);
    tile.dataset.sector = "";
    tile.innerHTML = tileInnerHtml(index);
    tile.entitiesEl = tile.querySelector(".world-sector-entities");
    els.sectors.appendChild(tile);
    state.tiles.push(tile);
  }
}

function visibleSectorRange() {
  const zoom = state.zoom || 0.7;
  const vw = state.vw || window.innerWidth || 390;
  const left = (-state.panX) / zoom;
  const right = (vw - state.panX) / zoom;
  const min = Math.max(0, Math.floor(left / SECTOR_W));
  const max = Math.min(state.worldSectors - 1, Math.max(0, Math.floor((right - 0.5) / SECTOR_W)));
  return { min, max };
}

function currentSector() {
  const { vw } = viewportSize();
  const worldX = (vw / 2 - state.panX) / state.zoom;
  return clamp(Math.floor(worldX / SECTOR_W), 0, state.worldSectors - 1);
}

function currentLocalXPct() {
  const { vw } = viewportSize();
  const worldX = clamp((vw / 2 - state.panX) / state.zoom, 0, Math.max(1, worldWidth() - 1));
  const local = worldX % SECTOR_W;
  return (local / SECTOR_W) * 100;
}

function assignTile(tile, sector) {
  tile.dataset.sector = String(sector);
  tile.style.transform = `translate3d(${sector * SECTOR_W}px, 0, 0)`;
  if (tile.entitiesEl) renderSectorEntities(sector, tile.entitiesEl);
}

function parkTile(tile) {
  tile.dataset.sector = "";
  tile.classList.add("is-parked");
  tile.classList.remove("is-live", "is-primary");
  if (tile.entitiesEl) tile.entitiesEl.replaceChildren();
}

function syncSectorTiles() {
  if (!els.sectors || !state.tiles.length || !state.loaded) return;
  const vis = visibleSectorRange();
  const mountMin = Math.max(0, vis.min - 1);
  const mountMax = Math.min(state.worldSectors - 1, vis.max + 1);
  const { vw } = viewportSize();
  const centerX = (vw / 2 - state.panX) / state.zoom;
  const primary = clamp(Math.floor(centerX / SECTOR_W), 0, state.worldSectors - 1);

  if (
    state.mountedRange.min === mountMin && state.mountedRange.max === mountMax
    && state.visibleRange.min === vis.min && state.visibleRange.max === vis.max
    && state.primarySector === primary
  ) return;

  const needed = new Set();
  for (let k = mountMin; k <= mountMax; k += 1) needed.add(k);

  const keep = new Map();
  const free = [];
  state.tiles.forEach((tile) => {
    const k = Number(tile.dataset.sector);
    if (tile.dataset.sector !== "" && Number.isInteger(k) && needed.has(k) && !keep.has(k)) keep.set(k, tile);
    else free.push(tile);
  });

  for (let k = mountMin; k <= mountMax; k += 1) {
    if (keep.has(k)) continue;
    const tile = free.shift();
    if (tile) keep.set(k, tile);
  }

  const keptTiles = new Map();
  keep.forEach((tile, k) => {
    keptTiles.set(tile, k);
    if (tile.dataset.sector !== String(k)) {
      assignTile(tile, k);
    } else if (tile.entitiesEl && !tile.entitiesEl.childElementCount && sectorTrees(k).length) {
      // 데이터가 늦게 도착했을 때 이미 배정된 타일의 나무를 채웁니다.
      renderSectorEntities(k, tile.entitiesEl);
    }
  });

  state.tiles.forEach((tile) => {
    if (keptTiles.has(tile)) {
      const k = keptTiles.get(tile);
      const live = k >= vis.min && k <= vis.max;
      tile.classList.remove("is-parked");
      tile.classList.toggle("is-live", live);
      tile.classList.toggle("is-primary", k === primary);
    } else {
      parkTile(tile);
    }
  });

  state.mountedRange = { min: mountMin, max: mountMax };
  state.visibleRange = { min: vis.min, max: vis.max };
  state.primarySector = primary;

  ensureSectorsLoaded(mountMin, mountMax);
  updateActiveSectorChip(primary, false);
}

function sectorTrees(sector) {
  return state.treesBySector.get(sector) || [];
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

function loveSparklesMarkup(tier, seed) {
  if (!tier || !tier.key) return "";
  const count = Math.min(5, 1 + tier.key);
  const rnd = seeded((Number(seed) || 1) + tier.key * 97);
  let html = "";
  for (let i = 0; i < count; i += 1) {
    const left = (rnd() * 76 - 38).toFixed(1);
    const top = (rnd() * 26 - 34).toFixed(1);
    const delay = (rnd() * 4).toFixed(2);
    const dur = (4.2 + rnd() * 2.4).toFixed(2);
    const drift = (rnd() * 30 - 15).toFixed(0);
    const glyph = tier.key >= 4 ? "✦" : tier.key >= 3 ? "❀" : tier.key >= 2 ? "❁" : "♥";
    html += `<i style="--lx:${left};--ly:${top};--delay:-${delay}s;--dur:${dur}s;--drift:${drift}px">${glyph}</i>`;
  }
  return html;
}

function buildTreeElement(tree) {
  const trait = traitFor(tree.trait_key, tree.trait_label);
  const stage = stageFor(tree.tree_stage);
  const isMe = state.me.loggedIn && tree.user_id === state.me.userId;
  const art = treeArtSize(tree);
  const crownFactor = tree.tree_stage <= 3 ? 0.36 : tree.tree_stage <= 6 ? 0.54 : tree.tree_stage <= 9 ? 0.7 : 0.82;
  const seed = hashString(tree.user_id || tree.slot_id);
  const swayDur = (4.8 + (seed % 20) / 10).toFixed(1);
  const swayDelay = -((seed % 30) / 10).toFixed(1);
  const loveTier = heartTierFor(tree.cheer_count);
  const neighbor = !isMe ? state.neighbors.get(tree.user_id) : null;
  const neighborCls = neighbor ? (neighbor.is_mutual ? " is-neighbor is-mutual-neighbor" : " is-neighbor") : "";
  const neighborMark = neighbor
    ? `<span class="world-tree-neighbor-mark" aria-hidden="true">${neighbor.is_mutual ? "💛 맞이웃" : "🤝 이웃"}</span>`
    : "";
  const neighborTag = neighbor
    ? `<em class="world-tree-neighbor-tag">${neighbor.is_mutual ? "맞이웃" : "이웃"}</em>`
    : "";
  const el = document.createElement("button");
  el.type = "button";
  el.className = `world-tree ${trait.cls} ${loveTier.cls}${isMe ? " is-me" : ""}${neighborCls}${state.selectedUserId === tree.user_id ? " is-selected" : ""}`;
  el.dataset.userId = tree.user_id;
  el.dataset.slotId = tree.slot_id;
  el.dataset.sector = String(tree.sector_idx);
  el.dataset.trait = trait.key;
  el.dataset.loveTier = String(loveTier.key);
  el.style.left = `${tree.x_pct}%`;
  el.style.top = `${tree.y_pct}%`;
  el.style.zIndex = String(Math.round(tree.y_pct * 10));
  el.style.setProperty("--art", `${art}px`);
  el.style.setProperty("--crown-y", `${Math.round(-art * crownFactor)}px`);
  el.style.setProperty("--sway-dur", `${swayDur}s`);
  el.style.setProperty("--sway-delay", `${swayDelay}s`);
  el.setAttribute("aria-label", `${tree.sector_idx + 1}번 숲 · ${tree.garden_name} — ${trait.label}, 마음 ${tree.record_days}일째${isMe ? ", 내 나무" : ""}${neighbor ? (neighbor.is_mutual ? ", 맞이웃" : ", 이웃") : ""}${loveTier.key ? `, 받은 마음 ${Math.round(Number(tree.cheer_count) || 0)}개` : ""}. 눌러서 관찰하기`);
  el.innerHTML = `
    <span class="world-tree-anchor">
    <span class="world-tree-aura" aria-hidden="true"></span>
    <span class="world-tree-glow" aria-hidden="true"></span>
    <span class="world-tree-shadow" aria-hidden="true"></span>
    <span class="world-tree-plate" aria-hidden="true">
      <span class="world-tree-sway">
        <img class="world-tree-sprite" src="${stage.asset}" alt="" draggable="false" decoding="async">
      </span>
    </span>
    <span class="world-tree-particles" aria-hidden="true">${particlesMarkup(tree, trait)}</span>
    <span class="world-tree-love" aria-hidden="true">${loveSparklesMarkup(loveTier, seed)}</span>
    ${neighborMark}
    <span class="world-tree-decos" aria-hidden="true">${decorationsMarkup(tree)}</span>
    <span class="world-tree-tag"><span class="world-tree-tag-trait" aria-hidden="true">${trait.icon}</span><b>${escapeHtml(tree.garden_name)}</b>${isMe ? '<em>내 나무</em>' : ""}${neighborTag}<small>마음 ${Math.max(0, Number(tree.record_days) || 0)}일째</small>${Number(tree.cheer_count) > 0 ? `<span class="world-tree-cheer" data-tree-cheer>💛 ${Number(tree.cheer_count)}</span>` : '<span class="world-tree-cheer" data-tree-cheer hidden></span>'}</span>
    </span>`;
  return el;
}

function buildSlotElement(slot, sector) {
  const el = document.createElement("button");
  el.type = "button";
  el.className = "world-slot";
  el.dataset.slotId = slotIdFor(sector, slot.key);
  el.dataset.zone = slot.zone;
  el.dataset.sector = String(sector);
  el.style.left = `${slot.x}%`;
  el.style.top = `${slot.y}%`;
  el.style.zIndex = String(Math.round(slot.y * 10));
  const zone = ZONES.find((z) => z.key === slot.zone);
  el.setAttribute("aria-label", `${sector + 1}번 숲 ${zone?.label || "숲"}의 빈 자리 — 눌러서 내 나무 심기`);
  el.innerHTML = `
    <span class="world-slot-anchor">
    <span class="world-slot-ring" aria-hidden="true"></span>
    <span class="world-slot-plus" aria-hidden="true">＋</span>
    <span class="world-slot-label">빈 자리</span>
    </span>`;
  return el;
}

function buildTreasureElement(treasure) {
  const meta = TREASURE_KINDS[treasure.kind] || TREASURE_KINDS.golden_acorn;
  const el = document.createElement("button");
  el.type = "button";
  el.className = `world-treasure ${meta.cls}${treasure.claimed_by_me ? " is-claimed" : ""}`;
  el.dataset.treasureKey = treasure.treasure_key;
  el.dataset.kind = treasure.kind;
  el.dataset.sector = String(treasure.sector_idx);
  el.style.left = `${treasure.x_pct}%`;
  el.style.top = `${treasure.y_pct}%`;
  el.style.zIndex = String(Math.round(treasure.y_pct * 10) + 1);
  el.setAttribute("aria-label", `${treasure.claimed_by_me ? "오늘 이미 찾은" : "숨은 보물"} ${treasure.label} — 눌러서 만나기`);
  el.innerHTML = `
    <span class="world-treasure-anchor" aria-hidden="true">
      <span class="world-treasure-glow"></span>
      <span class="world-treasure-spark">✦</span><span class="world-treasure-spark">✧</span><span class="world-treasure-spark">✦</span>
      <span class="world-treasure-icon">${meta.icon}</span>
      <span class="world-treasure-label">${treasure.claimed_by_me ? "찾음 ✓" : "✦ 반짝"}</span>
    </span>`;
  return el;
}

function renderSectorEntities(sector, container) {
  if (!container) return;
  const trees = sectorTrees(sector);
  const occupied = new Set(trees.map((tree) => tree.local_key));
  const items = [];
  trees.forEach((tree) => items.push({ y: Number(tree.y_pct), kind: "tree", tree }));
  LOCAL_SLOTS.forEach((slot) => {
    if (!occupied.has(slot.key)) items.push({ y: slot.y, kind: "slot", slot });
  });
  state.treasures.forEach((treasure) => {
    if (treasure.sector_idx === sector) items.push({ y: Number(treasure.y_pct), kind: "treasure", treasure });
  });
  items.sort((a, b) => a.y - b.y);
  const frag = document.createDocumentFragment();
  items.forEach((item) => {
    if (item.kind === "tree") frag.appendChild(buildTreeElement(item.tree));
    else if (item.kind === "treasure") frag.appendChild(buildTreasureElement(item.treasure));
    else frag.appendChild(buildSlotElement(item.slot, sector));
  });
  container.replaceChildren(frag);
}

function renderMountedEntities() {
  state.tiles.forEach((tile) => {
    const k = Number(tile.dataset.sector);
    if (tile.dataset.sector !== "" && Number.isInteger(k) && tile.entitiesEl) {
      renderSectorEntities(k, tile.entitiesEl);
    }
  });
}

/* 특정 섹터 범위(a..b)에 배정된 타일만 다시 그립니다. (불필요한 전체 재렌더 방지) */
function renderTileSectors(a, b) {
  state.tiles.forEach((tile) => {
    const k = Number(tile.dataset.sector);
    if (tile.dataset.sector !== "" && Number.isInteger(k) && k >= a && k <= b && tile.entitiesEl) {
      renderSectorEntities(k, tile.entitiesEl);
    }
  });
}

function onTreesUpdated() {
  renderMountedEntities();
  syncPlacementClasses();
  updateSubtitle();
  refreshCardCounts();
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
  if (label) label.textContent = mine ? "내 나무로" : "내 자리";
  els.myTreeButton.classList.toggle("is-placing", state.placementMode);
}

function updateSubtitle() {
  const count = state.summary.totalTrees || state.trees.length;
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

function updateTotalBadge() {
  if (!els.totalBadge) return;
  const count = state.summary.totalTrees || state.trees.length;
  els.totalBadge.textContent = `🌳 ${count}그루의 숲`;
}

function applySummary(summary) {
  const totalTrees = Math.max(0, Math.round(Number(summary?.total_trees ?? summary?.totalTrees) || 0));
  const totalSectors = Math.max(0, Math.round(Number(summary?.total_sectors ?? summary?.totalSectors) || 0));
  const totalHearts = Math.max(0, Math.round(Number(summary?.total_hearts ?? summary?.totalHearts) || 0));
  const weeklyHearts = Math.max(0, Math.round(Number(summary?.weekly_hearts ?? summary?.weeklyHearts) || 0));
  const goalRaw = Math.round(Number(summary?.weekly_heart_goal ?? summary?.weeklyHeartGoal) || 50);
  const weeklyGoal = goalRaw > 0 ? goalRaw : 50;
  const festivalActive = Boolean(summary?.festival_active ?? summary?.festivalActive ?? (weeklyHearts >= weeklyGoal));
  state.summary = { totalTrees, totalSectors, totalHearts, weeklyHearts, weeklyGoal, festivalActive };
  const target = Math.min(MAX_SECTORS, Math.max(MIN_SECTORS, totalSectors + 1, state.worldSectors));
  if (target !== state.worldSectors) {
    state.worldSectors = target;
    applyWorldWidth();
    renderSectorChips();
  }
  updateTotalBadge();
  updateSubtitle();
  updateFestivalUi();
}

function updateFestivalUi() {
  const { weeklyHearts, weeklyGoal, totalHearts, festivalActive } = state.summary;
  const pct = clamp(Math.round((weeklyHearts / weeklyGoal) * 100), 0, 100);
  if (els.festivalCount) els.festivalCount.textContent = String(weeklyHearts);
  if (els.festivalGoal) els.festivalGoal.textContent = String(weeklyGoal);
  if (els.festivalFill) els.festivalFill.style.width = `${pct}%`;
  els.festivalPill?.classList.toggle("is-ready", festivalActive);
  els.festivalPill?.setAttribute(
    "aria-label",
    `공동 숲 마음 축제: 이번 주 마음 ${weeklyHearts} / ${weeklyGoal}개${festivalActive ? " · 축제 열림" : ""}. 눌러서 안내 보기`
  );
  els.shell?.classList.toggle("is-festival", festivalActive);
  if (state.modal === "festival") renderFestivalModal();
  if (festivalActive && state.open && !state.festivalNotified) {
    state.festivalNotified = true;
    window.setTimeout(() => toast("✨ 이번 주 어느새 마음이 모여 온 숲에 오로라·반딧불 축제가 열렸어요!"), 900);
  }
  if (!festivalActive) state.festivalNotified = false;
  void totalHearts;
}

function applyWorldWidth() {
  if (els.stage) els.stage.style.width = `${worldWidth()}px`;
}

/* ---------------- 섹터(마을) 선택 UI ---------------- */

function renderSectorChips() {
  if (!els.sectorStrip) return;
  while (state.renderedChips < state.worldSectors) {
    const k = state.renderedChips;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "world-sector-chip";
    btn.dataset.sector = String(k);
    btn.textContent = `${k + 1}번 숲`;
    btn.setAttribute("aria-label", `${k + 1}번 숲으로 이동`);
    btn.setAttribute("aria-pressed", "false");
    els.sectorStrip.appendChild(btn);
    state.renderedChips += 1;
  }
  updateActiveSectorChip(state.activeSector);
}

function updateActiveSectorChip(sector, allowScroll = true) {
  const target = clamp(sector, 0, state.worldSectors - 1);
  state.activeSector = target;
  if (!els.sectorStrip) return;
  els.sectorStrip.querySelectorAll(".world-sector-chip").forEach((chip) => {
    const active = Number(chip.dataset.sector) === target;
    chip.classList.toggle("is-active", active);
    chip.setAttribute("aria-pressed", active ? "true" : "false");
  });
  if (!allowScroll) return;
  if (state.chipScrolledSector !== target) {
    state.chipScrolledSector = target;
    const chip = els.sectorStrip.querySelector(`.world-sector-chip[data-sector="${target}"]`);
    if (chip) {
      const left = chip.offsetLeft;
      const right = left + chip.offsetWidth;
      const sl = els.sectorStrip.scrollLeft;
      const sw = els.sectorStrip.clientWidth;
      if (left < sl + 4) els.sectorStrip.scrollLeft = Math.max(0, left - 10);
      else if (right > sl + sw - 4) els.sectorStrip.scrollLeft = right - sw + 10;
    }
  }
}

function ensureWorldSectorsFor(sector) {
  const target = Math.min(MAX_SECTORS, Math.max(MIN_SECTORS, sector + 2));
  if (target > state.worldSectors) {
    state.worldSectors = target;
    applyWorldWidth();
    renderSectorChips();
  }
}

/* ---------------- 카메라(팬 · 줌) — rAF · 관성 · 핀치 ---------------- */

/* DOM 읽기(getBoundingClientRect/clientWidth)는 열기·리사이즈 때만 한 번 캐시합니다. */
function measureViewport() {
  const rect = els.viewport?.getBoundingClientRect?.();
  state.vw = Math.round(rect?.width || els.viewport?.clientWidth || window.innerWidth);
  state.vh = Math.round(rect?.height || els.viewport?.clientHeight || window.innerHeight);
  state.vpLeft = rect?.left || 0;
  state.vpTop = rect?.top || 0;
}

function viewportSize() {
  if (!state.vw || !state.vh) measureViewport();
  return { vw: state.vw, vh: state.vh };
}

function refreshZoomBounds() {
  measureViewport();
  const { vw, vh } = viewportSize();
  state.minZoom = Math.max(vw / worldWidth(), vh / WORLD_H, 0.42);
  state.maxZoom = 1.28;
  state.zoom = clamp(state.zoom, state.minZoom, state.maxZoom);
}

function clampPan() {
  const { vw, vh } = viewportSize();
  const sw = worldWidth() * state.zoom;
  const sh = WORLD_H * state.zoom;
  state.panX = sw <= vw ? (vw - sw) / 2 : clamp(state.panX, vw - sw, 0);
  state.panY = sh <= vh ? (vh - sh) / 2 : clamp(state.panY, vh - sh, 0);
}

function writeCamera() {
  if (!els.stage) return;
  els.stage.style.transform = `translate3d(${state.panX.toFixed(2)}px, ${state.panY.toFixed(2)}px, 0) scale(${state.zoom.toFixed(4)})`;
}

/* 오른쪽 끝(개척지)에 닿으면 섹터를 하나 더 열어 무한 확장합니다. */
function ensureWorldSpan() {
  if (!state.open || !state.vw || !state.zoom) return;
  if (state.worldSectors >= MAX_SECTORS) return;
  const rightWorld = (state.vw - state.panX) / state.zoom;
  const visibleMax = Math.floor((rightWorld - 1) / SECTOR_W);
  if (visibleMax >= state.worldSectors - 1) {
    state.worldSectors += 1;
    applyWorldWidth();
    renderSectorChips();
  }
}

function ensureCameraLoop() {
  if (cameraRaf) return;
  cameraRaf = window.requestAnimationFrame(cameraFrame);
}

function stopCameraMotion() {
  cameraTween = null;
  cameraMomentum = null;
}

/* 한 프레임에 transform 쓰기를 한 번만 합니다. 관성·트윈이 끝나면 스스로 멈춥니다. */
function cameraFrame(now) {
  cameraRaf = 0;
  let keepGoing = false;

  if (cameraTween) {
    const tween = cameraTween;
    const t = clamp((now - tween.start) / tween.dur, 0, 1);
    const e = 1 - Math.pow(1 - t, 3);
    state.panX = tween.fromX + (tween.toX - tween.fromX) * e;
    state.panY = tween.fromY + (tween.toY - tween.fromY) * e;
    state.zoom = tween.fromZ + (tween.toZ - tween.fromZ) * e;
    if (t < 1) {
      keepGoing = true;
    } else {
      state.panX = tween.toX;
      state.panY = tween.toY;
      state.zoom = tween.toZ;
      cameraTween = null;
      syncActiveZoneFromView();
    }
  } else if (cameraMomentum) {
    const momentum = cameraMomentum;
    const dt = Math.min(40, Math.max(1, now - (momentum.last || now)));
    momentum.last = now;
    const decay = Math.exp(-dt / 250);
    momentum.vx *= decay;
    momentum.vy *= decay;
    const { vw, vh } = viewportSize();
    const sw = worldWidth() * state.zoom;
    const sh = WORLD_H * state.zoom;
    const nextX = state.panX + momentum.vx * dt;
    const nextY = state.panY + momentum.vy * dt;
    const clampedX = sw <= vw ? (vw - sw) / 2 : clamp(nextX, vw - sw, 0);
    const clampedY = sh <= vh ? (vh - sh) / 2 : clamp(nextY, vh - sh, 0);
    if (clampedX !== nextX) momentum.vx = 0;
    if (clampedY !== nextY) momentum.vy = 0;
    state.panX = clampedX;
    state.panY = clampedY;
    if (Math.hypot(momentum.vx, momentum.vy) > 0.018) {
      keepGoing = true;
    } else {
      cameraMomentum = null;
      syncActiveZoneFromView();
    }
  }

  writeCamera();
  ensureWorldSpan();
  // 가상화 범위를 프레임마다 객체 할당 없이 숫자로만 비교하고, 바뀔 때만 타일을 동기화합니다.
  const zoom = state.zoom;
  if (state.loaded && zoom > 0 && state.vw > 0) {
    const left = (-state.panX) / zoom;
    const right = (state.vw - state.panX) / zoom;
    const visMin = Math.max(0, Math.floor(left / SECTOR_W));
    const visMax = Math.min(state.worldSectors - 1, Math.max(0, Math.floor((right - 0.5) / SECTOR_W)));
    const mountMin = Math.max(0, visMin - 1);
    const mountMax = Math.min(state.worldSectors - 1, visMax + 1);
    const primary = clamp(Math.floor(((state.vw / 2 - state.panX) / zoom) / SECTOR_W), 0, state.worldSectors - 1);
    if (
      mountMin !== state.mountedRange.min || mountMax !== state.mountedRange.max
      || visMin !== state.visibleRange.min || visMax !== state.visibleRange.max
      || primary !== state.primarySector
    ) {
      syncSectorTiles();
    }
  }
  if (keepGoing) ensureCameraLoop();
}

function applyCamera(animate = false) {
  if (animate && !state.reducedMotion) {
    moveCameraTo(state.panX, state.panY, state.zoom, { animate: true, duration: 360 });
    return;
  }
  if (!animate) stopCameraMotion();
  ensureCameraLoop();
}

/* 대상 팬·줌을 즉시 적용하거나(애니메이션 없이) rAF 트윈으로 부드럽게 이동합니다. */
function moveCameraTo(panX, panY, zoom, { animate = true, duration = 460 } = {}) {
  const { vw, vh } = viewportSize();
  const toZ = clamp(zoom == null ? state.zoom : zoom, state.minZoom, state.maxZoom);
  const sw = worldWidth() * toZ;
  const sh = WORLD_H * toZ;
  const toX = sw <= vw ? (vw - sw) / 2 : clamp(panX, vw - sw, 0);
  const toY = sh <= vh ? (vh - sh) / 2 : clamp(panY, vh - sh, 0);
  stopCameraMotion();
  if (!animate || state.reducedMotion || duration <= 0) {
    state.zoom = toZ;
    state.panX = toX;
    state.panY = toY;
    ensureCameraLoop();
    return;
  }
  cameraTween = {
    fromX: state.panX,
    fromY: state.panY,
    fromZ: state.zoom,
    toX,
    toY,
    toZ,
    start: performance.now(),
    dur: Math.max(120, duration),
  };
  ensureCameraLoop();
}

/* 화면 좌표(뷰포트 기준)를 중심으로 줌을 바꿉니다. */
function zoomAroundLocal(px, py, nextZoom, duration = 0) {
  const toZ = clamp(nextZoom, state.minZoom, state.maxZoom);
  if (Math.abs(toZ - state.zoom) < 0.001) return;
  const worldX = (px - state.panX) / state.zoom;
  const worldY = (py - state.panY) / state.zoom;
  moveCameraTo(px - worldX * toZ, py - worldY * toZ, toZ, { animate: duration > 0, duration });
  updateActiveZone();
}

/* 월드 픽셀 좌표를 화면 중앙(또는 anchorY)으로 가져옵니다. 먼 섹터(2칸 이상)로는
   중간 섹터를 훑지 않도록 즉시 이동해 가상화 로딩을 목적지 주변만으로 좁힙니다. */
function focusOnWorldPx(px, py, { zoom = 0, animate = true, anchorY = 0.52, zoneKey = "", sector = null, duration = 480 } = {}) {
  const { vw, vh } = viewportSize();
  const nextZoom = zoom ? clamp(zoom, state.minZoom, state.maxZoom) : state.zoom;
  const toX = vw * 0.5 - px * nextZoom;
  const toY = vh * anchorY - py * nextZoom;
  const targetSector = sector == null ? clamp(Math.floor(px / SECTOR_W), 0, state.worldSectors - 1) : sector;
  const distantJump = Math.abs(targetSector - currentSector()) > 1;
  moveCameraTo(toX, toY, nextZoom, { animate: animate && !distantJump, duration });
  const localXPct = ((clamp(px, 0, worldWidth() - 1) % SECTOR_W) / SECTOR_W) * 100;
  state.activeZone = zoneKey || nearestZoneKey(localXPct);
  state.chipScrolledSector = -1;
  updateActiveZone(state.activeZone, targetSector);
}

function focusOnTree(tree, { zoom = 0, animate = true, anchorY = 0.52 } = {}) {
  if (!tree) return;
  ensureWorldSectorsFor(tree.sector_idx);
  focusOnWorldPx(absTreeX(tree), absTreeY(tree), {
    zoom,
    animate,
    anchorY,
    zoneKey: nearestZoneKey(tree.x_pct),
    sector: tree.sector_idx,
  });
}

function centerZoom(step, { animate = true } = {}) {
  const { vw, vh } = viewportSize();
  const oldZoom = state.zoom;
  const nextZoom = clamp(oldZoom + step, state.minZoom, state.maxZoom);
  if (Math.abs(nextZoom - oldZoom) < 0.001) return;
  const anchorX = vw / 2;
  const anchorY = vh / 2;
  const worldX = (anchorX - state.panX) / oldZoom;
  const worldY = (anchorY - state.panY) / oldZoom;
  moveCameraTo(anchorX - worldX * nextZoom, anchorY - worldY * nextZoom, nextZoom, { animate, duration: 190 });
  updateActiveZone();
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

function updateActiveZone(zoneOverride = "", sectorOverride = null) {
  const key = zoneOverride || nearestZoneKey(currentLocalXPct());
  els.zoneButtons?.forEach((btn) => {
    const active = btn.dataset.worldZone === key;
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-pressed", active ? "true" : "false");
  });
  const sector = sectorOverride == null ? currentSector() : sectorOverride;
  updateActiveSectorChip(sector);
}

/* 사용자가 직접 끌고 난 뒤 보이는 중심 기준으로 구역·섹터 표시를 다시 고릅니다. */
function syncActiveZoneFromView() {
  state.activeZone = nearestZoneKey(currentLocalXPct());
  updateActiveZone(state.activeZone, currentSector());
}

function focusZone(zoneKey, animate = true) {
  const zone = ZONES.find((z) => z.key === zoneKey);
  if (!zone) return;
  const sector = currentSector();
  const px = (sector + zone.x / 100) * SECTOR_W;
  const py = (zone.y / 100) * WORLD_H;
  focusOnWorldPx(px, py, { animate, anchorY: 0.5, zoneKey: zone.key, sector });
}

function focusSector(sectorIndex, animate = true) {
  const sector = clamp(Math.round(sectorIndex), 0, MAX_SECTORS - 1);
  ensureWorldSectorsFor(sector);
  const px = (sector + 0.5) * SECTOR_W;
  const py = 0.74 * WORLD_H;
  focusOnWorldPx(px, py, { animate, anchorY: 0.55, zoneKey: nearestZoneKey(50), sector });
}

function stepSector(delta) {
  const cur = currentSector();
  let target = cur + delta;
  if (target < 0) target = 0;
  if (target >= state.worldSectors) {
    if (delta > 0 && state.worldSectors < MAX_SECTORS) {
      ensureWorldSectorsFor(state.worldSectors);
      target = Math.min(target, state.worldSectors - 1);
    } else {
      target = state.worldSectors - 1;
    }
  }
  if (target === cur && delta !== 0) return;
  closeVisitCard();
  focusSector(target, true);
}

/* ---------------- 시간대 · 테마 ---------------- */

function applyTimeSlot(slot) {
  const key = TIME_META[slot] ? slot : "day";
  state.time = key;
  if (els.shell) els.shell.dataset.time = key;
  if (els.stage) els.stage.dataset.time = key;
  if (els.overlay) els.overlay.dataset.time = key;
  if (els.timeBadge) els.timeBadge.textContent = `${TIME_META[key].icon} ${TIME_META[key].label}`;
}

/* ---------------- 데이터 ---------------- */

function normalizeTree(row) {
  if (!row || !row.user_id) return null;
  const parsed = parseSlotId(row.slot_id);
  if (!parsed) return null;
  const rawX = Number(row.x_pct);
  const rawY = Number(row.y_pct);
  return {
    user_id: String(row.user_id),
    garden_name: String(row.garden_name || "이름 없는 숲").slice(0, 40),
    tree_stage: clamp(Math.round(Number(row.tree_stage) || 1), 1, 14),
    record_days: Math.max(0, Math.round(Number(row.record_days) || 0)),
    trait_key: TRAITS[row.trait_key] ? row.trait_key : "sparkling_fruit",
    trait_label: String(row.trait_label || (TRAITS.sparkling_fruit.icon + " " + TRAITS.sparkling_fruit.label)).slice(0, 40),
    decorations: Array.isArray(row.decorations) ? row.decorations.filter((k) => DECORATIONS[k]).slice(0, 3) : [],
    slot_id: parsed.slotId,
    sector_idx: parsed.sector,
    local_slot_idx: parsed.localIdx,
    local_key: parsed.localKey,
    zone: parsed.zone,
    x_pct: Number.isFinite(rawX) ? clamp(rawX, 0, 100) : parsed.x,
    y_pct: Number.isFinite(rawY) ? clamp(rawY, 30, 100) : parsed.y,
    cheer_count: Math.max(0, Math.round(Number(row.cheer_count) || 0)),
    updated_at: row.updated_at || "",
  };
}

function rebuildTreeIndex() {
  state.trees = Array.from(state.treeMap.values());
  const by = new Map();
  state.trees.forEach((tree) => {
    if (!by.has(tree.sector_idx)) by.set(tree.sector_idx, []);
    by.get(tree.sector_idx).push(tree);
  });
  by.forEach((list) => list.sort((a, b) => a.y_pct - b.y_pct));
  state.treesBySector = by;
}

function mergeTrees(rows) {
  (rows || []).forEach((raw) => {
    const tree = normalizeTree(raw);
    if (tree) state.treeMap.set(tree.user_id, tree);
  });
  rebuildTreeIndex();
}

function myTreeRow() {
  if (!state.me.loggedIn) return null;
  return state.treeMap.get(state.me.userId) || null;
}

function treeRow(userId) {
  return state.treeMap.get(userId) || null;
}

function isMissingFunctionError(error) {
  const code = String(error?.code || "");
  const message = String(error?.message || "");
  return code === "PGRST202" || code === "42883"
    || message.includes("Could not find the function") || message.includes("does not exist");
}

async function callSummary() {
  const client = await getClient();
  const { data, error } = await client.rpc("get_world_summary");
  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : data;
  return row || { total_trees: 0, total_sectors: 0 };
}

async function fetchTreesRange(from, to) {
  const client = await getClient();
  const { data, error } = await client.rpc("get_world_trees", { p_sector_from: from, p_sector_to: to });
  if (error) throw error;
  return Array.isArray(data) ? data : (data ? [data] : []);
}

async function callGetTree(userId) {
  const client = await getClient();
  const { data, error } = await client.rpc("get_world_tree", { p_user_id: userId });
  if (error) throw error;
  const rows = Array.isArray(data) ? data : (data ? [data] : []);
  return rows[0] ? normalizeTree(rows[0]) : null;
}

async function callRandomTree(avoidUserId) {
  const client = await getClient();
  const { data, error } = await client.rpc("get_world_random_tree", { p_avoid_user_id: avoidUserId || null });
  if (error) throw error;
  const rows = Array.isArray(data) ? data : (data ? [data] : []);
  return rows[0] ? normalizeTree(rows[0]) : null;
}

async function fetchLegacyAllTrees() {
  const client = await getClient();
  const { data, error } = await client
    .from("garden_world_trees")
    .select("user_id,garden_name,tree_stage,record_days,trait_key,trait_label,decorations,slot_id,x_pct,y_pct,cheer_count,updated_at")
    .order("slot_id", { ascending: true });
  if (error) throw error;
  return Array.isArray(data) ? data : [];
}

function ensureSectorsLoaded(from, to) {
  const lo = Math.max(0, Math.min(from, to));
  const hi = Math.min(state.worldSectors - 1, Math.max(from, to));
  if (lo > hi) return;
  const ranges = [];
  let runStart = -1;
  let prev = -1;
  for (let k = lo; k <= hi; k += 1) {
    if (state.loadedSectors.has(k) || state.loadingSectors.has(k)) {
      if (runStart >= 0) { ranges.push([runStart, prev]); runStart = -1; }
      continue;
    }
    if (runStart < 0) runStart = k;
    prev = k;
  }
  if (runStart >= 0) ranges.push([runStart, prev]);

  ranges.forEach(([a, b]) => {
    for (let k = a; k <= b; k += 1) state.loadingSectors.add(k);
    fetchTreesRange(a, b)
      .then((rows) => {
        mergeTrees(rows);
        for (let k = a; k <= b; k += 1) {
          state.loadingSectors.delete(k);
          state.loadedSectors.add(k);
        }
        renderTileSectors(a, b);
        syncPlacementClasses();
        updateSubtitle();
        refreshCardCounts();
      })
      .catch(() => {
        for (let k = a; k <= b; k += 1) state.loadingSectors.delete(k);
      });
  });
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
  state.loaded = false;
  state.error = "";
  showLoading();
  try {
    state.me = readMe();
    state.treeMap.clear();
    state.treasures = [];
    state.treasuresLoaded = false;
    state.loadedSectors.clear();
    state.loadingSectors.clear();
    state.mountedRange = { min: -1, max: -1 };
    state.visibleRange = { min: -1, max: -1 };
    state.primarySector = -1;
    rebuildTreeIndex();

    let focusSectorIdx = focus === "keep" ? currentSector() : 0;
    let legacy = false;
    let summary = null;

    try {
      summary = await callSummary();
    } catch (error) {
      if (!isMissingFunctionError(error)) throw error;
      legacy = true;
    }

    if (legacy) {
      const rows = await fetchLegacyAllTrees();
      mergeTrees(rows);
      state.treasures = await fetchTreasuresSafe();
      const maxSector = state.trees.reduce((m, t) => Math.max(m, t.sector_idx), 0);
      summary = { total_trees: state.trees.length, total_sectors: state.trees.length ? maxSector + 1 : 0 };
      applySummary(summary);
      for (let k = 0; k < state.worldSectors; k += 1) state.loadedSectors.add(k);
    } else {
      if (state.me.loggedIn) {
        try {
          const mine = await callGetTree(state.me.userId);
          if (mine) {
            state.treeMap.set(mine.user_id, mine);
            rebuildTreeIndex();
            focusSectorIdx = mine.sector_idx;
          }
        } catch (e) { /* 내 나무를 못 찾아도 숲 구경은 이어집니다. */ }
      }
      applySummary(summary);
      ensureWorldSectorsFor(focusSectorIdx);
      const from = Math.max(0, focusSectorIdx - 1);
      const to = Math.min(state.worldSectors - 1, focusSectorIdx + 1);
      const [rows, treasureRows] = await Promise.all([fetchTreesRange(from, to), fetchTreasuresSafe()]);
      mergeTrees(rows);
      state.treasures = treasureRows;
      for (let k = from; k <= to; k += 1) state.loadedSectors.add(k);
    }
    state.treasures.forEach((treasure) => ensureWorldSectorsFor(treasure.sector_idx));

    state.loaded = true;
    hideLoading();
    renderMountedEntities();
    updateTotalBadge();
    updateSubtitle();
    updateFestivalUi();

    if (focus === "auto") {
      const mine = myTreeRow();
      if (mine) {
        focusOnTree(mine, { animate: false, anchorY: 0.55 });
      } else {
        focusOnWorldPx(0.15 * SECTOR_W, 0.74 * WORLD_H, { animate: false, anchorY: 0.5, zoneKey: "stone", sector: 0 });
      }
    } else {
      syncActiveZoneFromView();
    }
    ensureCameraLoop();
    window.dispatchEvent(new CustomEvent("todayforest:world-loaded", { detail: { count: state.summary.totalTrees } }));
    void syncMyTreeMeta();
    void refreshNeighbors({ silent: true });
    void refreshMyStats();
  } catch (error) {
    console.warn("TodayForest world load failed:", error);
    showError("잠시 뒤 다시 시도해 주세요.");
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
    const row = await callUpsert(null); // 자리를 유지한 채 공개 메타만 새로고침
    if (row) {
      state.treeMap.set(row.user_id, row);
      rebuildTreeIndex();
      onTreesUpdated();
    }
  } catch (e) { /* 동기화 실패는 다음에 다시 시도합니다. */ }
}

async function callUpsert(slotId) {
  const client = await getClient();
  const { data, error } = await client.rpc("upsert_my_world_tree", { p_slot_id: slotId == null ? null : slotId });
  if (error) throw error;
  const rows = Array.isArray(data) ? data : (data ? [data] : []);
  return rows[0] ? normalizeTree(rows[0]) : null;
}

function getBlogToken() {
  try {
    return window.localStorage.getItem("blog_session_token") || "";
  } catch (e) {
    return "";
  }
}

function syncBlogBalance(points) {
  if (points == null || !Number.isFinite(Number(points))) return;
  try {
    window.TodayForestBlogPoints?.syncBalance?.(Number(points));
  } catch (e) { /* 포인트 잔액 표시 동기화는 실패해도 괜찮아요. */ }
}

async function callCheer(treeUserId, stampKey = "warm", note = null) {
  const client = await getClient();
  const { data, error } = await client.rpc("cheer_world_tree", {
    p_tree_user_id: treeUserId,
    p_stamp_key: stampKey,
    p_note: note || null,
    p_blog_token: getBlogToken() || null,
  });
  if (error) throw error;
  const rows = Array.isArray(data) ? data : (data ? [data] : []);
  return rows[0] || null;
}

async function callMyStats() {
  const client = await getClient();
  const { data, error } = await client.rpc("get_world_my_stats");
  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : data;
  return {
    sentHearts: Math.max(0, Math.round(Number(row?.sent_hearts_count) || 0)),
    sentToday: Math.max(0, Math.round(Number(row?.sent_hearts_today) || 0)),
    receivedHearts: Math.max(0, Math.round(Number(row?.received_hearts_count) || 0)),
  };
}

function normalizeNeighbor(row) {
  if (!row || !row.target_user_id) return null;
  const sector = Math.max(0, Math.round(Number(row.sector_idx) || 0));
  const slot = String(row.slot_id || "");
  const parsed = parseSlotId(slot);
  return {
    user_id: String(row.target_user_id),
    garden_name: String(row.garden_name || "이름 없는 숲").slice(0, 40),
    trait_key: TRAITS[row.trait_key] ? row.trait_key : "sparkling_fruit",
    trait_label: String(row.trait_label || "").slice(0, 40),
    tree_stage: clamp(Math.round(Number(row.tree_stage) || 1), 1, 14),
    record_days: Math.max(0, Math.round(Number(row.record_days) || 0)),
    cheer_count: Math.max(0, Math.round(Number(row.cheer_count) || 0)),
    slot_id: parsed ? parsed.slotId : slot,
    sector_idx: parsed ? parsed.sector : sector,
    local_slot_idx: parsed ? parsed.localIdx : Math.max(0, Math.round(Number(row.local_slot_idx) || 0)),
    x_pct: clamp(Number.isFinite(Number(row.x_pct)) ? Number(row.x_pct) : (parsed ? parsed.x : 50), 0, 100),
    y_pct: clamp(Number.isFinite(Number(row.y_pct)) ? Number(row.y_pct) : (parsed ? parsed.y : 74), 30, 100),
    is_mutual: Boolean(row.is_mutual),
    created_at: String(row.created_at || ""),
  };
}

async function callMyNeighbors() {
  const client = await getClient();
  const { data, error } = await client.rpc("get_my_world_neighbors");
  if (error) throw error;
  const rows = Array.isArray(data) ? data : (data ? [data] : []);
  return rows.map(normalizeNeighbor).filter(Boolean);
}

async function callToggleNeighbor(targetUserId) {
  const client = await getClient();
  const { data, error } = await client.rpc("toggle_world_neighbor", { p_target_user_id: targetUserId });
  if (error) throw error;
  const rows = Array.isArray(data) ? data : (data ? [data] : []);
  return rows[0] || null;
}

function normalizeTreasure(row) {
  if (!row || !row.treasure_key) return null;
  const kind = TREASURE_KINDS[row.kind] ? row.kind : "golden_acorn";
  const meta = TREASURE_KINDS[kind];
  return {
    treasure_key: String(row.treasure_key),
    kind,
    label: String(row.label || meta.label).slice(0, 20),
    icon: meta.icon,
    sector_idx: Math.max(0, Math.round(Number(row.sector_idx) || 0)),
    x_pct: clamp(Number(row.x_pct) || 50, 0, 100),
    y_pct: clamp(Number(row.y_pct) || 80, 30, 100),
    claim_date: String(row.claim_date || ""),
    claimed_by_me: Boolean(row.claimed_by_me),
    claimed_total: Math.max(0, Math.round(Number(row.claimed_total) || 0)),
  };
}

async function callTreasures() {
  const client = await getClient();
  const { data, error } = await client.rpc("get_world_treasures");
  if (error) throw error;
  const rows = Array.isArray(data) ? data : (data ? [data] : []);
  return rows.map(normalizeTreasure).filter(Boolean);
}

async function callClaimTreasure(treasureKey) {
  const client = await getClient();
  const { data, error } = await client.rpc("claim_world_treasure", {
    p_treasure_key: treasureKey,
    p_blog_token: getBlogToken() || null,
  });
  if (error) throw error;
  const rows = Array.isArray(data) ? data : (data ? [data] : []);
  return rows[0] || null;
}

async function callTreeNotes(treeUserId, limit = HEART_NOTES_LIMIT) {
  const client = await getClient();
  const { data, error } = await client.rpc("get_world_tree_notes", {
    p_tree_user_id: treeUserId,
    p_limit: limit,
  });
  if (error) throw error;
  const rows = Array.isArray(data) ? data : (data ? [data] : []);
  return rows.map((row) => ({
    garden_name: String(row?.garden_name || "이름 없는 숲").slice(0, 40),
    stamp_key: HEART_STAMP_MAP.has(row?.stamp_key) ? row.stamp_key : HEART_STAMP_WARM.key,
    note: row?.note ? String(row.note).replace(/\s+/g, " ").trim().slice(0, HEART_NOTE_MAX) : "",
    cheer_date: String(row?.cheer_date || ""),
    created_at: String(row?.created_at || ""),
  }));
}

async function refreshSummary() {
  try {
    const summary = await callSummary();
    applySummary(summary);
    updateSubtitle();
  } catch (e) { /* 요약 갱신 실패는 치명적이지 않습니다. */ }
}

/* ---------------- 💛 마음 보상 · 🤝 이웃 · 🎁 숨은 보물 · ✨ 공동 축제 ---------------- */

function nextMilestoneFor(sent) {
  return MILESTONES.find((m) => sent < m.count) || null;
}

function milestoneTierFor(sent) {
  let out = null;
  MILESTONES.forEach((m) => { if (sent >= m.count) out = m; });
  return out;
}

function milestoneProgress(sent) {
  const next = nextMilestoneFor(sent);
  if (!next) {
    return { next: null, pct: 100, prev: MILESTONES[MILESTONES.length - 1].count, remaining: 0 };
  }
  const prev = [...MILESTONES].reverse().find((m) => sent >= m.count);
  const base = prev ? prev.count : 0;
  const pct = clamp(Math.round(((sent - base) / (next.count - base)) * 100), 0, 100);
  return { next, pct, prev: base, remaining: next.count - sent };
}

function milestoneBadgeMarkup(sent) {
  return MILESTONES.map((m) => {
    const lit = sent >= m.count;
    return `<span class="world-card-milestone-badge${lit ? " is-lit" : ""}" title="${m.count}번 · ${m.name}"><i aria-hidden="true">${m.icon}</i><b>${m.name}</b><small>${lit ? "달성 ✓" : `${m.count}번`}</small></span>`;
  }).join("");
}

function cardMilestonesMarkup() {
  const sent = state.myStats.sentHearts;
  const prog = milestoneProgress(sent);
  const line = prog.next
    ? `다음 보상 「${prog.next.name}」까지 ${prog.remaining}번 남았어요 · 지금까지 ${sent}번`
    : `모든 마음 보상을 모았어요! 지금까지 ${sent}번 ✨`;
  return `<p class="world-card-milestones-title"><span aria-hidden="true">💛</span> 마음 나누기 보상</p>
    <div class="world-card-milestone-badges">${milestoneBadgeMarkup(sent)}</div>
    <div class="world-milestone-track" aria-hidden="true"><i style="width:${prog.pct}%"></i></div>
    <p class="world-card-milestones-next">${line}</p>`;
}

function renderCardMilestones() {
  if (!els.cardMilestones) return;
  const tree = treeRow(state.selectedUserId);
  const isMe = Boolean(tree && state.me.loggedIn && tree.user_id === state.me.userId);
  els.cardMilestones.hidden = !isMe;
  if (isMe) els.cardMilestones.innerHTML = cardMilestonesMarkup();
}

function renderMilestoneModal() {
  const sent = state.myStats.sentHearts;
  const prog = milestoneProgress(sent);
  if (els.milestoneDesc) {
    els.milestoneDesc.textContent = `지금까지 마음 ${sent}번을 나눴어요${state.me.loggedIn ? "" : " · 로그인하면 보상을 모아요"}. ${prog.next ? `다음은 「${prog.next.name}」까지 ${prog.remaining}번!` : "모든 보상을 모았어요!"}`;
  }
  if (els.milestoneList) {
    els.milestoneList.innerHTML = MILESTONES.map((m) => {
      const done = sent >= m.count;
      const isNext = Boolean(prog.next && prog.next.key === m.key);
      const idx = MILESTONES.indexOf(m);
      const prevCount = idx > 0 ? MILESTONES[idx - 1].count : 0;
      const pct = done ? 100 : clamp(Math.round(((sent - prevCount) / (m.count - prevCount)) * 100), 0, 100);
      return `<li class="world-milestone-item${done ? " is-done" : ""}${isNext ? " is-next" : ""}">
        <span class="world-milestone-badge" aria-hidden="true">${m.icon}</span>
        <div class="world-milestone-body">
          <b>${m.name}</b>
          <small>마음 ${m.count}번 나누기</small>
          <p>${m.desc}</p>
          <div class="world-milestone-track" aria-hidden="true"><i style="width:${pct}%"></i></div>
        </div>
        <span class="world-milestone-state">${done ? "달성 ✓" : `${Math.max(0, m.count - sent)}번 남음`}</span>
      </li>`;
    }).join("");
  }
}

function updateMilestoneUi() {
  const sent = state.myStats.sentHearts;
  if (els.sentCount) els.sentCount.textContent = String(sent);
  if (els.milestoneIcon) els.milestoneIcon.textContent = milestoneTierFor(sent)?.icon || "💛";
  renderCardMilestones();
  if (state.modal === "milestone") renderMilestoneModal();
}

async function refreshMyStats({ silent = true } = {}) {
  if (!state.me.loggedIn) {
    state.myStats = { sentHearts: 0, sentToday: 0, receivedHearts: 0, loaded: true };
    updateMilestoneUi();
    return;
  }
  try {
    const stats = await callMyStats();
    state.myStats = { ...stats, loaded: true };
  } catch (error) {
    if (!silent && !isMissingFunctionError(error)) console.warn("TodayForest world stats failed:", error);
    state.myStats = { sentHearts: 0, sentToday: 0, receivedHearts: 0, loaded: true };
  }
  updateMilestoneUi();
}

function updateNeighborUi() {
  const list = Array.from(state.neighbors.values());
  const mutual = list.filter((n) => n.is_mutual).length;
  if (els.neighborCount) els.neighborCount.textContent = String(list.length);
  els.neighborButton?.classList.toggle("has-neighbors", list.length > 0);
  els.neighborButton?.classList.toggle("has-mutual", mutual > 0);
  els.neighborButton?.setAttribute("aria-label", `내 이웃 ${list.length}명${mutual ? ` · 맞이웃 ${mutual}명` : ""}. 눌러서 이웃 목록 보기`);
  syncTreeNeighborMarks();
  syncCardNeighborUi();
  if (state.modal === "neighbor") renderNeighborModal();
}

function syncTreeNeighborMarks() {
  els.stage?.querySelectorAll(".world-tree").forEach((el) => {
    const uid = el.dataset.userId;
    if (!uid || (state.me.loggedIn && uid === state.me.userId)) return;
    const info = state.neighbors.get(uid);
    el.classList.toggle("is-neighbor", Boolean(info));
    el.classList.toggle("is-mutual-neighbor", Boolean(info?.is_mutual));
    const anchor = el.querySelector(".world-tree-anchor");
    let mark = el.querySelector(".world-tree-neighbor-mark");
    let tag = el.querySelector(".world-tree-neighbor-tag");
    if (info) {
      const label = info.is_mutual ? "💛 맞이웃" : "🤝 이웃";
      const tagLabel = info.is_mutual ? "맞이웃" : "이웃";
      if (!mark && anchor) {
        mark = document.createElement("span");
        mark.className = "world-tree-neighbor-mark";
        mark.setAttribute("aria-hidden", "true");
        anchor.appendChild(mark);
      }
      if (mark) mark.textContent = label;
      if (!tag) {
        tag = document.createElement("em");
        tag.className = "world-tree-neighbor-tag";
        el.querySelector(".world-tree-tag small")?.before(tag);
      }
      if (tag) tag.textContent = tagLabel;
    } else {
      mark?.remove();
      tag?.remove();
    }
  });
}

function addNeighborFromTree(tree, isMutual) {
  if (!tree) return;
  state.neighbors.set(tree.user_id, {
    user_id: tree.user_id,
    garden_name: tree.garden_name,
    trait_key: tree.trait_key,
    trait_label: tree.trait_label,
    tree_stage: tree.tree_stage,
    record_days: tree.record_days,
    cheer_count: tree.cheer_count,
    slot_id: tree.slot_id,
    sector_idx: tree.sector_idx,
    local_slot_idx: tree.local_slot_idx,
    x_pct: tree.x_pct,
    y_pct: tree.y_pct,
    is_mutual: Boolean(isMutual),
    created_at: new Date().toISOString(),
  });
}

async function refreshNeighbors({ silent = true } = {}) {
  if (!state.me.loggedIn) {
    state.neighbors = new Map();
    state.neighborsLoaded = true;
    updateNeighborUi();
    return;
  }
  try {
    const rows = await callMyNeighbors();
    state.neighbors = new Map(rows.map((row) => [row.user_id, row]));
    state.neighborsLoaded = true;
  } catch (error) {
    if (isMissingFunctionError(error)) {
      state.neighbors = new Map();
      state.neighborsLoaded = true;
    } else if (!silent) {
      console.warn("TodayForest neighbors load failed:", error);
    }
  }
  updateNeighborUi();
}

function syncCardNeighborUi() {
  const tree = treeRow(state.selectedUserId);
  const wrap = els.cardNeighborWrap;
  const btn = els.cardNeighbor;
  if (!wrap || !btn) return;
  const isMe = Boolean(tree && state.me.loggedIn && tree.user_id === state.me.userId);
  wrap.hidden = !tree || isMe;
  if (!tree || isMe) return;
  const info = state.neighbors.get(tree.user_id);
  btn.classList.remove("is-neighbor", "is-mutual", "is-guest");
  btn.disabled = state.neighborsBusy;
  if (!state.me.loggedIn) {
    btn.textContent = "🤝 이웃 추가 (로그인 필요)";
    btn.classList.add("is-guest");
    btn.setAttribute("aria-pressed", "false");
    return;
  }
  if (!info) {
    btn.textContent = "🤝 이웃 추가";
    btn.setAttribute("aria-pressed", "false");
  } else if (!info.is_mutual) {
    btn.textContent = "🤝 이웃됨";
    btn.classList.add("is-neighbor");
    btn.setAttribute("aria-pressed", "true");
  } else {
    btn.textContent = "💛 맞이웃";
    btn.classList.add("is-neighbor", "is-mutual");
    btn.setAttribute("aria-pressed", "true");
  }
}

async function handleToggleNeighbor() {
  const tree = treeRow(state.selectedUserId);
  if (!tree || state.neighborsBusy) return;
  if (!state.me.loggedIn) {
    toast("맛보기로 구경 중이에요. 로그인하면 이웃을 추가하고 자주 찾아갈 수 있어요 🤝");
    return;
  }
  if (tree.user_id === state.me.userId) return;
  state.neighborsBusy = true;
  syncCardNeighborUi();
  try {
    const result = await callToggleNeighbor(tree.user_id);
    if (result) {
      const isNeighbor = Boolean(result.is_neighbor);
      const isMutual = Boolean(result.is_mutual);
      if (isNeighbor) {
        addNeighborFromTree(tree, isMutual);
        toast(isMutual
          ? `💛 “${tree.garden_name}”님과 맞이웃이 되었어요!`
          : `🤝 “${tree.garden_name}”님을 이웃으로 추가했어요`);
      } else {
        state.neighbors.delete(tree.user_id);
        toast(`🤝 “${tree.garden_name}”님 이웃을 해제했어요`);
      }
      updateNeighborUi();
      await refreshNeighbors({ silent: true });
    }
  } catch (error) {
    const msg = String(error?.message || "");
    if (msg.includes("NOT_AUTHENTICATED")) toast("로그인하면 이웃을 추가할 수 있어요 🤝");
    else if (msg.includes("CANNOT_NEIGHBOR_SELF")) toast("내 나무는 이웃으로 추가할 수 없어요 🌱");
    else if (msg.includes("WORLD_TREE_NOT_FOUND")) toast("나무가 옮겨졌어요. 숲을 새로 불러올게요.");
    else toast("이웃 설정을 바꾸지 못했어요. 잠시 뒤 다시 시도해 주세요.");
  } finally {
    state.neighborsBusy = false;
    syncCardNeighborUi();
  }
}

function renderNeighborModal() {
  if (!els.neighborList) return;
  if (!state.me.loggedIn) {
    els.neighborList.innerHTML = "";
    if (els.neighborEmpty) {
      els.neighborEmpty.textContent = "로그인하면 이웃을 추가하고 이웃의 나무로 바로 찾아갈 수 있어요 🤝";
      els.neighborEmpty.classList.remove("hidden");
    }
    return;
  }
  const list = Array.from(state.neighbors.values()).sort((a, b) => Number(b.is_mutual) - Number(a.is_mutual));
  if (!list.length) {
    els.neighborList.innerHTML = "";
    if (els.neighborEmpty) {
      els.neighborEmpty.textContent = "아직 이웃이 없어요. 마음에 드는 나무 카드에서 「🤝 이웃 추가」를 눌러 보세요.";
      els.neighborEmpty.classList.remove("hidden");
    }
    return;
  }
  els.neighborEmpty?.classList.add("hidden");
  els.neighborList.innerHTML = list.map((n) => `
    <li class="world-neighbor-item${n.is_mutual ? " is-mutual" : ""}">
      <button type="button" class="world-neighbor-row" data-neighbor-jump="${escapeHtml(n.user_id)}">
        <span class="world-neighbor-avatar" aria-hidden="true">${n.is_mutual ? "💛" : "🤝"}</span>
        <span class="world-neighbor-text">
          <b>${escapeHtml(n.garden_name)}</b>
          <small>${n.sector_idx + 1}번 숲 · 마음 ${n.record_days}일째${n.is_mutual ? " · 맞이웃" : ""}</small>
        </span>
        <span class="world-neighbor-go">이동 →</span>
      </button>
    </li>`).join("");
}

function jumpToNeighbor(userId) {
  const info = state.neighbors.get(userId);
  if (!info) return;
  closeModal();
  closeVisitCard();
  if (state.placementMode) exitPlacementMode();
  ensureWorldSectorsFor(info.sector_idx);
  ensureSectorsLoaded(Math.max(0, info.sector_idx - 1), info.sector_idx + 1);
  const px = (info.sector_idx + info.x_pct / 100) * SECTOR_W;
  const py = (info.y_pct / 100) * WORLD_H;
  focusOnWorldPx(px, py, { animate: true, anchorY: 0.52, zoneKey: nearestZoneKey(info.x_pct), sector: info.sector_idx });
  toast(`👥 ${info.sector_idx + 1}번 숲의 “${info.garden_name}”${josaFor(info.garden_name, "object")} 만나러 왔어요`);
  window.setTimeout(() => {
    if (state.open && state.modal === "" && treeRow(userId)) openVisitCard(userId);
  }, 520);
}

function renderFestivalModal() {
  if (!els.festivalBody) return;
  const { weeklyHearts, weeklyGoal, totalHearts, festivalActive } = state.summary;
  const pct = clamp(Math.round((weeklyHearts / weeklyGoal) * 100), 0, 100);
  const remaining = Math.max(0, weeklyGoal - weeklyHearts);
  els.festivalBody.innerHTML = `
    <p class="world-festival-msg">이번 주 모두의 숲에 모인 마음</p>
    <div class="world-festival-big"><b>${weeklyHearts}</b> / ${weeklyGoal}</div>
    <div class="world-festival-modal-track" aria-hidden="true"><i style="width:${pct}%"></i></div>
    <p class="world-festival-msg">${festivalActive ? `✨ ${weeklyGoal}개의 마음이 모여 온 숲에 오로라와 반딧불 축제가 열렸어요!` : `${remaining}개의 마음이 더 모이면 전체 숲에 오로라·반딧불 축제가 열려요! 마음을 남겨 축제를 앞당겨 주세요 ✨`}</p>
    <p class="world-festival-total">지금까지 숲에 모인 마음 ${totalHearts}개 · 이번 주 ${weeklyHearts}개</p>`;
}

function openModal(name) {
  state.modal = name;
  if (els.neighborModal) els.neighborModal.classList.toggle("hidden", name !== "neighbor");
  if (els.milestoneModal) els.milestoneModal.classList.toggle("hidden", name !== "milestone");
  if (els.festivalModal) els.festivalModal.classList.toggle("hidden", name !== "festival");
  if (name === "neighbor") renderNeighborModal();
  if (name === "milestone") renderMilestoneModal();
  if (name === "festival") renderFestivalModal();
}

function closeModal() {
  state.modal = "";
  [els.neighborModal, els.milestoneModal, els.festivalModal].forEach((el) => el?.classList.add("hidden"));
}

function playTreasureFx(el, treasure) {
  if (!el) return;
  const host = el.querySelector(".world-treasure-anchor") || el;
  if (state.reducedMotion) {
    el.classList.add("is-found");
    window.setTimeout(() => el.classList.remove("is-found"), 700);
    return;
  }
  const meta = TREASURE_KINDS[treasure.kind] || TREASURE_KINDS.golden_acorn;
  const fx = document.createElement("span");
  fx.className = "world-treasure-fx";
  fx.setAttribute("aria-hidden", "true");
  const glyphs = [meta.icon, "✦", "✧", "⭐", "💫", "✧", "✦", meta.icon, "✧", "✨"];
  for (let i = 0; i < glyphs.length; i += 1) {
    const piece = document.createElement("i");
    piece.textContent = glyphs[i];
    piece.style.setProperty("--dx", `${Math.round(Math.random() * 160 - 80)}px`);
    piece.style.setProperty("--delay", `${i * 60}ms`);
    piece.style.setProperty("--rot", `${Math.round(Math.random() * 80 - 40)}deg`);
    fx.appendChild(piece);
  }
  const plus = document.createElement("b");
  plus.textContent = `🎁 ${treasure.label} +1`;
  fx.appendChild(plus);
  host.appendChild(fx);
  el.classList.add("is-found");
  window.setTimeout(() => {
    fx.remove();
    el.classList.remove("is-found");
  }, 1800);
}

async function handleTreasureTap(key) {
  const treasure = state.treasures.find((t) => t.treasure_key === key);
  if (!treasure || state.treasuresBusy) return;
  const el = els.stage?.querySelector(`.world-treasure[data-treasure-key="${key}"]`);
  if (!state.me.loggedIn) {
    playTreasureFx(el, treasure);
    toast(`✨ 숨은 보물 「${treasure.label}」${josaFor(treasure.label, "object")} 찾았어요! 로그인하고 받아가세요 🎁`);
    return;
  }
  if (treasure.claimed_by_me) {
    toast(`오늘은 이미 「${treasure.label}」${josaFor(treasure.label, "object")} 받았어요 ✨`);
    return;
  }
  state.treasuresBusy = true;
  try {
    const result = await callClaimTreasure(treasure.treasure_key);
    if (!result) return;
    const claimed = Boolean(result.claimed);
    if (claimed) {
      treasure.claimed_by_me = true;
      treasure.claimed_total = Math.max(0, Math.round(Number(result.claimed_total) || treasure.claimed_total + 1));
      playTreasureFx(el, treasure);
      if (el) {
        el.classList.add("is-claimed");
        const label = el.querySelector(".world-treasure-label");
        if (label) label.textContent = "찾음 ✓";
        el.setAttribute("aria-label", `오늘 이미 찾은 숨은 보물 ${treasure.label} — 눌러서 만나기`);
      }
      const awarded = Number(result.awarded_points) || 0;
      if (awarded > 0) {
        syncBlogBalance(result.blog_points);
        toast(`🎁 「${treasure.label}」 획득! 상상둥의 작업실 +${awarded}P 적립 (보유 ${Number(result.blog_points) || 0} P)`);
      } else {
        toast(`🎁 「${treasure.label}」 획득! 오늘의 숨은 보물을 받았어요 ✨`);
      }
    } else {
      treasure.claimed_by_me = true;
      if (el) el.classList.add("is-claimed");
      toast(`오늘은 이미 「${treasure.label}」${josaFor(treasure.label, "object")} 받았어요 ✨`);
    }
  } catch (error) {
    const msg = String(error?.message || "");
    if (msg.includes("NOT_AUTHENTICATED")) toast("로그인하면 숨은 보물을 받을 수 있어요 🎁");
    else if (msg.includes("TREASURE_NOT_FOUND")) toast("오늘의 보물이 바뀌었어요. 숲을 새로 불러올게요.");
    else toast("보물을 받지 못했어요. 잠시 뒤 다시 시도해 주세요.");
  } finally {
    state.treasuresBusy = false;
  }
}

async function fetchTreasuresSafe() {
  try {
    const rows = await callTreasures();
    state.treasuresLoaded = true;
    return rows;
  } catch (error) {
    state.treasuresLoaded = true;
    if (!isMissingFunctionError(error)) console.warn("TodayForest treasures load failed:", error);
    return [];
  }
}

/* ---------------- 관찰 카드 ---------------- */

function closeVisitCard() {
  state.selectedUserId = "";
  state.heartNotesReq += 1;
  els.card?.classList.add("hidden");
  els.stage?.querySelectorAll(".world-tree.is-selected").forEach((el) => el.classList.remove("is-selected"));
}

function heartStampFor(key) {
  return HEART_STAMP_MAP.get(key) || HEART_STAMP_WARM;
}

function kstDateKey(date = new Date()) {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
  } catch (e) {
    return new Date(date.getTime() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
  }
}

function heartDateLabel(dateStr) {
  const key = String(dateStr || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return "";
  if (key === kstDateKey()) return "오늘";
  return `${Number(key.slice(5, 7))}.${Number(key.slice(8, 10))}`;
}

function cleanHeartNoteInput(text) {
  return String(text || "")
    .replace(/<[^>]*>/g, " ")
    .replace(/(https?:\/\/|www\.[A-Za-z0-9])[^\s<>]*/gi, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, HEART_NOTE_MAX)
    .trim();
}

function syncHeartComposer() {
  if (els.cardStamps) {
    els.cardStamps.querySelectorAll("[data-heart-stamp]").forEach((chip) => {
      const on = chip.dataset.heartStamp === state.selectedStamp;
      chip.classList.toggle("is-selected", on);
      chip.setAttribute("aria-pressed", String(on));
    });
  }
  const raw = els.cardNote?.value || "";
  if (els.cardNoteCount) els.cardNoteCount.textContent = `${Math.min(raw.length, HEART_NOTE_MAX)}/${HEART_NOTE_MAX}`;
  els.cardNote?.classList.toggle("is-near-limit", raw.length >= HEART_NOTE_MAX);
}

function heartNoteMarkup(item) {
  const stamp = heartStampFor(item.stamp_key);
  const when = heartDateLabel(item.cheer_date);
  const note = item.note ? `<p class="world-heart-item-note">${escapeHtml(item.note)}</p>` : "";
  return `<li class="world-heart-item">
    <span class="world-heart-item-stamp" aria-hidden="true">${stamp.icon}</span>
    <div class="world-heart-item-body">
      <div class="world-heart-item-top"><b>${escapeHtml(item.garden_name)}</b><span class="world-heart-item-stampname">${stamp.label}</span><time>${escapeHtml(when)}</time></div>
      ${note}
    </div>
  </li>`;
}

function renderHeartNotes(userId) {
  if (state.selectedUserId !== userId || !els.cardNotes) return;
  const notes = state.heartNotes.get(userId);
  if (notes === undefined) {
    els.cardNotes.innerHTML = '<li class="world-heart-notes-status">마음을 불러오는 중…</li>';
    if (els.cardNotesEmpty) els.cardNotesEmpty.hidden = true;
    return;
  }
  if (!notes.length) {
    els.cardNotes.innerHTML = "";
    if (els.cardNotesEmpty) els.cardNotesEmpty.hidden = false;
    return;
  }
  els.cardNotes.innerHTML = notes.slice(0, HEART_NOTES_LIMIT).map(heartNoteMarkup).join("");
  if (els.cardNotesEmpty) els.cardNotesEmpty.hidden = true;
}

async function loadHeartNotes(treeUserId) {
  const req = (state.heartNotesReq += 1);
  state.heartNotes.delete(treeUserId);
  renderHeartNotes(treeUserId);
  try {
    const notes = await callTreeNotes(treeUserId, HEART_NOTES_LIMIT);
    if (req !== state.heartNotesReq) return;
    state.heartNotes.set(treeUserId, notes);
  } catch (error) {
    if (req !== state.heartNotesReq) return;
    if (isMissingFunctionError(error)) {
      state.heartNotes.set(treeUserId, []);
    } else {
      state.heartNotes.delete(treeUserId);
      if (state.selectedUserId === treeUserId && els.cardNotes) {
        els.cardNotes.innerHTML = '<li class="world-heart-notes-status">마음을 불러오지 못했어요. 잠시 뒤 카드를 다시 열어 주세요.</li>';
        if (els.cardNotesEmpty) els.cardNotesEmpty.hidden = true;
      }
      return;
    }
  }
  renderHeartNotes(treeUserId);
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
  els.stage?.querySelectorAll(".world-tree").forEach((el) => {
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
  els.cardCheers.textContent = String(tree.cheer_count);
  const decos = (tree.decorations || []).filter((key) => DECORATIONS[key]);
  els.cardDecos.innerHTML = decos.length
    ? decos.map(decorChipMarkup).join("")
    : '<span class="world-card-deco-empty">아직 대표 장식이 없어요</span>';
  syncCardNeighborUi();
  renderCardMilestones();
  if (isMe && !state.myStats.loaded) void refreshMyStats();

  // 내 나무: 옮겨 심기 + 도착한 마음함 / 남의 나무: 마음 남기기(스탬프·한마디) + 모인 마음
  state.selectedStamp = HEART_STAMPS[0].key;
  if (els.heartCompose) els.heartCompose.hidden = isMe;
  if (els.cardActions) els.cardActions.hidden = !isMe;
  els.cardMove.hidden = !isMe;
  if (els.cardNote) els.cardNote.value = "";
  syncHeartComposer();
  if (els.cardCheer) {
    els.cardCheer.disabled = state.cheerBusy;
    els.cardCheer.textContent = state.me.loggedIn ? "💛 마음 남기기" : "💛 마음 남기기 (로그인 필요)";
    els.cardCheer.classList.remove("is-done");
  }
  if (els.cardNotesTitle) {
    els.cardNotesTitle.innerHTML = `<span aria-hidden="true">💛</span> ${isMe ? "내 나무에 도착한 마음들" : "이 나무에 모인 마음들"}`;
  }
  if (els.cardNotesEmpty) {
    els.cardNotesEmpty.textContent = isMe
      ? "아직 내 나무에 도착한 마음이 없어요. 친구들이 마음을 남겨 주면 여기에 모여요."
      : "아직 도착한 마음이 없어요. 첫 마음을 남겨 보세요.";
  }
  els.cardFoot.textContent = isMe
    ? "내 나무는 다른 친구들의 모두의 숲에서도 이 모습으로 보여요. 마음 기록 본문은 보이지 않아요."
    : "마음 기록 본문은 보이지 않아요. 정원 이름·나무 단계·일수·기분 성향만 함께해요.";

  els.card.classList.remove("hidden");
  els.card.scrollTop = 0;
  void loadHeartNotes(tree.user_id);

  // 카드가 화면 밖 나무를 가리지 않도록 선택한 나무를 왼편으로 부드럽게 맞춰 줍니다.
  const { vw, vh } = viewportSize();
  const isNarrow = vw <= 720;
  const px = absTreeX(tree);
  const py = absTreeY(tree);
  if (!isNarrow) {
    const targetPanX = vw * 0.36 - px * state.zoom;
    const targetPanY = vh * 0.56 - py * state.zoom;
    moveCameraTo(targetPanX, targetPanY, state.zoom, { animate: !state.reducedMotion, duration: 360 });
  } else {
    const targetPanY = vh * 0.3 - py * state.zoom;
    moveCameraTo(state.panX, targetPanY, state.zoom, { animate: !state.reducedMotion, duration: 360 });
  }
  state.activeZone = nearestZoneKey(tree.x_pct);
  updateActiveZone(state.activeZone, tree.sector_idx);
}

function refreshCardCounts() {
  if (!state.selectedUserId || els.card?.classList.contains("hidden")) return;
  const tree = treeRow(state.selectedUserId);
  if (tree) els.cardCheers.textContent = String(tree.cheer_count);
}

/* ---------------- 따뜻한 마음 남기기 (스탬프 · 짧은 한마디) ---------------- */

function playCheerEffect(treeEl, stampKey = HEART_STAMPS[0].key) {
  if (!treeEl) return;
  if (state.reducedMotion) {
    treeEl.classList.add("is-cheered");
    window.setTimeout(() => treeEl.classList.remove("is-cheered"), 700);
    return;
  }
  const stamp = heartStampFor(stampKey);
  const fx = document.createElement("span");
  fx.className = "world-cheer-fx";
  fx.setAttribute("aria-hidden", "true");
  const heartPath = "M12 20.6C9.2 18.9 3 14.6 3 9.2 3 6.3 5.1 4.2 7.8 4.2c1.6 0 3.1.8 4.2 2.2 1.1-1.4 2.6-2.2 4.2-2.2 2.7 0 4.8 2.1 4.8 5 0 5.4-6.2 9.7-9 11.4z";
  for (let i = 0; i < 12; i += 1) {
    const piece = document.createElement("i");
    const isHeart = i % 2 === 0;
    piece.className = isHeart ? "is-heart" : "is-leaf";
    if (isHeart) {
      piece.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${heartPath}"/></svg>`;
    }
    piece.style.setProperty("--dx", `${Math.round(Math.random() * 140 - 70)}px`);
    piece.style.setProperty("--delay", `${i * 70}ms`);
    piece.style.setProperty("--rot", `${Math.round(Math.random() * 70 - 35)}deg`);
    piece.style.setProperty("--spin", `${Math.round(Math.random() * 120 - 60)}deg`);
    piece.style.setProperty("--scale", `${(0.72 + Math.random() * 0.55).toFixed(2)}`);
    fx.appendChild(piece);
  }
  const plus = document.createElement("b");
  plus.textContent = `${stamp.icon} 마음 +1`;
  fx.appendChild(plus);
  const host = treeEl.querySelector(".world-tree-anchor") || treeEl;
  host.appendChild(fx);
  treeEl.classList.add("is-cheered");
  window.setTimeout(() => {
    fx.remove();
    treeEl.classList.remove("is-cheered");
  }, 2100);
}

function updateTreeCheerDom(tree) {
  const el = els.stage?.querySelector(`.world-tree[data-user-id="${tree.user_id}"]`);
  if (!el) return;
  el.classList.add("is-cheered");
  const tier = heartTierFor(tree.cheer_count);
  HEART_LOVE_CLASSES.forEach((cls) => el.classList.remove(cls));
  el.classList.add(tier.cls);
  el.dataset.loveTier = String(tier.key);
  const love = el.querySelector(".world-tree-love");
  if (love) love.innerHTML = loveSparklesMarkup(tier, hashString(tree.user_id || tree.slot_id));
  let badge = el.querySelector("[data-tree-cheer]");
  if (!badge) {
    badge = document.createElement("span");
    badge.className = "world-tree-cheer";
    badge.dataset.treeCheer = "";
    el.querySelector(".world-tree-tag")?.appendChild(badge);
  }
  if (tree.cheer_count > 0) {
    badge.hidden = false;
    badge.textContent = `💛 ${tree.cheer_count}`;
  }
  window.setTimeout(() => el.classList.remove("is-cheered"), 900);
}

async function handleCheer() {
  const tree = treeRow(state.selectedUserId);
  if (!tree || state.cheerBusy) return;
  if (!state.me.loggedIn) {
    toast("맛보기로 구경 중이에요. 로그인하면 다른 친구 나무에 따뜻한 마음을 남길 수 있어요 💛");
    return;
  }
  if (tree.user_id === state.me.userId) {
    toast("내 나무에는 다른 친구들이 마음을 남겨 줄 거예요 🌱");
    return;
  }
  const stampKey = HEART_STAMP_MAP.has(state.selectedStamp) && state.selectedStamp !== HEART_STAMP_WARM.key
    ? state.selectedStamp
    : HEART_STAMPS[0].key;
  const rawNote = els.cardNote?.value || "";
  if (rawNote.length > HEART_NOTE_MAX) {
    toast("한마디는 40자 안으로 남길 수 있어요.");
    return;
  }
  const note = cleanHeartNoteInput(rawNote);
  state.cheerBusy = true;
  if (els.cardCheer) els.cardCheer.disabled = true;
  try {
    const result = await callCheer(tree.user_id, stampKey, note);
    if (result) {
      tree.cheer_count = Math.max(0, Number(result.cheer_count) || tree.cheer_count);
      const added = Boolean(result.added);
      const effStamp = HEART_STAMP_MAP.has(result.stamp_key) ? result.stamp_key : stampKey;
      const treeEl = els.stage?.querySelector(`.world-tree[data-user-id="${tree.user_id}"]`);
      updateTreeCheerDom(tree);
      refreshCardCounts();
      els.cardCheers.textContent = String(tree.cheer_count);
      if (added) {
        playCheerEffect(treeEl, effStamp);
        els.cardCheer.textContent = "💛 오늘 마음 전달 완료";
        els.cardCheer.classList.add("is-done");
        if (els.cardNote) els.cardNote.value = "";
        syncHeartComposer();
        const hadStats = state.myStats.loaded;
        const prevSent = state.myStats.sentHearts;
        const awarded = Math.max(0, Math.round(Number(result.awarded_points) || 0));
        const sentCount = Number.isFinite(Number(result.sent_hearts_count))
          ? Math.max(0, Math.round(Number(result.sent_hearts_count)))
          : prevSent + 1;
        const todayCount = Number.isFinite(Number(result.hearts_today))
          ? Math.max(0, Math.round(Number(result.hearts_today)))
          : state.myStats.sentToday + 1;
        state.myStats = { ...state.myStats, sentHearts: sentCount, sentToday: todayCount, loaded: true };
        updateMilestoneUi();
        // 방금 남긴 마음 1개를 숲 마음 축제 게이지에도 바로 반영합니다.
        state.summary = {
          ...state.summary,
          weeklyHearts: state.summary.weeklyHearts + 1,
          totalHearts: state.summary.totalHearts + 1,
        };
        state.summary.festivalActive = state.summary.weeklyHearts >= state.summary.weeklyGoal;
        updateFestivalUi();
        const reached = hadStats ? MILESTONES.find((m) => prevSent < m.count && sentCount >= m.count) : null;
        if (awarded > 0) syncBlogBalance(result.blog_points);
        const rewardPart = awarded > 0 ? ` · 상상둥의 작업실 +${awarded}P 적립!` : "";
        const milestonePart = reached ? ` · ${reached.icon} 「${reached.name}」 보상 달성!` : "";
        toast(`“${tree.garden_name}”님에게 따뜻한 마음을 남겼어요 💛 받은 마음 ${tree.cheer_count}${rewardPart}${milestonePart}`);
        await loadHeartNotes(tree.user_id);
      } else {
        els.cardCheer.textContent = "💛 오늘은 이미 마음을 남겼어요";
        els.cardCheer.classList.add("is-done");
        toast("오늘은 이미 마음을 남겼어요. 내일 또 전해요 💛");
      }
    }
  } catch (error) {
    const msg = String(error?.message || "");
    if (msg.includes("NOT_AUTHENTICATED")) {
      toast("로그인하면 따뜻한 마음을 남길 수 있어요 💛");
    } else if (msg.includes("CANNOT_CHEER_SELF")) {
      toast("내 나무는 다른 친구들이 마음을 남겨 줄 거예요 🌱");
    } else if (msg.includes("INVALID_STAMP")) {
      toast("마음 스탬프를 다시 골라 주세요.");
    } else if (msg.includes("WORLD_TREE_NOT_FOUND")) {
      toast("나무가 옮겨졌어요. 숲을 새로 불러올게요.");
      void loadWorld({ focus: "keep" });
    } else {
      toast("마음을 전하지 못했어요. 잠시 뒤 다시 시도해 주세요.");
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
  state.placementMode = true;
  state.pendingSlotId = "";
  els.prompt?.classList.add("hidden");
  closeVisitCard();
  syncPlacementClasses();
  toast("숲의 빛나는 빈 자리를 눌러 주세요 🌱 옆 숲으로 넘어가 새 자리에 심어도 좋아요");
}

function exitPlacementMode() {
  state.placementMode = false;
  state.pendingSlotId = "";
  els.prompt?.classList.add("hidden");
  syncPlacementClasses();
}

function askAboutSlot(slotId) {
  const parsed = parseSlotId(slotId);
  if (!parsed) return;
  const canonical = parsed.slotId;
  if (!state.me.loggedIn) {
    toast("맛보기로 구경 중이에요. 로그인하면 이 자리에 내 나무를 심을 수 있어요 🌱");
    return;
  }
  if (state.placementMode) {
    void placeMyTree(canonical);
    return;
  }
  const occupied = state.trees.some((t) => t.slot_id === canonical);
  if (occupied) return;
  const mine = myTreeRow();
  const zone = ZONES.find((z) => z.key === parsed.zone);
  state.pendingSlotId = canonical;
  const placeLabel = `${parsed.sector + 1}번 숲 ${zone?.label || "숲"}`;
  els.promptText.textContent = mine
    ? `${placeLabel}의 이 빈 자리로 “${mine.garden_name}”${josaFor(mine.garden_name, "object")} 옮겨 심을까요?`
    : `${placeLabel}의 이 빈 자리에 “${state.me.name}”${josaFor(state.me.name, "object")} 심을까요?`;
  els.promptOk.textContent = mine ? "여기로 옮기기" : "여기에 심기";
  els.prompt.classList.remove("hidden");
  syncPlacementClasses();
  const { vw, vh } = viewportSize();
  const px = (parsed.sector + parsed.x / 100) * SECTOR_W;
  const py = (parsed.y / 100) * WORLD_H;
  moveCameraTo(vw * 0.5 - px * state.zoom, vh * 0.45 - py * state.zoom, state.zoom, { animate: true, duration: 360 });
  updateActiveZone(nearestZoneKey(parsed.x), parsed.sector);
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
  const parsed = parseSlotId(slotId);
  if (!parsed) return;
  const canonical = parsed.slotId;
  if (state.trees.some((t) => t.slot_id === canonical && t.user_id !== state.me.userId)) {
    toast("방금 다른 친구가 이 자리에 나무를 심었어요. 다른 빈 자리를 골라 주세요.");
    void loadWorld({ focus: "keep" });
    return;
  }
  state.placeBusy = true;
  if (els.promptOk) els.promptOk.disabled = true;
  try {
    const row = await callUpsert(canonical);
    if (row) {
      state.treeMap.set(row.user_id, row);
      rebuildTreeIndex();
      ensureWorldSectorsFor(row.sector_idx);
      ensureSectorsLoaded(row.sector_idx, row.sector_idx);
      state.loadedSectors.add(row.sector_idx);
      state.placementMode = false;
      state.pendingSlotId = "";
      els.prompt?.classList.add("hidden");
      onTreesUpdated();
      focusOnTree(row, { animate: true, anchorY: 0.55 });
      window.setTimeout(() => {
        const treeEl = els.stage?.querySelector(`.world-tree[data-user-id="${row.user_id}"]`);
        if (treeEl) {
          treeEl.classList.add("is-just-placed");
          window.setTimeout(() => treeEl.classList.remove("is-just-placed"), 1500);
        }
      }, 120);
      const zone = ZONES.find((z) => z.key === parsed.zone);
      toast(`“${row.garden_name}”${josaFor(row.garden_name, "subject")} ${row.sector_idx + 1}번 숲 ${zone?.label || "숲"}에 뿌리를 내렸어요 🌱`);
      window.dispatchEvent(new CustomEvent("todayforest:world-tree-placed", { detail: { slotId: canonical, userId: row.user_id } }));
      void refreshSummary();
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
  focusOnTree(mine, { animate: true, anchorY: 0.55 });
  window.setTimeout(() => {
    if (state.open && myTreeRow()) openVisitCard(mine.user_id);
  }, 420);
}

async function handleRandomTree() {
  if (state.randomBusy) return;
  state.randomBusy = true;
  const token = ++randomToken;
  if (els.randomButton) els.randomButton.disabled = true;
  try {
    const avoid = state.selectedUserId || (state.me.loggedIn ? state.me.userId : "");
    let tree = null;
    try {
      tree = await callRandomTree(avoid);
    } catch (e) {
      tree = null;
    }
    if (token !== randomToken) return;
    if (!tree) {
      const pool = state.trees.filter((t) => t.user_id !== avoid && t.user_id !== state.me.userId);
      if (pool.length) tree = pool[Math.floor(Math.random() * pool.length)];
    }
    if (!tree) {
      toast("아직 구경할 나무가 없어요. 첫 나무가 되어 보세요 🌱");
      return;
    }
    state.treeMap.set(tree.user_id, tree);
    rebuildTreeIndex();
    ensureWorldSectorsFor(tree.sector_idx);
    ensureSectorsLoaded(Math.max(0, tree.sector_idx - 1), tree.sector_idx + 1);
    closeVisitCard();
    focusOnTree(tree, { animate: true, anchorY: 0.55 });
    window.setTimeout(() => {
      if (!state.open || token !== randomToken) return;
      if (treeRow(tree.user_id)) openVisitCard(tree.user_id);
    }, 440);
    toast(`🎲 ${tree.sector_idx + 1}번 숲의 “${tree.garden_name}”${josaFor(tree.garden_name, "object")} 만나러 왔어요`);
  } finally {
    state.randomBusy = false;
    if (els.randomButton) els.randomButton.disabled = false;
  }
}

/* ---------------- 열기 · 닫기 ---------------- */

function onKeyDown(event) {
  if (!state.open) return;
  if (event.key === "Escape") {
    if (state.modal) { closeModal(); return; }
    if (!els.prompt?.classList.contains("hidden")) { cancelSlotPrompt(); return; }
    if (state.placementMode) { exitPlacementMode(); return; }
    if (!els.card?.classList.contains("hidden")) { closeVisitCard(); return; }
    closeWorld();
    return;
  }
  if (els.card?.classList.contains("hidden") && !els.prompt?.classList.contains("hidden")) return;
  if (event.target && /INPUT|TEXTAREA/.test(event.target.tagName || "")) return;
  if (event.key === "ArrowLeft") { state.panX += 180; ensureWorldSpan(); clampPan(); applyCamera(false); syncActiveZoneFromView(); event.preventDefault(); }
  if (event.key === "ArrowRight") { state.panX -= 180; ensureWorldSpan(); clampPan(); applyCamera(false); syncActiveZoneFromView(); event.preventDefault(); }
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
  state.chipScrolledSector = -1;
  state.loaded = false;
  state.mountedRange = { min: -1, max: -1 };
  state.visibleRange = { min: -1, max: -1 };
  state.primarySector = -1;
  randomToken += 1;
  stopCameraMotion();
  resetPointerTracking();
  closeModal();
  document.body.classList.add("forest-world-open");
  els.overlay?.classList.remove("hidden");
  buildBackdrop();
  applyTimeSlot(resolveTimeSlot());
  ensureTilePool();
  refreshZoomBounds();
  state.worldSectors = Math.max(MIN_SECTORS, state.worldSectors);
  applyWorldWidth();
  renderSectorChips();
  state.zoom = clamp(state.vh / 1180, 0.52, 0.92);
  refreshZoomBounds();
  state.panX = 0;
  state.panY = 0;
  clampPan();
  applyCamera(false);
  state.tiles.forEach(parkTile);
  syncPlacementClasses();
  els.card?.classList.add("hidden");
  updateTotalBadge();
  updateSubtitle();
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
  randomToken += 1;
  stopCameraMotion();
  resetPointerTracking();
  closeModal();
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

function resetPointerTracking() {
  activePointers.clear();
  state.dragging = false;
  state.dragMoved = false;
  state.dragPointerId = null;
  state.pinchActive = false;
  els.viewport?.classList.remove("is-pressed", "is-dragging");
}

function bindPointerPan() {
  const viewport = els.viewport;
  if (!viewport) return;

  const beginPinch = () => {
    const pts = Array.from(activePointers.values());
    if (pts.length < 2) return;
    const [a, b] = pts;
    const midX = (a.x + b.x) / 2 - state.vpLeft;
    const midY = (a.y + b.y) / 2 - state.vpTop;
    state.pinchActive = true;
    state.pinchStartDist = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
    state.pinchStartZoom = state.zoom;
    state.pinchWorldX = (midX - state.panX) / state.zoom;
    state.pinchWorldY = (midY - state.panY) / state.zoom;
    state.dragging = false;
    state.dragMoved = true;
    state.dragPointerId = null;
    viewport.classList.remove("is-pressed");
    viewport.classList.add("is-dragging");
    /* 터치 포인터는 브라우저가 자동으로 캡처하므로 별도 setPointerCapture를 부르지 않습니다. */
    activePointers.forEach((pt, id) => {
      if (pt.type === "touch") return;
      try { viewport.setPointerCapture?.(id); } catch (e) { /* 무시 */ }
    });
  };

  viewport.addEventListener("pointerdown", (event) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    stopCameraMotion();
    activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY, type: event.pointerType || "mouse" });
    if (activePointers.size === 1) {
      state.dragging = true;
      state.dragMoved = false;
      state.dragPointerId = event.pointerId;
      state.dragPointerType = event.pointerType || "mouse";
      state.dragStartX = event.clientX;
      state.dragStartY = event.clientY;
      state.dragStartPanX = state.panX;
      state.dragStartPanY = state.panY;
      state.dragLastX = event.clientX;
      state.dragLastY = event.clientY;
      state.dragLastT = performance.now();
      state.dragVX = 0;
      state.dragVY = 0;
      viewport.classList.add("is-pressed");
    } else if (activePointers.size === 2) {
      beginPinch();
    }
  });

  viewport.addEventListener("pointermove", (event) => {
    const tracked = activePointers.get(event.pointerId);
    if (!tracked) return;
    tracked.x = event.clientX;
    tracked.y = event.clientY;

    if (state.pinchActive && activePointers.size >= 2) {
      const pts = Array.from(activePointers.values());
      const [a, b] = pts;
      const midX = (a.x + b.x) / 2 - state.vpLeft;
      const midY = (a.y + b.y) / 2 - state.vpTop;
      const dist = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
      const nextZoom = clamp(state.pinchStartZoom * (dist / state.pinchStartDist), state.minZoom, state.maxZoom);
      state.zoom = nextZoom;
      state.panX = midX - state.pinchWorldX * nextZoom;
      state.panY = midY - state.pinchWorldY * nextZoom;
      ensureWorldSpan();
      clampPan();
      ensureCameraLoop();
      return;
    }

    if (!state.dragging || event.pointerId !== state.dragPointerId) return;
    const now = performance.now();
    const dx = event.clientX - state.dragStartX;
    const dy = event.clientY - state.dragStartY;
    if (!state.dragMoved && Math.hypot(dx, dy) > 7) {
      state.dragMoved = true;
      viewport.classList.add("is-dragging");
      /* 터치는 암묵적 포인터 캡처가 이미 적용됩니다 (캡처 API 호출은 프레임 끊김을 유발해 생략). */
      if (event.pointerType !== "touch") {
        try { viewport.setPointerCapture(event.pointerId); } catch (e) { /* 무시 */ }
      }
    }
    if (!state.dragMoved) return;
    const dt = now - state.dragLastT;
    if (dt > 0 && dt < 120) {
      const instX = (event.clientX - state.dragLastX) / dt;
      const instY = (event.clientY - state.dragLastY) / dt;
      state.dragVX = state.dragVX * 0.4 + instX * 0.6;
      state.dragVY = state.dragVY * 0.4 + instY * 0.6;
      state.dragLastX = event.clientX;
      state.dragLastY = event.clientY;
      state.dragLastT = now;
    }
    state.panX = state.dragStartPanX + dx;
    state.panY = state.dragStartPanY + dy;
    ensureWorldSpan();
    clampPan();
    ensureCameraLoop();
  });

  /* 빈 곳을 두 번 톡톡 → 탭한 지점 중심으로 줌인/줌아웃 (모바일 친화) */
  const detectDoubleTap = (event) => {
    if (state.pinchActive) return;
    const target = event.target;
    if (target && typeof target.closest === "function" && target.closest(".world-tree, .world-slot, button, a")) return;
    const now = performance.now();
    const dx = event.clientX - state.lastTapX;
    const dy = event.clientY - state.lastTapY;
    if (now - state.lastTapT < 330 && Math.hypot(dx, dy) < 38) {
      state.lastTapT = 0;
      state.suppressClickUntil = Date.now() + 320;
      const lx = event.clientX - state.vpLeft;
      const ly = event.clientY - state.vpTop;
      const fitZoom = state.minZoom;
      if (state.zoom > fitZoom * 1.22) {
        zoomAroundLocal(lx, ly, fitZoom, 260);
      } else {
        zoomAroundLocal(lx, ly, Math.min(state.maxZoom, Math.max(state.zoom * 1.5, 0.82)), 260);
      }
      return;
    }
    state.lastTapT = now;
    state.lastTapX = event.clientX;
    state.lastTapY = event.clientY;
  };

  const endPointer = (event) => {
    const id = event ? event.pointerId : null;
    if (id != null) activePointers.delete(id);

    if (state.pinchActive) {
      state.suppressClickUntil = Date.now() + 320;
      if (activePointers.size < 2) {
        state.pinchActive = false;
        viewport.classList.remove("is-dragging");
        syncActiveZoneFromView();
      }
      if (state.dragPointerType !== "touch") {
        try { if (event && id != null && viewport.hasPointerCapture?.(id)) viewport.releasePointerCapture(id); } catch (e) { /* 무시 */ }
      }
      return;
    }

    if (!state.dragging || (event && event.pointerId !== state.dragPointerId)) {
      if (state.dragPointerType !== "touch") {
        try { if (event && id != null && viewport.hasPointerCapture?.(id)) viewport.releasePointerCapture(id); } catch (e) { /* 무시 */ }
      }
      return;
    }
    const moved = state.dragMoved;
    const now = performance.now();
    if (moved) {
      state.suppressClickUntil = Date.now() + 260;
      syncActiveZoneFromView();
      const idle = now - state.dragLastT;
      const speed = Math.hypot(state.dragVX, state.dragVY);
      /* 손가락을 뗀 순간의 속도로 자연스럽게 관성 이동 */
      if (!state.reducedMotion && (!event || event.type === "pointerup") && idle < 90 && speed > 0.12) {
        const cap = 2.6;
        const scale = speed > cap ? cap / speed : 1;
        cameraMomentum = { vx: state.dragVX * scale, vy: state.dragVY * scale, last: now };
        cameraTween = null;
        ensureCameraLoop();
      }
    } else if (event && event.type === "pointerup" && (event.pointerType === "touch" || event.pointerType === "pen")) {
      detectDoubleTap(event);
    }
    state.dragging = false;
    state.dragMoved = false;
    state.dragPointerId = null;
    viewport.classList.remove("is-pressed", "is-dragging");
    if (state.dragPointerType !== "touch") {
      try { if (event && id != null && viewport.hasPointerCapture?.(id)) viewport.releasePointerCapture(id); } catch (e) { /* 무시 */ }
    }
  };
  viewport.addEventListener("pointerup", endPointer);
  viewport.addEventListener("pointercancel", endPointer);
  /* 포인터 캡처 밖에서 버튼을 놓친 경우에도 드래그가 끝나도록 */
  window.addEventListener("pointerup", endPointer);
  window.addEventListener("pointercancel", endPointer);

  viewport.addEventListener("click", (event) => {
    if (Date.now() < state.suppressClickUntil) {
      event.preventDefault();
      event.stopPropagation();
    }
  }, true);
  viewport.addEventListener("dragstart", (event) => event.preventDefault());
  viewport.addEventListener("wheel", (event) => {
    if (!event.ctrlKey && !event.metaKey) return;
    event.preventDefault();
    const lx = event.clientX - state.vpLeft;
    const ly = event.clientY - state.vpTop;
    zoomAroundLocal(lx, ly, state.zoom + (event.deltaY < 0 ? 0.08 : -0.08), 0);
  }, { passive: false });
  /* iOS Safari 핀치로 페이지 전체가 확대되지 않도록 */
  ["gesturestart", "gesturechange", "gestureend"].forEach((type) => {
    viewport.addEventListener(type, (event) => event.preventDefault(), { passive: false });
  });
}

function bindControls() {
  els.closeButton?.addEventListener("click", closeWorld);
  els.retryButton?.addEventListener("click", () => void loadWorld({ focus: "auto" }));
  els.zoomIn?.addEventListener("click", () => centerZoom(0.1));
  els.zoomOut?.addEventListener("click", () => centerZoom(-0.1));
  els.myTreeButton?.addEventListener("click", goToMyTree);
  els.randomButton?.addEventListener("click", () => void handleRandomTree());
  els.sectorPrev?.addEventListener("click", () => stepSector(-1));
  els.sectorNext?.addEventListener("click", () => stepSector(1));
  els.sectorStrip?.addEventListener("click", (event) => {
    const chip = event.target.closest?.(".world-sector-chip");
    if (!chip) return;
    const k = Number(chip.dataset.sector);
    if (!Number.isInteger(k)) return;
    closeVisitCard();
    focusSector(k, true);
  });
  els.cardClose?.addEventListener("click", closeVisitCard);
  els.cardCheer?.addEventListener("click", () => void handleCheer());
  els.cardMove?.addEventListener("click", enterPlacementMode);
  els.cardNeighbor?.addEventListener("click", () => void handleToggleNeighbor());
  els.neighborButton?.addEventListener("click", () => {
    if (!state.me.loggedIn) {
      toast("맛보기로 구경 중이에요. 로그인하면 이웃을 추가하고 이웃의 나무로 찾아갈 수 있어요 🤝");
      return;
    }
    openModal("neighbor");
  });
  els.festivalPill?.addEventListener("click", () => openModal("festival"));
  els.milestoneButton?.addEventListener("click", () => openModal("milestone"));
  els.neighborClose?.addEventListener("click", closeModal);
  els.milestoneClose?.addEventListener("click", closeModal);
  els.festivalClose?.addEventListener("click", closeModal);
  [els.neighborModal, els.milestoneModal, els.festivalModal].forEach((modal) => {
    modal?.addEventListener("click", (event) => {
      if (event.target === modal) closeModal();
    });
  });
  els.neighborList?.addEventListener("click", (event) => {
    const btn = event.target.closest?.("[data-neighbor-jump]");
    if (!btn) return;
    jumpToNeighbor(btn.dataset.neighborJump);
  });
  els.cardStamps?.addEventListener("click", (event) => {
    const chip = event.target.closest?.("[data-heart-stamp]");
    if (!chip) return;
    const key = chip.dataset.heartStamp;
    if (!HEART_STAMP_MAP.has(key) || key === HEART_STAMP_WARM.key) return;
    state.selectedStamp = key;
    syncHeartComposer();
  });
  els.cardNote?.addEventListener("input", syncHeartComposer);
  els.cardNote?.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" || event.isComposing) return;
    event.preventDefault();
    if (els.heartCompose && !els.heartCompose.hidden) void handleCheer();
  });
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

  // 나무 · 빈 자리 · 숨은 보물 클릭 (위임 — 마운트된 타일 전체가 대상)
  els.stage?.addEventListener("click", (event) => {
    if (Date.now() < state.suppressClickUntil) return;
    const treasureEl = event.target.closest(".world-treasure");
    if (treasureEl) {
      void handleTreasureTap(treasureEl.dataset.treasureKey);
      return;
    }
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
    const centerSector = currentSector();
    const centerLocal = currentLocalXPct();
    measureViewport();
    ensureTilePool();
    refreshZoomBounds();
    const { vw, vh } = viewportSize();
    const centerWorldX = (centerSector + centerLocal / 100) * SECTOR_W;
    state.panX = vw * 0.5 - centerWorldX * state.zoom;
    state.panY = vh * 0.5 - 0.5 * WORLD_H * state.zoom;
    clampPan();
    applyCamera(false);
    syncActiveZoneFromView();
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
    if (state.open) {
      updateSubtitle();
      syncPlacementClasses();
      void refreshNeighbors({ silent: true });
      void refreshMyStats();
    }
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
    shell: document.querySelector("#worldShell"),
    viewport: document.querySelector("#worldViewport"),
    stage: document.querySelector("#worldStage"),
    sectors: document.querySelector("#worldSectors"),
    stars: document.querySelector("#worldStars"),
    clouds: document.querySelector("#worldClouds"),
    loading: document.querySelector("#worldLoading"),
    error: document.querySelector("#worldError"),
    errorDesc: document.querySelector("#worldErrorDesc"),
    retryButton: document.querySelector("#worldRetryButton"),
    hint: document.querySelector("#worldHint"),
    sub: document.querySelector("#worldSub"),
    timeBadge: document.querySelector("#worldTimeBadge"),
    totalBadge: document.querySelector("#worldTotalBadge"),
    explorerBar: document.querySelector("#worldExplorerBar"),
    ecoBar: document.querySelector("#worldEcoBar"),
    neighborButton: document.querySelector("#worldNeighborButton"),
    neighborCount: document.querySelector("#worldNeighborCount"),
    festivalPill: document.querySelector("#worldFestivalPill"),
    festivalCount: document.querySelector("#worldFestivalCount"),
    festivalGoal: document.querySelector("#worldFestivalGoal"),
    festivalFill: document.querySelector("#worldFestivalFill"),
    milestoneButton: document.querySelector("#worldMilestoneButton"),
    milestoneIcon: document.querySelector("#worldMilestoneIcon"),
    sentCount: document.querySelector("#worldSentCount"),
    festivalFireflies: document.querySelector("#worldFestivalFireflies"),
    neighborModal: document.querySelector("#worldNeighborModal"),
    neighborClose: document.querySelector("#worldNeighborClose"),
    neighborList: document.querySelector("#worldNeighborList"),
    neighborEmpty: document.querySelector("#worldNeighborEmpty"),
    milestoneModal: document.querySelector("#worldMilestoneModal"),
    milestoneClose: document.querySelector("#worldMilestoneClose"),
    milestoneDesc: document.querySelector("#worldMilestoneDesc"),
    milestoneList: document.querySelector("#worldMilestoneList"),
    festivalModal: document.querySelector("#worldFestivalModal"),
    festivalClose: document.querySelector("#worldFestivalClose"),
    festivalBody: document.querySelector("#worldFestivalBody"),
    sectorStrip: document.querySelector("#worldSectorStrip"),
    sectorPrev: document.querySelector("#worldSectorPrev"),
    sectorNext: document.querySelector("#worldSectorNext"),
    randomButton: document.querySelector("#worldRandomButton"),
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
    cardNeighborWrap: document.querySelector("#worldCardNeighborWrap"),
    cardNeighbor: document.querySelector("#worldCardNeighbor"),
    cardMilestones: document.querySelector("#worldCardMilestones"),
    heartCompose: document.querySelector("#worldHeartCompose"),
    cardStamps: document.querySelector("#worldCardStamps"),
    cardNote: document.querySelector("#worldCardNote"),
    cardNoteCount: document.querySelector("#worldCardNoteCount"),
    cardCheer: document.querySelector("#worldCardCheer"),
    cardActions: document.querySelector("#worldCardActions"),
    cardMove: document.querySelector("#worldCardMove"),
    cardNotesTitle: document.querySelector("#worldCardNotesTitle"),
    cardNotes: document.querySelector("#worldCardNotes"),
    cardNotesEmpty: document.querySelector("#worldCardNotesEmpty"),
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
  focusSector: (index) => focusSector(index, true),
  stepSector: (delta) => stepSector(delta),
  random: () => handleRandomTree(),
  setTimeSlot: (slot) => applyTimeSlot(slot),
  states: () => ({
    open: state.open,
    loaded: state.loaded,
    loading: state.loading,
    trees: state.treeMap.size,
    totalTrees: state.summary.totalTrees,
    totalSectors: state.summary.totalSectors,
    totalHearts: state.summary.totalHearts,
    weeklyHearts: state.summary.weeklyHearts,
    weeklyGoal: state.summary.weeklyGoal,
    festivalActive: state.summary.festivalActive,
    sentHearts: state.myStats.sentHearts,
    sentToday: state.myStats.sentToday,
    neighbors: state.neighbors.size,
    mutualNeighbors: Array.from(state.neighbors.values()).filter((n) => n.is_mutual).length,
    treasures: state.treasures.map((t) => ({ key: t.treasure_key, kind: t.kind, sector: t.sector_idx, x: t.x_pct, y: t.y_pct, claimed: t.claimed_by_me, claimedTotal: t.claimed_total })),
    modal: state.modal,
    worldSectors: state.worldSectors,
    loadedSectors: Array.from(state.loadedSectors).sort((a, b) => a - b),
    mountedSectors: state.tiles
      .filter((tile) => !tile.classList.contains("is-parked"))
      .map((tile) => Number(tile.dataset.sector))
      .sort((a, b) => a - b),
    liveSectors: state.tiles
      .filter((tile) => tile.classList.contains("is-live"))
      .map((tile) => Number(tile.dataset.sector))
      .sort((a, b) => a - b),
    mountedRange: { ...state.mountedRange },
    visibleRange: { ...state.visibleRange },
    activeSector: state.activeSector,
    primarySector: state.primarySector,
    poolSize: state.tiles.length,
    domTrees: document.querySelectorAll("#worldSectors .world-tree").length,
    domSlots: document.querySelectorAll("#worldSectors .world-slot").length,
    zoom: state.zoom,
    minZoom: state.minZoom,
    panX: state.panX,
    panY: state.panY,
    time: state.time,
    activeZone: state.activeZone,
    placementMode: state.placementMode,
    selectedUserId: state.selectedUserId,
    selectedStamp: state.selectedStamp,
    loggedIn: state.me.loggedIn,
    isGuest: state.me.guest,
    viewport: { w: state.vw, h: state.vh },
    momentum: Boolean(cameraMomentum),
    pinch: state.pinchActive,
  }),
  __sectorWidth: SECTOR_W,
  __worldHeight: WORLD_H,
  __slots: LOCAL_SLOTS,
  __zones: ZONES,
  __heartStamps: HEART_STAMPS,
  __milestones: MILESTONES,
};
