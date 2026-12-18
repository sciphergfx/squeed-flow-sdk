import { expect, test } from "@playwright/test";
import { ready } from "./helpers";

test("holding the canvas interrupts focus and tracks a full circular drag", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await ready(page, "graph=basic-json");
  const canvas = page.locator(".flow-sdk-canvas").first();
  const box = (await canvas.boundingBox())!;
  const x = Math.round(box.x + 120);
  const y = Math.round(box.y + 230);
  await page.mouse.move(x, y);
  await page.evaluate(() => {
    const engine = window.__flowTest.engine!;
    engine.fit(80, false);
    engine.focusNode("root.alpha", 40, true);
  });
  await page.mouse.down();
  const camera = () => page.evaluate(() => {
    const engine = window.__flowTest.engine!;
    return { ...engine.pan(), zoom: engine.zoom() };
  });
  const down = await camera();
  await page.waitForTimeout(280);
  const held = await camera();
  let maxError = 0;
  for (let step = 1; step <= 72; step++) {
    const angle = step * Math.PI / 36;
    const dx = Math.round(150 * (1 - Math.cos(angle)));
    const dy = Math.round(150 * Math.sin(angle));
    await page.mouse.move(x + dx, y + dy);
    const current = await camera();
    maxError = Math.max(maxError, Math.hypot(current.x - held.x - dx, current.y - held.y - dy));
  }
  await page.mouse.up();
  expect(maxError).toBeLessThan(1);
  expect(held).toEqual(down);
  expect(await camera()).toEqual(held);
});

test("wheel zoom is proportional and reversible at workflow fit scale", async ({ page }) => {
  await ready(page, "graph=basic-json");
  await page.evaluate(() => window.__flowTest.engine!.zoom(0.109));
  const zoom = () => page.evaluate(() => window.__flowTest.engine!.zoom());
  const canvas = page.locator(".flow-sdk-canvas").first();
  await canvas.dispatchEvent("wheel", { deltaY: 100, ctrlKey: true, clientX: 120, clientY: 230 });
  await expect.poll(zoom).toBeLessThan(0.109);
  expect(await zoom()).toBeGreaterThan(0.09);
  await canvas.dispatchEvent("wheel", { deltaY: -100, ctrlKey: true, clientX: 120, clientY: 230 });
  await expect.poll(zoom).toBeCloseTo(0.109, 5);
});

test("edges and labels follow nodes during a low zoom pan", async ({ page }) => {
  await ready(page, "graph=basic-json");
  const layers = () => page.evaluate(() =>
    Array.from(document.querySelectorAll<SVGGElement>(".flow-sdk-svg > g")).map(group => {
      const matrix = group.getScreenCTM()!;
      return [matrix.e, matrix.f];
    })
  );
  await page.evaluate(() => window.__flowTest.engine!.zoom(0.109));
  const before = await layers();
  expect(before).toHaveLength(2);
  await page.mouse.move(120, 230);
  await page.mouse.down();
  await page.mouse.move(250, 300);
  const after = await layers();
  await page.mouse.up();
  after.forEach(([x, y], i) => {
    expect(x - before[i][0]).toBeCloseTo(130);
    expect(y - before[i][1]).toBeCloseTo(70);
  });
});
