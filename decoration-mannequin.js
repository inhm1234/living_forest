// TODAYFOREST MANNEQUIN DISPLAY V1 (2027-01-01)
// 🪆 정원 마네킹 전시대(2단계) — 정원 오른쪽 위 전시대 · 편집 시트 · 모두의 숲 「전시 코너」 카드의
//    순수 계산과 화면 문구를 app.js / forest-world.js 에서 함께 쓰도록 분리합니다.
//
// 저장소: public.garden_mannequin_displays · public.garden_mannequin_cheers
// RPC   : docs/database/SQL_MANNEQUIN_DISPLAY_V1.sql
//   · get_my_garden_mannequin_v1(p_slot_index)            내 전시대 조회 (준비 완료 판정)
//   · set_my_garden_mannequin_v1(...)                     전시 저장 (최대 3칸 · 메모 40자 · 공개 토글)
//   · get_public_garden_mannequin_v1(p_owner_user_id, p_slot_index)  공개 전시 조회 (anon)
//   · cheer_garden_mannequin_v1(p_owner_user_id, p_slot_index)       💛 응원 (하루 1회 · 서로 숲콩 +1)
//
// · 이 파일은 localStorage · 블로그 포인트 · 일기 본문을 전혀 다루지 않습니다.
// · 전시 카드에는 제목·메모(40자)·장식 3칸·받은 응원 수만 들어갑니다.

export const MANNEQUIN_SLOT_MAX = 3;
export const MANNEQUIN_TITLE_MAX = 24;
export const MANNEQUIN_MEMO_MAX = 40;
export const MANNEQUIN_DAILY_CHEER_LIMIT = 5;
export const MANNEQUIN_TRAVELER_ASSET = "assets/world3d/v1/character_traveler.webp";
export const MANNEQUIN_DEFAULT_FRAME = "wood";
export const MANNEQUIN_PENDING_TEXT = "전시 코너 준비 중이에요";
export const MANNEQUIN_EMPTY_TEXT = "아직 전시가 비어 있어요 · 아끼는 장식 3개를 올려 보세요";

// ?mannequinPreview=1 미리보기에서 보여 주는 예시 전시 (DB 쓰기 0)
export const MANNEQUIN_PREVIEW_DISPLAY = Object.freeze({
  slotIndex: 1,
  title: "작은 겨울 전시",
  memo: "겨울 저녁, 촛불과 반딧불을 모아 두었어요.",
  itemKeys: Object.freeze(["shop_pinecone_candle", "crafted_firefly_lantern", "acorn_mug"]),
  frameKey: MANNEQUIN_DEFAULT_FRAME,
  isPublic: true,
  cheerCount: 12,
  isSelf: false,
  myCheeredToday: false,
});

// 미리보기 편집 시트에서 "내가 가진 장식"으로 보여 줄 예시 목록 (실제 보유 장식 대신 체험용)
export const MANNEQUIN_PREVIEW_OWNED_ITEM_KEYS = Object.freeze([
  "acorn_mug",
  "mini_bench",
  "stone_stepping",
  "paper_windmill",
  "pink_wildflower",
  "firefly_jar",
  "crafted_firefly_lantern",
  "crafted_forest_mailbox",
  "shop_pinecone_candle",
  "shop_birch_tea_table",
  "shop_glass_greenhouse",
]);

export function escapeMannequinHtml(value) {
  return String(value == null ? "" : value).replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[ch]));
}

export function mannequinPreviewDisplay() {
  return {
    ...MANNEQUIN_PREVIEW_DISPLAY,
    itemKeys: [...MANNEQUIN_PREVIEW_DISPLAY.itemKeys],
  };
}

function safeItemKeys(value) {
  const list = Array.isArray(value) ? value : [];
  const out = [];
  list.forEach((raw) => {
    const key = String(raw == null ? "" : raw).trim();
    if (!key || out.includes(key)) return;
    if (out.length >= MANNEQUIN_SLOT_MAX) return;
    out.push(key);
  });
  return out;
}

// 서버 응답(snake_case)·미리보기(camelCase) 모두 같은 모양으로 정리합니다.
export function normalizeMannequinDisplay(raw) {
  if (!raw || typeof raw !== "object") return null;
  const itemKeys = safeItemKeys(raw.item_keys ?? raw.itemKeys ?? []);
  const memo = String(raw.memo == null ? "" : raw.memo).slice(0, MANNEQUIN_MEMO_MAX);
  const title = String(raw.title == null ? "" : raw.title).slice(0, MANNEQUIN_TITLE_MAX);
  const cheerCount = Math.max(0, Math.round(Number(raw.cheer_count ?? raw.cheerCount) || 0));
  const isPublic = raw.is_public ?? raw.isPublic;
  const isSelf = raw.is_self ?? raw.isSelf;
  const myCheeredToday = raw.my_cheered_today ?? raw.myCheeredToday;
  return {
    slotIndex: Math.min(3, Math.max(1, Math.round(Number(raw.slot_index ?? raw.slotIndex) || 1))),
    title,
    memo,
    itemKeys,
    frameKey: String(raw.frame_key ?? raw.frameKey ?? MANNEQUIN_DEFAULT_FRAME) || MANNEQUIN_DEFAULT_FRAME,
    isPublic: isPublic !== false,
    cheerCount,
    isSelf: Boolean(isSelf),
    myCheeredToday: Boolean(myCheeredToday),
    updatedAt: raw.updated_at ?? raw.updatedAt ?? "",
  };
}

// 전시가 "비어 있음"인지 — 장식·메모·제목이 모두 없을 때
export function mannequinDisplayIsEmpty(display) {
  if (!display) return true;
  return !(display.itemKeys || []).length && !String(display.memo || "").trim() && !String(display.title || "").trim();
}

export function mannequinDraftFromDisplay(display) {
  const normalized = normalizeMannequinDisplay(display);
  if (!normalized) {
    return { title: "", memo: "", itemKeys: [], isPublic: true, frameKey: MANNEQUIN_DEFAULT_FRAME };
  }
  return {
    title: normalized.title,
    memo: normalized.memo,
    itemKeys: normalized.itemKeys.slice(0, MANNEQUIN_SLOT_MAX),
    isPublic: normalized.isPublic,
    frameKey: normalized.frameKey,
  };
}

export function mannequinTrimMemo(text) {
  return String(text == null ? "" : text).slice(0, MANNEQUIN_MEMO_MAX);
}

export function mannequinMemoCounter(text) {
  return `${mannequinTrimMemo(text).length}/${MANNEQUIN_MEMO_MAX}`;
}

// 칸 선택 토글: 이미 고른 장식이면 빼고, 아니면 빈 칸에 더합니다(최대 3칸 · 같은 장식 한 번만).
export function mannequinToggleItem(keys, itemKey, max = MANNEQUIN_SLOT_MAX) {
  const current = safeItemKeys(keys).filter((key) => key);
  const target = String(itemKey || "").trim();
  if (!target) return { keys: current, changed: false, reason: "empty" };
  if (current.includes(target)) {
    return { keys: current.filter((key) => key !== target), changed: true, reason: "removed" };
  }
  if (current.length >= max) {
    return { keys: current, changed: false, reason: "full" };
  }
  return { keys: [...current, target], changed: true, reason: "added" };
}

// 보유 장식 메타(app.js foundItemCatalog / forest-world.js DECORATIONS)에서 전시 칸 목록을 만듭니다.
export function mannequinItemsFor(display, catalog) {
  const keys = safeItemKeys(display?.itemKeys || []);
  const map = catalog || {};
  return keys.map((itemKey) => {
    const meta = map[itemKey] || null;
    return {
      itemKey,
      name: String(meta?.name || itemKey),
      asset: String(meta?.asset || ""),
    };
  });
}

export function mannequinCheerButtonLabel({ isSelf = false, myCheeredToday = false, loggedIn = true } = {}) {
  if (isSelf) return "내 전시";
  if (!loggedIn) return "💛 응원 남기기 (로그인 필요)";
  if (myCheeredToday) return "💛 오늘 응원했어요";
  return "💛 응원 남기기";
}

export function mannequinCornerTitle(ownerName = "") {
  const name = String(ownerName || "").trim() || "이웃";
  return `${name}의 전시 코너`;
}

// 💛 응원 결과 토스트 문구 — "따뜻한 응원을 남겼어요 · 💛 13 · 🫘 숲콩 +1 (오늘 3/5)"
export function mannequinCheerToastCopy({ added = false, cheerCount = 0, awarded = 0, todayAwarded = 0, dailyLimit = MANNEQUIN_DAILY_CHEER_LIMIT } = {}) {
  const count = Math.max(0, Math.round(Number(cheerCount) || 0));
  if (!added) return "오늘은 이미 이 전시에 응원을 남겼어요 💛";
  const gain = Math.max(0, Math.round(Number(awarded) || 0));
  const today = Math.max(0, Math.round(Number(todayAwarded) || 0));
  const limit = Math.max(1, Math.round(Number(dailyLimit) || MANNEQUIN_DAILY_CHEER_LIMIT));
  const beanPart = gain > 0 ? ` · 🫘 숲콩 +${gain} (오늘 ${today}/${limit})` : "";
  return `따뜻한 응원을 남겼어요 · 💛 ${count}${beanPart}`;
}

// 모두의 숲 카드 「🪆 전시 코너」와 미리보기 편집 시트가 함께 쓰는 HTML
export function mannequinCornerInnerHTML({
  ownerName = "",
  display = null,
  isSelf = false,
  myCheeredToday = false,
  loggedIn = true,
  preview = false,
  pending = false,
  catalog = null,
  cheerBusy = false,
} = {}) {
  if (pending) {
    return `
      <div class="mannequin-corner-card" data-state="pending">
        <p class="mannequin-corner-pending"><span aria-hidden="true">🪆</span> ${escapeMannequinHtml(MANNEQUIN_PENDING_TEXT)}</p>
        <small class="mannequin-corner-sub">곧 아끼는 장식 3칸과 한 줄 메모를 전시할 수 있어요.</small>
      </div>
    `;
  }
  const normalized = normalizeMannequinDisplay(display);
  if (!normalized || mannequinDisplayIsEmpty(normalized)) {
    if (isSelf) {
      return `
        <div class="mannequin-corner-card" data-state="empty">
          <p class="mannequin-corner-pending">${escapeMannequinHtml(MANNEQUIN_EMPTY_TEXT)}</p>
          <small class="mannequin-corner-sub">내 정원 오른쪽 위 전시대를 눌러 꾸밀 수 있어요.</small>
        </div>
      `;
    }
    return `
      <div class="mannequin-corner-card" data-state="empty">
        <p class="mannequin-corner-pending">아직 전시가 비어 있어요</p>
        <small class="mannequin-corner-sub">이웃이 아끼는 장식을 전시하면 여기에 보여요.</small>
      </div>
    `;
  }

  const items = mannequinItemsFor(normalized, catalog);
  const slots = [];
  for (let index = 0; index < MANNEQUIN_SLOT_MAX; index += 1) {
    const item = items[index];
    if (item) {
      slots.push(`
        <span class="mannequin-corner-slot has-item" title="${escapeMannequinHtml(item.name)}">
          ${item.asset ? `<img src="${escapeMannequinHtml(item.asset)}" alt="${escapeMannequinHtml(item.name)}" loading="lazy" decoding="async" draggable="false" />` : `<i aria-hidden="true">🎁</i>`}
          <em>${escapeMannequinHtml(item.name)}</em>
        </span>
      `);
    } else {
      slots.push(`<span class="mannequin-corner-slot is-empty" aria-hidden="true"><i>·</i></span>`);
    }
  }

  const memo = normalized.memo.trim();
  const self = Boolean(isSelf || normalized.isSelf);
  const label = mannequinCheerButtonLabel({
    isSelf: self,
    myCheeredToday: Boolean(myCheeredToday || normalized.myCheeredToday),
    loggedIn,
  });
  const done = Boolean(myCheeredToday || normalized.myCheeredToday);
  const disabled = self || done || cheerBusy;
  const buttonClass = `mannequin-corner-cheer${self ? " is-self" : ""}${done ? " is-done" : ""}`;
  const stateName = preview ? "preview" : "ready";

  return `
    <div class="mannequin-corner-card${preview ? " is-preview" : ""}" data-state="${stateName}">
      <div class="mannequin-corner-head">
        <b class="mannequin-corner-owner"><span aria-hidden="true">🪆</span> ${escapeMannequinHtml(mannequinCornerTitle(ownerName))}</b>
        <span class="mannequin-corner-hearts" aria-label="받은 응원 ${normalized.cheerCount}">💛 <b data-mannequin-cheer-count>${normalized.cheerCount}</b></span>
      </div>
      <div class="mannequin-corner-slots">${slots.join("")}</div>
      ${memo ? `<p class="mannequin-corner-memo">“${escapeMannequinHtml(memo)}”</p>` : ""}
      <button class="${buttonClass}" type="button" data-mannequin-cheer="${escapeMannequinHtml(normalized.slotIndex)}"${disabled ? " disabled" : ""}>${escapeMannequinHtml(cheerBusy ? "응원 보내는 중…" : label)}</button>
    </div>
  `;
}
