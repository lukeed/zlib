using Workerd = import "/workerd/workerd.capnp";

const config :Workerd.Config = (
  services = [
    (name = "bench", worker = (
      modules = [
        (name = "worker", esModule = embed "../out/js/worker.js"),
        (name = "./inflate.wasm", wasm = embed "../../dist/inflate.wasm"),
        (name = "./libdeflate.wasm", wasm = embed "../out/js/libdeflate.wasm"),
        (name = "./deflate.wasm", wasm = embed "../../dist/deflate.wasm"),
      ],
      compatibilityDate = "2026-06-01",
      globalOutbound = "local",
    )),
    (name = "local", network = (allow = ["private", "local"])),
  ],
  sockets = [(name = "http", address = "127.0.0.1:0", http = (), service = "bench")],
);
