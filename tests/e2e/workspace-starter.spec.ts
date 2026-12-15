import { test, expect } from "@playwright/test";
const example = {
  titleId: "store-manager",
  title: "The next shift handoff",
  question: "Should we log shortages before or after counting returns?",
  proposal: "I would check returns first to avoid a mistaken order.",
  check: "Compare the count with the original delivery note.",
};
for (const width of [390, 1440]) {
  test(`first project stays consistent from map to edited draft at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.route("**/api/workspace", (route) =>
      route.fulfill({
        json: {
          roles: [
            {
              id: example.titleId,
              title: "Store Manager",
              quote: "I checked deliveries and counted returns every night.",
              gap: "Show how to resolve an inventory difference.",
              why: "Your shift work provides a foundation for overseeing inventory. ".repeat(4),
              same: true,
              example,
              field: "Retail",
              scope: "guided",
            },
          ],
          user: null,
          used: 0,
          revision: 0,
          mapPath: null,
        },
      }),
    );
    await page.goto("/workspace?step=results");
    const start = page.getByRole("button", { name: "Open my free workspace" });
    await expect(start).toBeVisible({ timeout: 20000 });
    await expect(start).toBeInViewport({ ratio: 1, timeout: 2000 });
    await expect(page.getByText(example.question, { exact: true })).toBeVisible();
    await start.click();
    await page.getByRole("button", { name: "Start project", exact: true }).click();
    await expect(page.getByText("Check one detail", { exact: true }).first()).toBeVisible();
    await expect(page.getByText(example.proposal, { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Open my draft" }).click();
    const draft = page.locator("#draft");
    await expect(draft).toHaveValue(/check returns first/);
    const add = page.getByRole("button", { name: "Add to portfolio" });
    await expect(add).toBeDisabled();
    const value = (await draft.inputValue()) + "\n\nI would confirm this with the shift lead.";
    await page.evaluate(() => document.fonts.ready);
    // Read both offsets in one frame while a mobile browser scrolls the focused field into view.
    const draftTop = () => draft.evaluate(el => el.getBoundingClientRect().top + window.scrollY);
    const initialTop = await draftTop();
    await draft.fill(value);
    await expect(page.locator(".starterHint")).toBeVisible();
    await expect
      .poll(draftTop)
      .toBeCloseTo(initialTop, 0);
    await expect(add).toBeEnabled();
    await page.reload();
    await expect(draft).toHaveValue(value);
    await expect(page.locator("body")).not.toContainText(/\$99|Compare plans|checkout/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}
