// TODAYFOREST FOREST BEAN SHOP V1 (2027-01-01)
// 🫘 숲콩 상점 카탈로그와 화면 문구 계산을 앱 본체(app.js)에서 분리합니다.
// 가격의 진실은 서버(public.garden_shop_items.price_beans)이며, 아래 fallbackPrice 는
//   - SQL 적용 전(상점 준비 중) 미리보기 카탈로그
//   - ?shopPreview=1 미리보기
// 에서만 쓰입니다. 서버 가격을 읽은 뒤에는 언제나 서버 가격이 우선합니다.
//
// 숲콩은 기존 블로그 작업실 포인트(P)·숲의 기념 조각(localStorage)과 저장소가 완전히 다릅니다.
//   서버: garden_bean_wallet · garden_bean_ledger · garden_shop_items · garden_shop_purchases · garden_shop_wishes
//   지급/구매 RPC: docs/database/SQL_BEAN_SHOP_V1.sql

export const BEAN_SHOP_EXCHANGE_BEANS = 3;
export const BEAN_SHOP_DAILY_RECORD_BEANS = 10;
export const BEAN_SHOP_MILESTONE_BONUSES = Object.freeze([
  Object.freeze({ days: 3, amount: 15 }),
  Object.freeze({ days: 7, amount: 25 }),
  Object.freeze({ days: 14, amount: 40 }),
  Object.freeze({ days: 30, amount: 80 }),
]);
export const BEAN_SHOP_CHEERS_DAILY_LIMIT = 5;
export const BEAN_SHOP_PREVIEW_BALANCE = 28;
export const BEAN_SHOP_PREVIEW_WISH = "shop_birch_tea_table";

export const BEAN_SHOP_CATEGORY_LABELS = Object.freeze({
  all: "전체",
  small: "소품",
  furniture: "가구",
  special: "특별장식",
  display: "전시대",
});

export const BEAN_SHOP_CATEGORY_ORDER = Object.freeze(["all", "small", "furniture", "special", "display"]);

// 1단계 상점 오픈 10종 (합계 530 숲콩) — 설계안 §4.2 와 같은 item_key·가격·분류입니다.
export const BEAN_SHOP_CATALOG = Object.freeze([
  Object.freeze({
    itemKey: "shop_pinecone_candle",
    name: "솔방울 촛불",
    detail: "솔방울에 스며든 작은 촛불이 저녁 정원을 포근하게 밝혀요.",
    asset: "assets/decorations/shop-pinecone-candle-wc.webp",
    category: "small",
    fallbackPrice: 10,
    sortOrder: 10,
  }),
  Object.freeze({
    itemKey: "shop_watering_can",
    name: "청록 물뿌리개",
    detail: "청록빛 물뿌리개가 흙 속 새순을 반갑게 맞아요.",
    asset: "assets/decorations/shop-watering-can-wc.webp",
    category: "small",
    fallbackPrice: 15,
    sortOrder: 20,
  }),
  Object.freeze({
    itemKey: "shop_bird_bath",
    name: "참새 목욕 그릇",
    detail: "작은 참새가 날개를 적시는 동그란 목욕 그릇이에요.",
    asset: "assets/decorations/shop-bird-bath-wc.webp",
    category: "small",
    fallbackPrice: 20,
    sortOrder: 30,
  }),
  Object.freeze({
    itemKey: "shop_swing_bench",
    name: "그네 나무 벤치",
    detail: "나뭇가지에 매달린 그네 벤치에서 바람을 타고 살랑 쉬어가요.",
    asset: "assets/decorations/shop-swing-bench-wc.webp",
    category: "furniture",
    fallbackPrice: 30,
    sortOrder: 40,
  }),
  Object.freeze({
    itemKey: "shop_birch_tea_table",
    name: "자작나무 티 테이블",
    detail: "자작나무 테이블 위에 따뜻한 찻잔을 올려 두고 싶어요.",
    asset: "assets/decorations/shop-birch-tea-table-wc.webp",
    category: "furniture",
    fallbackPrice: 40,
    sortOrder: 50,
  }),
  Object.freeze({
    itemKey: "shop_straw_parasol",
    name: "밀짚 파라솔",
    detail: "밀짚 우산이 내려 주는 햇살 그늘에서 책 한 장을 펼쳐요.",
    asset: "assets/decorations/shop-straw-parasol-wc.webp",
    category: "furniture",
    fallbackPrice: 55,
    sortOrder: 60,
  }),
  Object.freeze({
    itemKey: "shop_rope_hammock",
    name: "나무 그늘 해먹",
    detail: "나무 그늘에 매달린 해먹에서 오후가 천천히 흘러가요.",
    asset: "assets/decorations/shop-rope-hammock-wc.webp",
    category: "furniture",
    fallbackPrice: 60,
    sortOrder: 70,
  }),
  Object.freeze({
    itemKey: "shop_moss_arch_gate",
    name: "이끼 달빛 아치문",
    detail: "이끼가 내려앉은 아치문을 지나면 달빛이 반짝이는 작은 정원이 펼쳐져요.",
    asset: "assets/decorations/shop-moss-arch-gate-wc.webp",
    category: "special",
    fallbackPrice: 80,
    sortOrder: 80,
  }),
  Object.freeze({
    itemKey: "shop_pond_bridge",
    name: "작은 연못과 나뭇다리",
    detail: "잔잔한 연못 위로 작은 나뭇다리가 놓여 물결이 반짝여요.",
    asset: "assets/decorations/shop-pond-bridge-wc.webp",
    category: "special",
    fallbackPrice: 100,
    sortOrder: 90,
  }),
  Object.freeze({
    itemKey: "shop_glass_greenhouse",
    name: "작은 유리 온실",
    detail: "햇살이 유리 너머로 스며드는 작은 온실에서 사계절 새싹이 자라요.",
    asset: "assets/decorations/shop-glass-greenhouse-wc.webp",
    category: "special",
    fallbackPrice: 120,
    sortOrder: 100,
  }),
]);

export function beanShopItemByKey(itemKey) {
  return BEAN_SHOP_CATALOG.find((item) => item.itemKey === itemKey) || null;
}

// app.js foundItemCatalog 에 펼칠 메타데이터 (상점 아이템도 일반 장식과 같은 배치·보관·조합 밖 흐름을 씀)
export function beanShopDecorationCatalog() {
  return Object.fromEntries(
    BEAN_SHOP_CATALOG.map((item) => [item.itemKey, {
      name: item.name,
      detail: item.detail,
      asset: item.asset,
      isShopItem: true,
      shopCategory: item.category,
      fallbackPrice: item.fallbackPrice,
    }])
  );
}

function normalizeServerItems(serverItems) {
  if (!serverItems) return {};
  if (Array.isArray(serverItems)) {
    return Object.fromEntries(serverItems
      .filter((row) => row && row.item_key)
      .map((row) => [row.item_key, {
        itemKey: row.item_key,
        priceBeans: Number(row.price_beans),
        category: row.category,
        sortOrder: Number(row.sort_order),
        isActive: row.is_active !== false,
        availableFrom: row.available_from || "",
        availableUntil: row.available_until || "",
      }]));
  }
  return serverItems;
}

function serverItemActiveOn(item, todayKey) {
  if (!item) return false;
  if (item.isActive === false) return false;
  if (item.availableFrom && todayKey && item.availableFrom > todayKey) return false;
  if (item.availableUntil && todayKey && item.availableUntil < todayKey) return false;
  return true;
}

// 상점에 실제로 보여 줄 아이템 목록을 만듭니다.
// - serverReady=true: 운영 DB의 garden_shop_items 가 진실(가격·분류·판매 기간·활성). 카탈로그에 없는 키는 무시.
// - serverReady=false(준비 중·미리보기): 클라이언트 카탈로그와 fallbackPrice 로 구경만.
export function beanShopEffectiveItems({
  serverReady = false,
  serverItems = null,
  today = "",
} = {}) {
  const serverMap = normalizeServerItems(serverItems);
  const list = [];
  BEAN_SHOP_CATALOG.forEach((item) => {
    if (serverReady) {
      const serverItem = serverMap[item.itemKey];
      if (!serverItemActiveOn(serverItem, today)) return;
      const price = Number(serverItem.priceBeans);
      const category = BEAN_SHOP_CATEGORY_LABELS[serverItem.category] ? serverItem.category : item.category;
      list.push({
        ...item,
        priceBeans: Number.isFinite(price) && price > 0 ? Math.round(price) : item.fallbackPrice,
        category,
        sortOrder: Number.isFinite(serverItem.sortOrder) ? serverItem.sortOrder : item.sortOrder,
      });
      return;
    }
    list.push({ ...item, priceBeans: item.fallbackPrice });
  });
  return list.sort((a, b) => Number(a.sortOrder || 0) - Number(b.sortOrder || 0));
}

// 카테고리 칩: 실제로 아이템이 있는 분류만 (1단계에는 전시대 상품이 없어 자동으로 빠짐)
export function beanShopCategories(items = BEAN_SHOP_CATALOG) {
  const present = new Set((items || []).map((item) => item.category));
  const keys = BEAN_SHOP_CATEGORY_ORDER.filter((key) => key === "all" || present.has(key));
  return keys.map((key) => ({ key, label: BEAN_SHOP_CATEGORY_LABELS[key] || key }));
}

export function beanShopFilterItems(items = [], category = "all") {
  if (!category || category === "all") return items.slice();
  return items.filter((item) => item.category === category);
}

// 가격은 서버 아이템이 있으면 서버 가격, 없으면 카탈로그 기본 가격입니다.
export function beanShopPriceFor(itemKey, { serverReady = false, serverItems = null } = {}) {
  const catalogItem = beanShopItemByKey(itemKey);
  if (serverReady) {
    const serverMap = normalizeServerItems(serverItems);
    const price = Number(serverMap[itemKey]?.priceBeans);
    if (Number.isFinite(price) && price > 0) return Math.round(price);
  }
  return catalogItem ? catalogItem.fallbackPrice : 0;
}

// 정원 상단 목표 찜 칩 문구 (설계안 §5.3)
export function beanShopWishChipCopy({ name = "", price = 0, balance = 0 } = {}) {
  const itemName = String(name || "").trim();
  const itemPrice = Math.max(0, Math.round(Number(price) || 0));
  const current = Math.max(0, Math.round(Number(balance) || 0));
  if (!itemName || itemPrice <= 0) {
    return { state: "none", text: "", progress: 0 };
  }
  if (current >= itemPrice) {
    return {
      state: "affordable",
      text: `🎯 ${itemName} · 지금 살 수 있어요!`,
      progress: 1,
    };
  }
  return {
    state: "saving",
    text: `🎯 ${itemName}까지 숲콩 ${itemPrice - current}개 남았어요`,
    progress: Math.max(0, Math.min(1, current / itemPrice)),
  };
}

// 상점 카드 상태 배지 (설계안 §5.2)
export function beanShopCardStatus({
  price = 0,
  balance = 0,
  ownedCount = 0,
  serverReady = true,
  preview = false,
} = {}) {
  const itemPrice = Math.max(0, Math.round(Number(price) || 0));
  const current = Math.max(0, Math.round(Number(balance) || 0));
  const owned = Math.max(0, Math.round(Number(ownedCount) || 0));
  if (!serverReady && !preview) {
    return { state: "pending", label: "미리보기", shortfall: Math.max(0, itemPrice - current), ownedLabel: owned ? `보유 ${owned}` : "" };
  }
  if (current >= itemPrice) {
    return { state: "affordable", label: "살 수 있어요", shortfall: 0, ownedLabel: owned ? `보유 ${owned}` : "" };
  }
  return { state: "short", label: `${itemPrice - current}개 더`, shortfall: itemPrice - current, ownedLabel: owned ? `보유 ${owned}` : "" };
}

// 미리보기 패널의 잔액 요약 — "🫘 40 · 지금 42 · 사고 나면 2"
export function beanShopPreviewPriceLine({ price = 0, balance = 0 } = {}) {
  const itemPrice = Math.max(0, Math.round(Number(price) || 0));
  const current = Math.max(0, Math.round(Number(balance) || 0));
  if (current >= itemPrice) {
    return `🫘 ${itemPrice} · 지금 ${current} · 사고 나면 ${current - itemPrice}`;
  }
  return `🫘 ${itemPrice} · 지금 ${current} · ${itemPrice - current}개 더 모으면 살 수 있어요`;
}

export function beanShopShortfallText(shortfall = 0) {
  const need = Math.max(0, Math.round(Number(shortfall) || 0));
  return need > 0 ? `숲콩 ${need}개 더 모으면 살 수 있어요` : "";
}

// 구매 확인 모달의 안내 문장
export function beanShopConfirmCopy({ name = "", price = 0, balance = 0 } = {}) {
  const itemPrice = Math.max(0, Math.round(Number(price) || 0));
  const current = Math.max(0, Math.round(Number(balance) || 0));
  return {
    title: "이 장식을 살까요?",
    detail: `숲콩 ${itemPrice}개를 사용해요 · 지금 ${current} → 사고 나면 ${Math.max(0, current - itemPrice)}`,
    button: `🫘 ${itemPrice}에 사기`,
    itemName: String(name || "").trim(),
  };
}

// 중복 기본장식 → 숲콩 교환 문구
export function beanShopExchangeCopy(itemName = "") {
  const name = String(itemName || "").trim() || "장식";
  return {
    button: `🫘 1개를 숲콩으로 바꾸기 (+${BEAN_SHOP_EXCHANGE_BEANS})`,
    confirm: `${name} 1개를 숲콩 ${BEAN_SHOP_EXCHANGE_BEANS}개로 바꿀까요? 조합 재료로는 못 쓰게 돼요.`,
  };
}

// ?shopPreview=1 미리보기 지갑·찜 상태 (DB 쓰기 없음)
export function beanShopPreviewState() {
  const items = {};
  BEAN_SHOP_CATALOG.forEach((item) => {
    items[item.itemKey] = {
      itemKey: item.itemKey,
      priceBeans: item.fallbackPrice,
      category: item.category,
      sortOrder: item.sortOrder,
      isActive: true,
      availableFrom: "",
      availableUntil: "",
    };
  });
  return {
    ready: true,
    preview: true,
    wallet: { balance: BEAN_SHOP_PREVIEW_BALANCE, lifetimeEarned: 170, lifetimeSpent: 0 },
    items,
    wish: BEAN_SHOP_PREVIEW_WISH,
    today: { dailyRecordClaimed: false, cheersAwarded: 0, cheersLimit: BEAN_SHOP_CHEERS_DAILY_LIMIT },
  };
}
