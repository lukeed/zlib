# bzlib

Fast raw, zlib & gzip compression in WebAssembly. It runs the same in browsers, Workers, Node, Bun & Deno. No dependencies, ESM only.

The codec isn't mine! It's the standard library of [Blood](https://github.com/anomalyco/blood), compiled to WebAssembly. This package adds the zlib & gzip framing, a small CRC-32 and a typed API.

> **Heads up:** Blood is pre-alpha, so treat this as experimental. Nothing here is related to bzip2, whose C library is also called `bzlib`.

## Install

```sh
bun add bzlib
```

## Usage

Inflate & deflate are separate, so you only ship what you use.

| Import          | WebAssembly |  gzip | brotli |
| --------------- | ----------: | ----: | -----: |
| `bzlib/inflate` |       63 KB | 26 KB |  22 KB |
| `bzlib/deflate` |      123 KB | 49 KB |  40 KB |

```ts
import { Deflate } from "bzlib/deflate";
import { Inflate } from "bzlib/inflate";

let deflate = await Deflate.load();
let inflate = await Inflate.load();

let packed = deflate.gzip(new TextEncoder().encode("hello"), 9);
let data = inflate.gzip(packed);
```

Only `load` is async. Create one instance and reuse it.

### Loading WebAssembly

`load` finds the `.wasm` file for you:

- Workers use `import source`, the [new standard way](https://github.com/tc39/proposal-source-phase-imports).
- Node & Deno use it too, and read the file from disk if they're too old for it.
- Bun reads the file from disk.
- Browsers fetch it.

If that doesn't suit your setup, pass a compiled module instead. With `import source`:

```ts
import source wasm from "bzlib/inflate.wasm";

let inflate = new Inflate(wasm);
```

In a bundler that imports Wasm as a compiled module:

```ts
import wasm from "bzlib/inflate.wasm";

let inflate = new Inflate(wasm);
```

In a browser, when you serve the file yourself:

```ts
let inflate = new Inflate(
  await WebAssembly.compileStreaming(fetch("/inflate.wasm")),
);
```

From disk:

```ts
import { readFile } from "node:fs/promises";

let file = new URL(import.meta.resolve("bzlib/inflate.wasm"));
let inflate = new Inflate(await WebAssembly.compile(await readFile(file)));
```

## API

### `Deflate.load()` or `new Deflate(wasm)`

- `raw(data, level?)`, `zlib(data, level?)` and `gzip(data, level?)` return a new `Uint8Array`.
- `level` goes from `0` (store) to `9` (smallest). The default is `6`.

### `Inflate.load()` or `new Inflate(wasm)`

- `raw(bytes, options?)` and `zlib(bytes, options?)` decode exactly one stream. Extra data after it is an error.
- `gzip(bytes, options?)` decodes a whole gzip file. It joins multiple members and allows zero padding.
- `read(format, bytes, offset?, options?)` decodes the stream at `offset` and returns `{ data, end }`.

`options.limit` caps the output, and defaults to 1 GiB. Set it lower for input you don't trust. `options.size` is the output size, if you know it.

### Where did the stream end?

`DecompressionStream` can't tell you, but git packs & ZIP files need to know. That's what `read` is for:

```ts
let { data, end } = inflate.read("zlib", pack, offset);
// the next object starts at `end`
```

### Errors

Bad input throws an `InflateError`. Its `code` is one of `"corrupt"`, `"truncated"`, `"checksum"`, `"limit"`, `"dictionary"` or `"trailing"`.

## Limits

- There's no streaming yet. Input & output must fit in memory.
- Preset dictionaries aren't supported.
- Your runtime must support WebAssembly SIMD.

## Benchmarks

Four files (4.9 MB total), and 750 slices of 1 KB each. Times are medians in Chromium 153 on a shared AMD EPYC 9V45 machine, at level 6. `streams` is the built-in `CompressionStream` & `DecompressionStream`.

| Task          |       bzlib |   fflate |     pako |  streams |
| ------------- | ----------: | -------: | -------: | -------: |
| inflate large |  **5.9 ms** |  30.8 ms |  21.1 ms |  15.2 ms |
| deflate large | **46.4 ms** | 110.8 ms | 123.1 ms |  78.7 ms |
| inflate small |  **5.2 ms** |  99.5 ms |  16.4 ms | 251.8 ms |
| deflate small | **15.6 ms** |  52.4 ms |  92.6 ms | 276.9 ms |

The caveat is size. `fflate` is under 5 KB gzipped, so use that if download size matters more than speed.

There's more in [`bench/`](bench/readme.md), with Node, Bun, `workerd`, and native C, Rust, Go, Zig, Python & Blood.

## Build

Use [Blood](https://github.com/anomalyco/blood) 0.0.19, Clang 16+, Rust 1.100 (for its `wasm-ld`), Binaryen 133 & Bun.

```sh
bun install
bun run build
bun run typecheck
bun run test
```

## License

MIT © [Luke Edwards](https://lukeed.com). The codec has its own [notices](notices.md).
