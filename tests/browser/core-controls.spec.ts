import { expect, test } from "@playwright/test";

test("native rename and undo load only the standalone core", async ({ page }) => {
  const requests: string[] = [];
  await page.route("**/*", route => {
    const path = new URL(route.request().url()).pathname;
    requests.push(path);
    if (path === "/examples/core-controls/index.html" || path === "/dist/documentCore.js")
      return route.fulfill({ path: "." + path });
    return route.abort();
  });
  await page.goto("/examples/core-controls/index.html");
  const title = page.locator("output");
  await expect(title).toHaveText("Review draft");
  await page.getByRole("button", { name: "Rename" }).click();
  const input = page.getByLabel("Step name");
  await expect(input).toHaveValue("Review draft");
  await input.fill("Publish");
  await input.press("Enter");
  await expect(title).toHaveText("Publish");
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(title).toHaveText("Review draft");
  expect(requests).toEqual(["/examples/core-controls/index.html", "/dist/documentCore.js"]);
});
