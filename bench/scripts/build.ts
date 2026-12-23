import { join } from "node:path";
import { $ } from "bun";

const ROOT = join(import.meta.dir, "..");

$.cwd(ROOT);
await $`mkdir -p out/bin`;

let result = await Bun.build({
  entrypoints: ["server", "browser", "worker"].map((name) =>
    join(ROOT, `js/${name}.ts`),
  ),
  outdir: join(ROOT, "out/js"),
  external: ["*.wasm", "node:*"],
});
if (!result.success) throw new AggregateError(result.logs);
await $`cp node_modules/libdeflate-wasm/dist/libdeflate.wasm out/js`;

await $`go build -o ../out/bin/go .`.cwd(join(ROOT, "go"));
await $`cargo build --release --locked --target-dir ../out/rust`.cwd(
  join(ROOT, "rust"),
);
await $`cp out/rust/release/bench out/bin/rust`;
await $`zig build-exe zig/main.zig -O ReleaseFast -femit-bin=out/bin/zig`;
await $`blood build --opt 3 -o ../out/bin/blood`.cwd(join(ROOT, "blood"));
