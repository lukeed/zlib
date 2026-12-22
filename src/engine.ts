type Exports = {
  memory: WebAssembly.Memory;
  blood_alloc(size: number, align: number): number;
  blood_free(pointer: number, size: number): void;
};

export type Bytes = Uint8Array<ArrayBuffer>;

const KEEP = 64 * 1024 * 1024;

/**
 * One Wasm instance. It is replaced after a trap, or when its memory has grown
 * past 64 MiB.
 */
export class Engine<T> {
  #module: WebAssembly.Module;
  #exports: (Exports & T) | undefined;
  #output: Bytes | undefined;

  constructor(module: WebAssembly.Module) {
    this.#module = module;
  }

  run(
    input: Uint8Array,
    call: (exports: T, pointer: number, length: number) => number | void,
  ): { code: number; data: Bytes } {
    let wasm = (this.#exports ??= this.#start());
    let size = input.length || 1;
    try {
      let pointer = wasm.blood_alloc(size, 16) >>> 0;
      if (!pointer) throw new RangeError("Out of WebAssembly memory");
      new Uint8Array(wasm.memory.buffer).set(input, pointer);
      let code = call(wasm, pointer, input.length) ?? 0;
      wasm.blood_free(pointer, size);
      if (wasm.memory.buffer.byteLength > KEEP) this.#exports = undefined;
      return { code, data: this.#output ?? new Uint8Array() };
    } catch (error) {
      this.#exports = undefined;
      throw error;
    } finally {
      this.#output = undefined;
    }
  }

  #start() {
    let instance = new WebAssembly.Instance(this.#module, {
      env: {
        emit: (pointer: number, length: number) => {
          this.#output = new Uint8Array(
            exports.memory.buffer,
            pointer >>> 0,
            length >>> 0,
          ).slice();
        },
      },
    });
    let exports = instance.exports as Exports & T;
    return exports;
  }
}
