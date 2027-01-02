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
  const appJs = await (await page.request.get("/app.js?v=mannequin-display-2027-01-01-1")).text();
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
  expect(appHtml).toContain("forest-world.js?v=forest-world-v6-14");
  expect(appHtml).toContain("garden-alive.js?v=garden-alive-v8");
  const seasonsJs = await (await page.request.get("/forest-seasons.js?v=seasons-v1-2027-01-01-1")).text();
  for (const key of ["spring", "summer", "autumn", "winter"]) expect(seasonsJs).toContain(`key: "${key}"`);
  const worldJs = await (await page.request.get("/forest-world.js?v=forest-world-v6-14")).text();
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
  const appJs = await (await page.request.get("/app.js?v=mannequin-display-2027-01-01-1")).text();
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
  const qaAccess = await (await page.request.get("/qa-access.js?v=qa-access-v3")).text();
  expect(qaAccess).toContain("shopPreview");
  const worldJs = await (await page.request.get("/forest-world.js?v=forest-world-v6-14")).text();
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

test("🪆 정원 마네킹 전시대 2단계(미리보기 ?mannequinPreview=1)·준비 중 가드·방문 카드 전시 코너가 열린다", async ({ page }) => {
  const verify = observePage(page);
  const fs = require("node:fs");
  const path = require("node:path");

  await page.goto("/", { waitUntil: "domcontentloaded" });

  // 1) 순수 모듈(decoration-mannequin.js): 40자 메모 · 3칸 상한 · 중복 불가 · 카드 문구
  const mod = await page.evaluate(async () => {
    const m = await import("/decoration-mannequin.js?v=decoration-mannequin-v1-2027-01-01-1");
    const catalog = {
      acorn_mug: { name: "도토리 찻잔", asset: "assets/decorations/acorn-mug-wc.webp" },
      mini_bench: { name: "작은 나무 벤치", asset: "assets/decorations/mini-bench-wc.webp" },
      crafted_firefly_lantern: { name: "반딧불 정원등", asset: "assets/decorations/trade-firefly-lantern.webp" },
    };
    return {
      slotMax: m.MANNEQUIN_SLOT_MAX,
      memoMax: m.MANNEQUIN_MEMO_MAX,
      daily: m.MANNEQUIN_DAILY_CHEER_LIMIT,
      memoTrim: m.mannequinTrimMemo("가".repeat(50)),
      counter: m.mannequinMemoCounter("가나다"),
      toggleAdd: m.mannequinToggleItem(["acorn_mug"], "mini_bench"),
      toggleRemove: m.mannequinToggleItem(["acorn_mug", "mini_bench"], "acorn_mug"),
      toggleFull: m.mannequinToggleItem(["a", "b", "c"], "d"),
      dedupe: m.normalizeMannequinDisplay({ item_keys: ["acorn_mug", "acorn_mug", "mini_bench", "x", "y"], memo: "가".repeat(55), cheer_count: 7, is_public: false }),
      normalizeNull: m.normalizeMannequinDisplay(null),
      preview: m.mannequinPreviewDisplay(),
      pendingHtml: m.mannequinCornerInnerHTML({ pending: true }),
      emptySelfHtml: m.mannequinCornerInnerHTML({ ownerName: "나", display: null, isSelf: true }),
      cardHtml: m.mannequinCornerInnerHTML({
        ownerName: "예힁",
        display: { item_keys: ["acorn_mug", "mini_bench", "crafted_firefly_lantern"], memo: "겨울 저녁, 촛불을 모아 두었어요.", cheer_count: 12 },
        catalog,
      }),
      selfHtml: m.mannequinCornerInnerHTML({ ownerName: "나", display: { item_keys: ["acorn_mug"] }, isSelf: true, catalog }),
      cheerDoneHtml: m.mannequinCornerInnerHTML({ ownerName: "예힁", display: { item_keys: ["acorn_mug"], my_cheered_today: true, cheer_count: 3 }, catalog }),
      toastAdded: m.mannequinCheerToastCopy({ added: true, cheerCount: 13, awarded: 1, todayAwarded: 3, dailyLimit: 5 }),
      toastSame: m.mannequinCheerToastCopy({ added: false }),
      labels: {
        self: m.mannequinCheerButtonLabel({ isSelf: true }),
        guest: m.mannequinCheerButtonLabel({ loggedIn: false }),
        done: m.mannequinCheerButtonLabel({ myCheeredToday: true }),
        ready: m.mannequinCheerButtonLabel({}),
      },
    };
  });
  expect(mod.slotMax).toBe(3);
  expect(mod.memoMax).toBe(40);
  expect(mod.daily).toBe(5);
  expect(mod.memoTrim).toHaveLength(40);
  expect(mod.counter).toBe("3/40");
  expect(mod.toggleAdd).toEqual({ keys: ["acorn_mug", "mini_bench"], changed: true, reason: "added" });
  expect(mod.toggleRemove).toEqual({ keys: ["mini_bench"], changed: true, reason: "removed" });
  expect(mod.toggleFull).toEqual({ keys: ["a", "b", "c"], changed: false, reason: "full" });
  expect(mod.dedupe.itemKeys).toEqual(["acorn_mug", "mini_bench", "x"]);
  expect(mod.dedupe.memo).toHaveLength(40);
  expect(mod.dedupe.cheerCount).toBe(7);
  expect(mod.dedupe.isPublic).toBe(false);
  expect(mod.normalizeNull).toBeNull();
  expect(mod.preview.itemKeys).toEqual(["shop_pinecone_candle", "crafted_firefly_lantern", "acorn_mug"]);
  expect(mod.preview.memo.length).toBeLessThanOrEqual(40);
  expect(mod.preview.cheerCount).toBe(12);
  expect(mod.pendingHtml).toContain("전시 코너 준비 중이에요");
  expect(mod.pendingHtml).not.toContain("data-mannequin-cheer");
  expect(mod.emptySelfHtml).toContain("아직 전시가 비어 있어요");
  expect(mod.cardHtml).toContain("🪆");
  expect(mod.cardHtml).toContain("예힁의 전시 코너");
  expect(mod.cardHtml).toContain("data-mannequin-cheer");
  expect(mod.cardHtml).toContain("💛 응원 남기기");
  expect(mod.cardHtml).toContain("data-mannequin-cheer-count>12<");
  expect(mod.cardHtml).toContain("겨울 저녁, 촛불을 모아 두었어요.");
  expect(mod.cardHtml).toContain("반딧불 정원등");
  expect(mod.cardHtml).not.toContain("one_line");
  expect(mod.selfHtml).toContain("내 전시");
  expect(mod.selfHtml).toMatch(/data-mannequin-cheer="1" disabled/);
  expect(mod.cheerDoneHtml).toContain("💛 오늘 응원했어요");
  expect(mod.toastAdded).toBe("따뜻한 응원을 남겼어요 · 💛 13 · 🫘 숲콩 +1 (오늘 3/5)");
  expect(mod.toastSame).toBe("오늘은 이미 이 전시에 응원을 남겼어요 💛");
  expect(mod.labels).toEqual({ self: "내 전시", guest: "💛 응원 남기기 (로그인 필요)", done: "💛 오늘 응원했어요", ready: "💛 응원 남기기" });

  // 2) 화면·스크립트·SQL 연결 확인
  const appHtml = await (await page.request.get("/app.html")).text();
  for (const token of [
    "gardenDisplayStand", "gardenMannequinDialog", "gardenMannequinContent", "gardenMannequinClose",
    "mannequin-display.css?v=mannequin-display-v1-2027-01-02-1",
    "decoration-mannequin.js?v=decoration-mannequin-v1-2027-01-01-1",
    "app.js?v=mannequin-display-2027-01-01-1",
    "forest-world.js?v=forest-world-v6-14",
    "qa-access.js?v=qa-access-v4-owl",
  ]) expect(appHtml, `app.html missing ${token}`).toContain(token);
  expect(appHtml).toContain('query.has("mannequinPreview")');

  const appJs = await (await page.request.get("/app.js?v=mannequin-display-2027-01-01-1")).text();
  for (const token of [
    "get_my_garden_mannequin_v1", "set_my_garden_mannequin_v1", "mannequinPreview", "전시 코너 준비 중이에요",
    "전시를 저장했어요 🪆", "MANNEQUIN_SLOT_MAX", "maxlength=\"${MANNEQUIN_MEMO_MAX}\"",
  ]) expect(appJs, `app.js missing ${token}`).toContain(token);
  expect(appJs).not.toContain("one_line: draft");

  const worldJs = await (await page.request.get("/forest-world.js?v=forest-world-v6-14")).text();
  for (const token of [
    "get_public_garden_mannequin_v1", "cheer_garden_mannequin_v1", "worldMannequinCorner", "worldMannequinWrap",
    "전시 코너 준비 중이에요", "CANNOT_CHEER_SELF", "mannequinPreview",
  ]) expect(worldJs, `forest-world.js missing ${token}`).toContain(token);
  // 전시 응원은 1단계 마음 남기기(cheer_world_tree · claim_my_garden_bean_from_cheers_v1)와 별개 RPC 로만 숲콩을 지급합니다.
  expect(worldJs).toContain("claim_my_garden_bean_from_cheers_v1");
  expect(worldJs).toContain("__todayForestApplyBeanWalletState");

  const qaAccess = await (await page.request.get("/qa-access.js?v=qa-access-v3")).text();
  expect(qaAccess).toContain("mannequinPreview");
  expect(qaAccess.match(/mannequinPreview/g).length).toBeGreaterThanOrEqual(3);
  expect(qaAccess).toContain("shopPreview");
  expect(qaAccess).toContain("guestPreview");
  expect(qaAccess).toContain("qa-access-v3");

  const mannequinCss = await (await page.request.get("/mannequin-display.css?v=mannequin-display-v1-2027-01-01-1")).text();
  for (const token of [".garden-display-stand", ".garden-mannequin-dialog", ".mannequin-pick", ".mannequin-corner-card", ".mannequin-corner-cheer", "body.garden-b1.garden-b1-appr .garden-display-stand"]) {
    expect(mannequinCss, `mannequin-display.css missing ${token}`).toContain(token);
  }

  const sql = fs.readFileSync(path.join(__dirname, "..", "docs", "database", "SQL_MANNEQUIN_DISPLAY_V1.sql"), "utf8");
  for (const token of [
    "create table if not exists public.garden_mannequin_displays",
    "create table if not exists public.garden_mannequin_cheers",
    "char_length(memo) <= 40",
    "char_length(title) <= 24",
    "coalesce(array_length(item_keys, 1), 0) <= 3",
    "primary key (owner_user_id, slot_index, cheerer_id, cheer_date)",
    "garden_mannequin_cheers_not_self_check",
    "mannequin_cheer", "mannequin_cheer_received",
    "'daily_record'", "'milestone_bonus'", "'world_cheer'", "'duplicate_exchange'", "'shop_purchase'",
    "get_my_garden_mannequin_v1", "set_my_garden_mannequin_v1", "get_public_garden_mannequin_v1", "cheer_garden_mannequin_v1",
    "security definer", "enable row level security",
    "to_regclass('public.garden_bean_ledger') is null",
    "CANNOT_CHEER_SELF", "MANNEQUIN_NOT_FOUND", "DUPLICATE_ITEM", "TOO_MANY_ITEMS", "ITEM_NOT_OWNED", "MEMO_TOO_LONG",
    "[되돌리기",
  ]) expect(sql, `SQL missing ${token}`).toContain(token);
  expect(sql.match(/security definer/g).length).toBe(4);

  // 3) ?mannequinPreview=1 — DB 쓰기 0 · GA4/시트 제외 · 예시 전시 3칸 + 편집 시트 + 방문 카드 체험
  await page.goto("/app.html?mannequinPreview=1", { waitUntil: "domcontentloaded" });
  await expect(page.locator("#gardenDisplayStand")).toBeVisible({ timeout: 15000 });
  await expect(page.locator("#gardenMannequinDialog")).toBeVisible({ timeout: 8000 });

  const previewInfo = await page.evaluate(() => {
    const world = document.getElementById("gardenWorld").getBoundingClientRect();
    const stand = document.getElementById("gardenDisplayStand").getBoundingClientRect();
    return {
      qa: window.TODAYFOREST_QA_ACCESS?.get("mannequinPreview"),
      analytics: window.TODAYFOREST_ANALYTICS?.enabled,
      sheets: window.TODAYFOREST_SHEETS?.enabled,
      standState: document.getElementById("gardenDisplayStand").dataset.standState,
      rel: {
        left: (stand.x - world.x) / world.width * 100,
        right: (stand.right - world.x) / world.width * 100,
        top: (stand.y - world.y) / world.height * 100,
        bottom: (stand.bottom - world.y) / world.height * 100,
      },
      slotImgs: Array.from(document.querySelectorAll(".garden-display-slot.has-item img")).map((img) => img.getAttribute("src")),
      overflow: document.documentElement.scrollWidth - window.innerWidth,
    };
  });
  expect(previewInfo.qa).toBe("1");
  expect(previewInfo.analytics).toBe(false);
  expect(previewInfo.sheets).toBe(false);
  expect(previewInfo.standState).toBe("preview");
  // 정원 오른쪽 위 여백(설계: 가로 80~95% · 위 20~34% 부근)에 고정 — 나무·HUD·안부 편지와 겹치지 않는 자리
  expect(previewInfo.rel.left).toBeGreaterThan(68);
  expect(previewInfo.rel.right).toBeLessThanOrEqual(99);
  expect(previewInfo.rel.top).toBeGreaterThanOrEqual(15);
  expect(previewInfo.rel.top).toBeLessThanOrEqual(26);
  expect(previewInfo.rel.bottom).toBeLessThanOrEqual(45);
  expect(previewInfo.slotImgs).toEqual([
    "assets/decorations/shop-pinecone-candle-wc.webp",
    "assets/decorations/trade-firefly-lantern.webp",
    "assets/decorations/acorn-mug-wc.webp",
  ]);
  expect(previewInfo.overflow).toBeLessThanOrEqual(0);

  // 편집 시트: 예시 전시 3칸 · 메모 40자 · 공개 토글 · 보유 장식 그리드 · 방문 카드 체험
  await expect(page.locator(".mannequin-sheet-notice.is-preview")).toContainText("미리보기 화면이에요");
  await expect(page.locator(".mannequin-pick")).toHaveCount(11);
  await expect(page.locator(".mannequin-pick.is-selected")).toHaveCount(3);
  await expect(page.locator("#mannequinMemoInput")).toHaveValue("겨울 저녁, 촛불과 반딧불을 모아 두었어요.");
  await expect(page.locator("#mannequinMemoInput")).toHaveAttribute("maxlength", "40");
  await expect(page.locator("#mannequinMemoCount")).toHaveText("24/40");
  await expect(page.locator("#mannequinPublicToggle")).toBeChecked();
  const stageLoaded = await page.evaluate(() => Array.from(document.querySelectorAll(".mannequin-stage-slot img")).every((img) => img.complete && img.naturalWidth > 0));
  expect(stageLoaded).toBe(true);
  await expect(page.locator(".mannequin-share-preview .mannequin-corner-card")).toHaveCount(1);
  await expect(page.locator(".mannequin-share-preview .mannequin-corner-owner")).toContainText("숲지기");
  await expect(page.locator(".mannequin-share-preview .mannequin-corner-memo")).toContainText("겨울 저녁");
  const shareCheer = page.locator(".mannequin-share-preview [data-mannequin-cheer]");
  await expect(shareCheer).toHaveText("💛 응원 남기기");
  await expect(shareCheer).toBeEnabled();
  await shareCheer.click();
  await expect(page.locator("#toast")).toHaveText("미리보기라 실제 응원은 저장되지 않아요.");
  await expect(page.locator(".mannequin-share-preview [data-mannequin-cheer-count]")).toHaveText("12");

  // 3칸이 가득 찬 상태에서 새 장식 → 안내만, 다시 눌러 빼면 새 장식을 올릴 수 있음
  await page.locator('[data-mannequin-pick="mini_bench"]').click();
  await expect(page.locator("#toast")).toContainText("전시는 3칸까지 올릴 수 있어요");
  await expect(page.locator(".mannequin-pick.is-selected")).toHaveCount(3);
  await page.locator('[data-mannequin-pick="acorn_mug"]').click();
  await expect(page.locator(".mannequin-pick.is-selected")).toHaveCount(2);
  await page.locator('[data-mannequin-pick="mini_bench"]').click();
  await expect(page.locator(".mannequin-pick.is-selected")).toHaveCount(3);
  await expect(page.locator('[data-mannequin-pick="mini_bench"]')).toHaveAttribute("aria-pressed", "true");

  // 메모 입력(40자 상한 · 실시간 카운터 · 미리보기 갱신) + 공개 토글 끄기
  await page.locator("#mannequinMemoInput").fill("오늘 아끼는 세 가지");
  await expect(page.locator("#mannequinMemoCount")).toHaveText("11/40");
  await expect(page.locator(".mannequin-stage-memo")).toHaveText("“오늘 아끼는 세 가지”");
  await expect(page.locator(".mannequin-share-preview .mannequin-corner-memo")).toHaveText("“오늘 아끼는 세 가지”");
  await page.locator("#mannequinPublicToggle").uncheck();
  await expect(page.locator(".mannequin-public-copy b")).toHaveText("🔒 나만 보기");

  // 미리보기 저장: 메모리에서만 바뀌고 "미리보기라 실제로는 저장되지 않아요." 안내 · DB 쓰기 0
  await page.locator("#mannequinSave").click();
  await expect(page.locator("#toast")).toHaveText("미리보기라 실제로는 저장되지 않아요.");
  await expect(page.locator("#gardenDisplayStand .garden-display-memo")).toHaveText("오늘 아끼는 세 가지");
  await expect(page.locator("#gardenDisplayStand .garden-display-slot.has-item")).toHaveCount(3);

  // 닫고 전시대를 다시 탭하면 편집 시트가 열림
  await page.locator("#gardenMannequinClose").click();
  await expect(page.locator("#gardenMannequinDialog")).toBeHidden();
  await page.locator("#gardenDisplayStand").click();
  await expect(page.locator("#gardenMannequinDialog")).toBeVisible();
  await expect(page.locator("#mannequinMemoInput")).toHaveValue("오늘 아끼는 세 가지");
  await page.keyboard.press("Escape");
  await expect(page.locator("#gardenMannequinDialog")).toBeHidden();

  // 4) 모두의 숲 방문 카드(#worldVisitCard) 「🪆 전시 코너」 렌더러(실제로 카드에 들어가는 코드)
  await page.waitForFunction(() => Boolean(window.__todayForestMannequinCorner), null, { timeout: 15000 });
  const card = await page.evaluate(() => ({
    ready: window.__todayForestMannequinCorner.html({
      ownerName: "예힁",
      display: { item_keys: ["shop_pinecone_candle", "crafted_firefly_lantern", "acorn_mug"], memo: "겨울 저녁, 촛불과 반딧불을 모아 두었어요.", cheer_count: 12 },
    }),
    pending: window.__todayForestMannequinCorner.html({ pending: true, ownerName: "예힁" }),
    wrapExists: Boolean(document.querySelector("#worldVisitCard #worldMannequinCorner")),
    wrapAfterDecos: (() => {
      const decos = document.querySelector("#worldVisitCard .world-card-decos-wrap");
      const wrap = document.querySelector("#worldVisitCard #worldMannequinWrap");
      return Boolean(decos && wrap && (decos.compareDocumentPosition(wrap) & Node.DOCUMENT_POSITION_FOLLOWING));
    })(),
  }));
  expect(card.wrapExists).toBe(true);
  expect(card.wrapAfterDecos).toBe(true);
  expect(card.ready).toContain("예힁의 전시 코너");
  expect(card.ready).toContain("솔방울 촛불");
  expect(card.ready).toContain("💛 응원 남기기");
  expect(card.ready).toContain("data-mannequin-cheer-count>12<");
  expect(card.pending).toContain("전시 코너 준비 중이에요");
  expect(card.pending).not.toContain("data-mannequin-cheer");

  verify();

  // 5) 로그아웃 /app.html·?guestPreview=1 은 전시대를 숨기고 기존 화면을 그대로 유지
  await page.goto("/app.html", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(1200);
  expect(await page.locator("#gardenDisplayStand").isHidden()).toBe(true);
  expect(await page.evaluate(() => document.querySelector("#publicHome")?.offsetParent !== null || document.querySelector("#authScreen")?.offsetParent !== null)).toBe(true);
  await page.goto("/app.html?guestPreview=1", { waitUntil: "domcontentloaded" });
  await expect(page.locator("#gardenApp")).toBeVisible({ timeout: 12000 });
  expect(await page.locator("#gardenDisplayStand").isHidden()).toBe(true);
  verify();
});

test("🌳 ?parkPreview=1 미니파크 미리보기 — 별도 페이지로 열리고 라이브 화면·DB에 손대지 않는다", async ({ page }) => {
  const verify = observePage(page);

  // 1) park-preview.html: 200 · noindex · GA4/Supabase 없음 · 4탭(걷기/가구/옷장/마네킹) · 로컬 저장 키
  const res = await page.request.get("/park-preview.html");
  expect(res.ok()).toBeTruthy();
  const html = await res.text();
  expect(html).toContain('name="robots" content="noindex, nofollow, noarchive"');
  expect(html).toContain("park-preview.css?v=park-preview-v5-2027-01-01-1");
  expect(html).toContain("park-preview.js?v=park-preview-v9-2027-01-01-1");
  expect(html).toContain("assets/world3d/v1/three.min.js");
  for (const tab of ["walk", "furniture", "wardrobe", "mannequin"]) expect(html).toContain('data-park-tab="' + tab + '"');
  expect(html).not.toContain("googletagmanager");
  expect(html).not.toContain("supabase");

  const js = await (await page.request.get("/park-preview.js?v=park-preview-v9-2027-01-01-1")).text();
  for (const token of [
    "todayforest_park_preview_v1",
    "assets/park-preview/park-avatar-girl-v7.webp",
    "assets/park-preview/park-avatar-boy-v7.webp",
    "assets/park-preview/park-pet-puppy-v2.webp",
    "assets/world3d/v2/",
    "shop-glass-greenhouse-wc.webp",
    "shop-moss-arch-gate-wc.webp",
    "park-preview-v3-2027-01-01-1",
    "assets/park-preview/park-avatar-girl-v7-back.webp",
    "assets/park-preview/park-avatar-girl-v7-side.webp",
    "assets/park-preview/park-avatar-girl-v7-side-walk-a.webp",
    "assets/park-preview/park-avatar-girl-v7-side-walk-b.webp",
    "assets/park-preview/park-avatar-boy-v7-back.webp",
    "assets/park-preview/park-avatar-boy-v7-side.webp",
    "assets/park-preview/park-avatar-boy-v7-side-walk-a.webp",
    "assets/park-preview/park-avatar-boy-v7-side-walk-b.webp",
  ]) expect(js).toContain(token);
  expect(js).not.toContain("supabase");

  // 2) ?parkPreview=1 이 붙으면 app.html 이 미니파크 페이지로 바로 넘깁니다(라이브 경로는 그대로).
  await page.goto("/app.html?parkPreview=1", { waitUntil: "domcontentloaded" });
  await expect(page).toHaveURL(/\/park-preview\.html\?parkPreview=1$/);
  await expect(page.locator("#parkCanvas")).toBeAttached();
  await expect(page.locator("#parkApp")).toBeVisible();
  await expect(page.locator('[data-park-tab="wardrobe"]')).toBeVisible();
  expect(await page.evaluate(() => typeof (window.TodayForestParkPreview && window.TodayForestParkPreview.getState))).toBe("function");

  // 3) 파라미터가 없으면 리다이렉트 없이 기존 앱 화면 그대로입니다.
  await page.goto("/app.html", { waitUntil: "domcontentloaded" });
  await expect(page).not.toHaveURL(/park-preview/);

  verify();
});
