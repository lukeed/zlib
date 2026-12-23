import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as zlib from "node:zlib";

import { run } from "./suite";

let root = join(dirname(fileURLToPath(import.meta.url)), "../..");
let read = async (path: string) =>
  new Uint8Array(await readFile(join(root, path)));
let compile = async (name: string) =>
  WebAssembly.compile(await read(`../dist/${name}.wasm`));

let rows = await run({
  groups: {
    large: await read("out/data/large.bin"),
    small: await read("out/data/small.bin"),
  },
  inflate: await compile("inflate"),
  deflate: await compile("deflate"),
  libdeflate: await WebAssembly.compile(await read("out/js/libdeflate.wasm")),
  extra: {
    "node:zlib": {
      pack: (data, level, format) =>
        format === "raw"
          ? zlib.deflateRawSync(data, { level })
          : zlib.deflateSync(data, { level }),
      unpack: (data, format) =>
        format === "raw" ? zlib.inflateRawSync(data) : zlib.inflateSync(data),
    },
  },
});
console.log(JSON.stringify(rows));
