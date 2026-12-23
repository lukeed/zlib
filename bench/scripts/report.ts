import { join } from "node:path";

import type { Result } from "./run";

const ROOT = join(import.meta.dir, "..");
const NAME = "@lukeed/zlib";
const ZLIB = [
  "zlib inflate large",
  "zlib inflate small",
  "zlib deflate large 1",
  "zlib deflate large 6",
  "zlib deflate large 9",
  "zlib deflate small 6",
];
const RAW = [
  "raw inflate large",
  "raw inflate small",
  "raw deflate large 6",
  "raw deflate small 6",
];
const NATIVE = ["Blood", "Zig", "Rust", "Go", "Python"];

let { machine, load, versions, runs }: Result = await Bun.file(
  join(ROOT, "out/results.json"),
).json();
let lines = [
  "# Results",
  "",
  "Made by `bun run all`. Don't edit this file. The [readme](readme.md) explains the tasks.",
  "",
  `- ${machine}`,
  `- Load average: ${load.map((value) => value.toFixed(1)).join(" at the start, ")} at the end`,
  `- ${Object.entries(versions)
    .map((pair) => pair.join(" "))
    .join(", ")}`,
  "",
  "Times are medians, and lower is better.",
];

for (let name of Object.keys(runs))
  if (!NATIVE.includes(name)) lines.push("", `## ${name}`, ...both([name]));
lines.push(
  "",
  "## Across languages",
  "",
  "Native code, next to `@lukeed/zlib` in Node.",
  ...both(NATIVE, "Node"),
  "",
  "## Output size",
  "",
  "For zlib. A raw stream is 6 bytes smaller for each input.",
  "",
  ...sizes(),
);
await Bun.write(join(ROOT, "results.md"), `${lines.join("\n")}\n`);

function both(names: string[], base?: string): string[] {
  return [
    "",
    "### Raw DEFLATE",
    "",
    ...speed(RAW, names, base),
    "",
    "### zlib",
    "",
    ...speed(ZLIB, names, base),
  ];
}

function speed(tasks: string[], names: string[], base?: string): string[] {
  let rows: [string, string[]][] = [];
  let add = (label: string, name: string, library: string) =>
    rows.push([
      label,
      tasks.map((task) => {
        let row = runs[name].find(
          (row) => row.library === library && row.task === task,
        );
        return row ? `${row.ms.toFixed(1)} ms` : "—";
      }),
    ]);
  if (base) add(`${NAME} — ${base}`, base, NAME);
  for (let name of names) {
    for (let library of new Set(runs[name]?.map((row) => row.library))) {
      add(base ? `${library} — ${name}` : library, name, library);
    }
  }
  return table(["Library", ...tasks.map(short)], rows);
}

function sizes(): string[] {
  let tasks = ZLIB.filter((task) => task.includes("deflate"));
  let rows: [string, string[]][] = [];
  for (let name of ["Node", ...NATIVE]) {
    for (let library of new Set(runs[name]?.map((row) => row.library))) {
      let cells = tasks.map((task) => {
        let row = runs[name].find(
          (row) => row.library === library && row.task === task,
        );
        return row ? `${(row.bytes / 1000).toFixed(0)} KB` : "—";
      });
      rows.push([`${library} — ${name}`, cells]);
    }
  }
  return table(["Library", ...tasks.map(short)], rows);
}

function table(head: string[], rows: [string, string[]][]): string[] {
  let used = rows.filter(([, cells]) => cells.some((cell) => cell !== "—"));
  return [
    `| ${head.join(" | ")} |`,
    `| --- |${" ---: |".repeat(head.length - 1)}`,
    ...used.map(([label, cells]) => {
      let bold = label.startsWith(NAME);
      let row = [label, ...cells].map((cell) => (bold ? `**${cell}**` : cell));
      return `| ${row.join(" | ")} |`;
    }),
  ];
}

/** Drops the format, which the heading has. */
function short(task: string): string {
  return task.slice(task.indexOf(" ") + 1);
}
