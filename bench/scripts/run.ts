import { cpus, loadavg } from "node:os";
import { join } from "node:path";
import { $ } from "bun";
import { chromium } from "playwright-core";

import type { Row } from "../js/suite";

export type Result = {
  machine: string;
  load: number[];
  versions: Record<string, string>;
  runs: Record<string, Row[]>;
};

const ROOT = join(import.meta.dir, "..");
const DATA = join(ROOT, "out/data");
const ROUNDS = 3;

$.cwd(ROOT);

let version = async (command: string[], pattern = /\d+\.\d+[\w.+-]*/) =>
  pattern.exec(await $`${command} 2>&1`.text())?.[0] ?? "unknown";

let output: Result = {
  machine: `${cpus()[0].model.trim()}, ${cpus().length} CPUs, ${process.platform} ${process.arch}`,
  load: [loadavg()[0]],
  versions: {
    Node: await version(["node", "--version"]),
    Bun: Bun.version,
    workerd: await version(["bun", "x", "workerd", "--version"], /[\d-]{10}/),
    Go: await version(["go", "version"]),
    Rust: await version(["rustc", "--version"]),
    Zig: await version(["zig", "version"]),
    Blood: await version(["blood", "--version"]),
    Python: await version(["python3", "--version"]),
  },
  runs: {},
};

// One at a time, so that programs do not compete.
let only = process.argv.slice(2);
let jobs: Record<string, () => Promise<Row[]>> = {
  Node: () => $`node out/js/server.js`.json(),
  Bun: () => $`bun out/js/server.js`.json(),
  Chromium: browser,
  workerd: worker,
  Blood: async () => table("Blood std", await $`out/bin/blood ${DATA}`.text()),
  Zig: async () =>
    table("std.compress.flate", await $`out/bin/zig ${DATA}`.text()),
  Rust: () => $`out/bin/rust ${DATA}`.json(),
  Go: () => $`out/bin/go ${DATA}`.json(),
  Python: () => $`python3 python/main.py ${DATA}`.json(),
};
// Other work on the machine can slow one round, so keep the best of three.
for (let round = 1; round <= ROUNDS; round++) {
  for (let [name, job] of Object.entries(jobs)) {
    if (only.length && !only.includes(name)) continue;
    let start = performance.now();
    let rows = await job();
    let best = (output.runs[name] ??= rows);
    for (let [n, row] of rows.entries()) if (row.ms < best[n].ms) best[n] = row;
    let seconds = ((performance.now() - start) / 1000).toFixed(1);
    console.log(`${name} ${round}/${ROUNDS}: ${seconds}s`);
  }
}
output.load.push(loadavg()[0]);
await Bun.write(
  join(ROOT, "out/results.json"),
  JSON.stringify(output, null, 2),
);

function table(library: string, text: string): Row[] {
  return text
    .trim()
    .split("\n")
    .map((line) => {
      let [task, ns, bytes] = line.split("\t");
      return { library, task, ms: Number(ns) / 1e6, bytes: Number(bytes) };
    });
}

function serve() {
  return Bun.serve({
    port: 0,
    fetch(request) {
      let { pathname } = new URL(request.url);
      if (pathname === "/")
        return new Response("", { headers: { "content-type": "text/html" } });
      if (pathname === "/clock") return new Response(String(performance.now()));
      let folder = ["/inflate.wasm", "/deflate.wasm"].includes(pathname)
        ? "../dist"
        : pathname.endsWith(".bin")
          ? "out/data"
          : "out/js";
      return new Response(Bun.file(join(ROOT, folder, pathname)));
    },
  });
}

async function browser(): Promise<Row[]> {
  using server = serve();
  let instance = await chromium.launch();
  output.versions.Chromium = instance.version();
  try {
    let page = await instance.newPage();
    await page.goto(server.url.href);
    return await page.evaluate<Row[]>(
      `import("/browser.js").then((module) => module.rows)`,
    );
  } finally {
    await instance.close();
  }
}

async function worker(): Promise<Row[]> {
  using server = serve();
  let child = Bun.spawn(
    ["bun", "x", "workerd", "serve", "worker.capnp", "--control-fd=1"],
    { cwd: join(ROOT, "js"), stdout: "pipe", stderr: "inherit" },
  );
  try {
    for await (let chunk of child.stdout) {
      let port = /"port":\s*(\d+)/.exec(new TextDecoder().decode(chunk))?.[1];
      if (!port) continue;
      let response = await fetch(
        `http://127.0.0.1:${port}/?origin=${server.url.origin}`,
      );
      if (!response.ok) throw new Error(await response.text());
      return await response.json();
    }
    throw new Error("workerd did not start");
  } finally {
    child.kill();
  }
}
