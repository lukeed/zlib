declare module "#inflate" {
  export default function load():
    WebAssembly.Module | Promise<WebAssembly.Module>;
}

declare module "#deflate" {
  export default function load():
    WebAssembly.Module | Promise<WebAssembly.Module>;
}
