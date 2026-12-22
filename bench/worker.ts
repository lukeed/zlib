import deflate from "./deflate.wasm";
import inflate from "./inflate.wasm";
import { run } from "./suite";

export default {
  async fetch(request: Request) {
    let origin = new URL(request.url).searchParams.get("origin");
    let names: string[] = await (await fetch(`${origin}/files`)).json();
    let files = await Promise.all(
      names.map(
        async (_, n) =>
          new Uint8Array(
            await (await fetch(`${origin}/files/${n}`)).arrayBuffer(),
          ),
      ),
    );
    // A Worker's own clock only moves on I/O.
    let clock = async () =>
      Number(await (await fetch(`${origin}/clock`)).text());
    return Response.json(await run({ files, inflate, deflate, clock }));
  },
};
