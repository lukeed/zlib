import { copyFile, mkdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { $ } from "bun";

const ROOT = join(import.meta.dir, "..");
const OUT = join(ROOT, "dist");

process.env.BLOOD_WASM_LD ??= await rust();

await rm(OUT, { recursive: true, force: true });
await mkdir(OUT);

for (let name of ["inflate", "deflate"]) {
  let file = join(OUT, `${name}.wasm`);
  await $`blood build ${name} --opt 3 --emit cdylib --target wasm32-unknown-unknown -o ${file}`.cwd(
    ROOT,
  );
  await $`wasm-opt -O3 --mvp-features --enable-simd --enable-bulk-memory --enable-bulk-memory-opt --enable-sign-ext --enable-nontrapping-float-to-int --enable-mutable-globals --strip-debug --strip-producers ${file} -o ${file}`.cwd(
    ROOT,
  );
}

await $`bun --bun tsc -p tsconfig.json`.cwd(ROOT);
for (let file of ["license", "notices.md", "readme.md"])
  await copyFile(join(ROOT, file), join(OUT, file));
for (let name of ["inflate", "deflate"])
  for (let kind of ["source", "file", "node", "fetch"])
    await copyFile(
      join(ROOT, `src/load/${name}.${kind}.js`),
      join(OUT, `${name}.${kind}.js`),
    );
await copyFile(join(ROOT, "src/wasm.d.ts"), join(OUT, "wasm.d.ts"));
await writeFile(
  join(OUT, "package.json"),
  await Bun.file(join(ROOT, "package.dist.json")).text(),
);

/** Blood needs `wasm-ld` from LLVM 22 or later, and Rust ships one. */
async function rust() {
  let sysroot = (await $`rustc --print sysroot`.text()).trim();
  let glob = new Bun.Glob("lib/rustlib/*/bin/gcc-ld/wasm-ld");
  for await (let file of glob.scan(sysroot)) return join(sysroot, file);
  throw new Error("Install Rust, or set BLOOD_WASM_LD");
}
