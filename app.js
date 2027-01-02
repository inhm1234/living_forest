/* Production mirror of dev/garden-login-test/garden.js v19. */
import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, TODAYFOREST_ENVIRONMENT } from "./todayforest-supabase-config.js";
import {
  DECORATION_RECIPE_CATALOG,
  decorationRecipeByKey,
  decorationRecipeResultCatalog,
  BASIC_DECORATION_ITEM_KEYS,
  BASIC_DECORATION_PLACEMENT_SLOTS,
  moodDecorationPreferences,
  preferredDecorationKeyForMood,
  computeGardenGoalChip,
  computeRewardRecipeHint,
  recipeAvailableByServerList,
  dailyMilestoneForDays,
  computeDailyMilestoneProgress,
  dailyMilestoneChipCopy,
  dailyMilestoneNoteCopy,
} from "./decoration-recipes.js?v=decoration-recipes-v3-2027-01-01-1";
import {
  BEAN_SHOP_EXCHANGE_BEANS,
  beanShopItemByKey,
  beanShopDecorationCatalog,
  beanShopEffectiveItems,
  beanShopCategories,
  beanShopFilterItems,
  beanShopWishChipCopy,
  beanShopCardStatus,
  beanShopPreviewPriceLine,
  beanShopConfirmCopy,
  beanShopExchangeCopy,
  beanShopPreviewState,
} from "./decoration-shop.js?v=decoration-shop-v1-2027-01-01-1";
import {
  MANNEQUIN_SLOT_MAX,
  MANNEQUIN_MEMO_MAX,
  MANNEQUIN_DEFAULT_FRAME,
  MANNEQUIN_TRAVELER_ASSET,
  MANNEQUIN_PREVIEW_OWNED_ITEM_KEYS,
  mannequinPreviewDisplay as mannequinPreviewSample,
  normalizeMannequinDisplay,
  mannequinDisplayIsEmpty,
  mannequinDraftFromDisplay,
  mannequinTrimMemo,
  mannequinMemoCounter,
  mannequinToggleItem,
  mannequinItemsFor,
  mannequinCornerInnerHTML,
} from "./decoration-mannequin.js?v=decoration-mannequin-v1-2027-01-01-1";

const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
    flowType: "pkce",
  },
});

// 나무 상호작용 모듈은 기존 인증 세션과 같은 Supabase 클라이언트를 공유합니다.
window.__todayForestSupabase = supabase;
window.__todayForestShowToast = (...args) => showToast(...args);

// 운영 루트의 로컬 QA 접근 키는 여러 독립 모듈이 같은 안전 규칙을 공유합니다.
const LOCAL_QA_MODE_STORAGE_KEY = "todayforest-local-qa-mode-v1";
const FIRST_DAY_QA_PARAM = "firstDayQa";
const FIRST_DAY_QA_MODES = new Set(["before", "after", "day2"]);
function normalizeFirstDayQaMode(value) {
  const raw = String(value || "").trim().toLowerCase();
  return {
    "0": "before",
    "zero": "before",
    "before": "before",
    "1": "after",
    "after": "after",
    "complete": "after",
    "2": "day2",
    "day2": "day2",
    "return": "day2",
  }[raw] || "";
}
function hasLocalQaAccess() {
  if (!qaPreviewAccessAllowed()) return false;
  const params = new URLSearchParams(window.location.search);
  if (params.get("qa") === "1") return true;
  try {
    return window.localStorage.getItem(LOCAL_QA_MODE_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}
// QA·미리보기 파라미터는 localhost·개발 빌드·미리보기 배포에서만 허용합니다(qa-access.js 가 운영에서 주소를 정리합니다).
function qaPreviewAccessAllowed() {
  const access = window.TODAYFOREST_QA_ACCESS;
  if (access) return Boolean(access.enabled);
  const host = String(window.location.hostname || "").toLowerCase();
  return host === "localhost" || host === "127.0.0.1" || host === "::1" || host === "[::1]"
    || (/\.pages\.dev$/.test(host) && host !== "todayforest.pages.dev");
}
if (TODAYFOREST_ENVIRONMENT !== "production" && window.TODAYFOREST_QA_ACCESS?.allow) {
  window.TODAYFOREST_QA_ACCESS.allow();
}
function requestedFirstDayQaMode() {
  return normalizeFirstDayQaMode(new URL(window.location.href).searchParams.get(FIRST_DAY_QA_PARAM));
}
function firstDayQaRequested() {
  return hasLocalQaAccess() && FIRST_DAY_QA_MODES.has(requestedFirstDayQaMode());
}
window.__todayForestFirstDayQaRequested = firstDayQaRequested;

// 특별친구·친구코드 같은 외부 모듈은 신규 첫날 QA에서 서버 동기화를 시작하지 않습니다.
function publishGardenSessionReady(origin = "garden") {
  if (firstDayQaRequested()) return;
  window.dispatchEvent(new CustomEvent("todayforest:garden-session-ready", {
    detail: {
      origin,
      userId: currentUser?.id || null,
    },
  }));
}


// GA4에는 닉네임·편지 제목·본문·계정 ID처럼 개인을 식별할 수 있는 값은 보내지 않습니다.
// DEV에서는 ?analyticsDebug=1 일 때 콘솔에만 이벤트를 보여주고, 실제 GA4 전송은 하지 않습니다.
const TODAYFOREST_ANALYTICS = window.TODAYFOREST_ANALYTICS || {
  measurementId: "",
  enabled: false,
  debug: false,
  build: "unknown",
};

function analyticsSafeValue(value) {
  if (value === null || value === undefined) return undefined;
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "boolean") return value ? "yes" : "no";
  return String(value).slice(0, 40);
}

function trackTodayForestEvent(eventName, params = {}) {
  try {
    const payload = {
      app_area: "my_garden",
      build: TODAYFOREST_ANALYTICS.build || "unknown",
    };

    Object.entries(params).forEach(([key, value]) => {
      const safeValue = analyticsSafeValue(value);
      if (safeValue !== undefined) payload[key] = safeValue;
    });

    if (TODAYFOREST_ANALYTICS.enabled && typeof window.gtag === "function") {
      window.gtag("event", eventName, payload);
    }

    if (TODAYFOREST_ANALYTICS.debug) {
      window.__todayForestAnalyticsEvents = window.__todayForestAnalyticsEvents || [];
      window.__todayForestAnalyticsEvents.push({ eventName, payload, at: new Date().toISOString() });
      console.info("[TodayForest analytics]", eventName, payload);
    }
  } catch (error) {
    console.warn("TodayForest analytics skipped:", error);
  }
}

// Sheets에는 개인을 식별할 수 있는 값(닉네임, 계정 ID, 편지 제목·본문)을 보내지 않습니다.
// 새 운영 통계는 예전 events 시트와 분리된 todayforest_events 시트에만 기록합니다.
const TODAYFOREST_SHEETS = window.TODAYFOREST_SHEETS || {
  endpointUrl: "",
  projectKey: "",
  enabled: false,
  debug: false,
  environment: "dev",
  build: "unknown",
};

const TODAYFOREST_SHEETS_EVENT_NAMES = new Set([
  "garden_mood_saved",
  "garden_letter_sent",
  "garden_friend_connected",
  "onboarding_started",
  "onboarding_arrival_advanced",
  "onboarding_seed_planted",
  "onboarding_seed_species",
  "onboarding_tree_named",
  "onboarding_first_record_saved",
  "onboarding_garden_entered",
  "onboarding_first_discovery_completed",
  "onboarding_completed",
]);

function sheetsSafeValue(value) {
  if (value === null || value === undefined) return undefined;
  if (typeof value === "number" && Number.isFinite(value)) return String(value).slice(0, 20);
  if (typeof value === "boolean") return value ? "yes" : "no";
  return String(value).slice(0, 40);
}

function trackTodayForestSheetsEvent(eventName, params = {}) {
  try {
    if (!TODAYFOREST_SHEETS_EVENT_NAMES.has(eventName)) return;

    const payload = {
      environment: TODAYFOREST_SHEETS.environment || "unknown",
      build: TODAYFOREST_SHEETS.build || "unknown",
      page_path: window.location.pathname || "/",
    };

    Object.entries(params).forEach(([key, value]) => {
      const safeValue = sheetsSafeValue(value);
      if (safeValue !== undefined) payload[key] = safeValue;
    });

    if (TODAYFOREST_SHEETS.debug) {
      window.__todayForestSheetsEvents = window.__todayForestSheetsEvents || [];
      window.__todayForestSheetsEvents.push({ eventName, payload, at: new Date().toISOString() });
      console.info("[TodayForest Sheets]", eventName, payload);
    }

    if (!TODAYFOREST_SHEETS.enabled || !TODAYFOREST_SHEETS.endpointUrl || !TODAYFOREST_SHEETS.projectKey) {
      return;
    }

    const url = new URL(TODAYFOREST_SHEETS.endpointUrl);
    url.searchParams.set("action", "track_todayforest_event");
    url.searchParams.set("key", TODAYFOREST_SHEETS.projectKey);
    url.searchParams.set("event_name", eventName);
    Object.entries(payload).forEach(([key, value]) => {
      url.searchParams.set(key, value);
    });

    // 기존 운영판과 같은 이미지 비콘 방식: CORS 응답을 읽지 않고도 기록 요청만 보냅니다.
    const beacon = new Image();
    beacon.referrerPolicy = "no-referrer-when-downgrade";
    beacon.src = url.toString();
  } catch (error) {
    console.warn("TodayForest Sheets tracking skipped:", error);
  }
}

function trackTodayForestOperationalEvent(eventName, params = {}) {
  trackTodayForestEvent(eventName, params);
  trackTodayForestSheetsEvent(eventName, params);
}

const DEFAULT_STATE = {
  growth: 0,
  records: [],
  letters: [],
  sentLetters: [],
  // 특별 숲 친구 편지는 일반 동물 편지와 분리된 서버 기록으로 관리합니다.
  specialFriendLetters: [],
  friends: [],
  sharedTrees: [],
  sharedTreeInvites: [],
  sharedTreeNotes: [],
  sharedTreeStartMoments: [],
  foundItems: [],
  profileName: "새 친구",
  treeName: "",
};

// 날씨는 한국 날짜가 바뀔 때마다 각 정원에 새로 정해집니다.
// 맑음 60% · 바람 20% · 비 20% 비율이며, 같은 날에는 새로고침해도 바뀌지 않습니다.
const weatherOptions = [
  { icon: "☀️", text: "햇살이 포근하게 내려와요", className: "sun", message: "햇살이 오늘의 잎을 따뜻하게 감싸요." },
  { icon: "🍃", text: "바람이 가볍게 불어요", className: "wind", message: "바람이 잎 끝을 살짝 흔들고 있어요." },
  { icon: "🌧️", text: "조용히 비가 내려요", className: "rain", message: "구름 아래로 빗방울이 조용히 정원에 내려앉아요." },
];

// 장식은 하루 기록마다 하나씩 발견합니다. 같은 종류가 다시 찾아와도
// 각 발견 기록의 id가 달라서 따로 표시·이동·저장됩니다.
const foundItemCatalog = {
  pink_wildflower: {
    name: "분홍 들꽃",
    detail: "작은 들꽃이 나무 가까이에 피었어요.",
    asset: "assets/decorations/pink-wildflower-wc.webp",
  },
  white_daisies: {
    name: "하얀 데이지",
    detail: "하얀 데이지가 풀밭에 조용히 머물러요.",
    asset: "assets/decorations/white-daisies-wc.webp",
  },
  mushroom_pair: {
    name: "작은 버섯 두 개",
    detail: "작은 버섯 두 개가 나무 아래에 자랐어요.",
    asset: "assets/decorations/mushroom-pair-wc.webp",
  },
  mossy_round_rock: {
    name: "이끼 낀 둥근 돌",
    detail: "이끼 낀 둥근 돌이 숲길 곁에 놓였어요.",
    asset: "assets/decorations/mossy-round-rock-wc.webp",
  },
  amber_mushroom: {
    name: "주황 버섯",
    detail: "햇살빛 주황 버섯이 풀숲에서 고개를 내밀었어요.",
    asset: "assets/decorations/amber-mushroom-wc.webp",
  },
  leafy_pile: {
    name: "낙엽 더미",
    detail: "바람이 모아둔 낙엽이 포근하게 쌓였어요.",
    asset: "assets/decorations/leafy-pile-wc.webp",
  },
  tiny_hedgehog: {
    name: "작은 고슴도치",
    detail: "작은 고슴도치가 잠시 정원 가장자리에 쉬어가요.",
    asset: "assets/decorations/tiny-hedgehog.webp",
  },
  tiny_squirrel: {
    name: "작은 다람쥐",
    detail: "작은 다람쥐가 도토리를 꼭 안고 앉았어요.",
    asset: "assets/decorations/tiny-squirrel.webp",
  },
  branch_letter: {
    name: "낮은 가지의 봉투",
    detail: "낮은 가지에 작은 봉투 하나가 살며시 걸렸어요.",
    asset: "assets/decorations/branch-letter-wc.webp",
  },
  forest_ribbon: {
    name: "숲 리본",
    detail: "바람에 살랑이는 리본이 정원을 꾸며줘요.",
    asset: "assets/decorations/forest-ribbon-wc.webp",
  },
  firefly_jar: {
    name: "반딧불 병",
    detail: "작은 빛들이 유리병 안에서 조용히 반짝여요.",
    asset: "assets/decorations/firefly-jar-wc.webp",
  },
  little_sign: {
    name: "작은 표지판",
    detail: "숲길을 가리키는 작은 표지판이 세워졌어요.",
    asset: "assets/decorations/little-sign-wc.webp",
  },
  // V3(2027-01-01): 매일 기본 장식 4종 추가.
  acorn_mug: {
    name: "도토리 찻잔",
    detail: "따뜻한 차가 담긴 도토리 찻잔이 숲 티타임을 기다려요.",
    asset: "assets/decorations/acorn-mug-wc.webp",
  },
  stone_stepping: {
    name: "조약돌 디딤돌",
    detail: "조약돌 디딤돌이 정원 길을 조용히 이어 줘요.",
    asset: "assets/decorations/stone-stepping-wc.webp",
  },
  paper_windmill: {
    name: "종이 바람개비",
    detail: "바람이 불 때마다 종이 바람개비가 빙글 돌아요.",
    asset: "assets/decorations/paper-windmill-wc.webp",
  },
  mini_bench: {
    name: "작은 나무 벤치",
    detail: "잠시 쉬어 가는 작은 나무 벤치가 놓였어요.",
    asset: "assets/decorations/mini-bench-wc.webp",
  },
  // 레시피 결과물도 일반 장식과 같은 배치·보관 흐름을 사용합니다.
  // 결과 메타데이터는 decoration-recipes.js에서 관리해 레시피 추가 시 앱 본체 수정을 줄입니다.
  ...decorationRecipeResultCatalog(),
  // 🫘 숲콩 상점 1단계 10종 — 구매한 장식도 같은 보관·배치·친구 정원·대표 장식 흐름을 탑니다.
  ...beanShopDecorationCatalog(),
};

// GARDEN INVENTORY V1 -------------------------------------------------------
// 장식은 정원에 놓인 상태(placed)와 보관함에 둔 상태(inventory)를 가집니다.
// 꾸미기 중에는 서버를 바로 바꾸지 않고 초안 상태로만 관리한 뒤, 배치 저장 때 한 번에 확정합니다.
const FOUND_ITEM_STORAGE = Object.freeze({
  PLACED: "placed",
  INVENTORY: "inventory",
});

function normalizedFoundItemStorageState(value) {
  return value === FOUND_ITEM_STORAGE.INVENTORY
    ? FOUND_ITEM_STORAGE.INVENTORY
    : FOUND_ITEM_STORAGE.PLACED;
}

function foundItemStorageState(item) {
  if (gardenDecorateMode && gardenDecorateDraftStorage.has(item?.id)) {
    return normalizedFoundItemStorageState(gardenDecorateDraftStorage.get(item.id));
  }
  return normalizedFoundItemStorageState(item?.storageState);
}

function placedFoundItems(items = state.foundItems || []) {
  return items.filter((item) => foundItemCatalog[item.itemKey] && foundItemStorageState(item) === FOUND_ITEM_STORAGE.PLACED);
}

function inventoryFoundItems(items = state.foundItems || []) {
  return items.filter((item) => foundItemCatalog[item.itemKey] && foundItemStorageState(item) === FOUND_ITEM_STORAGE.INVENTORY);
}

// 같은 종류의 작은 것을 한 묶음으로 보여주기 위한 화면 전용 집계입니다.
// 실제 장식 행과 좌표는 그대로 유지하므로, 보관함에서 꺼낼 때는 묶음 안의 장식 한 개만 placed로 전환합니다.
function groupFoundItemsByItemKey(items = state.foundItems || []) {
  const groups = new Map();

  items.forEach((item, index) => {
    const catalogItem = foundItemCatalog[item?.itemKey];
    if (!catalogItem) return;

    let group = groups.get(item.itemKey);
    if (!group) {
      group = {
        itemKey: item.itemKey,
        catalogItem,
        firstIndex: index,
        all: [],
        placed: [],
        inventory: [],
      };
      groups.set(item.itemKey, group);
    }

    group.all.push(item);
    if (foundItemStorageState(item) === FOUND_ITEM_STORAGE.INVENTORY) {
      group.inventory.push(item);
    } else {
      group.placed.push(item);
    }
  });

  return [...groups.values()].sort((a, b) => a.firstIndex - b.firstIndex);
}

const animalVisitors = {
  bird: {
    kind: "bird",
    icon: "🐦",
    asset: "assets/visitors/forest-bird-idle.svg",
    lookAsset: "assets/visitors/forest-bird-look.svg",
    name: "작은 새",
    deliveryHours: 2,
    sceneClass: "bird",
    speech: "작은 새가 가지에서 편지를 기다리고 있어요.",
    traceIcon: "🪶",
    traceStory: "작은 새가 잠시 쉬어가며 깃털 하나를 남겼어요.",
    position: "branch",
    motion: { waitMin: 4800, waitMax: 8200, lookMin: 700, lookMax: 920 },
  },
  owl: {
    kind: "owl",
    icon: "🦉",
    asset: "assets/visitors/forest-owl-idle.svg",
    lookAsset: "assets/visitors/forest-owl-look.svg",
    name: "부엉이",
    deliveryHours: 2,
    sceneClass: "owl",
    speech: "부엉이가 달빛 같은 눈으로 편지를 기다리고 있어요.",
    traceIcon: "🌙",
    traceStory: "부엉이가 달빛을 머금은 작은 깃털을 남겼어요.",
    position: "branch",
    motion: { waitMin: 6200, waitMax: 10800, lookMin: 820, lookMax: 1120 },
  },
  squirrel: {
    kind: "squirrel",
    icon: "🐿️",
    // 줄기가 없는 초기 정원과, 나무를 탈 수 있는 성장 정원은 자세를 분리합니다.
    // 꾸미기용 tiny-squirrel과도 리소스를 분리해 방문자 역할이 코드에서 섞이지 않게 합니다.
    asset: "assets/visitors/forest-squirrel-trunk-idle.svg",
    lookAsset: "assets/visitors/forest-squirrel-trunk-look.svg",
    groundAsset: "assets/visitors/forest-squirrel-ground-idle.svg",
    groundLookAsset: "assets/visitors/forest-squirrel-ground-look.svg",
    name: "다람쥐",
    deliveryHours: 12,
    sceneClass: "squirrel",
    speech: "다람쥐가 나무 곁에서 편지를 기다리고 있어요.",
    traceIcon: "🌰",
    traceStory: "다람쥐가 도토리 하나를 두고 숲길로 돌아갔어요.",
    position: "branch",
    motion: { waitMin: 5400, waitMax: 9400, lookMin: 760, lookMax: 980 },
  },
  raccoon: {
    kind: "raccoon",
    icon: "🦝",
    asset: "assets/visitors/forest-raccoon-idle.svg",
    lookAsset: "assets/visitors/forest-raccoon-look.svg",
    name: "너구리",
    deliveryHours: 12,
    sceneClass: "raccoon",
    speech: "너구리가 낮은 가지에 앉아 편지를 기다리고 있어요.",
    traceIcon: "🫐",
    traceStory: "너구리가 먹고 남긴 작은 산딸기 껍질을 두고 갔어요.",
    position: "branch",
    motion: { waitMin: 5800, waitMax: 10200, lookMin: 820, lookMax: 1080 },
  },
  rabbit: {
    kind: "rabbit",
    icon: "🐇",
    asset: "assets/visitors/forest-rabbit-idle.svg",
    lookAsset: "assets/visitors/forest-rabbit-alert.svg",
    name: "토끼",
    deliveryHours: 6,
    sceneClass: "rabbit",
    speech: "토끼가 풀밭에서 잠시 귀를 기울이고 있어요.",
    traceIcon: "〰️",
    traceStory: "토끼가 풀잎을 살짝 눌러두고 뛰어갔어요.",
    position: "ground",
    motion: { waitMin: 6000, waitMax: 10500, lookMin: 820, lookMax: 1080 },
  },
  fox: {
    kind: "fox",
    icon: "🦊",
    asset: "assets/visitors/forest-fox-idle.svg",
    lookAsset: "assets/visitors/forest-fox-look.svg",
    name: "아기 여우",
    deliveryHours: 6,
    sceneClass: "fox",
    speech: "아기 여우가 꼬리를 감고 편지를 기다리고 있어요.",
    traceIcon: "🐾",
    traceStory: "아기 여우가 풀밭에 작은 발자국을 남겼어요.",
    position: "ground",
    motion: { waitMin: 5600, waitMax: 9800, lookMin: 760, lookMax: 1040 },
  },
  hedgehog: {
    kind: "hedgehog",
    icon: "🦔",
    // 꾸미기용 tiny-hedgehog와 분리된 방문자 전용 자세입니다.
    asset: "assets/visitors/forest-hedgehog-idle.svg",
    lookAsset: "assets/visitors/forest-hedgehog-sniff.svg",
    name: "고슴도치",
    deliveryHours: 24,
    sceneClass: "hedgehog",
    speech: "고슴도치가 조용히 편지를 기다리고 있어요.",
    traceIcon: "🍂",
    traceStory: "고슴도치가 작은 낙엽 길을 남기고 풀숲으로 돌아갔어요.",
    position: "ground",
    motion: { waitMin: 6800, waitMax: 11800, lookMin: 900, lookMax: 1180 },
  },
  mole: {
    kind: "mole",
    icon: "🐾",
    asset: "assets/visitors/forest-mole-idle.svg",
    lookAsset: "assets/visitors/forest-mole-look.svg",
    name: "두더지",
    deliveryHours: 24,
    sceneClass: "mole",
    speech: "두더지가 흙더미 사이에서 편지를 기다리고 있어요.",
    traceIcon: "🟤",
    traceStory: "두더지가 보드라운 흙자국을 조그맣게 남겼어요.",
    position: "ground",
    motion: { waitMin: 7000, waitMax: 12400, lookMin: 900, lookMax: 1220 },
  },
};

const DEFAULT_ANIMAL_VISITOR_MOTION = Object.freeze({
  waitMin: 5600,
  waitMax: 9800,
  lookMin: 780,
  lookMax: 1040,
});
const ANIMAL_LETTER_DEPARTURE_MS = 1450;
const ANIMAL_LETTER_DEPARTURE_SYNC_GRACE_MS = 180;
const preloadedAnimalVisitorArt = new Set();

// 방문자 미리보기는 실제 정원 데이터를 바꾸지 않는 시각 검수 모드입니다.
// 다른 모듈이 시작되기 전에 몸체 클래스부터 적용해 꾸미기·특별친구가 잠깐 비치는 현상을 줄입니다.
const ANIMAL_PREVIEW_KINDS = new Set(Object.keys(animalVisitors));
const initialAnimalPreviewKind = String(new URL(window.location.href).searchParams.get("animalPreview") || "").trim();
document.body.classList.toggle("animal-preview-clean-mode", ANIMAL_PREVIEW_KINDS.has(initialAnimalPreviewKind));

// 일반 방문자를 처음 만난 사용자가 동물을 직접 눌러볼 수 있도록 돕는 1회성 발견 안내입니다.
// interactionPreview=visitor는 DB와 발견 기록을 건드리지 않는 검수 전용 모드입니다.
const ANIMAL_INTERACTION_DISCOVERY_STORAGE_PREFIX = "todayforest-animal-interaction-discovered-v1";
const ANIMAL_INTERACTION_PREVIEW_MODE = new URL(window.location.href).searchParams.get("interactionPreview") === "visitor";
// statusPreview=priority는 실제 편지·방문자·특별친구 데이터를 바꾸지 않고
// 상태바 우선순위와 자동 복귀 규칙만 확인하는 검수 전용 모드입니다.
const GARDEN_STATUS_PRIORITY_PREVIEW_MODE = new URL(window.location.href).searchParams.get("statusPreview") === "priority";

// 서버는 퇴장 뒤 animal_kind를 비워 둡니다. 다른 기기에서도 같은 짧은 흔적을 보여주기 위한 공용 표시입니다.
const genericAnimalTrace = {
  kind: "trace",
  name: "숲친구",
  sceneClass: "generic",
  traceIcon: "🍃",
  traceStory: "숲친구가 풀잎을 살짝 흔들어 두고 숲길로 돌아갔어요.",
};

const ANIMAL_DELIVERY_STORAGE_PREFIX = "todayforest-dev-animal-delivery-v2";
const ANIMAL_DELIVERY_QUEUE_STORAGE_PREFIX = "todayforest-dev-animal-delivery-queue-v3";
// 배송을 마친 편지는 보낸 편지함에 쌓지 않습니다.
// 사용자가 편지 화면을 열었을 때 한 번만 도착 장면을 보여주기 위한 짧은 보관함입니다.
const ANIMAL_DELIVERY_ARRIVAL_STORAGE_PREFIX = "todayforest-dev-animal-delivery-arrivals-v4";
// 홈 화면 안내는 기록을 남긴 다음 날부터, 계정별로 조용히 한 번씩 보여줍니다.
const PWA_INSTALL_LATER_STORAGE_PREFIX = "todayforest-pwa-install-later-v1";
const PWA_INSTALL_COMPLETE_STORAGE_PREFIX = "todayforest-pwa-install-complete-v1";
const PWA_INSTALL_LATER_MS = 7 * 24 * 60 * 60 * 1000;
// 받은 편지 1차 화면 검수용입니다. 실제 친구 편지 데이터는 건드리지 않고,
// URL에 ?receivedPreview=1~6 을 붙였을 때만 로컬 테스트 봉투를 추가합니다.
const RECEIVED_LETTER_PREVIEW_STORAGE_PREFIX = "todayforest-dev-received-preview-v1";
// 테스트 친구 계정으로 로그인할 수 없는 DEV 검수용 공유나무입니다.
// 실제 공유나무 테이블·제안·친구 데이터는 건드리지 않고, 현재 브라우저에만 저장합니다.
const DEV_SHARED_TREE_STORAGE_PREFIX = "todayforest-dev-shared-tree-preview-v1";
// 운영 화면에서는 QA 기능을 기본적으로 숨깁니다.
// 이 브라우저에서 주소에 ?qa=1을 한 번 붙였을 때만 로컬 저장소에 활성화됩니다.
// ?qa=0을 붙이면 다시 숨깁니다.
function resolveLocalQaMode() {
  const params = new URLSearchParams(window.location.search);
  const requested = params.get("qa");

  if (!qaPreviewAccessAllowed()) {
    // 운영에서는 ?qa=1 과 저장된 로컬 QA 플래그를 모두 무시하고 정리합니다.
    try { window.localStorage.removeItem(LOCAL_QA_MODE_STORAGE_KEY); } catch { /* 무시 */ }
    if (requested !== null) {
      params.delete("qa");
      const query = params.toString();
      window.history.replaceState(null, "", `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash || ""}`);
    }
    return false;
  }

  try {
    if (requested === "1") window.localStorage.setItem(LOCAL_QA_MODE_STORAGE_KEY, "1");
    if (requested === "0") window.localStorage.removeItem(LOCAL_QA_MODE_STORAGE_KEY);
  } catch (error) {
    console.warn("TodayForest local QA preference skipped:", error);
  }

  if (requested !== null) {
    params.delete("qa");
    const query = params.toString();
    const cleanUrl = `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash || ""}`;
    window.history.replaceState(null, "", cleanUrl);
  }

  try {
    return window.localStorage.getItem(LOCAL_QA_MODE_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}
const LOCAL_QA_MODE_ENABLED = resolveLocalQaMode();
let firstDayQaMode = LOCAL_QA_MODE_ENABLED ? requestedFirstDayQaMode() : "";
document.documentElement.classList.toggle("local-qa-mode", LOCAL_QA_MODE_ENABLED);
document.documentElement.classList.toggle("first-day-qa-mode", Boolean(firstDayQaMode));
if (firstDayQaMode) document.documentElement.dataset.firstDayQa = firstDayQaMode;

// PHASE 7.6 성장 카메라 QA는 운영 루트의 로컬 QA 모드에서만 동작합니다.
// 실제 나무의 단계·서버 기록·돌봄 상태는 바꾸지 않고, 장면 이미지 한 장만 강제로 교체합니다.
// 사용 예: ?qa=1&growthQa=3&growthFrame=2
const SHARED_TREE_V2_GROWTH_QA_STAGE_PARAM = "growthQa";
const SHARED_TREE_V2_GROWTH_QA_FRAME_PARAM = "growthFrame";
function resolveSharedTreeV2GrowthQa() {
  if (!LOCAL_QA_MODE_ENABLED) return null;
  const params = new URLSearchParams(window.location.search);
  const stage = Number(params.get(SHARED_TREE_V2_GROWTH_QA_STAGE_PARAM));
  if (!Number.isInteger(stage) || stage < 1 || stage > 5) return null;

  const requestedFrame = params.get(SHARED_TREE_V2_GROWTH_QA_FRAME_PARAM);
  const parsedFrame = requestedFrame === null ? null : Number(requestedFrame);
  const frame = Number.isInteger(parsedFrame) && parsedFrame >= 0 && parsedFrame <= 2
    ? parsedFrame
    : null;

  return Object.freeze({ stage, frame });
}
const SHARED_TREE_V2_GROWTH_QA = resolveSharedTreeV2GrowthQa();

// PHASE 7.7 성장 순간 QA:
// ?qa=1&growthQa=3&growthFrame=2&growthMoment=1&growthFrom=1
// 실제 서버 기록을 바꾸지 않고 지정한 이전 프레임에서 현재 QA 프레임으로 한 번 전환합니다.
const SHARED_TREE_V2_GROWTH_MOMENT_QA_PARAM = "growthMoment";
const SHARED_TREE_V2_GROWTH_MOMENT_FROM_PARAM = "growthFrom";
const SHARED_TREE_V2_GROWTH_WILL_CHANGE_EVENT = "todayforest:shared-tree-growth-will-change";
const SHARED_TREE_V2_GROWTH_DID_CHANGE_EVENT = "todayforest:shared-tree-growth-did-change";
const SHARED_TREE_V2_CARE_SAVED_EVENT = "todayforest:shared-tree-care-saved";
function resolveSharedTreeV2GrowthMomentQa() {
  if (!LOCAL_QA_MODE_ENABLED || !SHARED_TREE_V2_GROWTH_QA) return null;
  const params = new URLSearchParams(window.location.search);
  if (params.get(SHARED_TREE_V2_GROWTH_MOMENT_QA_PARAM) !== "1") return null;

  const targetFrame = Number(SHARED_TREE_V2_GROWTH_QA.frame ?? 0);
  const requestedFromRaw = params.get(SHARED_TREE_V2_GROWTH_MOMENT_FROM_PARAM);
  const requestedFrom = requestedFromRaw === null ? Number.NaN : Number(requestedFromRaw);
  const fromFrame = Number.isInteger(requestedFrom) && requestedFrom >= 0 && requestedFrom <= 2
    ? requestedFrom
    : Math.max(0, targetFrame - 1);
  if (fromFrame === targetFrame) return null;
  return Object.freeze({ fromFrame });
}
const SHARED_TREE_V2_GROWTH_MOMENT_QA = resolveSharedTreeV2GrowthMomentQa();
let sharedTreeV2GrowthMomentQaPlayed = false;

// DEV 공유나무 v2 로컬 검수에서 현재 선택한 행동 주체입니다. 서버에는 저장되지 않습니다.
let sharedTreeV2DevActor = "me";
// 공유나무를 보고 있을 때 새로고침해도 같은 나무로 돌아오기 위한 주소 상태입니다.
const SHARED_TREE_URL_PARAM = "sharedTree";
const TOGETHER_FOREST_URL_PARAM = "togetherForest";
// PHASE 9.1 숲 깊이 이동은 실제 나무가 충분히 쌓이기 전에도 운영 화면에서 안전하게 검수할 수 있습니다.
// ?qa=1&forestQaTrees=13 처럼 사용하며, 실제 공유나무·친구·서버 기록은 전혀 바꾸지 않습니다.
const TOGETHER_FOREST_DEPTH_QA_TREES_PARAM = "forestQaTrees";
function resolveTogetherForestDepthQa() {
  if (!LOCAL_QA_MODE_ENABLED) return null;
  const params = new URLSearchParams(window.location.search);
  const requestedCount = Number(params.get(TOGETHER_FOREST_DEPTH_QA_TREES_PARAM));
  if (!Number.isInteger(requestedCount) || requestedCount < 1 || requestedCount > 30) return null;
  return Object.freeze({ completedCount: requestedCount });
}
const TOGETHER_FOREST_DEPTH_QA = resolveTogetherForestDepthQa();
// PHASE 9.3: 실제 시각을 기다리지 않고 낮·노을·밤의 숲 숨결을 검수하는 QA 전용 값입니다.
// ?qa=1&forestQaPeriod=day|sunset|night 에서만 적용되며 운영 데이터에는 저장되지 않습니다.
const TOGETHER_FOREST_AMBIENCE_QA_PERIOD_PARAM = "forestQaPeriod";
function resolveTogetherForestAmbienceQaPeriod() {
  if (!LOCAL_QA_MODE_ENABLED) return "";
  const requestedPeriod = new URLSearchParams(window.location.search).get(TOGETHER_FOREST_AMBIENCE_QA_PERIOD_PARAM);
  return ["day", "sunset", "night"].includes(requestedPeriod) ? requestedPeriod : "";
}
const TOGETHER_FOREST_AMBIENCE_QA_PERIOD = resolveTogetherForestAmbienceQaPeriod();
// 새 공유나무가 시작된 순간은 참여자마다 한 번만, 약 2초 동안 조용히 보여줍니다.
const SHARED_TREE_START_MOMENT_DURATION_MS = 2200;
// 오래된 편지 정책을 실제 시간으로 기다리지 않고 안전하게 검수하기 위한 DEV 전용 테스트입니다.
// 실제 garden_letters와 분리된 DEV 전용 테이블만 사용합니다.
// 준비는 ?retentionTest=21|wind|31&retentionReset=1 일 때만, 검수는 retentionTest 주소에서만 동작합니다.

const stageRules = [
  { stage: 1, min: 0, max: 1, label: "아주 작은 새싹", shortLabel: "작은 새싹", asset: "tree_stage01.webp" },
  { stage: 2, min: 2, max: 3, label: "깨어나는 새싹", shortLabel: "깨어난 새싹", asset: "tree_stage02.webp" },
  { stage: 3, min: 4, max: 6, label: "줄기를 올린 새싹", shortLabel: "자라는 새싹", asset: "tree_stage03.webp" },
  { stage: 4, min: 7, max: 10, label: "처음 나무가 된 마음", shortLabel: "어린 마음 나무", asset: "tree_stage04.webp" },
  { stage: 5, min: 11, max: 15, label: "건강하게 자라는 어린 나무", shortLabel: "건강한 어린 나무", asset: "tree_stage05.webp" },
  { stage: 6, min: 16, max: 21, label: "완성을 준비하는 마음 나무", shortLabel: "완성 직전의 나무", asset: "tree_stage06.webp" },
  { stage: 7, min: 22, max: 30, label: "첫 완성 마음 나무", shortLabel: "첫 완성 나무", asset: "tree_stage07.webp" },
  { stage: 8, min: 31, max: 45, label: "완성 뒤에도 자라는 마음 나무", shortLabel: "풍성해진 나무", asset: "tree_stage08.webp" },
  { stage: 9, min: 46, max: 60, label: "꽃과 생기가 피어난 나무", shortLabel: "꽃이 피어난 나무", asset: "tree_stage09.webp" },
  { stage: 10, min: 61, max: 90, label: "작은 정원을 품은 나무", shortLabel: "정원이 생긴 나무", asset: "tree_stage10.webp" },
  { stage: 11, min: 91, max: 120, label: "깊고 안정된 마음 나무", shortLabel: "깊어진 마음 나무", asset: "tree_stage11.webp" },
  { stage: 12, min: 121, max: 180, label: "초록이 머무는 마음 정원", shortLabel: "마음 정원", asset: "tree_stage12.webp" },
  { stage: 13, min: 181, max: 240, label: "작은 숲이 시작된 마음", shortLabel: "작은 숲의 시작", asset: "tree_stage13.webp" },
  { stage: 14, min: 241, max: Infinity, label: "완성된 마음의 숲", shortLabel: "마음의 숲", asset: "tree_stage14.webp" },
];

const TREE_GROWTH_V2_BASE = "assets/garden/tree_growth_v2/";
const TREE_GROWTH_MAP_URL = `${TREE_GROWTH_V2_BASE}tree_growth_stage_map_v1.json`;
const FOREST_YEAR_COMPLETE_COUNT = 365;

const moodMap = {
  happy: { icon: "😊", label: "기뻤어" },
  excited: { icon: "💓", label: "설렜어" },
  proud: { icon: "✨", label: "뿌듯했어" },
  grateful: { icon: "🌷", label: "고마웠어" },
  comfortable: { icon: "😌", label: "편안했어" },
  calm: { icon: "🌿", label: "차분했어" },
  good: { icon: "🙂", label: "괜찮았어" },
  complex: { icon: "🌀", label: "복잡했어" },
  tired: { icon: "😮‍💨", label: "지쳤어" },
  sad: { icon: "😢", label: "슬펐어" },
  upset: { icon: "💧", label: "속상했어" },
  anxious: { icon: "☁️", label: "불안했어" },
  neutral: { icon: "😐", label: "무덤덤했어" },
  lonely: { icon: "🌙", label: "외로웠어" },
  frustrated: { icon: "🌫️", label: "답답했어" },
  angry: { icon: "🔥", label: "화났어" },
  regretful: { icon: "🍂", label: "아쉬웠어" },
  disappointed: { icon: "💭", label: "서운했어" },
};

const MAX_SELECTED_MOODS = 3;
const MOOD_VALUE_SEPARATOR = "|";

function normalizeMoodKeys(value) {
  const source = Array.isArray(value)
    ? value
    : String(value || "").split(MOOD_VALUE_SEPARATOR);
  const normalized = [];
  source.forEach((item) => {
    const key = String(item || "").trim();
    if (!key || !moodMap[key] || normalized.includes(key)) return;
    normalized.push(key);
  });
  return normalized.slice(0, MAX_SELECTED_MOODS);
}

function serializeMoodKeys(value) {
  return normalizeMoodKeys(value).join(MOOD_VALUE_SEPARATOR);
}

function moodEntries(value, { fallback = true } = {}) {
  const keys = normalizeMoodKeys(value);
  const resolvedKeys = keys.length || !fallback ? keys : ["good"];
  return resolvedKeys.map((key) => ({ key, ...moodMap[key] }));
}

function primaryMood(value) {
  return moodEntries(value)[0] || { key: "good", ...moodMap.good };
}

function moodChipsMarkup(value, className = "record-mood-chip") {
  return moodEntries(value).map((mood) => `
    <span class="${className}"><span aria-hidden="true">${mood.icon}</span>${escapeHTML(mood.label)}</span>
  `).join("");
}

// 특별친구 편지는 일반 방문 동물과 같은 작성 화면을 사용하지만,
// 저장·배송 상태는 특별친구 전용 RPC로 완전히 분리합니다.
const specialForestFriendPreviewCatalog = {
  forest_unicorn: {
    key: "forest_unicorn",
    icon: "🦄",
    name: "숲 유니콘",
    encounterText: "오늘, 누군가에게 마음을 전하고 싶나요?",
  },
};
let activeSpecialForestFriendPreviewKey = "";
let activeSpecialForestFriendEncounterKey = "";

function activeSpecialForestFriendPreview() {
  return specialForestFriendPreviewCatalog[activeSpecialForestFriendPreviewKey] || null;
}

function activeSpecialForestFriendEncounter() {
  return specialForestFriendPreviewCatalog[activeSpecialForestFriendEncounterKey] || null;
}

let currentUser = null;
let state = cloneDefault();
let selectedMoods = [];
let moodOptionsExpanded = false;
let selectedFeedbackCategory = "idea";
let activeFeedbackTab = "write";
let activeLetterId = null;
let selectedLetterRecipientId = "";
let activeInviteLink = "";
let pendingFriendInvite = null;
let invitePreviewHandled = false;
let toastTimer = null;
// 창 복귀(focus) 시 전체 재조회는 60초 이상 자리를 비웠고, 마지막 자동 재조회 후 60초가 지났을 때만 합니다.
let lastWindowBlurAt = 0;
let lastHiddenAt = 0;
let lastFocusAutoRefreshAt = 0;
const FOCUS_REFRESH_MIN_AWAY_MS = 60000;
const FOCUS_REFRESH_MIN_INTERVAL_MS = 60000;
let authBusy = false;
let authRetryHandler = null;
let authLoadFailed = false;
// 로그인하지 않은 방문자는 먼저 공개 소개 화면을 보고, 버튼을 눌렀을 때 로그인 화면으로 이동합니다.
const initialEntryParams = new URL(window.location.href).searchParams;
const initialSharedMemoryEntry = initialEntryParams.get("sharedMemory") === "1";
let sharedMemoryEntryContextActive = initialSharedMemoryEntry;
const SHARED_MEMORY_START_INTENT_KEY = "todayforest_shared_memory_start_intent_v1";
const SHARED_MEMORY_START_INTENT_TTL_MS = 2 * 60 * 60 * 1000;
let sharedMemoryReturnNoticeShown = false;

function rememberSharedMemoryStartIntent() {
  try {
    window.sessionStorage.setItem(SHARED_MEMORY_START_INTENT_KEY, JSON.stringify({
      intent: "start-my-forest",
      createdAt: Date.now(),
    }));
  } catch (error) {
    console.warn("TodayForest shared-memory intent save skipped:", error);
  }
}

function sharedMemoryStartIntentPending() {
  try {
    const raw = window.sessionStorage.getItem(SHARED_MEMORY_START_INTENT_KEY);
    if (!raw) return false;
    const saved = JSON.parse(raw);
    const valid = saved?.intent === "start-my-forest"
      && Number.isFinite(Number(saved?.createdAt))
      && Date.now() - Number(saved.createdAt) <= SHARED_MEMORY_START_INTENT_TTL_MS;
    if (!valid) window.sessionStorage.removeItem(SHARED_MEMORY_START_INTENT_KEY);
    return valid;
  } catch (error) {
    try {
      window.sessionStorage.removeItem(SHARED_MEMORY_START_INTENT_KEY);
    } catch (_storageError) {
      // 저장소 접근 자체가 막힌 브라우저에서도 공유 링크는 소개 화면으로만 남습니다.
    }
    return false;
  }
}

function clearSharedMemoryStartIntent() {
  try {
    window.sessionStorage.removeItem(SHARED_MEMORY_START_INTENT_KEY);
  } catch (error) {
    console.warn("TodayForest shared-memory intent clear skipped:", error);
  }
}

// 완성 나무 공유 링크는 감상·서비스 소개 전용입니다.
// 이전에 중단한 친구 초대/친구 코드 의도가 브라우저 세션에 남아 있어도
// 공유 링크를 다시 여는 것만으로 관계 확인창이 뒤늦게 실행되지 않도록 분리합니다.
if (initialSharedMemoryEntry) {
  window.sessionStorage.removeItem("todayforest_pending_friend_invite");
  window.sessionStorage.removeItem("todayforest_pending_friend_code");
}

let publicEntryView = initialSharedMemoryEntry
  ? "shared-memory"
  : "home";
let activeFriendGardenId = "";
let activeFriendFruitRecords = [];
let activeFriendFruitName = "";
let pendingFriendRelationshipEnd = null;
let returnedLetterSeenTimer = null;
let activeHeartFruitMode = "mine";
let activeHeartFruitRecordId = "";
let heartFruitVisibilityReady = true;
let heartFruitRevealForcedThisPage = false;
let pendingHeartFruitCompletionReveal = false;
let heartFruitRevealRunning = false;
let heartFruitRevealMessageTimer = null;
let heartFruitRevealHideTimer = null;
let heartFruitRevealFinishTimer = null;
const HEART_FRUIT_CEREMONY_DURATION_MS = 7000;
const HEART_FRUIT_CEREMONY_MESSAGE_DELAY_MS = 3000;
const HEART_FRUIT_CEREMONY_MESSAGE_HIDE_MS = 6100;

const HEART_FRUIT_COMPLETE_COUNT = 30;
const HEART_FRUIT_REVEAL_STORAGE_PREFIX = "todayforest-heart-fruit-revealed-v1";
// 마음 열매는 몸통이 아니라 잎과 잔가지가 있는 수관에만 맺힙니다.
// 좌표는 투명 열매 레이어 기준이며, 아래 중앙의 굵은 몸통 영역은 의도적으로 비워 둡니다.
const HEART_FRUIT_POSITIONS = Object.freeze([
  [39, 14], [51, 12], [63, 16],
  [28, 22], [40, 21], [53, 23], [66, 21], [77, 25],
  [22, 31], [32, 29], [44, 32], [57, 29], [70, 32], [82, 30],
  [14, 40], [25, 38], [37, 41], [50, 37], [63, 40], [75, 38], [87, 41],
  [18, 49], [30, 47], [41, 51], [59, 49], [70, 51], [82, 48],
  [25, 57], [72, 56], [82, 54]
]);
// 전나무(pine_b)는 수관이 위로 길고 좁아서 넓은 숲나무 기준 좌표를 그대로 쓰면 열매가 가지 밖 허공에 뜹니다.
// 전나무 잎·가지 실루엣에 맞춘 전용 좌표(30개, 위→아래 6층)입니다. 다 자란 전나무(성장 배율 1.0) 기준이며,
// living-tree-rig.js가 전나무에서만 #heartFruitLayer를 같은 밑동 기준·성장 단계 배율(0.88~1.0)로 함께 확대/축소합니다.
// 다른 수종(classic·벚나무·단풍·버드나무)과 친구 정원은 기존 HEART_FRUIT_POSITIONS를 그대로 씁니다.
const HEART_FRUIT_POSITIONS_PINE = Object.freeze([
  [47, 16], [51.5, 16],
  [44.5, 26], [48.8, 26], [53, 26],
  [38.5, 35], [43, 35], [47, 35], [53.5, 35], [57.5, 35],
  [32.5, 48], [37, 48], [41.5, 48], [46, 48], [55.5, 48], [60, 48], [64.5, 48],
  [27.5, 66], [32.5, 66], [37.5, 66], [42.5, 66], [55, 66], [60, 66], [65, 66],
  [31, 82], [37, 82], [43, 82], [56, 82], [62, 82], [68, 82]
]);
// 마음 열매는 나무 위에 얹지 않고 정원 왼쪽 아래 수채화 바구니 하나에 전체 마음 수를 모아 보여줍니다.
// 1개 이상이면 바구니를 보여주고, 100개 이상이면 바구니가 금빛으로 바뀝니다.
// 표시 규칙만 바꾸며 저장 값·포인트·성장 규칙은 그대로입니다.
const HEART_FRUIT_BASKET_MIN_COUNT = 1;
const HEART_FRUIT_BASKET_GOLD_COUNT = 100;
const HEART_FRUIT_PREVIEW_MAX_COUNT = 200;
let activeSharedTreeId = "";
let activeTogetherForestFriendId = "";
let pendingSharedTreeInvite = null;
const sharedTreeNextCycleBusyFriendIds = new Set();
// 함께한 숲의 과거 나무 목록은 친구별로 필요할 때만 펼칩니다.
const expandedTogetherForestFriendIds = new Set();
// PHASE 9.1: 함께한 숲의 공간형 화면에서 친구별로 현재 보고 있는 숲 깊이를 기억합니다.
// 서버 기록이 아니라 한 번의 화면 탐색 안에서만 유지되는 가벼운 UI 상태입니다.
const togetherForestPathPageByFriendId = new Map();
const TOGETHER_FOREST_PATH_PAGE_SIZE = 6;
// PHASE 9.2: 숲의 작은 흔적 말풍선은 한 번에 하나만 조용히 열립니다.
let activeTogetherForestTraceButton = null;
let togetherForestTraceMessageTimer = null;
const TOGETHER_FOREST_TRACE_MESSAGE_DURATION_MS = 3200;
const sharedTreeV2DetailRequests = new Map();
let sharedTreeStartMomentPlaying = false;
let sharedTreeStartMomentTimer = null;
// DEV Animal Visit v2: V1의 한 마리 상태와 분리된, 최대 두 마리의 계정 공통 방문 목록입니다.
let activeAnimalVisit = null;
let activeAnimalV2Visits = [];
let selectedAnimalV2VisitId = "";
let animalVisitSyncBusy = false;
let animalVisitArrivalTimer = null;
let animalVisitSafetyTimer = null;
let animalDepartureTimer = null;
let animalVisitorLifeTimer = null;
let animalInteractionDiscoveryNudgeTimer = null;
let animalInteractionDiscoverySignature = "";
let animalInteractionPreviewDiscovered = false;
// 편지함을 열어 둔 동안에만 30초마다 배송 상태를 다시 읽습니다.
// 정원 전체 데이터를 주기적으로 다시 불러오지 않기 위한 별도 타이머입니다.
let lettersRefreshTimer = null;
let lettersRefreshBusy = false;
let animalEncounterVisitId = "";
let animalEncounterAnchorVisitId = "";
let pendingExpiredLetterReturn = null;
let pendingRetentionNextVisitNoticeCount = 0;
let retentionWindTimer = null;
let retentionWindRefreshBusy = false;
let retentionCleanupRanOnThisPage = false;
let deferredInstallPrompt = null;
// GARDEN STATUS BAR v2: 본문 열기와 다음 소식 넘기기를 분리하고,
// 새 동물 소식은 잠깐 우선 노출한 뒤 다른 소식과 함께 순환합니다.
const GARDEN_STATUS_ROTATE_MS = 7000;
const GARDEN_STATUS_ANIMAL_HIGHLIGHT_MS = 4800;
const GARDEN_STATUS_SPECIAL_FRIEND_RETURNED_SESSION_KEY = "todayforest-special-friend-returned-attention-v1";
let gardenStatusItems = [];
let gardenStatusIndex = 0;
let gardenStatusRotateTimer = null;
let gardenStatusTransient = null;
let gardenStatusTransientTimer = null;
const GARDEN_STATUS_ACCOUNT_STORAGE_SESSION_KEY = "todayforest-account-storage-status-seen-v1";
let gardenAnimalStatusSignature = "";
let gardenAnimalStatusPriorityUntil = 0;
// 나무 상호작용을 아직 발견하지 못한 사용자에게만 상태바 팁을 보여줍니다.
// 실제 발견 여부와 현재 나무를 부를 수 있는지는 tree-animal-call.js가 전달합니다.
let gardenTreeInteractionState = window.__todayForestTreeInteractionState || {
  authenticated: false,
  ready: false,
  discovered: true,
};
let treeNamePromptedForUserId = "";
let gardenWorldResizeObserver = null;
let friendGardenWorldResizeObserver = null;
// FIRST-WALK TUTORIAL v2.3
// 기록이 없는 계정에게만 “숲빛을 따라 첫 기록을 남기는” 짧은 산책을 보여줍니다.
// DB 컬럼 없이도 첫 기록·첫 발견이 끝나면 자동으로 사라지고, 중간에 나가면 다음 접속에 다시 이어집니다.
// 마지막에는 발견한 작은 것을 잠깐 바라볼 수 있는 마무리 카드를 보여줍니다.
let gardenTutorialPhase = "";
let gardenTutorialTimer = null;
let firstWalkGuideLayoutTimer = null;
let firstWalkGuideTravelTimer = null;
let firstWalkGuidePosition = null;
let firstWalkCompletionFoundItemId = "";
let foundItemRewardRevealTimer = null;
let foundItemRewardRevealItem = null;
let foundItemRewardRevealGuest = false;
let foundItemRewardRevealRecipe = null;
let gardenGoalChipState = null;
let guestPreviewFoundItemKey = "";
// ?tutorialPreview=intro 는 실제 기록·성장·장식을 건드리지 않는 검수 전용 산책입니다.
// 이미 오늘 기록한 계정에서도 처음부터 끝까지 확인할 수 있도록 메모리에서만 진행 상태를 가집니다.
const tutorialSandbox = { recorded: false, found: false };

// WELCOME PREVIEW v5
// ?welcomePreview=1 은 실제 카카오 계정·기록·친구·편지 DB를 읽거나 바꾸지 않는 손님맞이 전용 검수 모드입니다.
function isWelcomePreviewMode() {
  return new URL(window.location.href).searchParams.get("welcomePreview") === "1";
}

// COORDINATE-WORLD-V1: 모든 기기에서 같은 정원 구도를 쓰는 내부 기준 크기입니다.
const GARDEN_WORLD = Object.freeze({ width: 390, height: 540 });

// 발견한 작은 것은 평소에는 고정돼 있고, 꾸미기 모드에서만 사용자가 옮길 수 있습니다.
// 실제 저장 전의 위치는 별도 초안으로만 들고 있어 취소하면 바로 원래 자리로 돌아갑니다.
let gardenDecorateMode = false;
let gardenDecorateSaving = false;
let gardenDecorateDraftPositions = new Map();
let gardenDecorateDraftStorage = new Map();
let gardenDecorateNoticeTimer = null;
let selectedFoundItemId = null;
let activeFoundItemDrag = null;
let activeGardenInventoryItemKey = "";
let gardenInventoryMultiOpen = false;
let gardenInventoryMultiQuantity = 2;
let gardenInventoryManagerReturnFocus = null;
let gardenDecorateBaselinePositions = new Map();
let gardenDecorateBaselineStorage = new Map();
let activeDecorationRecipeKey = "";
let decorationRecipeExchangeBusy = false;
let decorationRecipeReturnFocus = null;

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => Array.from(document.querySelectorAll(selector));
const els = {
  publicHome: $("#publicHome"),
  sharedMemoryEntry: $("#sharedMemoryEntry"),
  sharedMemoryExplore: $("#sharedMemoryExplore"),
  backToPublicHome: $("#backToPublicHome"),
  gardenStage: $("#gardenStage"),
  gardenWorld: $("#gardenWorld"),
  treeWrap: $("#treeWrap"),
  treeImage: $("#treeImage"),
  heartFruitLayer: $("#heartFruitLayer"),
  heartFruitBasket: $("#heartFruitBasket"),
  heartFruitBasketCount: $("#heartFruitBasketCount"),
  openHeartFruits: $("#openHeartFruits"),
  heartFruitCount: $("#heartFruitCount"),
  heartFruitRevealMessage: $("#heartFruitRevealMessage"),
  heartFruitCeremonyLock: $("#heartFruitCeremonyLock"),
  treeNameLabel: $("#treeNameLabel"),
  weatherButton: $("#weatherButton"),
  weatherIcon: $("#weatherIcon"),
  weatherText: $("#weatherText"),
  rainLayer: $("#rainLayer"),
  dayCount: $("#dayCount"),
  treeStageLabel: $("#treeStageLabel"),
  gardenStatusBar: $("#gardenStatusBar"),
  gardenStatusMain: $("#gardenStatusMain"),
  gardenStatusIcon: $("#gardenStatusIcon"),
  gardenStatusText: $("#gardenStatusText"),
  gardenStatusNext: $("#gardenStatusNext"),
  gardenStatusCount: $("#gardenStatusCount"),
  gardenStatusMore: $("#gardenStatusMore"),
  visitorButton: $("#visitorButton"),
  visitorImage: $("#visitorImage"),
  visitorEmoji: $("#visitorEmoji"),
  visitorName: $("#visitorName"),
  visitorHint: $("#visitorHint"),
  activeAnimal: $("#activeAnimal"),
  activeAnimalEmoji: $("#activeAnimalEmoji"),
  activeAnimalSpeech: $("#activeAnimalSpeech"),
  animalTrace: $("#animalTrace"),
  animalTraceIcon: $("#animalTraceIcon"),
  animalV2Layer: $("#animalV2Layer"),
  animalV2TraceLayer: $("#animalV2TraceLayer"),
  animalEncounterCard: $("#animalEncounterCard"),
  animalEncounterClose: $("#animalEncounterClose"),
  animalEncounterQuiet: $("#animalEncounterQuiet"),
  animalEncounterSend: $("#animalEncounterSend"),
  animalEncounterIcon: $("#animalEncounterIcon"),
  animalEncounterKicker: $("#animalEncounterKicker"),
  animalEncounterTitle: $("#animalEncounterTitle"),
  animalEncounterText: $("#animalEncounterText"),
  animalEncounterTime: $("#animalEncounterTime"),
  animalEncounterPreviewNote: $("#animalEncounterPreviewNote"),
  letterComposerTitle: $("#letterComposerTitle"),
  letterComposerFootnote: $("#letterComposerFootnote"),
  nextVisitorText: $("#nextVisitorText"),
  branchLetters: $("#branchLetters"),
  foundItemsLayer: $("#foundItemsLayer"),
  foundItemSparkle: $("#foundItemSparkle"),
  foundItemHint: $("#foundItemHint"),
  foundItemRewardReveal: $("#foundItemRewardReveal"),
  foundItemRewardKicker: $("#foundItemRewardKicker"),
  foundItemRewardImage: $("#foundItemRewardImage"),
  foundItemRewardName: $("#foundItemRewardName"),
  foundItemRewardDetail: $("#foundItemRewardDetail"),
  foundItemRewardDestination: $("#foundItemRewardDestination"),
  foundItemRewardRecipeNote: $("#foundItemRewardRecipeNote"),
  foundItemRewardRecipeAction: $("#foundItemRewardRecipeAction"),
  foundItemRewardActions: $("#foundItemRewardActions"),
  foundItemRewardAction: $("#foundItemRewardAction"),
  foundItemRewardDismiss: $("#foundItemRewardDismiss"),
  foundItemRewardBadge: $("#foundItemRewardBadge"),
  foundItemRewardBeanNote: $("#foundItemRewardBeanNote"),
  foundItemRewardMilestoneNote: $("#foundItemRewardMilestoneNote"),
  foundItemHintKicker: $("#foundItemHintKicker"),
  foundItemHintText: $("#foundItemHintText"),
  gardenGoalRow: $("#gardenGoalRow"),
  gardenGoalChip: $("#gardenGoalChip"),
  gardenGoalChipIcon: $("#gardenGoalChipIcon"),
  gardenGoalChipText: $("#gardenGoalChipText"),
  gardenMilestoneRow: $("#gardenMilestoneRow"),
  gardenMilestoneChip: $("#gardenMilestoneChip"),
  gardenMilestoneChipText: $("#gardenMilestoneChipText"),
  gardenMilestoneDialog: $("#gardenMilestoneDialog"),
  gardenMilestoneClose: $("#gardenMilestoneClose"),
  gardenMilestoneContent: $("#gardenMilestoneContent"),
  gardenInventoryMilestone: $("#gardenInventoryMilestone"),
  gardenBeanRow: $("#gardenBeanRow"),
  gardenBeanShopChip: $("#gardenBeanShopChip"),
  gardenBeanBalance: $("#gardenBeanBalance"),
  gardenBeanShopChipLabel: $("#gardenBeanShopChipLabel"),
  gardenWishChip: $("#gardenWishChip"),
  gardenWishChipText: $("#gardenWishChipText"),
  gardenWishProgressBar: $("#gardenWishProgressBar"),
  gardenBeanShopDialog: $("#gardenBeanShopDialog"),
  gardenShopClose: $("#gardenShopClose"),
  gardenShopContent: $("#gardenShopContent"),
  gardenShopBalancePill: $("#gardenShopBalancePill"),
  gardenShopBalance: $("#gardenShopBalance"),
  openBeanShopFromDecorate: $("#openBeanShopFromDecorate"),
  gardenDisplayStand: $("#gardenDisplayStand"),
  gardenMannequinDialog: $("#gardenMannequinDialog"),
  gardenMannequinClose: $("#gardenMannequinClose"),
  gardenMannequinContent: $("#gardenMannequinContent"),
  gardenInventoryExchange: $("#gardenInventoryExchange"),
  gardenInventoryExchangeBean: $("#gardenInventoryExchangeBean"),
  gardenInventoryExchangeNote: $("#gardenInventoryExchangeNote"),
  gardenInventoryExchangeConfirm: $("#gardenInventoryExchangeConfirm"),
  gardenInventoryExchangeConfirmText: $("#gardenInventoryExchangeConfirmText"),
  gardenInventoryExchangeCancel: $("#gardenInventoryExchangeCancel"),
  gardenInventoryExchangeOk: $("#gardenInventoryExchangeOk"),
  gardenDecorateControls: $("#gardenDecorateControls"),
  openGardenDecorate: $("#openGardenDecorate"),
  gardenDecorateEditActions: $("#gardenDecorateEditActions"),
  gardenDecorateGuide: $("#gardenDecorateGuide"),
  gardenDecorateSelectedAction: $("#gardenDecorateSelectedAction"),
  gardenDecorateInventory: $("#gardenDecorateInventory"),
  gardenDecorateInventoryCount: $("#gardenDecorateInventoryCount"),
  gardenDecorateInventoryList: $("#gardenDecorateInventoryList"),
  gardenInventoryManager: $("#gardenInventoryManager"),
  gardenInventoryManagerClose: $("#gardenInventoryManagerClose"),
  gardenInventoryManagerImage: $("#gardenInventoryManagerImage"),
  gardenInventoryManagerTitle: $("#gardenInventoryManagerTitle"),
  gardenInventoryManagerCounts: $("#gardenInventoryManagerCounts"),
  gardenInventoryPlaceOne: $("#gardenInventoryPlaceOne"),
  gardenInventoryOpenMulti: $("#gardenInventoryOpenMulti"),
  gardenInventoryMulti: $("#gardenInventoryMulti"),
  gardenInventoryQuantityMinus: $("#gardenInventoryQuantityMinus"),
  gardenInventoryQuantity: $("#gardenInventoryQuantity"),
  gardenInventoryQuantityPlus: $("#gardenInventoryQuantityPlus"),
  gardenInventoryPlaceMany: $("#gardenInventoryPlaceMany"),
  openDecorationRecipes: $("#openDecorationRecipes"),
  decorationRecipeDialog: $("#decorationRecipeDialog"),
  decorationRecipeClose: $("#decorationRecipeClose"),
  decorationRecipeContent: $("#decorationRecipeContent"),
  cancelGardenDecorate: $("#cancelGardenDecorate"),
  autoArrangeGardenDecorate: $("#autoArrangeGardenDecorate"),
  saveGardenDecorate: $("#saveGardenDecorate"),
  navLetterBadge: $("#navLetterBadge"),
  stageMessage: $("#stageMessage"),
  gardenApp: $("#gardenApp"),
  firstWalkTutorial: $("#firstWalkTutorial"),
  firstWalkTutorialTap: $("#firstWalkTutorialTap"),
  firstWalkGuideLight: $("#firstWalkGuideLight"),
  firstWalkGuideTrail: $("#firstWalkGuideTrail"),
  firstWalkTutorialLabel: $("#firstWalkTutorialLabel"),
  firstWalkTutorialCount: $("#firstWalkTutorialCount"),
  firstWalkTutorialTitle: $("#firstWalkTutorialTitle"),
  firstWalkTutorialBody: $("#firstWalkTutorialBody"),
  firstWalkTutorialHint: $("#firstWalkTutorialHint"),
  firstWalkCompleteAction: $("#firstWalkCompleteAction"),
  recordTutorialNote: $("#recordTutorialNote"),
  recordTutorialPreview: $("#recordTutorialPreview"),
  moodMoreToggle: $("#moodMoreToggle"),
  moodMoreOptions: $("#moodMoreOptions"),
  selectedMoodSummary: $("#selectedMoodSummary"),
  selectedMoodChips: $("#selectedMoodChips"),
  moodSelectionStatus: $("#moodSelectionStatus"),
  sheetOverlay: $("#sheetOverlay"),
  recordSheet: $("#recordSheet"),
  recordsSheet: $("#recordsSheet"),
  heartFruitSheet: $("#heartFruitSheet"),
  heartFruitSheetTitle: $("#heartFruitSheetTitle"),
  heartFruitSummary: $("#heartFruitSummary"),
  heartFruitPicker: $("#heartFruitPicker"),
  heartFruitDetail: $("#heartFruitDetail"),
  heartFruitDetailDate: $("#heartFruitDetailDate"),
  heartFruitDetailMoods: $("#heartFruitDetailMoods"),
  heartFruitDetailLine: $("#heartFruitDetailLine"),
  heartFruitDetailMore: $("#heartFruitDetailMore"),
  heartFruitVisibilityStatus: $("#heartFruitVisibilityStatus"),
  heartFruitVisibilityButton: $("#heartFruitVisibilityButton"),
  friendsSheet: $("#friendsSheet"),
  lettersSheet: $("#lettersSheet"),
  feedbackSheet: $("#feedbackSheet"),
  supportSheet: $("#supportSheet"),
  treeNameSheet: $("#treeNameSheet"),
  treeNameForm: $("#treeNameForm"),
  treeNameInput: $("#treeNameInput"),
  letterComposerSheet: $("#letterComposerSheet"),
  feedbackWriteTab: $("#feedbackWriteTab"),
  feedbackHistoryTab: $("#feedbackHistoryTab"),
  feedbackWritePanel: $("#feedbackWritePanel"),
  feedbackHistoryPanel: $("#feedbackHistoryPanel"),
  feedbackHistoryList: $("#feedbackHistoryList"),
  feedbackForm: $("#feedbackForm"),
  feedbackMessage: $("#feedbackMessage"),
  recordForm: $("#recordForm"),
  oneLine: $("#oneLine"),
  detailText: $("#detailText"),
  detailWrap: $("#detailWrap"),
  toggleDetail: $("#toggleDetail"),
  recordsSummary: $("#recordsSummary"),
  recordMoodSummary: $("#recordMoodSummary"),
  recordList: $("#recordList"),
  recordsStats: $("#recordsStats"),
  recordsCalendarLabel: $("#recordsCalendarLabel"),
  recordsCalendarPrev: $("#recordsCalendarPrev"),
  recordsCalendarNext: $("#recordsCalendarNext"),
  recordsCalendarGrid: $("#recordsCalendarGrid"),
  recordsCalendarDetail: $("#recordsCalendarDetail"),
  recordDraftNote: $("#recordDraftNote"),
  recordSaveError: $("#recordSaveError"),
  recordSaveErrorText: $("#recordSaveErrorText"),
  recordRetryButton: $("#recordRetryButton"),
  letterList: $("#letterList"),
  sentLetterList: $("#sentLetterList"),
  openLetterComposer: $("#openLetterComposer"),
  letterFriendHint: $("#letterFriendHint"),
  letterForm: $("#letterForm"),
  letterRecipientList: $("#letterRecipientList"),
  letterCarrierPreview: $("#letterCarrierPreview"),
  letterTitle: $("#letterTitle"),
  letterMessage: $("#letterMessage"),
  friendsList: $("#friendsList"),
  friendsTotal: $("#friendsTotal"),
  friendCount: $("#friendCount"),
  friendsOverview: $("#friendsOverview"),
  friendInvitePanel: $("#friendInvitePanel"),
  openFriendInvitePanel: $("#openFriendInvitePanel"),
  backToFriendsList: $("#backToFriendsList"),
  createInviteButton: $("#createInviteButton"),
  inviteLinkWrap: $("#inviteLinkWrap"),
  inviteLink: $("#inviteLink"),
  copyInviteLink: $("#copyInviteLink"),
  inviteExpiry: $("#inviteExpiry"),
  devTestFriendBox: $("#devTestFriendBox"),
  enableDevFriendButton: $("#enableDevFriendButton"),
  friendVisit: $("#friendVisit"),
  friendVisitStage: $("#friendVisitStage"),
  friendGardenWorld: $("#friendGardenWorld"),
  friendFoundItemsLayer: $("#friendFoundItemsLayer"),
  friendVisitName: $("#friendVisitName"),
  friendVisitTree: $("#friendVisitTree"),
  friendHeartFruitLayer: $("#friendHeartFruitLayer"),
  openFriendHeartFruits: $("#openFriendHeartFruits"),
  friendHeartFruitCount: $("#friendHeartFruitCount"),
  friendVisitDayCount: $("#friendVisitDayCount"),
  friendVisitStageLabel: $("#friendVisitStageLabel"),
  friendVisitWeatherIcon: $("#friendVisitWeatherIcon"),
  friendVisitWeatherText: $("#friendVisitWeatherText"),
  friendVisitRainLayer: $("#friendVisitRainLayer"),
  friendVisitTreeWrap: $("#friendVisitTreeWrap"),
  friendVisitMessage: $("#friendVisitMessage"),
  returnToMyGarden: $("#returnToMyGarden"),
  returnToFriendsFromFriendVisit: $("#returnToFriendsFromFriendVisit"),
  friendVisitManage: $("#friendVisitManage"),
  removeFriendFromVisit: $("#removeFriendFromVisit"),
  friendRelationshipEndModal: $("#friendRelationshipEndModal"),
  friendRelationshipEndName: $("#friendRelationshipEndName"),
  cancelFriendRelationshipEnd: $("#cancelFriendRelationshipEnd"),
  confirmFriendRelationshipEnd: $("#confirmFriendRelationshipEnd"),
  friendInviteModal: $("#friendInviteModal"),
  sharedTreeInviteModal: $("#sharedTreeInviteModal"),
  sharedTreeInviteFrom: $("#sharedTreeInviteFrom"),
  sharedTreeInviteTitle: $("#sharedTreeInviteTitle"),
  sharedTreeInviteBody: $("#sharedTreeInviteBody"),
  acceptSharedTreeInviteButton: $("#acceptSharedTreeInviteButton"),
  laterSharedTreeInviteButton: $("#laterSharedTreeInviteButton"),
  sharedTreeStartMoment: $("#sharedTreeStartMoment"),
  sharedTreeStartMomentTitle: $("#sharedTreeStartMomentTitle"),
  sharedTreeStartMomentBody: $("#sharedTreeStartMomentBody"),
  togetherForestView: $("#togetherForestView"),
  togetherForestFriendName: $("#togetherForestFriendName"),
  togetherForestSummary: $("#togetherForestSummary"),
  togetherForestLoop: $("#togetherForestLoop"),
  togetherForestCurrent: $("#togetherForestCurrent"),
  togetherForestCompletedList: $("#togetherForestCompletedList"),
  togetherForestCompletedCount: $("#togetherForestCompletedCount"),
  returnToFriendsFromTogetherForest: $("#returnToFriendsFromTogetherForest"),
  returnToFriendsFromTogetherForestBottom: $("#returnToFriendsFromTogetherForestBottom"),
  sharedTreeView: $("#sharedTreeView"),
  sharedTreePartnerName: $("#sharedTreePartnerName"),
  sharedTreeStageCopy: $("#sharedTreeStageCopy"),
  sharedTreeProgressCopy: $("#sharedTreeProgressCopy"),
  sharedTreeProgressCount: $("#sharedTreeProgressCount"),
  sharedTreeLifecycle: $("#sharedTreeLifecycle"),
  sharedTreeLifecycleBadge: $("#sharedTreeLifecycleBadge"),
  sharedTreeLifecycleDates: $("#sharedTreeLifecycleDates"),
  sharedTreeLeaves: $("#sharedTreeLeaves"),
  sharedTreeTodayRow: $("#sharedTreeTodayRow"),
  sharedTreeFireflies: $("#sharedTreeFireflies"),
  sharedTreeMyLight: $("#sharedTreeMyLight"),
  sharedTreePartnerLight: $("#sharedTreePartnerLight"),
  sharedTreeLightsMeet: $("#sharedTreeLightsMeet"),
  sharedTreeSeedGlow: $("#sharedTreeSeedGlow"),
  sharedTreeImage: $("#sharedTreeImage"),
  sharedTreeLegacyProgress: $("#sharedTreeLegacyProgress"),
  sharedTreeV2Panel: $("#sharedTreeV2Panel"),
  sharedTreeV2StageTitle: $("#sharedTreeV2StageTitle"),
  sharedTreeV2StageDescription: $("#sharedTreeV2StageDescription"),
  sharedTreeV2StageBadge: $("#sharedTreeV2StageBadge"),
  sharedTreeV2Lifecycle: $("#sharedTreeV2Lifecycle"),
  sharedTreeV2Trace: $("#sharedTreeV2Trace"),
  sharedTreeV2Handoff: $("#sharedTreeV2Handoff"),
  sharedTreeV2CareTitle: $("#sharedTreeV2CareTitle"),
  sharedTreeV2TodayState: $("#sharedTreeV2TodayState"),
  sharedTreeV2CareOptions: $("#sharedTreeV2CareOptions"),
  sharedTreeV2Story: $("#sharedTreeV2Story"),
  sharedTreeV2RecentStory: $("#sharedTreeV2RecentStory"),
  sharedTreeV2DevTools: $("#sharedTreeV2DevTools"),
  sharedTreeV2DevDay: $("#sharedTreeV2DevDay"),
  sharedTreeV2DevNextDay: $("#sharedTreeV2DevNextDay"),
  sharedTreeV2DevReset: $("#sharedTreeV2DevReset"),
  sharedTreeRecordLightButton: $("#sharedTreeRecordLightButton"),
  sharedTreeMemoryNote: $("#sharedTreeMemoryNote"),
  sharedTreeCompletionSummary: $("#sharedTreeCompletionSummary"),
  sharedTreeCompletionLoop: $("#sharedTreeCompletionLoop"),
  sharedTreeKeepsake: $("#sharedTreeKeepsake"),
  sharedTreeKeepsakePreviewImage: $("#sharedTreeKeepsakePreviewImage"),
  sharedTreeKeepsakePreviewTitle: $("#sharedTreeKeepsakePreviewTitle"),
  sharedTreeKeepsakePreviewMeta: $("#sharedTreeKeepsakePreviewMeta"),
  sharedTreeKeepsakePreviewNote: $("#sharedTreeKeepsakePreviewNote"),
  sharedTreeKeepsakePartnerOption: $("#sharedTreeKeepsakePartnerOption"),
  sharedTreeKeepsakeIncludePartner: $("#sharedTreeKeepsakeIncludePartner"),
  sharedTreeKeepsakeSave: $("#sharedTreeKeepsakeSave"),
  sharedTreeKeepsakeShare: $("#sharedTreeKeepsakeShare"),
  sharedTreeKeepsakeStatus: $("#sharedTreeKeepsakeStatus"),
  sharedTreeMyNoteText: $("#sharedTreeMyNoteText"),
  sharedTreePartnerNoteLabel: $("#sharedTreePartnerNoteLabel"),
  sharedTreePartnerNoteText: $("#sharedTreePartnerNoteText"),
  sharedTreeNoteForm: $("#sharedTreeNoteForm"),
  sharedTreeNoteInput: $("#sharedTreeNoteInput"),
  sharedTreeNoteCount: $("#sharedTreeNoteCount"),
  sharedTreeNoteSubmit: $("#sharedTreeNoteSubmit"),
  sharedTreeNoteInputLabel: $("#sharedTreeNoteInputLabel"),
  sharedTreeNoteHelp: $("#sharedTreeNoteHelp"),
  sharedTreeV2Home: $("#sharedTreeV2Home"),
  sharedTreeV2HomeStatus: $("#sharedTreeV2HomeStatus"),
  sharedTreeV2HomeActorHint: $("#sharedTreeV2HomeActorHint"),
  sharedTreeV2HomeWithdraw: $("#sharedTreeV2HomeWithdraw"),
  returnToFriendsFromSharedTree: $("#returnToFriendsFromSharedTree"),
  friendInviteFrom: $("#friendInviteFrom"),
  acceptFriendInviteButton: $("#acceptFriendInviteButton"),
  declineFriendInviteButton: $("#declineFriendInviteButton"),
  letterModal: $("#letterModal"),
  letterFrom: $("#letterFrom"),
  letterModalTitle: $("#letterModalTitle"),
  letterBody: $("#letterBody"),
  letterDelivery: $("#letterDelivery"),
  letterDate: $("#letterDate"),
  toast: $("#toast"),
  authScreen: $("#authScreen"),
  welcomePreview: $("#welcomePreview"),
  welcomeArrivalAdvance: $("#welcomeArrivalAdvance"),
  welcomePlantButton: $("#welcomePlantButton"),
  welcomeKakaoButton: $("#welcomeKakaoButton"),
  welcomePreviewHandoff: $("#welcomePreviewHandoff"),
  welcomeSpeciesSheet: $("#welcomeSpeciesSheet"),
  welcomeSpeciesConfirm: $("#welcomeSpeciesConfirm"),
  welcomeNameSheet: $("#welcomeNameSheet"),
  welcomeNameForm: $("#welcomeNameForm"),
  welcomeNameInput: $("#welcomeNameInput"),
  welcomeNameError: $("#welcomeNameError"),
  welcomeWalkLayer: $("#welcomeWalkLayer"),
  welcomeWalkIntro: $("#welcomeWalkIntro"),
  welcomeWalkTreeName: $("#welcomeWalkTreeName"),
  welcomeRecordCard: $("#welcomeRecordCard"),
  welcomeRecordLine: $("#welcomeRecordLine"),
  welcomeRecordSave: $("#welcomeRecordSave"),
  welcomeRecordPreviewNote: $("#welcomeRecordPreviewNote"),
  welcomeFirstTree: $("#welcomeFirstTree"),
  welcomeFirstFlower: $("#welcomeFirstFlower"),
  welcomeTreeBirthCopy: $("#welcomeTreeBirthCopy"),
  gardenApp: $("#gardenApp"),
  authError: $("#authError"),
  authErrorText: $("#authErrorText"),
  authRetryButton: $("#authRetryButton"),
  signInKakao: $("#signInKakao"),
  guestPreviewButton: $("#guestPreviewButton"),
  guestPreviewBanner: $("#guestPreviewBanner"),
  guestPreviewKakao: $("#guestPreviewKakao"),
  guestPreviewExit: $("#guestPreviewExit"),
  guestRecordSheet: $("#guestRecordSheet"),
  guestRecordClose: $("#guestRecordClose"),
  guestRecordLine: $("#guestRecordLine"),
  guestRecordNote: $("#guestRecordNote"),
  guestRecordSave: $("#guestRecordSave"),
  signOutButton: $("#signOutButton"),
  accountButton: $("#accountButton"),
  accountName: $("#accountName"),
  accountMenuSheet: $("#accountMenuSheet"),
  accountMenuName: $("#accountMenuName"),
  openInstallFromAccount: $("#openInstallFromAccount"),
  accountInstallHint: $("#accountInstallHint"),
  openFriends: $("#openFriends"),
};

function cloneDefault() {
  return JSON.parse(JSON.stringify(DEFAULT_STATE));
}

function isFirstDayQaMode() {
  return Boolean(firstDayQaMode);
}

function firstDayQaIso(daysAgo = 0, hour = 12) {
  const date = new Date();
  date.setDate(date.getDate() - daysAgo);
  date.setHours(hour, 0, 0, 0);
  return date.toISOString();
}

function buildFirstDayQaState(mode = firstDayQaMode) {
  const next = cloneDefault();
  next.profileName = "새 친구";
  next.treeName = "내 마음 나무";

  if (mode === "after") {
    next.growth = 1;
    next.records = [{
      id: "first-day-qa-record-today",
      mood: "good",
      oneLine: "오늘의 첫 마음을 남겼어요.",
      detail: "",
      isPublic: false,
      createdAt: firstDayQaIso(0),
    }];
  }

  if (mode === "day2") {
    next.growth = 1;
    next.records = [{
      id: "first-day-qa-record-yesterday",
      mood: "calm",
      oneLine: "작은 시작을 숲에 남겼어요.",
      detail: "",
      isPublic: false,
      createdAt: firstDayQaIso(1),
    }];
    next.foundItems = [{
      id: "first-day-qa-found-yesterday",
      recordId: "first-day-qa-record-yesterday",
      itemKey: "pink_wildflower",
      placementSlot: "front_bed_left",
      foundAt: firstDayQaIso(1, 13),
    }];
  }

  return next;
}

function clearFirstDayQaTransientState() {
  clearAnimalVisitArrivalTimer();
  activeAnimalVisit = null;
  activeAnimalV2Visits = [];
  selectedAnimalV2VisitId = "";
  closeAnimalEncounterCard();
  gardenDecorateMode = false;
  gardenDecorateSaving = false;
  gardenDecorateDraftPositions = new Map();
  tutorialSandbox.recorded = false;
  tutorialSandbox.found = false;
  gardenTutorialPhase = "";
  firstWalkCompletionFoundItemId = "";
}

function setFirstDayQaUrlMode(mode) {
  const normalized = normalizeFirstDayQaMode(mode);
  if (!normalized) return;
  const url = new URL(window.location.href);
  url.searchParams.set(FIRST_DAY_QA_PARAM, normalized);
  url.searchParams.delete("tutorialPreview");
  url.searchParams.delete("welcomePreview");
  window.history.replaceState({}, document.title, `${url.pathname}${url.search}${url.hash}`);
}

function applyFirstDayQaMode(mode = firstDayQaMode, { announce = false } = {}) {
  const normalized = normalizeFirstDayQaMode(mode);
  if (!LOCAL_QA_MODE_ENABLED || !normalized) return false;

  firstDayQaMode = normalized;
  setFirstDayQaUrlMode(normalized);
  document.documentElement.classList.add("first-day-qa-mode");
  document.documentElement.dataset.firstDayQa = normalized;
  clearFirstDayQaTransientState();
  state = buildFirstDayQaState(normalized);
  selectedMoods = [];
  selectedLetterRecipientId = "";
  closeAllSheets({ force: true });
  returnToMyGarden();
  renderAuthUI();
  renderAll();
  renderFirstDayQaToolbar();

  if (announce) {
    const labels = { before: "첫 마음 전", after: "첫 마음 완료 직후", day2: "2일차 재방문" };
    showToast(`신규 첫날 QA · ${labels[normalized]} 상태예요. 실제 데이터는 바뀌지 않아요.`, 4200);
  }
  return true;
}

function renderFirstDayQaToolbar() {
  let toolbar = document.querySelector("#firstDayQaToolbar");
  if (!isFirstDayQaMode()) {
    toolbar?.remove();
    return;
  }

  if (!toolbar) {
    toolbar = document.createElement("aside");
    toolbar.id = "firstDayQaToolbar";
    toolbar.className = "first-day-qa-toolbar";
    toolbar.setAttribute("aria-label", "신규 첫날 QA 상태 전환");
    toolbar.innerHTML = `
      <strong>FIRST DAY QA</strong>
      <div class="first-day-qa-toolbar-actions">
        <button type="button" data-first-day-qa-mode="before">0일차</button>
        <button type="button" data-first-day-qa-mode="after">첫 마음 후</button>
        <button type="button" data-first-day-qa-mode="day2">2일차</button>
        <a data-first-day-qa-welcome href="?welcomePreview=1">손님맞이</a>
        <a data-first-day-qa-exit href="?qa=0">QA 종료</a>
      </div>
      <span>서버 저장·방문자·친구 동기화 없음</span>
    `;
    toolbar.addEventListener("click", (event) => {
      const button = event.target.closest("[data-first-day-qa-mode]");
      if (!button) return;
      event.preventDefault();
      applyFirstDayQaMode(button.dataset.firstDayQaMode, { announce: true });
    });
    document.body.appendChild(toolbar);
  }

  toolbar.querySelectorAll("[data-first-day-qa-mode]").forEach((button) => {
    const active = button.dataset.firstDayQaMode === firstDayQaMode;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-pressed", String(active));
  });
  const welcomeLink = toolbar.querySelector("[data-first-day-qa-welcome]");
  if (welcomeLink) welcomeLink.href = `${window.location.pathname}?welcomePreview=1`;
  const exitLink = toolbar.querySelector("[data-first-day-qa-exit]");
  if (exitLink) exitLink.href = `${window.location.pathname}?qa=0`;
}

function pwaStorageKey(prefix) {
  return `${prefix}:${currentUser?.id || "guest"}`;
}

function isStandaloneApp() {
  return window.matchMedia?.("(display-mode: standalone)")?.matches || window.navigator.standalone === true;
}

function isIosBrowser() {
  return /iphone|ipad|ipod/i.test(window.navigator.userAgent || "");
}

function isAndroidDevice() {
  return /android/i.test(window.navigator.userAgent || "");
}

function isKakaoTalkInAppBrowser() {
  return /kakaotalk/i.test(window.navigator.userAgent || "");
}

function hasRecordBeforeToday() {
  const today = seoulDateKey();
  return Boolean(today) && state.records.some((record) => {
    const recordDay = seoulDateKey(record.createdAt);
    return recordDay && recordDay < today;
  });
}

function installLaterUntil() {
  const value = Number(window.localStorage.getItem(pwaStorageKey(PWA_INSTALL_LATER_STORAGE_PREFIX)) || 0);
  return Number.isFinite(value) ? value : 0;
}

function installMarkedComplete() {
  return window.localStorage.getItem(pwaStorageKey(PWA_INSTALL_COMPLETE_STORAGE_PREFIX)) === "1";
}

function shouldShowInstallStatus() {
  const installIsAvailable = Boolean(deferredInstallPrompt)
    || isIosBrowser()
    || isKakaoTalkInAppBrowser();

  return Boolean(currentUser)
    && installIsAvailable
    && !isStandaloneApp()
    && !installMarkedComplete()
    && hasRecordBeforeToday()
    && Date.now() >= installLaterUntil();
}

// 예전 하단 설치 카드는 제거하고, 설치 가능 상태를 정원 통합 상태바에 반영합니다.
function updateInstallCard() {
  if (els.accountInstallHint) els.accountInstallHint.textContent = accountInstallHintText();
  if (currentUser && els.gardenStatusBar) renderGardenStatus();
}

function dismissInstallCardForAWhile() {
  window.localStorage.setItem(
    pwaStorageKey(PWA_INSTALL_LATER_STORAGE_PREFIX),
    String(Date.now() + PWA_INSTALL_LATER_MS),
  );
  updateInstallCard();
}

function showInstallHelp(message) {
  showToast(message);
}

function showIosInstallHelp() {
  showInstallHelp("Safari의 공유 버튼을 누른 뒤 ‘홈 화면에 추가’를 선택해 주세요.");
}

function openChromeFromKakaoTalk() {
  if (!isAndroidDevice()) {
    showInstallHelp("카카오톡 안에서는 홈 화면에 심을 수 없어요. Safari에서 이 숲을 다시 열어 주세요.");
    return;
  }

  const pageUrl = new URL(window.location.href);
  const intentPath = `${pageUrl.host}${pageUrl.pathname}${pageUrl.search}`;
  const fallbackUrl = encodeURIComponent(pageUrl.href);
  const chromeIntentUrl = `intent://${intentPath}#Intent;scheme=${pageUrl.protocol.replace(":", "")};package=com.android.chrome;S.browser_fallback_url=${fallbackUrl};end`;

  window.location.href = chromeIntentUrl;

  window.setTimeout(() => {
    if (document.visibilityState === "visible") {
      showInstallHelp("Chrome이 열리지 않으면, 카카오톡을 닫은 뒤 Chrome에서 오늘의숲 링크를 다시 열어 주세요.");
    }
  }, 900);
}

async function requestAppInstall() {
  if (isStandaloneApp()) {
    showToast("이미 홈 화면에 심긴 오늘의숲을 열고 있어요.");
    return;
  }

  if (isKakaoTalkInAppBrowser()) {
    openChromeFromKakaoTalk();
    dismissInstallCardForAWhile();
    return;
  }

  if (deferredInstallPrompt) {
    const promptEvent = deferredInstallPrompt;
    deferredInstallPrompt = null;
    await promptEvent.prompt();
    const choice = await promptEvent.userChoice;
    if (choice?.outcome === "accepted") {
      window.localStorage.setItem(pwaStorageKey(PWA_INSTALL_COMPLETE_STORAGE_PREFIX), "1");
      updateInstallCard();
      return;
    }
    dismissInstallCardForAWhile();
    return;
  }

  if (isIosBrowser()) {
    showIosInstallHelp();
    dismissInstallCardForAWhile();
    return;
  }

  showToast("브라우저 메뉴에서 ‘앱 설치’ 또는 ‘홈 화면에 추가’를 눌러 주세요.");
  dismissInstallCardForAWhile();
}

function accountInstallHintText() {
  if (isStandaloneApp()) return "이미 홈 화면에 심겨 있어요.";
  if (isKakaoTalkInAppBrowser()) {
    return isAndroidDevice()
      ? "Chrome에서 열어 홈 화면에 심어요."
      : "Safari에서 열어 홈 화면에 추가해요.";
  }
  if (isIosBrowser()) return "Safari의 공유 메뉴에서 홈 화면에 추가해요.";
  return "브라우저에서 홈 화면에 추가할 수 있어요.";
}

function openAccountMenu() {
  if (!currentUser || !els.accountMenuSheet) return;
  const accountName = state.treeName || state.profileName || displayName(currentUser);
  if (els.accountMenuName) els.accountMenuName.textContent = `${accountName}의 정원`;
  if (els.accountInstallHint) els.accountInstallHint.textContent = accountInstallHintText();
  openSheet(els.accountMenuSheet);
}

async function requestAppInstallFromAccountMenu() {
  closeAllSheets();
  await requestAppInstall();
}

function registerPwaServiceWorker() {
  if (!("serviceWorker" in navigator)) return;

  const register = () => navigator.serviceWorker.register("./sw.js", { scope: "./" })
    .catch((error) => console.warn("TodayForest PWA service worker registration skipped:", error));

  if (document.readyState === "complete") {
    void register();
  } else {
    window.addEventListener("load", () => { void register(); }, { once: true });
  }
}

function normalizeRpcRow(data) {
  return Array.isArray(data) ? data[0] || null : data || null;
}

function databaseErrorMessage(error) {
  console.error("TodayForest database error:", error);
  const message = String(error?.message || "");
  if (message.includes("TODAY_RECORD_ALREADY_SAVED")) {
    return "오늘의 마음은 이미 나무에 남겼어요. 내일 다시 와요.";
  }
  if (message.includes("SPECIAL_FRIEND_AWAY")) {
    return "숲 유니콘이 아직 숲길을 지나고 있어요. 돌아오면 다시 마음을 맡길 수 있어요.";
  }
  if (message.includes("SPECIAL_FRIEND_LETTER_WAITING")) {
    return "그 친구의 나뭇가지에 아직 읽지 않은 마음이 있어요. 먼저 마음이 닿기를 기다려 주세요.";
  }
  if (message.includes("SPECIAL_FRIEND_RECIPIENT_NOT_FOUND")) {
    return "연결된 친구에게만 숲 유니콘이 마음을 전할 수 있어요.";
  }
  if (message.includes("garden_special_friend") || message.includes("special_friend")) {
    return "숲 유니콘의 편지 길을 준비하지 못했어요. 잠시 뒤 다시 시도해 주세요.";
  }
  if (message.includes("send_garden_letter") || message.includes("list_my_sent_garden_letters")) {
    return "편지를 전달하지 못했어요. 잠시 후 다시 시도해 주세요.";
  }
  if (message.includes("bootstrap_my_garden_profile")) {
    return "새 정원을 준비하지 못했어요. 잠시 후 다시 시도해 주세요.";
  }
  if (message.includes("sync_my_garden_dev_animal_visits_v2") || message.includes("send_garden_letter_with_dev_animal_v2") || message.includes("garden_dev_animal_v2")) {
    return "숲친구가 찾아오는 길을 준비하지 못했어요. 잠시 후 다시 시도해 주세요.";
  }
  if (message.includes("sync_my_garden_animal_visit") || message.includes("depart_my_garden_animal_visit") || message.includes("garden_animal_visit_states")) {
    return "숲친구가 찾아오는 길을 준비하지 못했어요. 잠시 후 다시 시도해 주세요.";
  }
  if (message.includes("set_my_garden_record_visibility") || message.includes("list_my_garden_friend_fruits") || message.includes("is_public")) {
    return "마음 열매 공개 설정을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.";
  }
  if (message.includes("garden_profiles") || message.includes("garden_records") || message.includes("garden_letters")) {
    return "내 정원 데이터를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.";
  }
  if (message.includes("garden_dev_test") || message.includes("enable_my_dev_test_friend") || message.includes("send_dev_test_garden_letter")) {
    return "테스트 정원을 준비하지 못했어요. 잠시 후 다시 시도해 주세요.";
  }
  if (message.includes("SHARED_TREE_ALREADY_EXISTS")) {
    return "이 친구와는 이미 함께 키우는 나무가 있어요.";
  }
  if (message.includes("SHARED_TREE_INVITE_ALREADY_PENDING")) {
    return "이미 씨앗 제안을 기다리고 있어요.";
  }
  if (message.includes("SHARED_TREE_LIMIT_REACHED")) {
    return "함께 키우는 나무는 동시에 최대 3그루까지 만들 수 있어요.";
  }
  if (message.includes("SHARED_TREE_FRIEND_REQUIRED")) {
    return "현재 연결된 친구에게만 함께 키우는 나무를 제안할 수 있어요.";
  }
  if (message.includes("SHARED_TREE_INVITE_NOT_FOUND")) {
    return "이 씨앗 제안은 더 이상 기다리고 있지 않아요.";
  }
  if (message.includes("SHARED_TREE_NAME_PIECE_ALREADY_SET")) {
    return "이 나무에는 이미 내 이름 조각을 남겼어요.";
  }
  if (message.includes("SHARED_TREE_NAME_ALREADY_FINALIZED")) {
    return "이 나무의 이름은 이미 완성됐어요.";
  }
  if (message.includes("SHARED_TREE_NAME_PIECE_INVALID")) {
    return "지금 고를 수 없는 이름 조각이에요.";
  }
  if (message.includes("SHARED_TREE_NAME_NOT_READY")) {
    return "두 사람의 이름 조각이 먼저 모여야 해요.";
  }
  if (message.includes("SHARED_TREE_WORLD_CHOICE_INVALID")) {
    return "나무가 머물 곳을 다시 골라 주세요.";
  }
  if (message.includes("SHARED_TREE_LIGHT_ALREADY_RECORDED")) {
    return "오늘의 빛은 이미 이 나무에 남겼어요. 내일 다시 와요.";
  }
  if (message.includes("SHARED_TREE_LIGHT_COMPLETE")) {
    return "이 나무의 빛 조각은 이미 모두 모였어요.";
  }
  if (message.includes("SHARED_TREE_LIGHT_NOT_FOUND")) {
    return "이 함께 키우는 나무를 다시 불러와 주세요.";
  }
  if (message.includes("SHARED_TREE_CARE_ALREADY_RECORDED")) {
    return "오늘의 돌봄은 이미 이 나무에 남겼어요. 내일 다시 와요.";
  }
  if (message.includes("SHARED_TREE_CARE_COMPLETE")) {
    return "이 나무의 모든 돌봄이 이미 완성됐어요.";
  }
  if (message.includes("SHARED_TREE_CARE_TYPE_FULL")) {
    return "이 돌봄은 충분히 전해졌어요. 다른 돌봄을 이어주세요.";
  }
  if (message.includes("SHARED_TREE_CARE_CHOICE_LOCKED")) {
    return "처음 정한 돌봄의 성질은 이 나무에 이미 남아 있어요.";
  }
  if (message.includes("SHARED_TREE_CARE_CHOICE_REQUIRED") || message.includes("SHARED_TREE_CARE_CHOICE_INVALID") || message.includes("SHARED_TREE_CARE_TYPE_INVALID")) {
    return "나무에게 건넬 돌봄을 다시 골라 주세요.";
  }
  if (message.includes("SHARED_TREE_STAGE_NEEDS_BOTH_CARE_TYPES")) {
    return "이 시기를 마치려면 두 종류의 돌봄이 모두 필요해요.";
  }
  if (message.includes("SHARED_TREE_V2_NOT_FOUND") || message.includes("get_my_garden_shared_tree_v2") || message.includes("add_my_garden_shared_tree_care") || message.includes("set_my_garden_shared_tree_name_piece") || message.includes("set_my_garden_shared_tree_world_choice")) {
    return "함께 키우는 나무를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.";
  }
  if (message.includes("SHARED_TREE_NOTE_REQUIRED")) {
    return "한마디를 한 글자 이상 남겨 주세요.";
  }
  if (message.includes("SHARED_TREE_NOTE_TOO_LONG")) {
    return "한마디는 40자 안으로 남길 수 있어요.";
  }
  if (message.includes("SHARED_TREE_NOT_COMPLETED")) {
    return "완성된 나무에만 한마디를 남길 수 있어요.";
  }
  if (message.includes("upsert_my_garden_shared_tree_note") || message.includes("list_my_garden_shared_tree_notes") || message.includes("garden_shared_tree_notes")) {
    return "함께 나무 한마디를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.";
  }
  if (message.includes("setup_my_garden_retention_dev_test") || message.includes("run_my_garden_retention_dev_cleanup") || message.includes("list_my_garden_retention_dev_tests")) {
    return "잠시 후 다시 시도해 주세요.";
  }
  if (message.includes("garden_friend") || message.includes("friend")) {
    return "친구 정보를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.";
  }
  return "내 정원 데이터를 불러오지 못했어요. 잠시 뒤 다시 시도해 주세요.";
}

function profileNameFromUser(user) {
  return displayName(user);
}

function displayName(user) {
  const metadata = user?.user_metadata || {};
  const candidates = [
    metadata.nickname,
    metadata.preferred_username,
    metadata.full_name,
    metadata.name,
    user?.email?.split("@")[0],
  ];
  return candidates.find((value) => typeof value === "string" && value.trim())?.trim() || "새 친구";
}

async function ensureGardenProfile() {
  if (!currentUser) return null;
  const metadata = currentUser.user_metadata || {};
  const { data, error } = await supabase.rpc("bootstrap_my_garden_profile", {
    p_nickname: profileNameFromUser(currentUser),
    p_avatar_url: metadata.avatar_url || metadata.picture || null,
  });
  if (error) throw error;
  return normalizeRpcRow(data);
}

function deliveryText(kind) {
  const map = {
    little_bird: "작은 새가 전해줬어요",
    bird: "작은 새가 전해줬어요",
    owl: "부엉이가 전해줬어요",
    squirrel: "다람쥐가 전해줬어요",
    raccoon: "너구리가 전해줬어요",
    rabbit: "토끼가 전해줬어요",
    fox: "아기 여우가 전해줬어요",
    hedgehog: "고슴도치가 전해줬어요",
    mole: "두더지가 전해줬어요",
    sprout_bird: "새싹새가 전해줬어요",
    swift_bird: "빠른 새가 전해줬어요",
    forest_unicorn: "숲 유니콘이 전해줬어요",
  };
  return map[kind] || "숲친구가 전해줬어요";
}

function carrierForGrowth(growth) {
  if (growth <= 2) return { kind: "little_bird", icon: "🐦", name: "작은 새" };
  if (growth <= 7) return { kind: "squirrel", icon: "🐿️", name: "다람쥐" };
  if (growth <= 17) return { kind: "sprout_bird", icon: "🕊️", name: "새싹새" };
  return { kind: "swift_bird", icon: "🕊️", name: "빠른 새" };
}

function deliveryStatus(sentLetter) {
  if (sentLetter.returnedAt) return "정원으로 돌아왔어요";
  if (sentLetter.readAt) return "친구가 읽었어요";
  const availableAt = new Date(sentLetter.availableAt);
  if (availableAt.getTime() > Date.now()) return "숲친구가 편지를 전하는 중";
  return "나뭇가지에 도착";
}

function unseenReturnedGardenLetters() {
  return (state.sentLetters || []).filter((letter) => (
    !letter?.isDevTest
    && Boolean(letter?.returnedAt)
    && !letter?.returnSeenAt
  ));
}

function clearReturnedAnimalDeliveryQueue(returnedLetterIds = []) {
  const returnedIds = new Set((returnedLetterIds || []).map((id) => String(id || "")).filter(Boolean));
  if (!returnedIds.size) return;

  const queue = readAnimalDeliveryQueue();
  const kept = queue.filter((item) => !returnedIds.has(String(item?.remoteId || "")));
  if (kept.length !== queue.length) saveAnimalDeliveryQueue(kept);
}

async function markReturnedGardenLettersSeen(letterIds = []) {
  if (!currentUser || !Array.isArray(letterIds) || !letterIds.length) return;

  const ids = [...new Set(letterIds.map((id) => String(id || "")).filter(Boolean))];
  if (!ids.length) return;

  const { error } = await supabase.rpc("mark_my_returned_garden_letters_seen", {
    p_letter_ids: ids,
  });
  if (error) {
    console.warn("TodayForest returned-letter seen update skipped:", error);
    return;
  }

  const seenAt = new Date().toISOString();
  state.sentLetters = (state.sentLetters || []).map((letter) => (
    ids.includes(String(letter?.id || ""))
      ? { ...letter, returnSeenAt: letter.returnSeenAt || seenAt }
      : letter
  ));
  renderGardenStatus();
}

function scheduleReturnedGardenLettersSeen() {
  window.clearTimeout(returnedLetterSeenTimer);
  returnedLetterSeenTimer = null;

  const ids = unseenReturnedGardenLetters().map((letter) => letter.id).filter(Boolean);
  if (!ids.length || !isLettersSheetOpen()) return;

  returnedLetterSeenTimer = window.setTimeout(() => {
    returnedLetterSeenTimer = null;
    if (!isLettersSheetOpen()) return;
    void markReturnedGardenLettersSeen(ids);
  }, 1800);
}


function retentionTestModeFromUrl() {
  const raw = new URL(window.location.href).searchParams.get("retentionTest");
  return ["21", "wind", "31"].includes(raw) ? raw : "";
}

function retentionResetRequested() {
  return new URL(window.location.href).searchParams.get("retentionReset") === "1";
}

function retentionCleanupRequested() {
  return new URL(window.location.href).searchParams.get("retentionCleanup") === "1";
}

function clearRetentionUrlFlag(flagName) {
  const url = new URL(window.location.href);
  if (!url.searchParams.has(flagName)) return;
  url.searchParams.delete(flagName);
  window.history.replaceState({}, "", `${url.pathname}${url.search}${url.hash}`);
}

function retentionDevLetterFromRow(row) {
  return {
    id: `retention-dev-${row.id}`,
    retentionTestId: Number(row.id),
    from: row.sender_name || "[DEV] 시간의 숲친구",
    title: row.title || "[DEV] 오래 기다린 마음 확인",
    body: row.body || "이 편지는 개발용 보관 정책 검수 편지예요.",
    bodyLoaded: true,
    delivery: deliveryText(row.delivery_kind),
    deliveryKind: row.delivery_kind,
    date: row.available_at || row.created_at,
    read: false,
    isRetentionTest: true,
  };
}

async function prepareRetentionTestIfRequested() {
  const mode = retentionTestModeFromUrl();
  if (!mode || !currentUser || !retentionResetRequested()) return;

  const { error } = await supabase.rpc("setup_my_garden_retention_dev_test", { p_mode: mode });
  if (error) {
    console.warn("TodayForest v9 retention test setup skipped:", error);
    return;
  }

  // 다음 새로고침은 준비된 DEV 봉투를 그대로 검수하도록 reset 표식만 지웁니다.
  clearRetentionUrlFlag("retentionReset");
}

async function loadRetentionDevLetters() {
  if (!retentionTestModeFromUrl() || !currentUser) return [];
  const { data, error } = await supabase.rpc("list_my_garden_retention_dev_tests");
  if (error) {
    console.warn("TodayForest v9 retention DEV letter load skipped:", error);
    return [];
  }
  return (data || []).map(retentionDevLetterFromRow);
}

function queueExpiredLetterReturnFromDevTests(expiredTests) {
  const returningLetters = (expiredTests || []).map(retentionDevLetterFromRow).filter(Boolean);
  if (!returningLetters.length) return;
  pendingExpiredLetterReturn = {
    count: returningLetters.length,
    letter: returningLetters[0],
  };
}

async function runRetentionDevCleanupIfRequested() {
  const mode = retentionTestModeFromUrl();
  const shouldRunWindCheck = mode === "wind";
  const shouldRun31Cleanup = mode === "31" && retentionCleanupRequested() && !retentionCleanupRanOnThisPage;
  if (!shouldRunWindCheck && !shouldRun31Cleanup) return;

  if (shouldRun31Cleanup) retentionCleanupRanOnThisPage = true;

  const { data, error } = await supabase.rpc("run_my_garden_retention_dev_cleanup", { p_mode: mode });
  if (error) {
    console.warn("TodayForest v9 retention DEV cleanup skipped:", error);
    return;
  }

  const cleanupInfo = normalizeRpcRow(data) || {};
  const expiredTests = Array.isArray(cleanupInfo.expired_tests) ? cleanupInfo.expired_tests : [];
  if (mode === "wind") queueExpiredLetterReturnFromDevTests(expiredTests);

  if (shouldRun31Cleanup) {
    clearRetentionUrlFlag("retentionCleanup");
    showToast("개발용 31일 편지를 정리했어요. 페이지를 새로고침하면 다음 방문 안내가 한 번 보여요.");
  }
}

async function consumeRetentionNextVisitNoticeIfNeeded() {
  if (!currentUser || retentionTestModeFromUrl() !== "31" || retentionCleanupRanOnThisPage) return;

  const { data, error } = await supabase.rpc("consume_my_garden_retention_dev_notices");
  if (error) {
    console.warn("TodayForest v9 retention next-visit notice skipped:", error);
    return;
  }

  const notice = normalizeRpcRow(data) || {};
  const count = Number(notice.expired_count || 0);
  if (count > 0) pendingRetentionNextVisitNoticeCount += count;
}

function playExpiredLetterReturnIfNeeded() {
  const pending = pendingExpiredLetterReturn;
  if (!pending || !els.branchLetters) return;
  pendingExpiredLetterReturn = null;

  const placement = receivedLetterPlacementForGrowth(visualGrowthForGarden());
  els.branchLetters.hidden = false;
  els.branchLetters.className = `branch-letters ${placement.className}`;
  els.branchLetters.setAttribute("aria-label", "숲으로 돌아가는 오래된 편지");

  const returning = document.createElement("span");
  returning.className = "branch-letter-return";
  returning.setAttribute("aria-hidden", "true");
  returning.innerHTML = `
    <span class="branch-letter-envelope">✉</span>
    <i class="letter-return-leaf leaf-a">🍃</i>
    <i class="letter-return-leaf leaf-b">✦</i>
    <i class="letter-return-leaf leaf-c">🍂</i>
  `;
  els.branchLetters.append(returning);

  window.requestAnimationFrame(() => returning.classList.add("is-returning"));
  window.setTimeout(() => {
    returning.remove();
    if (!getUnreadLetters().length && !els.branchLetters.querySelector(".branch-letter-return")) {
      els.branchLetters.hidden = true;
    }
  }, 1850);

  const suffix = pending.count > 1 ? "들이" : "이";
  showToast(`오래 머문 마음${suffix} 바람을 타고 숲으로 돌아갔어요.`);
}

function playRetentionNextVisitNoticeIfNeeded() {
  const count = pendingRetentionNextVisitNoticeCount;
  if (!count) return;
  pendingRetentionNextVisitNoticeCount = 0;
  const message = count === 1
    ? "오래 머문 마음 하나가 조용히 숲으로 돌아갔어요."
    : `오래 머문 마음 ${count}개가 조용히 숲으로 돌아갔어요.`;
  showToast(message);
}

function configureRetentionWindPolling() {
  if (retentionWindTimer) {
    window.clearInterval(retentionWindTimer);
    retentionWindTimer = null;
  }

  if (!currentUser || retentionTestModeFromUrl() !== "wind") return;

  // wind 검수 주소에서만 짧게 확인합니다. 일반 정원에서는 추가 정리 호출이 없습니다.
  retentionWindTimer = window.setInterval(async () => {
    if (retentionWindRefreshBusy || !currentUser || retentionTestModeFromUrl() !== "wind") return;
    retentionWindRefreshBusy = true;
    try {
      await loadGardenState();
      renderAll();
    } catch (error) {
      console.warn("TodayForest v9 retention wind refresh skipped:", error);
    } finally {
      retentionWindRefreshBusy = false;
    }
  }, 2000);
}

async function loadFoundGardenItems() {
  // DEV 전용 장식 테이블을 읽습니다. position_x / position_y가 없는 배포 순간에도
  // 기존 장식 표시가 사라지지 않도록 이전 열만 읽는 안전한 대체 경로를 둡니다.
  const positionedResult = await supabase
    .from("garden_dev_found_items")
    .select("id, record_id, item_key, placement_slot, position_x, position_y, storage_state, found_at, created_at")
    .order("created_at", { ascending: true });

  if (!positionedResult.error) return positionedResult;

  const legacyResult = await supabase
    .from("garden_dev_found_items")
    .select("id, record_id, item_key, placement_slot, found_at, created_at")
    .order("created_at", { ascending: true });

  if (!legacyResult.error) {
    console.warn("TodayForest DEV found-item position columns are not ready yet:", positionedResult.error);
    return legacyResult;
  }

  return positionedResult;
}

function devSharedTreeStorageKey() {
  return currentUser ? `${DEV_SHARED_TREE_STORAGE_PREFIX}:${currentUser.id}` : "";
}

const DEV_SHARED_TREE_V2_CARE_TYPES = new Set([
  "soil", "water", "sunlight", "nutrition", "branch", "habitat", "bloom", "fruit",
]);
const DEV_SHARED_TREE_V2_ACTORS = new Set(["me", "partner"]);
const SHARED_TREE_V2_NAME_PIECES = Object.freeze({
  emotion: Object.freeze([
    { key: "warm", label: "포근한", description: "포근히 감싸는 마음의 온기" },
    { key: "calm", label: "고요한", description: "조용히 오래 머무는 마음" },
    { key: "sparkling", label: "반짝이는", description: "작은 기쁨이 반짝이는 순간" },
  ]),
  nature: Object.freeze([
    { key: "summerlight", label: "여름빛", description: "따뜻하고 환한 계절의 기억" },
    { key: "dawnleaf", label: "새벽잎", description: "조용히 깨어나는 숲의 기운" },
    { key: "starfruit", label: "별열매", description: "밤에도 은은하게 빛나는 마음" },
  ]),
});

function sharedTreeV2NamePieceLabel(role, key) {
  return SHARED_TREE_V2_NAME_PIECES[role]?.find((item) => item.key === key)?.label || "";
}

function normalizeDevSharedTreeV2Note(value) {
  return Array.from(String(value || "").trim()).slice(0, 40).join("");
}

function normalizeDevSharedTreeV2WorldChoice(value) {
  return value === "world" || value === "private" ? value : "";
}

function normalizeDevSharedTreeV2Events(events) {
  if (!Array.isArray(events)) return [];
  const seen = new Set();
  return events.map((event, index) => {
    const actor = DEV_SHARED_TREE_V2_ACTORS.has(event?.actor) ? event.actor : "";
    const stage = Number(event?.stage || 0);
    const careType = String(event?.careType || "");
    const choiceKey = String(event?.choiceKey || "");
    const dayIndex = Math.max(0, Math.floor(Number(event?.dayIndex || 0)));
    if (!actor || stage < 1 || stage > 4 || !DEV_SHARED_TREE_V2_CARE_TYPES.has(careType) || !choiceKey) return null;
    const id = String(event?.id || `dev-v2-${stage}-${actor}-${dayIndex}-${index}`);
    if (seen.has(id)) return null;
    seen.add(id);
    return {
      id,
      actor,
      stage,
      careType,
      choiceKey,
      dayIndex,
      recordDate: String(event?.recordDate || ""),
      createdAt: String(event?.createdAt || new Date().toISOString()),
    };
  }).filter(Boolean).sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
}

function devSharedTreeV2DateForDay(dayIndex = 0) {
  const date = new Date(Date.now() + Math.max(0, Number(dayIndex || 0)) * 86400000);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function readDevSharedTreePreview() {
  const key = devSharedTreeStorageKey();
  if (!key) return null;

  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const preview = JSON.parse(raw);
    if (!preview || typeof preview !== "object" || !preview.partnerId || !preview.id) return null;

    // 예전 빛 20개 DEV 미리보기는 실제 데이터를 건드리지 않고 v2 빈 씨앗으로 자동 전환합니다.
    return {
      version: 2,
      id: preview.id,
      partnerId: preview.partnerId,
      createdAt: preview.createdAt || new Date().toISOString(),
      dayIndex: Math.max(0, Math.floor(Number(preview.dayIndex || 0))),
      events: normalizeDevSharedTreeV2Events(preview.events),
      namePieces: {
        me: String(preview.namePieces?.me || ""),
        partner: String(preview.namePieces?.partner || ""),
      },
      notes: {
        me: normalizeDevSharedTreeV2Note(preview.notes?.me),
        partner: normalizeDevSharedTreeV2Note(preview.notes?.partner),
      },
      worldChoices: {
        me: normalizeDevSharedTreeV2WorldChoice(preview.worldChoices?.me),
        partner: normalizeDevSharedTreeV2WorldChoice(preview.worldChoices?.partner),
      },
    };
  } catch (error) {
    console.warn("TodayForest DEV shared-tree v2 preview read skipped:", error);
    return null;
  }
}

function saveDevSharedTreePreview(preview) {
  const key = devSharedTreeStorageKey();
  if (!key || !preview?.id || !preview?.partnerId) return false;

  try {
    window.localStorage.setItem(key, JSON.stringify({
      version: 2,
      id: preview.id,
      partnerId: preview.partnerId,
      createdAt: preview.createdAt || new Date().toISOString(),
      dayIndex: Math.max(0, Math.floor(Number(preview.dayIndex || 0))),
      events: normalizeDevSharedTreeV2Events(preview.events),
      namePieces: {
        me: String(preview.namePieces?.me || ""),
        partner: String(preview.namePieces?.partner || ""),
      },
      notes: {
        me: normalizeDevSharedTreeV2Note(preview.notes?.me),
        partner: normalizeDevSharedTreeV2Note(preview.notes?.partner),
      },
      worldChoices: {
        me: normalizeDevSharedTreeV2WorldChoice(preview.worldChoices?.me),
        partner: normalizeDevSharedTreeV2WorldChoice(preview.worldChoices?.partner),
      },
    }));
    return true;
  } catch (error) {
    console.warn("TodayForest DEV shared-tree v2 preview save skipped:", error);
    return false;
  }
}

function buildDevSharedTreeV2Detail(preview) {
  if (!preview) return null;
  const events = normalizeDevSharedTreeV2Events(preview.events);
  const profile = {
    soilChoice: null,
    waterChoice: null,
    sunlightChoice: null,
    nutritionChoice: null,
    branchChoice: null,
    habitatChoice: null,
    bloomChoice: null,
    fruitChoice: null,
    finalName: "",
  };
  const careProfileKeys = {
    soil: "soilChoice",
    water: "waterChoice",
    sunlight: "sunlightChoice",
    nutrition: "nutritionChoice",
    branch: "branchChoice",
    habitat: "habitatChoice",
    bloom: "bloomChoice",
    fruit: "fruitChoice",
  };
  events.forEach((event) => {
    const key = careProfileKeys[event.careType];
    if (key && !profile[key]) profile[key] = event.choiceKey;
  });

  const stageResults = [];
  let completedStageCount = 0;
  let completedAt = null;
  for (let stage = 1; stage <= 4; stage += 1) {
    const stageEvents = events.filter((event) => event.stage === stage).slice(0, 5);
    const config = sharedTreeV2Config(stage);
    const expectedTypes = new Set(config.careTypes.map((care) => care.key));
    const usedTypes = new Set(stageEvents.map((event) => event.careType));
    const complete = stageEvents.length === 5 && Array.from(expectedTypes).every((type) => usedTypes.has(type));
    if (!complete) break;
    const actors = new Set(stageEvents.map((event) => event.actor));
    const lastEvent = stageEvents[stageEvents.length - 1];
    stageResults.push({
      stage,
      event_count: 5,
      participant_count: actors.size,
      cooperative: actors.size === 2,
      completed_at: lastEvent.createdAt,
      summary: {},
    });
    completedStageCount = stage;
    if (stage === 4) completedAt = lastEvent.createdAt;
  }

  const emotionKey = String(preview.namePieces?.me || "");
  const natureKey = String(preview.namePieces?.partner || "");
  const emotionLabel = sharedTreeV2NamePieceLabel("emotion", emotionKey);
  const natureLabel = sharedTreeV2NamePieceLabel("nature", natureKey);
  profile.finalName = emotionLabel && natureLabel ? `${emotionLabel} ${natureLabel} 나무` : "";

  const currentStage = completedStageCount >= 4 ? 4 : completedStageCount + 1;
  const currentEvents = events.filter((event) => event.stage === currentStage).slice(0, 5);
  const careCounts = currentEvents.reduce((counts, event) => {
    counts[event.careType] = Number(counts[event.careType] || 0) + 1;
    return counts;
  }, {});
  const dayIndex = Math.max(0, Math.floor(Number(preview.dayIndex || 0)));

  return {
    treeId: preview.id,
    partnerId: preview.partnerId,
    growthVersion: 2,
    status: completedAt ? "completed" : "growing",
    currentStage,
    stageEventCount: currentEvents.length,
    stageEventTarget: 5,
    completedStageCount,
    createdAt: preview.createdAt,
    completedAt,
    myCaredToday: events.some((event) => event.actor === "me" && event.dayIndex === dayIndex),
    partnerCaredToday: events.some((event) => event.actor === "partner" && event.dayIndex === dayIndex),
    careCounts,
    profile,
    recentEvents: [...events].reverse().slice(0, 20).map((event) => ({
      id: event.id,
      userId: event.actor,
      isMine: event.actor === "me",
      stage: event.stage,
      careType: event.careType,
      choiceKey: event.choiceKey,
      recordDate: event.recordDate || devSharedTreeV2DateForDay(event.dayIndex),
      createdAt: event.createdAt,
      isDevQa: true,
    })),
    stageResults,
    myMemberState: {
      birthSceneSeenAt: null,
      namePieceRole: "emotion",
      namePieceKey: emotionKey || null,
      worldConsent: normalizeDevSharedTreeV2WorldChoice(preview.worldChoices?.me) === "world",
    },
    devNamePieces: { me: emotionKey, partner: natureKey },
    devNotes: {
      me: normalizeDevSharedTreeV2Note(preview.notes?.me),
      partner: normalizeDevSharedTreeV2Note(preview.notes?.partner),
    },
    devWorldChoices: {
      me: normalizeDevSharedTreeV2WorldChoice(preview.worldChoices?.me),
      partner: normalizeDevSharedTreeV2WorldChoice(preview.worldChoices?.partner),
    },
    bothNamePiecesReady: Boolean(emotionLabel && natureLabel),
    bothWorldConsent:
      normalizeDevSharedTreeV2WorldChoice(preview.worldChoices?.me) === "world" &&
      normalizeDevSharedTreeV2WorldChoice(preview.worldChoices?.partner) === "world",
    placement: {
      status:
        normalizeDevSharedTreeV2WorldChoice(preview.worldChoices?.me) === "world" &&
        normalizeDevSharedTreeV2WorldChoice(preview.worldChoices?.partner) === "world"
          ? "world_ready"
          : "private",
    },
    devDayIndex: dayIndex,
  };
}

function mergeDevSharedTreePreview(devFriends = state.friends || []) {
  const preview = readDevSharedTreePreview();
  if (!preview) return null;

  const devFriend = (devFriends || []).find((friend) => friend.id === preview.partnerId);
  if (!devFriend) return null;

  const detail = buildDevSharedTreeV2Detail(preview);
  if (!detail) return null;
  const existingIndex = (state.sharedTrees || []).findIndex((tree) => tree.id === preview.id);
  const tree = {
    id: preview.id,
    partnerId: preview.partnerId,
    growthVersion: 2,
    currentStage: detail.currentStage,
    stageEventCount: detail.stageEventCount,
    completedStageCount: detail.completedStageCount,
    progressCount: detail.completedAt ? 20 : Math.min(20, detail.completedStageCount * 5 + detail.stageEventCount),
    targetSteps: 20,
    createdAt: preview.createdAt,
    completedAt: detail.completedAt,
    myRecordedToday: detail.myCaredToday,
    partnerRecordedToday: detail.partnerCaredToday,
    finalName: detail.profile.finalName || "",
    isDevPreview: true,
    devPreviewDayIndex: detail.devDayIndex,
    v2Detail: detail,
  };

  if (existingIndex >= 0) {
    state.sharedTrees[existingIndex] = tree;
  } else {
    state.sharedTrees = [...(state.sharedTrees || []), tree];
  }
  return tree;
}

function createDevSharedTreePreview(friendId) {
  const friend = (state.friends || []).find((item) => item.id === friendId);
  if (!friend?.isDevTest) return;

  const existing = sharedTreeForFriend(friendId);
  if (existing) {
    sharedTreeV2DevActor = "me";
    openSharedTree(existing.id);
    return;
  }

  const preview = {
    version: 2,
    id: `dev-shared-tree-v2-${friendId}`,
    partnerId: friendId,
    createdAt: new Date().toISOString(),
    dayIndex: 0,
    events: [],
    namePieces: { me: "", partner: "" },
    notes: { me: "", partner: "" },
    worldChoices: { me: "", partner: "" },
  };

  if (!saveDevSharedTreePreview(preview)) {
    showToast("DEV 공유나무를 준비하지 못했어요. 브라우저 저장 공간을 확인해 주세요.");
    return;
  }

  sharedTreeV2DevActor = "me";
  const previewTree = mergeDevSharedTreePreview(state.friends || []);
  renderAll();
  renderFriends();
  if (previewTree) openSharedTree(previewTree.id);
  showToast(`${friend.name}와 로컬 검수용 v2 씨앗을 함께 심었어요.`);
}

function devSharedTreeV2ActorCaredToday(tree, actor = sharedTreeV2DevActor) {
  if (!tree?.v2Detail) return false;
  return actor === "partner" ? tree.v2Detail.partnerCaredToday : tree.v2Detail.myCaredToday;
}

function devSharedTreeV2ActorLabel(friend, actor = sharedTreeV2DevActor) {
  return actor === "partner" ? `${friend?.name || "테스트 새싹"}의 손길` : "내 손길";
}

function recordDevSharedTreeV2Care(tree, careType, choiceKey, actor = sharedTreeV2DevActor) {
  const preview = readDevSharedTreePreview();
  if (!preview || !tree?.isDevPreview || !DEV_SHARED_TREE_V2_ACTORS.has(actor)) {
    return { ok: false, message: "로컬 검수용 나무를 다시 열어 주세요." };
  }

  const detail = buildDevSharedTreeV2Detail(preview);
  if (!detail || detail.completedAt) return { ok: false, message: "이 검수용 나무는 이미 완성됐어요." };
  if (actor === "me" ? detail.myCaredToday : detail.partnerCaredToday) {
    return { ok: false, message: "이 주체는 오늘의 돌봄을 이미 남겼어요. 다음 날로 넘겨 주세요." };
  }

  const config = sharedTreeV2Config(detail.currentStage);
  const care = config.careTypes.find((item) => item.key === careType);
  const choice = care?.choices.find((item) => item.key === choiceKey);
  if (!care || !choice) return { ok: false, message: "현재 단계에서 사용할 수 없는 돌봄이에요." };

  const currentEvents = normalizeDevSharedTreeV2Events(preview.events)
    .filter((event) => event.stage === detail.currentStage);
  if (currentEvents.length >= 5) return { ok: false, message: "현재 단계의 돌봄은 이미 모였어요." };
  if (currentEvents.filter((event) => event.careType === careType).length >= 3) {
    return { ok: false, message: "이 돌봄은 충분히 전해졌어요. 다른 돌봄을 골라 주세요." };
  }

  const lockedChoice = detail.profile?.[care.profileKey] || "";
  if (lockedChoice && lockedChoice !== choiceKey) {
    return { ok: false, message: "이 나무가 처음 기억한 돌봄의 성질로 이어가 주세요." };
  }

  const beforeCompletedStageCount = detail.completedStageCount;
  const nextEvents = [
    ...normalizeDevSharedTreeV2Events(preview.events),
    {
      id: `dev-v2-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      actor,
      stage: detail.currentStage,
      careType,
      choiceKey,
      dayIndex: preview.dayIndex,
      recordDate: devSharedTreeV2DateForDay(preview.dayIndex),
      createdAt: new Date().toISOString(),
    },
  ];
  const nextPreview = { ...preview, events: nextEvents };
  if (!saveDevSharedTreePreview(nextPreview)) return { ok: false, message: "브라우저에 검수 상태를 저장하지 못했어요." };

  const updatedTree = mergeDevSharedTreePreview(state.friends || []);
  const after = updatedTree?.v2Detail;
  return {
    ok: Boolean(updatedTree),
    tree: updatedTree,
    stageCompleted: Boolean(after && after.completedStageCount > beforeCompletedStageCount),
    completedStage: after?.completedStageCount || null,
    cooperativeStage: Boolean(after?.stageResults?.find((result) => Number(result.stage) === Number(after.completedStageCount))?.cooperative),
  };
}

function recordDevSharedTreeV2NamePiece(tree, actor, pieceKey) {
  const preview = readDevSharedTreePreview();
  if (!preview || !tree?.isDevPreview || !tree.completedAt || !DEV_SHARED_TREE_V2_ACTORS.has(actor)) {
    return { ok: false, message: "완성된 로컬 검수 나무를 다시 열어 주세요." };
  }
  const role = actor === "me" ? "emotion" : "nature";
  const valid = SHARED_TREE_V2_NAME_PIECES[role]?.some((item) => item.key === pieceKey);
  if (!valid) return { ok: false, message: "선택할 수 없는 이름 조각이에요." };

  const namePieces = {
    me: String(preview.namePieces?.me || ""),
    partner: String(preview.namePieces?.partner || ""),
    [actor]: pieceKey,
  };
  const nextPreview = { ...preview, namePieces };
  if (!saveDevSharedTreePreview(nextPreview)) return { ok: false, message: "브라우저에 이름 조각을 저장하지 못했어요." };
  const updatedTree = mergeDevSharedTreePreview(state.friends || []);
  return { ok: Boolean(updatedTree), tree: updatedTree };
}

function recordDevSharedTreeV2Note(tree, actor, body) {
  const preview = readDevSharedTreePreview();
  const normalizedBody = normalizeDevSharedTreeV2Note(body);
  if (!preview || !tree?.isDevPreview || !tree.completedAt || !tree.v2Detail?.profile?.finalName || !DEV_SHARED_TREE_V2_ACTORS.has(actor)) {
    return { ok: false, message: "이름이 완성된 로컬 검수 나무를 다시 열어 주세요." };
  }
  if (!normalizedBody) return { ok: false, message: "한마디를 한 글자 이상 남겨 주세요." };

  const notes = {
    me: normalizeDevSharedTreeV2Note(preview.notes?.me),
    partner: normalizeDevSharedTreeV2Note(preview.notes?.partner),
    [actor]: normalizedBody,
  };
  if (!saveDevSharedTreePreview({ ...preview, notes })) {
    return { ok: false, message: "브라우저에 한마디를 저장하지 못했어요." };
  }
  const updatedTree = mergeDevSharedTreePreview(state.friends || []);
  return { ok: Boolean(updatedTree), tree: updatedTree };
}

function recordDevSharedTreeV2WorldChoice(tree, actor, choice) {
  const preview = readDevSharedTreePreview();
  const normalizedChoice = normalizeDevSharedTreeV2WorldChoice(choice);
  if (!preview || !tree?.isDevPreview || !tree.completedAt || !tree.v2Detail?.profile?.finalName || !DEV_SHARED_TREE_V2_ACTORS.has(actor)) {
    return { ok: false, message: "이름이 완성된 로컬 검수 나무를 다시 열어 주세요." };
  }

  const worldChoices = {
    me: normalizeDevSharedTreeV2WorldChoice(preview.worldChoices?.me),
    partner: normalizeDevSharedTreeV2WorldChoice(preview.worldChoices?.partner),
    [actor]: normalizedChoice,
  };
  if (!saveDevSharedTreePreview({ ...preview, worldChoices })) {
    return { ok: false, message: "브라우저에 머물 곳 선택을 저장하지 못했어요." };
  }
  const updatedTree = mergeDevSharedTreePreview(state.friends || []);
  return { ok: Boolean(updatedTree), tree: updatedTree };
}

function advanceDevSharedTreeV2Day() {
  const preview = readDevSharedTreePreview();
  if (!preview) return null;
  const nextPreview = { ...preview, dayIndex: Math.max(0, Number(preview.dayIndex || 0)) + 1 };
  if (!saveDevSharedTreePreview(nextPreview)) return null;
  return mergeDevSharedTreePreview(state.friends || []);
}

function resetDevSharedTreeV2Preview() {
  const preview = readDevSharedTreePreview();
  if (!preview) return null;
  const resetPreview = {
    ...preview,
    createdAt: new Date().toISOString(),
    dayIndex: 0,
    events: [],
    namePieces: { me: "", partner: "" },
    notes: { me: "", partner: "" },
    worldChoices: { me: "", partner: "" },
  };
  if (!saveDevSharedTreePreview(resetPreview)) return null;
  sharedTreeV2DevActor = "me";
  return mergeDevSharedTreePreview(state.friends || []);
}

async function loadMyGardenProfile() {
  let result = await supabase
    .from("garden_profiles")
    .select("nickname, growth_count, tree_name, tree_species")
    .eq("id", currentUser.id)
    .single();

  // 수종 SQL(SQL_TREE_SPECIES_V1.sql) 적용 전에도 기존 정원 자체는 계속 열리도록
  // tree_species → tree_name → 기본 컬럼 순으로 폴백합니다.
  if (result.error && String(result.error.message || "").includes("tree_species")) {
    result = await supabase
      .from("garden_profiles")
      .select("nickname, growth_count, tree_name")
      .eq("id", currentUser.id)
      .single();
  }
  // SQL 적용 전 DEV도 기존 정원 자체는 계속 열리도록 합니다.
  if (result.error && String(result.error.message || "").includes("tree_name")) {
    result = await supabase
      .from("garden_profiles")
      .select("nickname, growth_count")
      .eq("id", currentUser.id)
      .single();
  }
  return result;
}

async function loadSpecialForestFriendLetters() {
  if (!currentUser) return { data: [], error: null };
  // 전용 SQL이 일시적으로 응답하지 않아도 기존 정원과 일반 편지는 계속 열립니다.
  return supabase.rpc("list_my_garden_special_friend_letters_v1");
}

function specialFriendDeliveryTracking(letter) {
  const now = Date.now();
  const sentAtMs = new Date(letter?.sentAt || 0).getTime();
  const availableAtMs = new Date(letter?.availableAt || 0).getTime();
  const returnAtMs = new Date(letter?.returnAt || 0).getTime();

  if (!Number.isFinite(returnAtMs) || returnAtMs <= now) {
    return { phase: "available", isActive: false, remainingMs: 0, progress: 100 };
  }

  if (Number.isFinite(availableAtMs) && availableAtMs > now) {
    const totalMs = Math.max(1, availableAtMs - sentAtMs);
    return {
      phase: "delivering",
      isActive: true,
      remainingMs: Math.max(0, availableAtMs - now),
      progress: Math.max(4, Math.min(100, ((now - sentAtMs) / totalMs) * 100)),
    };
  }

  const totalReturnMs = Math.max(1, returnAtMs - availableAtMs);
  return {
    phase: "returning",
    isActive: true,
    remainingMs: Math.max(0, returnAtMs - now),
    progress: Math.max(4, Math.min(100, ((now - availableAtMs) / totalReturnMs) * 100)),
  };
}

function activeSpecialFriendJourney(key) {
  return (state.specialFriendLetters || []).find((letter) => {
    const sameFriend = !key || letter.friendKey === key;
    return sameFriend && specialFriendDeliveryTracking(letter).isActive;
  }) || null;
}

function publishSpecialFriendJourneyState() {
  const journeys = (state.specialFriendLetters || [])
    .filter((letter) => specialFriendDeliveryTracking(letter).isActive)
    .map((letter) => ({
      key: letter.friendKey,
      recipientName: letter.to,
      sentAt: letter.sentAt,
      availableAt: letter.availableAt,
      returnAt: letter.returnAt,
      letterId: letter.id,
    }));

  window.__todayForestSpecialFriendJourneys = journeys;
  window.dispatchEvent(new CustomEvent("todayforest:special-friend-state-ready", { detail: { journeys } }));
}

async function loadMyGardenRecords() {
  let result = await supabase
    .from("garden_records")
    .select("id, mood, one_line, detail, is_public, created_at")
    .order("created_at", { ascending: false });

  if (result.error && String(result.error.message || "").includes("is_public")) {
    console.warn("TodayForest heart-fruit visibility load fallback:", result.error);
    heartFruitVisibilityReady = false;
    result = await supabase
      .from("garden_records")
      .select("id, mood, one_line, detail, created_at")
      .order("created_at", { ascending: false });
  } else if (!result.error) {
    heartFruitVisibilityReady = true;
  }
  return result;
}

let gardenSecondaryLoadedForUser = "";
let gardenSecondaryLoadPromise = null;
let gardenSecondaryLoadTimer = null;

async function fetchGardenCoreState() {
  if (isFirstDayQaMode()) return;
  if (!currentUser) {
    gardenSecondaryLoadedForUser = "";
    window.__todayForestProfileTreeSpecies = "";
    serverDecorationRecipeKeys = null;
    dailyMilestoneServerReady = false;
    dailyMilestoneClaims = [];
    resetGardenBeanShopForSignedOut();
    resetGardenMannequinForSignedOut();
    state = cloneDefault();
    publishSpecialFriendJourneyState();
    return;
  }

  // v9 검수는 reset 주소에서만 DEV 봉투를 준비하며, public.garden_letters는 건드리지 않습니다.
  await prepareRetentionTestIfRequested();
  await runRetentionDevCleanupIfRequested();

  // 첫 화면에 필요한 핵심 데이터만 먼저 읽습니다: 프로필, 마음 기록, 정원의 발견물.
  // 특별장식 레시피 활성 목록(운영 DB 기준)도 함께 읽되, 실패해도 정원 화면은 그대로 그립니다.
  // 확정 선물(3·7·14·30일) 받은 기록도 함께 읽고, 테이블이 아직 없으면(SQL 적용 전) 지급 RPC를 쓰지 않습니다.
  const [profileResult, recordsResult, foundItemsResult, recipeKeysResult, milestoneClaimsResult, beanShopStateResult, mannequinStateResult] = await Promise.all([
    loadMyGardenProfile(),
    loadMyGardenRecords(),
    loadFoundGardenItems(),
    loadServerDecorationRecipeKeys(),
    loadGardenMilestoneClaims(),
    loadGardenBeanShopState(),
    loadGardenMannequinState(),
  ]);
  if (recipeKeysResult) serverDecorationRecipeKeys = recipeKeysResult;
  if (milestoneClaimsResult) {
    dailyMilestoneServerReady = Boolean(milestoneClaimsResult.ready);
    dailyMilestoneClaims = milestoneClaimsResult.claims || [];
  }
  if (beanShopStateResult) applyGardenBeanShopState(beanShopStateResult);
  if (mannequinStateResult) applyGardenMannequinState(mannequinStateResult);

  // 내 정원의 기본 정보와 기록은 핵심 데이터라서 실패를 화면에 알려야 합니다.
  if (profileResult.error) throw profileResult.error;
  if (recordsResult.error) throw recordsResult.error;

  // 작은 것 불러오기는 정원 기록과 분리합니다. 일시 오류가 있어도 기존 정원은 그대로 보여줍니다.
  if (foundItemsResult.error) console.warn("TodayForest found-item load skipped:", foundItemsResult.error);

  const profile = profileResult.data;
  // 내 나무 수종(수종 SQL 적용 전에는 없을 수 있음 → 빈 값이면 living-tree-rig가 localStorage 사용)
  window.__todayForestProfileTreeSpecies = String(profile?.tree_species || "");
  try {
    window.dispatchEvent(new CustomEvent("todayforest:tree-species-from-db", { detail: { species: window.__todayForestProfileTreeSpecies } }));
  } catch (e) { /* noop */ }
  state = {
    ...state,
    growth: Number(profile?.growth_count || 0),
    profileName: profile?.nickname || profileNameFromUser(currentUser),
    treeName: profile?.tree_name || "",
    records: (recordsResult.data || []).map((record) => ({
      id: record.id,
      mood: record.mood,
      oneLine: record.one_line,
      detail: record.detail || "",
      isPublic: Boolean(record.is_public),
      createdAt: record.created_at,
    })),
    foundItems: (foundItemsResult.data || [])
      .filter((item) => foundItemCatalog[item.item_key])
      .map((item) => ({
        id: item.id,
        recordId: item.record_id,
        itemKey: item.item_key,
        placementSlot: item.placement_slot,
        positionX: item.position_x,
        positionY: item.position_y,
        storageState: normalizedFoundItemStorageState(item.storage_state),
        foundAt: item.found_at || item.created_at,
      })),
  };

  // 핵심 데이터를 새로 읽으면 편지·친구·함께나무 세부는 다시 불러오도록 표시합니다.
  gardenSecondaryLoadedForUser = "";
}

async function fetchGardenSecondaryState() {
  if (isFirstDayQaMode() || !currentUser) return;
  const requestUserId = currentUser.id;
  const retentionTestActive = Boolean(retentionTestModeFromUrl());
  const [lettersResult, sentLettersResult, friendsResult, sharedTreesResult, sharedTreesV2Result, sharedTreeInvitesResult, sharedTreeNotesResult, sharedTreeStartMomentsResult, retentionDevLetters, specialFriendLettersResult] = await Promise.all([
    // 보관 정책 검수 주소에서는 실제 받은 편지를 아예 읽지 않습니다.
    // 그래서 DEV 봉투가 실제 친구 편지와 같은 목록이나 나뭇가지에 섞이지 않습니다.
    retentionTestActive
      ? Promise.resolve({ data: [], error: null })
      : supabase.from("garden_letters").select("id, sender_name, title, delivery_kind, sent_at, available_at, read_at, returned_at, created_at").lte("available_at", new Date().toISOString()).is("read_at", null).is("returned_at", null).order("available_at", { ascending: true }).limit(60),
    supabase.rpc("list_my_sent_garden_letters_v2"),
    supabase.rpc("list_my_garden_friends"),
    supabase.rpc("list_my_garden_shared_trees"),
    supabase.rpc("list_my_garden_shared_trees_v2"),
    supabase.rpc("list_my_garden_shared_tree_invites"),
    supabase.rpc("list_my_garden_shared_tree_notes"),
    supabase.rpc("list_my_unseen_garden_shared_tree_start_moments"),
    loadRetentionDevLetters(),
    loadSpecialForestFriendLetters(),
  ]);

  // 불러오는 사이에 계정이 바뀌었으면 다른 사용자의 화면 상태를 덮어쓰지 않습니다.
  if (!currentUser || currentUser.id !== requestUserId) return;

  // 편지/친구는 각각 독립적으로 읽습니다.
  // 한 종류의 RPC가 잠시 실패해도 다른 저장 데이터를 0으로 초기화하지 않습니다.
  if (lettersResult.error) console.warn("TodayForest received-letter load skipped:", lettersResult.error);
  if (sentLettersResult.error) console.warn("TodayForest sent-letter load skipped:", sentLettersResult.error);
  if (friendsResult.error) console.warn("TodayForest friend load skipped:", friendsResult.error);
  if (sharedTreesResult.error) console.warn("TodayForest shared-tree load skipped:", sharedTreesResult.error);
  if (sharedTreesV2Result.error) console.warn("TodayForest shared-tree v2 load skipped:", sharedTreesV2Result.error);
  if (sharedTreeInvitesResult.error) console.warn("TodayForest shared-tree invite load skipped:", sharedTreeInvitesResult.error);
  if (sharedTreeNotesResult.error) console.warn("TodayForest shared-tree note load skipped:", sharedTreeNotesResult.error);
  if (sharedTreeStartMomentsResult.error) console.warn("TodayForest shared-tree start moment load skipped:", sharedTreeStartMomentsResult.error);
  if (specialFriendLettersResult.error) console.warn("TodayForest special-friend letter load skipped:", specialFriendLettersResult.error);

  // 일반 운영 화면에서는 DEV 테스트 친구를 숨기고, 이 브라우저의 QA 모드에서만 다시 불러옵니다.
  // 생성 직후 loadGardenState()가 실행돼도 테스트 친구가 목록에서 사라지지 않게 합니다.
  const realFriends = (friendsResult.data || [])
    .filter((friend) => LOCAL_QA_MODE_ENABLED || !friend.is_dev_test)
    .map((friend) => ({
      id: friend.friend_id,
      name: friend.nickname || (friend.is_dev_test ? "테스트 새싹" : "친구"),
      avatarUrl: friend.avatar_url || "",
      growth: Number(friend.growth_count || 0),
      becameFriendsAt: friend.became_friends_at,
      isDevTest: Boolean(friend.is_dev_test),
    }));
  const friendsById = new Map();
  realFriends.forEach((friend) => {
    if (friend?.id) friendsById.set(friend.id, friend);
  });

  // 운영에서는 DEV 테스트 친구에게 보낸 편지도 일반 보낸 편지 목록에서 제외합니다.
  const realSentLetters = (sentLettersResult.data || [])
    .filter((letter) => !letter.is_dev_test)
    .map((letter) => ({
      id: letter.id,
      to: letter.recipient_name || "친구",
      title: letter.title,
      deliveryKind: letter.delivery_kind,
      sentAt: letter.sent_at,
      availableAt: letter.available_at,
      readAt: letter.read_at,
      returnedAt: letter.returned_at || null,
      returnReason: letter.return_reason || "",
      returnSeenAt: letter.return_seen_at || null,
      isDevTest: false,
    }));
  const sentById = new Map();
  realSentLetters.forEach((letter) => {
    if (letter?.id) sentById.set(letter.id, letter);
  });

  // 특별친구 편지는 일반 garden_letters와 합치지 않고 화면에서만 함께 보여줍니다.
  const specialFriendRows = specialFriendLettersResult.error ? [] : (specialFriendLettersResult.data || []);
  const specialReceivedLetters = specialFriendRows
    .filter((letter) => letter.direction === "received")
    .map((letter) => ({
      id: `special-friend:${letter.id}`,
      specialLetterId: letter.id,
      isSpecialFriendLetter: true,
      specialFriendKey: letter.friend_key,
      from: letter.sender_name || "친구의 마음",
      title: letter.title || "작은 마음",
      body: null,
      bodyLoaded: false,
      delivery: deliveryText(letter.friend_key),
      deliveryKind: letter.friend_key,
      date: letter.available_at || letter.sent_at || letter.created_at,
      read: false,
    }));
  const specialSentLetters = specialFriendRows
    .filter((letter) => letter.direction === "sent")
    .map((letter) => ({
      id: letter.id,
      friendKey: letter.friend_key,
      to: letter.recipient_name || "친구",
      title: letter.title || "마음을 전해요",
      sentAt: letter.sent_at,
      availableAt: letter.available_at,
      returnAt: letter.return_at,
      readAt: letter.read_at || null,
    }));

  const previousV2Details = new Map(
    (state.sharedTrees || [])
      .filter((tree) => Number(tree.growthVersion || 1) === 2 && tree.v2Detail)
      .map((tree) => [tree.id, tree.v2Detail])
  );
  const v2SharedTrees = (sharedTreesV2Result.error ? [] : (sharedTreesV2Result.data || [])).map((tree) => {
    const completedStageCount = Number(tree.completed_stage_count || 0);
    const stageEventCount = Number(tree.stage_event_count || 0);
    return {
      id: tree.tree_id,
      partnerId: tree.partner_id,
      growthVersion: 2,
      currentStage: Number(tree.current_stage || 1),
      stageEventCount,
      completedStageCount,
      progressCount: tree.completed_at ? 20 : Math.min(20, completedStageCount * 5 + stageEventCount),
      targetSteps: 20,
      createdAt: tree.created_at,
      completedAt: tree.completed_at || null,
      myRecordedToday: Boolean(tree.my_cared_today),
      partnerRecordedToday: Boolean(tree.partner_cared_today),
      finalName: tree.final_name || "",
      v2Detail: previousV2Details.get(tree.tree_id) || null,
    };
  });
  const v2TreeIds = new Set(v2SharedTrees.map((tree) => tree.id));
  const v1SharedTrees = (sharedTreesResult.data || [])
    .filter((tree) => !v2TreeIds.has(tree.tree_id))
    .map((tree) => ({
      id: tree.tree_id,
      partnerId: tree.partner_id,
      growthVersion: 1,
      progressCount: Number(tree.progress_count || 0),
      targetSteps: Number(tree.target_steps || 20),
      createdAt: tree.created_at,
      completedAt: tree.completed_at || null,
      myRecordedToday: Boolean(tree.my_recorded_today),
      partnerRecordedToday: Boolean(tree.partner_recorded_today),
    }));

  state = {
    ...state,
    letters: [
      ...(lettersResult.data || []).map((letter) => ({
        id: letter.id,
        from: letter.sender_name || "친구의 마음",
        title: letter.title,
        // 일반 편지 본문은 봉투를 열 때 한 통만 읽습니다.
        body: null,
        bodyLoaded: false,
        delivery: deliveryText(letter.delivery_kind),
        deliveryKind: letter.delivery_kind,
        date: letter.available_at || letter.sent_at || letter.created_at,
        read: false,
      })),
      ...specialReceivedLetters,
    ],
    sentLetters: Array.from(sentById.values()).map(applyAnimalDeliveryMeta),
    specialFriendLetters: specialSentLetters,
    friends: Array.from(friendsById.values()),
    sharedTrees: [...v1SharedTrees, ...v2SharedTrees],
    sharedTreeInvites: (sharedTreeInvitesResult.data || []).map((invite) => ({
      id: invite.invite_id,
      direction: invite.direction,
      otherUserId: invite.other_user_id,
      createdAt: invite.created_at,
    })),
    sharedTreeNotes: (sharedTreeNotesResult.data || []).map((note) => ({
      treeId: note.tree_id,
      authorId: note.author_id,
      body: note.note_body || "",
      isMine: Boolean(note.is_mine),
      createdAt: note.created_at,
      updatedAt: note.updated_at,
    })),
    sharedTreeStartMoments: (sharedTreeStartMomentsResult.data || []).map((moment) => ({
      treeId: moment.tree_id,
      partnerId: moment.partner_id,
      sceneRole: moment.scene_role === "accepted" ? "accepted" : "proposed",
      createdAt: moment.created_at,
    })),
  };

  // QA 로컬 공유나무는 서버 목록과 별도로 localStorage에 저장됩니다.
  // 새로고침 뒤에도 성장·이름·한마디·공개 선택이 이어지도록
  // 서버 상태를 조립한 직후 로컬 미리보기를 다시 합칩니다.
  if (LOCAL_QA_MODE_ENABLED) {
    mergeDevSharedTreePreview(state.friends || []);
  }

  clearReturnedAnimalDeliveryQueue(
    (state.sentLetters || []).filter((letter) => letter.returnedAt).map((letter) => letter.id)
  );

  // v9 보관 정책 검수 봉투도 실제 수신 편지와 분리된 DEV 전용 데이터입니다.
  if (retentionDevLetters.length) {
    const existing = new Set((state.letters || []).map((letter) => String(letter.id)));
    state.letters = [...state.letters, ...retentionDevLetters.filter((letter) => !existing.has(String(letter.id)))];
  }

  // 개발 미리보기는 실제 수신 데이터와 분리된 로컬 봉투입니다.
  mergeReceivedPreviewLetters();
  publishSpecialFriendJourneyState();
  await consumeRetentionNextVisitNoticeIfNeeded();
  gardenSecondaryLoadedForUser = requestUserId;
}

// 편지·친구·함께나무 세부 데이터는 첫 화면을 그린 뒤 필요할 때 한 번만 불러옵니다.
async function ensureGardenSecondaryLoaded({ force = false } = {}) {
  if (isFirstDayQaMode() || !currentUser) return;
  const userId = currentUser.id;
  if (!force && gardenSecondaryLoadedForUser === userId) return;
  if (gardenSecondaryLoadPromise) return gardenSecondaryLoadPromise;
  gardenSecondaryLoadPromise = fetchGardenSecondaryState()
    .catch((error) => {
      console.warn("TodayForest secondary garden load skipped:", error);
    })
    .finally(() => {
      gardenSecondaryLoadPromise = null;
    });
  return gardenSecondaryLoadPromise;
}

function scheduleGardenSecondaryLoad() {
  window.clearTimeout(gardenSecondaryLoadTimer);
  const run = () => {
    gardenSecondaryLoadTimer = null;
    if (!currentUser || isFirstDayQaMode()) return;
    void ensureGardenSecondaryLoaded().then(() => {
      if (!currentUser || isFirstDayQaMode()) return;
      if (gardenSecondaryLoadedForUser !== currentUser.id) return;
      renderAll();
    });
  };
  gardenSecondaryLoadTimer = window.setTimeout(() => {
    gardenSecondaryLoadTimer = null;
    if (typeof window.requestIdleCallback === "function") {
      window.requestIdleCallback(() => run(), { timeout: 1500 });
    } else {
      run();
    }
  }, 400);
}

async function loadGardenCoreState() {
  await fetchGardenCoreState();
}

async function loadGardenState() {
  if (isFirstDayQaMode()) return;
  if (!currentUser) {
    serverDecorationRecipeKeys = null;
    dailyMilestoneServerReady = false;
    dailyMilestoneClaims = [];
    resetGardenBeanShopForSignedOut();
    resetGardenMannequinForSignedOut();
    state = cloneDefault();
    publishSpecialFriendJourneyState();
    return;
  }

  // 저장·수정 뒤의 전체 새로고침은 핵심 데이터와 세부 데이터를 모두 다시 읽습니다.
  await fetchGardenCoreState();
  await ensureGardenSecondaryLoaded({ force: true });
}

function promptForFirstTreeNameIfNeeded() {
  if (!currentUser || !isTreeNameSetupRequired()) return;
  if (treeNamePromptedForUserId === currentUser.id) return;
  treeNamePromptedForUserId = currentUser.id;
  window.setTimeout(() => {
    if (!currentUser || !isTreeNameSetupRequired()) return;
    openTreeNameSheet();
  }, 160);
}

async function hydrateGardenForCurrentUser() {
  if (!currentUser) return;

  // 신규 첫날 QA는 로그인 세션만 빌리고, 프로필·기록·동물·친구 서버를 전혀 읽거나 쓰지 않습니다.
  if (isFirstDayQaMode()) {
    clearFirstDayQaTransientState();
    state = buildFirstDayQaState(firstDayQaMode);
    authLoadFailed = false;
    setAuthError("");
    renderAuthUI();
    renderAll();
    renderFirstDayQaToolbar();
    return;
  }

  try {
    await ensureGardenProfile();
    // 첫 화면에 필요한 프로필·기록·정원(발견물)만 먼저 불러옵니다.
    // 편지·친구·함께나무 세부는 첫 화면을 그린 뒤 백그라운드에서 이어서 불러옵니다.
    await fetchGardenCoreState();
    await syncMyGardenAnimalVisit({ beginWhenReady: true, silent: true });
    authLoadFailed = false;
    setAuthError("");
    configureRetentionWindPolling();

    const enteredFromSharedMemory = sharedMemoryEntryContextActive || sharedMemoryStartIntentPending();

    // 카카오 로그인 뒤 처음 만든 계정만 실제 손님맞이로 보냅니다.
    // 공유 카드에서 시작했더라도 친구·함께 나무를 만들지 않고,
    // 기존 신규 계정용 “나무 이름 → 첫 마음” 흐름으로만 연결합니다.
    if (isFirstGardenOnboardingRequired()) {
      sharedMemoryEntryContextActive = false;
      clearSharedMemoryStartIntent();
      startWelcomeOnboarding();
      return;
    }

    renderAuthUI();
    renderAll();
    void syncDailyMilestoneRewards({ announce: true });
    void syncGardenBeanDailyOnLoad();
    if (beanShopPreviewMode) startBeanShopPreview();
    if (mannequinPreviewMode) startMannequinPreview();

    const sharedTreeUrlPending = Boolean(sharedTreeIdFromUrl() || togetherForestFriendIdFromUrl());
    if (sharedTreeUrlPending) {
      // 공유나무 링크로 바로 들어온 경우에는 나무 정보가 먼저 있어야 화면을 열 수 있습니다.
      await ensureGardenSecondaryLoaded();
      renderAll();
    }
    restoreSharedTreeFromUrl();
    await previewFriendInviteFromUrl();
    promptForFirstTreeNameIfNeeded();
    if (!sharedTreeUrlPending) scheduleGardenSecondaryLoad();

    // 이미 정원이 있는 사용자가 공유 링크를 다시 열면 기존 정원만 그대로 보여줍니다.
    // 데이터 생성 없이 안내를 한 번만 노출하고 URL/세션 의도를 정리합니다.
    if (enteredFromSharedMemory && !sharedMemoryReturnNoticeShown) {
      sharedMemoryReturnNoticeShown = true;
      sharedMemoryEntryContextActive = false;
      clearSharedMemoryStartIntent();
      window.setTimeout(() => {
        showToast("내 정원으로 돌아왔어요. 친구와 나무 기록은 그대로예요.", 4200);
      }, 180);
    }
  } catch (error) {
    console.error("TodayForest garden hydration failed:", error);
    gardenSecondaryLoadedForUser = "";
    state = cloneDefault();
    authLoadFailed = Boolean(currentUser);
    renderAuthUI();
    renderAll();
    setAuthError(databaseErrorMessage(error), { retry: retryGardenHydration });
  }
}

function openSheet(element) {
  closeAllSheets();
  // 시트를 열면 이전 동작의 토스트("바구니 전 배치로 돌아왔어요" 등)가 시트 내용 위를 덮지 않게 즉시 내립니다.
  hideToast();
  els.sheetOverlay.classList.remove("hidden");
  element.classList.remove("hidden");
  window.setTimeout(() => element.querySelector("button, textarea, input")?.focus(), 60);
}

function showFriendsOverview() {
  els.friendsOverview?.classList.remove("hidden");
  els.friendInvitePanel?.classList.add("hidden");
}

function showFriendInvitePanel() {
  els.friendsOverview?.classList.add("hidden");
  els.friendInvitePanel?.classList.remove("hidden");
}

function openFriendsSheet() {
  renderFriends();
  showFriendsOverview();
  openSheet(els.friendsSheet);
  // 친구·함께나무 정보가 아직 백그라운드 로드 전이면 시트를 연 시점에 먼저 불러옵니다.
  if (currentUser && gardenSecondaryLoadedForUser !== currentUser.id) {
    void ensureGardenSecondaryLoaded().then(() => {
      if (!currentUser || isFirstDayQaMode()) return;
      renderFriends();
    });
  }
}

function isTreeNameSetupRequired() {
  return Boolean(currentUser) && !String(state.treeName || "").trim();
}

// tree_name만 비어 있는 예전 사용자까지 신규 손님맞이로 보내지 않도록,
// 이름·기록·성장 모두 없는 첫 계정만 대상으로 삼습니다.
function isFirstGardenOnboardingRequired() {
  return Boolean(currentUser)
    && !String(state.treeName || "").trim()
    && Number(state.growth || 0) === 0
    && Array.isArray(state.records)
    && state.records.length === 0;
}

function closeAllSheets({ force = false } = {}) {
  const treeNameSheetIsOpen = els.treeNameSheet && !els.treeNameSheet.classList.contains("hidden");
  if (!force && treeNameSheetIsOpen && isTreeNameSetupRequired()) return;
  const wasEditingRecord = Boolean(els.recordSheet && !els.recordSheet.classList.contains("hidden"));
  if (wasEditingRecord) flushRecordDraftSave();
  const wasViewingLetters = !els.lettersSheet.classList.contains("hidden");
  [els.recordSheet, els.recordsSheet, els.heartFruitSheet, els.friendsSheet, els.lettersSheet, els.feedbackSheet, els.supportSheet, els.accountMenuSheet, els.letterComposerSheet, els.treeNameSheet].filter(Boolean).forEach((sheet) => sheet.classList.add("hidden"));
  els.sheetOverlay.classList.add("hidden");
  clearSpecialForestFriendPreviewComposer();
  window.setTimeout(() => renderFirstWalkTutorial(), 0);
  // 봉투 화면을 닫을 때만 배송 도착 알림을 다음 진입 시점으로 넘기고,
  // 편지함 전용 30초 갱신도 함께 멈춥니다.
  if (wasViewingLetters) {
    clearAnimalDeliveryArrivals();
    stopLettersAutoRefresh();
    window.clearTimeout(returnedLetterSeenTimer);
    returnedLetterSeenTimer = null;
  }
  window.TodayForestBlogPoints?.closeSheet?.();
}

function getStage() {
  return stageRules.find((rule) => state.growth >= rule.min && state.growth <= rule.max) || stageRules.at(-1);
}

function stageForGrowth(growth) {
  const count = Math.max(0, Math.floor(Number(growth) || 0));
  return stageRules.find((rule) => count >= rule.min && count <= rule.max) || stageRules.at(-1);
}

function renderGrowthTreeSprite(element, growth, { altLabel = "" } = {}) {
  if (!element) return;

  const count = Math.max(0, Math.floor(Number(growth) || 0));
  const stage = stageForGrowth(count);
  const resolvedAlt = altLabel || (count === 0 ? "마음을 기다리는 새싹" : stage.label);
  element.alt = resolvedAlt;

  if (!window.TodayForestTreeRenderer) {
    element.src = `${TREE_GROWTH_V2_BASE}source/${stage.asset}`;
    return;
  }

  void window.TodayForestTreeRenderer.render(element, {
    growthCount: count,
    mapUrl: TREE_GROWTH_MAP_URL,
    assetBaseUrl: TREE_GROWTH_V2_BASE,
  }).then((state) => {
    if (state) element.alt = resolvedAlt;
  }).catch((error) => {
    console.warn("TodayForest tree atlas render fallback:", error);
    element.classList.remove("uses-tree-atlas");
    element.style.backgroundImage = "";
    element.style.backgroundSize = "";
    element.style.backgroundPosition = "";
    element.src = `${TREE_GROWTH_V2_BASE}source/${stage.asset}`;
    element.alt = resolvedAlt;
  });
}

function playForestYearCelebration() {
  if (!els.treeWrap) return;
  els.treeWrap.classList.remove("forest-365-celebration");
  void els.treeWrap.offsetWidth;
  els.treeWrap.classList.add("forest-365-celebration");
  window.setTimeout(() => els.treeWrap?.classList.remove("forest-365-celebration"), 3600);
  showToast("365개의 마음이 모여 하나의 숲이 되었어요.", 7000);
  trackTodayForestOperationalEvent("garden_365_forest_completed", { growth_count: FOREST_YEAR_COMPLETE_COUNT });
}

function growthPreviewFromUrl() {
  // 개발 화면에서만 성장 단계별 편지 위치를 빠르게 확인하기 위한 시각 미리보기입니다.
  // ?growthPreview=0 / 7 / 21 처럼 붙여도 실제 성장 데이터는 바뀌지 않습니다.
  const raw = new URL(window.location.href).searchParams.get("growthPreview");
  const growth = Number.parseInt(raw || "", 10);
  return Number.isFinite(growth) && growth >= 0 && growth <= 999 ? growth : null;
}

function visualGrowthForGarden() {
  return growthPreviewFromUrl() ?? state.growth;
}

function animalPreviewKindFromUrl() {
  // 일반 방문자 그림과 배치를 DB를 건드리지 않고 확인하는 검수용 미리보기입니다.
  // ?animalPreview=rabbit / squirrel / hedgehog / bird
  const kind = String(new URL(window.location.href).searchParams.get("animalPreview") || "").trim();
  return ANIMAL_PREVIEW_KINDS.has(kind) ? kind : "";
}

function isAnimalPreviewMode() {
  return Boolean(animalPreviewKindFromUrl());
}

function applyAnimalPreviewCleanMode() {
  const enabled = isAnimalPreviewMode();
  document.body.classList.toggle("animal-preview-clean-mode", enabled);
  els.gardenStage?.classList.toggle("is-animal-preview-clean", enabled);
  if (enabled) {
    els.gardenStage?.setAttribute("data-animal-preview", animalPreviewKindFromUrl());
  } else {
    els.gardenStage?.removeAttribute("data-animal-preview");
  }
  return enabled;
}

function animalInteractionPreviewKindFromUrl() {
  if (!ANIMAL_INTERACTION_PREVIEW_MODE) return "";
  const url = new URL(window.location.href);
  const requested = String(url.searchParams.get("visitorKind") || url.searchParams.get("animalPreview") || "rabbit").trim();
  return ANIMAL_PREVIEW_KINDS.has(requested) ? requested : "rabbit";
}

function animalInteractionPreviewVisit() {
  const kind = animalInteractionPreviewKindFromUrl();
  if (!kind) return null;
  return {
    id: `interaction-preview-${kind}`,
    kind,
    habitatZone: animalVisitors[kind]?.position || "ground",
    visitState: "visiting",
    variant: "",
    arrivedAt: new Date(Date.now() - 60000).toISOString(),
    departureReason: "",
  };
}

function animalInteractionDiscoveryStorageKey() {
  return `${ANIMAL_INTERACTION_DISCOVERY_STORAGE_PREFIX}:${currentUser?.id || "guest"}`;
}

function isAnimalInteractionDiscovered() {
  if (ANIMAL_INTERACTION_PREVIEW_MODE) return animalInteractionPreviewDiscovered;
  if (!currentUser) return true;
  try {
    return window.localStorage.getItem(animalInteractionDiscoveryStorageKey()) === "1";
  } catch (_) {
    return false;
  }
}

function markAnimalInteractionDiscovered() {
  if (isAnimalInteractionDiscovered()) return false;
  if (ANIMAL_INTERACTION_PREVIEW_MODE) {
    animalInteractionPreviewDiscovered = true;
  } else {
    try {
      window.localStorage.setItem(animalInteractionDiscoveryStorageKey(), "1");
    } catch (_) {
      // 저장소를 사용할 수 없는 환경에서도 현재 상호작용은 정상 진행합니다.
    }
  }
  window.clearTimeout(animalInteractionDiscoveryNudgeTimer);
  animalInteractionDiscoveryNudgeTimer = null;
  els.animalV2Layer?.querySelectorAll(".is-interaction-discovery").forEach((element) => {
    element.classList.remove("is-interaction-discovery");
  });
  return true;
}

function animalInteractionDiscoveryEligible(visit) {
  return Boolean(
    visit
    && visit.visitState === "visiting"
    && !gardenTutorialPhase
    && (currentUser || ANIMAL_INTERACTION_PREVIEW_MODE)
    && !isAnimalInteractionDiscovered()
  );
}

function nudgeAnimalInteractionTarget(visitId = "") {
  const escaped = visitId ? CSS.escape(String(visitId)) : "";
  const target = escaped
    ? els.animalV2Layer?.querySelector(`[data-animal-v2-visit="${escaped}"]`)
    : els.animalV2Layer?.querySelector("[data-animal-v2-visit]:not(:disabled)");
  if (!target || target.disabled) return false;

  target.classList.remove("is-interaction-discovery");
  void target.offsetWidth;
  target.classList.add("is-interaction-discovery");
  window.clearTimeout(animalInteractionDiscoveryNudgeTimer);
  animalInteractionDiscoveryNudgeTimer = window.setTimeout(() => {
    target.classList.remove("is-interaction-discovery");
    animalInteractionDiscoveryNudgeTimer = null;
  }, 2100);
  return true;
}

function scheduleAnimalInteractionDiscoveryNudge(activeVisits = []) {
  const visit = activeVisits.find((item) => item?.visitState === "visiting");
  if (!animalInteractionDiscoveryEligible(visit)) {
    animalInteractionDiscoverySignature = "";
    window.clearTimeout(animalInteractionDiscoveryNudgeTimer);
    animalInteractionDiscoveryNudgeTimer = null;
    return;
  }

  const signature = String(visit.id || visit.kind || "visitor");
  if (signature === animalInteractionDiscoverySignature) return;
  animalInteractionDiscoverySignature = signature;
  window.clearTimeout(animalInteractionDiscoveryNudgeTimer);
  animalInteractionDiscoveryNudgeTimer = window.setTimeout(() => {
    nudgeAnimalInteractionTarget(visit.id);
  }, 900);
}

function clearAnimalVisitArrivalTimer() {
  if (animalVisitArrivalTimer) {
    window.clearTimeout(animalVisitArrivalTimer);
    animalVisitArrivalTimer = null;
  }
  if (animalVisitSafetyTimer) {
    window.clearTimeout(animalVisitSafetyTimer);
    animalVisitSafetyTimer = null;
  }
}

function animalVisitMs(value) {
  const time = new Date(value || "").getTime();
  return Number.isFinite(time) ? time : 0;
}

function normalizeAnimalV2Visit(row) {
  if (!row || typeof row !== "object") return null;
  const kind = String(row.animal_kind || row.animalKind || "");
  const visitState = String(row.visit_state || row.visitState || "");
  const habitatZone = String(row.habitat_zone || row.habitatZone || "");
  const traceKind = String(row.trace_kind || row.traceKind || "");
  if (!row.visit_id || !animalVisitors[kind]) return null;
  if (!["approaching", "visiting", "departing", "trace"].includes(visitState)) return null;
  return {
    id: String(row.visit_id),
    kind,
    habitatZone: ["branch", "ground"].includes(habitatZone) ? habitatZone : animalVisitors[kind].position,
    visitState,
    variant: String(row.visit_variant || row.visitVariant || "normal"),
    approachStartedAt: row.approach_started_at || row.approachStartedAt || null,
    arrivesAt: row.arrives_at || row.arrivesAt || null,
    arrivedAt: row.arrived_at || row.arrivedAt || null,
    leavesAt: row.leaves_at || row.leavesAt || null,
    departingAt: row.departing_at || row.departingAt || null,
    departureReason: row.departure_reason || row.departureReason || null,
    traceKind: traceKind || null,
    traceExpiresAt: row.trace_expires_at || row.traceExpiresAt || null,
  };
}

function normalizeAnimalV2Sync(data) {
  const row = normalizeRpcRow(data);
  const rawVisits = Array.isArray(row?.visits) ? row.visits : [];
  const visits = rawVisits
    .map(normalizeAnimalV2Visit)
    .filter(Boolean)
    .filter((visit) => visit.visitState !== "trace" || animalVisitMs(visit.traceExpiresAt) > Date.now());
  return {
    serverNow: row?.server_now || row?.serverNow || null,
    lastChangeAt: row?.last_change_at || row?.lastChangeAt || null,
    visits,
  };
}

function animalV2VisitsByState(...states) {
  return activeAnimalV2Visits.filter((visit) => states.includes(visit.visitState));
}

function currentAnimalV2Visit() {
  const visiting = animalV2VisitsByState("visiting");
  if (!visiting.length) return null;
  const selected = visiting.find((visit) => visit.id === selectedAnimalV2VisitId);
  return selected || visiting[0];
}

function currentAnimalVisitor() {
  const visit = currentAnimalV2Visit();
  return visit ? animalVisitors[visit.kind] || null : null;
}

function isAnimalApproaching() {
  return animalV2VisitsByState("approaching").length > 0;
}

function lastAnimalTrace() {
  const trace = animalV2VisitsByState("trace")[0];
  if (!trace) return null;
  const visitor = animalVisitors[trace.kind] || genericAnimalTrace;
  return {
    ...visitor,
    traceIcon: visitor.traceIcon || "🍃",
    traceStory: visitor.traceStory || genericAnimalTrace.traceStory,
    traceKind: trace.traceKind,
  };
}

function animalApproachMessage() {
  const count = animalV2VisitsByState("approaching").length;
  if (count >= 2) return "서로 다른 풀숲에서 작은 기척이 들려요.";
  return "풀잎과 가지 사이에서 작은 기척이 들려요.";
}

function animalIdleMessage() {
  return "정원을 보고 있으면 숲친구들이 자유롭게 찾아와요.";
}

function animalGrowthMessage() {
  if (state.growth <= 6) return "작은 나무에도 숲친구들이 자유롭게 드나들어요.";
  if (state.growth <= 13) return "나무가 자라며 빠른 숲친구를 조금 더 자주 만날 수 있어요.";
  if (state.growth <= 20) return "가끔 두 숲친구가 함께 머무는 장면을 만날 수 있어요.";
  if (state.growth <= 29) return "풍성한 숲에는 빛나는 작은 방문이 더해져요.";
  return "완성된 숲에는 빠르고 특별한 숲친구가 가끔 찾아와요.";
}

function animalV2TimingCandidates() {
  const targets = [];
  activeAnimalV2Visits.forEach((visit) => {
    if (visit.visitState === "approaching") targets.push(animalVisitMs(visit.arrivesAt));
    if (visit.visitState === "visiting") targets.push(animalVisitMs(visit.leavesAt));
    if (visit.visitState === "departing") targets.push(animalVisitMs(visit.departingAt) + 1600);
    if (visit.visitState === "trace") targets.push(animalVisitMs(visit.traceExpiresAt));
  });
  return targets.filter((time) => time > Date.now());
}

function scheduleAnimalVisitRefresh({ retryAfterMs = 0 } = {}) {
  clearAnimalVisitArrivalTimer();
  if (!currentUser || document.hidden) return;

  const now = Date.now();
  const targets = animalV2TimingCandidates();
  const nextAt = targets.length ? Math.min(...targets) : 0;
  const wait = nextAt ? nextAt - now : 0;

  // 접근·체류·퇴장 시각이 있으면 해당 순간에 정확히 다시 동기화합니다.
  if (wait > 0 && wait <= 6 * 60 * 60 * 1000) {
    animalVisitArrivalTimer = window.setTimeout(() => {
      void syncMyGardenAnimalVisit({ silent: true, rerender: true });
    }, Math.max(150, wait + 150));
  }

  // 방문 목록이 비어 있거나 서버 시각 정보가 빠진 경우에도 화면을 새로고침하지
  // 않아도 자연 방문 예약을 다시 확인할 수 있도록 저빈도 안전 점검을 둡니다.
  let safetyWait = Number(retryAfterMs) > 0 ? Number(retryAfterMs) : 0;
  if (!safetyWait && !activeAnimalV2Visits.length) {
    safetyWait = 45 * 1000;
  } else if (!safetyWait && !targets.length) {
    safetyWait = 60 * 1000;
  } else if (!safetyWait && wait > 2 * 60 * 1000) {
    safetyWait = 90 * 1000;
  }

  if (safetyWait > 0) {
    animalVisitSafetyTimer = window.setTimeout(() => {
      void syncMyGardenAnimalVisit({ silent: true, rerender: true });
    }, safetyWait);
  }
}

function reconcileAnimalV2Selection() {
  const visiting = animalV2VisitsByState("visiting");
  if (!visiting.some((visit) => visit.id === selectedAnimalV2VisitId)) {
    selectedAnimalV2VisitId = visiting[0]?.id || "";
  }
  if (animalEncounterVisitId && !visiting.some((visit) => visit.id === animalEncounterVisitId)) {
    closeAnimalEncounterCard();
  }
}

async function syncMyGardenAnimalVisit({ silent = false, rerender = false } = {}) {
  if (isFirstDayQaMode()) {
    activeAnimalVisit = null;
    activeAnimalV2Visits = [];
    selectedAnimalV2VisitId = "";
    return activeAnimalV2Visits;
  }
  if (!currentUser || animalVisitSyncBusy || document.hidden) return activeAnimalV2Visits;

  animalVisitSyncBusy = true;
  try {
    const { data, error } = await supabase.rpc("sync_my_garden_dev_animal_visits_v2");
    if (error) throw error;

    const synced = normalizeAnimalV2Sync(data);
    activeAnimalV2Visits = synced.visits;
    window.dispatchEvent(new CustomEvent("todayforest:animal-visits-updated", {
      detail: { visits: activeAnimalV2Visits.map((visit) => ({ ...visit })) },
    }));
    reconcileAnimalV2Selection();
    scheduleAnimalVisitRefresh();
    if (rerender) renderAll();
    return activeAnimalV2Visits;
  } catch (error) {
    console.warn("TodayForest DEV animal v2 sync skipped:", error);
    if (!silent) showToast("숲친구 방문 소식을 불러오지 못했어요. 잠시 뒤 다시 확인해 주세요.");
    scheduleAnimalVisitRefresh({ retryAfterMs: 20 * 1000 });
    return activeAnimalV2Visits;
  } finally {
    animalVisitSyncBusy = false;
  }
}

function animalV2MoodLine(kind) {
  const lines = {
    bird: "가지를 살짝 고르며 당신을 바라보고 있어요.",
    owl: "고개를 살짝 기울여 정원의 소리를 듣고 있어요.",
    rabbit: "풀잎 사이에서 귀를 쫑긋 세우고 있어요.",
    fox: "꼬리를 감은 채 주변의 기척을 살피고 있어요.",
    squirrel: "나무 곁에서 작은 발을 멈췄어요.",
    raccoon: "낮은 가지에서 조용히 주변을 둘러보고 있어요.",
    hedgehog: "낙엽 사이에서 조용히 숨을 고르고 있어요.",
    mole: "흙냄새를 맡으며 작은 코를 내밀고 있어요.",
  };
  return lines[kind] || "숲길을 걷다 잠시 쉬어가고 있어요.";
}

function animalV2DeliveryLine(animal) {
  const mood = animal?.deliveryHours <= 2
    ? "빠르게 전해줘요"
    : animal?.deliveryHours <= 6
      ? "가벼운 발걸음으로 전해줘요"
      : animal?.deliveryHours <= 12
        ? "숲길을 따라 전해줘요"
        : "천천히 정성껏 전해줘요";
  return `${mood} · 약 ${animal?.deliveryHours || 0}시간`;
}


function animalEncounterUsesMobileSheet() {
  return Boolean(window.matchMedia?.("(max-width: 560px)")?.matches);
}

function clearAnimalEncounterPosition() {
  const card = els.animalEncounterCard;
  if (!card) return;
  ["left", "top", "right", "bottom", "--animal-encounter-tail-x"].forEach((property) => {
    card.style.removeProperty(property);
  });
  delete card.dataset.placement;
  delete card.dataset.positionMode;
}

function setAnimalEncounterPreviewState(isPreview) {
  if (els.animalEncounterPreviewNote) els.animalEncounterPreviewNote.hidden = !isPreview;
  if (!els.animalEncounterSend) return;
  if (isPreview) {
    els.animalEncounterSend.setAttribute("aria-describedby", "animalEncounterPreviewNote");
  } else {
    els.animalEncounterSend.removeAttribute("aria-describedby");
  }
}

function animalEncounterAnchorTarget(visitId = animalEncounterAnchorVisitId) {
  if (!visitId || !els.animalV2Layer) return null;
  const escaped = CSS.escape(String(visitId));
  return els.animalV2Layer.querySelector(`[data-animal-v2-visit="${escaped}"]`);
}

function syncAnimalEncounterCardHost() {
  const card = els.animalEncounterCard;
  const stage = els.gardenStage;
  if (!card || !stage) return;
  const mobile = animalEncounterUsesMobileSheet();
  card.classList.toggle("is-mobile-sheet", mobile);
  if (mobile) {
    if (card.previousElementSibling !== stage || card.parentElement !== stage.parentElement) {
      stage.insertAdjacentElement("afterend", card);
    }
  } else if (card.parentElement !== stage) {
    stage.append(card);
  }
}

function positionAnimalEncounterCard(anchor = animalEncounterAnchorTarget()) {
  const card = els.animalEncounterCard;
  const stage = els.gardenStage;
  if (!card || !stage || card.hidden) return false;

  syncAnimalEncounterCardHost();
  clearAnimalEncounterPosition();

  if (animalEncounterUsesMobileSheet()) {
    card.dataset.positionMode = "bottom-sheet";
    window.requestAnimationFrame(() => {
      if (!card.hidden && card.classList.contains("is-mobile-sheet")) {
        card.scrollIntoView({ block: "nearest", behavior: "smooth" });
      }
    });
    return true;
  }

  if (!anchor || !anchor.isConnected) {
    card.dataset.positionMode = "safe";
    return false;
  }

  card.dataset.positionMode = "anchored";
  card.style.left = "0px";
  card.style.top = "0px";
  const stageRect = stage.getBoundingClientRect();
  const anchorRect = anchor.getBoundingClientRect();
  const cardRect = card.getBoundingClientRect();
  const cardWidth = cardRect.width || card.offsetWidth || 224;
  const cardHeight = cardRect.height || card.offsetHeight || 132;
  const stageWidth = stageRect.width;
  const stageHeight = stageRect.height;
  const targetCenterX = anchorRect.left - stageRect.left + (anchorRect.width / 2);
  const targetTop = anchorRect.top - stageRect.top;
  const targetBottom = anchorRect.bottom - stageRect.top;
  const sidePadding = 14;
  const topSafe = 108;
  const bottomSafe = Math.max(topSafe + cardHeight, stageHeight - 54);
  const gap = 12;

  let placement = "above";
  let top = targetTop - cardHeight - gap;
  if (top < topSafe) {
    placement = "below";
    top = targetBottom + gap;
  }
  if (top + cardHeight > bottomSafe) {
    placement = "above";
    top = Math.max(topSafe, Math.min(targetTop - cardHeight - gap, bottomSafe - cardHeight));
  }

  const prefersRightEdge = targetCenterX >= stageWidth / 2;
  let left = prefersRightEdge ? stageWidth - cardWidth - sidePadding : sidePadding;
  left = Math.max(sidePadding, Math.min(left, stageWidth - cardWidth - sidePadding));
  const tailX = Math.max(25, Math.min(targetCenterX - left, cardWidth - 25));

  card.dataset.placement = placement;
  card.style.left = `${Math.round(left)}px`;
  card.style.top = `${Math.round(top)}px`;
  card.style.setProperty("--animal-encounter-tail-x", `${Math.round(tailX)}px`);
  return true;
}

function repositionOpenAnimalEncounterCard() {
  if (!els.animalEncounterCard || els.animalEncounterCard.hidden) return;
  window.requestAnimationFrame(() => {
    positionAnimalEncounterCard(animalEncounterAnchorTarget());
  });
}

function openPositionedAnimalEncounter(visitId = "", { preview = false, nudge = true } = {}) {
  animalEncounterAnchorVisitId = String(visitId || "");
  setAnimalEncounterPreviewState(preview);
  if (!els.animalEncounterCard) return;
  els.animalEncounterCard.hidden = false;
  window.requestAnimationFrame(() => {
    const target = animalEncounterAnchorTarget();
    positionAnimalEncounterCard(target);
    if (nudge && target) nudgeAnimalInteractionTarget(animalEncounterAnchorVisitId);
  });
}

function closeAnimalEncounterCard({ notifySpecialFriend = true } = {}) {
  const specialFriend = activeSpecialForestFriendEncounter();
  window.dispatchEvent(new CustomEvent("todayforest:animal-encounter-close"));
  animalEncounterVisitId = "";
  animalEncounterAnchorVisitId = "";
  activeSpecialForestFriendEncounterKey = "";
  setAnimalEncounterPreviewState(false);
  if (els.animalEncounterCard) {
    els.animalEncounterCard.hidden = true;
    clearAnimalEncounterPosition();
    delete els.animalEncounterCard.dataset.animalKind;
    delete els.animalEncounterCard.dataset.specialFriend;
  }
  if (specialFriend && notifySpecialFriend) {
    window.dispatchEvent(new CustomEvent("todayforest:special-friend-encounter-close", {
      detail: { key: specialFriend.key },
    }));
  }
}

function openSpecialForestFriendEncounter(key) {
  const carrier = specialForestFriendPreviewCatalog[key];
  if (!carrier || !els.animalEncounterCard) return;

  closeAnimalEncounterCard({ notifySpecialFriend: false });
  activeSpecialForestFriendEncounterKey = carrier.key;

  if (els.animalEncounterIcon) {
    els.animalEncounterIcon.classList.remove("has-animal-art");
    els.animalEncounterIcon.textContent = carrier.icon;
  }
  if (els.animalEncounterKicker) els.animalEncounterKicker.textContent = "숲에서 만난 특별한 친구";
  if (els.animalEncounterTitle) els.animalEncounterTitle.textContent = `${carrier.name}이 당신을 바라봐요.`;
  if (els.animalEncounterText) els.animalEncounterText.textContent = carrier.encounterText;
  if (els.animalEncounterTime) els.animalEncounterTime.textContent = "이 숲에 머무는 동안 바로 편지를 맡길 수 있어요.";
  if (els.animalEncounterSend) {
    els.animalEncounterSend.textContent = `${carrier.name}에게 편지 맡기기`;
    els.animalEncounterSend.disabled = false;
  }

  els.animalEncounterCard.dataset.specialFriend = carrier.key;
  animalEncounterAnchorVisitId = "";
  setAnimalEncounterPreviewState(false);
  els.animalEncounterCard.hidden = false;
  window.requestAnimationFrame(() => positionAnimalEncounterCard(null));
}

function openAnimalInteractionPreview(kind) {
  const animal = animalVisitors[kind];
  if (!animal || !els.animalEncounterCard) return;

  markAnimalInteractionDiscovered();
  closeAnimalEncounterCard({ notifySpecialFriend: false });
  setAnimalEncounterVisual(animal);
  if (els.animalEncounterKicker) els.animalEncounterKicker.textContent = "숲에서 만난 친구";
  if (els.animalEncounterTitle) els.animalEncounterTitle.textContent = `${animal.name}가 당신을 바라보고 있어요.`;
  if (els.animalEncounterText) els.animalEncounterText.textContent = animalV2MoodLine(animal.kind);
  if (els.animalEncounterTime) els.animalEncounterTime.textContent = animalV2DeliveryLine(animal);
  if (els.animalEncounterSend) {
    els.animalEncounterSend.textContent = "편지 맡기기";
    els.animalEncounterSend.disabled = true;
  }
  const previewVisitId = `interaction-preview-${animal.kind}`;
  els.animalEncounterCard.dataset.animalKind = animal.kind;
  openPositionedAnimalEncounter(previewVisitId, { preview: true, nudge: true });
  renderGardenStatus();
}

function openEncounterLetterComposer() {
  const specialFriend = activeSpecialForestFriendEncounter();
  if (specialFriend) {
    closeAnimalEncounterCard({ notifySpecialFriend: false });
    openSpecialForestFriendPreviewComposer(specialFriend.key);
    return;
  }
  openAnimalLetterComposer();
}

function openAnimalEncounterForVisit(visitId) {
  const visit = animalV2VisitsByState("visiting").find((item) => item.id === visitId);
  const animal = visit ? animalVisitors[visit.kind] : null;
  if (!visit || !animal) {
    showToast("그 숲친구는 이미 숲길을 따라 떠났어요.");
    closeAnimalEncounterCard();
    return;
  }

  const discoveredNow = markAnimalInteractionDiscovered();
  selectedAnimalV2VisitId = visit.id;
  animalEncounterVisitId = visit.id;
  setAnimalEncounterVisual(animal);
  if (els.animalEncounterKicker) els.animalEncounterKicker.textContent = "숲에서 만난 친구";
  if (els.animalEncounterTitle) els.animalEncounterTitle.textContent = `${animal.name}가 당신을 바라보고 있어요.`;
  if (els.animalEncounterText) els.animalEncounterText.textContent = animalV2MoodLine(animal.kind);
  if (els.animalEncounterTime) els.animalEncounterTime.textContent = animalV2DeliveryLine(animal);
  if (els.animalEncounterSend) {
    els.animalEncounterSend.textContent = "편지 맡기기";
    els.animalEncounterSend.disabled = false;
  }
  if (els.animalEncounterCard) {
    els.animalEncounterCard.dataset.animalKind = animal.kind;
    openPositionedAnimalEncounter(visit.id, { preview: false, nudge: true });
    window.dispatchEvent(new CustomEvent("todayforest:animal-encounter-open", {
      detail: { kind: animal.kind, visitId: visit.id },
    }));
  }
  if (discoveredNow) renderGardenStatus();
}

function openAnimalLetterComposer() {
  const visit = currentAnimalV2Visit();
  const animal = currentAnimalVisitor();
  if (!visit || !animal) {
    if (isAnimalApproaching()) showToast("풀잎 사이의 기척이 조금 더 가까워지고 있어요.");
    else showToast("지금은 정원을 조용히 둘러보고 있어요.");
    return;
  }
  if (!(state.friends || []).length) {
    showToast("친구와 연결되면 숲친구에게 편지를 맡길 수 있어요.");
    return;
  }
  closeAnimalEncounterCard();
  renderLetterComposer();
  openSheet(els.letterComposerSheet);
}

function leaveAnimalWithLetter(animal, visitId) {
  if (!animal || !visitId) return Promise.resolve();
  const animalButton = els.animalV2Layer?.querySelector(`[data-animal-v2-visit="${CSS.escape(String(visitId))}"]`);
  if (animalButton) {
    animalButton.classList.add("is-departing", "is-letter-departing");
    animalButton.setAttribute("aria-label", `${animal.name}가 편지를 품고 출발하는 중`);
  }
  return new Promise((resolve) => {
    window.clearTimeout(animalDepartureTimer);
    animalDepartureTimer = window.setTimeout(
      resolve,
      ANIMAL_LETTER_DEPARTURE_MS + ANIMAL_LETTER_DEPARTURE_SYNC_GRACE_MS
    );
  });
}

function v2TraceMeta(visit) {
  const visitor = animalVisitors[visit.kind] || genericAnimalTrace;
  const icons = {
    feather: "",
    moon_feather: "🌙",
    footprints: "〰️",
    tiny_pawprints: "🐾",
    acorn_shell: "🌰",
    berry_peel: "🫐",
    ruffled_leaves: "🍂",
    soft_soil: "🟤",
  };
  const assets = {
    feather: "assets/garden/visitor-trace-feather.svg",
  };
  return {
    icon: icons[visit.traceKind] ?? visitor.traceIcon ?? "🍃",
    asset: assets[visit.traceKind] || "",
    story: visitor.traceStory || genericAnimalTrace.traceStory,
    sceneClass: visitor.sceneClass || "generic",
  };
}

function animalVisitorArtSources(animal) {
  if (!animal) return { idle: "", look: "" };
  const treeStage = Number.parseInt(els.gardenStage?.dataset.treeStage || "6", 10);
  const usesGroundPose = animal.kind === "squirrel"
    && Number.isFinite(treeStage)
    && treeStage <= 2
    && animal.groundAsset;
  return {
    idle: usesGroundPose ? animal.groundAsset : animal.asset,
    look: usesGroundPose ? (animal.groundLookAsset || animal.groundAsset) : (animal.lookAsset || animal.asset),
  };
}

function animalVisitorMedia(animal) {
  if (!animal) return "";
  const art = animalVisitorArtSources(animal);
  if (art.idle) {
    const lookAttr = art.look && art.look !== art.idle ? ` data-look-src="${escapeAttr(art.look)}"` : "";
    return `<img class="animal-v2-art" src="${escapeAttr(art.idle)}" data-idle-src="${escapeAttr(art.idle)}"${lookAttr} alt="" aria-hidden="true" draggable="false" />`;
  }
  return `<span class="animal-v2-emoji" aria-hidden="true">${animal.icon}</span>`;
}

function animalVisitorRandomMs(minValue, maxValue) {
  const min = Math.max(0, Number(minValue) || 0);
  const max = Math.max(min, Number(maxValue) || min);
  return Math.round(min + (Math.random() * (max - min)));
}

function preloadAnimalVisitorArt(src) {
  if (!src || preloadedAnimalVisitorArt.has(src)) return;
  preloadedAnimalVisitorArt.add(src);
  const image = new Image();
  image.decoding = "async";
  image.src = src;
}

function scheduleAnimalVisitorLife() {
  window.clearTimeout(animalVisitorLifeTimer);
  animalVisitorLifeTimer = null;
  const art = els.animalV2Layer?.querySelector(".animal-v2-art[data-look-src]");
  if (!art || window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) return;

  const visitorButton = art.closest(".animal-v2-visitor");
  if (visitorButton?.classList.contains("is-departing")) return;
  const visitorKind = String(visitorButton?.dataset.animalV2Kind || "");
  const motion = animalVisitors[visitorKind]?.motion || DEFAULT_ANIMAL_VISITOR_MOTION;
  const idleSrc = art.dataset.idleSrc || art.getAttribute("src") || "";
  const lookSrc = art.dataset.lookSrc || "";
  if (!idleSrc || !lookSrc) return;

  // 첫 반응에서 그림이 번쩍 바뀌지 않도록 대기 중 반응 자세를 미리 불러옵니다.
  preloadAnimalVisitorArt(lookSrc);

  const wait = animalVisitorRandomMs(motion.waitMin, motion.waitMax);
  animalVisitorLifeTimer = window.setTimeout(() => {
    if (!art.isConnected || visitorButton?.classList.contains("is-departing")) return;
    art.src = lookSrc;
    visitorButton?.classList.add("is-looking");
    const lookDuration = animalVisitorRandomMs(motion.lookMin, motion.lookMax);
    animalVisitorLifeTimer = window.setTimeout(() => {
      if (!art.isConnected) return;
      art.src = idleSrc;
      visitorButton?.classList.remove("is-looking");
      scheduleAnimalVisitorLife();
    }, lookDuration);
  }, wait);
}

function setAnimalEncounterVisual(animal) {
  if (!els.animalEncounterIcon || !animal) return;
  const art = animalVisitorArtSources(animal).idle;
  els.animalEncounterIcon.classList.toggle("has-animal-art", Boolean(art));
  if (art) {
    els.animalEncounterIcon.innerHTML = `<img src="${escapeAttr(art)}" alt="" aria-hidden="true" draggable="false" />`;
  } else {
    els.animalEncounterIcon.textContent = animal.icon || "🌿";
  }
}

function renderAnimalV2Scene() {
  if (!els.animalV2Layer || !els.animalV2TraceLayer) return;

  let allApproaching = animalV2VisitsByState("approaching");
  let allActive = animalV2VisitsByState("visiting", "departing");
  let traces = animalV2VisitsByState("trace");
  const interactionPreviewVisit = animalInteractionPreviewVisit();
  const previewKind = animalPreviewKindFromUrl();
  if (interactionPreviewVisit) {
    allApproaching = [];
    allActive = [interactionPreviewVisit];
    traces = [];
  } else if (previewKind) {
    allApproaching = [];
    allActive = [{
      id: `preview-${previewKind}`,
      kind: previewKind,
      visitState: "visiting",
      arrivedAt: new Date(Date.now() - 60000).toISOString(),
      departureReason: "",
      variant: "",
    }];
    traces = [];
  }
  // 한 번에 한 마리만 보여주고, 겹친 다음 방문은 숲길의 기척으로만 남깁니다.
  const active = allActive.slice(0, 1);
  const approaching = active.length ? [] : allApproaching.slice(0, 1);
  const waitingCount = Math.max(0, allActive.length + allApproaching.length - active.length - approaching.length);

  els.animalV2Layer.innerHTML = [
    ...approaching.map((visit) => `
      <span class="animal-v2-approach approach-${escapeAttr(visit.kind)}" aria-label="${escapeAttr(`${animalVisitors[visit.kind]?.name || "숲친구"}가 다가오는 기척`)}"></span>
    `),
    ...active.map((visit) => {
      const animal = animalVisitors[visit.kind];
      if (!animal) return "";
      const isDeparting = visit.visitState === "departing";
      const isArriving = visit.visitState === "visiting"
        && animalVisitMs(visit.arrivedAt) > 0
        && Date.now() - animalVisitMs(visit.arrivedAt) < 4500;
      const classes = [
        "animal-v2-visitor",
        `animal-v2-${animal.sceneClass}`,
        isDeparting ? "is-departing" : "",
        visit.departureReason === "letter" ? "is-letter-departing" : "",
        isArriving ? "is-arriving" : "",
        animal.asset ? "has-animal-art" : "",
      ].filter(Boolean).join(" ");
      const aria = isDeparting
        ? `${animal.name}가 숲길을 따라 떠나는 중`
        : `${animal.name}에게 편지 맡기기`;
      return `
        <button class="${classes}" type="button" data-animal-v2-visit="${escapeAttr(visit.id)}" data-animal-v2-kind="${escapeAttr(animal.kind)}" aria-label="${escapeAttr(aria)}" ${isDeparting ? "disabled" : ""}>
          ${animalVisitorMedia(animal)}
          ${(!isDeparting || visit.departureReason === "letter") ? '<span class="animal-v2-envelope" aria-hidden="true">✉</span>' : ""}
          ${visit.variant === "glimmer" ? '<span class="animal-v2-glimmer" aria-hidden="true">✦</span>' : ""}
        </button>
      `;
    }),
  ].join("");

  els.animalV2TraceLayer.innerHTML = traces.map((visit) => {
    const trace = v2TraceMeta(visit);
    return `
      <button class="animal-v2-trace trace-${escapeAttr(trace.sceneClass)} ${trace.asset ? "has-trace-art" : ""}" type="button" data-animal-v2-trace="${escapeAttr(visit.id)}" aria-label="${escapeAttr(`${animalVisitors[visit.kind]?.name || "숲친구"}가 남긴 흔적 보기`)}">
        ${trace.asset
          ? `<img class="animal-v2-trace-art" src="${escapeAttr(trace.asset)}" alt="" aria-hidden="true" />`
          : `<span aria-hidden="true">${trace.icon}</span>`}
      </button>
    `;
  }).join("");

  els.animalV2Layer.hidden = !(approaching.length || active.length);
  els.animalV2TraceLayer.hidden = !traces.length;
  scheduleAnimalVisitorLife();
  scheduleAnimalInteractionDiscoveryNudge(active);
  if (els.gardenWorld) {
    els.gardenWorld.classList.toggle("is-animal-v2-approaching", approaching.length > 0);
    els.gardenWorld.classList.toggle("is-animal-v2-waiting", waitingCount > 0);
  }
  repositionOpenAnimalEncounterCard();
}

function handleAnimalV2LayerClick(event) {
  const button = event.target.closest("[data-animal-v2-visit]");
  if (!button || !els.animalV2Layer?.contains(button) || button.disabled) return;
  const visitId = String(button.dataset.animalV2Visit || "");
  if (visitId.startsWith("interaction-preview-")) {
    openAnimalInteractionPreview(String(button.dataset.animalV2Kind || animalInteractionPreviewKindFromUrl()));
    return;
  }
  if (visitId.startsWith("preview-")) {
    showToast("일반 방문자 일러스트와 배치를 확인하는 검수용 화면이에요.");
    return;
  }
  openAnimalEncounterForVisit(visitId);
}

function handleAnimalV2TraceClick(event) {
  const button = event.target.closest("[data-animal-v2-trace]");
  if (!button || !els.animalV2TraceLayer?.contains(button)) return;
  const visit = animalV2VisitsByState("trace").find((item) => item.id === button.dataset.animalV2Trace);
  if (!visit) return;
  showToast(v2TraceMeta(visit).story);
}

function animalDeliveryStorageKey() {
  return `${ANIMAL_DELIVERY_STORAGE_PREFIX}:${currentUser?.id || "guest"}`;
}

function readAnimalDeliveryMeta() {
  try {
    const raw = window.localStorage.getItem(animalDeliveryStorageKey());
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch (error) {
    console.warn("TodayForest animal delivery metadata read skipped:", error);
    return {};
  }
}

function saveAnimalDeliveryMeta(next) {
  try {
    window.localStorage.setItem(animalDeliveryStorageKey(), JSON.stringify(next));
  } catch (error) {
    console.warn("TodayForest animal delivery metadata save skipped:", error);
  }
}

function animalDeliveryQueueStorageKey() {
  return `${ANIMAL_DELIVERY_QUEUE_STORAGE_PREFIX}:${currentUser?.id || "guest"}`;
}

function readAnimalDeliveryQueue() {
  try {
    const raw = window.localStorage.getItem(animalDeliveryQueueStorageKey());
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    console.warn("TodayForest animal delivery queue read skipped:", error);
    return [];
  }
}

function saveAnimalDeliveryQueue(nextQueue) {
  try {
    window.localStorage.setItem(animalDeliveryQueueStorageKey(), JSON.stringify(nextQueue));
  } catch (error) {
    console.warn("TodayForest animal delivery queue save skipped:", error);
  }
}

function animalDeliveryArrivalStorageKey() {
  return `${ANIMAL_DELIVERY_ARRIVAL_STORAGE_PREFIX}:${currentUser?.id || "guest"}`;
}

function readAnimalDeliveryArrivals() {
  try {
    const raw = window.localStorage.getItem(animalDeliveryArrivalStorageKey());
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    const now = Date.now();
    const valid = Array.isArray(parsed)
      ? parsed.filter((item) => {
        const arrivedAt = new Date(item?.arrivedAt || item?.availableAt || 0).getTime();
        return item?.localId && animalVisitors[item?.kind] && Number.isFinite(arrivedAt) && now - arrivedAt < 48 * 60 * 60 * 1000;
      })
      : [];
    if (Array.isArray(parsed) && valid.length !== parsed.length) {
      window.localStorage.setItem(animalDeliveryArrivalStorageKey(), JSON.stringify(valid));
    }
    return valid;
  } catch (error) {
    console.warn("TodayForest delivery arrival read skipped:", error);
    return [];
  }
}

function saveAnimalDeliveryArrivals(nextArrivals) {
  try {
    window.localStorage.setItem(animalDeliveryArrivalStorageKey(), JSON.stringify(nextArrivals.slice(0, 20)));
  } catch (error) {
    console.warn("TodayForest delivery arrival save skipped:", error);
  }
}

function rememberAnimalDeliveryArrival(item) {
  if (!item?.localId || !animalVisitors[item?.kind]) return;
  const arrivals = readAnimalDeliveryArrivals();
  const alreadyAdded = arrivals.some((arrival) => arrival.localId === item.localId || (item.remoteId && arrival.remoteId === item.remoteId));
  if (alreadyAdded) return;
  arrivals.unshift({ ...item, arrivedAt: new Date().toISOString() });
  saveAnimalDeliveryArrivals(arrivals);
}

function clearAnimalDeliveryArrivals() {
  try {
    window.localStorage.removeItem(animalDeliveryArrivalStorageKey());
  } catch (error) {
    console.warn("TodayForest delivery arrival clear skipped:", error);
  }
}

function animalDeliveryArrivalNotices() {
  return readAnimalDeliveryArrivals().map((item) => ({
    id: `animal-arrival:${item.localId}`,
    to: item.to || "친구",
    title: item.title || "마음을 전해요",
    deliveryKind: item.kind,
    sentAt: item.sentAt,
    availableAt: item.availableAt,
    actualDeliveryHours: Number(item.deliveryHours || 0) || null,
    hasAnimalTracking: true,
    isDevTest: Boolean(item.isDevTest),
    isAnimalArrivalNotice: true,
    animalDeliveryMeta: {
      kind: item.kind,
      sentAt: item.sentAt,
      availableAt: item.availableAt,
      deliveryHours: item.deliveryHours,
      rememberedAt: item.rememberedAt,
    },
  }));
}

function rememberAnimalDelivery(letterId, animal, sentAt, availableAt, snapshot = {}) {
  if (!animal) return;

  // 기존 보조 메타는 실제 DB 편지 id가 즉시 내려오는 경우를 위해 그대로 남깁니다.
  if (letterId) {
    const deliveries = readAnimalDeliveryMeta();
    deliveries[String(letterId)] = {
      kind: animal.kind,
      sentAt,
      availableAt,
      deliveryHours: animal.deliveryHours,
      rememberedAt: new Date().toISOString(),
    };
    const kept = Object.entries(deliveries)
      .sort(([, a], [, b]) => new Date(b?.rememberedAt || 0) - new Date(a?.rememberedAt || 0))
      .slice(0, 80);
    saveAnimalDeliveryMeta(Object.fromEntries(kept));
  }

  // RPC 재조회가 빨라 기존 보낸 편지 목록을 덮어써도, 배송 중 카드는 사라지지 않도록
  // 현재 브라우저에 별도의 '배송 중 임시 목록'을 보관합니다.
  const now = new Date().toISOString();
  const queue = readAnimalDeliveryQueue()
    .filter((item) => {
      const createdAt = new Date(item?.rememberedAt || item?.sentAt || 0).getTime();
      return Number.isFinite(createdAt) && Date.now() - createdAt < 48 * 60 * 60 * 1000;
    });

  const localId = `${letterId || "local"}:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`;
  queue.unshift({
    localId,
    remoteId: letterId || "",
    kind: animal.kind,
    sentAt,
    availableAt,
    deliveryHours: animal.deliveryHours,
    rememberedAt: now,
    to: snapshot.to || "친구",
    title: snapshot.title || "마음을 전해요",
    isDevTest: Boolean(snapshot.isDevTest),
  });
  saveAnimalDeliveryQueue(queue.slice(0, 40));
}

function queuedAnimalDeliveryLetters() {
  const now = Date.now();
  const validQueue = readAnimalDeliveryQueue().filter((item) => {
    if (!item?.localId || !animalVisitors[item.kind]) return false;
    const createdAt = new Date(item.rememberedAt || item.sentAt || 0).getTime();
    return Number.isFinite(createdAt) && now - createdAt < 48 * 60 * 60 * 1000;
  });

  // 도착한 편지는 보낸 편지함으로 쌓지 않습니다.
  // 다음에 편지 화면을 열었을 때만 '도착 완료' 장면으로 짧게 보여준 뒤 사라집니다.
  const inTransit = validQueue.filter((item) => {
    const isInTransit = new Date(item.availableAt || 0).getTime() > now;
    if (!isInTransit) rememberAnimalDeliveryArrival(item);
    return isInTransit;
  });
  if (inTransit.length !== validQueue.length) saveAnimalDeliveryQueue(inTransit);

  return inTransit.map((item) => ({
    id: `animal-local:${item.localId}`,
    remoteId: item.remoteId || "",
    to: item.to || "친구",
    title: item.title || "마음을 전해요",
    deliveryKind: item.kind,
    sentAt: item.sentAt,
    availableAt: item.availableAt,
    actualDeliveryHours: Number(item.deliveryHours || 0) || null,
    hasAnimalTracking: true,
    readAt: null,
    isDevTest: Boolean(item.isDevTest),
    isLocalAnimalDelivery: true,
    animalDeliveryMeta: {
      kind: item.kind,
      sentAt: item.sentAt,
      availableAt: item.availableAt,
      deliveryHours: item.deliveryHours,
      rememberedAt: item.rememberedAt,
    },
  }));
}

function isSameAnimalDeliveryLetter(letter, queuedLetter) {
  const sameRecipient = String(letter?.to || "") === String(queuedLetter?.to || "");
  const sameTitle = String(letter?.title || "") === String(queuedLetter?.title || "");
  const left = new Date(letter?.sentAt || 0).getTime();
  const right = new Date(queuedLetter?.sentAt || 0).getTime();
  const closeInTime = Number.isFinite(left) && Number.isFinite(right) && Math.abs(left - right) < 2 * 60 * 1000;
  return sameRecipient && sameTitle && closeInTime;
}

function animalDeliveryMetaFor(letter) {
  const localMeta = letter?.animalDeliveryMeta;
  if (localMeta && animalVisitors[localMeta.kind]) return localMeta;
  if (!letter?.id) return null;
  const meta = readAnimalDeliveryMeta()[String(letter.id)];
  if (!meta || !animalVisitors[meta.kind]) return null;
  return meta;
}

function applyAnimalDeliveryMeta(letter) {
  const meta = animalDeliveryMetaFor(letter);
  if (!meta) return letter;
  return {
    ...letter,
    deliveryKind: meta.kind,
    sentAt: meta.sentAt || letter.sentAt,
    availableAt: meta.availableAt || letter.availableAt,
    actualDeliveryHours: Number(meta.deliveryHours || 0) || null,
    hasAnimalTracking: true,
  };
}

function formatDeliveryCountdown(milliseconds) {
  const totalSeconds = Math.max(0, Math.ceil(milliseconds / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) return `${hours}시간 ${minutes}분`;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function animalDeliveryStory(animal) {
  const copy = {
    bird: "작은 새가 구름 사이를 가볍게 날고 있어요.",
    owl: "부엉이가 조용한 하늘길을 따라 날고 있어요.",
    squirrel: "다람쥐가 나무 사이 숲길을 달리고 있어요.",
    raccoon: "너구리가 낮은 가지와 숲길을 번갈아 지나고 있어요.",
    rabbit: "토끼가 풀숲 사이를 조심히 뛰고 있어요.",
    fox: "아기 여우가 풀밭의 바람을 따라 달리고 있어요.",
    hedgehog: "고슴도치가 천천히 숲길을 걷고 있어요.",
    mole: "두더지가 땅속의 포근한 길을 따라가고 있어요.",
  };
  return copy[animal?.kind] || "숲친구가 편지를 품고 길을 가고 있어요.";
}

function animalDeliveryTracking(letter) {
  const meta = animalDeliveryMetaFor(letter);
  const carrier = meta ? animalVisitors[meta.kind] : carrierForKind(letter.deliveryKind);
  const sentAtMs = new Date(meta?.sentAt || letter.sentAt || Date.now()).getTime();
  const availableAtMs = new Date(meta?.availableAt || letter.availableAt || Date.now()).getTime();
  const now = Date.now();
  const totalMs = Math.max(1, availableAtMs - sentAtMs);
  const remainingMs = Math.max(0, availableAtMs - now);
  const progress = Math.max(4, Math.min(100, ((now - sentAtMs) / totalMs) * 100));
  return {
    meta,
    carrier,
    isInTransit: availableAtMs > now,
    remainingMs,
    progress,
  };
}

function getUnreadLetters() {
  return state.letters.filter((letter) => !letter.read);
}

function receivedPreviewCountFromUrl() {
  const raw = new URL(window.location.href).searchParams.get("receivedPreview");
  const count = Number.parseInt(raw || "0", 10);
  return Number.isFinite(count) ? Math.max(0, Math.min(6, count)) : 0;
}

function receivedPreviewStorageKey() {
  return `${RECEIVED_LETTER_PREVIEW_STORAGE_PREFIX}:${currentUser?.id || "guest"}:${seoulDateKey()}`;
}

function readReceivedPreviewDismissedIds() {
  try {
    const raw = window.localStorage.getItem(receivedPreviewStorageKey());
    const value = JSON.parse(raw || "[]");
    return Array.isArray(value) ? value.map(String) : [];
  } catch (error) {
    console.warn("TodayForest received preview read skipped:", error);
    return [];
  }
}

function dismissReceivedPreview(letterId) {
  try {
    const dismissed = new Set(readReceivedPreviewDismissedIds());
    dismissed.add(String(letterId));
    window.localStorage.setItem(receivedPreviewStorageKey(), JSON.stringify([...dismissed]));
  } catch (error) {
    console.warn("TodayForest received preview dismiss skipped:", error);
  }
}

function receivedPreviewLetters() {
  const count = receivedPreviewCountFromUrl();
  if (!count) return [];

  const dismissed = new Set(readReceivedPreviewDismissedIds());
  const templates = [
    { from: "테스트 새싹", title: "오늘도 수고했어", body: "오늘도 네 나무에 마음을 남겼다는 이야기를 들었어. 천천히 쉬어가도 괜찮아.", delivery: "다람쥐가 전해줬어요", hoursAgo: 72 },
    { from: "화이팅!", title: "작은 응원을 두고 갈게", body: "오늘이 조금 무거웠다면, 이 편지가 잠깐 쉬어갈 자리가 되었으면 좋겠어.", delivery: "작은 새가 전해줬어요", hoursAgo: 48 },
    { from: "숲친구", title: "비가 그치면", body: "비가 오는 날에도 네 나무는 잘 자라고 있을 거야. 오늘도 잘 버텼어.", delivery: "고슴도치가 전해줬어요", hoursAgo: 24 },
    { from: "민들레", title: "네가 생각났어", body: "바람이 불어서 네 정원에도 작은 인사를 남기고 싶었어.", delivery: "토끼가 전해줬어요", hoursAgo: 12 },
    { from: "봄날", title: "조용한 안부", body: "크게 말하지 않아도 마음은 전해진다고 믿어. 오늘도 좋은 밤 보내.", delivery: "작은 새가 전해줬어요", hoursAgo: 6 },
    { from: "초록빛", title: "나무가 자라는 날", body: "네가 남긴 마음이 모여서 숲이 더 따뜻해지는 것 같아.", delivery: "다람쥐가 전해줬어요", hoursAgo: 2 },
  ];

  return templates.slice(0, count).map((template, index) => {
    const id = `preview-received-${index + 1}`;
    return {
      id,
      ...template,
      date: new Date(Date.now() - template.hoursAgo * 60 * 60 * 1000).toISOString(),
      read: false,
      isPreview: true,
    };
  }).filter((letter) => !dismissed.has(letter.id));
}

function mergeReceivedPreviewLetters() {
  const previewLetters = receivedPreviewLetters();
  if (!previewLetters.length) return;
  const existing = new Set((state.letters || []).map((letter) => String(letter.id)));
  state.letters = [...(state.letters || []), ...previewLetters.filter((letter) => !existing.has(String(letter.id)))];
}

function relativeArrivalText(date) {
  const milliseconds = Date.now() - new Date(date).getTime();
  const days = Math.floor(milliseconds / (24 * 60 * 60 * 1000));
  if (!Number.isFinite(days) || days <= 0) return "오늘";
  if (days === 1) return "어제";
  return `${days}일 전`;
}

function isWaitingLetter(letter) {
  const milliseconds = Date.now() - new Date(letter.date).getTime();
  return Number.isFinite(milliseconds) && milliseconds >= 21 * 24 * 60 * 60 * 1000;
}

function formatDate(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "기록한 날";
  return new Intl.DateTimeFormat("ko-KR", { month: "long", day: "numeric", weekday: "short" }).format(date);
}

function formatShortDate(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "며칠 동안";
  return new Intl.DateTimeFormat("ko-KR", { month: "numeric", day: "numeric" }).format(date);
}

function seoulDateKey(value = new Date()) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const valueFor = (type) => parts.find((part) => part.type === type)?.value || "";
  return `${valueFor("year")}-${valueFor("month")}-${valueFor("day")}`;
}

function hasSavedToday() {
  const today = seoulDateKey();
  return Boolean(today) && state.records.some((record) => seoulDateKey(record.createdAt) === today);
}

function todayGardenRecord() {
  const today = seoulDateKey();
  return state.records.find((record) => seoulDateKey(record.createdAt) === today) || null;
}

function foundItemForRecord(recordId) {
  return (state.foundItems || []).find((item) => item.recordId === recordId) || null;
}

function canDiscoverFoundItem() {
  // 신규 첫날 QA는 합성 기록·장식만 사용하며 실제 DB에는 어떤 요청도 보내지 않습니다.
  if (isFirstDayQaMode()) {
    const todayRecord = todayGardenRecord();
    return Boolean(todayRecord && !foundItemForRecord(todayRecord.id));
  }
  // 첫날 튜토리얼 미리보기는 실제 기록·장식 DB와 분리된 한 번의 가상 발견만 보여줍니다.
  if (isTutorialSandboxPreview()) return tutorialSandbox.recorded && !tutorialSandbox.found;

  const todayRecord = todayGardenRecord();
  // 장식 수나 이미 가진 종류가 아니라, 오늘 기록에 아직 장식이 연결되지 않았는지만 봅니다.
  // 하루 1개 제한은 Supabase의 record_id UNIQUE 제약이 계속 지킵니다.
  return Boolean(todayRecord && !foundItemForRecord(todayRecord.id));
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function roundedFoundItemPosition(value) {
  return Number(Number(value).toFixed(3));
}

function syncGardenWorldScale() {
  const stageRect = els.gardenStage?.getBoundingClientRect();
  const world = els.gardenWorld;
  if (!world || !stageRect?.width || !stageRect?.height) return;

  const scale = Math.min(
    stageRect.width / GARDEN_WORLD.width,
    stageRect.height / GARDEN_WORLD.height
  );
  world.style.setProperty("--garden-world-scale", String(Number(scale.toFixed(5))));
}

function setupGardenWorldSizing() {
  if (!els.gardenStage || !els.gardenWorld) return;
  syncGardenWorldScale();

  if ("ResizeObserver" in window) {
    gardenWorldResizeObserver?.disconnect();
    gardenWorldResizeObserver = new ResizeObserver(() => syncGardenWorldScale());
    gardenWorldResizeObserver.observe(els.gardenStage);
  }
  window.addEventListener("resize", syncGardenWorldScale, { passive: true });
  window.addEventListener("resize", () => {
    if (["intro", "record", "discovery", "complete"].includes(gardenTutorialPhase)) {
      positionFirstWalkGuide(gardenTutorialPhase, { animate: false });
    }
  }, { passive: true });
}

// 친구 정원도 내 정원과 같은 390×540 기준을 사용해야, 친구가 꾸민 실제 위치가 기기마다 어긋나지 않습니다.
function syncFriendGardenWorldScale() {
  const stageRect = els.friendVisitStage?.getBoundingClientRect();
  const world = els.friendGardenWorld;
  if (!world || !stageRect?.width || !stageRect?.height) return;

  const scale = Math.min(
    stageRect.width / GARDEN_WORLD.width,
    stageRect.height / GARDEN_WORLD.height
  );
  world.style.setProperty("--garden-world-scale", String(Number(scale.toFixed(5))));
}

function setupFriendGardenWorldSizing() {
  if (!els.friendVisitStage || !els.friendGardenWorld) return;

  if ("ResizeObserver" in window) {
    friendGardenWorldResizeObserver?.disconnect();
    friendGardenWorldResizeObserver = new ResizeObserver(() => syncFriendGardenWorldScale());
    friendGardenWorldResizeObserver.observe(els.friendVisitStage);
  }
  window.addEventListener("resize", syncFriendGardenWorldScale, { passive: true });
}

function gardenWorldPositionForFoundItemElement(element) {
  const worldRect = els.gardenWorld?.getBoundingClientRect();
  const itemRect = element?.getBoundingClientRect();
  if (!worldRect?.width || !worldRect?.height || !itemRect) return null;

  return {
    x: clamp(roundedFoundItemPosition(((itemRect.left + (itemRect.width / 2) - worldRect.left) / worldRect.width) * 100), 0, 100),
    y: clamp(roundedFoundItemPosition(((itemRect.top - worldRect.top) / worldRect.height) * 100), 0, 100),
  };
}

function savedFoundItemPosition(item) {
  // DB의 position_x / position_y 는 기본 배치 장식이면 NULL 입니다.
  // Number(null) 이 0 으로 바뀌어 (0%, 0%) 모서리에 붙는 일이 없도록, 값이 있을 때만 사용합니다.
  const rawX = item?.positionX;
  const rawY = item?.positionY;
  if (rawX === null || rawX === undefined || rawX === "" || rawY === null || rawY === undefined || rawY === "") return null;
  const x = Number(rawX);
  const y = Number(rawY);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  return {
    x: clamp(roundedFoundItemPosition(x), 0, 100),
    y: clamp(roundedFoundItemPosition(y), 0, 100),
  };
}

function foundItemDisplayPosition(item) {
  if (gardenDecorateMode && gardenDecorateDraftPositions.has(item.id)) {
    return gardenDecorateDraftPositions.get(item.id);
  }
  return savedFoundItemPosition(item);
}

function foundItemPositionStyle(item) {
  const position = foundItemDisplayPosition(item);
  if (!position) return "";
  return ` style="--found-item-x:${position.x}%; --found-item-y:${position.y}%;"`;
}

function selectedPlacedFoundItem(items = state.foundItems || []) {
  if (!selectedFoundItemId) return null;
  return placedFoundItems(items).find((item) => String(item.id) === String(selectedFoundItemId)) || null;
}

function renderGardenDecorateSelectedAction(items) {
  const action = els.gardenDecorateSelectedAction;
  if (!action) return;
  const selected = selectedPlacedFoundItem(items);
  if (!gardenDecorateMode || !selected) {
    action.hidden = true;
    action.innerHTML = "";
    return;
  }

  const catalogItem = foundItemCatalog[selected.itemKey];
  if (!catalogItem) {
    action.hidden = true;
    action.innerHTML = "";
    return;
  }

  const selectedGroup = groupFoundItemsByItemKey(items).find((group) => group.itemKey === selected.itemKey);
  const placedCount = selectedGroup?.placed.length || 1;
  const inventoryCount = selectedGroup?.inventory.length || 0;

  const mandatory = isMandatoryMailboxItem(selected);
  const zone = placementZoneForItemKey(selected.itemKey);
  action.hidden = false;
  action.innerHTML = `
    <span class="garden-decorate-selected-copy">
      <img src="${escapeAttr(catalogItem.asset)}" alt="" />
      <span>
        <small>${mandatory ? "필수 고정 · 이동만 가능" : `선택한 작은 것 · 정원 ${placedCount} · 보관 ${inventoryCount}`} · ${escapeHTML(zone.label)}</small>
        <b>${escapeHTML(catalogItem.name)}</b>
      </span>
    </span>
    ${mandatory
      ? `<button type="button" class="is-locked" disabled>보관 불가</button>`
      : `<button type="button" data-decorate-store-item-id="${escapeAttr(selected.id)}">보관함에 넣기</button>`}
  `;
}

function renderGardenDecorateInventory(items) {
  const storedItems = inventoryFoundItems(items);
  const inventoryGroups = groupFoundItemsByItemKey(items).filter((group) => group.inventory.length > 0);
  if (els.gardenDecorateInventory) els.gardenDecorateInventory.hidden = !gardenDecorateMode;
  if (els.gardenDecorateInventoryCount) {
    els.gardenDecorateInventoryCount.textContent = storedItems.length
      ? `보관 ${storedItems.length}개 · ${inventoryGroups.length}종`
      : "0개";
  }
  if (els.openDecorationRecipes) {
    els.openDecorationRecipes.disabled = gardenDecorateSaving || decorationRecipeExchangeBusy;
  }
  if (!els.gardenDecorateInventoryList) return;

  els.gardenDecorateInventoryList.innerHTML = inventoryGroups.length
    ? inventoryGroups.map((group) => {
        const { catalogItem } = group;
        const itemToPlace = group.inventory[0];
        const placedCount = group.placed.length;
        const inventoryCount = group.inventory.length;
        const totalCount = group.all.length;
        return `
          <button class="garden-inventory-item garden-inventory-group" type="button" data-inventory-item-key="${escapeAttr(group.itemKey)}" aria-haspopup="dialog" aria-label="${escapeAttr(catalogItem.name)} 총 ${totalCount}개, 정원 ${placedCount}개, 보관 ${inventoryCount}개. 관리창 열기">
            <span class="garden-inventory-art" aria-hidden="true">
              <img src="${escapeAttr(catalogItem.asset)}" alt="" />
              <b class="garden-inventory-quantity">보관 ${inventoryCount}</b>
            </span>
            <span class="garden-inventory-name">${escapeHTML(catalogItem.name)}</span>
            <small class="garden-inventory-counts">
              <span>정원 ${placedCount}</span>
              <span>보관 ${inventoryCount}</span>
            </small>
          </button>
        `;
      }).join("")
    : `
      <div class="garden-inventory-empty">
        <span aria-hidden="true">🍃</span>
        <p>보관 중인 작은 것이 없어요.<br />정원의 장식을 짧게 눌러 선택해 보세요.</p>
      </div>
    `;
}

function gardenInventoryGroup(itemKey, items = state.foundItems || []) {
  return groupFoundItemsByItemKey(items).find((group) => group.itemKey === itemKey) || null;
}

function closeGardenInventoryManager({ restoreFocus = true } = {}) {
  const manager = els.gardenInventoryManager;
  if (!manager || manager.hidden) return;
  manager.hidden = true;
  document.body.classList.remove("is-garden-inventory-manager-open");
  activeGardenInventoryItemKey = "";
  gardenInventoryMultiOpen = false;
  gardenInventoryMultiQuantity = 2;
  gardenInventoryExchangeConfirming = false;
  if (restoreFocus && gardenInventoryManagerReturnFocus?.isConnected) {
    gardenInventoryManagerReturnFocus.focus({ preventScroll: true });
  }
  gardenInventoryManagerReturnFocus = null;
}

function normalizedGardenInventoryQuantity(group, requested = gardenInventoryMultiQuantity) {
  const max = Math.max(1, group?.inventory?.length || 1);
  const min = Math.min(2, max);
  return clamp(Math.round(Number(requested) || min), min, max);
}

function renderGardenInventoryManager(items = state.foundItems || []) {
  const manager = els.gardenInventoryManager;
  if (!manager || manager.hidden || !activeGardenInventoryItemKey) return;

  const group = gardenInventoryGroup(activeGardenInventoryItemKey, items);
  if (!gardenDecorateMode || !group || group.inventory.length < 1) {
    closeGardenInventoryManager({ restoreFocus: false });
    return;
  }

  const inventoryCount = group.inventory.length;
  const placedCount = group.placed.length;
  const totalCount = group.all.length;
  gardenInventoryMultiQuantity = normalizedGardenInventoryQuantity(group);

  if (els.gardenInventoryManagerImage) els.gardenInventoryManagerImage.src = group.catalogItem.asset;
  if (els.gardenInventoryManagerTitle) els.gardenInventoryManagerTitle.textContent = group.catalogItem.name;
  if (els.gardenInventoryManagerCounts) {
    els.gardenInventoryManagerCounts.textContent = `총 ${totalCount}개 · 정원 ${placedCount} · 보관 ${inventoryCount}`;
  }
  if (els.gardenInventoryPlaceOne) {
    els.gardenInventoryPlaceOne.disabled = inventoryCount < 1;
    els.gardenInventoryPlaceOne.textContent = inventoryCount === 1 ? "정원에 꺼내기" : "한 개 꺼내기";
  }
  if (els.gardenInventoryOpenMulti) {
    els.gardenInventoryOpenMulti.hidden = inventoryCount < 2;
    els.gardenInventoryOpenMulti.setAttribute("aria-expanded", String(gardenInventoryMultiOpen));
  }
  if (els.gardenInventoryMulti) els.gardenInventoryMulti.hidden = inventoryCount < 2 || !gardenInventoryMultiOpen;
  if (els.gardenInventoryQuantity) els.gardenInventoryQuantity.textContent = String(gardenInventoryMultiQuantity);
  if (els.gardenInventoryQuantityMinus) els.gardenInventoryQuantityMinus.disabled = gardenInventoryMultiQuantity <= 2;
  if (els.gardenInventoryQuantityPlus) els.gardenInventoryQuantityPlus.disabled = gardenInventoryMultiQuantity >= inventoryCount;
  if (els.gardenInventoryPlaceMany) {
    els.gardenInventoryPlaceMany.disabled = inventoryCount < 2;
    els.gardenInventoryPlaceMany.textContent = `${gardenInventoryMultiQuantity}개 꺼내기`;
  }
  renderGardenInventoryExchange(group);
}

function openGardenInventoryManager(itemKey, trigger = null) {
  if (!gardenDecorateMode || gardenDecorateSaving || !els.gardenInventoryManager) return;
  const group = gardenInventoryGroup(itemKey);
  if (!group || group.inventory.length < 1) return;

  activeGardenInventoryItemKey = itemKey;
  gardenInventoryMultiOpen = false;
  gardenInventoryMultiQuantity = normalizedGardenInventoryQuantity(group, 2);
  gardenInventoryManagerReturnFocus = trigger || document.activeElement;
  els.gardenInventoryManager.hidden = false;
  document.body.classList.add("is-garden-inventory-manager-open");
  renderGardenInventoryManager(state.foundItems || []);
  window.requestAnimationFrame(() => els.gardenInventoryManagerClose?.focus({ preventScroll: true }));
}

function setGardenInventoryMultiOpen(open) {
  if (!activeGardenInventoryItemKey) return;
  gardenInventoryMultiOpen = Boolean(open);
  const group = gardenInventoryGroup(activeGardenInventoryItemKey);
  gardenInventoryMultiQuantity = normalizedGardenInventoryQuantity(group, gardenInventoryMultiQuantity);
  renderGardenInventoryManager(state.foundItems || []);
  if (gardenInventoryMultiOpen) {
    window.requestAnimationFrame(() => els.gardenInventoryQuantityPlus?.focus({ preventScroll: true }));
  }
}

function adjustGardenInventoryQuantity(delta) {
  const group = gardenInventoryGroup(activeGardenInventoryItemKey);
  if (!group || group.inventory.length < 2) return;
  gardenInventoryMultiQuantity = normalizedGardenInventoryQuantity(
    group,
    gardenInventoryMultiQuantity + Number(delta || 0)
  );
  renderGardenInventoryManager(state.foundItems || []);
}

function placeGardenInventoryItems(itemKey, requestedCount = 1) {
  if (!gardenDecorateMode || gardenDecorateSaving) return;
  const group = gardenInventoryGroup(itemKey);
  if (!group || group.inventory.length < 1) return;

  const count = clamp(Math.round(Number(requestedCount) || 1), 1, group.inventory.length);
  const itemsToPlace = group.inventory.slice(0, count);
  itemsToPlace.forEach((item) => gardenDecorateDraftStorage.set(item.id, FOUND_ITEM_STORAGE.PLACED));
  selectedFoundItemId = itemsToPlace.at(-1)?.id || null;
  renderFoundItems();

  showGardenDecorateNotice(count === 1
    ? `${group.catalogItem.name}을 정원에 다시 꺼냈어요.`
    : `${group.catalogItem.name} ${count}개를 정원에 꺼냈어요.`);
}


function gardenDecorateMapsEqual(left, right, valueEqual = (a, b) => a === b) {
  if (left.size !== right.size) return false;
  for (const [key, value] of left.entries()) {
    if (!right.has(key) || !valueEqual(value, right.get(key))) return false;
  }
  return true;
}

function gardenDecorateHasUnsavedChanges() {
  const sameStorage = gardenDecorateMapsEqual(
    gardenDecorateDraftStorage,
    gardenDecorateBaselineStorage,
    (a, b) => normalizedFoundItemStorageState(a) === normalizedFoundItemStorageState(b)
  );
  const samePositions = gardenDecorateMapsEqual(
    gardenDecorateDraftPositions,
    gardenDecorateBaselinePositions,
    (a, b) => {
      const ax = Number(a?.x);
      const ay = Number(a?.y);
      const bx = Number(b?.x);
      const by = Number(b?.y);
      return Number.isFinite(ax) && Number.isFinite(ay) && Number.isFinite(bx) && Number.isFinite(by)
        ? Math.abs(ax - bx) < .05 && Math.abs(ay - by) < .05
        : a === b;
    }
  );
  return !sameStorage || !samePositions;
}

function recipeInventoryItems(items = state.foundItems || []) {
  return items
    .filter((item) => foundItemCatalog[item?.itemKey]
      && normalizedFoundItemStorageState(item.storageState) === FOUND_ITEM_STORAGE.INVENTORY)
    .slice()
    .sort((a, b) => {
      const timeA = new Date(a.foundAt || 0).getTime() || 0;
      const timeB = new Date(b.foundAt || 0).getTime() || 0;
      return timeA - timeB
        || String(a.itemKey).localeCompare(String(b.itemKey))
        || String(a.id).localeCompare(String(b.id));
    });
}

// 정원에 놓인 장식(보관함 밖) 중 지정 재료에 해당하는 개수 — "보관함으로 옮기면 만들 수 있음" 안내용
function recipePlacedCount(items = [], keyOrKeys = "") {
  const keys = typeof keyOrKeys === "string" ? new Set([keyOrKeys]) : new Set(keyOrKeys || []);
  return (items || []).filter((item) => foundItemCatalog[item?.itemKey]
    && keys.has(item.itemKey)
    && normalizedFoundItemStorageState(item.storageState) !== FOUND_ITEM_STORAGE.INVENTORY).length;
}

// SPECIAL RECIPE SERVER AVAILABILITY V2 --------------------------------------
// V2 새 조합 레시피(반딧불 정원등·숲 우체통·고슴도치의 작은 집)는 운영 DB
// garden_decoration_recipes에 행이 들어간 뒤에만 실제로 만들 수 있습니다.
// 로그인 사용자 권한으로 활성 레시피 key 목록을 읽어(RLS: is_enabled 행 SELECT 허용),
// 아직 DB에 없는 레시피는 '준비 중' 카드로만 보여 주고 제작·목표 칩·보상 힌트에서 뺍니다.
// 목록을 읽지 못하면(null) 기존처럼 클라이언트 카탈로그를 전부 사용하고, 제작 RPC의
// '사용할 수 없는 레시피' 오류는 준비 중 안내로 바꿔 보여 줍니다.
let serverDecorationRecipeKeys = null;

async function loadServerDecorationRecipeKeys() {
  if (!currentUser) return null;
  try {
    const { data, error } = await supabase
      .from("garden_decoration_recipes")
      .select("recipe_key")
      .eq("is_enabled", true);
    if (error) {
      console.warn("TodayForest decoration recipe list skipped:", error);
      return null;
    }
    const keys = (Array.isArray(data) ? data : [])
      .map((row) => row?.recipe_key)
      .filter(Boolean);
    // 빈 목록은 정책·일시 오류일 수 있으니 '확인 실패'로 보고 기존 카탈로그를 유지합니다.
    return keys.length ? keys : null;
  } catch (error) {
    console.warn("TodayForest decoration recipe list failed:", error);
    return null;
  }
}

function decorationRecipeAvailable(recipe) {
  return recipeAvailableByServerList(recipe, serverDecorationRecipeKeys);
}

// DAILY MILESTONE REWARDS A안 (3·7·14·30일 확정 선물) ----------------------
// 누적 기록 일수(KST 서로 다른 기록 날짜 수)가 3·7·14·30일에 닿으면 약속한 장식을 한 번씩 선물합니다.
// 운영 DB의 garden_decoration_milestones 테이블을 읽지 못하면(SQL 적용 전) 지급 RPC를 부르지 않고
// 진행도만 보여 줍니다. 아이템이 지급된 것처럼 보여 주는 가짜 상태는 만들지 않습니다.
let dailyMilestoneClaims = [];
let dailyMilestoneServerReady = false;
let dailyMilestoneClaimInFlight = false;
let dailyMilestoneSyncPending = false;
let dailyMilestoneReturnFocus = null;

async function loadGardenMilestoneClaims() {
  if (!currentUser) return { ready: false, claims: [] };
  try {
    const { data, error } = await supabase
      .from("garden_decoration_milestones")
      .select("milestone_days, item_key, found_item_id, claimed_at")
      .eq("user_id", currentUser.id);
    if (error) {
      // SQL 적용 전에는 테이블이 없어 실패합니다 → 지급 RPC를 쓰지 않고 진행도만 보여 줍니다.
      console.warn("TodayForest milestone claims load skipped:", error);
      return { ready: false, claims: [] };
    }
    return {
      ready: true,
      claims: (Array.isArray(data) ? data : []).map((row) => ({
        days: Number(row?.milestone_days) || 0,
        itemKey: row?.item_key || "",
        foundItemId: row?.found_item_id ? String(row.found_item_id) : "",
        claimedAt: row?.claimed_at || "",
      })).filter((claim) => claim.days > 0),
    };
  } catch (error) {
    console.warn("TodayForest milestone claims load failed:", error);
    return { ready: false, claims: [] };
  }
}

function gardenRecordedDayCount() {
  // 서버 마일스톤과 같은 기준: KST 날짜로 서로 다른 기록 일수 (누적, 하루 놓쳐도 줄지 않음).
  return recordsByDateKey(state.records || []).size;
}

function currentDailyMilestoneProgress() {
  return computeDailyMilestoneProgress({
    totalDays: gardenRecordedDayCount(),
    claimedDays: dailyMilestoneClaims.map((claim) => Number(claim.days)),
  });
}

function dailyMilestoneVisual(milestone) {
  const catalogItem = foundItemCatalog[milestone?.itemKey];
  return {
    name: catalogItem?.name || milestone?.name || "",
    asset: catalogItem?.asset || "",
    detail: catalogItem?.detail || milestone?.description || "",
  };
}

function dailyMilestoneUiAllowed() {
  return Boolean(currentUser) && !guestPreviewActive && !isFirstDayQaMode() && !isTutorialSandboxPreview();
}

function renderGardenMilestoneDialog() {
  if (!els.gardenMilestoneDialog || els.gardenMilestoneDialog.hidden || !els.gardenMilestoneContent) return;
  const progress = currentDailyMilestoneProgress();
  const rows = progress.milestones.map((milestone) => {
    const visual = dailyMilestoneVisual(milestone);
    const statusText = milestone.state === "claimed"
      ? "받았어요 ✓"
      : milestone.state === "reached"
        ? (dailyMilestoneServerReady ? "받을 수 있어요" : "기록 달성")
        : `${milestone.remainingDays}일 남음`;
    const badge = milestone.state === "claimed" ? "is-claimed" : milestone.state === "reached" ? "is-reached" : "is-waiting";
    const claimButton = milestone.state === "reached" && dailyMilestoneServerReady
      ? `<button class="garden-milestone-claim" type="button" data-milestone-claim="${milestone.days}"${dailyMilestoneClaimInFlight ? " disabled" : ""}>${escapeHTML(visual.name)} 받기</button>`
      : "";
    return `
      <article class="garden-milestone-card ${badge}" data-milestone-days="${milestone.days}" data-milestone-state="${milestone.state}">
        <span class="garden-milestone-art" aria-hidden="true"><img src="${escapeAttr(visual.asset)}" alt="" /></span>
        <span class="garden-milestone-copy">
          <span class="garden-milestone-card-top">
            <b class="garden-milestone-days">${milestone.days}일</b>
            <em class="garden-milestone-status">${statusText}</em>
          </span>
          <strong class="garden-milestone-name">${escapeHTML(visual.name)}</strong>
          <p class="garden-milestone-desc">${escapeHTML(milestone.description)}</p>
          ${claimButton}
        </span>
      </article>
    `;
  }).join("");
  const footNote = dailyMilestoneServerReady
    ? "이미 가진 장식이 또 오면 보관함에 하나 더 쌓이고, 특별장식 조합 재료로 쓸 수 있어요."
    : "지금은 기록만 세고 있어요. 확정 선물 지급이 열리면 그동안 쌓인 기록만큼 한 번에 도착해요.";
  els.gardenMilestoneContent.innerHTML = `
    <p class="garden-milestone-intro">하루 놓쳐도 괜찮아요. 지금까지 마음을 남긴 날이 <b>${progress.totalDays}일</b> 모였어요. 3·7·14·30일에 닿으면 약속한 선물이 도착해요.</p>
    <div class="garden-milestone-list">${rows}</div>
    <p class="garden-milestone-foot">${escapeHTML(footNote)}</p>
  `;
}

function renderDailyMilestoneUI() {
  const allowed = dailyMilestoneUiAllowed();
  const progress = allowed ? currentDailyMilestoneProgress() : null;
  const copy = progress ? dailyMilestoneChipCopy(progress, { serverReady: dailyMilestoneServerReady }) : { state: "hidden", text: "" };
  if (els.gardenMilestoneRow) els.gardenMilestoneRow.hidden = !allowed || copy.state === "hidden";
  if (els.gardenMilestoneChip) {
    els.gardenMilestoneChip.dataset.milestoneState = copy.state;
    els.gardenMilestoneChip.setAttribute(
      "aria-label",
      `확정 선물 ${copy.text} · 3·7·14·30일 확정 선물 보기`
    );
  }
  if (els.gardenMilestoneChipText) els.gardenMilestoneChipText.textContent = copy.text;

  if (els.gardenInventoryMilestone) {
    if (!allowed || !progress) {
      els.gardenInventoryMilestone.hidden = true;
      els.gardenInventoryMilestone.textContent = "";
    } else {
      const note = dailyMilestoneNoteCopy(progress, { serverReady: dailyMilestoneServerReady });
      els.gardenInventoryMilestone.hidden = !note;
      els.gardenInventoryMilestone.textContent = note;
    }
  }
  if (!els.gardenMilestoneDialog?.hidden) renderGardenMilestoneDialog();
}

function closeGardenMilestoneDialog({ restoreFocus = true } = {}) {
  if (!els.gardenMilestoneDialog || els.gardenMilestoneDialog.hidden) return;
  els.gardenMilestoneDialog.hidden = true;
  document.body.classList.remove("is-garden-milestone-open");
  if (restoreFocus && dailyMilestoneReturnFocus?.isConnected) {
    dailyMilestoneReturnFocus.focus({ preventScroll: true });
  }
  dailyMilestoneReturnFocus = null;
}

function openGardenMilestoneDialog() {
  if (!els.gardenMilestoneDialog) return;
  if (!dailyMilestoneUiAllowed()) {
    showToast("카카오로 시작하면 기록이 쌓일수록 3·7·14·30일 확정 선물이 도착해요.");
    return;
  }
  dailyMilestoneReturnFocus = document.activeElement;
  els.gardenMilestoneDialog.hidden = false;
  document.body.classList.add("is-garden-milestone-open");
  renderGardenMilestoneDialog();
  window.requestAnimationFrame(() => els.gardenMilestoneClose?.focus({ preventScroll: true }));
}

async function claimDailyMilestoneReward(days) {
  if (!currentUser || dailyMilestoneClaimInFlight || !dailyMilestoneServerReady) return null;
  const milestoneDays = Number(days);
  if (!dailyMilestoneForDays(milestoneDays)) return null;
  dailyMilestoneClaimInFlight = true;
  try {
    const { data, error } = await supabase.rpc("claim_my_garden_milestone_reward_v1", { p_days: milestoneDays });
    if (error) {
      console.warn("TodayForest milestone reward claim skipped:", error);
      const message = String(error?.message || "");
      if (error?.code === "PGRST202" || /claim_my_garden_milestone_reward_v1|Could not find the function/i.test(message)) {
        // 함수가 아직 없는 DB에서는 지급 기능만 꺼 두고 진행도는 계속 보여 줍니다.
        dailyMilestoneServerReady = false;
      }
      return null;
    }
    const payload = Array.isArray(data) ? data[0] : data;
    if (!payload || payload.ok === false || !payload.item_key || !foundItemCatalog[payload.item_key]) return null;
    const claimedDays = Number(payload.milestone_days || milestoneDays);
    const claim = {
      days: claimedDays,
      itemKey: payload.item_key,
      foundItemId: payload.item_id ? String(payload.item_id) : "",
      claimedAt: payload.found_at || "",
    };
    const existingClaimIndex = dailyMilestoneClaims.findIndex((entry) => Number(entry.days) === claimedDays);
    if (existingClaimIndex >= 0) dailyMilestoneClaims.splice(existingClaimIndex, 1, claim);
    else dailyMilestoneClaims.push(claim);
    if (!payload.duplicate && payload.item_id) {
      const nextItem = {
        id: payload.item_id,
        recordId: payload.record_id || "",
        itemKey: payload.item_key,
        placementSlot: payload.placement_slot || "front_bed_left",
        positionX: null,
        positionY: null,
        storageState: normalizedFoundItemStorageState(payload.storage_state),
        foundAt: payload.found_at || new Date().toISOString(),
        fromMilestone: claimedDays,
      };
      const existingItemIndex = (state.foundItems || []).findIndex((item) => String(item.id) === String(nextItem.id));
      if (existingItemIndex >= 0) state.foundItems.splice(existingItemIndex, 1, nextItem);
      else (state.foundItems || (state.foundItems = [])).push(nextItem);
    }
    return {
      days: claimedDays,
      itemKey: payload.item_key,
      itemId: payload.item_id ? String(payload.item_id) : "",
      storageState: normalizedFoundItemStorageState(payload.storage_state),
      duplicate: Boolean(payload.duplicate),
    };
  } catch (error) {
    console.warn("TodayForest milestone reward claim failed:", error);
    return null;
  } finally {
    dailyMilestoneClaimInFlight = false;
  }
}

async function syncDailyMilestoneRewards({ announce = true } = {}) {
  if (!dailyMilestoneUiAllowed()) {
    renderDailyMilestoneUI();
    return [];
  }
  if (!dailyMilestoneServerReady || dailyMilestoneClaimInFlight) {
    renderDailyMilestoneUI();
    return [];
  }
  const userId = currentUser.id;
  const claimedNow = [];
  const progress = currentDailyMilestoneProgress();
  for (const milestone of progress.claimable) {
    if (!currentUser || currentUser.id !== userId) break;
    const result = await claimDailyMilestoneReward(milestone.days);
    if (!result) break; // RPC 실패·미준비 → 가짜 지급 없이 멈춥니다.
    if (!result.duplicate) claimedNow.push({ milestone, result });
  }
  if (claimedNow.length) {
    renderFoundItems();
    if (announce) {
      const last = claimedNow[claimedNow.length - 1];
      const item = (state.foundItems || []).find((entry) => String(entry.id) === String(last.result.itemId));
      if (item) {
        showFoundItemRewardReveal(item, {
          milestoneDays: last.milestone.days,
          alreadyOwnedSameType: last.result.storageState === FOUND_ITEM_STORAGE.INVENTORY,
          milestoneBatchCount: claimedNow.length,
        });
      }
    }
  }
  renderDailyMilestoneUI();
  return claimedNow;
}

async function handleGardenMilestoneChipClick() {
  if (!dailyMilestoneUiAllowed()) {
    openGardenMilestoneDialog();
    return;
  }
  const progress = currentDailyMilestoneProgress();
  if (dailyMilestoneServerReady && progress.claimable.length && !dailyMilestoneClaimInFlight) {
    const claimedNow = await syncDailyMilestoneRewards({ announce: true });
    if (claimedNow.length) return;
  }
  openGardenMilestoneDialog();
}

function handleGardenMilestoneDialogClick(event) {
  if (!els.gardenMilestoneDialog) return;
  if (event.target === els.gardenMilestoneDialog || event.target.closest("#gardenMilestoneClose")) {
    closeGardenMilestoneDialog();
    return;
  }
  const claimButton = event.target.closest?.("[data-milestone-claim]");
  if (claimButton) {
    void syncDailyMilestoneRewards({ announce: true }).then(() => renderGardenMilestoneDialog());
  }
}

// 🫘 FOREST BEAN SHOP V1 (2027-01-01) ---------------------------------------
// 숲콩 지갑·상점·목표 찜·중복 교환·구매 확인을 담당합니다.
// · 실제 서버(RPC)는 get_my_garden_shop_state_v1 등이 있을 때만 씁니다(beanShopServerReady).
// · SQL 적용 전·서버 미배포: 「상점 준비 중이에요」 + 미리보기 카탈로그(찜하기 체험)만 보여 주고
//   구매·교환 RPC 호출 0, 가짜 잔액 차감 0.
// · ?shopPreview=1: DB 쓰기 없이 가짜 잔액 28 숲콩으로 UI·찜·구매 확인 모달을 체험합니다.
// · 블로그 작업실 포인트(blog_chat)·숲의 기념 조각(localStorage)과 완전히 분리된 저장소를 씁니다.
const BEAN_SHOP_BUY_UNLOCK_MS = 400;
const BEAN_SHOP_CHEER_LIMIT = 5;
let beanShopPreviewMode = beanShopPreviewRequestedFromUrl();
let beanShopReady = false;
let beanShopServerReady = false;
let beanWallet = { balance: 0, lifetimeEarned: 0, lifetimeSpent: 0 };
let beanShopServerItems = {};
let beanShopWishKey = "";
let beanShopToday = { date: "", dailyRecordClaimed: false, cheersAwarded: 0, cheersLimit: BEAN_SHOP_CHEER_LIMIT };
let beanShopCategory = "all";
let beanShopActiveItemKey = "";
let beanShopView = "list";
let beanShopBusy = false;
let beanShopWishBusy = false;
let beanShopPreviewUnlockedAt = 0;
let beanShopUnlockTimer = 0;
let beanShopPendingRequestId = "";
let beanShopPreviewError = "";
let beanShopResult = null;
let beanShopReturnFocus = null;
let beanShopLastDailyAward = null;
let beanShopDailySyncInFlight = false;
let beanShopExchangeBusy = false;
let gardenInventoryExchangeConfirming = false;

function beanShopPreviewRequestedFromUrl() {
  const access = window.TODAYFOREST_QA_ACCESS;
  const value = access && typeof access.get === "function"
    ? access.get("shopPreview")
    : new URLSearchParams(window.location.search).get("shopPreview");
  return value === "1";
}

function beanShopPreviewRuntimeState() {
  return { ...beanShopPreviewState(), serverReady: false, preview: true };
}

function defaultBeanShopToday() {
  return { date: seoulDateKey(), dailyRecordClaimed: false, cheersAwarded: 0, cheersLimit: BEAN_SHOP_CHEER_LIMIT };
}

function beanShopServerItemsFromPayload(rows) {
  const map = {};
  (Array.isArray(rows) ? rows : []).forEach((row) => {
    if (!row?.item_key) return;
    map[row.item_key] = {
      itemKey: row.item_key,
      priceBeans: Number(row.price_beans) || 0,
      category: row.category || "",
      sortOrder: Number(row.sort_order) || 0,
      isActive: row.is_active !== false,
      availableFrom: row.available_from || "",
      availableUntil: row.available_until || "",
    };
  });
  return map;
}

function applyGardenBeanShopState(result) {
  if (!result) return;
  beanShopReady = Boolean(result.ready);
  beanShopServerReady = Boolean(result.serverReady);
  if (result.preview) beanShopPreviewMode = true;
  beanWallet = {
    balance: Math.max(0, Number(result.wallet?.balance) || 0),
    lifetimeEarned: Math.max(0, Number(result.wallet?.lifetimeEarned) || 0),
    lifetimeSpent: Math.max(0, Number(result.wallet?.lifetimeSpent) || 0),
  };
  beanShopServerItems = result.items || {};
  beanShopWishKey = result.wish || "";
  beanShopToday = {
    date: result.today?.date || seoulDateKey(),
    dailyRecordClaimed: Boolean(result.today?.dailyRecordClaimed),
    cheersAwarded: Math.max(0, Number(result.today?.cheersAwarded) || 0),
    cheersLimit: Math.max(1, Number(result.today?.cheersLimit) || BEAN_SHOP_CHEER_LIMIT),
  };
}

function resetGardenBeanShopState() {
  document.body.classList.remove("has-garden-bean-wish");
  beanShopReady = false;
  beanShopServerReady = false;
  beanWallet = { balance: 0, lifetimeEarned: 0, lifetimeSpent: 0 };
  beanShopServerItems = {};
  beanShopWishKey = "";
  beanShopToday = defaultBeanShopToday();
  beanShopCategory = "all";
  beanShopActiveItemKey = "";
  beanShopView = "list";
  beanShopBusy = false;
  beanShopWishBusy = false;
  beanShopPendingRequestId = "";
  beanShopPreviewError = "";
  beanShopResult = null;
  beanShopLastDailyAward = null;
  gardenInventoryExchangeConfirming = false;
  if (beanShopUnlockTimer) { window.clearTimeout(beanShopUnlockTimer); beanShopUnlockTimer = 0; }
  closeGardenBeanShopDialog({ restoreFocus: false });
}

function resetGardenBeanShopForSignedOut() {
  if (beanShopPreviewMode) {
    applyGardenBeanShopState(beanShopPreviewRuntimeState());
    return;
  }
  resetGardenBeanShopState();
}

async function loadGardenBeanShopState() {
  if (beanShopPreviewMode) return beanShopPreviewRuntimeState();
  if (!currentUser) return null;
  try {
    const { data, error } = await supabase.rpc("get_my_garden_shop_state_v1");
    if (error) {
      const code = String(error?.code || "");
      const message = String(error?.message || "");
      if (code === "PGRST202" || code === "42883" || /get_my_garden_shop_state_v1|Could not find the function|schema cache/i.test(message)) {
        console.warn("TodayForest bean shop is not deployed yet — preview only:", error);
      } else {
        console.warn("TodayForest bean shop state load skipped:", error);
      }
      return { ready: false, serverReady: false, wallet: { balance: 0, lifetimeEarned: 0, lifetimeSpent: 0 }, items: {}, wish: "", today: defaultBeanShopToday() };
    }
    const row = Array.isArray(data) ? data[0] : data;
    if (!row || row.ok === false) {
      return { ready: false, serverReady: false, wallet: { balance: 0, lifetimeEarned: 0, lifetimeSpent: 0 }, items: {}, wish: "", today: defaultBeanShopToday() };
    }
    const wallet = row.wallet || {};
    const today = row.today || {};
    return {
      ready: true,
      serverReady: true,
      preview: false,
      wallet: {
        balance: Number(wallet.balance) || 0,
        lifetimeEarned: Number(wallet.lifetime_earned) || 0,
        lifetimeSpent: Number(wallet.lifetime_spent) || 0,
      },
      items: beanShopServerItemsFromPayload(row.shop_items),
      wish: row.wish || "",
      today: {
        date: today.date || seoulDateKey(),
        dailyRecordClaimed: Boolean(today.daily_record_claimed),
        cheersAwarded: Number(today.cheers_awarded) || 0,
        cheersLimit: Number(today.cheers_limit) || BEAN_SHOP_CHEER_LIMIT,
      },
    };
  } catch (error) {
    console.warn("TodayForest bean shop state load failed:", error);
    return { ready: false, serverReady: false, wallet: { balance: 0, lifetimeEarned: 0, lifetimeSpent: 0 }, items: {}, wish: "", today: defaultBeanShopToday() };
  }
}

window.__todayForestBeanShopReady = () => Boolean(beanShopServerReady && !beanShopPreviewMode);
window.__todayForestApplyBeanWalletState = (payload) => {
  if (!payload) return;
  const next = Number(payload.balance);
  if (Number.isFinite(next)) beanWallet = { ...beanWallet, balance: Math.max(0, Math.round(next)) };
  renderGardenBeanUI();
  if (els.gardenBeanShopDialog && !els.gardenBeanShopDialog.hidden) renderGardenBeanShopDialog();
};

function currentBeanBalance() {
  return Math.max(0, Math.round(Number(beanWallet.balance) || 0));
}

function beanShopUiAllowed() {
  if (beanShopPreviewMode) return true;
  if (guestPreviewActive) return false;
  return Boolean(currentUser) && !isFirstDayQaMode() && !isTutorialSandboxPreview();
}

function beanShopAvailableItems() {
  return beanShopEffectiveItems({
    serverReady: beanShopServerReady,
    serverItems: beanShopServerItems,
    today: seoulDateKey(),
  });
}

function currentBeanShopItem(itemKey = beanShopActiveItemKey) {
  return beanShopAvailableItems().find((item) => item.itemKey === itemKey)
    || beanShopItemByKey(itemKey)
    || null;
}

function beanShopWishItem() {
  if (!beanShopWishKey) return null;
  return beanShopAvailableItems().find((item) => item.itemKey === beanShopWishKey) || null;
}

function beanShopOwnedCounts() {
  const counts = new Map();
  (state.foundItems || []).forEach((item) => {
    if (!item?.itemKey || !foundItemCatalog[item.itemKey]) return;
    counts.set(item.itemKey, (counts.get(item.itemKey) || 0) + 1);
  });
  return counts;
}

function renderGardenBeanUI() {
  if (!els.gardenBeanRow || !els.gardenBeanShopChip) return;
  const allowed = beanShopUiAllowed();
  els.gardenBeanRow.hidden = !allowed;
  if (els.openBeanShopFromDecorate) els.openBeanShopFromDecorate.hidden = !allowed;
  if (!allowed) {
    document.body.classList.remove("has-garden-bean-wish");
    if (els.gardenBeanShopDialog && !els.gardenBeanShopDialog.hidden) closeGardenBeanShopDialog({ restoreFocus: false });
    return;
  }
  const ready = beanShopReady;
  els.gardenBeanShopChip.dataset.shopState = ready ? "ready" : "pending";
  if (els.gardenBeanBalance) els.gardenBeanBalance.textContent = ready ? String(currentBeanBalance()) : "";
  if (els.gardenBeanShopChipLabel) els.gardenBeanShopChipLabel.textContent = "상점";
  els.gardenBeanShopChip.setAttribute(
    "aria-label",
    ready ? `보유 숲콩 ${currentBeanBalance()}개 · 숲콩 상점 열기` : "숲콩 상점 열기 · 준비 중"
  );
  const wishItem = ready ? beanShopWishItem() : null;
  let wishShown = false;
  if (els.gardenWishChip) {
    if (!wishItem) {
      els.gardenWishChip.hidden = true;
    } else {
      const copy = beanShopWishChipCopy({ name: wishItem.name, price: wishItem.priceBeans, balance: currentBeanBalance() });
      els.gardenWishChip.hidden = copy.state === "none";
      els.gardenWishChip.dataset.wishState = copy.state;
      if (els.gardenWishChipText) els.gardenWishChipText.textContent = copy.text;
      if (els.gardenWishProgressBar) els.gardenWishProgressBar.style.width = `${Math.round(copy.progress * 100)}%`;
      els.gardenWishChip.setAttribute("aria-label", `${copy.text} · 목표 장식 미리보기 열기`);
      wishShown = !els.gardenWishChip.hidden;
    }
  }
  // B1 HUD에서 찜 배너가 보이면 왼쪽의 숲친구 편지 카드를 아래로 살짝 내려 겹치지 않게 합니다.
  document.body.classList.toggle("has-garden-bean-wish", wishShown);
}

function withKoreanSubjectParticle(word) {
  const text = String(word || "").trim();
  const last = text.slice(-1);
  const code = last.charCodeAt(0);
  const hasBatchim = code >= 0xAC00 && code <= 0xD7A3 && (code - 0xAC00) % 28 !== 0;
  return `${text}${hasBatchim ? "이" : "가"}`;
}

function createBeanShopRequestId() {
  return window.crypto?.randomUUID?.()
    || `bean-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function openGardenBeanShopDialog({ itemKey = "" } = {}) {
  if (!els.gardenBeanShopDialog) return;
  if (!beanShopUiAllowed()) {
    showToast("카카오로 시작하면 숲콩을 모아 상점을 이용할 수 있어요.");
    return;
  }
  beanShopReturnFocus = document.activeElement;
  beanShopPreviewError = "";
  beanShopResult = null;
  beanShopPendingRequestId = "";
  beanShopBusy = false;
  beanShopCategory = "all";
  if (itemKey && currentBeanShopItem(itemKey)) {
    beanShopActiveItemKey = itemKey;
    beanShopView = "preview";
    beanShopPreviewUnlockedAt = performance.now();
  } else {
    beanShopActiveItemKey = "";
    beanShopView = "list";
  }
  els.gardenBeanShopDialog.hidden = false;
  document.body.classList.add("is-garden-shop-open");
  renderGardenBeanShopDialog();
  window.requestAnimationFrame(() => els.gardenShopClose?.focus({ preventScroll: true }));
}

function closeGardenBeanShopDialog({ restoreFocus = true } = {}) {
  if (!els.gardenBeanShopDialog || els.gardenBeanShopDialog.hidden) return;
  els.gardenBeanShopDialog.hidden = true;
  document.body.classList.remove("is-garden-shop-open");
  if (beanShopUnlockTimer) { window.clearTimeout(beanShopUnlockTimer); beanShopUnlockTimer = 0; }
  beanShopView = "list";
  beanShopActiveItemKey = "";
  beanShopPreviewError = "";
  beanShopResult = null;
  beanShopBusy = false;
  beanShopPendingRequestId = "";
  if (restoreFocus && beanShopReturnFocus?.isConnected) beanShopReturnFocus.focus({ preventScroll: true });
  beanShopReturnFocus = null;
}

function beanShopWishStripHTML(items, balance) {
  const wishItem = items.find((item) => item.itemKey === beanShopWishKey) || null;
  if (!wishItem) {
    return `
      <div class="garden-shop-wish-strip is-empty">
        <div class="garden-shop-wish-strip-main"><span>장식을 눌러 자세히 보고 🎯 목표로 찜해 보세요</span></div>
      </div>
    `;
  }
  // 상점 준비 전(미리보기 카탈로그)에는 잔액을 모르므로 찜해 둔 사실만 보여 줍니다.
  if (!beanShopServerReady && !beanShopPreviewMode) {
    return `
      <div class="garden-shop-wish-strip" data-wish-state="saving">
        <div class="garden-shop-wish-strip-main">
          <b>🎯 ${escapeHTML(withKoreanObjectParticle(wishItem.name))} 목표로 찜해 두었어요</b>
          <small>체험</small>
        </div>
      </div>
    `;
  }
  const copy = beanShopWishChipCopy({ name: wishItem.name, price: wishItem.priceBeans, balance });
  return `
    <div class="garden-shop-wish-strip${copy.state === "affordable" ? " is-affordable" : ""}" data-wish-state="${escapeAttr(copy.state)}">
      <div class="garden-shop-wish-strip-main">
        <b>${escapeHTML(copy.text)}</b>
        <small>${balance} / ${wishItem.priceBeans}</small>
      </div>
      <span class="garden-shop-wish-progress" aria-hidden="true"><i style="width:${Math.round(copy.progress * 100)}%"></i></span>
    </div>
  `;
}

function renderBeanShopListHTML() {
  const items = beanShopAvailableItems();
  const categories = beanShopCategories(items);
  if (!categories.some((category) => category.key === beanShopCategory)) beanShopCategory = "all";
  const filtered = beanShopFilterItems(items, beanShopCategory);
  const balance = currentBeanBalance();
  const ownedCounts = beanShopOwnedCounts();

  let notice = "";
  if (beanShopPreviewMode) {
    notice = `<div class="garden-shop-notice is-preview"><b>미리보기 화면이에요</b>지금 보이는 숲콩과 찜은 체험용이에요. 실제로 저장되거나 결제되지 않아요.</div>`;
  } else if (!beanShopServerReady) {
    notice = `<div class="garden-shop-notice"><b>상점 준비 중이에요</b>지금은 가격과 모습만 미리 볼 수 있어요. 숲콩을 모으는 기능은 곧 열려요.</div>`;
  }
  const intro = beanShopReady
    ? `<p class="garden-shop-intro">매일 남긴 마음으로 모은 숲콩으로, 정원에 두고 싶은 것을 골라요.</p>`
    : "";
  const categoryChips = categories.map((category) => `
    <button class="garden-shop-cat" type="button" data-shop-category="${escapeAttr(category.key)}" aria-pressed="${category.key === beanShopCategory}">${escapeHTML(category.label)}</button>
  `).join("");

  const cards = filtered.map((item) => {
    const owned = ownedCounts.get(item.itemKey) || 0;
    const status = beanShopCardStatus({
      price: item.priceBeans,
      balance,
      ownedCount: owned,
      serverReady: beanShopServerReady,
      preview: beanShopPreviewMode,
    });
    const wished = beanShopWishKey === item.itemKey;
    const statusClass = status.state === "affordable" ? "is-affordable" : status.state === "short" ? "is-short" : "is-pending";
    const aria = `${item.name}, 숲콩 ${item.priceBeans}개, ${status.label}${owned ? `, 보유 ${owned}개` : ""}${wished ? ", 목표로 찜함" : ""}`;
    return `
      <button class="garden-shop-card${wished ? " is-wished" : ""}" type="button" data-shop-item="${escapeAttr(item.itemKey)}" aria-label="${escapeAttr(aria)}">
        <span class="garden-shop-card-art">
          <img src="${escapeAttr(item.asset)}" alt="" loading="lazy" decoding="async" />
          ${wished ? `<span class="garden-shop-wish-badge" aria-hidden="true">🎯</span>` : ""}
          ${owned ? `<span class="garden-shop-card-owned">보유 ${owned}</span>` : ""}
        </span>
        <span class="garden-shop-card-name">${escapeHTML(item.name)}</span>
        <p class="garden-shop-card-detail">${escapeHTML(item.detail)}</p>
        <span class="garden-shop-card-foot">
          <span class="bean-price-badge">🫘 ${item.priceBeans}</span>
          <span class="garden-shop-status ${statusClass}">${escapeHTML(status.label)}</span>
        </span>
      </button>
    `;
  }).join("");

  return `
    ${notice}
    ${intro}
    ${beanShopWishStripHTML(items, balance)}
    <div class="garden-shop-cats" role="group" aria-label="상점 분류">${categoryChips}</div>
    ${filtered.length ? `<div class="garden-shop-grid">${cards}</div>` : `<p class="garden-shop-empty">이 분류의 장식은 아직 준비 중이에요.</p>`}
  `;
}

function renderBeanShopPreviewHTML(item) {
  if (!item) return renderBeanShopListHTML();
  const balance = currentBeanBalance();
  const owned = beanShopOwnedCounts().get(item.itemKey) || 0;
  const canUseShop = beanShopPreviewMode || beanShopServerReady;
  const affordable = canUseShop && balance >= item.priceBeans;
  const shortfall = Math.max(0, item.priceBeans - balance);
  const locked = performance.now() - beanShopPreviewUnlockedAt < BEAN_SHOP_BUY_UNLOCK_MS;
  const wishSelected = beanShopWishKey === item.itemKey;
  const priceLine = canUseShop ? beanShopPreviewPriceLine({ price: item.priceBeans, balance }) : `🫘 ${item.priceBeans}`;
  const buyDisabled = !affordable || !canUseShop || locked || beanShopBusy;
  const buyLabel = beanShopBusy
    ? "사는 중…"
    : (!canUseShop ? "상점 준비 중이에요" : `🫘 ${item.priceBeans}에 사기`);
  const modeClass = beanShopPreviewMode ? " is-preview" : (!beanShopServerReady ? " is-pending" : "");
  const shortNote = !canUseShop
    ? `<p class="garden-shop-preview-short">상점이 열리면 숲콩 ${item.priceBeans}개로 살 수 있어요</p>`
    : (!affordable ? `<p class="garden-shop-preview-short">숲콩 ${shortfall}개 더 모으면 살 수 있어요</p>` : "");
  return `
    <div class="garden-shop-preview" data-shop-view="preview" data-shop-item-key="${escapeAttr(item.itemKey)}">
      <button class="garden-shop-back" type="button" data-shop-back>‹ 상점으로</button>
      <div class="garden-shop-preview-art"><img src="${escapeAttr(item.asset)}" alt="" /></div>
      <div>
        <span class="garden-shop-preview-kicker">FOREST WATERCOLOR ${owned ? `· 보유 ${owned}` : ""}</span>
        <h3>${escapeHTML(item.name)}</h3>
      </div>
      <p class="garden-shop-preview-detail">${escapeHTML(item.detail)}</p>
      <span class="garden-shop-preview-price${affordable ? "" : " is-short"}">${escapeHTML(priceLine)}</span>
      ${shortNote}
      <p class="garden-shop-preview-error" id="gardenShopPreviewError"${beanShopPreviewError ? "" : " hidden"}>${escapeHTML(beanShopPreviewError)}</p>
      <div class="garden-shop-preview-actions${modeClass}">
        <button class="garden-shop-wish-toggle" type="button" data-shop-wish-toggle="${escapeAttr(item.itemKey)}" aria-pressed="${wishSelected}">${wishSelected ? "🎯 찜 해제" : "🎯 목표로 찜하기"}</button>
        <button class="garden-shop-buy" type="button" data-shop-buy="${escapeAttr(item.itemKey)}"${buyDisabled ? " disabled" : ""} aria-label="${escapeAttr(`${item.name}, 숲콩 ${item.priceBeans}개에 사기${affordable ? "" : `, ${shortfall}개 더 필요`}`)}">${escapeHTML(buyLabel)}</button>
      </div>
    </div>
  `;
}

function renderBeanShopConfirmHTML(item) {
  if (!item) return renderBeanShopListHTML();
  const balance = currentBeanBalance();
  const copy = beanShopConfirmCopy({ name: item.name, price: item.priceBeans, balance });
  const note = beanShopPreviewMode
    ? "미리보기라 실제로는 결제되지 않아요."
    : (!beanShopServerReady
      ? "지금은 상점 준비 중이라 결제할 수 없어요."
      : "보관함에 도착하고, 꾸미기에서 정원에 놓을 수 있어요.");
  return `
    <div class="garden-shop-confirm" data-shop-view="confirm" data-shop-item-key="${escapeAttr(item.itemKey)}">
      <button class="garden-shop-back" type="button" data-shop-back${beanShopBusy ? " disabled" : ""}>‹ 미리보기로</button>
      <div class="garden-shop-confirm-art"><img src="${escapeAttr(item.asset)}" alt="" /></div>
      <div>
        <small>PURCHASE CONFIRM</small>
        <h3>${escapeHTML(copy.title)}</h3>
        <p class="garden-shop-preview-detail">${escapeHTML(item.name)}</p>
      </div>
      <p class="garden-shop-confirm-detail">${escapeHTML(copy.detail)}</p>
      <p class="garden-shop-confirm-note">${escapeHTML(note)}</p>
      <p class="garden-shop-preview-error" id="gardenShopConfirmError"${beanShopPreviewError ? "" : " hidden"}>${escapeHTML(beanShopPreviewError)}</p>
      <div class="garden-shop-confirm-actions">
        <button class="garden-shop-cancel" type="button" data-shop-back${beanShopBusy ? " disabled" : ""}>취소</button>
        <button class="garden-shop-buy" type="button" data-shop-buy-confirm="${escapeAttr(item.itemKey)}"${beanShopBusy ? " disabled" : ""}>${beanShopBusy ? "사는 중…" : escapeHTML(copy.button)}</button>
      </div>
    </div>
  `;
}

function renderBeanShopResultHTML() {
  const result = beanShopResult;
  if (!result) return renderBeanShopListHTML();
  const item = beanShopItemByKey(result.itemKey) || foundItemCatalog[result.itemKey] || null;
  if (!item) return renderBeanShopListHTML();
  const asset = item.asset || "";
  if (result.preview) {
    return `
      <div class="garden-shop-result is-preview" data-shop-view="result">
        <div class="garden-shop-result-art"><img src="${escapeAttr(asset)}" alt="" /></div>
        <h3>미리보기라 실제로는 구매되지 않았어요</h3>
        <p>상점이 열리면 ${withKoreanSubjectParticle(item.name)} 보관함에 도착해요.</p>
        <div class="garden-shop-result-actions">
          <button class="garden-shop-result-continue" type="button" data-shop-continue>상점 계속 보기</button>
        </div>
      </div>
    `;
  }
  return `
    <div class="garden-shop-result" data-shop-view="result">
      <div class="garden-shop-result-art"><img src="${escapeAttr(asset)}" alt="" /></div>
      <h3>${withKoreanSubjectParticle(item.name)} 보관함에 도착했어요 ✨</h3>
      <span class="garden-shop-result-balance">🫘 남은 숲콩 ${Number(result.balance) || 0}</span>
      <p>꾸미기에서 정원에 바로 놓을 수 있어요.</p>
      <div class="garden-shop-result-actions">
        <button class="garden-shop-result-place" type="button" data-shop-place="${escapeAttr(result.foundItemId || "")}" data-shop-place-key="${escapeAttr(result.itemKey)}">바로 정원에 놓기</button>
        <button class="garden-shop-result-continue" type="button" data-shop-continue>상점 계속 보기</button>
      </div>
    </div>
  `;
}

function renderGardenBeanShopDialog() {
  if (!els.gardenBeanShopDialog || els.gardenBeanShopDialog.hidden || !els.gardenShopContent) return;
  if (els.gardenShopBalancePill) els.gardenShopBalancePill.hidden = !beanShopReady;
  if (els.gardenShopBalance) els.gardenShopBalance.textContent = String(currentBeanBalance());

  let html = "";
  if (beanShopView === "preview") {
    html = renderBeanShopPreviewHTML(currentBeanShopItem());
  } else if (beanShopView === "confirm") {
    html = renderBeanShopConfirmHTML(currentBeanShopItem());
  } else if (beanShopView === "result") {
    html = renderBeanShopResultHTML();
  } else {
    html = renderBeanShopListHTML();
  }
  els.gardenShopContent.innerHTML = html;

  if (beanShopUnlockTimer) { window.clearTimeout(beanShopUnlockTimer); beanShopUnlockTimer = 0; }
  if (beanShopView === "preview") {
    const remaining = BEAN_SHOP_BUY_UNLOCK_MS - (performance.now() - beanShopPreviewUnlockedAt);
    if (remaining > 0) {
      beanShopUnlockTimer = window.setTimeout(() => {
        beanShopUnlockTimer = 0;
        if (!els.gardenBeanShopDialog?.hidden && beanShopView === "preview") renderGardenBeanShopDialog();
      }, remaining + 24);
    }
  }
}

function openBeanShopPreview(itemKey) {
  if (!currentBeanShopItem(itemKey)) return;
  beanShopActiveItemKey = itemKey;
  beanShopView = "preview";
  beanShopPreviewError = "";
  beanShopPreviewUnlockedAt = performance.now();
  renderGardenBeanShopDialog();
}

async function toggleBeanShopWish(itemKey) {
  if (beanShopWishBusy) return;
  const item = currentBeanShopItem(itemKey);
  if (!item) return;
  const releasing = beanShopWishKey === itemKey;
  const nextKey = releasing ? "" : itemKey;
  if (beanShopPreviewMode || !beanShopServerReady) {
    beanShopWishKey = nextKey;
    showToast(releasing ? "🎯 목표 찜을 해제했어요" : `🎯 ${withKoreanObjectParticle(item.name)} 목표로 찜했어요`);
    renderGardenBeanUI();
    renderGardenBeanShopDialog();
    return;
  }
  beanShopWishBusy = true;
  try {
    const { data, error } = await supabase.rpc("set_my_garden_shop_wish_v1", { p_item_key: nextKey || null });
    if (error) {
      console.warn("TodayForest bean shop wish save skipped:", error);
      showToast("찜을 저장하지 못했어요. 잠시 후 다시 해주세요.");
      return;
    }
    const payload = Array.isArray(data) ? data[0] : data;
    beanShopWishKey = payload?.item_key || "";
    showToast(beanShopWishKey ? `🎯 ${withKoreanObjectParticle(item.name)} 목표로 찜했어요` : "🎯 목표 찜을 해제했어요");
    renderGardenBeanUI();
    renderGardenBeanShopDialog();
  } catch (error) {
    console.warn("TodayForest bean shop wish save failed:", error);
    showToast("찜을 저장하지 못했어요. 잠시 후 다시 해주세요.");
  } finally {
    beanShopWishBusy = false;
  }
}

async function confirmBeanShopPurchase(itemKey) {
  if (beanShopBusy) return;
  const item = currentBeanShopItem(itemKey);
  if (!item) return;
  if (beanShopPreviewMode) {
    beanShopPreviewError = "미리보기라 실제로는 결제되지 않아요.";
    renderGardenBeanShopDialog();
    return;
  }
  if (!beanShopServerReady || !currentUser) {
    beanShopPreviewError = "지금은 상점 준비 중이에요.";
    renderGardenBeanShopDialog();
    return;
  }
  if (!beanShopPendingRequestId) beanShopPendingRequestId = createBeanShopRequestId();
  const requestId = beanShopPendingRequestId;
  beanShopBusy = true;
  beanShopPreviewError = "";
  renderGardenBeanShopDialog();
  try {
    const { data, error } = await supabase.rpc("buy_garden_shop_item_v1", {
      p_item_key: itemKey,
      p_client_request_id: requestId,
    });
    if (error) {
      console.warn("TodayForest bean shop purchase failed:", error);
      const code = String(error?.code || "");
      const message = String(error?.message || "");
      if (code === "PGRST202" || code === "42883" || /buy_garden_shop_item_v1|Could not find the function|schema cache/i.test(message)) {
        beanShopServerReady = false;
        beanShopReady = false;
        beanShopPreviewError = "상점이 아직 준비 중이에요. 잠시 후 다시 열어 주세요.";
        renderGardenBeanUI();
      } else if (message.includes("INSUFFICIENT_BEANS")) {
        const shortfall = Math.max(0, item.priceBeans - currentBeanBalance());
        beanShopPreviewError = `숲콩이 조금 부족해요${shortfall > 0 ? ` (${shortfall}개 더)` : ""}`;
      } else if (message.includes("SHOP_ITEM_NOT_AVAILABLE")) {
        beanShopPreviewError = "지금은 살 수 없는 장식이에요.";
      } else {
        beanShopPreviewError = "잠시 문제가 생겼어요. 다시 눌러도 두 번 결제되지 않아요.";
      }
      beanShopBusy = false;
      renderGardenBeanShopDialog();
      return;
    }
    const payload = Array.isArray(data) ? data[0] : data;
    if (!payload || payload.ok === false) {
      beanShopPreviewError = "잠시 문제가 생겼어요. 다시 눌러도 두 번 결제되지 않아요.";
      beanShopBusy = false;
      renderGardenBeanShopDialog();
      return;
    }
    const nextBalance = Number(payload.balance);
    if (Number.isFinite(nextBalance)) beanWallet = { ...beanWallet, balance: Math.max(0, Math.round(nextBalance)) };
    if (payload.found_item_id && foundItemCatalog[itemKey]) {
      const nextItem = {
        id: String(payload.found_item_id),
        recordId: payload.record_id || "",
        itemKey,
        placementSlot: payload.placement_slot || "front_bed_left",
        positionX: null,
        positionY: null,
        storageState: normalizedFoundItemStorageState(payload.storage_state || FOUND_ITEM_STORAGE.INVENTORY),
        foundAt: payload.found_at || new Date().toISOString(),
        fromShop: true,
      };
      const existingIndex = (state.foundItems || []).findIndex((entry) => String(entry.id) === String(nextItem.id));
      if (existingIndex >= 0) state.foundItems.splice(existingIndex, 1, nextItem);
      else (state.foundItems || (state.foundItems = [])).push(nextItem);
    }
    beanShopResult = {
      itemKey,
      foundItemId: payload.found_item_id ? String(payload.found_item_id) : "",
      balance: Number.isFinite(nextBalance) ? Math.round(nextBalance) : currentBeanBalance(),
      duplicate: Boolean(payload.duplicate),
      preview: false,
    };
    beanShopPendingRequestId = "";
    beanShopBusy = false;
    beanShopPreviewError = "";
    beanShopView = "result";
    trackTodayForestOperationalEvent("bean_shop_purchase", { item_key: itemKey, price_beans: item.priceBeans });
    renderFoundItems();
    renderGardenBeanShopDialog();
    showToast(`${withKoreanSubjectParticle(item.name)} 보관함에 도착했어요 ✨`, 3600);
  } catch (error) {
    console.warn("TodayForest bean shop purchase failed:", error);
    beanShopPreviewError = "잠시 문제가 생겼어요. 다시 눌러도 두 번 결제되지 않아요.";
    beanShopBusy = false;
    renderGardenBeanShopDialog();
  }
}

function placeBeanShopItemOnGarden(foundItemId, itemKey) {
  const catalogItem = foundItemCatalog[itemKey];
  const owned = (state.foundItems || []).find((item) => String(item.id) === String(foundItemId));
  closeGardenBeanShopDialog({ restoreFocus: false });
  if (!owned || !catalogItem) return;
  if (!gardenDecorateMode) startGardenDecorateMode();
  if (!gardenDecorateMode) return;
  gardenDecorateDraftStorage.set(owned.id, FOUND_ITEM_STORAGE.PLACED);
  selectedFoundItemId = owned.id;
  renderFoundItems();
  els.gardenStage?.scrollIntoView({ block: "center", behavior: "smooth" });
  showGardenDecorateNotice(`${withKoreanObjectParticle(catalogItem.name)} 정원에 꺼냈어요. 원하는 자리로 옮긴 뒤 배치 저장을 눌러요.`, 4600);
}

function handleGardenBeanShopClick(event) {
  if (!els.gardenBeanShopDialog) return;
  if (event.target === els.gardenBeanShopDialog || event.target.closest("#gardenShopClose")) {
    if (!beanShopBusy) closeGardenBeanShopDialog();
    return;
  }
  const categoryButton = event.target.closest("[data-shop-category]");
  if (categoryButton) {
    beanShopCategory = categoryButton.dataset.shopCategory || "all";
    beanShopView = "list";
    beanShopActiveItemKey = "";
    beanShopPreviewError = "";
    renderGardenBeanShopDialog();
    return;
  }
  const card = event.target.closest("[data-shop-item]");
  if (card && !card.dataset.shopCategory) {
    openBeanShopPreview(card.dataset.shopItem);
    return;
  }
  const wishToggle = event.target.closest("[data-shop-wish-toggle]");
  if (wishToggle) {
    void toggleBeanShopWish(wishToggle.dataset.shopWishToggle || beanShopActiveItemKey);
    return;
  }
  const buyButton = event.target.closest("[data-shop-buy]");
  if (buyButton) {
    if (buyButton.disabled) return;
    beanShopPendingRequestId = createBeanShopRequestId();
    beanShopPreviewError = "";
    beanShopView = "confirm";
    renderGardenBeanShopDialog();
    return;
  }
  const confirmButton = event.target.closest("[data-shop-buy-confirm]");
  if (confirmButton) {
    if (confirmButton.disabled) return;
    void confirmBeanShopPurchase(confirmButton.dataset.shopBuyConfirm || beanShopActiveItemKey);
    return;
  }
  const placeButton = event.target.closest("[data-shop-place]");
  if (placeButton) {
    placeBeanShopItemOnGarden(placeButton.dataset.shopPlace, placeButton.dataset.shopPlaceKey || beanShopActiveItemKey);
    return;
  }
  if (event.target.closest("[data-shop-continue]")) {
    beanShopView = "list";
    beanShopActiveItemKey = "";
    beanShopResult = null;
    beanShopPreviewError = "";
    renderGardenBeanShopDialog();
    return;
  }
  const backButton = event.target.closest("[data-shop-back]");
  if (backButton) {
    if (beanShopBusy) return;
    beanShopPreviewError = "";
    if (beanShopView === "confirm") {
      beanShopPendingRequestId = "";
      beanShopView = "preview";
      beanShopPreviewUnlockedAt = performance.now();
    } else {
      beanShopView = "list";
      beanShopActiveItemKey = "";
    }
    renderGardenBeanShopDialog();
  }
}

function startBeanShopPreview() {
  if (!beanShopPreviewMode) return;
  applyGardenBeanShopState(beanShopPreviewRuntimeState());
  beanShopPreviewMode = true;
  window.setTimeout(() => {
    if (!beanShopPreviewMode) return;
    renderGardenBeanUI();
    if (els.gardenBeanShopDialog?.hidden) openGardenBeanShopDialog();
  }, 420);
}

async function claimGardenBeanDaily({ announce = false } = {}) {
  if (!currentUser || beanShopPreviewMode || guestPreviewActive || isFirstDayQaMode() || isTutorialSandboxPreview()) return null;
  if (!beanShopServerReady || beanShopDailySyncInFlight) return null;
  const record = todayGardenRecord();
  if (!record?.id) return null;
  beanShopDailySyncInFlight = true;
  try {
    const { data, error } = await supabase.rpc("claim_my_garden_bean_daily_v1", { p_record_id: record.id });
    if (error) {
      const code = String(error?.code || "");
      const message = String(error?.message || "");
      if (code === "PGRST202" || code === "42883" || /claim_my_garden_bean_daily_v1|Could not find the function|schema cache/i.test(message)) {
        beanShopServerReady = false;
        beanShopReady = false;
        renderGardenBeanUI();
      } else if (!message.includes("TODAY_RECORD_NOT_FOUND")) {
        console.warn("TodayForest bean daily claim skipped:", error);
      }
      return null;
    }
    const payload = Array.isArray(data) ? data[0] : data;
    if (!payload || payload.ok === false) return null;
    const nextBalance = Number(payload.balance);
    if (Number.isFinite(nextBalance)) beanWallet = { ...beanWallet, balance: Math.max(0, Math.round(nextBalance)) };
    beanShopToday = { ...beanShopToday, date: seoulDateKey(), dailyRecordClaimed: true };
    const daily = Math.max(0, Number(payload.daily_awarded) || 0);
    const milestones = Array.isArray(payload.milestone_awarded) ? payload.milestone_awarded : [];
    const awarded = Math.max(0, Number(payload.awarded_total) || 0);
    if (awarded > 0) {
      beanShopLastDailyAward = { daily, milestones, total: awarded, balance: currentBeanBalance() };
    }
    renderGardenBeanUI();
    if (els.gardenBeanShopDialog && !els.gardenBeanShopDialog.hidden) renderGardenBeanShopDialog();
    if (announce && awarded > 0) {
      const parts = [];
      if (daily > 0) parts.push(`🫘 숲콩 +${daily} (지금 ${currentBeanBalance()})`);
      milestones.forEach((entry) => parts.push(`🫘 ${entry.days}일 보너스 숲콩 +${entry.amount}`));
      if (parts.length) showToast(parts.join(" · "), 4600);
    }
    return { awarded, daily, milestones, balance: currentBeanBalance() };
  } catch (error) {
    console.warn("TodayForest bean daily claim failed:", error);
    return null;
  } finally {
    beanShopDailySyncInFlight = false;
  }
}

async function syncGardenBeanDailyOnLoad() {
  if (!currentUser || beanShopPreviewMode || guestPreviewActive || isFirstDayQaMode() || isTutorialSandboxPreview()) return null;
  if (!beanShopServerReady) return null;
  if (!todayGardenRecord()) return null;
  if (beanShopToday.dailyRecordClaimed) return null;
  return claimGardenBeanDaily({ announce: true });
}

function beanShopAwardToastPart(claim) {
  if (!claim || !claim.awarded) return "";
  const parts = [`🫘 숲콩 +${claim.daily} (지금 ${claim.balance})`];
  (claim.milestones || []).forEach((entry) => parts.push(`🫘 ${entry.days}일 보너스 +${entry.amount}`));
  return ` · ${parts.join(" · ")}`;
}

function renderGardenInventoryExchange(group) {
  if (!els.gardenInventoryExchange || !els.gardenInventoryExchangeBean) return;
  const basic = Boolean(group) && BASIC_DECORATION_ITEM_KEYS.includes(group.itemKey);
  const visible = basic && group.inventory.length >= 1;
  els.gardenInventoryExchange.hidden = !visible;
  if (!visible) {
    gardenInventoryExchangeConfirming = false;
    return;
  }
  const exchangeCopy = beanShopExchangeCopy(group.catalogItem.name);
  const serverReady = beanShopServerReady && !beanShopPreviewMode;
  const beanButton = els.gardenInventoryExchangeBean;
  beanButton.dataset.exchangeState = serverReady ? "ready" : "pending";
  beanButton.textContent = serverReady ? "🫘 숲콩 +3 교환 · 1개를 콩으로 바꾸기" : `🫘 숲콩 +${BEAN_SHOP_EXCHANGE_BEANS} 교환 · 준비 중`;
  beanButton.setAttribute("aria-label", serverReady ? exchangeCopy.button : "숲콩 교환 · 준비 중");
  beanButton.hidden = gardenInventoryExchangeConfirming;
  if (els.gardenInventoryExchangeNote) {
    els.gardenInventoryExchangeNote.hidden = gardenInventoryExchangeConfirming;
    els.gardenInventoryExchangeNote.textContent = serverReady
      ? "조합 재료로 쓰지 않을 기본 장식 1개를 숲콩 3개로 바꿔요. 바꾼 장식은 조합 재료로는 못 써요."
      : "숲콩 교환은 준비 중이에요. 상점이 열리면 보관함의 기본 장식을 숲콩 3개로 바꿀 수 있어요.";
  }
  if (els.gardenInventoryExchangeConfirm) {
    els.gardenInventoryExchangeConfirm.hidden = !gardenInventoryExchangeConfirming;
    if (els.gardenInventoryExchangeConfirmText) els.gardenInventoryExchangeConfirmText.textContent = exchangeCopy.confirm;
    if (els.gardenInventoryExchangeOk) {
      els.gardenInventoryExchangeOk.disabled = beanShopExchangeBusy;
      els.gardenInventoryExchangeOk.textContent = beanShopExchangeBusy ? "바꾸는 중…" : `숲콩 ${BEAN_SHOP_EXCHANGE_BEANS}개로 바꾸기`;
    }
  }
}

function openGardenInventoryExchangeConfirm() {
  const group = gardenInventoryGroup(activeGardenInventoryItemKey);
  if (!group || !group.inventory.length || !BASIC_DECORATION_ITEM_KEYS.includes(group.itemKey)) return;
  if (!beanShopServerReady || beanShopPreviewMode) {
    showToast("숲콩 교환은 준비 중이에요. 상점이 열리면 보관함의 기본 장식을 숲콩 3개로 바꿀 수 있어요.", 3600);
    return;
  }
  gardenInventoryExchangeConfirming = true;
  renderGardenInventoryManager(state.foundItems || []);
}

async function confirmGardenInventoryExchange() {
  if (beanShopExchangeBusy || !beanShopServerReady || beanShopPreviewMode || !currentUser) return;
  const group = gardenInventoryGroup(activeGardenInventoryItemKey);
  if (!group || !group.inventory.length || !BASIC_DECORATION_ITEM_KEYS.includes(group.itemKey)) return;
  const target = group.inventory.slice().sort((a, b) => {
    const timeA = new Date(a.foundAt || 0).getTime() || 0;
    const timeB = new Date(b.foundAt || 0).getTime() || 0;
    return timeA - timeB || String(a.id).localeCompare(String(b.id));
  })[0];
  if (!target) return;
  beanShopExchangeBusy = true;
  renderGardenInventoryManager(state.foundItems || []);
  try {
    const { data, error } = await supabase.rpc("exchange_my_garden_duplicate_for_beans_v1", { p_found_item_id: target.id });
    if (error) {
      console.warn("TodayForest duplicate bean exchange skipped:", error);
      const code = String(error?.code || "");
      const message = String(error?.message || "");
      if (code === "PGRST202" || code === "42883" || /exchange_my_garden_duplicate_for_beans_v1|Could not find the function|schema cache/i.test(message)) {
        beanShopServerReady = false;
        showToast("숲콩 교환은 준비 중이에요. 곧 열릴 예정이에요.");
      } else if (message.includes("ITEM_NOT_IN_INVENTORY")) {
        showToast("정원에 놓인 장식은 먼저 보관함으로 옮겨 주세요.");
      } else if (message.includes("ITEM_NOT_EXCHANGEABLE")) {
        showToast("이 장식은 숲콩으로 바꿀 수 없어요.");
      } else {
        showToast("콩으로 바꾸지 못했어요. 잠시 후 다시 해주세요.");
      }
      return;
    }
    const payload = Array.isArray(data) ? data[0] : data;
    if (!payload || payload.ok === false) {
      showToast("콩으로 바꾸지 못했어요. 잠시 후 다시 해주세요.");
      return;
    }
    const nextBalance = Number(payload.balance);
    if (Number.isFinite(nextBalance)) beanWallet = { ...beanWallet, balance: Math.max(0, Math.round(nextBalance)) };
    state.foundItems = (state.foundItems || []).filter((item) => String(item.id) !== String(target.id));
    gardenDecorateDraftStorage.delete(target.id);
    gardenDecorateBaselineStorage.delete(target.id);
    gardenDecorateDraftPositions.delete(target.id);
    gardenDecorateBaselinePositions.delete(target.id);
    if (String(selectedFoundItemId) === String(target.id)) selectedFoundItemId = null;
    gardenInventoryExchangeConfirming = false;
    if ((Number(payload.awarded) || 0) > 0) {
      showToast(`🫘 숲콩 +${payload.awarded} · 보관함의 ${group.catalogItem.name} 1개를 콩으로 바꿨어요 (지금 ${currentBeanBalance()})`, 4600);
    } else {
      showToast(`이미 콩으로 바꾼 장식이에요. (지금 ${currentBeanBalance()})`);
    }
    renderFoundItems();
  } catch (error) {
    console.warn("TodayForest duplicate bean exchange failed:", error);
    showToast("콩으로 바꾸지 못했어요. 잠시 후 다시 해주세요.");
  } finally {
    beanShopExchangeBusy = false;
    if (els.gardenInventoryManager && !els.gardenInventoryManager.hidden) {
      renderGardenInventoryManager(state.foundItems || []);
    }
  }
}

// 🪆 MANNEQUIN DISPLAY V1 (2027-01-01) -------------------------------------
// 정원 오른쪽 위 전시대(여행자 인형 + 3칸 + 한 줄 메모)와 편집 시트를 담당합니다.
// · 실제 서버(RPC)는 get_my_garden_mannequin_v1 · set_my_garden_mannequin_v1 이 있을 때만 씁니다(mannequinServerReady).
// · SQL 적용 전·서버 미배포: 「전시 코너 준비 중이에요」만 보여 주고 저장 RPC 호출 0 · 가짜 저장 0.
// · ?mannequinPreview=1: DB 쓰기 없이 예시 전시 3칸 + 한 줄 메모 + 편집 시트 + 방문 카드 전시 코너를 체험합니다.
// · 일기(one_line·detail)·기분은 전시 어디에도 넣지 않습니다. (메모는 사용자가 직접 쓴 40자 이내 한 줄)
const MANNEQUIN_SLOT_INDEX = 1;
let mannequinPreviewMode = mannequinPreviewRequestedFromUrl();
let mannequinServerReady = false;
let mannequinDisplay = null;
let mannequinSheetOpen = false;
let mannequinDraft = null;
let mannequinDraftTouched = false;
let mannequinBusy = false;
let mannequinError = "";
let mannequinClearConfirming = false;
let mannequinReturnFocus = null;

function mannequinPreviewRequestedFromUrl() {
  const access = window.TODAYFOREST_QA_ACCESS;
  const value = access && typeof access.get === "function"
    ? access.get("mannequinPreview")
    : new URLSearchParams(window.location.search).get("mannequinPreview");
  return value === "1";
}

function mannequinPreviewRuntimeState() {
  return { serverReady: false, preview: true, display: mannequinPreviewSample() };
}

window.__todayForestMannequinReady = () => Boolean(mannequinServerReady && !mannequinPreviewMode);
window.__todayForestMannequinPreview = () => Boolean(mannequinPreviewMode);

function mannequinUiAllowed() {
  if (mannequinPreviewMode) return true;
  if (guestPreviewActive) return false;
  return Boolean(currentUser) && !isFirstDayQaMode() && !isTutorialSandboxPreview();
}

function mannequinOwnedCatalog() {
  const ownedKeys = new Set();
  if (mannequinPreviewMode) {
    MANNEQUIN_PREVIEW_OWNED_ITEM_KEYS.forEach((key) => ownedKeys.add(key));
  } else {
    (state.foundItems || []).forEach((item) => {
      if (item?.itemKey) ownedKeys.add(item.itemKey);
    });
  }
  return Object.keys(foundItemCatalog)
    .filter((key) => ownedKeys.has(key))
    .map((key) => ({ itemKey: key, name: foundItemCatalog[key].name, asset: foundItemCatalog[key].asset }));
}

function applyGardenMannequinState(result) {
  if (!result) return;
  mannequinServerReady = Boolean(result.serverReady);
  if (result.preview) mannequinPreviewMode = true;
  mannequinDisplay = result.display ? normalizeMannequinDisplay(result.display) : null;
}

function resetGardenMannequinState() {
  mannequinServerReady = false;
  mannequinDisplay = null;
  mannequinDraft = null;
  mannequinDraftTouched = false;
  mannequinBusy = false;
  mannequinError = "";
  mannequinClearConfirming = false;
  closeGardenMannequinSheet({ restoreFocus: false });
}

function resetGardenMannequinForSignedOut() {
  if (mannequinPreviewMode) {
    applyGardenMannequinState(mannequinPreviewRuntimeState());
    return;
  }
  resetGardenMannequinState();
}

function isMissingMannequinFunctionError(error) {
  const code = String(error?.code || "");
  const message = String(error?.message || "");
  return code === "PGRST202" || code === "42883" || code === "404" || code === "PGRST205"
    || /Could not find the function|schema cache|does not exist/i.test(message);
}

async function loadGardenMannequinState() {
  if (mannequinPreviewMode) return mannequinPreviewRuntimeState();
  if (!currentUser) return null;
  try {
    const { data, error } = await supabase.rpc("get_my_garden_mannequin_v1", { p_slot_index: MANNEQUIN_SLOT_INDEX });
    if (error) {
      if (isMissingMannequinFunctionError(error)) {
        console.warn("TodayForest mannequin display is not deployed yet — preparing state only:", error);
      } else {
        console.warn("TodayForest mannequin state load skipped:", error);
      }
      return { serverReady: false, display: null };
    }
    const row = Array.isArray(data) ? data[0] : data;
    if (!row || row.ok === false) return { serverReady: false, display: null };
    return { serverReady: true, display: row.display ? normalizeMannequinDisplay(row.display) : null };
  } catch (error) {
    console.warn("TodayForest mannequin state load failed:", error);
    return { serverReady: false, display: null };
  }
}

function mannequinStandHTML() {
  const stateKey = mannequinPreviewMode ? "preview" : (mannequinServerReady ? "ready" : "pending");
  const display = mannequinDisplay;
  const usable = stateKey !== "pending";
  const items = usable ? mannequinItemsFor(display, foundItemCatalog) : [];
  const slots = [];
  for (let index = 0; index < MANNEQUIN_SLOT_MAX; index += 1) {
    const item = items[index];
    slots.push(item
      ? `<span class="garden-display-slot has-item" title="${escapeAttr(item.name)}">${item.asset ? `<img src="${escapeAttr(item.asset)}" alt="" draggable="false" />` : ""}</span>`
      : `<span class="garden-display-slot is-empty" aria-hidden="true"><i>·</i></span>`);
  }
  const memo = usable ? String(display?.memo || "").trim() : "";
  const hearts = usable ? Math.max(0, Number(display?.cheerCount) || 0) : 0;
  let meta = "";
  if (stateKey === "pending") {
    meta = `<span class="tag">준비 중</span>`;
  } else if (stateKey === "preview") {
    meta = `<span class="hearts">💛 ${hearts}</span><span class="tag">미리보기</span>`;
  } else if (hearts > 0) {
    meta = `<span class="hearts">💛 ${hearts}</span><span class="tag">꾸미기</span>`;
  } else {
    meta = `<span class="tag">${items.length || memo ? "꾸미기" : "전시 꾸미기"}</span>`;
  }
  const memoHTML = memo ? `<span class="garden-display-memo">${escapeHTML(memo)}</span>` : "";
  return `
    <span class="garden-display-doll" aria-hidden="true"><img src="${MANNEQUIN_TRAVELER_ASSET}" alt="" draggable="false" /></span>
    <span class="garden-display-shelf" aria-hidden="true">${slots.join("")}</span>
    ${memoHTML}
    <span class="garden-display-meta">${meta}</span>
  `;
}

function renderGardenMannequinUI() {
  const stand = els.gardenDisplayStand;
  if (!stand) return;
  const allowed = mannequinUiAllowed();
  stand.hidden = !allowed;
  if (!allowed) {
    if (mannequinSheetOpen) closeGardenMannequinSheet({ restoreFocus: false });
    return;
  }
  const stateKey = mannequinPreviewMode ? "preview" : (mannequinServerReady ? "ready" : "pending");
  stand.dataset.standState = stateKey;
  stand.innerHTML = mannequinStandHTML();
  const hasDisplay = Boolean(mannequinDisplay && !mannequinDisplayIsEmpty(mannequinDisplay));
  const aria = stateKey === "pending"
    ? "내 전시대 · 전시 코너 준비 중"
    : (stateKey === "preview"
      ? "내 전시대 미리보기 열기"
      : (hasDisplay ? "내 전시대 꾸미기" : "내 전시대 꾸미기 · 아직 비어 있어요"));
  stand.setAttribute("aria-label", aria);
}

function mannequinSheetStageHTML(display) {
  const items = mannequinItemsFor(display, foundItemCatalog);
  const slots = [];
  for (let index = 0; index < MANNEQUIN_SLOT_MAX; index += 1) {
    const item = items[index];
    slots.push(item
      ? `<span class="mannequin-stage-slot has-item"><img src="${escapeAttr(item.asset)}" alt="" draggable="false" /><em>${escapeHTML(item.name)}</em></span>`
      : `<span class="mannequin-stage-slot is-empty" aria-hidden="true"><i>＋</i></span>`);
  }
  const memo = String(display?.memo || "").trim();
  const hearts = Math.max(0, Number(display?.cheerCount) || 0);
  return `
    <div class="mannequin-stage" data-mannequin-stage>
      <span class="mannequin-stage-doll" aria-hidden="true"><img src="${MANNEQUIN_TRAVELER_ASSET}" alt="" draggable="false" /></span>
      <div class="mannequin-stage-shelf">${slots.join("")}</div>
      <p class="mannequin-stage-memo${memo ? "" : " is-empty"}">${memo ? `“${escapeHTML(memo)}”` : "한 줄 메모를 남겨 보세요"}</p>
      <span class="mannequin-stage-hearts">💛 받은 응원 ${hearts}</span>
    </div>
  `;
}

function renderGardenMannequinSheet() {
  if (!els.gardenMannequinDialog || els.gardenMannequinDialog.hidden || !els.gardenMannequinContent) return;
  const pending = !mannequinPreviewMode && !mannequinServerReady;
  if (pending) {
    els.gardenMannequinContent.innerHTML = `
      <div class="mannequin-sheet-notice is-pending">
        <b>🪆 전시 코너 준비 중이에요</b>
        지금은 모습만 미리 볼 수 있어요. 전시대가 열리면 아끼는 장식 3개와 한 줄 메모를 올릴 수 있어요.
      </div>
      ${mannequinSheetStageHTML({ itemKeys: [], memo: "", cheerCount: 0 })}
      <p class="mannequin-privacy-note">준비가 끝나면 내 정원 오른쪽 위 전시대를 눌러 꾸밀 수 있어요.</p>
    `;
    return;
  }
  const draft = mannequinDraft || mannequinDraftFromDisplay(mannequinDisplay);
  const owned = mannequinOwnedCatalog();
  const selected = draft.itemKeys || [];
  const pickCards = owned.length
    ? owned.map((item) => {
      const slotPosition = selected.indexOf(item.itemKey);
      const isSelected = slotPosition >= 0;
      return `
        <button class="mannequin-pick${isSelected ? " is-selected" : ""}" type="button" data-mannequin-pick="${escapeAttr(item.itemKey)}" aria-pressed="${isSelected}" aria-label="${escapeAttr(`${item.name}${isSelected ? `, ${slotPosition + 1}번 칸에 전시 중` : ", 전시에 올리기"}`)}">
          <img src="${escapeAttr(item.asset)}" alt="" loading="lazy" decoding="async" draggable="false" />
          <b>${escapeHTML(item.name)}</b>
          ${isSelected ? `<span class="mannequin-pick-badge" aria-hidden="true">${slotPosition + 1}</span>` : ""}
        </button>
      `;
    }).join("")
    : `<p class="mannequin-pick-empty">아직 보유한 장식이 없어요. 매일 마음을 남기면 작은 장식이 찾아와요.</p>`;

  const shareDisplay = {
    ...draft,
    slotIndex: MANNEQUIN_SLOT_INDEX,
    cheerCount: Math.max(0, Number(mannequinDisplay?.cheerCount) || 0),
  };
  const ownerName = mannequinPreviewMode ? "숲지기" : (state.treeName || state.profileName || "나");
  const isPreview = mannequinPreviewMode;
  const shareHTML = mannequinCornerInnerHTML({
    ownerName,
    display: shareDisplay,
    isSelf: !isPreview,
    myCheeredToday: false,
    loggedIn: true,
    preview: isPreview,
    pending: false,
    catalog: foundItemCatalog,
  });
  const noticeHTML = isPreview
    ? `<div class="mannequin-sheet-notice is-preview"><b>미리보기 화면이에요</b>지금 보이는 전시와 저장은 체험용이에요. 실제로 저장되거나 응원이 보내지지 않아요.</div>`
    : "";
  const hasSavedDisplay = Boolean(mannequinDisplay && !mannequinDisplayIsEmpty(mannequinDisplay));
  const clearLabel = mannequinClearConfirming ? "정말 비울까요?" : "비우기";

  els.gardenMannequinContent.innerHTML = `
    ${noticeHTML}
    ${mannequinSheetStageHTML(shareDisplay)}
    <div class="mannequin-field-label"><span>🪆 전시할 장식</span><small>최대 ${MANNEQUIN_SLOT_MAX}칸 · 보유한 장식만</small></div>
    <div class="mannequin-pick-grid" role="group" aria-label="보유한 장식 고르기">${pickCards}</div>
    <div class="mannequin-field-label"><span>한 줄 메모</span><small>선택 · ${MANNEQUIN_MEMO_MAX}자 이내</small></div>
    <label class="mannequin-memo-wrap" for="mannequinMemoInput">
      <input class="mannequin-memo-input" id="mannequinMemoInput" type="text" maxlength="${MANNEQUIN_MEMO_MAX}" value="${escapeAttr(draft.memo || "")}" placeholder="예: 오늘 아끼는 세 가지를 모았어요" autocomplete="off" enterkeyhint="done" />
      <span class="mannequin-memo-count" id="mannequinMemoCount" aria-hidden="true">${mannequinMemoCounter(draft.memo || "")}</span>
    </label>
    <p class="mannequin-privacy-note">메모와 장식은 모두의 숲에서 다른 사람에게 보여요. 개인적인 이야기나 일기 내용은 적지 마세요.</p>
    <div class="mannequin-public-row">
      <span class="mannequin-public-copy">
        <b>${draft.isPublic === false ? "🔒 나만 보기" : "🌳 모두에게 공개"}</b>
        <small>${draft.isPublic === false ? "끄면 내 정원에서만 보여요. 모두의 숲 전시 코너에는 나타나지 않아요." : "켜면 모두의 숲 나무 카드의 전시 코너에서 다른 사람이 구경하고 응원할 수 있어요."}</small>
      </span>
      <label class="mannequin-switch" aria-label="전시 공개">
        <input type="checkbox" id="mannequinPublicToggle"${draft.isPublic !== false ? " checked" : ""} />
        <i aria-hidden="true"></i>
      </label>
    </div>
    <div class="mannequin-share-preview">
      <small>${isPreview ? "🪆 방문 카드에서 다른 사람에게 이렇게 보여요 (체험)" : "🪆 모두의 숲 방문 카드에서는 이렇게 보여요"}</small>
      ${shareHTML}
    </div>
    <p class="mannequin-error" id="mannequinError"${mannequinError ? "" : " hidden"}>${escapeHTML(mannequinError)}</p>
    <div class="mannequin-actions">
      <button class="mannequin-clear${mannequinClearConfirming ? " is-confirming" : ""}" id="mannequinClear" type="button"${hasSavedDisplay || isPreview ? "" : " hidden"}${mannequinBusy ? " disabled" : ""}>${clearLabel}</button>
      <button class="mannequin-save" id="mannequinSave" type="button"${mannequinBusy ? " disabled" : ""}>${mannequinBusy ? "저장 중…" : (isPreview ? "미리보기 저장 체험" : "전시 저장")}</button>
    </div>
  `;
}

function openGardenMannequinSheet() {
  if (!els.gardenMannequinDialog) return;
  if (!mannequinUiAllowed()) {
    showToast("카카오로 시작하면 내 정원에 전시대를 꾸밀 수 있어요.");
    return;
  }
  mannequinReturnFocus = document.activeElement;
  mannequinDraft = mannequinDraftFromDisplay(mannequinDisplay);
  mannequinDraftTouched = false;
  mannequinError = "";
  mannequinClearConfirming = false;
  mannequinBusy = false;
  mannequinSheetOpen = true;
  els.gardenMannequinDialog.hidden = false;
  document.body.classList.add("is-garden-mannequin-open");
  renderGardenMannequinSheet();
  window.requestAnimationFrame(() => els.gardenMannequinClose?.focus({ preventScroll: true }));
}

function closeGardenMannequinSheet({ restoreFocus = true } = {}) {
  mannequinSheetOpen = false;
  if (!els.gardenMannequinDialog || els.gardenMannequinDialog.hidden) return;
  els.gardenMannequinDialog.hidden = true;
  document.body.classList.remove("is-garden-mannequin-open");
  mannequinBusy = false;
  mannequinError = "";
  mannequinClearConfirming = false;
  if (restoreFocus && mannequinReturnFocus?.isConnected) mannequinReturnFocus.focus({ preventScroll: true });
  mannequinReturnFocus = null;
}

function handleMannequinSheetClick(event) {
  if (!els.gardenMannequinDialog) return;
  if (event.target === els.gardenMannequinDialog || event.target.closest("#gardenMannequinClose")) {
    if (!mannequinBusy) closeGardenMannequinSheet();
    return;
  }
  if (event.target.closest("[data-mannequin-cheer]")) {
    showToast(mannequinPreviewMode
      ? "미리보기라 실제 응원은 저장되지 않아요."
      : "전시에 대한 응원은 모두의 숲 나무 카드에서 남길 수 있어요 💛");
    return;
  }
  const pick = event.target.closest("[data-mannequin-pick]");
  if (pick) {
    if (mannequinBusy) return;
    const draft = mannequinDraft || mannequinDraftFromDisplay(mannequinDisplay);
    const result = mannequinToggleItem(draft.itemKeys, pick.dataset.mannequinPick);
    if (!result.changed && result.reason === "full") {
      showToast(`전시는 ${MANNEQUIN_SLOT_MAX}칸까지 올릴 수 있어요. 빼고 싶은 장식을 먼저 눌러 주세요.`, 3200);
      return;
    }
    if (!result.changed) return;
    mannequinDraft = { ...draft, itemKeys: result.keys };
    mannequinDraftTouched = true;
    mannequinError = "";
    mannequinClearConfirming = false;
    renderGardenMannequinSheet();
    return;
  }
  if (event.target.closest("#mannequinClear")) {
    if (mannequinBusy) return;
    if (!mannequinClearConfirming) {
      mannequinClearConfirming = true;
      renderGardenMannequinSheet();
      return;
    }
    void submitGardenMannequinSave({ title: "", memo: "", itemKeys: [], isPublic: mannequinDraft?.isPublic !== false, frameKey: MANNEQUIN_DEFAULT_FRAME }, { clearing: true });
    return;
  }
  if (event.target.closest("#mannequinSave")) {
    if (mannequinBusy) return;
    const draft = mannequinDraft || mannequinDraftFromDisplay(mannequinDisplay);
    void submitGardenMannequinSave(draft);
  }
}

function handleMannequinMemoInput(event) {
  if (event.target?.id !== "mannequinMemoInput") return;
  const draft = mannequinDraft || mannequinDraftFromDisplay(mannequinDisplay);
  const trimmed = mannequinTrimMemo(event.target.value);
  mannequinDraft = { ...draft, memo: trimmed };
  mannequinDraftTouched = true;
  mannequinError = "";
  const count = els.gardenMannequinContent?.querySelector("#mannequinMemoCount");
  if (count) count.textContent = mannequinMemoCounter(trimmed);
  const stageMemo = els.gardenMannequinContent?.querySelector("[data-mannequin-stage] .mannequin-stage-memo");
  if (stageMemo) {
    stageMemo.textContent = trimmed ? `“${trimmed}”` : "한 줄 메모를 남겨 보세요";
    stageMemo.classList.toggle("is-empty", !trimmed);
  }
  const shareCard = els.gardenMannequinContent?.querySelector(".mannequin-share-preview .mannequin-corner-card");
  if (shareCard) {
    let shareMemo = shareCard.querySelector(".mannequin-corner-memo");
    if (trimmed) {
      if (!shareMemo) {
        shareMemo = document.createElement("p");
        shareMemo.className = "mannequin-corner-memo";
        shareCard.insertBefore(shareMemo, shareCard.querySelector("[data-mannequin-cheer]"));
      }
      shareMemo.textContent = `“${trimmed}”`;
      shareMemo.hidden = false;
    } else if (shareMemo) {
      shareMemo.remove();
    }
  }
}

function handleMannequinPublicChange(event) {
  if (event.target?.id !== "mannequinPublicToggle") return;
  const draft = mannequinDraft || mannequinDraftFromDisplay(mannequinDisplay);
  mannequinDraft = { ...draft, isPublic: Boolean(event.target.checked) };
  mannequinDraftTouched = true;
  mannequinError = "";
  renderGardenMannequinSheet();
}

function mannequinDraftPayload(draft) {
  return {
    p_slot_index: MANNEQUIN_SLOT_INDEX,
    p_title: "",
    p_memo: mannequinTrimMemo(draft?.memo || ""),
    p_item_keys: (draft?.itemKeys || []).slice(0, MANNEQUIN_SLOT_MAX),
    p_frame_key: MANNEQUIN_DEFAULT_FRAME,
    p_is_public: draft?.isPublic !== false,
  };
}

function mannequinPreviewLocalDisplay(draft) {
  const base = mannequinDisplay ? normalizeMannequinDisplay(mannequinDisplay) : null;
  const itemKeys = (draft?.itemKeys || []).slice(0, MANNEQUIN_SLOT_MAX);
  const memo = mannequinTrimMemo(draft?.memo || "");
  if (!itemKeys.length && !memo.trim()) return null;
  return normalizeMannequinDisplay({
    ...(base || {}),
    slotIndex: MANNEQUIN_SLOT_INDEX,
    title: base?.title || "",
    memo,
    itemKeys,
    frameKey: MANNEQUIN_DEFAULT_FRAME,
    isPublic: draft?.isPublic !== false,
    cheerCount: base?.cheerCount || 0,
  });
}

function mannequinSaveErrorCopy(error) {
  const message = String(error?.message || "");
  if (isMissingMannequinFunctionError(error)) return { pending: true, text: "전시 코너 준비 중이에요. 곧 저장할 수 있어요." };
  if (message.includes("MEMO_TOO_LONG")) return { text: `한 줄 메모는 ${MANNEQUIN_MEMO_MAX}자까지 적을 수 있어요.` };
  if (message.includes("TITLE_TOO_LONG")) return { text: "전시 이름은 24자까지 적을 수 있어요." };
  if (message.includes("TOO_MANY_ITEMS")) return { text: `전시는 ${MANNEQUIN_SLOT_MAX}칸까지 올릴 수 있어요.` };
  if (message.includes("DUPLICATE_ITEM")) return { text: "같은 장식은 한 칸에만 올릴 수 있어요." };
  if (message.includes("ITEM_NOT_OWNED")) return { text: "내가 가진 장식만 전시할 수 있어요." };
  if (message.includes("FRAME_NOT_OWNED")) return { text: "아직 가지고 있지 않은 전시대 프레임이에요." };
  if (message.includes("NOT_AUTHENTICATED")) return { text: "로그인이 풀렸어요. 다시 로그인해 주세요." };
  return { text: "전시를 저장하지 못했어요. 잠시 후 다시 시도해 주세요." };
}

async function submitGardenMannequinSave(draft, { clearing = false } = {}) {
  if (mannequinBusy) return;
  const payload = mannequinDraftPayload(draft);
  if (payload.p_memo.length > MANNEQUIN_MEMO_MAX) {
    mannequinError = `한 줄 메모는 ${MANNEQUIN_MEMO_MAX}자까지 적을 수 있어요.`;
    renderGardenMannequinSheet();
    return;
  }
  if (mannequinPreviewMode) {
    mannequinDisplay = clearing ? null : mannequinPreviewLocalDisplay(draft);
    mannequinError = "";
    mannequinClearConfirming = false;
    renderGardenMannequinUI();
    renderGardenMannequinSheet();
    showToast("미리보기라 실제로는 저장되지 않아요.", 3200);
    return;
  }
  if (!mannequinServerReady || !currentUser) {
    mannequinError = "전시 코너 준비 중이에요. 곧 저장할 수 있어요.";
    renderGardenMannequinSheet();
    return;
  }
  mannequinBusy = true;
  mannequinError = "";
  mannequinClearConfirming = false;
  renderGardenMannequinSheet();
  try {
    const { data, error } = await supabase.rpc("set_my_garden_mannequin_v1", payload);
    if (error) {
      console.warn("TodayForest mannequin save skipped:", error);
      const copy = mannequinSaveErrorCopy(error);
      if (copy.pending) {
        mannequinServerReady = false;
        renderGardenMannequinUI();
      }
      mannequinError = copy.text;
      mannequinBusy = false;
      renderGardenMannequinSheet();
      return;
    }
    const row = Array.isArray(data) ? data[0] : data;
    if (!row || row.ok === false) {
      mannequinError = "전시를 저장하지 못했어요. 잠시 후 다시 시도해 주세요.";
      mannequinBusy = false;
      renderGardenMannequinSheet();
      return;
    }
    mannequinDisplay = row.display ? normalizeMannequinDisplay(row.display) : null;
    mannequinDraft = mannequinDraftFromDisplay(mannequinDisplay);
    mannequinDraftTouched = false;
    mannequinBusy = false;
    mannequinError = "";
    renderGardenMannequinUI();
    renderGardenMannequinSheet();
    trackTodayForestOperationalEvent("mannequin_save", {
      item_count: (mannequinDisplay?.itemKeys || []).length,
      is_public: mannequinDisplay?.isPublic !== false,
      cleared: Boolean(row.cleared || clearing),
    });
    showToast(row.cleared || clearing ? "전시대를 비웠어요." : "전시를 저장했어요 🪆", 3200);
  } catch (error) {
    console.warn("TodayForest mannequin save failed:", error);
    mannequinError = "전시를 저장하지 못했어요. 잠시 후 다시 시도해 주세요.";
    mannequinBusy = false;
    renderGardenMannequinSheet();
  }
}

function startMannequinPreview() {
  if (!mannequinPreviewMode) return;
  applyGardenMannequinState(mannequinPreviewRuntimeState());
  mannequinPreviewMode = true;
  window.setTimeout(() => {
    if (!mannequinPreviewMode) return;
    renderGardenMannequinUI();
    if (els.gardenMannequinDialog?.hidden) openGardenMannequinSheet();
  }, 420);
}

// 일일 보상 카드가 닫힌 뒤에야 새로 달성한 확정 선물을 확인시켜 줍니다(카드가 서로 겹치지 않게).
function requestDailyMilestoneSyncAfterReveal() {
  if (!dailyMilestoneUiAllowed()) return;
  const progress = currentDailyMilestoneProgress();
  if (!dailyMilestoneServerReady || !progress.claimable.length) {
    renderDailyMilestoneUI();
    return;
  }
  dailyMilestoneSyncPending = true;
}

function flushPendingDailyMilestoneSync() {
  if (!dailyMilestoneSyncPending) return;
  if (gardenDecorateMode) {
    window.setTimeout(flushPendingDailyMilestoneSync, 1200);
    return;
  }
  dailyMilestoneSyncPending = false;
  window.setTimeout(() => { void syncDailyMilestoneRewards({ announce: true }); }, 280);
}

async function refreshServerDecorationRecipeKeys({ rerender = false } = {}) {
  const keys = await loadServerDecorationRecipeKeys();
  if (!currentUser) return;
  if (keys) serverDecorationRecipeKeys = keys;
  if (!rerender) return;
  renderGardenGoalChip();
  if (!els.decorationRecipeDialog?.hidden) renderDecorationRecipeDialog();
}

function decorationRecipeSelection(recipe, items = state.foundItems || []) {
  const remaining = recipeInventoryItems(items);
  const selected = [];
  const requirements = [];

  (recipe?.ingredients || []).forEach((ingredient) => {
    const requested = Math.max(0, Number(ingredient.quantity) || 0);
    const availableBefore = remaining.filter((item) => item.itemKey === ingredient.itemKey).length;
    let used = 0;
    while (used < requested) {
      const index = remaining.findIndex((item) => item.itemKey === ingredient.itemKey);
      if (index < 0) break;
      const [item] = remaining.splice(index, 1);
      selected.push({ item, role: "required" });
      used += 1;
    }
    requirements.push({
      ...ingredient,
      requested,
      available: availableBefore,
      selected: used,
      missing: Math.max(0, requested - used),
      placed: recipePlacedCount(items, ingredient.itemKey),
    });
  });

  const flexibleRequested = Math.max(0, Number(recipe?.flexible?.quantity) || 0);
  const allowed = new Set(recipe?.flexible?.allowedItemKeys || []);
  const flexibleAvailableBefore = remaining.filter((item) => allowed.has(item.itemKey)).length;
  let flexibleSelected = 0;
  while (flexibleSelected < flexibleRequested) {
    const index = remaining.findIndex((item) => allowed.has(item.itemKey));
    if (index < 0) break;
    const [item] = remaining.splice(index, 1);
    selected.push({ item, role: "flexible" });
    flexibleSelected += 1;
  }

  const flexible = {
    requested: flexibleRequested,
    available: flexibleAvailableBefore,
    selected: flexibleSelected,
    missing: Math.max(0, flexibleRequested - flexibleSelected),
    placed: recipePlacedCount(items, allowed),
  };

  const canCraft = requirements.every((item) => item.missing === 0) && flexible.missing === 0;
  // 보관함에는 모자라지만 정원에 놓인 장식까지 합치면 충분한 경우 — 제작 버튼 대신 "보관함으로 옮기면 가능"으로 안내합니다.
  // (제작은 보관함 재료만 쓰므로 실제 가능 여부는 canCraft 그대로이고, 목표 칩의 ready 안내와 같은 기준입니다.)
  const needsMove = !canCraft && requirements.every((item) => item.missing <= item.placed) && flexible.missing <= flexible.placed;

  return {
    selected,
    requirements,
    flexible,
    canCraft,
    needsMove,
  };
}

function closeDecorationRecipeDialog({ restoreFocus = true } = {}) {
  if (!els.decorationRecipeDialog || els.decorationRecipeDialog.hidden) return;
  els.decorationRecipeDialog.hidden = true;
  document.body.classList.remove("is-garden-recipe-open");
  activeDecorationRecipeKey = "";
  if (restoreFocus && decorationRecipeReturnFocus?.isConnected) {
    decorationRecipeReturnFocus.focus({ preventScroll: true });
  }
  decorationRecipeReturnFocus = null;
}

function decorationRecipeIngredientHTML(itemKey, requested, available, missing = 0, placed = 0) {
  const catalogItem = foundItemCatalog[itemKey];
  if (!catalogItem) return "";
  const moveReady = missing > 0 && placed >= missing;
  return `
    <span class="garden-recipe-ingredient${missing ? " is-missing" : ""}${moveReady ? " is-move" : ""}">
      <img src="${escapeAttr(catalogItem.asset)}" alt="" />
      <span>${escapeHTML(catalogItem.name)} ${Math.min(available, requested)}/${requested}${moveReady ? ` · 정원 ${placed}` : ""}</span>
    </span>
  `;
}

function renderDecorationRecipeList() {
  return `
    <p class="garden-recipe-intro">보관함에 있는 일반 장식만 재료로 사용해요. 정원에 놓인 장식은 꾸미기에서 보관함으로 옮기면 재료가 돼요.</p>
    <div class="garden-recipe-list">
      ${DECORATION_RECIPE_CATALOG
        .filter((recipe) => recipe.enabled !== false)
        .slice()
        .sort((a, b) => Number(a.sortOrder || 0) - Number(b.sortOrder || 0))
        .map((recipe) => {
          const pending = !decorationRecipeAvailable(recipe);
          const selection = decorationRecipeSelection(recipe);
          const cardState = pending ? " is-pending" : selection.canCraft ? " is-ready" : selection.needsMove ? " is-move" : "";
          const badgeClass = pending ? " is-pending" : selection.canCraft ? "" : selection.needsMove ? " is-move" : " is-missing";
          const badgeText = pending ? "준비 중이에요" : selection.canCraft ? "만들 수 있어요" : selection.needsMove ? "보관함으로 옮기면 가능" : "재료 모으는 중";
          const moveNeeded = selection.requirements.reduce((sum, entry) => sum + Math.max(0, Math.min(entry.missing, entry.placed)), 0)
            + Math.max(0, Math.min(selection.flexible.missing, selection.flexible.placed));
          const prepareDisabled = pending || !selection.canCraft || decorationRecipeExchangeBusy;
          const prepareLabel = pending ? "곧 만날 수 있어요" : selection.canCraft ? "재료 확인하고 만들기" : selection.needsMove ? "보관함으로 옮기면 만들 수 있어요" : "재료가 더 필요해요";
          return `
            <article class="garden-recipe-card${cardState}">
              <span class="garden-recipe-result-art" aria-hidden="true">
                <img src="${escapeAttr(recipe.result.asset)}" alt="" />
              </span>
              <span class="garden-recipe-card-copy">
                <span class="garden-recipe-card-title">
                  <b>${escapeHTML(recipe.name)}</b>
                  <span class="garden-recipe-ready-badge${badgeClass}">${badgeText}</span>
                </span>
                <p class="garden-recipe-description">${escapeHTML(recipe.description)}</p>
                ${pending ? `<p class="garden-recipe-pending-note">지금 숲에 이 특별장식을 준비하고 있어요. 조금만 기다려 주세요.</p>` : `<span class="garden-recipe-ingredients">
                  ${selection.requirements.map((ingredient) => decorationRecipeIngredientHTML(
                    ingredient.itemKey,
                    ingredient.requested,
                    ingredient.available,
                    ingredient.missing,
                    ingredient.placed
                  )).join("")}
                  <span class="garden-recipe-ingredient is-flexible${selection.flexible.missing ? " is-missing" : ""}${selection.flexible.missing > 0 && selection.flexible.placed >= selection.flexible.missing ? " is-move" : ""}">
                    <span aria-hidden="true">🍃</span>
                    <span>아무 일반 장식 ${Math.min(selection.flexible.available, selection.flexible.requested)}/${selection.flexible.requested}${selection.flexible.missing > 0 && selection.flexible.placed > 0 ? ` · 정원 ${selection.flexible.placed}` : ""}</span>
                  </span>
                </span>
                ${selection.needsMove ? `<p class="garden-recipe-move-note">정원에 놓인 장식 ${moveNeeded}개를 정원 꾸미기에서 보관함으로 옮기면 바로 만들 수 있어요.</p>` : ""}`}
                <button class="garden-recipe-prepare" type="button" data-recipe-prepare="${escapeAttr(recipe.key)}"${prepareDisabled ? " disabled" : ""}>${prepareLabel}</button>
              </span>
            </article>
          `;
        }).join("")}
    </div>
  `;
}

function renderDecorationRecipeConfirmation(recipe) {
  const selection = decorationRecipeSelection(recipe);
  if (!selection.canCraft) {
    activeDecorationRecipeKey = "";
    return renderDecorationRecipeList();
  }

  return `
    <div class="garden-recipe-confirm">
      <div class="garden-recipe-confirm-result">
        <small>완성될 특별장식</small>
        <img src="${escapeAttr(recipe.result.asset)}" alt="" />
        <b>${escapeHTML(recipe.result.name)}</b>
      </div>
      <div class="garden-recipe-consume-box">
        <b>보관함에서 아래 장식 3개가 사용돼요.</b>
        <div class="garden-recipe-consume-list">
          ${selection.selected.map(({ item, role }) => {
            const catalogItem = foundItemCatalog[item.itemKey];
            return `
              <span class="garden-recipe-consume-item">
                <img src="${escapeAttr(catalogItem.asset)}" alt="" />
                <span>${escapeHTML(catalogItem.name)} 1개${role === "flexible" ? " · 자유 재료" : ""}</span>
              </span>
            `;
          }).join("")}
        </div>
      </div>
      <p class="garden-recipe-confirm-note">교환이 끝나면 특별장식은 보관함에 들어가요. 이후 정원 꾸미기에서 원하는 위치에 꺼낼 수 있어요.</p>
      <div class="garden-recipe-confirm-actions">
        <button class="garden-recipe-back" type="button" data-recipe-back${decorationRecipeExchangeBusy ? " disabled" : ""}>다시 보기</button>
        <button class="garden-recipe-exchange" type="button" data-recipe-exchange="${escapeAttr(recipe.key)}"${decorationRecipeExchangeBusy ? " disabled" : ""}>${decorationRecipeExchangeBusy ? "만드는 중…" : "특별장식 만들기"}</button>
      </div>
    </div>
  `;
}

function renderDecorationRecipeDialog() {
  if (!els.decorationRecipeDialog || els.decorationRecipeDialog.hidden || !els.decorationRecipeContent) return;
  const recipe = activeDecorationRecipeKey ? decorationRecipeByKey(activeDecorationRecipeKey) : null;
  els.decorationRecipeContent.innerHTML = recipe
    ? renderDecorationRecipeConfirmation(recipe)
    : renderDecorationRecipeList();
}

function openDecorationRecipeDialog({ recipeKey = "" } = {}) {
  if (!currentUser || isFirstDayQaMode() || isTutorialSandboxPreview()) {
    showToast(guestPreviewActive
      ? "카카오로 로그인하면 보관함 장식으로 특별장식을 만들 수 있어요."
      : "실제 정원에서 모은 장식으로 만들 수 있어요.");
    return;
  }
  if (!gardenDecorateMode || gardenDecorateSaving || !els.decorationRecipeDialog) return;
  if (gardenDecorateHasUnsavedChanges()) {
    showGardenDecorateNotice("바꾼 배치를 먼저 저장하거나 취소한 뒤 특별장식을 만들어 주세요.");
    return;
  }

  closeGardenInventoryManager({ restoreFocus: false });
  decorationRecipeReturnFocus = document.activeElement;
  const requestedRecipe = recipeKey ? decorationRecipeByKey(recipeKey) : null;
  activeDecorationRecipeKey = requestedRecipe && decorationRecipeAvailable(requestedRecipe) && decorationRecipeSelection(requestedRecipe).canCraft
    ? requestedRecipe.key
    : "";
  els.decorationRecipeDialog.hidden = false;
  document.body.classList.add("is-garden-recipe-open");
  renderDecorationRecipeDialog();
  window.requestAnimationFrame(() => els.decorationRecipeClose?.focus({ preventScroll: true }));
}

async function exchangeDecorationRecipe(recipeKey) {
  if (!currentUser || decorationRecipeExchangeBusy) return;
  const recipe = decorationRecipeByKey(recipeKey);
  const selection = decorationRecipeSelection(recipe);
  if (!recipe || !decorationRecipeAvailable(recipe) || !selection.canCraft) {
    activeDecorationRecipeKey = "";
    await refreshServerDecorationRecipeKeys({ rerender: true });
    renderDecorationRecipeDialog();
    showToast("보관함 재료가 달라졌어요. 다시 확인해 주세요.");
    return;
  }

  decorationRecipeExchangeBusy = true;
  renderDecorationRecipeDialog();
  const requestId = window.crypto?.randomUUID?.()
    || `recipe-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const { error } = await supabase.rpc("exchange_my_garden_decoration_recipe_v1", {
    p_recipe_key: recipe.key,
    p_client_request_id: requestId,
  });

  decorationRecipeExchangeBusy = false;
  if (error) {
    console.warn("TodayForest decoration recipe exchange failed:", error);
    renderDecorationRecipeDialog();
    const message = String(error.message || "");
    if (message.includes("사용할 수 없는 레시피")) {
      // 운영 DB에 아직 이 레시피 행이 없다는 뜻 → '준비 중' 카드로 바꿔 다시 보여 줍니다.
      activeDecorationRecipeKey = "";
      await refreshServerDecorationRecipeKeys({ rerender: true });
      renderDecorationRecipeDialog();
      showToast(`${recipe.name}은 아직 준비 중이에요. 곧 만날 수 있어요.`);
      return;
    }
    showToast(message.includes("not find the function") || message.includes("schema cache")
      ? "지금은 특별장식을 만들 수 없어요. 잠시 후 다시 시도해 주세요."
      : (message.includes("재료") ? "보관함 재료가 부족해요." : "특별장식을 만들지 못했어요. 잠시 후 다시 해주세요."));
    return;
  }

  trackTodayForestOperationalEvent("decoration_recipe_completed", {
    recipe_key: recipe.key,
    result_item_key: recipe.result.itemKey,
  });

  // 서버에서 재료 차감과 결과 지급이 한 번에 끝났으므로 최신 보관함을 다시 불러옵니다.
  selectedFoundItemId = null;
  gardenDecorateMode = false;
  gardenDecorateDraftPositions = new Map();
  gardenDecorateDraftStorage = new Map();
  gardenDecorateBaselinePositions = new Map();
  gardenDecorateBaselineStorage = new Map();
  await loadGardenState();
  renderAll();
  startGardenDecorateMode();
  activeDecorationRecipeKey = "";
  renderDecorationRecipeDialog();
  showToast(`${recipe.result.name}을 만들어 보관함에 넣었어요.`);
}

function handleDecorationRecipeDialogClick(event) {
  if (event.target === els.decorationRecipeDialog || event.target.closest("#decorationRecipeClose")) {
    if (!decorationRecipeExchangeBusy) closeDecorationRecipeDialog();
    return;
  }
  const prepare = event.target.closest("[data-recipe-prepare]");
  if (prepare) {
    activeDecorationRecipeKey = prepare.dataset.recipePrepare || "";
    renderDecorationRecipeDialog();
    return;
  }
  if (event.target.closest("[data-recipe-back]")) {
    activeDecorationRecipeKey = "";
    renderDecorationRecipeDialog();
    return;
  }
  const exchange = event.target.closest("[data-recipe-exchange]");
  if (exchange) void exchangeDecorationRecipe(exchange.dataset.recipeExchange);
}

// GARDEN NEXT GOAL CHIP V1 -------------------------------------------------
// 정원 화면의 작은 '다음 목표' 칩 하나로 첫 기록 → 재료 수집 → 특별장식 → 매일 기록을 안내합니다.
function gardenLoopRecordsCount() {
  if (guestPreviewActive) return (state.records || []).length;
  return Math.max((state.records || []).length, Number(state.growth || 0));
}

function currentGardenGoalChip() {
  // 맛보기에서는 "기록 → 반짝이 → 눌러서 장식 → 정원 꾸미기" 한 가지 목표만 차례로 안내합니다.
  if (guestPreviewActive) {
    if (!guestPreviewRecorded) {
      return { state: "first_record", icon: "🌱", text: "첫 마음 기록 남기고 첫 정원 장식 받기", shortLabel: "첫 마음 기록 남기기", action: "record" };
    }
    if (canDiscoverFoundItem()) {
      return { state: "sparkle", icon: "✨", text: "풀숲의 반짝이는 빛을 눌러 오늘의 장식 받기", shortLabel: "반짝이는 빛 눌러 받기", action: "sparkle" };
    }
    if ((state.foundItems || []).some((item) => foundItemCatalog[item.itemKey])) {
      return { state: "decorate", icon: "🌿", text: "정원 꾸미기로 오늘의 장식 옮겨보기", shortLabel: "정원 꾸미기로 옮겨보기", action: "decorate" };
    }
  }
  return computeGardenGoalChip({
    recordsCount: gardenLoopRecordsCount(),
    growth: Number(state.growth || 0),
    foundItems: state.foundItems || [],
    todayRecorded: guestPreviewActive ? guestPreviewRecorded : hasSavedToday(),
    heartFruitDays: HEART_FRUIT_COMPLETE_COUNT,
    itemNameFor: (itemKey) => foundItemCatalog[itemKey]?.name || itemKey,
    availableRecipeKeys: serverDecorationRecipeKeys,
  });
}

function renderGardenGoalChip() {
  if (!els.gardenGoalChip) return;
  const goal = currentGardenGoalChip();
  gardenGoalChipState = goal;
  els.gardenGoalChip.dataset.goalState = goal.state;
  if (els.gardenGoalChipIcon) els.gardenGoalChipIcon.textContent = goal.icon;
  // 좁은 폰(390px)에서 레시피 이름이 잘리지 않도록 칩에는 짧은 문구를, 읽어 주는 이름에는 전체 문구를 둡니다.
  if (els.gardenGoalChipText) els.gardenGoalChipText.textContent = goal.shortLabel || goal.text;
  const actionLabel = goal.action === "record"
    ? "마음 기록 열기"
    : goal.action === "records"
      ? "마음 기록 보기"
      : goal.action === "sparkle"
        ? "반짝이는 빛 받기"
        : goal.action === "decorate"
          ? "정원 꾸미기 시작"
          : goal.action === "craft"
            ? "특별장식 만들기 열기"
            : goal.action === "prepare"
              ? "정원 꾸미기로 재료 옮기기"
              : "특별장식 재료 확인하기";
  els.gardenGoalChip.setAttribute("aria-label", `${goal.text}${/[.!?]$/.test(goal.text) ? " " : ". "}${actionLabel}`);
  els.gardenGoalChip.hidden = false;
  renderDailyMilestoneUI();
}

function openGardenRecipeFromGoal(recipeKey, { confirm = false, prepare = false } = {}) {
  const recipe = decorationRecipeByKey(recipeKey) || null;
  if (!recipe) return;
  const foundItems = (state.foundItems || []).filter((item) => foundItemCatalog[item.itemKey]);
  if (!foundItems.length) {
    showToast("마음 기록을 남기면 정원에 작은 장식이 찾아와요.");
    return;
  }
  if (!gardenDecorateMode) startGardenDecorateMode();
  if (!gardenDecorateMode) return;
  els.gardenStage?.scrollIntoView({ block: "center", behavior: "smooth" });
  if (prepare) {
    showGardenDecorateNotice(`정원에 놓인 장식을 눌러 보관함에 넣으면 「${recipe.name}」을 만들 수 있어요.`, 4600);
    return;
  }
  openDecorationRecipeDialog({ recipeKey: confirm ? recipe.key : "" });
}

function handleGardenGoalChipClick() {
  const goal = gardenGoalChipState;
  if (!goal) return;
  if (guestPreviewActive) {
    if (goal.state === "first_record") {
      openGuestRecordSheet();
      return;
    }
    if (goal.state === "sparkle") {
      els.foundItemSparkle?.click();
      return;
    }
    if (goal.state === "decorate") {
      if (!gardenDecorateMode) startGardenDecorateMode();
      return;
    }
    showToast("카카오로 시작하면 모은 장식으로 「꽃빛 작은 들판」 특별장식을 만들 수 있어요.");
    return;
  }
  if (goal.action === "record") {
    $("#openRecord")?.click();
    return;
  }
  if (goal.action === "records") {
    $("#openRecords")?.click();
    return;
  }
  if (goal.action === "craft") {
    openGardenRecipeFromGoal(goal.recipeKey, { confirm: true });
    return;
  }
  if (goal.action === "prepare") {
    openGardenRecipeFromGoal(goal.recipeKey, { prepare: true });
    return;
  }
  if (canDiscoverFoundItem()) {
    showToast("반짝이는 곳을 눌러 오늘의 장식을 먼저 받아가요.");
    els.foundItemSparkle?.focus({ preventScroll: true });
    return;
  }
  if ((state.foundItems || []).some((item) => foundItemCatalog[item.itemKey])) {
    openGardenRecipeFromGoal(goal.recipeKey, { confirm: false });
    return;
  }
  showToast("마음 기록을 남기면 정원에 작은 장식이 찾아와요.");
}

function renderGardenDecorateControls(foundItems) {
  const hasAnyItems = foundItems.length > 0;
  if (!els.gardenDecorateControls) return;

  els.gardenDecorateControls.hidden = !hasAnyItems || !gardenDecorateMode;
  els.gardenStage?.classList.toggle("is-garden-decorating", gardenDecorateMode && hasAnyItems);
  els.foundItemsLayer?.classList.toggle("is-decorating", gardenDecorateMode && hasAnyItems);
  document.body.classList.toggle("is-garden-decorating", gardenDecorateMode && hasAnyItems);

  if (els.openGardenDecorate) {
    els.openGardenDecorate.hidden = false;
    els.openGardenDecorate.disabled = gardenDecorateSaving;
    els.openGardenDecorate.classList.toggle("is-active", gardenDecorateMode && hasAnyItems);
    els.openGardenDecorate.setAttribute("aria-pressed", gardenDecorateMode ? "true" : "false");
    els.openGardenDecorate.setAttribute(
      "aria-label",
      gardenDecorateMode ? "정원 꾸미기 진행 중" : "정원 꾸미기 시작"
    );
  }
  if (els.gardenDecorateEditActions) {
    els.gardenDecorateEditActions.classList.toggle("hidden", !gardenDecorateMode || !hasAnyItems);
  }
  if (els.gardenDecorateGuide) {
    const selected = selectedPlacedFoundItem(foundItems);
    els.gardenDecorateGuide.textContent = gardenDecorateSaving
      ? "정원 배치와 보관함을 저장하는 중이에요."
      : selected
        ? "선택한 작은 것을 옮기거나 보관함에 넣을 수 있어요."
        : "장식을 옮기거나 짧게 눌러 보관할 수 있어요. 저장 전까지는 임시 변경이에요.";
  }

  renderGardenDecorateSelectedAction(foundItems);
  renderGardenDecorateInventory(foundItems);
  renderGardenInventoryManager(foundItems);
}

function tutorialSandboxFoundItems() {
  if (!isTutorialSandboxPreview() || !tutorialSandbox.found) return [];
  // 첫날의 보상은 기존 장식 시스템과 같은 모양으로만 보이고, 실제 계정 장식에는 저장하지 않습니다.
  return [{
    id: 'tutorial-sandbox-pink-wildflower',
    recordId: 'tutorial-sandbox-record',
    itemKey: 'pink_wildflower',
    placementSlot: 'front_bed_left',
    foundAt: new Date().toISOString(),
  }];
}

function gardenDiscoveryHintCopy() {
  const day = guestPreviewActive ? 1 : Math.max(1, Number(state.growth || 0));
  const mood = primaryMood(todayGardenRecord()?.mood || "");
  if (day === 1) {
    return { kicker: "첫 마음 기록 기념! 🌼", text: `${mood.icon} 기분에 어울리는 첫 장식 받기` };
  }
  if (day === 2) return { kicker: "2일차 마음 기록! 🌿", text: "반짝이는 곳을 눌러 조합 재료 받기" };
  if (day === 3) return { kicker: "3일차 마음 기록! ✨", text: "반짝이는 곳을 눌러 오늘의 장식 받기" };
  return { kicker: "오늘 숲에서 작은 것을 찾았어요", text: "반짝이는 곳을 눌러보세요" };
}

// 기본 우체통(필수 고정) 및 배치 구역 제한 (2027-01-02)
const DEFAULT_MAILBOX_ID = "__default_forest_mailbox__";
const DEFAULT_MAILBOX_POS_KEY = "todayforest_default_mailbox_pos_v1";
const PLACEMENT_ZONES = Object.freeze({
  ground: { label: "땅·풀밭 구역", minY: 67, maxY: 91 },
  branch: { label: "나무·가지 구역", minY: 20, maxY: 64 },
  sky: { label: "하늘·공중 구역", minY: 8, maxY: 48 },
});
const ITEM_PLACEMENT_ZONE = Object.freeze({
  branch_letter: "branch",
  forest_ribbon: "branch",
  firefly_jar: "branch",
  tiny_squirrel: "branch",
});

function placementZoneForItemKey(itemKey) {
  const key = ITEM_PLACEMENT_ZONE[itemKey] || "ground";
  return { key, ...PLACEMENT_ZONES[key] };
}

function isMandatoryMailboxItem(item) {
  return Boolean(item && (item.isDefaultMailbox || item.itemKey === "crafted_forest_mailbox"));
}

function loadDefaultMailboxPosition() {
  try {
    const parsed = JSON.parse(localStorage.getItem(DEFAULT_MAILBOX_POS_KEY) || "null");
    if (parsed && Number.isFinite(Number(parsed.x)) && Number.isFinite(Number(parsed.y))) {
      return {
        x: clamp(Number(parsed.x), 8, 92),
        y: clamp(Number(parsed.y), PLACEMENT_ZONES.ground.minY, PLACEMENT_ZONES.ground.maxY),
        isUserPlaced: Boolean(parsed.isUserPlaced),
      };
    }
  } catch {}
  return null;
}

function saveDefaultMailboxPosition(pos, isUserPlaced = true) {
  if (!pos || !Number.isFinite(Number(pos.x)) || !Number.isFinite(Number(pos.y))) return;
  try {
    localStorage.setItem(
      DEFAULT_MAILBOX_POS_KEY,
      JSON.stringify({
        x: roundedFoundItemPosition(pos.x),
        y: roundedFoundItemPosition(pos.y),
        isUserPlaced: Boolean(isUserPlaced),
      })
    );
  } catch {}
}

// 바닥 소품(밟고 지나는 평면 소품만 겹침 허용)과 충돌 반경(%)
const LOW_PROFILE_DECOR_KEYS = new Set([
  "stone_stepping",
  "leafy_pile",
]);

function collisionRadiusForItemKey(itemKey) {
  if (itemKey === "crafted_forest_mailbox") return { rx: 19, ry: 12 };
  if (String(itemKey || "").startsWith("crafted_")) return { rx: 16, ry: 10 };
  if (itemKey === "pink_wildflower" || itemKey === "white_daisies") return { rx: 8.5, ry: 6 };
  return { rx: 11, ry: 7.5 };
}

function effectiveItemPosition(item) {
  const draft = gardenDecorateDraftPositions.get(item.id);
  if (draft && Number.isFinite(draft.x) && Number.isFinite(draft.y)) return draft;
  const saved = savedFoundItemPosition(item);
  if (saved && Number.isFinite(saved.x) && Number.isFinite(saved.y)) return saved;
  const display = foundItemDisplayPosition(item);
  if (display && Number.isFinite(display.x) && Number.isFinite(display.y)) return display;
  return { x: 50, y: 74 };
}

function isPositionOverlapping(itemId, itemKey, pos, existingItems) {
  if (LOW_PROFILE_DECOR_KEYS.has(itemKey)) return false;
  const zoneA = placementZoneForItemKey(itemKey).key;
  const radA = collisionRadiusForItemKey(itemKey);
  for (const other of existingItems) {
    if (String(other.id) === String(itemId)) continue;
    if (LOW_PROFILE_DECOR_KEYS.has(other.itemKey)) continue;
    if (placementZoneForItemKey(other.itemKey).key !== zoneA) continue;
    const otherPos = effectiveItemPosition(other);
    const radB = collisionRadiusForItemKey(other.itemKey);
    const dx = (pos.x - otherPos.x) / (radA.rx + radB.rx);
    const dy = (pos.y - otherPos.y) / (radA.ry + radB.ry);
    if (dx * dx + dy * dy < 0.92) return true;
  }
  return false;
}

function isInsideReservedGroundZone(x, y) {
  // 나무 기둥 중앙 및 왼쪽 아래 마음 열매 바구니(80) 보호 구역
  if (x >= 40 && x <= 60 && y < 76) return true;
  if (x <= 24 && y >= 78) return true;
  return false;
}

function findSmartClearSpot(itemId, itemKey, existingItems, preferred = null) {
  const zone = placementZoneForItemKey(itemKey);
  const candidates = [];
  if (preferred && (zone.key !== "ground" || !isInsideReservedGroundZone(preferred.x, preferred.y))) {
    candidates.push(preferred);
  }
  // 보기 좋은 양옆·앞쪽 풀밭 후보를 우선 배치하고 격자로 빈자리를 탐색
  const xs = [16, 84, 28, 72, 36, 64, 22, 78, 50];
  const ys = [71, 76, 81, 86, 68, 90].filter((y) => y >= zone.minY && y <= zone.maxY);
  if (zone.key !== "ground") {
    ys.length = 0;
    for (let y = zone.minY + 4; y <= zone.maxY - 4; y += 8) ys.push(y);
  }
  for (const y of ys) {
    for (const x of xs) {
      if (zone.key === "ground" && isInsideReservedGroundZone(x, y)) continue;
      candidates.push({ x, y });
    }
  }
  // 1순위: 완전히 겹치지 않는 가장 가까운(또는 우선) 자리
  let bestFree = null;
  let bestFreeDist = Infinity;
  const ref = preferred || { x: 20, y: 72 };
  for (const c of candidates) {
    const pos = { x: clamp(c.x, 12, 88), y: clamp(c.y, zone.minY, zone.maxY) };
    if (zone.key === "ground" && isInsideReservedGroundZone(pos.x, pos.y)) continue;
    if (!isPositionOverlapping(itemId, itemKey, pos, existingItems)) {
      const d = Math.hypot(pos.x - ref.x, (pos.y - ref.y) * 1.4);
      if (d < bestFreeDist) {
        bestFreeDist = d;
        bestFree = pos;
      }
    }
  }
  if (bestFree) return bestFree;
  // 2순위: 모든 후보가 빡빡하면 다른 장식과의 최소 거리가 가장 큰 자리 선택
  let bestFar = ref;
  let maxMinDist = -1;
  for (const c of candidates) {
    const pos = { x: clamp(c.x, 12, 88), y: clamp(c.y, zone.minY, zone.maxY) };
    let minD = Infinity;
    for (const other of existingItems) {
      if (String(other.id) === String(itemId)) continue;
      const op = effectiveItemPosition(other);
      minD = Math.min(minD, Math.hypot(pos.x - op.x, (pos.y - op.y) * 1.4));
    }
    if (minD > maxMinDist) {
      maxMinDist = minD;
      bestFar = pos;
    }
  }
  return bestFar;
}

function depthZIndexForY(yPercent, item) {
  const base = Number.isFinite(Number(yPercent)) ? Math.round(Number(yPercent) * 10) : 700;
  const boost = isMandatoryMailboxItem(item) ? 4 : 0;
  return 100 + clamp(base, 0, 1000) + boost;
}

function ensureZoneGuideOverlay() {
  const world = els.gardenWorld;
  if (!world) return null;
  let el = world.querySelector("#gardenZoneOverlay");
  if (!el) {
    el = document.createElement("div");
    el.id = "gardenZoneOverlay";
    el.className = "garden-zone-overlay hidden";
    world.appendChild(el);
  }
  return el;
}

function showZoneGuideForItem(itemKey) {
  const overlay = ensureZoneGuideOverlay();
  if (!overlay) return;
  const zone = placementZoneForItemKey(itemKey);
  overlay.style.top = `${zone.minY}%`;
  overlay.style.height = `${zone.maxY - zone.minY}%`;
  overlay.dataset.zone = zone.key;
  overlay.innerHTML = `<span>${escapeHTML(zone.label)}에 놓을 수 있어요</span>`;
  overlay.classList.remove("hidden");
}

function hideZoneGuideOverlay() {
  const overlay = els.gardenWorld?.querySelector("#gardenZoneOverlay");
  if (overlay) overlay.classList.add("hidden");
}

function defaultMailboxFallbackItem(existingItems) {
  const placed = placedFoundItems(existingItems);
  const hasPlacedMailbox = placed.some((entry) => entry.itemKey === "crafted_forest_mailbox");
  if (hasPlacedMailbox) return null;
  const saved = loadDefaultMailboxPosition();
  const preferred = saved?.isUserPlaced ? { x: saved.x, y: saved.y } : { x: 22, y: 74 };
  const pos =
    saved?.isUserPlaced && !isPositionOverlapping(DEFAULT_MAILBOX_ID, "crafted_forest_mailbox", preferred, placed)
      ? preferred
      : findSmartClearSpot(DEFAULT_MAILBOX_ID, "crafted_forest_mailbox", placed, preferred);
  return {
    id: DEFAULT_MAILBOX_ID,
    itemKey: "crafted_forest_mailbox",
    placementSlot: "front_bed_right",
    storageState: FOUND_ITEM_STORAGE.PLACED,
    positionX: pos.x,
    positionY: pos.y,
    isDefaultMailbox: true,
  };
}

function renderFoundItems() {
  if (!els.foundItemsLayer || !els.foundItemSparkle) return;

  // animalPreview에서는 사용자의 실제 배치 데이터를 읽어도 화면에는 그리지 않습니다.
  // 상태·좌표·DB는 그대로 두고, 검수 화면에서만 대상 방문자와 기본 정원 배경을 분리해 봅니다.
  const isCleanAnimalPreview = isAnimalPreviewMode();
  // 숲친구 안부 편지 답장 선물은 이 기기(localStorage)에만 남는 장식이라 화면에만 함께 그립니다.
  const letterGiftItems = isCleanAnimalPreview
    ? []
    : (window.TodayForestAnimalLetters?.getRewardFoundItems?.() || []);
  const baseFoundItems = isCleanAnimalPreview
    ? []
    : [...(state.foundItems || []), ...tutorialSandboxFoundItems(), ...letterGiftItems]
      .filter((item) => foundItemCatalog[item.itemKey]);
  const defaultMailbox = isCleanAnimalPreview ? null : defaultMailboxFallbackItem(baseFoundItems);
  const allFoundItems = defaultMailbox ? [...baseFoundItems, defaultMailbox] : baseFoundItems;
  const foundItems = placedFoundItems(allFoundItems);
  els.foundItemsLayer.innerHTML = foundItems.map((item) => {
    const catalogItem = foundItemCatalog[item.itemKey];
    const position = foundItemDisplayPosition(item);
    const positionClass = position ? " has-custom-position" : "";
    const giftClass = item.isLetterGift ? " is-letter-gift" : "";
    const mailboxClass = isMandatoryMailboxItem(item) ? " is-mandatory-mailbox" : "";
    const zone = placementZoneForItemKey(item.itemKey);
    const depthZ = depthZIndexForY(position?.y ?? 72, item);
    const baseStyle = foundItemPositionStyle(item);
    const depthStyle = baseStyle
      ? baseStyle.replace('"', `"z-index:${depthZ}; `)
      : ` style="z-index:${depthZ};"`;
    return `
      <div class="found-item found-item-${escapeAttr(item.placementSlot)}${positionClass}${giftClass}${mailboxClass}${String(item.id) === String(selectedFoundItemId) ? " is-selected" : ""}" data-found-item-id="${escapeAttr(item.id)}" data-found-item="${escapeAttr(item.itemKey)}" data-placement-zone="${escapeAttr(zone.key)}"${item.isLetterGift ? ' data-letter-gift="1"' : ""}${item.isDefaultMailbox ? ' data-default-mailbox="1"' : ""} aria-label="${escapeAttr(catalogItem.name)}"${depthStyle}>
        <img src="${escapeAttr(catalogItem.asset)}" alt="" draggable="false" />
      </div>
    `;
  }).join("");

  // 편지 선물은 꾸미기·조합 재료 대상이 아니므로 기존 장식 관리에서 제외합니다.
  renderGardenDecorateControls(allFoundItems.filter((item) => !item.isLetterGift));
  renderGardenGoalChip();
  renderGardenBeanUI();
  renderGardenMannequinUI();

  const canDiscover = !isCleanAnimalPreview && canDiscoverFoundItem();
  const shouldShowDiscoveryGuide = !gardenDecorateMode && canDiscover;
  els.foundItemSparkle.hidden = !shouldShowDiscoveryGuide;
  if (els.foundItemHint) els.foundItemHint.hidden = !shouldShowDiscoveryGuide;
  if (shouldShowDiscoveryGuide) {
    const hintCopy = gardenDiscoveryHintCopy();
    if (els.foundItemHintKicker) els.foundItemHintKicker.textContent = hintCopy.kicker;
    if (els.foundItemHintText) els.foundItemHintText.textContent = hintCopy.text;
  }
  els.foundItemSparkle.setAttribute(
    "aria-label",
    canDiscover ? "풀숲에서 반짝이는 작은 것 찾기" : "오늘의 작은 것을 모두 찾았어요"
  );
  if (shouldShowDiscoveryGuide && els.foundItemHint) {
    els.foundItemSparkle.setAttribute("aria-describedby", "foundItemHint");
  } else {
    els.foundItemSparkle.removeAttribute("aria-describedby");
  }
}

function showGardenDecorateNotice(message, duration = 2200) {
  window.clearTimeout(gardenDecorateNoticeTimer);
  if (!gardenDecorateMode || !els.gardenDecorateGuide) {
    showToast(message, duration);
    return;
  }

  els.gardenDecorateGuide.textContent = message;
  els.gardenDecorateGuide.classList.remove("is-notice");
  void els.gardenDecorateGuide.offsetWidth;
  els.gardenDecorateGuide.classList.add("is-notice");

  gardenDecorateNoticeTimer = window.setTimeout(() => {
    if (!gardenDecorateMode) return;
    els.gardenDecorateGuide.classList.remove("is-notice");
    renderGardenDecorateControls(state.foundItems || []);
  }, duration);
}

function startGardenDecorateMode() {
  const foundItems = (state.foundItems || []).filter((item) => foundItemCatalog[item.itemKey]);
  if (gardenDecorateSaving) return;
  if (!foundItems.length) {
    showToast("꾸밀 작은 것을 먼저 찾아보세요.");
    return;
  }
  if (gardenDecorateMode) {
    showToast("지금 정원을 꾸미고 있어요.");
    return;
  }

  closeGardenInventoryManager({ restoreFocus: false });
  gardenDecorateDraftPositions = new Map();
  gardenDecorateDraftStorage = new Map(
    foundItems.map((item) => [item.id, normalizedFoundItemStorageState(item.storageState)])
  );
  gardenDecorateBaselineStorage = new Map(gardenDecorateDraftStorage);
  gardenDecorateBaselinePositions = new Map();
  selectedFoundItemId = null;
  gardenDecorateMode = true;
  renderFoundItems();

  placedFoundItems(foundItems).forEach((item) => {
    const element = els.foundItemsLayer?.querySelector(`[data-found-item-id="${CSS.escape(String(item.id))}"]`);
    const visiblePosition = gardenWorldPositionForFoundItemElement(element);
    if (!visiblePosition) return;
    gardenDecorateDraftPositions.set(item.id, visiblePosition);
    applyFoundItemDraftPosition(element, visiblePosition);
  });
  gardenDecorateBaselinePositions = new Map(
    [...gardenDecorateDraftPositions.entries()].map(([id, position]) => [id, { ...position }])
  );

  showGardenDecorateNotice("장식을 옮기거나 눌러 보관함에 넣어보세요.");
}

function releaseFoundItemPointer(pointerId) {
  if (!Number.isFinite(pointerId) || !els.foundItemsLayer) return;
  try {
    if (els.foundItemsLayer.hasPointerCapture?.(pointerId)) {
      els.foundItemsLayer.releasePointerCapture(pointerId);
    }
  } catch (error) {
    // 브라우저가 이미 포인터를 정리한 경우에는 조용히 넘어갑니다.
  }
}

function autoArrangeOverlappingItems() {
  if (!gardenDecorateMode || gardenDecorateSaving) return;
  const placed = placedFoundItems(state.foundItems || []);
  const solids = placed.filter((item) => !LOW_PROFILE_DECOR_KEYS.has(item.itemKey));
  // 우체통과 큰 제작 장식이 자리를 먼저 지키고, 겹치는 나머지 장식만 옆 빈자리로 이동
  solids.sort((a, b) => {
    const score = (it) => (isMandatoryMailboxItem(it) ? 3 : String(it.itemKey || "").startsWith("crafted_") ? 2 : 1);
    return score(b) - score(a);
  });
  const settled = [];
  let movedCount = 0;
  for (const item of solids) {
    const current = effectiveItemPosition(item);
    const zone = placementZoneForItemKey(item.itemKey);
    const outOfZone =
      current.y < zone.minY ||
      current.y > zone.maxY ||
      (zone.key === "ground" && isInsideReservedGroundZone(current.x, current.y));
    const overlaps = outOfZone || isPositionOverlapping(item.id, item.itemKey, current, settled);
    if (overlaps) {
      const clearPos = findSmartClearSpot(item.id, item.itemKey, settled, current);
      gardenDecorateDraftPositions.set(item.id, {
        x: roundedFoundItemPosition(clearPos.x),
        y: roundedFoundItemPosition(clearPos.y),
      });
      if (item.id === DEFAULT_MAILBOX_ID) {
        saveDefaultMailboxPosition(clearPos, true);
      }
      settled.push({ ...item, positionX: clearPos.x, positionY: clearPos.y });
      movedCount += 1;
    } else {
      settled.push({ ...item, positionX: current.x, positionY: current.y });
    }
  }
  renderFoundItems();
  if (movedCount === 0) {
    showGardenDecorateNotice("겹쳐 있는 장식이 없어요. 지금 배치 깔끔해요!");
  } else {
    showGardenDecorateNotice(`겹친 장식 ${movedCount}개를 빈자리로 옮겼어요. 마음에 들면 배치 저장!`);
  }
}

function cancelGardenDecorateMode() {
  if (gardenDecorateSaving) return;
  if (activeFoundItemDrag) {
    activeFoundItemDrag.element.classList.remove("is-moving");
    releaseFoundItemPointer(activeFoundItemDrag.pointerId);
  }
  activeFoundItemDrag = null;
  closeGardenInventoryManager({ restoreFocus: false });
  closeDecorationRecipeDialog({ restoreFocus: false });
  selectedFoundItemId = null;
  gardenDecorateMode = false;
  gardenDecorateDraftPositions = new Map();
  gardenDecorateDraftStorage = new Map();
  gardenDecorateBaselinePositions = new Map();
  gardenDecorateBaselineStorage = new Map();
  renderFoundItems();
  showToast("바꾸기 전 배치로 돌아왔어요.");
}

function applyFoundItemDraftPosition(element, position) {
  if (!element || !position) return;
  element.classList.add("has-custom-position");
  element.style.setProperty("--found-item-x", `${position.x}%`);
  element.style.setProperty("--found-item-y", `${position.y}%`);
  const boost = element.classList.contains("is-mandatory-mailbox") ? 4 : 0;
  element.style.zIndex = String(100 + clamp(Math.round(position.y * 10), 0, 1000) + boost);
}

function beginFoundItemDrag(event) {
  // 마우스는 왼쪽 버튼만, 터치는 pointerdown 한 번으로 바로 잡을 수 있게 합니다.
  if (!gardenDecorateMode || gardenDecorateSaving) return;
  if (event.pointerType === "mouse" && event.button !== 0) return;

  const element = event.target.closest(".found-item[data-found-item-id]");
  if (!element || !els.gardenWorld?.contains(element)) return;

  const worldRect = els.gardenWorld.getBoundingClientRect();
  const itemRect = element.getBoundingClientRect();
  if (!worldRect.width || !worldRect.height || !itemRect.width || !itemRect.height) return;

  event.preventDefault();
  const itemId = element.dataset.foundItemId;
  const itemKey = element.dataset.foundItem || "";
  if (!itemId) return;

  // 이전 드래그가 남아 있으면 먼저 조용히 정리합니다.
  if (activeFoundItemDrag) {
    activeFoundItemDrag.element.classList.remove("is-moving");
    releaseFoundItemPointer(activeFoundItemDrag.pointerId);
  }

  const currentPosition = gardenWorldPositionForFoundItemElement(element);
  if (currentPosition) {
    gardenDecorateDraftPositions.set(itemId, currentPosition);
    applyFoundItemDraftPosition(element, currentPosition);
  }

  activeFoundItemDrag = {
    pointerId: event.pointerId,
    itemId,
    itemKey,
    zone: placementZoneForItemKey(itemKey),
    element,
    itemWidth: itemRect.width,
    itemHeight: itemRect.height,
    pointerOffsetX: event.clientX - (itemRect.left + (itemRect.width / 2)),
    pointerOffsetY: event.clientY - itemRect.top,
    startClientX: event.clientX,
    startClientY: event.clientY,
    moved: false,
  };

  showZoneGuideForItem(itemKey);
  element.classList.add("is-moving");
  // 확대·축소되는 내부 정원에서도 포인터가 장식 밖으로 벗어나지 않도록
  // 레이어가 포인터를 계속 붙잡고, 이동·종료는 window에서 추적합니다.
  try {
    els.foundItemsLayer?.setPointerCapture?.(event.pointerId);
  } catch (error) {
    // Pointer Capture를 지원하지 않는 브라우저도 window 이벤트로 계속 동작합니다.
  }
}

function moveFoundItemDrag(event) {
  const drag = activeFoundItemDrag;
  if (!drag || drag.pointerId !== event.pointerId) return;
  event.preventDefault();
  if (!drag.moved) {
    const movedDistance = Math.hypot(event.clientX - drag.startClientX, event.clientY - drag.startClientY);
    if (movedDistance < 4) return;
    drag.moved = true;
  }

  // 화면 회전·브라우저 UI 변화가 있어도 현재 내부 정원 실제 크기를 기준으로 계산합니다.
  const worldRect = els.gardenWorld?.getBoundingClientRect();
  if (!worldRect?.width || !worldRect?.height) return;

  const halfWidth = drag.itemWidth / 2;
  const centerX = clamp(
    event.clientX - worldRect.left - drag.pointerOffsetX,
    halfWidth,
    worldRect.width - halfWidth
  );
  const topY = clamp(
    event.clientY - worldRect.top - drag.pointerOffsetY,
    0,
    Math.max(0, worldRect.height - drag.itemHeight)
  );
  const rawYPercent = (topY / worldRect.height) * 100;
  const zone = drag.zone || placementZoneForItemKey(drag.itemKey);
  const clampedYPercent = clamp(rawYPercent, zone.minY, zone.maxY);
  const position = {
    x: roundedFoundItemPosition((centerX / worldRect.width) * 100),
    y: roundedFoundItemPosition(clampedYPercent),
  };

  gardenDecorateDraftPositions.set(drag.itemId, position);
  if (drag.itemId === DEFAULT_MAILBOX_ID) {
    saveDefaultMailboxPosition(position, true);
  }
  const allPlacedNow = placedFoundItems(state.foundItems || []);
  const overlaps = isPositionOverlapping(drag.itemId, drag.itemKey, position, allPlacedNow);
  drag.element.classList.toggle("is-overlapping", overlaps);
  applyFoundItemDraftPosition(drag.element, position);
}

function endFoundItemDrag(event) {
  const drag = activeFoundItemDrag;
  if (!drag || (event && drag.pointerId !== event.pointerId)) return;
  hideZoneGuideOverlay();
  drag.element.classList.remove("is-overlapping");
  if (drag.moved) {
    const curPos = gardenDecorateDraftPositions.get(drag.itemId);
    const allPlacedNow = placedFoundItems(state.foundItems || []);
    if (curPos && isPositionOverlapping(drag.itemId, drag.itemKey, curPos, allPlacedNow)) {
      const clearPos = findSmartClearSpot(drag.itemId, drag.itemKey, allPlacedNow, curPos);
      gardenDecorateDraftPositions.set(drag.itemId, clearPos);
      if (drag.itemId === DEFAULT_MAILBOX_ID) {
        saveDefaultMailboxPosition(clearPos, true);
      }
      applyFoundItemDraftPosition(drag.element, clearPos);
      showGardenDecorateNotice("다른 장식과 겹쳐서 바로 옆 빈자리로 옮겼어요.");
    }
  }
  const selectedByTap = !drag.moved ? drag.itemId : null;
  drag.element.classList.remove("is-moving");
  releaseFoundItemPointer(drag.pointerId);
  activeFoundItemDrag = null;
  if (selectedByTap) {
    selectedFoundItemId = selectedByTap;
    renderFoundItems();
  }
}

function changeFoundItemDraftStorage(itemId, nextStorageState) {
  if (!gardenDecorateMode || gardenDecorateSaving) return;
  if (String(itemId) === DEFAULT_MAILBOX_ID) {
    showGardenDecorateNotice("숲 우체통은 편지를 받는 필수 공간이라 보관함에 넣을 수 없어요. 이동만 가능해요.");
    return;
  }
  const item = (state.foundItems || []).find((entry) => String(entry.id) === String(itemId));
  if (!item || !foundItemCatalog[item.itemKey]) return;

  const nextState = normalizedFoundItemStorageState(nextStorageState);
  if (nextState === FOUND_ITEM_STORAGE.INVENTORY && isMandatoryMailboxItem(item)) {
    showGardenDecorateNotice("숲 우체통은 편지를 받는 필수 공간이라 보관함에 넣을 수 없어요. 이동만 가능해요.");
    return;
  }
  gardenDecorateDraftStorage.set(item.id, nextState);
  selectedFoundItemId = nextState === FOUND_ITEM_STORAGE.PLACED ? item.id : null;
  renderFoundItems();

  const catalogItem = foundItemCatalog[item.itemKey];
  showGardenDecorateNotice(nextState === FOUND_ITEM_STORAGE.INVENTORY
    ? `${catalogItem.name}을 보관함에 잠시 넣었어요.`
    : `${catalogItem.name}을 정원에 다시 꺼냈어요.`);
}

function handleGardenDecorateActionClick(event) {
  const storeButton = event.target.closest("[data-decorate-store-item-id]");
  if (!storeButton) return;
  changeFoundItemDraftStorage(storeButton.dataset.decorateStoreItemId, FOUND_ITEM_STORAGE.INVENTORY);
}

function handleGardenInventoryClick(event) {
  const groupButton = event.target.closest("[data-inventory-item-key]");
  if (!groupButton) return;
  openGardenInventoryManager(groupButton.dataset.inventoryItemKey, groupButton);
}

function handleGardenInventoryManagerClick(event) {
  if (event.target === els.gardenInventoryManager) {
    closeGardenInventoryManager();
    return;
  }
  if (event.target.closest("#gardenInventoryManagerClose")) {
    closeGardenInventoryManager();
    return;
  }
  if (event.target.closest("#gardenInventoryPlaceOne")) {
    placeGardenInventoryItems(activeGardenInventoryItemKey, 1);
    return;
  }
  if (event.target.closest("#gardenInventoryOpenMulti")) {
    setGardenInventoryMultiOpen(!gardenInventoryMultiOpen);
    return;
  }
  if (event.target.closest("#gardenInventoryQuantityMinus")) {
    adjustGardenInventoryQuantity(-1);
    return;
  }
  if (event.target.closest("#gardenInventoryQuantityPlus")) {
    adjustGardenInventoryQuantity(1);
    return;
  }
  if (event.target.closest("#gardenInventoryPlaceMany")) {
    placeGardenInventoryItems(activeGardenInventoryItemKey, gardenInventoryMultiQuantity);
    return;
  }
  if (event.target.closest("#gardenInventoryExchangeBean")) {
    openGardenInventoryExchangeConfirm();
    return;
  }
  if (event.target.closest("#gardenInventoryExchangeCancel")) {
    gardenInventoryExchangeConfirming = false;
    renderGardenInventoryManager(state.foundItems || []);
    return;
  }
  if (event.target.closest("#gardenInventoryExchangeOk")) {
    void confirmGardenInventoryExchange();
  }
}

async function saveGardenDecorateMode() {
  if (isFirstDayQaMode()) {
    cancelGardenDecorateMode();
    showToast("신규 첫날 QA에서는 장식 배치를 서버에 저장하지 않아요.");
    return;
  }
  if (guestPreviewActive) {
    // 맛보기: 서버에 저장하지 않고 이 화면의 맛보기 정원에만 배치를 반영합니다(DB 쓰기 0).
    if (!gardenDecorateMode || gardenDecorateSaving) return;
    state.foundItems = (state.foundItems || []).map((item) => {
      if (!foundItemCatalog[item.itemKey]) return item;
      const position = gardenDecorateDraftPositions.get(item.id) || savedFoundItemPosition(item);
      return {
        ...item,
        storageState: normalizedFoundItemStorageState(
          gardenDecorateDraftStorage.get(item.id) || item.storageState
        ),
        positionX: position?.x ?? item.positionX,
        positionY: position?.y ?? item.positionY,
      };
    });
    activeFoundItemDrag = null;
    closeGardenInventoryManager({ restoreFocus: false });
    closeDecorationRecipeDialog({ restoreFocus: false });
    selectedFoundItemId = null;
    gardenDecorateMode = false;
    gardenDecorateDraftPositions = new Map();
    gardenDecorateDraftStorage = new Map();
    gardenDecorateBaselinePositions = new Map();
    gardenDecorateBaselineStorage = new Map();
    renderFoundItems();
    showToast("맛보기 정원에 배치해 보았어요. 카카오로 시작하면 내 정원에 남는 배치가 돼요.", 4200);
    return;
  }
  if (!currentUser || !gardenDecorateMode || gardenDecorateSaving) return;

  const items = (state.foundItems || []).filter((item) => foundItemCatalog[item.itemKey]);
  const layoutItems = items.map((item) => {
    const position = gardenDecorateDraftPositions.get(item.id) || savedFoundItemPosition(item);
    return {
      id: item.id,
      storage_state: normalizedFoundItemStorageState(
        gardenDecorateDraftStorage.get(item.id) || item.storageState
      ),
      position_x: position?.x ?? null,
      position_y: position?.y ?? null,
    };
  });

  if (!layoutItems.length) {
    cancelGardenDecorateMode();
    return;
  }

  gardenDecorateSaving = true;
  if (els.saveGardenDecorate) {
    els.saveGardenDecorate.disabled = true;
    els.saveGardenDecorate.textContent = "저장 중";
  }
  renderGardenDecorateControls(items);

  const { error } = await supabase.rpc("save_my_garden_dev_found_item_layout_v2", { p_items: layoutItems });

  gardenDecorateSaving = false;
  if (els.saveGardenDecorate) {
    els.saveGardenDecorate.disabled = false;
    els.saveGardenDecorate.textContent = "배치 저장";
  }

  if (error) {
    renderGardenDecorateControls(items);
    showToast("보관함과 배치를 저장하지 못했어요. 잠시 후 다시 시도해 주세요.");
    console.warn("TodayForest garden inventory layout save failed:", error);
    return;
  }

  const savedById = new Map(layoutItems.map((item) => [String(item.id), item]));
  state.foundItems = (state.foundItems || []).map((item) => {
    const saved = savedById.get(String(item.id));
    if (!saved) return item;
    return {
      ...item,
      storageState: normalizedFoundItemStorageState(saved.storage_state),
      positionX: saved.position_x ?? item.positionX,
      positionY: saved.position_y ?? item.positionY,
    };
  });

  activeFoundItemDrag = null;
  closeGardenInventoryManager({ restoreFocus: false });
  closeDecorationRecipeDialog({ restoreFocus: false });
  selectedFoundItemId = null;
  gardenDecorateMode = false;
  gardenDecorateDraftPositions = new Map();
  gardenDecorateDraftStorage = new Map();
  gardenDecorateBaselinePositions = new Map();
  gardenDecorateBaselineStorage = new Map();
  renderFoundItems();
  showToast("정원 배치와 보관함을 저장했어요.");
}

function hideFoundItemRewardReveal() {
  if (foundItemRewardRevealTimer) window.clearTimeout(foundItemRewardRevealTimer);
  foundItemRewardRevealTimer = null;
  foundItemRewardRevealRecipe = null;
  document.body.classList.remove("is-reward-reveal-open");
  els.foundItemRewardReveal?.classList.remove("is-visible");
  if (!els.foundItemRewardReveal) return;
  window.setTimeout(() => {
    if (!els.foundItemRewardReveal?.classList.contains("is-visible")) {
      els.foundItemRewardReveal.hidden = true;
    }
    flushPendingDailyMilestoneSync();
  }, 280);
}

function withKoreanObjectParticle(word) {
  const text = String(word || "").trim();
  const last = text.slice(-1);
  const code = last.charCodeAt(0);
  const hasBatchim = code >= 0xAC00 && code <= 0xD7A3 && (code - 0xAC00) % 28 !== 0;
  return `${text}${hasBatchim ? "을" : "를"}`;
}

function handleFoundItemRewardActionClick() {
  const item = foundItemRewardRevealItem;
  const wasGuest = foundItemRewardRevealGuest || guestPreviewActive;
  hideFoundItemRewardReveal();
  if (wasGuest && !guestPreviewActive) {
    // 맛보기 체험이 이미 끝난 뒤라면 같은 동선을 로그인으로 이어 줍니다.
    stopGuestPreview({ showAuth: false });
    void beginKakaoLogin();
    return;
  }
  if (gardenTutorialPhase) hideGardenTutorial({ keepPhase: false });
  if (!item) return;
  const owned = (state.foundItems || []).find((entry) => String(entry.id) === String(item.id));
  if (!owned) return;
  if (!gardenDecorateMode) startGardenDecorateMode();
  if (!gardenDecorateMode) return;
  selectedFoundItemId = owned.id;
  renderFoundItems();
  els.gardenStage?.scrollIntoView({ block: "center", behavior: "smooth" });
  showGardenDecorateNotice(`${withKoreanObjectParticle(foundItemCatalog[owned.itemKey]?.name || "장식")} 선택했어요. 끌어서 자리를 옮기거나 눌러 보관함에 넣을 수 있어요.`, 3600);
}

// 보상 카드의 레시피 한 줄 안내를 눌렀을 때 한 번에 이어 줍니다.
// - craft: 꾸미기 모드로 들어가 해당 레시피 확인(재료 3개 → 특별장식 만들기) 화면을 엽니다.
// - prepare: 꾸미기 모드로 들어가 "정원에 놓인 장식을 눌러 보관함에 넣으면…" 안내를 띄웁니다.
function handleFoundItemRewardRecipeActionClick() {
  const hint = foundItemRewardRevealRecipe;
  const wasGuest = foundItemRewardRevealGuest || guestPreviewActive;
  hideFoundItemRewardReveal();
  if (wasGuest) return;
  if (!hint?.recipeKey || (hint.action !== "craft" && hint.action !== "prepare")) return;
  if (gardenTutorialPhase) hideGardenTutorial({ keepPhase: false });
  if (hint.action === "craft") {
    openGardenRecipeFromGoal(hint.recipeKey, { confirm: true });
    return;
  }
  openGardenRecipeFromGoal(hint.recipeKey, { prepare: true });
}

function showFoundItemRewardReveal(item, {
  alreadyOwnedSameType = false,
  guest = false,
  dayNumber = 0,
  moodValue = "",
  milestoneDays = 0,
  milestoneBatchCount = 0,
} = {}) {
  const catalogItem = foundItemCatalog[item?.itemKey];
  if (!catalogItem || !els.foundItemRewardReveal) return;
  const milestone = milestoneDays ? dailyMilestoneForDays(milestoneDays) : null;
  const isMilestoneReward = Boolean(milestone);

  // 보상 카드가 열리면 그 위를 가리던 이전 토스트(맛보기 안내 등)를 즉시 닫습니다.
  hideToast();
  document.body.classList.add("is-reward-reveal-open");

  if (foundItemRewardRevealTimer) window.clearTimeout(foundItemRewardRevealTimer);
  foundItemRewardRevealItem = { id: item.id, itemKey: item.itemKey };
  foundItemRewardRevealGuest = Boolean(guest);
  const day = guest ? 1 : Math.max(1, Number(dayNumber || state.growth || 1));
  const isLoopReward = day >= 1 && day <= 3;
  const mood = primaryMood(moodValue || todayGardenRecord()?.mood || state.records?.[0]?.mood || "");
  const moodMatched = moodDecorationPreferences(mood.key).includes(item.itemKey);
  els.foundItemRewardReveal.hidden = false;
  els.foundItemRewardReveal.classList.remove("is-visible", "is-inventory", "is-placed", "has-action");
  els.foundItemRewardReveal.classList.add(
    normalizedFoundItemStorageState(item.storageState) === FOUND_ITEM_STORAGE.INVENTORY
      ? "is-inventory"
      : "is-placed"
  );
  if (els.foundItemRewardImage) {
    els.foundItemRewardImage.src = catalogItem.asset;
    els.foundItemRewardImage.alt = "";
  }
  if (els.foundItemRewardName) els.foundItemRewardName.textContent = catalogItem.name;

  // 새 장식을 받은 날은 첫 3일이든 그 이후든 언제나 카드에서 「정원 꾸미기로 확인하기」로
  // 바로 이어지게 합니다. 첫 3일은 기념 문구를, 그 이후는 일반 발견 문구를 씁니다.
  els.foundItemRewardReveal.classList.add("has-action");
  if (els.foundItemRewardBadge) {
    els.foundItemRewardBadge.hidden = !isMilestoneReward;
    els.foundItemRewardBadge.textContent = isMilestoneReward ? `🏅 ${milestone.badge}` : "";
  }
  if (els.foundItemRewardKicker) {
    els.foundItemRewardKicker.textContent = isMilestoneReward
      ? (milestoneBatchCount > 1 ? `기다린 확정 선물 ${milestoneBatchCount}개가 도착했어요 ✨` : "기다린 확정 선물이 도착했어요 ✨")
      : isLoopReward
      ? (day === 1 ? "첫 마음 기록 기념! 🌼" : day === 2 ? "2일차 마음 기록 보상 🌿" : "3일차 마음 기록 보상 ✨")
      : "숲에서 작은 것을 찾았어요";
  }
  if (els.foundItemRewardDetail) {
    if (isMilestoneReward) {
      els.foundItemRewardDetail.textContent = milestone.cardDetail;
    } else if (isLoopReward) {
      els.foundItemRewardDetail.textContent = day === 1
        ? (moodMatched
          ? `${mood.icon} 오늘의 '${mood.label}' 마음에 어울리는 「${catalogItem.name}」이 ${guest ? "맛보기 정원에" : "정원에"} 피어났어요.`
          : `「${catalogItem.name}」이 ${guest ? "맛보기 정원에" : "정원에"} 피어났어요.`)
        : (moodMatched
          ? `${mood.icon} 오늘의 '${mood.label}' 마음에 어울리는 작은 것이에요.`
          : catalogItem.detail);
    } else {
      els.foundItemRewardDetail.textContent = catalogItem.detail;
    }
  }
  if (els.foundItemRewardActions) els.foundItemRewardActions.hidden = false;
  if (els.foundItemRewardAction) els.foundItemRewardAction.textContent = "정원 꾸미기로 확인하기";
  if (els.foundItemRewardDestination) {
    els.foundItemRewardDestination.textContent = alreadyOwnedSameType
      ? "이미 만난 작은 것이라 보관함에 하나 더 넣었어요. 조합 재료로 쓸 수 있어요."
      : normalizedFoundItemStorageState(item.storageState) === FOUND_ITEM_STORAGE.INVENTORY
        ? "보관함에 소중히 넣어두었어요."
        : isMilestoneReward
          ? "확정 선물이 정원에 새 자리를 잡았어요."
          : "새로운 작은 것이 정원에 자리를 잡았어요.";
  }

  // 매일 받는 장식이 "다음에 뭘 만들 수 있는지"로 이어지도록 보상 카드에 레시피 한 줄을 붙입니다.
  // 보관함 재료만으로 바로 만들 수 있으면 탭 한 번으로 그 레시피 확인 화면을,
  // 정원에 놓인 장식까지 모이면 꾸미기에서 보관함으로 넣는 안내를 엽니다.
  const isGuestReward = Boolean(guest) || guestPreviewActive;
  const recipeHint = computeRewardRecipeHint({
    foundItems: state.foundItems || [],
    receivedItemKey: item.itemKey,
    receivedStorageState: normalizedFoundItemStorageState(item.storageState),
    guest: isGuestReward,
    availableRecipeKeys: serverDecorationRecipeKeys,
  });
  foundItemRewardRevealRecipe = recipeHint;
  const recipeActionable = Boolean(recipeHint?.recipeKey)
    && (recipeHint.action === "craft" || recipeHint.action === "prepare")
    && !isGuestReward;
  if (els.foundItemRewardRecipeNote) {
    els.foundItemRewardRecipeNote.hidden = true;
    els.foundItemRewardRecipeNote.textContent = "";
  }
  if (els.foundItemRewardRecipeAction) {
    els.foundItemRewardRecipeAction.hidden = true;
    els.foundItemRewardRecipeAction.textContent = "";
    delete els.foundItemRewardRecipeAction.dataset.recipeAction;
    delete els.foundItemRewardRecipeAction.dataset.recipeKey;
    els.foundItemRewardRecipeAction.removeAttribute("aria-label");
  }
  if (recipeActionable && els.foundItemRewardRecipeAction) {
    els.foundItemRewardRecipeAction.hidden = false;
    els.foundItemRewardRecipeAction.textContent = `${recipeHint.icon} ${recipeHint.text}`;
    els.foundItemRewardRecipeAction.dataset.recipeAction = recipeHint.action;
    els.foundItemRewardRecipeAction.dataset.recipeKey = recipeHint.recipeKey;
    els.foundItemRewardRecipeAction.setAttribute(
      "aria-label",
      `${recipeHint.text} · ${recipeHint.action === "craft" ? "특별장식 만들기 열기" : "정원 꾸미기에서 보관함에 넣기"}`
    );
  } else if (recipeHint?.text && els.foundItemRewardRecipeNote) {
    els.foundItemRewardRecipeNote.hidden = false;
    els.foundItemRewardRecipeNote.textContent = `${recipeHint.icon} ${recipeHint.text}`;
  }

  // 🫘 숲콩: 오늘 첫 기록 보상으로 받은 숲콩을 보상 카드에 한 줄로 붙입니다(한 번만 표시).
  if (els.foundItemRewardBeanNote) {
    let beanNote = "";
    if (!isGuestReward && beanShopLastDailyAward) {
      const award = beanShopLastDailyAward;
      const parts = [];
      if (award.daily > 0) parts.push(`숲콩 +${award.daily}`);
      (award.milestones || []).forEach((entry) => parts.push(`${entry.days}일 보너스 +${entry.amount}`));
      if (parts.length) beanNote = `🫘 ${parts.join(" · ")} · 지금 ${award.balance}`;
      beanShopLastDailyAward = null;
    }
    els.foundItemRewardBeanNote.hidden = !beanNote;
    els.foundItemRewardBeanNote.textContent = beanNote;
  }

  // A안: 3·7·14·30일 확정 선물까지 남은 날을 보상 카드 아래에 한 줄로 붙입니다.
  if (els.foundItemRewardMilestoneNote) {
    const milestoneNote = isGuestReward
      ? ""
      : dailyMilestoneNoteCopy(currentDailyMilestoneProgress(), { serverReady: dailyMilestoneServerReady });
    els.foundItemRewardMilestoneNote.hidden = !milestoneNote;
    els.foundItemRewardMilestoneNote.textContent = milestoneNote;
  }

  void els.foundItemRewardReveal.offsetWidth;
  els.foundItemRewardReveal.classList.add("is-visible");
  // 꾸미기로 이어지는 버튼이 있는 카드라, 손님이 읽고 누를 시간을 넉넉히 둡니다.
  foundItemRewardRevealTimer = window.setTimeout(() => hideFoundItemRewardReveal(), guest ? 12000 : 9000);
}

async function claimFoundItem() {
  if (isFirstDayQaMode()) {
    const record = todayGardenRecord();
    if (!record || foundItemForRecord(record.id)) return;
    const item = {
      id: `first-day-qa-found-${record.id}`,
      recordId: record.id,
      itemKey: "pink_wildflower",
      placementSlot: "front_bed_left",
      foundAt: new Date().toISOString(),
    };
    state.foundItems.push(item);
    renderFoundItems();
    showFirstWalkCompletion({ foundItemId: item.id, itemKey: item.itemKey });
    renderFirstDayQaToolbar();
    return;
  }

  if (isTutorialSandboxPreview()) {
    if (!tutorialSandbox.recorded || tutorialSandbox.found) return;
    tutorialSandbox.found = true;
    const sandboxFoundItemId = "tutorial-sandbox-pink-wildflower";
    renderFoundItems();
    // 마지막 카드를 가리는 토스트 대신, 발견한 들꽃 자체를 잠시 바라보게 합니다.
    showFirstWalkCompletion({ foundItemId: sandboxFoundItemId, itemKey: "pink_wildflower" });
    return;
  }

  if (guestPreviewActive) {
    // 맛보기: 반짝이를 누르면 기분에 어울리는 장식 1개가 메모리 속 맛보기 정원에 피어납니다(DB 쓰기 0).
    const record = todayGardenRecord();
    if (!record || foundItemForRecord(record.id)) return;
    const guestItem = guestFoundItemFromMood();
    state.foundItems = [
      ...(state.foundItems || []).filter((item) => String(item.id) !== guestItem.id),
      guestItem,
    ];
    renderFoundItems();
    showFoundItemRewardReveal(guestItem, { guest: true, moodValue: guestPreviewMood || record.mood || "good" });
    return;
  }

  if (!currentUser) return;
  const record = todayGardenRecord();
  if (!record || foundItemForRecord(record.id)) return;

  els.foundItemSparkle.disabled = true;
  const { data, error } = await supabase.rpc("claim_garden_dev_found_item", { p_record_id: record.id });
  els.foundItemSparkle.disabled = false;

  if (error) {
    showToast(databaseErrorMessage(error));
    return;
  }

  const claimed = Array.isArray(data) ? data[0] : data;
  if (!claimed?.item_key || !foundItemCatalog[claimed.item_key]) {
    // SQL 반영 전이거나 서버가 오늘의 장식을 고르지 못한 경우입니다.
    renderFoundItems();
    showToast("오늘의 작은 것을 아직 찾지 못했어요. 잠시 뒤 다시 해주세요.");
    return;
  }

  const wasFirstWalkDiscovery = gardenTutorialPhase === "discovery" && firstDiscoveryGuideIsAvailable();
  const alreadyOwnedSameType = (state.foundItems || []).some(
    (item) => item.itemKey === claimed.item_key && String(item.id) !== String(claimed.id)
  );
  // 새 종류는 정원에 바로 놓고, 이미 가진 종류의 중복 발견은 보관함에 쌓습니다.
  // SQL V3 적용 전에도 같은 화면 규칙을 유지하도록 현재 보유 상태를 대체값으로 사용합니다.
  const claimedStorageState = claimed.storage_state
    ? normalizedFoundItemStorageState(claimed.storage_state)
    : (alreadyOwnedSameType ? FOUND_ITEM_STORAGE.INVENTORY : FOUND_ITEM_STORAGE.PLACED);
  const nextItem = {
    id: claimed.id,
    recordId: record.id,
    itemKey: claimed.item_key,
    placementSlot: claimed.placement_slot,
    positionX: claimed.position_x,
    positionY: claimed.position_y,
    storageState: claimedStorageState,
    foundAt: claimed.found_at,
  };
  const existingIndex = (state.foundItems || []).findIndex((item) => item.recordId === nextItem.recordId);
  if (existingIndex >= 0) state.foundItems.splice(existingIndex, 1, nextItem);
  else state.foundItems.push(nextItem);

  renderFoundItems();
  if (wasFirstWalkDiscovery) {
    trackTodayForestOperationalEvent("onboarding_first_discovery_completed", { item_key: nextItem.itemKey });
    trackTodayForestOperationalEvent("onboarding_completed", { completion: "first_discovery" });
    // 첫 산책의 끝은 별도 토스트 없이 마무리 카드가 맡아, 발견의 여운을 남깁니다.
    showFirstWalkCompletion({ foundItemId: nextItem.id, itemKey: nextItem.itemKey });
    return;
  }
  renderFirstWalkTutorial();
  showFoundItemRewardReveal(nextItem, { alreadyOwnedSameType });
  // 오늘 기록으로 3·7·14·30일 확정 선물에 새로 닿았으면, 이 카드가 닫힌 뒤에 확인시켜 줍니다.
  requestDailyMilestoneSyncAfterReveal();
}

function updateTodayRecordAction() {
  const action = $("#openRecord");
  const label = action?.querySelector("span:last-child");
  // 미리보기에서는 실제 오늘 기록 여부 대신 가상 산책의 진행 상태만 보여줍니다.
  const savedToday = isTutorialSandboxPreview() ? tutorialSandbox.recorded : hasSavedToday();
  if (!action || !label) return;
  action.classList.toggle("record-complete", savedToday);
  action.setAttribute("aria-label", savedToday ? "오늘 마음 기록 완료" : "마음 남기기");
  action.setAttribute("aria-disabled", String(savedToday));
  label.textContent = savedToday ? "오늘 마음 완료" : "마음 남기기";
}

function stableHash(value) {
  let hash = 2166136261;
  for (const character of String(value || "")) {
    hash ^= character.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function previewWeatherFromUrl() {
  // 개발 화면 검수용: ?weatherPreview=sun / wind / rain 을 붙인 경우에만 임시로 날씨를 고정합니다.
  const preview = new URL(window.location.href).searchParams.get("weatherPreview");
  return weatherOptions.find((weather) => weather.className === preview) || null;
}

function weatherForGarden(gardenId, dateKey = seoulDateKey()) {
  const preview = previewWeatherFromUrl();
  if (preview) return preview;

  // 정원 ID + 한국 날짜를 조합해, 그 정원만의 오늘 날씨를 안정적으로 정합니다.
  // 0~5: 맑음(60%), 6~7: 바람(20%), 8~9: 비(20%)
  const roll = stableHash(`${gardenId || "guest"}:${dateKey || "today"}`) % 10;
  if (roll < 6) return weatherOptions[0];
  if (roll < 8) return weatherOptions[1];
  return weatherOptions[2];
}

function currentWeather() {
  return weatherForGarden(currentUser?.id || "guest");
}

// GARDEN TIME ATMOSPHERE V1 ------------------------------------------------
// KST 시간대에 따라 정원 배경에 은은한 빛 레이어를 적용합니다.
// 아침(06~10) · 낮(10~17) · 노을(17~20) · 밤(20~06) 네 가지이며 CSS만으로 가볍게 그립니다.
const GARDEN_TIME_SLOTS = Object.freeze([
  { key: "morning", label: "아침", icon: "🌅", range: "06~10시" },
  { key: "day", label: "낮", icon: "☀️", range: "10~17시" },
  { key: "sunset", label: "노을", icon: "🌇", range: "17~20시" },
  { key: "night", label: "밤", icon: "🌙", range: "20~6시" },
]);
const GARDEN_TIME_SLOT_KEYS = GARDEN_TIME_SLOTS.map((slot) => slot.key);

function kstHourFor(value = new Date()) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return 0;
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Seoul",
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const hour = Number(parts.find((part) => part.type === "hour")?.value || 0);
  return hour === 24 ? 0 : hour;
}

function gardenTimeSlotFor(value = new Date()) {
  const hour = kstHourFor(value);
  if (hour >= 6 && hour < 10) return "morning";
  if (hour >= 10 && hour < 17) return "day";
  if (hour >= 17 && hour < 20) return "sunset";
  return "night";
}

function gardenTimeSlotMeta(key = "day") {
  return GARDEN_TIME_SLOTS.find((slot) => slot.key === key) || GARDEN_TIME_SLOTS[1];
}

function previewTimeOfDayFromUrl() {
  // 개발 화면 검수용: ?timePreview=morning / day / sunset / night 으로만 시간대를 고정합니다.
  const value = new URL(window.location.href).searchParams.get("timePreview") || "";
  return GARDEN_TIME_SLOT_KEYS.includes(value) ? value : "";
}

function applyGardenTimeAtmosphere(stage = els.gardenStage, date = new Date()) {
  if (!stage) return "";
  const slot = previewTimeOfDayFromUrl() || gardenTimeSlotFor(date);
  if (stage.dataset.timeOfDay !== slot) {
    stage.dataset.timeOfDay = slot;
    stage.dispatchEvent(new CustomEvent("todayforest:garden-time-changed", {
      detail: { slot, ...gardenTimeSlotMeta(slot) },
    }));
  }
  return slot;
}

function seededRandom(seedValue) {
  let seed = stableHash(seedValue || "rain-seed") || 1;
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function buildRainScene(layer, seedKey) {
  if (!layer) return;

  const rainSeed = String(seedKey || "guest-rain");
  const stageHeight = Math.max(420, Math.round(layer.getBoundingClientRect().height || layer.clientHeight || 520));
  const sceneKey = `${rainSeed}:${stageHeight}`;
  if (layer.dataset.rainSceneKey === sceneKey && layer.childElementCount > 0) return;

  const random = seededRandom(sceneKey);
  const fragment = document.createDocumentFragment();
  const dropCount = 20;

  layer.innerHTML = "";
  layer.dataset.rainSceneKey = sceneKey;

  for (let index = 0; index < dropCount; index += 1) {
    const x = 5 + random() * 90;
    const duration = 1.45 + random() * 0.72;
    const delay = -(random() * duration);
    const impactY = Math.round(stageHeight * (0.67 + random() * 0.18));
    const travel = impactY + 42;
    const length = 18 + random() * 12;
    const alpha = 0.45 + random() * 0.20;
    const drift = -1.5 + random() * 3;
    const splashScale = 0.88 + random() * 0.28;

    const dropItem = document.createElement("span");
    dropItem.className = "rain-drop-item";
    dropItem.style.setProperty("--x", `${x.toFixed(2)}%`);
    dropItem.style.setProperty("--delay", `${delay.toFixed(2)}s`);
    dropItem.style.setProperty("--duration", `${duration.toFixed(2)}s`);
    dropItem.style.setProperty("--travel", `${travel}px`);
    dropItem.style.setProperty("--length", `${length.toFixed(1)}px`);
    dropItem.style.setProperty("--alpha", alpha.toFixed(2));
    dropItem.style.setProperty("--drift", `${drift.toFixed(1)}px`);

    const drop = document.createElement("span");
    drop.className = "rain-drop";
    dropItem.appendChild(drop);

    const splashItem = document.createElement("span");
    splashItem.className = "rain-splash-item";
    splashItem.style.setProperty("--x", `${x.toFixed(2)}%`);
    splashItem.style.setProperty("--impact-y", `${impactY}px`);
    splashItem.style.setProperty("--duration", `${duration.toFixed(2)}s`);
    splashItem.style.setProperty("--splash-delay", `${(delay + duration - 0.09).toFixed(2)}s`);
    splashItem.style.setProperty("--splash-scale", splashScale.toFixed(2));

    fragment.append(dropItem, splashItem);
  }

  layer.appendChild(fragment);
}

function applyWeatherVisuals(stage, treeWrap, rainLayer, weather, rainSeed = "guest-rain") {
  if (stage) stage.classList.toggle("weather-rain", weather.className === "rain");
  if (treeWrap) treeWrap.classList.toggle("wind-active", weather.className === "wind");
  if (rainLayer) {
    if (weather.className === "rain") buildRainScene(rainLayer, rainSeed);
    rainLayer.classList.toggle("active", weather.className === "rain");
  }
}

function compactGardenStatusRemaining(milliseconds) {
  const minutes = Math.max(1, Math.ceil(Math.max(0, milliseconds) / 60000));
  return `${minutes}분`;
}

function activeSpecialFriendGardenStatus() {
  const now = Date.now();
  const journeys = Array.isArray(window.__todayForestSpecialFriendJourneys)
    ? window.__todayForestSpecialFriendJourneys
    : [];
  const journey = journeys.find((item) => item?.key === "forest_unicorn"
    && new Date(item.returnAt || 0).getTime() > now);
  if (!journey) return null;

  const availableAt = new Date(journey.availableAt || 0).getTime();
  const returnAt = new Date(journey.returnAt || 0).getTime();
  if (Number.isFinite(availableAt) && availableAt > now) {
    return {
      key: "special-friend-delivering",
      category: "special-friend",
      priority: 300,
      tone: "live",
      icon: "🦄",
      text: `${journey.recipientName || "친구"}에게 편지를 전하러 가고 있어요 · 약 ${compactGardenStatusRemaining(availableAt - now)}`,
      action: "special-friend",
      label: "특별친구 배송 상태 보기",
    };
  }
  if (Number.isFinite(returnAt) && returnAt > now) {
    return {
      key: "special-friend-returning",
      category: "special-friend",
      priority: 300,
      tone: "live",
      icon: "🦄",
      text: `유니콘이 정원으로 돌아오고 있어요 · 약 ${compactGardenStatusRemaining(returnAt - now)}`,
      action: "special-friend",
      label: "특별친구 귀환 상태 보기",
    };
  }
  return null;
}

function specialFriendReturnedAttentionKey() {
  return `${GARDEN_STATUS_SPECIAL_FRIEND_RETURNED_SESSION_KEY}:${currentUser?.id || "guest"}`;
}

function setSpecialFriendReturnedAttention(active) {
  try {
    const key = specialFriendReturnedAttentionKey();
    if (active) {
      window.sessionStorage.setItem(key, "1");
    } else {
      window.sessionStorage.removeItem(key);
    }
  } catch (_) {
    // 세션 저장소를 사용할 수 없는 환경에서도 귀환 장면과 상태바는 계속 동작합니다.
  }
}

function hasSpecialFriendReturnedAttention() {
  try {
    return window.sessionStorage.getItem(specialFriendReturnedAttentionKey()) === "1";
  } catch (_) {
    return false;
  }
}

function specialFriendReturnedGardenStatus() {
  if (!hasSpecialFriendReturnedAttention()) return null;
  return {
    key: "special-friend-returned",
    category: "attention",
    priority: 520,
    tone: "attention",
    pinUntilAction: true,
    icon: "🦄",
    text: "편지를 전한 숲 유니콘이 정원으로 돌아왔어요.",
    action: "special-friend",
    label: "돌아온 특별친구 만나기",
  };
}

function clearGardenStatusRotateTimer() {
  window.clearTimeout(gardenStatusRotateTimer);
  gardenStatusRotateTimer = null;
}

function currentGardenStatusItem() {
  return gardenStatusItems[gardenStatusIndex] || gardenStatusItems[0] || null;
}

function normalizeGardenStatusItems(items) {
  const seenKeys = new Set();
  return (items || [])
    .filter((item) => item?.text)
    .map((item, order) => ({
      ...item,
      priority: Number.isFinite(Number(item.priority)) ? Number(item.priority) : 0,
      __order: order,
    }))
    .filter((item) => {
      const key = String(item.key || "");
      if (!key || !seenKeys.has(key)) {
        if (key) seenKeys.add(key);
        return true;
      }
      return false;
    })
    .sort((a, b) => (b.priority - a.priority) || (a.__order - b.__order))
    .map(({ __order, ...item }) => item);
}

function pinnedGardenStatusIndex() {
  return gardenStatusItems.findIndex((item) => item?.pinUntilAction);
}

function gardenStatusRotationDelay() {
  const item = currentGardenStatusItem();
  if (item?.category === "animal" && Date.now() < gardenAnimalStatusPriorityUntil) {
    return Math.max(300, gardenAnimalStatusPriorityUntil - Date.now());
  }
  return GARDEN_STATUS_ROTATE_MS;
}

function markGardenStatusSessionItemSeen(item) {
  if (!item?.sessionKey) return;
  try {
    window.sessionStorage.setItem(item.sessionKey, "1");
  } catch (_) {
    // 세션 저장소를 사용할 수 없는 환경에서도 상태바 동작은 유지합니다.
  }
}

function isGardenStatusSessionItemSeen(sessionKey) {
  if (!sessionKey) return false;
  try {
    return window.sessionStorage.getItem(sessionKey) === "1";
  } catch (_) {
    return false;
  }
}

function advanceGardenStatus({ manual = false } = {}) {
  if (gardenStatusItems.length < 2) return;

  const pinnedIndex = pinnedGardenStatusIndex();
  // 중요한 사건을 사용자가 직접 다른 소식으로 넘겨본 경우에는 잠시 둘러볼 수 있게 하고,
  // 자동 전환 시에는 다시 가장 중요한 사건으로 돌아옵니다.
  if (!manual && pinnedIndex >= 0) {
    if (gardenStatusIndex !== pinnedIndex) {
      gardenStatusIndex = pinnedIndex;
      applyGardenStatusItem();
    }
    scheduleGardenStatusRotation();
    return;
  }

  const current = currentGardenStatusItem();
  if (current?.oncePerSession) {
    markGardenStatusSessionItemSeen(current);
    gardenStatusItems.splice(gardenStatusIndex, 1);
    if (!gardenStatusItems.length) return;
    gardenStatusIndex %= gardenStatusItems.length;
  } else {
    gardenStatusIndex = (gardenStatusIndex + 1) % gardenStatusItems.length;
  }

  applyGardenStatusItem();
  scheduleGardenStatusRotation();
}

function scheduleGardenStatusRotation() {
  clearGardenStatusRotateTimer();
  if (gardenStatusItems.length < 2) return;
  const pinnedIndex = pinnedGardenStatusIndex();
  // 최우선 사건을 보고 있는 동안에는 자동으로 밀어내지 않습니다.
  // 사용자가 화살표로 다른 소식을 본 뒤에만 일정 시간이 지나 최우선 사건으로 복귀합니다.
  if (pinnedIndex >= 0 && gardenStatusIndex === pinnedIndex) return;
  gardenStatusRotateTimer = window.setTimeout(() => {
    gardenStatusRotateTimer = null;
    advanceGardenStatus();
  }, gardenStatusRotationDelay());
}

function applyGardenStatusItem() {
  if (!els.gardenStatusBar || !gardenStatusItems.length) return;
  const item = currentGardenStatusItem();
  if (!item) return;

  const isActionable = Boolean(item.action && item.action !== "none");
  const hasSeveral = gardenStatusItems.length > 1;
  const tone = ["attention", "live", "hint", "ambient"].includes(item.tone) ? item.tone : "ambient";
  els.gardenStatusIcon.textContent = item.icon || "🌿";
  els.gardenStatusText.textContent = item.text || "숲이 조용히 숨을 고르고 있어요.";
  els.gardenStatusBar.dataset.action = item.action || "none";
  els.gardenStatusBar.dataset.statusKey = item.key || "";
  els.gardenStatusBar.dataset.tone = tone;
  els.gardenStatusBar.classList.toggle("has-action", isActionable);
  els.gardenStatusBar.classList.toggle("is-attention", tone === "attention");
  els.gardenStatusBar.classList.toggle("is-live", tone === "live");
  els.gardenStatusBar.classList.toggle("is-hint", tone === "hint");
  els.gardenStatusBar.classList.toggle("is-ambient", tone === "ambient");
  els.gardenStatusMain?.classList.toggle("is-actionable", isActionable);
  if (els.gardenStatusMain) {
    els.gardenStatusMain.disabled = !isActionable;
    els.gardenStatusMain.setAttribute("aria-label", item.label || item.text || "정원 소식 보기");
  }
  if (els.gardenStatusCount) {
    els.gardenStatusCount.textContent = `${gardenStatusIndex + 1}/${gardenStatusItems.length}`;
  }
  if (els.gardenStatusNext) {
    els.gardenStatusNext.hidden = !hasSeveral;
    els.gardenStatusNext.setAttribute(
      "aria-label",
      hasSeveral
        ? `다음 정원 소식 보기 · 현재 ${gardenStatusIndex + 1}/${gardenStatusItems.length}`
        : "다음 정원 소식 없음",
    );
  }
  els.gardenStatusBar.setAttribute(
    "aria-label",
    hasSeveral
      ? `정원 소식 ${gardenStatusIndex + 1}/${gardenStatusItems.length}`
      : "정원 소식",
  );
}

function setGardenStatusItems(items, options = {}) {
  const nextItems = normalizeGardenStatusItems(items);
  if (!nextItems.length) return;

  const currentKey = currentGardenStatusItem()?.key || "";
  const previousSignature = gardenStatusItems.map((item) => `${item.key}:${item.text}`).join("|");
  const nextSignature = nextItems.map((item) => `${item.key}:${item.text}`).join("|");
  const hadRotationTimer = Boolean(gardenStatusRotateTimer);
  gardenStatusItems = nextItems;

  let nextIndex = nextItems.findIndex((item) => item?.pinUntilAction);
  const topPriority = Number(nextItems[0]?.priority || 0);

  if (nextIndex < 0 && options.preferredKey) {
    const preferredIndex = nextItems.findIndex((item) => item.key === options.preferredKey);
    if (preferredIndex >= 0 && Number(nextItems[preferredIndex]?.priority || 0) >= topPriority) {
      nextIndex = preferredIndex;
    }
  }
  if (nextIndex < 0 && currentKey) {
    const currentIndex = nextItems.findIndex((item) => item.key === currentKey);
    if (currentIndex >= 0 && Number(nextItems[currentIndex]?.priority || 0) >= topPriority) {
      nextIndex = currentIndex;
    }
  }
  gardenStatusIndex = nextIndex >= 0 ? nextIndex : 0;

  const selectionChanged = currentKey !== currentGardenStatusItem()?.key;
  applyGardenStatusItem();
  if (options.preferredKey || !hadRotationTimer || previousSignature !== nextSignature || selectionChanged) {
    scheduleGardenStatusRotation();
  }
}

function setGardenStatusTransient(item, duration = 4800) {
  window.clearTimeout(gardenStatusTransientTimer);
  gardenStatusTransientTimer = null;
  gardenStatusTransient = item || null;
  renderGardenStatus();
  if (!item) return;
  gardenStatusTransientTimer = window.setTimeout(() => {
    gardenStatusTransientTimer = null;
    gardenStatusTransient = null;
    renderGardenStatus();
  }, duration);
}

function gardenAnimalStatus(visiting, departing, approaching, traces) {
  if (visiting.length) {
    const names = visiting.map((visit) => animalVisitors[visit.kind]?.name || "숲친구");
    const needsDiscoveryHint = animalInteractionDiscoveryEligible(visiting[0]);
    return {
      signature: `visiting:${visiting.map((visit) => visit.id || visit.kind).sort().join(",")}:${needsDiscoveryHint ? "discover" : "known"}`,
      item: {
        key: needsDiscoveryHint ? "animal-interaction-tip" : "animal-visiting",
        category: "animal",
        priority: needsDiscoveryHint ? 420 : 400,
        tone: "live",
        icon: animalVisitors[visiting[0].kind]?.icon || "🌿",
        text: needsDiscoveryHint
          ? `${names[0]}가 정원에 놀러왔어요. 살며시 눌러 인사해봐요.`
          : visiting.length >= 2
            ? `${names.join("와 ")}가 정원에 머물러 있어요.`
            : `${names[0]}가 정원에 놀러왔어요.`,
        action: needsDiscoveryHint ? "visitor-hint" : "visitor",
        visitId: visiting[0]?.id || "",
        label: needsDiscoveryHint ? `${names[0]}가 있는 곳 살펴보기` : "정원에 온 숲친구 보기",
      },
    };
  }

  if (departing.length) {
    const animal = animalVisitors[departing[0].kind];
    return {
      signature: `departing:${departing.map((visit) => visit.id || visit.kind).sort().join(",")}`,
      item: {
        key: "animal-departing",
        category: "animal",
        priority: 340,
        tone: "live",
        icon: animal?.icon || "🍃",
        text: `${animal?.name || "숲친구"}가 숲길로 돌아가고 있어요.`,
        action: "visitor",
        label: "숲친구가 떠나는 소식 보기",
      },
    };
  }

  if (approaching.length) {
    return {
      signature: `approaching:${approaching.map((visit) => visit.id || visit.kind).sort().join(",")}`,
      item: {
        key: "animal-approaching",
        category: "animal",
        priority: 330,
        tone: "live",
        icon: "🍃",
        text: approaching.length >= 2
          ? "서로 다른 곳에서 작은 기척이 들려요."
          : "숲길에서 작은 기척이 들려요.",
        action: "visitor",
        label: "다가오는 숲친구 소식 보기",
      },
    };
  }

  if (traces.length) {
    return {
      signature: `trace:${traces.map((visit) => visit.id || visit.kind).sort().join(",")}`,
      item: {
        key: "animal-trace",
        category: "animal",
        priority: 320,
        tone: "live",
        icon: v2TraceMeta(traces[0]).icon || "🍃",
        text: "숲친구가 정원에 작은 흔적을 남겼어요.",
        action: "visitor",
        label: "숲친구가 남긴 흔적 보기",
      },
    };
  }

  return { signature: "", item: null };
}

function gardenStatusPriorityPreviewItems() {
  return [
    {
      key: "preview-returned",
      category: "attention",
      priority: 520,
      tone: "attention",
      pinUntilAction: true,
      icon: "🦄",
      text: "숲 유니콘이 돌아왔어요. 만나러 가볼까요?",
      action: "status-preview",
      label: "귀환 소식 검수",
    },
    {
      key: "preview-letters",
      category: "attention",
      priority: 510,
      tone: "attention",
      pinUntilAction: true,
      icon: "✉️",
      text: "새 편지 한 통이 나뭇가지에 도착했어요.",
      action: "status-preview",
      label: "편지 도착 소식 검수",
    },
    {
      key: "preview-visitor",
      category: "animal",
      priority: 400,
      tone: "live",
      icon: "🐰",
      text: "토끼가 정원에 놀러왔어요.",
      action: "status-preview",
      label: "방문자 소식 검수",
    },
    {
      key: "preview-delivery",
      category: "special-friend",
      priority: 300,
      tone: "live",
      icon: "🦄",
      text: "친구에게 편지를 전하러 가고 있어요 · 약 18분",
      action: "status-preview",
      label: "배송 중 상태 검수",
    },
    {
      key: "preview-tree-tip",
      category: "hint",
      priority: 220,
      tone: "hint",
      icon: "🌿",
      text: "숲의 팁 · 나무를 톡톡 두드려봐요.",
      action: "status-preview",
      label: "행동 힌트 검수",
    },
    {
      key: "preview-weather",
      category: "ambient",
      priority: 100,
      tone: "ambient",
      icon: "☀️",
      text: "햇살이 포근하게 내려와요.",
      action: "none",
      label: "오늘 정원 날씨",
    },
  ];
}

function renderGardenStatus(context = {}) {
  if (!els.gardenStatusBar) return;

  if (GARDEN_STATUS_PRIORITY_PREVIEW_MODE) {
    setGardenStatusItems(gardenStatusPriorityPreviewItems());
    return;
  }

  let visiting = context.visiting || animalV2VisitsByState("visiting");
  let departing = context.departing || animalV2VisitsByState("departing");
  let approaching = context.approaching || animalV2VisitsByState("approaching");
  let traces = context.traces || animalV2VisitsByState("trace");
  const interactionPreviewVisit = animalInteractionPreviewVisit();
  if (interactionPreviewVisit) {
    visiting = [interactionPreviewVisit];
    departing = [];
    approaching = [];
    traces = [];
  }
  const weather = context.weather || currentWeather();
  const unread = context.unread || getUnreadLetters();

  const items = [];
  const returnedSpecialFriend = specialFriendReturnedGardenStatus();
  if (returnedSpecialFriend) items.push(returnedSpecialFriend);

  const returnedLetters = unseenReturnedGardenLetters();
  if (returnedLetters.length) {
    items.push({
      key: "returned-letters",
      category: "attention",
      priority: 515,
      tone: "attention",
      pinUntilAction: true,
      icon: "🍃",
      text: returnedLetters.length === 1
        ? "전하지 못한 편지 한 통이 정원으로 돌아왔어요."
        : `전하지 못한 편지 ${returnedLetters.length}통이 정원으로 돌아왔어요.`,
      action: "returned-letters",
      label: "정원으로 돌아온 편지 확인하기",
    });
  }

  if (unread.length) {
    items.push({
      key: "letters",
      category: "attention",
      priority: 510,
      tone: "attention",
      pinUntilAction: true,
      icon: "✉️",
      text: unread.length === 1
        ? "새 편지 한 통이 나뭇가지에 도착했어요."
        : `새 편지 ${unread.length}통이 나뭇가지에 도착했어요.`,
      action: "branch-letters",
      label: "나뭇가지에 도착한 편지 살펴보기",
    });
  }

  const animalStatus = gardenAnimalStatus(visiting, departing, approaching, traces);
  let preferredKey = "";
  if (animalStatus.signature && animalStatus.signature !== gardenAnimalStatusSignature) {
    gardenAnimalStatusSignature = animalStatus.signature;
    gardenAnimalStatusPriorityUntil = Date.now() + GARDEN_STATUS_ANIMAL_HIGHLIGHT_MS;
    preferredKey = animalStatus.item?.key || "";
  } else if (!animalStatus.signature) {
    gardenAnimalStatusSignature = "";
    gardenAnimalStatusPriorityUntil = 0;
  }
  if (animalStatus.item) items.push(animalStatus.item);

  if (gardenStatusTransient?.text) {
    items.push({
      category: "special-friend",
      priority: 305,
      tone: "live",
      ...gardenStatusTransient,
    });
  }

  const specialFriend = activeSpecialFriendGardenStatus();
  if (specialFriend) items.push(specialFriend);

  const treeInteraction = window.__todayForestTreeInteractionState || gardenTreeInteractionState;
  const hasPriorityGardenStatus = Boolean(returnedSpecialFriend || returnedLetters.length || specialFriend || unread.length || animalStatus.item);
  const shouldShowTreeInteractionTip = !hasPriorityGardenStatus
    && currentUser
    && !gardenTutorialPhase
    && treeInteraction?.authenticated
    && treeInteraction?.ready
    && !treeInteraction?.discovered;

  // 첫 상호작용을 아직 발견하지 못한 계정에서는 일반 날씨·방문 예고보다 먼저 보여줍니다.
  // 상태바를 누르면 나무가 한 번만 은은하게 반응하고, 실제 호출은 나무를 직접 눌렀을 때 진행됩니다.
  if (shouldShowTreeInteractionTip) {
    items.push({
      key: "tree-interaction-tip",
      category: "hint",
      priority: 220,
      tone: "hint",
      icon: "🌿",
      text: "숲의 팁 · 나무를 톡톡 두드리면 누군가 찾아올지도 몰라요.",
      action: "tree-hint",
      label: "나무가 반응하는 위치 살펴보기",
    });
    if (!preferredKey) preferredKey = "tree-interaction-tip";
  }

  items.push({
    key: `weather-${weather.className}`,
    category: "ambient",
    priority: 100,
    tone: "ambient",
    icon: weather.icon,
    text: weather.text,
    action: "none",
    label: "오늘 정원 날씨",
  });

  items.push({
    key: "next-visitor",
    category: "ambient",
    priority: 90,
    tone: "ambient",
    icon: "🌱",
    text: `다음 방문자 · ${animalGrowthMessage()}`,
    action: "none",
    label: "다음 방문자 안내",
  });

  if (shouldShowInstallStatus()) {
    items.push({
      key: "install-app",
      category: "hint",
      priority: 180,
      tone: "hint",
      icon: "🌿",
      text: "홈 화면에 심어두면 오늘의숲을 더 쉽게 만나요.",
      action: "install",
      label: "오늘의숲을 홈 화면에 추가하기",
    });
  }

  if (currentUser && !isGardenStatusSessionItemSeen(GARDEN_STATUS_ACCOUNT_STORAGE_SESSION_KEY)) {
    items.push({
      key: "account-storage",
      category: "hint",
      priority: 170,
      tone: "hint",
      icon: "🔒",
      text: "로그인 계정에 안전하게 저장돼요.",
      action: "settings",
      label: "계정 설정 보기",
      oncePerSession: true,
      sessionKey: GARDEN_STATUS_ACCOUNT_STORAGE_SESSION_KEY,
    });
  }

  setGardenStatusItems(items, { preferredKey });
}

window.addEventListener("todayforest:tree-interaction-state", (event) => {
  const detail = event?.detail;
  if (!detail || typeof detail !== "object") return;
  gardenTreeInteractionState = {
    authenticated: Boolean(detail.authenticated),
    ready: Boolean(detail.ready),
    discovered: Boolean(detail.discovered),
  };
  if (currentUser && els.gardenStatusBar) renderGardenStatus();
});

function showNextGardenStatus(event) {
  event?.preventDefault();
  event?.stopPropagation();
  advanceGardenStatus({ manual: true });
}

function handleGardenStatusMainClick(event) {
  const item = currentGardenStatusItem();
  if (!item) return;

  if (item.action === "returned-letters") {
    event?.preventDefault();
    void openLettersSheet();
    return;
  }
  if (item.action === "branch-letters") {
    event?.preventDefault();
    nudgeBranchLetters();
    return;
  }
  if (item.action === "letters") {
    // 이전 캐시나 호환 메시지가 남아 있어도 편지 도착의 실제 발견 지점인 가지를 안내합니다.
    event?.preventDefault();
    nudgeBranchLetters();
    return;
  }
  if (item.action === "visitor-hint") {
    event?.preventDefault();
    nudgeAnimalInteractionTarget(item.visitId || "");
    return;
  }
  if (item.action === "visitor") {
    els.visitorButton?.click();
    return;
  }
  if (item.action === "install") {
    event.stopPropagation();
    void requestAppInstall();
    return;
  }
  if (item.action === "tree-hint") {
    event?.preventDefault();
    window.dispatchEvent(new CustomEvent("todayforest:tree-hint-request"));
    return;
  }
  if (item.action === "status-preview") {
    showToast("검수용 상태바예요. 실제 정원 데이터는 바뀌지 않아요.");
    return;
  }
  if (item.action === "settings") {
    markGardenStatusSessionItemSeen(item);
    openAccountMenu();
    renderGardenStatus();
    return;
  }
  if (item.action === "special-friend") {
    event.stopPropagation();
    if (item.key === "special-friend-returned") {
      setSpecialFriendReturnedAttention(false);
    }
    if (typeof window.openTodayForestSpecialFriendInfo === "function") {
      window.openTodayForestSpecialFriendInfo();
    } else {
      window.dispatchEvent(new CustomEvent("todayforest:request-special-friend-info"));
    }
    renderGardenStatus();
  }
}

function renderGarden() {
  const visualGrowth = visualGrowthForGarden();
  const stage = stageForGrowth(visualGrowth);
  let visiting = animalV2VisitsByState("visiting");
  let departing = animalV2VisitsByState("departing");
  let approaching = animalV2VisitsByState("approaching");
  let traces = animalV2VisitsByState("trace");
  const interactionPreviewVisit = animalInteractionPreviewVisit();
  if (interactionPreviewVisit) {
    visiting = [interactionPreviewVisit];
    departing = [];
    approaching = [];
    traces = [];
  }
  const primaryVisit = visiting[0] || currentAnimalV2Visit();
  const primaryAnimal = primaryVisit ? animalVisitors[primaryVisit.kind] : null;
  const weather = currentWeather();
  const unread = getUnreadLetters();

  const isGrowthPreview = growthPreviewFromUrl() !== null;
  applyAnimalPreviewCleanMode();
  // 방문 동물은 성장 단계에 맞는 실제 착지 지점을 사용합니다.
  // 작은 새는 가지가 없는 초기 단계에서는 풀밭 가까이, 나무가 자란 뒤에는 가지 높이에 앉습니다.
  if (els.gardenStage) {
    els.gardenStage.dataset.treeStage = String(Math.min(stage.stage, 6));
    els.gardenStage.dataset.treeGrowthStage = String(stage.stage);
  }
  els.dayCount.textContent = `마음 ${visualGrowth}일째${isGrowthPreview ? " · 미리보기" : ""}`;
  els.treeStageLabel.textContent = visualGrowth === 0 ? "마음을 기다리는 새싹" : stage.label;
  if (els.treeNameLabel) els.treeNameLabel.textContent = state.treeName || "내 마음 나무";
  renderGrowthTreeSprite(els.treeImage, visualGrowth);
  renderMyHeartFruits();
  window.setTimeout(maybePlayHeartFruitReveal, 140);

  // V1 버튼은 호환을 위해 DOM에만 남기고, DEV v2에서는 동적 레이어만 사용합니다.
  if (els.activeAnimal) els.activeAnimal.hidden = true;
  if (els.animalTrace) els.animalTrace.hidden = true;

  if (visiting.length) {
    const names = visiting.map((visit) => animalVisitors[visit.kind]?.name || "숲친구");
    els.visitorImage.hidden = true;
    els.visitorEmoji.hidden = false;
    els.visitorEmoji.textContent = primaryAnimal?.icon || "🌿";
    els.visitorName.textContent = visiting.length >= 2
      ? `${names.join("와 ")}가 정원에 머물러 있어요`
      : `${names[0]}가 정원에 놀러왔어요`;
    els.visitorHint.textContent = "살며시 누르면 이 아이에게 편지를 맡길 수 있어요.";
    els.visitorButton.setAttribute("aria-label", `${names[0]}에게 편지 맡기기`);
  } else if (departing.length) {
    const animal = animalVisitors[departing[0].kind];
    els.visitorImage.hidden = true;
    els.visitorEmoji.hidden = false;
    els.visitorEmoji.textContent = animal?.icon || "🍃";
    els.visitorName.textContent = `${animal?.name || "숲친구"}가 숲길로 돌아가고 있어요`;
    els.visitorHint.textContent = departing[0].departureReason === "letter"
      ? "마음을 품고 조용히 출발했어요."
      : "잠시 쉬어가던 발걸음이 멀어지고 있어요.";
    els.visitorButton.setAttribute("aria-label", "숲친구가 떠나는 중");
  } else if (approaching.length) {
    els.visitorImage.hidden = true;
    els.visitorEmoji.hidden = false;
    els.visitorEmoji.textContent = "🍃";
    els.visitorName.textContent = approaching.length >= 2
      ? "서로 다른 곳에서 작은 기척이 들려요"
      : "숲길에서 작은 기척이 들려요";
    els.visitorHint.textContent = "잠시 정원을 보고 있으면 숲친구가 모습을 드러낼 거예요.";
    els.visitorButton.setAttribute("aria-label", "숲친구가 다가오는 중");
  } else {
    els.visitorImage.hidden = true;
    els.visitorEmoji.hidden = false;
    els.visitorEmoji.textContent = traces.length ? v2TraceMeta(traces[0]).icon : "🌿";
    els.visitorName.textContent = traces.length ? "숲친구가 작은 흔적을 남겼어요" : "숲이 조용히 숨을 고르고 있어요";
    els.visitorHint.textContent = traces.length ? v2TraceMeta(traces[0]).story : animalIdleMessage();
    els.visitorButton.setAttribute("aria-label", "정원의 숲친구 소식 보기");
  }

  renderAnimalV2Scene();

  els.weatherIcon.textContent = weather.icon;
  els.weatherText.textContent = weather.text;
  applyWeatherVisuals(els.gardenStage, els.treeWrap, els.rainLayer, weather, `${currentUser?.id || "guest"}:${seoulDateKey()}:my-garden`);
  // 기존 하단 말풍선과 별도 방문 카드는 호환용 DOM으로만 유지하고,
  // 실제 안내는 정원 상단의 통합 상태바 한 곳에서 보여줍니다.
  els.stageMessage.textContent = visiting.length
    ? visiting.length >= 2
      ? "두 숲친구가 각자의 자리에서 잠시 쉬어가고 있어요."
      : `${primaryAnimal?.name || "숲친구"}가 정원 어딘가에서 당신을 바라보고 있어요.`
    : departing.length
      ? "숲길 너머로 작은 발걸음이 멀어져요."
      : approaching.length
        ? animalApproachMessage()
        : weather.message;

  els.nextVisitorText.textContent = animalGrowthMessage();
  renderGardenStatus({ visiting, departing, approaching, traces, weather, unread });

  applyGardenTimeAtmosphere(els.gardenStage);
  renderFoundItems();
  renderBranchLetters(unread);
  window.requestAnimationFrame(syncGardenWorldScale);
  playExpiredLetterReturnIfNeeded();
  playRetentionNextVisitNoticeIfNeeded();
  els.navLetterBadge.textContent = unread.length;
  els.navLetterBadge.classList.toggle("hidden", unread.length === 0);
  updateTodayRecordAction();
  renderGardenGoalChip();
  updateInstallCard();
  // 숲친구 안부 편지 모듈이 정원이 보일 때만 동물 친구와 봉투를 보여 줄 수 있게 알립니다.
  window.TodayForestAnimalLetters?.sync?.();
}

function receivedLetterPlacementForGrowth(growth) {
  // 편지는 나무가 자라면서 더 높은 곳에 도착합니다.
  // 1~2단계(0~6일): 나무 곁 / 3~4단계(7~20일): 낮은 가지 / 5단계 이상(21일~): 여러 가지
  if (growth <= 6) {
    return {
      className: "letter-placement-ground",
      placeName: "나무 곁",
      heading: "나무 곁에 도착한 마음",
      intro: "아직 열지 않은 마음이 나무 곁에 조용히 머물러요. 읽은 마음은 바람을 타고 정원에 스며들어요.",
    };
  }
  if (growth <= 20) {
    return {
      className: "letter-placement-low-branches",
      placeName: "낮은 가지",
      heading: "나뭇가지에 도착한 편지",
      intro: "아직 열지 않은 편지만 낮은 가지에 조용히 머물러요. 읽은 마음은 바람을 타고 정원에 스며들어요.",
    };
  }
  return {
    className: "letter-placement-high-branches",
    placeName: "나뭇가지",
    heading: "나뭇가지에 도착한 편지",
    intro: "아직 열지 않은 편지만 여러 가지에 조용히 머물러요. 읽은 마음은 바람을 타고 정원에 스며들어요.",
  };
}

function updateReceivedLetterCopy(placement) {
  const receivedTitle = $("#receivedLettersTitle");
  const receivedIntro = document.querySelector(".received-letter-section .letter-intro");
  if (receivedTitle) receivedTitle.textContent = placement.heading;
  if (receivedIntro) receivedIntro.textContent = placement.intro;
}

function nudgeBranchLetters({ openSingle = false } = {}) {
  const unread = getUnreadLetters();
  if (!unread.length || !els.branchLetters) {
    showToast("지금 나뭇가지에 기다리는 새 편지는 없어요.");
    return;
  }

  // 편지 도착의 1차 발견 지점은 편지함이 아니라 실제 나뭇가지입니다.
  // 상태바를 눌렀을 때도 편지함으로 순간 이동시키지 않고, 정원 안 봉투 위치만 알려줍니다.
  els.branchLetters.classList.remove("is-attention-nudged");
  void els.branchLetters.offsetWidth;
  els.branchLetters.classList.add("is-attention-nudged");
  window.setTimeout(() => els.branchLetters?.classList.remove("is-attention-nudged"), 1600);

  if (openSingle && unread.length === 1) openLetter(unread[0].id);
}

function renderBranchLetters(unreadLetters) {
  const letters = [...unreadLetters].sort((a, b) => new Date(a.date) - new Date(b.date));
  const placement = receivedLetterPlacementForGrowth(visualGrowthForGarden());
  updateReceivedLetterCopy(placement);
  if (!els.branchLetters) return;

  els.branchLetters.className = `branch-letters ${placement.className}`;
  els.branchLetters.setAttribute("aria-label", `${placement.placeName}에 도착한 새 편지`);

  if (!letters.length) {
    els.branchLetters.innerHTML = "";
    els.branchLetters.hidden = true;
    return;
  }

  els.branchLetters.hidden = false;
  if (letters.length >= 4) {
    els.branchLetters.innerHTML = `
      <button class="branch-letter-bundle" type="button" data-open-letters aria-label="${escapeAttr(`${placement.placeName}에 도착한 편지 ${letters.length}개 보기`)}">
        <span class="branch-bundle-envelopes" aria-hidden="true">✉ ✉ ✉</span>
        <span class="branch-bundle-count">+${letters.length}</span>
      </button>
    `;
  } else {
    els.branchLetters.innerHTML = letters.map((letter, index) => `
      <button class="branch-letter-item item-${index + 1}${isWaitingLetter(letter) ? " is-waiting" : ""}" type="button" data-open-letter="${escapeAttr(letter.id)}" aria-label="${escapeAttr(`${letter.from}님이 ${placement.placeName}에 남긴 새 편지 열기`)}">
        <span class="branch-letter-envelope" aria-hidden="true">✉</span>
        ${isWaitingLetter(letter) ? '<span class="branch-letter-old" aria-hidden="true">오래 기다린 마음</span>' : ""}
      </button>
    `).join("");
  }

  $$('[data-open-letter]').forEach((button) => button.addEventListener("click", () => openLetter(button.dataset.openLetter)));
  $$('[data-open-letters]').forEach((button) => button.addEventListener("click", () => {
    void openLettersSheet({ focus: "received" });
  }));
}


function isHeartFruitTreeComplete(growth = null) {
  const resolvedGrowth = growth === null ? visualGrowthForGarden() : growth;
  return Number(resolvedGrowth || 0) >= HEART_FRUIT_COMPLETE_COUNT;
}

function myGardenHeartFruitPositions() {
  return els.gardenStage?.classList.contains("living-tree-species-pine_b")
    ? HEART_FRUIT_POSITIONS_PINE
    : HEART_FRUIT_POSITIONS;
}

function heartFruitLayerMarkup(count, { records = [], markPublic = false, positions = HEART_FRUIT_POSITIONS } = {}) {
  const visibleCount = Math.min(positions.length, Math.max(0, Number(count || 0)));
  return positions.slice(0, visibleCount).map(([x, y], index) => {
    const record = records[index] || null;
    const publicClass = markPublic && record?.isPublic ? " is-public" : "";
    return `
      <span class="heart-fruit fruit-${(index % 4) + 1}${publicClass}" style="--fruit-x:${x}%; --fruit-y:${y}%; --fruit-delay:${index * 42}ms; --fruit-tilt:${[-7, 5, -3, 8][index % 4]}deg; --public-glow-delay:-${(index % 11) * 0.53}s" aria-hidden="true">
        <i class="heart-fruit-body"></i>
        <i class="heart-fruit-stem"></i>
        <i class="heart-fruit-leaf"></i>
      </span>
    `;
  }).join("");
}

function renderHeartFruitLayer(layer, count, { visible = true, records = [], markPublic = false, positions = HEART_FRUIT_POSITIONS } = {}) {
  if (!layer) return;
  const safeCount = Math.max(0, Number(count || 0));
  layer.innerHTML = heartFruitLayerMarkup(safeCount, { records, markPublic, positions });
  layer.classList.toggle("hidden", !visible || safeCount <= 0);
}

function isHeartFruitPreviewMode() {
  return growthPreviewFromUrl() !== null && isHeartFruitTreeComplete();
}

function heartFruitPreviewRecordCountFromUrl() {
  const raw = new URL(window.location.href).searchParams.get("heartFruitCountPreview");
  const count = Number.parseInt(raw || "", 10);
  if (!Number.isFinite(count)) return HEART_FRUIT_COMPLETE_COUNT;
  // 검수용 미리보기라서 0·1·12 같은 경계값도 확인할 수 있게 0부터 허용합니다(운영에서는 qa-access가 닫음).
  return Math.min(HEART_FRUIT_PREVIEW_MAX_COUNT, Math.max(0, count));
}

function heartFruitPreviewRecords() {
  const targetCount = heartFruitPreviewRecordCountFromUrl();
  const realRecords = [...(state.records || [])]
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  const result = realRecords.slice(0, targetCount);
  const base = new Date();
  while (result.length < targetCount) {
    const index = result.length;
    const date = new Date(base);
    date.setDate(base.getDate() - index);
    result.push({
      id: `heart-fruit-preview-${index + 1}`,
      mood: ["good", "calm", "tired"][index % 3],
      oneLine: index === 0 ? "이 기록은 마음 열매 화면을 확인하기 위한 미리보기예요." : `미리보기 마음 ${index + 1}`,
      detail: index === 0 ? "실제 나무가 완성되면 이 자리에는 그날 직접 남긴 마음이 보여요." : "",
      isPublic: false,
      isPreview: true,
      createdAt: date.toISOString(),
    });
  }
  return result;
}

function renderMyHeartFruits() {
  const complete = isHeartFruitTreeComplete();
  const previewMode = isHeartFruitPreviewMode();
  const records = complete ? (previewMode ? heartFruitPreviewRecords() : (state.records || [])) : [];
  const recordCount = records.length;
  // 나무 위에는 마음 열매를 얹지 않습니다(5종 수종 모두 나무 그림만 깨끗하게 보이도록).
  // 마음은 정원 왼쪽 아래 수채화 바구니에 전체 개수로 모아 보여줍니다.
  // 레이어 DOM은 다른 코드가 참조하므로 비우고 숨김 상태만 유지합니다.
  renderHeartFruitLayer(els.heartFruitLayer, 0, { visible: false, positions: myGardenHeartFruitPositions() });
  els.treeWrap?.classList.toggle("has-heart-fruits", false);
  if (els.openHeartFruits) {
    els.openHeartFruits.classList.toggle("hidden", !complete || recordCount <= 0);
    els.openHeartFruits.classList.toggle("is-gold", complete && recordCount >= HEART_FRUIT_BASKET_GOLD_COUNT);
  }
  if (els.heartFruitCount) els.heartFruitCount.textContent = String(recordCount);
  renderMyHeartFruitBasket(recordCount, complete);
}

function renderMyHeartFruitBasket(count, complete) {
  const basket = els.heartFruitBasket;
  if (!basket) return;
  const safeCount = Math.max(0, Number(count || 0));
  const show = Boolean(complete) && safeCount >= HEART_FRUIT_BASKET_MIN_COUNT;
  basket.classList.toggle("hidden", !show);
  basket.classList.toggle("is-gold", show && safeCount >= HEART_FRUIT_BASKET_GOLD_COUNT);
  basket.dataset.heartFruitCount = show ? String(safeCount) : "";
  if (els.heartFruitBasketCount) els.heartFruitBasketCount.textContent = show ? String(safeCount) : "";
  basket.setAttribute("aria-label", show ? `마음 열매 바구니 ${safeCount}개, 마음 열매 보기` : "마음 열매 바구니");
}

function renderFriendHeartFruits(growth, records = activeFriendFruitRecords) {
  const complete = isHeartFruitTreeComplete(growth);
  const count = complete ? (records || []).length : 0;
  renderHeartFruitLayer(els.friendHeartFruitLayer, count, { visible: complete });
  els.friendVisitTreeWrap?.classList.toggle("has-heart-fruits", complete && count > 0);
  if (els.openFriendHeartFruits) els.openFriendHeartFruits.classList.toggle("hidden", !complete || count <= 0);
  if (els.friendHeartFruitCount) els.friendHeartFruitCount.textContent = String(count);
}

function heartFruitRevealStorageKey() {
  const previewSuffix = growthPreviewFromUrl() !== null ? ":preview" : "";
  return `${HEART_FRUIT_REVEAL_STORAGE_PREFIX}:${currentUser?.id || "guest"}:first-tree${previewSuffix}`;
}

function clearHeartFruitRevealTimers() {
  window.clearTimeout(heartFruitRevealMessageTimer);
  window.clearTimeout(heartFruitRevealHideTimer);
  window.clearTimeout(heartFruitRevealFinishTimer);
  heartFruitRevealMessageTimer = null;
  heartFruitRevealHideTimer = null;
  heartFruitRevealFinishTimer = null;
}

function setHeartFruitCeremonyLocked(locked) {
  els.gardenApp?.classList.toggle("is-heart-fruit-ceremony", locked);
  if (locked) {
    els.gardenApp?.setAttribute("aria-busy", "true");
    els.heartFruitCeremonyLock?.classList.remove("hidden");
    document.documentElement.classList.add("heart-fruit-ceremony-locked");
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    return;
  }

  els.gardenApp?.removeAttribute("aria-busy");
  els.heartFruitCeremonyLock?.classList.add("hidden");
  document.documentElement.classList.remove("heart-fruit-ceremony-locked");
}

function finishHeartFruitRevealCeremony() {
  clearHeartFruitRevealTimers();
  els.heartFruitRevealMessage?.classList.add("hidden");
  els.treeWrap?.classList.remove("is-heart-fruit-revealing");
  setHeartFruitCeremonyLocked(false);
  heartFruitRevealRunning = false;
}

function maybePlayHeartFruitReveal() {
  const previewMode = isHeartFruitPreviewMode();
  const records = previewMode ? heartFruitPreviewRecords() : (state.records || []);
  if (!currentUser || !isHeartFruitTreeComplete() || !records.length || !els.treeWrap) return;

  const forceReplayRequested = new URL(window.location.href).searchParams.get("heartFruitReveal") === "1";
  const forceReplay = forceReplayRequested && !heartFruitRevealForcedThisPage;
  const completionReveal = !previewMode && pendingHeartFruitCompletionReveal;

  if (forceReplayRequested && heartFruitRevealForcedThisPage) return;
  // 실제 계정에서는 30번째 마음을 막 저장한 순간에만 자동으로 보여줍니다.
  // 이미 완성된 나무를 새 기기나 새로고침으로 열었을 때는 다시 재생하지 않습니다.
  if (!forceReplay && !completionReveal && !previewMode) return;
  if (heartFruitRevealRunning) return;

  const key = heartFruitRevealStorageKey();
  if (forceReplay) heartFruitRevealForcedThisPage = true;

  try {
    // 미리보기의 평상시 재생은 브라우저당 한 번만 유지합니다.
    if (previewMode && !forceReplay && window.localStorage.getItem(key) === "1") return;
    window.localStorage.setItem(key, "1");
  } catch (error) {
    // 저장 공간이 막혀도 이번 완성 순간의 연출은 그대로 보여줍니다.
  }

  pendingHeartFruitCompletionReveal = false;
  clearHeartFruitRevealTimers();
  heartFruitRevealRunning = true;
  els.heartFruitRevealMessage?.classList.add("hidden");
  els.treeWrap.classList.remove("is-heart-fruit-revealing");
  els.gardenApp?.classList.remove("is-heart-fruit-ceremony");
  void (els.gardenStage || els.treeWrap).offsetWidth;

  // 완성 순간에는 정원만 남기고 모든 입력을 막은 뒤, 정원 세계 전체를 나무 중심으로 확대합니다.
  setHeartFruitCeremonyLocked(true);
  els.treeWrap.classList.add("is-heart-fruit-revealing");

  heartFruitRevealMessageTimer = window.setTimeout(() => {
    els.heartFruitRevealMessage?.classList.remove("hidden");
  }, HEART_FRUIT_CEREMONY_MESSAGE_DELAY_MS);

  heartFruitRevealHideTimer = window.setTimeout(() => {
    els.heartFruitRevealMessage?.classList.add("hidden");
  }, HEART_FRUIT_CEREMONY_MESSAGE_HIDE_MS);

  heartFruitRevealFinishTimer = window.setTimeout(
    finishHeartFruitRevealCeremony,
    HEART_FRUIT_CEREMONY_DURATION_MS
  );
}

function heartFruitRecordsForMode() {
  if (activeHeartFruitMode === "friend") return activeFriendFruitRecords;
  return isHeartFruitPreviewMode() ? heartFruitPreviewRecords() : (state.records || []);
}

function selectedHeartFruitRecord() {
  const records = heartFruitRecordsForMode();
  return records.find((record) => String(record.id) === String(activeHeartFruitRecordId)) || records[0] || null;
}

function renderHeartFruitDetail() {
  const record = selectedHeartFruitRecord();
  if (!record) {
    els.heartFruitDetailDate.textContent = "";
    if (els.heartFruitDetailMoods) els.heartFruitDetailMoods.innerHTML = "";
    els.heartFruitDetailLine.textContent = "아직 열어볼 마음 열매가 없어요.";
    els.heartFruitDetailMore.classList.add("hidden");
    els.heartFruitVisibilityStatus.textContent = "";
    els.heartFruitVisibilityButton.classList.add("hidden");
    return;
  }

  activeHeartFruitRecordId = String(record.id);
  els.heartFruitDetailDate.textContent = formatDate(record.createdAt);
  if (els.heartFruitDetailMoods) {
    els.heartFruitDetailMoods.innerHTML = moodChipsMarkup(record.mood, "heart-fruit-mood-chip");
  }
  els.heartFruitDetailLine.textContent = record.oneLine || "";
  els.heartFruitDetailMore.textContent = record.detail || "";
  els.heartFruitDetailMore.classList.toggle("hidden", !record.detail);

  const isMine = activeHeartFruitMode === "mine";
  const isPreviewRecord = Boolean(record.isPreview);
  els.heartFruitVisibilityStatus.textContent = isPreviewRecord
    ? "화면 확인용 미리보기"
    : (isMine ? (record.isPublic ? "친구에게 공개 중" : "나만 볼 수 있어요") : "친구가 공개한 마음");
  els.heartFruitVisibilityStatus.classList.toggle("is-public", Boolean(record.isPublic) && !isPreviewRecord);
  els.heartFruitVisibilityButton.classList.toggle("hidden", !isMine || isPreviewRecord);
  if (isMine && !isPreviewRecord) {
    els.heartFruitVisibilityButton.disabled = false;
    els.heartFruitVisibilityButton.textContent = record.isPublic ? "나만 보기로 바꾸기" : "친구에게 공개하기";
    els.heartFruitVisibilityButton.setAttribute("aria-pressed", record.isPublic ? "true" : "false");
  }
}

function renderHeartFruitSheet() {
  const records = [...heartFruitRecordsForMode()].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  const previousPickerScrollLeft = els.heartFruitPicker?.scrollLeft || 0;
  const isMine = activeHeartFruitMode === "mine";
  els.heartFruitSheetTitle.textContent = isMine ? "내 마음 열매" : `${activeFriendFruitName || "친구"}의 마음 열매`;
  els.heartFruitSummary.textContent = isMine
    ? (isHeartFruitPreviewMode()
      ? (records.length > 12
        ? `지속 기록 검수용으로 ${records.length}개의 마음을 보여주고 있어요. 바구니에는 전체 ${records.length}개를 적어 두었어요.`
        : `완성 화면 미리보기예요. 실제 완성 뒤에는 직접 남긴 마음 ${HEART_FRUIT_COMPLETE_COUNT}개가 보여요.`)
      : `지금까지 쌓인 마음 열매 ${records.length}개를 바구니에 모아 보여드려요.`)
    : `${activeFriendFruitName || "친구"}가 공개한 마음 열매 ${records.length}개예요.`;

  if (!records.length) {
    els.heartFruitPicker.innerHTML = '<div class="empty-state">아직 열어볼 마음 열매가 없어요.</div>';
    activeHeartFruitRecordId = "";
    renderHeartFruitDetail();
    return;
  }

  if (!records.some((record) => String(record.id) === String(activeHeartFruitRecordId))) {
    activeHeartFruitRecordId = String(records[0].id);
  }

  els.heartFruitPicker.innerHTML = records.map((record) => {
    const mood = primaryMood(record.mood);
    const selected = String(record.id) === String(activeHeartFruitRecordId);
    const showPublicBadge = isMine && Boolean(record.isPublic) && !record.isPreview;
    const publicClass = showPublicBadge ? " is-public" : "";
    const publicLabel = showPublicBadge ? " · 친구에게 공개 중" : "";
    return `
      <button class="heart-fruit-choice${selected ? " selected" : ""}${publicClass}" type="button" data-heart-fruit-id="${escapeAttr(record.id)}" aria-pressed="${selected ? "true" : "false"}" aria-label="${escapeAttr(formatDate(record.createdAt))} 마음 열매${publicLabel}">
        <span class="heart-fruit-choice-icon" aria-hidden="true">${mood.icon}</span>
        <span class="heart-fruit-choice-meta">
          <span>${escapeHTML(formatShortDate(record.createdAt))}</span>
          ${showPublicBadge ? '<span class="heart-fruit-choice-public" aria-hidden="true">공개</span>' : ""}
        </span>
      </button>
    `;
  }).join("");
  if (els.heartFruitPicker) {
    window.requestAnimationFrame(() => {
      els.heartFruitPicker.scrollLeft = previousPickerScrollLeft;
    });
  }
  renderHeartFruitDetail();
}

function openMyHeartFruits() {
  const records = isHeartFruitPreviewMode() ? heartFruitPreviewRecords() : (state.records || []);
  if (!isHeartFruitTreeComplete() || !records.length) {
    showToast("나무가 완성되면 마음 열매를 만날 수 있어요.");
    return;
  }
  activeHeartFruitMode = "mine";
  activeHeartFruitRecordId = String([...records].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))[0]?.id || "");
  if (els.heartFruitPicker) els.heartFruitPicker.scrollLeft = 0;
  renderHeartFruitSheet();
  openSheet(els.heartFruitSheet);
}

function openFriendHeartFruits() {
  if (!activeFriendFruitRecords.length) {
    showToast("친구가 공개한 마음 열매가 아직 없어요.");
    return;
  }
  activeHeartFruitMode = "friend";
  activeHeartFruitRecordId = String([...activeFriendFruitRecords].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))[0]?.id || "");
  if (els.heartFruitPicker) els.heartFruitPicker.scrollLeft = 0;
  renderHeartFruitSheet();
  openSheet(els.heartFruitSheet);
}

function handleHeartFruitPickerClick(event) {
  const button = event.target.closest("[data-heart-fruit-id]");
  if (!button || !els.heartFruitPicker?.contains(button)) return;
  activeHeartFruitRecordId = button.dataset.heartFruitId || "";
  renderHeartFruitSheet();
  window.setTimeout(() => els.heartFruitDetail?.scrollIntoView({ behavior: "smooth", block: "nearest" }), 0);
}

async function toggleHeartFruitVisibility() {
  if (activeHeartFruitMode !== "mine") return;
  const record = selectedHeartFruitRecord();
  if (!record) return;
  if (!heartFruitVisibilityReady) {
    showToast("지금은 공개 범위를 바꿀 수 없어요. 잠시 후 다시 시도해 주세요.");
    return;
  }

  const button = els.heartFruitVisibilityButton;
  const nextValue = !record.isPublic;
  button.disabled = true;
  button.textContent = "공개 범위를 바꾸는 중이에요";
  const { error } = await supabase.rpc("set_my_garden_record_visibility", {
    p_record_id: record.id,
    p_is_public: nextValue,
  });

  if (error) {
    console.warn("TodayForest heart-fruit visibility update skipped:", error);
    button.disabled = false;
    renderHeartFruitDetail();
    showToast(databaseErrorMessage(error));
    return;
  }

  record.isPublic = nextValue;
  renderMyHeartFruits();
  renderHeartFruitSheet();
  showToast(nextValue ? "이 마음 열매를 친구에게 공개했어요." : "이 마음 열매를 나만 보도록 바꿨어요.");
}

let recordCalendarYear = null;
let recordCalendarMonth = null;
let recordCalendarTouched = false;
let selectedRecordDateKey = "";
let recordDraftSaveTimer = null;

function recordDraftStorageKey() {
  return `todayforest_record_draft_v1:${currentUser?.id || "guest"}`;
}

function clearRecordDraft() {
  if (recordDraftSaveTimer) {
    window.clearTimeout(recordDraftSaveTimer);
    recordDraftSaveTimer = null;
  }
  try {
    window.localStorage.removeItem(recordDraftStorageKey());
  } catch (error) {
    console.warn("TodayForest record draft clear skipped:", error);
  }
}

function saveRecordDraft() {
  if (isFirstDayQaMode() || isTutorialSandboxPreview()) return;
  const oneLine = els.oneLine?.value || "";
  const detail = els.detailText?.value || "";
  const moods = normalizeMoodKeys(selectedMoods);
  if (!oneLine.trim() && !detail.trim() && !moods.length) {
    try {
      window.localStorage.removeItem(recordDraftStorageKey());
    } catch (_error) {}
    return;
  }
  try {
    window.localStorage.setItem(recordDraftStorageKey(), JSON.stringify({
      mood: moods,
      oneLine,
      detail,
      savedAt: Date.now(),
    }));
  } catch (error) {
    console.warn("TodayForest record draft save skipped:", error);
  }
}

function scheduleRecordDraftSave() {
  if (recordDraftSaveTimer) window.clearTimeout(recordDraftSaveTimer);
  recordDraftSaveTimer = window.setTimeout(() => {
    recordDraftSaveTimer = null;
    saveRecordDraft();
  }, 180);
}

function flushRecordDraftSave() {
  if (recordDraftSaveTimer) {
    window.clearTimeout(recordDraftSaveTimer);
    recordDraftSaveTimer = null;
  }
  saveRecordDraft();
}

function readRecordDraft() {
  try {
    const raw = window.localStorage.getItem(recordDraftStorageKey());
    if (!raw) return null;
    const draft = JSON.parse(raw);
    if (!draft || typeof draft !== "object") return null;
    const savedAt = Number(draft.savedAt || 0);
    if (savedAt && Date.now() - savedAt > 30 * 24 * 60 * 60 * 1000) {
      window.localStorage.removeItem(recordDraftStorageKey());
      return null;
    }
    const moods = normalizeMoodKeys(draft.mood);
    const oneLine = String(draft.oneLine || "").slice(0, 120);
    const detail = String(draft.detail || "").slice(0, 1000);
    if (!moods.length && !oneLine.trim() && !detail.trim()) return null;
    return { moods, oneLine, detail };
  } catch (error) {
    console.warn("TodayForest record draft restore skipped:", error);
    return null;
  }
}

function restoreRecordDraftIfAvailable() {
  if (hasSavedToday() || isFirstDayQaMode() || isTutorialSandboxPreview()) return;
  // 같은 화면에서 이미 쓰고 있던 내용이 있으면 초안으로 덮어쓰지 않습니다.
  if (els.oneLine?.value.trim() || els.detailText?.value.trim() || selectedMoods.length) return;
  const draft = readRecordDraft();
  if (!draft) {
    els.recordDraftNote?.classList.add("hidden");
    return;
  }
  selectedMoods = draft.moods;
  if (els.oneLine) els.oneLine.value = draft.oneLine;
  if (els.detailText) els.detailText.value = draft.detail;
  if (draft.detail) {
    els.detailWrap?.classList.remove("hidden");
    if (els.toggleDetail) els.toggleDetail.innerHTML = '간단히 접기 <span aria-hidden="true">⌃</span>';
  }
  els.recordDraftNote?.classList.remove("hidden");
}

function clearRecordSaveError() {
  els.recordSaveError?.classList.add("hidden");
  if (els.recordSaveErrorText) els.recordSaveErrorText.textContent = "";
  if (els.recordRetryButton) els.recordRetryButton.disabled = false;
}

function showRecordSaveError(message) {
  if (els.recordSaveErrorText) els.recordSaveErrorText.textContent = message;
  els.recordSaveError?.classList.remove("hidden");
  els.recordSaveError?.scrollIntoView?.({ block: "nearest", behavior: "smooth" });
}

function recordsByDateKey(records = state.records) {
  const map = new Map();
  (records || []).forEach((record) => {
    const key = seoulDateKey(record.createdAt);
    if (!key) return;
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(record);
  });
  map.forEach((list) => list.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt)));
  return map;
}

function recordStatsForMonth(records, byDate, year, month) {
  const monthPrefix = `${year}-${String(month + 1).padStart(2, "0")}-`;
  const monthDays = [...byDate.keys()].filter((key) => key.startsWith(monthPrefix)).length;
  const totalDays = byDate.size;

  // 연속 기록: 오늘 기록했으면 오늘부터, 아직이면 어제부터 거꾸로 이어진 날 수를 셉니다.
  const todayKey = seoulDateKey();
  const cursor = new Date(`${todayKey}T12:00:00+09:00`);
  if (!byDate.has(todayKey)) cursor.setDate(cursor.getDate() - 1);
  let streak = 0;
  for (let step = 0; step < 3660; step += 1) {
    if (!byDate.has(seoulDateKey(cursor))) break;
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }

  const moodCounts = new Map();
  records.forEach((record) => {
    normalizeMoodKeys(record.mood).forEach((key) => {
      if (!moodMap[key]) return;
      moodCounts.set(key, (moodCounts.get(key) || 0) + 1);
    });
  });
  const topMoods = [...moodCounts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 3)
    .map(([key, count]) => ({ key, count, ...moodMap[key] }));

  return { monthDays, totalDays, streak, topMoods };
}

// RECORD MOOD SUMMARY V1 ---------------------------------------------------
// 마음 기록 시트 안에서 최근 기분 Top 3 · 연속 기록 일수 · 자주 남긴 시간대를 미니 카드로 보여줍니다.
function recordMoodSummaryData(records = state.records || []) {
  const sorted = [...(records || [])]
    .filter((record) => record && record.createdAt)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  const byDate = recordsByDateKey(sorted);
  const todayKey = seoulDateKey();
  const cursor = new Date(`${todayKey}T12:00:00+09:00`);
  if (!byDate.has(todayKey)) cursor.setDate(cursor.getDate() - 1);
  let streak = 0;
  for (let step = 0; step < 3660; step += 1) {
    if (!byDate.has(seoulDateKey(cursor))) break;
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }

  const recentCutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
  const recent = sorted.filter((record) => new Date(record.createdAt).getTime() >= recentCutoff);
  const moodPool = recent.length ? recent : sorted;
  const moodCounts = new Map();
  moodPool.forEach((record) => {
    normalizeMoodKeys(record.mood).forEach((key) => {
      if (!moodMap[key]) return;
      moodCounts.set(key, (moodCounts.get(key) || 0) + 1);
    });
  });
  const topMoods = [...moodCounts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 3)
    .map(([key, count]) => ({ key, count, ...moodMap[key] }));
  const maxMoodCount = Math.max(1, topMoods[0]?.count || 1);

  const slotCounts = new Map(GARDEN_TIME_SLOT_KEYS.map((key) => [key, 0]));
  sorted.forEach((record) => {
    const slot = gardenTimeSlotFor(new Date(record.createdAt));
    slotCounts.set(slot, (slotCounts.get(slot) || 0) + 1);
  });
  const topSlotEntry = [...slotCounts.entries()]
    .sort((a, b) => b[1] - a[1] || GARDEN_TIME_SLOT_KEYS.indexOf(a[0]) - GARDEN_TIME_SLOT_KEYS.indexOf(b[0]))[0];
  const topSlotKey = topSlotEntry?.[0] || "day";
  const topSlot = { ...gardenTimeSlotMeta(topSlotKey), count: Number(topSlotEntry?.[1] || 0) };

  return {
    totalDays: byDate.size,
    streak,
    topMoods,
    maxMoodCount,
    topSlot,
    recentLabel: recent.length ? "최근 30일" : "전체 기록",
  };
}

function renderRecordMoodSummary() {
  const container = els.recordMoodSummary;
  if (!container) return;
  const summary = recordMoodSummaryData(state.records || []);
  if (!summary.totalDays) {
    container.classList.add("is-empty");
    container.innerHTML = `
      <div class="record-mood-summary-empty">
        <span class="record-mood-summary-empty-icon" aria-hidden="true">🌱</span>
        <p><b>내 숲 기분 요약</b><small>첫 마음을 남기면 여기에 최근 기분과 자주 남긴 시간대가 차곡차곡 쌓여요.</small></p>
      </div>
    `;
    return;
  }
  container.classList.remove("is-empty");
  container.innerHTML = `
    <div class="record-mood-summary-head">
      <div>
        <p class="record-mood-summary-kicker">MY FOREST MOOD</p>
        <h3>내 숲 기분 요약</h3>
      </div>
      <div class="record-mood-summary-streak" aria-label="연속 기록 ${summary.streak}일">
        <span>연속 기록</span>
        <strong>${summary.streak}<small>일</small></strong>
      </div>
    </div>
    <div class="record-mood-summary-grid">
      <div class="record-mood-summary-block">
        <span class="record-mood-summary-label">${escapeHTML(summary.recentLabel)} 기분 Top 3</span>
        <div class="record-mood-summary-moods">
          ${summary.topMoods.map((mood) => `
            <div class="record-mood-summary-mood">
              <span class="record-mood-summary-mood-copy"><i aria-hidden="true">${mood.icon}</i><b>${escapeHTML(mood.label)}</b><em>${mood.count}번</em></span>
              <span class="record-mood-summary-bar" aria-hidden="true"><i style="width:${Math.round((mood.count / summary.maxMoodCount) * 100)}%"></i></span>
            </div>
          `).join("")}
        </div>
      </div>
      <div class="record-mood-summary-block record-mood-summary-block-slot">
        <span class="record-mood-summary-label">자주 남긴 시간대</span>
        <strong class="record-mood-summary-slot"><i aria-hidden="true">${summary.topSlot.icon}</i>${escapeHTML(summary.topSlot.label)}<small>${summary.topSlot.range} · ${summary.topSlot.count}번</small></strong>
        <span class="record-mood-summary-total">지금까지 <b>${summary.totalDays}</b>일의 마음</span>
      </div>
    </div>
  `;
}

function shiftRecordCalendarMonth(delta) {
  if (recordCalendarYear === null || recordCalendarMonth === null) return;
  recordCalendarTouched = true;
  const next = new Date(recordCalendarYear, recordCalendarMonth + delta, 1);
  const todayKey = seoulDateKey();
  const todayYear = Number(todayKey.slice(0, 4));
  const todayMonth = Number(todayKey.slice(5, 7)) - 1;
  if (next.getFullYear() > todayYear || (next.getFullYear() === todayYear && next.getMonth() > todayMonth)) return;
  recordCalendarYear = next.getFullYear();
  recordCalendarMonth = next.getMonth();
  const prefix = `${recordCalendarYear}-${String(recordCalendarMonth + 1).padStart(2, "0")}-`;
  const keys = [...recordsByDateKey().keys()].filter((key) => key.startsWith(prefix)).sort();
  selectedRecordDateKey = keys.length ? keys[keys.length - 1] : "";
  renderRecords();
}

function handleRecordCalendarClick(event) {
  const button = event.target.closest?.("[data-record-date]");
  if (!button || !els.recordsCalendarGrid?.contains(button)) return;
  recordCalendarTouched = true;
  selectedRecordDateKey = button.dataset.recordDate || "";
  renderRecords();
  els.recordsCalendarGrid?.querySelector(`[data-record-date="${selectedRecordDateKey}"]`)?.focus({ preventScroll: true });
}

function recordItemMarkup(record) {
  return `
    <article class="record-item">
      <div class="record-item-head">
        <div class="record-mood" aria-label="이날의 마음">${moodChipsMarkup(record.mood)}</div>
        <span class="record-date">${escapeHTML(formatDate(record.createdAt))}</span>
      </div>
      <p class="record-text">${escapeHTML(record.oneLine)}</p>
      ${record.detail ? `<p class="record-detail">${escapeHTML(record.detail)}</p>` : ""}
    </article>
  `;
}

function renderRecords() {
  const records = [...state.records].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  const byDate = recordsByDateKey(records);
  const todayKey = seoulDateKey();
  const todayYear = Number(todayKey.slice(0, 4));
  const todayMonth = Number(todayKey.slice(5, 7)) - 1;

  // 처음 열 때는 이번 달을 보여 주고, 이번 달에 기록이 없으면 가장 최근 기록이 있는 달로 맞춥니다.
  if (recordCalendarYear === null || recordCalendarMonth === null) {
    recordCalendarYear = todayYear;
    recordCalendarMonth = todayMonth;
  }
  if (!recordCalendarTouched && records.length) {
    const currentPrefix = `${recordCalendarYear}-${String(recordCalendarMonth + 1).padStart(2, "0")}-`;
    const hasCurrentMonthRecord = [...byDate.keys()].some((key) => key.startsWith(currentPrefix));
    if (!hasCurrentMonthRecord) {
      const latestKey = seoulDateKey(records[0].createdAt);
      if (latestKey) {
        recordCalendarYear = Number(latestKey.slice(0, 4));
        recordCalendarMonth = Number(latestKey.slice(5, 7)) - 1;
      }
    }
  }
  // 선택된 날짜가 없거나 기록이 없는 날이면, 이번 달(오늘이 있으면 오늘) 또는 그 달의 마지막 기록일을 보여 줍니다.
  if (!selectedRecordDateKey || !byDate.has(selectedRecordDateKey)) {
    const monthPrefix = `${recordCalendarYear}-${String(recordCalendarMonth + 1).padStart(2, "0")}-`;
    const monthKeys = [...byDate.keys()].filter((key) => key.startsWith(monthPrefix)).sort();
    selectedRecordDateKey = (monthPrefix === todayKey.slice(0, 8) && byDate.has(todayKey))
      ? todayKey
      : (monthKeys.length ? monthKeys[monthKeys.length - 1] : "");
  }

  els.recordsSummary.textContent = records.length
    ? `지금까지 ${records.length}개의 마음을 내 나무에 남겼어요. 짧은 한 줄도 충분히 소중한 기록이에요.`
    : "아직 남긴 기록이 없어요. 오늘의 마음 한 줄부터 가볍게 시작해볼래요?";

  const isCurrentMonth = recordCalendarYear === todayYear && recordCalendarMonth === todayMonth;
  const stats = recordStatsForMonth(records, byDate, recordCalendarYear, recordCalendarMonth);
  if (els.recordsStats) {
    els.recordsStats.innerHTML = `
      <div class="records-stat"><span>${isCurrentMonth ? "이번 달 기록" : `${recordCalendarMonth + 1}월 기록`}</span><strong>${stats.monthDays}<small>일</small></strong></div>
      <div class="records-stat"><span>총 기록</span><strong>${stats.totalDays}<small>일</small></strong></div>
      <div class="records-stat"><span>연속 기록</span><strong>${stats.streak}<small>일</small></strong></div>
      <div class="records-mood-stats">
        <span class="records-mood-label">자주 고른 기분</span>
        ${stats.topMoods.length
          ? stats.topMoods.map((mood) => `<span class="records-mood-stat"><span aria-hidden="true">${mood.icon}</span>${escapeHTML(mood.label)} <b>${mood.count}</b></span>`).join("")
          : '<span class="records-mood-stat">아직 없어요</span>'}
      </div>
    `;
  }

  if (els.recordsCalendarLabel) els.recordsCalendarLabel.textContent = `${recordCalendarYear}년 ${recordCalendarMonth + 1}월`;
  if (els.recordsCalendarNext) els.recordsCalendarNext.disabled = isCurrentMonth;

  if (els.recordsCalendarGrid) {
    const firstWeekday = new Date(recordCalendarYear, recordCalendarMonth, 1).getDay();
    const daysInMonth = new Date(recordCalendarYear, recordCalendarMonth + 1, 0).getDate();
    const monthPrefix = `${recordCalendarYear}-${String(recordCalendarMonth + 1).padStart(2, "0")}`;
    const cells = [];
    for (let blank = 0; blank < firstWeekday; blank += 1) {
      cells.push('<span class="records-calendar-cell is-empty" aria-hidden="true"></span>');
    }
    for (let day = 1; day <= daysInMonth; day += 1) {
      const dateKey = `${monthPrefix}-${String(day).padStart(2, "0")}`;
      const dayRecords = byDate.get(dateKey) || [];
      const classes = ["records-calendar-cell"];
      if (dayRecords.length) classes.push("has-record");
      if (dateKey === todayKey) classes.push("is-today");
      if (dateKey === selectedRecordDateKey) classes.push("is-selected");
      const inner = `<span class="calendar-inner"><span>${day}</span>${dayRecords.length ? '<span class="calendar-dot" aria-hidden="true"></span>' : ""}</span>`;
      if (dayRecords.length) {
        cells.push(`<button type="button" class="${classes.join(" ")}" data-record-date="${escapeAttr(dateKey)}" aria-label="${recordCalendarYear}년 ${recordCalendarMonth + 1}월 ${day}일, 마음 기록 ${dayRecords.length}개" aria-pressed="${dateKey === selectedRecordDateKey}">${inner}</button>`);
      } else {
        cells.push(`<span class="${classes.join(" ")}">${inner}</span>`);
      }
    }
    els.recordsCalendarGrid.innerHTML = cells.join("");
  }

  if (els.recordsCalendarDetail) {
    const detailRecords = selectedRecordDateKey ? (byDate.get(selectedRecordDateKey) || []) : [];
    if (detailRecords.length) {
      els.recordsCalendarDetail.innerHTML = `
        <p class="records-calendar-detail-label">${escapeHTML(formatDate(detailRecords[0].createdAt))}의 마음</p>
        ${detailRecords.map((record) => recordItemMarkup(record)).join("")}
      `;
    } else if (records.length) {
      els.recordsCalendarDetail.innerHTML = '<div class="records-calendar-empty">달력에서 마음이 남은 날짜를 눌러 그날의 기록을 볼 수 있어요.</div>';
    } else {
      els.recordsCalendarDetail.innerHTML = "";
    }
  }

  if (!records.length) {
    els.recordList.innerHTML = '<div class="empty-state">아직 기록이 없어요.<br />오늘 마음에 남은 한 줄을 내 나무에 남겨보세요.</div>';
    return;
  }

  els.recordList.innerHTML = records.map((record) => recordItemMarkup(record)).join("");
}
function renderLetters() {
  // 받은 편지는 읽기 전까지만 나뭇가지와 편지 화면에 머뭅니다.
  const placement = receivedLetterPlacementForGrowth(visualGrowthForGarden());
  updateReceivedLetterCopy(placement);
  const letters = [...state.letters].sort((a, b) => new Date(a.date) - new Date(b.date));
  const friends = state.friends || [];
  const canWrite = friends.length > 0;

  const animal = currentAnimalVisitor();
  const visit = currentAnimalV2Visit();
  const canOpenVisitor = Boolean(canWrite && animal && visit);
  els.openLetterComposer.disabled = !canOpenVisitor;
  els.openLetterComposer.dataset.action = canOpenVisitor ? "visit-animal" : "none";
  els.openLetterComposer.textContent = !canWrite
    ? "친구와 연결하면 편지를 맡길 수 있어요"
    : canOpenVisitor
      ? `${animal.icon} ${animal.name} 만나러 가기`
      : "다음 숲친구를 기다리는 중";
  els.letterFriendHint.textContent = !canWrite
    ? "친구와 연결되면 정원에 찾아온 숲친구에게 마음을 부탁할 수 있어요."
    : canOpenVisitor
      ? `정원에 온 ${animal.name}를 누르면 편지를 맡길 수 있어요.`
      : "편지는 정원에 찾아온 숲친구에게 직접 맡겨요.";
  document.querySelector(".write-letter-box")?.classList.toggle("is-ready", canOpenVisitor);
  document.querySelector(".write-letter-box")?.classList.toggle("is-waiting", !canOpenVisitor);

  renderSentLetters();

  if (!letters.length) {
    els.letterList.innerHTML = '<div class="empty-state">지금 나뭇가지에 도착한 새 마음은 없어요.<br />누군가의 편지가 도착하면 봉투가 이곳에 조용히 머물러요.</div>';
    return;
  }

  els.letterList.innerHTML = `
    <p class="received-letter-guide">먼저 나뭇가지에 도착해 기다린 마음부터 열어볼까요?</p>
    ${letters.map((letter) => `
      <button class="letter-item unread${isWaitingLetter(letter) ? " is-waiting" : ""}" type="button" data-letter-id="${escapeAttr(letter.id)}">
        <div class="letter-item-head">
          <div class="letter-from-row"><span class="mail-mark">✉</span><span>${escapeHTML(letter.from)}${isWaitingLetter(letter) ? '<em class="waiting-letter-tag">오래 기다린 마음</em>' : ""}</span></div>
          <span class="letter-meta">${escapeHTML(relativeArrivalText(letter.date))}</span>
        </div>
        <span class="letter-meta letter-delivery-meta">${escapeHTML(shortDelivery(letter.delivery))}</span>
      </button>
    `).join("")}
  `;

  $$('[data-letter-id]').forEach((button) => button.addEventListener("click", () => openLetter(button.dataset.letterId)));
}

function specialFriendDeliveryCardMarkup(letter) {
  const tracking = specialFriendDeliveryTracking(letter);
  if (!tracking.isActive) return "";
  const carrier = specialForestFriendPreviewCatalog[letter.friendKey] || { icon: "🌿", name: "특별 숲 친구" };
  const isReturning = tracking.phase === "returning";
  const title = isReturning
    ? `${escapeHTML(letter.to)}에게 전한 마음`
    : `${escapeHTML(letter.to)}에게 · ${escapeHTML(letter.title)}`;
  const story = isReturning
    ? `편지 전달 완료 · ${carrier.name}은 정원으로 돌아오는 중이에요.`
    : `${carrier.name}이 ${letter.to}에게 마음을 전하러 가고 있어요.`;
  const countdownLabel = isReturning ? "정원 귀환까지" : "도착까지";
  const badge = isReturning ? "귀환 중" : "배송 중";
  return `
    <article class="sent-letter-item has-animal-tracking special-friend-delivery">
      <div class="sent-letter-icon" aria-hidden="true">${carrier.icon}</div>
      <div class="sent-letter-main">
        <div class="sent-letter-title">${title}</div>
        <div class="sent-letter-detail">${escapeHTML(carrier.name)} · ${escapeHTML(formatDate(letter.sentAt))}</div>
        <div class="animal-delivery-tracking" aria-label="${escapeAttr(carrier.name)} 배송 진행 상태">
          <p class="animal-delivery-story">${escapeHTML(story)}</p>
          <div class="animal-delivery-time-row">
            <span>${countdownLabel} ${escapeHTML(formatDeliveryCountdown(tracking.remainingMs))}</span>
            <span>${Math.round(tracking.progress)}%</span>
          </div>
          <span class="animal-delivery-progress" aria-hidden="true"><span style="width:${tracking.progress.toFixed(2)}%"></span></span>
        </div>
      </div>
      <span class="sent-letter-status is-moving">${badge}</span>
    </article>
  `;
}

function renderSentLetters() {
  const specialFriendCards = (state.specialFriendLetters || [])
    .map(specialFriendDeliveryCardMarkup)
    .filter(Boolean)
    .join("");

  // 보낸 편지함은 만들지 않습니다. 배송 중인 편지, 돌아온 편지, 지금 확인한 도착 장면만 보여줍니다.
  const returnedLetters = unseenReturnedGardenLetters()
    .map(applyAnimalDeliveryMeta)
    .sort((a, b) => new Date(b.returnedAt) - new Date(a.returnedAt));
  const returnedIds = new Set(returnedLetters.map((letter) => String(letter.id || "")));

  const queuedLetters = queuedAnimalDeliveryLetters()
    .filter((letter) => !returnedIds.has(String(letter.remoteId || "")));
  const persistedLetters = (state.sentLetters || [])
    .map(applyAnimalDeliveryMeta)
    .filter((letter) => !letter.returnedAt)
    .filter((letter) => {
      const tracking = animalDeliveryTracking(letter);
      return Boolean(tracking.meta && tracking.isInTransit);
    })
    .filter((letter) => !queuedLetters.some((queued) => isSameAnimalDeliveryLetter(letter, queued)));
  const inTransitLetters = [...queuedLetters, ...persistedLetters]
    .sort((a, b) => new Date(b.sentAt) - new Date(a.sentAt));
  const arrivalNotices = animalDeliveryArrivalNotices();

  if (!specialFriendCards && !returnedLetters.length && !inTransitLetters.length && !arrivalNotices.length) {
    els.sentLetterList.innerHTML = '<div class="empty-state">지금 숲길을 걷는 편지가 없어요.<br />정원에 온 숲친구에게 작은 마음을 부탁해볼래요?</div>';
    return;
  }

  const returnedCards = returnedLetters.map((letter) => {
    const carrier = carrierForKind(letter.deliveryKind);
    const story = letter.returnReason === "friendship_ended"
      ? "친구 관계가 끝나 전달하지 않고 정원으로 돌아왔어요."
      : "편지를 전하지 못해 다시 정원으로 돌아왔어요.";
    return `
      <article class="sent-letter-item is-returned-letter">
        <div class="sent-letter-icon" aria-hidden="true">${carrier.icon}</div>
        <div class="sent-letter-main">
          <div class="sent-letter-title">${escapeHTML(letter.to)}에게 가던 편지가 돌아왔어요</div>
          <div class="sent-letter-detail">${escapeHTML(carrier.name)} · ${escapeHTML(formatDate(letter.returnedAt))}</div>
          <p class="animal-return-note">${escapeHTML(story)}</p>
        </div>
        <span class="sent-letter-status is-returned">돌아옴</span>
      </article>
    `;
  }).join("");

  const inTransitCards = inTransitLetters.map((letter) => {
    const tracking = animalDeliveryTracking(letter);
    const carrier = tracking.carrier;
    return `
      <article class="sent-letter-item ${letter.isDevTest ? "is-dev-test" : ""} has-animal-tracking">
        <div class="sent-letter-icon" aria-hidden="true">${carrier.icon}</div>
        <div class="sent-letter-main">
          <div class="sent-letter-title">${escapeHTML(letter.to)}에게 · ${escapeHTML(letter.title)}${letter.isDevTest ? '<span class="dev-test-tag">DEV</span>' : ""}</div>
          <div class="sent-letter-detail">${escapeHTML(carrier.name)} · ${escapeHTML(formatDate(letter.sentAt))}</div>
          <div class="animal-delivery-tracking" aria-label="${escapeAttr(`${carrier.name} 배송 진행 상태`)}">
            <p class="animal-delivery-story">${escapeHTML(animalDeliveryStory(carrier))}</p>
            <div class="animal-delivery-time-row">
              <span>${letter.isDevTest ? "DEV 도착까지" : "도착까지"} ${escapeHTML(formatDeliveryCountdown(tracking.remainingMs))}</span>
              <span>${Math.round(tracking.progress)}%</span>
            </div>
            <span class="animal-delivery-progress" aria-hidden="true"><span style="width:${tracking.progress.toFixed(2)}%"></span></span>
            <button type="button" class="owl-track-btn" data-owl-track-kind="${escapeAttr(carrier.kind || letter.deliveryKind || "owl")}" data-owl-track-to="${escapeAttr(letter.to || "친구")}" data-owl-track-progress="${(tracking.progress / 100).toFixed(4)}">지도에서 보기 🦉</button>
            ${letter.isDevTest ? `<p class="animal-delivery-dev-note">DEV 1분 테스트 · 실제 ${escapeHTML(String(tracking.meta.deliveryHours))}시간 배송</p>` : ""}
          </div>
        </div>
        <span class="sent-letter-status is-moving">배송 중</span>
      </article>
    `;
  }).join("");

  const arrivalCards = arrivalNotices.map((letter) => {
    const carrier = animalDeliveryTracking(letter).carrier;
    return `
      <article class="sent-letter-item is-arrival-notice ${letter.isDevTest ? "is-dev-test" : ""}">
        <div class="sent-letter-icon" aria-hidden="true">${carrier.icon}</div>
        <div class="sent-letter-main">
          <div class="sent-letter-title">${escapeHTML(letter.to)}에게 전한 마음</div>
          <p class="animal-arrival-note">${escapeHTML(`${carrier.name}가 친구의 나뭇가지에 편지를 걸어두었어요.`)}</p>
        </div>
        <span class="sent-letter-status is-arrived">도착 완료</span>
      </article>
    `;
  }).join("");

  els.sentLetterList.innerHTML = `${specialFriendCards}${returnedCards}${inTransitCards}${arrivalCards}`;
}

function carrierForKind(kind) {
  const map = {
    little_bird: { icon: "🐦", name: "작은 새" },
    bird: { icon: "🐦", name: "작은 새" },
    owl: { icon: "🦉", name: "부엉이" },
    squirrel: { icon: "🐿️", name: "다람쥐" },
    raccoon: { icon: "🦝", name: "너구리" },
    rabbit: { icon: "🐇", name: "토끼" },
    fox: { icon: "🦊", name: "아기 여우" },
    hedgehog: { icon: "🦔", name: "고슴도치" },
    mole: { icon: "🐾", name: "두더지" },
    sprout_bird: { icon: "🕊️", name: "새싹새" },
    swift_bird: { icon: "🕊️", name: "빠른 새" },
  };
  return map[kind] || { icon: "🕊️", name: "숲의 새" };
}

function clearSpecialForestFriendPreviewComposer({ notify = true } = {}) {
  const wasActive = Boolean(activeSpecialForestFriendPreviewKey);
  const previousKey = activeSpecialForestFriendPreviewKey;
  activeSpecialForestFriendPreviewKey = "";
  if (els.letterForm) delete els.letterForm.dataset.specialForestFriendPreview;

  const submitButton = els.letterForm?.querySelector('button[type="submit"]');
  if (submitButton) submitButton.disabled = false;

  if (wasActive && notify) {
    window.dispatchEvent(new CustomEvent("todayforest:special-friend-letter-preview-cancel", {
      detail: { key: previousKey },
    }));
  }
}

function renderSpecialForestFriendPreviewComposer() {
  const carrier = activeSpecialForestFriendPreview();
  if (!carrier) return;

  const realFriends = (state.friends || []).filter((friend) => !friend.isDevTest);
  if (!realFriends.length) {
    clearSpecialForestFriendPreviewComposer();
    showToast(`실제로 연결된 친구가 있어야 ${carrier.name}에게 편지를 맡길 수 있어요.`);
    return;
  }

  if (!realFriends.some((friend) => friend.id === selectedLetterRecipientId)) {
    selectedLetterRecipientId = realFriends[0].id;
  }

  els.letterRecipientList.innerHTML = realFriends.map((friend) => {
    const stage = stageForGrowth(friend.growth);
    const avatar = friend.avatarUrl
      ? `<img src="${escapeAttr(friend.avatarUrl)}" alt="${escapeAttr(friend.name)} 프로필 사진" />`
      : escapeHTML(friend.name.slice(0, 1));
    return `
      <button class="letter-recipient-choice ${friend.id === selectedLetterRecipientId ? "selected" : ""}" type="button" data-special-letter-recipient="${escapeAttr(friend.id)}">
        <span class="letter-recipient-avatar">${avatar}</span>
        <span>
          <span class="letter-recipient-name">${escapeHTML(friend.name)}</span>
          <span class="letter-recipient-stage">마음 ${friend.growth}일째 · ${escapeHTML(stage.label)}</span>
        </span>
      </button>
    `;
  }).join("");

  $$('[data-special-letter-recipient]').forEach((button) => {
    button.addEventListener("click", () => {
      selectedLetterRecipientId = button.dataset.specialLetterRecipient;
      renderSpecialForestFriendPreviewComposer();
    });
  });

  const submitButton = els.letterForm.querySelector('button[type="submit"]');
  els.letterForm.dataset.specialForestFriendPreview = carrier.key;
  els.letterComposerTitle.textContent = `${carrier.name}에게 편지를 맡기기`;
  els.letterCarrierPreview.innerHTML = `<span class="carrier-icon" aria-hidden="true">${carrier.icon}</span><p>${carrier.name}은 기다리는 동물 없이 바로 마음을 맡아 숲길로 떠나요. 편지는 30분 뒤 도착하고, ${carrier.name}은 다시 30분 동안 숲길을 지나 돌아와요.</p>`;
  submitButton.textContent = `${carrier.icon} ${carrier.name}에게 편지 맡기기 · 도착 30분`;
  submitButton.disabled = false;
  els.letterComposerFootnote.textContent = `편지가 도착한 뒤에도 ${carrier.name}은 30분 동안 돌아오는 중이에요. 귀환 전에는 새 편지를 맡길 수 없어요.`;
}

function openSpecialForestFriendPreviewComposer(key) {
  const carrier = specialForestFriendPreviewCatalog[key];
  if (!carrier) return;
  if (!currentUser) {
    showToast("내 정원을 먼저 로그인해 주세요.");
    window.dispatchEvent(new CustomEvent("todayforest:special-friend-letter-preview-cancel", { detail: { key: carrier.key } }));
    return;
  }
  const realFriends = (state.friends || []).filter((friend) => !friend.isDevTest);
  if (!realFriends.length) {
    showToast(`실제로 연결된 친구가 있어야 ${carrier.name}에게 편지를 맡길 수 있어요.`);
    window.dispatchEvent(new CustomEvent("todayforest:special-friend-letter-preview-cancel", { detail: { key: carrier.key } }));
    return;
  }
  const activeJourney = activeSpecialFriendJourney(carrier.key);
  if (activeJourney) {
    const tracking = specialFriendDeliveryTracking(activeJourney);
    const message = tracking.phase === "returning"
      ? `편지는 도착했어요. ${carrier.name}이 ${formatDeliveryCountdown(tracking.remainingMs)} 뒤 돌아와요.`
      : `${carrier.name}이 지금 마음을 전하러 가고 있어요. 도착까지 ${formatDeliveryCountdown(tracking.remainingMs)} 남았어요.`;
    showToast(message);
    window.dispatchEvent(new CustomEvent("todayforest:special-friend-letter-preview-cancel", { detail: { key: carrier.key } }));
    return;
  }

  openSheet(els.letterComposerSheet);
  activeSpecialForestFriendPreviewKey = carrier.key;
  els.letterForm.reset();
  renderSpecialForestFriendPreviewComposer();
}

async function submitSpecialForestFriendPreviewLetter() {
  const carrier = activeSpecialForestFriendPreview();
  if (!carrier) return false;

  if (!selectedLetterRecipientId) {
    showToast("편지를 받을 친구를 골라 주세요.");
    return true;
  }

  const title = els.letterTitle.value.trim();
  const body = els.letterMessage.value.trim();
  if (!title) {
    showToast("편지 제목을 적어 주세요.");
    els.letterTitle.focus();
    return true;
  }
  if (!body) {
    showToast("전하고 싶은 이야기를 적어 주세요.");
    els.letterMessage.focus();
    return true;
  }

  const recipient = (state.friends || []).find((friend) => friend.id === selectedLetterRecipientId);
  if (!recipient || recipient.isDevTest) {
    showToast(`${carrier.name} 편지는 실제로 연결된 친구에게만 보낼 수 있어요.`);
    return true;
  }
  const recipientName = recipient.name;
  const submitButton = els.letterForm.querySelector('button[type="submit"]');
  const originalText = submitButton.textContent;
  submitButton.disabled = true;
  submitButton.textContent = `${carrier.name}이 편지를 품고 있어요…`;

  try {
    const { data, error } = await supabase.rpc("send_my_garden_special_friend_letter_v1", {
      p_friend_key: carrier.key,
      p_recipient_id: selectedLetterRecipientId,
      p_title: title,
      p_body: body,
    });
    if (error) throw error;

    const result = normalizeRpcRow(data) || {};
    const journey = {
      key: carrier.key,
      recipientName: result.recipient_nickname || recipientName,
      title,
      sentAt: result.sent_at || new Date().toISOString(),
      availableAt: result.available_at,
      returnAt: result.return_at,
      letterId: result.letter_id || "",
    };

    state.sentLetters = [{
      id: journey.letterId || `special-${Date.now()}`,
      to: journey.recipientName,
      title,
      deliveryKind: carrier.key,
      sentAt: journey.sentAt,
      availableAt: journey.availableAt,
      readAt: null,
      isSpecialFriend: true,
    }, ...(state.sentLetters || [])];
    window.__todayForestSentLetters = state.sentLetters;

    // 상상둥의 작업실 포인트 연동: 특별친구 편지 저장 성공 직후 forest_letter(+5P) 적립을 알린다.
    window.dispatchEvent(new CustomEvent("todayforest:garden-letter-sent", {
      detail: { letterId: result.letter_id || "", recipientName: journey.recipientName },
    }));
    if (!journey.availableAt || !journey.returnAt) {
      throw new Error("SPECIAL_FRIEND_DELIVERY_SETUP_FAILED");
    }

    trackTodayForestOperationalEvent("garden_letter_sent", {
      delivery_kind: carrier.key,
      delivery_minutes: 30,
    });

    clearSpecialForestFriendPreviewComposer({ notify: false });
    els.letterForm.reset();
    closeAllSheets();
    window.dispatchEvent(new CustomEvent("todayforest:special-friend-letter-started", { detail: journey }));
    showToast(`${carrier.name}이 편지를 품었어요.`);

    try {
      await loadGardenState();
      renderAll();
    } catch (refreshError) {
      console.warn("TodayForest special-friend letter refresh skipped:", refreshError);
    }
  } catch (error) {
    console.error("TodayForest special-friend letter send error:", error);
    showToast(databaseErrorMessage(error), 7000);
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = originalText || `${carrier.name}에게 편지 맡기기`;
  }
  return true;
}

function renderLetterComposer() {
  const friends = state.friends || [];
  if (!friends.length) {
    els.letterRecipientList.innerHTML = '<div class="empty-state">편지를 맡길 친구가 아직 없어요.<br />먼저 친구 초대 링크로 정원을 이어 주세요.</div>';
    return;
  }

  if (!friends.some((friend) => friend.id === selectedLetterRecipientId)) {
    selectedLetterRecipientId = friends[0].id;
  }

  els.letterRecipientList.innerHTML = friends.map((friend) => {
    const stage = stageForGrowth(friend.growth);
    const avatar = friend.avatarUrl
      ? `<img src="${escapeAttr(friend.avatarUrl)}" alt="${escapeAttr(friend.name)} 프로필 사진" />`
      : escapeHTML(friend.name.slice(0, 1));
    return `
      <button class="letter-recipient-choice ${friend.id === selectedLetterRecipientId ? "selected" : ""}" type="button" data-letter-recipient="${escapeAttr(friend.id)}">
        <span class="letter-recipient-avatar">${avatar}</span>
        <span>
          <span class="letter-recipient-name">${escapeHTML(friend.name)}${friend.isDevTest ? '<span class="dev-test-tag">DEV</span>' : ""}</span>
          <span class="letter-recipient-stage">마음 ${friend.growth}일째 · ${escapeHTML(stage.label)}${friend.isDevTest ? " · 개발 확인용" : ""}</span>
        </span>
      </button>
    `;
  }).join("");

  $$('[data-letter-recipient]').forEach((button) => {
    button.addEventListener("click", () => {
      selectedLetterRecipientId = button.dataset.letterRecipient;
      renderLetterComposer();
    });
  });

  const animal = currentAnimalVisitor();
  const chosenFriend = friends.find((friend) => friend.id === selectedLetterRecipientId);
  const destination = chosenFriend?.isDevTest
    ? "테스트 새싹의 나뭇가지에 도착한 뒤, 이 화면에서 읽음 상태까지 확인할 수 있어요."
    : "친구의 나뭇가지에 걸어둘 거예요.";

  if (!animal) {
    els.letterComposerTitle.textContent = "다음 숲친구를 기다리는 중";
    els.letterCarrierPreview.innerHTML = '<span class="carrier-icon" aria-hidden="true">🌿</span><p>지금은 정원에 머무는 숲친구가 없어요. 다음 방문을 기다려 주세요.</p>';
    els.letterForm.querySelector('button[type="submit"]').disabled = true;
    return;
  }

  const submitButton = els.letterForm.querySelector('button[type="submit"]');
  const isDevTestFriend = Boolean(chosenFriend?.isDevTest);
  els.letterComposerTitle.textContent = `${animal.name}에게 편지를 맡기기`;

  if (isDevTestFriend) {
    els.letterCarrierPreview.innerHTML = `<span class="carrier-icon" aria-hidden="true">${animal.icon}</span><p>${animal.name}에게 맡기면 바로 숲길로 출발해요. 테스트 새싹에게 보내는 편지는 DEV 확인용으로 1분 뒤 도착해요.</p>`;
    submitButton.textContent = `${animal.icon} 테스트 배송 · 1분`;
    els.letterComposerFootnote.textContent = "테스트 새싹에게만 적용되는 개발 확인용 배송이에요. 실제 친구에게 보내는 편지는 동물별 운영 시간으로 전해져요.";
  } else {
    els.letterCarrierPreview.innerHTML = `<span class="carrier-icon" aria-hidden="true">${animal.icon}</span><p>${animal.name}에게 맡기면 바로 숲길로 출발해요. 약 ${animal.deliveryHours}시간의 숲길을 따라 친구에게 전해져요.</p>`;
    submitButton.textContent = `${animal.icon} ${animal.name}에게 맡기기 · 약 ${animal.deliveryHours}시간`;
    els.letterComposerFootnote.textContent = "실제 친구에게 보내는 편지는 선택한 동물과 배송 시간이 함께 저장돼요.";
  }

  submitButton.disabled = false;
}

async function sendGardenLetter(event) {
  event.preventDefault();
  if (activeSpecialForestFriendPreview()) {
    await submitSpecialForestFriendPreviewLetter();
    return;
  }
  if (!currentUser) {
    showToast("내 정원을 먼저 로그인해 주세요.");
    return;
  }
  if (!selectedLetterRecipientId) {
    showToast("편지를 받을 친구를 골라 주세요.");
    return;
  }

  const title = els.letterTitle.value.trim();
  const body = els.letterMessage.value.trim();
  if (!title) {
    showToast("편지 제목을 적어 주세요.");
    els.letterTitle.focus();
    return;
  }
  if (!body) {
    showToast("전하고 싶은 이야기를 적어 주세요.");
    els.letterMessage.focus();
    return;
  }

  const visit = currentAnimalV2Visit();
  const animal = visit ? animalVisitors[visit.kind] : null;
  if (!visit || !animal) {
    showToast("그 숲친구는 이미 숲길을 따라 떠났어요.");
    closeAllSheets();
    return;
  }

  const selectedFriend = (state.friends || []).find((friend) => friend.id === selectedLetterRecipientId);
  const isDevTestFriend = Boolean(selectedFriend?.isDevTest);
  if (!isDevTestFriend && window.TodayForestOwlPost && typeof window.TodayForestOwlPost.hasExplicitHomeRegion === "function" && !window.TodayForestOwlPost.hasExplicitHomeRegion()) {
    showToast("편지를 보내기 전에 내 숲 지역(시·군)을 먼저 골라 주세요. 동·호수는 저장하지 않아요.");
    window.TodayForestOwlPost.openMailboxHub?.("region");
    return;
  }
  const submitButton = els.letterForm.querySelector('button[type="submit"]');
  const originalText = submitButton.textContent;

  submitButton.disabled = true;
  submitButton.textContent = `${animal.name}가 편지를 품고 출발해요…`;

  try {
    // 편지 저장과 선택한 한 마리의 출발을 같은 DEV v2 RPC 안에서 처리합니다.
    const result = isDevTestFriend
      ? await supabase.rpc("send_dev_test_garden_letter_with_dev_animal_v2", {
        p_visit_id: visit.id,
        p_test_friend_id: selectedLetterRecipientId,
        p_title: title,
        p_body: body,
      })
      : await supabase.rpc("send_garden_letter_with_dev_animal_v2", {
        p_visit_id: visit.id,
        p_recipient_id: selectedLetterRecipientId,
        p_title: title,
        p_body: body,
      });

    if (result.error) throw result.error;

    const letter = normalizeRpcRow(result.data) || {};
    if (!isDevTestFriend) {
      trackTodayForestOperationalEvent("garden_letter_sent", {
        delivery_kind: animal.kind,
        delivery_hours: animal.deliveryHours,
      });
    }

    const recipientName = letter.recipient_nickname || selectedFriend?.name || "친구";
    const speedHours = !isDevTestFriend && window.TodayForestOwlPost?.computeRealDeliveryHours
      ? window.TodayForestOwlPost.computeRealDeliveryHours(
          window.TodayForestOwlPost.loadRegions?.().homeId || "siheung",
          selectedFriend?.homeRegionId || null,
          animal.kind
        )
      : null;
    const effectiveHours = speedHours || animal.deliveryHours;
    const fallbackDeliveryMs = isDevTestFriend
      ? 60000
      : effectiveHours * 60 * 60 * 1000;
    const availableAt = letter.available_at || new Date(Date.now() + fallbackDeliveryMs).toISOString();
    const sentAt = new Date().toISOString();
    const outgoingId = letter.letter_id || `pending-${Date.now()}`;

    // 상상둥의 작업실 포인트 연동: 편지 저장 성공 직후 forest_letter(+5P) 적립을 알린다.
    window.dispatchEvent(new CustomEvent("todayforest:garden-letter-sent", {
      detail: { letterId: letter.letter_id || "", recipientName },
    }));

    rememberAnimalDelivery(outgoingId, animal, sentAt, availableAt, {
      to: recipientName,
      title,
      isDevTest: isDevTestFriend,
    });

    state.sentLetters = [{
      id: outgoingId,
      to: recipientName,
      title,
      deliveryKind: animal.kind,
      sentAt,
      availableAt,
      actualDeliveryHours: animal.deliveryHours,
      hasAnimalTracking: true,
      readAt: null,
      isDevTest: isDevTestFriend,
    }, ...(state.sentLetters || [])];

    // 서버도 이미 departing으로 전환했지만, 현재 화면에서는 짧은 편지 수령·출발 장면을 끝까지 보여줍니다.
    activeAnimalV2Visits = activeAnimalV2Visits.map((item) => (
      item.id === visit.id
        ? {
          ...item,
          visitState: "departing",
          departingAt: letter.departing_at || new Date().toISOString(),
          departureReason: "letter",
        }
        : item
    ));
    closeAnimalEncounterCard();
    els.letterForm.reset();
    closeAllSheets();
    renderAll();
    await leaveAnimalWithLetter(animal, visit.id);

    await syncMyGardenAnimalVisit({ silent: true, rerender: true });
    openSheet(els.lettersSheet);
    showToast(`${animal.name}가 ${recipientName}에게 보낼 편지를 품고 숲길로 출발했어요.`);

    try {
      await loadGardenState();
      renderAll();
      openSheet(els.lettersSheet);
    } catch (refreshError) {
      console.warn("TodayForest sent-letter refresh skipped:", refreshError);
    }
  } catch (error) {
    console.error("TodayForest DEV animal v2 letter send error:", error);
    const detail = String(error?.message || "").trim();
    if (detail.includes("ANIMAL_NOT_AVAILABLE")) {
      showToast("그 숲친구가 막 숲길로 돌아갔어요. 다른 친구를 기다려 볼까요?");
    } else {
      showToast(detail || "편지를 보내지 못했어요. 제목과 내용은 그대로 두었어요.");
    }
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = originalText || "숲친구에게 편지 맡기기";
  }
}

function sharedTreeReachedTarget(tree) {
  const target = Math.max(1, Number(tree?.targetSteps || 20));
  const progress = Math.max(0, Number(tree?.progressCount || 0));
  return progress >= target;
}

function sharedTreeIsComplete(tree) {
  // completed_at is the authoritative server completion marker.
  // The progress fallback keeps a 20/20 tree safely locked if an older server response is briefly cached.
  return Boolean(tree?.completedAt) || sharedTreeReachedTarget(tree);
}

function formatSharedTreeLifecycleDate(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "날짜를 확인할 수 없어요";
  return new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(date);
}

function sharedTreeForestTimeline(trees) {
  const safeTrees = (trees || []).filter(Boolean);
  const starts = safeTrees
    .map((tree) => tree.createdAt ? new Date(tree.createdAt).getTime() : Number.NaN)
    .filter(Number.isFinite);
  if (!starts.length) return { days: 0, startedAt: null, active: false };

  const active = safeTrees.some((tree) => !sharedTreeIsComplete(tree));
  const ends = safeTrees
    .map((tree) => {
      const value = tree.completedAt || tree.createdAt;
      return value ? new Date(value).getTime() : Number.NaN;
    })
    .filter(Number.isFinite);
  const startedAt = Math.min(...starts);
  const endedAt = active ? Date.now() : Math.max(...ends, startedAt);
  const days = Math.max(1, Math.floor((endedAt - startedAt) / 86400000) + 1);
  return { days, startedAt, active };
}

function sharedTreeForestDepth(completedCount, hasCurrent) {
  if (completedCount >= 7) {
    return {
      level: 5,
      title: "오래 이어온 시간이 둘만의 깊은 숲이 되었어요.",
      body: hasCurrent ? "완성한 나무들 사이에서 지금의 나무가 또 하나의 계절을 이어가고 있어요." : "여러 시절의 나무가 한곳에 머물며 두 사람만의 풍경을 만들고 있어요.",
    };
  }
  if (completedCount >= 4) {
    return {
      level: 4,
      title: "함께한 시간이 제법 깊은 숲으로 자랐어요.",
      body: hasCurrent ? "지난 나무의 기록은 남고, 지금의 나무가 그 곁에서 다음 시간을 쌓고 있어요." : "완성한 나무들이 서로의 곁을 채우며 한층 깊어진 숲을 만들고 있어요.",
    };
  }
  if (completedCount >= 2) {
    return {
      level: 3,
      title: "나무 사이에 두 사람만의 작은 숲길이 생겼어요.",
      body: hasCurrent ? "완성한 나무에서 이어진 시간이 지금 자라는 나무로 천천히 건너가고 있어요." : "서로 다른 시절의 나무가 나란히 머물며 함께한 시간을 이어주고 있어요.",
    };
  }
  return {
    level: 2,
    title: "첫 나무가 이 숲의 자리를 만들었어요.",
    body: hasCurrent ? "첫 번째 완성 기록 곁에서 지금의 나무가 두 사람의 다음 시간을 키우고 있어요." : "첫 번째 완성 나무가 다음 씨앗을 기다리며 두 사람의 시간을 지키고 있어요.",
  };
}

function sharedTreesForFriend(friendId) {
  return (state.sharedTrees || [])
    .filter((tree) => tree.partnerId === friendId)
    .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
}

function sharedTreeForFriend(friendId) {
  const trees = sharedTreesForFriend(friendId);
  return trees.find((tree) => !sharedTreeIsComplete(tree)) || trees[0] || null;
}

function sharedTreeInviteForFriend(friendId) {
  return (state.sharedTreeInvites || []).find((invite) => invite.otherUserId === friendId) || null;
}

function sharedTreeCurrentTreeForFriend(friendId) {
  return sharedTreesForFriend(friendId).find((tree) => !sharedTreeIsComplete(tree)) || null;
}

function sharedTreeNextCycleBusy(friendId) {
  return Boolean(friendId && sharedTreeNextCycleBusyFriendIds.has(friendId));
}

function updateSharedTreeNextCycleButtons(friendId, busy) {
  document.querySelectorAll("[data-invite-next-shared-tree], [data-loop-invite-next]").forEach((button) => {
    const targetFriendId = button.dataset.inviteNextSharedTree || button.dataset.loopInviteNext || "";
    if (targetFriendId !== friendId) return;

    if (busy) {
      if (!button.dataset.nextCycleOriginalText) {
        button.dataset.nextCycleOriginalText = button.textContent || "";
      }
      button.disabled = true;
      button.setAttribute("aria-busy", "true");
      button.textContent = "씨앗을 건네는 중";
      return;
    }

    button.disabled = false;
    button.removeAttribute("aria-busy");
    if (button.dataset.nextCycleOriginalText) {
      button.textContent = button.dataset.nextCycleOriginalText;
      delete button.dataset.nextCycleOriginalText;
    }
  });
}

function setSharedTreeNextCycleBusy(friendId, busy) {
  if (!friendId) return;
  if (busy) {
    sharedTreeNextCycleBusyFriendIds.add(friendId);
  } else {
    sharedTreeNextCycleBusyFriendIds.delete(friendId);
  }
  updateSharedTreeNextCycleButtons(friendId, busy);
}


function sharedTreeActionMarkup(friend) {
  const trees = sharedTreesForFriend(friend.id);
  const currentTree = trees.find((tree) => !sharedTreeIsComplete(tree)) || null;
  const completedCount = trees.filter((tree) => sharedTreeIsComplete(tree)).length;
  const invite = sharedTreeInviteForFriend(friend.id);

  if (friend.isDevTest) {
    if (trees.length) {
      return `<button class="shared-tree-open-button shared-tree-dev-open-button" type="button" data-view-together-forest="${escapeAttr(friend.id)}">🌲 DEV · 함께한 숲 보기</button>`;
    }
    return `
      <button class="shared-tree-dev-create-button" type="button" data-create-dev-shared-tree="${escapeAttr(friend.id)}">
        🌱 DEV · 함께 심어 보기
      </button>
      <span class="shared-tree-status muted">검수용 자동 수락 · 실제 친구 데이터는 건드리지 않아요</span>
    `;
  }

  if (trees.length) {
    const status = currentTree
      ? "나무가 함께 자라고 있어요"
      : invite?.direction === "incoming"
        ? "친구가 다음 씨앗을 건넸어요"
        : invite?.direction === "outgoing"
          ? "다음 씨앗을 천천히 기다리는 중이에요"
          : completedCount > 0
            ? `완성한 나무 ${completedCount}그루가 머물러 있어요`
            : "함께한 시간이 머물러 있어요";
    return `
      <div class="friend-shared-tree-summary">
        <span class="shared-tree-status together-forest-status"><span aria-hidden="true">🌲</span>${escapeHTML(status)}</span>
        <button class="shared-tree-open-button${currentTree ? "" : " is-complete"} friend-shared-tree-link" type="button" data-view-together-forest="${escapeAttr(friend.id)}">함께한 숲</button>
      </div>
    `;
  }

  if (invite?.direction === "incoming") {
    return `<button class="shared-tree-incoming-button" type="button" data-open-shared-tree-invite="${escapeAttr(invite.id)}">✦ 작은 씨앗이 도착했어요</button>`;
  }
  if (invite?.direction === "outgoing") {
    return '<span class="shared-tree-status">씨앗 제안을 기다리고 있어요</span>';
  }

  return `<button class="shared-tree-invite-button" type="button" data-invite-shared-tree="${escapeAttr(friend.id)}" data-friend-name="${escapeAttr(friend.name)}">🌱 같이 나무 키울래?</button>`;
}

function renderFriends() {
  const friends = state.friends || [];
  const hasDevTestFriend = friends.some((friend) => friend.isDevTest);
  els.friendCount.textContent = `${friends.length}명`;
  els.friendsTotal.textContent = `${friends.length}명`;
  els.devTestFriendBox.classList.toggle("is-qa-visible", LOCAL_QA_MODE_ENABLED && !hasDevTestFriend);
  els.devTestFriendBox.classList.toggle("is-active", hasDevTestFriend || !LOCAL_QA_MODE_ENABLED);

  if (!friends.length) {
    els.friendsList.innerHTML = '<div class="empty-state">아직 함께 자라는 친구가 없어요.<br />초대 링크를 보내면 친구의 나무도 이곳에 찾아와요.</div>';
    return;
  }

  els.friendsList.innerHTML = friends.map((friend) => {
    const stage = stageForGrowth(friend.growth);
    const avatar = friend.avatarUrl
      ? `<img src="${escapeAttr(friend.avatarUrl)}" alt="${escapeAttr(friend.name)} 프로필 사진" />`
      : escapeHTML(friend.name.slice(0, 1));
    return `
      <article class="friend-row ${friend.isDevTest ? "is-dev-test" : ""}">
        <div class="friend-row-main">
          <button class="friend-garden-open" type="button" data-view-friend="${escapeAttr(friend.id)}" aria-label="${escapeAttr(friend.name)}의 정원 보기">
            <span class="friend-avatar">${avatar}</span>
            <span class="friend-main">
              <span class="friend-name">${escapeHTML(friend.name)}${friend.isDevTest ? '<span class="dev-test-tag">DEV</span>' : ""}</span>
              <span class="friend-stage">마음 ${friend.growth}일째 · ${escapeHTML(stage.label)}${friend.isDevTest ? " · 개발 확인용" : ""}</span>
            </span>
            <span class="friend-view-cta" aria-hidden="true"><small>정원 보기</small><b>›</b></span>
          </button>
          <div class="friend-shared-tree-action">${sharedTreeActionMarkup(friend)}</div>
        </div>
      </article>
    `;
  }).join("");

  $$('[data-view-friend]').forEach((button) => {
    button.addEventListener("click", () => {
      void openFriendGarden(button.dataset.viewFriend);
    });
  });
  $$('[data-create-dev-shared-tree]').forEach((button) => {
    button.addEventListener("click", () => { createDevSharedTreePreview(button.dataset.createDevSharedTree); });
  });
  $$('[data-invite-shared-tree]').forEach((button) => {
    button.addEventListener("click", () => { void inviteSharedTree(button.dataset.inviteSharedTree); });
  });
  $$('[data-open-shared-tree-invite]').forEach((button) => {
    button.addEventListener("click", () => openSharedTreeInvite(button.dataset.openSharedTreeInvite));
  });
  $$('[data-view-together-forest]').forEach((button) => {
    button.addEventListener("click", () => openTogetherForest(button.dataset.viewTogetherForest));
  });
  $$('[data-view-shared-tree]').forEach((button) => {
    button.addEventListener("click", () => openSharedTree(button.dataset.viewSharedTree));
  });
}

function sharedTreeIdFromUrl() {
  return String(new URL(window.location.href).searchParams.get(SHARED_TREE_URL_PARAM) || "").trim();
}

function togetherForestFriendIdFromUrl() {
  return String(new URL(window.location.href).searchParams.get(TOGETHER_FOREST_URL_PARAM) || "").trim();
}

function setSharedTreeUrl(treeId = "") {
  const url = new URL(window.location.href);
  if (treeId) {
    url.searchParams.set(SHARED_TREE_URL_PARAM, treeId);
  } else {
    url.searchParams.delete(SHARED_TREE_URL_PARAM);
  }
  window.history.replaceState({}, document.title, `${url.pathname}${url.search}${url.hash}`);
}

function setTogetherForestUrl(friendId = "") {
  const url = new URL(window.location.href);
  if (friendId) {
    url.searchParams.set(TOGETHER_FOREST_URL_PARAM, friendId);
  } else {
    url.searchParams.delete(TOGETHER_FOREST_URL_PARAM);
  }
  url.searchParams.delete(SHARED_TREE_URL_PARAM);
  window.history.replaceState({}, document.title, `${url.pathname}${url.search}${url.hash}`);
}

function restoreSharedTreeFromUrl() {
  const forestFriendId = togetherForestFriendIdFromUrl();
  if (forestFriendId) activeTogetherForestFriendId = forestFriendId;

  const treeId = sharedTreeIdFromUrl();
  if (treeId) {
    return openSharedTree(treeId, { updateUrl: false, scroll: false, silent: true });
  }
  if (forestFriendId) {
    return openTogetherForest(forestFriendId, { updateUrl: false, scroll: false, silent: true });
  }
  return false;
}

function friendForSharedTree(tree) {
  return (state.friends || []).find((friend) => friend.id === tree.partnerId) || {
    id: tree.partnerId,
    name: "친구",
    avatarUrl: "",
  };
}

async function openSharedTreeInvite(inviteId) {
  // 백그라운드 로드가 끝나기 전에 씨앗 제안을 눌렀다면 세부 데이터를 먼저 불러옵니다.
  if (currentUser && gardenSecondaryLoadedForUser !== currentUser.id) {
    await ensureGardenSecondaryLoaded();
    renderAll();
  }
  const invite = (state.sharedTreeInvites || []).find((item) => item.id === inviteId && item.direction === "incoming");
  if (!invite) {
    showToast("이 씨앗 제안은 더 이상 기다리고 있지 않아요.");
    return;
  }
  const friend = (state.friends || []).find((item) => item.id === invite.otherUserId);
  const trees = sharedTreesForFriend(invite.otherUserId);
  const hasCurrentTree = trees.some((tree) => !sharedTreeIsComplete(tree));
  const isNextTreeInvite = !hasCurrentTree && trees.some((tree) => sharedTreeIsComplete(tree));

  pendingSharedTreeInvite = invite;
  els.sharedTreeInviteFrom.textContent = `${friend?.name || "친구"}의 정원`;
  if (els.sharedTreeInviteTitle) {
    els.sharedTreeInviteTitle.textContent = isNextTreeInvite
      ? "다음 나무도 함께 심어볼래? 🌿"
      : "우리 둘만의 나무 하나 키워볼래? 🌿";
  }
  if (els.sharedTreeInviteBody) {
    els.sharedTreeInviteBody.textContent = isNextTreeInvite
      ? "완성한 나무는 함께한 숲에 그대로 남아요. 새 씨앗을 심으면 두 사람의 다음 시간이 새로운 나무로 천천히 자라요."
      : "흙과 물, 햇빛과 영양처럼 서로 다른 돌봄을 이어가요. 둘의 선택이 만나면 혼자서는 만들 수 없는 나무가 자라요.";
  }
  els.acceptSharedTreeInviteButton.textContent = isNextTreeInvite ? "다음 나무 함께 심기" : "함께 심기";
  els.sharedTreeInviteModal.classList.remove("hidden");
}

function closeSharedTreeInviteModal() {
  pendingSharedTreeInvite = null;
  els.sharedTreeInviteModal.classList.add("hidden");
}

async function inviteSharedTree(friendId, { nextTree = false } = {}) {
  const friend = (state.friends || []).find((item) => item.id === friendId);
  if (!friendId || !friend || friend.isDevTest) return;

  const currentTree = sharedTreeCurrentTreeForFriend(friendId);
  if (currentTree) {
    showToast("이미 함께 자라는 나무가 있어요.");
    openSharedTree(currentTree.id);
    return;
  }

  const existingInvite = sharedTreeInviteForFriend(friendId);
  if (existingInvite?.direction === "incoming") {
    openSharedTreeInvite(existingInvite.id);
    return;
  }
  if (existingInvite?.direction === "outgoing") {
    showToast("이미 다음 씨앗을 건넸어요. 친구의 답을 기다리고 있어요.");
    if (activeTogetherForestFriendId === friendId) renderTogetherForest(friendId);
    return;
  }
  if (sharedTreeNextCycleBusy(friendId)) return;

  setSharedTreeNextCycleBusy(friendId, true);
  try {
    const { error } = await supabase.rpc("create_my_garden_shared_tree_invite", { p_friend_id: friendId });
    if (error) throw error;

    await loadGardenState();
    renderAll();
    renderFriends();
    if (activeTogetherForestFriendId === friendId) renderTogetherForest(friendId);
    if (activeSharedTreeId) renderSharedTreeView(activeSharedTreeId);

    showToast(nextTree
      ? `${friend.name}님에게 다음 나무의 씨앗을 건넸어요.`
      : `${friend.name}님에게 작은 씨앗을 보냈어요.`);
  } catch (error) {
    console.warn("TodayForest shared-tree invite error:", error);
    showToast(databaseErrorMessage(error));
  } finally {
    setSharedTreeNextCycleBusy(friendId, false);
    if (activeTogetherForestFriendId === friendId) renderTogetherForest(friendId);
  }
}


async function acceptSharedTreeInvite() {
  if (!pendingSharedTreeInvite) return;
  const invite = pendingSharedTreeInvite;
  const friendId = invite.otherUserId;

  const currentTree = sharedTreeCurrentTreeForFriend(friendId);
  if (currentTree) {
    closeSharedTreeInviteModal();
    showToast("이미 함께 자라는 나무가 있어요.");
    openSharedTree(currentTree.id);
    return;
  }
  if (sharedTreeNextCycleBusy(friendId)) return;

  const hadCompletedTree = sharedTreesForFriend(friendId).some((tree) => sharedTreeIsComplete(tree));
  const button = els.acceptSharedTreeInviteButton;
  const originalText = button.textContent;

  setSharedTreeNextCycleBusy(friendId, true);
  button.disabled = true;
  button.setAttribute("aria-busy", "true");
  button.textContent = "씨앗을 심는 중이에요";

  try {
    const { data, error } = await supabase.rpc("accept_my_garden_shared_tree_invite_v2", { p_invite_id: invite.id });
    if (error) throw error;

    const tree = normalizeRpcRow(data);
    const treeId = tree?.tree_id || "";
    closeSharedTreeInviteModal();
    await loadGardenState();
    renderAll();
    renderFriends();
    activeTogetherForestFriendId = friendId;

    const loadedTree = treeId
      ? (state.sharedTrees || []).find((item) => item.id === treeId)
      : sharedTreeCurrentTreeForFriend(friendId);
    const resolvedTreeId = loadedTree?.id || treeId;

    const openNewTree = () => {
      if (resolvedTreeId) {
        openSharedTree(resolvedTreeId);
      } else {
        openTogetherForest(friendId);
      }
    };

    const moment = (state.sharedTreeStartMoments || []).find((item) => item.treeId === resolvedTreeId)
      || (resolvedTreeId ? {
        treeId: resolvedTreeId,
        partnerId: friendId,
        sceneRole: "accepted",
        createdAt: new Date().toISOString(),
      } : null);

    if (!playSharedTreeStartMoment(moment, { onComplete: openNewTree })) {
      openNewTree();
      showToast(hadCompletedTree ? "함께한 숲에 다음 씨앗을 심었어요." : "둘만의 작은 씨앗을 심었어요.");
    }
  } catch (error) {
    console.warn("TodayForest shared-tree accept error:", error);
    showToast(databaseErrorMessage(error));
  } finally {
    setSharedTreeNextCycleBusy(friendId, false);
    if (button) {
      button.disabled = false;
      button.removeAttribute("aria-busy");
      button.textContent = originalText || "함께 심기";
    }
  }
}


function sharedTreeStartMomentForFriend(friendId) {
  return (state.sharedTreeStartMoments || []).find((moment) => moment.partnerId === friendId) || null;
}

function removeSharedTreeStartMomentFromState(treeId) {
  state.sharedTreeStartMoments = (state.sharedTreeStartMoments || []).filter((moment) => moment.treeId !== treeId);
}

async function markSharedTreeStartMomentSeen(treeId) {
  if (!treeId || !currentUser) return false;

  const { error } = await supabase.rpc("mark_my_garden_shared_tree_start_moment_seen", {
    p_tree_id: treeId,
  });
  if (error) {
    // 화면은 막지 않습니다. 서버 기록이 실패하면 다음 방문에 한 번 더 나타날 수 있습니다.
    console.warn("TodayForest shared-tree start moment mark skipped:", error);
    return false;
  }
  return true;
}

function sharedTreeStartMomentCopy(moment) {
  const friend = (state.friends || []).find((item) => item.id === moment.partnerId);
  const friendName = friend?.name || "친구";
  const hasCompletedTree = sharedTreesForFriend(moment.partnerId)
    .some((tree) => tree.id !== moment.treeId && sharedTreeIsComplete(tree));

  if (moment.sceneRole === "accepted") {
    return {
      role: "accepted",
      title: hasCompletedTree
        ? "둘의 다음 나무가 이 숲에 심겼어요."
        : "둘의 나무가 이 숲에 심겼어요.",
      body: hasCompletedTree
        ? "완성한 나무 곁에서, 두 사람의 다음 시간이 천천히 자라기 시작해요."
        : "작은 씨앗이 두 사람의 하루를 기다리며 천천히 자라기 시작해요.",
    };
  }

  return {
    role: "proposed",
    title: "친구가 씨앗을 함께 심었어요.",
    body: `${friendName}님이 네가 건넨 씨앗을 받아주었어요. 새 나무가 함께한 숲에서 조용히 기다리고 있어요.`,
  };
}

function playSharedTreeStartMoment(moment, { onComplete = null } = {}) {
  if (!moment || sharedTreeStartMomentPlaying || !els.sharedTreeStartMoment) return false;

  sharedTreeStartMomentPlaying = true;
  removeSharedTreeStartMomentFromState(moment.treeId);

  const copy = sharedTreeStartMomentCopy(moment);
  els.sharedTreeStartMoment.dataset.role = copy.role;
  els.sharedTreeStartMomentTitle.textContent = copy.title;
  els.sharedTreeStartMomentBody.textContent = copy.body;
  els.sharedTreeStartMoment.classList.remove("hidden", "is-visible", "is-leaving");
  document.documentElement.classList.add("shared-tree-start-moment-open");

  window.requestAnimationFrame(() => {
    window.requestAnimationFrame(() => els.sharedTreeStartMoment?.classList.add("is-visible"));
  });

  void markSharedTreeStartMomentSeen(moment.treeId);

  if (sharedTreeStartMomentTimer) window.clearTimeout(sharedTreeStartMomentTimer);
  sharedTreeStartMomentTimer = window.setTimeout(() => {
    els.sharedTreeStartMoment?.classList.add("is-leaving");
    els.sharedTreeStartMoment?.classList.remove("is-visible");

    window.setTimeout(() => {
      els.sharedTreeStartMoment?.classList.add("hidden");
      els.sharedTreeStartMoment?.classList.remove("is-leaving");
      document.documentElement.classList.remove("shared-tree-start-moment-open");
      sharedTreeStartMomentPlaying = false;
      sharedTreeStartMomentTimer = null;
      if (typeof onComplete === "function") onComplete();
    }, 280);
  }, SHARED_TREE_START_MOMENT_DURATION_MS);

  return true;
}

function showSharedTreeStartMomentForFriend(friendId) {
  if (sharedTreeStartMomentPlaying) return false;
  const moment = sharedTreeStartMomentForFriend(friendId);
  return moment ? playSharedTreeStartMoment(moment) : false;
}

function sharedTreeStageForProgress(progress, target) {
  if (progress >= target) return 6;
  const ratio = target > 0 ? progress / target : 0;
  if (ratio >= 0.8) return 5;
  if (ratio >= 0.6) return 4;
  if (ratio >= 0.4) return 3;
  if (ratio >= 0.2) return 2;
  return 1;
}

function sharedTreeImagePath(stage) {
  return `assets/garden/tree_growth/tree_stage${stage}_sunset.webp`;
}

const SHARED_TREE_V2_STAGE_CONFIG = Object.freeze({
  1: {
    title: "뿌리를 내리는 시간",
    description: "작은 벚나무가 새로운 흙에 뿌리를 내리고 있어요.",
    completeCopy: "첫 뿌리가 자리를 잡았어요.",
    careTypes: [
      {
        key: "soil",
        profileKey: "soilChoice",
        icon: "🪴",
        title: "흙 돌보기",
        description: "작은 벚나무가 편안히 머물 자리를 만들어요.",
        choices: [
          { key: "soft", label: "포슬하게 골라주기", hint: "뿌리가 넓게 길을 찾도록 도와줘요." },
          { key: "firm", label: "든든하게 다져주기", hint: "뿌리가 깊고 단단히 자리 잡도록 도와줘요." },
        ],
      },
      {
        key: "water",
        profileKey: "waterChoice",
        icon: "💧",
        title: "물 건네기",
        description: "뿌리 아래까지 물을 천천히 전해요.",
        choices: [
          { key: "gentle", label: "조금씩 스며들게 하기", hint: "잔잔한 물이 흙 사이로 천천히 번져요." },
          { key: "deep", label: "깊이 머금게 하기", hint: "뿌리 아래까지 포근한 물기가 머물러요." },
        ],
      },
    ],
  },
  2: {
    title: "새잎이 자라는 시간",
    description: "어린 벚나무가 빛과 영양을 기다리고 있어요.",
    completeCopy: "둘이 키운 어린 벚나무가 바람을 만났어요.",
    careTypes: [
      {
        key: "sunlight",
        profileKey: "sunlightChoice",
        icon: "☀️",
        title: "햇빛 비추기",
        description: "어린 벚나무가 따라갈 빛의 온도를 정해요.",
        choices: [
          { key: "morning", label: "아침빛 건네기", hint: "맑고 따뜻한 연두빛이 잎에 머물러요." },
          { key: "shade", label: "숲그늘 만들어주기", hint: "차분하고 깊은 초록빛이 잎에 스며들어요." },
        ],
      },
      {
        key: "nutrition",
        profileKey: "nutritionChoice",
        icon: "🌿",
        title: "영양 보태기",
        description: "새잎이 펼쳐질 모양을 도와줘요.",
        choices: [
          { key: "dense", label: "새잎을 촘촘하게 돕기", hint: "작은 잎들이 포근하게 모여 자라요." },
          { key: "broad", label: "잎을 넓게 펼치도록 돕기", hint: "큼직한 잎이 여유롭게 빛을 받아요." },
        ],
      },
    ],
  },
  3: {
    title: "가지를 펼치는 시간",
    description: "어린 나무가 어느 방향으로 팔을 뻗을지 고민하고 있어요.",
    completeCopy: "누군가 머물 수 있는 가지가 생겼어요.",
    careTypes: [
      {
        key: "branch",
        profileKey: "branchChoice",
        icon: "🌳",
        title: "가지 이끌기",
        description: "나무가 펼쳐질 방향을 조용히 잡아줘요.",
        choices: [
          { key: "upright", label: "하늘을 향해 세워주기", hint: "높고 단정한 가지가 하늘을 향해 자라요." },
          { key: "wide", label: "옆으로 넓게 펼쳐주기", hint: "포근한 그늘을 품은 가지가 넓게 퍼져요." },
        ],
      },
      {
        key: "habitat",
        profileKey: "habitatChoice",
        icon: "🐦",
        title: "머물 자리 만들기",
        description: "미래의 숲친구가 쉬어갈 곳을 남겨요.",
        choices: [
          { key: "nest", label: "작은 둥지 자리 남기기", hint: "새와 다람쥐가 발견할 작은 자리가 생겨요." },
          { key: "resting_shade", label: "편히 쉬는 그늘 만들기", hint: "토끼와 고슴도치가 쉬어갈 그늘이 생겨요." },
        ],
      },
    ],
  },
  4: {
    title: "꽃과 열매의 시간",
    description: "나무가 둘의 마지막 손길을 기다리고 있어요.",
    completeCopy: "둘의 모든 선택이 한 그루의 나무가 되었어요.",
    careTypes: [
      {
        key: "bloom",
        profileKey: "bloomChoice",
        icon: "🌸",
        title: "꽃을 깨우기",
        description: "꽃봉오리가 깨어날 빛을 건네요.",
        choices: [
          { key: "sunlight", label: "햇살로 천천히 깨우기", hint: "따뜻하고 밝은 꽃이 가지 사이로 피어나요." },
          { key: "night_dew", label: "밤이슬로 조용히 깨우기", hint: "차분한 꽃과 은은한 반짝임이 남아요." },
        ],
      },
      {
        key: "fruit",
        profileKey: "fruitChoice",
        icon: "✨",
        title: "열매에 마음 보태기",
        description: "이 나무가 품을 마지막 결실을 정해요.",
        choices: [
          { key: "sweet", label: "달콤한 향을 머물게 하기", hint: "둥글고 풍성한 열매가 숲친구를 불러요." },
          { key: "glow", label: "작은 빛을 품게 하기", hint: "밤의 숲에서도 은은하게 보이는 열매가 열려요." },
        ],
      },
    ],
  },
});

function sharedTreeV2Config(stage) {
  return SHARED_TREE_V2_STAGE_CONFIG[Math.min(4, Math.max(1, Number(stage || 1)))] || SHARED_TREE_V2_STAGE_CONFIG[1];
}

function sharedTreeV2ChoiceLabel(careType, choiceKey) {
  for (const stage of Object.values(SHARED_TREE_V2_STAGE_CONFIG)) {
    const care = stage.careTypes.find((item) => item.key === careType);
    const choice = care?.choices.find((item) => item.key === choiceKey);
    if (choice) return choice.label;
  }
  return "돌봄을 남겼어요";
}

function normalizeSharedTreeV2Detail(raw) {
  const row = normalizeRpcRow(raw);
  if (!row?.tree_id) return null;
  const profileRow = row.profile && typeof row.profile === "object" ? row.profile : {};
  const memberRow = row.my_member_state && typeof row.my_member_state === "object" ? row.my_member_state : {};
  return {
    treeId: row.tree_id,
    partnerId: row.partner_id,
    growthVersion: 2,
    status: row.status || "growing",
    currentStage: Number(row.current_stage || 1),
    stageEventCount: Number(row.stage_event_count || 0),
    stageEventTarget: Number(row.stage_event_target || 5),
    completedStageCount: Number(row.completed_stage_count || 0),
    createdAt: row.created_at,
    completedAt: row.completed_at || null,
    myCaredToday: Boolean(row.my_cared_today),
    partnerCaredToday: Boolean(row.partner_cared_today),
    careCounts: row.care_counts && typeof row.care_counts === "object" ? row.care_counts : {},
    profile: {
      soilChoice: profileRow.soil_choice || null,
      waterChoice: profileRow.water_choice || null,
      sunlightChoice: profileRow.sunlight_choice || null,
      nutritionChoice: profileRow.nutrition_choice || null,
      branchChoice: profileRow.branch_choice || null,
      habitatChoice: profileRow.habitat_choice || null,
      bloomChoice: profileRow.bloom_choice || null,
      fruitChoice: profileRow.fruit_choice || null,
      finalName: profileRow.final_name || "",
    },
    recentEvents: Array.isArray(row.recent_events) ? row.recent_events.map((event) => ({
      id: event.id,
      userId: event.user_id,
      isMine: Boolean(event.is_mine),
      stage: Number(event.stage || 1),
      careType: event.care_type || "",
      choiceKey: event.choice_key || "",
      recordDate: event.record_date || "",
      createdAt: event.created_at || null,
    })) : [],
    stageResults: Array.isArray(row.stage_results) ? row.stage_results : [],
    myMemberState: {
      birthSceneSeenAt: memberRow.birth_scene_seen_at || null,
      namePieceRole: memberRow.name_piece_role || null,
      namePieceKey: memberRow.name_piece_key || null,
      worldConsent: memberRow.world_consent,
    },
    bothNamePiecesReady: Boolean(row.both_name_pieces_ready),
    bothWorldConsent: Boolean(row.both_world_consent),
    placement: row.placement && typeof row.placement === "object" ? row.placement : {},
  };
}

function mergeSharedTreeV2Detail(raw) {
  const detail = normalizeSharedTreeV2Detail(raw);
  if (!detail) return null;
  const tree = (state.sharedTrees || []).find((item) => item.id === detail.treeId);
  if (!tree) return null;
  tree.growthVersion = 2;
  tree.partnerId = detail.partnerId || tree.partnerId;
  tree.currentStage = detail.currentStage;
  tree.stageEventCount = detail.stageEventCount;
  tree.completedStageCount = detail.completedStageCount;
  tree.progressCount = detail.completedAt ? 20 : Math.min(20, detail.completedStageCount * 5 + detail.stageEventCount);
  tree.targetSteps = 20;
  tree.createdAt = detail.createdAt || tree.createdAt;
  tree.completedAt = detail.completedAt;
  tree.myRecordedToday = detail.myCaredToday;
  tree.partnerRecordedToday = detail.partnerCaredToday;
  tree.finalName = detail.profile.finalName;
  tree.v2Detail = detail;
  return tree;
}

async function hydrateSharedTreeV2(treeId, { silent = true } = {}) {
  if (!treeId) return null;
  if (sharedTreeV2DetailRequests.has(treeId)) return sharedTreeV2DetailRequests.get(treeId);

  const request = (async () => {
    try {
      const { data, error } = await supabase.rpc("get_my_garden_shared_tree_v2", { p_tree_id: treeId });
      if (error) throw error;
      const tree = mergeSharedTreeV2Detail(data);
      if (tree && activeSharedTreeId === treeId) renderSharedTreeV2View(tree);
      if (tree && activeTogetherForestFriendId === tree.partnerId && !els.togetherForestView.classList.contains("hidden")) {
        renderTogetherForest(tree.partnerId);
      }
      return tree;
    } catch (error) {
      console.warn("TodayForest shared-tree v2 detail load skipped:", error);
      if (!silent) showToast(databaseErrorMessage(error));
      return null;
    } finally {
      sharedTreeV2DetailRequests.delete(treeId);
    }
  })();

  sharedTreeV2DetailRequests.set(treeId, request);
  return request;
}

function sharedTreeV2ImageStage(tree) {
  if (tree?.completedAt) return 6;
  const stage = Number(tree?.currentStage || tree?.v2Detail?.currentStage || 1);
  const count = Number(tree?.stageEventCount || tree?.v2Detail?.stageEventCount || 0);
  if (stage <= 1) return count >= 3 ? 1 : 1;
  if (stage === 2) return count >= 3 ? 3 : 2;
  if (stage === 3) return count >= 3 ? 4 : 3;
  return count >= 3 ? 5 : 4;
}

const SHARED_TREE_V2_STAGE_PROGRESS_COPY = Object.freeze({
  1: [
    "작은 벚나무가 새로운 흙에서 첫 손길을 기다리고 있어요.",
    "작은 벚나무가 흙의 결을 느끼며 뿌리 내릴 자리를 찾고 있어요.",
    "물기와 흙이 만나 뿌리 아래로 가느다란 길이 생겼어요.",
    "첫 뿌리가 흙 속으로 조심스럽게 뻗고 있어요.",
    "뿌리가 자리를 잡으며 작은 벚나무가 한결 단단해지고 있어요.",
  ],
  2: [
    "어린 벚나무가 빛과 영양을 기다리고 있어요.",
    "잔가지마다 어린 잎이 빛을 바라보고 있어요.",
    "새잎과 꽃이 한 겹씩 늘어나 나무의 표정을 만들기 시작했어요.",
    "잎의 색과 꽃의 빛이 두 사람의 선택을 따라 선명해지고 있어요.",
    "어린 벚나무가 바람을 맞을 준비를 마치고 있어요.",
  ],
  3: [
    "어린 줄기에서 첫 가지가 나올 자리를 찾고 있어요.",
    "한 갈래 가지가 조심스럽게 방향을 잡고 있어요.",
    "가지가 둘의 선택을 따라 하늘과 숲 쪽으로 뻗고 있어요.",
    "누군가 머물 작은 자리와 그늘이 모습을 드러내고 있어요.",
    "어린 나무의 실루엣이 거의 완성되었어요.",
  ],
  4: [
    "가지 끝의 꽃봉오리가 마지막 손길을 기다리고 있어요.",
    "첫 꽃봉오리가 조용히 빛을 머금고 있어요.",
    "꽃이 가지 사이로 번지며 나무의 마지막 색을 만들고 있어요.",
    "꽃 사이에 작은 열매가 맺히기 시작했어요.",
    "열매가 빛과 향을 품으며 탄생을 준비하고 있어요.",
  ],
});

function sharedTreeV2StageProgressCopy(tree) {
  if (tree?.completedAt) return "뿌리부터 열매까지, 두 사람의 돌봄이 한 그루에 남아 있어요.";
  const detail = tree?.v2Detail;
  const stage = Math.min(4, Math.max(1, Number(detail?.currentStage || tree?.currentStage || 1)));
  const count = Math.min(4, Math.max(0, Number(detail?.stageEventCount || tree?.stageEventCount || 0)));
  return SHARED_TREE_V2_STAGE_PROGRESS_COPY[stage]?.[count] || sharedTreeV2Config(stage).description;
}

function sharedTreeV2GrowthQaVisual(tree) {
  if (!SHARED_TREE_V2_GROWTH_QA || Number(tree?.growthVersion || 1) !== 2) return null;

  const stage = SHARED_TREE_V2_GROWTH_QA.stage;
  const count = Math.min(4, Math.max(0, Number(tree?.v2Detail?.stageEventCount || tree?.stageEventCount || 0)));
  const frame = SHARED_TREE_V2_GROWTH_QA.frame ?? (count <= 0 ? 0 : count <= 2 ? 1 : 2);
  const kindByStage = {
    1: "seed",
    2: "leafing",
    3: "branching",
    4: "fruiting",
    5: "complete",
  };

  return {
    src: `assets/garden/shared_tree_v2/stage${stage}-cherry.webp`,
    imageStage: stage,
    kind: kindByStage[stage] || "leafing",
    growthQaStage: stage,
    growthQaFrame: frame,
  };
}

function sharedTreeV2FrameForCount(count) {
  const safeCount = Math.min(4, Math.max(0, Number(count || 0)));
  return safeCount <= 0 ? 0 : safeCount <= 2 ? 1 : 2;
}

function sharedTreeV2VisualFrame(visual) {
  if (Number.isInteger(visual?.visualFrame)) return visual.visualFrame;
  if (Number.isInteger(visual?.growthQaFrame)) return visual.growthQaFrame;
  return 0;
}

function sharedTreeV2VisualSignature(visual) {
  if (!visual) return "";
  return `${visual.src || ""}|${Number(visual.imageStage || 0)}|${sharedTreeV2VisualFrame(visual)}`;
}

function dispatchSharedTreeV2MotionEvent(type, detail) {
  if (!els.sharedTreeView || typeof window.CustomEvent !== "function") return;
  els.sharedTreeView.dispatchEvent(new CustomEvent(type, { detail }));
}

function preloadSharedTreeV2Visual(src, timeoutMs = 1400) {
  if (!src) return Promise.resolve(false);
  return new Promise((resolve) => {
    const image = new Image();
    let settled = false;
    const finish = (ok) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(ok);
    };
    const timer = window.setTimeout(() => finish(false), timeoutMs);
    image.onload = () => finish(true);
    image.onerror = () => finish(false);
    image.src = src;
    if (image.complete && image.naturalWidth > 0) finish(true);
  });
}

function sharedTreeV2GrowthMomentDetail(previousVisual, nextVisual, { stageCompleted = false, completed = false, qa = false } = {}) {
  const previousFrame = sharedTreeV2VisualFrame(previousVisual);
  const nextFrame = sharedTreeV2VisualFrame(nextVisual);
  const previousStage = Number(previousVisual?.imageStage || 0);
  const nextStage = Number(nextVisual?.imageStage || 0);
  return {
    previous: {
      src: previousVisual?.src || "",
      frame: previousFrame,
      stage: previousStage,
    },
    next: {
      src: nextVisual?.src || "",
      frame: nextFrame,
      stage: nextStage,
    },
    stageChanged: previousStage !== nextStage || Boolean(stageCompleted),
    completed: Boolean(completed),
    qa: Boolean(qa),
  };
}

async function renderSharedTreeV2CareResult(updatedTree, previousVisual, result = {}) {
  if (!updatedTree) return { visualChanged: false, stageChanged: false, completed: false };

  const nextVisual = sharedTreeV2SceneVisual(updatedTree);
  const visualChanged = sharedTreeV2VisualSignature(previousVisual) !== sharedTreeV2VisualSignature(nextVisual);
  const completed = Boolean(updatedTree.completedAt);
  const momentDetail = sharedTreeV2GrowthMomentDetail(previousVisual, nextVisual, {
    stageCompleted: Boolean(result.stage_completed ?? result.stageCompleted),
    completed,
  });

  // 다른 단계 자산으로 넘어갈 때만 먼저 받아 두어 빈 프레임이 번쩍이지 않게 합니다.
  if (visualChanged && previousVisual?.src !== nextVisual?.src) {
    await preloadSharedTreeV2Visual(nextVisual.src);
  }
  if (visualChanged) {
    dispatchSharedTreeV2MotionEvent(SHARED_TREE_V2_GROWTH_WILL_CHANGE_EVENT, momentDetail);
  }

  renderSharedTreeV2View(updatedTree);

  window.requestAnimationFrame(() => {
    window.requestAnimationFrame(() => {
      if (visualChanged) {
        dispatchSharedTreeV2MotionEvent(SHARED_TREE_V2_GROWTH_DID_CHANGE_EVENT, momentDetail);
      }
      dispatchSharedTreeV2MotionEvent(SHARED_TREE_V2_CARE_SAVED_EVENT, {
        visualChanged,
        stageChanged: momentDetail.stageChanged,
        completed,
      });
    });
  });

  return {
    visualChanged,
    stageChanged: momentDetail.stageChanged,
    completed,
  };
}

function queueSharedTreeV2GrowthMomentQa(tree) {
  if (!SHARED_TREE_V2_GROWTH_MOMENT_QA || sharedTreeV2GrowthMomentQaPlayed || !tree) return;
  const targetVisual = sharedTreeV2SceneVisual(tree);
  const targetFrame = sharedTreeV2VisualFrame(targetVisual);
  const previousFrame = SHARED_TREE_V2_GROWTH_MOMENT_QA.fromFrame;
  const previousVisual = {
    ...targetVisual,
    visualFrame: previousFrame,
    growthQaFrame: previousFrame,
  };
  if (sharedTreeV2VisualSignature(previousVisual) === sharedTreeV2VisualSignature(targetVisual)) return;

  sharedTreeV2GrowthMomentQaPlayed = true;
  const momentDetail = sharedTreeV2GrowthMomentDetail(previousVisual, targetVisual, {
    stageCompleted: false,
    completed: Boolean(tree.completedAt),
    qa: true,
  });

  /*
    QA 주소는 서버 데이터상 목표 프레임으로 먼저 렌더링됩니다.
    기존 방식은 목표 프레임이 잠깐 보인 뒤 이전 프레임으로 되감겨 '끊김'처럼 느껴졌습니다.
    첫 페인트 전에 DOM을 이전 프레임으로 맞추고, 잠시 안정적으로 보여준 뒤 실제 저장 성공 흐름과
    같은 순서(이전 장면 복제 → 목표 프레임 반영 → 교차 전환)로 재생합니다.
  */
  if (els.sharedTreeView && !els.sharedTreeView.classList.contains("hidden")) {
    els.sharedTreeView.dataset.v2VisualFrame = String(previousFrame);
  }

  window.setTimeout(() => {
    if (!els.sharedTreeView || els.sharedTreeView.classList.contains("hidden")) return;
    dispatchSharedTreeV2MotionEvent(SHARED_TREE_V2_GROWTH_WILL_CHANGE_EVENT, momentDetail);
    els.sharedTreeView.dataset.v2VisualFrame = String(targetFrame);
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        dispatchSharedTreeV2MotionEvent(SHARED_TREE_V2_GROWTH_DID_CHANGE_EVENT, momentDetail);
      });
    });
  }, 520);
}

function sharedTreeV2SceneVisual(tree) {
  const growthQaVisual = sharedTreeV2GrowthQaVisual(tree);
  if (growthQaVisual) return growthQaVisual;

  const detail = tree?.v2Detail;
  const stage = Math.min(4, Math.max(1, Number(detail?.currentStage || tree?.currentStage || 1)));
  const count = Number(detail?.stageEventCount ?? tree?.stageEventCount ?? 0);

  // PHASE 7.6 운영 승격:
  // QA를 통과한 공통 카메라의 1~5단계 스프라이트를 실제 growth_version=2 나무에 사용합니다.
  // 실제 서버 단계·기록은 그대로 두고, 현재 단계의 돌봄 횟수만 3개 시각 프레임에 매핑합니다.
  // 완성 나무는 안정화가 끝난 5단계 마지막 프레임을 고정해 오래 남는 풍경으로 보여줍니다.
  if (tree?.completedAt) {
    return {
      src: "assets/garden/shared_tree_v2/stage5-cherry.webp",
      imageStage: 5,
      kind: "complete",
      visualFrame: 2,
    };
  }

  const frame = sharedTreeV2FrameForCount(count);
  const kindByStage = {
    1: frame === 0 ? "seed" : frame === 1 ? "rooting" : "first-sprout",
    2: "leafing",
    3: "branching",
    4: "fruiting",
  };

  return {
    src: `assets/garden/shared_tree_v2/stage${stage}-cherry.webp`,
    imageStage: stage,
    kind: kindByStage[stage] || "leafing",
    visualFrame: frame,
  };
}

function applySharedTreeV2SceneState(tree) {
  const detail = tree?.v2Detail;
  const visual = sharedTreeV2SceneVisual(tree);
  const latestEvent = detail?.recentEvents?.[0] || null;
  els.sharedTreeView.dataset.stage = String(visual.imageStage);
  els.sharedTreeView.dataset.v2Stage = String(detail?.currentStage || tree?.currentStage || 1);
  els.sharedTreeView.dataset.v2Step = String(Math.min(4, Math.max(0, Number(detail?.stageEventCount || tree?.stageEventCount || 0))));
  els.sharedTreeView.dataset.v2Scene = visual.kind;
  if (Number.isInteger(visual.visualFrame) && visual.visualFrame >= 0) {
    els.sharedTreeView.dataset.v2VisualFrame = String(visual.visualFrame);
  } else {
    delete els.sharedTreeView.dataset.v2VisualFrame;
  }

  if (Number.isInteger(visual.growthQaStage) && Number.isInteger(visual.growthQaFrame)) {
    els.sharedTreeView.dataset.v2GrowthQaStage = String(visual.growthQaStage);
    els.sharedTreeView.dataset.v2GrowthQaFrame = String(visual.growthQaFrame);
    els.sharedTreeView.dataset.v2GrowthQaLabel = `QA · ${visual.growthQaStage}단계 · 프레임 ${visual.growthQaFrame + 1}`;
  } else {
    delete els.sharedTreeView.dataset.v2GrowthQaStage;
    delete els.sharedTreeView.dataset.v2GrowthQaFrame;
    delete els.sharedTreeView.dataset.v2GrowthQaLabel;
  }

  // PHASE 7.5 이전 QA 속성이 남은 상태에서도 스타일이 섞이지 않도록 정리합니다.
  delete els.sharedTreeView.dataset.v2QaFrame;
  els.sharedTreeView.dataset.v2LastCare = latestEvent?.careType || "";
  els.sharedTreeView.dataset.v2Soil = detail?.profile?.soilChoice || "";
  els.sharedTreeView.dataset.v2Water = detail?.profile?.waterChoice || "";
  els.sharedTreeView.dataset.v2Habitat = detail?.profile?.habitatChoice || "";
  els.sharedTreeView.dataset.v2Bloom = detail?.profile?.bloomChoice || "";
  els.sharedTreeView.dataset.v2Fruit = detail?.profile?.fruitChoice || "";
  if (els.sharedTreeImage && els.sharedTreeImage.getAttribute("src") !== visual.src) {
    els.sharedTreeImage.src = visual.src;
  }
  return visual;
}

function sharedTreeV2EventSentence(event, friendName) {
  if (!event) return "아직 이 시기의 첫 손길을 기다리고 있어요.";
  const who = event.isMine ? "내가" : `${friendName}님이`;
  const action = sharedTreeV2ChoiceLabel(event.careType, event.choiceKey);
  return `${who} ‘${action}’를 선택했어요.`;
}

function sharedTreeV2SceneCopy(tree, friend) {
  const detail = tree.v2Detail;
  const config = sharedTreeV2Config(detail?.currentStage || tree.currentStage);
  if (tree.completedAt) return `${friend.name}와 함께 돌본 나무가 둘의 시간을 조용히 기억하고 있어요.`;
  if (!detail) return "나무가 두 사람의 돌봄을 불러오는 중이에요.";
  if (detail.myCaredToday && detail.partnerCaredToday) return "오늘은 두 사람의 손길이 한 나무에서 만났어요.";
  const partnerEvent = detail.recentEvents.find((event) => !event.isMine && event.stage === detail.currentStage);
  if (partnerEvent && !detail.myCaredToday) return `${friend.name}의 손길이 먼저 이곳에 머물러 있어요.`;
  if (detail.myCaredToday) return "오늘의 돌봄이 나무에 닿아 작은 변화가 시작됐어요.";
  return config.description;
}

function sharedTreeV2ThumbnailVisual(tree) {
  const completed = sharedTreeIsComplete(tree);
  const stage = completed
    ? 5
    : Math.min(4, Math.max(1, Number(tree?.currentStage || tree?.v2Detail?.currentStage || 1)));
  const count = Number(tree?.stageEventCount ?? tree?.v2Detail?.stageEventCount ?? 0);
  return {
    src: `assets/garden/shared_tree_v2/stage${stage}-cherry.webp`,
    stage,
    frame: completed ? 2 : sharedTreeV2FrameForCount(count),
  };
}

function togetherForestTreeCardMarkup(tree, { current = false, index = 0, archiveHidden = false } = {}) {
  const isV2 = Number(tree.growthVersion || 1) === 2;
  const startDate = formatSharedTreeLifecycleDate(tree.createdAt);
  const completeDate = tree.completedAt ? formatSharedTreeLifecycleDate(tree.completedAt) : "";
  let stage;
  let title;
  let meta;
  let kicker;
  let thumbnail;
  let usesApprovedSprite = false;

  if (isV2) {
    const config = sharedTreeV2Config(tree.currentStage || 1);
    const visual = sharedTreeV2ThumbnailVisual(tree);
    stage = visual.stage;
    title = current ? config.title : (tree.finalName || `${completeDate || startDate}의 나무`);
    const stageNumber = Number(tree.currentStage || 1);
    const progress = Math.min(20, Math.max(0, Number(tree.progressCount || 0)));
    meta = current
      ? `${stageNumber === 4 ? "마지막 성장 중" : `${stageNumber}단계`} · 손길 ${progress} / 20`
      : `${startDate}에 시작${completeDate ? ` · ${completeDate}에 완성` : ""}`;
    kicker = current ? "GROWING TOGETHER" : "OUR MEMORY TREE";
    usesApprovedSprite = true;
    thumbnail = `
      <span class="together-forest-v2-sprite" data-v2-thumb-frame="${visual.frame}" aria-hidden="true">
        <img src="${escapeAttr(visual.src)}" alt="" />
      </span>`;
  } else {
    const target = Math.max(1, Number(tree.targetSteps || 20));
    const progress = Math.min(target, Math.max(0, Number(tree.progressCount || 0)));
    stage = sharedTreeStageForProgress(progress, target);
    title = current ? "지금 함께 자라는 나무" : `${completeDate || startDate}의 나무`;
    meta = current
      ? `빛 ${progress} / ${target} · ${startDate}에 시작`
      : `${startDate}에 시작${completeDate ? ` · ${completeDate}에 완성` : ""}`;
    kicker = current ? "GROWING TOGETHER" : "OUR MEMORY TREE";

    if (!current) {
      usesApprovedSprite = true;
      thumbnail = `
        <span class="together-forest-v2-sprite" data-v2-thumb-frame="2" aria-hidden="true">
          <img src="assets/garden/shared_tree_v2/stage5-cherry.webp" alt="" />
        </span>`;
    } else {
      thumbnail = `<img src="${escapeAttr(sharedTreeImagePath(stage))}" alt="" />`;
    }
  }

  const aria = current ? "현재 함께 키우는 공유나무 보기" : `${index + 1}번째 완성 공유나무 보기`;
  return `
    <button class="together-forest-tree-card${current ? " is-current" : " is-complete"}${isV2 ? " is-v2" : ""}${usesApprovedSprite && !isV2 ? " has-approved-completion-thumb" : ""}${archiveHidden ? " is-archive-hidden" : ""}" type="button" data-view-shared-tree="${escapeAttr(tree.id)}" aria-label="${escapeAttr(aria)}">
      <span class="together-forest-tree-thumb${usesApprovedSprite ? " has-v2-sprite" : ""}" aria-hidden="true">
        ${thumbnail}
      </span>
      <span class="together-forest-tree-copy">
        <span class="together-forest-tree-kicker">${kicker}</span>
        <strong>${escapeHTML(title)}</strong>
        <span>${escapeHTML(meta)}</span>
      </span>
      <span class="together-forest-tree-arrow" aria-hidden="true">›</span>
    </button>
  `;
}


function togetherForestNextSeedMarkup(friend, invite, { hasCompleted = true } = {}) {
  const busy = sharedTreeNextCycleBusy(friend.id);

  if (invite?.direction === "incoming") {
    return `
      <div class="together-forest-next-seed is-incoming" aria-live="polite">
        <span class="together-forest-next-seed-icon" aria-hidden="true">✦</span>
        <div class="together-forest-next-seed-copy">
          <strong>${escapeHTML(friend.name)}님이 ${hasCompleted ? "다음 " : ""}씨앗을 건넸어요</strong>
          <p>원할 때 확인하고 수락하면 ${hasCompleted ? "완성한 나무 곁에서 " : ""}새 나무가 자라기 시작해요.</p>
        </div>
        <button class="together-forest-next-seed-button" type="button" data-open-shared-tree-invite="${escapeAttr(invite.id)}">${hasCompleted ? "다음 씨앗 확인하기" : "씨앗 확인하기"}</button>
      </div>
    `;
  }

  if (invite?.direction === "outgoing") {
    return `
      <div class="together-forest-next-seed is-waiting" aria-live="polite">
        <span class="together-forest-next-seed-icon" aria-hidden="true">🌱</span>
        <div class="together-forest-next-seed-copy">
          <strong>${hasCompleted ? "다음 " : ""}씨앗을 건넸어요</strong>
          <p>친구가 원할 때 수락하면 새 나무가 시작돼요. ${hasCompleted ? "기다리는 동안 이전 나무는 그대로 머물러 있어요." : "한 번만 건넨 씨앗이 조용히 답을 기다려요."}</p>
        </div>
        <span class="together-forest-next-seed-state">친구의 답을 기다리는 중</span>
      </div>
    `;
  }

  return `
    <div class="together-forest-next-seed${busy ? " is-busy" : ""}" aria-live="polite">
      <span class="together-forest-next-seed-icon" aria-hidden="true">🌱</span>
      <div class="together-forest-next-seed-copy">
        <strong>${hasCompleted ? "다음 나무를 함께 시작해볼까요?" : "첫 나무를 함께 시작해볼까요?"}</strong>
        <p>${hasCompleted ? "완성한 나무는 이곳에 남고, 새 씨앗은 두 사람의 다음 시간을 담아요." : "씨앗을 건네면 친구가 수락한 뒤 둘의 첫 나무가 시작돼요."}</p>
      </div>
      <button class="together-forest-next-seed-button" type="button" data-invite-next-shared-tree="${escapeAttr(friend.id)}"${busy ? ' disabled aria-busy="true"' : ""}>${busy ? "씨앗을 건네는 중" : (hasCompleted ? "다음 씨앗 건네기" : "씨앗 건네기")}</button>
    </div>
  `;
}


function togetherForestPathPeriod() {
  if (TOGETHER_FOREST_AMBIENCE_QA_PERIOD) return TOGETHER_FOREST_AMBIENCE_QA_PERIOD;
  const hour = new Date().getHours();
  if (hour >= 19 || hour < 6) return "night";
  if (hour >= 16) return "sunset";
  return "day";
}

function togetherForestDepthQaCompletedTrees(completedTrees) {
  const requestedCount = TOGETHER_FOREST_DEPTH_QA?.completedCount;
  if (!requestedCount || !completedTrees.length) return completedTrees;

  const newestTree = completedTrees[0];
  const parsedNewestTime = new Date(newestTree.completedAt || newestTree.createdAt || Date.now()).getTime();
  const newestTime = Number.isFinite(parsedNewestTime) ? parsedNewestTime : Date.now();
  const dayMs = 24 * 60 * 60 * 1000;

  return Array.from({ length: requestedCount }, (_, index) => {
    const realTree = completedTrees[index];
    if (realTree) return realTree;

    const sourceTree = completedTrees[index % completedTrees.length] || newestTree;
    const completedAt = new Date(newestTime - (index * 14 * dayMs)).toISOString();
    const createdAt = new Date(newestTime - ((index * 14 + 28) * dayMs)).toISOString();

    return {
      ...sourceTree,
      // QA 나무를 눌러도 실제 최근 완성 기록이 열리도록 원본 ID를 유지합니다.
      id: sourceTree.id,
      finalName: `QA ${index + 1}번째 나무`,
      createdAt,
      completedAt,
      updatedAt: completedAt,
      forestDepthQaPreview: true,
    };
  });
}

function togetherForestPathTreeTitle(tree, { current = false } = {}) {
  if (current) return "지금 자라는 나무";
  const fallbackDate = formatSharedTreeLifecycleDate(tree.completedAt || tree.createdAt);
  return tree.finalName || `${fallbackDate}의 나무`;
}

function togetherForestPathTreeVisual(tree) {
  const isV2 = Number(tree?.growthVersion || 1) === 2;
  const complete = sharedTreeIsComplete(tree);
  if (isV2 || complete) {
    const visual = isV2
      ? sharedTreeV2ThumbnailVisual(tree)
      : { src: "assets/garden/shared_tree_v2/stage5-cherry.webp", frame: 2 };
    return { ...visual, triptych: true };
  }

  const target = Math.max(1, Number(tree?.targetSteps || 20));
  const progress = Math.min(target, Math.max(0, Number(tree?.progressCount || 0)));
  const stage = sharedTreeStageForProgress(progress, target);
  return {
    src: sharedTreeImagePath(stage),
    frame: 0,
    triptych: false,
  };
}

function togetherForestPathTreeMarkup(tree, slot, { current = false, labelVisible = false } = {}) {
  const visual = togetherForestPathTreeVisual(tree);
  const title = togetherForestPathTreeTitle(tree, { current });
  const stateLabel = current ? "지금 자라는 중" : (labelVisible ? title : "완성된 기억");
  const classNames = [
    "together-forest-path-tree",
    current ? "is-current" : "is-complete",
    labelVisible ? "has-visible-label" : "is-deep",
  ].join(" ");
  const flip = Number(slot.flip) === -1 ? -1 : 1;
  const rotate = Number.isFinite(Number(slot.rotate)) ? Number(slot.rotate) : 0;
  const style = [
    `--forest-x:${slot.x}%`,
    `--forest-y:${slot.y}%`,
    `--forest-scale:${slot.scale}`,
    `--forest-z:${slot.z}`,
    `--forest-flip:${flip}`,
    `--forest-rotate:${rotate}deg`,
  ].join(";");
  const spriteClass = visual.triptych ? " is-triptych" : "";
  const frameAttr = visual.triptych ? ` data-v2-thumb-frame="${visual.frame}"` : "";
  const aria = current ? `${title} 보기` : `${title}의 완성 기록 보기`;

  return `
    <button class="${classNames}" type="button" data-view-shared-tree="${escapeAttr(tree.id)}" style="${style}" aria-label="${escapeAttr(aria)}">
      <span class="together-forest-path-tree-glow" aria-hidden="true"></span>
      <span class="together-forest-path-tree-sprite${spriteClass}"${frameAttr} aria-hidden="true">
        <img src="${escapeAttr(visual.src)}" alt="" />
      </span>
      <span class="together-forest-path-tree-label">${escapeHTML(stateLabel)}</span>
    </button>`;
}


// PHASE 9.2: 완성된 나무의 고유 정보에서만 흔적을 만들기 때문에
// 새로고침하거나 두 참여자가 각각 들어와도 같은 종류와 위치가 유지됩니다.
function togetherForestStableHash(value) {
  let hash = 2166136261;
  const source = String(value || "");
  for (let index = 0; index < source.length; index += 1) {
    hash ^= source.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function togetherForestTraceTreeKey(tree) {
  return [
    tree?.id || "tree",
    tree?.completedAt || tree?.createdAt || "time",
    tree?.finalName || "name",
  ].join("|");
}

const TOGETHER_FOREST_TRACE_CATALOG = Object.freeze([
  Object.freeze({
    type: "footsteps",
    label: "작은 발자국",
    message: "작은 발자국이 이 숲을 지나갔어요.",
    icon: `
      <svg viewBox="0 0 28 28" aria-hidden="true" focusable="false">
        <g fill="currentColor">
          <ellipse cx="10.1" cy="16.8" rx="3.2" ry="4.7" transform="rotate(-24 10.1 16.8)"></ellipse>
          <circle cx="5.8" cy="11.1" r="1.45"></circle>
          <circle cx="8.4" cy="8.9" r="1.35"></circle>
          <circle cx="11.3" cy="8.4" r="1.25"></circle>
          <ellipse cx="18.4" cy="11.5" rx="3.1" ry="4.6" transform="rotate(24 18.4 11.5)"></ellipse>
          <circle cx="17.1" cy="5.3" r="1.25"></circle>
          <circle cx="20" cy="5.9" r="1.35"></circle>
          <circle cx="22.2" cy="8.1" r="1.45"></circle>
        </g>
      </svg>`,
  }),
  Object.freeze({
    type: "leaf",
    label: "떨어진 잎",
    message: "바람이 두고 간 잎 하나가 나무 곁에 머물렀어요.",
    icon: `
      <svg viewBox="0 0 28 28" aria-hidden="true" focusable="false">
        <path d="M22.7 5.4C15.9 5.5 8.4 8.8 7 15.4c-.9 4.1 2.3 7 6.1 5.8 6-1.9 8.5-8.5 9.6-15.8Z" fill="currentColor"></path>
        <path d="M6.2 22.8c3.1-4.8 7.3-8.4 12.7-11.1" fill="none" stroke="rgba(255,255,255,.72)" stroke-width="1.3" stroke-linecap="round"></path>
      </svg>`,
  }),
  Object.freeze({
    type: "wildflower",
    label: "조그만 들꽃",
    message: "두 사람이 없는 동안 들꽃 하나가 피어났어요.",
    icon: `
      <svg viewBox="0 0 28 28" aria-hidden="true" focusable="false">
        <path d="M14 14.2c-.2 3.4-.2 6.3.2 9" fill="none" stroke="#64826a" stroke-width="1.8" stroke-linecap="round"></path>
        <path d="M14 19.6c-2.8-.1-4.4-1.2-5.3-3.1 2.8-.2 4.6.8 5.3 3.1Zm.1-2.4c2.7-.2 4.5-1.3 5.5-3.2-2.8-.1-4.7.9-5.5 3.2Z" fill="#83a983"></path>
        <g fill="currentColor">
          <ellipse cx="14" cy="8.1" rx="2.3" ry="4"></ellipse>
          <ellipse cx="14" cy="8.1" rx="2.3" ry="4" transform="rotate(72 14 8.1)"></ellipse>
          <ellipse cx="14" cy="8.1" rx="2.3" ry="4" transform="rotate(144 14 8.1)"></ellipse>
          <ellipse cx="14" cy="8.1" rx="2.3" ry="4" transform="rotate(216 14 8.1)"></ellipse>
          <ellipse cx="14" cy="8.1" rx="2.3" ry="4" transform="rotate(288 14 8.1)"></ellipse>
        </g>
        <circle cx="14" cy="8.1" r="2.1" fill="#f3cf72"></circle>
      </svg>`,
  }),
]);

function togetherForestTraceSelection(pageState, slots) {
  const traceCount = pageState.trees.length >= 4 ? 2 : 1;
  const candidates = pageState.trees.map((tree, index) => {
    const key = togetherForestTraceTreeKey(tree);
    return {
      tree,
      slot: slots[index],
      key,
      score: togetherForestStableHash(`${key}|trace-pick`),
    };
  }).sort((a, b) => a.score - b.score);

  if (candidates.length <= traceCount) return candidates;

  const selected = [candidates[0]];
  if (traceCount === 1) return selected;

  const first = candidates[0].slot;
  const separated = candidates.find((candidate, index) => {
    if (index === 0) return false;
    const dx = candidate.slot.x - first.x;
    const dy = (candidate.slot.y - first.y) * 1.15;
    return Math.hypot(dx, dy) >= 24;
  });
  selected.push(separated || candidates[1]);
  return selected;
}

function togetherForestTraceMarkup(pageState, slots) {
  if (!pageState.trees.length) return "";

  return togetherForestTraceSelection(pageState, slots).map((entry, traceIndex) => {
    const seed = togetherForestStableHash(`${entry.key}|trace-detail`);
    const trace = TOGETHER_FOREST_TRACE_CATALOG[seed % TOGETHER_FOREST_TRACE_CATALOG.length];
    let direction = seed % 2 === 0 ? -1 : 1;
    if (entry.slot.x < 27) direction = 1;
    if (entry.slot.x > 73) direction = -1;

    const offsetX = direction * (9 + ((seed >>> 3) % 5));
    const offsetY = 6 + ((seed >>> 8) % 4);
    const x = Math.max(8, Math.min(92, entry.slot.x + offsetX));
    const y = Math.max(35, Math.min(84, entry.slot.y + offsetY));
    const rotate = -11 + ((seed >>> 12) % 23);
    const scale = .88 + (((seed >>> 17) % 18) / 100);
    // PHASE 9.2.2: 화면 아래쪽 흔적은 말풍선을 다시 위로 열되,
    // 가까운 나무 라벨을 피하도록 화면 안쪽 방향으로 정렬합니다.
    const isLowerZone = y >= 65;
    const sideClass = isLowerZone
      ? (x < 45 ? "is-near-left" : x > 55 ? "is-near-right" : "is-centered")
      : (x < 28 ? "is-near-left" : x > 72 ? "is-near-right" : "is-centered");
    const verticalClass = `is-message-above${isLowerZone ? " is-lower-zone" : ""}`;
    const style = [
      `--trace-x:${x}%`,
      `--trace-y:${y}%`,
      `--trace-rotate:${rotate}deg`,
      `--trace-scale:${scale.toFixed(2)}`,
      `--trace-delay:${(.16 + traceIndex * .11).toFixed(2)}s`,
    ].join(";");
    const traceId = `${pageState.page}-${traceIndex}-${seed}`;

    return `
      <button class="together-forest-trace is-${trace.type} ${sideClass} ${verticalClass}" type="button" data-forest-trace="${escapeAttr(traceId)}" style="${style}" aria-label="${escapeAttr(trace.label)} 살펴보기" aria-expanded="false">
        <span class="together-forest-trace-touch" aria-hidden="true"></span>
        <span class="together-forest-trace-icon" aria-hidden="true">${trace.icon}</span>
        <span class="together-forest-trace-message" role="status" aria-hidden="true">${escapeHTML(trace.message)}</span>
      </button>`;
  }).join("");
}

function closeTogetherForestTraceMessage() {
  if (togetherForestTraceMessageTimer) {
    window.clearTimeout(togetherForestTraceMessageTimer);
    togetherForestTraceMessageTimer = null;
  }
  if (activeTogetherForestTraceButton) {
    activeTogetherForestTraceButton.classList.remove("is-revealed");
    activeTogetherForestTraceButton.setAttribute("aria-expanded", "false");
    activeTogetherForestTraceButton.querySelector(".together-forest-trace-message")?.setAttribute("aria-hidden", "true");
    activeTogetherForestTraceButton = null;
  }
}

function revealTogetherForestTraceMessage(button) {
  if (!button) return;
  if (activeTogetherForestTraceButton === button && button.classList.contains("is-revealed")) {
    closeTogetherForestTraceMessage();
    return;
  }

  closeTogetherForestTraceMessage();
  activeTogetherForestTraceButton = button;
  button.classList.add("is-revealed");
  button.setAttribute("aria-expanded", "true");
  button.querySelector(".together-forest-trace-message")?.setAttribute("aria-hidden", "false");
  togetherForestTraceMessageTimer = window.setTimeout(() => {
    closeTogetherForestTraceMessage();
  }, TOGETHER_FOREST_TRACE_MESSAGE_DURATION_MS);
}

function togetherForestPathSlots(pageState) {
  const count = Math.max(1, Math.min(TOGETHER_FOREST_PATH_PAGE_SIZE, pageState.trees.length));
  const entrancePresets = {
    1: [
      { x: 23, y: 67, scale: 1.03, z: 14, flip: 1, rotate: -1 },
    ],
    2: [
      { x: 23, y: 67, scale: 1.03, z: 14, flip: 1, rotate: -1 },
      { x: 77, y: 68, scale: 1.02, z: 15, flip: -1, rotate: 1 },
    ],
    3: [
      { x: 23, y: 67, scale: 1.03, z: 14, flip: 1, rotate: -1 },
      { x: 77, y: 68, scale: 1.02, z: 15, flip: -1, rotate: 1 },
      { x: 49, y: 52, scale: .84, z: 10, flip: 1, rotate: .5 },
    ],
    4: [
      { x: 23, y: 67, scale: 1.03, z: 14, flip: 1, rotate: -1 },
      { x: 77, y: 68, scale: 1.02, z: 15, flip: -1, rotate: 1 },
      { x: 39, y: 51, scale: .82, z: 10, flip: -1, rotate: -1 },
      { x: 67, y: 49, scale: .78, z: 9, flip: 1, rotate: 1 },
    ],
    5: [
      { x: 23, y: 67, scale: 1.03, z: 14, flip: 1, rotate: -1 },
      { x: 77, y: 68, scale: 1.02, z: 15, flip: -1, rotate: 1 },
      { x: 39, y: 51, scale: .82, z: 10, flip: -1, rotate: -1 },
      { x: 67, y: 49, scale: .78, z: 9, flip: 1, rotate: 1 },
      { x: 27, y: 41, scale: .62, z: 7, flip: 1, rotate: .5 },
    ],
    6: [
      { x: 23, y: 67, scale: 1.03, z: 14, flip: 1, rotate: -1 },
      { x: 77, y: 68, scale: 1.02, z: 15, flip: -1, rotate: 1 },
      { x: 39, y: 51, scale: .82, z: 10, flip: -1, rotate: -1 },
      { x: 67, y: 49, scale: .78, z: 9, flip: 1, rotate: 1 },
      { x: 27, y: 41, scale: .62, z: 7, flip: 1, rotate: .5 },
      { x: 82, y: 42, scale: .60, z: 6, flip: -1, rotate: -.5 },
    ],
  };
  const deeperPresets = {
    1: [
      { x: 51, y: 66, scale: 1.12, z: 15, flip: 1, rotate: 0 },
    ],
    2: [
      { x: 37, y: 67, scale: 1.05, z: 15, flip: 1, rotate: -1 },
      { x: 66, y: 66, scale: 1.04, z: 14, flip: -1, rotate: 1 },
    ],
    3: [
      { x: 24, y: 69, scale: 1.00, z: 15, flip: 1, rotate: -1 },
      { x: 51, y: 59, scale: .94, z: 13, flip: -1, rotate: .5 },
      { x: 78, y: 69, scale: 1.00, z: 14, flip: -1, rotate: 1 },
    ],
    4: [
      { x: 24, y: 70, scale: 1.01, z: 15, flip: 1, rotate: -1 },
      { x: 78, y: 70, scale: 1.00, z: 14, flip: -1, rotate: 1 },
      { x: 41, y: 54, scale: .82, z: 11, flip: -1, rotate: -1 },
      { x: 65, y: 52, scale: .79, z: 10, flip: 1, rotate: 1 },
    ],
    5: [
      { x: 22, y: 70, scale: 1.01, z: 15, flip: 1, rotate: -1 },
      { x: 79, y: 70, scale: 1.00, z: 14, flip: -1, rotate: 1 },
      { x: 40, y: 55, scale: .83, z: 11, flip: -1, rotate: -1 },
      { x: 66, y: 53, scale: .78, z: 10, flip: 1, rotate: 1 },
      { x: 52, y: 41, scale: .63, z: 7, flip: 1, rotate: .5 },
    ],
    6: [
      { x: 21, y: 70, scale: 1.02, z: 15, flip: 1, rotate: -1 },
      { x: 79, y: 70, scale: 1.00, z: 14, flip: -1, rotate: 1 },
      { x: 40, y: 56, scale: .83, z: 11, flip: -1, rotate: -1 },
      { x: 66, y: 53, scale: .78, z: 10, flip: 1, rotate: 1 },
      { x: 24, y: 42, scale: .63, z: 7, flip: 1, rotate: .5 },
      { x: 82, y: 40, scale: .58, z: 6, flip: -1, rotate: -.5 },
    ],
  };

  return (pageState.page === 0 ? entrancePresets : deeperPresets)[count];
}

function togetherForestPathPageState(friendId, currentTree, completedTrees) {
  const frontCapacity = currentTree ? TOGETHER_FOREST_PATH_PAGE_SIZE - 1 : TOGETHER_FOREST_PATH_PAGE_SIZE;
  const remainingCount = Math.max(0, completedTrees.length - frontCapacity);
  const totalPages = Math.max(1, 1 + Math.ceil(remainingCount / TOGETHER_FOREST_PATH_PAGE_SIZE));
  const requestedPage = Math.max(0, Number(togetherForestPathPageByFriendId.get(friendId) || 0));
  const page = Math.min(totalPages - 1, requestedPage);

  if (page !== requestedPage) togetherForestPathPageByFriendId.set(friendId, page);

  const start = page === 0
    ? 0
    : frontCapacity + ((page - 1) * TOGETHER_FOREST_PATH_PAGE_SIZE);
  const capacity = page === 0 ? frontCapacity : TOGETHER_FOREST_PATH_PAGE_SIZE;
  const trees = completedTrees.slice(start, start + capacity);

  return {
    page,
    totalPages,
    start,
    end: start + trees.length,
    trees,
    isLastPage: page === totalPages - 1,
    showCurrent: page === 0 && Boolean(currentTree),
    showNextPlace: page === 0 && !currentTree,
  };
}

function togetherForestPathNavigationMarkup(pageState) {
  if (pageState.totalPages <= 1) return "";

  const pageTitle = pageState.page === 0
    ? "숲 입구"
    : pageState.isLastPage
      ? "숲의 가장 깊은 곳"
      : `숲 안쪽 ${pageState.page}`;
  const pageCopy = pageState.page === 0
    ? "가장 최근의 나무들이 머물러 있어요"
    : pageState.isLastPage
      ? pageState.trees.length === 1
        ? "가장 오래된 나무 한 그루가 이곳을 지키고 있어요"
        : `가장 오래된 나무 ${pageState.trees.length}그루가 이곳에 머물러 있어요`
      : pageState.trees.length === 1
        ? "조금 더 오래된 나무 한 그루가 조용히 머물러 있어요"
        : `조금 더 오래된 나무 ${pageState.trees.length}그루가 머물러 있어요`;
  const previousLabel = pageState.page === 1 ? "숲 입구로" : "입구 쪽으로";
  const nextLabel = pageState.isLastPage
    ? "여기가 가장 깊어요"
    : pageState.page + 1 === pageState.totalPages - 1
      ? "가장 깊은 곳으로"
      : "더 안쪽으로";

  return `
    <div class="together-forest-path-navigation" aria-label="함께한 숲 깊이 이동">
      <button type="button" data-forest-path-page="${pageState.page - 1}"${pageState.page === 0 ? " disabled" : ""} aria-label="${previousLabel}">
        <span aria-hidden="true">←</span>
        <b>${previousLabel}</b>
      </button>
      <div class="together-forest-path-location" aria-live="polite">
        <strong>${pageTitle}</strong>
        <span>${pageCopy}</span>
        <small>${pageState.page + 1} / ${pageState.totalPages}</small>
      </div>
      <button type="button" data-forest-path-page="${pageState.page + 1}"${pageState.isLastPage ? " disabled" : ""} aria-label="${nextLabel}">
        <b>${nextLabel}</b>
        ${pageState.isLastPage ? "" : '<span aria-hidden="true">→</span>'}
      </button>
    </div>`;
}

// PHASE 9.3.3: 노을 빛씨앗을 작은 원형 점에서 형태가 있는 발광 씨앗으로 재설계합니다.
// 첫 진입 후 하나가 먼저 떠오르고 나머지는 시차를 두어 나타나며,
// 작은 씨앗 몸체·빛무리·잔광이 함께 움직여 배경 반짝임과 구분되도록 합니다.
function togetherForestAmbienceMarkup(friendId, pageState, period) {
  const isDeepest = pageState.page > 0 && pageState.isLastPage;
  const particleCount = isDeepest ? 4 : 3;
  const kind = period === "night" ? "firefly" : period === "sunset" ? "glow-seed" : "petal";
  const particles = Array.from({ length: particleCount }, (_, index) => {
    const seed = togetherForestStableHash(`${friendId}|${pageState.page}|${period}|ambience|${index}`);
    const isDay = period === "day";
    const isSunset = period === "sunset";
    const x = isDay
      ? index === 0
        ? 30 + ((seed >>> 2) % 35)
        : 13 + (seed % 70)
      : isSunset
        ? index === 0
          ? 45 + ((seed >>> 2) % 15)
          : 18 + (seed % 64)
        : 12 + (seed % 76);
    const y = isDay
      ? index === 0
        ? 32 + ((seed >>> 7) % 14)
        : 33 + ((seed >>> 7) % 25)
      : isSunset
        ? index === 0
          ? 58 + ((seed >>> 7) % 9)
          : 35 + ((seed >>> 7) % 30)
        : 17 + ((seed >>> 7) % 43);
    const size = period === "night"
      ? 4 + ((seed >>> 12) % 4)
      : isDay
        ? 34 + ((seed >>> 12) % 6) + (index === 0 ? 2 : 0)
        : 20 + ((seed >>> 12) % 5) + (index === 0 ? 3 : 0);
    const direction = ((seed >>> 16) % 2) === 0 ? -1 : 1;
    const driftX = direction * (isDay
      ? 82 + ((seed >>> 17) % 55)
      : isSunset
        ? 42 + ((seed >>> 17) % 44)
        : 36 + ((seed >>> 17) % 48));
    const driftY = isDay
      ? 66 + ((seed >>> 23) % 34)
      : isSunset
        ? -58 - ((seed >>> 23) % 36)
        : -14 + ((seed >>> 23) % 31);
    const duration = period === "night"
      ? 10 + ((seed >>> 4) % 8)
      : isDay
        ? 14 + (((seed >>> 4) % 7) / 2)
        : 12.5 + (((seed >>> 4) % 7) / 2);
    const delay = isDay
      ? 1.15 + (index * 5.85) + (pageState.page * .18)
      : isSunset
        ? 1.35 + (index * 5.15) + (pageState.page * .16)
        : -1 * (1 + ((seed >>> 9) % Math.max(2, Math.floor(duration) - 1)));
    const rotate = -22 + ((seed >>> 25) % 45);
    const opacity = period === "night"
      ? .58 + (((seed >>> 20) % 24) / 100)
      : isDay
        ? .66 + (((seed >>> 20) % 10) / 100) + (index === 0 ? .04 : 0)
        : .72 + (((seed >>> 20) % 12) / 100) + (index === 0 ? .05 : 0);
    const style = [
      `--ambience-x:${x}%`,
      `--ambience-y:${y}%`,
      `--ambience-size:${size}px`,
      `--ambience-drift-x:${driftX}px`,
      `--ambience-drift-y:${driftY}px`,
      `--ambience-sway:${isDay ? 8 + ((seed >>> 13) % 9) : isSunset ? 7 + ((seed >>> 13) % 8) : 0}px`,
      `--ambience-duration:${duration.toFixed(1)}s`,
      `--ambience-delay:${delay.toFixed(2)}s`,
      `--ambience-rotate:${rotate}deg`,
      `--ambience-opacity:${Math.min(.94, opacity).toFixed(2)}`,
    ].join(";");
    const innerMarkup = isDay
      ? `<span class="together-forest-petal-piece"></span><span class="together-forest-petal-piece"></span>${((seed >>> 29) % 3) === 0 ? "" : '<span class="together-forest-petal-piece"></span>'}`
      : isSunset
        ? '<span class="together-forest-glow-seed-aura"></span><span class="together-forest-glow-seed-body"></span><span class="together-forest-glow-seed-spark"></span>'
        : "";
    return `<i class="together-forest-ambience-particle${(isDay || isSunset) && index === 0 ? " is-lead" : ""}" style="${style}">${innerMarkup}</i>`;
  }).join("");

  return `
    <span class="together-forest-ambience is-${kind}${isDeepest ? " is-deepest" : ""}" aria-hidden="true">
      <span class="together-forest-ambience-breath"></span>
      ${particles}
    </span>`;
}

function togetherForestPathSceneMarkup(friendId, currentTree, completedTrees) {
  const pageState = togetherForestPathPageState(friendId, currentTree, completedTrees);
  const period = togetherForestPathPeriod();
  const slots = togetherForestPathSlots(pageState);
  const sparsePage = pageState.page > 0 && pageState.trees.length <= 3;
  const completedMarkup = pageState.trees
    .map((tree, index) => togetherForestPathTreeMarkup(tree, slots[index], {
      labelVisible: pageState.trees.length <= 3 || index < 2,
    }))
    .join("");
  const currentMarkup = pageState.showCurrent
    ? togetherForestPathTreeMarkup(currentTree, { x: 50, y: 81, scale: 1.14, z: 18, flip: 1, rotate: 0 }, {
      current: true,
      labelVisible: true,
    })
    : "";
  const nextPlaceMarkup = pageState.showNextPlace
    ? `
      <span class="together-forest-path-next-place" aria-label="다음 씨앗이 머물 자리">
        <span aria-hidden="true">🌱</span>
        <small>다음 씨앗 자리</small>
      </span>`
    : "";
  const tracesMarkup = togetherForestTraceMarkup(pageState, slots);
  const guideCopy = pageState.page === 0
    ? "나무를 눌러 기억을 다시 만나보세요"
    : pageState.isLastPage
      ? "이 숲의 가장 오래된 시간에 닿았어요"
      : "조금 더 오래된 시간 속을 걷고 있어요";
  const depthRatio = pageState.totalPages > 1
    ? Math.min(1, pageState.page / (pageState.totalPages - 1))
    : 0;
  const emptySlots = Math.max(0, TOGETHER_FOREST_PATH_PAGE_SIZE - pageState.trees.length);
  const depthVeil = 0.03 + (depthRatio * 0.12);
  const depthEdge = depthRatio * 0.11;
  const hazeOpacity = 1 - (depthRatio * 0.22);
  const groundRestoration = pageState.page > 0
    ? Math.min(.48, .11 + (emptySlots * .055) + (pageState.isLastPage ? .04 : 0))
    : 0;
  const foregroundOpacity = pageState.page > 0 ? .05 + (depthRatio * .13) : 0;
  const backgroundSize = 100 + (depthRatio * 7.5);
  const backgroundX = 50 + ((pageState.page % 2 === 0 ? 1 : -1) * depthRatio * 1.8);
  const backgroundY = 50 + (depthRatio * 1.5);
  const sceneLabel = pageState.page === 0
    ? "최근 나무들이 놓인 함께한 숲 입구"
    : pageState.isLastPage
      ? "가장 오래된 나무들이 머무는 함께한 숲의 가장 깊은 곳"
      : `오래된 나무들이 놓인 함께한 숲 안쪽 ${pageState.page}`;
  const sceneClasses = [
    "together-forest-path-scene",
    pageState.page > 0 ? "is-deeper" : "is-entrance",
    pageState.isLastPage && pageState.page > 0 ? "is-last-depth" : "",
    sparsePage ? "is-sparse" : "",
  ].filter(Boolean).join(" ");
  const sceneStyle = [
    `--forest-depth-veil:${depthVeil.toFixed(3)}`,
    `--forest-depth-edge:${depthEdge.toFixed(3)}`,
    `--forest-haze-opacity:${hazeOpacity.toFixed(3)}`,
    `--forest-ground-restoration:${groundRestoration.toFixed(3)}`,
    `--forest-foreground-opacity:${foregroundOpacity.toFixed(3)}`,
    `--forest-bg-size:${backgroundSize.toFixed(2)}%`,
    `--forest-bg-x:${backgroundX.toFixed(2)}%`,
    `--forest-bg-y:${backgroundY.toFixed(2)}%`,
  ].join(";");

  return `
    <div class="${sceneClasses}" data-forest-period="${period}" data-forest-depth-page="${pageState.page}" data-forest-tree-count="${pageState.trees.length}" style="${sceneStyle}" aria-label="${sceneLabel}">
      <span class="together-forest-path-haze" aria-hidden="true"></span>
      <span class="together-forest-path-ground-restoration" aria-hidden="true"></span>
      <span class="together-forest-path-depth-veil" aria-hidden="true"></span>
      ${togetherForestAmbienceMarkup(friendId, pageState, period)}
      <span class="together-forest-path-foreground" aria-hidden="true"></span>
      <span class="together-forest-path-guide" aria-hidden="true">${guideCopy}</span>
      ${completedMarkup}
      ${currentMarkup}
      ${nextPlaceMarkup}
      ${tracesMarkup}
    </div>
    ${togetherForestPathNavigationMarkup(pageState)}`;
}

function renderTogetherForestLoop(friend, currentTrees, completedTrees, invite) {
  if (!els.togetherForestLoop) return;
  const pathCompletedTrees = togetherForestDepthQaCompletedTrees(completedTrees);
  const latestCompleted = completedTrees[0] || null;
  if (!latestCompleted) {
    els.togetherForestLoop.innerHTML = "";
    els.togetherForestLoop.classList.add("hidden");
    return;
  }

  const currentTree = currentTrees[0] || null;
  const completedCount = pathCompletedTrees.length;
  const depthQaActive = Boolean(TOGETHER_FOREST_DEPTH_QA);
  const busy = sharedTreeNextCycleBusy(friend.id);
  const timeline = sharedTreeForestTimeline([...currentTrees, ...completedTrees]);
  const depth = sharedTreeForestDepth(completedCount, Boolean(currentTree));
  let body = depth.body;
  let status = "다음 나무를 시작할 수 있어요";

  if (currentTree) {
    status = "아래에 지금 자라는 나무가 있어요";
  } else if (invite?.direction === "incoming") {
    body = `${depth.body} ${friend.name}님이 건넨 다음 씨앗도 아래에서 확인할 수 있어요.`;
    status = "받은 씨앗을 확인해 주세요";
  } else if (invite?.direction === "outgoing") {
    body = `${depth.body} 지금은 다음 씨앗이 친구의 선택을 조용히 기다리고 있어요.`;
    status = "친구의 답을 기다리는 중";
  } else if (busy) {
    body = "완성한 나무는 그대로 남아 있고, 다음 씨앗을 한 번만 안전하게 건네고 있어요.";
    status = "씨앗을 건네는 중";
  }

  els.togetherForestLoop.innerHTML = `
    <div class="together-forest-path-head">
      <div>
        <p class="growth-note-kicker">OUR FOREST PATH</p>
        <strong>둘이 완성한 시간이 숲길을 따라 남아 있어요.</strong>
      </div>
      <span>${depthQaActive ? `QA · 가상 ${completedCount}그루` : `${completedCount}그루`}</span>
    </div>
    ${togetherForestPathSceneMarkup(friend.id, currentTree, pathCompletedTrees)}
    <div class="together-forest-path-footer">
      <div class="together-forest-loop-copy">
        <p class="growth-note-kicker">OUR FOREST GROWS DEEPER</p>
        <strong>${escapeHTML(depth.title)}</strong>
        <p>${escapeHTML(body)}</p>
        <div class="together-forest-loop-stats" aria-label="함께한 숲 기록">
          <span><b>${completedCount}</b> 완성한 나무</span>
          <span><b>${timeline.days}</b>일 이어온 숲</span>
        </div>
      </div>
      <div class="together-forest-loop-actions">
        <button type="button" data-view-shared-tree="${escapeAttr(latestCompleted.id)}">최근 나무 다시 보기</button>
        <span class="together-forest-loop-next-state${busy ? " is-busy" : ""}" aria-live="polite">${escapeHTML(status)}</span>
      </div>
    </div>`;
  els.togetherForestLoop.classList.remove("hidden");
}


function renderTogetherForest(friendId = activeTogetherForestFriendId) {
  closeTogetherForestTraceMessage();
  const friend = (state.friends || []).find((item) => item.id === friendId);
  if (!friend) return false;

  const trees = sharedTreesForFriend(friendId);
  const currentTrees = trees.filter((tree) => !sharedTreeIsComplete(tree));
  const completedTrees = trees
    .filter((tree) => sharedTreeIsComplete(tree))
    .sort((a, b) => new Date(b.completedAt || b.createdAt || 0).getTime() - new Date(a.completedAt || a.createdAt || 0).getTime());
  const invite = sharedTreeInviteForFriend(friendId);
  const forestTimeline = sharedTreeForestTimeline(trees);

  els.togetherForestFriendName.textContent = `${friend.name}와의 함께한 숲`;
  els.togetherForestCompletedCount.textContent = completedTrees.length
    ? `완성한 나무 ${completedTrees.length}그루`
    : "아직 완성한 나무가 없어요";

  if (currentTrees.length && completedTrees.length) {
    els.togetherForestSummary.textContent = `첫 씨앗 이후 ${forestTimeline.days}일, 완성한 ${completedTrees.length}그루 곁에서 지금의 나무가 함께 자라고 있어요.`;
  } else if (currentTrees.length) {
    els.togetherForestSummary.textContent = `첫 씨앗을 심은 뒤 ${forestTimeline.days}일째, 두 사람의 나무가 이 숲에서 조용히 자라고 있어요.`;
  } else if (completedTrees.length) {
    els.togetherForestSummary.textContent = `첫 씨앗부터 ${forestTimeline.days}일 동안 함께 완성한 ${completedTrees.length}그루가 이 숲에 그대로 머물러 있어요.`;
  } else {
    els.togetherForestSummary.textContent = "아직 이 숲에 머무는 나무가 없어요.";
  }

  renderTogetherForestLoop(friend, currentTrees, completedTrees, invite);

  els.togetherForestCurrent.innerHTML = currentTrees.length
    ? togetherForestTreeCardMarkup(currentTrees[0], { current: true })
    : togetherForestNextSeedMarkup(friend, invite, { hasCompleted: completedTrees.length > 0 });

  const archiveExpanded = expandedTogetherForestFriendIds.has(friendId);
  const archiveVisibleLimit = 3;
  const archiveHiddenCount = Math.max(0, completedTrees.length - archiveVisibleLimit);
  els.togetherForestCompletedList.innerHTML = completedTrees.length
    ? `${completedTrees.map((tree, index) => togetherForestTreeCardMarkup(tree, {
        index,
        archiveHidden: !archiveExpanded && index >= archiveVisibleLimit,
      })).join("")}
      ${archiveHiddenCount > 0 ? `
        <button class="together-forest-archive-toggle" type="button" data-toggle-forest-archive="${escapeAttr(friendId)}" aria-expanded="${archiveExpanded ? "true" : "false"}">
          <span aria-hidden="true">${archiveExpanded ? "⌃" : "⌄"}</span>
          ${archiveExpanded ? "지난 나무 접기" : `지난 나무 ${archiveHiddenCount}그루 더 보기`}
        </button>` : ""}`
    : '<div class="together-forest-empty-list">첫 번째 나무가 완성되면 이곳에 두 사람의 시간으로 남아요.</div>';

  els.togetherForestView.querySelectorAll('[data-view-shared-tree]').forEach((button) => {
    button.addEventListener("click", () => openSharedTree(button.dataset.viewSharedTree));
  });
  els.togetherForestView.querySelectorAll('[data-invite-next-shared-tree]').forEach((button) => {
    button.addEventListener("click", () => {
      void inviteSharedTree(button.dataset.inviteNextSharedTree, { nextTree: true });
    });
  });
  els.togetherForestView.querySelectorAll('[data-open-shared-tree-invite]').forEach((button) => {
    button.addEventListener("click", () => openSharedTreeInvite(button.dataset.openSharedTreeInvite));
  });
  els.togetherForestView.querySelectorAll('[data-toggle-forest-archive]').forEach((button) => {
    button.addEventListener("click", () => {
      const targetFriendId = button.dataset.toggleForestArchive;
      if (!targetFriendId) return;
      if (expandedTogetherForestFriendIds.has(targetFriendId)) {
        expandedTogetherForestFriendIds.delete(targetFriendId);
      } else {
        expandedTogetherForestFriendIds.add(targetFriendId);
      }
      renderTogetherForest(targetFriendId);
    });
  });
  els.togetherForestView.querySelectorAll('[data-forest-trace]').forEach((button) => {
    button.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      revealTogetherForestTraceMessage(button);
    });
  });
  els.togetherForestView.querySelectorAll('[data-forest-path-page]').forEach((button) => {
    button.addEventListener("click", () => {
      if (button.disabled) return;
      const targetPage = Number(button.dataset.forestPathPage);
      if (!Number.isInteger(targetPage) || targetPage < 0) return;
      togetherForestPathPageByFriendId.set(friendId, targetPage);
      renderTogetherForest(friendId);
      const pathScene = els.togetherForestLoop?.querySelector(".together-forest-path-scene");
      pathScene?.focus?.({ preventScroll: true });
      pathScene?.scrollIntoView?.({ behavior: "smooth", block: "nearest" });
    });
  });
  return true;
}

function openTogetherForest(friendId, { updateUrl = true, scroll = true, silent = false } = {}) {
  // 함께한 숲에 새로 들어올 때는 늘 최근 나무가 있는 입구에서 시작합니다.
  togetherForestPathPageByFriendId.set(friendId, 0);
  activeTogetherForestFriendId = friendId;
  if (!renderTogetherForest(friendId)) {
    activeTogetherForestFriendId = "";
    if (!silent) showToast("함께한 숲을 찾지 못했어요.");
    return false;
  }

  if (updateUrl) setTogetherForestUrl(friendId);
  closeAllSheets();
  els.gardenApp.classList.add("hidden");
  els.friendVisit.classList.add("hidden");
  els.sharedTreeView.classList.add("hidden");
  els.togetherForestView.classList.remove("hidden");
  if (scroll) window.scrollTo({ top: 0, behavior: "smooth" });

  // 제안자는 친구가 수락한 사실을 함께한 숲에 들어왔을 때 한 번 발견합니다.
  window.setTimeout(() => {
    if (activeTogetherForestFriendId !== friendId) return;
    if (els.togetherForestView.classList.contains("hidden")) return;
    showSharedTreeStartMomentForFriend(friendId);
  }, 140);
  return true;
}

function returnToFriendsFromTogetherForest() {
  setTogetherForestUrl("");
  els.togetherForestView.classList.add("hidden");
  els.sharedTreeView.classList.add("hidden");
  els.gardenApp.classList.remove("hidden");
  activeTogetherForestFriendId = "";
  activeSharedTreeId = "";
  renderFriends();
  openSheet(els.friendsSheet);
  window.scrollTo({ top: 0, behavior: "smooth" });
}


function sharedTreeNotesForTree(treeId) {
  return (state.sharedTreeNotes || []).filter((note) => note.treeId === treeId);
}

function updateSharedTreeNoteCount() {
  if (!els.sharedTreeNoteInput || !els.sharedTreeNoteCount) return;
  const length = Array.from(els.sharedTreeNoteInput.value || "").length;
  els.sharedTreeNoteCount.textContent = `${length} / 40`;
  els.sharedTreeNoteCount.classList.toggle("is-limit", length >= 40);
}

function renderSharedTreeV2Home(tree, friend) {
  if (!els.sharedTreeV2Home) return;
  const isV2 = Number(tree?.growthVersion || 1) === 2;
  const visible = Boolean(isV2 && tree?.completedAt && tree?.v2Detail?.profile?.finalName);
  els.sharedTreeV2Home.classList.toggle("hidden", !visible);
  if (!visible) return;

  const isDevQa = Boolean(tree?.isDevPreview);
  const actor = isDevQa ? sharedTreeV2DevActor : "me";
  const choices = tree.v2Detail?.devWorldChoices || { me: "", partner: "" };
  const selected = isDevQa
    ? normalizeDevSharedTreeV2WorldChoice(choices[actor])
    : tree.v2Detail?.myMemberState?.worldConsent === true
      ? "world"
      : tree.v2Detail?.myMemberState?.worldConsent === false
        ? "private"
        : "";
  const bothWorld = Boolean(tree.v2Detail?.bothWorldConsent);

  els.sharedTreeV2Home.querySelectorAll("[data-v2-home-choice]").forEach((button) => {
    const active = button.dataset.v2HomeChoice === selected;
    button.classList.toggle("is-selected", active);
    button.setAttribute("aria-pressed", active ? "true" : "false");
  });

  if (els.sharedTreeV2HomeWithdraw) {
    els.sharedTreeV2HomeWithdraw.classList.toggle("hidden", selected !== "world");
  }
  if (els.sharedTreeV2HomeActorHint) {
    els.sharedTreeV2HomeActorHint.textContent = isDevQa
      ? `현재 ${actor === "partner" ? friend.name : "내"} 선택을 확인하고 있어요.`
      : "내 선택은 언제든 다시 바꿀 수 있어요.";
  }
  if (els.sharedTreeV2HomeStatus) {
    els.sharedTreeV2HomeStatus.classList.toggle("is-ready", bothWorld);
    if (bothWorld) {
      els.sharedTreeV2HomeStatus.innerHTML = '<span aria-hidden="true">🌳</span><div><strong>모두의 숲길에 심을 준비가 끝났어요.</strong><p>두 사람의 동의가 모두 모였어요. 실제 월드가 열리면 이 나무를 숲길에 배치할 수 있어요.</p></div>';
    } else if (selected === "world") {
      els.sharedTreeV2HomeStatus.innerHTML = '<span aria-hidden="true">🍃</span><div><strong>숲길에 심고 싶은 마음을 남겼어요.</strong><p>두 사람의 선택이 모두 모일 때까지 나무는 둘만의 함께한 숲에 머물러요.</p></div>';
    } else if (selected === "private") {
      els.sharedTreeV2HomeStatus.innerHTML = '<span aria-hidden="true">🌿</span><div><strong>이 나무는 둘만의 함께한 숲에 머물러요.</strong><p>언제든 다시 선택할 수 있고, 상대에게 선택을 재촉하지 않아요.</p></div>';
    } else {
      els.sharedTreeV2HomeStatus.innerHTML = '<span aria-hidden="true">🌱</span><div><strong>이 나무가 머물 곳을 골라주세요.</strong><p>각자가 따로 선택하며, 두 사람 모두 동의할 때만 모두의 숲길로 향해요.</p></div>';
    }
  }
}

function sharedTreeMemoryNoteState(tree) {
  if (tree?.isDevPreview) {
    const notes = tree?.v2Detail?.devNotes || { me: "", partner: "" };
    return {
      myNote: notes.me ? { body: notes.me } : null,
      partnerNote: notes.partner ? { body: notes.partner } : null,
    };
  }
  const notes = sharedTreeNotesForTree(tree?.id);
  return {
    myNote: notes.find((note) => note.isMine) || null,
    partnerNote: notes.find((note) => !note.isMine) || null,
  };
}


let sharedTreeKeepsakeCache = {
  key: "",
  blob: null,
  filename: "",
  data: null,
  preparing: null,
};

function sharedTreeKeepsakeVisual(tree) {
  if (Number(tree?.growthVersion || 1) === 2) {
    return {
      src: "assets/garden/shared_tree_v2/stage5-cherry.webp",
      sx: 1280,
      sy: 0,
      sw: 640,
      sh: 640,
      sprite: true,
    };
  }
  return {
    src: sharedTreeImagePath(6),
    sx: 0,
    sy: 0,
    sw: 0,
    sh: 0,
    sprite: false,
  };
}

function sharedTreeKeepsakeData(tree, friend, includePartner = false) {
  const notes = sharedTreeMemoryNoteState(tree);
  const detail = tree?.v2Detail;
  const finalName = String(tree?.finalName || detail?.profile?.finalName || "우리의 나무").trim() || "우리의 나무";
  const started = formatSharedTreeLifecycleDate(tree?.createdAt);
  const completed = formatSharedTreeLifecycleDate(tree?.completedAt);
  const duration = sharedTreeMemoryDuration(tree) || "함께한 시간";
  const totalCareCount = Math.max(
    Number(tree?.progressCount || 0),
    Number(tree?.targetSteps || 0),
    Array.isArray(detail?.recentEvents) ? detail.recentEvents.length : 0,
    20
  );
  return {
    treeId: String(tree?.id || ""),
    finalName,
    started,
    completed,
    duration,
    totalCareCount,
    myNote: String(notes.myNote?.body || "").trim(),
    partnerNote: includePartner ? String(notes.partnerNote?.body || "").trim() : "",
    hasPartnerNote: Boolean(notes.partnerNote?.body),
    friendName: String(friend?.name || "친구"),
    visual: sharedTreeKeepsakeVisual(tree),
  };
}

function sharedTreeKeepsakeFilename(name) {
  const safeName = String(name || "우리의-나무")
    .normalize("NFKC")
    .replace(/[\\/:*?"<>|]+/g, "")
    .replace(/\s+/g, "-")
    .slice(0, 40) || "우리의-나무";
  return `오늘의숲-${safeName}.png`;
}

function sharedTreeKeepsakeRoundRect(ctx, x, y, width, height, radius) {
  const r = Math.max(0, Math.min(radius, width / 2, height / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

function sharedTreeKeepsakeFillRoundRect(ctx, x, y, width, height, radius, fill) {
  sharedTreeKeepsakeRoundRect(ctx, x, y, width, height, radius);
  ctx.fillStyle = fill;
  ctx.fill();
}

function sharedTreeKeepsakeWrappedLines(ctx, text, maxWidth, maxLines = 3) {
  const chars = Array.from(String(text || ""));
  const lines = [];
  let current = "";
  for (const char of chars) {
    const next = current + char;
    if (current && ctx.measureText(next).width > maxWidth) {
      lines.push(current.trim());
      current = char;
      if (lines.length >= maxLines) break;
    } else {
      current = next;
    }
  }
  if (lines.length < maxLines && current.trim()) lines.push(current.trim());
  if (lines.length === maxLines && chars.join("").length > lines.join("").length) {
    let last = lines[maxLines - 1];
    while (last && ctx.measureText(`${last}…`).width > maxWidth) last = last.slice(0, -1);
    lines[maxLines - 1] = `${last}…`;
  }
  return lines;
}

function sharedTreeKeepsakeDrawLines(ctx, lines, x, y, lineHeight, align = "left") {
  ctx.textAlign = align;
  lines.forEach((line, index) => ctx.fillText(line, x, y + index * lineHeight));
}

function sharedTreeKeepsakeLoadImage(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.decoding = "async";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("완성 나무 이미지를 불러오지 못했어요."));
    image.src = src;
    if (image.complete && image.naturalWidth) resolve(image);
  });
}

async function createSharedTreeKeepsakeBlob(data) {
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1350;
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) throw new Error("기록 카드를 만들 수 없는 브라우저예요.");

  const background = ctx.createLinearGradient(0, 0, 1080, 1350);
  background.addColorStop(0, "#f1efff");
  background.addColorStop(.54, "#fff9ed");
  background.addColorStop(1, "#eaf6ee");
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, 1080, 1350);

  ctx.globalAlpha = .30;
  ctx.fillStyle = "#ffe8a5";
  ctx.beginPath();
  ctx.arc(980, 110, 175, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#dfe8ff";
  ctx.beginPath();
  ctx.arc(60, 1230, 220, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  ctx.shadowColor = "rgba(76, 92, 81, .12)";
  ctx.shadowBlur = 30;
  ctx.shadowOffsetY = 12;
  sharedTreeKeepsakeFillRoundRect(ctx, 48, 48, 984, 1254, 44, "rgba(255,255,255,.92)");
  ctx.shadowColor = "transparent";
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  ctx.fillStyle = "#82958a";
  ctx.font = '800 20px system-ui, -apple-system, BlinkMacSystemFont, "Noto Sans KR", sans-serif';
  ctx.textAlign = "left";
  ctx.fillText("OUR LITTLE TREE · 오늘의숲", 100, 112);

  ctx.fillStyle = "#3f5b4a";
  ctx.font = '850 56px system-ui, -apple-system, BlinkMacSystemFont, "Noto Sans KR", sans-serif';
  const titleLines = sharedTreeKeepsakeWrappedLines(ctx, data.finalName, 820, 2);
  sharedTreeKeepsakeDrawLines(ctx, titleLines, 100, 188, 68);

  const titleEndY = 188 + Math.max(0, titleLines.length - 1) * 68;
  ctx.fillStyle = "#87958b";
  ctx.font = '700 22px system-ui, -apple-system, BlinkMacSystemFont, "Noto Sans KR", sans-serif';
  ctx.fillText(`${data.started} 시작 · ${data.completed} 완성`, 100, titleEndY + 45);

  const sceneY = titleEndY + 78;
  const sceneH = Math.max(500, 850 - sceneY);
  const sceneGradient = ctx.createLinearGradient(100, sceneY, 980, sceneY + sceneH);
  sceneGradient.addColorStop(0, "#eeeaff");
  sceneGradient.addColorStop(.48, "#fff2e8");
  sceneGradient.addColorStop(1, "#e9f7e9");
  sharedTreeKeepsakeFillRoundRect(ctx, 100, sceneY, 880, sceneH, 34, sceneGradient);

  ctx.save();
  sharedTreeKeepsakeRoundRect(ctx, 100, sceneY, 880, sceneH, 34);
  ctx.clip();
  ctx.globalAlpha = .55;
  ctx.fillStyle = "#fff7c7";
  ctx.beginPath();
  ctx.arc(245, sceneY + sceneH * .67, 28, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#eadcff";
  ctx.beginPath();
  ctx.arc(840, sceneY + sceneH * .69, 24, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  const image = await sharedTreeKeepsakeLoadImage(data.visual.src);
  if (data.visual.sprite) {
    const size = Math.min(660, sceneH + 75);
    const dx = 540 - size / 2;
    const dy = sceneY + sceneH - size + 18;
    ctx.drawImage(
      image,
      data.visual.sx,
      data.visual.sy,
      data.visual.sw,
      data.visual.sh,
      dx,
      dy,
      size,
      size
    );
  } else {
    const maxWidth = 720;
    const maxHeight = sceneH - 18;
    const scale = Math.min(maxWidth / image.naturalWidth, maxHeight / image.naturalHeight);
    const width = image.naturalWidth * scale;
    const height = image.naturalHeight * scale;
    ctx.drawImage(image, 540 - width / 2, sceneY + sceneH - height + 5, width, height);
  }
  ctx.restore();

  const statsY = 890;
  const statGap = 14;
  const statWidth = (880 - statGap * 2) / 3;
  const stats = [
    ["함께한 기간", data.duration],
    ["함께한 돌봄", `${data.totalCareCount}번`],
    ["완성된 기록", "한 그루"],
  ];
  stats.forEach(([label, value], index) => {
    const x = 100 + index * (statWidth + statGap);
    sharedTreeKeepsakeFillRoundRect(ctx, x, statsY, statWidth, 92, 24, "rgba(244,248,241,.88)");
    ctx.textAlign = "center";
    ctx.fillStyle = "#9aa69d";
    ctx.font = '750 17px system-ui, -apple-system, BlinkMacSystemFont, "Noto Sans KR", sans-serif';
    ctx.fillText(label, x + statWidth / 2, statsY + 31);
    ctx.fillStyle = "#57705f";
    ctx.font = '850 25px system-ui, -apple-system, BlinkMacSystemFont, "Noto Sans KR", sans-serif';
    ctx.fillText(value, x + statWidth / 2, statsY + 66);
  });

  const quotes = [];
  if (data.myNote) quotes.push({ label: "나의 한마디", body: data.myNote });
  if (data.partnerNote) quotes.push({ label: "친구의 한마디", body: data.partnerNote });
  const quoteY = 1010;
  if (quotes.length) {
    const gap = 16;
    const width = quotes.length > 1 ? (880 - gap) / 2 : 880;
    quotes.forEach((quote, index) => {
      const x = 100 + index * (width + gap);
      sharedTreeKeepsakeFillRoundRect(ctx, x, quoteY, width, 180, 26, "rgba(255,250,241,.92)");
      ctx.textAlign = "left";
      ctx.fillStyle = "#a08472";
      ctx.font = '800 17px system-ui, -apple-system, BlinkMacSystemFont, "Noto Sans KR", sans-serif';
      ctx.fillText(quote.label, x + 26, quoteY + 38);
      ctx.fillStyle = "#566d5d";
      ctx.font = '800 27px system-ui, -apple-system, BlinkMacSystemFont, "Noto Sans KR", sans-serif';
      const lines = sharedTreeKeepsakeWrappedLines(ctx, quote.body, width - 52, 3);
      sharedTreeKeepsakeDrawLines(ctx, lines, x + 26, quoteY + 82, 37);
    });
  } else {
    sharedTreeKeepsakeFillRoundRect(ctx, 100, quoteY, 880, 180, 26, "rgba(255,250,241,.92)");
    ctx.textAlign = "center";
    ctx.fillStyle = "#627768";
    ctx.font = '800 27px system-ui, -apple-system, BlinkMacSystemFont, "Noto Sans KR", sans-serif';
    ctx.fillText("함께 돌본 시간이 이 나무에 오래 남아 있어요.", 540, quoteY + 93);
  }

  ctx.textAlign = "center";
  ctx.fillStyle = "#7d8f83";
  ctx.font = '750 19px system-ui, -apple-system, BlinkMacSystemFont, "Noto Sans KR", sans-serif';
  ctx.fillText("함께한 시간이 사라지지 않고 한 그루의 나무로 남았어요.", 540, 1242);
  ctx.fillStyle = "#9ba89f";
  ctx.font = '700 16px system-ui, -apple-system, BlinkMacSystemFont, "Noto Sans KR", sans-serif';
  ctx.fillText("todayforest.pages.dev", 540, 1276);

  return await new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("기록 카드 이미지 변환에 실패했어요."));
    }, "image/png", .96);
  });
}

function sharedTreeKeepsakeKey(data) {
  return [
    data.treeId,
    data.finalName,
    data.started,
    data.completed,
    data.myNote,
    data.partnerNote,
    data.visual.src,
  ].join("|");
}

function setSharedTreeKeepsakeReady(ready, message = "") {
  if (els.sharedTreeKeepsakeSave) els.sharedTreeKeepsakeSave.disabled = !ready;
  if (els.sharedTreeKeepsakeShare) els.sharedTreeKeepsakeShare.disabled = !ready;
  if (els.sharedTreeKeepsakeStatus) els.sharedTreeKeepsakeStatus.textContent = message;
}

function prepareSharedTreeKeepsake(data) {
  const key = sharedTreeKeepsakeKey(data);
  if (sharedTreeKeepsakeCache.key === key && sharedTreeKeepsakeCache.blob) {
    setSharedTreeKeepsakeReady(true, "저장하거나 공유할 준비가 되었어요.");
    return;
  }
  if (sharedTreeKeepsakeCache.key === key && sharedTreeKeepsakeCache.preparing) return;

  sharedTreeKeepsakeCache = {
    key,
    blob: null,
    filename: sharedTreeKeepsakeFilename(data.finalName),
    data,
    preparing: null,
  };
  setSharedTreeKeepsakeReady(false, "기록 카드를 준비하고 있어요.");
  const preparing = createSharedTreeKeepsakeBlob(data)
    .then((blob) => {
      if (sharedTreeKeepsakeCache.key !== key) return;
      sharedTreeKeepsakeCache.blob = blob;
      sharedTreeKeepsakeCache.preparing = null;
      setSharedTreeKeepsakeReady(true, "저장하거나 공유할 준비가 되었어요.");
    })
    .catch((error) => {
      console.warn("TodayForest shared-tree keepsake build error:", error);
      if (sharedTreeKeepsakeCache.key !== key) return;
      sharedTreeKeepsakeCache.preparing = null;
      setSharedTreeKeepsakeReady(false, "카드를 준비하지 못했어요. 화면을 새로고침해 주세요.");
    });
  sharedTreeKeepsakeCache.preparing = preparing;
}

function renderSharedTreeKeepsake(tree, friend, visible) {
  if (!els.sharedTreeKeepsake) return;
  els.sharedTreeKeepsake.classList.toggle("hidden", !visible);
  if (!visible) return;

  const treeChanged = els.sharedTreeKeepsake.dataset.treeId !== String(tree?.id || "");
  els.sharedTreeKeepsake.dataset.treeId = String(tree?.id || "");
  if (treeChanged && els.sharedTreeKeepsakeIncludePartner) {
    els.sharedTreeKeepsakeIncludePartner.checked = false;
  }

  const noteState = sharedTreeMemoryNoteState(tree);
  const hasPartnerNote = Boolean(noteState.partnerNote?.body);
  if (els.sharedTreeKeepsakePartnerOption) {
    els.sharedTreeKeepsakePartnerOption.classList.toggle("hidden", !hasPartnerNote);
  }
  if (!hasPartnerNote && els.sharedTreeKeepsakeIncludePartner) {
    els.sharedTreeKeepsakeIncludePartner.checked = false;
  }

  const includePartner = Boolean(hasPartnerNote && els.sharedTreeKeepsakeIncludePartner?.checked);
  const data = sharedTreeKeepsakeData(tree, friend, includePartner);
  if (els.sharedTreeKeepsakePreviewTitle) els.sharedTreeKeepsakePreviewTitle.textContent = data.finalName;
  if (els.sharedTreeKeepsakePreviewMeta) {
    els.sharedTreeKeepsakePreviewMeta.textContent = `${data.duration} · ${data.totalCareCount}번의 돌봄`;
  }
  if (els.sharedTreeKeepsakePreviewNote) {
    els.sharedTreeKeepsakePreviewNote.textContent = includePartner
      ? "두 사람의 한마디까지 함께 담겨요."
      : data.myNote || "함께 돌본 시간이 한 장의 기록으로 남아요.";
  }
  if (els.sharedTreeKeepsakePreviewImage) {
    els.sharedTreeKeepsakePreviewImage.src = data.visual.src;
    els.sharedTreeKeepsakePreviewImage.classList.toggle("is-sprite", data.visual.sprite);
  }
  prepareSharedTreeKeepsake(data);
}

function downloadSharedTreeKeepsake(blob, filename) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = "noopener";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function currentSharedTreeKeepsakeEntry() {
  if (!sharedTreeKeepsakeCache.blob) {
    showToast("기록 카드를 준비하는 중이에요. 잠시 후 다시 눌러 주세요.");
    return null;
  }
  return sharedTreeKeepsakeCache;
}

function saveSharedTreeKeepsakeImage() {
  const entry = currentSharedTreeKeepsakeEntry();
  if (!entry) return;
  downloadSharedTreeKeepsake(entry.blob, entry.filename);
  showToast("완성 나무 기록 카드를 저장했어요.");
}

function sharedTreeDiscoveryUrl() {
  const url = new URL("/app.html", window.location.origin);
  url.searchParams.set("sharedMemory", "1");
  return url.toString();
}

function sharedTreeShareCopy(entry) {
  const name = String(entry?.data?.finalName || "우리의 나무").trim() || "우리의 나무";
  return {
    title: `오늘의숲 · ${name}`,
    text: "함께 돌본 시간이 한 그루의 나무로 남았어요. 오늘의숲에서 작은 기록 정원을 만나보세요.",
    url: sharedTreeDiscoveryUrl(),
  };
}

async function copySharedTreeDiscoveryUrl(url) {
  if (!navigator.clipboard?.writeText) return false;
  try {
    await navigator.clipboard.writeText(url);
    return true;
  } catch (error) {
    console.warn("TodayForest shared-tree discovery link copy skipped:", error);
    return false;
  }
}

async function shareSharedTreeKeepsakeImage() {
  const entry = currentSharedTreeKeepsakeEntry();
  if (!entry) return;

  const copy = sharedTreeShareCopy(entry);
  const file = typeof File === "function"
    ? new File([entry.blob], entry.filename, { type: "image/png" })
    : null;
  const canShareFile = Boolean(
    file &&
    typeof navigator.share === "function" &&
    typeof navigator.canShare === "function" &&
    navigator.canShare({ files: [file] })
  );

  try {
    if (canShareFile) {
      await navigator.share({
        files: [file],
        title: copy.title,
        text: `${copy.text}\n${copy.url}`,
      });
      return;
    }

    if (typeof navigator.share === "function") {
      await navigator.share(copy);
      showToast("오늘의숲 소개 주소를 공유했어요. 기록 카드는 이미지로 저장해 함께 보낼 수 있어요.");
      return;
    }

    downloadSharedTreeKeepsake(entry.blob, entry.filename);
    const copied = await copySharedTreeDiscoveryUrl(copy.url);
    showToast(copied
      ? "기록 카드를 저장하고 오늘의숲 소개 주소를 복사했어요."
      : "이 기기에서는 공유가 지원되지 않아 기록 카드로 저장했어요.");
  } catch (error) {
    if (error?.name === "AbortError") return;
    console.warn("TodayForest shared-tree keepsake share error:", error);
    const copied = await copySharedTreeDiscoveryUrl(copy.url);
    showToast(copied
      ? "공유를 열지 못해 오늘의숲 소개 주소를 복사했어요."
      : "공유를 열지 못했어요. 이미지로 저장해 다시 시도해 주세요.");
  }
}

function sharedTreeMemoryDuration(tree) {
  const startedAt = tree?.createdAt ? new Date(tree.createdAt).getTime() : Number.NaN;
  const endedAt = tree?.completedAt ? new Date(tree.completedAt).getTime() : Number.NaN;
  if (!Number.isFinite(startedAt) || !Number.isFinite(endedAt)) return "";
  return `${Math.max(1, Math.floor((endedAt - startedAt) / 86400000) + 1)}일`;
}

function sharedTreeCompletionHomeLabel(tree) {
  const detail = tree?.v2Detail;
  if (Number(tree?.growthVersion || 1) !== 2 || !detail) return "함께한 숲에 보관";
  if (detail.bothWorldConsent) return "모두의 숲길 준비 완료";
  if (tree?.isDevPreview) {
    const actor = sharedTreeV2DevActor === "partner" ? "partner" : "me";
    const choice = normalizeDevSharedTreeV2WorldChoice(detail.devWorldChoices?.[actor]);
    if (choice === "world") return "내 숲길 동의 완료";
    if (choice === "private") return "둘만의 숲에 보관";
    return "머물 곳 선택 전";
  }
  if (detail.myMemberState?.worldConsent === true) return "내 숲길 동의 완료";
  if (detail.myMemberState?.worldConsent === false) return "둘만의 숲에 보관";
  return "머물 곳 선택 전";
}

function renderSharedTreeCompletionSummary(tree, friend, isComplete) {
  if (!els.sharedTreeCompletionSummary) return;
  if (!isComplete) {
    els.sharedTreeCompletionSummary.innerHTML = "";
    els.sharedTreeCompletionSummary.classList.add("hidden");
    return;
  }

  const detail = tree?.v2Detail;
  const notes = sharedTreeMemoryNoteState(tree);
  const noteCount = Number(Boolean(notes.myNote)) + Number(Boolean(notes.partnerNote));
  const finalName = String(tree?.finalName || detail?.profile?.finalName || "우리의 나무");
  const started = formatSharedTreeLifecycleDate(tree?.createdAt);
  const completed = formatSharedTreeLifecycleDate(tree?.completedAt);
  const duration = sharedTreeMemoryDuration(tree);
  const events = Array.isArray(detail?.recentEvents) ? detail.recentEvents : [];
  const totalCareCount = Math.max(
    events.length,
    Number(tree?.progressCount || 0),
    Number(tree?.targetSteps || 0),
    20
  );
  const myCareCount = events.filter((event) => event.isMine).length;
  const partnerCareCount = events.filter((event) => !event.isMine).length;
  const splitKnown = events.length >= totalCareCount;
  const careLabel = splitKnown
    ? `나 ${myCareCount}번 · ${friend.name} ${partnerCareCount}번`
    : `두 사람의 손길 ${totalCareCount}번`;

  let nextLabel = "이 나무의 기억이 모두 모였어요";
  if (Number(tree?.growthVersion || 1) === 2 && !detail?.profile?.finalName) {
    nextLabel = "이름 조각을 한 조각씩 남겨주세요";
  } else if (!notes.myNote) {
    nextLabel = "내 한마디를 남겨주세요";
  } else if (Number(tree?.growthVersion || 1) === 2 && detail?.myMemberState?.worldConsent == null) {
    nextLabel = "나무가 머물 곳을 골라주세요";
  } else if (!notes.partnerNote) {
    nextLabel = `${friend.name}의 한마디를 기다리는 중`;
  }

  els.sharedTreeCompletionSummary.innerHTML = `
    <div class="shared-tree-memory-overview-head">
      <span class="shared-tree-memory-overview-icon" aria-hidden="true">🌳</span>
      <div>
        <p class="growth-note-kicker">A TREE WE REMEMBER</p>
        <strong>${escapeHTML(finalName)}</strong>
        <p>${escapeHTML(started)}에 시작해 ${escapeHTML(completed)}에 완성했어요.</p>
      </div>
    </div>
    <div class="shared-tree-memory-overview-stats">
      <span><small>함께한 기간</small><b>${escapeHTML(duration || "기록 중")}</b></span>
      <span><small>함께한 돌봄</small><b>${totalCareCount}번</b></span>
      <span><small>두 사람의 한마디</small><b>${noteCount} / 2</b></span>
    </div>
    <div class="shared-tree-memory-overview-foot">
      <span>${escapeHTML(careLabel)}</span>
      <span>${escapeHTML(sharedTreeCompletionHomeLabel(tree))}</span>
    </div>
    <p class="shared-tree-completion-next"><span aria-hidden="true">›</span>${escapeHTML(nextLabel)}</p>`;
  els.sharedTreeCompletionSummary.classList.remove("hidden");
}

function renderSharedTreeCompletionLoop(tree, friend, isComplete) {
  if (!els.sharedTreeCompletionLoop) return;
  if (!isComplete) {
    els.sharedTreeCompletionLoop.innerHTML = "";
    els.sharedTreeCompletionLoop.classList.add("hidden");
    return;
  }

  const trees = sharedTreesForFriend(friend.id);
  const nextGrowingTree = trees.find((item) => item.id !== tree.id && !sharedTreeIsComplete(item)) || null;
  const invite = sharedTreeInviteForFriend(friend.id);
  let nextMarkup = "";
  let stateCopy = "완성된 나무를 함께한 숲에 남기고, 같은 친구와 다음 시간을 이어갈 수 있어요.";
  const nextCycleBusy = sharedTreeNextCycleBusy(friend.id);

  if (nextGrowingTree) {
    stateCopy = "완성한 나무 곁에서 두 사람의 다음 나무가 이미 자라고 있어요.";
    nextMarkup = `<button type="button" class="is-primary" data-loop-view-shared-tree="${escapeAttr(nextGrowingTree.id)}">다음 나무 보러가기</button>`;
  } else if (invite?.direction === "incoming") {
    stateCopy = `${friend.name}님이 건넨 다음 씨앗이 기다리고 있어요.`;
    nextMarkup = `<button type="button" class="is-primary" data-loop-open-invite="${escapeAttr(invite.id)}">다음 씨앗 함께 심기</button>`;
  } else if (invite?.direction === "outgoing") {
    stateCopy = "다음 씨앗을 건넸어요. 친구가 선택할 때까지 완성한 나무를 천천히 돌아볼 수 있어요.";
    nextMarkup = '<span class="shared-tree-completion-loop-waiting">친구의 답을 기다리는 중</span>';
  } else if (!friend.isDevTest) {
    nextMarkup = `<button type="button" class="is-primary" data-loop-invite-next="${escapeAttr(friend.id)}"${nextCycleBusy ? ' disabled aria-busy="true"' : ""}>${nextCycleBusy ? "씨앗을 건네는 중" : "다음 씨앗 건네기"}</button>`;
  }

  els.sharedTreeCompletionLoop.innerHTML = `
    <div class="shared-tree-completion-loop-copy">
      <p class="growth-note-kicker">KEEP OUR FOREST GROWING</p>
      <strong>이 나무 다음에도 둘의 시간이 이어져요.</strong>
      <p>${escapeHTML(stateCopy)}</p>
    </div>
    <div class="shared-tree-completion-loop-actions">
      <button type="button" data-loop-view-forest="${escapeAttr(friend.id)}">함께한 숲 보기</button>
      ${nextMarkup}
    </div>`;
  els.sharedTreeCompletionLoop.classList.remove("hidden");

  els.sharedTreeCompletionLoop.querySelector('[data-loop-view-forest]')?.addEventListener("click", (event) => {
    openTogetherForest(event.currentTarget.dataset.loopViewForest);
  });
  els.sharedTreeCompletionLoop.querySelector('[data-loop-view-shared-tree]')?.addEventListener("click", (event) => {
    openSharedTree(event.currentTarget.dataset.loopViewSharedTree);
  });
  els.sharedTreeCompletionLoop.querySelector('[data-loop-open-invite]')?.addEventListener("click", (event) => {
    openSharedTreeInvite(event.currentTarget.dataset.loopOpenInvite);
  });
  els.sharedTreeCompletionLoop.querySelector('[data-loop-invite-next]')?.addEventListener("click", (event) => {
    void inviteSharedTree(event.currentTarget.dataset.loopInviteNext, { nextTree: true });
  });
}

function renderSharedTreeMemoryNote(tree, friend, isComplete) {
  if (!els.sharedTreeMemoryNote) return;

  renderSharedTreeCompletionSummary(tree, friend, isComplete);
  renderSharedTreeCompletionLoop(tree, friend, isComplete);

  const isDevQa = Boolean(tree?.isDevPreview);
  const isV2 = Number(tree?.growthVersion || 1) === 2;
  const nameReady = Boolean(tree?.v2Detail?.profile?.finalName);
  const visible = Boolean(isComplete && (!isV2 || nameReady));
  renderSharedTreeKeepsake(tree, friend, visible);
  els.sharedTreeMemoryNote.classList.toggle("hidden", !visible);
  if (!visible) {
    renderSharedTreeV2Home(tree, friend);
    return;
  }

  const noteState = sharedTreeMemoryNoteState(tree);
  const myNote = noteState.myNote;
  const partnerNote = noteState.partnerNote;
  const noteCount = Number(Boolean(myNote)) + Number(Boolean(partnerNote));
  const memoryHeading = els.sharedTreeMemoryNote.querySelector(".shared-tree-memory-heading h2");
  const memoryIntro = els.sharedTreeMemoryNote.querySelector(".shared-tree-memory-heading > p:last-child");
  if (memoryHeading) {
    memoryHeading.textContent = noteCount === 2
      ? "두 사람이 이 나무에 남긴 말"
      : "이 나무에 한마디를 남겨볼까요?";
  }
  if (memoryIntro) {
    memoryIntro.textContent = noteCount === 2
      ? "완성한 날의 마음을 언제든 다시 읽을 수 있어요."
      : "함께 보낸 시간을 짧게 남겨둘 수 있어요.";
  }

  els.sharedTreeMyNoteText.textContent = myNote?.body || "아직 한마디를 남기지 않았어요.";
  els.sharedTreeMyNoteText.classList.toggle("is-empty", !myNote);
  els.sharedTreePartnerNoteLabel.textContent = `${friend.name}의 한마디`;
  els.sharedTreePartnerNoteText.textContent = partnerNote?.body || "아직 남겨진 말이 없어요.";
  els.sharedTreePartnerNoteText.classList.toggle("is-empty", !partnerNote);

  const selectedActor = isDevQa ? sharedTreeV2DevActor : "me";
  const selectedNote = isDevQa
    ? (selectedActor === "partner" ? partnerNote : myNote)
    : myNote;
  const inputIsBeingEdited =
    document.activeElement === els.sharedTreeNoteInput &&
    els.sharedTreeNoteInput.dataset.treeId === tree.id &&
    els.sharedTreeNoteInput.dataset.actor === selectedActor;
  if (!inputIsBeingEdited) {
    els.sharedTreeNoteInput.value = selectedNote?.body || "";
  }
  els.sharedTreeNoteInput.dataset.treeId = tree.id;
  els.sharedTreeNoteInput.dataset.actor = selectedActor;
  els.sharedTreeNoteInput.placeholder = "예: 함께해서 좋았어.";
  els.sharedTreeNoteSubmit.textContent = selectedNote ? "한마디 수정하기" : "한마디 남기기";
  if (els.sharedTreeNoteInputLabel) {
    els.sharedTreeNoteInputLabel.textContent = isDevQa
      ? (selectedActor === "partner" ? `${friend.name}의 한마디` : "내 한마디")
      : "내 한마디";
  }
  if (els.sharedTreeNoteHelp) {
    els.sharedTreeNoteHelp.textContent = isDevQa
      ? "QA 주체를 바꾸면 두 사람의 한마디를 각각 확인할 수 있어요. 실제 친구 기록에는 저장되지 않아요."
      : "상대가 남길 때까지 기다리지 않아도 돼요. 내 문장은 나중에 다시 고칠 수 있어요.";
  }
  updateSharedTreeNoteCount();
  renderSharedTreeV2Home(tree, friend);
}

async function saveSharedTreeMemoryNote(event) {
  event.preventDefault();

  const tree = (state.sharedTrees || []).find((item) => item.id === activeSharedTreeId);
  if (!tree) {
    showToast("완성된 나무를 다시 불러와 주세요.");
    return;
  }
  if (!tree.completedAt) {
    showToast("완성된 나무에만 한마디를 남길 수 있어요.");
    return;
  }
  if (Number(tree.growthVersion || 1) === 2 && !tree.v2Detail?.profile?.finalName) {
    showToast("두 사람의 이름 조각이 먼저 모여야 해요.");
    return;
  }

  const body = String(els.sharedTreeNoteInput?.value || "").trim();
  const bodyLength = Array.from(body).length;
  if (!bodyLength) {
    showToast("한마디를 한 글자 이상 남겨 주세요.");
    els.sharedTreeNoteInput?.focus();
    return;
  }
  if (bodyLength > 40) {
    showToast("한마디는 40자 안으로 남길 수 있어요.");
    els.sharedTreeNoteInput?.focus();
    return;
  }

  if (tree.isDevPreview) {
    const result = recordDevSharedTreeV2Note(tree, sharedTreeV2DevActor, body);
    if (!result.ok) {
      showToast(result.message || "로컬 검수 한마디를 남기지 못했어요.");
      return;
    }
    renderSharedTreeV2View(result.tree);
    showToast(`${devSharedTreeV2ActorLabel(friendForSharedTree(result.tree), sharedTreeV2DevActor)}의 한마디를 남겼어요.`);
    return;
  }

  const button = els.sharedTreeNoteSubmit;
  const originalText = button.textContent;
  button.disabled = true;
  button.textContent = "마음을 남기는 중이에요";

  try {
    const { error } = await supabase.rpc("upsert_my_garden_shared_tree_note", {
      p_tree_id: tree.id,
      p_body: body,
    });
    if (error) throw error;

    await loadGardenState();
    renderAll();
    renderSharedTreeView(tree.id);
    showToast("이 나무에 마음 한 줄을 남겼어요.");
  } catch (error) {
    console.warn("TodayForest shared-tree note save error:", error);
    showToast(databaseErrorMessage(error));
  } finally {
    if (activeSharedTreeId === tree.id) {
      renderSharedTreeView(tree.id);
    } else {
      button.disabled = false;
      button.textContent = originalText || "한마디 남기기";
    }
  }
}

function renderSharedTreeV1View(treeId = activeSharedTreeId) {
  const tree = (state.sharedTrees || []).find((item) => item.id === treeId);
  if (!tree) return false;

  els.sharedTreeView.classList.remove("is-memory-view");
  els.sharedTreeLegacyProgress?.classList.remove("hidden");
  els.sharedTreeV2Panel?.classList.add("hidden");
  els.sharedTreeV2DevTools?.classList.add("hidden");
  els.sharedTreeView.dataset.growthVersion = "1";

  const friend = friendForSharedTree(tree);
  const target = Math.max(1, Number(tree.targetSteps || 20));
  const progress = Math.min(target, Math.max(0, Number(tree.progressCount || 0)));
  const bothToday = tree.myRecordedToday && tree.partnerRecordedToday;
  const serverComplete = Boolean(tree.completedAt);
  const reachedTarget = progress >= target;
  const complete = serverComplete || reachedTarget;
  const stage = sharedTreeStageForProgress(progress, target);
  els.sharedTreeView.classList.toggle("is-memory-view", serverComplete);
  if (els.returnToFriendsFromSharedTree) {
    els.returnToFriendsFromSharedTree.textContent = serverComplete ? "← 함께한 숲" : "← 친구";
    els.returnToFriendsFromSharedTree.setAttribute(
      "aria-label",
      serverComplete ? `${friend.name}와의 함께한 숲으로 돌아가기` : "친구 목록으로 돌아가기"
    );
  }

  els.sharedTreePartnerName.textContent = serverComplete
    ? `${friend.name}와 함께 완성한 나무`
    : `${friend.name}와 함께 키우는 나무`;
  els.sharedTreeView.dataset.stage = String(stage);
  if (els.sharedTreeImage) {
    els.sharedTreeImage.src = sharedTreeImagePath(stage);
  }
  els.sharedTreeProgressCount.textContent = `${progress} / ${target}`;
  els.sharedTreeProgressCount.classList.toggle("is-complete", serverComplete);
  els.sharedTreeProgressCopy.textContent = serverComplete
    ? "스무 개의 빛 조각이 모여, 둘만의 나무가 완성됐어요."
    : reachedTarget
      ? "빛 조각은 모두 모였어요. 서버의 완성 기록을 확인하고 있어요."
      : "각자가 오늘의 빛을 남길 때마다 빛 조각이 하나씩 쌓여요.";

  const startedDate = formatSharedTreeLifecycleDate(tree.createdAt);
  els.sharedTreeLifecycle.classList.toggle("is-complete", serverComplete);
  els.sharedTreeLifecycle.classList.toggle("is-pending-completion", reachedTarget && !serverComplete);
  els.sharedTreeLifecycleBadge.textContent = serverComplete
    ? "완성된 나무"
    : reachedTarget
      ? "완성 확인 중"
      : "함께 자라는 중";
  els.sharedTreeLifecycleDates.textContent = serverComplete
    ? `시작 ${startedDate} · 완성 ${formatSharedTreeLifecycleDate(tree.completedAt)}`
    : `시작 ${startedDate}`;

  els.sharedTreeRecordLightButton.disabled = complete || Boolean(tree.myRecordedToday);
  els.sharedTreeRecordLightButton.textContent = serverComplete
    ? "이 나무는 완성되었어요"
    : reachedTarget
      ? "완성 상태를 확인하고 있어요"
      : tree.myRecordedToday
        ? "오늘의 빛을 남겼어요"
        : "오늘의 빛 남기기";
  els.sharedTreeRecordLightButton.setAttribute(
    "aria-label",
    serverComplete
      ? "완성된 공유나무예요"
      : reachedTarget
        ? "공유나무의 완성 상태를 확인하고 있어요"
        : tree.myRecordedToday
          ? "오늘의 빛을 이미 남겼어요"
          : "공유나무에 오늘의 빛을 남기기"
  );
  els.sharedTreeLeaves.innerHTML = Array.from({ length: target }, (_, index) => {
    const filled = index < progress;
    return `<span class="shared-tree-leaf ${filled ? "is-filled" : ""}" aria-hidden="true">${filled ? "✦" : "·"}</span>`;
  }).join("");
  els.sharedTreeLeaves.setAttribute("aria-label", `빛 조각 ${progress}개, 전체 ${target}개`);

  if (complete) {
    els.sharedTreeStageCopy.textContent = `${friend.name}와 함께 심은 나무가 두 사람의 하루를 조용히 기억하고 있어요.`;
  } else if (bothToday) {
    els.sharedTreeStageCopy.textContent = "오늘은 두 개의 빛이 만나, 반딧불이 나무 곁에 모였어요.";
  } else if (tree.myRecordedToday) {
    els.sharedTreeStageCopy.textContent = "네 빛 하나가 씨앗 곁에 닿았어요. 친구의 하루도 기다리고 있어요.";
  } else if (tree.partnerRecordedToday) {
    els.sharedTreeStageCopy.textContent = `${friend.name}의 빛이 먼저 씨앗 곁에 머물러 있어요.`;
  } else {
    els.sharedTreeStageCopy.textContent = "두 개의 작은 빛이 씨앗 곁에서 조용히 기다리고 있어요.";
  }

  els.sharedTreeTodayRow.innerHTML = serverComplete
    ? '<span class="shared-tree-today is-complete">✦ 두 사람의 빛이 모두 모였어요</span>'
    : `
      <span class="shared-tree-today ${tree.myRecordedToday ? "is-on" : ""}">${tree.myRecordedToday ? "✦ 내 빛이 닿았어요" : "○ 오늘의 빛을 기다려요"}</span>
      <span class="shared-tree-today ${tree.partnerRecordedToday ? "is-on" : ""}">${tree.partnerRecordedToday ? `✦ ${escapeHTML(friend.name)}의 빛이 닿았어요` : `○ ${escapeHTML(friend.name)}의 빛을 기다려요`}</span>
    `;
  els.sharedTreeFireflies.innerHTML = bothToday ? '<i>✦</i><i>✦</i><i>✦</i><i>✦</i><i>✦</i><i>✦</i>' : "";
  els.sharedTreeView.classList.toggle("my-recorded-today", Boolean(tree.myRecordedToday));
  els.sharedTreeView.classList.toggle("partner-recorded-today", Boolean(tree.partnerRecordedToday));
  els.sharedTreeView.classList.toggle("both-recorded-today", bothToday);
  els.sharedTreeView.classList.toggle("is-complete", complete);
  renderSharedTreeMemoryNote(tree, friend, serverComplete);
  return true;
}

function sharedTreeV2LifecycleMarkup(detail) {
  const labels = ["뿌리", "새잎", "가지", "꽃과 열매"];
  return labels.map((label, index) => {
    const stage = index + 1;
    const complete = detail.completedStageCount >= stage || Boolean(detail.completedAt);
    const current = !detail.completedAt && detail.currentStage === stage;
    return `<span class="shared-tree-v2-life-step${complete ? " is-complete" : ""}${current ? " is-current" : ""}"><i aria-hidden="true">${complete ? "✓" : stage}</i><b>${label}</b></span>`;
  }).join('<span class="shared-tree-v2-life-line" aria-hidden="true"></span>');
}

function renderSharedTreeV2DevTools(tree, friend) {
  if (!els.sharedTreeV2DevTools) return;
  const enabled = Boolean(tree?.isDevPreview);
  els.sharedTreeV2DevTools.classList.toggle("hidden", !enabled);
  if (!enabled) return;

  const day = Math.max(0, Number(tree.devPreviewDayIndex || tree.v2Detail?.devDayIndex || 0));
  if (els.sharedTreeV2DevDay) els.sharedTreeV2DevDay.textContent = tree.completedAt ? "완성" : `${day + 1}일차`;
  if (els.sharedTreeV2DevNextDay) els.sharedTreeV2DevNextDay.disabled = Boolean(tree.completedAt);
  els.sharedTreeV2DevTools.querySelectorAll("[data-v2-dev-actor]").forEach((button) => {
    const actor = button.dataset.v2DevActor;
    button.classList.toggle("is-active", actor === sharedTreeV2DevActor);
    button.setAttribute("aria-pressed", actor === sharedTreeV2DevActor ? "true" : "false");
    if (actor === "partner") button.textContent = `${friend?.name || "테스트 새싹"}의 손길`;
  });
}

function sharedTreeV2NameMarkup(tree, friend) {
  const detail = tree.v2Detail;
  const isDevQa = Boolean(tree?.isDevPreview);
  const actor = isDevQa ? sharedTreeV2DevActor : "me";
  const role = isDevQa
    ? (actor === "me" ? "emotion" : "nature")
    : String(detail?.myMemberState?.namePieceRole || "");
  const roleLabel = role === "emotion" ? "마음 조각" : "자연 조각";
  const actorLabel = isDevQa ? devSharedTreeV2ActorLabel(friend, actor) : "내 손길";
  const pieces = detail?.devNamePieces || { me: "", partner: "" };
  const selectedKey = isDevQa
    ? String(pieces[actor] || "")
    : String(detail?.myMemberState?.namePieceKey || "");
  const selectedLabel = sharedTreeV2NamePieceLabel(role, selectedKey);
  const finalName = String(detail?.profile?.finalName || "");

  if (finalName) {
    return `
      <div class="shared-tree-v2-name-complete">
        <span aria-hidden="true">✦</span>
        <small>OUR LITTLE TREE</small>
        <strong>${escapeHTML(finalName)}</strong>
        <p>두 이름 조각이 만나 이 나무의 이름이 완성됐어요.</p>
      </div>`;
  }

  if (!SHARED_TREE_V2_NAME_PIECES[role]) {
    return '<div class="shared-tree-v2-loading">이름 조각 역할을 불러오는 중이에요.</div>';
  }

  if (selectedLabel) {
    const waitingFor = isDevQa
      ? (actor === "me" ? `${escapeHTML(friend.name)}의 자연 조각` : "내 마음 조각")
      : `${escapeHTML(friend.name)}의 이름 조각`;
    const qaHelp = isDevQa ? " 위에서 다른 손길로 전환해 이어서 확인해요." : "";
    return `
      <div class="shared-tree-v2-name-waiting">
        <span aria-hidden="true">🍃</span>
        <strong>${escapeHTML(actorLabel)}이 ‘${escapeHTML(selectedLabel)}’을 남겼어요.</strong>
        <p>${waitingFor}이 더해지면 이름이 완성돼요.${qaHelp}</p>
      </div>`;
  }

  const choices = (SHARED_TREE_V2_NAME_PIECES[role] || []).map((piece) => `
    <button class="shared-tree-v2-name-piece" type="button" data-v2-name-piece="${escapeAttr(piece.key)}">
      <span>${escapeHTML(piece.label)}</span>
      <small>${escapeHTML(piece.description || (role === "emotion" ? "나무에 남길 마음의 분위기" : "나무가 품을 자연의 이미지"))}</small>
    </button>`).join("");

  return `
    <div class="shared-tree-v2-name-card">
      <div class="shared-tree-v2-name-copy">
        <span aria-hidden="true">✦</span>
        <div><small>${escapeHTML(actorLabel)}</small><strong>${escapeHTML(roleLabel)} 하나를 골라주세요.</strong><p>두 사람이 한 조각씩 남기면 이름이 완성돼요.</p></div>
      </div>
      <div class="shared-tree-v2-name-grid">${choices}</div>
    </div>`;
}

function sharedTreeV2ContinueLabel(careType) {
  const labels = {
    soil: "흙 이어 돌보기",
    water: "물 이어 건네기",
    sunlight: "빛 이어 비추기",
    nutrition: "영양 이어 보태기",
    branch: "가지 이어 이끌기",
    habitat: "머물 자리 이어 만들기",
    bloom: "꽃 이어 깨우기",
    fruit: "열매 이어 돌보기",
  };
  return labels[careType] || "이 돌봄 이어가기";
}

function sharedTreeV2CurrentStageEvents(detail) {
  const stage = Number(detail?.currentStage || 1);
  return Array.isArray(detail?.recentEvents)
    ? detail.recentEvents.filter((event) => Number(event.stage || 1) === stage)
    : [];
}

function sharedTreeV2RecommendedCare(detail) {
  const config = sharedTreeV2Config(detail?.currentStage || 1);
  const stageEvents = sharedTreeV2CurrentStageEvents(detail);
  const partnerLatest = stageEvents.find((event) => !event.isMine);
  const available = config.careTypes
    .filter((care) => Number(detail?.careCounts?.[care.key] || 0) < 3)
    .map((care, index) => ({
      care,
      index,
      count: Number(detail?.careCounts?.[care.key] || 0),
    }));
  if (!available.length) return null;

  available.sort((a, b) => a.count - b.count || a.index - b.index);
  if (partnerLatest) {
    const complementary = available.find((item) => item.care.key !== partnerLatest.careType && item.count <= available[0].count + 1);
    if (complementary) return complementary.care;
  }
  return available[0].care;
}

function sharedTreeV2HandoffMarkup(tree, friend) {
  const detail = tree?.v2Detail;
  if (!detail || tree.completedAt) return "";

  const stageEvents = sharedTreeV2CurrentStageEvents(detail);
  const myLatest = stageEvents.find((event) => event.isMine);
  const partnerLatest = stageEvents.find((event) => !event.isMine);
  const target = Math.max(1, Number(detail.stageEventTarget || 5));
  const count = Math.min(target, Math.max(0, Number(detail.stageEventCount || 0)));
  const recommended = sharedTreeV2RecommendedCare(detail);

  let icon = "🌱";
  let title = "시간이 달라도 함께 자라요";
  let body = "같은 시간에 접속하지 않아도 각자의 하루가 이 나무에 차곡차곡 이어져요.";

  if (detail.myCaredToday && detail.partnerCaredToday) {
    icon = "🍃";
    title = "오늘 두 사람의 손길이 이어졌어요";
    body = "먼저 온 손길과 뒤이어 온 손길이 한 장면에 함께 남았어요.";
  } else if (detail.myCaredToday) {
    icon = "🌿";
    title = "오늘의 내 손길은 이미 남았어요";
    body = `${friend.name}이 오늘 늦게 오거나 쉬어도 나무는 멈추지 않아요. 내일 다시 이어갈 수 있어요.`;
  } else if (detail.partnerCaredToday) {
    icon = "🍀";
    title = `${friend.name}의 손길이 먼저 도착했어요`;
    body = "기다릴 필요 없이 지금 내 돌봄을 더해 흐름을 이어갈 수 있어요.";
  } else if (partnerLatest) {
    icon = "🍂";
    title = `${friend.name}이 남긴 손길이 이어지고 있어요`;
    body = `‘${sharedTreeV2ChoiceLabel(partnerLatest.careType, partnerLatest.choiceKey)}’ 다음을 내 시간에 이어가면 돼요.`;
  } else if (myLatest) {
    icon = "🌾";
    title = "내가 먼저 돌봄의 길을 열었어요";
    body = `${friend.name}은 편한 시간에 이어오고, 나도 다음 날 계속 돌볼 수 있어요.`;
  }

  const steps = Array.from({ length: target }, (_, index) => `<i class="${index < count ? "is-on" : ""}" aria-hidden="true"></i>`).join("");
  const recommendation = !detail.myCaredToday && recommended
    ? `<p class="shared-tree-v2-handoff-next"><span aria-hidden="true">${recommended.icon}</span><b>지금 이어주기 좋은 돌봄</b> · ${escapeHTML(recommended.title)}</p>`
    : "";

  return `
    <div class="shared-tree-v2-handoff-copy">
      <span class="shared-tree-v2-handoff-icon" aria-hidden="true">${icon}</span>
      <div><strong>${escapeHTML(title)}</strong><p>${escapeHTML(body)}</p></div>
    </div>
    <div class="shared-tree-v2-handoff-members" aria-label="오늘의 돌봄 상태">
      <span class="${detail.myCaredToday ? "is-done" : ""}"><b>나</b>${detail.myCaredToday ? "오늘 완료" : "내 시간에 돌보기"}</span>
      <span class="${detail.partnerCaredToday ? "is-done" : ""}"><b>${escapeHTML(friend.name)}</b>${detail.partnerCaredToday ? "오늘 완료" : "편한 시간에 이어오기"}</span>
    </div>
    <div class="shared-tree-v2-handoff-progress" aria-label="현재 단계 돌봄 ${count}/${target}">
      <span>${steps}</span><b>${count} / ${target}</b>
    </div>
    ${recommendation}`;
}

function sharedTreeV2CareMarkup(tree, friend) {
  const detail = tree.v2Detail;
  if (!detail) return '<div class="shared-tree-v2-loading">오늘의 돌봄을 불러오는 중이에요.</div>';
  if (tree.completedAt) {
    return sharedTreeV2NameMarkup(tree, friend);
  }
  const devActor = tree.isDevPreview ? sharedTreeV2DevActor : "me";
  const actorCaredToday = tree.isDevPreview
    ? devSharedTreeV2ActorCaredToday(tree, devActor)
    : detail.myCaredToday;
  if (actorCaredToday) {
    const actorLabel = tree.isDevPreview ? devSharedTreeV2ActorLabel(friend, devActor) : "오늘의 돌봄";
    const waitingCopy = tree.isDevPreview
      ? "다른 주체를 선택하거나 다음 날로 넘겨 흐름을 계속 확인해요."
      : `${escapeHTML(friend.name)}이 오늘 오지 않아도 나무는 멈추지 않아요. 내일 내 손길로 다시 이어갈 수 있어요.`;
    return `<div class="shared-tree-v2-done-card"><span aria-hidden="true">🍃</span><strong>${escapeHTML(actorLabel)}을 남겼어요.</strong><p>${waitingCopy}</p></div>`;
  }

  const config = sharedTreeV2Config(detail.currentStage);
  const stageEvents = sharedTreeV2CurrentStageEvents(detail);
  const myLatest = stageEvents.find((event) => event.isMine);
  const partnerLatest = stageEvents.find((event) => !event.isMine);
  const recommended = sharedTreeV2RecommendedCare(detail);
  return config.careTypes.map((care) => {
    const count = Number(detail.careCounts?.[care.key] || 0);
    const full = count >= 3;
    const lockedChoice = detail.profile?.[care.profileKey] || "";
    const partnerTouched = partnerLatest?.careType === care.key;
    const mineTouched = myLatest?.careType === care.key;
    const recommendedNow = recommended?.key === care.key && !full;
    const relationLabel = partnerTouched
      ? `${friend.name}이 먼저 남긴 돌봄`
      : mineTouched
        ? "내가 이어온 돌봄"
        : recommendedNow
          ? "지금 이어주기 좋아요"
          : "서로 다른 시간에 이어가기";
    let actions;
    if (full) {
      actions = '<span class="shared-tree-v2-care-full">이 돌봄은 충분히 전해졌어요</span>';
    } else if (lockedChoice) {
      actions = `<button class="shared-tree-v2-care-button is-primary is-continuation" type="button" data-v2-care-type="${escapeAttr(care.key)}" data-v2-choice="${escapeAttr(lockedChoice)}"><span>${escapeHTML(sharedTreeV2ContinueLabel(care.key))}</span><small>처음 정한 성질 · ${escapeHTML(sharedTreeV2ChoiceLabel(care.key, lockedChoice))}</small></button>`;
    } else {
      actions = care.choices.map((choice) => `<button class="shared-tree-v2-choice-button" type="button" data-v2-care-type="${escapeAttr(care.key)}" data-v2-choice="${escapeAttr(choice.key)}"><span>${escapeHTML(choice.label)}</span><small>${escapeHTML(choice.hint)}</small></button>`).join("");
    }
    return `
      <article class="shared-tree-v2-care-card${full ? " is-full" : ""}${partnerTouched ? " is-partner-touch" : ""}${recommendedNow ? " is-recommended" : ""}">
        <div class="shared-tree-v2-care-meta"><span>${escapeHTML(relationLabel)}</span><b>${Math.min(3, count)} / 3</b></div>
        <div class="shared-tree-v2-care-copy">
          <span class="shared-tree-v2-care-icon" aria-hidden="true">${care.icon}</span>
          <div><strong>${escapeHTML(care.title)}</strong><p>${escapeHTML(care.description)}</p></div>
        </div>
        <div class="shared-tree-v2-care-actions">${actions}</div>
      </article>
    `;
  }).join("");
}

function bindSharedTreeV2CareButtons() {
  const container = els.sharedTreeV2CareOptions;
  if (!container || container.dataset.v2CareDelegated === "true") return;

  // 돌봄 카드는 주체 전환/날짜 변경 때마다 innerHTML로 다시 그려집니다.
  // 개별 버튼에 이벤트를 붙이면 재렌더 이후 일부 버튼이 클릭을 놓칠 수 있으므로,
  // 사라지지 않는 부모 컨테이너에서 한 번만 위임 처리합니다.
  container.dataset.v2CareDelegated = "true";
  container.addEventListener("click", (event) => {
    const nameButton = event.target.closest("button[data-v2-name-piece]");
    if (nameButton && container.contains(nameButton) && !nameButton.disabled) {
      event.preventDefault();
      event.stopPropagation();
      const tree = (state.sharedTrees || []).find((item) => item.id === activeSharedTreeId);
      const pieceKey = String(nameButton.dataset.v2NamePiece || "");
      if (tree?.isDevPreview) {
        const result = recordDevSharedTreeV2NamePiece(tree, sharedTreeV2DevActor, pieceKey);
        if (!result.ok) {
          showToast(result.message || "이름 조각을 남기지 못했어요.");
          return;
        }
        renderSharedTreeV2View(result.tree);
        showToast(result.tree?.v2Detail?.profile?.finalName
          ? `${result.tree.v2Detail.profile.finalName}라는 이름이 완성됐어요.`
          : `${devSharedTreeV2ActorLabel(friendForSharedTree(result.tree), sharedTreeV2DevActor)}이 이름 조각을 남겼어요.`);
      } else {
        void recordSharedTreeV2NamePiece(tree, pieceKey, nameButton);
      }
      return;
    }

    const button = event.target.closest("button[data-v2-care-type][data-v2-choice]");
    if (!button || !container.contains(button) || button.disabled) return;

    event.preventDefault();
    event.stopPropagation();

    if (button.dataset.v2CarePending === "true") return;
    button.dataset.v2CarePending = "true";

    Promise.resolve(recordSharedTreeV2Care(button)).finally(() => {
      if (button.isConnected) delete button.dataset.v2CarePending;
    });
  });
}

function renderSharedTreeV2View(tree) {
  if (!tree) return false;
  const friend = friendForSharedTree(tree);
  els.sharedTreeLegacyProgress?.classList.add("hidden");
  els.sharedTreeV2Panel?.classList.remove("hidden");
  els.sharedTreeView.dataset.growthVersion = "2";

  const detail = tree.v2Detail;
  if (!detail) {
    els.sharedTreeView.classList.remove("is-memory-view");
    if (els.returnToFriendsFromSharedTree) {
      els.returnToFriendsFromSharedTree.textContent = "← 친구";
      els.returnToFriendsFromSharedTree.setAttribute("aria-label", "친구 목록으로 돌아가기");
    }
    els.sharedTreePartnerName.textContent = `${friend.name}와 함께 키우는 나무`;
    applySharedTreeV2SceneState(tree);
    els.sharedTreeStageCopy.textContent = "나무가 두 사람의 돌봄을 불러오는 중이에요.";
    els.sharedTreeV2StageTitle.textContent = sharedTreeV2Config(tree.currentStage || 1).title;
    els.sharedTreeV2StageDescription.textContent = "현재 모습을 천천히 불러오고 있어요.";
    els.sharedTreeV2StageBadge.textContent = `${Number(tree.currentStage || 1)} / 4`;
    els.sharedTreeV2Lifecycle.innerHTML = "";
    renderSharedTreeV2DevTools(tree, friend);
    els.sharedTreeV2Trace.innerHTML = '<span aria-hidden="true">🍃</span><p>친구가 남긴 손길을 확인하고 있어요.</p>';
    if (els.sharedTreeV2Handoff) {
      els.sharedTreeV2Handoff.classList.add("hidden");
      els.sharedTreeV2Handoff.innerHTML = "";
    }
    if (els.sharedTreeV2CareTitle) els.sharedTreeV2CareTitle.textContent = "오늘 필요한 돌봄";
    els.sharedTreeV2TodayState.textContent = "불러오는 중";
    els.sharedTreeV2CareOptions.innerHTML = '<div class="shared-tree-v2-loading">오늘의 돌봄을 불러오는 중이에요.</div>';
    els.sharedTreeV2RecentStory.innerHTML = "";
    els.sharedTreeMemoryNote?.classList.add("hidden");
    els.sharedTreeCompletionSummary?.classList.add("hidden");
    els.sharedTreeKeepsake?.classList.add("hidden");
    els.sharedTreeCompletionLoop?.classList.add("hidden");
    void hydrateSharedTreeV2(tree.id, { silent: false });
    return true;
  }

  const config = sharedTreeV2Config(detail.currentStage);
  const complete = Boolean(tree.completedAt);
  const memoryReady = Boolean(complete && detail?.profile?.finalName);
  const bothToday = detail.myCaredToday && detail.partnerCaredToday;
  els.sharedTreeView.classList.toggle("is-memory-view", memoryReady);
  if (els.returnToFriendsFromSharedTree) {
    els.returnToFriendsFromSharedTree.textContent = complete ? "← 함께한 숲" : "← 친구";
    els.returnToFriendsFromSharedTree.setAttribute(
      "aria-label",
      complete ? `${friend.name}와의 함께한 숲으로 돌아가기` : "친구 목록으로 돌아가기"
    );
  }
  els.sharedTreePartnerName.textContent = complete
    ? (detail.profile.finalName || `${friend.name}와 함께 완성한 나무`)
    : `${friend.name}와 함께 키우는 나무`;
  applySharedTreeV2SceneState(tree);
  els.sharedTreeStageCopy.textContent = sharedTreeV2SceneCopy(tree, friend);
  els.sharedTreeV2StageTitle.textContent = complete ? "둘이 함께 완성한 나무" : config.title;
  els.sharedTreeV2StageDescription.textContent = sharedTreeV2StageProgressCopy(tree);
  els.sharedTreeV2StageBadge.textContent = complete
    ? "완성"
    : Number(detail.currentStage) === 4
      ? "마지막 성장 중"
      : `${detail.currentStage}단계`;
  els.sharedTreeV2Lifecycle.innerHTML = sharedTreeV2LifecycleMarkup(detail);
  renderSharedTreeV2DevTools(tree, friend);

  const currentStageEvent = detail.recentEvents.find((event) => event.stage === detail.currentStage)
    || detail.recentEvents[0];
  const traceText = complete
    ? (detail.profile.finalName
      ? `${detail.profile.finalName}라는 이름이 두 사람의 손길 위에 남았어요.`
      : "각자 이름 한 조각을 남기면 이 나무의 이름이 완성돼요.")
    : currentStageEvent
      ? sharedTreeV2EventSentence(currentStageEvent, friend.name)
      : "같은 시간에 만나지 않아도 각자의 첫 손길부터 차곡차곡 이어져요.";
  els.sharedTreeV2Trace.innerHTML = `<span aria-hidden="true">🍃</span><p>${escapeHTML(traceText)}</p>`;
  if (els.sharedTreeV2Handoff) {
    const handoffMarkup = sharedTreeV2HandoffMarkup(tree, friend);
    els.sharedTreeV2Handoff.innerHTML = handoffMarkup;
    els.sharedTreeV2Handoff.classList.toggle("hidden", !handoffMarkup);
  }
  if (els.sharedTreeV2CareTitle) {
    const stageConfig = sharedTreeV2Config(detail.currentStage);
    const hasStageChoice = stageConfig.careTypes.some((care) => Boolean(detail.profile?.[care.profileKey]));
    els.sharedTreeV2CareTitle.textContent = complete
      ? (detail.profile.finalName ? "우리 나무의 이름" : "우리 나무 이름 짓기")
      : hasStageChoice
        ? "오늘 어떤 돌봄을 이어갈까요?"
        : "오늘 필요한 돌봄";
  }
  els.sharedTreeV2TodayState.textContent = complete
    ? (detail.profile.finalName ? "이름 완성" : "이름 조각 기다리는 중")
    : tree.isDevPreview
      ? `QA ${Number(tree.devPreviewDayIndex || 0) + 1}일차 · ${devSharedTreeV2ActorLabel(friend)}`
      : detail.myCaredToday && detail.partnerCaredToday
        ? "오늘 두 손길이 이어졌어요"
        : detail.myCaredToday
          ? "오늘 내 손길 완료 · 내일 계속"
          : detail.partnerCaredToday
            ? `${friend.name}의 손길 이어받기`
            : "시간이 달라도 함께 자라요";
  els.sharedTreeV2CareOptions.innerHTML = sharedTreeV2CareMarkup(tree, friend);
  bindSharedTreeV2CareButtons();

  const storyEvents = complete ? detail.recentEvents.slice() : detail.recentEvents.slice(0, 6);
  els.sharedTreeV2Story.classList.toggle("hidden", !storyEvents.length);
  const storySummary = els.sharedTreeV2Story.querySelector("summary");
  if (storySummary) {
    storySummary.textContent = complete
      ? `함께 돌본 ${storyEvents.length}번의 기록 보기`
      : "최근 성장 기록 보기";
  }
  els.sharedTreeV2RecentStory.innerHTML = storyEvents.length
    ? storyEvents.map((event) => {
      const who = event.isMine ? "나" : friend.name;
      const date = event.recordDate ? event.recordDate.replaceAll("-", ".") : "";
      return `<p><time>${escapeHTML(date)}</time><span>${escapeHTML(who)} · ${escapeHTML(sharedTreeV2ChoiceLabel(event.careType, event.choiceKey))}</span></p>`;
    }).join("")
    : "";

  els.sharedTreeFireflies.innerHTML = bothToday ? '<i>✦</i><i>✦</i><i>✦</i><i>✦</i><i>✦</i><i>✦</i>' : "";
  els.sharedTreeView.classList.toggle("my-recorded-today", Boolean(detail.myCaredToday));
  els.sharedTreeView.classList.toggle("partner-recorded-today", Boolean(detail.partnerCaredToday));
  els.sharedTreeView.classList.toggle("both-recorded-today", bothToday);
  els.sharedTreeView.classList.toggle("is-complete", complete);
  renderSharedTreeMemoryNote(tree, friend, complete);
  queueSharedTreeV2GrowthMomentQa(tree);
  return true;
}

function renderSharedTreeView(treeId = activeSharedTreeId) {
  const tree = (state.sharedTrees || []).find((item) => item.id === treeId);
  if (!tree) return false;
  return Number(tree.growthVersion || 1) === 2
    ? renderSharedTreeV2View(tree)
    : renderSharedTreeV1View(treeId);
}

async function recordSharedTreeV2NamePiece(tree, pieceKey, button) {
  if (!tree || Number(tree.growthVersion || 1) !== 2 || !tree.completedAt) {
    showToast("완성된 나무를 다시 열어 주세요.");
    return;
  }
  const role = String(tree.v2Detail?.myMemberState?.namePieceRole || "");
  const valid = SHARED_TREE_V2_NAME_PIECES[role]?.some((item) => item.key === pieceKey);
  if (!valid) {
    showToast("지금 고를 수 없는 이름 조각이에요.");
    return;
  }

  const buttons = Array.from(els.sharedTreeV2CareOptions?.querySelectorAll("button") || []);
  buttons.forEach((item) => { item.disabled = true; });
  button?.classList.add("is-saving");

  try {
    const { data, error } = await supabase.rpc("set_my_garden_shared_tree_name_piece", {
      p_tree_id: tree.id,
      p_piece_key: pieceKey,
    });
    if (error) throw error;
    const updatedTree = mergeSharedTreeV2Detail(data);
    if (updatedTree) renderSharedTreeV2View(updatedTree);
    showToast(updatedTree?.v2Detail?.profile?.finalName
      ? `${updatedTree.v2Detail.profile.finalName}라는 이름이 완성됐어요.`
      : "내 이름 조각을 나무에 남겼어요.");
    if (activeTogetherForestFriendId === tree.partnerId) renderTogetherForest(tree.partnerId);
  } catch (error) {
    console.warn("TodayForest shared-tree v2 name piece save error:", error);
    showToast(databaseErrorMessage(error));
    renderSharedTreeV2View(tree);
  }
}

async function recordSharedTreeV2Care(button) {
  const tree = (state.sharedTrees || []).find((item) => item.id === activeSharedTreeId);
  if (!tree || Number(tree.growthVersion || 1) !== 2) return;
  if (!tree.v2Detail) {
    await hydrateSharedTreeV2(tree.id, { silent: false });
    return;
  }
  if (tree.completedAt) {
    showToast("이 나무의 모든 돌봄이 이미 완성됐어요.");
    return;
  }
  const selectedActor = tree.isDevPreview ? sharedTreeV2DevActor : "me";
  const selectedActorCaredToday = tree.isDevPreview
    ? devSharedTreeV2ActorCaredToday(tree, selectedActor)
    : tree.v2Detail.myCaredToday;
  if (selectedActorCaredToday) {
    showToast(tree.isDevPreview
      ? "이 주체는 오늘의 돌봄을 이미 남겼어요. 다른 주체를 고르거나 다음 날로 넘겨 주세요."
      : "오늘의 돌봄은 이미 이 나무에 남겼어요. 내일 다시 와요.");
    return;
  }

  const careType = String(button?.dataset?.v2CareType || "");
  const choiceKey = String(button?.dataset?.v2Choice || "");
  if (!careType || !choiceKey) return;

  // RPC/로컬 저장이 끝난 뒤 실제 시각 상태가 달라졌는지 비교하기 위해 현재 장면을 먼저 고정합니다.
  const previousVisual = sharedTreeV2SceneVisual(tree);

  const buttons = Array.from(els.sharedTreeV2CareOptions?.querySelectorAll("button") || []);
  buttons.forEach((item) => { item.disabled = true; });
  button.classList.add("is-saving");

  if (tree.isDevPreview) {
    const result = recordDevSharedTreeV2Care(tree, careType, choiceKey, selectedActor);
    if (!result.ok) {
      showToast(result.message || "로컬 검수 돌봄을 남기지 못했어요.");
      renderSharedTreeV2View(tree);
      return;
    }
    const growthMoment = result.tree
      ? await renderSharedTreeV2CareResult(result.tree, previousVisual, result)
      : { visualChanged: false, completed: false };
    if (growthMoment.completed) {
      showToast("우리가 함께한 시간이 한 그루의 나무가 되었어요.");
    } else if (result.stageCompleted) {
      const stageConfig = sharedTreeV2Config(result.completedStage);
      showToast(result.cooperativeStage
        ? `두 주체의 손길이 이어졌어요. ${stageConfig.completeCopy}`
        : stageConfig.completeCopy);
    } else if (growthMoment.visualChanged) {
      showToast("우리 나무에 작은 변화가 하나 더 남았어요.");
    } else {
      showToast(`${devSharedTreeV2ActorLabel(friendForSharedTree(result.tree || tree), selectedActor)}을 로컬로 남겼어요.`);
    }
    if (activeTogetherForestFriendId === tree.partnerId) renderTogetherForest(tree.partnerId);
    return;
  }

  try {
    const { data, error } = await supabase.rpc("add_my_garden_shared_tree_care", {
      p_tree_id: tree.id,
      p_care_type: careType,
      p_choice_key: choiceKey,
    });
    if (error) throw error;
    const result = normalizeRpcRow(data);
    const updatedTree = mergeSharedTreeV2Detail(result?.tree);
    const growthMoment = updatedTree
      ? await renderSharedTreeV2CareResult(updatedTree, previousVisual, result || {})
      : { visualChanged: false, completed: false };

    if (growthMoment.completed) {
      showToast("우리가 함께한 시간이 한 그루의 나무가 되었어요.");
    } else if (result?.stage_completed) {
      const stageConfig = sharedTreeV2Config(result.completed_stage);
      showToast(result.cooperative_stage
        ? `두 사람의 손길이 이어졌어요. ${stageConfig.completeCopy}`
        : stageConfig.completeCopy);
    } else if (growthMoment.visualChanged) {
      showToast("우리 나무에 작은 변화가 하나 더 남았어요.");
    } else {
      showToast("오늘의 돌봄이 나무에 조용히 남았어요.");
    }
    if (activeTogetherForestFriendId === tree.partnerId) renderTogetherForest(tree.partnerId);
  } catch (error) {
    console.warn("TodayForest shared-tree v2 care save error:", error);
    showToast(databaseErrorMessage(error));
    renderSharedTreeV2View(tree);
  }
}

async function saveSharedTreeV2WorldChoice(tree, choice) {
  if (!tree || Number(tree.growthVersion || 1) !== 2 || !tree.completedAt || !tree.v2Detail?.profile?.finalName) {
    showToast("이름이 완성된 나무를 다시 열어 주세요.");
    return;
  }
  const normalizedChoice = choice === "world" || choice === "private" || choice === "withdraw" ? choice : "";
  if (!normalizedChoice) return;

  const buttons = Array.from(els.sharedTreeV2Home?.querySelectorAll("button") || []);
  buttons.forEach((button) => { button.disabled = true; });

  try {
    const { data, error } = await supabase.rpc("set_my_garden_shared_tree_world_choice", {
      p_tree_id: tree.id,
      p_choice: normalizedChoice,
    });
    if (error) throw error;
    const updatedTree = mergeSharedTreeV2Detail(data);
    if (updatedTree) renderSharedTreeV2View(updatedTree);
    if (updatedTree?.v2Detail?.bothWorldConsent) {
      showToast("두 사람의 동의가 모여 숲길에 심을 준비를 마쳤어요.");
    } else if (normalizedChoice === "world") {
      showToast("모두의 숲길에 심고 싶은 마음을 남겼어요.");
    } else if (normalizedChoice === "private") {
      showToast("이 나무를 둘만의 함께한 숲에 두었어요.");
    } else {
      showToast("숲길 공개 동의를 철회했어요.");
    }
  } catch (error) {
    console.warn("TodayForest shared-tree v2 world choice save error:", error);
    showToast(databaseErrorMessage(error));
    renderSharedTreeV2View(tree);
  }
}

async function leaveSharedTreeLight() {
  const tree = (state.sharedTrees || []).find((item) => item.id === activeSharedTreeId);
  if (!tree) {
    showToast("함께 키우는 나무를 찾지 못했어요.");
    return;
  }

  const target = Math.max(1, Number(tree.targetSteps || 20));
  const progress = Math.max(0, Number(tree.progressCount || 0));
  if (sharedTreeIsComplete(tree)) {
    showToast("이 나무의 빛 조각은 이미 모두 모였어요.");
    return;
  }
  if (tree.myRecordedToday) {
    showToast("오늘의 빛은 이미 이 나무에 남겼어요. 내일 다시 와요.");
    return;
  }

  const button = els.sharedTreeRecordLightButton;
  const originalText = button.textContent;
  button.disabled = true;
  button.textContent = "빛을 남기는 중이에요";

  try {
    if (tree.isDevPreview) {
      // recordDevSharedTreeLightForToday 는 dev/garden-login-test 전용 도우미라 운영 번들에는 없습니다.
      // 로컬 QA 공유나무에서만 닿는 경로라, 없으면 ReferenceError 대신 안내만 하고 멈춥니다.
      if (typeof recordDevSharedTreeLightForToday !== "function") {
        showToast("로컬 검수용 공유나무라 오늘의 빛을 운영에 저장하지 않아요.");
        return;
      }
      const saved = recordDevSharedTreeLightForToday();
      if (!saved) {
        showToast("오늘의 빛은 이미 이 나무에 남겼어요. 내일 다시 와요.");
        return;
      }
    } else {
      const { error } = await supabase.rpc("add_my_garden_shared_tree_light", { p_tree_id: tree.id });
      if (error) throw error;
    }

    await loadGardenState();
    renderAll();
    renderSharedTreeView(tree.id);
    showToast("오늘의 빛이 둘만의 나무에 닿았어요.");
  } catch (error) {
    console.warn("TodayForest shared-tree light save error:", error);
    showToast(databaseErrorMessage(error));
  } finally {
    // 재조회에 실패했을 때도 버튼이 계속 잠기지 않도록, 현재 상태로 한 번 다시 그립니다.
    if (activeSharedTreeId === tree.id) {
      renderSharedTreeView(tree.id);
    } else {
      button.disabled = false;
      button.textContent = originalText || "오늘의 빛 남기기";
    }
  }
}

function openSharedTree(treeId, { updateUrl = true, scroll = true, silent = false } = {}) {
  activeSharedTreeId = treeId;
  const openingTree = (state.sharedTrees || []).find((item) => item.id === treeId);
  if (openingTree?.partnerId) activeTogetherForestFriendId = openingTree.partnerId;
  if (openingTree?.isDevPreview) sharedTreeV2DevActor = "me";
  if (!renderSharedTreeView(treeId)) {
    activeSharedTreeId = "";
    if (!silent) showToast("함께 키우는 나무를 찾지 못했어요.");
    return false;
  }

  if (updateUrl) setSharedTreeUrl(treeId);
  closeAllSheets();
  els.gardenApp.classList.add("hidden");
  els.friendVisit.classList.add("hidden");
  els.togetherForestView.classList.add("hidden");
  els.sharedTreeView.classList.remove("hidden");
  if (scroll) window.scrollTo({ top: 0, behavior: "smooth" });
  return true;
}

function returnToFriendsFromSharedTree() {
  setSharedTreeUrl("");
  els.sharedTreeView.classList.add("hidden");
  activeSharedTreeId = "";

  if (activeTogetherForestFriendId && renderTogetherForest(activeTogetherForestFriendId)) {
    setTogetherForestUrl(activeTogetherForestFriendId);
    els.gardenApp.classList.add("hidden");
    els.togetherForestView.classList.remove("hidden");
    window.scrollTo({ top: 0, behavior: "smooth" });
    return;
  }

  els.togetherForestView.classList.add("hidden");
  els.gardenApp.classList.remove("hidden");
  renderFriends();
  openSheet(els.friendsSheet);
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function friendFoundItemPositionStyle(item) {
  const position = savedFoundItemPosition(item);
  if (!position) return "";
  return ` style="--found-item-x:${position.x}%; --found-item-y:${position.y}%;"`;
}

function normalizeFriendFoundItem(row) {
  return {
    id: row?.id || "",
    itemKey: row?.item_key || "",
    placementSlot: row?.placement_slot || "front_bed_left",
    positionX: row?.position_x,
    positionY: row?.position_y,
  };
}

function renderFriendFoundItems(friendName, rows) {
  if (!els.friendFoundItemsLayer) return 0;

  const foundItems = (rows || [])
    .map(normalizeFriendFoundItem)
    .filter((item) => item.id && foundItemCatalog[item.itemKey]);

  els.friendFoundItemsLayer.innerHTML = foundItems.map((item) => {
    const catalogItem = foundItemCatalog[item.itemKey];
    const position = savedFoundItemPosition(item);
    const positionClass = position ? " has-custom-position" : "";
    const itemName = `${friendName}가 찾은 ${catalogItem.name}`;
    return `
      <button class="friend-found-item found-item found-item-${escapeAttr(item.placementSlot)}${positionClass}" type="button" data-friend-found-item-key="${escapeAttr(item.itemKey)}" data-friend-found-item-name="${escapeAttr(friendName)}" aria-label="${escapeAttr(itemName)}" title="${escapeAttr(itemName)}"${friendFoundItemPositionStyle(item)}>
        <img src="${escapeAttr(catalogItem.asset)}" alt="" draggable="false" />
      </button>
    `;
  }).join("");

  els.friendFoundItemsLayer.setAttribute(
    "aria-label",
    friendName
      ? `${friendName}가 정원에 놓아둔 작은 것 ${foundItems.length}개`
      : "친구가 정원에 놓아둔 작은 것"
  );

  return foundItems.length;
}

function handleFriendFoundItemClick(event) {
  const button = event.target.closest("[data-friend-found-item-key]");
  if (!button || !els.friendFoundItemsLayer?.contains(button)) return;

  const catalogItem = foundItemCatalog[button.dataset.friendFoundItemKey];
  if (!catalogItem) return;

  const friendName = button.dataset.friendFoundItemName || "친구";
  showToast(`${friendName}가 숲에서 찾은 ${catalogItem.name}이에요.`);
}

async function openFriendGarden(friendId) {
  const fallbackFriend = (state.friends || []).find((friend) => friend.id === friendId);
  if (!friendId || !fallbackFriend) {
    showToast("친구 정원을 찾지 못했어요.");
    return;
  }

  // 이전에 방문한 친구의 장식과 공개 열매가 잠깐 남아 보이지 않도록, 새 조회를 시작하기 전에 비웁니다.
  renderFriendFoundItems("", []);
  activeFriendFruitRecords = [];
  activeFriendFruitName = "";
  renderFriendHeartFruits(0, []);

  const [friendViewResult, friendItemsResult, friendFruitsResult] = await Promise.all([
    supabase.rpc("get_my_garden_friend_view", { p_friend_id: friendId }),
    supabase.rpc("list_my_garden_friend_dev_found_items", { p_friend_id: friendId }),
    supabase.rpc("list_my_garden_friend_fruits", { p_friend_id: friendId }),
  ]);

  const { data, error } = friendViewResult;
  if (error) {
    console.error("TodayForest friend garden load error:", error);
    showToast(databaseErrorMessage(error));
    return;
  }

  const friend = normalizeRpcRow(data);
  if (!friend) {
    showToast("친구 정원을 찾지 못했어요.");
    return;
  }

  const growth = Number(friend.growth_count ?? fallbackFriend.growth ?? 0);
  const weather = weatherForGarden(friend.friend_id || friendId);
  const stage = stageForGrowth(growth);
  const name = friend.nickname || fallbackFriend.name || "친구";
  const friendDecorationCount = friendItemsResult.error
    ? 0
    : renderFriendFoundItems(name, friendItemsResult.data || []);

  activeFriendFruitName = name;
  activeFriendFruitRecords = friendFruitsResult.error ? [] : (friendFruitsResult.data || []).map((record) => ({
    id: record.id,
    mood: record.mood,
    oneLine: record.one_line,
    detail: record.detail || "",
    isPublic: true,
    createdAt: record.created_at,
  }));
  renderFriendHeartFruits(growth, activeFriendFruitRecords);

  if (friendItemsResult.error) {
    // 친구 정원 본문은 계속 열되, DEV 읽기 RPC 연결 문제는 콘솔에서만 확인합니다.
    console.warn("TodayForest friend decoration load skipped:", friendItemsResult.error);
  }
  if (friendFruitsResult.error) {
    console.warn("TodayForest friend heart-fruit load skipped:", friendFruitsResult.error);
  }

  activeFriendGardenId = friend.friend_id || friendId;
  if (els.friendVisitManage) els.friendVisitManage.open = false;
  if (els.removeFriendFromVisit) {
    els.removeFriendFromVisit.textContent = fallbackFriend.isDevTest ? "테스트 친구 지우기" : "친구 관계 끝내기";
  }
  els.friendVisitName.textContent = `${name}의 정원`;
  renderGrowthTreeSprite(els.friendVisitTree, growth, { altLabel: `${name}의 ${stage.label}` });
  els.friendVisitDayCount.textContent = `마음 ${growth}일째`;
  els.friendVisitStageLabel.textContent = stage.label;
  els.friendVisitWeatherIcon.textContent = weather.icon;
  els.friendVisitWeatherText.textContent = weather.text;
  els.friendVisitMessage.textContent = friendDecorationCount > 0
    ? `${name}의 정원에는 숲에서 찾은 작은 것 ${friendDecorationCount}개가 놓여 있어요.`
    : `${name}의 나무에도 ${weather.message}`;
  applyWeatherVisuals(els.friendVisitStage, els.friendVisitTreeWrap, els.friendVisitRainLayer, weather, `${friend.friend_id || friendId}:${seoulDateKey()}:friend-garden`);

  closeAllSheets();
  els.gardenApp.classList.add("hidden");
  els.friendVisit.classList.remove("hidden");
  window.TodayForestOwlPost?.syncFriendGardenLandTier?.(activeFriendGardenId);
  window.requestAnimationFrame(syncFriendGardenWorldScale);
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function resetFriendGardenView() {
  els.friendVisit.classList.add("hidden");
  els.friendVisitRainLayer.classList.remove("active");
  els.friendVisitTreeWrap.classList.remove("wind-active");
  els.friendVisitStage.classList.remove("weather-rain");
  window.TodayForestOwlPost?.resetFriendGardenLandTier?.();
  if (els.friendVisitManage) els.friendVisitManage.open = false;
  renderFriendFoundItems("", []);
  activeFriendFruitRecords = [];
  activeFriendFruitName = "";
  renderFriendHeartFruits(0, []);
  activeFriendGardenId = "";
}

function returnToMyGarden() {
  resetFriendGardenView();
  els.gardenApp.classList.remove("hidden");
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function returnToFriendsFromFriendVisit() {
  resetFriendGardenView();
  els.gardenApp.classList.remove("hidden");
  renderFriends();
  openSheet(els.friendsSheet);
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function closeFriendRelationshipEndModal() {
  if (!els.friendRelationshipEndModal) return;
  els.friendRelationshipEndModal.classList.add("hidden");
  pendingFriendRelationshipEnd = null;
  if (els.confirmFriendRelationshipEnd) {
    els.confirmFriendRelationshipEnd.disabled = false;
    els.confirmFriendRelationshipEnd.textContent = "친구 관계 끝내기";
  }
}

function openFriendRelationshipEndModal(friend) {
  if (!friend || !els.friendRelationshipEndModal) return;
  pendingFriendRelationshipEnd = friend;
  if (els.friendVisitManage) els.friendVisitManage.open = false;
  if (els.friendRelationshipEndName) {
    els.friendRelationshipEndName.textContent = friend.name || "이 친구";
  }
  els.friendRelationshipEndModal.classList.remove("hidden");
  window.setTimeout(() => els.cancelFriendRelationshipEnd?.focus(), 60);
}

async function confirmFriendRelationshipEnd() {
  const friend = pendingFriendRelationshipEnd;
  if (!friend || !els.confirmFriendRelationshipEnd) return;

  els.confirmFriendRelationshipEnd.disabled = true;
  els.confirmFriendRelationshipEnd.textContent = "관계를 정리하는 중이에요…";

  const removed = await removeFriend(friend.id, friend.name, false, { skipConfirm: true });
  if (!removed) {
    els.confirmFriendRelationshipEnd.disabled = false;
    els.confirmFriendRelationshipEnd.textContent = "친구 관계 끝내기";
    return;
  }

  closeFriendRelationshipEndModal();
  returnToFriendsFromFriendVisit();
}

async function removeActiveFriendFromVisit() {
  const friend = (state.friends || []).find((item) => item.id === activeFriendGardenId);
  if (!friend) {
    showToast("친구 정보를 다시 찾지 못했어요.");
    return;
  }

  if (friend.isDevTest) {
    const removed = await removeFriend(friend.id, friend.name, true);
    if (removed) returnToFriendsFromFriendVisit();
    return;
  }

  openFriendRelationshipEndModal(friend);
}

async function enableDevTestFriend() {
  if (!LOCAL_QA_MODE_ENABLED) {
    showToast("이 기능은 이 브라우저의 QA 모드에서만 사용할 수 있어요.");
    return;
  }
  if (!currentUser) {
    showToast("내 정원을 먼저 로그인해 주세요.");
    return;
  }

  const button = els.enableDevFriendButton;
  const originalText = button.textContent;
  button.disabled = true;
  button.textContent = "테스트 새싹을 심는 중이에요";

  try {
    const { data, error } = await supabase.rpc("enable_my_dev_test_friend");
    if (error) throw error;

    const row = normalizeRpcRow(data);
    if (!row?.friend_id) {
      throw new Error("테스트 친구 정보를 받지 못했어요.");
    }

    // 먼저 화면에 즉시 반영합니다. 이후의 목록 새로고침이 늦거나 실패해도
    // 사용자가 만든 테스트 친구가 사라진 것처럼 보이지 않게 합니다.
    const testFriend = {
      id: row.friend_id,
      name: row.nickname || "테스트 새싹",
      avatarUrl: "",
      growth: Number(row.growth_count || 5),
      becameFriendsAt: new Date().toISOString(),
      isDevTest: true,
    };
    state.friends = [
      testFriend,
      ...(state.friends || []).filter((friend) => !friend.isDevTest),
    ];
    selectedLetterRecipientId = testFriend.id;
    renderAll();
    showToast("테스트 새싹이 내 정원 친구 목록에 왔어요.");

    // 저장된 데이터도 다시 읽어와 다음 새로고침 뒤의 상태까지 맞춥니다.
    try {
      await loadGardenState();
      renderAll();
    } catch (refreshError) {
      console.warn("DEV test friend refresh skipped:", refreshError);
    }
  } catch (error) {
    console.error("DEV test friend creation error:", error);
    const detail = String(error?.message || "").trim();
    showToast(detail ? `테스트 새싹을 만들지 못했어요: ${detail}` : "테스트 새싹을 만들지 못했어요. 다시 시도해 주세요.");
  } finally {
    button.disabled = false;
    button.textContent = originalText || "테스트 새싹 친구 만들기";
  }
}

async function simulateDevFriendRead(letterId) {
  const { error } = await supabase.rpc("mark_dev_test_garden_letter_read", { p_letter_id: letterId });
  if (error) {
    showToast(databaseErrorMessage(error));
    return;
  }
  await loadGardenState();
  renderAll();
  showToast("테스트 새싹이 편지를 마음에 담았어요.");
}

function shortDelivery(text) {
  if (text.includes("고슴도치")) return "고슴도치가 전해줌";
  if (text.includes("토끼")) return "토끼가 전해줌";
  if (text.includes("다람쥐")) return "다람쥐가 전해줌";
  if (text.includes("빠른 새")) return "빠른 새가 전해줌";
  if (text.includes("새싹새")) return "새싹새가 전해줌";
  if (text.includes("작은 새")) return "작은 새가 전해줌";
  if (text.includes("숲 유니콘")) return "숲 유니콘이 전해줌";
  return "숲친구가 전해줌";
}

async function openLetter(letterId) {
  const letter = state.letters.find((item) => item.id === letterId);
  if (!letter) return;

  activeLetterId = letterId;
  els.letterFrom.textContent = letter.from;
  els.letterModalTitle.textContent = letter.title;
  els.letterDelivery.textContent = letter.delivery;
  els.letterDate.textContent = formatDate(letter.date);
  $("#readLetterButton").textContent = "마음을 받았어요";
  els.letterModal.classList.remove("hidden");

  if (letter.isPreview || letter.isRetentionTest || letter.bodyLoaded) {
    els.letterBody.textContent = letter.body || "";
    return;
  }

  els.letterBody.textContent = "봉투를 조심히 펼치는 중이에요…";
  const { data, error } = letter.isSpecialFriendLetter
    ? await supabase.rpc("get_my_garden_special_friend_letter_body_v1", { p_letter_id: letter.specialLetterId })
    : await supabase.rpc("get_my_garden_letter_body", { p_letter_id: letter.id });
  if (error) {
    console.warn("TodayForest letter body load skipped:", error);
    if (activeLetterId === letterId) {
      els.letterBody.textContent = "편지 내용을 펼치지 못했어요. 잠시 뒤 다시 열어봐요.";
    }
    return;
  }

  const loaded = normalizeRpcRow(data);
  if (!loaded || activeLetterId !== letterId) return;

  letter.body = loaded.body || "";
  letter.bodyLoaded = true;
  els.letterBody.textContent = letter.body;
}

function closeLetterModal() {
  els.letterModal.classList.add("hidden");
  activeLetterId = null;
}

async function markLetterRead() {
  const letter = state.letters.find((item) => item.id === activeLetterId);
  if (letter) {
    if (letter.isPreview) {
      dismissReceivedPreview(letter.id);
    } else if (letter.isRetentionTest) {
      const { data, error } = await supabase.rpc("dismiss_my_garden_retention_dev_test", { p_test_id: letter.retentionTestId });
      if (error || data !== true) {
        showToast("개발용 편지 상태를 정리하지 못했어요. 다시 시도해 주세요.");
        return;
      }
    } else if (letter.isSpecialFriendLetter) {
      const { data, error } = await supabase.rpc("receive_my_garden_special_friend_letter_v1", { p_letter_id: letter.specialLetterId });
      if (error || data !== true) {
        showToast("편지 상태를 저장하지 못했어요. 다시 시도해 주세요.");
        return;
      }
    } else {
      // '마음을 받았어요'를 누른 시각이 30일 보관 기준이 됩니다.
      const { data, error } = await supabase.rpc("receive_garden_letter", { p_letter_id: letter.id });
      if (error || data !== true) {
        showToast("편지 상태를 저장하지 못했어요. 다시 시도해 주세요.");
        return;
      }
    }
    // 받은 편지는 한 번 마음을 받으면 보관함에 쌓지 않고, 정원에서 조용히 사라집니다.
    state.letters = state.letters.filter((item) => item.id !== letter.id);
    renderGarden();
    renderLetters();
    closeLetterModal();
    showToast("마음이 바람을 타고 정원에 스며들었어요.");
    return;
  }
  closeLetterModal();
}

function setMoodOptionsExpanded(expanded) {
  moodOptionsExpanded = Boolean(expanded);
  els.moodMoreOptions?.classList.toggle("hidden", !moodOptionsExpanded);
  els.moodMoreOptions?.setAttribute("aria-hidden", String(!moodOptionsExpanded));
  els.moodMoreToggle?.setAttribute("aria-expanded", String(moodOptionsExpanded));
  els.moodMoreToggle?.classList.toggle("is-expanded", moodOptionsExpanded);

  const label = els.moodMoreToggle?.querySelector("span:first-child");
  if (label) label.textContent = moodOptionsExpanded ? "다른 마음 접기" : "다른 마음 찾아보기";
}

function renderMoodSelection() {
  const selectedSet = new Set(selectedMoods);
  $$(".mood-choice").forEach((button) => {
    const selected = selectedSet.has(button.dataset.mood);
    button.classList.toggle("selected", selected);
    button.setAttribute("aria-pressed", String(selected));
  });

  const count = selectedMoods.length;
  if (els.selectedMoodSummary && els.selectedMoodChips) {
    els.selectedMoodSummary.classList.toggle("hidden", count === 0);
    els.selectedMoodChips.innerHTML = selectedMoods.map((key) => {
      const mood = moodMap[key];
      if (!mood) return "";
      return `<button type="button" class="selected-mood-chip" data-remove-mood="${escapeHTML(key)}" aria-label="${escapeHTML(mood.label)} 선택 해제">${escapeHTML(mood.label)}<span aria-hidden="true">×</span></button>`;
    }).join("");
  }

  if (!els.moodSelectionStatus) return;
  const reachedLimit = count === MAX_SELECTED_MOODS;
  els.moodSelectionStatus.classList.toggle("has-selection", reachedLimit);
  els.moodSelectionStatus.textContent = reachedLimit ? "세 가지 마음을 모두 골랐어요." : "";
}

function renderFeedbackCategorySelection() {
  $$("[data-feedback-category]").forEach((button) => {
    const selected = button.dataset.feedbackCategory === selectedFeedbackCategory;
    button.classList.toggle("selected", selected);
    button.setAttribute("aria-pressed", String(selected));
  });
}

function feedbackCategoryLabel(category) {
  return ({ issue: "불편한 점", idea: "바라는 점", cheer: "응원 한마디" })[category] || "남긴 말";
}

function renderFeedbackTab() {
  const showingHistory = activeFeedbackTab === "history";
  els.feedbackWriteTab.classList.toggle("selected", !showingHistory);
  els.feedbackHistoryTab.classList.toggle("selected", showingHistory);
  els.feedbackWriteTab.setAttribute("aria-selected", String(!showingHistory));
  els.feedbackHistoryTab.setAttribute("aria-selected", String(showingHistory));
  els.feedbackWritePanel.classList.toggle("hidden", showingHistory);
  els.feedbackHistoryPanel.classList.toggle("hidden", !showingHistory);
}

function renderFeedbackHistory(items = []) {
  if (!items.length) {
    els.feedbackHistoryList.innerHTML = '<p class="feedback-history-empty">아직 남긴 말이 없어요. 이 숲에 바라는 마음이 생기면 언제든 들려주세요.</p>';
    return;
  }

  els.feedbackHistoryList.innerHTML = items.map((item) => {
    const reply = String(item.operator_reply || "").trim();
    const replyDate = item.operator_replied_at ? formatDate(item.operator_replied_at) : "";
    const replyMarkup = reply
      ? `
        <div class="feedback-operator-reply">
          <p class="feedback-reply-kicker">✦ 숲에서 답장이 도착했어요${replyDate ? ` · ${escapeHTML(replyDate)}` : ""}</p>
          <p>${escapeHTML(reply)}</p>
        </div>`
      : '<p class="feedback-awaiting-reply">운영자에게 잘 전달되었어요. 답장이 오면 이곳에서 확인할 수 있어요.</p>';

    return `
      <article class="feedback-history-item">
        <div class="feedback-history-head">
          <strong>${escapeHTML(feedbackCategoryLabel(item.category))}</strong>
          <time datetime="${escapeHTML(item.created_at || "")}">${escapeHTML(formatDate(item.created_at))}</time>
        </div>
        <p class="feedback-my-message">${escapeHTML(item.message || "")}</p>
        ${replyMarkup}
      </article>`;
  }).join("");
}

async function loadMyGardenFeedback() {
  if (!currentUser) return;
  els.feedbackHistoryList.innerHTML = '<p class="feedback-history-loading">내가 남긴 말을 불러오고 있어요.</p>';
  try {
    const { data, error } = await supabase.rpc("list_my_garden_feedback");
    if (error) throw error;
    renderFeedbackHistory(data || []);
  } catch (error) {
    console.error("TodayForest feedback history load error:", error);
    els.feedbackHistoryList.innerHTML = '<p class="feedback-history-empty">내가 남긴 말을 불러오지 못했어요. 잠시 뒤 다시 열어 주세요.</p>';
  }
}

async function selectFeedbackTab(tab) {
  activeFeedbackTab = tab === "history" ? "history" : "write";
  renderFeedbackTab();
  if (activeFeedbackTab === "history") await loadMyGardenFeedback();
}

function openFeedbackSheet() {
  if (!currentUser) {
    showToast("내 정원을 먼저 로그인해 주세요.");
    return;
  }
  renderFeedbackCategorySelection();
  activeFeedbackTab = "write";
  renderFeedbackTab();
  openSheet(els.feedbackSheet);
}

function openSupportSheet() {
  openSheet(els.supportSheet);
}

async function submitGardenFeedback(event) {
  event.preventDefault();
  if (isFirstDayQaMode()) {
    showToast("신규 첫날 QA에서는 의견을 서버에 전송하지 않아요.");
    return;
  }
  if (!currentUser) {
    showToast("내 정원을 먼저 로그인해 주세요.");
    return;
  }

  const message = els.feedbackMessage.value.trim();
  const validCategories = new Set(["issue", "idea", "cheer"]);
  if (!validCategories.has(selectedFeedbackCategory)) {
    selectedFeedbackCategory = "idea";
    renderFeedbackCategorySelection();
  }
  if (!message) {
    showToast("전하고 싶은 말을 짧게라도 적어 주세요.");
    els.feedbackMessage.focus();
    return;
  }

  const submitButton = els.feedbackForm.querySelector('button[type="submit"]');
  const originalText = submitButton.textContent;
  submitButton.disabled = true;
  submitButton.textContent = "운영자에게 전하는 중이에요";

  try {
    const { error } = await supabase.rpc("submit_my_garden_feedback", {
      p_category: selectedFeedbackCategory,
      p_message: message,
    });
    if (error) throw error;

    els.feedbackForm.reset();
    selectedFeedbackCategory = "idea";
    renderFeedbackCategorySelection();
    await selectFeedbackTab("history");
    showToast("소중한 말을 잘 받았어요. 답장이 오면 여기에서 만날 수 있어요.");
  } catch (error) {
    console.error("TodayForest feedback save error:", error);
    showToast("말을 전하지 못했어요. 잠시 뒤 다시 시도해 주세요.");
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = originalText || "운영자에게 말 남기기";
  }
}

async function saveRecord(event) {
  event.preventDefault();
  clearRecordSaveError();
  const oneLine = els.oneLine.value.trim();
  const detail = els.detailText.value.trim();
  const moodValue = serializeMoodKeys(selectedMoods);
  const submitButton = els.recordForm.querySelector('button[type="submit"]');

  const requireMoodSelection = () => {
    if (selectedMoods.length) return true;
    showToast("오늘 마음에 가까운 것을 하나 이상 골라주세요.");
    document.querySelector(".mood-choice")?.focus();
    return false;
  };

  if (isFirstDayQaMode()) {
    if (hasSavedToday()) {
      closeAllSheets({ force: true });
      renderGarden();
      showToast("신규 첫날 QA에서는 오늘 마음을 이미 남긴 상태예요.");
      return;
    }
    if (!requireMoodSelection()) return;
    if (!oneLine) {
      showToast("QA 화면에서도 오늘 마음에 남은 한 줄을 적어보세요.");
      els.oneLine.focus();
      return;
    }

    submitButton.disabled = true;
    submitButton.textContent = "가상 마음을 나무에 남기는 중이에요";
    await new Promise((resolve) => window.setTimeout(resolve, 420));

    const recordId = `first-day-qa-record-${Date.now()}`;
    state.records.unshift({
      id: recordId,
      mood: moodValue,
      oneLine,
      detail,
      isPublic: false,
      createdAt: new Date().toISOString(),
    });
    state.growth = Math.max(Number(state.growth || 0) + 1, state.records.length);
    if (firstDayQaMode === "before") {
      firstDayQaMode = "after";
      setFirstDayQaUrlMode("after");
      document.documentElement.dataset.firstDayQa = "after";
    }

    submitButton.disabled = false;
    submitButton.textContent = "나무에 마음 남기기";
    els.recordForm.reset();
    selectedMoods = [];
    setMoodOptionsExpanded(false);
    renderMoodSelection();
    els.detailWrap.classList.add("hidden");
    els.toggleDetail.innerHTML = '조금 더 적기 <span aria-hidden="true">⌄</span>';
    closeAllSheets({ force: true });
    renderAll();
    renderFirstDayQaToolbar();
    els.treeWrap.classList.remove("tree-pulse");
    void els.treeWrap.offsetWidth;
    els.treeWrap.classList.add("tree-pulse");
    showToast("가상 첫 마음이 나무에 닿았어요. 실제 기록은 저장되지 않았어요.", 4200);
    return;
  }

  if (isTutorialSandboxPreview()) {
    if (!requireMoodSelection()) return;
    if (!oneLine) {
      showToast("튜토리얼에서도 오늘 마음에 남은 한 줄을 적어보세요.");
      els.oneLine.focus();
      return;
    }

    submitButton.disabled = true;
    submitButton.textContent = "숲빛이 마음을 품고 있어요";
    await new Promise((resolve) => window.setTimeout(resolve, 460));
    tutorialSandbox.recorded = true;
    tutorialSandbox.found = false;
    submitButton.disabled = false;
    submitButton.textContent = "나무에 마음 남기기";

    els.recordForm.reset();
    selectedMoods = [];
    setMoodOptionsExpanded(false);
    renderMoodSelection();
    els.detailWrap.classList.add("hidden");
    els.toggleDetail.innerHTML = '조금 더 적기 <span aria-hidden="true">⌄</span>';
    closeAllSheets({ force: true });
    renderAll();
    els.treeWrap.classList.remove("tree-pulse");
    void els.treeWrap.offsetWidth;
    els.treeWrap.classList.add("tree-pulse");
    showToast("미리보기에서 마음이 나무에 닿았어요. 이제 풀숲의 빛을 따라가요.");
    return;
  }

  if (hasSavedToday()) {
    closeAllSheets();
    renderGarden();
    showToast("오늘의 마음은 이미 나무에 남겼어요. 내일 다시 와요.");
    return;
  }
  if (!requireMoodSelection()) return;
  if (!oneLine) {
    showToast("오늘 마음에 남은 한 줄을 적어주세요.");
    els.oneLine.focus();
    return;
  }
  if (!currentUser) {
    showToast("내 정원을 먼저 로그인해 주세요.");
    return;
  }

  const treeWasCompleteBeforeSave = Number(state.growth || 0) >= HEART_FRUIT_COMPLETE_COUNT;
  const forestYearWasCompleteBeforeSave = Number(state.growth || 0) >= FOREST_YEAR_COMPLETE_COUNT;

  submitButton.disabled = true;
  submitButton.textContent = "나무에 마음을 남기는 중이에요";
  const { error } = await supabase.rpc("save_garden_record", {
    p_mood: moodValue,
    p_one_line: oneLine,
    p_detail: detail || null,
  });
  submitButton.disabled = false;
  submitButton.textContent = "나무에 마음 남기기";

  if (error) {
    if (String(error?.message || "").includes("TODAY_RECORD_ALREADY_SAVED")) {
      try {
        await loadGardenCoreState();
      } catch (loadError) {
        console.warn("TodayForest daily record refresh skipped:", loadError);
      }
      clearRecordDraft();
      clearRecordSaveError();
      closeAllSheets();
      renderAll();
      showToast("오늘의 마음은 이미 나무에 남겼어요. 내일 다시 와요.");
      return;
    }
    // 저장에 실패하면 입력값과 초안을 그대로 남기고 "다시 보내기" 버튼을 보여 줍니다.
    const message = databaseErrorMessage(error);
    flushRecordDraftSave();
    showRecordSaveError(message);
    showToast(message);
    return;
  }

  try {
    // 저장 직후에는 첫 화면에 쓰는 프로필·기록·정원만 다시 읽으면 충분합니다.
    await loadGardenCoreState();
  } catch (loadError) {
    const message = databaseErrorMessage(loadError);
    flushRecordDraftSave();
    showRecordSaveError(message);
    showToast(message);
    return;
  }

  // 🫘 숲콩: 오늘 첫 기록 +10(과 누적 3·7·14·30일 보너스)을 저장 직후 한 번에 지급합니다.
  // 상점 서버가 준비되지 않았으면 RPC를 부르지 않고 아무 일도 하지 않습니다(가짜 적립 없음).
  let beanClaim = null;
  try {
    beanClaim = await claimGardenBeanDaily({ announce: false });
  } catch (beanError) {
    console.warn("TodayForest bean award skipped after record save:", beanError);
  }
  const beanToastPart = beanShopAwardToastPart(beanClaim);

  window.dispatchEvent(new CustomEvent("todayforest:garden-record-saved"));

  trackTodayForestOperationalEvent("garden_mood_saved", {
    mood: selectedMoods[0] || "",
    moods: moodValue,
    mood_count: selectedMoods.length,
    detail_added: detail ? "yes" : "no",
  });

  const treeCompletedWithThisRecord = !treeWasCompleteBeforeSave
    && Number(state.growth || 0) >= HEART_FRUIT_COMPLETE_COUNT;
  const forestYearCompletedWithThisRecord = !forestYearWasCompleteBeforeSave
    && Number(state.growth || 0) >= FOREST_YEAR_COMPLETE_COUNT;

  els.recordForm.reset();
  selectedMoods = [];
  clearRecordDraft();
  clearRecordSaveError();
  els.recordDraftNote?.classList.add("hidden");
  selectedRecordDateKey = seoulDateKey();
  recordCalendarYear = null;
  recordCalendarMonth = null;
  recordCalendarTouched = false;
  setMoodOptionsExpanded(false);
  renderMoodSelection();
  els.detailWrap.classList.add("hidden");
  els.toggleDetail.innerHTML = '조금 더 적기 <span aria-hidden="true">⌄</span>';
  closeAllSheets();

  // 30번째 마음은 일반 저장 반응 대신, 기록 화면이 닫힌 뒤 정원에서 완성 장면으로 이어집니다.
  pendingHeartFruitCompletionReveal = treeCompletedWithThisRecord;
  renderAll();

  if (treeCompletedWithThisRecord) {
    return;
  }

  if (forestYearCompletedWithThisRecord) {
    playForestYearCelebration();
    return;
  }

  els.treeWrap.classList.remove("tree-pulse");
  void els.treeWrap.offsetWidth;
  els.treeWrap.classList.add("tree-pulse");
  const loopDay = Math.max(1, Number(state.growth || 0));
  const savedMood = primaryMood(moodValue);
  const discoveryToast = loopDay === 1
    ? `첫 마음 기록이 나무에 닿았어요! ${savedMood.icon} 오늘 기분에 어울리는 첫 장식이 풀숲에서 반짝이고 있어요.`
    : loopDay === 2
      ? "2일차 마음 기록 완료! 🌿 반짝이는 곳을 눌러 오늘의 조합 재료를 받아가세요."
      : loopDay === 3
        ? "3일차 마음 기록 완료! ✨ 반짝이는 곳을 눌러 오늘의 장식을 받아가세요."
        : "오늘의 마음이 내 정원에 저장됐어요. 풀숲 어딘가가 반짝이고 있어요.";
  showToast(
    (canDiscoverFoundItem()
      ? discoveryToast
      : "오늘의 마음이 내 정원에 저장됐어요.") + beanToastPart
  );
}

function getInviteTokenFromUrl() {
  const tokenFromUrl = new URL(window.location.href).searchParams.get("invite");
  const tokenFromSession = window.sessionStorage.getItem("todayforest_pending_friend_invite");
  const token = tokenFromUrl || tokenFromSession || "";
  return /^[0-9a-fA-F-]{36}$/.test(token) ? token : "";
}

function clearInviteFromUrl() {
  const url = new URL(window.location.href);
  url.searchParams.delete("invite");
  window.sessionStorage.removeItem("todayforest_pending_friend_invite");
  window.history.replaceState({}, document.title, `${url.pathname}${url.search}${url.hash}`);
}

async function previewFriendInviteFromUrl() {
  const token = getInviteTokenFromUrl();
  if (!currentUser || !token || invitePreviewHandled) return;
  invitePreviewHandled = true;

  const { data, error } = await supabase.rpc("preview_garden_friend_invite", { p_token: token });
  if (error) {
    showToast("친구 초대 링크를 확인하지 못했어요.");
    return;
  }

  const invite = normalizeRpcRow(data);
  if (!invite) {
    clearInviteFromUrl();
    showToast("이 친구 초대 링크는 이미 사용됐거나 만료되었어요.");
    return;
  }

  if (invite.inviter_id === currentUser.id) {
    clearInviteFromUrl();
    showToast("내가 만든 초대 링크예요. 친구에게 보내보세요.");
    return;
  }

  pendingFriendInvite = { token, inviterName: invite.inviter_nickname || "친구" };
  els.friendInviteFrom.textContent = `${pendingFriendInvite.inviterName}의 정원`;
  els.friendInviteModal.classList.remove("hidden");
}

function closeFriendInviteModal({ keepLink = false } = {}) {
  els.friendInviteModal.classList.add("hidden");
  if (!keepLink) clearInviteFromUrl();
  pendingFriendInvite = null;
}

async function acceptFriendInvite() {
  if (!pendingFriendInvite) return;
  const button = els.acceptFriendInviteButton;
  button.disabled = true;
  button.textContent = "친구 정원을 잇는 중이에요";

  const { data, error } = await supabase.rpc("accept_garden_friend_invite", { p_token: pendingFriendInvite.token });

  button.disabled = false;
  button.textContent = "친구 되기";
  if (error) {
    showToast(databaseErrorMessage(error));
    return;
  }

  const friend = normalizeRpcRow(data);
  trackTodayForestOperationalEvent("garden_friend_connected", {
    connection_method: "invite_accept",
  });
  clearInviteFromUrl();
  pendingFriendInvite = null;
  els.friendInviteModal.classList.add("hidden");
  await loadGardenState();
  renderAll();
  showToast(`${friend?.friend_nickname || "친구"}님과 이제 함께 자라요.`);
}

async function createFriendInvite() {
  if (isFirstDayQaMode()) {
    showToast("신규 첫날 QA에서는 친구 초대를 만들지 않아요.");
    return;
  }
  if (!currentUser) return;
  const button = els.createInviteButton;
  button.disabled = true;
  button.textContent = "초대 링크를 준비하는 중이에요";

  const { data, error } = await supabase.rpc("create_garden_friend_invite");

  button.disabled = false;
  button.textContent = "친구 초대 링크 만들기";
  if (error) {
    showToast(databaseErrorMessage(error));
    return;
  }

  const invite = normalizeRpcRow(data);
  if (!invite?.invite_token) {
    showToast("초대 링크를 만들지 못했어요. 다시 시도해 주세요.");
    return;
  }

  activeInviteLink = `${window.location.origin}${window.location.pathname}?invite=${invite.invite_token}`;
  els.inviteLink.value = activeInviteLink;
  els.inviteLinkWrap.classList.remove("hidden");
  els.inviteExpiry.classList.remove("hidden");
  els.inviteExpiry.textContent = `${formatShortDate(invite.expires_at)}까지 쓸 수 있는 1회용 초대 링크예요.`;
  showToast("친구 초대 링크를 만들었어요.");
}

async function copyFriendInviteLink() {
  const link = els.inviteLink.value || activeInviteLink;
  if (!link) {
    showToast("먼저 친구 초대 링크를 만들어 주세요.");
    return;
  }
  try {
    await navigator.clipboard.writeText(link);
    showToast("초대 링크를 복사했어요. 카카오톡에 붙여넣어 보내보세요.");
  } catch (error) {
    els.inviteLink.focus();
    els.inviteLink.select();
    showToast("링크를 선택했어요. 복사해서 카카오톡에 붙여넣어 주세요.");
  }
}

async function removeFriend(friendId, name, isDevTest = false, options = {}) {
  if (!friendId) return false;

  if (isDevTest && !options.skipConfirm) {
    const okay = window.confirm(`${name || "테스트 새싹"}을 개발용 친구 목록에서 지울까요?\n테스트로 보낸 편지도 함께 지워져요.`);
    if (!okay) return false;
  }

  const result = isDevTest
    ? await supabase.rpc("remove_my_dev_test_friend")
    : await supabase.rpc("end_garden_friendship_v1", { p_friend_id: friendId });
  if (result.error) {
    showToast(databaseErrorMessage(result.error));
    return false;
  }

  const summary = isDevTest ? {} : (normalizeRpcRow(result.data) || result.data || {});
  await loadGardenState();
  renderAll();

  if (isDevTest) {
    showToast("테스트 새싹과 테스트 편지를 정리했어요.");
    return true;
  }

  const myReturnedCount = Number(summary.my_returned_letter_count || 0);
  showToast(
    myReturnedCount > 0
      ? `${name || "친구"}님과의 친구 관계를 정리했어요. 내가 보낸 편지 ${myReturnedCount}통이 정원으로 돌아왔어요.`
      : `${name || "친구"}님과의 친구 관계를 정리했어요.`
  );
  return true;
}

function showToast(message, duration = 3200) {
  clearTimeout(toastTimer);
  if (!els.toast) return;
  els.toast.textContent = message;
  els.toast.classList.remove("hidden");
  toastTimer = window.setTimeout(() => els.toast.classList.add("hidden"), duration);
}

// 열려 있는 일반 토스트를 즉시 닫고 예약된 숨김 타이머도 함께 정리합니다.
// 보상 카드(showFoundItemRewardReveal)가 뜰 때 이전 안내 토스트가 버튼 위를 가리지 않게 합니다.
function hideToast() {
  if (toastTimer) window.clearTimeout(toastTimer);
  toastTimer = null;
  els.toast?.classList.add("hidden");
}

function escapeHTML(value) {
  return String(value || "").replace(/[&<>'"]/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;",
  }[char]));
}

function escapeAttr(value) {
  return escapeHTML(value).replace(/`/g, "&#96;");
}

function setAuthError(message = "", { retry = null } = {}) {
  // 로그인·초기 로드 실패는 사용자용 문구만 보여 주고, "다시 시도" 버튼으로 바로 재시도할 수 있게 합니다.
  if (els.authErrorText) {
    els.authErrorText.textContent = message;
  } else {
    els.authError.textContent = message;
  }
  els.authError.classList.toggle("hidden", !message);
  authRetryHandler = message && typeof retry === "function" ? retry : null;
  if (els.authRetryButton) {
    els.authRetryButton.classList.toggle("hidden", !authRetryHandler);
    els.authRetryButton.disabled = false;
    els.authRetryButton.textContent = "다시 시도";
  }
}

async function retryGardenHydration() {
  if (!currentUser || isFirstDayQaMode()) return;
  await hydrateGardenForCurrentUser();
}

async function handleAuthRetryClick() {
  const handler = authRetryHandler;
  if (!handler || authBusy) return;
  if (els.authRetryButton) {
    els.authRetryButton.disabled = true;
    els.authRetryButton.textContent = "다시 시도하는 중이에요";
  }
  try {
    await handler();
  } catch (error) {
    console.error("TodayForest auth retry failed:", error);
    setAuthError("아직 연결되지 않았어요. 잠시 후 다시 시도해 주세요.", { retry: handler });
  } finally {
    if (els.authRetryButton) {
      els.authRetryButton.disabled = false;
      els.authRetryButton.textContent = "다시 시도";
    }
  }
}

function sharedMemoryEntryRequested() {
  return new URL(window.location.href).searchParams.get("sharedMemory") === "1";
}

function clearSharedMemoryEntryFlag() {
  const url = new URL(window.location.href);
  if (!url.searchParams.has("sharedMemory")) return;
  url.searchParams.delete("sharedMemory");
  window.history.replaceState({}, document.title, `${url.pathname}${url.search}${url.hash}`);
}

function openPublicHomeFromSharedMemory() {
  if (currentUser) return;
  clearSharedMemoryStartIntent();
  sharedMemoryEntryContextActive = false;
  clearSharedMemoryEntryFlag();
  if (!els.publicHome) {
    window.location.assign("/");
    return;
  }
  publicEntryView = "home";
  renderAuthUI();
  window.scrollTo({ top: 0, behavior: "auto" });
}

// =========================================================
// 숲 맛보기 체험 (로그인·DB 없이 메모리에서만 진행)
// ?welcomePreview=1 검수 모드와 실제 카카오 로그인 흐름은 그대로 둡니다.
// =========================================================
let guestPreviewActive = false;
let guestPreviewRecorded = false;
let guestLoginPromptTimer = 0;
let guestPreviewMood = "";
let guestPreviewHandlersBound = false;

// 숲친구 편지·도감 수집 현황·회고 카드처럼 다른 모듈이 읽기만 하는 정원 상태 스냅샷입니다.
window.__todayForestGetGardenSnapshot = () => {
  const records = Array.isArray(state.records) ? state.records : [];
  const growthValue = Number(state.growth || 0);
  const stage = stageForGrowth(growthValue);
  const foundItems = Array.isArray(state.foundItems) ? state.foundItems : [];
  const moodSummary = recordMoodSummaryData(records);
  const recordDayKeys = new Set(
    records
      .map((record) => (record && record.createdAt ? seoulDateKey(record.createdAt) : ""))
      .filter(Boolean)
  );
  return {
    userId: currentUser?.id || "",
    guest: Boolean(guestPreviewActive),
    foundItemKeys: [...new Set(foundItems.map((item) => item?.itemKey).filter(Boolean))],
    recordsCount: records.length,
    growth: growthValue,
    todayRecorded: hasSavedToday(),
    todayKey: seoulDateKey(),
    // 내 숲 회고 카드(forest-album-card.js)용 요약
    treeName: state.treeName || state.profileName || "",
    profileName: state.profileName || "",
    stageLabel: stage?.label || "",
    stageShortLabel: stage?.shortLabel || stage?.label || "",
    stageNumber: stage?.stage || 1,
    recordDays: recordDayKeys.size,
    streak: moodSummary.streak,
    topMoods: moodSummary.topMoods.map((mood) => ({
      key: mood.key,
      icon: mood.icon,
      label: mood.label,
      count: mood.count,
    })),
    decorationsCount: foundItems.length,
    thirtyDayComplete: recordDayKeys.size >= 30,
  };
};

function guestPreviewRequestedFromUrl() {
  return new URL(window.location.href).searchParams.get("guestPreview") === "1";
}

function deactivateGuestPreviewSurface() {
  guestPreviewActive = false;
  guestPreviewRecorded = false;
  guestPreviewMood = "";
  guestPreviewFoundItemKey = "";
  if (gardenDecorateMode) {
    // 맛보기 정원에서 꾸미던 중이면 배치 초안만 조용히 접어 둡니다(저장할 서버 데이터 없음).
    activeFoundItemDrag = null;
    closeGardenInventoryManager({ restoreFocus: false });
    selectedFoundItemId = null;
    gardenDecorateMode = false;
    gardenDecorateDraftPositions = new Map();
    gardenDecorateDraftStorage = new Map();
    gardenDecorateBaselinePositions = new Map();
    gardenDecorateBaselineStorage = new Map();
    els.gardenDecorateControls?.classList.add("hidden");
    els.gardenDecorateEditActions?.classList.add("hidden");
    els.gardenStage?.classList.remove("is-garden-decorating");
    els.foundItemsLayer?.classList.remove("is-decorating");
    document.body.classList.remove("is-garden-decorating");
  }
  els.guestPreviewBanner?.querySelector("#guestPreviewKakao")?.classList.remove("is-prompted");
  els.guestRecordSheet?.classList.add("hidden");
  els.guestPreviewBanner?.classList.add("hidden");
  els.gardenApp?.classList.remove("guest-preview-garden", "is-guest-bloom");
  els.treeWrap?.classList.remove("is-guest-bloom");
  document.body.classList.remove("is-guest-preview");
}

function stopGuestPreview({ showAuth = true } = {}) {
  if (!guestPreviewActive) return;
  hideFoundItemRewardReveal();
  deactivateGuestPreviewSurface();
  els.sheetOverlay?.classList.add("hidden");
  if (els.guestRecordSave) els.guestRecordSave.disabled = false;
  if (els.guestRecordLine) els.guestRecordLine.value = "";
  if (els.guestRecordNote) els.guestRecordNote.textContent = "";
  $$(".guest-mood-choice").forEach((button) => {
    button.classList.remove("selected");
    button.setAttribute("aria-pressed", "false");
  });
  state = cloneDefault();
  if (showAuth && !currentUser) {
    publicEntryView = "auth";
    renderAuthUI();
    window.scrollTo({ top: 0, behavior: "auto" });
  }
}

function openGuestRecordSheet() {
  if (!guestPreviewActive || !els.guestRecordSheet) return;
  hideToast();
  els.sheetOverlay?.classList.remove("hidden");
  els.guestRecordSheet.classList.remove("hidden");
  if (els.guestRecordSave) els.guestRecordSave.disabled = guestPreviewRecorded;
  if (els.guestRecordNote) {
    els.guestRecordNote.textContent = guestPreviewRecorded
      ? "이미 맛보기 기록을 남겼어요. 기록을 저장하려면 카카오로 시작해 주세요."
      : "";
  }
  if (!guestPreviewRecorded) window.setTimeout(() => els.guestRecordLine?.focus(), 80);
}

function closeGuestRecordSheet() {
  els.guestRecordSheet?.classList.add("hidden");
  els.sheetOverlay?.classList.add("hidden");
}

function startGuestPreview({ openSheet = true } = {}) {
  if (currentUser || !els.gardenApp) return;
  guestPreviewActive = true;
  guestPreviewRecorded = false;
  guestPreviewMood = "";
  guestPreviewFoundItemKey = "";
  hideFoundItemRewardReveal();
  publicEntryView = "auth";
  state = cloneDefault();
  state.profileName = "숲지기";
  state.treeName = "맛보기 나무";
  state.growth = 0;
  state.records = [];
  selectedMoods = [];
  els.publicHome?.classList.add("hidden");
  els.sharedMemoryEntry?.classList.add("hidden");
  els.welcomePreview?.classList.add("hidden");
  els.authScreen?.classList.add("hidden");
  els.gardenApp.classList.remove("hidden", "is-guest-bloom");
  els.gardenApp.classList.add("guest-preview-garden");
  els.treeWrap?.classList.remove("is-guest-bloom");
  els.guestPreviewBanner?.classList.remove("hidden");
  if (els.guestRecordSheet) els.guestRecordSheet.classList.add("hidden");
  if (els.guestRecordSave) els.guestRecordSave.disabled = false;
  if (els.guestRecordLine) els.guestRecordLine.value = "";
  if (els.guestRecordNote) els.guestRecordNote.textContent = "";
  $$(".guest-mood-choice").forEach((button) => {
    button.classList.remove("selected");
    button.setAttribute("aria-pressed", "false");
  });
  document.body.classList.add("is-guest-preview");
  document.body.classList.remove("is-auth-entry", "is-public-home", "is-shared-memory-entry");
  if (els.accountName) els.accountName.textContent = "맛보기 나무의 정원";
  els.accountButton?.setAttribute("aria-label", "맛보기 나무의 정원");
  renderAll();
  window.requestAnimationFrame(() => syncGardenWorldScale());
  if (openSheet) {
    window.setTimeout(() => {
      if (guestPreviewActive && !guestPreviewRecorded) openGuestRecordSheet();
    }, 650);
  }
}

function saveGuestRecord() {
  if (!guestPreviewActive || guestPreviewRecorded) return;
  const line = String(els.guestRecordLine?.value || "").trim();
  if (!guestPreviewMood) {
    if (els.guestRecordNote) els.guestRecordNote.textContent = "오늘의 마음을 하나 골라주세요.";
    return;
  }
  if (!line) {
    if (els.guestRecordNote) els.guestRecordNote.textContent = "오늘을 한 줄로 남겨주세요.";
    els.guestRecordLine?.focus();
    return;
  }
  guestPreviewRecorded = true;
  const mood = moodMap[guestPreviewMood] ? guestPreviewMood : "good";
  guestPreviewFoundItemKey = preferredDecorationKeyForMood(mood);
  state = {
    ...cloneDefault(),
    profileName: "숲지기",
    treeName: "맛보기 나무",
    // 한 줄 체험에서도 나무가 꽃과 마음 열매로 피어나는 순간을 보여주기 위해,
    // 맛보기 화면에서만 완성 단계(30일)로 표시합니다. 실제 저장은 하지 않습니다.
    growth: 30,
    records: [{
      id: "guest-preview-record",
      mood,
      oneLine: line,
      detail: "",
      isPublic: false,
      createdAt: new Date().toISOString(),
    }],
    // 맛보기에서도 "기록 → 반짝이 → 눌러서 장식 → 정원 꾸미기" 흐름을 그대로 보여 주려고
    // 장식은 바로 주지 않고 풀숲의 반짝이(#foundItemSparkle)를 누르게 합니다.
    // 여기서 받는 장식은 메모리 속에만 있고 어떤 DB 요청도 보내지 않습니다.
    foundItems: [],
  };
  closeGuestRecordSheet();
  els.gardenApp?.classList.add("is-guest-bloom");
  els.treeWrap?.classList.add("is-guest-bloom");
  renderAll();
  window.requestAnimationFrame(() => syncGardenWorldScale());
  window.setTimeout(() => {
    if (!guestPreviewActive) return;
    // 700ms 안에 반짝이를 먼저 눌러 보상 카드가 열렸다면 카드 위에 토스트가 겹치지 않게 건너뜁니다.
    if (els.foundItemRewardReveal?.classList.contains("is-visible")) return;
    showToast("맛보기 기록이 나무에 닿았어요! 풀숲의 반짝이는 빛을 눌러 보세요.", 2800);
  }, 700);
}

function guestFoundItemFromMood() {
  const itemKey = foundItemCatalog[guestPreviewFoundItemKey]
    ? guestPreviewFoundItemKey
    : preferredDecorationKeyForMood(guestPreviewMood || "good");
  guestPreviewFoundItemKey = itemKey;
  return {
    id: "guest-preview-found-item",
    recordId: "guest-preview-record",
    itemKey,
    placementSlot: BASIC_DECORATION_PLACEMENT_SLOTS[itemKey] || "front_bed_left",
    storageState: FOUND_ITEM_STORAGE.PLACED,
    foundAt: new Date().toISOString(),
  };
}

// 맛보기 중 계정이 필요한 버튼을 누르면 조용히 무시하지 않고 짧은 안내와 함께
// 상단 "카카오로 시작하기" 버튼을 살짝 비춰 줍니다.
const GUEST_LOGIN_REQUIRED_HINTS = Object.freeze([
  ["#openLetters", "카카오로 로그인하면 편지를 볼 수 있어요."],
  ["#openFriends", "카카오로 로그인하면 친구를 볼 수 있어요."],
  ["#openRecords", "카카오로 로그인하면 마음 기록을 볼 수 있어요."],
  ["#openSpecialFriendShortcut", "카카오로 로그인하면 특별친구를 만날 수 있어요."],
  ["#openHeartFruits", "카카오로 로그인하면 마음 열매를 볼 수 있어요."],
  ["#heartFruitBasket", "카카오로 로그인하면 마음 열매를 볼 수 있어요."],
  ["#openOneOfTenShortcut", "카카오로 로그인하면 원오브텐 대전을 할 수 있어요."],
  ["#accountButton", "카카오로 로그인하면 계정 메뉴를 열 수 있어요."],
  ["#b1MenuButton", "카카오로 로그인하면 메뉴를 열 수 있어요."],
  ["#openMoreMenu", "카카오로 로그인하면 더보기 메뉴를 열 수 있어요."],
]);

function promptGuestLogin(target) {
  const matched = GUEST_LOGIN_REQUIRED_HINTS.find(([selector]) => target?.closest?.(selector));
  showToast(matched ? matched[1] : "카카오로 로그인하면 이 기능을 쓸 수 있어요.", 3200);
  const kakao = els.guestPreviewBanner?.querySelector("#guestPreviewKakao");
  if (!kakao) return;
  if (guestLoginPromptTimer) window.clearTimeout(guestLoginPromptTimer);
  kakao.classList.remove("is-prompted");
  void kakao.offsetWidth;
  kakao.classList.add("is-prompted");
  guestLoginPromptTimer = window.setTimeout(() => {
    guestLoginPromptTimer = 0;
    kakao.classList.remove("is-prompted");
  }, 1800);
}

function bindGuestPreviewControls() {
  if (guestPreviewHandlersBound) return;
  guestPreviewHandlersBound = true;
  els.guestPreviewButton?.addEventListener("click", () => startGuestPreview());
  els.guestPreviewKakao?.addEventListener("click", () => {
    stopGuestPreview({ showAuth: false });
    void beginKakaoLogin();
  });
  els.guestPreviewExit?.addEventListener("click", () => stopGuestPreview());
  els.guestRecordClose?.addEventListener("click", closeGuestRecordSheet);
  els.guestRecordSave?.addEventListener("click", saveGuestRecord);
  els.guestRecordLine?.addEventListener("input", () => {
    if (els.guestRecordNote) els.guestRecordNote.textContent = "";
  });
  $$(".guest-mood-choice").forEach((button) => {
    button.addEventListener("click", () => {
      guestPreviewMood = button.dataset.guestMood || "";
      $$(".guest-mood-choice").forEach((choice) => {
        const selected = choice === button;
        choice.classList.toggle("selected", selected);
        choice.setAttribute("aria-pressed", String(selected));
      });
      if (els.guestRecordNote) els.guestRecordNote.textContent = "";
    });
  });
  els.sheetOverlay?.addEventListener("click", () => {
    if (guestPreviewActive && els.guestRecordSheet && !els.guestRecordSheet.classList.contains("hidden")) {
      closeGuestRecordSheet();
    }
  });
  // 맛보기 중에는 서버 저장·계정이 필요한 버튼만 캡처 단계에서 막습니다.
  // - DB 쓰기 없이 체험할 수 있는 것: 정원 꾸미기(배치·보관함), 반짝이 → 장식 받기,
  //   모두의 숲 2D/3D 구경, 감상 모드·소리·미션 칩·나무 쓰다듬기 등은 그대로 동작합니다.
  // - 계정이 필요한 것: 조용히 무시하지 않고 짧은 토스트와 로그인 유도로 바꿉니다.
  const guestAllowedClick = [
    "#guestPreviewBanner", "#guestRecordSheet", "#foundItemRewardReveal", "#foundItemSparkle",
    "#gardenGoalChip", "#animalLetterCarrier", "#forestSoundToggle", "#forestDailyChip",
    "#treeCallHitbox", "#treeImage", "#forestPetHitbox", "#b1ApprToggle",
    "#openGardenDecorate", "#gardenDecorateControls", "#gardenInventoryManager", "#foundItemsLayer",
    "#openForestWorld",
    // 수종 전환(2026-12-28 · living-tree 2차): 메뉴 → 🌳 내 나무 바꾸기는 기기 안 localStorage 체험만 허용(DB 쓰기 0)
    "#b1MenuButton", "#livingTreeMenuButton", "#livingTreeSheet", "#livingTreeBackdrop",
  ].join(", ");
  els.gardenApp?.addEventListener("click", (event) => {
    // ?shopPreview=1 · ?mannequinPreview=1 미리보기는 로그인·DB 쓰기가 없는 체험 화면이므로 클릭을 막지 않습니다.
    if (!guestPreviewActive || beanShopPreviewMode || mannequinPreviewMode) return;
    if (event.target?.closest?.(guestAllowedClick)) return;
    if (event.target?.closest?.("#openRecord")) {
      event.preventDefault();
      event.stopImmediatePropagation();
      openGuestRecordSheet();
      return;
    }
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.target?.closest?.("#guestPreviewKakao, #guestPreviewExit")) return;
    promptGuestLogin(event.target);
  }, true);
  els.gardenApp?.addEventListener("submit", (event) => {
    if (!guestPreviewActive) return;
    if (event.target?.closest?.("#guestRecordSheet")) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);
  // 메뉴 바텀시트(#b1MenuSheet)는 #gardenApp 밖이라 따로 막습니다.
  // 맛보기에서는 「내 나무 바꾸기」와 닫기만 허용하고 나머지는 로그인 안내로 바꿉니다.
  const b1Sheet = document.getElementById("b1MenuSheet");
  b1Sheet?.addEventListener("click", (event) => {
    if (!guestPreviewActive) return;
    if (event.target?.closest?.("#livingTreeMenuButton, #b1MenuClose")) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    promptGuestLogin(event.target);
  }, true);
}

function renderAuthUI() {
  const isSignedIn = Boolean(currentUser);
  const onboardingVisible = welcomeFlowMode === "onboarding";
  const welcomeSurfaceVisible = onboardingVisible || welcomeFlowMode === "transitioning";
  const hasPublicHome = Boolean(els.publicHome);
  // 로그인은 되어 있지만 첫 데이터를 불러오지 못한 경우에는 다시 시도할 수 있는 로그인 화면을 보여 줍니다.
  const signedInLoadFailed = isSignedIn && authLoadFailed;
  const showSharedMemoryEntry = !isSignedIn && publicEntryView === "shared-memory";
  const showPublicHome = !isSignedIn && publicEntryView === "home" && hasPublicHome;
  const showAuthScreen = !guestPreviewActive && (signedInLoadFailed || (!isSignedIn && (publicEntryView === "auth" || (publicEntryView === "home" && !hasPublicHome))));

  els.sharedMemoryEntry?.classList.toggle("hidden", !showSharedMemoryEntry);
  els.publicHome?.classList.toggle("hidden", !showPublicHome);
  els.authScreen.classList.toggle("hidden", !showAuthScreen);
  if (els.signInKakao) els.signInKakao.classList.toggle("hidden", signedInLoadFailed);
  els.authScreen?.querySelector(".auth-note")?.classList.toggle("hidden", signedInLoadFailed);
  document.body.classList.toggle("is-shared-memory-entry", showSharedMemoryEntry);
  document.body.classList.toggle("is-public-home", showPublicHome);
  document.body.classList.toggle("is-auth-entry", showAuthScreen);
  document.body.classList.toggle("is-guest-preview", guestPreviewActive);

  // 신규 사용자는 손님맞이 장면을 마칠 때까지 실제 정원 UI를 뒤에만 준비합니다.
  els.gardenApp.classList.toggle("hidden", (!isSignedIn && !guestPreviewActive) || onboardingVisible || signedInLoadFailed);
  if (!welcomeSurfaceVisible && !isWelcomePreviewMode()) {
    els.welcomePreview?.classList.add("hidden");
  }

  if (isSignedIn) {
    const accountName = state.profileName || displayName(currentUser);
    const gardenName = state.treeName || accountName;
    els.accountName.textContent = `${gardenName}의 정원`;
    els.accountButton.setAttribute("aria-label", `${gardenName}의 정원`);
  }
}

function openPublicLogin() {
  if (currentUser) return;
  const startedFromSharedMemory = publicEntryView === "shared-memory" || sharedMemoryEntryRequested();
  if (startedFromSharedMemory) {
    // 공유 링크는 관계나 나무를 만들지 않고, 사용자가 누른 “내 숲 시작하기” 의도만
    // OAuth 왕복 동안 최대 2시간 보관합니다.
    rememberSharedMemoryStartIntent();
  } else {
    clearSharedMemoryStartIntent();
  }
  publicEntryView = "auth";
  renderAuthUI();
  window.scrollTo({ top: 0, behavior: "auto" });
  window.setTimeout(() => els.signInKakao?.focus(), 80);
}

function returnToPublicHome() {
  if (currentUser) return;
  if (!els.publicHome && !sharedMemoryEntryRequested()) {
    window.location.assign("/");
    return;
  }
  publicEntryView = sharedMemoryEntryRequested() ? "shared-memory" : "home";
  setAuthError("");
  renderAuthUI();
  window.scrollTo({ top: 0, behavior: "auto" });
}

function tutorialPreviewPhase() {
  const preview = new URL(window.location.href).searchParams.get("tutorialPreview") || "";
  return ["intro", "record", "discovery"].includes(preview) ? preview : "";
}

function isTutorialSandboxPreview() {
  // intro 주소는 첫 인사 → 기록 → 발견까지 전부 검수하는 안전한 샌드박스입니다.
  return tutorialPreviewPhase() === "intro";
}

function firstWalkGuideIsAvailable() {
  const preview = tutorialPreviewPhase();
  if (isFirstDayQaMode()) return firstDayQaMode === "before" && !hasSavedToday();
  if (isTutorialSandboxPreview()) return !tutorialSandbox.recorded && !tutorialSandbox.found;
  if (preview === "record") return true;
  return Boolean(currentUser)
    && !isTreeNameSetupRequired()
    && Array.isArray(state.records)
    && state.records.length === 0;
}

function firstDiscoveryGuideIsAvailable() {
  const preview = tutorialPreviewPhase();
  if (isFirstDayQaMode()) return firstDayQaMode === "after" && canDiscoverFoundItem();
  if (isTutorialSandboxPreview()) return tutorialSandbox.recorded && !tutorialSandbox.found;
  if (preview === "discovery") return true;
  return Boolean(currentUser)
    && !isTreeNameSetupRequired()
    && Array.isArray(state.records)
    && state.records.length === 1
    && canDiscoverFoundItem();
}

function recordSheetIsOpen() {
  return Boolean(els.recordSheet && !els.recordSheet.classList.contains("hidden"));
}

function anotherSheetIsOpen() {
  const sheets = [
    els.recordsSheet,
    els.heartFruitSheet,
    els.friendsSheet,
    els.lettersSheet,
    els.feedbackSheet,
    els.supportSheet,
    els.accountMenuSheet,
    els.letterComposerSheet,
    els.treeNameSheet,
  ];
  return sheets.some((sheet) => sheet && !sheet.classList.contains("hidden"));
}

function clearGardenTutorialTimer() {
  if (gardenTutorialTimer) window.clearTimeout(gardenTutorialTimer);
  if (firstWalkGuideLayoutTimer) window.clearTimeout(firstWalkGuideLayoutTimer);
  if (firstWalkGuideTravelTimer) window.clearTimeout(firstWalkGuideTravelTimer);
  gardenTutorialTimer = null;
  firstWalkGuideLayoutTimer = null;
  firstWalkGuideTravelTimer = null;
  els.firstWalkTutorial?.classList.remove("is-guide-traveling");
}

const firstWalkScenes = Object.freeze({
  intro: {
    label: "첫날의 작은 산책",
    count: "1 / 3",
    title: "안녕, 이곳은 너의 작은 정원이야.",
    body: "오늘의 마음이 머무는 만큼, 나무도 천천히 자라요.",
    hint: "화면을 살짝 눌러 숲빛을 따라가요",
  },
  record: {
    label: "첫날의 작은 산책",
    count: "2 / 3",
    title: "숲빛이 오늘의 마음으로 내려갔어.",
    body: "지금 마음 하나만, 나무에 남겨볼래?",
    hint: "아래의 ‘마음 남기기’를 눌러주세요",
  },
  discovery: {
    label: "첫날의 작은 산책",
    count: "3 / 3",
    title: "오늘의 마음이 나무에 닿았어.",
    body: "풀숲에 작은 빛이 보여. 눌러서 오늘의 작은 것을 찾아봐.",
    hint: "반짝이는 별빛을 눌러주세요",
  },
  complete: {
    label: "첫날의 작은 산책",
    count: "마침",
    title: "오늘의 작은 산책을 마쳤어요.",
    body: "오늘 찾은 작은 것이 네 정원에 자리를 잡았어. 내일도 천천히 들러줘.",
    hint: "",
  },
});

function firstWalkCompletionItem() {
  if (!firstWalkCompletionFoundItemId || !els.foundItemsLayer) return null;
  return Array.from(els.foundItemsLayer.querySelectorAll(".found-item"))
    .find((item) => item.dataset.foundItemId === firstWalkCompletionFoundItemId) || null;
}

function firstWalkTargetForPhase(phase) {
  if (phase === "record") return $("#openRecord");
  if (phase === "discovery") return els.foundItemSparkle;
  if (phase === "complete") return firstWalkCompletionItem() || els.treeWrap;
  return els.treeWrap;
}

function setFirstWalkCardPosition(target, phase) {
  if (!els.firstWalkTutorial) return;
  if (phase !== "record" || !target?.getBoundingClientRect) {
    els.firstWalkTutorial.style.removeProperty("--first-walk-card-bottom");
    return;
  }
  const rect = target.getBoundingClientRect();
  // 카드와 버튼 사이에 숨 쉴 틈을 남겨, 시선이 카드 → 숲빛 → 버튼으로 이어지게 합니다.
  const desiredBottom = Math.max(22, window.innerHeight - rect.top + 34);
  const maxBottom = Math.max(22, window.innerHeight - 170);
  els.firstWalkTutorial.style.setProperty(
    "--first-walk-card-bottom",
    `${Math.round(Math.min(desiredBottom, maxBottom))}px`
  );
}

function showFirstWalkGuideTrail(from, to) {
  const tutorial = els.firstWalkTutorial;
  if (!tutorial || !from || !to) return;

  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const arc = Math.min(26, Math.max(10, Math.abs(dx) * 0.08 + 12));
  const points = [0.20, 0.42, 0.64, 0.82];

  points.forEach((ratio, index) => {
    const bend = Math.sin(ratio * Math.PI) * arc;
    tutorial.style.setProperty(`--first-walk-trail-x-${index + 1}`, `${Math.round(from.x + (dx * ratio) + bend)}px`);
    tutorial.style.setProperty(`--first-walk-trail-y-${index + 1}`, `${Math.round(from.y + (dy * ratio))}px`);
  });

  tutorial.classList.remove("is-guide-traveling");
  void tutorial.offsetWidth;
  tutorial.classList.add("is-guide-traveling");
  if (firstWalkGuideTravelTimer) window.clearTimeout(firstWalkGuideTravelTimer);
  firstWalkGuideTravelTimer = window.setTimeout(() => {
    firstWalkGuideTravelTimer = null;
    tutorial.classList.remove("is-guide-traveling");
  }, 1500);
}

function positionFirstWalkGuide(phase, { animate = true } = {}) {
  const guide = els.firstWalkGuideLight;
  const tutorial = els.firstWalkTutorial;
  const target = firstWalkTargetForPhase(phase);
  if (!guide || !tutorial || !target?.getBoundingClientRect) return;

  const rect = target.getBoundingClientRect();
  let x = rect.left + (rect.width / 2);
  let y = rect.top + (rect.height / 2);

  if (phase === "intro" || phase === "complete") {
    y = rect.top + (rect.height * 0.38);
  } else if (phase === "record") {
    // 숲빛이 버튼 위에 '도착'한 것처럼, 버튼 가운데보다 조금 위에 멈춥니다.
    y = rect.top - 22;
  }

  const previousPosition = firstWalkGuidePosition;
  if (!animate) guide.classList.add("is-instant");
  tutorial.style.setProperty("--first-walk-guide-x", `${Math.round(x)}px`);
  tutorial.style.setProperty("--first-walk-guide-y", `${Math.round(y)}px`);
  setFirstWalkCardPosition(target, phase);

  if (phase === "record" && animate && previousPosition) {
    showFirstWalkGuideTrail(previousPosition, { x, y });
  } else if (phase !== "record") {
    tutorial.classList.remove("is-guide-traveling");
  }

  firstWalkGuidePosition = { x, y };
  void guide.offsetWidth;
  if (!animate) {
    window.requestAnimationFrame(() => guide.classList.remove("is-instant"));
  }
}

function updateFirstWalkSceneCopy(phase) {
  const scene = firstWalkScenes[phase] || firstWalkScenes.intro;
  if (els.firstWalkTutorialLabel) els.firstWalkTutorialLabel.textContent = scene.label;
  if (els.firstWalkTutorialCount) els.firstWalkTutorialCount.textContent = scene.count;
  if (els.firstWalkTutorialTitle) els.firstWalkTutorialTitle.textContent = scene.title;
  if (els.firstWalkTutorialBody) els.firstWalkTutorialBody.textContent = scene.body;
  if (els.firstWalkTutorialHint) {
    els.firstWalkTutorialHint.textContent = scene.hint;
    els.firstWalkTutorialHint.hidden = !scene.hint;
  }
}

function setFirstWalkTargetFocus(phase) {
  $("#openRecord")?.classList.toggle("is-tutorial-focus", phase === "record");
  els.foundItemSparkle?.classList.toggle("is-tutorial-focus", phase === "discovery");
  firstWalkCompletionItem()?.classList.toggle("is-tutorial-complete-focus", phase === "complete");
}

function hideGardenTutorial({ keepPhase = false } = {}) {
  clearGardenTutorialTimer();
  // 완료 직전의 발견물 강조는 ID를 비우기 전에 먼저 걷어냅니다.
  setFirstWalkTargetFocus("");
  if (!keepPhase) gardenTutorialPhase = "";
  if (!keepPhase) firstWalkGuidePosition = null;
  if (!keepPhase) firstWalkCompletionFoundItemId = "";
  els.firstWalkTutorial?.classList.add("hidden");
  els.firstWalkTutorial?.removeAttribute("data-phase");
  els.gardenApp?.classList.remove("is-first-walk-guide");
  els.recordTutorialNote?.classList.add("hidden");
}

function showFirstWalkTutorialScene(phase, { animateGuide = true } = {}) {
  if (!els.firstWalkTutorial) return;
  gardenTutorialPhase = phase;
  updateFirstWalkSceneCopy(phase);
  els.firstWalkTutorial.dataset.phase = phase;
  els.firstWalkTutorial.classList.remove("hidden");
  els.gardenApp?.classList.toggle("is-first-walk-guide", phase !== "complete");
  if (els.firstWalkCompleteAction) {
    els.firstWalkCompleteAction.hidden = phase !== "complete";
    if (phase !== "complete") els.firstWalkCompleteAction.dataset.foundItemId = "";
  }
  setFirstWalkTargetFocus(phase);
  positionFirstWalkGuide(phase, { animate: animateGuide });
}

function beginFirstWalkRecordScene() {
  if (gardenTutorialPhase !== "intro") return;
  gardenTutorialPhase = "record";
  updateFirstWalkSceneCopy("record");
  els.firstWalkTutorial.dataset.phase = "record";
  els.gardenApp?.classList.add("is-first-walk-guide");
  setFirstWalkTargetFocus("record");

  const recordButton = $("#openRecord");
  const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  recordButton?.scrollIntoView?.({ block: "end", behavior: reducedMotion ? "auto" : "smooth" });

  clearGardenTutorialTimer();
  firstWalkGuideLayoutTimer = window.setTimeout(() => {
    firstWalkGuideLayoutTimer = null;
    positionFirstWalkGuide("record", { animate: true });
  }, reducedMotion ? 0 : 360);
}

function showFirstWalkCompletion({ foundItemId = "", itemKey = "" } = {}) {
  clearGardenTutorialTimer();
  firstWalkCompletionFoundItemId = String(foundItemId || "");
  showFirstWalkTutorialScene("complete", { animateGuide: false });
  const resolvedKey = itemKey
    || (state.foundItems || []).find((item) => String(item.id) === firstWalkCompletionFoundItemId)?.itemKey
    || "";
  const catalogItem = foundItemCatalog[resolvedKey] || null;
  if (catalogItem) {
    const moodKey = !isTutorialSandboxPreview() ? (todayGardenRecord()?.mood || state.records?.[0]?.mood || "") : "";
    const mood = primaryMood(moodKey);
    const moodMatched = Boolean(moodKey) && moodDecorationPreferences(mood.key).includes(resolvedKey);
    if (els.firstWalkTutorialLabel) els.firstWalkTutorialLabel.textContent = "첫 마음 기록 기념 🌼";
    if (els.firstWalkTutorialTitle) els.firstWalkTutorialTitle.textContent = `「${catalogItem.name}」이 정원에 피어났어요`;
    if (els.firstWalkTutorialBody) {
      els.firstWalkTutorialBody.textContent = moodMatched
        ? `${mood.icon} 오늘의 '${mood.label}' 마음에 어울리는 작은 것이 정원에 자리를 잡았어. 내일도 천천히 들러줘.`
        : "오늘 찾은 작은 것이 정원에 자리를 잡았어. 내일도 천천히 들러줘.";
    }
    if (els.firstWalkCompleteAction) els.firstWalkCompleteAction.dataset.foundItemId = firstWalkCompletionFoundItemId;
  }
  // 마지막 문장이 지나갈 만큼만 머물고, 사용자의 정원으로 조용히 돌아갑니다.
  gardenTutorialTimer = window.setTimeout(() => hideGardenTutorial(), catalogItem ? 6200 : 3400);
}

function handleFirstWalkCompleteActionClick() {
  const itemId = els.firstWalkCompleteAction?.dataset.foundItemId || firstWalkCompletionFoundItemId;
  hideGardenTutorial({ keepPhase: false });
  const owned = (state.foundItems || []).find((item) => String(item.id) === String(itemId));
  if (!owned) return;
  if (!gardenDecorateMode) startGardenDecorateMode();
  if (!gardenDecorateMode) return;
  selectedFoundItemId = owned.id;
  renderFoundItems();
  els.gardenStage?.scrollIntoView({ block: "center", behavior: "smooth" });
  showGardenDecorateNotice(`${withKoreanObjectParticle(foundItemCatalog[owned.itemKey]?.name || "장식")} 선택했어요. 끌어서 옮겨보거나 눌러 보관할 수 있어요.`, 3600);
}

function renderFirstWalkTutorial() {
  if (gardenTutorialPhase === "complete" && gardenTutorialTimer) return;

  const shouldGuideFirstWalk = firstWalkGuideIsAvailable();
  const shouldGuideDiscovery = firstDiscoveryGuideIsAvailable();
  const preview = tutorialPreviewPhase();

  if (!shouldGuideFirstWalk && !shouldGuideDiscovery) {
    hideGardenTutorial();
    return;
  }

  if (anotherSheetIsOpen()) {
    hideGardenTutorial({ keepPhase: true });
    return;
  }

  if (shouldGuideFirstWalk && recordSheetIsOpen()) {
    clearGardenTutorialTimer();
    gardenTutorialPhase = "record-form";
    hideGardenTutorial({ keepPhase: true });
    els.recordTutorialNote?.classList.remove("hidden");
    els.recordTutorialPreview?.classList.toggle("hidden", !isTutorialSandboxPreview());
    return;
  }

  els.recordTutorialNote?.classList.add("hidden");
  els.recordTutorialPreview?.classList.add("hidden");

  if (shouldGuideDiscovery) {
    showFirstWalkTutorialScene("discovery", { animateGuide: gardenTutorialPhase !== "discovery" });
    return;
  }

  const shouldResumeRecord = preview === "record" || gardenTutorialPhase === "record" || gardenTutorialPhase === "record-form";
  showFirstWalkTutorialScene(shouldResumeRecord ? "record" : "intro", { animateGuide: false });
}

function renderAll() {
  window.__todayForestSentLetters = state.sentLetters || [];
  window.__todayForestOpenLettersSheet = () => openSheet(els.lettersSheet);
  renderMoodSelection();
  renderGarden();
  renderRecords();
  renderRecordMoodSummary();
  renderLetters();
  renderFriends();
  renderFirstWalkTutorial();
  renderFirstDayQaToolbar();
}

async function beginKakaoLogin() {
  if (authBusy) return;
  publicEntryView = "auth";
  renderAuthUI();
  authBusy = true;
  setAuthError("");
  els.signInKakao.disabled = true;
  els.signInKakao.classList.add("is-loading");
  els.signInKakao.lastChild.textContent = "카카오 로그인으로 이동 중이에요";

  const inviteToken = getInviteTokenFromUrl();
  if (inviteToken) {
    window.sessionStorage.setItem("todayforest_pending_friend_invite", inviteToken);
  }
  const redirectTo = `${window.location.origin}/`;
  const { error } = await supabase.auth.signInWithOAuth({ provider: "kakao", options: { redirectTo } });

  if (error) {
    console.error("TodayForest Kakao login start failed:", error);
    authBusy = false;
    els.signInKakao.disabled = false;
    els.signInKakao.classList.remove("is-loading");
    els.signInKakao.lastChild.textContent = "카카오로 내 정원 시작하기";
    setAuthError("카카오 로그인을 시작하지 못했어요. 잠시 후 다시 시도해 주세요.", { retry: beginKakaoLogin });
  }
}

// EMAIL AUTH v1 -------------------------------------------------------------
// 카카오 로그인을 방해하지 않는 접이식 보조 옵션입니다. 이메일+비밀번호로 로그인하거나 가입합니다.
let emailAuthBusy = false;
let emailAuthBound = false;

function setEmailAuthMessage(message, tone = "") {
  const box = document.querySelector("#emailAuthMessage");
  if (!box) return;
  box.classList.remove("is-error", "is-success");
  if (!message) {
    box.textContent = "";
    box.classList.add("hidden");
    return;
  }
  box.textContent = message;
  box.classList.remove("hidden");
  if (tone === "error") box.classList.add("is-error");
  if (tone === "success") box.classList.add("is-success");
}

function setEmailAuthBusy(busy) {
  emailAuthBusy = Boolean(busy);
  ["#emailAuthEmail", "#emailAuthPassword", "#emailSignInButton", "#emailSignUpButton"].forEach((selector) => {
    const field = document.querySelector(selector);
    if (field) field.disabled = emailAuthBusy;
  });
}

function emailAuthErrorMessage(error) {
  const code = String(error?.code || error?.error_code || "").toLowerCase();
  const message = String(error?.message || "").toLowerCase();
  if (code === "invalid_credentials" || message.includes("invalid login credentials")) {
    return "이메일 또는 비밀번호가 맞지 않아요. 다시 확인해 주세요.";
  }
  if (code === "email_not_confirmed" || message.includes("email not confirmed")) {
    return "아직 이메일 확인이 끝나지 않았어요. 메일함의 확인 링크를 눌러 주세요.";
  }
  if (code === "user_already_exists" || code === "email_exists" || message.includes("already registered")) {
    return "이미 가입된 이메일이에요. 「이메일로 로그인」으로 들어와 주세요.";
  }
  if (code === "weak_password" || message.includes("password")) {
    return "비밀번호는 6자 이상으로 정해 주세요.";
  }
  if (code === "over_email_send_rate_limit" || code === "over_request_rate_limit" || message.includes("rate limit")) {
    return "잠깐 쉬었다가 다시 시도해 주세요. 너무 빠르게 여러 번 요청했어요.";
  }
  return "이메일 로그인을 마치지 못했어요. 잠시 후 다시 시도해 주세요.";
}

function validateEmailAuthInput() {
  const email = String(document.querySelector("#emailAuthEmail")?.value || "").trim();
  const password = String(document.querySelector("#emailAuthPassword")?.value || "");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    setEmailAuthMessage("이메일 주소를 정확히 적어 주세요.", "error");
    document.querySelector("#emailAuthEmail")?.focus();
    return null;
  }
  if (password.length < 6) {
    setEmailAuthMessage("비밀번호는 6자 이상이어야 해요.", "error");
    document.querySelector("#emailAuthPassword")?.focus();
    return null;
  }
  return { email, password };
}

async function submitEmailAuth(mode) {
  if (emailAuthBusy) return;
  setAuthError("");
  const input = validateEmailAuthInput();
  if (!input) return;
  setEmailAuthBusy(true);
  setEmailAuthMessage(mode === "signup" ? "가입 정보를 보내고 있어요..." : "이메일 로그인 중이에요...", "");
  try {
    if (mode === "signup") {
      const { data, error } = await supabase.auth.signUp({
        email: input.email,
        password: input.password,
        options: { emailRedirectTo: `${window.location.origin}/` },
      });
      if (error) {
        setEmailAuthMessage(emailAuthErrorMessage(error), "error");
        return;
      }
      if (data?.session) {
        setEmailAuthMessage("가입하고 바로 숲으로 들어왔어요 🌿", "success");
        await syncSession();
        return;
      }
      setEmailAuthMessage("가입 확인 메일을 보냈어요. 메일함의 링크를 누른 뒤 로그인해 주세요.", "success");
      return;
    }
    const { error } = await supabase.auth.signInWithPassword({ email: input.email, password: input.password });
    if (error) {
      setEmailAuthMessage(emailAuthErrorMessage(error), "error");
      return;
    }
    setEmailAuthMessage("로그인했어요. 내 정원으로 들어갈게요 🌿", "success");
    await syncSession();
  } catch (error) {
    console.error("TodayForest email auth failed:", error);
    setEmailAuthMessage("연결이 잠시 원활하지 않아요. 잠시 후 다시 시도해 주세요.", "error");
  } finally {
    setEmailAuthBusy(false);
  }
}

function bindEmailAuth() {
  if (emailAuthBound) return;
  emailAuthBound = true;
  const toggle = document.querySelector("#emailAuthToggle");
  const panel = document.querySelector("#emailAuthPanel");
  const signUpButton = document.querySelector("#emailSignUpButton");
  if (!toggle || !panel) return;
  toggle.addEventListener("click", () => {
    const willOpen = panel.classList.contains("hidden");
    panel.classList.toggle("hidden", !willOpen);
    toggle.setAttribute("aria-expanded", String(willOpen));
    setEmailAuthMessage("");
    if (willOpen) window.setTimeout(() => document.querySelector("#emailAuthEmail")?.focus(), 60);
  });
  panel.addEventListener("submit", (event) => {
    event.preventDefault();
    void submitEmailAuth("signin");
  });
  signUpButton?.addEventListener("click", () => {
    void submitEmailAuth("signup");
  });
}

async function handleOAuthCallback() {
  const currentUrl = new URL(window.location.href);
  const code = currentUrl.searchParams.get("code");
  if (!code) return;
  publicEntryView = "auth";

  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    console.error("TodayForest Kakao login callback failed:", error);
    setAuthError("카카오 로그인 정보를 이어오지 못했어요. 다시 한 번 시도해 주세요.", { retry: beginKakaoLogin });
    return;
  }

  currentUrl.searchParams.delete("code");
  window.history.replaceState({}, document.title, `${currentUrl.pathname}${currentUrl.search}${currentUrl.hash}`);
}

async function syncSession() {
  const { data: { session } } = await supabase.auth.getSession();
  const nextUser = session?.user || null;
  const changedUser = nextUser?.id !== currentUser?.id;
  currentUser = nextUser;

  if (currentUser && guestPreviewActive) {
    deactivateGuestPreviewSurface();
  }

  if (currentUser && changedUser) {
    clearAnimalVisitArrivalTimer();
    activeAnimalVisit = null;
    activeAnimalV2Visits = [];
    selectedAnimalV2VisitId = "";
    closeAnimalEncounterCard();
    state = cloneDefault();
    gardenSecondaryLoadedForUser = "";
    selectedMoods = [];
    selectedLetterRecipientId = "";
    invitePreviewHandled = false;
    renderAuthUI();
    renderAll();
    await hydrateGardenForCurrentUser();
    publishGardenSessionReady("sync-session-hydrated");
    return;
  }

  if (!currentUser) {
    configureRetentionWindPolling();
    state = cloneDefault();
    gardenSecondaryLoadedForUser = "";
    serverDecorationRecipeKeys = null;
    dailyMilestoneServerReady = false;
    dailyMilestoneClaims = [];
    dailyMilestoneSyncPending = false;
    closeGardenMilestoneDialog({ restoreFocus: false });
    resetGardenBeanShopForSignedOut();
    resetWelcomeOnboardingSurface();
  }
  renderAuthUI();
  if (currentUser) {
    renderAll();
    publishGardenSessionReady("sync-session-rendered");
    // syncSession()에서 공유나무를 먼저 복원한 뒤에도 INITIAL_SESSION 이벤트가 한 번 더 올 수 있습니다.
    // 이때 내 정원이 다시 보이는 것을 막기 위해 주소의 공유나무 화면을 마지막으로 다시 복원합니다.
    restoreSharedTreeFromUrl();
  }
}

async function signOut() {
  const okay = window.confirm("이 기기에서 내 정원 계정을 로그아웃할까요?");
  if (!okay) return;
  const { error } = await supabase.auth.signOut();
  if (error) {
    showToast("로그아웃을 마치지 못했어요. 다시 시도해 주세요.");
    return;
  }
  clearSharedMemoryStartIntent();
  currentUser = null;
  serverDecorationRecipeKeys = null;
  dailyMilestoneServerReady = false;
  dailyMilestoneClaims = [];
  dailyMilestoneSyncPending = false;
  closeGardenMilestoneDialog({ restoreFocus: false });
  resetGardenBeanShopState();
  publicEntryView = "home";
  if (guestPreviewActive) deactivateGuestPreviewSurface();
  stopLettersAutoRefresh();
  clearAnimalVisitArrivalTimer();
  activeAnimalVisit = null;
  activeAnimalV2Visits = [];
  selectedAnimalV2VisitId = "";
  closeAnimalEncounterCard();
  treeNamePromptedForUserId = "";
  configureRetentionWindPolling();
  state = cloneDefault();
  gardenSecondaryLoadedForUser = "";
  resetWelcomeOnboardingSurface();
  selectedLetterRecipientId = "";
  closeAllSheets();
  closeLetterModal();
  returnToMyGarden();
  closeFriendInviteModal({ keepLink: true });
  syncSpecialFriendShortcutVisibility(null);
  renderAuthUI();
  setAuthError("");
}

function isLettersSheetOpen() {
  return Boolean(els.lettersSheet && !els.lettersSheet.classList.contains("hidden"));
}

function stopLettersAutoRefresh() {
  if (lettersRefreshTimer) {
    window.clearInterval(lettersRefreshTimer);
    lettersRefreshTimer = null;
  }
}

function startLettersAutoRefresh() {
  stopLettersAutoRefresh();
  if (isFirstDayQaMode()) return;
  if (!currentUser || !isLettersSheetOpen()) return;

  lettersRefreshTimer = window.setInterval(() => {
    void refreshLettersWhileOpen();
  }, 30000);
}

async function refreshLettersWhileOpen() {
  if (isFirstDayQaMode()) return;
  if (!currentUser || !isLettersSheetOpen() || document.hidden || lettersRefreshBusy) return;

  const refreshUserId = currentUser.id;
  lettersRefreshBusy = true;
  try {
    const nowIso = new Date().toISOString();
    const retentionTestActive = Boolean(retentionTestModeFromUrl());
    const [lettersResult, sentLettersResult, retentionDevLetters, specialFriendLettersResult] = await Promise.all([
      // 보관 정책 검수 주소에서는 실제 받은 편지를 섞지 않는 기존 규칙을 그대로 지킵니다.
      retentionTestActive
        ? Promise.resolve({ data: [], error: null })
        : supabase
          .from("garden_letters")
          .select("id, sender_name, title, delivery_kind, sent_at, available_at, read_at, returned_at, created_at")
          .lte("available_at", nowIso)
          .is("read_at", null)
          .is("returned_at", null)
          .order("available_at", { ascending: true })
          .limit(60),
      supabase.rpc("list_my_sent_garden_letters_v2"),
      loadRetentionDevLetters(),
      loadSpecialForestFriendLetters(),
    ]);

    // 새로 연 편지함을 이미 닫았거나 계정이 바뀌었다면 화면 상태를 덮어쓰지 않습니다.
    if (!currentUser || currentUser.id !== refreshUserId || !isLettersSheetOpen()) return;

    if (lettersResult.error) {
      console.warn("TodayForest received-letter refresh skipped:", lettersResult.error);
    } else {
      state.letters = (lettersResult.data || []).map((letter) => ({
        id: letter.id,
        from: letter.sender_name || "친구의 마음",
        title: letter.title,
        body: null,
        bodyLoaded: false,
        delivery: deliveryText(letter.delivery_kind),
        deliveryKind: letter.delivery_kind,
        date: letter.available_at || letter.sent_at || letter.created_at,
        read: false,
      }));

      // v9 보관 정책 검수 봉투는 실제 수신 편지와 분리된 DEV 전용 데이터입니다.
      if (retentionDevLetters.length) {
        const existing = new Set(state.letters.map((letter) => String(letter.id)));
        state.letters = [...state.letters, ...retentionDevLetters.filter((letter) => !existing.has(String(letter.id)))];
      }

      // 개발 미리보기 주소의 로컬 봉투도 기존처럼 유지합니다.
      mergeReceivedPreviewLetters();
    }

    if (sentLettersResult.error) {
      console.warn("TodayForest sent-letter refresh skipped:", sentLettersResult.error);
    } else {
      state.sentLetters = (sentLettersResult.data || [])
        .filter((letter) => !letter.is_dev_test)
        .map((letter) => ({
          id: letter.id,
          to: letter.recipient_name || "친구",
          title: letter.title,
          deliveryKind: letter.delivery_kind,
          sentAt: letter.sent_at,
          availableAt: letter.available_at,
          readAt: letter.read_at,
          returnedAt: letter.returned_at || null,
          returnReason: letter.return_reason || "",
          returnSeenAt: letter.return_seen_at || null,
          isDevTest: false,
        }))
        .map(applyAnimalDeliveryMeta);

      clearReturnedAnimalDeliveryQueue(
        state.sentLetters.filter((letter) => letter.returnedAt).map((letter) => letter.id)
      );
    }

    if (specialFriendLettersResult.error) {
      console.warn("TodayForest special-friend letter refresh skipped:", specialFriendLettersResult.error);
    } else {
      const rows = specialFriendLettersResult.data || [];
      const specialReceivedLetters = rows
        .filter((letter) => letter.direction === "received")
        .map((letter) => ({
          id: `special-friend:${letter.id}`,
          specialLetterId: letter.id,
          isSpecialFriendLetter: true,
          specialFriendKey: letter.friend_key,
          from: letter.sender_name || "친구의 마음",
          title: letter.title || "작은 마음",
          body: null,
          bodyLoaded: false,
          delivery: deliveryText(letter.friend_key),
          deliveryKind: letter.friend_key,
          date: letter.available_at || letter.sent_at || letter.created_at,
          read: false,
        }));
      state.letters = [
        ...(state.letters || []).filter((letter) => !letter.isSpecialFriendLetter),
        ...specialReceivedLetters,
      ];
      state.specialFriendLetters = rows
        .filter((letter) => letter.direction === "sent")
        .map((letter) => ({
          id: letter.id,
          friendKey: letter.friend_key,
          to: letter.recipient_name || "친구",
          title: letter.title || "마음을 전해요",
          sentAt: letter.sent_at,
          availableAt: letter.available_at,
          returnAt: letter.return_at,
          readAt: letter.read_at || null,
        }));
      publishSpecialFriendJourneyState();
    }

    // 편지 상태만 다시 그립니다. 정원 전체·친구·기록·장식·공유나무는 다시 읽지 않습니다.
    renderGarden();
    renderLetters();
    scheduleReturnedGardenLettersSeen();
  } catch (error) {
    console.warn("TodayForest letter refresh skipped:", error);
  } finally {
    lettersRefreshBusy = false;
  }
}

function focusLettersSheetSection(section) {
  if (!els.lettersSheet || section !== "received") return;
  const target = document.querySelector("#receivedLetterSection");
  if (!target) return;
  window.requestAnimationFrame(() => {
    const top = Math.max(0, target.offsetTop - 68);
    els.lettersSheet.scrollTo({ top, behavior: "smooth" });
    target.classList.remove("is-section-focused");
    void target.offsetWidth;
    target.classList.add("is-section-focused");
    window.setTimeout(() => target.classList.remove("is-section-focused"), 1700);
  });
}

async function openLettersSheet({ focus = "" } = {}) {
  // 하단 편지함은 '도착 알림의 시작점'이 아니라 배송 현황과 아직 읽지 않은 마음을 정리하는 둥지입니다.
  // 나뭇가지 묶음에서 들어온 경우에만 도착 편지 구역으로 바로 안내합니다.
  renderLetters();
  openSheet(els.lettersSheet);
  focusLettersSheetSection(focus);
  if (!currentUser) return;

  // 편지·친구 정보가 아직 백그라운드 로드 전이면 편지함을 연 이 시점에 먼저 불러옵니다.
  if (gardenSecondaryLoadedForUser !== currentUser.id) {
    await ensureGardenSecondaryLoaded();
    renderLetters();
  }
  await refreshLettersWhileOpen();
  focusLettersSheetSection(focus);
  scheduleReturnedGardenLettersSeen();
  startLettersAutoRefresh();
}

function openTreeNameSheet() {
  if (!currentUser || !isTreeNameSetupRequired()) return;
  els.treeNameInput.value = "";
  openSheet(els.treeNameSheet);
  window.setTimeout(() => els.treeNameInput.focus(), 60);
}

async function saveTreeName(event) {
  event.preventDefault();
  if (isFirstDayQaMode()) {
    showToast("신규 첫날 QA에서는 나무 이름을 서버에 저장하지 않아요.");
    return;
  }
  if (!currentUser || !isTreeNameSetupRequired()) return;

  const treeName = els.treeNameInput.value.trim();
  if (!treeName) {
    showToast("나무 이름을 짧게라도 적어 주세요.");
    els.treeNameInput.focus();
    return;
  }

  const confirmed = window.confirm(`“${treeName}”로 정할까요?
한 번 정한 나무 이름은 바꿀 수 없어요.`);
  if (!confirmed) return;

  const submitButton = els.treeNameForm.querySelector('button[type="submit"]');
  const original = submitButton.textContent;
  submitButton.disabled = true;
  submitButton.textContent = "나무 이름을 정하는 중이에요";

  try {
    const { data, error } = await supabase.rpc("set_my_garden_tree_name", { p_tree_name: treeName });
    if (error) throw error;

    const row = normalizeRpcRow(data);
    state.treeName = row?.saved_tree_name || row?.tree_name || treeName;
    renderAll();
    closeAllSheets({ force: true });
    showToast("내 나무 이름을 정했어요.");
  } catch (error) {
    console.error("TodayForest DEV tree-name save error:", error);
    const detail = String(error?.message || "");
    if (detail.includes("TREE_NAME_ALREADY_SET") || detail.includes("TREE_NAME_LOCKED")) {
      await loadGardenState();
      renderAll();
      closeAllSheets({ force: true });
      showToast("나무 이름은 한 번 정하면 바꿀 수 없어요.");
    } else {
      showToast(detail.includes("set_my_garden_tree_name") || detail.includes("tree_name")
        ? "나무 이름을 저장하지 못했어요. 잠시 후 다시 시도해 주세요."
        : "나무 이름을 저장하지 못했어요. 잠시 뒤 다시 시도해 주세요.");
    }
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = original || "이 이름으로 정하기";
  }
}

function blockHeartFruitCeremonyInput(event) {
  if (!heartFruitRevealRunning) return;
  event.preventDefault();
  event.stopImmediatePropagation();
}

function syncSpecialFriendShortcutVisibility(liveState = window.__todayForestSpecialFriendLiveState || null) {
  const button = $("#openSpecialFriendShortcut");
  const hint = $("#specialFriendLockHint");
  if (!button) return;

  const progressCount = Math.max(0, Number(liveState?.progressCount || 0));
  const targetCount = Math.max(1, Number(liveState?.targetCount || 3));
  const isReady = Boolean(liveState?.isReady);
  const isUnlocked = Boolean(liveState?.isMet);
  const remaining = Math.max(0, targetCount - progressCount);

  button.classList.remove("hidden");
  button.classList.toggle("is-locked", !isUnlocked);
  button.classList.toggle("is-ready", isReady && !isUnlocked);
  button.setAttribute("aria-hidden", "false");
  button.dataset.specialFriendUnlocked = String(isUnlocked);
  button.dataset.specialFriendReady = String(isReady);
  button.dataset.specialFriendRemaining = String(remaining);

  if (hint) {
    hint.hidden = isUnlocked;
    hint.textContent = isReady
      ? "오늘 나무에서 만나요"
      : (progressCount === 0 ? `마음 ${targetCount}일째 만나요` : `마음 ${remaining}번 더`);
  }
  button.setAttribute(
    "aria-label",
    isUnlocked
      ? "특별친구 보기"
      : (isReady ? "특별친구가 오늘 나무에 찾아와요" : `특별친구는 마음을 ${remaining || targetCount}번 더 남기면 만날 수 있어요`)
  );
  button.closest(".garden-extra-nav")?.classList.remove("special-friend-locked");
}

function bindEvents() {
  ["pointerdown", "pointerup", "click", "contextmenu", "wheel", "touchmove"].forEach((type) => {
    els.heartFruitCeremonyLock?.addEventListener(type, blockHeartFruitCeremonyInput, {
      passive: false,
      capture: true,
    });
  });
  document.addEventListener("keydown", blockHeartFruitCeremonyInput, true);
  $$("[data-public-login]").forEach((button) => button.addEventListener("click", openPublicLogin));
  bindGuestPreviewControls();
  els.sharedMemoryExplore?.addEventListener("click", openPublicHomeFromSharedMemory);
  els.backToPublicHome?.addEventListener("click", returnToPublicHome);
  els.signInKakao?.addEventListener("click", beginKakaoLogin);
  bindEmailAuth();
  els.authRetryButton?.addEventListener("click", () => { void handleAuthRetryClick(); });
  syncSpecialFriendShortcutVisibility();
  window.addEventListener("todayforest:special-friend-live-state", (event) => {
    syncSpecialFriendShortcutVisibility(event.detail);
  });
  els.gardenStatusMain?.addEventListener("click", handleGardenStatusMainClick);
  els.gardenStatusNext?.addEventListener("click", showNextGardenStatus);
  els.gardenGoalChip?.addEventListener("click", handleGardenGoalChipClick);
  window.addEventListener("todayforest:animal-letter-reward", () => {
    // 숲친구 편지 선물이 정원에 놓이면 그 자리에서 바로 보이게 다시 그립니다.
    renderFoundItems();
  });
  els.foundItemRewardAction?.addEventListener("click", handleFoundItemRewardActionClick);
  els.foundItemRewardRecipeAction?.addEventListener("click", handleFoundItemRewardRecipeActionClick);
  els.foundItemRewardDismiss?.addEventListener("click", hideFoundItemRewardReveal);
  els.foundItemRewardReveal?.addEventListener("click", (event) => {
    if (event.target === els.foundItemRewardReveal) hideFoundItemRewardReveal();
  });
  els.firstWalkCompleteAction?.addEventListener("click", handleFirstWalkCompleteActionClick);
  els.foundItemSparkle?.addEventListener("click", () => { void claimFoundItem(); });
  els.openGardenDecorate?.addEventListener("click", startGardenDecorateMode);
  els.cancelGardenDecorate?.addEventListener("click", cancelGardenDecorateMode);
  els.autoArrangeGardenDecorate?.addEventListener("click", autoArrangeOverlappingItems);
  els.saveGardenDecorate.addEventListener("click", () => { void saveGardenDecorateMode(); });
  els.gardenDecorateSelectedAction?.addEventListener("click", handleGardenDecorateActionClick);
  els.gardenDecorateInventoryList?.addEventListener("click", handleGardenInventoryClick);
  els.gardenInventoryManager?.addEventListener("click", handleGardenInventoryManagerClick);
  els.openDecorationRecipes?.addEventListener("click", () => openDecorationRecipeDialog());
  els.decorationRecipeDialog?.addEventListener("click", handleDecorationRecipeDialogClick);
  els.gardenMilestoneChip?.addEventListener("click", () => { void handleGardenMilestoneChipClick(); });
  els.gardenMilestoneDialog?.addEventListener("click", handleGardenMilestoneDialogClick);
  els.gardenBeanShopChip?.addEventListener("click", () => openGardenBeanShopDialog());
  els.gardenWishChip?.addEventListener("click", () => {
    const item = beanShopWishItem();
    openGardenBeanShopDialog(item ? { itemKey: item.itemKey } : {});
  });
  els.openBeanShopFromDecorate?.addEventListener("click", () => openGardenBeanShopDialog());
  els.gardenBeanShopDialog?.addEventListener("click", handleGardenBeanShopClick);
  els.gardenDisplayStand?.addEventListener("click", () => openGardenMannequinSheet());
  els.gardenMannequinDialog?.addEventListener("click", handleMannequinSheetClick);
  els.gardenMannequinContent?.addEventListener("input", handleMannequinMemoInput);
  els.gardenMannequinContent?.addEventListener("change", handleMannequinPublicChange);
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (!els.gardenMannequinDialog?.hidden) {
      event.preventDefault();
      if (!mannequinBusy) closeGardenMannequinSheet();
      return;
    }
    if (!els.gardenBeanShopDialog?.hidden) {
      event.preventDefault();
      if (!beanShopBusy) closeGardenBeanShopDialog();
      return;
    }
    if (!els.gardenMilestoneDialog?.hidden) {
      event.preventDefault();
      closeGardenMilestoneDialog();
      return;
    }
    if (!els.decorationRecipeDialog?.hidden && !decorationRecipeExchangeBusy) {
      event.preventDefault();
      closeDecorationRecipeDialog();
      return;
    }
    if (!els.gardenInventoryManager?.hidden) {
      event.preventDefault();
      closeGardenInventoryManager();
    }
  });
  els.foundItemsLayer.addEventListener("pointerdown", beginFoundItemDrag, { passive: false });
  // 드래그 시작 뒤에는 장식 밖으로 손가락·마우스가 벗어나도 끊기지 않도록
  // window 캡처 단계에서 이동과 종료를 받습니다.
  window.addEventListener("pointermove", moveFoundItemDrag, { capture: true, passive: false });
  window.addEventListener("pointerup", endFoundItemDrag, { capture: true });
  window.addEventListener("pointercancel", endFoundItemDrag, { capture: true });
  window.addEventListener("blur", () => {
    lastWindowBlurAt = Date.now();
    endFoundItemDrag();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      lastHiddenAt = Date.now();
      endFoundItemDrag();
      clearAnimalVisitArrivalTimer();
      return;
    }
    if (currentUser && !isFirstDayQaMode()) {
      void syncMyGardenAnimalVisit({ beginWhenReady: true, silent: true, rerender: true });
      // 편지함을 보고 있다가 다시 돌아오면 배송 상태만 한 번 최신으로 맞춥니다.
      if (isLettersSheetOpen()) void refreshLettersWhileOpen();
    }
  });
  window.addEventListener("online", () => {
    if (currentUser && !document.hidden && !isFirstDayQaMode()) {
      void syncMyGardenAnimalVisit({ silent: true, rerender: true });
      // 초기 로드가 연결 문제로 실패해 있다면, 다시 연결됐을 때 한 번 다시 시도합니다.
      if (authLoadFailed && authRetryHandler) void handleAuthRetryClick();
    }
  });
  window.addEventListener("todayforest:tree-animal-call-sync", () => {
    if (!isFirstDayQaMode()) void syncMyGardenAnimalVisit({ silent: true, rerender: true });
  });
  // 수종을 바꾸면 내 정원의 마음 열매만 새 수종의 가지 좌표로 다시 그립니다(친구 정원 열매는 기존 좌표 그대로).
  window.addEventListener("todayforest:tree-species-changed", () => {
    renderMyHeartFruits();
  });
  els.signOutButton?.addEventListener("click", signOut);
  els.accountButton?.addEventListener("click", openAccountMenu);
  els.openInstallFromAccount?.addEventListener("click", () => { void requestAppInstallFromAccountMenu(); });
  els.treeNameForm.addEventListener("submit", saveTreeName);
  els.firstWalkTutorialTap?.addEventListener("click", () => {
    if (gardenTutorialPhase === "intro") beginFirstWalkRecordScene();
  });
  $("#openRecord").addEventListener("click", () => {
    if (isTutorialSandboxPreview() && tutorialSandbox.recorded) {
      showToast("미리보기에서는 첫 마음을 남겼어요. 풀숲의 빛을 따라가요.");
      return;
    }
    if (!isTutorialSandboxPreview() && hasSavedToday()) {
      showToast("오늘의 마음은 이미 나무에 남겼어요. 내일 다시 와요.");
      return;
    }
    setMoodOptionsExpanded(false);
    clearRecordSaveError();
    restoreRecordDraftIfAvailable();
    renderRecordMoodSummary();
    openSheet(els.recordSheet);
    renderMoodSelection();
    renderFirstWalkTutorial();
  });
  $("#openRecords").addEventListener("click", () => { renderRecords(); openSheet(els.recordsSheet); });
  els.recordsCalendarPrev?.addEventListener("click", () => { shiftRecordCalendarMonth(-1); });
  els.recordsCalendarNext?.addEventListener("click", () => { shiftRecordCalendarMonth(1); });
  els.recordsCalendarGrid?.addEventListener("click", handleRecordCalendarClick);
  els.openHeartFruits?.addEventListener("click", openMyHeartFruits);
  els.heartFruitBasket?.addEventListener("click", (event) => {
    event.stopPropagation();
    openMyHeartFruits();
  });
  els.heartFruitLayer?.addEventListener("click", (event) => {
    const fruit = event.target.closest?.(".heart-fruit");
    event.stopPropagation();
    if (fruit && els.heartFruitLayer.contains(fruit)) {
      openMyHeartFruits();
      return;
    }

    // 투명한 열매 레이어의 빈 부분은 기존 나무 손길 기능으로 명시적으로 전달합니다.
    // pointer-events 통과 여부에 기대지 않아 모바일 브라우저에서도 나무 반응이 유지됩니다.
    window.dispatchEvent(new CustomEvent("todayforest:tree-tap-request", {
      detail: { source: "heart-fruit-layer" },
    }));
  });
  els.openFriendHeartFruits?.addEventListener("click", openFriendHeartFruits);
  els.friendHeartFruitLayer?.addEventListener("click", (event) => {
    const fruit = event.target.closest?.(".heart-fruit");
    if (!fruit || !els.friendHeartFruitLayer.contains(fruit)) return;
    event.stopPropagation();
    openFriendHeartFruits();
  });
  els.heartFruitPicker?.addEventListener("click", handleHeartFruitPickerClick);
  els.heartFruitVisibilityButton?.addEventListener("click", () => { void toggleHeartFruitVisibility(); });
  els.openFriends.addEventListener("click", openFriendsSheet);
  els.openFriendInvitePanel?.addEventListener("click", () => {
    showFriendInvitePanel();
    // 새 친구 연결의 대표 진입은 친구 코드/친구 초대 링크입니다.
    // 화면에서 숨긴 기존 1회용 링크 생성 버튼으로 포커스가 이동하지 않도록 합니다.
    window.setTimeout(() => $("#friendCodeInput")?.focus(), 0);
  });
  els.backToFriendsList?.addEventListener("click", () => {
    showFriendsOverview();
    window.setTimeout(() => els.openFriendInvitePanel?.focus(), 0);
  });
  $("#openLetters").addEventListener("click", () => { void openLettersSheet(); });
  // 상단 보조 메뉴의 의견 남기기는 더보기 메뉴에 남겨 두고, 비워진 첫 자리는 원오브텐 바로가기로 사용합니다.
  $("#openOneOfTenShortcut")?.addEventListener("click", () => {
    if (isFirstDayQaMode()) {
      showToast("신규 첫날 QA에서는 원오브텐으로 이동하지 않아요.");
      return;
    }
    window.location.href = "one-of-ten.html";
  });
  $("#openSpecialFriendShortcut")?.addEventListener("click", (event) => {
    const button = event.currentTarget;
    const isUnlocked = button?.dataset.specialFriendUnlocked === "true";
    if (!isUnlocked) {
      event.stopPropagation();
      const isReady = button?.dataset.specialFriendReady === "true";
      const remaining = Math.max(0, Number(button?.dataset.specialFriendRemaining || 0));
      showToast(isReady
        ? "특별친구가 오늘 나무 가까이에 찾아오고 있어요."
        : `마음을 ${remaining || 3}번 더 남기면 특별친구를 만날 수 있어요.`);
      return;
    }
    // 정보창을 연 직후 document의 바깥 클릭 감지기가 같은 클릭을 받아
    // 곧바로 닫아버리지 않도록 여기서 전파를 멈춥니다.
    event.stopPropagation();
    console.log("[TodayForest] special friend shortcut clicked");
    if (typeof window.openTodayForestSpecialFriendInfo === "function") {
      console.log("[TodayForest] opening special friend info");
      window.openTodayForestSpecialFriendInfo();
      return;
    }
    window.dispatchEvent(new CustomEvent("todayforest:open-special-friend-letter"));
  });
  const moreMenuButton = $("#openMoreMenu");
  const moreMenuPanel = $("#moreMenuPanel");
  const setMoreMenuOpen = (open, { focusFirst = false } = {}) => {
    if (!moreMenuButton || !moreMenuPanel) return;
    moreMenuPanel.classList.toggle("hidden", !open);
    moreMenuButton.classList.toggle("is-open", open);
    moreMenuButton.setAttribute("aria-expanded", String(open));
    if (open && focusFirst) {
      window.requestAnimationFrame(() => moreMenuPanel.querySelector('[role="menuitem"]')?.focus());
    }
  };
  moreMenuButton?.addEventListener("click", (event) => {
    event.stopPropagation();
    setMoreMenuOpen(moreMenuPanel?.classList.contains("hidden"), { focusFirst: false });
  });
  moreMenuPanel?.addEventListener("click", (event) => event.stopPropagation());
  document.addEventListener("click", (event) => {
    if (moreMenuPanel?.classList.contains("hidden")) return;
    if (event.target.closest?.("#openMoreMenu, #moreMenuPanel")) return;
    setMoreMenuOpen(false);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || moreMenuPanel?.classList.contains("hidden")) return;
    setMoreMenuOpen(false);
    moreMenuButton?.focus();
  });
  $$('[data-more-action="feedback"]').forEach((button) => button.addEventListener("click", () => {
    setMoreMenuOpen(false);
    openFeedbackSheet();
  }));
  $$('[data-more-action="support"]').forEach((button) => button.addEventListener("click", () => {
    setMoreMenuOpen(false);
    openSupportSheet();
  }));
  $$('[data-more-action="settings"]').forEach((button) => button.addEventListener("click", () => {
    setMoreMenuOpen(false);
    openAccountMenu();
  }));
  els.feedbackForm.addEventListener("submit", submitGardenFeedback);
  $$("[data-feedback-tab]").forEach((button) => button.addEventListener("click", () => { void selectFeedbackTab(button.dataset.feedbackTab); }));
  $$("[data-feedback-category]").forEach((button) => button.addEventListener("click", () => {
    selectedFeedbackCategory = button.dataset.feedbackCategory || "idea";
    renderFeedbackCategorySelection();
  }));
  els.openLetterComposer.addEventListener("click", () => {
    const visit = currentAnimalV2Visit();
    const animal = currentAnimalVisitor();
    if (!visit || !animal || !(state.friends || []).length) return;
    closeAllSheets();
    window.requestAnimationFrame(() => openAnimalEncounterForVisit(visit.id));
  });
  els.letterForm.addEventListener("submit", sendGardenLetter);
  window.addEventListener("todayforest:open-special-friend-letter", (event) => {
    const requestedKey = event?.detail?.key || Object.keys(specialForestFriendPreviewCatalog)[0] || "";
    openSpecialForestFriendEncounter(requestedKey);
  });
  window.addEventListener("todayforest:special-friend-state-ready", () => {
    renderGardenStatus();
  });
  window.addEventListener("todayforest:special-friend-letter-started", (event) => {
    const journey = event?.detail || {};
    setSpecialFriendReturnedAttention(false);
    setGardenStatusTransient({
      key: "special-friend-delivering",
      category: "special-friend",
      priority: 305,
      tone: "live",
      icon: "🦄",
      text: `${journey.recipientName || "친구"}에게 편지를 전하러 가는 중이에요.`,
      action: "special-friend",
      label: "특별친구 배송 상태 보기",
    }, 4200);
  });
  window.addEventListener("todayforest:special-friend-journey-phase", () => {
    renderSentLetters();
    renderGardenStatus();
  });
  window.addEventListener("todayforest:special-friend-returned", () => {
    renderSentLetters();
    window.clearTimeout(gardenStatusTransientTimer);
    gardenStatusTransientTimer = null;
    gardenStatusTransient = null;
    setSpecialFriendReturnedAttention(true);
    renderGardenStatus();
  });
  els.visitorButton.addEventListener("click", () => {
    const interactionPreview = animalInteractionPreviewVisit();
    if (interactionPreview) {
      openAnimalInteractionPreview(interactionPreview.kind);
      return;
    }
    const visit = currentAnimalV2Visit();
    if (visit) {
      openAnimalEncounterForVisit(visit.id);
      return;
    }
    const trace = lastAnimalTrace();
    if (trace) {
      showToast(trace.traceStory);
      return;
    }
    if (isAnimalApproaching()) {
      showToast("풀잎과 가지 사이의 기척이 조금 더 가까워지고 있어요.");
      return;
    }
    showToast("정원을 보고 있으면 숲친구가 자유롭게 찾아올 수 있어요.");
  });
  els.animalV2Layer?.addEventListener("click", handleAnimalV2LayerClick);
  els.animalV2TraceLayer?.addEventListener("click", handleAnimalV2TraceClick);
  els.animalEncounterClose?.addEventListener("click", closeAnimalEncounterCard);
  els.animalEncounterQuiet?.addEventListener("click", closeAnimalEncounterCard);
  els.animalEncounterSend?.addEventListener("click", openEncounterLetterComposer);
  window.addEventListener("resize", repositionOpenAnimalEncounterCard, { passive: true });
  els.recordForm.addEventListener("submit", saveRecord);
  els.recordRetryButton?.addEventListener("click", () => {
    if (els.recordForm?.requestSubmit) {
      els.recordForm.requestSubmit();
    } else {
      els.recordForm?.dispatchEvent(new Event("submit", { cancelable: true, bubbles: true }));
    }
  });
  els.oneLine?.addEventListener("input", scheduleRecordDraftSave);
  els.detailText?.addEventListener("input", scheduleRecordDraftSave);
  els.toggleDetail.addEventListener("click", () => {
    const isHidden = els.detailWrap.classList.toggle("hidden");
    els.toggleDetail.innerHTML = isHidden ? '조금 더 적기 <span aria-hidden="true">⌄</span>' : '간단히 접기 <span aria-hidden="true">⌃</span>';
    if (!isHidden) els.detailText.focus();
  });
  els.moodMoreToggle?.addEventListener("click", () => {
    setMoodOptionsExpanded(!moodOptionsExpanded);
  });
  els.selectedMoodChips?.addEventListener("click", (event) => {
    const removeButton = event.target.closest?.("[data-remove-mood]");
    const moodKey = removeButton?.dataset.removeMood;
    if (!moodKey || !selectedMoods.includes(moodKey)) return;
    selectedMoods = selectedMoods.filter((key) => key !== moodKey);
    renderMoodSelection();
    scheduleRecordDraftSave();
  });
  $$(".mood-choice").forEach((button) => button.addEventListener("click", () => {
    const moodKey = button.dataset.mood;
    if (!moodMap[moodKey]) return;

    if (selectedMoods.includes(moodKey)) {
      selectedMoods = selectedMoods.filter((key) => key !== moodKey);
      renderMoodSelection();
      scheduleRecordDraftSave();
      return;
    }

    if (selectedMoods.length >= MAX_SELECTED_MOODS) {
      showToast("마음은 세 가지까지 함께 남길 수 있어요. 하나를 빼고 다시 골라주세요.");
      return;
    }

    selectedMoods = [...selectedMoods, moodKey];
    renderMoodSelection();
    scheduleRecordDraftSave();
  }));
  $$('[data-close]').forEach((button) => button.addEventListener("click", closeAllSheets));
  els.sheetOverlay.addEventListener("click", closeAllSheets);
  $("#closeLetterModal").addEventListener("click", closeLetterModal);
  $("#readLetterButton").addEventListener("click", markLetterRead);
  els.letterModal.addEventListener("click", (event) => { if (event.target === els.letterModal) closeLetterModal(); });
  els.returnToMyGarden.addEventListener("click", returnToMyGarden);
  els.returnToFriendsFromFriendVisit?.addEventListener("click", returnToFriendsFromFriendVisit);
  els.removeFriendFromVisit?.addEventListener("click", () => { void removeActiveFriendFromVisit(); });
  els.cancelFriendRelationshipEnd?.addEventListener("click", closeFriendRelationshipEndModal);
  els.confirmFriendRelationshipEnd?.addEventListener("click", () => { void confirmFriendRelationshipEnd(); });
  els.friendRelationshipEndModal?.addEventListener("click", (event) => {
    if (event.target === els.friendRelationshipEndModal) closeFriendRelationshipEndModal();
  });
  document.addEventListener("click", (event) => {
    if (els.friendVisitManage?.open && !els.friendVisitManage.contains(event.target)) {
      els.friendVisitManage.open = false;
    }
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (els.friendRelationshipEndModal && !els.friendRelationshipEndModal.classList.contains("hidden")) {
      closeFriendRelationshipEndModal();
      return;
    }
    if (els.friendVisitManage?.open) {
      els.friendVisitManage.open = false;
    }
  });
  els.friendFoundItemsLayer?.addEventListener("click", handleFriendFoundItemClick);
  els.createInviteButton.addEventListener("click", createFriendInvite);
  els.copyInviteLink.addEventListener("click", copyFriendInviteLink);
  els.enableDevFriendButton.addEventListener("click", enableDevTestFriend);
  $("#closeFriendInviteModal").addEventListener("click", () => closeFriendInviteModal());
  els.declineFriendInviteButton.addEventListener("click", () => closeFriendInviteModal());
  els.acceptFriendInviteButton.addEventListener("click", acceptFriendInvite);
  els.friendInviteModal.addEventListener("click", (event) => { if (event.target === els.friendInviteModal) closeFriendInviteModal(); });
  $("#closeSharedTreeInviteModal").addEventListener("click", closeSharedTreeInviteModal);
  els.laterSharedTreeInviteButton.addEventListener("click", closeSharedTreeInviteModal);
  els.acceptSharedTreeInviteButton.addEventListener("click", () => { void acceptSharedTreeInvite(); });
  els.sharedTreeInviteModal.addEventListener("click", (event) => { if (event.target === els.sharedTreeInviteModal) closeSharedTreeInviteModal(); });
  els.returnToFriendsFromTogetherForest.addEventListener("click", returnToFriendsFromTogetherForest);
  els.returnToFriendsFromTogetherForestBottom.addEventListener("click", returnToFriendsFromTogetherForest);
  els.returnToFriendsFromSharedTree.addEventListener("click", returnToFriendsFromSharedTree);
  els.sharedTreeRecordLightButton.addEventListener("click", () => { void leaveSharedTreeLight(); });
  // v2 돌봄 버튼은 렌더링 직후 각 버튼에 직접 연결합니다.
  // 동적으로 다시 그려지는 QA 화면에서도 클릭이 누락되지 않게 하기 위함입니다.
  els.sharedTreeV2DevTools?.addEventListener("click", (event) => {
    const actorButton = event.target.closest("[data-v2-dev-actor]");
    if (actorButton) {
      sharedTreeV2DevActor = actorButton.dataset.v2DevActor === "partner" ? "partner" : "me";
      const tree = (state.sharedTrees || []).find((item) => item.id === activeSharedTreeId);
      if (tree?.isDevPreview) renderSharedTreeV2View(tree);
      return;
    }
    if (event.target.closest("#sharedTreeV2DevNextDay")) {
      const tree = advanceDevSharedTreeV2Day();
      if (tree) {
        renderSharedTreeV2View(tree);
        showToast("로컬 검수 날짜를 다음 날로 넘겼어요.");
      }
      return;
    }
    if (event.target.closest("#sharedTreeV2DevReset")) {
      event.preventDefault();
      event.stopPropagation();
      const tree = resetDevSharedTreeV2Preview();
      if (tree) {
        renderSharedTreeV2View(tree);
        if (activeTogetherForestFriendId === tree.partnerId) renderTogetherForest(tree.partnerId);
        showToast("로컬 검수용 나무를 처음 상태로 되돌렸어요.");
      } else {
        showToast("초기화할 로컬 검수 상태를 찾지 못했어요. QA 나무를 다시 열어 주세요.");
      }
      return;
    }
  });
  els.sharedTreeV2Home?.addEventListener("click", (event) => {
    const tree = (state.sharedTrees || []).find((item) => item.id === activeSharedTreeId);
    if (!tree) return;

    const choiceButton = event.target.closest("[data-v2-home-choice]");
    const withdrawButton = event.target.closest("#sharedTreeV2HomeWithdraw");
    if (!choiceButton && !withdrawButton) return;
    event.preventDefault();

    const choice = withdrawButton ? "withdraw" : String(choiceButton.dataset.v2HomeChoice || "");
    if (tree.isDevPreview) {
      const devChoice = choice === "withdraw" ? "" : choice;
      const result = recordDevSharedTreeV2WorldChoice(tree, sharedTreeV2DevActor, devChoice);
      if (!result.ok) {
        showToast(result.message || "머물 곳 선택을 저장하지 못했어요.");
        return;
      }
      renderSharedTreeV2View(result.tree);
      if (result.tree?.v2Detail?.bothWorldConsent) {
        showToast("두 사람의 동의가 모여 숲길에 심을 준비를 마쳤어요.");
      } else if (choice === "world") {
        showToast("모두의 숲길에 심고 싶은 마음을 남겼어요.");
      } else if (choice === "private") {
        showToast("이 나무를 둘만의 함께한 숲에 두었어요.");
      } else {
        showToast("숲길 공개 동의를 철회했어요.");
      }
      return;
    }

    void saveSharedTreeV2WorldChoice(tree, choice);
  });
  els.sharedTreeNoteForm?.addEventListener("submit", (event) => { void saveSharedTreeMemoryNote(event); });
  els.sharedTreeNoteInput?.addEventListener("input", updateSharedTreeNoteCount);
  els.sharedTreeKeepsakeIncludePartner?.addEventListener("change", () => {
    const tree = (state.sharedTrees || []).find((item) => item.id === activeSharedTreeId);
    if (!tree || !tree.completedAt) return;
    renderSharedTreeKeepsake(tree, friendForSharedTree(tree), true);
  });
  els.sharedTreeKeepsakeSave?.addEventListener("click", saveSharedTreeKeepsakeImage);
  els.sharedTreeKeepsakeShare?.addEventListener("click", () => { void shareSharedTreeKeepsakeImage(); });
  window.addEventListener("focus", async () => {
    if (!currentUser) return;
    if (document.visibilityState === "hidden") return;
    const now = Date.now();
    // 앱 전환·탭 전환으로 60초 이상 자리를 비웠을 때만 전체 재조회합니다.
    // 짧은 창 전환마다 loadGardenState()를 부르던 비용을 줄이고, 기록 저장·보상 수령·로그아웃의
    // 명시적 새로고침은 그대로 둡니다.
    const awaySince = Math.max(lastWindowBlurAt || 0, lastHiddenAt || 0);
    const awayMs = awaySince > 0 ? now - awaySince : 0;
    if (awayMs < FOCUS_REFRESH_MIN_AWAY_MS) return;
    if (lastFocusAutoRefreshAt && now - lastFocusAutoRefreshAt < FOCUS_REFRESH_MIN_INTERVAL_MS) return;
    lastFocusAutoRefreshAt = now;
    try {
      await loadGardenState();
      await syncMyGardenAnimalVisit({ beginWhenReady: true, silent: true });
      renderAll();
    } catch (error) {
      console.warn("TodayForest refresh skipped:", error);
    }
  });
  window.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (els.heartFruitSheet && !els.heartFruitSheet.classList.contains("hidden")) {
      closeAllSheets();
      return;
    }
    if (!els.friendVisit.classList.contains("hidden")) {
      returnToMyGarden();
      return;
    }
    if (!els.sharedTreeView.classList.contains("hidden")) {
      returnToFriendsFromSharedTree();
      return;
    }
    if (!els.togetherForestView.classList.contains("hidden")) {
      returnToFriendsFromTogetherForest();
      return;
    }
    closeAllSheets();
    closeLetterModal();
    closeFriendInviteModal();
    closeSharedTreeInviteModal();
  });
}

let welcomeSeedTimer = null;
let welcomeArrivalActionTimer = null;
let welcomeWalkTimer = null;
let welcomeGardenTransitionTimer = null;
let welcomeGardenArrivalTimer = null;
let welcomeSandboxGuideTimer = null;
let welcomePlantActionHideTimer = null;
let welcomeSelectedMood = "";
let welcomeTreeName = "내 나무";
// preview는 URL 검수 전용, onboarding은 카카오 로그인 뒤 신규 계정의 실제 첫 나무 흐름입니다.
let welcomeFlowMode = "idle";
let welcomeHandlersBound = false;
let welcomeSandboxDiscoveryPending = false;
let welcomeOnboardingAnalyticsStarted = false;

// 첫 씨앗이 피어날 나무 4종(기존 아틀라스 나무 classic은 고르지 않습니다).
// 기본 선택은 벚나무(cherry_b)라서 바로 탭해서 이름 정하기로 넘어갈 수 있어요.
const WELCOME_SPECIES_DEFAULT = "cherry_b";
const WELCOME_SPECIES = [
  { id: "cherry_b", label: "벚나무" },
  { id: "maple_b", label: "단풍나무" },
  { id: "pine_b", label: "전나무" },
  { id: "willow_b", label: "버드나무" },
];
let welcomeSelectedSpecies = WELCOME_SPECIES_DEFAULT;

function normalizeWelcomeSpecies(speciesId) {
  return WELCOME_SPECIES.some((item) => item.id === speciesId) ? speciesId : WELCOME_SPECIES_DEFAULT;
}

function welcomeSpeciesLabel(speciesId) {
  const found = WELCOME_SPECIES.find((item) => item.id === speciesId);
  return found ? found.label : WELCOME_SPECIES[0].label;
}

function selectWelcomeSpecies(speciesId) {
  const next = normalizeWelcomeSpecies(speciesId);
  welcomeSelectedSpecies = next;
  $$("[data-welcome-species]").forEach((option) => {
    const selected = option.dataset.welcomeSpecies === next;
    option.classList.toggle("is-selected", selected);
    option.setAttribute("aria-checked", selected ? "true" : "false");
  });
  if (els.welcomeSpeciesConfirm) els.welcomeSpeciesConfirm.textContent = `${welcomeSpeciesLabel(next)}로 시작하기`;
}

function openWelcomeSpeciesSheet() {
  const preview = els.welcomePreview;
  if (!preview) return;
  preview.classList.add("is-choosing-species");
  preview.dataset.phase = "species";
  selectWelcomeSpecies(welcomeSelectedSpecies);
  els.welcomeSpeciesSheet?.classList.remove("hidden");
}

function confirmWelcomeSpecies() {
  const speciesId = normalizeWelcomeSpecies(welcomeSelectedSpecies);
  welcomeSelectedSpecies = speciesId;

  // 1) 이 기기에 바로 저장합니다. 정원으로 들어갈 때 living-tree-rig가 이 값을 읽습니다.
  try {
    window.localStorage.setItem("todayforest_tree_species", speciesId);
  } catch (error) {
    console.warn("TodayForest welcome species local save skipped:", error?.message || error);
  }

  // 2) 실제 로그인 계정이면 DB에도 저장합니다. 응답을 기다리지 않고 보내고,
  //    실패해도 콘솔 경고만 남긴 채 이름 정하기 → 첫 기록 흐름을 막지 않아요.
  if (isLiveWelcomeOnboarding()) {
    trackTodayForestOperationalEvent("onboarding_seed_species", { species: speciesId });
    try {
      Promise.resolve(supabase.rpc("set_my_tree_species", { p_species: speciesId }))
        .then((result) => {
          if (result?.error) console.warn("TodayForest welcome species save skipped:", result.error.message || result.error);
        })
        .catch((error) => console.warn("TodayForest welcome species save skipped:", error?.message || error));
    } catch (error) {
      console.warn("TodayForest welcome species save skipped:", error?.message || error);
    }
  }

  els.welcomeSpeciesSheet?.classList.add("hidden");
  els.welcomePreview?.classList.remove("is-choosing-species");
  openWelcomeNameSheet();
}

function applyWelcomeSpeciesToGarden() {
  const speciesId = normalizeWelcomeSpecies(welcomeSelectedSpecies);
  try {
    // 부트 시점에는 아직 classic으로 맞춰져 있고(새 계정 기본값) tree-species-from-db 이벤트도
    // 한 번만 반영되므로, 정원에 들어갈 때 고른 수종을 직접 다시 반영합니다.
    // (setSpecies가 localStorage 저장 · 정원 캔버스 · 수종 UI를 함께 맞춥니다.)
    if (typeof window.TodayForestLivingTree?.setSpecies === "function") {
      window.TodayForestLivingTree.setSpecies(speciesId);
    }
  } catch (error) {
    console.warn("TodayForest welcome species apply skipped:", error?.message || error);
  }
}

function clearWelcomePreviewTimers() {
  [
    welcomeSeedTimer,
    welcomeArrivalActionTimer,
    welcomeWalkTimer,
    welcomeGardenTransitionTimer,
    welcomeGardenArrivalTimer,
    welcomeSandboxGuideTimer,
    welcomePlantActionHideTimer,
  ].forEach((timer) => {
    if (timer) window.clearTimeout(timer);
  });
  welcomeSeedTimer = null;
  welcomeArrivalActionTimer = null;
  welcomeWalkTimer = null;
  welcomeGardenTransitionTimer = null;
  welcomeGardenArrivalTimer = null;
  welcomeSandboxGuideTimer = null;
  welcomePlantActionHideTimer = null;
}

function isLiveWelcomeOnboarding() {
  return welcomeFlowMode === "onboarding" && Boolean(currentUser);
}

function resetWelcomeOnboardingSurface() {
  clearWelcomePreviewTimers();
  if (welcomeFlowMode === "onboarding" || welcomeFlowMode === "transitioning") {
    const preview = els.welcomePreview;
    preview?.classList.add("hidden");
    preview?.classList.remove(
      "is-seeded", "is-seed-ready", "is-handoff", "is-choosing-species", "is-naming", "is-walk",
      "is-record-previewed", "is-tree-birth", "is-entering-garden", "is-leaving",
      "is-arrival-action-ready", "is-arrival-fast-forward"
    );
    els.welcomeSpeciesSheet?.classList.add("hidden");
    els.welcomeNameSheet?.classList.add("hidden");
    els.welcomeWalkLayer?.classList.add("hidden");
    document.body.classList.remove("is-welcome-preview", "is-welcome-live-entry");
  }
  welcomeFlowMode = "idle";
  welcomeSandboxDiscoveryPending = false;
  welcomeOnboardingAnalyticsStarted = false;
}

function resetWelcomeSandboxGarden() {
  const app = els.gardenApp;
  if (!app) return;

  app.classList.remove("welcome-sandbox-garden", "is-welcome-garden-visible");
  app.classList.add("hidden");
  if (els.foundItemsLayer) els.foundItemsLayer.replaceChildren();
  if (els.gardenDecorateControls) els.gardenDecorateControls.hidden = true;
  if (els.visitorButton) els.visitorButton.hidden = false;
  if (els.firstWalkTutorial) els.firstWalkTutorial.classList.add("hidden");
}

function setWelcomePlantActionVisible(visible) {
  const actions = els.welcomePlantButton?.closest?.(".welcome-plant-actions");
  if (actions) actions.hidden = !visible;
  if (els.welcomePlantButton) {
    els.welcomePlantButton.hidden = !visible;
    els.welcomePlantButton.disabled = !visible;
    if (visible) els.welcomePlantButton.removeAttribute("aria-hidden");
    else els.welcomePlantButton.setAttribute("aria-hidden", "true");
  }
}

function resetWelcomePreview() {
  const preview = els.welcomePreview;
  if (!preview) return;

  clearWelcomePreviewTimers();
  welcomeSelectedMood = "";
  welcomeTreeName = "내 나무";
  welcomeSelectedSpecies = WELCOME_SPECIES_DEFAULT;
  welcomeSandboxDiscoveryPending = false;
  resetWelcomeSandboxGarden();

  preview.classList.remove(
    "is-seeded", "is-seed-ready", "is-handoff", "is-choosing-species", "is-naming", "is-walk",
    "is-record-previewed", "is-tree-birth", "is-entering-garden", "is-leaving",
    "is-arrival-action-ready", "is-arrival-fast-forward"
  );
  preview.dataset.phase = "intro";
  if (els.welcomeArrivalAdvance) {
    els.welcomeArrivalAdvance.hidden = false;
    els.welcomeArrivalAdvance.disabled = false;
    els.welcomeArrivalAdvance.removeAttribute("aria-hidden");
  }
  els.welcomeSpeciesSheet?.classList.add("hidden");
  els.welcomeNameSheet?.classList.add("hidden");
  selectWelcomeSpecies(WELCOME_SPECIES_DEFAULT);
  els.welcomeWalkLayer?.classList.add("hidden");
  els.welcomeWalkIntro?.classList.remove("is-hidden");
  els.welcomeRecordCard?.classList.remove("is-visible");
  els.welcomeNameForm?.reset();
  if (els.welcomeNameError) els.welcomeNameError.textContent = "";
  if (els.welcomeRecordLine) els.welcomeRecordLine.value = "";
  if (els.welcomeRecordPreviewNote) els.welcomeRecordPreviewNote.textContent = "";
  $$(".welcome-mood-choice").forEach((button) => button.classList.remove("is-selected"));
  if (els.welcomeKakaoButton) els.welcomeKakaoButton.disabled = false;
  setWelcomePlantActionVisible(true);

  // CSS 장면 애니메이션을 처음부터 다시 재생합니다.
  preview.classList.add("is-resetting");
  void preview.offsetWidth;
  preview.classList.remove("is-resetting");
}

function makeWelcomeArrivalActionable({ fastForward = false, source = "timer" } = {}) {
  const preview = els.welcomePreview;
  if (!preview || preview.classList.contains("is-seeded")) return;
  const wasFastForwarded = preview.classList.contains("is-arrival-fast-forward");
  preview.classList.add("is-arrival-action-ready");
  if (fastForward) preview.classList.add("is-arrival-fast-forward");

  // reveal 애니메이션의 forwards 값이 opacity를 계속 점유하면
  // 건너뛰기 버튼이 시작 버튼 위에 남을 수 있으므로 DOM 상태로도 확실히 닫습니다.
  if (els.welcomeArrivalAdvance) {
    els.welcomeArrivalAdvance.hidden = true;
    els.welcomeArrivalAdvance.disabled = true;
    els.welcomeArrivalAdvance.setAttribute("aria-hidden", "true");
  }

  if (welcomeArrivalActionTimer) {
    window.clearTimeout(welcomeArrivalActionTimer);
    welcomeArrivalActionTimer = null;
  }
  const userAdvanced = source === "advance_button" || source === "scene_tap";
  if (fastForward && !wasFastForwarded && userAdvanced && isLiveWelcomeOnboarding()) {
    trackTodayForestOperationalEvent("onboarding_arrival_advanced", { source });
  }
}

function scheduleWelcomeArrivalAction() {
  if (welcomeArrivalActionTimer) window.clearTimeout(welcomeArrivalActionTimer);
  const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  if (reducedMotion) {
    makeWelcomeArrivalActionable({ fastForward: true, source: "reduced_motion" });
    return;
  }
  welcomeArrivalActionTimer = window.setTimeout(() => {
    welcomeArrivalActionTimer = null;
    makeWelcomeArrivalActionable({ fastForward: true, source: "auto_ready" });
  }, 5200);
}

function welcomeArrivalCanAdvance() {
  const preview = els.welcomePreview;
  if (!preview || preview.classList.contains("is-seeded") || preview.classList.contains("is-arrival-fast-forward")) return false;
  return ["intro", ""].includes(preview.dataset.phase || "intro");
}

function claimWelcomeSandboxDiscovery() {
  if (!welcomeSandboxDiscoveryPending || !els.foundItemsLayer) return;
  welcomeSandboxDiscoveryPending = false;
  if (els.foundItemSparkle) els.foundItemSparkle.hidden = true;
  if (els.foundItemHint) els.foundItemHint.hidden = true;
  const itemId = "welcome-sandbox-pink-wildflower";
  els.foundItemsLayer.innerHTML = `
    <div class="found-item found-item-front_bed_left welcome-sandbox-found-item" data-found-item-id="${itemId}" aria-label="분홍 들꽃">
      <img src="assets/decorations/pink-wildflower-wc.webp" alt="" />
    </div>`;
  showFirstWalkCompletion({ foundItemId: itemId });
}

function openWelcomeNameSheet() {
  const preview = els.welcomePreview;
  if (!preview) return;
  preview.classList.add("is-naming");
  preview.dataset.phase = "name";
  els.welcomeNameSheet?.classList.remove("hidden");
  window.setTimeout(() => els.welcomeNameInput?.focus(), 180);
}

function startWelcomeFirstWalk(treeName) {
  const preview = els.welcomePreview;
  if (!preview) return;
  const safeName = String(treeName || "내 나무").trim() || "내 나무";
  welcomeTreeName = safeName;
  preview.classList.remove("is-naming");
  preview.classList.add("is-walk");
  preview.dataset.phase = "first-walk";
  els.welcomeNameSheet?.classList.add("hidden");
  els.welcomeWalkLayer?.classList.remove("hidden");
  if (els.welcomeWalkTreeName) els.welcomeWalkTreeName.textContent = safeName;
  els.welcomeWalkIntro?.classList.remove("is-hidden");
  els.welcomeRecordCard?.classList.remove("is-visible");

  welcomeWalkTimer = window.setTimeout(() => {
    els.welcomeWalkIntro?.classList.add("is-hidden");
    els.welcomeRecordCard?.classList.add("is-visible");
    preview.dataset.phase = "record";
    welcomeWalkTimer = null;
  }, 1150);
}

function prepareWelcomeSandboxGarden() {
  const app = els.gardenApp;
  if (!app) return;

  const treeName = welcomeTreeName || "내 나무";
  app.classList.remove("hidden");
  app.classList.add("welcome-sandbox-garden");

  // 실제 정원과 같은 DOM·CSS를 그대로 쓰되, 이 URL 안에서는 저장하지 않는 표시값만 넣습니다.
  if (els.accountName) els.accountName.textContent = `${treeName}의 정원`;
  els.accountButton?.setAttribute("aria-label", `${treeName}의 정원`);
  if (els.treeNameLabel) els.treeNameLabel.textContent = treeName;
  if (els.dayCount) els.dayCount.textContent = "마음 1일째";
  if (els.treeStageLabel) els.treeStageLabel.textContent = "처음 깨어난 새싹";
  if (els.treeImage) {
    renderGrowthTreeSprite(els.treeImage, 1);
    els.treeImage.alt = "아주 작은 새싹";
  }
  if (els.weatherIcon) els.weatherIcon.textContent = "☀️";
  if (els.weatherText) els.weatherText.textContent = "햇살이 포근하게 내려와요";
  if (els.friendCount) els.friendCount.textContent = "0명";
  if (els.visitorEmoji) els.visitorEmoji.textContent = "🌿";
  if (els.visitorName) els.visitorName.textContent = "숲이 조용히 숨을 고르고 있어요";
  if (els.visitorHint) els.visitorHint.textContent = "첫 마음이 나무 가까이에 내려앉았어요.";
  if (els.stageMessage) els.stageMessage.textContent = "첫 마음이 작은 나무가 되었어요.";
  if (els.nextVisitorText) els.nextVisitorText.textContent = "내일도 마음을 남기면 나무가 조금 더 자라요.";
  if (els.firstWalkTutorial) els.firstWalkTutorial.classList.add("hidden");
  if (els.gardenDecorateControls) els.gardenDecorateControls.hidden = false;

  // 미리보기에서도 실제 신규 계정과 같은 마지막 발견 단계를 거칩니다.
  welcomeSandboxDiscoveryPending = true;
  if (els.foundItemsLayer) els.foundItemsLayer.replaceChildren();
  if (els.foundItemSparkle) {
    els.foundItemSparkle.hidden = false;
    els.foundItemSparkle.disabled = false;
    els.foundItemSparkle.setAttribute("aria-label", "풀숲에서 반짝이는 작은 것 찾기");
  }
  if (els.foundItemHint) els.foundItemHint.hidden = false;

  // welcomePreview 모드에서는 일반 init()을 건너뛰므로, 실제 정원과 같은 좌표 비율만 직접 맞춥니다.
  // 도착 전환의 transform이 남아 있는 동안 fixed 안내광을 배치하면 데스크톱에서 앱 여백만큼 밀릴 수 있습니다.
  // 정원 도착 모션이 끝난 뒤 안내 좌표를 계산해 실제 반짝임 위에 정확히 올립니다.
  window.requestAnimationFrame(() => {
    syncGardenWorldScale();
    app.classList.add("is-welcome-garden-visible");
    // 미리보기에서는 로그인 전이라 DB 쓰기 없이, 고른 수종만 정원에 실제로 보이게 합니다.
    applyWelcomeSpeciesToGarden();
    const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    welcomeSandboxGuideTimer = window.setTimeout(() => {
      welcomeSandboxGuideTimer = null;
      syncGardenWorldScale();
      showFirstWalkTutorialScene("discovery", { animateGuide: false });
    }, reducedMotion ? 0 : 820);
  });
}

function finishWelcomeOnboarding() {
  const preview = els.welcomePreview;
  if (!preview || !currentUser) return;

  // 실제 저장이 끝난 뒤에만 화면을 넘깁니다. 정원은 아래에서 먼저 렌더링하고,
  // 손님맞이 장면은 기존 CSS 전환 시간만큼 부드럽게 사라집니다.
  welcomeFlowMode = "transitioning";
  trackTodayForestOperationalEvent("onboarding_garden_entered", { first_record_count: state.records?.length || 0 });
  preview.classList.add("is-leaving");
  preview.dataset.phase = "my-garden";
  renderAuthUI();
  renderAll();
  window.requestAnimationFrame(() => syncGardenWorldScale());
  // 온보딩에서 고른 첫 씨앗 수종을 실제 정원에 반영합니다.
  applyWelcomeSpeciesToGarden();

  window.setTimeout(async () => {
    if (welcomeFlowMode !== "transitioning") return;
    preview.classList.add("hidden");
    preview.classList.remove(
      "is-seeded", "is-seed-ready", "is-handoff", "is-choosing-species", "is-naming", "is-walk",
      "is-record-previewed", "is-tree-birth", "is-entering-garden", "is-leaving"
    );
    els.welcomeSpeciesSheet?.classList.add("hidden");
    els.welcomeNameSheet?.classList.add("hidden");
    els.welcomeWalkLayer?.classList.add("hidden");
    document.body.classList.remove("is-welcome-preview", "is-welcome-live-entry");
    welcomeFlowMode = "idle";
    renderAuthUI();
    renderAll();
    await previewFriendInviteFromUrl();
  }, 620);
}

function startWelcomeGardenTransition({ onboarding = isLiveWelcomeOnboarding() } = {}) {
  const preview = els.welcomePreview;
  if (!preview) return;

  // 기록 카드는 먼저 조용히 사라지고, 같은 자리에서 씨앗이 작은 나무로 자랍니다.
  els.welcomeRecordCard?.classList.remove("is-visible");
  preview.classList.remove("is-walk");
  preview.classList.add("is-tree-birth");
  preview.dataset.phase = "tree-birth";

  // 나무와 들꽃을 바라볼 틈을 준 뒤, 빛을 타고 실제 내 정원 UI가 드러납니다.
  welcomeGardenTransitionTimer = window.setTimeout(() => {
    preview.classList.add("is-entering-garden");
    preview.dataset.phase = "entering-garden";
    welcomeGardenTransitionTimer = null;
  }, 2450);

  welcomeGardenArrivalTimer = window.setTimeout(() => {
    if (onboarding) {
      finishWelcomeOnboarding();
    } else {
      prepareWelcomeSandboxGarden();
      preview.classList.add("is-leaving");
      preview.dataset.phase = "my-garden";
    }
    welcomeGardenArrivalTimer = null;
  }, 3050);
}

async function beginWelcomeKakaoLogin() {
  if (authBusy) return;

  const button = els.welcomeKakaoButton;
  const preview = els.welcomePreview;
  if (!button) return;

  // 로그인 전 친구 초대 링크가 있어도 기존 로그인 흐름처럼 세션에 보관합니다.
  const inviteToken = getInviteTokenFromUrl();
  if (inviteToken) {
    window.sessionStorage.setItem("todayforest_pending_friend_invite", inviteToken);
  }

  authBusy = true;
  const originalLabel = button.textContent;
  button.disabled = true;
  button.textContent = "카카오 로그인으로 이동 중이에요";

  // 손님맞이 검수 주소는 로그인 뒤에 남기지 않습니다.
  // OAuth가 끝나면 일반 DEV 초기화가 실행되어, 실제 계정 상태를 읽습니다.
  const redirectTo = `${window.location.origin}/`;
  const { error } = await supabase.auth.signInWithOAuth({
    provider: "kakao",
    options: { redirectTo },
  });

  if (!error) return;

  authBusy = false;
  button.disabled = false;
  button.textContent = originalLabel || "카카오로 내 숲 시작하기";
  if (els.welcomePreviewHandoff) {
    els.welcomePreviewHandoff.textContent = "카카오 로그인 준비 중 문제가 있었어요. 잠시 뒤 다시 눌러주세요.";
  }
  preview?.classList.add("is-handoff");
  console.error("TodayForest welcome Kakao login error:", error);
}

function startWelcomeOnboarding() {
  if (!isFirstGardenOnboardingRequired()) return false;
  if (!welcomeOnboardingAnalyticsStarted) {
    welcomeOnboardingAnalyticsStarted = true;
    trackTodayForestOperationalEvent("onboarding_started", { entry: "new_garden" });
  }
  initWelcomePreview({ onboarding: true });
  return true;
}

async function saveWelcomeOnboardingTreeName(treeName) {
  if (!isLiveWelcomeOnboarding() || !currentUser) return;

  const submitButton = els.welcomeNameForm?.querySelector('button[type="submit"]');
  const originalLabel = submitButton?.textContent || "이름 정하기";
  if (submitButton) {
    submitButton.disabled = true;
    submitButton.textContent = "나무 이름을 정하는 중이에요";
  }

  try {
    const { data, error } = await supabase.rpc("set_my_garden_tree_name", { p_tree_name: treeName });
    if (error) throw error;

    const row = normalizeRpcRow(data);
    state.treeName = row?.saved_tree_name || row?.tree_name || treeName;
    trackTodayForestOperationalEvent("onboarding_tree_named", { name_length: state.treeName.length });
    if (els.welcomeNameError) els.welcomeNameError.textContent = "";
    startWelcomeFirstWalk(state.treeName);
  } catch (error) {
    console.error("TodayForest welcome tree-name save error:", error);
    const detail = String(error?.message || "");
    if (detail.includes("TREE_NAME_ALREADY_SET") || detail.includes("TREE_NAME_LOCKED")) {
      try {
        await loadGardenState();
      } catch (loadError) {
        console.warn("TodayForest welcome tree-name refresh skipped:", loadError);
      }
      if (String(state.treeName || "").trim()) {
        startWelcomeFirstWalk(state.treeName);
        return;
      }
    }
    if (els.welcomeNameError) {
      els.welcomeNameError.textContent = detail.includes("set_my_garden_tree_name") || detail.includes("tree_name")
        ? "나무 이름 저장소를 준비하지 못했어요. 잠시 뒤 다시 시도해 주세요."
        : "이름을 정하지 못했어요. 잠시 뒤 다시 시도해 주세요.";
    }
  } finally {
    if (submitButton) {
      submitButton.disabled = false;
      submitButton.textContent = originalLabel;
    }
  }
}

function welcomeMoodToRecordMood(value) {
  return {
    "포근해요": "good",
    "평범해요": "calm",
    "조금 지쳐요": "tired",
  }[value] || "good";
}

async function saveWelcomeOnboardingFirstRecord() {
  if (!isLiveWelcomeOnboarding() || !currentUser) return;

  const oneLine = els.welcomeRecordLine?.value.trim() || "";
  if (!welcomeSelectedMood) {
    if (els.welcomeRecordPreviewNote) els.welcomeRecordPreviewNote.textContent = "오늘의 마음을 하나 골라주세요.";
    return;
  }
  if (!oneLine) {
    if (els.welcomeRecordPreviewNote) els.welcomeRecordPreviewNote.textContent = "오늘을 한 줄로 남겨주세요.";
    els.welcomeRecordLine?.focus();
    return;
  }

  const button = els.welcomeRecordSave;
  const originalLabel = button?.textContent || "내 마음 심기";
  if (button) {
    button.disabled = true;
    button.textContent = "첫 마음을 심는 중이에요";
  }

  try {
    const { error } = await supabase.rpc("save_garden_record", {
      p_mood: welcomeMoodToRecordMood(welcomeSelectedMood),
      p_one_line: oneLine,
      p_detail: null,
    });
    if (error) throw error;

    await loadGardenState();
    window.dispatchEvent(new CustomEvent("todayforest:garden-record-saved"));

    trackTodayForestOperationalEvent("garden_mood_saved", {
      mood: welcomeMoodToRecordMood(welcomeSelectedMood),
      detail_added: "no",
    });
    trackTodayForestOperationalEvent("onboarding_first_record_saved", {
      mood: welcomeMoodToRecordMood(welcomeSelectedMood),
      line_length: oneLine.length,
    });
    if (els.welcomeRecordPreviewNote) els.welcomeRecordPreviewNote.textContent = "";
    els.welcomePreview?.classList.add("is-record-previewed");
    els.welcomePreview.dataset.phase = "recorded";
    window.setTimeout(() => startWelcomeGardenTransition({ onboarding: true }), 300);
  } catch (error) {
    console.error("TodayForest welcome first-record save error:", error);
    const detail = String(error?.message || "");
    if (detail.includes("TODAY_RECORD_ALREADY_SAVED")) {
      try {
        await loadGardenState();
      } catch (loadError) {
        console.warn("TodayForest welcome first-record refresh skipped:", loadError);
      }
      startWelcomeGardenTransition({ onboarding: true });
      return;
    }
    if (els.welcomeRecordPreviewNote) {
      els.welcomeRecordPreviewNote.textContent = databaseErrorMessage(error);
    }
  } finally {
    if (button) {
      button.disabled = false;
      button.textContent = originalLabel;
    }
  }
}

function initWelcomePreview({ liveEntry = false, onboarding = false } = {}) {
  const preview = els.welcomePreview;
  if (!preview) return;

  // welcomePreview=1은 검수 전용, onboarding은 로그인 뒤 신규 계정의 실제 첫 나무 흐름입니다.
  welcomeFlowMode = onboarding ? "onboarding" : "preview";
  document.body.classList.add("is-welcome-preview");
  document.body.classList.toggle("is-welcome-live-entry", liveEntry);
  preview.classList.remove("hidden");
  els.publicHome?.classList.add("hidden");
  els.authScreen?.classList.add("hidden");
  els.gardenApp?.classList.add("hidden");

  const nameCopy = preview.querySelector(".welcome-sheet-copy");
  if (onboarding) {
    if (els.welcomeKakaoButton) els.welcomeKakaoButton.textContent = "내 나무 고르기";
    if (els.welcomePreviewHandoff) els.welcomePreviewHandoff.classList.add("hidden");
    if (nameCopy) nameCopy.textContent = "한 번 정한 나무 이름은 바꿀 수 없어요.";
  } else {
    // welcomePreview는 로그인 버튼에서 멈추지 않고 실제 신규 흐름 전체를 안전하게 검수합니다.
    if (els.welcomeKakaoButton) els.welcomeKakaoButton.textContent = "내 나무 고르기";
    els.welcomePreviewHandoff?.classList.add("hidden");
    if (nameCopy) nameCopy.textContent = "한 번 정한 나무 이름은 바꿀 수 없어요.";
  }
  if (preview.dataset.previewMode === "still") return;

  resetWelcomePreview();
  scheduleWelcomeArrivalAction();
  if (welcomeHandlersBound) return;
  welcomeHandlersBound = true;

  els.welcomeArrivalAdvance?.addEventListener("click", () => {
    if (!welcomeArrivalCanAdvance()) return;
    makeWelcomeArrivalActionable({ fastForward: true, source: "advance_button" });
    els.welcomePlantButton?.focus();
  });

  preview.addEventListener("pointerup", (event) => {
    if (!welcomeArrivalCanAdvance()) return;
    if (event.target?.closest?.("button, input, textarea, form")) return;
    makeWelcomeArrivalActionable({ fastForward: true, source: "scene_tap" });
  });

  els.welcomePlantButton?.addEventListener("click", () => {
    if (preview.classList.contains("is-seeded")) return;
    if (isLiveWelcomeOnboarding()) {
      trackTodayForestOperationalEvent("onboarding_seed_planted", { source: "welcome_button" });
    }
    // 도착 단계의 강제 노출 클래스를 제거해야 시작 버튼의 reveal 애니메이션이
    // 이후 나무 탄생 장면까지 남아 문구를 가리지 않습니다.
    preview.classList.remove("is-arrival-action-ready", "is-arrival-fast-forward");
    preview.classList.add("is-seeded");
    preview.dataset.phase = "seed";
    if (welcomePlantActionHideTimer) window.clearTimeout(welcomePlantActionHideTimer);
    welcomePlantActionHideTimer = window.setTimeout(() => {
      welcomePlantActionHideTimer = null;
      setWelcomePlantActionVisible(false);
    }, 380);
    welcomeSeedTimer = window.setTimeout(() => {
      preview.classList.add("is-seed-ready");
      preview.dataset.phase = "seed-ready";
      welcomeSeedTimer = null;
    }, 1450);
  });

  els.welcomeKakaoButton?.addEventListener("click", () => {
    // 실제 신규 계정과 welcomePreview 모두 같은 수종 고르기 → 이름 → 첫 마음 흐름으로 이어집니다.
    // preview는 DB를 쓰지 않고, onboarding만 저장 RPC를 사용합니다.
    openWelcomeSpeciesSheet();
  });

  els.welcomeSpeciesSheet?.addEventListener("click", (event) => {
    const option = event.target?.closest?.("[data-welcome-species]");
    if (!option) return;
    selectWelcomeSpecies(option.dataset.welcomeSpecies);
  });

  els.welcomeSpeciesConfirm?.addEventListener("click", () => {
    confirmWelcomeSpecies();
  });

  els.welcomeNameForm?.addEventListener("submit", (event) => {
    event.preventDefault();
    const treeName = els.welcomeNameInput?.value.trim() || "";
    if (!treeName) {
      if (els.welcomeNameError) els.welcomeNameError.textContent = "나무 이름을 한 글자 이상 적어주세요.";
      els.welcomeNameInput?.focus();
      return;
    }
    if (els.welcomeNameError) els.welcomeNameError.textContent = "";
    if (isLiveWelcomeOnboarding()) {
      void saveWelcomeOnboardingTreeName(treeName);
      return;
    }
    startWelcomeFirstWalk(treeName);
  });

  $$(".welcome-mood-choice").forEach((button) => {
    button.addEventListener("click", () => {
      welcomeSelectedMood = button.dataset.welcomeMood || "";
      $$(".welcome-mood-choice").forEach((choice) => choice.classList.toggle("is-selected", choice === button));
      if (els.welcomeRecordPreviewNote) els.welcomeRecordPreviewNote.textContent = "";
    });
  });

  els.welcomeRecordSave?.addEventListener("click", () => {
    if (isLiveWelcomeOnboarding()) {
      void saveWelcomeOnboardingFirstRecord();
      return;
    }
    if (!welcomeSelectedMood) {
      if (els.welcomeRecordPreviewNote) els.welcomeRecordPreviewNote.textContent = "오늘의 마음을 하나 골라주세요.";
      return;
    }
    const previewLine = els.welcomeRecordLine?.value.trim() || "";
    if (!previewLine) {
      if (els.welcomeRecordPreviewNote) els.welcomeRecordPreviewNote.textContent = "오늘을 한 줄로 남겨주세요.";
      els.welcomeRecordLine?.focus();
      return;
    }
    // 검수 화면에서는 실제 기록 저장 없이 장면만 이어집니다.
    preview.classList.add("is-record-previewed");
    preview.dataset.phase = "recorded";
    if (els.welcomeRecordPreviewNote) els.welcomeRecordPreviewNote.textContent = "";
    window.setTimeout(() => startWelcomeGardenTransition({ onboarding: false }), 300);
  });

  els.foundItemSparkle?.addEventListener("click", () => {
    if (!welcomeSandboxDiscoveryPending) return;
    claimWelcomeSandboxDiscovery();
  });

}

async function init() {
  // 명시적인 ?welcomePreview=1은 언제나 DB와 분리된 검수 전용 화면입니다.
  if (isWelcomePreviewMode()) {
    initWelcomePreview({ liveEntry: false });
    return;
  }

  registerPwaServiceWorker();
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredInstallPrompt = event;
    updateInstallCard();
  });
  window.addEventListener("appinstalled", () => {
    window.localStorage.setItem(pwaStorageKey(PWA_INSTALL_COMPLETE_STORAGE_PREFIX), "1");
    deferredInstallPrompt = null;
    updateInstallCard();
  });
  bindEvents();
  // 정원 분위기(아침·낮·노을·밤)는 1분마다 시간대를 다시 확인해 자정이나 해 질 무렵에 자연스럽게 이어집니다.
  window.setInterval(() => {
    if (!document.hidden) applyGardenTimeAtmosphere(els.gardenStage);
  }, 60000);
  setupGardenWorldSizing();
  setupFriendGardenWorldSizing();
  renderFeedbackCategorySelection();
  try {
    await handleOAuthCallback();
    await syncSession();
  } catch (error) {
    console.error("TodayForest initial session load failed:", error);
    publicEntryView = "auth";
    authLoadFailed = Boolean(currentUser);
    renderAuthUI();
    setAuthError("연결이 잠시 원활하지 않아요. 잠시 후 다시 시도해 주세요.", { retry: () => window.location.reload() });
    return;
  }

  // 로그인 전에는 공통 로그인 화면을 먼저 보여줍니다.
  // 손님맞이 장면은 로그인 후, 내 나무가 없는 신규 계정 전용으로 연결할 예정입니다.
  if (!currentUser) {
    renderAuthUI();
    if (beanShopPreviewMode) {
      // ?shopPreview=1: DB 쓰기 없이 숲콩 상점 미리보기만 연출합니다(가짜 잔액 28 · 구매/찜은 체험만).
      startGuestPreview({ openSheet: false });
      startBeanShopPreview();
      return;
    }
    if (mannequinPreviewMode) {
      // ?mannequinPreview=1: DB 쓰기 없이 2단계 전시대 미리보기만 연출합니다(예시 전시 3칸·편집 시트·방문 카드 체험).
      startGuestPreview({ openSheet: false });
      startMannequinPreview();
      return;
    }
    if (guestPreviewRequestedFromUrl()) {
      startGuestPreview({ openSheet: true });
    }
    return;
  }

  // 공유 카드 소개 주소로 들어온 기존 사용자는 공개 화면을 거치지 않고 자신의 정원으로 돌아옵니다.
  clearSharedMemoryEntryFlag();

  // 전체 정원 데이터는 주기적으로 다시 읽지 않습니다.
  // 편지 배송 상태는 편지함을 열었을 때만 refreshLettersWhileOpen()이 갱신합니다.

  supabase.auth.onAuthStateChange(async (_event, session) => {
    const nextUser = session?.user || null;
    const changedUser = nextUser?.id !== currentUser?.id;
    currentUser = nextUser;

    if (currentUser && changedUser) {
      clearAnimalVisitArrivalTimer();
      activeAnimalVisit = null;
      activeAnimalV2Visits = [];
      selectedAnimalV2VisitId = "";
      closeAnimalEncounterCard();
      state = cloneDefault();
      gardenSecondaryLoadedForUser = "";
      selectedMoods = [];
      selectedLetterRecipientId = "";
      invitePreviewHandled = false;
      renderAuthUI();
      renderAll();
      await hydrateGardenForCurrentUser();
      publishGardenSessionReady("auth-state-hydrated");
      return;
    }

    if (!currentUser) {
      publicEntryView = sharedMemoryEntryRequested() ? "shared-memory" : "home";
      stopLettersAutoRefresh();
      configureRetentionWindPolling();
      state = cloneDefault();
      gardenSecondaryLoadedForUser = "";
      resetWelcomeOnboardingSurface();
    }
    renderAuthUI();
    if (currentUser) {
      renderAll();
      publishGardenSessionReady("auth-state-rendered");
      // INITIAL_SESSION 이벤트가 마지막에 내 정원을 다시 보이게 할 수 있습니다.
      // 주소에 공유나무가 있으면 렌더링 뒤 공유나무 화면을 최종 화면으로 복원합니다.
      restoreSharedTreeFromUrl();
    }
  });
}

init();
