declare module "heic-convert" {
  interface HeicConvertOptions {
    buffer: Buffer | Uint8Array | ArrayBuffer;
    format: "JPEG" | "PNG";
    quality?: number;
  }

  type HeicConvert = (
    options: HeicConvertOptions
  ) => Promise<ArrayBuffer | Uint8Array>;

  const convert: HeicConvert;
  export default convert;
}
