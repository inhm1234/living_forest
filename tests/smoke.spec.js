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
