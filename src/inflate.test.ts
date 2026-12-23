import { describe, expect, test } from "bun:test";
import {
  deflateRawSync,
  deflateSync,
  gzipSync,
  inflateRawSync,
  inflateSync,
  gunzipSync,
} from "node:zlib";

import { Inflate, InflateError } from "../dist/inflate.js";
import { bytes, load, random, SAMPLES, seeded } from "./fixtures.js";

import type { Code, Format } from "../dist/inflate.js";

let inflate = new Inflate(await load("inflate"));

const NATIVE = {
  raw: { pack: deflateRawSync, unpack: inflateRawSync },
  zlib: { pack: deflateSync, unpack: inflateSync },
  gzip: { pack: gzipSync, unpack: gunzipSync },
};
const FORMATS: Format[] = ["raw", "zlib", "gzip"];

function code(run: () => unknown): Code | undefined {
  try {
    run();
  } catch (error) {
    if (error instanceof InflateError) return error.code;
    throw error;
  }
}

for (let format of FORMATS) {
  describe(format, () => {
    for (let [name, data] of Object.entries(SAMPLES)) {
      test(`${name} at every level`, () => {
        for (let level = 0; level <= 9; level++) {
          let packed = bytes(NATIVE[format].pack(data, { level }));
          expect(inflate[format](packed)).toEqual(data);
          expect(inflate[format](packed, { size: data.length })).toEqual(data);
          expect(inflate[format](packed, { size: 1 })).toEqual(data);
        }
      });
    }

    test("every truncation fails", () => {
      let packed = bytes(NATIVE[format].pack(SAMPLES.text.subarray(0, 300)));
      for (let n = 0; n < packed.length; n++) {
        expect(code(() => inflate[format](packed.subarray(0, n)))).toBe(
          "truncated",
        );
      }
    });

    test("limit is exact", () => {
      let data = SAMPLES.text;
      let packed = bytes(NATIVE[format].pack(data));
      expect(inflate[format](packed, { limit: data.length })).toEqual(data);
      expect(
        code(() => inflate[format](packed, { limit: data.length - 1 })),
      ).toBe("limit");
      expect(code(() => inflate[format](packed, { limit: 0 }))).toBe("limit");
    });

    test("read finds the end of each stream", () => {
      let items = [
        SAMPLES.empty,
        SAMPLES.text,
        SAMPLES.noise,
        SAMPLES.byte,
        SAMPLES.zeros,
      ];
      let packed = items.map((item) => bytes(NATIVE[format].pack(item)));
      let all = bytes(
        Buffer.concat([Uint8Array.of(9, 9, 9), ...packed, Uint8Array.of(7)]),
      );
      for (let sized of [false, true]) {
        let end = 3;
        for (let i = 0; i < items.length; i++) {
          let stream = inflate.read(
            format,
            all,
            end,
            sized ? { size: items[i].length } : {},
          );
          expect(stream.data).toEqual(items[i]);
          expect(stream.end).toBe(end + packed[i].length);
          end = stream.end;
        }
        expect(end).toBe(all.length - 1);
      }
    });

    test("damaged data never crashes, and matches native zlib when both accept it", () => {
      let next = seeded(format.length);
      let accepted = 0;
      for (let i = 0; i < 6000; i++) {
        let source = SAMPLES.text.subarray(next(2000), 2000 + next(3000));
        let packed = bytes(
          NATIVE[format].pack(source, { level: next(10), strategy: next(5) }),
        );
        for (let n = next(4); n >= 0; n--)
          packed[next(packed.length)] = next(256);
        let ours: Uint8Array | undefined;
        try {
          ours = inflate.read(format, packed, 0, { limit: 1 << 20 }).data;
        } catch (error) {
          expect(error).toBeInstanceOf(InflateError);
        }
        let native: Uint8Array | undefined;
        try {
          native = bytes(
            NATIVE[format].unpack(packed, { maxOutputLength: 1 << 20 }),
          );
        } catch {}
        if (ours && native) expect(ours).toEqual(native);
        if (format !== "gzip") expect(!!ours).toBe(!!native);
        if (ours) accepted++;
      }
      expect(accepted).toBeGreaterThan(0);
    });

    test("random bytes never crash", () => {
      let next = seeded(7);
      for (let i = 0; i < 5000; i++) {
        let input = random(next(400), i);
        code(() => inflate.read(format, input, 0, { limit: 1 << 20 }));
      }
    });
  });
}

test("rejects data after a raw or zlib stream", () => {
  for (let format of ["raw", "zlib"] as const) {
    let packed = bytes(
      Buffer.concat([NATIVE[format].pack("hello"), Uint8Array.of(0)]),
    );
    expect(code(() => inflate[format](packed))).toBe("trailing");
  }
});

test("joins gzip members and allows zero padding", () => {
  let parts = [
    gzipSync("one,"),
    gzipSync(""),
    gzipSync("two"),
    new Uint8Array(512),
  ];
  expect(
    Buffer.from(inflate.gzip(bytes(Buffer.concat(parts)))).toString(),
  ).toBe("one,two");
  expect(
    code(() => inflate.gzip(bytes(Buffer.concat(parts)), { limit: 6 })),
  ).toBe("limit");
  expect(
    code(() =>
      inflate.gzip(
        bytes(Buffer.concat([parts[0], Buffer.from("junk junk junk")])),
      ),
    ),
  ).toBe("corrupt");
});

test("reads every optional gzip header field", () => {
  let body = gzipSync("hello").subarray(10);
  let head = Buffer.concat([
    Uint8Array.of(31, 139, 8, 30, 1, 2, 3, 4, 0, 3, 3, 0, 65, 66, 67),
    Buffer.from("name.txt\0a comment\0"),
  ]);
  let sum = Bun.hash.crc32(head) & 0xffff;
  let good = bytes(
    Buffer.concat([head, Uint8Array.of(sum & 255, sum >> 8), body]),
  );
  let bad = bytes(
    Buffer.concat([head, Uint8Array.of(sum & 255, (sum >> 8) ^ 1), body]),
  );
  expect(Buffer.from(inflate.gzip(good)).toString()).toBe("hello");
  expect(code(() => inflate.gzip(bad))).toBe("checksum");
  for (let n = 0; n < good.length; n++)
    expect(code(() => inflate.gzip(good.subarray(0, n)))).toBe("truncated");
});

test("names each kind of failure", () => {
  let zlib = bytes(deflateSync("hello"));
  let flip = (at: number) =>
    zlib.map((byte, i) =>
      i === (at + zlib.length) % zlib.length ? byte ^ 1 : byte,
    );
  expect(code(() => inflate.zlib(flip(-1)))).toBe("checksum");
  expect(code(() => inflate.zlib(flip(0)))).toBe("corrupt");
  expect(
    code(() =>
      inflate.zlib(
        bytes(deflateSync("hello", { dictionary: Buffer.from("hello") })),
      ),
    ),
  ).toBe("dictionary");
});

test("rejects bad options", () => {
  let zlib = bytes(deflateSync("hello"));
  expect(() => inflate.read("zlib", zlib, zlib.length + 1)).toThrow(RangeError);
  expect(() => inflate.zlib(zlib, { limit: -1 })).toThrow(RangeError);
  expect(() => inflate.zlib(zlib, { size: 0.5 })).toThrow(RangeError);
});

test("still works after a large output", () => {
  let zeros = new Uint8Array(90_000_000);
  let packed = bytes(deflateSync(zeros));
  expect(inflate.zlib(packed).length).toBe(zeros.length);
  expect(inflate.zlib(bytes(deflateSync("after")))).toEqual(
    bytes(Buffer.from("after")),
  );
});

test("load finds the module", async () => {
  let loaded = await Inflate.load();
  expect(loaded.gzip(bytes(gzipSync(SAMPLES.text)))).toEqual(SAMPLES.text);
});
