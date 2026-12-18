import { expect, test } from "@playwright/test";
import axe from "axe-core";
import { ready } from "./helpers";

test("StrictMode editing survives unmount and remount", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await ready(page, "graph=basic-json");
  const version = await page.evaluate(() => window.__flowTest.version);
  expect(version.split(".")[0]).toBe(process.env.REACT_MAJOR ?? "18");
  const node = page.locator('[data-node-id="root.alpha"].flow-sdk-node');
  await page.evaluate(() => window.__flowTest.replaceDocument({
    $hideRoot: true, alpha: { $view: "object", $label: "Before" },
  }));
  await node.getByTitle("Before", { exact: true }).click();
  const input = node.getByRole("textbox", { name: "Node label" });
  await input.fill("After");
  await input.press("Enter");
  await expect(node.getByTitle("After", { exact: true })).toBeVisible();
  await page.evaluate(() => window.__flowTest.mount(false));
  await expect(node).toHaveCount(0);
  await page.evaluate(() => window.__flowTest.mount(true));
  await expect(node.getByTitle("After", { exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

for (const readOnly of [false, true]) {
  test(`axe scan readOnly=${readOnly}`, async ({ page }, info) => {
    await ready(page);
    await page.evaluate(readOnly => window.__flowTest.configure({ readOnly }), readOnly);
    await page.addScriptTag({ content: axe.source });
    const violations = await page.evaluate(async () => {
      const result = await window.axe.run(document, {
        runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] },
      });
      return result.violations;
    });
    await info.attach("axe.json", { body: JSON.stringify(violations, null, 2), contentType: "application/json" });
    console.log(violations.map(v => [v.id, v.impact, v.nodes.length]));
    expect(violations.filter(v => v.impact === "critical").map(v => v.id)).toEqual([]);
  });
}

test("a keyboard user can inspect a required field and return to the node", async ({ page }, info) => {
  await ready(page, "graph=basic-json");
  await page.evaluate(() => {
    const api = window.__flowTest;
    api.configure({
      formSchema: { Task: {
        kind: "object",
        properties: { name: { type: { kind: "string" }, optional: false } },
      } },
    });
    api.replaceForms({
      state: { task: { name: "" } },
      bindings: { "root.task": { address: "root.task", type: "Task" } },
      onChange: () => {},
    });
    api.replaceDocument({ $hideRoot: true, task: { $label: "Task", $view: "object" } });
  });
  const node = page.locator('.flow-sdk-node[data-node-id="root.task"]').getByRole("group").first();
  await expect(node).toBeVisible();
  await expect(node).toHaveAccessibleName("Task");
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press("Tab");
    if (await node.evaluate(el => el === document.activeElement)) break;
  }
  await expect(node).toBeFocused();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Configure Task" });
  await expect(dialog.getByRole("alert")).toHaveText("Required");
  await expect(dialog.getByRole("textbox", { name: "Name", exact: true })).toHaveAttribute("aria-invalid", "true");
  await page.addScriptTag({ content: axe.source });
  const results = await page.evaluate(async () => (await window.axe.run(document.querySelector("dialog[open]")!, {
    runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] },
  })).violations);
  await info.attach("form-axe.json", { body: JSON.stringify(results), contentType: "application/json" });
  console.log(results.map(v => [v.id, v.impact, v.nodes[0].failureSummary]));
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(node).toBeFocused();
  expect(results.filter(v => v.impact === "critical").map(v => v.id)).toEqual([]);
});
