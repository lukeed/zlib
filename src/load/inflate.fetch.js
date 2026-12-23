export default async () => {
  let response = await fetch(new URL("./inflate.wasm", import.meta.url));
  if (!response.ok)
    throw new Error(`Cannot load inflate.wasm: ${response.status}`);
  return WebAssembly.compile(await response.arrayBuffer());
};
