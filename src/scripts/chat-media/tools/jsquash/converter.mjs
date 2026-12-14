/**
 * WebP encoder adapter over the vendored jsquash/libwebp WebAssembly build.
 *
 * The codec files in `codec/enc/` are copied verbatim from `@jsquash/webp` by
 * `npm run tools:update`. This adapter replaces the package entry point because
 * `@jsquash/webp/encode.js` imports the bare specifier `wasm-feature-detect`,
 * which Foundry cannot resolve, and because the binary path is passed explicitly
 * so the module works over any static route and MIME type.
 * @module
 */

import createEncoder from "./codec/enc/webp_enc.js";
import { defaultOptions } from "./meta.js";

/** Encoder binary, fetched once and reused. */
let wasmBinaryPromise;

/** Instantiated encoder module. */
let encoderPromise;

/**
 * Fetch the vendored encoder binary that sits next to this module.
 * @returns {Promise<ArrayBuffer>}
 */
const readWasmBinary = () => {
  wasmBinaryPromise ??= fetch(new URL("./codec/enc/webp_enc.wasm", import.meta.url)).then(async (response) => {
    if (!response.ok) throw new Error(`The WebP encoder binary is not available (HTTP ${response.status}).`);
    return response.arrayBuffer();
  });
  return wasmBinaryPromise;
};

/**
 * Encode RGBA pixels as a WebP image.
 * @param {{data: Uint8ClampedArray, width: number, height: number}} image
 * @param {{quality?: number}} [options] Encoder quality from 0 to 100.
 * @returns {Promise<Blob>}
 */
export const encodeWebp = async (image, { quality = 80 } = {}) => {
  if (!encoderPromise) {
    encoderPromise = readWasmBinary().then((wasmBinary) => createEncoder({ wasmBinary, noInitialRun: true }));
  }

  const encoder = await encoderPromise;
  const buffer = encoder.encode(image.data, image.width, image.height, { ...defaultOptions, quality });
  if (!buffer) throw new Error("The WebP encoder returned no data.");

  return new Blob([buffer], { type: "image/webp" });
};
