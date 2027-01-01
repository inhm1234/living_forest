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
    "acorn_mug", "stone_stepping", "paper_windmill", "mini_bench",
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

test("매일 기본 장식 4종과 A안 3·7·14·30일 확정 선물이 열린다", async ({ page }) => {
  const verify = observePage(page);

  await page.goto("/", { waitUntil: "domcontentloaded" });

  const data = await page.evaluate(async () => {
    const mod = await import("/decoration-recipes.js");
    return {
      basics: mod.BASIC_DECORATION_ITEM_KEYS,
      slots: mod.BASIC_DECORATION_PLACEMENT_SLOTS,
      milestones: mod.DAILY_MILESTONES.map((m) => ({ days: m.days, itemKey: m.itemKey, badge: m.badge })),
      progress: {
        day2: mod.computeDailyMilestoneProgress({ totalDays: 2, claimedDays: [] }),
        day3: mod.computeDailyMilestoneProgress({ totalDays: 3, claimedDays: [] }),
        day5Claimed3: mod.computeDailyMilestoneProgress({ totalDays: 5, claimedDays: [3] }),
        day30Some: mod.computeDailyMilestoneProgress({ totalDays: 30, claimedDays: [3, 7, 14] }),
        day30All: mod.computeDailyMilestoneProgress({ totalDays: 30, claimedDays: [3, 7, 14, 30] }),
      },
      chips: {
        waiting: mod.dailyMilestoneChipCopy(mod.computeDailyMilestoneProgress({ totalDays: 5, claimedDays: [3] }), { serverReady: true }),
        reachedNoServer: mod.dailyMilestoneChipCopy(mod.computeDailyMilestoneProgress({ totalDays: 7, claimedDays: [3] }), { serverReady: false }),
        reachedServer: mod.dailyMilestoneChipCopy(mod.computeDailyMilestoneProgress({ totalDays: 7, claimedDays: [3] }), { serverReady: true }),
        complete: mod.dailyMilestoneChipCopy(mod.computeDailyMilestoneProgress({ totalDays: 40, claimedDays: [3, 7, 14, 30] }), { serverReady: true }),
      },
    };
  });

  // V3(2027-01-01): 매일 기본 장식 12 → 16종, 기존 12종과 key가 겹치지 않습니다.
  expect(data.basics).toHaveLength(16);
  expect(new Set(data.basics).size).toBe(16);
  expect(data.basics.slice(12)).toEqual(["acorn_mug", "stone_stepping", "paper_windmill", "mini_bench"]);
  const legacySlots = new Set([
    "tree_base_left", "tree_base_right", "front_bed_left", "front_bed_right", "meadow_left", "meadow_right",
    "path_left", "path_right", "low_branch_left", "low_branch_right", "back_garden_left", "back_garden_right",
  ]);
  for (const key of ["acorn_mug", "stone_stepping", "paper_windmill", "mini_bench"]) {
    // DB placement_slot CHECK 제약(12종) 안의 기존 슬롯을 재사용해야 합니다.
    expect(legacySlots.has(data.slots[key]), `${key} 슬롯`).toBeTruthy();
  }
  expect(Object.keys(data.slots)).toHaveLength(16);

  // A안: 3·7·14·30일 확정 선물
  expect(data.milestones).toEqual([
    { days: 3, itemKey: "firefly_jar", badge: "3일 기념" },
    { days: 7, itemKey: "acorn_mug", badge: "7일 기념" },
    { days: 14, itemKey: "mini_bench", badge: "14일 기념" },
    { days: 30, itemKey: "crafted_moonlit_mushroom_lamp", badge: "30일 기념" },
  ]);
  expect(data.progress.day2.next.days).toBe(3);
  expect(data.progress.day2.next.remainingDays).toBe(1);
  expect(data.progress.day2.claimable).toEqual([]);
  expect(data.progress.day3.claimable.map((m) => m.days)).toEqual([3]);
  expect(data.progress.day5Claimed3.next.days).toBe(7);
  expect(data.progress.day5Claimed3.next.remainingDays).toBe(2);
  expect(data.progress.day5Claimed3.next.state).toBe("waiting");
  expect(data.progress.day30Some.claimable.map((m) => m.days)).toEqual([30]);
  expect(data.progress.day30All.allClaimed).toBe(true);

  // 칩 문구: SQL 적용 전에는 기록 달성만, 적용 후에만 '받기'를 안내합니다.
  expect(data.chips.waiting).toEqual({ state: "waiting", text: "다음 확정 선물까지 2일 · 도토리 찻잔" });
  expect(data.chips.reachedNoServer.state).toBe("reached");
  expect(data.chips.reachedNoServer.text).toBe("기록 7일 달성 · 도토리 찻잔");
  expect(data.chips.reachedServer.state).toBe("ready");
  expect(data.chips.reachedServer.text).toBe("7일 확정 선물 도착 · 도토리 찻잔 받기");
  expect(data.chips.complete).toEqual({ state: "complete", text: "확정 선물을 모두 받았어요" });

  // 새 기본 장식 아트 4장: 수채화 투명 WebP, 각 30~80KB.
  const arts = {
    acorn_mug: "assets/decorations/acorn-mug-wc.webp",
    stone_stepping: "assets/decorations/stone-stepping-wc.webp",
    paper_windmill: "assets/decorations/paper-windmill-wc.webp",
    mini_bench: "assets/decorations/mini-bench-wc.webp",
  };
  for (const [key, asset] of Object.entries(arts)) {
    const assetResponse = await page.request.get("/" + asset);
    expect(assetResponse.ok(), `${asset} 파일이 dist에 있어야 합니다.`).toBeTruthy();
    const assetBody = await assetResponse.body();
    expect(assetBody.subarray(0, 4).toString(), `${asset} 는 WebP여야 합니다.`).toBe("RIFF");
    expect(assetBody.subarray(8, 12).toString(), `${asset} 는 WebP여야 합니다.`).toBe("WEBP");
    expect(assetBody.length, `${asset} 용량`).toBeGreaterThan(30 * 1024);
    expect(assetBody.length, `${asset} 용량`).toBeLessThanOrEqual(80 * 1024);
  }

  // 카탈로그·화면·SQL 연결 확인 (실제 지급은 운영 DB SQL 적용 뒤에만 켜집니다)
  const appHtml = await (await page.request.get("/app.html")).text();
  expect(appHtml).toContain("gardenMilestoneRow");
  expect(appHtml).toContain("gardenMilestoneDialog");
  expect(appHtml).toContain("foundItemRewardBadge");
  expect(appHtml).toContain("garden-milestones.css");
  const appJs = await (await page.request.get("/app.js?v=bean-shop-2027-01-01-1")).text();
  expect(appJs).toContain("claim_my_garden_milestone_reward_v1");
  expect(appJs).toContain("garden_decoration_milestones");
  expect(appJs).toContain("acorn_mug");
  expect(appJs).toContain("조합 재료로 쓸 수 있어요");
  const codexJs = await (await page.request.get("/forest-codex.js?v=forest-codex-v1-8")).text();
  expect(codexJs).toContain("acorn_mug");
  const retentionJs = await (await page.request.get("/forest-retention.js?v=forest-retention-v3")).text();
  expect(retentionJs).toContain("mini_bench");
  // 죽은 화폐 문구 정리: '조합 재료 조각' → '숲의 기념 조각'
  const dailyJs = await (await page.request.get("/forest-daily-activities.js?v=forest-daily-activities-v1-1")).text();
  expect(dailyJs).toContain("숲의 기념 조각");
  expect(dailyJs).not.toContain("조합 재료 조각");
  const letterJs = await (await page.request.get("/forest-letter-friend.js?v=forest-letter-friend-v1-2")).text();
  expect(letterJs).toContain("숲의 기념 조각");
  expect(letterJs).not.toContain("조합 재료 조각");

  verify();
});

test("사계절 판정과 ?season= 미리보기, 2D·3D 계절 효과 설정이 준비되어 있다", async ({ page }) => {
  const verify = observePage(page);

  // 1) 공용 계절 판정(forest-seasons.js): 한국 시간 달 → 4계절, ?season= 미리보기
  await page.goto("/app.html?welcomePreview=1&season=autumn", { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => Boolean(window.TodayForestSeason), null, { timeout: 15000 });
  const season = await page.evaluate(() => ({
    keys: window.TodayForestSeason.KEYS,
    months: [1, 4, 7, 10, 12].map((m) => window.TodayForestSeason.fromMonth(m)),
    current: window.TodayForestSeason.current(),
  }));
  expect(season.keys).toEqual(["spring", "summer", "autumn", "winter"]);
  expect(season.months).toEqual(["winter", "spring", "summer", "autumn", "winter"]);
  expect(season.current.key).toBe("autumn");
  expect(season.current.preview).toBe(true);
  expect(season.current.meta.label).toBe("가을");

  // 2) 2D 정원: 가을 미리보기 → 단풍잎 파티클 9개 + 계절 빛결 레이어 + data-season
  await page.waitForFunction(
    () => window.TodayForestGardenAlive && window.TodayForestGardenAlive.debugState().ready === true,
    null,
    { timeout: 20000 }
  );
  const garden = await page.evaluate(() => {
    const d = window.TodayForestGardenAlive.debugState();
    return {
      season: d.season,
      kinds: d.atmosphere.kinds,
      veil: d.atmosphere.seasonVeil,
      attr: document.getElementById("gardenStage").dataset.season,
    };
  });
  expect(garden.season).toBe("autumn");
  expect(garden.attr).toBe("autumn");
  expect(garden.kinds).toHaveLength(9);
  expect(Array.from(new Set(garden.kinds))).toEqual(["leaf"]);
  expect(garden.veil).toBe(true);

  // 다른 계절 미리보기 값도 같은 판정을 따릅니다.
  await page.goto("/app.html?welcomePreview=1&season=summer", { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => Boolean(window.TodayForestSeason), null, { timeout: 15000 });
  const summer = await page.evaluate(() => window.TodayForestSeason.current());
  expect(summer.key).toBe("summer");
  expect(summer.preview).toBe(true);

  // 3) 2D 모두의 숲·3D 숲 계절 설정과 ?v= 캐시 갱신 확인
  const appHtml = await (await page.request.get("/app.html")).text();
  expect(appHtml).toContain("forest-seasons.js?v=seasons-v1-2027-01-01-1");
  expect(appHtml).toContain("world3d-boot.js?v=world3d-v16");
  expect(appHtml).toContain("forest-world.js?v=forest-world-v6-13");
  expect(appHtml).toContain("garden-alive.js?v=garden-alive-v8");
  const seasonsJs = await (await page.request.get("/forest-seasons.js?v=seasons-v1-2027-01-01-1")).text();
  for (const key of ["spring", "summer", "autumn", "winter"]) expect(seasonsJs).toContain(`key: "${key}"`);
  const worldJs = await (await page.request.get("/forest-world.js?v=forest-world-v6-13")).text();
  for (const token of ["dataset.season", "fx.petals", "fx.leaves", "fx.glints", "SEASON_KEYS"]) expect(worldJs).toContain(token);
  const world3dJs = await (await page.request.get("/forest-world-3d.js?v=world3d-v16")).text();
  expect(world3dJs).toContain("SEASON_FX_DEFS");
  expect(world3dJs).toContain("SEASON_TINTS");
  for (const token of ["name: \"petal\"", "name: \"glint\"", "name: \"leaf\"", "name: \"snow\""]) expect(world3dJs).toContain(token);
  const boot = await (await page.request.get("/world3d-boot.js?v=world3d-v16")).text();
  expect(boot).toContain("world3d-v16");

  // 4) 공개 문서가 실제 4계절 시각 효과 기준으로 갱신되어 있습니다.
  const doc = await (await page.request.get("/seasons-and-world.html")).text();
  expect(doc).toContain("벚꽃잎");
  expect(doc).toContain("단풍잎");
  expect(doc).toContain("눈송이");
  expect(doc).not.toContain("아직 도감의 계절 문구와 빛깔로 알려 주는 정도입니다");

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

test("🫘 숲콩 상점 카탈로그 10종·미리보기(?shopPreview=1)·준비 중 가드가 열린다", async ({ page }) => {
  const verify = observePage(page);

  await page.goto("/", { waitUntil: "domcontentloaded" });

  // 1) 카탈로그: 1단계 10종 · 합계 530 숲콩 · 분류/문구 헬퍼 (DB 없이 순수 계산)
  const shop = await page.evaluate(async () => {
    const mod = await import("/decoration-shop.js?v=decoration-shop-v1-2027-01-01-1");
    return {
      keys: mod.BEAN_SHOP_CATALOG.map((item) => item.itemKey),
      names: mod.BEAN_SHOP_CATALOG.map((item) => item.name),
      prices: mod.BEAN_SHOP_CATALOG.map((item) => item.fallbackPrice),
      assets: mod.BEAN_SHOP_CATALOG.map((item) => item.asset),
      sum: mod.BEAN_SHOP_CATALOG.reduce((total, item) => total + item.fallbackPrice, 0),
      wishSaving: mod.beanShopWishChipCopy({ name: "자작나무 티 테이블", price: 40, balance: 28 }),
      wishAffordable: mod.beanShopWishChipCopy({ name: "솔방울 촛불", price: 10, balance: 28 }),
      shortCard: mod.beanShopCardStatus({ price: 40, balance: 28, ownedCount: 0, serverReady: true }),
      okCard: mod.beanShopCardStatus({ price: 10, balance: 28, ownedCount: 2, serverReady: true }),
      pendingCard: mod.beanShopCardStatus({ price: 10, balance: 0, ownedCount: 0, serverReady: false, preview: false }),
      priceLineOk: mod.beanShopPreviewPriceLine({ price: 40, balance: 42 }),
      priceLineShort: mod.beanShopPreviewPriceLine({ price: 40, balance: 28 }),
      confirm: mod.beanShopConfirmCopy({ name: "자작나무 티 테이블", price: 40, balance: 42 }),
      preview: mod.beanShopPreviewState(),
      effectiveServer: mod.beanShopEffectiveItems({
        serverReady: true,
        today: "2027-01-01",
        serverItems: [
          { item_key: "shop_pinecone_candle", price_beans: 12, category: "small", sort_order: 10, is_active: true },
          { item_key: "shop_glass_greenhouse", price_beans: 120, category: "special", sort_order: 100, is_active: true, available_from: "2027-02-01" },
        ],
      }).map((item) => `${item.itemKey}:${item.priceBeans}`),
      categories: mod.beanShopCategories(mod.BEAN_SHOP_CATALOG).map((category) => category.key),
    };
  });
  expect(shop.keys).toHaveLength(10);
  expect(new Set(shop.keys).size).toBe(10);
  expect(shop.keys).toEqual([
    "shop_pinecone_candle", "shop_watering_can", "shop_bird_bath", "shop_swing_bench", "shop_birch_tea_table",
    "shop_straw_parasol", "shop_rope_hammock", "shop_moss_arch_gate", "shop_pond_bridge", "shop_glass_greenhouse",
  ]);
  expect(shop.prices).toEqual([10, 15, 20, 30, 40, 55, 60, 80, 100, 120]);
  expect(shop.sum).toBe(530);
  expect(shop.categories).toEqual(["all", "small", "furniture", "special"]);
  expect(shop.wishSaving).toEqual({ state: "saving", text: "🎯 자작나무 티 테이블까지 숲콩 12개 남았어요", progress: 28 / 40 });
  expect(shop.wishAffordable.state).toBe("affordable");
  expect(shop.wishAffordable.text).toBe("🎯 솔방울 촛불 · 지금 살 수 있어요!");
  expect(shop.shortCard).toMatchObject({ state: "short", label: "12개 더", shortfall: 12 });
  expect(shop.okCard).toMatchObject({ state: "affordable", label: "살 수 있어요", ownedLabel: "보유 2" });
  expect(shop.pendingCard).toMatchObject({ state: "pending", label: "미리보기" });
  expect(shop.priceLineOk).toBe("🫘 40 · 지금 42 · 사고 나면 2");
  expect(shop.priceLineShort).toBe("🫘 40 · 지금 28 · 12개 더 모으면 살 수 있어요");
  expect(shop.confirm.button).toBe("🫘 40에 사기");
  expect(shop.preview.wallet.balance).toBe(28);
  expect(shop.preview.wish).toBe("shop_birch_tea_table");
  // 서버 가격이 카탈로그 기본가를 대체하고, 판매 시작 전(available_from) 상품은 목록에서 빠집니다.
  expect(shop.effectiveServer).toEqual(["shop_pinecone_candle:12"]);

  // 2) 새 수채화 에셋 10장: 투명 WebP · 512px 전후 · 30~90KB
  for (const asset of shop.assets) {
    const assetResponse = await page.request.get("/" + asset);
    expect(assetResponse.ok(), `${asset} 파일이 dist에 있어야 합니다.`).toBeTruthy();
    const body = await assetResponse.body();
    expect(body.subarray(0, 4).toString(), `${asset} WebP`).toBe("RIFF");
    expect(body.subarray(8, 12).toString(), `${asset} WebP`).toBe("WEBP");
    expect(body.length, `${asset} 용량`).toBeGreaterThanOrEqual(30 * 1024);
    expect(body.length, `${asset} 용량`).toBeLessThanOrEqual(90 * 1024);
  }

  // 3) 화면·SQL·가드 연결 (실제 지급·구매는 운영 DB SQL 적용 뒤에만 켜집니다)
  const appHtml = await (await page.request.get("/app.html")).text();
  for (const token of ["gardenBeanRow", "gardenBeanShopDialog", "gardenWishChip", "decoration-shop.css?v=decoration-shop-v1-2027-01-01-1", "decoration-shop.js?v=decoration-shop-v1-2027-01-01-1", "foundItemRewardBeanNote", "gardenInventoryExchange"]) {
    expect(appHtml, appHtml.includes(token) ? token : `app.html missing ${token}`).toContain(token);
  }
  const appJs = await (await page.request.get("/app.js?v=bean-shop-2027-01-01-1")).text();
  for (const token of [
    "get_my_garden_shop_state_v1", "claim_my_garden_bean_daily_v1",
    "exchange_my_garden_duplicate_for_beans_v1", "buy_garden_shop_item_v1", "set_my_garden_shop_wish_v1",
    "상점 준비 중이에요", "shopPreview", "미리보기라 실제로는 결제되지 않아요",
  ]) expect(appJs).toContain(token);
  const shopJs = await (await page.request.get("/decoration-shop.js?v=decoration-shop-v1-2027-01-01-1")).text();
  expect(shopJs).not.toContain("blog_chat");
  expect(shopJs).not.toContain("localStorage.setItem");
  const shopCss = await (await page.request.get("/decoration-shop.css?v=decoration-shop-v1-2027-01-01-1")).text();
  for (const token of ["#fbf1dc", "#8f6a34", "#f3f1ea", "#9a9383", ".garden-shop-dialog", ".garden-shop-grid", ".garden-bean-row"]) expect(shopCss).toContain(token);
  const qaAccess = await (await page.request.get("/qa-access.js?v=qa-access-v2")).text();
  expect(qaAccess).toContain("shopPreview");
  const worldJs = await (await page.request.get("/forest-world.js?v=forest-world-v6-13")).text();
  for (const token of ["shop_pinecone_candle", "shop_glass_greenhouse", "claim_my_garden_bean_from_cheers_v1"]) expect(worldJs).toContain(token);
  const aliveJs = await (await page.request.get("/garden-alive.js?v=garden-alive-v8")).text();
  for (const token of ["shop_moss_arch_gate", "shop_glass_greenhouse"]) expect(aliveJs).toContain(token);

  // 4) ?shopPreview=1: 로그인·DB 쓰기 없이 가짜 잔액 28 숲콩으로 상점 UI를 체험합니다.
  await page.goto("/app.html?shopPreview=1", { waitUntil: "domcontentloaded" });
  await expect(page.locator("#gardenBeanShopDialog")).toBeVisible({ timeout: 15000 });
  expect(await page.evaluate(() => window.TODAYFOREST_QA_ACCESS?.get("shopPreview"))).toBe("1");
  expect(await page.evaluate(() => window.__todayForestBeanShopReady?.())).toBe(false);

  await expect(page.locator("#gardenShopBalance")).toHaveText("28");
  await expect(page.locator("#gardenBeanBalance")).toHaveText("28");
  await expect(page.locator("#gardenWishChipText")).toHaveText("🎯 자작나무 티 테이블까지 숲콩 12개 남았어요");
  await expect(page.locator(".garden-shop-wish-strip b")).toHaveText("🎯 자작나무 티 테이블까지 숲콩 12개 남았어요");
  await expect(page.locator(".garden-shop-card")).toHaveCount(10);
  await expect(page.locator(".garden-shop-cat")).toHaveCount(4);
  await expect(page.locator(".garden-shop-notice")).toContainText("미리보기 화면이에요");
  await expect(page.locator('[data-shop-item="shop_pinecone_candle"] .garden-shop-status')).toHaveText("살 수 있어요");
  await expect(page.locator('[data-shop-item="shop_birch_tea_table"] .garden-shop-status')).toHaveText("12개 더");
  // 모든 카드 이미지가 실제로 로드됐는지 확인합니다.
  const loadedCards = await page.evaluate(() => Array.from(document.querySelectorAll(".garden-shop-card-art img")).every((img) => img.complete && img.naturalWidth > 0));
  expect(loadedCards).toBe(true);

  // 잔액 부족 아이템 미리보기: 구매 버튼 비활성 + N개 더 안내
  await page.locator('[data-shop-item="shop_birch_tea_table"]').click();
  await expect(page.locator("[data-shop-view=\"preview\"]")).toBeVisible();
  await expect(page.locator(".garden-shop-preview-price")).toHaveText("🫘 40 · 지금 28 · 12개 더 모으면 살 수 있어요");
  await expect(page.locator("[data-shop-buy]")).toBeDisabled();
  await expect(page.locator(".garden-shop-preview-short")).toHaveText("숲콩 12개 더 모으면 살 수 있어요");
  await page.locator(".garden-shop-back").click();

  // 살 수 있는 아이템: 400ms 잠금 뒤 구매 버튼 활성 → 가격 명시 구매 확인 모달 → 미리보기는 차감 0
  await page.locator('[data-shop-item="shop_pinecone_candle"]').click();
  await expect(page.locator("[data-shop-view=\"preview\"]")).toBeVisible();
  await page.waitForTimeout(520);
  const buyButton = page.locator("[data-shop-buy]");
  await expect(buyButton).toBeEnabled();
  await expect(buyButton).toHaveText("🫘 10에 사기");
  await buyButton.click();
  await expect(page.locator("[data-shop-view=\"confirm\"]")).toBeVisible();
  await expect(page.locator(".garden-shop-confirm h3")).toHaveText("이 장식을 살까요?");
  await expect(page.locator(".garden-shop-confirm-detail")).toHaveText("숲콩 10개를 사용해요 · 지금 28 → 사고 나면 18");
  await expect(page.locator("[data-shop-buy-confirm]")).toHaveText("🫘 10에 사기");
  await page.locator("[data-shop-buy-confirm]").click();
  await expect(page.locator("#gardenShopConfirmError")).toHaveText("미리보기라 실제로는 결제되지 않아요.");
  await expect(page.locator("#gardenShopBalance")).toHaveText("28");
  await expect(page.locator("#gardenBeanBalance")).toHaveText("28");
  await expect(page.locator("[data-shop-view=\"confirm\"]")).toBeVisible();
  await page.locator(".garden-shop-back").click();
  await expect(page.locator("[data-shop-view=\"preview\"]")).toBeVisible();
  await page.locator(".garden-shop-back").click();

  // 목표 찜하기 UI 체험(미리보기에서는 메모리에서만 바뀜): 찜을 밀짚 파라솔로 바꾸면 HUD 배너도 따라 바뀝니다.
  await page.locator('[data-shop-item="shop_straw_parasol"]').click();
  await page.locator("[data-shop-wish-toggle]").click();
  await expect(page.locator("[data-shop-wish-toggle]")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#gardenWishChipText")).toHaveText("🎯 밀짚 파라솔까지 숲콩 27개 남았어요");
  await page.locator("#gardenShopClose").click();
  await expect(page.locator("#gardenBeanShopDialog")).toBeHidden();
  await expect(page.locator("#gardenWishChip")).toBeVisible();
  await expect(page.locator("#gardenWishChipText")).toHaveText("🎯 밀짚 파라솔까지 숲콩 27개 남았어요");
  await expect(page.locator("#gardenBeanShopChip")).toBeVisible();

  verify();
});
