import { join } from "node:path";

import type { Result } from "./run";

const ROOT = join(import.meta.dir, "..");
const TASKS = [
  "inflate large",
  "inflate small",
  "deflate large 1",
  "deflate large 6",
  "deflate large 9",
  "deflate small 6",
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
  "Times are medians in milliseconds, and lower is better.",
];

for (let name of Object.keys(runs)) {
  if (NATIVE.includes(name)) continue;
  lines.push("", `## ${name}`, "", ...speed([name]));
}
lines.push(
  "",
  "## Across languages",
  "",
  "Native code, next to `bzlib` in Node.",
  "",
  ...speed(NATIVE, "Node"),
  "",
  "## Output size",
  "",
  "In KB.",
  "",
  ...sizes(),
);
await Bun.write(join(ROOT, "results.md"), `${lines.join("\n")}\n`);

function speed(names: string[], base?: string): string[] {
  let rows: [string, string[]][] = [];
  let add = (label: string, name: string, library: string) =>
    rows.push([
      label,
      TASKS.map((task) => {
        let row = runs[name].find(
          (row) => row.library === library && row.task === task,
        );
        return row ? row.ms.toFixed(1) : "—";
      }),
    ]);
  if (base) add(`**bzlib** (${base})`, base, "bzlib");
  for (let name of names) {
    for (let library of new Set(runs[name]?.map((row) => row.library))) {
      let label = library === "bzlib" ? "**bzlib**" : library;
      add(base ? `${label} — ${name}` : label, name, library);
    }
  }
  return table(["Library", ...TASKS], rows);
}

function sizes(): string[] {
  let tasks = TASKS.filter((task) => task.startsWith("deflate"));
  let rows: [string, string[]][] = [];
  for (let name of ["Node", ...NATIVE]) {
    for (let library of new Set(runs[name]?.map((row) => row.library))) {
      let cells = tasks.map((task) => {
        let row = runs[name].find(
          (row) => row.library === library && row.task === task,
        );
        return row ? (row.bytes / 1000).toFixed(0) : "—";
      });
      rows.push([`${library} — ${name}`, cells]);
    }
  }
  return table(["Library", ...tasks], rows);
}

function table(head: string[], rows: [string, string[]][]): string[] {
  return [
    `| ${head.join(" | ")} |`,
    `| --- |${" ---: |".repeat(head.length - 1)}`,
    ...rows.map(([label, cells]) => `| ${label} | ${cells.join(" | ")} |`),
  ];
}
