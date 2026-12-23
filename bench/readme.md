# Benchmarks

How fast is `bzlib` next to other JavaScript libraries, and next to native code? The numbers are in [results.md](results.md).

## Run it

You need everything from the [main readme](../readme.md#build), plus Go, Rust, Zig, Python, Node & a C compiler.

```sh
bun install
bun run build
bunx playwright-core install chromium-headless-shell
cd bench
bun run all
```

Or one step at a time:

```sh
bun run data    # write the inputs to out/data
bun run build   # compile every program
bun run start   # run them one by one, write out/results.json
bun run report  # write results.md
```

`bun run start Node Rust` runs only those. The report needs all of them.

## What's measured

| Task            | Input                                                    |
| --------------- | -------------------------------------------------------- |
| `inflate large` | 4 files, 4.9 MB total: TypeScript types, JS, Wasm & JSON |
| `inflate small` | 750 slices of 1000 bytes, from the first three files     |
| `deflate large` | The same 4 files, at levels 1, 6 & 9                     |
| `deflate small` | The same 750 slices, at level 6                          |

The files come from one pinned npm package, so you'll get the same bytes. Everything is zlib format. The packed inputs are made by `node:zlib` at level 6.

## How

- Every program reads the same files, and checks each output before it's timed.
- A time covers one pass over the whole group. It's the median of at least 7 passes and 400 ms, after a 200 ms warm-up.
- Programs run one at a time, on one thread.

## What's compared

- **JavaScript:** `bzlib`, [fflate](https://github.com/101arrowz/fflate), [pako](https://github.com/nodeca/pako), the built-in `CompressionStream`, and `node:zlib` where it exists.
- **Blood:** the same codec as `bzlib`, compiled to native code. The gap between the two is the price of WebAssembly.
- **C:** [zlib](https://zlib.net) and [libdeflate](https://github.com/ebiggers/libdeflate), called from Rust.
- **Rust:** [zlib-rs](https://github.com/trifectatechfoundation/zlib-rs) and [miniz_oxide](https://github.com/Frommi/miniz_oxide).
- **Go:** `compress/zlib` and [klauspost/compress](https://github.com/klauspost/compress).
- **Zig & Python:** the standard library.

## Read it with care

- Levels aren't equal. Level 6 means something different in each library, so look at the output size too.
- `CompressionStream` is async and has no level. Creating a stream for each small input is what makes it slow there.
- The Blood, C, Rust, Go & Zig programs know the output size before they inflate. The JavaScript & Python ones don't.
- Go reuses its readers & writers between calls. The others start fresh each time.
- It's a shared machine, so expect some noise.
- A Worker's clock only moves on I/O, so each `workerd` sample includes one local request.
