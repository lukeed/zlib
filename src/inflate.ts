import find from "#inflate";

import { Engine } from "./engine.js";

import type { Bytes } from "./engine.js";

type Exports = {
  inflate(
    pointer: number,
    length: number,
    format: number,
    limit: number,
    size: number,
  ): number;
};

export type Format = "raw" | "zlib" | "gzip";

export type Options = {
  /**
   * The most bytes to produce. Larger output throws a `"limit"` error.
   *
   * @default 1073741824
   */
  limit?: number;
  /**
   * The expected output size, if you know it. It saves memory growth, and is
   * only a hint.
   */
  size?: number;
};

export type Stream = {
  data: Bytes;
  /** The offset of the first byte after the stream. */
  end: number;
};

export type Code =
  "corrupt" | "truncated" | "checksum" | "limit" | "dictionary" | "trailing";

const FORMATS = { raw: 0, zlib: 1, gzip: 2 };
const CODES: Code[] = [
  "corrupt",
  "truncated",
  "checksum",
  "limit",
  "dictionary",
];
const LIMIT = 1024 * 1024 * 1024;

const MESSAGES: Record<Code, string> = {
  corrupt: "Invalid compressed data",
  truncated: "Compressed data ended early",
  checksum: "Checksum or size does not match",
  limit: "Output is larger than the limit",
  dictionary: "Preset dictionaries are not supported",
  trailing: "Unexpected data after the stream",
};

/** Thrown for bad input. Check `code` to tell the reasons apart. */
export class InflateError extends Error {
  code: Code;

  constructor(code: Code) {
    super(MESSAGES[code]);
    this.name = "InflateError";
    this.code = code;
  }
}

/**
 * Decompresses raw deflate, zlib & gzip data.
 *
 * ```ts
 * import { Inflate } from "@lukeed/zlib/inflate";
 *
 * let inflate = await Inflate.init();
 * let data = inflate.gzip(bytes);
 * ```
 */
export class Inflate {
  #engine: Engine<Exports>;

  /** Use a module that you compiled yourself. Prefer `Inflate.init()`. */
  constructor(wasm: WebAssembly.Module) {
    this.#engine = new Engine(wasm);
  }

  /** Find and compile the package's own `inflate.wasm`. */
  static async init(): Promise<Inflate> {
    return new Inflate(await find());
  }

  /** Decompress one raw deflate stream (RFC 1951). */
  raw(bytes: Uint8Array, options?: Options): Bytes {
    return this.#whole("raw", bytes, options);
  }

  /** Decompress one zlib stream (RFC 1950). */
  zlib(bytes: Uint8Array, options?: Options): Bytes {
    return this.#whole("zlib", bytes, options);
  }

  /**
   * Decompress a gzip file (RFC 1952). It joins multiple members and allows
   * zero padding.
   */
  gzip(bytes: Uint8Array, options: Options = {}): Bytes {
    let { limit = LIMIT, size } = options;
    let first = this.read("gzip", bytes, 0, { limit, size });
    let parts = [first.data];
    let total = first.data.length;
    let end = first.end;
    while (true) {
      while (bytes[end] === 0) end++;
      if (end >= bytes.length) break;
      let next = this.read("gzip", bytes, end, { limit: limit - total });
      parts.push(next.data);
      total += next.data.length;
      end = next.end;
    }
    if (parts.length === 1) return first.data;
    let output = new Uint8Array(total);
    let offset = 0;
    for (let part of parts) {
      output.set(part, offset);
      offset += part.length;
    }
    return output;
  }

  /**
   * Decompress the stream that starts at `offset`, and find where it ends. Use
   * this when other data follows the stream, e.g. in a git pack or a ZIP file.
   *
   * ```ts
   * let { data, end } = inflate.read("zlib", pack, 12);
   * ```
   */
  read(
    format: Format,
    bytes: Uint8Array,
    offset = 0,
    options: Options = {},
  ): Stream {
    let { limit = LIMIT, size = 0 } = options;
    check("offset", offset, bytes.length);
    check("limit", limit, 0x7fffffff);
    check("size", size, 0x7fffffff);
    let rest = bytes.length - offset;
    // Copy only a window of the input, so many small streams in one large buffer stay fast.
    let span = Math.min(rest, size ? size + (size >> 8) + 1024 : 65536);
    while (true) {
      let input = bytes.subarray(offset, offset + span);
      let { code, data } = this.#engine.run(input, (wasm, pointer, length) =>
        wasm.inflate(
          pointer,
          length,
          FORMATS[format],
          limit,
          Math.min(size, limit),
        ),
      );
      if (code >= 0) return { data, end: offset + code };
      let reason = CODES[-code - 1];
      if (reason !== "truncated" || span === rest)
        throw new InflateError(reason);
      span = Math.min(rest, span * 8);
    }
  }

  #whole(format: Format, bytes: Uint8Array, options: Options = {}): Bytes {
    let { data, end } = this.read(format, bytes, 0, {
      ...options,
      size: options.size ?? 0,
    });
    if (end !== bytes.length) throw new InflateError("trailing");
    return data;
  }
}

function check(name: string, value: number, max: number) {
  if (!Number.isInteger(value) || value < 0 || value > max)
    throw new RangeError(`Invalid ${name}: ${value}`);
}
