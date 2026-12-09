import * as esbuild from "esbuild";
import * as fs from "fs";
import * as path from "path";

fs.mkdirSync("dist", { recursive: true });

await esbuild.build({
  entryPoints: ["src/server.ts"],
  bundle: true,
  platform: "node",
  target: "node18",
  format: "cjs",
  outfile: "dist/server.cjs",
});

// Copy sql.js WASM runtime alongside the bundle
const wasmSrc = path.join("node_modules", "sql.js", "dist", "sql-wasm.wasm");
const wasmDest = path.join("dist", "sql-wasm.wasm");
fs.copyFileSync(wasmSrc, wasmDest);

console.log("Built backend/dist/server.cjs + sql-wasm.wasm");
