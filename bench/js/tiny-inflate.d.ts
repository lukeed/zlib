declare module "tiny-inflate" {
  export default function inflate(
    data: Uint8Array,
    output: Uint8Array<ArrayBuffer>,
  ): Uint8Array<ArrayBuffer>;
}
