import { mkdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { deflateSync } from "node:zlib";

const ROOT = join(import.meta.dir, "..");
const PLAYWRIGHT = join(ROOT, "node_modules/playwright-core");
const OUT = join(ROOT, "out/data");
const SLICE = 1000;

/** From one pinned npm package, so every checkout has the same bytes. */
const FILES = [
  "types/protocol.d.ts",
  "lib/coreBundle.js",
  "lib/webp_codec.wasm",
  "browsers.json",
];

let files = await Promise.all(
  FILES.map((file) => Bun.file(join(PLAYWRIGHT, file)).bytes()),
);
let small = files.slice(0, 3).flatMap((file) =>
  Array.from({ length: 250 }, (_, n) => {
    let step = Math.floor((file.length - SLICE) / 250);
    return file.subarray(n * step, n * step + SLICE);
  }),
);

await rm(OUT, { recursive: true, force: true });
await mkdir(OUT, { recursive: true });
await save("large", files);
await save("small", small);

/**
 * One file for each group: a count, then each input as its length, its packed
 * length, its bytes and its packed bytes. All numbers are 32-bit little
 * endian.
 */
async function save(name: string, inputs: Uint8Array[]) {
  let parts = [number(inputs.length)];
  for (let data of inputs) {
    let packed = deflateSync(data, { level: 6 });
    parts.push(number(data.length), number(packed.length), data, packed);
  }
  await Bun.write(join(OUT, `${name}.bin`), Buffer.concat(parts));
  let total = inputs.reduce((sum, data) => sum + data.length, 0);
  console.log(`${name}: ${inputs.length} inputs, ${total} bytes`);
}

function number(value: number): Uint8Array {
  let output = Buffer.alloc(4);
  output.writeUInt32LE(value);
  return output;
}
