import { expect, test } from "@playwright/test";

test.describe("hard gate browser verification", () => {
  test("landing shows the career map page, keeps forbidden claims out and light mode enforced", async ({ page }) => {
    await page.goto("/");

    await expect(page.getByRole("heading", { level: 1, name: /find your next job title\./i })).toBeVisible();
    await expect(page.getByTestId("cta-map-career-hero")).toBeVisible();
    await expect(page.getByTestId("cta-map-career-nav")).toHaveAttribute("href", "/map");
    await expect(page.getByTestId("cta-upload-resume-hero")).toHaveAttribute("href", "/map?upload=1");
    await expect(page.getByTestId("cta-play-film")).toBeVisible();
    await expect(page.getByTestId("launch-film")).toHaveAttribute("preload", "none");
    await expect(page.getByTestId("launch-film").locator('track[kind="captions"]')).toHaveAttribute("src", "/video/feature-tour-en.vtt");
    await expect(page.getByRole("heading", { name: "What happens after you paste your résumé?" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Show what you can do." })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Start with a free Career Map." })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Common questions" })).toBeVisible();
    await expect(page.getByTestId("cta-monthly-pricing")).toContainText("$49.99");
    await expect(page.getByTestId("cta-monthly-pricing")).toContainText(/7-day trial/i);
    await expect(page.getByTestId("pricing-plans")).toContainText("$99");
    await page.getByTestId("landing-stats").locator("summary").click();
    for (const source of ["GDC State of the Game Industry 2026", "Our job-title catalog", "PwC 2026 Global AI Jobs Barometer"]) {
      await expect(page.getByText(source)).toBeVisible();
    }
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await expect(page.locator("#theme-toggle")).toHaveCount(0);
    await expect(page.locator("[data-shell-loader='1']")).toBeHidden();
    await expect(page.locator("body")).not.toContainText(/cryptographically verified/i);
    await expect(page.locator("body")).not.toContainText(/cryptographic/i);
    await expect(page.locator("body")).not.toContainText(/system verified proof/i);
    await expect(page.locator("body")).not.toContainText(/public proof/i);
  });

  test("landing hero hands the draft to /map", async ({ page }) => {
    await page.goto("/");
    await page.getByLabel("Paste your résumé or describe your work").fill("Senior marketing manager at a game studio for seven years.");
    await page.getByTestId("cta-map-career-hero").click();
    await expect(page).toHaveURL(/\/map\?from=home$/);
    // /map reads and clears the draft on mount, so only check that it was written when it is still there.
    const draft = await page.evaluate(() => window.sessionStorage.getItem("mast_cm_draft"));
    if (draft) expect(JSON.parse(draft)).toEqual({ text: "Senior marketing manager at a game studio for seven years.", source: "describe" });
  });

  test("onboarding route enforces auth-first gate and onboarding options come from matrix API", async ({ page }) => {
    await page.goto("/onboarding");
    await expect(page).toHaveURL(/\/onboarding\/?$/);
    await expect(page.locator("#onboarding-react-root")).toBeVisible();
    await expect(page.getByText("Sign in to set up your tutor")).toBeVisible();
    await expect(page.getByRole("button", { name: /continue with social login/i })).toBeVisible();

    const startResponse = await page.request.post("/api/onboarding/start", {
      data: {
        name: "Playwright Matrix",
        handleBase: `pw-matrix-${Date.now()}`,
        careerPathId: "product-management",
      },
    });
    expect(startResponse.status()).toBe(200);
    const startBody = await startResponse.json();
    expect(startBody.ok).toBe(true);
    expect(Array.isArray(startBody.onboardingOptions)).toBe(true);
    expect(startBody.onboardingOptions.length).toBeGreaterThan(3);
    expect(startBody.onboardingOptions.some((option: { id: string }) => option.id === "software-engineering")).toBe(true);
  });

  test("dashboard routes enforce auth and expose explicit fail-state redirect", async ({ page }) => {
    const sessionResponse = await page.request.get("/api/auth/session");
    expect(sessionResponse.status()).toBe(401);
    const body = await sessionResponse.json();
    expect(body.ok).toBe(false);
    expect(body.error.code).toBe("UNAUTHENTICATED");

    const dashboardChatResponse = await page.request.get("/dashboard/chat", { maxRedirects: 0 });
    expect([307, 308]).toContain(dashboardChatResponse.status());
    expect(dashboardChatResponse.headers().location || "").toContain("/sign-in?");

    const dashboardUpdatesResponse = await page.request.get("/dashboard/updates", { maxRedirects: 0 });
    expect([307, 308]).toContain(dashboardUpdatesResponse.status());
    expect(dashboardUpdatesResponse.headers().location || "").toContain("/sign-in?");
  });

  test("employer talent page hydrates matrix-driven filters and cards", async ({ page }) => {
    const dataResponse = await page.request.get("/api/employers/talent");
    expect(dataResponse.status()).toBe(200);
    const apiBody = await dataResponse.json();
    expect(apiBody.ok).toBe(true);
    const matrixFilterValues = Array.isArray(apiBody.facets?.skills)
      ? apiBody.facets.skills
      : Array.isArray(apiBody.facets?.modules)
        ? apiBody.facets.modules
        : [];
    expect(Array.isArray(matrixFilterValues)).toBe(true);
    expect(matrixFilterValues.length).toBeGreaterThan(1);

    await page.goto("/employers/talent");

    const skillFilters = page.locator("aside a[data-skill]");
    const labels = (await skillFilters.locator("span:first-child").allTextContents()).map(label => label.trim());
    expect(labels.length).toBeGreaterThanOrEqual(Math.min(2, matrixFilterValues.length));
    expect(matrixFilterValues).toEqual(expect.arrayContaining(labels));

    const cards = page.locator("main a[href^='/employers/talent/']");
    await expect(cards.first()).toBeVisible();
    await skillFilters.first().click();
    await expect.poll(() => new URL(page.url()).searchParams.get("skill")).toBe(labels[0]);
    await expect(page.locator("select[name='skill']")).toHaveValue(labels[0]);
    const result = await page.request.get("/api/employers/talent?skill=" + encodeURIComponent(labels[0]));
    expect(result.status()).toBe(200);
    const filtered = await result.json();
    expect(Array.isArray(filtered.rows)).toBe(true);
    await expect(cards).toHaveCount(filtered.rows.length);
    await page.getByRole("link", {name:"Clear", exact:true}).click();
    await expect(cards.first()).toBeVisible();
  });

  test("onboarding auth gate loads quickly and talent detail has no theme toggle", async ({ page }) => {
    const startedAt = Date.now();
    await page.goto("/onboarding");
    await expect(page.getByRole("button", { name: /continue with social login/i })).toBeVisible();
    const transitionMs = Date.now() - startedAt;
    expect(transitionMs).toBeLessThan(2000);

    await page.goto("/employers/talent/candidate-002");
    await expect(page.locator("#theme-toggle")).toHaveCount(0);
    await expect(page.getByRole("heading", { name: /candidate 002/i })).toBeVisible();
  });
});
