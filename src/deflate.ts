import find from "#deflate";

import { Engine } from "./engine.js";

import type { Bytes } from "./engine.js";

type Exports = {
  deflate(pointer: number, length: number, format: number, level: number): void;
};

/** `0` stores, `1` is fastest and `9` is smallest. */
export type Level = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;

/**
 * Compresses data as raw deflate, zlib or gzip.
 *
 * ```ts
 * import { Deflate } from "@lukeed/zlib/deflate";
 *
 * let deflate = await Deflate.init();
 * let bytes = deflate.gzip(data, 9);
 * ```
 */
export class Deflate {
  #engine: Engine<Exports>;

  /** Use a module that you compiled yourself. Prefer `Deflate.init()`. */
  constructor(wasm: WebAssembly.Module) {
    this.#engine = new Engine(wasm);
  }

  /** Find and compile the package's own `deflate.wasm`. */
  static async init(): Promise<Deflate> {
    return new Deflate(await find());
  }

  /** Compress to a raw deflate stream (RFC 1951). */
  raw(data: Uint8Array, level: Level = 6): Bytes {
    return this.#run(data, 0, level);
  }

  /** Compress to a zlib stream (RFC 1950). */
  zlib(data: Uint8Array, level: Level = 6): Bytes {
    return this.#run(data, 1, level);
  }

  /** Compress to a gzip file (RFC 1952), with no name and no timestamp. */
  gzip(data: Uint8Array, level: Level = 6): Bytes {
    return this.#run(data, 2, level);
  }

  #run(data: Uint8Array, format: number, level: Level): Bytes {
    if (!Number.isInteger(level) || level < 0 || level > 9)
      throw new RangeError(`Invalid level: ${level}`);
    return this.#engine.run(data, (wasm, pointer, length) =>
      wasm.deflate(pointer, length, format, level),
    ).data;
  }
}
