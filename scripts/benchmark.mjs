import { chromium } from "@playwright/test";
import { build, preview } from "vite";
import { cpus, platform, arch, tmpdir } from "node:os";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { execFileSync } from "node:child_process";

const layout = process.env.LAYOUT ?? "dagre";
if (!["dagre", "layered"].includes(layout)) throw new Error("Unknown layout");
const count = Number(process.env.SAMPLES ?? 30);
const sizes = (process.env.SIZES ?? "100,500,1000").split(",").map(Number);
if (![count, ...sizes].every(n => Number.isSafeInteger(n) && n > 0))
  throw new Error("Use positive integer SAMPLES and SIZES");

const outDir = await mkdtemp(join(tmpdir(), "sdk-perf-"));
const options = {
  configFile: "tests/vite.config.ts",
  build: { outDir, emptyOutDir: true },
  preview: { host: "127.0.0.1", port: 4199 },
};
const viewport = { width: 1440, height: 900 };
let browser, server;
try {
  await build(options);
  server = await preview(options);
  browser = await chromium.launch();
  const report = {
    revision: execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(),
    dirty: !!execFileSync("git", ["status", "--porcelain"]).length,
    cpu: cpus()[0].model, platform: platform(), arch: arch(),
    chromium: browser.version(), viewport, layout, cases: [],
  };
  for (const size of sizes) for (const shape of ["chain", "tree", "dense"]) {
    const nodes = Array.from({ length: size }, (_, i) => ({
      data: { id: "n" + i, label: "Node " + i, type: "text" },
    }));
    const edges = [];
    for (let i = 1; i < size; i++) {
      const parent = shape === "chain" ? i - 1 : Math.floor((i - 1) / 2);
      for (let j = parent; j < Math.min(i, parent + (shape === "dense" ? 6 : 1)); j++)
        edges.push({ data: { id: j + "-" + i, source: "n" + j, target: "n" + i } });
    }
    const samples = [];
    const result = { shape, size, edges: edges.length, samples };
    report.cases.push(result);
    for (let i = 0; i <= count; i++) {
      const page = await browser.newPage({ viewport });
      try {
        await page.goto(server.resolvedUrls.local[0] + "?custom=1&layout=" + layout);
        await page.waitForFunction(() => window.__flowTest?.engine?.getNodeBox("alpha"));
        report.react = await page.evaluate(() => window.__flowTest.version);
        const sample = await page.evaluate(async graph => {
          const t = window.__flowTest;
          const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
          t.events.length = 0;
          const start = performance.now();
          t.replaceGraph(graph);
          while (!t.engine.getNodeBox(graph.nodes.at(-1).data.id) ||
                 !t.events.some(e => e.name === "layout-complete")) {
            if (performance.now() - start > 30000) throw new Error("Layout timeout");
            await frame();
          }
          const layoutMs = performance.now() - start;
          await frame();
          await frame();
          const readyMs = performance.now() - start;
          const pan = t.engine.pan(), zoom = t.engine.zoom();
          const frames = [];
          for (let n = 1; n <= 20; n++) {
            const before = performance.now();
            if (n <= 10) t.engine.pan({ x: pan.x + n, y: pan.y }, false);
            else t.engine.zoom(zoom * (1 + (n - 10) / 100));
            await frame();
            frames.push(performance.now() - before);
          }
          return { layoutMs, readyMs, panMs: frames.slice(0, 10), zoomMs: frames.slice(10) };
        }, { nodes, edges });
        if (i) samples.push(sample);
      } catch (error) {
        result.error = String(error);
        process.exitCode = 1;
        break;
      } finally {
        await page.close();
      }
    }
    result.summary = {};
    for (const key of Object.keys(samples[0] ?? {})) {
      const values = samples.flatMap(s => s[key]).sort((a, b) => a - b);
      const percentile = p => values[Math.ceil(p * values.length) - 1];
      result.summary[key] = { median: percentile(.5), p95: percentile(.95) };
    }
    console.log(shape, size, result.error ?? result.summary);
    await writeFile("benchmark-results.json", JSON.stringify(report, null, 2));
  }
} finally {
  await browser?.close();
  await server?.close();
  await rm(outDir, { recursive: true, force: true });
}
