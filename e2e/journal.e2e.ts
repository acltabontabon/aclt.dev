import { expect, open, test } from "./fixtures";

for (const width of [375, 1280]) {
  test(`/dsm builds and edits an update at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 820 });
    await open(page, "/dsm/");
    const journal = page.locator("[data-journal]");
    const input = journal.getByLabel("New journal entry");
    await journal.getByRole("button", { name: "Next", exact: true }).click();
    await input.fill("Review the migration plan");
    await journal.getByRole("button", { name: "Log entry" }).click();
    const preview = journal.getByLabel("Stand-up preview");
    await expect(preview).toContainText("Review the migration plan");
    await preview.getByRole("button", { name: /Review & edit/ }).click();
    const wording = journal.getByLabel("Wording for the update");
    await wording.fill("");
    await wording.pressSequentially("Review the rollback plan");
    await expect(wording).toHaveValue("Review the rollback plan");
    await journal.getByRole("tab", { name: "Today" }).click();
    await expect(preview).toContainText("Review the rollback plan");
    await expect(journal.getByRole("list", { name: "Today’s entries" })).toContainText("Review the migration plan");
    await expect.poll(() => journal.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  });
}
