import { run } from "./suite";

let read = async (path: string) =>
  new Uint8Array(await (await fetch(path)).arrayBuffer());
let load = (name: string) =>
  WebAssembly.compileStreaming(fetch(`/${name}.wasm`));

export const rows = await run({
  groups: { large: await read("/large.bin"), small: await read("/small.bin") },
  inflate: await load("inflate"),
  deflate: await load("deflate"),
  libdeflate: await load("libdeflate"),
});
