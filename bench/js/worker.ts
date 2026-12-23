import deflate from "./deflate.wasm";
import inflate from "./inflate.wasm";
import libdeflate from "./libdeflate.wasm";
import { run } from "./suite";

export default {
  async fetch(request: Request) {
    let origin = new URL(request.url).searchParams.get("origin");
    let read = async (path: string) =>
      new Uint8Array(await (await fetch(origin + path)).arrayBuffer());
    let groups = {
      large: await read("/large.bin"),
      small: await read("/small.bin"),
    };
    // A Worker's own clock only moves on I/O.
    let now = async () => Number(await (await fetch(`${origin}/clock`)).text());
    return Response.json(
      await run({ groups, inflate, deflate, libdeflate, now }),
    );
  },
};
