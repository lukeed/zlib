import * as fflate from "fflate";
import * as libdeflate from "libdeflate-wasm";
import * as pako from "pako";
import tiny from "tiny-inflate";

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

export type Format = "zlib" | "raw";

export type Codec = {
  /** Leave out if the library only inflates. */
  pack?: (data: Data, level: Level, format: Format) => Output;
  unpack: (data: Data, format: Format, size: number) => Output;
  /** Leave out if the library takes both. */
  formats?: Format[];
  /** Leave out if the library takes any level. */
  levels?: Level[];
};

export type Input = {
  groups: Record<string, Data>;
  inflate: WebAssembly.Module;
  deflate: WebAssembly.Module;
  libdeflate: WebAssembly.Module;
  extra?: Record<string, Codec>;
  now?: () => Promise<number>;
};

const STREAMS = { zlib: "deflate", raw: "deflate-raw" } as const;

type Task = [format: Format, group: string, level: Level];

const TASKS: Task[] = [
  ["zlib", "large", 1],
  ["zlib", "large", 6],
  ["zlib", "large", 9],
  ["zlib", "small", 6],
  ["raw", "large", 6],
  ["raw", "small", 6],
];

/** Checks and times every library over the same files. */
export async function run(input: Input): Promise<Row[]> {
  let { groups, extra, now = async () => performance.now() } = input;
  let i = new Inflate(input.inflate);
  let d = new Deflate(input.deflate);
  libdeflate.initSync(input.libdeflate);
  let codecs: Record<string, Codec> = {
    "@lukeed/zlib": {
      pack: (data, level, format) => d[format](data, level),
      unpack: (data, format) => i[format](data),
    },
    fflate: {
      pack: (data, level, format) =>
        format === "raw"
          ? fflate.deflateSync(data, { level })
          : fflate.zlibSync(data, { level }),
      unpack: (data, format) =>
        format === "raw" ? fflate.inflateSync(data) : fflate.unzlibSync(data),
    },
    pako: {
      pack: (data, level, format) =>
        format === "raw"
          ? pako.deflateRaw(data, { level })
          : pako.deflate(data, { level }),
      unpack: (data, format) =>
        format === "raw" ? pako.inflateRaw(data) : pako.inflate(data),
    },
    "tiny-inflate": {
      unpack: (data, _, size) => tiny(data, new Uint8Array(size)),
      formats: ["raw"],
    },
    "libdeflate-wasm": {
      pack: (data, level, format) =>
        format === "raw"
          ? libdeflate.deflate(data, level)
          : libdeflate.zlib(data, level),
      unpack: (data, format) =>
        format === "raw" ? libdeflate.inflate(data) : libdeflate.unzlib(data),
    },
    "Compression Streams": {
      pack: (data, _, format) =>
        pipe(data, new CompressionStream(STREAMS[format])),
      unpack: (data, format) =>
        pipe(data, new DecompressionStream(STREAMS[format])),
      levels: [6],
    },
    ...extra,
  };
  let rows: Row[] = [];
  for (let [library, codec] of Object.entries(codecs)) {
    let { pack, unpack, levels, formats = ["zlib", "raw"] } = codec;
    for (let format of formats) {
      for (let [group, file] of Object.entries(groups)) {
        let inputs = parse(file, format);
        for (let { data, packed } of inputs)
          if (!same(await unpack(packed, format, data.length), data))
            throw new Error(`${library} inflates ${format} ${group} wrong`);
        let ms = await time(now, async () => {
          for (let { data, packed } of inputs)
            await unpack(packed, format, data.length);
        });
        rows.push({
          library,
          task: `${format} inflate ${group}`,
          ms,
          bytes: 0,
        });
      }
    }
    if (!pack) continue;
    for (let [format, group, level] of TASKS) {
      if (levels && !levels.includes(level)) continue;
      let inputs = parse(groups[group], format);
      let bytes = 0;
      for (let { data } of inputs) {
        let output = await pack(data, level, format);
        bytes += output.length;
        let back =
          format === "raw" ? pako.inflateRaw(output) : pako.inflate(output);
        if (!same(back, data))
          throw new Error(`${library} deflates ${format} ${group} wrong`);
      }
      let ms = await time(now, async () => {
        for (let { data } of inputs) await pack(data, level, format);
      });
      let task = `${format} deflate ${group} ${level}`;
      rows.push({ library, task, ms, bytes });
    }
  }
  return rows;
}

/** A raw stream is a zlib stream without its header and checksum. */
function parse(file: Data, format: Format) {
  let view = new DataView(file.buffer, file.byteOffset, file.byteLength);
  let output: { data: Data; packed: Data }[] = [];
  let at = 4;
  for (let n = view.getUint32(0, true); n > 0; n--) {
    let size = view.getUint32(at, true);
    let length = view.getUint32(at + 4, true);
    at += 8;
    let data = file.slice(at, (at += size));
    let packed = file.slice(at, (at += length));
    output.push({
      data,
      packed: format === "raw" ? packed.slice(2, -4) : packed,
    });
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
