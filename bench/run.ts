import { join } from "node:path";
import { chromium } from "playwright-core";

import { run } from "./suite";

import type { Row } from "./suite";

const DIST = join(import.meta.dir, "../dist");
const PLAYWRIGHT = join(import.meta.dir, "node_modules/playwright-core");

/** Pinned files, so results compare across checkouts. */
const FILES = {
  "TypeScript types": join(PLAYWRIGHT, "types/protocol.d.ts"),
  "JavaScript source": join(PLAYWRIGHT, "lib/coreBundle.js"),
  "WebAssembly binary": join(PLAYWRIGHT, "lib/webp_codec.wasm"),
  JSON: join(PLAYWRIGHT, "browsers.json"),
};

let paths = Object.values(FILES);
let build = await Bun.build({
  entrypoints: [
    join(import.meta.dir, "browser.ts"),
    join(import.meta.dir, "worker.ts"),
  ],
  outdir: join(import.meta.dir, "out"),
  external: ["*.wasm"],
});
if (!build.success) throw new AggregateError(build.logs);

using server = Bun.serve({
  port: 0,
  async fetch(request) {
    let { pathname } = new URL(request.url);
    if (pathname === "/")
      return new Response("", { headers: { "content-type": "text/html" } });
    if (pathname === "/clock") return new Response(String(performance.now()));
    if (pathname === "/files") return Response.json(Object.keys(FILES));
    if (pathname.startsWith("/files/"))
      return new Response(Bun.file(paths[Number(pathname.slice(7))]));
    if (pathname.endsWith(".wasm"))
      return new Response(Bun.file(join(DIST, pathname)));
    return new Response(Bun.file(join(import.meta.dir, "out", pathname)));
  },
});

let files = await Promise.all(paths.map((path) => Bun.file(path).bytes()));
let load = async (name: string) =>
  WebAssembly.compile(await Bun.file(join(DIST, `${name}.wasm`)).arrayBuffer());

print(
  "Bun",
  await run({
    files,
    inflate: await load("inflate"),
    deflate: await load("deflate"),
  }),
);
print("Chromium", await browser());
print("workerd", await worker());

async function browser(): Promise<Row[]> {
  let instance = await chromium.launch();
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
  let child = Bun.spawn(
    ["bun", "x", "workerd", "serve", "worker.capnp", "--control-fd=1"],
    { cwd: import.meta.dir, stdout: "pipe", stderr: "inherit" },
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

function print(name: string, rows: Row[]) {
  let libraries = [...new Set(rows.map((row) => row.library))];
  console.log(
    `\n### ${name}\n\n| Task | ${libraries.join(" | ")} |\n| --- |${" ---: |".repeat(libraries.length)}`,
  );
  for (let task of new Set(rows.map((row) => row.task))) {
    let cells = libraries.map((library) => {
      let row = rows.find(
        (row) => row.task === task && row.library === library,
      )!;
      return `${row.ms.toFixed(1)} ms${row.bytes ? ` (${Math.round(row.bytes / 1024)} KB)` : ""}`;
    });
    console.log(`| ${task} | ${cells.join(" | ")} |`);
  }
}
