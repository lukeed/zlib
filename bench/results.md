# Results

Made by `bun run all`. Don't edit this file. The [readme](readme.md) explains the tasks.

- AMD EPYC 9V45 96-Core Processor, 8 CPUs, linux x64
- Load average: 1.7 at the start, 1.3 at the end
- Node 26.15.1, Bun 1.4.4, workerd 2026-07-01, Go 1.27.5, Rust 1.100.0, Zig 0.17.1, Blood 0.0.19, Python 3.12.3, Chromium 153.0.8010.12

Times are medians, and lower is better.

## Node

### Raw DEFLATE

| Library             | inflate large | inflate small | deflate large 6 | deflate small 6 |
| ------------------- | ------------: | ------------: | --------------: | --------------: |
| **@lukeed/zlib**    |    **3.7 ms** |    **3.5 ms** |     **29.0 ms** |     **10.9 ms** |
| fflate              |       18.5 ms |       17.7 ms |         86.0 ms |         27.8 ms |
| pako                |       14.6 ms |       10.7 ms |        118.4 ms |         41.5 ms |
| tiny-inflate        |       23.1 ms |        9.3 ms |               — |               — |
| libdeflate-wasm     |        6.3 ms |        2.7 ms |         49.7 ms |         10.4 ms |
| Compression Streams |       13.9 ms |       44.2 ms |         63.2 ms |         57.8 ms |
| node:zlib           |        5.5 ms |        3.2 ms |         59.6 ms |         14.9 ms |

### zlib

| Library             | inflate large | inflate small | deflate large 1 | deflate large 6 | deflate large 9 | deflate small 6 |
| ------------------- | ------------: | ------------: | --------------: | --------------: | --------------: | --------------: |
| **@lukeed/zlib**    |    **3.9 ms** |    **3.4 ms** |      **8.8 ms** |     **29.4 ms** |     **60.6 ms** |     **10.9 ms** |
| fflate              |       17.6 ms |       28.1 ms |         45.0 ms |         85.5 ms |        119.6 ms |         27.8 ms |
| pako                |       16.7 ms |       11.2 ms |         52.9 ms |        119.5 ms |        254.9 ms |         54.2 ms |
| libdeflate-wasm     |        7.5 ms |        2.9 ms |         20.9 ms |         50.7 ms |        138.4 ms |         10.5 ms |
| Compression Streams |       13.6 ms |       45.5 ms |               — |         63.6 ms |               — |         59.4 ms |
| node:zlib           |        6.0 ms |        3.2 ms |         21.1 ms |         60.3 ms |        158.9 ms |         16.3 ms |

## Bun

### Raw DEFLATE

| Library             | inflate large | inflate small | deflate large 6 | deflate small 6 |
| ------------------- | ------------: | ------------: | --------------: | --------------: |
| **@lukeed/zlib**    |    **3.7 ms** |    **3.3 ms** |     **29.3 ms** |     **10.4 ms** |
| fflate              |       41.5 ms |       18.8 ms |         93.7 ms |         23.3 ms |
| pako                |       11.0 ms |        6.6 ms |         89.2 ms |         30.9 ms |
| tiny-inflate        |       22.2 ms |        8.2 ms |               — |               — |
| libdeflate-wasm     |        5.7 ms |        2.3 ms |         48.4 ms |          9.6 ms |
| Compression Streams |        4.8 ms |        6.4 ms |         47.7 ms |         16.1 ms |
| node:zlib           |        5.1 ms |        3.2 ms |         44.2 ms |         13.0 ms |

### zlib

| Library             | inflate large | inflate small | deflate large 1 | deflate large 6 | deflate large 9 | deflate small 6 |
| ------------------- | ------------: | ------------: | --------------: | --------------: | --------------: | --------------: |
| **@lukeed/zlib**    |    **4.3 ms** |    **3.3 ms** |      **9.4 ms** |     **29.8 ms** |     **60.8 ms** |     **10.5 ms** |
| fflate              |       41.0 ms |       18.7 ms |         54.9 ms |         95.9 ms |        124.7 ms |         23.8 ms |
| pako                |       14.1 ms |        7.0 ms |         43.5 ms |         90.7 ms |        192.9 ms |         31.0 ms |
| libdeflate-wasm     |        6.9 ms |        2.5 ms |         22.2 ms |         49.5 ms |        128.6 ms |          9.8 ms |
| Compression Streams |        4.8 ms |        6.3 ms |               — |         46.8 ms |               — |         16.1 ms |
| node:zlib           |        5.3 ms |        3.2 ms |          9.5 ms |         44.0 ms |         96.4 ms |         13.1 ms |

## Chromium

### Raw DEFLATE

| Library             | inflate large | inflate small | deflate large 6 | deflate small 6 |
| ------------------- | ------------: | ------------: | --------------: | --------------: |
| **@lukeed/zlib**    |    **5.0 ms** |    **3.7 ms** |     **28.9 ms** |     **11.0 ms** |
| fflate              |       25.0 ms |       76.2 ms |         94.1 ms |         36.9 ms |
| pako                |       18.3 ms |       15.4 ms |        120.5 ms |         87.8 ms |
| tiny-inflate        |       27.8 ms |       11.6 ms |               — |               — |
| libdeflate-wasm     |        7.3 ms |        2.9 ms |         50.4 ms |         10.4 ms |
| Compression Streams |       14.4 ms |      214.8 ms |         76.2 ms |        251.4 ms |

### zlib

| Library             | inflate large | inflate small | deflate large 1 | deflate large 6 | deflate large 9 | deflate small 6 |
| ------------------- | ------------: | ------------: | --------------: | --------------: | --------------: | --------------: |
| **@lukeed/zlib**    |    **5.2 ms** |    **3.7 ms** |      **9.1 ms** |     **29.0 ms** |     **61.2 ms** |     **11.0 ms** |
| fflate              |       23.7 ms |       76.7 ms |         54.5 ms |         97.4 ms |        137.4 ms |         36.1 ms |
| pako                |       20.3 ms |       15.8 ms |         52.6 ms |        121.3 ms |        258.4 ms |         88.3 ms |
| libdeflate-wasm     |        8.5 ms |        3.1 ms |         21.1 ms |         51.4 ms |        138.4 ms |         10.6 ms |
| Compression Streams |       14.1 ms |      215.2 ms |               — |         75.3 ms |               — |        235.2 ms |

## workerd

### Raw DEFLATE

| Library             | inflate large | inflate small | deflate large 6 | deflate small 6 |
| ------------------- | ------------: | ------------: | --------------: | --------------: |
| **@lukeed/zlib**    |    **4.5 ms** |    **3.8 ms** |     **33.0 ms** |     **11.6 ms** |
| fflate              |       18.3 ms |       13.8 ms |         87.8 ms |         24.8 ms |
| pako                |       14.8 ms |        9.0 ms |        116.4 ms |         37.0 ms |
| tiny-inflate        |       26.3 ms |       10.9 ms |               — |               — |
| libdeflate-wasm     |        6.6 ms |        2.9 ms |         55.0 ms |         12.0 ms |
| Compression Streams |        6.5 ms |       16.8 ms |         61.5 ms |         29.2 ms |

### zlib

| Library             | inflate large | inflate small | deflate large 1 | deflate large 6 | deflate large 9 | deflate small 6 |
| ------------------- | ------------: | ------------: | --------------: | --------------: | --------------: | --------------: |
| **@lukeed/zlib**    |    **4.7 ms** |    **3.8 ms** |      **9.4 ms** |     **33.3 ms** |     **69.0 ms** |     **11.8 ms** |
| fflate              |       17.4 ms |       13.8 ms |         46.0 ms |         89.7 ms |        129.5 ms |         25.1 ms |
| pako                |       16.9 ms |        9.5 ms |         52.7 ms |        118.0 ms |        253.2 ms |         53.8 ms |
| libdeflate-wasm     |        7.8 ms |        3.1 ms |         23.4 ms |         56.3 ms |        143.7 ms |         12.1 ms |
| Compression Streams |        6.7 ms |       16.8 ms |               — |         61.3 ms |               — |         29.3 ms |

## Across languages

Native code, next to `@lukeed/zlib` in Node.

### Raw DEFLATE

| Library                  | inflate large | inflate small | deflate large 6 | deflate small 6 |
| ------------------------ | ------------: | ------------: | --------------: | --------------: |
| **@lukeed/zlib — Node**  |    **3.7 ms** |    **3.5 ms** |     **29.0 ms** |     **10.9 ms** |
| Blood std — Blood        |        1.5 ms |        2.4 ms |         22.9 ms |          8.0 ms |
| std.compress.flate — Zig |        9.0 ms |        3.8 ms |         74.2 ms |         13.1 ms |
| zlib (C) — Rust          |        8.0 ms |        3.2 ms |         91.0 ms |         13.9 ms |
| libdeflate (C) — Rust    |        2.5 ms |        1.9 ms |         25.8 ms |          8.4 ms |
| zlib-rs — Rust           |        5.2 ms |        3.0 ms |         45.5 ms |         11.4 ms |
| miniz_oxide — Rust       |        6.3 ms |        4.0 ms |        100.4 ms |         10.3 ms |
| compress/flate — Go      |       12.3 ms |        5.3 ms |         30.7 ms |         12.3 ms |
| klauspost/compress — Go  |        5.3 ms |        2.9 ms |         24.2 ms |          6.5 ms |
| zlib — Python            |       10.4 ms |        3.2 ms |         85.4 ms |         14.1 ms |

### zlib

| Library                  | inflate large | inflate small | deflate large 1 | deflate large 6 | deflate large 9 | deflate small 6 |
| ------------------------ | ------------: | ------------: | --------------: | --------------: | --------------: | --------------: |
| **@lukeed/zlib — Node**  |    **3.9 ms** |    **3.4 ms** |      **8.8 ms** |     **29.4 ms** |     **60.6 ms** |     **10.9 ms** |
| Blood std — Blood        |        1.6 ms |        2.4 ms |          6.9 ms |         22.9 ms |         47.3 ms |          8.0 ms |
| std.compress.flate — Zig |        8.9 ms |        3.8 ms |         29.4 ms |         74.9 ms |        204.4 ms |         13.3 ms |
| zlib (C) — Rust          |        9.0 ms |        3.4 ms |         26.8 ms |         92.3 ms |        228.2 ms |         14.0 ms |
| libdeflate (C) — Rust    |        2.5 ms |        1.9 ms |         12.7 ms |         25.8 ms |         61.1 ms |          8.4 ms |
| zlib-rs — Rust           |        6.3 ms |        3.2 ms |         13.0 ms |         46.6 ms |         92.4 ms |         11.6 ms |
| miniz_oxide — Rust       |        6.8 ms |        4.1 ms |         17.0 ms |        101.1 ms |        177.0 ms |         10.3 ms |
| compress/flate — Go      |       13.7 ms |        5.4 ms |         18.5 ms |         31.9 ms |        206.7 ms |         12.6 ms |
| klauspost/compress — Go  |        6.5 ms |        3.1 ms |         14.6 ms |         25.3 ms |        183.3 ms |          6.8 ms |
| zlib — Python            |       11.5 ms |        3.3 ms |         26.9 ms |         86.4 ms |        207.7 ms |         14.2 ms |

## Output size

For zlib. A raw stream is 6 bytes smaller for each input.

| Library                    | deflate large 1 | deflate large 6 | deflate large 9 | deflate small 6 |
| -------------------------- | --------------: | --------------: | --------------: | --------------: |
| **@lukeed/zlib — Node**    |     **1178 KB** |     **1025 KB** |      **985 KB** |      **307 KB** |
| fflate — Node              |         1186 KB |         1047 KB |         1045 KB |          309 KB |
| pako — Node                |         1224 KB |         1022 KB |         1016 KB |          307 KB |
| libdeflate-wasm — Node     |         1142 KB |         1022 KB |         1008 KB |          306 KB |
| Compression Streams — Node |               — |         1022 KB |               — |          307 KB |
| node:zlib — Node           |         1224 KB |         1022 KB |         1016 KB |          307 KB |
| Blood std — Blood          |         1178 KB |         1025 KB |          985 KB |          307 KB |
| std.compress.flate — Zig   |         1231 KB |         1029 KB |         1018 KB |          306 KB |
| zlib (C) — Rust            |         1263 KB |         1020 KB |         1013 KB |          307 KB |
| libdeflate (C) — Rust      |         1142 KB |         1022 KB |         1008 KB |          306 KB |
| zlib-rs — Rust             |         1521 KB |         1025 KB |         1015 KB |          307 KB |
| miniz_oxide — Rust         |         1422 KB |         1019 KB |         1015 KB |          307 KB |
| compress/flate — Go        |         1267 KB |         1060 KB |         1012 KB |          311 KB |
| klauspost/compress — Go    |         1267 KB |         1060 KB |         1012 KB |          310 KB |
| zlib — Python              |         1263 KB |         1020 KB |         1013 KB |          307 KB |
