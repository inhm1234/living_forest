import { DECORATION_RECIPE_CATALOG } from "./decoration-recipes.js?v=decoration-recipes-v3-2027-01-01-1";

const BASIC_DECORATIONS = Object.freeze([
  { itemKey: "pink_wildflower", name: "분홍 들꽃", detail: "작은 들꽃이 나무 가까이에 피었어요.", asset: "assets/decorations/pink-wildflower-wc.webp" },
  { itemKey: "white_daisies", name: "하얀 데이지", detail: "하얀 데이지가 풀밭에 조용히 머물러요.", asset: "assets/decorations/white-daisies-wc.webp" },
  { itemKey: "mushroom_pair", name: "작은 버섯 두 개", detail: "작은 버섯 두 개가 나무 아래에 자랐어요.", asset: "assets/decorations/mushroom-pair-wc.webp" },
  { itemKey: "mossy_round_rock", name: "이끼 낀 둥근 돌", detail: "이끼 낀 둥근 돌이 숲길 곁에 놓였어요.", asset: "assets/decorations/mossy-round-rock-wc.webp" },
  { itemKey: "amber_mushroom", name: "주황 버섯", detail: "햇살빛 주황 버섯이 풀숲에서 고개를 내밀었어요.", asset: "assets/decorations/amber-mushroom-wc.webp" },
  { itemKey: "leafy_pile", name: "낙엽 더미", detail: "바람이 모아둔 낙엽이 포근하게 쌓였어요.", asset: "assets/decorations/leafy-pile-wc.webp" },
  { itemKey: "tiny_hedgehog", name: "작은 고슴도치", detail: "작은 고슴도치가 잠시 정원 가장자리에 쉬어가요.", asset: "assets/decorations/tiny-hedgehog.webp" },
  { itemKey: "tiny_squirrel", name: "작은 다람쥐", detail: "작은 다람쥐가 도토리를 꼭 안고 앉았어요.", asset: "assets/decorations/tiny-squirrel.webp" },
  { itemKey: "branch_letter", name: "낮은 가지의 봉투", detail: "낮은 가지에 작은 봉투 하나가 살며시 걸렸어요.", asset: "assets/decorations/branch-letter-wc.webp" },
  { itemKey: "forest_ribbon", name: "숲 리본", detail: "바람에 살랑이는 리본이 정원을 꾸며줘요.", asset: "assets/decorations/forest-ribbon-wc.webp" },
  { itemKey: "firefly_jar", name: "반딧불 병", detail: "작은 빛들이 유리병 안에서 조용히 반짝여요.", asset: "assets/decorations/firefly-jar-wc.webp" },
  { itemKey: "little_sign", name: "작은 표지판", detail: "숲길을 가리키는 작은 표지판이 세워졌어요.", asset: "assets/decorations/little-sign-wc.webp" },
  // V3(2027-01-01): 매일 기본 장식 4종 추가 (12 → 16종)
  { itemKey: "acorn_mug", name: "도토리 찻잔", detail: "따뜻한 차가 담긴 도토리 찻잔이 숲 티타임을 기다려요.", asset: "assets/decorations/acorn-mug-wc.webp" },
  { itemKey: "stone_stepping", name: "조약돌 디딤돌", detail: "조약돌 디딤돌이 정원 길을 조용히 이어 줘요.", asset: "assets/decorations/stone-stepping-wc.webp" },
  { itemKey: "paper_windmill", name: "종이 바람개비", detail: "바람이 불 때마다 종이 바람개비가 빙글 돌아요.", asset: "assets/decorations/paper-windmill-wc.webp" },
  { itemKey: "mini_bench", name: "작은 나무 벤치", detail: "잠시 쉬어 가는 작은 나무 벤치가 놓였어요.", asset: "assets/decorations/mini-bench-wc.webp" },
]);

const CRAFTED_DECORATIONS = Object.freeze(
  DECORATION_RECIPE_CATALOG
    .filter((recipe) => recipe.enabled !== false)
    .map((recipe) => ({
      itemKey: recipe.result.itemKey,
      name: recipe.result.name,
      detail: recipe.result.detail,
      asset: recipe.result.asset,
      recipeName: recipe.name,
      crafted: true,
    }))
);

const LETTER_ROUTES = Object.freeze([
  { hours: 2, key: "wind", label: "빠른 바람길", description: "가장 짧은 편지길" },
  { hours: 6, key: "meadow", label: "풀숲 지름길", description: "반나절보다 짧은 편지길" },
  { hours: 12, key: "forest", label: "느긋한 숲길", description: "숲을 천천히 가로지르는 길" },
  { hours: 24, key: "day", label: "하루 오솔길", description: "하루 동안 정성껏 걷는 길" },
]);

const ANIMALS = Object.freeze([
  {
    kind: "bird",
    name: "작은 새",
    asset: "assets/visitors/forest-bird-idle.svg",
    description: "가지 사이를 가볍게 오가며 숲의 소식을 가장 빠르게 전해주는 친구예요.",
    deliveryHours: 2,
    habitat: "나뭇가지",
    trace: "깃털 하나",
    hint: "가느다란 가지 가까이에서 가벼운 날갯짓이 들려요.",
  },
  {
    kind: "owl",
    name: "부엉이",
    asset: "assets/visitors/forest-owl-idle.svg",
    description: "조용한 시간의 숲소리를 들으며 달빛 같은 눈으로 정원을 살피는 친구예요.",
    deliveryHours: 2,
    habitat: "나뭇가지",
    trace: "달빛을 머금은 깃털",
    hint: "높은 가지 어딘가에서 조용한 눈빛이 느껴져요.",
  },
  {
    kind: "rabbit",
    name: "토끼",
    asset: "assets/visitors/forest-rabbit-idle.svg",
    description: "풀밭에 조용히 머물며 작은 소리에도 귀를 기울이는 친구예요.",
    deliveryHours: 6,
    habitat: "풀밭",
    trace: "풀잎의 작은 자국",
    hint: "풀잎이 살짝 눌린 자리를 천천히 살펴보세요.",
  },
  {
    kind: "fox",
    name: "아기 여우",
    asset: "assets/visitors/forest-fox-idle.svg",
    description: "해가 낮아지는 숲길을 좋아하고 꼬리를 감은 채 주변의 기척을 살피는 친구예요.",
    deliveryHours: 6,
    habitat: "풀밭",
    trace: "작은 발자국",
    hint: "풀밭 가장자리로 작은 발자국이 이어지고 있어요.",
  },
  {
    kind: "squirrel",
    name: "다람쥐",
    asset: "assets/visitors/forest-squirrel-ground-idle.svg",
    description: "나무와 풀숲을 부지런히 오가며 정원을 살펴보는 친구예요.",
    deliveryHours: 12,
    habitat: "나무 곁",
    trace: "도토리 하나",
    hint: "나무줄기 가까이에 작은 도토리가 굴러 있어요.",
  },
  {
    kind: "raccoon",
    name: "너구리",
    asset: "assets/visitors/forest-raccoon-idle.svg",
    description: "낮은 가지와 늦은 숲길을 오가며 호기심 가득한 눈으로 주변을 살피는 친구예요.",
    deliveryHours: 12,
    habitat: "낮은 가지",
    trace: "산딸기 껍질",
    hint: "낮은 가지 주변에 작은 산딸기 흔적이 남아 있어요.",
  },
  {
    kind: "hedgehog",
    name: "고슴도치",
    asset: "assets/visitors/forest-hedgehog-idle.svg",
    description: "천천히 숲길을 걸으며 오래 머물다 가는 차분한 친구예요.",
    deliveryHours: 24,
    habitat: "낙엽 곁",
    trace: "작은 낙엽 길",
    hint: "낙엽이 사각사각 움직이는 곳을 살펴보세요.",
  },
  {
    kind: "mole",
    name: "두더지",
    asset: "assets/visitors/forest-mole-idle.svg",
    description: "보드라운 흙길을 따라 다니다 조용한 아침이면 작은 코를 내미는 친구예요.",
    deliveryHours: 24,
    habitat: "흙더미",
    trace: "보드라운 흙자국",
    hint: "정원 한쪽의 흙이 조금 포근하게 솟아 있어요.",
  },
]);

const CODEX_RPC = "get_my_forest_codex_v1";
const SEEN_STORAGE_PREFIX = "todayforest-forest-codex-seen-v1";
let codexData = { decorations: [], animals: [] };
let codexUserId = "";
let activeTab = "decorations";
let isLoading = false;
let highlightedNewKeys = new Set();
let dialog = null;
let menuButton = null;

function supabaseClient() {
  return window.__todayForestSupabase || null;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function formatDate(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("ko-KR", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "Asia/Seoul",
  }).format(date);
}

function decorationRows() {
  return new Map(
    (Array.isArray(codexData.decorations) ? codexData.decorations : [])
      .map((row) => [String(row?.item_key || ""), row])
      .filter(([key]) => key)
  );
}

function animalRows() {
  return new Map(
    (Array.isArray(codexData.animals) ? codexData.animals : [])
      .map((row) => [String(row?.animal_kind || ""), row])
      .filter(([key]) => key)
  );
}

function discoveredDecorationKeys() {
  const rows = decorationRows();
  return [...BASIC_DECORATIONS, ...CRAFTED_DECORATIONS]
    .filter((item) => Number(rows.get(item.itemKey)?.claim_count || 0) > 0)
    .map((item) => `decoration:${item.itemKey}`);
}

function discoveredAnimalKeys() {
  const rows = animalRows();
  return ANIMALS
    .filter((animal) => Number(rows.get(animal.kind)?.visit_count || 0) > 0)
    .map((animal) => `animal:${animal.kind}`);
}

function unlockedKeys() {
  return [...discoveredDecorationKeys(), ...discoveredAnimalKeys()].sort();
}

// CODEX PROGRESS & MILESTONES V1 -------------------------------------------
// 도감 상단에서 전체 수집률과 마일스톤(첫 발견 · 첫 조합 · 숲친구 3종 · 마음 7일 등)을 확인합니다.
function gardenRecordCountForCodex() {
  try {
    const snapshot = typeof window.__todayForestGetGardenSnapshot === "function"
      ? window.__todayForestGetGardenSnapshot()
      : null;
    return Math.max(0, Number(snapshot?.recordsCount || 0));
  } catch (_) {
    return 0;
  }
}

function codexProgressData() {
  const rows = decorationRows();
  const animalMap = animalRows();
  const decorationsTotal = BASIC_DECORATIONS.length + CRAFTED_DECORATIONS.length;
  const basicUnlocked = BASIC_DECORATIONS.filter((item) => Number(rows.get(item.itemKey)?.claim_count || 0) > 0).length;
  const craftedUnlocked = CRAFTED_DECORATIONS.filter((item) => Number(rows.get(item.itemKey)?.claim_count || 0) > 0).length;
  const decorationsUnlocked = basicUnlocked + craftedUnlocked;
  const animalsUnlocked = ANIMALS.filter((animal) => Number(animalMap.get(animal.kind)?.visit_count || 0) > 0).length;
  const total = decorationsTotal + ANIMALS.length;
  const discovered = decorationsUnlocked + animalsUnlocked;
  const percent = total > 0 ? Math.round((discovered / total) * 100) : 0;
  const recordsCount = gardenRecordCountForCodex();
  const milestones = [
    { id: "first-find", icon: "🌼", label: "첫 발견", hint: "첫 장식을 도감에 남겼어요", done: decorationsUnlocked >= 1 },
    { id: "first-craft", icon: "✨", label: "첫 조합", hint: "특별장식 1개 완성", done: craftedUnlocked >= 1 },
    { id: "friends-3", icon: "🐿️", label: "숲친구 3종", hint: "숲친구 3종과 만남", done: animalsUnlocked >= 3 },
    { id: "mood-7", icon: "🌱", label: "마음 7일", hint: "마음 기록 7일", done: recordsCount >= 7 },
    { id: "deco-half", icon: "🌸", label: "작은 것 절반", hint: `장식 ${Math.ceil(decorationsTotal / 2)}종 발견`, done: decorationsUnlocked >= Math.ceil(decorationsTotal / 2) },
    { id: "friends-all", icon: "🦉", label: "숲친구 모두", hint: `숲친구 ${ANIMALS.length}종 모두 만남`, done: animalsUnlocked >= ANIMALS.length },
  ];
  return {
    total,
    discovered,
    percent,
    basicUnlocked,
    basicTotal: BASIC_DECORATIONS.length,
    craftedUnlocked,
    craftedTotal: CRAFTED_DECORATIONS.length,
    animalsUnlocked,
    animalTotal: ANIMALS.length,
    milestones,
  };
}

function renderProgress(root = dialog) {
  if (!root) return;
  const container = root.querySelector("[data-codex-progress]");
  if (!container) return;
  const progress = codexProgressData();
  container.dataset.codexPercent = String(progress.percent);
  container.dataset.codexDiscovered = String(progress.discovered);
  container.innerHTML = `
    <div class="forest-codex-progress-head">
      <b>전체 숲 기록</b>
      <span><strong>${progress.discovered}</strong> / ${progress.total} 발견 · ${progress.percent}%</span>
    </div>
    <div class="forest-codex-progress-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${progress.total}" aria-valuenow="${progress.discovered}" aria-label="숲 도감 수집률 ${progress.percent}%">
      <span style="width:${progress.percent}%"></span>
    </div>
    <div class="forest-codex-progress-breakdown">
      <span>작은 것 <b>${progress.basicUnlocked + progress.craftedUnlocked}</b>/${progress.basicTotal + progress.craftedTotal}</span>
      <span>특별장식 <b>${progress.craftedUnlocked}</b>/${progress.craftedTotal}</span>
      <span>숲친구 <b>${progress.animalsUnlocked}</b>/${progress.animalTotal}</span>
    </div>
    <ul class="forest-codex-milestones" aria-label="도감 마일스톤">
      ${progress.milestones.map((milestone) => `
        <li class="forest-codex-milestone ${milestone.done ? "is-done" : "is-locked"}" data-milestone="${escapeHtml(milestone.id)}" title="${escapeHtml(milestone.hint)}" aria-label="${escapeHtml(milestone.label)} ${milestone.done ? "달성" : "미달성"} · ${escapeHtml(milestone.hint)}">
          <span aria-hidden="true">${milestone.icon}</span>
          <b>${escapeHtml(milestone.label)}</b>
          <i aria-hidden="true">${milestone.done ? "✓" : ""}</i>
        </li>
      `).join("")}
    </ul>
  `;
}

function seenStorageKey() {
  return `${SEEN_STORAGE_PREFIX}:${codexUserId || "guest"}`;
}

function readSeenKeys() {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(seenStorageKey()) || "[]");
    return new Set(Array.isArray(parsed) ? parsed.map(String) : []);
  } catch (_) {
    return new Set();
  }
}

function keysForTab(tab = activeTab) {
  return tab === "animals" ? discoveredAnimalKeys() : discoveredDecorationKeys();
}

function markKeysSeen(keys = []) {
  if (!codexUserId || !keys.length) return;
  const seen = readSeenKeys();
  keys.forEach((key) => seen.add(String(key)));
  try {
    window.localStorage.setItem(seenStorageKey(), JSON.stringify([...seen].sort()));
  } catch (_) {
    // 저장소가 막혀 있어도 도감 자체는 정상 작동합니다.
  }
  renderNewBadge();
}

function markTabSeen(tab = activeTab) {
  markKeysSeen(keysForTab(tab));
}

function unseenEntryKeys() {
  const seen = readSeenKeys();
  return unlockedKeys().filter((key) => !seen.has(key));
}

function unseenKeysForTab(tab = activeTab) {
  const prefix = tab === "animals" ? "animal:" : "decoration:";
  return unseenEntryKeys().filter((key) => key.startsWith(prefix));
}

function hasUnseenEntries() {
  return unseenEntryKeys().length > 0;
}

function renderTabBadges() {
  if (!dialog) return;
  dialog.querySelectorAll("[data-codex-tab]").forEach((button) => {
    const tab = button.dataset.codexTab === "animals" ? "animals" : "decorations";
    const indicator = button.querySelector("[data-codex-tab-new]");
    const count = unseenKeysForTab(tab).length;
    if (indicator) indicator.hidden = count < 1;
    button.setAttribute("aria-label", count > 0
      ? `${tab === "animals" ? "숲친구" : "작은 것"}, 새 기록 ${count}개`
      : (tab === "animals" ? "숲친구" : "작은 것"));
  });
}

function renderNewBadge() {
  const hasNew = Boolean(codexUserId && hasUnseenEntries());
  menuButton?.classList.toggle("has-codex-new", hasNew);
  const badge = menuButton?.querySelector("[data-codex-new-badge]");
  if (badge) badge.hidden = !hasNew;

  const moreButton = document.querySelector("#openMoreMenu");
  const moreBadge = moreButton?.querySelector("[data-codex-menu-badge]");
  moreButton?.classList.toggle("has-codex-new", hasNew);
  moreButton?.setAttribute("aria-label", hasNew ? "더보기, 새 숲 도감 기록 있음" : "더보기");
  if (moreBadge) moreBadge.hidden = !hasNew;
  renderTabBadges();
}

function ensureDialog() {
  if (dialog) return dialog;

  const wrapper = document.createElement("div");
  wrapper.innerHTML = `
    <div class="forest-codex-backdrop" id="forestCodexDialog" hidden>
      <section class="forest-codex-dialog" role="dialog" aria-modal="true" aria-labelledby="forestCodexTitle">
        <header class="forest-codex-header">
          <div>
            <p class="forest-codex-kicker">이 숲에서 만난 작은 기억</p>
            <h2 id="forestCodexTitle">숲 도감</h2>
          </div>
          <button class="forest-codex-close" type="button" aria-label="숲 도감 닫기">×</button>
        </header>
        <nav class="forest-codex-tabs" aria-label="숲 도감 종류">
          <button type="button" data-codex-tab="decorations" aria-selected="true"><span>작은 것</span><i class="forest-codex-tab-new" data-codex-tab-new aria-hidden="true" hidden></i></button>
          <button type="button" data-codex-tab="animals" aria-selected="false"><span>숲친구</span><i class="forest-codex-tab-new" data-codex-tab-new aria-hidden="true" hidden></i></button>
        </nav>
        <div class="forest-codex-progress" data-codex-progress aria-label="숲 도감 수집 현황"></div>
        <div class="forest-codex-body" data-codex-body aria-live="polite"></div>
      </section>
    </div>
  `;
  dialog = wrapper.firstElementChild;
  document.body.append(dialog);

  dialog.querySelector(".forest-codex-close")?.addEventListener("click", closeCodex);
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) closeCodex();
  });
  dialog.querySelectorAll("[data-codex-tab]").forEach((button) => {
    button.addEventListener("click", () => {
      activeTab = button.dataset.codexTab === "animals" ? "animals" : "decorations";
      highlightedNewKeys = new Set([...highlightedNewKeys, ...unseenKeysForTab(activeTab)]);
      renderDialog();
      markTabSeen(activeTab);
      renderTabBadges();
    });
  });
  return dialog;
}

function letterRoute(hours) {
  return LETTER_ROUTES.find((route) => route.hours === Number(hours)) || LETTER_ROUTES[LETTER_ROUTES.length - 1];
}

function lockedCard({ asset, animal = null } = {}) {
  const isAnimal = Boolean(animal);
  const route = isAnimal ? letterRoute(animal.deliveryHours) : null;
  return `
    <article class="forest-codex-card is-locked ${isAnimal ? "is-animal-card" : ""}">
      <div class="forest-codex-art ${isAnimal ? "is-animal" : ""}">
        <img src="${escapeHtml(asset)}" alt="" />
        <span class="forest-codex-lock" aria-hidden="true">?</span>
      </div>
      <div class="forest-codex-card-copy">
        ${isAnimal ? `<p class="forest-codex-card-label">아직 만나지 못한 숲친구</p>` : ""}
        <h4>${isAnimal ? "이름은 아직 비밀" : "???"}</h4>
        <p>${isAnimal ? escapeHtml(animal.hint) : "아직 이 숲에서 만나지 못했어요."}</p>
        ${isAnimal ? `
          <div class="forest-codex-locked-clues" aria-label="숲친구 힌트">
            <span>${escapeHtml(route.label)} · 약 ${route.hours}시간</span>
            <span>${escapeHtml(animal.habitat)}</span>
          </div>
        ` : ""}
      </div>
    </article>
  `;
}

function decorationCard(item, row) {
  const claimCount = Number(row?.claim_count || 0);
  if (claimCount < 1) return lockedCard({ asset: item.asset });

  const isNew = highlightedNewKeys.has(`decoration:${item.itemKey}`);
  const placedCount = Number(row?.placed_count || 0);
  const inventoryCount = Number(row?.inventory_count || 0);
  const currentCount = Number(row?.current_count || 0);
  const firstDate = formatDate(row?.first_discovered_at);
  const stateParts = [];
  if (placedCount > 0) stateParts.push(`정원 ${placedCount}개`);
  if (inventoryCount > 0) stateParts.push(`보관함 ${inventoryCount}개`);
  if (!stateParts.length && currentCount < 1) stateParts.push("지금은 추억으로 남아 있어요");

  return `
    <article class="forest-codex-card is-unlocked">
      <div class="forest-codex-art">
        <img src="${escapeHtml(item.asset)}" alt="${escapeHtml(item.name)}" />
        ${isNew ? `<span class="forest-codex-entry-new">새 기록</span>` : ""}
      </div>
      <div class="forest-codex-card-copy">
        <p class="forest-codex-card-label">${item.crafted ? "직접 만든 특별장식" : "숲에서 발견한 작은 것"}</p>
        <h4>${escapeHtml(item.name)}</h4>
        <p>${escapeHtml(item.detail)}</p>
        <dl class="forest-codex-facts">
          ${firstDate ? `<div><dt>처음 발견</dt><dd>${escapeHtml(firstDate)}</dd></div>` : ""}
          <div><dt>발견 기록</dt><dd>${claimCount}번</dd></div>
          <div><dt>현재</dt><dd>${escapeHtml(stateParts.join(" · "))}</dd></div>
        </dl>
      </div>
    </article>
  `;
}

function animalCard(animal, row) {
  const visitCount = Number(row?.visit_count || 0);
  if (visitCount < 1) return lockedCard({ asset: animal.asset, animal });
  const isNew = highlightedNewKeys.has(`animal:${animal.kind}`);
  const firstDate = formatDate(row?.first_seen_at);
  const route = letterRoute(animal.deliveryHours);

  return `
    <article class="forest-codex-card is-unlocked is-animal-card" data-codex-key="animal:${escapeHtml(animal.kind)}">
      <div class="forest-codex-art is-animal">
        <img src="${escapeHtml(animal.asset)}" alt="${escapeHtml(animal.name)}" />
        ${isNew ? `<span class="forest-codex-entry-new">새 기록</span>` : ""}
      </div>
      <div class="forest-codex-card-copy">
        <p class="forest-codex-card-label">정원에 찾아온 숲친구</p>
        <h4>${escapeHtml(animal.name)}</h4>
        <p>${escapeHtml(animal.description)}</p>
        <dl class="forest-codex-facts">
          ${firstDate ? `<div><dt>처음 만난 날</dt><dd>${escapeHtml(firstDate)}</dd></div>` : ""}
          <div><dt>머무는 곳</dt><dd>${escapeHtml(animal.habitat)}</dd></div>
          <div><dt>편지길</dt><dd>${escapeHtml(route.label)} · 약 ${route.hours}시간</dd></div>
          <div><dt>남긴 흔적</dt><dd>${escapeHtml(animal.trace)}</dd></div>
          <div><dt>방문 기록</dt><dd>${visitCount}번</dd></div>
        </dl>
      </div>
    </article>
  `;
}

function renderDecorations() {
  const rows = decorationRows();
  const basicUnlocked = BASIC_DECORATIONS.filter((item) => Number(rows.get(item.itemKey)?.claim_count || 0) > 0).length;
  const craftedUnlocked = CRAFTED_DECORATIONS.filter((item) => Number(rows.get(item.itemKey)?.claim_count || 0) > 0).length;
  const totalUnlocked = basicUnlocked + craftedUnlocked;
  const total = BASIC_DECORATIONS.length + CRAFTED_DECORATIONS.length;

  return `
    <section class="forest-codex-summary">
      <div><b>${totalUnlocked}</b><span>/ ${total} 발견</span></div>
      <p>한 번 발견한 작은 것은 사용하거나 보관함에서 꺼내도 도감에 계속 남아요.</p>
    </section>
    <section class="forest-codex-section">
      <div class="forest-codex-section-title">
        <div><h3>숲에서 찾은 작은 것</h3><p>${basicUnlocked} / ${BASIC_DECORATIONS.length}</p></div>
      </div>
      <div class="forest-codex-grid">
        ${BASIC_DECORATIONS.map((item) => decorationCard(item, rows.get(item.itemKey))).join("")}
      </div>
    </section>
    <section class="forest-codex-section">
      <div class="forest-codex-section-title">
        <div><h3>직접 만든 특별장식</h3><p>${craftedUnlocked} / ${CRAFTED_DECORATIONS.length}</p></div>
      </div>
      <div class="forest-codex-grid">
        ${CRAFTED_DECORATIONS.map((item) => decorationCard(item, rows.get(item.itemKey))).join("")}
      </div>
    </section>
  `;
}

function renderLetterRouteGuide(rows) {
  return `
    <section class="forest-codex-route-guide" aria-labelledby="forestCodexRouteTitle">
      <div class="forest-codex-route-heading">
        <div>
          <p>편지를 맡길 때 달라지는 것</p>
          <h3 id="forestCodexRouteTitle">숲친구마다 걷는 편지길이 달라요</h3>
        </div>
        <span>방문 시각은 비밀</span>
      </div>
      <div class="forest-codex-route-grid">
        ${LETTER_ROUTES.map((route) => {
          const routeAnimals = ANIMALS.filter((animal) => animal.deliveryHours === route.hours);
          const discovered = routeAnimals.filter((animal) => Number(rows.get(animal.kind)?.visit_count || 0) > 0).length;
          return `
            <article class="forest-codex-route-card route-${escapeHtml(route.key)}">
              <strong>약 ${route.hours}시간</strong>
              <b>${escapeHtml(route.label)}</b>
              <small>${escapeHtml(route.description)} · ${discovered}/${routeAnimals.length} 만남</small>
            </article>
          `;
        }).join("")}
      </div>
    </section>
  `;
}

function renderAnimals() {
  const rows = animalRows();
  const unlocked = ANIMALS.filter((animal) => Number(rows.get(animal.kind)?.visit_count || 0) > 0).length;

  return `
    <section class="forest-codex-summary">
      <div><b>${unlocked}</b><span>/ ${ANIMALS.length} 만남</span></div>
      <p>실제로 정원에 도착한 숲친구만 열려요. 정확한 방문 시각은 알려주지 않고, 작은 기척만 먼저 남겨요.</p>
    </section>
    ${renderLetterRouteGuide(rows)}
    <section class="forest-codex-section">
      <div class="forest-codex-section-title">
        <div><h3>정원에 다녀간 숲친구</h3><p>${unlocked} / ${ANIMALS.length}</p></div>
      </div>
      <div class="forest-codex-grid">
        ${ANIMALS.map((animal) => animalCard(animal, rows.get(animal.kind))).join("")}
      </div>
    </section>
    <p class="forest-codex-history-note">숲친구의 영구 방문 기록은 숲 도감이 생긴 뒤부터 차곡차곡 쌓여요.</p>
  `;
}

function renderDialog() {
  const root = ensureDialog();
  root.querySelectorAll("[data-codex-tab]").forEach((button) => {
    const selected = button.dataset.codexTab === activeTab;
    button.setAttribute("aria-selected", String(selected));
    button.classList.toggle("is-active", selected);
  });
  renderTabBadges();
  renderProgress(root);

  const body = root.querySelector("[data-codex-body]");
  if (!body) return;
  if (isLoading) {
    body.innerHTML = `<div class="forest-codex-loading"><span aria-hidden="true">🌿</span><p>숲의 기록을 펼치고 있어요…</p></div>`;
    return;
  }
  body.innerHTML = activeTab === "animals" ? renderAnimals() : renderDecorations();
}

async function fetchCodex({ quiet = false } = {}) {
  const supabase = supabaseClient();
  if (!supabase || isLoading) return false;
  isLoading = true;
  if (!quiet) renderDialog();

  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const user = sessionData?.session?.user || null;
    codexUserId = user?.id || "";
    if (!codexUserId) return false;

    const { data, error } = await supabase.rpc(CODEX_RPC);
    if (error) throw error;
    codexData = {
      decorations: Array.isArray(data?.decorations) ? data.decorations : [],
      animals: Array.isArray(data?.animals) ? data.animals : [],
    };

    if (quiet && dialog && !dialog.hidden) {
      highlightedNewKeys = new Set([...highlightedNewKeys, ...unseenEntryKeys()]);
    }
    renderNewBadge();
    return true;
  } catch (error) {
    console.warn("TodayForest forest codex load skipped:", error);
    if (!quiet) {
      const body = ensureDialog().querySelector("[data-codex-body]");
      if (body) {
        body.innerHTML = `
          <div class="forest-codex-error">
            <span aria-hidden="true">🍂</span>
            <p>숲의 기록을 불러오지 못했어요.</p>
            <button type="button" data-codex-retry>다시 펼쳐보기</button>
          </div>
        `;
        body.querySelector("[data-codex-retry]")?.addEventListener("click", () => { void fetchCodex(); });
      }
    }
    return false;
  } finally {
    isLoading = false;
    const isDialogOpen = Boolean(dialog && !dialog.hidden);
    if ((!quiet || isDialogOpen) && !ensureDialog().querySelector(".forest-codex-error")) renderDialog();
  }
}

function scrollToCodexKey(key = "") {
  if (!key || !dialog) return;
  window.requestAnimationFrame(() => {
    const target = dialog.querySelector(`[data-codex-key="${CSS.escape(String(key))}"]`);
    if (!target) return;
    target.classList.add("is-new-focus");
    target.scrollIntoView({ block: "center", behavior: "smooth" });
    window.setTimeout(() => target.classList.remove("is-new-focus"), 1800);
  });
}

async function openCodex({ tab = "", focusKey = "" } = {}) {
  const root = ensureDialog();
  root.hidden = false;
  document.body.classList.add("forest-codex-open");
  renderDialog();
  const loaded = await fetchCodex();
  if (loaded) {
    const unseen = unseenEntryKeys();
    highlightedNewKeys = new Set(unseen);
    if (tab === "animals" || tab === "decorations") {
      activeTab = tab;
    } else if (unseen.some((key) => key.startsWith("animal:"))) {
      activeTab = "animals";
    } else if (unseen.some((key) => key.startsWith("decoration:"))) {
      activeTab = "decorations";
    }
    renderDialog();
    markTabSeen(activeTab);
    renderTabBadges();
    scrollToCodexKey(focusKey);
  }
  root.querySelector(".forest-codex-close")?.focus();
}

function closeCodex() {
  if (!dialog || dialog.hidden) return;
  dialog.hidden = true;
  highlightedNewKeys = new Set();
  document.body.classList.remove("forest-codex-open");
  menuButton?.focus();
}

function ensureEncounterCodexNotice() {
  const card = document.querySelector("#animalEncounterCard");
  if (!card) return null;
  let notice = card.querySelector("[data-animal-codex-notice]");
  if (notice) return notice;

  notice = document.createElement("div");
  notice.className = "animal-encounter-codex-notice";
  notice.dataset.animalCodexNotice = "";
  notice.hidden = true;
  notice.innerHTML = `
    <span><b>새로운 숲친구가 도감에 기록됐어요.</b><small>처음 만난 모습을 천천히 살펴볼 수 있어요.</small></span>
    <button type="button" data-animal-codex-open>도감에서 살펴보기</button>
  `;
  const actions = card.querySelector(".animal-encounter-actions");
  actions?.insertAdjacentElement("beforebegin", notice);

  notice.querySelector("[data-animal-codex-open]")?.addEventListener("click", () => {
    const kind = String(notice.dataset.animalKind || "");
    if (!kind) return;
    void openCodex({ tab: "animals", focusKey: `animal:${kind}` });
  });
  return notice;
}

function hideEncounterCodexNotice() {
  const notice = ensureEncounterCodexNotice();
  if (!notice) return;
  notice.hidden = true;
  delete notice.dataset.animalKind;
}

async function syncEncounterCodexNotice(kind = "") {
  const cleanKind = String(kind || "");
  const notice = ensureEncounterCodexNotice();
  const card = document.querySelector("#animalEncounterCard");
  if (!notice || !card || !cleanKind) return;
  hideEncounterCodexNotice();

  if (isLoading) {
    window.setTimeout(() => { void syncEncounterCodexNotice(cleanKind); }, 250);
    return;
  }
  await fetchCodex({ quiet: true });
  if (card.hidden || String(card.dataset.animalKind || "") !== cleanKind) return;

  const row = animalRows().get(cleanKind);
  const key = `animal:${cleanKind}`;
  const isFirstMeeting = Number(row?.visit_count || 0) === 1 && unseenEntryKeys().includes(key);
  if (!isFirstMeeting) return;

  notice.dataset.animalKind = cleanKind;
  notice.hidden = false;
  window.requestAnimationFrame(() => window.dispatchEvent(new Event("resize")));
}

function closeMoreMenu() {
  const panel = document.querySelector("#moreMenuPanel");
  const opener = document.querySelector("#openMoreMenu");
  panel?.classList.add("hidden");
  opener?.classList.remove("is-open");
  opener?.setAttribute("aria-expanded", "false");
}

function install() {
  menuButton = document.querySelector('[data-more-action="codex"]');
  if (!menuButton) return;
  ensureDialog();
  menuButton.addEventListener("click", () => {
    closeMoreMenu();
    void openCodex();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && dialog && !dialog.hidden) closeCodex();
  });
  window.addEventListener("todayforest:garden-session-ready", () => { void fetchCodex({ quiet: true }); });
  window.addEventListener("todayforest:garden-record-saved", () => {
    if (dialog && !dialog.hidden) void fetchCodex({ quiet: true });
  });
  window.addEventListener("todayforest:animal-encounter-open", (event) => {
    void syncEncounterCodexNotice(event?.detail?.kind);
  });
  window.addEventListener("todayforest:animal-encounter-close", hideEncounterCodexNotice);
  window.setTimeout(() => { void fetchCodex({ quiet: true }); }, 1200);
}

install();
