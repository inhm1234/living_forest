const { test, expect } = require("@playwright/test");

function observePage(page) {
  const localFailures = [];
  const pageErrors = [];
  const supabaseWrites = [];

  page.on("response", (response) => {
    const url = new URL(response.url());
    if (
      url.hostname === "127.0.0.1" &&
      response.status() >= 400 &&
      !url.pathname.endsWith("/favicon.ico")
    ) {
      localFailures.push(`${response.status()} ${url.pathname}`);
    }
  });

  page.on("pageerror", (error) => {
    pageErrors.push(error.message);
  });

  page.on("request", (request) => {
    const url = request.url();
    if (
      url.includes(".supabase.co/") &&
      !["GET", "HEAD", "OPTIONS"].includes(request.method())
    ) {
      supabaseWrites.push(`${request.method()} ${url}`);
    }
  });

  return () => {
    expect(localFailures, "로컬 파일/페이지 요청에 4xx·5xx가 없어야 합니다.").toEqual([]);
    expect(pageErrors, "브라우저 런타임 JavaScript 오류가 없어야 합니다.").toEqual([]);
    expect(
      supabaseWrites,
      "1차 smoke test는 Supabase 데이터를 변경하면 안 됩니다."
    ).toEqual([]);
  };
}

test("공개 홈이 열린다", async ({ page }) => {
  const verify = observePage(page);

  await page.goto("/", { waitUntil: "domcontentloaded" });

  await expect(page).toHaveTitle(/오늘의숲/);
  await expect(page.locator("#publicHome")).toBeVisible();
  await expect(page.locator("#publicHeroTitle")).toBeVisible();

  verify();
});

test("DB를 쓰지 않는 손님맞이 미리보기가 열린다", async ({ page }) => {
  const verify = observePage(page);

  await page.goto("/app.html?welcomePreview=1", { waitUntil: "domcontentloaded" });

  await expect(page).toHaveTitle(/오늘의숲/);
  await expect(page.locator("#welcomePreview")).toBeVisible();
  await expect(page.locator("#welcomePlantButton")).toBeAttached();
  await expect(page.locator("#welcomeSpeciesSheet")).toBeAttached();
  await expect(page.locator("#welcomeNameForm")).toBeAttached();

  verify();
});

test("손님맞이 미리보기에서 첫 씨앗 수종을 고르고 이름·첫 마음까지 이어진다", async ({ page }) => {
  const verify = observePage(page);

  // 손님맞이 장면의 도착 연출을 건너뛰고, 수종 고르기 → 이름 → 첫 마음 순서만 빠르게 확인합니다.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/app.html?welcomePreview=1", { waitUntil: "domcontentloaded" });

  await expect(page.locator("#welcomePreview")).toBeVisible();

  // 1) 내 나무 심기 → 씨앗이 자리 잡으면 다음 버튼이 나타납니다.
  await page.locator("#welcomePlantButton").click();
  await expect(page.locator("#welcomePreview")).toHaveClass(/is-seed-ready/, { timeout: 5000 });
  await expect(page.locator("#welcomeKakaoButton")).toHaveText("내 나무 고르기");

  // 2) 첫 씨앗 수종 고르기: 4수종만(기존 숲나무 classic 제외), 기본 선택은 벚나무(cherry_b).
  await page.locator("#welcomeKakaoButton").click();
  const speciesSheet = page.locator("#welcomeSpeciesSheet");
  await expect(speciesSheet).toBeVisible();
  await expect(speciesSheet.locator("[data-welcome-species]")).toHaveCount(4);
  await expect(speciesSheet.locator('[data-welcome-species="classic"]')).toHaveCount(0);
  await expect(speciesSheet.locator('[data-welcome-species="cherry_b"]')).toHaveAttribute("aria-checked", "true");
  await expect(page.locator("#welcomeSpeciesConfirm")).toHaveText("벚나무로 시작하기");

  // 한 번 탭하면 선택 강조와 확정 버튼 문구가 바로 바뀝니다.
  await speciesSheet.locator('[data-welcome-species="maple_b"]').click();
  await expect(speciesSheet.locator('[data-welcome-species="maple_b"]')).toHaveAttribute("aria-checked", "true");
  await expect(speciesSheet.locator('[data-welcome-species="cherry_b"]')).toHaveAttribute("aria-checked", "false");
  await expect(page.locator("#welcomeSpeciesConfirm")).toHaveText("단풍나무로 시작하기");

  // 확정하면 이 기기에 수종이 저장되고 이름 정하기로 이어집니다(미리보기는 DB를 쓰지 않음).
  await page.locator("#welcomeSpeciesConfirm").click();
  await expect(speciesSheet).toBeHidden();
  await expect(page.locator("#welcomeNameSheet")).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("todayforest_tree_species"))).toBe("maple_b");

  // 3) 이름 정하기 → 첫 산책 기록.
  await page.locator("#welcomeNameInput").fill("별빛나무");
  await page.locator('#welcomeNameForm button[type="submit"]').click();
  await expect(page.locator("#welcomeWalkLayer")).toBeVisible();
  await expect(page.locator("#welcomeRecordCard")).toHaveClass(/is-visible/, { timeout: 5000 });

  await page.locator('.welcome-mood-choice[data-welcome-mood="포근해요"]').click();
  await page.locator("#welcomeRecordLine").fill("새해 첫 마음을 남겨요");
  await page.locator("#welcomeRecordSave").click();

  // 4) 정원 진입: 고른 수종이 실제 정원 나무에 반영됩니다.
  await expect(page.locator("#gardenApp")).toBeVisible({ timeout: 10000 });
  await expect(page.locator("#gardenStage")).toHaveClass(/living-tree-species-maple_b/, { timeout: 10000 });
  expect(await page.evaluate(() => window.TodayForestLivingTree?.species)).toBe("maple_b");
  expect(await page.evaluate(() => localStorage.getItem("todayforest_tree_species"))).toBe("maple_b");

  verify();
});

test("특별장식 조합 레시피 카탈로그가 기존 3종 + 새 3종(6종)으로 열린다", async ({ page }) => {
  const verify = observePage(page);

  await page.goto("/", { waitUntil: "domcontentloaded" });

  // V2(2027-01-01): 반딧불 정원등 · 숲 우체통 · 고슴도치의 작은 집 추가.
  // 새 3종의 재료는 기존 기본 장식 12종만 사용해야 합니다(새 기본 장식 의존 금지).
  const recipes = await page.evaluate(async () => {
    const mod = await import("/decoration-recipes.js");
    return mod.DECORATION_RECIPE_CATALOG.map((recipe) => ({
      key: recipe.key,
      itemKey: recipe.result.itemKey,
      asset: recipe.result.asset,
      required: (recipe.ingredients || []).map((ingredient) => ingredient.itemKey),
      flexible: recipe.flexible?.quantity || 0,
      allowed: recipe.flexible?.allowedItemKeys || [],
      enabled: recipe.enabled !== false,
      sortOrder: recipe.sortOrder,
    }));
  });

  expect(recipes.map((recipe) => recipe.key)).toEqual([
    "flower_meadow_v1",
    "moonlit_mushroom_lamp_v1",
    "mossy_path_v1",
    "firefly_lantern_v1",
    "forest_mailbox_v1",
    "hedgehog_house_v1",
  ]);
  expect(recipes.map((recipe) => recipe.itemKey)).toEqual([
    "crafted_flower_meadow",
    "crafted_moonlit_mushroom_lamp",
    "crafted_mossy_path",
    "crafted_firefly_lantern",
    "crafted_forest_mailbox",
    "crafted_hedgehog_house",
  ]);
  const basicKeys = [
    "pink_wildflower", "white_daisies", "mushroom_pair", "mossy_round_rock", "amber_mushroom", "leafy_pile",
    "tiny_hedgehog", "tiny_squirrel", "branch_letter", "forest_ribbon", "firefly_jar", "little_sign",
  ];
  const newKeys = ["firefly_lantern_v1", "forest_mailbox_v1", "hedgehog_house_v1"];
  for (const recipe of recipes) {
    expect(recipe.enabled).toBe(true);
    expect(recipe.flexible).toBe(1);
    expect(recipe.allowed).toEqual(basicKeys);
    for (const itemKey of recipe.required) expect(basicKeys).toContain(itemKey);
    const assetResponse = await page.request.get("/" + recipe.asset);
    expect(assetResponse.ok(), `${recipe.asset} 파일이 dist에 있어야 합니다.`).toBeTruthy();
    const assetBody = await assetResponse.body();
    // WebP 컨테이너(RIFF….WEBP)인지 확인합니다(로컬 정적 서버는 Content-Type을 octet-stream으로 줄 수 있음).
    expect(assetBody.subarray(0, 4).toString(), `${recipe.asset} 는 WebP여야 합니다.`).toBe("RIFF");
    expect(assetBody.subarray(8, 12).toString(), `${recipe.asset} 는 WebP여야 합니다.`).toBe("WEBP");
    // V2 새 3종 결과 아트는 가볍게(80KB 이하) 유지합니다.
    if (newKeys.includes(recipe.key)) {
      expect(assetBody.length, `${recipe.asset} 용량`).toBeLessThanOrEqual(80 * 1024);
      expect(assetBody.length, `${recipe.asset} 용량`).toBeGreaterThan(20 * 1024);
    }
  }
  expect(new Set(recipes.map((recipe) => recipe.required.join("+"))).size).toBe(6);
  expect(recipes.map((recipe) => recipe.sortOrder)).toEqual([10, 20, 30, 40, 50, 60]);

  verify();
});

test("원오브텐 혼자 연습 화면으로 진입한다", async ({ page }) => {
  const verify = observePage(page);

  await page.goto("/one-of-ten.html", { waitUntil: "domcontentloaded" });

  await expect(page.locator("#modeGate")).toBeVisible();
  await expect(page.locator("#computerModeButton")).toBeVisible();

  await page.locator("#computerModeButton").click();

  await expect(page.locator("#computerGameArea")).toBeVisible();
  await expect(page.locator("#modeBadge")).toHaveText("다람쥐 대전");

  verify();
});

test("관리자 페이지는 비로그인 상태에서 통계를 노출하지 않는다", async ({ page }) => {
  const verify = observePage(page);

  await page.goto("/admin.html", { waitUntil: "domcontentloaded" });

  await expect(page).toHaveTitle(/운영 통계/);
  await expect(page.locator("#authScreen")).toBeVisible();
  await expect(page.locator("#signInKakao")).toBeVisible();
  await expect(page.locator("#adminApp")).toHaveClass(/hidden/);

  verify();
});
