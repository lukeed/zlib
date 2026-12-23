export default async () => {
  let response = await fetch(new URL("./deflate.wasm", import.meta.url));
  if (!response.ok)
    throw new Error(`Cannot load deflate.wasm: ${response.status}`);
  return WebAssembly.compile(await response.arrayBuffer());
};
