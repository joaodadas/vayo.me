import { build } from "esbuild";
import { rmSync } from "node:fs";
rmSync("dist", { recursive: true, force: true });
await build({
  entryPoints: ["src/backend.ts"],
  platform: "node",
  target: "node24",
  format: "cjs",
  bundle: true,
  outfile: "dist/backend.cjs",
  external: ["pg-native"],
});
