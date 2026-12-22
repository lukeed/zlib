export type Bytes = Uint8Array<ArrayBuffer>;

/**
 * A plain copy, because `toEqual` treats a `Buffer` and a `Uint8Array` as
 * different.
 */
export function bytes(data: Uint8Array): Bytes {
  return new Uint8Array(data);
}

export async function load(name: "inflate" | "deflate") {
  return WebAssembly.compile(
    await Bun.file(
      new URL(`../dist/${name}.wasm`, import.meta.url),
    ).arrayBuffer(),
  );
}

export function seeded(seed: number) {
  let state = seed + 0x9e3779b9;
  return (max: number) => {
    state = Math.imul(state ^ (state >>> 15), 0x2c1b3c6d);
    state = Math.imul(state ^ (state >>> 12), 0x297a2d39) + 0x6d2b79f5;
    return ((state ^ (state >>> 15)) >>> 0) % max;
  };
}

export function random(length: number, seed: number): Bytes {
  let next = seeded(seed);
  return Uint8Array.from({ length }, () => next(256));
}

let words =
  "the quick brown fox jumps over a lazy dog while {json: [1, 2, 3]} & <b>html</b> \n".split(
    " ",
  );
let pick = seeded(1);
let text = Array.from({ length: 30_000 }, () => words[pick(words.length)]).join(
  " ",
);

export const SAMPLES = {
  empty: new Uint8Array(),
  byte: Uint8Array.of(42),
  short: bytes(Buffer.from("hello hello hello hello")),
  text: bytes(Buffer.from(text)),
  noise: random(70_000, 3),
  zeros: new Uint8Array(300_000),
};
