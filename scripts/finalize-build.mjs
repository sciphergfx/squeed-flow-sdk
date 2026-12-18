import { copyFile } from "node:fs/promises";
import { build } from "esbuild";

const standalone = ["documentCore", "engine/layeredLayout"];
await build({
  entryPoints: standalone.map(name => `src/${name}.ts`),
  outbase: "src",
  outdir: "dist",
  outExtension: { ".js": ".cjs" },
  format: "cjs",
  target: "es2020",
});
for (const name of ["index", ...standalone])
  await copyFile(`dist/${name}.d.ts`, `dist/${name}.d.cts`);
