// TODAYFOREST DECORATION RECIPES V1
// 화면에 표시할 레시피와 특별장식 메타데이터를 앱 본체에서 분리합니다.
// 새 레시피는 이 목록과 SQL의 garden_decoration_recipes 데이터만 추가하면 됩니다.

export const BASIC_DECORATION_ITEM_KEYS = Object.freeze([
  "pink_wildflower",
  "white_daisies",
  "mushroom_pair",
  "mossy_round_rock",
  "amber_mushroom",
  "leafy_pile",
  "tiny_hedgehog",
  "tiny_squirrel",
  "branch_letter",
  "forest_ribbon",
  "firefly_jar",
  "little_sign",
]);

// 서버 garden_decoration_items.default_placement_slot와 같은 값입니다.
// 맛보기·튜토리얼 샌드박스처럼 DB 쓰기 없이 장식 1개를 보여 줄 때만 사용합니다.
export const BASIC_DECORATION_PLACEMENT_SLOTS = Object.freeze({
  pink_wildflower: "front_bed_left",
  white_daisies: "front_bed_right",
  mushroom_pair: "tree_base_left",
  mossy_round_rock: "tree_base_right",
  amber_mushroom: "meadow_left",
  leafy_pile: "meadow_right",
  tiny_hedgehog: "path_left",
  tiny_squirrel: "path_right",
  branch_letter: "low_branch_left",
  forest_ribbon: "low_branch_right",
  firefly_jar: "back_garden_left",
  little_sign: "back_garden_right",
});

// 오늘 고른 기분에 먼저 어울리는 기본 장식 순서입니다.
// 서버 claim_garden_dev_found_item의 v_primary_mood CASE와 같은 순서를 유지합니다.
// 배포할 때는 반드시 public.claim_garden_dev_found_item SQL과 함께 맞춰 주세요.
export const MOOD_DECORATION_PREFERENCES = Object.freeze({
  happy: Object.freeze(["pink_wildflower", "white_daisies", "amber_mushroom", "forest_ribbon", "tiny_squirrel"]),
  excited: Object.freeze(["pink_wildflower", "forest_ribbon", "amber_mushroom", "white_daisies", "firefly_jar"]),
  proud: Object.freeze(["white_daisies", "pink_wildflower", "little_sign", "forest_ribbon", "amber_mushroom"]),
  grateful: Object.freeze(["white_daisies", "pink_wildflower", "branch_letter", "forest_ribbon"]),
  comfortable: Object.freeze(["mossy_round_rock", "white_daisies", "leafy_pile", "mushroom_pair", "tiny_hedgehog"]),
  calm: Object.freeze(["mossy_round_rock", "leafy_pile", "mushroom_pair", "amber_mushroom", "firefly_jar"]),
  good: Object.freeze(["white_daisies", "pink_wildflower", "amber_mushroom", "leafy_pile", "little_sign"]),
  complex: Object.freeze(["leafy_pile", "mossy_round_rock", "branch_letter", "firefly_jar", "little_sign"]),
  tired: Object.freeze(["mushroom_pair", "mossy_round_rock", "tiny_hedgehog", "firefly_jar"]),
  sad: Object.freeze(["white_daisies", "branch_letter", "tiny_hedgehog", "firefly_jar"]),
  upset: Object.freeze(["mushroom_pair", "tiny_hedgehog", "leafy_pile", "branch_letter"]),
  anxious: Object.freeze(["mossy_round_rock", "firefly_jar", "tiny_squirrel", "mushroom_pair"]),
  neutral: Object.freeze(["leafy_pile", "white_daisies", "little_sign", "mossy_round_rock", "amber_mushroom"]),
  lonely: Object.freeze(["pink_wildflower", "tiny_squirrel", "branch_letter", "forest_ribbon", "firefly_jar"]),
  frustrated: Object.freeze(["leafy_pile", "little_sign", "mossy_round_rock", "forest_ribbon"]),
  angry: Object.freeze(["mossy_round_rock", "leafy_pile", "white_daisies", "firefly_jar"]),
  regretful: Object.freeze(["amber_mushroom", "branch_letter", "leafy_pile", "white_daisies"]),
  disappointed: Object.freeze(["white_daisies", "tiny_hedgehog", "branch_letter", "tiny_squirrel"]),
});

// "happy|excited"처럼 여러 기분을 골랐을 때는 고른 순서대로 이어 붙여 중복을 뺍니다.
export function moodDecorationPreferences(moodValue) {
  const moodKeys = String(moodValue || "")
    .split("|")
    .map((key) => key.trim())
    .filter(Boolean);
  const seen = new Set();
  const ordered = [];
  moodKeys.forEach((moodKey) => {
    (MOOD_DECORATION_PREFERENCES[moodKey] || []).forEach((itemKey) => {
      if (seen.has(itemKey)) return;
      seen.add(itemKey);
      ordered.push(itemKey);
    });
  });
  return ordered;
}

// 맛보기처럼 서버가 고르기 전에 화면에서만 첫 장식을 보여 줄 때 쓰는 기본 선택입니다.
export function preferredDecorationKeyForMood(moodValue) {
  const preferred = moodDecorationPreferences(moodValue);
  return preferred.find((key) => BASIC_DECORATION_ITEM_KEYS.includes(key)) || "pink_wildflower";
}

export const DECORATION_RECIPE_CATALOG = Object.freeze([
  Object.freeze({
    key: "flower_meadow_v1",
    name: "꽃빛 작은 들판",
    description: "들꽃과 데이지가 모여 정원 한편에 작은 꽃길을 만들어요.",
    result: Object.freeze({
      itemKey: "crafted_flower_meadow",
      name: "꽃빛 작은 들판",
      detail: "여러 날 모은 꽃들이 작은 들판으로 피어났어요.",
      asset: "assets/decorations/trade-flower-meadow.webp",
    }),
    ingredients: Object.freeze([
      Object.freeze({ itemKey: "pink_wildflower", quantity: 1 }),
      Object.freeze({ itemKey: "white_daisies", quantity: 1 }),
    ]),
    flexible: Object.freeze({ quantity: 1, allowedItemKeys: BASIC_DECORATION_ITEM_KEYS }),
    enabled: true,
    sortOrder: 10,
  }),
  Object.freeze({
    key: "moonlit_mushroom_lamp_v1",
    name: "달빛 버섯등",
    description: "두 종류의 버섯이 은은한 숲빛을 머금은 특별장식이 돼요.",
    result: Object.freeze({
      itemKey: "crafted_moonlit_mushroom_lamp",
      name: "달빛 버섯등",
      detail: "달빛을 머금은 버섯들이 밤의 정원을 조용히 밝혀줘요.",
      asset: "assets/decorations/trade-moonlit-mushroom-lamp.webp",
    }),
    ingredients: Object.freeze([
      Object.freeze({ itemKey: "mushroom_pair", quantity: 1 }),
      Object.freeze({ itemKey: "amber_mushroom", quantity: 1 }),
    ]),
    flexible: Object.freeze({ quantity: 1, allowedItemKeys: BASIC_DECORATION_ITEM_KEYS }),
    enabled: true,
    sortOrder: 20,
  }),
  Object.freeze({
    key: "mossy_path_v1",
    name: "이끼꽃 숲길",
    description: "둥근 돌과 낙엽이 포근한 숲길로 이어져요.",
    result: Object.freeze({
      itemKey: "crafted_mossy_path",
      name: "이끼꽃 숲길",
      detail: "이끼와 작은 꽃 사이로 이어지는 숲길이 생겼어요.",
      asset: "assets/decorations/trade-mossy-path.webp",
    }),
    ingredients: Object.freeze([
      Object.freeze({ itemKey: "mossy_round_rock", quantity: 1 }),
      Object.freeze({ itemKey: "leafy_pile", quantity: 1 }),
    ]),
    flexible: Object.freeze({ quantity: 1, allowedItemKeys: BASIC_DECORATION_ITEM_KEYS }),
    enabled: true,
    sortOrder: 30,
  }),
]);

export function decorationRecipeByKey(recipeKey) {
  return DECORATION_RECIPE_CATALOG.find((recipe) => recipe.key === recipeKey) || null;
}

export function decorationRecipeResultCatalog() {
  return Object.fromEntries(
    DECORATION_RECIPE_CATALOG.map((recipe) => [recipe.result.itemKey, {
      name: recipe.result.name,
      detail: recipe.result.detail,
      asset: recipe.result.asset,
      isSpecialRecipeResult: true,
    }])
  );
}

// 보유 장식 수량(counts: Map<itemKey, number>)으로 레시피 재료가 얼마나 남았는지 계산합니다.
// 지정 재료를 먼저 쓰고, 남은 장식 중 자유 재료를 채우는 서버 교환 순서와 같습니다.
export function recipeRequirementStatus(recipe, counts) {
  const remaining = new Map(counts);
  const missing = [];
  (recipe?.ingredients || []).forEach((ingredient) => {
    const requested = Math.max(0, Number(ingredient.quantity) || 0);
    const have = Number(remaining.get(ingredient.itemKey) || 0);
    if (have < requested) {
      missing.push({ itemKey: ingredient.itemKey, quantity: requested - have, role: "required" });
    }
    remaining.set(ingredient.itemKey, Math.max(0, have - requested));
  });
  const flexibleQuantity = Math.max(0, Number(recipe?.flexible?.quantity) || 0);
  if (flexibleQuantity > 0) {
    const allowed = recipe?.flexible?.allowedItemKeys || [];
    let available = 0;
    allowed.forEach((itemKey) => { available += Number(remaining.get(itemKey) || 0); });
    if (available < flexibleQuantity) {
      missing.push({ itemKey: "", quantity: flexibleQuantity - available, role: "flexible" });
    }
  }
  return { ready: missing.length === 0, missing };
}

// 메인 정원의 '다음 목표' 칩 하나를 고릅니다.
// - 기록이 없으면 첫 기록으로 안내
// - 보관함 재료로 바로 만들 수 있으면 제작 안내
// - 정원에 놓인 장식까지 합쳐 재료가 다 모였으면 보관함에 넣고 만들기 안내
// - 3일 이상 기록하고 첫 특별장식('꽃빛 작은 들판')을 완성했으면 매일 기록·열매 안내
// - 그 밖에는 다음에 만들 특별장식의 부족한 재료 안내
export function computeGardenGoalChip({
  recordsCount = 0,
  growth = 0,
  foundItems = [],
  todayRecorded = false,
  heartFruitDays = 30,
  itemNameFor = (itemKey) => itemKey,
} = {}) {
  const ownedCounts = new Map();
  const inventoryCounts = new Map();
  (foundItems || []).forEach((item) => {
    const key = item?.itemKey;
    if (!key) return;
    ownedCounts.set(key, (ownedCounts.get(key) || 0) + 1);
    if (item.storageState === "inventory") {
      inventoryCounts.set(key, (inventoryCounts.get(key) || 0) + 1);
    }
  });

  if (recordsCount <= 0) {
    return {
      state: "first_record",
      icon: "🌱",
      text: "첫 마음 기록 남기고 첫 정원 장식 받기",
      action: "record",
    };
  }

  const recipes = DECORATION_RECIPE_CATALOG
    .filter((recipe) => recipe.enabled !== false)
    .slice()
    .sort((a, b) => Number(a.sortOrder || 0) - Number(b.sortOrder || 0));
  const ownedResults = new Set(
    recipes
      .filter((recipe) => Number(ownedCounts.get(recipe.result.itemKey) || 0) > 0)
      .map((recipe) => recipe.result.itemKey)
  );
  const remainingRecipes = recipes.filter((recipe) => !ownedResults.has(recipe.result.itemKey));

  const craftable = remainingRecipes.find((recipe) => recipeRequirementStatus(recipe, inventoryCounts).ready);
  if (craftable) {
    return {
      state: "craftable",
      icon: "✨",
      text: `지금 「${craftable.name}」 특별 장식을 만들 수 있어요!`,
      recipeKey: craftable.key,
      action: "craft",
    };
  }

  const readyRecipe = remainingRecipes.find((recipe) => recipeRequirementStatus(recipe, ownedCounts).ready);
  if (readyRecipe) {
    const inventoryStatus = recipeRequirementStatus(readyRecipe, inventoryCounts);
    return {
      state: "ready",
      icon: "✨",
      text: `「${readyRecipe.name}」 재료가 다 모였어요 · 보관함에 넣고 만들기`,
      recipeKey: readyRecipe.key,
      missing: inventoryStatus.missing,
      action: "prepare",
    };
  }

  const starterRecipe = DECORATION_RECIPE_CATALOG.find((recipe) => recipe.key === "flower_meadow_v1");
  const starterDone = Boolean(starterRecipe && ownedResults.has(starterRecipe.result.itemKey));
  const remainingDays = Math.max(1, Number(heartFruitDays || 30) - Math.max(0, Number(growth || 0)));
  const heartComplete = Number(growth || 0) >= Number(heartFruitDays || 30);
  const dailyChip = () => ({
    state: "daily",
    icon: "🌿",
    text: heartComplete
      ? `${todayRecorded ? "오늘의 마음 남겼어요" : "오늘의 마음 남기기"} · 마음 열매 ${Number(growth || 0)}개`
      : `${todayRecorded ? "오늘의 마음 남겼어요" : "오늘의 마음 남기기"} · 열매까지 ${remainingDays}일`,
    action: todayRecorded ? "records" : "record",
  });

  if (Number(recordsCount || 0) >= 3 && starterDone) {
    return dailyChip();
  }

  const targetRecipe = remainingRecipes[0] || null;
  if (targetRecipe) {
    const ownedStatus = recipeRequirementStatus(targetRecipe, ownedCounts);
    const firstMissing = ownedStatus.missing[0];
    const missingName = firstMissing
      ? (firstMissing.itemKey ? itemNameFor(firstMissing.itemKey) : "일반 장식")
      : "";
    const missingQuantity = firstMissing ? firstMissing.quantity : 0;
    return {
      state: "missing",
      icon: "🌼",
      text: `${targetRecipe.name}까지 ${missingName} ${missingQuantity}개 남음`,
      recipeKey: targetRecipe.key,
      missing: ownedStatus.missing,
      action: "recipe",
    };
  }

  return dailyChip();
}
