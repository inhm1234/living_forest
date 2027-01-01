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
 *  · 2단계 확장: ❄️ 겨울 눈송이 시즌 연출(KST 12~2월 · 눈사람/리스 장식 · 시즌 on/off)
 *      📮 도착한 마음 답장하기(reply_world_cheer · 4종 감사 스탬프 · 내 답장 말풍선)
 *      🏕️ 나무 옆 소품 꾸미기(side_prop · set_my_world_prop · 해금/잠금 사유)
 *      🌦️ KST 결정적 특별 날씨(맑음/함박눈/보슬비/유성우) + 🌠 유성우 소원(make_world_wish · +5P)
 *  · 모듈은 app.html 에서 지연 로드되며, 월드를 열기 전까지는 어떤 요청도 보내지 않습니다.
 * ========================================================= */
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "./todayforest-supabase-config.js";
import {
  mannequinPreviewDisplay as mannequinPreviewSample,
  normalizeMannequinDisplay,
  mannequinCornerInnerHTML,
} from "./decoration-mannequin.js?v=decoration-mannequin-v1-2027-01-01-1";

const WORLD_MODULE_VERSION = "forest-world-v6-8";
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

/* 나무 후광(--aura) 색 — forest-world.css 의 .world-tree.is-* `--aura` 값과 같은 RGB 입니다.
   2026-12-28: CSS radial-gradient 는 강제 다크에서 어두운 색으로 변환되므로(밝은 크림 → 검은 갈색)
   후광·받은 마음 오라·빈 자리 링·보물 빛은 캔버스 픽셀로 그립니다. */
const TREE_AURA_RGB = {
  "is-sunny": [255, 226, 150, 0.95],
  "is-moonlit": [164, 190, 255, 0.95],
  "is-mossy": [150, 214, 158, 0.92],
  "is-fruit": [255, 232, 150, 0.95],
};

const DECORATIONS = {
  pink_wildflower: { name: "분홍 들꽃", asset: "assets/decorations/pink-wildflower-wc.webp" },
  white_daisies: { name: "하얀 데이지", asset: "assets/decorations/white-daisies-wc.webp" },
  mushroom_pair: { name: "작은 버섯 두 개", asset: "assets/decorations/mushroom-pair-wc.webp" },
  mossy_round_rock: { name: "이끼 낀 둥근 돌", asset: "assets/decorations/mossy-round-rock-wc.webp" },
  amber_mushroom: { name: "주황 버섯", asset: "assets/decorations/amber-mushroom-wc.webp" },
  leafy_pile: { name: "낙엽 더미", asset: "assets/decorations/leafy-pile-wc.webp" },
  tiny_hedgehog: { name: "작은 고슴도치", asset: "assets/decorations/tiny-hedgehog.webp" },
  tiny_squirrel: { name: "작은 다람쥐", asset: "assets/decorations/tiny-squirrel.webp" },
  branch_letter: { name: "낮은 가지의 봉투", asset: "assets/decorations/branch-letter-wc.webp" },
  forest_ribbon: { name: "숲 리본", asset: "assets/decorations/forest-ribbon-wc.webp" },
  firefly_jar: { name: "반딧불 병", asset: "assets/decorations/firefly-jar-wc.webp" },
  little_sign: { name: "작은 표지판", asset: "assets/decorations/little-sign-wc.webp" },
  acorn_mug: { name: "도토리 찻잔", asset: "assets/decorations/acorn-mug-wc.webp" },
  stone_stepping: { name: "조약돌 디딤돌", asset: "assets/decorations/stone-stepping-wc.webp" },
  paper_windmill: { name: "종이 바람개비", asset: "assets/decorations/paper-windmill-wc.webp" },
  mini_bench: { name: "작은 나무 벤치", asset: "assets/decorations/mini-bench-wc.webp" },
  crafted_flower_meadow: { name: "꽃빛 작은 들판", asset: "assets/decorations/trade-flower-meadow.webp" },
  crafted_moonlit_mushroom_lamp: { name: "달빛 버섯등", asset: "assets/decorations/trade-moonlit-mushroom-lamp.webp" },
  crafted_mossy_path: { name: "이끼꽃 숲길", asset: "assets/decorations/trade-mossy-path.webp" },
  crafted_firefly_lantern: { name: "반딧불 정원등", asset: "assets/decorations/trade-firefly-lantern.webp" },
  crafted_forest_mailbox: { name: "숲 우체통", asset: "assets/decorations/trade-forest-mailbox.webp" },
  crafted_hedgehog_house: { name: "고슴도치의 작은 집", asset: "assets/decorations/trade-hedgehog-house.webp" },
  // 🫘 숲콩 상점 1단계 10종 (2027-01-01) — 구매한 장식이 대표 장식으로도 자동 노출됩니다.
  shop_pinecone_candle: { name: "솔방울 촛불", asset: "assets/decorations/shop-pinecone-candle-wc.webp" },
  shop_watering_can: { name: "청록 물뿌리개", asset: "assets/decorations/shop-watering-can-wc.webp" },
  shop_bird_bath: { name: "참새 목욕 그릇", asset: "assets/decorations/shop-bird-bath-wc.webp" },
  shop_swing_bench: { name: "그네 나무 벤치", asset: "assets/decorations/shop-swing-bench-wc.webp" },
  shop_birch_tea_table: { name: "자작나무 티 테이블", asset: "assets/decorations/shop-birch-tea-table-wc.webp" },
  shop_straw_parasol: { name: "밀짚 파라솔", asset: "assets/decorations/shop-straw-parasol-wc.webp" },
  shop_rope_hammock: { name: "나무 그늘 해먹", asset: "assets/decorations/shop-rope-hammock-wc.webp" },
  shop_moss_arch_gate: { name: "이끼 달빛 아치문", asset: "assets/decorations/shop-moss-arch-gate-wc.webp" },
  shop_pond_bridge: { name: "작은 연못과 나뭇다리", asset: "assets/decorations/shop-pond-bridge-wc.webp" },
  shop_glass_greenhouse: { name: "작은 유리 온실", asset: "assets/decorations/shop-glass-greenhouse-wc.webp" },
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
  /* 2단계: 시냇물(개울) 물줄기 한가운데(36,65)에서 개울 왼쪽 따뜻한 잔디 위로 이동 */
  { key: "stream_3", zone: "stream", idx: 5, x: 31, y: 62 },
  { key: "hill_1", zone: "hill", idx: 6, x: 55, y: 65 },
  { key: "hill_2", zone: "hill", idx: 7, x: 63, y: 77 },
  { key: "hill_3", zone: "hill", idx: 8, x: 70, y: 67 },
  { key: "moon_1", zone: "moon", idx: 9, x: 80, y: 67 },
  { key: "moon_2", zone: "moon", idx: 10, x: 87, y: 79 },
  { key: "moon_3", zone: "moon", idx: 11, x: 95, y: 68 },
];

const LOCAL_SLOT_BY_KEY = new Map(LOCAL_SLOTS.map((slot) => [slot.key, slot]));

/* 나무 스프라이트(500×500) 안에서 실제 잎이 시작되는 위쪽 여백 비율 (tree_growth_v2 알파 실측).
   이웃 뱃지를 고정 크기(--art) 판 위가 아니라 나무의 진짜 꼭대기에 딱 붙이기 위해 씁니다. */
const TREE_CROWN_TOP = {
  1: 0.60, 2: 0.65, 3: 0.26, 4: 0.33, 5: 0.21, 6: 0.20, 7: 0.04,
  8: 0.05, 9: 0.07, 10: 0.05, 11: 0.09, 12: 0.10, 13: 0.10, 14: 0.07,
};
function crownTopFraction(stage) {
  const n = clamp(Math.round(Number(stage) || 1), 1, 14);
  return TREE_CROWN_TOP[n] ?? 0.06;
}

/* 수종(2026-12-28): 내 정원(living-tree-rig.js)에서 고른 수종을 모두의 숲 2D 나무에도 그립니다.
   classic = 기존 숲나무(tree_stageXX). 나머지 4종은 완성 그림 1장(500×500, classic 과 같은 밑동 프레임)을
   성장 단계 배율로 그립니다. */
const TREE_SPECIES = {
  cherry_b: { label: "벚나무", asset: "assets/living-tree/cherry/world.webp" },
  maple_b: { label: "단풍나무", asset: "assets/living-tree/maple/world.webp" },
  pine_b: { label: "전나무", asset: "assets/living-tree/pine/world.webp" },
  willow_b: { label: "버드나무", asset: "assets/living-tree/willow/world.webp" },
};
function normalizeTreeSpecies(v) {
  const s = String(v || "").trim();
  return TREE_SPECIES[s] ? s : "classic";
}
function speciesAssetFor(species) {
  const sp = TREE_SPECIES[species];
  return sp ? sp.asset : "";
}
/* 내 정원(living-tree-rig.js)의 STAGE_SCALE 과 같은 성장 단계 배율(0.46~1.0). */
const SPECIES_STAGE_SCALE = [0.46, 0.52, 0.58, 0.64, 0.70, 0.78, 0.88, 0.94, 0.97, 1.0, 1.0, 1.0, 1.0, 1.0];
function speciesStageScale(stage) {
  const n = clamp(Math.round(Number(stage) || 1), 1, 14);
  return SPECIES_STAGE_SCALE[n - 1];
}
/* 수종 완성 그림(world.webp, 500×500 · 밑동 y=480 · 성숙 높이 443px)의 실제 잎 꼭대기 비율. */
const SPECIES_BASE_Y = 480 / 500, SPECIES_FIT_H = 443 / 500;
function speciesCrownTopFraction(stage) {
  return Math.max(0, SPECIES_BASE_Y - SPECIES_FIT_H * speciesStageScale(stage));
}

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
const WISH_NOTE_MAX = 40;

/* 📮 받은 마음에 남기는 답장 스탬프 4종 (서버 reply_world_cheer 허용 키와 1:1) */
const REPLY_STAMPS = [
  { key: "thanks", icon: "💛", label: "고마워요" },
  { key: "strength", icon: "🌿", label: "힘이 나요" },
  { key: "warm", icon: "☕", label: "따뜻해요" },
  { key: "together", icon: "✨", label: "함께 걸어요" },
];
const REPLY_STAMP_MAP = new Map(REPLY_STAMPS.map((s) => [s.key, s]));
const REPLY_STAMP_LABELS = {
  thanks: "고마워요 💛",
  strength: "힘이 나요 🌿",
  warm: "따뜻해요 ☕",
  together: "함께 걸어요 ✨",
};

/* 🏕️ 나무 옆 소품 6종 (서버 set_my_world_prop 허용 키와 1:1) */
const SIDE_PROPS = [
  { key: "none", icon: "➖", label: "없음", desc: "소품 없이 나무만 있어요." },
  { key: "sign", icon: "🪧", label: "표지판", desc: "정원 이름이 적힌 작은 나무 표지판이에요." },
  { key: "bench", icon: "🪑", label: "벤치", desc: "나무 그늘 아래 쉬어 가는 작은 벤치예요." },
  { key: "lantern", icon: "🏮", label: "온기 랜턴", desc: "밤에도 포근한 빛을 내는 랜턴이에요." },
  { key: "snowman", icon: "⛄", label: "겨울 눈사람", desc: "겨울 시즌(12~2월) 한정! 나무 옆 눈사람 친구예요." },
  { key: "tent", icon: "⛺", label: "작은 텐트", desc: "숲에서 하룻밤 캠핑하는 작은 텐트예요." },
];
const SIDE_PROP_MAP = new Map(SIDE_PROPS.map((p) => [p.key, p]));

/* 🌦️ KST 날짜+시간대 결정적 날씨 (URL ?weather=meteor|rain|snow|clear 프리뷰 지원) */
const WEATHER_META = {
  clear: { key: "clear", icon: "☀️", label: "맑음", special: false, desc: "맑고 잔잔한 숲이에요. 나무들이 햇살을 듬뿍 받고 있어요." },
  snow: { key: "snow", icon: "❄️", label: "함박눈", special: true, desc: "함박눈이 소복소복 내려요. 나무 가지마다 눈이 소복이 쌓여요." },
  rain: { key: "rain", icon: "🌦️", label: "보슬비", special: true, desc: "보슬보슬 잎사귀 우산 아래로 비가 내려요. 흙이 촉촉해지는 소리가 들려요." },
  meteor: { key: "meteor", icon: "🌠", label: "유성우", special: true, desc: "밤하늘에 별똥별이 쏟아져요. 별똥별을 보며 오늘의 소원을 빌어 보세요." },
};
const WEATHER_PERIOD_LABELS = { night: "저녁·밤 (19~04시)", morning: "아침", day: "낮", sunset: "저녁" };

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
  uiHidden: false,
  festivalNotified: false,
  milestoneToastShown: "",
  weather: { key: "clear", preview: false, period: "day", winter: false },
  season: { key: "winter", winter: false, on: false, preview: false },
  weatherBuilt: "",
  wishes: { loaded: false, wishDate: "", wishCount: 0, myWish: "", myWishAt: "", busy: false },
  myProps: { loaded: false, items: new Map() },
  propBusy: false,
  replyComposer: { cheerId: "", stamp: "thanks", note: "", busy: false },
  replyOpen: false,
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

/* 🪆 전시 코너(2단계): 지금 카드에 열린 나무의 공개 전시 상태 */
let mannequinCornerSeq = 0;
let mannequinCorner = null;
let mannequinCheerBusy = false;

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
          <button type="button" class="world-icon-button world-ui-toggle" id="worldUiHide" aria-label="UI 숨기기" aria-pressed="false" title="UI 숨기기"><span aria-hidden="true">👁</span></button>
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
        <span class="world-eco-group">
          <button type="button" class="world-eco-chip world-season-chip" id="worldSeasonButton" aria-pressed="true" title="겨울 시즌 연출을 켜고 꺼요"><span aria-hidden="true">❄️</span><b>겨울 시즌</b></button>
          <button type="button" class="world-eco-chip world-weather-chip" id="worldWeatherButton" aria-haspopup="dialog" aria-controls="worldWeatherModal"><span aria-hidden="true" id="worldWeatherIcon">☀️</span><b id="worldWeatherLabel">맑음</b></button>
        </span>
      </div>

      <div class="world-viewport" id="worldViewport" tabindex="0" aria-label="모두의 숲 캔버스. 끌어서 둘러보고, 나무를 눌러 관찰할 수 있어요.">
        <div class="world-backdrop" aria-hidden="true">
          <canvas class="world-scene-canvas" id="worldSkyCanvas"></canvas>
        </div>
        <canvas class="world-art-canvas" id="worldArtCanvas" aria-hidden="true"></canvas>
        <div class="world-stage" id="worldStage" data-time="day" style="width:${MIN_SECTORS * SECTOR_W}px">
          <div class="world-sectors" id="worldSectors"></div>
        </div>
        <canvas class="world-fg-canvas" id="worldFgCanvas" aria-hidden="true"></canvas>
        <div class="world-tint" aria-hidden="true"></div>
        <div class="world-weather" id="worldWeatherLayer" data-weather="clear" aria-hidden="true">
          <canvas class="world-weather-canvas" id="worldWeatherCanvas"></canvas>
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
        <div class="world-card-props" id="worldCardProps" hidden>
          <p class="world-card-props-title"><span aria-hidden="true">🏕️</span> 옆 소품 꾸미기</p>
          <div class="world-prop-grid" id="worldPropGrid" role="group" aria-label="나무 옆 소품 고르기"></div>
          <p class="world-prop-desc" id="worldPropDesc"></p>
        </div>
        <div class="world-card-decos-wrap">
          <p class="world-card-decos-title">대표 장식</p>
          <div class="world-card-decos" id="worldCardDecos"></div>
        </div>
        <div class="world-mannequin-wrap" id="worldMannequinWrap">
          <p class="world-card-decos-title"><span aria-hidden="true">🪆</span> 전시 코너</p>
          <div class="world-mannequin-corner" id="worldMannequinCorner" aria-live="polite"></div>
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

      <div class="world-modal hidden" id="worldWeatherModal" role="dialog" aria-modal="true" aria-labelledby="worldWeatherTitle">
        <div class="world-modal-card">
          <button type="button" class="world-modal-close" id="worldWeatherClose" aria-label="숲 날씨 닫기">×</button>
          <p class="world-modal-kicker">FOREST WEATHER</p>
          <h3 class="world-modal-title" id="worldWeatherTitle"><span aria-hidden="true" id="worldWeatherModalIcon">☀️</span> <span id="worldWeatherModalName">오늘의 숲 날씨</span></h3>
          <div id="worldWeatherBody"></div>
        </div>
      </div>

      <div class="world-toast hidden" id="worldToast" role="status" aria-live="polite"></div>
      <button type="button" class="world-ui-restore" id="worldUiRestore" aria-label="UI 보이기" title="UI 보이기" hidden><span aria-hidden="true">👁</span></button>
    </div>
  </section>`;
}

/* =========================================================
 * 배경: 하늘 · 해/달 · 별 · 구름 · 날씨 · 섹터 아트 — 전부 <canvas> (화면 고정)
 *  · 2026-12-28 삼성 인터넷 강제 다크(스마트 다크) 대응:
 *    강제 다크는 CSS/DOM 색을 자체 변환하지만 <canvas> 픽셀은 건드리지 않습니다.
 *    → 하늘 그라디언트·구름·해/달·별·오로라·반딧불(#worldSkyCanvas, z0),
 *      섹터 배경 SVG를 구워 그린 아트(#worldArtCanvas, z1),
 *      눈송이·보슬비·잎 우산·유성우·서리(#worldWeatherCanvas, z15)를 캔버스에 직접 그립니다.
 *  · 수치·좌표·시간대 팔레트는 기존 forest-world.css 값과 같습니다(아침/낮/노을/밤).
 * ========================================================= */

const TAU = Math.PI * 2;
const ART_SFX = "-art";
const CLOUD_PAD = 24;
const ART_ASSET_RE = /href="(assets\/[^"]+\.webp)"/g;

/* 섹터 아트 SVG 안에서만 쓰는 규칙 — forest-world.css 의 .wf-* 규칙과 같은 값
   (강제 다크 변환을 받지 않는 이미지로 굽기 위해 SVG 안에 규칙을 함께 넣습니다) */
const ART_SVG_RULES = `
.wf-prop-shadow{fill:rgba(24, 54, 36, 0.18)}
.wf-wood-dark{fill:var(--wf-wood-dark)}
.wf-wood-light{fill:var(--wf-wood-light);stroke:var(--wf-wood-dark);stroke-width:2.5;stroke-linejoin:round}
.wf-wood-mark{fill:none;stroke:var(--wf-wood-dark);stroke-width:3;stroke-linecap:round;opacity:.5}
.wf-bench{fill:var(--wf-bench)}
.wf-prop-grass,.wf-flower-stem,.wf-reed-stem,.wf-reed-leaf{fill:none;stroke:var(--wf-tuft);stroke-linecap:round}
.wf-prop-grass{stroke-width:3;opacity:.72}
.wf-flower-stem{stroke-width:2.4;opacity:.8}
.wf-reed-stem{stroke-width:3}
.wf-reed-leaf{stroke-width:3.4;opacity:.82}
.wf-reed-head{fill:var(--wf-reed)}
.wf-stone-body{fill:var(--wf-stone-1);stroke:var(--wf-stone-2);stroke-width:2.5}
.wf-stone-highlight{fill:#ffffff;opacity:.5}
.wf-stone-ripple{fill:none;stroke:rgba(255, 255, 255, 0.62);stroke-width:3}
.wf-mush-stem{fill:var(--wf-mush-stem)}
.wf-mush-cap{fill:var(--wf-mush-cap);stroke:rgba(255, 255, 255, 0.5);stroke-width:2}
.wf-mush-cap2{fill:var(--wf-mush-cap2);stroke:rgba(255, 255, 255, 0.45);stroke-width:1.6}
.wf-mush-dot{fill:#ffffff;opacity:.8}
.wf-prop-sparkle{fill:rgba(255, 255, 255, 0.9)}
.wf-far-1{fill:var(--far-1)}
.wf-far-2{fill:var(--far-2)}
.wf-far-3{fill:var(--far-3)}
.wf-hill-soft{opacity:.94}
.wf-bushes{opacity:.95}
.wf-moon-grove{opacity:.9}
.wf-hill-crown{opacity:.82}
.wf-stream-sparkle{fill:rgba(255, 255, 255, 0.86)}
.wf-tufts path{stroke:var(--wf-tuft)}
`;

const SKY_CLOUD_DEFS = [
  { top: 9, scale: 1.15, dur: 150, delay: -20, op: 0.9 },
  { top: 17, scale: 0.8, dur: 190, delay: -80, op: 0.78 },
  { top: 25, scale: 1.35, dur: 230, delay: -130, op: 0.72 },
  { top: 33, scale: 0.68, dur: 175, delay: -50, op: 0.62 },
  { top: 6, scale: 0.92, dur: 210, delay: -160, op: 0.8 },
];

/* 캔버스 장면 런타임 (직렬화 대상 아님 — state 와 분리) */
const scene = {
  raf: 0,
  dpr: 1,
  cw: 0, ch: 0,
  skyCtx: null, weatherCtx: null, artCtx: null, fgCtx: null,
  palFrom: null, palTo: null, palT0: -1e9,
  stars: [], fireflies: [], petals: [], leaves: [], glints: [],
  cloudSprites: new Map(),
  weather: { mode: "clear", heavy: false, narrow: false, snow: [], rain: [], meteors: [], meteorStars: [], petals: [], leaves: [], glints: [] },
  artDirty: true,
  art: { slot: "", pendingSlot: "", busy: false, token: 0, off: null, offSlot: "", assetPromises: new Map() },
  /* 강제 다크 이미지 감쇠 표본(흰 SVG → 캔버스 픽셀). gain 이 1 보다 크면 캔버스에 그리는 이미지에 보정 배율을 겁니다. */
  dim: { ready: false, promise: null, sample: null, gain: 1 },
  imgSources: new Map(),      // url -> Promise<{ src, w, h } | null> (감쇠 보정된 소스)
  fg: { img: null, promise: null }, // 전경 풀숲 띠(wc-grass-strip) 캔버스 소스
  narrow: false,
};

function buildBackdrop() {
  if (state.backdropBuilt) return;
  const rnd = seeded(20261221);
  scene.stars = [];
  for (let i = 0; i < 46; i += 1) {
    const x = rnd();
    const y = rnd() * 0.44;
    const size = 1.6 + rnd() * 2.8;
    const delay = rnd() * 5;
    scene.stars.push({ x, y, size, delay });
  }
  const frnd = seeded(50722);
  scene.fireflies = [];
  for (let i = 0; i < 16; i += 1) {
    const x = 6 + frnd() * 88;
    const y = 34 + frnd() * 52;
    const dur = 3.2 + frnd() * 2.8;
    const delay = frnd() * 4;
    scene.fireflies.push({ x: x / 100, y: y / 100, dur, delay });
  }
  state.backdropBuilt = true;
}

/* ---------------- 캔버스 도우미: 색 · 시간 · 팔레트 ---------------- */

function easeInOut(t) {
  return t * t * (3 - 2 * t);
}

/* 0→1→0 왕복 (CSS animation-direction: alternate + ease-in-out 과 같은 값) */
function alternate(seconds, dur, delay = 0) {
  const p = (seconds - delay) / dur;
  const k = ((p % 2) + 2) % 2;
  const v = k <= 1 ? k : 2 - k;
  return easeInOut(v);
}

function parseCssColor(input) {
  const s = String(input || "").trim();
  if (!s) return [0, 0, 0, 0];
  if (s.charAt(0) === "#") {
    let h = s.slice(1);
    if (h.length === 3 || h.length === 4) h = h.split("").map((ch) => ch + ch).join("");
    const r = parseInt(h.slice(0, 2), 16) || 0;
    const g = parseInt(h.slice(2, 4), 16) || 0;
    const b = parseInt(h.slice(4, 6), 16) || 0;
    const a = h.length >= 8 ? (parseInt(h.slice(6, 8), 16) || 0) / 255 : 1;
    return [r, g, b, a];
  }
  const m = /^rgba?\(([^)]+)\)$/i.exec(s);
  if (m) {
    const parts = m[1].split(/[\s,/]+/).filter(Boolean);
    const num = (v) => (String(v).endsWith("%") ? parseFloat(v) / 100 : parseFloat(v));
    const r = parseFloat(parts[0]) || 0;
    const g = parseFloat(parts[1]) || 0;
    const b = parseFloat(parts[2]) || 0;
    const a = parts.length > 3 ? num(parts[3]) : 1;
    return [r, g, b, Number.isFinite(a) ? a : 1];
  }
  return [0, 0, 0, 0];
}

function cssRgb(c, alpha) {
  const a = alpha == null ? c[3] : alpha;
  const r = Math.round(clamp(c[0], 0, 255));
  const g = Math.round(clamp(c[1], 0, 255));
  const b = Math.round(clamp(c[2], 0, 255));
  const aa = Math.round(clamp(a, 0, 1) * 1000) / 1000;
  return aa >= 1 ? `rgb(${r}, ${g}, ${b})` : `rgba(${r}, ${g}, ${b}, ${aa})`;
}

function lerpColor(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, a[3] + (b[3] - a[3]) * t];
}

function readBackdropPalette() {
  const cs = els.shell ? getComputedStyle(els.shell) : null;
  if (!cs) return null;
  const v = (name) => String(cs.getPropertyValue(name) || "").trim();
  const num = (name, fb) => {
    const n = parseFloat(v(name));
    return Number.isFinite(n) ? n : fb;
  };
  return {
    sky1: parseCssColor(v("--sky-1")),
    sky2: parseCssColor(v("--sky-2")),
    sky3: parseCssColor(v("--sky-3")),
    sky4: parseCssColor(v("--sky-4")),
    ground1: parseCssColor(v("--wf-ground-1")),
    glow: parseCssColor(v("--sky-glow")),
    cloud: parseCssColor(v("--cloud-color")),
    sunOp: num("--sun-op", 1),
    moonOp: num("--moon-op", 0),
    starsOp: num("--stars-op", 0),
  };
}

function lerpPalette(a, b, t) {
  if (!a) return b;
  if (!b) return a;
  return {
    sky1: lerpColor(a.sky1, b.sky1, t),
    sky2: lerpColor(a.sky2, b.sky2, t),
    sky3: lerpColor(a.sky3, b.sky3, t),
    sky4: lerpColor(a.sky4, b.sky4, t),
    ground1: lerpColor(a.ground1, b.ground1, t),
    glow: lerpColor(a.glow, b.glow, t),
    cloud: lerpColor(a.cloud, b.cloud, t),
    sunOp: a.sunOp + (b.sunOp - a.sunOp) * t,
    moonOp: a.moonOp + (b.moonOp - a.moonOp) * t,
    starsOp: a.starsOp + (b.starsOp - a.starsOp) * t,
  };
}

function paletteSig(p) {
  return p ? JSON.stringify([
    cssRgb(p.sky1), cssRgb(p.sky2), cssRgb(p.sky3), cssRgb(p.sky4), cssRgb(p.ground1), cssRgb(p.glow), cssRgb(p.cloud),
    Math.round(p.sunOp * 100), Math.round(p.moonOp * 100), Math.round(p.starsOp * 100),
  ]) : "";
}

function paletteNow(now) {
  if (!scene.palTo) return null;
  const k = clamp((now - scene.palT0) / 600, 0, 1);
  if (k >= 1) {
    scene.palFrom = scene.palTo;
    return scene.palTo;
  }
  return lerpPalette(scene.palFrom, scene.palTo, easeInOut(k));
}

/* 시간대가 바뀌면 CSS 팔레트(--sky-*, --cloud-color …)를 다시 읽어 0.6s 크로스페이드 시작 */
function syncBackdropPalette() {
  const next = readBackdropPalette();
  if (!next) return;
  const now = performance.now();
  const cur = paletteNow(now);
  if (!scene.palTo) {
    scene.palFrom = next;
    scene.palTo = next;
    scene.palT0 = now - 700;
    return;
  }
  if (paletteSig(cur) === paletteSig(next)) return;
  scene.palFrom = cur || next;
  scene.palTo = next;
  scene.palT0 = now;
}

/* ---------------- 강제 다크 이미지 감쇠 보정 · 이미지→캔버스 ----------------
   삼성 인터넷 강제 다크(스마트 다크)는 <img>·CSS 그라디언트·배경 이미지를 어둡게 바꾸고,
   캔버스에 그리는 이미지 픽셀도 같은 배율(≈0.7)로 감쇠시킵니다(흰 SVG 를 캔버스에 그려
   읽으면 255 대신 179). 그래서 ① 나무 스프라이트·장식·동물·새·전경 풀숲 띠는 캔버스 픽셀로
   그리고 ② 흰색 표본으로 실제 감쇠 배율을 재서(255/sample) 그만큼 되돌린 소스를 씁니다.
   감쇠가 없으면(일반 브라우저) gain=1 이라 아무 것도 달라지지 않습니다. */

function isNarrowScene() {
  try {
    return window.matchMedia("(max-width: 760px), (hover: none) and (pointer: coarse)").matches;
  } catch (e) { return false; }
}

function probeImageDimGain() {
  if (scene.dim.ready) return Promise.resolve(scene.dim);
  if (scene.dim.promise) return scene.dim.promise;
  scene.dim.promise = new Promise((resolve) => {
    let settled = false;
    const finish = (rawSample) => {
      if (settled) return;
      settled = true;
      let sample = rawSample;
      /* QA 전용: 실기기 강제 다크의 캔버스 감쇠(표본 179)를 브라우저에서 흉내 낼 때 사용 */
      if (typeof window.__tfWorldDimSample === "number") sample = window.__tfWorldDimSample;
      const dimmed = typeof sample === "number" && Number.isFinite(sample) && sample >= 16 && sample < 250;
      const gain = dimmed ? Math.min(255 / sample, 2.4) : 1;
      scene.dim = { ready: true, promise: null, sample: typeof sample === "number" ? sample : null, gain };
      resolve(scene.dim);
    };
    try {
      const img = new Image();
      img.onload = () => {
        try {
          const c = document.createElement("canvas");
          c.width = 1; c.height = 1;
          const g = c.getContext("2d", { willReadFrequently: true });
          g.drawImage(img, 0, 0, 1, 1);
          const d = g.getImageData(0, 0, 1, 1).data;
          finish(Math.max(d[0], d[1], d[2]));
        } catch (e) { finish(null); }
      };
      img.onerror = () => finish(null);
      img.src = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8" fill="#ffffff"/></svg>');
    } catch (e) { finish(null); }
  });
  return scene.dim.promise;
}

function gainFilter() {
  return scene.dim.gain > 1.01 ? `brightness(${scene.dim.gain.toFixed(4)})` : "none";
}

/* url 이미지를 한 번만 불러와(강제 다크 감쇠 보정 포함) 캔버스에 그릴 수 있는 소스로 캐시합니다. */
function worldImageSource(url) {
  if (!url) return Promise.resolve(null);
  const cached = scene.imgSources.get(url);
  if (cached) return cached;
  const p = (async () => {
    await probeImageDimGain();
    const img = await new Promise((resolve) => {
      try {
        const im = new Image();
        im.decoding = "async";
        im.onload = () => resolve(im);
        im.onerror = () => resolve(null);
        im.src = url;
      } catch (e) { resolve(null); }
    });
    if (!img) return null;
    const w = img.naturalWidth || img.width || 0;
    const h = img.naturalHeight || img.height || 0;
    let src = img;
    if (scene.dim.gain > 1.01 && w > 0 && h > 0) {
      try {
        const c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(w));
        c.height = Math.max(1, Math.round(h));
        const g = c.getContext("2d");
        g.filter = gainFilter();
        g.drawImage(img, 0, 0, c.width, c.height);
        src = c;
      } catch (e) { src = img; }
    }
    return { src, w: w || 1, h: h || 1 };
  })();
  scene.imgSources.set(url, p);
  return p;
}

/* 캔버스로 바꾼 장식 이미지(나무 스프라이트·장식·동물·새)를 실제 픽셀로 칠합니다. */
function paintWorldImageCanvas(canvas) {
  const url = canvas.dataset.spriteSrc || canvas.dataset.imgSrc || "";
  if (!url) return;
  worldImageSource(url).then((res) => {
    if (!res || !canvas.isConnected) return;
    const dpr = Math.min(Math.max(window.devicePixelRatio || 1, 1), 2);
    if (canvas.classList.contains("world-tree-sprite")) {
      /* --art 정사각 박스 꽉 채우기 — 스프라이트 원본(500×500)과 같은 비율이라 img object-fit: contain 과 같습니다. */
      const css = Math.max(1, Math.round(parseFloat(canvas.dataset.art || "0") || canvas.clientWidth || res.w));
      const size = Math.max(1, Math.min(Math.round(css * dpr), Math.max(res.w, res.h), 640));
      canvas.width = size; canvas.height = size;
      const g = canvas.getContext("2d");
      if (!g) return;
      g.imageSmoothingEnabled = true;
      if ("imageSmoothingQuality" in g) g.imageSmoothingQuality = "high";
      /* 수종(벚·단풍·전나무·버드나무): 완성 그림 1장을 성장 단계 배율로 밑동(판의 96% 지점) 고정 확대·축소 */
      const spScale = Number(canvas.dataset.speciesScale) || 0;
      if (spScale > 0 && spScale < 0.999) {
        const by = size * SPECIES_BASE_Y;
        g.save();
        g.translate(size / 2, by);
        g.scale(spScale, spScale);
        g.drawImage(res.src, -size / 2, -by, size, size);
        g.restore();
      } else {
        g.drawImage(res.src, 0, 0, size, size);
      }
      return;
    }
    /* width:100%; height:auto 였던 <img> 와 같은 비율 박스 */
    canvas.style.aspectRatio = `${res.w} / ${res.h}`;
    const cssW = Math.max(1, canvas.clientWidth || parseFloat(canvas.dataset.cssW || "0") || res.w);
    const bw = Math.max(1, Math.min(Math.round(cssW * dpr), res.w));
    const bh = Math.max(1, Math.round(bw / (res.w / res.h)));
    canvas.width = bw; canvas.height = bh;
    const g = canvas.getContext("2d");
    if (!g) return;
    g.imageSmoothingEnabled = true;
    if ("imageSmoothingQuality" in g) g.imageSmoothingQuality = "high";
    g.drawImage(res.src, 0, 0, bw, bh);
  }).catch(() => {});
}

function hydrateWorldCanvases(root) {
  if (!root || !root.querySelectorAll) return;
  root.querySelectorAll("canvas[data-img-src], canvas[data-sprite-src]").forEach(paintWorldImageCanvas);
}

/* 부드러운 원형 그라디언트(CSS radial-gradient(circle …, farthest-corner))를 캔버스에 그립니다. */
function paintRadialGlowCanvas(canvas, wCss, hCss, stops, bw = 192) {
  const W = Math.max(1, Math.round(bw));
  const H = Math.max(1, Math.round(W * (hCss / Math.max(1, wCss))));
  canvas.width = W; canvas.height = H;
  const g = canvas.getContext("2d");
  if (!g) return;
  const cx = W / 2, cy = H / 2;
  const r = Math.hypot(W / 2, H / 2);
  const grad = g.createRadialGradient(cx, cy, 0, cx, cy, r);
  stops.forEach((s) => grad.addColorStop(s[0], `rgba(${s[1]}, ${s[2]}, ${s[3]}, ${s[4]})`));
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);
}

function paintTreeAuraCanvases(treeEl, art) {
  const aura = treeEl.querySelector(".world-tree-aura");
  if (aura && aura.tagName === "CANVAS") {
    const c = TREE_AURA_RGB[treeEl.dataset.traitCls || ""] || TREE_AURA_RGB["is-fruit"];
    paintRadialGlowCanvas(aura, art * 1.22, art * 1.16, [[0, c[0], c[1], c[2], c[3]], [0.68, c[0], c[1], c[2], 0]], 160);
  }
  const glow = treeEl.querySelector(".world-tree-glow");
  if (glow && glow.tagName === "CANVAS") {
    paintRadialGlowCanvas(glow, art * 1.12, art * 1.04, [[0, 255, 236, 160, 0.8], [0.44, 255, 216, 128, 0.3], [0.7, 255, 216, 128, 0]], 160);
  }
}

/* 빈 자리 링(점선 타원 + 크림빛 발광) — CSS 그라디언트가 강제 다크에서 검게 변해 캔버스로 옮겼습니다. */
function paintSlotRingCanvas(canvas) {
  const W = 236, H = 92, k = W / 118;
  canvas.width = W; canvas.height = H;
  const g = canvas.getContext("2d");
  if (!g) return;
  g.clearRect(0, 0, W, H);
  g.save();
  g.scale(k, k);
  const cx = 59, cy = 23, rx = 59, ry = 23;
  g.beginPath(); g.ellipse(cx, cy, rx + 6, ry + 6, 0, 0, Math.PI * 2);
  g.fillStyle = "rgba(255, 255, 255, 0.14)"; g.fill();
  g.save();
  g.translate(cx, cy); g.scale(1, ry / rx);
  const base = g.createRadialGradient(0, 0, 0, 0, 0, rx);
  base.addColorStop(0, "rgba(255, 248, 214, 0.68)");
  base.addColorStop(0.7, "rgba(255, 248, 214, 0.14)");
  base.addColorStop(1, "rgba(255, 248, 214, 0.14)");
  g.fillStyle = base;
  g.beginPath(); g.arc(0, 0, rx, 0, Math.PI * 2); g.fill();
  const rim = g.createRadialGradient(0, 0, 0, 0, 0, rx);
  rim.addColorStop(0.62, "rgba(255, 240, 180, 0)");
  rim.addColorStop(1, "rgba(255, 240, 180, 0.6)");
  g.fillStyle = rim;
  g.beginPath(); g.arc(0, 0, rx, 0, Math.PI * 2); g.fill();
  g.restore();
  g.beginPath(); g.ellipse(cx, cy, rx - 1.5, ry - 1.5, 0, 0, Math.PI * 2);
  g.lineWidth = 3; g.strokeStyle = "rgba(255, 255, 255, 0.9)";
  g.setLineDash([7.5, 5.5]);
  g.stroke();
  g.restore();
}

/* ---------------- 전경 풀숲 띠 캔버스 (기존 .world-foreground / .wf-fg-strip 대체) ----------------
   배경 이미지(webp)는 강제 다크에서 50% 검은 막이 덮입니다 → 화면 고정 캔버스에 직접 그립니다.
   2026-12-28: 타일 이음새 완화 — v2 스트립(양끝 알파 페이드 구간을 잘라내고 촘촘한 지점에서 미러로 이어 붙여
   타일 경계·가운데 모두 투명 틈이 없음 · 2112×340)을 세계 좌표로 한 번만 이어 그리고, 섹터 경계 클립에서
   생기던 세로 절단면을 없앴습니다. */
const FG_STRIP = { src: "assets/world/wc-grass-strip-v2.webp", h: 260, frontW: 1615, frontDur: 8.6, backW: 1385, backH: 223.6, backOffset: 420, backDur: 11.2, backDelay: -4.5 };

function ensureForegroundStripImage() {
  if (scene.fg.img || scene.fg.promise) return scene.fg.promise;
  scene.fg.promise = worldImageSource(FG_STRIP.src).then((res) => {
    if (res) scene.fg.img = res.src;
    return res;
  }).catch(() => null);
  return scene.fg.promise;
}

function drawForegroundCanvas(seconds) {
  const ctx = scene.fgCtx;
  if (!ctx || isWorld3DActive()) return;
  const { vw, vh } = viewportSize();
  if (!vw || !vh) return;
  const dpr = scene.dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, vw, vh);
  const img = scene.fg.img;
  if (!img) { void ensureForegroundStripImage(); return; }
  const zoom = state.zoom || 1;
  const panX = state.panX, panY = state.panY;
  const sectors = state.worldSectors || MIN_SECTORS;
  const sh = FG_STRIP.h * zoom;
  const stripY = panY + (WORLD_H - FG_STRIP.h) * zoom;
  if (stripY + sh <= 0 || stripY >= vh) return;
  /* 세계 좌표 기준으로 타일을 이어 그리고, 클립은 화면·세계 범위에 한 번만 겁니다(섹터별 절단면 제거). */
  const clipLeft = Math.max(0, panX);
  const clipRight = Math.min(vw, panX + SECTOR_W * sectors * zoom);
  const clipTop = Math.max(0, stripY);
  const clipBottom = Math.min(vh, stripY + sh);
  if (clipRight <= clipLeft || clipBottom <= clipTop) return;
  const bottom = stripY + sh;
  const pad = 12; // ±0.3° 기울기·좌우 흔들림으로 양 끝이 밀려도 틈이 생기지 않게 여유분
  const cx = vw / 2;
  const still = state.reducedMotion;
  ctx.save();
  ctx.beginPath();
  ctx.rect(clipLeft, clipTop, clipRight - clipLeft, clipBottom - clipTop);
  ctx.clip();
  /* 앞 풀숲 띠 — world-fg-sway 8.6s (rotate -0.3deg → 0.3deg, translateX -2px → 2px, origin 50% 100%) */
  const eFront = still ? 0.5 : alternate(seconds, FG_STRIP.frontDur, 0);
  ctx.save();
  ctx.translate(cx + (eFront * 4 - 2) * zoom, bottom);
  ctx.rotate(((-0.3 + eFront * 0.6) * Math.PI) / 180);
  ctx.translate(-cx, -bottom);
  const tileW = FG_STRIP.frontW * zoom;
  const frontStart = panX + Math.floor((clipLeft - pad - panX) / tileW) * tileW;
  for (let x = frontStart; x < clipRight + pad; x += tileW) {
    ctx.drawImage(img, x, bottom - sh, tileW, sh);
  }
  ctx.restore();
  /* 뒷 풀숲 띠 — 모바일 성능 모드(.world-stage 미디어 쿼리와 같은 조건)에서는 생략, opacity 0.72 */
  if (!scene.narrow) {
    const eBack = still ? 0.5 : alternate(seconds, FG_STRIP.backDur, FG_STRIP.backDelay);
    ctx.save();
    ctx.globalAlpha = 0.72;
    ctx.translate(cx + (eBack * 4 - 2) * zoom, bottom);
    ctx.rotate(((-0.3 + eBack * 0.6) * Math.PI) / 180);
    ctx.translate(-cx, -bottom);
    const bw = FG_STRIP.backW * zoom;
    const bh = FG_STRIP.backH * zoom;
    const off = FG_STRIP.backOffset * zoom;
    const backStart = panX + off + Math.floor((clipLeft - pad - panX - off) / bw) * bw;
    for (let x = backStart; x < clipRight + pad; x += bw) {
      ctx.drawImage(img, x, bottom - bh, bw, bh);
    }
    ctx.restore();
  }
  ctx.restore();
}

/* ---------------- 캔버스 크기 · 렌더 루프 ---------------- */

function isWorld3DActive() {
  return Boolean(els.shell && els.shell.classList.contains("is-world3d"));
}

function syncSceneCanvasSize() {
  const { vw, vh } = viewportSize();
  if (!vw || !vh) return;
  const dpr = Math.min(Math.max(window.devicePixelRatio || 1, 1), 2);
  const cw = Math.round(vw * dpr);
  const ch = Math.round(vh * dpr);
  if (scene.cw === cw && scene.ch === ch && scene.dpr === dpr) return;
  scene.dpr = dpr;
  scene.cw = cw;
  scene.ch = ch;
  for (const canvas of [els.skyCanvas, els.artCanvas, els.weatherCanvas, els.fgCanvas]) {
    if (!canvas) continue;
    canvas.width = cw;
    canvas.height = ch;
  }
  scene.skyCtx = els.skyCanvas ? els.skyCanvas.getContext("2d") : null;
  scene.artCtx = els.artCanvas ? els.artCanvas.getContext("2d") : null;
  scene.weatherCtx = els.weatherCanvas ? els.weatherCanvas.getContext("2d") : null;
  scene.fgCtx = els.fgCanvas ? els.fgCanvas.getContext("2d") : null;
  scene.narrow = isNarrowScene();
  scene.cloudSprites.clear();
  scene.artDirty = true;
}

function ensureSceneLoop() {
  if (scene.raf) return;
  scene.raf = window.requestAnimationFrame(sceneFrame);
}

function sceneFrame(ts) {
  scene.raf = 0;
  if (!state.open) return;
  const now = typeof ts === "number" ? ts : performance.now();
  if (!isWorld3DActive() && els.skyCanvas) {
    syncSceneCanvasSize();
    if (scene.artDirty) drawSectorArtCanvas();
    drawSkyScene(now / 1000);
    drawWeatherScene(now / 1000);
    drawForegroundCanvas(now / 1000);
  } else {
    scene.artDirty = true;
  }
  scene.raf = window.requestAnimationFrame(sceneFrame);
}

/* ---------------- 하늘 캔버스: 하늘 · 빛무리 · 해/달 · 별 · 구름 · 오로라 · 반딧불 ---------------- */

function cloudSpriteFor(colorStr, blurOn, res) {
  const key = `${colorStr}|${blurOn ? 1 : 0}|${res.toFixed(2)}`;
  const cached = scene.cloudSprites.get(key);
  if (cached) return cached;
  if (scene.cloudSprites.size > 28) scene.cloudSprites.clear();
  const W = 280 + CLOUD_PAD * 2;
  const H = 84 + CLOUD_PAD * 2;
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.ceil(W * res));
  c.height = Math.max(1, Math.ceil(H * res));
  const g = c.getContext("2d");
  g.scale(res, res);
  if (blurOn && "filter" in g) g.filter = "blur(7px)";
  g.fillStyle = colorStr;
  const ell = (x, y, w, h) => {
    g.beginPath();
    g.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, TAU);
    g.fill();
  };
  ell(CLOUD_PAD, CLOUD_PAD + 30, 190, 54);
  ell(CLOUD_PAD + 62, CLOUD_PAD, 132, 78);
  ell(CLOUD_PAD + 130, CLOUD_PAD + 22, 150, 60);
  scene.cloudSprites.set(key, c);
  return c;
}

function drawAuroraScene(ctx, w, h, t, narrow, reduced) {
  const boxX = -0.10 * w;
  const boxY = -0.10 * h;
  const boxW = 1.2 * w;
  const boxH = 0.92 * h;
  const bands = [
    { top: 0.02, left: 0, dur: 16, delay: 0, stops: [[0, "rgba(140,220,255,0)"], [0.30, "rgba(140,220,255,0.85)"], [0.56, "rgba(190,160,255,0.85)"], [1, "rgba(255,180,220,0)"]] },
    { top: 0.13, left: -0.20, dur: 20, delay: -6, stops: [[0, "rgba(160,255,210,0)"], [0.35, "rgba(160,255,210,0.7)"], [0.60, "rgba(150,200,255,0.75)"], [1, "rgba(255,200,240,0)"]] },
    { top: 0.24, left: 0.10, dur: 24, delay: -11, stops: [[0, "rgba(255,220,160,0)"], [0.40, "rgba(255,210,160,0.65)"], [0.65, "rgba(200,170,255,0.7)"], [1, "rgba(180,230,255,0)"]] },
  ];
  const bw = 1.4 * boxW;
  const bh = 0.38 * boxH;
  for (const b of bands) {
    const v = reduced ? 0 : alternate(t, b.dur, b.delay);
    const tx = (-0.06 + 0.12 * v) * bw;
    const rot = ((-4 + 7 * v) * Math.PI) / 180;
    const sy = 1 + 0.25 * v;
    const cx = boxX + b.left * boxW + bw / 2;
    const cy = boxY + b.top * boxH + bh / 2;
    ctx.save();
    ctx.globalAlpha = 0.6;
    if ("filter" in ctx) ctx.filter = `blur(${narrow ? 22 : 38}px)`;
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    ctx.translate(tx, 0);
    ctx.scale(1, sy);
    const g = ctx.createLinearGradient(-bw / 2, 0, bw / 2, 0);
    for (const [off, col] of b.stops) g.addColorStop(off, col);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, 0, bw / 2, bh / 2, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
    if ("filter" in ctx) ctx.filter = "none";
  }
}

function drawFestivalFirefliesScene(ctx, w, h, t, narrow, reduced) {
  const list = narrow ? scene.fireflies.slice(0, 8) : scene.fireflies;
  for (const f of list) {
    const v = reduced ? 1 : alternate(t, f.dur, -f.delay);
    const dx = -16 + 36 * v;
    const dy = 9 - 27 * v;
    ctx.save();
    ctx.globalAlpha = 0.9 * (reduced ? 0.9 : 0.22 + 0.78 * v);
    ctx.translate(f.x * w + dx, f.y * h + dy);
    if (!narrow) {
      ctx.shadowColor = "rgba(255, 235, 130, 0.65)";
      ctx.shadowBlur = 14;
    }
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 9);
    g.addColorStop(0, "#fffde0");
    g.addColorStop(0.55, "#ffe98a");
    g.addColorStop(1, "rgba(255, 233, 138, 0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, 9, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
}

function drawSkyScene(t) {
  const ctx = scene.skyCtx;
  const w = state.vw;
  const h = state.vh;
  if (!ctx || !w || !h) return;
  const p = paletteNow(performance.now());
  if (!p) return;
  const dpr = scene.dpr;
  const narrow = w <= 760;
  const reduced = state.reducedMotion;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;

  /* .world-sky 그라디언트 */
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, cssRgb(p.sky1));
  grad.addColorStop(0.28, cssRgb(p.sky2));
  grad.addColorStop(0.52, cssRgb(p.sky3));
  grad.addColorStop(0.62, cssRgb(p.sky4));
  grad.addColorStop(0.72, cssRgb(p.ground1));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  /* .world-sky-glow — radial-gradient(ellipse at 66% 30%, sky-glow, transparent 56%) */
  if (p.glow[3] > 0.003) {
    ctx.save();
    ctx.translate(w * 0.66, h * 0.30);
    ctx.scale(w * 0.66, h * 0.70);
    const rg = ctx.createRadialGradient(0, 0, 0, 0, 0, 0.56);
    rg.addColorStop(0, cssRgb(p.glow));
    rg.addColorStop(1, cssRgb(p.glow, 0));
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(0, 0, 1, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  /* .world-sun (left 68%, top 11%, 220px) */
  if (p.sunOp > 0.004) {
    const breathe = narrow || reduced ? 1 : 0.96 + 0.08 * alternate(t, 8);
    ctx.save();
    ctx.globalAlpha = clamp(p.sunOp, 0, 1);
    ctx.translate(w * 0.68 + 110, h * 0.11 + 110);
    ctx.scale(breathe, breathe);
    ctx.beginPath();
    ctx.arc(0, 0, 110, 0, TAU);
    ctx.clip();
    const sx = (0.42 - 0.5) * 220;
    const sy = (0.40 - 0.5) * 220;
    const sr = 183.4 * 0.72;
    const sg = ctx.createRadialGradient(sx, sy, 0, sx, sy, sr);
    sg.addColorStop(0, "#fffbe8");
    sg.addColorStop(0.42 / 0.72, "#ffe9a8");
    sg.addColorStop(1, "rgba(255, 220, 140, 0)");
    ctx.fillStyle = sg;
    ctx.fillRect(-110, -110, 220, 220);
    ctx.restore();
  }

  /* .world-moon (left 76%, top 9%, 168px) + drop-shadow 빛무리 */
  if (p.moonOp > 0.004) {
    ctx.save();
    ctx.globalAlpha = clamp(p.moonOp, 0, 1);
    ctx.translate(w * 0.76 + 84, h * 0.09 + 84);
    const halo = ctx.createRadialGradient(0, 0, 30, 0, 0, 84 + 60);
    halo.addColorStop(0, "rgba(232, 238, 255, 0.5)");
    halo.addColorStop(0.55, "rgba(232, 238, 255, 0.22)");
    halo.addColorStop(1, "rgba(232, 238, 255, 0)");
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, 0, 84 + 60, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, 0, 84, 0, TAU);
    ctx.clip();
    const mx = (0.38 - 0.5) * 168;
    const my = (0.36 - 0.5) * 168;
    const mr = 149.7 * 0.72;
    const mg = ctx.createRadialGradient(mx, my, 0, mx, my, mr);
    mg.addColorStop(0, "#fffdf0");
    mg.addColorStop(0.52 / 0.72, "#f4f1d8");
    mg.addColorStop(1, "rgba(244, 241, 216, 0)");
    ctx.fillStyle = mg;
    ctx.fillRect(-84, -84, 168, 168);
    ctx.restore();
  }

  /* .world-stars i (46개 · 3.2s twinkle) */
  if (p.starsOp > 0.004) {
    ctx.save();
    ctx.fillStyle = "#fffbe0";
    if (!narrow) {
      ctx.shadowColor = "rgba(255, 248, 200, 0.85)";
      ctx.shadowBlur = 6;
    }
    const count = narrow ? 16 : scene.stars.length;
    for (let i = 0; i < count; i += 1) {
      const s = scene.stars[i];
      const v = reduced ? 0.85 : alternate(t, 3.2, -s.delay);
      const op = reduced ? 0.85 : 0.35 + 0.65 * v;
      const sc = reduced ? 1 : 0.85 + 0.25 * v;
      ctx.globalAlpha = clamp(p.starsOp * op, 0, 1);
      ctx.beginPath();
      ctx.arc(s.x * w, s.y * h, (s.size / 2) * sc, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  /* .world-cloud (280×84 · 3겹 원 · translateX -380 → 100vw+440 · scale) */
  const cloudColor = cssRgb(p.cloud);
  const cloudDefs = narrow ? SKY_CLOUD_DEFS.slice(0, 3) : SKY_CLOUD_DEFS;
  const sprite = cloudSpriteFor(cloudColor, !narrow, dpr);
  for (const c of cloudDefs) {
    let x;
    if (reduced) x = 900;
    else {
      const prog = (((t - c.delay) / c.dur) % 1 + 1) % 1;
      x = -380 + prog * (w + 820);
    }
    const s = c.scale;
    const cx = x + 140;
    const cy = (c.top / 100) * h + 42;
    ctx.globalAlpha = clamp(c.op, 0, 1);
    ctx.drawImage(sprite, cx - (140 + CLOUD_PAD) * s, cy - (42 + CLOUD_PAD) * s, (280 + CLOUD_PAD * 2) * s, (84 + CLOUD_PAD * 2) * s);
  }
  ctx.globalAlpha = 1;

  /* 축제(.is-festival): 오로라 3겹 + 반딧불 16개 */
  if (els.shell && els.shell.classList.contains("is-festival")) {
    drawAuroraScene(ctx, w, h, t, narrow, reduced);
    drawFestivalFirefliesScene(ctx, w, h, t, narrow, reduced);
  }
}

/* ---------------- 날씨 캔버스: 하늘 덮개 · 서리 · 눈송이 · 보슬비 · 잎 우산 · 유성우 ---------------- */

const LEAF_UMBRELLA_PATHS = {
  body: "M5 78 C 12 26 76 4 134 16 C 108 56 56 86 5 78 Z",
  stem: "M7 76 C 46 58 90 38 128 18",
  veins: "M40 62 C 52 62 62 56 70 46 M72 44 C 84 42 96 34 104 24",
};
let leafPathCache = null;
function leafPaths() {
  if (leafPathCache) return leafPathCache;
  leafPathCache = {
    body: new Path2D(LEAF_UMBRELLA_PATHS.body),
    stem: new Path2D(LEAF_UMBRELLA_PATHS.stem),
    veins: new Path2D(LEAF_UMBRELLA_PATHS.veins),
  };
  return leafPathCache;
}

function drawLeafUmbrellasScene(ctx, w, h, t, narrow, reduced) {
  const paths = leafPaths();
  const leaves = [
    { x: -70, y: -18, w: 260, rot: 14, flip: false, delay: 0, op: 0.92 },
    { x: w - 180, y: 0.06 * h, w: 260, rot: -16, flip: true, delay: -2.6, op: 0.92 },
    { x: 0.34 * w, y: -64, w: 170, rot: -6, flip: false, delay: -4, op: 0.8 },
  ];
  for (const L of leaves) {
    if (narrow && L.w === 170) continue;
    const v = reduced ? 0 : alternate(t, 6, L.delay);
    const rotDeg = L.rot + (-2 + 5 * v);
    const sc = L.w / 140;
    ctx.save();
    ctx.globalAlpha = L.op;
    ctx.translate(L.x + L.w / 2, L.y);
    ctx.rotate((rotDeg * Math.PI) / 180);
    ctx.scale(L.flip ? -sc : sc, sc);
    ctx.translate(-70, 0);
    ctx.fillStyle = "#7fb27a";
    ctx.fill(paths.body);
    ctx.lineCap = "round";
    ctx.strokeStyle = "#4f8560";
    ctx.lineWidth = 4;
    ctx.stroke(paths.stem);
    ctx.strokeStyle = "#5c9468";
    ctx.lineWidth = 3;
    ctx.stroke(paths.veins);
    ctx.restore();
  }
}

function drawWeatherScene(t) {
  const ctx = scene.weatherCtx;
  const w = state.vw;
  const h = state.vh;
  if (!ctx || !w || !h) return;
  const dpr = scene.dpr;
  const fx = scene.weather;
  const narrow = w <= 760;
  const reduced = state.reducedMotion;
  const weatherKey = state.weather?.key || "clear";
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;

  /* .world-weather-sky */
  if (weatherKey === "meteor") {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "rgba(10, 16, 60, 0.66)");
    g.addColorStop(0.46, "rgba(18, 28, 86, 0.42)");
    g.addColorStop(0.78, "rgba(16, 24, 70, 0.14)");
    g.addColorStop(1, "rgba(16, 24, 70, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  } else if (weatherKey === "rain") {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "rgba(96, 122, 138, 0.2)");
    g.addColorStop(0.55, "rgba(150, 175, 170, 0.06)");
    g.addColorStop(1, "rgba(90, 110, 130, 0.12)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }

  /* 겨울 서리 (.world-weather-frost, 겨울 시즌 켜짐) */
  if (state.season?.key === "winter" && state.season?.on) {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "rgba(206, 230, 255, 0.2)");
    g.addColorStop(0.52, "rgba(255, 246, 232, 0.1)");
    g.addColorStop(1, "rgba(200, 226, 255, 0.16)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }
  /* 계절 빛결 — 봄 연분홍 · 여름 맑은 초록/하늘빛 · 가을 호박빛 (아주 옅게) */
  if (state.season?.key && state.season.key !== "winter") {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    if (state.season.key === "spring") {
      g.addColorStop(0, "rgba(255, 206, 222, 0.16)"); g.addColorStop(0.6, "rgba(255, 234, 226, 0.06)"); g.addColorStop(1, "rgba(214, 240, 200, 0.08)");
    } else if (state.season.key === "summer") {
      g.addColorStop(0, "rgba(170, 224, 255, 0.14)"); g.addColorStop(0.6, "rgba(206, 244, 226, 0.06)"); g.addColorStop(1, "rgba(170, 232, 170, 0.08)");
    } else {
      g.addColorStop(0, "rgba(255, 190, 116, 0.16)"); g.addColorStop(0.6, "rgba(255, 214, 150, 0.07)"); g.addColorStop(1, "rgba(232, 180, 110, 0.09)");
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }

  /* 눈송이 (.world-snow i) — 흰색 그대로 (강제 다크에서 검은 점이 되지 않게) */
  for (const f of fx.snow) {
    const prog = (((t - f.delay) / f.dur) % 1 + 1) % 1;
    const x = f.left * w + f.drift * prog;
    const y = (1.22 * prog - 0.18) * h;
    const r = f.size / 2;
    if (y < -r || y > h + r) continue;
    ctx.save();
    ctx.globalAlpha = clamp(f.op, 0, 1);
    if (fx.heavy && !narrow) {
      ctx.shadowColor = "rgba(255, 255, 255, 0.55)";
      ctx.shadowBlur = 6;
    }
    const g = ctx.createRadialGradient(x - r * 0.24, y - r * 0.24, 0, x, y, r);
    g.addColorStop(0, "#ffffff");
    g.addColorStop(0.62, "#eef6ff");
    g.addColorStop(1, "rgba(238, 246, 255, 0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  /* 봄 벚꽃잎 — 천천히 흩날리며 회전 */
  if (fx.petals && fx.petals.length && !reduced) {
    for (const f of fx.petals) {
      const prog = (((t - f.delay) / f.dur) % 1 + 1) % 1;
      const sway = Math.sin(t * f.sway + f.phase) * f.amp;
      const x = f.left * w + f.drift * prog + sway;
      const y = (1.24 * prog - 0.2) * h + Math.cos(t * f.sway * 0.8 + f.phase) * 5;
      if (y < -20 || y > h + 20) continue;
      const edge = Math.min(1, prog / 0.08) * Math.min(1, (1 - prog) / 0.12);
      const r = f.size / 2;
      ctx.save();
      ctx.globalAlpha = clamp(f.op * edge, 0, 1);
      ctx.translate(x, y);
      ctx.rotate(f.rot + prog * f.spin);
      ctx.scale(1, 0.55 + 0.45 * Math.abs(Math.cos(t * f.sway * 1.4 + f.phase)));
      ctx.fillStyle = f.tone;
      ctx.beginPath();
      ctx.moveTo(0, -r * 1.15);
      ctx.quadraticCurveTo(r * 1.05, -r * 0.25, 0, r * 1.15);
      ctx.quadraticCurveTo(-r * 1.05, -r * 0.25, 0, -r * 1.15);
      ctx.fill();
      ctx.restore();
    }
  }

  /* 가을 단풍잎 — 살랑살랑 천천히 낙하 */
  if (fx.leaves && fx.leaves.length && !reduced) {
    for (const f of fx.leaves) {
      const prog = (((t - f.delay) / f.dur) % 1 + 1) % 1;
      const sway = Math.sin(t * f.sway + f.phase) * f.amp;
      const x = f.left * w + f.drift * prog + sway;
      const y = (1.24 * prog - 0.2) * h + Math.cos(t * f.sway * 0.6 + f.phase) * 6;
      if (y < -20 || y > h + 20) continue;
      const edge = Math.min(1, prog / 0.08) * Math.min(1, (1 - prog) / 0.12);
      const r = f.size / 2;
      ctx.save();
      ctx.globalAlpha = clamp(f.op * edge, 0, 1);
      ctx.translate(x, y);
      ctx.rotate(f.rot + prog * f.spin);
      ctx.scale(1, 0.5 + 0.5 * Math.abs(Math.cos(t * f.sway * 1.2 + f.phase)));
      ctx.fillStyle = f.tone;
      ctx.beginPath();
      ctx.moveTo(0, -r * 1.2);
      ctx.quadraticCurveTo(r * 1.15, -r * 0.35, r * 0.35, r * 0.5);
      ctx.quadraticCurveTo(r * 0.1, r * 0.9, 0, r * 1.15);
      ctx.quadraticCurveTo(-r * 0.1, r * 0.9, -r * 0.35, r * 0.5);
      ctx.quadraticCurveTo(-r * 1.15, -r * 0.35, 0, -r * 1.2);
      ctx.fill();
      ctx.restore();
    }
  }

  /* 여름 윤슬(낮) · 반딧불(밤) — 화면에 머물며 반짝 */
  if (fx.glints && fx.glints.length && !reduced) {
    const night = (state.time || "day") === "night";
    for (const f of fx.glints) {
      const tw = Math.max(0, Math.sin(t * f.speed + f.phase));
      const pulse = night ? 0.35 + 0.65 * tw * tw : 0.25 + 0.75 * tw * tw;
      if (pulse < 0.06) continue;
      const x = f.x * w + Math.sin(t * 0.19 + f.phase) * 16 + f.driftX;
      const y = f.y * h + Math.cos(t * 0.15 + f.phase * 1.4) * 12 + f.driftY;
      const rr = night ? f.size * 1.55 : f.size;
      ctx.save();
      ctx.globalAlpha = clamp(pulse * f.op, 0, 1);
      if (night) {
        ctx.shadowColor = "rgba(255, 236, 150, 0.85)";
        ctx.shadowBlur = narrow ? 0 : 10;
      }
      const g = ctx.createRadialGradient(x, y, 0, x, y, rr * 2.4);
      if (night) {
        g.addColorStop(0, "#fffce0"); g.addColorStop(0.42, "rgba(255, 233, 138, 0.85)"); g.addColorStop(1, "rgba(255, 233, 138, 0)");
      } else {
        g.addColorStop(0, "rgba(255, 255, 246, 0.98)"); g.addColorStop(0.45, "rgba(255, 246, 200, 0.62)"); g.addColorStop(1, "rgba(255, 244, 190, 0)");
      }
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, rr * 2.4, 0, TAU);
      ctx.fill();
      if (!night && f.big) {
        ctx.strokeStyle = "rgba(255, 255, 240, 0.85)";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(x - rr * 3.2, y); ctx.lineTo(x + rr * 3.2, y);
        ctx.moveTo(x, y - rr * 3.2); ctx.lineTo(x, y + rr * 3.2);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  /* 보슬비 (.world-rain i) */
  if (weatherKey === "rain") {
    for (const r of fx.rain) {
      const prog = (((t - r.delay) / r.dur) % 1 + 1) % 1;
      const x = r.left * w - 0.16 * w * prog;
      const y = (1.40 * prog - 0.48) * h;
      ctx.save();
      ctx.globalAlpha = clamp(r.op, 0, 1);
      ctx.translate(x + 1, y + r.len / 2);
      ctx.rotate((14 * Math.PI) / 180);
      const g = ctx.createLinearGradient(0, -r.len / 2, 0, r.len / 2);
      g.addColorStop(0, "rgba(206, 228, 255, 0)");
      g.addColorStop(1, "rgba(196, 222, 255, 0.78)");
      ctx.strokeStyle = g;
      ctx.lineWidth = 2;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(0, -r.len / 2);
      ctx.lineTo(0, r.len / 2);
      ctx.stroke();
      ctx.restore();
    }
    drawLeafUmbrellasScene(ctx, w, h, t, narrow, reduced);
  }

  /* 유성우 (.world-meteors i + b ✦) */
  if (weatherKey === "meteor") {
    for (const m of fx.meteors) {
      const p = (((t - m.delay) / m.dur) % 1 + 1) % 1;
      if (p >= 0.19) continue;
      let tx, ty, sc, op;
      if (p < 0.15) {
        const a = p / 0.15;
        tx = -0.52 * w * a;
        ty = 0.30 * h * a;
        sc = 0.4 + 0.68 * a;
        op = p < 0.03 ? p / 0.03 : 1 - 0.05 * ((p - 0.03) / 0.12);
      } else {
        const a = (p - 0.15) / 0.04;
        tx = -0.52 * w - 0.04 * w * a;
        ty = 0.30 * h + 0.02 * h * a;
        sc = 1.08 - 0.08 * a;
        op = 0.95 * (1 - a);
      }
      ctx.save();
      ctx.globalAlpha = clamp(op, 0, 1);
      ctx.translate(m.left * w + tx, m.top * h + ty);
      ctx.rotate((152 * Math.PI) / 180);
      ctx.scale(sc, 1);
      const g = ctx.createLinearGradient(-m.len / 2, 0, m.len / 2, 0);
      g.addColorStop(0, "rgba(210, 228, 255, 0)");
      g.addColorStop(0.68, "rgba(220, 236, 255, 0.85)");
      g.addColorStop(1, "#ffffff");
      ctx.fillStyle = g;
      ctx.fillRect(-m.len / 2, -1, m.len, 2);
      ctx.restore();
    }
    ctx.save();
    ctx.font = "12px 'Pretendard', 'Noto Sans KR', system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#fff7cf";
    ctx.shadowColor = "rgba(255, 236, 170, 0.9)";
    ctx.shadowBlur = 8;
    for (const s of fx.meteorStars) {
      const v = reduced ? 0.85 : alternate(t, 2.4, -s.delay);
      const sc = 0.85 + 0.3 * v;
      ctx.save();
      ctx.globalAlpha = 0.35 + 0.65 * v;
      ctx.translate(s.left * w, s.top * h);
      ctx.scale(sc, sc);
      ctx.fillText("✦", 0, 0);
      ctx.restore();
    }
    ctx.restore();
  }
}

/* ---------------- 섹터 아트: DOM SVG → 캔버스 비트맵 (3200×1700 · 시간대별 재굽기) ---------------- */

function stripSvgOuter(markup) {
  return String(markup || "").trim().replace(/^<svg[^>]*>/, "").replace(/<\/svg>$/, "");
}

function buildSectorArtSvgString() {
  /* 맨 아래(.world-foreground 높이 260 중 하단 132px) 초록 물결 베일도 여기에 함께 굽습니다. */
  const veil = `<defs><linearGradient id="wfFgVeil" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7ca486" stop-opacity="0"/><stop offset="0.46" stop-color="#7ca486" stop-opacity="0.42"/><stop offset="1" stop-color="#6e967c" stop-opacity="0.86"/></linearGradient></defs><rect x="0" y="1568" width="3200" height="132" fill="url(#wfFgVeil)"/>`;
  const raw = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 3200 1700" width="3200" height="1700" preserveAspectRatio="none"><style>${ART_SVG_RULES}</style>`
    + stripSvgOuter(buildFarMarkup())
    + stripSvgOuter(buildMidMarkup(ART_SFX))
    + stripSvgOuter(buildPropsMarkup(ART_SFX))
    + veil
    + `</svg>`;
  const cs = els.shell ? getComputedStyle(els.shell) : null;
  return raw.replace(/var\((--[A-Za-z0-9-]+)\)/g, (m, name) => {
    const val = cs ? String(cs.getPropertyValue(name) || "").trim() : "";
    return val || "rgba(0, 0, 0, 0)";
  });
}

function loadArtAssetDataUrl(path) {
  const map = scene.art.assetPromises;
  if (!map.has(path)) {
    const p = fetch(path)
      .then((res) => {
        if (!res.ok) throw new Error(String(res.status));
        return res.blob();
      })
      .then((blob) => new Promise((resolve, reject) => {
        const fr = new FileReader();
        fr.onload = () => resolve(String(fr.result || ""));
        fr.onerror = () => reject(fr.error);
        fr.readAsDataURL(blob);
      }))
      .catch(() => "");
    map.set(path, p);
  }
  return map.get(path);
}

async function rasterizeSectorArt(slot) {
  const token = (scene.art.token += 1);
  scene.art.busy = true;
  scene.art.slot = slot;
  let url = "";
  try {
    const svg0 = buildSectorArtSvgString();
    const paths = [];
    svg0.replace(ART_ASSET_RE, (m, p) => {
      if (paths.indexOf(p) < 0) paths.push(p);
      return m;
    });
    const datas = await Promise.all(paths.map((p) => loadArtAssetDataUrl(p)));
    if (token !== scene.art.token) return;
    let svg = svg0;
    paths.forEach((p, i) => {
      if (datas[i]) svg = svg.split(`href="${p}"`).join(`href="${datas[i]}"`);
    });
    url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
    const img = new Image();
    img.src = url;
    await img.decode();
    if (token !== scene.art.token) return;
    let off = scene.art.off;
    if (!off) {
      off = document.createElement("canvas");
      off.width = SECTOR_W;
      off.height = WORLD_H;
      scene.art.off = off;
    }
    const octx = off.getContext("2d");
    octx.clearRect(0, 0, SECTOR_W, WORLD_H);
    /* 강제 다크가 캔버스로 그리는 이미지까지 감쇠시키는 기기에서는(표본 179) 그 배율을 되돌립니다. */
    await probeImageDimGain();
    if (token !== scene.art.token) return;
    octx.filter = gainFilter();
    octx.drawImage(img, 0, 0, SECTOR_W, WORLD_H);
    octx.filter = "none";
    scene.art.offSlot = slot;
    scene.artDirty = true;
    if (!scene.raf) drawSectorArtCanvas();
  } catch (err) {
    /* SVG 굽기 실패 시 이전 아트 / 하늘 캔버스를 그대로 둡니다. */
  } finally {
    if (url) URL.revokeObjectURL(url);
    if (token === scene.art.token) scene.art.busy = false;
  }
}

function refreshSectorArt() {
  const slot = state.time || "day";
  if (!scene.art.busy && scene.art.offSlot === slot && scene.art.off) {
    scene.artDirty = true;
    drawSectorArtCanvas();
    return;
  }
  if (scene.art.busy && scene.art.pendingSlot === slot) return;
  scene.art.pendingSlot = slot;
  void rasterizeSectorArt(slot);
}

function drawSectorArtCanvas() {
  const ctx = scene.artCtx;
  if (!ctx) return;
  const { vw, vh } = viewportSize();
  if (!vw || !vh) return;
  const dpr = scene.dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, vw, vh);
  const off = scene.art.off;
  scene.artDirty = true;
  if (!off) return;
  const z = state.zoom || 1;
  const sw = SECTOR_W * z;
  const sh = WORLD_H * z;
  const sectors = state.worldSectors || MIN_SECTORS;
  const first = Math.max(0, Math.floor(-state.panX / sw));
  const last = Math.min(sectors - 1, Math.floor((vw - state.panX - 0.5) / sw));
  ctx.imageSmoothingEnabled = true;
  if ("imageSmoothingQuality" in ctx) ctx.imageSmoothingQuality = "high";
  for (let s = first; s <= last; s += 1) {
    const dx = state.panX + s * sw;
    ctx.drawImage(off, 0, 0, SECTOR_W, WORLD_H, dx, state.panY, sw + 0.5, sh);
  }
  scene.artDirty = false;
}

/* 작은 인라인 SVG(겨울 눈사람·리스 · 나무 옆 소품)를 배경 이미지로 바꿔 강제 다크 변환을 피합니다.
   (svg 자식은 CSS 로 숨기고, svg 박스 배경에 같은 그림을 data URL 이미지로 칠합니다) */
function upgradeInlineSvgArt(root) {
  if (!root || !root.querySelectorAll) return;
  root.querySelectorAll(".world-winter-deco > svg, .world-tree-prop > svg").forEach((svg) => {
    if (svg.dataset.imgArt === "1") return;
    svg.dataset.imgArt = "1";
    const vb = String(svg.getAttribute("viewBox") || "").trim().split(/[\s,]+/).map(Number);
    if (vb.length === 4 && vb[2] > 0 && vb[3] > 0) {
      svg.style.aspectRatio = `${vb[2]} / ${vb[3]}`;
      svg.style.height = "auto";
    }
    let s = svg.outerHTML;
    if (!/xmlns=/.test(s)) s = s.replace(/^<svg/, '<svg xmlns="http://www.w3.org/2000/svg"');
    svg.style.backgroundImage = `url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(s)}")`;
    svg.style.backgroundSize = "100% 100%";
    svg.style.backgroundRepeat = "no-repeat";
    svg.classList.add("svg-as-img");
  });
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
  // 2단계: 시냇물·흙길을 타일 아래 끝까지 이어(아래쪽 둥근 캡이 화면 안에 보이지 않게)
  const STREAM_D = "M1008 836 C 1120 940 1250 1022 1150 1162 C 1062 1290 1220 1420 1120 1760";
  const PATH_D = "M420 856 C 248 966 566 1086 358 1236 C 198 1358 362 1506 118 1760";
  return `
    <svg class="world-svg world-mid-svg" viewBox="0 0 3200 1700" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="wfHillSoft${sfx}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="var(--wf-hill-soft)"/>
          <stop offset="1" stop-color="var(--wf-ground-1)"/>
        </linearGradient>
        <linearGradient id="wfGroundGrad${sfx}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="var(--wf-ground-1)"/>
          <stop offset="0.55" stop-color="var(--wf-ground-2)"/>
          <stop offset="1" stop-color="var(--wf-ground-3)"/>
        </linearGradient>
        <linearGradient id="wfStreamGrad${sfx}" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="var(--wf-stream-1)"/>
          <stop offset="0.55" stop-color="var(--wf-stream-2)"/>
          <stop offset="1" stop-color="var(--wf-stream-1)"/>
        </linearGradient>
        <linearGradient id="wfBankGrad${sfx}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="var(--wf-bank)" stop-opacity="0.9"/>
          <stop offset="1" stop-color="var(--wf-bank)" stop-opacity="0.55"/>
        </linearGradient>
        <pattern id="wfStreamTex${sfx}" patternUnits="userSpaceOnUse" width="880" height="880">
          <image href="assets/world/wc-water-wash.webp" x="0" y="0" width="880" height="880" preserveAspectRatio="xMidYMid slice"/>
        </pattern>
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
        <radialGradient id="wfBushGrad${sfx}" cx="50%" cy="42%" r="62%">
          <stop offset="0" stop-color="var(--wf-bush)" stop-opacity="0.9"/>
          <stop offset="0.6" stop-color="var(--wf-bush)" stop-opacity="0.58"/>
          <stop offset="1" stop-color="var(--wf-bush)" stop-opacity="0"/>
        </radialGradient>
        <radialGradient id="wfCrownGrad${sfx}" cx="50%" cy="44%" r="60%">
          <stop offset="0" stop-color="var(--wf-hill-crown)" stop-opacity="0.95"/>
          <stop offset="0.68" stop-color="var(--wf-hill-crown)" stop-opacity="0.46"/>
          <stop offset="1" stop-color="var(--wf-hill-crown)" stop-opacity="0"/>
        </radialGradient>
        <linearGradient id="wfGroveGrad${sfx}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="var(--wf-grove)" stop-opacity="0.78"/>
          <stop offset="1" stop-color="var(--wf-grove)" stop-opacity="0.34"/>
        </linearGradient>
        <linearGradient id="wfFrontShade${sfx}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="var(--wf-shade)" stop-opacity="0"/>
          <stop offset="1" stop-color="var(--wf-shade)" stop-opacity="0.24"/>
        </linearGradient>
      </defs>

      <!-- 중경 앞쪽 언덕 능선 (섹터 경계 y·접선이 이어지는 주기 곡선) -->
      <path class="wf-hill-soft" fill="url(#wfHillSoft${sfx})" d="M0 880 C 340 836 700 890 1070 862 C 1460 832 1820 884 2240 854 C 2600 834 2860 924 3200 880 L3200 1700 L0 1700 Z"/>
      <path fill="url(#wfGroundGrad${sfx})" d="M0 950 C 380 902 720 950 1080 930 C 1460 908 1820 946 2240 922 C 2620 900 2820 998 3200 950 L3200 1700 L0 1700 Z"/>

      <!-- 2단계: 수채화 언덕 워시 (초록·연노랑 파스텔 번짐 — 잔디 바닥에만 얉게, 좌우·위 알파 페이드로 이음새 0) -->
      <image class="wf-hill-wash-img" href="assets/world/wc-hill-wash.webp" x="0" y="900" width="3200" height="800" preserveAspectRatio="none" opacity="0.42"/>

      <!-- 뒤쪽 덤불 실루엣 (딱딱한 단색 타원 → 부드러운 방사형 그라데이션) -->
      <g class="wf-bushes" fill="url(#wfBushGrad${sfx})">
        <ellipse cx="0" cy="900" rx="170" ry="62"/><ellipse cx="430" cy="884" rx="150" ry="56"/>
        <ellipse cx="760" cy="912" rx="215" ry="62"/><ellipse cx="1440" cy="900" rx="235" ry="66"/>
        <ellipse cx="1930" cy="884" rx="195" ry="60"/><ellipse cx="2300" cy="906" rx="170" ry="56"/>
        <ellipse cx="2680" cy="890" rx="215" ry="64"/><ellipse cx="3200" cy="900" rx="170" ry="62"/>
      </g>

      <!-- 햇살 언덕 빛무리 -->
      <ellipse cx="2000" cy="1060" rx="520" ry="190" fill="url(#wfSunPool${sfx})"/>
      <!-- 달빛 숲 빛무리 -->
      <ellipse cx="2840" cy="1030" rx="360" ry="200" fill="url(#wfMoonPool${sfx})"/>

      <!-- 달빛 숲 뒤편 나무 그늘 (부드러운 수채화 실루엣) -->
      <g class="wf-moon-grove" fill="url(#wfGroveGrad${sfx})">
        <ellipse cx="2660" cy="846" rx="88" ry="70"/><rect x="2650" y="846" width="18" height="70" rx="8"/>
        <ellipse cx="2850" cy="812" rx="110" ry="84"/><rect x="2838" y="820" width="22" height="86" rx="9"/>
        <ellipse cx="3040" cy="838" rx="96" ry="76"/><rect x="3028" y="838" width="20" height="78" rx="8"/>
        <ellipse cx="3120" cy="870" rx="64" ry="56"/><rect x="3110" y="862" width="16" height="66" rx="7"/>
      </g>

      <!-- 개울가: 수채화 물길 — 부드러운 물가 띠 · 물빛 그라데이션 · 물결 워시 · 흰 하이라이트 -->
      <ellipse class="wf-stream-source" cx="1006" cy="850" rx="76" ry="36" fill="var(--wf-stream-1)" opacity="0.95"/>
      <path d="${STREAM_D}" fill="none" stroke="url(#wfBankGrad${sfx})" stroke-width="180" stroke-linecap="round" opacity="0.5"/>
      <path d="${STREAM_D}" fill="none" stroke="url(#wfStreamGrad${sfx})" stroke-width="112" stroke-linecap="round"/>
      <path class="wf-stream-texture" d="${STREAM_D}" fill="none" stroke="url(#wfStreamTex${sfx})" stroke-width="108" stroke-linecap="round" opacity="0.86"/>
      <path class="wf-stream-glow" d="${STREAM_D}" fill="none" stroke="rgba(255,255,255,0.20)" stroke-width="40" stroke-linecap="round"/>
      <path class="wf-stream-shine" d="${STREAM_D}" fill="none" stroke="rgba(255,255,255,0.58)" stroke-width="7" stroke-linecap="round" stroke-dasharray="30 126"/>
      <g class="wf-sparkles">${sparkles}</g>

      <!-- 돌길 뜰: 구불구불한 흙길과 디딤돌 -->
      <path d="${PATH_D}" fill="none" stroke="url(#wfBankGrad${sfx})" stroke-width="180" stroke-linecap="round" opacity="0.34"/>
      <path d="${PATH_D}" fill="none" stroke="url(#wfPathGrad${sfx})" stroke-width="128" stroke-linecap="round"/>
      <path d="${PATH_D}" fill="none" stroke="rgba(255,255,255,0.18)" stroke-width="72" stroke-linecap="round"/>
      <g class="wf-stepping-stones">${stones}</g>

      <!-- 햇살 언덕 둥근 능선 (부드러운 빛무리) -->
      <path class="wf-hill-crown" fill="url(#wfCrownGrad${sfx})" d="M1610 1030 C 1760 906 2190 900 2360 1008 C 2230 1090 1730 1098 1610 1030 Z"/>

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

  // 2단계: 수채화 들꽃 스프라이트 (정원 base_watercolor 자산 재사용 — 나무와 같은 붓터치)
  const wcFlower = (href, cx, baseY, h, ratio) => {
    const w = Math.round(h * ratio);
    return `<image href="assets/garden/base_watercolor/${href}" x="${(cx - w / 2).toFixed(0)}" y="${(baseY - h).toFixed(0)}" width="${w}" height="${h}" preserveAspectRatio="xMidYMax meet"/>`;
  };
  const DAISY_RATIO = 250 / 320, PINK_RATIO = 360 / 258;
  const wcFlowers = [
    wcFlower("wildflowers-daisy.webp", 1690, 1300, 122, DAISY_RATIO),
    wcFlower("wildflowers-daisy.webp", 2115, 1335, 112, DAISY_RATIO),
    wcFlower("wildflowers-daisy.webp", 1955, 1500, 132, DAISY_RATIO),
    wcFlower("wildflowers-daisy.webp", 2948, 1430, 108, DAISY_RATIO),
    wcFlower("wildflowers-daisy.webp", 636, 1128, 100, DAISY_RATIO),
    wcFlower("wildflowers-pink.webp", 2300, 1490, 112, PINK_RATIO),
    wcFlower("wildflowers-pink.webp", 1668, 1490, 116, PINK_RATIO),
    wcFlower("wildflowers-pink.webp", 2200, 1300, 96, PINK_RATIO),
    wcFlower("wildflowers-pink.webp", 1318, 1152, 96, PINK_RATIO),
    wcFlower("wildflowers-pink.webp", 2510, 1240, 96, PINK_RATIO),
    wcFlower("wildflowers-daisy.webp", 884, 1318, 100, DAISY_RATIO),
  ].join("");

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
      <g class="wf-wc-flowers">${wcFlowers}</g>
      <use href="#wfBench${sfx}" transform="translate(1775 1300)"/>

      <!-- ===== 달빛 숲: 버섯등 ===== -->
      <use href="#wfMushroomLamp${sfx}" transform="translate(2465 1220) scale(0.95)"/>
      <use href="#wfMushroomLamp${sfx}" transform="translate(2845 1215) scale(0.88)"/>
      <use href="#wfMushroomLamp${sfx}" transform="translate(2705 1435) scale(1.05)"/>
      <use href="#wfMushroomLamp${sfx}" transform="translate(3008 1310) scale(0.92)"/>
      <use href="#wfMushroomLamp${sfx}" transform="translate(3090 1408) scale(0.95)"/>
    </svg>`;
}

/* 2026-12-28: 전경 수채화 풀숲 띠(assets/world/wc-grass-strip.webp)는 화면 고정 캔버스(#worldFgCanvas)가
   그립니다. background-image 는 강제 다크에서 50% 검은 막이 덮이고, 배경 그라디언트 베일은
   캔버스 아트 SVG 맨 아래에 함께 굽기 때문입니다. */
function crittersMarkup() {
  const birds = [
    { top: 13, size: 74, dur: 42, delay: -6, flip: false, op: 0.85 },
    { top: 22, size: 56, dur: 56, delay: -30, flip: false, op: 0.68 },
    { top: 31, size: 62, dur: 49, delay: -18, flip: true, op: 0.75 },
  ];
  const birdsHtml = birds.map((b) =>
    `<span class="world-bird ${b.flip ? "is-flip" : ""}" style="top:${b.top}%;--size:${b.size}px;--dur:${b.dur}s;--delay:${b.delay}s;--op:${b.op}"><canvas class="world-bird-img" data-img-src="assets/visitors/forest-bird-idle.svg" aria-hidden="true"></canvas></span>`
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
    return `<span class="world-animal-route world-animal-${a.key}" style="--from-px:${fromPx}px;--to-px:${toPx}px;top:${a.y}%;--size:${a.size}px;--dur:${a.dur}s;--delay:${a.delay}s" aria-label="${escapeHtml(a.label)}"><span class="world-animal-body"><canvas class="world-animal-img" data-img-src="${a.asset}" aria-hidden="true"></canvas></span></span>`;
  }).join("");
}

/* ---------------- ❄️ 겨울 시즌 구역 장식 · 🏕️ 나무 옆 소품 아트워크 ---------------- */

function winterSnowmanSvg() {
  return `<svg viewBox="0 0 100 128" aria-hidden="true">
    <ellipse cx="50" cy="122" rx="34" ry="7" fill="rgba(150,185,215,0.36)"/>
    <circle cx="50" cy="94" r="27" fill="#f7fbff" stroke="#c9dcee" stroke-width="2"/>
    <circle cx="50" cy="58" r="20" fill="#fbfdff" stroke="#c9dcee" stroke-width="2"/>
    <circle cx="50" cy="30" r="15" fill="#ffffff" stroke="#c9dcee" stroke-width="2"/>
    <path d="M30 4 H70 L64 18 H36 Z" fill="#6f9bc7"/>
    <rect x="30" y="16" width="40" height="6" rx="3" fill="#9bc2e6"/>
    <circle cx="45" cy="27" r="2.2" fill="#3e5668"/><circle cx="55" cy="27" r="2.2" fill="#3e5668"/>
    <path d="M50 31 L60 35 L50 37 Z" fill="#f39a4a"/>
    <circle cx="50" cy="48" r="2" fill="#3e5668"/><circle cx="50" cy="62" r="2" fill="#3e5668"/><circle cx="50" cy="77" r="2" fill="#3e5668"/>
    <path d="M28 76 L8 64 M28 80 L6 84 M72 76 L92 64 M72 80 L94 84" stroke="#8b6a48" stroke-width="3.5" stroke-linecap="round"/>
    <path d="M34 46 Q50 54 66 46" stroke="#e8748c" stroke-width="6" fill="none" stroke-linecap="round"/>
  </svg>`;
}

function winterWreathSvg() {
  return `<svg viewBox="0 0 96 120" aria-hidden="true">
    <ellipse cx="48" cy="114" rx="26" ry="6" fill="rgba(150,185,215,0.3)"/>
    <rect x="44" y="56" width="8" height="58" rx="3" fill="#8b6a48"/>
    <path d="M62 86 L82 76 L86 80 L66 92 Z" fill="#a8865e"/>
    <circle cx="48" cy="36" r="26" fill="none" stroke="#4f8a63" stroke-width="11"/>
    <circle cx="48" cy="36" r="26" fill="none" stroke="#79b487" stroke-width="4" stroke-dasharray="7 9"/>
    <circle cx="48" cy="10" r="4" fill="#e2576e"/><circle cx="26" cy="22" r="3.4" fill="#ffd166"/>
    <circle cx="70" cy="22" r="3.6" fill="#e2576e"/><circle cx="24" cy="46" r="3.2" fill="#9bd3f5"/>
    <circle cx="72" cy="46" r="3.4" fill="#ffd166"/>
    <path d="M48 60 l8 4 -8 6 -8 -6 z" fill="#e2576e"/>
    <path d="M34 52 q14 8 28 0" stroke="#f4f9ff" stroke-width="4" fill="none" stroke-linecap="round"/>
  </svg>`;
}

function winterDecosMarkup() {
  return `
    <span class="world-winter-deco world-winter-deco-1">${winterSnowmanSvg()}</span>
    <span class="world-winter-deco world-winter-deco-2">${winterSnowmanSvg()}</span>
    <span class="world-winter-deco world-winter-deco-3">${winterWreathSvg()}</span>
    <span class="world-winter-deco world-winter-deco-4">${winterWreathSvg()}</span>`;
}

const SIDE_PROP_SVG = {
  sign: `<svg viewBox="0 0 72 92" aria-hidden="true">
    <ellipse cx="36" cy="86" rx="24" ry="5" fill="rgba(40,70,52,0.22)"/>
    <rect x="32" y="34" width="8" height="54" rx="3" fill="#9a7b52"/>
    <path d="M8 14 H60 Q66 14 66 20 V38 Q66 44 60 44 H8 Q2 44 2 38 V20 Q2 14 8 14 Z" fill="#f6e6c4" stroke="#a88554" stroke-width="2.5"/>
    <path d="M14 24 H54 M14 33 H42" stroke="#a88554" stroke-width="3" stroke-linecap="round"/>
    <path d="M36 50 l5 2.6 -5 4 -5 -4 z" fill="#e2576e"/>
  </svg>`,
  bench: `<svg viewBox="0 0 84 60" aria-hidden="true">
    <ellipse cx="42" cy="55" rx="36" ry="5" fill="rgba(40,70,52,0.2)"/>
    <rect x="14" y="6" width="6" height="26" rx="2" fill="#8a6238"/>
    <rect x="64" y="6" width="6" height="26" rx="2" fill="#8a6238"/>
    <rect x="8" y="14" width="68" height="12" rx="4" fill="#c9975b" stroke="#8a6238" stroke-width="2.2"/>
    <rect x="6" y="30" width="72" height="10" rx="3" fill="#d6a76b" stroke="#8a6238" stroke-width="2.2"/>
    <rect x="14" y="40" width="6" height="15" rx="2" fill="#8a6238"/>
    <rect x="64" y="40" width="6" height="15" rx="2" fill="#8a6238"/>
  </svg>`,
  lantern: `<svg viewBox="0 0 56 96" aria-hidden="true">
    <ellipse cx="28" cy="91" rx="18" ry="5" fill="rgba(40,70,52,0.22)"/>
    <circle class="world-prop-glow" cx="28" cy="34" r="24" fill="rgba(255,214,120,0.55)"/>
    <rect x="25" y="46" width="6" height="44" rx="3" fill="#6f5236"/>
    <path d="M14 18 L28 4 L42 18 Z" fill="#5b4632"/>
    <rect x="15" y="18" width="26" height="28" rx="7" fill="#ffd98a" stroke="#5b4632" stroke-width="2.5"/>
    <circle cx="28" cy="32" r="6" fill="#fff7d6"/>
    <rect x="14" y="44" width="28" height="5" rx="2.5" fill="#5b4632"/>
  </svg>`,
  snowman: `<svg viewBox="0 0 60 84" aria-hidden="true">
    <ellipse cx="30" cy="79" rx="20" ry="4.5" fill="rgba(120,160,200,0.35)"/>
    <circle cx="30" cy="60" r="17" fill="#f7fbff" stroke="#c9dcee" stroke-width="2"/>
    <circle cx="30" cy="36" r="12.5" fill="#fbfdff" stroke="#c9dcee" stroke-width="2"/>
    <circle cx="30" cy="18" r="9.5" fill="#ffffff" stroke="#c9dcee" stroke-width="2"/>
    <path d="M17 2 H43 L40 10 H20 Z" fill="#6f9bc7"/>
    <rect x="17" y="9" width="26" height="4" rx="2" fill="#9bc2e6"/>
    <circle cx="27" cy="16" r="1.5" fill="#3e5668"/><circle cx="33" cy="16" r="1.5" fill="#3e5668"/>
    <path d="M30 19 L36 21.5 L30 23 Z" fill="#f39a4a"/>
    <circle cx="30" cy="33" r="1.4" fill="#3e5668"/><circle cx="30" cy="43" r="1.4" fill="#3e5668"/>
    <path d="M16 40 Q30 47 44 40" stroke="#e8748c" stroke-width="4" fill="none" stroke-linecap="round"/>
  </svg>`,
  tent: `<svg viewBox="0 0 96 68" aria-hidden="true">
    <ellipse cx="48" cy="62" rx="42" ry="5" fill="rgba(40,70,52,0.2)"/>
    <path d="M8 62 L48 6 L88 62 Z" fill="#e8b06a" stroke="#9b6a34" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="M48 6 L48 62" stroke="#9b6a34" stroke-width="2" opacity="0.55"/>
    <path d="M48 62 L36 62 L48 30 L60 62 Z" fill="#7a4f2a"/>
    <path d="M8 62 L2 56 M88 62 L94 56" stroke="#9b6a34" stroke-width="2.5" stroke-linecap="round"/>
    <path d="M44 6 H52 L50 0 H46 Z" fill="#e2576e"/>
  </svg>`,
};

function sidePropMarkup(propKey) {
  const key = SIDE_PROP_MAP.has(propKey) ? propKey : "none";
  if (key === "none") return "";
  return `<span class="world-tree-prop world-tree-prop-${key}" data-side-prop="${key}" aria-hidden="true">${SIDE_PROP_SVG[key] || ""}</span>`;
}

/* ---------------- 섹터 타일 풀(가상화) ---------------- */

function tileInnerHtml(tileIndex) {
  /* 2026-12-28: 원경 산 · 언덕 · 개울 · 돌길 · 꽃밭 · 소품 SVG 레이어는 캔버스 아트(#worldArtCanvas)로 옮겼습니다.
     강제 다크모드에서도 원색을 유지하려고 DOM SVG 대신 캔버스에 구워 그립니다. */
  return `
    <div class="world-props world-winter-decos" aria-hidden="true">${winterDecosMarkup()}</div>
    <div class="world-sector-animals" aria-hidden="true">${animalsMarkup()}</div>
    <div class="world-entities world-sector-entities"></div>
    <div class="world-sector-critters" aria-hidden="true">${crittersMarkup()}</div>`;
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
    upgradeInlineSvgArt(tile);
    hydrateWorldCanvases(tile);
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
    return `<span class="world-tree-deco world-tree-deco-${index + 1}"><canvas class="world-deco-img" data-img-src="${deco.asset}" aria-hidden="true"></canvas></span>`;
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
  const species = normalizeTreeSpecies(tree.tree_species);
  const speciesAsset = speciesAssetFor(species);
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
  el.dataset.traitCls = trait.cls;
  el.dataset.loveTier = String(loveTier.key);
  el.dataset.treeSpecies = species;
  if (species !== "classic") el.classList.add(`is-species-${species}`);
  el.style.left = `${tree.x_pct}%`;
  el.style.top = `${tree.y_pct}%`;
  el.style.zIndex = String(Math.round(tree.y_pct * 10));
  el.style.setProperty("--art", `${art}px`);
  el.style.setProperty("--crown-y", `${Math.round(-art * crownFactor)}px`);
  /* 2단계: 이웃 뱃지는 스프라이트의 투명 여백을 건너뛰고 나무의 실제 잎 꼭대기(위에서 2%)에 붙습니다. */
  const crownTop = species !== "classic" ? speciesCrownTopFraction(tree.tree_stage) : crownTopFraction(tree.tree_stage);
  el.style.setProperty("--badge-y", `${-Math.round(art * (0.964 - crownTop + 0.02))}px`);
  el.style.setProperty("--sway-dur", `${swayDur}s`);
  el.style.setProperty("--sway-delay", `${swayDelay}s`);
  const propMeta = SIDE_PROP_MAP.get(tree.side_prop);
  const propLabel = propMeta && propMeta.key !== "none" ? `, 옆 소품 ${propMeta.label}` : "";
  el.setAttribute("aria-label", `${tree.sector_idx + 1}번 숲 · ${tree.garden_name} — ${trait.label}, 마음 ${tree.record_days}일째${isMe ? ", 내 나무" : ""}${neighbor ? (neighbor.is_mutual ? ", 맞이웃" : ", 이웃") : ""}${loveTier.key ? `, 받은 마음 ${Math.round(Number(tree.cheer_count) || 0)}개` : ""}${propLabel}. 눌러서 관찰하기`);
  el.innerHTML = `
    <span class="world-tree-anchor">
    <canvas class="world-tree-aura" aria-hidden="true"></canvas>
    <canvas class="world-tree-glow" aria-hidden="true"></canvas>
    <span class="world-tree-shadow" aria-hidden="true"></span>
    <span class="world-tree-plate" aria-hidden="true">
      <span class="world-tree-sway">
        <canvas class="world-tree-sprite" data-sprite-src="${speciesAsset || stage.asset}" data-art="${art}"${speciesAsset ? ` data-species="${species}" data-species-scale="${speciesStageScale(tree.tree_stage)}"` : ""} aria-hidden="true"></canvas>
      </span>
    </span>
    <span class="world-tree-particles" aria-hidden="true">${particlesMarkup(tree, trait)}</span>
    <span class="world-tree-love" aria-hidden="true">${loveSparklesMarkup(loveTier, seed)}</span>
    ${neighborMark}
    ${sidePropMarkup(tree.side_prop)}
    <span class="world-tree-decos" aria-hidden="true">${decorationsMarkup(tree)}</span>
    <span class="world-tree-tag"><span class="world-tree-tag-trait" aria-hidden="true">${trait.icon}</span><b>${escapeHtml(tree.garden_name)}</b>${isMe ? '<em>내 나무</em>' : ""}${neighborTag}<small>마음 ${Math.max(0, Number(tree.record_days) || 0)}일째</small>${Number(tree.cheer_count) > 0 ? `<span class="world-tree-cheer" data-tree-cheer>💛 ${Number(tree.cheer_count)}</span>` : '<span class="world-tree-cheer" data-tree-cheer hidden></span>'}</span>
    </span>`;
  /* 후광·받은 마음 오라는 CSS 그라디언트 대신 캔버스 픽셀로 그립니다(강제 다크 불변). */
  paintTreeAuraCanvases(el, art);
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
    <canvas class="world-slot-ring" aria-hidden="true"></canvas>
    <span class="world-slot-plus" aria-hidden="true">＋</span>
    <span class="world-slot-label">빈 자리</span>
    </span>`;
  const ring = el.querySelector(".world-slot-ring");
  if (ring) paintSlotRingCanvas(ring);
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
      <canvas class="world-treasure-glow" aria-hidden="true"></canvas>
      <span class="world-treasure-spark">✦</span><span class="world-treasure-spark">✧</span><span class="world-treasure-spark">✦</span>
      <span class="world-treasure-icon">${meta.icon}</span>
      <span class="world-treasure-label">${treasure.claimed_by_me ? "찾음 ✓" : "✦ 반짝"}</span>
    </span>`;
  const glow = el.querySelector(".world-treasure-glow");
  if (glow) paintRadialGlowCanvas(glow, 156, 156, [[0, 255, 238, 170, 0.86], [0.46, 255, 222, 140, 0.3], [0.72, 255, 222, 140, 0]], 128);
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
  upgradeInlineSvgArt(container);
  hydrateWorldCanvases(container);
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
  if (label) label.textContent = mine ? "내 나무로" : (state.me.loggedIn ? "내 자리" : "내 나무 심기");
  els.myTreeButton.classList.toggle("is-placing", state.placementMode);
}

function syncGuestHud() {
  const guest = !state.me.loggedIn;
  els.overlay?.classList.toggle("is-guest", guest);
  els.shell?.classList.toggle("is-guest", guest);
}

function updateSubtitle() {
  syncGuestHud();
  const count = state.summary.totalTrees || state.trees.length;
  let text;
  if (!state.me.loggedIn) {
    text = `맛보기 구경 중 · 지금 ${count}그루`;
  } else if (myTreeRow()) {
    text = `지금 ${count}그루 · 함께 자라는 숲`;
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
    const strip = els.sectorStrip;
    const chip = strip.querySelector(`.world-sector-chip[data-sector="${target}"]`);
    if (chip) {
      // offsetLeft는 offsetParent(탐험 바) 기준이라 스트립의 scrollLeft와 비교하면 어긋납니다.
      // 뷰포트 좌표(getBoundingClientRect)로 스트립 내용 좌표를 구해 정확히 맞춥니다.
      const stripRect = strip.getBoundingClientRect();
      const chipRect = chip.getBoundingClientRect();
      const sw = strip.clientWidth;
      if (sw > 0 && chipRect.width > 0) {
        const sl = strip.scrollLeft;
        const left = chipRect.left - stripRect.left + sl;
        const right = left + chipRect.width;
        const maxScroll = Math.max(0, strip.scrollWidth - sw);
        let next = sl;
        if (right <= sw) {
          // 1번~대상 칩이 스트립 폭 안에 다 들어오면(1·2번 숲 등) 왼쪽 끝까지 되돌립니다.
          next = 0;
        } else if (left < sl + 4) {
          next = Math.max(0, left - 10);
        } else if (right > sl + sw - 4) {
          next = Math.min(maxScroll, Math.max(0, left + chipRect.width / 2 - sw / 2));
        }
        if (next !== sl) strip.scrollLeft = next;
      }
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
  /* 섹터 아트 캔버스도 같은 카메라에 맞춰 다시 그립니다(강제 다크 불변). */
  if (state.open && els.artCanvas && !isWorld3DActive()) {
    syncSceneCanvasSize();
    drawSectorArtCanvas();
  }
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

function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

/* 한 프레임에 transform 쓰기를 한 번만 합니다. 관성·트윈이 끝나면 스스로 멈춥니다. */
function cameraFrame(now) {
  cameraRaf = 0;
  let keepGoing = false;

  if (cameraTween) {
    const tween = cameraTween;
    const t = clamp((now - tween.start) / tween.dur, 0, 1);
    const e = (tween.ease || easeOutCubic)(t);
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
function moveCameraTo(panX, panY, zoom, { animate = true, duration = 460, ease = null } = {}) {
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
    ease: typeof ease === "function" ? ease : null,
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

/* 월드 픽셀 좌표를 화면 중앙(또는 anchorY)으로 가져옵니다. 2칸 이상 먼 섹터로도
   거리와 상관없이 부드럽게 이동합니다 — 1칸 450ms 기준으로 거리에 비례하되 아주 먼
   섹터(10칸+)는 1800ms 상한을 두고, 2칸 이상은 가감속(easeInOutCubic) 커브로 훑습니다.
   이동 중 지나가는 중간 섹터 타일은 cameraFrame의 가상화 싱크가 프레임마다 교체합니다. */
const JUMP_SECTOR_MS = 450;
const JUMP_MAX_MS = 1800;

function focusOnWorldPx(px, py, { zoom = 0, animate = true, anchorY = 0.52, zoneKey = "", sector = null, duration = 480 } = {}) {
  const { vw, vh } = viewportSize();
  const nextZoom = zoom ? clamp(zoom, state.minZoom, state.maxZoom) : state.zoom;
  const toX = vw * 0.5 - px * nextZoom;
  const toY = vh * anchorY - py * nextZoom;
  const targetSector = sector == null ? clamp(Math.floor(px / SECTOR_W), 0, state.worldSectors - 1) : sector;
  const sectorDistance = Math.abs(targetSector - currentSector());
  const jumpDuration = sectorDistance > 0
    ? Math.round(clamp(sectorDistance * JUMP_SECTOR_MS, JUMP_SECTOR_MS, JUMP_MAX_MS))
    : duration;
  const jumpEase = sectorDistance > 1 ? easeInOutCubic : null;
  moveCameraTo(toX, toY, nextZoom, { animate, duration: jumpDuration, ease: jumpEase });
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
  /* 캔버스 장면(하늘·섹터 아트)도 같은 시간대 팔레트로 다시 그립니다. */
  if (!state.open) return;
  syncBackdropPalette();
  refreshSectorArt();
  ensureSceneLoop();
}

/* ---------------- ❄️ 겨울 시즌 · 🌦️ 특별 날씨 · 🌠 소원 ---------------- */

function kstParts(date = new Date()) {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23",
    }).formatToParts(date);
    const get = (type) => Number(parts.find((p) => p.type === type)?.value);
    const hour = get("hour");
    return { y: get("year"), m: get("month"), d: get("day"), h: hour === 24 ? 0 : hour };
  } catch (e) {
    const kst = new Date(date.getTime() + 9 * 60 * 60 * 1000);
    return { y: kst.getUTCFullYear(), m: kst.getUTCMonth() + 1, d: kst.getUTCDate(), h: kst.getUTCHours() };
  }
}

/* 유성우가 잘 보이는 저녁·밤 시간대 (19시 ~ 04시) */
function weatherPeriodFor(hour) {
  if (hour >= 19 || hour < 4) return "night";
  if (hour < 10) return "morning";
  if (hour < 17) return "day";
  return "sunset";
}

function isWinterMonth(month) {
  return month === 12 || month === 1 || month === 2;
}

const SEASON_KEYS = ["spring", "summer", "autumn", "winter"];
const PETAL_TONES = ["rgba(255, 205, 222, 0.94)", "rgba(255, 186, 210, 0.92)", "rgba(255, 228, 236, 0.95)", "rgba(255, 214, 228, 0.92)"];
const LEAF_TONES = ["#f6a23c", "#e8702f", "#f4c24c", "#d95f2b", "#f2b04a"];

function winterOffStored() {
  try { return window.localStorage.getItem("tf_world_winter_off") === "1"; } catch (e) { return false; }
}

function setWinterOffStored(off) {
  try {
    if (off) window.localStorage.setItem("tf_world_winter_off", "1");
    else window.localStorage.removeItem("tf_world_winter_off");
  } catch (e) { /* 저장이 안 돼도 이번 화면에는 적용 */ }
}

/* ?season=spring|summer|autumn|winter 미리보기 + 기존 ?season=on/off(겨울 토글) 호환 */
function urlSeasonParam() {
  try { return String(new URL(window.location.href).searchParams.get("season") || "").toLowerCase(); } catch (e) { return ""; }
}

function resolveSeasonKey(now = new Date()) {
  const param = urlSeasonParam();
  if (param === "on") return "winter";
  if (SEASON_KEYS.includes(param)) return param;
  try {
    const api = window.TodayForestSeason;
    if (api && typeof api.current === "function") {
      const info = api.current(now);
      if (info && SEASON_KEYS.includes(info.key)) return info.key;
    }
  } catch (e) { /* 아래 직접 계산 */ }
  return seasonKeyFromMonth(kstParts(now).m);
}

function seasonKeyFromMonth(month) {
  if (month === 12 || month === 1 || month === 2) return "winter";
  if (month >= 3 && month <= 5) return "spring";
  if (month >= 6 && month <= 8) return "summer";
  return "autumn";
}

function computeWeather(now = new Date()) {
  const p = kstParts(now);
  const period = weatherPeriodFor(p.h);
  /* ?season= 미리보기까지 반영한 계절 — 봄 미리보기에서 겨울 함박눈이 내리지 않도록 */
  const winter = resolveSeasonKey(now) === "winter" && urlSeasonParam() !== "off";
  let previewKey = "";
  try { previewKey = String(new URL(window.location.href).searchParams.get("weather") || "").toLowerCase(); } catch (e) { previewKey = ""; }
  if (previewKey && WEATHER_META[previewKey]) {
    return { key: previewKey, preview: true, period, winter, month: p.m };
  }
  const dateKey = `${p.y}-${String(p.m).padStart(2, "0")}-${String(p.d).padStart(2, "0")}`;
  const r = seeded(hashString(`tf-weather:${dateKey}:${period}`))();
  let key = "clear";
  if (period === "night" && r >= 0.86) key = "meteor";
  else if (winter) key = r < 0.52 ? "snow" : "clear";
  else key = r < 0.2 ? "rain" : "clear";
  return { key, preview: false, period, winter, month: p.m };
}

function resolveSeason(now = new Date()) {
  const param = urlSeasonParam();
  /* 기존 겨울 토글 호환: ?season=off 이면 겨울 연출만 끔 */
  if (param === "off") return { key: "winter", winter: true, on: false, preview: true };
  const key = resolveSeasonKey(now);
  const winter = key === "winter";
  const preview = param === "on" || SEASON_KEYS.includes(param);
  return { key, winter, on: winter ? !winterOffStored() : true, preview };
}

function applyWeatherAndSeason({ rebuild = true } = {}) {
  const prevSeasonKey = state.season?.key || "";
  const weather = computeWeather();
  const season = resolveSeason();
  state.weather = { key: weather.key, preview: weather.preview, period: weather.period, winter: weather.winter };
  state.season = season;
  const meta = WEATHER_META[weather.key] || WEATHER_META.clear;
  if (els.shell) {
    els.shell.dataset.weather = weather.key;
    els.shell.dataset.season = season.key;
    els.shell.classList.toggle("is-winter", Boolean(season.on && season.key === "winter"));
  }
  if (els.weatherLayer) {
    els.weatherLayer.dataset.weather = weather.key;
    els.weatherLayer.dataset.season = season.key;
  }
  if (els.seasonButton) {
    els.seasonButton.hidden = !season.winter;
    els.seasonButton.classList.toggle("is-off", !season.on);
    els.seasonButton.setAttribute("aria-pressed", String(Boolean(season.on)));
    els.seasonButton.setAttribute("aria-label", season.on ? "겨울 시즌 연출 끄기" : "겨울 시즌 연출 켜기");
    const label = els.seasonButton.querySelector("b");
    if (label) label.textContent = season.on ? "겨울 시즌" : "겨울 꺼짐";
  }
  if (els.weatherButton) {
    els.weatherButton.dataset.weather = weather.key;
    els.weatherButton.setAttribute("aria-label", `오늘의 숲 날씨: ${meta.label}. 눌러서 날씨 안내 보기`);
  }
  if (els.weatherIcon) els.weatherIcon.textContent = meta.icon;
  if (els.weatherLabel) els.weatherLabel.textContent = meta.label;
  if (rebuild) buildWeatherLayers();
  if (state.modal === "weather") renderWeatherModal();
  /* 계절이 바뀌면 배경 CSS 팔레트(--sky-*·--wf-*)를 다시 읽어 0.6s 크로스페이드 */
  if (state.open && prevSeasonKey !== season.key) {
    syncBackdropPalette();
    refreshSectorArt();
    ensureSceneLoop();
  }
}

function buildWeatherLayers() {
  const weather = state.weather.key;
  const seasonKey = state.season?.key || "none";
  const winterOn = seasonKey === "winter" && Boolean(state.season.on);
  const heavySnow = weather === "snow";
  /* 비·유성우 날에는 겨울 눈송이를 잠시 거둬 날씨가 섞여 보이지 않게 합니다. */
  const snowOn = heavySnow || (winterOn && weather !== "rain" && weather !== "meteor");
  const seasonClear = weather !== "rain" && weather !== "meteor";
  const narrow = (state.vw || window.innerWidth || 1280) <= 760;
  const sig = `${snowOn ? (heavySnow ? "snow" : "winter") : "none"}|${weather}|${seasonKey}|${narrow ? "m" : "d"}`;
  if (state.weatherBuilt === sig) return;
  state.weatherBuilt = sig;

  /* 2026-12-28: 날씨 파티클은 DOM 대신 #worldWeatherCanvas 에 직접 그립니다(강제 다크에서도 흰 눈송이 유지).
     시드·개수·범위는 기존 DOM 생성과 같습니다. */
  const fx = scene.weather;
  fx.mode = weather;
  fx.heavy = heavySnow;
  fx.narrow = narrow;
  fx.snow = [];
  fx.rain = [];
  fx.meteors = [];
  fx.meteorStars = [];
  fx.petals = [];
  fx.leaves = [];
  fx.glints = [];

  if (snowOn) {
    const count = narrow ? 16 : 28;
    const rnd = seeded(heavySnow ? 20261224 : 20261221);
    for (let i = 0; i < count; i += 1) {
      const left = rnd();
      const size = heavySnow ? 8 + rnd() * 8 : 5 + rnd() * 6;
      const dur = heavySnow ? 7 + rnd() * 6 : 10 + rnd() * 9;
      const delay = -(rnd() * dur);
      const drift = Math.round(rnd() * 140 - 70);
      const spin = Math.round(rnd() * 360);
      const op = 0.45 + rnd() * 0.45;
      fx.snow.push({ left, size, dur, delay, drift, spin, op });
    }
  }

  /* 2027-01-01 사계절 파티클 (캔버스 1장 · 드로우 추가 0): 봄 꽃잎 · 가을 단풍잎 · 여름 빛가루 */
  if (seasonClear && seasonKey === "spring") {
    const count = narrow ? 12 : 20;
    const rnd = seeded(20270101);
    for (let i = 0; i < count; i += 1) {
      const dur = 9 + rnd() * 8;
      fx.petals.push({
        left: rnd(), size: 5 + rnd() * 5, dur, delay: -(rnd() * dur),
        drift: Math.round(rnd() * 170 - 80), amp: 10 + rnd() * 16, sway: 0.7 + rnd() * 0.7,
        spin: (rnd() < 0.5 ? -1 : 1) * (1.2 + rnd() * 2.2), rot: rnd() * TAU, phase: rnd() * TAU,
        op: 0.55 + rnd() * 0.35, tone: PETAL_TONES[Math.floor(rnd() * PETAL_TONES.length)],
      });
    }
  }
  if (seasonClear && seasonKey === "autumn") {
    const count = narrow ? 12 : 20;
    const rnd = seeded(20270102);
    for (let i = 0; i < count; i += 1) {
      const dur = 10 + rnd() * 9;
      fx.leaves.push({
        left: rnd(), size: 6.5 + rnd() * 6, dur, delay: -(rnd() * dur),
        drift: Math.round(rnd() * 180 - 90), amp: 12 + rnd() * 18, sway: 0.55 + rnd() * 0.55,
        spin: (rnd() < 0.5 ? -1 : 1) * (0.8 + rnd() * 1.8), rot: rnd() * TAU, phase: rnd() * TAU,
        op: 0.6 + rnd() * 0.32, tone: LEAF_TONES[Math.floor(rnd() * LEAF_TONES.length)],
      });
    }
  }
  if (seasonKey === "summer") {
    /* 여름 윤슬·밤 반딧불: 떨어지지 않고 화면에 머물며 반짝입니다(밤에는 노란 반딧불빛). */
    const count = narrow ? 10 : 16;
    const rnd = seeded(20270103);
    for (let i = 0; i < count; i += 1) {
      fx.glints.push({
        x: 0.04 + rnd() * 0.92, y: 0.06 + rnd() * 0.7, size: 1.4 + rnd() * 2.0,
        phase: rnd() * TAU, speed: 0.7 + rnd() * 1.5, op: 0.5 + rnd() * 0.45, big: rnd() < 0.3,
        driftX: Math.round(rnd() * 30 - 15), driftY: Math.round(rnd() * 22 - 11),
      });
    }
  }

  if (weather === "rain") {
    const count = narrow ? 12 : 24;
    const rnd = seeded(20261225);
    for (let i = 0; i < count; i += 1) {
      const left = rnd() * 1.08;
      const dur = 0.55 + rnd() * 0.5;
      const delay = -(rnd() * 2);
      const len = 18 + rnd() * 16;
      const op = 0.4 + rnd() * 0.4;
      fx.rain.push({ left, dur, delay, len, op });
    }
  }

  if (weather === "meteor") {
    const count = narrow ? 5 : 8;
    const rnd = seeded(20261226);
    for (let i = 0; i < count; i += 1) {
      const left = (30 + rnd() * 68) / 100;
      const top = (2 + rnd() * 30) / 100;
      const dur = 3.6 + rnd() * 3.4;
      const delay = -(rnd() * 6);
      const len = 90 + rnd() * 70;
      fx.meteors.push({ left, top, dur, delay, len });
    }
    for (let i = 0; i < (narrow ? 6 : 10); i += 1) {
      const left = rnd();
      const top = (rnd() * 36) / 100;
      const delay = rnd() * 3;
      fx.meteorStars.push({ left, top, delay });
    }
  }
  ensureSceneLoop();
}

function toggleWinterSeason() {
  if (!state.season.winter) return;
  const next = !state.season.on;
  setWinterOffStored(!next);
  state.season = { ...state.season, on: next };
  applyWeatherAndSeason({ rebuild: true });
  toast(next ? "❄️ 겨울 시즌 연출을 켰어요. 눈송이와 눈사람이 다시 보여요!" : "❄️ 겨울 시즌 연출을 잠시 껐어요. 다시 누르면 켜져요.");
}

function renderWeatherModal() {
  if (!els.weatherBody) return;
  const meta = WEATHER_META[state.weather.key] || WEATHER_META.clear;
  if (els.weatherModalIcon) els.weatherModalIcon.textContent = meta.icon;
  if (els.weatherModalName) els.weatherModalName.textContent = `오늘의 숲 날씨 · ${meta.label}`;
  const periodLabel = WEATHER_PERIOD_LABELS[state.weather.period] || "";
  const previewTag = state.weather.preview ? '<span class="world-weather-preview-tag">미리보기</span>' : "";
  const seasonNote = state.season.key === "winter"
    ? (state.season.on ? " · 겨울 시즌 ❄️" : " · 겨울 시즌 꺼짐")
    : (() => {
        try {
          const sm = window.TodayForestSeason && window.TodayForestSeason.meta(state.season.key);
          if (sm) return ` · ${sm.label} 시즌 ${sm.icon}`;
        } catch (e) { /* 기본 문구 없음 */ }
        return "";
      })();
  const w = state.wishes;
  const countLine = w.loaded ? `<p class="world-wish-count">오늘 <b>${w.wishCount}명</b>이 별똥별에 소원을 빌었어요 🌠</p>` : "";
  let wishBlock = "";
  if (meta.special) {
    if (w.myWish) {
      wishBlock = `
        <div class="world-wish-mine">
          <p class="world-wish-mine-title"><span aria-hidden="true">🌠</span> 오늘 내가 빈 소원</p>
          <p class="world-wish-mine-text">${escapeHtml(w.myWish)}</p>
        </div>
        <p class="world-wish-note">소원은 하루에 한 번 빌 수 있어요.${w.wishCount ? ` 오늘 ${w.wishCount}명이 함께 소원을 빌었어요.` : ""}</p>`;
    } else {
      wishBlock = `
        <div class="world-wish-compose">
          <label class="world-wish-label" for="worldWishInput"><span aria-hidden="true">🌠</span> 오늘의 소원 한마디 <small>선택 · 최대 40자</small></label>
          <div class="world-wish-input-wrap">
            <input type="text" id="worldWishInput" class="world-wish-input" data-wish-input maxlength="${WISH_NOTE_MAX}" placeholder="별똥별에 빌 소원을 적어 보세요" autocomplete="off" enterkeyhint="done" />
            <span class="world-wish-counter" id="worldWishCounter" aria-hidden="true">0/${WISH_NOTE_MAX}</span>
          </div>
          <button type="button" class="world-wish-send" data-wish-send>🌠 소원 빌기</button>
          <p class="world-wish-note">${state.me.loggedIn ? "하루에 한 번 소원을 빌 수 있어요. 작업실 포인트를 연동하면 +5P도 함께 받아요." : "로그인하면 별똥별에 소원을 빌 수 있어요."}</p>
        </div>`;
    }
  } else {
    wishBlock = '<p class="world-wish-note world-wish-calm">맑은 날이에요. 함박눈·보슬비·유성우 같은 특별한 날씨가 오면 별똥별에 소원을 빌 수 있어요 🌠</p>';
  }
  els.weatherBody.innerHTML = `
    <div class="world-weather-head" data-weather="${meta.key}">
      <span class="world-weather-big" aria-hidden="true">${meta.icon}</span>
      <div>
        <p class="world-weather-name">${meta.label} ${previewTag}</p>
        <p class="world-weather-period">지금 시간대 · ${escapeHtml(periodLabel)}${seasonNote}</p>
      </div>
    </div>
    <p class="world-weather-desc">${escapeHtml(meta.desc)}</p>
    ${countLine}
    ${wishBlock}`;
  const input = els.weatherBody.querySelector("[data-wish-input]");
  const counter = els.weatherBody.querySelector("#worldWishCounter");
  if (input && counter) {
    input.addEventListener("input", () => {
      counter.textContent = `${Math.min(input.value.length, WISH_NOTE_MAX)}/${WISH_NOTE_MAX}`;
    });
    input.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" || event.isComposing) return;
      event.preventDefault();
      void handleMakeWish();
    });
  }
}

async function fetchWishesTodaySafe() {
  try {
    const row = await callWorldWishesToday();
    state.wishes = {
      loaded: true,
      wishDate: String(row?.wish_date || ""),
      wishCount: Math.max(0, Math.round(Number(row?.wish_count) || 0)),
      myWish: String(row?.my_wish || ""),
      myWishAt: String(row?.my_wish_created_at || ""),
      busy: state.wishes.busy,
    };
    if (state.modal === "weather") renderWeatherModal();
  } catch (e) { /* 오늘의 소원 조회 실패는 날씨 안내를 막지 않아요. */ }
}

async function handleMakeWish() {
  if (state.wishes.busy) return;
  if (!state.me.loggedIn) {
    toast("맛보기로 구경 중이에요. 로그인하면 별똥별에 소원을 빌 수 있어요 🌠");
    return;
  }
  const input = els.weatherBody?.querySelector("[data-wish-input]");
  const raw = String(input?.value || "");
  if (raw.trim().length > WISH_NOTE_MAX) {
    toast("소원은 40자 안으로 적을 수 있어요.");
    return;
  }
  const text = cleanHeartNoteInput(raw);
  if (!text) {
    toast("별똥별에 빌 소원 한마디를 적어 주세요 🌠");
    return;
  }
  state.wishes.busy = true;
  const sendBtn = els.weatherBody?.querySelector("[data-wish-send]");
  if (sendBtn) sendBtn.disabled = true;
  try {
    const row = await callMakeWorldWish(text);
    if (row) {
      const added = Boolean(row.added);
      const awarded = Math.max(0, Math.round(Number(row.awarded_points) || 0));
      state.wishes = {
        loaded: true,
        wishDate: String(row.wish_date || state.wishes.wishDate),
        wishCount: Math.max(0, Math.round(Number(row.wish_count) || state.wishes.wishCount)),
        myWish: String(row.wish_text || text),
        myWishAt: added ? new Date().toISOString() : state.wishes.myWishAt,
        busy: false,
      };
      if (awarded > 0) syncBlogBalance(row.blog_points);
      const rewardPart = awarded > 0 ? ` · 상상둥의 작업실 +${awarded}P 적립!` : "";
      toast(added ? `🌠 별똥별에 소원을 빌었어요!${rewardPart}` : "오늘은 이미 소원을 빌었어요. 내일 별똥별이 다시 찾아와요 🌠");
    }
  } catch (error) {
    const msg = String(error?.message || "");
    if (msg.includes("NOT_AUTHENTICATED")) toast("로그인하면 별똥별에 소원을 빌 수 있어요 🌠");
    else if (msg.includes("EMPTY_WISH")) toast("별똥별에 빌 소원 한마디를 적어 주세요 🌠");
    else if (msg.includes("WISH_TOO_LONG")) toast("소원은 40자 안으로 적을 수 있어요.");
    else toast("소원을 빌지 못했어요. 잠시 뒤 다시 시도해 주세요.");
  } finally {
    state.wishes.busy = false;
    if (state.modal === "weather") renderWeatherModal();
  }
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
    tree_species: normalizeTreeSpecies(row.tree_species),
    decorations: Array.isArray(row.decorations) ? row.decorations.filter((k) => DECORATIONS[k]).slice(0, 3) : [],
    slot_id: parsed.slotId,
    sector_idx: parsed.sector,
    local_slot_idx: parsed.localIdx,
    local_key: parsed.localKey,
    zone: parsed.zone,
    x_pct: Number.isFinite(rawX) ? clamp(rawX, 0, 100) : parsed.x,
    y_pct: Number.isFinite(rawY) ? clamp(rawY, 30, 100) : parsed.y,
    cheer_count: Math.max(0, Math.round(Number(row.cheer_count) || 0)),
    side_prop: SIDE_PROP_MAP.has(row.side_prop) ? row.side_prop : "none",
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
    syncGuestHud();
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
      } else if (!state.me.loggedIn) {
        // 게스트: 다른 사람 나무(예힁·10년뒤스페이스10배)와 개울가 빈 자리(s0_stream_1)가
        // 첫 화면에 들어오도록 최소 줌으로 개울가 쪽을 비춥니다.
        focusOnWorldPx(0.21 * SECTOR_W, 0.74 * WORLD_H, { zoom: state.minZoom, animate: false, anchorY: 0.5, zoneKey: "stream", sector: 0 });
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

// 🫘 숲콩: 응원을 새로 남겼을 때만(+added) 하루 최대 5개까지 +1. 서버가 상점 준비 완료일 때만 호출합니다.
async function claimWorldCheerBeans() {
  try {
    if (typeof window.__todayForestBeanShopReady === "function" && !window.__todayForestBeanShopReady()) return null;
    const client = await getClient();
    const { data, error } = await client.rpc("claim_my_garden_bean_from_cheers_v1");
    if (error) return null;
    const rows = Array.isArray(data) ? data : (data ? [data] : []);
    const row = rows[0] || null;
    if (!row || row.ok === false) return null;
    return row;
  } catch (e) {
    return null;
  }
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
    cheer_id: String(row?.cheer_id || ""),
    garden_name: String(row?.garden_name || "이름 없는 숲").slice(0, 40),
    stamp_key: HEART_STAMP_MAP.has(row?.stamp_key) ? row.stamp_key : HEART_STAMP_WARM.key,
    note: row?.note ? String(row.note).replace(/\s+/g, " ").trim().slice(0, HEART_NOTE_MAX) : "",
    cheer_date: String(row?.cheer_date || ""),
    created_at: String(row?.created_at || ""),
    reply_stamp: REPLY_STAMP_MAP.has(row?.reply_stamp) ? row.reply_stamp : "",
    reply_note: row?.reply_note ? String(row.reply_note).replace(/\s+/g, " ").trim().slice(0, HEART_NOTE_MAX) : "",
    replied_at: String(row?.replied_at || ""),
  }));
}

async function callReplyCheer(cheerId, stampKey, note) {
  const client = await getClient();
  const { data, error } = await client.rpc("reply_world_cheer", {
    p_cheer_id: cheerId,
    p_stamp: stampKey,
    p_note: note || null,
  });
  if (error) throw error;
  const rows = Array.isArray(data) ? data : (data ? [data] : []);
  return rows[0] || null;
}

async function callSetMyProp(propKey) {
  const client = await getClient();
  const { data, error } = await client.rpc("set_my_world_prop", { p_prop: propKey });
  if (error) throw error;
  const rows = Array.isArray(data) ? data : (data ? [data] : []);
  return rows[0] || null;
}

async function callMyWorldProps() {
  const client = await getClient();
  const { data, error } = await client.rpc("get_my_world_props");
  if (error) throw error;
  const rows = Array.isArray(data) ? data : (data ? [data] : []);
  const map = new Map();
  rows.forEach((row) => {
    if (!row || !SIDE_PROP_MAP.has(row.prop_key)) return;
    map.set(row.prop_key, { unlocked: Boolean(row.unlocked), reason: String(row.reason || "") });
  });
  return map;
}

async function callMakeWorldWish(wishText) {
  const client = await getClient();
  const { data, error } = await client.rpc("make_world_wish", {
    p_wish_text: wishText,
    p_blog_token: getBlogToken() || null,
  });
  if (error) throw error;
  const rows = Array.isArray(data) ? data : (data ? [data] : []);
  return rows[0] || null;
}

async function callWorldWishesToday() {
  const client = await getClient();
  const { data, error } = await client.rpc("get_world_wishes_today");
  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : data;
  return row || null;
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
  renderCardProps();
  if (state.me.loggedIn) void loadMyProps();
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
  if (els.weatherModal) els.weatherModal.classList.toggle("hidden", name !== "weather");
  if (name === "neighbor") renderNeighborModal();
  if (name === "milestone") renderMilestoneModal();
  if (name === "festival") renderFestivalModal();
  if (name === "weather") {
    renderWeatherModal();
    void fetchWishesTodaySafe();
  }
}

function closeModal() {
  state.modal = "";
  [els.neighborModal, els.milestoneModal, els.festivalModal, els.weatherModal].forEach((el) => el?.classList.add("hidden"));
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
  mannequinCornerSeq += 1;
  mannequinCorner = null;
  mannequinCheerBusy = false;
  state.replyComposer = { cheerId: "", stamp: REPLY_STAMPS[0].key, note: "", busy: false };
  state.replyFocus = false;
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

function replyComposerMarkup(cheerId, initialStamp, initialNote) {
  const stamps = REPLY_STAMPS.map((s) => `<button type="button" class="world-reply-stamp${s.key === initialStamp ? " is-selected" : ""}" data-reply-stamp="${s.key}" aria-pressed="${s.key === initialStamp}"><span aria-hidden="true">${s.icon}</span><b>${s.label}</b></button>`).join("");
  const len = Math.min(String(initialNote || "").length, HEART_NOTE_MAX);
  return `<div class="world-reply-compose" data-reply-compose="${escapeHtml(cheerId)}">
    <p class="world-reply-compose-title"><span aria-hidden="true">📮</span> 답장 고르기</p>
    <div class="world-reply-stamps" role="group" aria-label="답장 스탬프 고르기">${stamps}</div>
    <div class="world-reply-note-wrap">
      <input type="text" class="world-reply-note" data-reply-note maxlength="${HEART_NOTE_MAX}" placeholder="짧은 답장 한마디 (선택)" autocomplete="off" enterkeyhint="send" value="${escapeHtml(initialNote || "")}" />
      <span class="world-reply-count" data-reply-count aria-hidden="true">${len}/${HEART_NOTE_MAX}</span>
    </div>
    <div class="world-reply-actions">
      <button type="button" class="world-reply-send" data-reply-send>📮 답장 보내기</button>
      <button type="button" class="world-reply-cancel" data-reply-cancel>취소</button>
    </div>
  </div>`;
}

function heartReplyMarkup(item, canEdit = false) {
  if (!item.reply_stamp) return "";
  const label = REPLY_STAMP_LABELS[item.reply_stamp] || "답장";
  const replyNote = item.reply_note ? `<p class="world-heart-reply-note">${escapeHtml(item.reply_note)}</p>` : "";
  const editBtn = canEdit
    ? `<button type="button" class="world-heart-reply-edit" data-reply-open="${escapeHtml(item.cheer_id)}" data-reply-edit="1">✎ 답장 수정</button>`
    : "";
  return `<div class="world-heart-reply">
    <span class="world-heart-reply-badge">${escapeHtml(label)}</span>
    ${replyNote}
    ${editBtn}
  </div>`;
}

function heartNoteMarkup(item, isMe = false) {
  const stamp = heartStampFor(item.stamp_key);
  const when = heartDateLabel(item.cheer_date);
  const note = item.note ? `<p class="world-heart-item-note">${escapeHtml(item.note)}</p>` : "";
  const canReply = Boolean(isMe && item.cheer_id);
  const replied = Boolean(item.reply_stamp);
  const composing = canReply && state.replyComposer.cheerId === item.cheer_id;
  let replyBlock = "";
  if (composing) {
    replyBlock = replyComposerMarkup(item.cheer_id, state.replyComposer.stamp, state.replyComposer.note);
  } else if (replied) {
    replyBlock = heartReplyMarkup(item, canReply);
  } else if (canReply) {
    replyBlock = `<div class="world-heart-item-actions"><button type="button" class="world-heart-reply-btn" data-reply-open="${escapeHtml(item.cheer_id)}">📮 답장하기</button></div>`;
  }
  return `<li class="world-heart-item${replied ? " is-replied" : ""}${canReply ? " is-repliable" : ""}" data-cheer-id="${escapeHtml(item.cheer_id || "")}">
    <span class="world-heart-item-stamp" aria-hidden="true">${stamp.icon}</span>
    <div class="world-heart-item-body">
      <div class="world-heart-item-top"><b>${escapeHtml(item.garden_name)}</b><span class="world-heart-item-stampname">${stamp.label}</span><time>${escapeHtml(when)}</time></div>
      ${note}
      ${replyBlock}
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
  const isMe = Boolean(state.me.loggedIn && userId === state.me.userId);
  els.cardNotes.innerHTML = notes.slice(0, HEART_NOTES_LIMIT).map((item) => heartNoteMarkup(item, isMe)).join("");
  if (els.cardNotesEmpty) els.cardNotesEmpty.hidden = true;
  if (state.replyFocus) {
    state.replyFocus = false;
    const input = els.cardNotes.querySelector("[data-reply-note]");
    if (input) {
      try { input.focus({ preventScroll: true }); } catch (e) { /* 무시 */ }
      const box = els.cardNotes.querySelector("[data-reply-compose]");
      if (box && typeof box.scrollIntoView === "function") {
        try { box.scrollIntoView({ block: "nearest" }); } catch (e) { /* 무시 */ }
      }
    }
  }
  syncReplyDraft();
}

function syncReplyDraft() {
  if (!els.cardNotes || !state.replyComposer.cheerId) return;
  const input = els.cardNotes.querySelector("[data-reply-note]");
  const counter = els.cardNotes.querySelector("[data-reply-count]");
  if (input) state.replyComposer.note = input.value;
  if (counter) counter.textContent = `${Math.min(state.replyComposer.note.length, HEART_NOTE_MAX)}/${HEART_NOTE_MAX}`;
}

function syncReplyStamps() {
  if (!els.cardNotes) return;
  els.cardNotes.querySelectorAll("[data-reply-stamp]").forEach((btn) => {
    const on = btn.dataset.replyStamp === state.replyComposer.stamp;
    btn.classList.toggle("is-selected", on);
    btn.setAttribute("aria-pressed", String(on));
  });
}

function openReplyComposer(cheerId, edit = false) {
  const userId = state.selectedUserId;
  const notes = state.heartNotes.get(userId) || [];
  const item = notes.find((n) => n.cheer_id === cheerId);
  if (!item) return;
  state.replyComposer = {
    cheerId,
    stamp: item.reply_stamp && REPLY_STAMP_MAP.has(item.reply_stamp) ? item.reply_stamp : REPLY_STAMPS[0].key,
    note: edit ? (item.reply_note || "") : "",
    busy: false,
  };
  state.replyFocus = true;
  renderHeartNotes(userId);
}

function closeReplyComposer() {
  state.replyComposer = { cheerId: "", stamp: REPLY_STAMPS[0].key, note: "", busy: false };
  renderHeartNotes(state.selectedUserId);
}

async function submitReply() {
  const composer = state.replyComposer;
  if (!composer.cheerId || composer.busy) return;
  const userId = state.selectedUserId;
  const notes = state.heartNotes.get(userId) || [];
  const item = notes.find((n) => n.cheer_id === composer.cheerId);
  if (!item) return;
  if (composer.note.length > HEART_NOTE_MAX) {
    toast("답장은 40자 안으로 남길 수 있어요.");
    return;
  }
  const note = cleanHeartNoteInput(composer.note);
  const stampKey = REPLY_STAMP_MAP.has(composer.stamp) ? composer.stamp : REPLY_STAMPS[0].key;
  composer.busy = true;
  const btn = els.cardNotes?.querySelector("[data-reply-send]");
  if (btn) btn.disabled = true;
  try {
    const row = await callReplyCheer(composer.cheerId, stampKey, note);
    if (row) {
      item.reply_stamp = REPLY_STAMP_MAP.has(row.reply_stamp) ? row.reply_stamp : stampKey;
      item.reply_note = row.reply_note ? String(row.reply_note).replace(/\s+/g, " ").trim().slice(0, HEART_NOTE_MAX) : "";
      item.replied_at = String(row.replied_at || new Date().toISOString());
      const edited = Boolean(row.edited);
      state.replyComposer = { cheerId: "", stamp: REPLY_STAMPS[0].key, note: "", busy: false };
      if (state.selectedUserId === userId) renderHeartNotes(userId);
      const label = REPLY_STAMP_LABELS[item.reply_stamp] || "답장";
      toast(edited ? `📮 답장을 수정했어요 · ${label}` : `📮 “${item.garden_name}”님의 마음에 답장을 보냈어요 · ${label}`);
    }
  } catch (error) {
    composer.busy = false;
    const msg = String(error?.message || "");
    if (msg.includes("NOT_AUTHENTICATED")) toast("로그인하면 마음에 답장할 수 있어요 📮");
    else if (msg.includes("NOT_TREE_OWNER")) toast("내 나무에 도착한 마음에만 답장할 수 있어요.");
    else if (msg.includes("INVALID_REPLY_STAMP")) toast("답장 스탬프를 다시 골라 주세요.");
    else if (msg.includes("REPLY_NOTE_TOO_LONG")) toast("답장은 40자 안으로 남길 수 있어요.");
    else if (msg.includes("CHEER_NOT_FOUND")) { state.replyComposer = { cheerId: "", stamp: REPLY_STAMPS[0].key, note: "", busy: false }; toast("마음을 다시 불러올게요."); void loadHeartNotes(userId); return; }
    else if (isMissingFunctionError(error)) toast("답장 기능을 불러오지 못했어요. 잠시 뒤 다시 시도해 주세요.");
    else toast("답장을 보내지 못했어요. 잠시 뒤 다시 시도해 주세요.");
    if (state.selectedUserId === userId) renderHeartNotes(userId);
  }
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

/* ---------------- 🏕️ 나무 옆 소품 꾸미기 (해금 상태 · 잠금 사유) ---------------- */

function propUnlockState(key) {
  const fromServer = state.myProps.items.get(key);
  if (fromServer) return fromServer;
  if (key === "none" || key === "sign") return { unlocked: true, reason: "" };
  const mine = myTreeRow();
  const days = Math.max(0, Number(mine?.record_days) || 0);
  const snap = readSnapshot();
  const records = Math.max(0, Number(snap?.recordsCount) || 0);
  const sent = Math.max(0, Number(state.myStats.sentHearts) || 0);
  const winter = isWinterMonth(kstParts().m);
  if (key === "bench") return { unlocked: days >= 10 || records >= 10 || sent >= 3, reason: "마음 10일 또는 기록 10건, 또는 보낸 마음 3회 이상이면 열려요" };
  if (key === "snowman") return { unlocked: winter, reason: "겨울 시즌(12~2월) 한정 소품이에요" };
  if (key === "lantern") return { unlocked: sent >= 3, reason: "보낸 마음 3회 이상이면 열려요" };
  if (key === "tent") return { unlocked: days >= 30 || sent >= 10, reason: "마음 30일 이상 또는 보낸 마음 10회 이상이면 열려요" };
  return { unlocked: false, reason: "" };
}

function renderCardProps() {
  if (!els.cardProps || !els.propGrid) return;
  const tree = treeRow(state.selectedUserId);
  const isMe = Boolean(tree && state.me.loggedIn && tree.user_id === state.me.userId);
  els.cardProps.hidden = !isMe;
  if (!isMe) return;
  const current = SIDE_PROP_MAP.has(tree.side_prop) ? tree.side_prop : "none";
  els.propGrid.innerHTML = SIDE_PROPS.map((p) => {
    const st = propUnlockState(p.key);
    const selected = p.key === current;
    const cls = `world-prop-option${selected ? " is-selected" : ""}${st.unlocked ? "" : " is-locked"}`;
    const lock = st.unlocked ? "" : '<span class="world-prop-lock" aria-hidden="true">🔒</span>';
    const status = selected ? "선택됨" : st.unlocked ? "열림" : "잠김";
    const tip = st.unlocked ? p.desc : st.reason;
    return `<button type="button" class="${cls}" data-prop-key="${p.key}" aria-pressed="${selected}" data-unlocked="${st.unlocked}" aria-label="${escapeHtml(p.label)} · ${status}${st.unlocked ? "" : ` · ${escapeHtml(st.reason)}`}" title="${escapeHtml(tip)}">
      <span class="world-prop-icon" aria-hidden="true">${p.icon}</span>
      <b>${escapeHtml(p.label)}</b>
      <small>${status}</small>
      ${lock}
    </button>`;
  }).join("");
  const curMeta = SIDE_PROP_MAP.get(current) || SIDE_PROPS[0];
  if (els.propDesc) els.propDesc.textContent = `지금 소품: ${curMeta.icon} ${curMeta.label} · ${curMeta.desc}`;
}

async function loadMyProps() {
  if (!state.me.loggedIn) return;
  try {
    const map = await callMyWorldProps();
    if (map.size) {
      state.myProps = { loaded: true, items: map };
      renderCardProps();
    }
  } catch (e) { /* RPC가 없거나 실패하면 로컬 해금 규칙으로 표시 */ }
}

async function handlePropSelect(propKey) {
  const tree = myTreeRow();
  if (!tree || state.propBusy || !SIDE_PROP_MAP.has(propKey)) return;
  if (!state.me.loggedIn) {
    toast("로그인하면 내 나무 옆에 소품을 꾸밀 수 있어요 🏕️");
    return;
  }
  const st = propUnlockState(propKey);
  if (!st.unlocked) {
    toast(`🔒 ${SIDE_PROP_MAP.get(propKey).label}: ${st.reason || "아직 잠겨 있어요"}`);
    return;
  }
  const prev = SIDE_PROP_MAP.has(tree.side_prop) ? tree.side_prop : "none";
  if (prev === propKey) {
    toast(`${SIDE_PROP_MAP.get(propKey).icon} ${SIDE_PROP_MAP.get(propKey).label}${josaFor(SIDE_PROP_MAP.get(propKey).label, "object")} 이미 놓고 있어요.`);
    return;
  }
  state.propBusy = true;
  /* 즉시 미리보기(낙관 반영) → 서버 저장, 실패하면 원래대로 되돌립니다. */
  tree.side_prop = propKey;
  rebuildTreeIndex();
  renderMountedEntities();
  renderCardProps();
  try {
    const row = await callSetMyProp(propKey);
    const applied = row && SIDE_PROP_MAP.has(row.side_prop) ? row.side_prop : propKey;
    tree.side_prop = applied;
    rebuildTreeIndex();
    renderMountedEntities();
    renderCardProps();
    const meta = SIDE_PROP_MAP.get(applied);
    toast(applied === "none" ? "🏕️ 나무 옆 소품을 치웠어요." : `🏕️ 나무 옆에 ${meta.icon} ${meta.label}${josaFor(meta.label, "object")} 놓았어요!`);
    void refreshSummary();
  } catch (error) {
    tree.side_prop = prev;
    rebuildTreeIndex();
    renderMountedEntities();
    renderCardProps();
    const msg = String(error?.message || "");
    if (msg.includes("PROP_LOCKED")) toast(`🔒 ${SIDE_PROP_MAP.get(propKey).label}: ${st.reason || "아직 잠긴 소품이에요."}`);
    else if (msg.includes("INVALID_WORLD_PROP")) toast("고를 수 없는 소품이에요.");
    else if (msg.includes("NOT_AUTHENTICATED")) toast("로그인이 풀렸어요. 다시 로그인해 주세요.");
    else if (msg.includes("WORLD_TREE_NOT_FOUND")) { toast("내 나무를 찾을 수 없어요. 숲을 새로 불러올게요."); void loadWorld({ focus: "keep" }); }
    else toast("소품을 바꾸지 못했어요. 잠시 뒤 다시 시도해 주세요.");
  } finally {
    state.propBusy = false;
  }
}

/* ---------------- 🪆 전시 코너 (2단계 · 구경 + 💛 응원) ---------------- */
/* 모두의 숲 나무 관찰 카드의 「대표 장식」 아래에 타인의 전시 3칸 + 한 줄 메모 + 응원 버튼을 보여 줍니다.
   · 읽기: get_public_garden_mannequin_v1 (anon 허용 · is_public=true 만 · 일기/기록 필드 없음)
   · 응원: cheer_garden_mannequin_v1 (하루 1회 · 본인 불가 · 서로 숲콩 +1, 하루 5회)
   · RPC 미배포(PGRST202/42883/404/네트워크 오류): 오류 토스트 없이 「전시 코너 준비 중이에요」만 표시.
   · ?mannequinPreview=1: DB 호출 없이 예시 전시로 방문 카드 전시 코너를 체험합니다. (가짜 응원 저장 0) */

function isMannequinPreviewMode() {
  try {
    return window.TODAYFOREST_QA_ACCESS?.get?.("mannequinPreview") === "1";
  } catch (e) {
    return false;
  }
}

function renderMannequinCorner() {
  if (!els.mannequinCorner) return;
  if (els.mannequinWrap) els.mannequinWrap.hidden = false;
  const ctx = mannequinCorner;
  if (!ctx) {
    els.mannequinCorner.innerHTML = mannequinCornerInnerHTML({ pending: true });
    return;
  }
  if (ctx.loading) {
    els.mannequinCorner.innerHTML = `<div class="mannequin-corner-card" data-state="loading"><p class="mannequin-corner-pending">🪆 전시 코너 살펴보는 중…</p></div>`;
    return;
  }
  els.mannequinCorner.innerHTML = mannequinCornerInnerHTML({
    ownerName: ctx.ownerName,
    display: ctx.display,
    isSelf: ctx.isSelf,
    myCheeredToday: ctx.myCheeredToday,
    // 미리보기 체험에서는 로그인 안내 문구 없이 응원 버튼 모습만 보여 줍니다(누르면 체험 안내 토스트).
    loggedIn: ctx.preview ? true : Boolean(state.me.loggedIn),
    preview: ctx.preview,
    pending: ctx.pending,
    catalog: DECORATIONS,
    cheerBusy: mannequinCheerBusy,
  });
}

async function loadMannequinCorner(tree) {
  const seq = ++mannequinCornerSeq;
  const ownerUserId = tree.user_id;
  const ownerName = tree.garden_name || "이웃";
  const isSelf = Boolean(state.me.loggedIn && ownerUserId === state.me.userId);
  mannequinCheerBusy = false;

  if (isMannequinPreviewMode()) {
    mannequinCorner = {
      ownerUserId,
      ownerName,
      display: mannequinPreviewSample(),
      isSelf: false,
      myCheeredToday: false,
      preview: true,
      pending: false,
      loading: false,
    };
    renderMannequinCorner();
    return;
  }

  mannequinCorner = { ownerUserId, ownerName, display: null, isSelf, myCheeredToday: false, preview: false, pending: false, loading: true };
  renderMannequinCorner();
  try {
    const client = await getClient();
    const { data, error } = await client.rpc("get_public_garden_mannequin_v1", {
      p_owner_user_id: ownerUserId,
      p_slot_index: 1,
    });
    if (seq !== mannequinCornerSeq) return;
    if (error) {
      if (isMissingFunctionError(error) || String(error?.code || "") === "404" || String(error?.code || "") === "PGRST205") {
        mannequinCorner = { ownerUserId, ownerName, display: null, isSelf, myCheeredToday: false, preview: false, pending: true, loading: false };
        renderMannequinCorner();
        return;
      }
      throw error;
    }
    const row = Array.isArray(data) ? data[0] : data;
    if (!row || row.ok === false) {
      mannequinCorner = { ownerUserId, ownerName, display: null, isSelf, myCheeredToday: false, preview: false, pending: true, loading: false };
      renderMannequinCorner();
      return;
    }
    if (!row.found || !row.display) {
      mannequinCorner = { ownerUserId, ownerName, display: null, isSelf, myCheeredToday: false, preview: false, pending: false, loading: false };
      renderMannequinCorner();
      return;
    }
    const display = normalizeMannequinDisplay(row.display);
    mannequinCorner = {
      ownerUserId,
      ownerName,
      display,
      isSelf: Boolean(display?.isSelf) || isSelf,
      myCheeredToday: Boolean(display?.myCheeredToday),
      preview: false,
      pending: false,
      loading: false,
    };
    renderMannequinCorner();
  } catch (error) {
    if (seq !== mannequinCornerSeq) return;
    console.warn("TodayForest mannequin corner load skipped:", error);
    mannequinCorner = { ownerUserId, ownerName, display: null, isSelf, myCheeredToday: false, preview: false, pending: true, loading: false };
    renderMannequinCorner();
  }
}

async function handleMannequinCheer() {
  const ctx = mannequinCorner;
  if (!ctx || ctx.pending || ctx.loading || mannequinCheerBusy) return;
  if (ctx.preview) {
    toast("미리보기 화면이에요 · 실제 응원은 저장되지 않아요.");
    return;
  }
  if (ctx.isSelf) {
    toast("내 전시에는 다른 친구들이 응원을 남겨 줄 거예요 🪆");
    return;
  }
  if (!state.me.loggedIn) {
    toast("맛보기로 구경 중이에요. 로그인하면 전시에 따뜻한 응원을 남길 수 있어요 💛");
    return;
  }
  if (ctx.myCheeredToday) {
    toast("오늘은 이미 이 전시에 응원을 남겼어요 💛");
    return;
  }
  mannequinCheerBusy = true;
  renderMannequinCorner();
  try {
    const client = await getClient();
    const { data, error } = await client.rpc("cheer_garden_mannequin_v1", {
      p_owner_user_id: ctx.ownerUserId,
      p_slot_index: 1,
    });
    if (error) {
      const msg = String(error?.message || "");
      if (isMissingFunctionError(error) || String(error?.code || "") === "404" || String(error?.code || "") === "PGRST205") {
        ctx.display = null;
        ctx.pending = true;
        toast("전시 코너 준비 중이에요.");
      } else if (msg.includes("CANNOT_CHEER_SELF")) {
        ctx.isSelf = true;
        toast("내 전시에는 다른 친구들이 응원을 남겨 줄 거예요 🪆");
      } else if (msg.includes("MANNEQUIN_NOT_FOUND")) {
        ctx.display = null;
        ctx.myCheeredToday = false;
        toast("이 전시는 지금 볼 수 없어요.");
      } else if (msg.includes("NOT_AUTHENTICATED")) {
        toast("로그인하면 전시에 응원을 남길 수 있어요 💛");
      } else {
        toast("응원을 남기지 못했어요. 잠시 뒤 다시 시도해 주세요.");
      }
      return;
    }
    const row = Array.isArray(data) ? data[0] : data;
    if (!row || row.ok === false) {
      toast("응원을 남기지 못했어요. 잠시 뒤 다시 시도해 주세요.");
      return;
    }
    const nextCount = Math.max(0, Math.round(Number(row.cheer_count) || 0));
    ctx.display = { ...(ctx.display || {}), cheerCount: nextCount };
    const added = Boolean(row.added);
    ctx.myCheeredToday = true;
    if (added) {
      const awarded = Math.max(0, Math.round(Number(row.awarded) || 0));
      const todayAwarded = Math.max(0, Math.round(Number(row.today_awarded) || 0));
      const limit = Math.max(1, Math.round(Number(row.daily_limit) || 5));
      if (row.balance !== null && row.balance !== undefined && Number.isFinite(Number(row.balance))) {
        window.__todayForestApplyBeanWalletState?.({ balance: Number(row.balance) });
      }
      const beanPart = awarded > 0 ? ` · 🫘 숲콩 +${awarded} (오늘 ${todayAwarded}/${limit})` : "";
      toast(`따뜻한 응원을 남겼어요 · 💛 ${nextCount}${beanPart}`);
    } else {
      toast("오늘은 이미 이 전시에 응원을 남겼어요 💛");
    }
  } catch (error) {
    console.warn("TodayForest mannequin cheer failed:", error);
    toast("응원을 남기지 못했어요. 잠시 뒤 다시 시도해 주세요.");
  } finally {
    mannequinCheerBusy = false;
    renderMannequinCorner();
  }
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
  if (els.cardPortraitImg) els.cardPortraitImg.src = speciesAssetFor(tree.tree_species) || stage.asset;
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
  renderCardProps();
  if (isMe) void loadMyProps();

  // 내 나무: 옮겨 심기 + 도착한 마음함 / 남의 나무: 마음 남기기(스탬프·한마디) + 모인 마음
  state.selectedStamp = HEART_STAMPS[0].key;
  state.replyComposer = { cheerId: "", stamp: REPLY_STAMPS[0].key, note: "", busy: false };
  state.replyOpen = false;
  state.replyFocus = false;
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
    ? "도착한 마음에는 📮 답장을 남길 수 있어요. 내 나무는 다른 친구들의 모두의 숲에서도 옆 소품까지 그대로 보여요."
    : "마음 기록 본문은 보이지 않아요. 정원 이름·나무 단계·일수·기분 성향만 함께해요.";

  els.card.classList.remove("hidden");
  els.card.scrollTop = 0;
  void loadHeartNotes(tree.user_id);
  void loadMannequinCorner(tree);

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
        let beanPart = "";
        try {
          const beanRow = await claimWorldCheerBeans();
          const beanAwarded = Math.max(0, Math.round(Number(beanRow?.awarded) || 0));
          if (beanAwarded > 0) {
            beanPart = ` · 🫘 숲콩 +${beanAwarded} (오늘 ${Math.max(0, Math.round(Number(beanRow.today_awarded) || 0))}/${Math.max(1, Math.round(Number(beanRow.daily_limit) || 5))})`;
            window.__todayForestApplyBeanWalletState?.({ balance: beanRow.balance });
          }
        } catch (beanError) { /* 숲콩 적립을 못 해도 응원 자체는 성공입니다. */ }
        const rewardPart = awarded > 0 ? ` · 상상둥의 작업실 +${awarded}P 적립!` : "";
        const milestonePart = reached ? ` · ${reached.icon} 「${reached.name}」 보상 달성!` : "";
        toast(`“${tree.garden_name}”님에게 따뜻한 마음을 남겼어요 💛 받은 마음 ${tree.cheer_count}${rewardPart}${milestonePart}${beanPart}`);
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

/* 게스트가 심기 유도 버튼을 누르면 app.html에 이미 있는 카카오 시작 버튼의
   기존 리스너(app.js: stopGuestPreview → beginKakaoLogin)를 그대로 탑니다. */
function startGuestSignIn() {
  const kakao = document.querySelector("#guestPreviewKakao");
  if (kakao) { kakao.click(); return; }
  window.location.assign("/app.html");
}

function askAboutSlot(slotId) {
  const parsed = parseSlotId(slotId);
  if (!parsed) return;
  const canonical = parsed.slotId;
  if (!state.me.loggedIn) {
    // 게스트: 토스트 대신 심기 유도 프롬프트(#worldPrompt 재사용) → '카카오로 시작하고 심기'
    if (state.trees.some((t) => t.slot_id === canonical)) return;
    const zone = ZONES.find((z) => z.key === parsed.zone);
    state.pendingSlotId = canonical;
    els.promptText.textContent = `${parsed.sector + 1}번 숲 ${zone?.label || "숲"}의 이 빈 자리에 내 나무를 심어볼까요?`;
    els.promptOk.textContent = "카카오로 시작하고 심기";
    if (els.promptCancel) els.promptCancel.textContent = "구경 더 하기";
    els.prompt.classList.remove("hidden");
    syncPlacementClasses();
    const { vw, vh } = viewportSize();
    const px = (parsed.sector + parsed.x / 100) * SECTOR_W;
    const py = (parsed.y / 100) * WORLD_H;
    moveCameraTo(vw * 0.5 - px * state.zoom, vh * 0.45 - py * state.zoom, state.zoom, { animate: true, duration: 360 });
    updateActiveZone(nearestZoneKey(parsed.x), parsed.sector);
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
  if (els.promptCancel) els.promptCancel.textContent = "취소";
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
    startGuestSignIn();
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
    if (state.uiHidden) { setUiHidden(false); event.preventDefault(); return; }
    if (state.modal) { closeModal(); return; }
    if (!els.prompt?.classList.contains("hidden")) { cancelSlotPrompt(); return; }
    if (state.placementMode) { exitPlacementMode(); return; }
    if (state.replyComposer.cheerId) { closeReplyComposer(); return; }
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

/* ---------- UI 숨기기(감상 모드 · 2026-12-28) ----------
 *  · 상단 HUD·바·독·라벨·모습 숨기기 버튼 등 모두 숨기고 우상단의 옅은 👁 복구 버튼 하나만 남깁니다.
 *  · 저장값·DB 없음. 월드를 닫거나 다시 열면 항상 기본 보이기로 돌아갑니다.
 *  · 2D↔3D 전환은 오버레이 클래스 하나로 공유되어 숨김 상태가 그대로 유지됩니다(3D 라벨은 forest-world-3d.js 가 숨김을 읽어 건너뜁니다). */
function setUiHidden(hidden) {
  const next = Boolean(hidden);
  if (next) {
    closeModal();
    if (!els.prompt?.classList.contains("hidden")) cancelSlotPrompt();
    if (state.placementMode) exitPlacementMode();
    if (!els.card?.classList.contains("hidden")) closeVisitCard();
  }
  state.uiHidden = next;
  els.overlay?.classList.toggle("is-ui-hidden", next);
  if (els.uiHide) {
    els.uiHide.setAttribute("aria-pressed", next ? "true" : "false");
    els.uiHide.setAttribute("aria-label", next ? "UI 보이기" : "UI 숨기기");
    els.uiHide.title = next ? "UI 보이기" : "UI 숨기기";
  }
  if (els.uiRestore) els.uiRestore.hidden = !next;
}

async function openWorld(trigger = null) {
  if (state.open) return;
  state.lastTrigger = trigger || document.activeElement;
  state.me = readMe();
  syncGuestHud();
  setUiHidden(false);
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
  applyWeatherAndSeason({ rebuild: true });
  void fetchWishesTodaySafe();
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
  setUiHidden(false);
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
  /* 닫을 때는 캔버스 장면의 큰 버퍼(섹터 아트 3200×1700)를 놓아 모바일 메모리를 아낍니다. */
  scene.art.token += 1;
  scene.art.busy = false;
  scene.art.pendingSlot = "";
  scene.art.off = null;
  scene.art.offSlot = "";
  scene.artDirty = true;
  /* 캔버스로 옮긴 이미지 소스(감쇠 보정본 포함)도 놓아 둡니다 — 다음 열기에서 다시 불러옵니다. */
  scene.imgSources.clear();
  scene.fg.img = null;
  scene.fg.promise = null;
  /* 캔버스 백킹 스토어도 비워 둡니다(다음 열기에서 크기를 다시 잡고 그립니다). */
  scene.cw = 0;
  scene.ch = 0;
  for (const canvas of [els.skyCanvas, els.artCanvas, els.weatherCanvas, els.fgCanvas]) {
    if (!canvas) continue;
    canvas.width = 0;
    canvas.height = 0;
  }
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
  els.uiHide?.addEventListener("click", () => setUiHidden(true));
  els.uiRestore?.addEventListener("click", () => setUiHidden(false));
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
  els.mannequinCorner?.addEventListener("click", (event) => {
    if (event.target.closest?.("[data-mannequin-cheer]")) void handleMannequinCheer();
  });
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
  els.weatherButton?.addEventListener("click", () => openModal("weather"));
  els.seasonButton?.addEventListener("click", toggleWinterSeason);
  els.neighborClose?.addEventListener("click", closeModal);
  els.milestoneClose?.addEventListener("click", closeModal);
  els.festivalClose?.addEventListener("click", closeModal);
  els.weatherClose?.addEventListener("click", closeModal);
  [els.neighborModal, els.milestoneModal, els.festivalModal, els.weatherModal].forEach((modal) => {
    modal?.addEventListener("click", (event) => {
      if (event.target === modal) closeModal();
    });
  });
  els.weatherBody?.addEventListener("click", (event) => {
    if (event.target.closest?.("[data-wish-send]")) void handleMakeWish();
  });
  els.propGrid?.addEventListener("click", (event) => {
    const btn = event.target.closest?.("[data-prop-key]");
    if (!btn) return;
    void handlePropSelect(btn.dataset.propKey);
  });
  els.cardNotes?.addEventListener("click", (event) => {
    const stampBtn = event.target.closest?.("[data-reply-stamp]");
    if (stampBtn) {
      const key = stampBtn.dataset.replyStamp;
      if (REPLY_STAMP_MAP.has(key)) state.replyComposer.stamp = key;
      syncReplyDraft();
      syncReplyStamps();
      return;
    }
    if (event.target.closest?.("[data-reply-cancel]")) { closeReplyComposer(); return; }
    if (event.target.closest?.("[data-reply-send]")) { void submitReply(); return; }
    const openBtn = event.target.closest?.("[data-reply-open]");
    if (openBtn) openReplyComposer(openBtn.dataset.replyOpen, openBtn.dataset.replyEdit === "1");
  });
  els.cardNotes?.addEventListener("input", (event) => {
    if (event.target?.matches?.("[data-reply-note]")) syncReplyDraft();
  });
  els.cardNotes?.addEventListener("keydown", (event) => {
    if (event.target?.matches?.("[data-reply-note]") && event.key === "Enter" && !event.isComposing) {
      event.preventDefault();
      void submitReply();
    }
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
  els.promptOk?.addEventListener("click", () => {
    if (!state.pendingSlotId) return;
    if (!state.me.loggedIn) { startGuestSignIn(); return; }
    void placeMyTree(state.pendingSlotId);
  });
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
    if (state.uiHidden) return;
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
    applyWeatherAndSeason({ rebuild: true });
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
    syncGuestHud();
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
    skyCanvas: document.querySelector("#worldSkyCanvas"),
    artCanvas: document.querySelector("#worldArtCanvas"),
    weatherCanvas: document.querySelector("#worldWeatherCanvas"),
    fgCanvas: document.querySelector("#worldFgCanvas"),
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
    weatherButton: document.querySelector("#worldWeatherButton"),
    weatherIcon: document.querySelector("#worldWeatherIcon"),
    weatherLabel: document.querySelector("#worldWeatherLabel"),
    seasonButton: document.querySelector("#worldSeasonButton"),
    weatherLayer: document.querySelector("#worldWeatherLayer"),
    weatherModal: document.querySelector("#worldWeatherModal"),
    weatherClose: document.querySelector("#worldWeatherClose"),
    weatherModalIcon: document.querySelector("#worldWeatherModalIcon"),
    weatherModalName: document.querySelector("#worldWeatherModalName"),
    weatherBody: document.querySelector("#worldWeatherBody"),
    sectorStrip: document.querySelector("#worldSectorStrip"),
    sectorPrev: document.querySelector("#worldSectorPrev"),
    sectorNext: document.querySelector("#worldSectorNext"),
    randomButton: document.querySelector("#worldRandomButton"),
    myTreeButton: document.querySelector("#worldMyTreeButton"),
    zoomIn: document.querySelector("#worldZoomIn"),
    zoomOut: document.querySelector("#worldZoomOut"),
    closeButton: document.querySelector("#worldClose"),
    uiHide: document.querySelector("#worldUiHide"),
    uiRestore: document.querySelector("#worldUiRestore"),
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
    mannequinWrap: document.querySelector("#worldMannequinWrap"),
    mannequinCorner: document.querySelector("#worldMannequinCorner"),
    cardNeighborWrap: document.querySelector("#worldCardNeighborWrap"),
    cardNeighbor: document.querySelector("#worldCardNeighbor"),
    cardMilestones: document.querySelector("#worldCardMilestones"),
    cardProps: document.querySelector("#worldCardProps"),
    propGrid: document.querySelector("#worldPropGrid"),
    propDesc: document.querySelector("#worldPropDesc"),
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

window.__todayForestMannequinCorner = {
  html: (options) => mannequinCornerInnerHTML({ catalog: DECORATIONS, ...(options || {}) }),
  normalize: (raw) => normalizeMannequinDisplay(raw),
};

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
    weather: state.weather.key,
    weatherPreview: state.weather.preview,
    weatherPeriod: state.weather.period,
    winter: state.season.winter,
    winterOn: state.season.on,
    season: state.season.key,
    seasonOn: state.season.on,
    seasonPreview: state.season.preview,
    seasonFx: {
      petals: scene.weather.petals ? scene.weather.petals.length : 0,
      leaves: scene.weather.leaves ? scene.weather.leaves.length : 0,
      glints: scene.weather.glints ? scene.weather.glints.length : 0,
      snow: scene.weather.snow ? scene.weather.snow.length : 0,
    },
    wishCount: state.wishes.wishCount,
    myWish: state.wishes.myWish,
    replyComposer: state.replyComposer.cheerId,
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
    uiHidden: Boolean(state.uiHidden),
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
  __weatherMeta: WEATHER_META,
  __replyStamps: REPLY_STAMPS,
  __sideProps: SIDE_PROPS,
  __scene: () => ({
    artReady: Boolean(scene.art.off),
    artSlot: scene.art.offSlot,
    artBusy: scene.art.busy,
    canvas: { w: scene.cw, h: scene.ch, dpr: scene.dpr },
    weather: { mode: scene.weather.mode, snow: scene.weather.snow.length, rain: scene.weather.rain.length, meteors: scene.weather.meteors.length },
    palette: paletteSig(paletteNow(performance.now())),
    imageDim: { ready: scene.dim.ready, sample: scene.dim.sample, gain: scene.dim.gain },
    fg: { ready: Boolean(scene.fg.img), narrow: scene.narrow },
  }),
};
