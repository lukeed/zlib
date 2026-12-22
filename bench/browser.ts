import { run } from "./suite";

let names: string[] = await (await fetch("/files")).json();
let files = await Promise.all(
  names.map(
    async (_, n) =>
      new Uint8Array(await (await fetch(`/files/${n}`)).arrayBuffer()),
  ),
);
let load = (name: string) =>
  WebAssembly.compileStreaming(fetch(`/${name}.wasm`));
export const rows = await run({
  files,
  inflate: await load("inflate"),
  deflate: await load("deflate"),
});
