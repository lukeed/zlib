import * as fflate from "fflate";
import * as pako from "pako";

import { Deflate } from "../../dist/deflate.js";
import { Inflate } from "../../dist/inflate.js";

import type { Level } from "../../dist/deflate.js";

export type Data = Uint8Array<ArrayBuffer>;

export type Row = {
  library: string;
  task: string;
  ms: number;
  bytes: number;
};

type Output = Uint8Array | Promise<Uint8Array>;

export type Codec = {
  pack: (data: Data, level: Level) => Output;
  unpack: (data: Data) => Output;
  /** Leave out if the library has one fixed level. */
  levels?: Level[];
};

export type Input = {
  groups: Record<string, Data>;
  inflate: WebAssembly.Module;
  deflate: WebAssembly.Module;
  extra?: Record<string, Codec>;
  now?: () => Promise<number>;
};

const TASKS: [group: string, level: Level][] = [
  ["large", 1],
  ["large", 6],
  ["large", 9],
  ["small", 6],
];

/** Checks and times every library over the same files. */
export async function run(input: Input): Promise<Row[]> {
  let { groups, extra, now = async () => performance.now() } = input;
  let i = new Inflate(input.inflate);
  let d = new Deflate(input.deflate);
  let codecs: Record<string, Codec> = {
    bzlib: {
      pack: (data, level) => d.zlib(data, level),
      unpack: (data) => i.zlib(data),
    },
    fflate: {
      pack: (data, level) => fflate.zlibSync(data, { level }),
      unpack: (data) => fflate.unzlibSync(data),
    },
    pako: {
      pack: (data, level) => pako.deflate(data, { level }),
      unpack: (data) => pako.inflate(data),
    },
    "Compression Streams": {
      pack: (data) => pipe(data, new CompressionStream("deflate")),
      unpack: (data) => pipe(data, new DecompressionStream("deflate")),
      levels: [6],
    },
    ...extra,
  };
  let rows: Row[] = [];
  for (let [library, { pack, unpack, levels }] of Object.entries(codecs)) {
    for (let [group, file] of Object.entries(groups)) {
      let inputs = parse(file);
      for (let { data, packed } of inputs)
        if (!same(await unpack(packed), data))
          throw new Error(`${library} inflates ${group} wrong`);
      let ms = await time(now, async () => {
        for (let { packed } of inputs) await unpack(packed);
      });
      rows.push({ library, task: `inflate ${group}`, ms, bytes: 0 });
    }
    for (let [group, level] of TASKS) {
      if (levels && !levels.includes(level)) continue;
      let inputs = parse(groups[group]);
      let bytes = 0;
      for (let { data } of inputs) {
        let output = await pack(data, level);
        bytes += output.length;
        if (!same(pako.inflate(output), data))
          throw new Error(`${library} deflates ${group} wrong`);
      }
      let ms = await time(now, async () => {
        for (let { data } of inputs) await pack(data, level);
      });
      rows.push({ library, task: `deflate ${group} ${level}`, ms, bytes });
    }
  }
  return rows;
}

function parse(file: Data) {
  let view = new DataView(file.buffer, file.byteOffset, file.byteLength);
  let output: { data: Data; packed: Data }[] = [];
  let at = 4;
  for (let n = view.getUint32(0, true); n > 0; n--) {
    let size = view.getUint32(at, true);
    let length = view.getUint32(at + 4, true);
    at += 8;
    let data = file.slice(at, (at += size));
    output.push({ data, packed: file.slice(at, (at += length)) });
  }
  return output;
}

async function pipe(
  data: Data,
  stream: CompressionStream | DecompressionStream,
) {
  let body = new Blob([data]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(body).arrayBuffer());
}

/** The median of at least 7 runs and 400 ms, after a 200 ms warm-up. */
async function time(now: () => Promise<number>, call: () => Promise<void>) {
  let start = await now();
  do await call();
  while ((await now()) - start < 200);
  let samples: number[] = [];
  let total = 0;
  while (samples.length < 7 || (total < 400 && samples.length < 1000)) {
    let from = await now();
    await call();
    let ms = (await now()) - from;
    samples.push(ms);
    total += ms;
  }
  return samples.sort((a, b) => a - b)[samples.length >> 1];
}

function same(a: Uint8Array, b: Uint8Array) {
  if (a.length !== b.length) return false;
  for (let n = 0; n < a.length; n++) if (a[n] !== b[n]) return false;
  return true;
}
