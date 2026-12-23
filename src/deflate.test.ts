import { expect, test } from "bun:test";
import { gunzipSync, inflateRawSync, inflateSync } from "node:zlib";

import { Deflate } from "../dist/deflate.js";
import { Inflate } from "../dist/inflate.js";
import { bytes, load, random, SAMPLES, seeded } from "./fixtures.js";

import type { Level } from "../dist/deflate.js";

let deflate = new Deflate(await load("deflate"));
let inflate = new Inflate(await load("inflate"));

const LEVELS: Level[] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
const NATIVE = { raw: inflateRawSync, zlib: inflateSync, gzip: gunzipSync };

for (let format of ["raw", "zlib", "gzip"] as const) {
  for (let [name, data] of Object.entries(SAMPLES)) {
    test(`${format}: native zlib reads ${name} at every level`, () => {
      for (let level of LEVELS) {
        let packed = deflate[format](data, level);
        expect(bytes(NATIVE[format](packed))).toEqual(data);
        expect(inflate[format](packed)).toEqual(data);
      }
    });
  }

  test(`${format}: round trips every small size`, () => {
    let next = seeded(5);
    for (let size = 0; size < 1100; size++) {
      let data =
        size % 2 ? random(size, size) : SAMPLES.text.subarray(size, size * 2);
      let packed = deflate[format](data, LEVELS[next(10)]);
      expect(bytes(NATIVE[format](packed))).toEqual(bytes(data));
    }
  });
}

test("higher levels are smaller, and noise barely grows", () => {
  let size = (level: Level) => deflate.raw(SAMPLES.text, level).length;
  expect(size(9)).toBeLessThan(size(6));
  expect(size(6)).toBeLessThan(size(1));
  expect(size(1)).toBeLessThan(size(0));
  expect(deflate.raw(SAMPLES.noise).length).toBeLessThan(
    SAMPLES.noise.length + 64,
  );
});

test("gzip output is the same every time", () => {
  expect(deflate.gzip(SAMPLES.text)).toEqual(deflate.gzip(SAMPLES.text));
});

test("rejects bad levels", () => {
  for (let level of [-1, 10, 1.5, NaN])
    expect(() => deflate.raw(SAMPLES.byte, level as Level)).toThrow(RangeError);
});

test("init finds the module", async () => {
  let loaded = await Deflate.init();
  expect(loaded.gzip(SAMPLES.text)).toEqual(deflate.gzip(SAMPLES.text));
});

test("exports both halves together", async () => {
  let zlib = await import("../dist/index.js");
  let deflate = await zlib.Deflate.init();
  let inflate = await zlib.Inflate.init();
  let data = new TextEncoder().encode("hello");
  expect(inflate.gzip(deflate.gzip(data))).toEqual(data);
});
