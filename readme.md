# zlib

Fast raw, zlib & gzip compression in WebAssembly. It runs the same in browsers, Workers, Node, Bun & Deno. No dependencies, ESM only.

The codec isn't mine! It's the standard library of [Blood](https://github.com/anomalyco/blood), compiled to WebAssembly. This package adds the zlib & gzip framing, a small CRC-32 and a typed API.

> **Heads up:** Blood is pre-alpha, so treat this as experimental.

## Install

```sh
bun add @lukeed/zlib
```

## Usage

```ts
import * as zlib from "@lukeed/zlib";

let deflate = await zlib.Deflate.init();
let inflate = await zlib.Inflate.init();

let packed = deflate.gzip(new TextEncoder().encode("hello"), 9);
let data = inflate.gzip(packed);
```

Only `init` is async. Create one instance and reuse it.

### Inflate or deflate only

Each half has its own WebAssembly file, and outside Workers it only loads when you call `init`. Bundlers drop the JavaScript you don't use.

But Wrangler uploads both WebAssembly files if you import `@lukeed/zlib`, even if you only use one. So in a Worker, import the half you need:

```ts
import { Inflate } from "@lukeed/zlib/inflate";
```

| Import                 | WebAssembly |  gzip | brotli |
| ---------------------- | ----------: | ----: | -----: |
| `@lukeed/zlib/inflate` |       63 KB | 26 KB |  22 KB |
| `@lukeed/zlib/deflate` |      123 KB | 49 KB |  40 KB |

### Loading WebAssembly

`init` finds the `.wasm` file for you:

- Workers use `import source`, the [new standard way](https://github.com/tc39/proposal-source-phase-imports).
- Node & Deno use it too, and read the file from disk if they're too old for it.
- Bun reads the file from disk.
- Browsers fetch it.

If that doesn't suit your setup, pass a compiled module instead. With `import source`:

```ts
import source wasm from "@lukeed/zlib/inflate.wasm";

let inflate = new Inflate(wasm);
```

In a bundler that imports Wasm as a compiled module:

```ts
import wasm from "@lukeed/zlib/inflate.wasm";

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

let file = new URL(import.meta.resolve("@lukeed/zlib/inflate.wasm"));
let inflate = new Inflate(await WebAssembly.compile(await readFile(file)));
```

## API

### `Deflate.init()` or `new Deflate(wasm)`

- `raw(data, level?)`, `zlib(data, level?)` and `gzip(data, level?)` return a new `Uint8Array`.
- `level` goes from `0` (store) to `9` (smallest). The default is `6`.

### `Inflate.init()` or `new Inflate(wasm)`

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

Four files (4.9 MB total), and 750 slices of 1 KB each. Times are medians in Chromium 153 on an AMD EPYC 9V45, as zlib at level 6. `streams` is the built-in `CompressionStream` & `DecompressionStream`.

| Task          | **@lukeed/zlib** | libdeflate-wasm |  fflate |     pako |  streams |
| ------------- | ---------------: | --------------: | ------: | -------: | -------: |
| inflate large |       **5.2 ms** |          8.5 ms | 23.7 ms |  20.3 ms |  14.1 ms |
| deflate large |      **29.0 ms** |         51.4 ms | 97.4 ms | 121.3 ms |  75.3 ms |
| inflate small |       **3.7 ms** |          3.1 ms | 76.7 ms |  15.8 ms | 215.2 ms |
| deflate small |      **11.0 ms** |         10.6 ms | 36.1 ms |  88.3 ms | 235.2 ms |

Two caveats. For tiny inputs, `libdeflate-wasm` is a bit faster. And `fflate` is under 5 KB gzipped, so use that if download size matters more than speed.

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
