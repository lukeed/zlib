# Results

Made by `bun run all`. Don't edit this file. The [readme](readme.md) explains the tasks.

- AMD EPYC 9V45 96-Core Processor, 8 CPUs, linux x64
- Load average: 5.2 at the start, 4.0 at the end
- Node 26.15.1, Bun 1.4.4, workerd 2026-07-01, Go 1.27.5, Rust 1.100.0, Zig 0.17.1, Blood 0.0.19, Python 3.12.3, Chromium 153.0.8010.12

Times are medians in milliseconds, and lower is better.

## Node

| Library             | inflate large | inflate small | deflate large 1 | deflate large 6 | deflate large 9 | deflate small 6 |
| ------------------- | ------------: | ------------: | --------------: | --------------: | --------------: | --------------: |
| **bzlib**           |           5.4 |           4.9 |            13.0 |            46.3 |            95.9 |            16.7 |
| fflate              |          28.0 |          43.8 |            74.8 |           130.6 |           191.2 |            43.1 |
| pako                |          23.6 |          17.2 |            81.9 |           185.4 |           368.5 |            84.7 |
| Compression Streams |          42.2 |          51.3 |               — |            64.4 |               — |            68.4 |
| node:zlib           |           5.7 |           3.2 |            21.4 |            60.5 |           161.0 |            17.0 |

## Bun

| Library             | inflate large | inflate small | deflate large 1 | deflate large 6 | deflate large 9 | deflate small 6 |
| ------------------- | ------------: | ------------: | --------------: | --------------: | --------------: | --------------: |
| **bzlib**           |           4.6 |           3.4 |             9.5 |            30.1 |            62.1 |            10.8 |
| fflate              |          41.9 |          22.2 |            62.2 |           106.0 |           135.5 |            25.6 |
| pako                |          16.2 |           7.5 |            46.6 |            93.6 |           239.1 |            51.8 |
| Compression Streams |           6.8 |           9.5 |               — |            66.8 |               — |            22.9 |
| node:zlib           |           5.8 |           4.4 |            10.3 |            47.6 |           104.0 |            17.2 |

## Chromium

| Library             | inflate large | inflate small | deflate large 1 | deflate large 6 | deflate large 9 | deflate small 6 |
| ------------------- | ------------: | ------------: | --------------: | --------------: | --------------: | --------------: |
| **bzlib**           |           5.9 |           5.2 |            13.2 |            46.4 |            98.7 |            15.6 |
| fflate              |          30.8 |          99.5 |            66.1 |           110.8 |           177.8 |            52.4 |
| pako                |          21.1 |          16.4 |            55.3 |           123.1 |           261.3 |            92.6 |
| Compression Streams |          15.2 |         251.8 |               — |            78.7 |               — |           276.9 |

## workerd

| Library             | inflate large | inflate small | deflate large 1 | deflate large 6 | deflate large 9 | deflate small 6 |
| ------------------- | ------------: | ------------: | --------------: | --------------: | --------------: | --------------: |
| **bzlib**           |           4.9 |           3.9 |             9.6 |            33.6 |            71.0 |            11.9 |
| fflate              |          17.9 |          14.5 |            47.1 |            92.5 |           132.9 |            26.3 |
| pako                |          17.3 |           9.6 |            53.4 |           120.0 |           256.9 |            55.5 |
| Compression Streams |           7.0 |          18.7 |               — |            63.3 |               — |            31.6 |

## Across languages

Native code, next to `bzlib` in Node.

| Library                  | inflate large | inflate small | deflate large 1 | deflate large 6 | deflate large 9 | deflate small 6 |
| ------------------------ | ------------: | ------------: | --------------: | --------------: | --------------: | --------------: |
| **bzlib** (Node)         |           5.4 |           4.9 |            13.0 |            46.3 |            95.9 |            16.7 |
| Blood std — Blood        |           1.6 |           2.4 |             7.1 |            23.3 |            47.7 |             8.1 |
| std.compress.flate — Zig |           9.1 |           3.9 |            29.6 |            76.2 |           206.4 |            13.4 |
| zlib (C) — Rust          |           9.3 |           3.6 |            26.9 |            95.2 |           231.4 |            14.5 |
| libdeflate (C) — Rust    |           2.5 |           2.1 |            12.8 |            26.5 |            62.2 |             8.5 |
| zlib-rs — Rust           |           6.7 |           3.5 |            13.0 |            46.6 |            94.2 |            11.6 |
| miniz_oxide — Rust       |           6.9 |           4.1 |            17.4 |           107.4 |           180.9 |            10.7 |
| compress/zlib — Go       |          14.8 |           5.5 |            18.8 |            32.6 |           211.4 |            12.7 |
| klauspost/compress — Go  |           6.8 |           3.2 |            15.1 |            26.2 |           187.5 |             6.8 |
| zlib — Python            |          11.7 |           3.4 |            28.0 |            87.9 |           211.0 |            15.0 |

## Output size

In KB.

| Library                    | deflate large 1 | deflate large 6 | deflate large 9 | deflate small 6 |
| -------------------------- | --------------: | --------------: | --------------: | --------------: |
| bzlib — Node               |            1178 |            1025 |             985 |             307 |
| fflate — Node              |            1186 |            1047 |            1045 |             309 |
| pako — Node                |            1224 |            1022 |            1016 |             307 |
| Compression Streams — Node |               — |            1022 |               — |             307 |
| node:zlib — Node           |            1224 |            1022 |            1016 |             307 |
| Blood std — Blood          |            1178 |            1025 |             985 |             307 |
| std.compress.flate — Zig   |            1231 |            1029 |            1018 |             306 |
| zlib (C) — Rust            |            1263 |            1020 |            1013 |             307 |
| libdeflate (C) — Rust      |            1142 |            1022 |            1008 |             306 |
| zlib-rs — Rust             |            1521 |            1025 |            1015 |             307 |
| miniz_oxide — Rust         |            1422 |            1019 |            1015 |             307 |
| compress/zlib — Go         |            1267 |            1060 |            1012 |             311 |
| klauspost/compress — Go    |            1267 |            1060 |            1012 |             310 |
| zlib — Python              |            1263 |            1020 |            1013 |             307 |
