import * as fflate from "fflate";
import * as pako from "pako";

import { Deflate } from "../dist/deflate.js";
import { Inflate } from "../dist/inflate.js";

export type Data = Uint8Array<ArrayBuffer>;
export type Row = { task: string; library: string; ms: number; bytes: number };
export type Input = {
  files: Data[];
  inflate: WebAssembly.Module;
  deflate: WebAssembly.Module;
  clock?: () => Promise<number>;
};

type Codec = {
  pack(data: Data): Uint8Array | Promise<Uint8Array>;
  unpack(data: Data): Uint8Array | Promise<Uint8Array>;
};

/**
 * Runs every library over the same files, and checks each result before timing
 * it.
 */
export async function run({
  files,
  inflate,
  deflate,
  clock,
}: Input): Promise<Row[]> {
  let now = clock ?? (async () => performance.now());
  let i = new Inflate(inflate);
  let d = new Deflate(deflate);
  let codecs: Record<string, Codec> = {
    bzlib: { pack: (data) => d.zlib(data), unpack: (data) => i.zlib(data) },
    fflate: {
      pack: (data) => fflate.zlibSync(data),
      unpack: (data) => fflate.unzlibSync(data),
    },
    pako: {
      pack: (data) => pako.deflate(data),
      unpack: (data) => pako.inflate(data),
    },
    streams: {
      pack: (data) => pipe(data, new CompressionStream("deflate")),
      unpack: (data) => pipe(data, new DecompressionStream("deflate")),
    },
  };
  let small = files.flatMap((file) =>
    Array.from({ length: 200 }, (_, n) =>
      file.slice(n * 1000, n * 1000 + 1000),
    ),
  );
  let rows: Row[] = [];
  for (let [group, inputs] of [
    ["large", files],
    ["small", small],
  ] as const) {
    let packed = inputs.map((data) => new Uint8Array(pako.deflate(data)));
    for (let [library, { pack, unpack }] of Object.entries(codecs)) {
      let bytes = 0;
      for (let [n, data] of inputs.entries()) {
        let output = await pack(data);
        bytes += output.length;
        if (
          !same(pako.inflate(output), data) ||
          !same(await unpack(packed[n]), data)
        )
          throw new Error(`${library} is wrong`);
      }
      let inflated = await time(now, async () => {
        for (let data of packed) await unpack(data);
      });
      let deflated = await time(now, async () => {
        for (let data of inputs) await pack(data);
      });
      rows.push(
        { task: `inflate ${group}`, library, ms: inflated, bytes: 0 },
        { task: `deflate ${group}`, library, ms: deflated, bytes },
      );
    }
  }
  return rows;
}

async function pipe(
  data: Data,
  stream: CompressionStream | DecompressionStream,
) {
  return new Uint8Array(
    await new Response(
      new Blob([data]).stream().pipeThrough(stream),
    ).arrayBuffer(),
  );
}

async function time(now: () => Promise<number>, call: () => Promise<void>) {
  await call();
  let samples: number[] = [];
  for (let n = 0; n < 9; n++) {
    let start = await now();
    await call();
    samples.push((await now()) - start);
  }
  return samples.sort((a, b) => a - b)[4];
}

function same(a: Uint8Array, b: Uint8Array) {
  return a.length === b.length && a.every((byte, n) => byte === b[n]);
}
