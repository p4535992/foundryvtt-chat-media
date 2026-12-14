/**
 * Compress the media queued for a chat message before it is uploaded.
 *
 * Images are re-encoded to WebP with the native canvas encoder, videos are
 * transcoded to WebM through WebCodecs, and every failure falls back to the
 * original file so the upload pipeline keeps working.
 * @module
 */

import { logger } from "../../logger.js";

/** WebP quality handed to the encoder, from 0 to 100. */
export const IMAGE_QUALITY = 80;
/** Longest image side kept after resizing, in pixels. */
export const IMAGE_MAX_DIMENSION = 4096;
/** Longest video side kept after resizing, in pixels. */
export const VIDEO_MAX_DIMENSION = 1920;
/** Largest video transcoded in the browser; bigger files are uploaded unchanged. */
export const MAX_VIDEO_BYTES = 100 * 1024 * 1024;

/** Extensions converted to WebP. */
const IMAGE_EXTENSIONS = [".avif", ".bmp", ".jpeg", ".jpg", ".png", ".webp"];
/** Extensions transcoded to WebM. */
const VIDEO_EXTENSIONS = [".m4v", ".mp4", ".ogv", ".webm"];
/** Extensions uploaded unchanged: vector graphics, animations and formats without a browser decoder. */
const PASSTHROUGH_EXTENSIONS = [".apng", ".gif", ".svg", ".tif", ".tiff"];
/** MIME types that must keep their original bytes for the same reasons. */
const PASSTHROUGH_TYPES = ["image/apng", "image/gif", "image/svg+xml", "image/tiff"];
/** WebM codecs tried in order of preference. */
const VIDEO_CODECS = ["vp9", "vp8"];

/**
 * Read the lowercase extension of a file name, including the leading dot.
 * @param {string} [name]
 * @returns {string}
 */
export const getFileExtension = (name = "") => {
  const match = /\.[^./\\]+$/u.exec(name);
  return match ? match[0].toLowerCase() : "";
};

/**
 * Replace the extension of a file name.
 * @param {string} name
 * @param {string} extension
 * @returns {string}
 */
export const replaceFileExtension = (name, extension) => {
  const base = (name ?? "").replace(/\.[^./\\]+$/u, "");
  return `${base || "media"}${extension}`;
};

/**
 * Decide how a queued file is handled before the upload.
 * @param {{name?: string, type?: string}} file
 * @returns {"image" | "video" | "passthrough"}
 */
export const selectMediaStrategy = (file) => {
  const extension = getFileExtension(file?.name);
  const type = file?.type ?? "";

  if (PASSTHROUGH_EXTENSIONS.includes(extension) || PASSTHROUGH_TYPES.includes(type)) return "passthrough";
  if (IMAGE_EXTENSIONS.includes(extension) || type.startsWith("image/")) return "image";
  if (VIDEO_EXTENSIONS.includes(extension) || type.startsWith("video/")) return "video";
  return "passthrough";
};

/**
 * Create a drawing surface that works with or without `OffscreenCanvas`.
 * @param {number} width
 * @param {number} height
 * @returns {OffscreenCanvas | HTMLCanvasElement}
 */
const createCanvas = (width, height) => {
  if (typeof globalThis.OffscreenCanvas === "function") return new globalThis.OffscreenCanvas(width, height);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
};

/**
 * Decode a file into a bitmap or an image element usable by `drawImage`.
 * @param {File} file
 * @returns {Promise<ImageBitmap | HTMLImageElement>}
 */
const decodeImage = async (file) => {
  const isVector = getFileExtension(file.name) === ".svg" || file.type === "image/svg+xml";

  if (!isVector && typeof globalThis.createImageBitmap === "function") {
    try {
      return await globalThis.createImageBitmap(file);
    } catch (error) {
      logger.debug("Falling back to an image element for decoding.", error);
    }
  }

  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return image;
  } finally {
    URL.revokeObjectURL(url);
  }
};

/**
 * Read the intrinsic size of a decoded image.
 * @param {ImageBitmap | HTMLImageElement} source
 * @returns {{width: number, height: number}}
 */
const measureImage = (source) => ({
  width: source.naturalWidth || source.width || 0,
  height: source.naturalHeight || source.height || 0,
});

/**
 * Encode a canvas as WebP with the encoder built into the browser.
 * @param {OffscreenCanvas | HTMLCanvasElement} canvas
 * @param {number} quality - Quality from 0 to 100.
 * @returns {Promise<Blob>}
 */
const encodeCanvasAsWebp = async (canvas, quality) => {
  const ratio = Math.min(1, Math.max(0, quality / 100));

  const blob =
    typeof canvas.convertToBlob === "function"
      ? await canvas.convertToBlob({ type: "image/webp", quality: ratio })
      : await new Promise((resolve, reject) => {
          canvas.toBlob(
            (result) => (result ? resolve(result) : reject(new Error("The browser could not encode the image."))),
            "image/webp",
            ratio,
          );
        });

  if (blob.type !== "image/webp") throw new Error("The browser does not support WebP encoding.");

  return blob;
};

/**
 * Convert an image to WebP while keeping the alpha channel.
 * @param {File} file
 * @param {{quality?: number, maxDimension?: number}} [options]
 * @returns {Promise<File>}
 */
export const optimizeImageToWebP = async (
  file,
  { quality = IMAGE_QUALITY, maxDimension = IMAGE_MAX_DIMENSION } = {},
) => {
  const source = await decodeImage(file);

  try {
    const { width, height } = measureImage(source);
    if (!width || !height) throw new Error(`The browser could not measure the image size of ${file.name}.`);

    const scale = maxDimension > 0 ? Math.min(1, maxDimension / Math.max(width, height)) : 1;
    const targetWidth = Math.max(1, Math.round(width * scale));
    const targetHeight = Math.max(1, Math.round(height * scale));

    const canvas = createCanvas(targetWidth, targetHeight);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("The browser did not provide a 2D canvas context.");

    // No background is painted, so the alpha channel of the source survives.
    context.drawImage(source, 0, 0, targetWidth, targetHeight);
    const blob = await encodeCanvasAsWebp(canvas, quality);

    return new File([blob], replaceFileExtension(file.name, ".webp"), { type: "image/webp" });
  } finally {
    if (typeof source.close === "function") source.close();
  }
};

/**
 * Pick the first WebM video codec the browser can encode at the target size.
 * @param {{width: number, height: number}} size
 * @returns {Promise<string | null>}
 */
const selectVideoCodec = async ({ width, height }) => {
  const { canEncodeVideo } = await import("mediabunny");

  for (const codec of VIDEO_CODECS) {
    if (await canEncodeVideo(codec, { width, height })) return codec;
  }

  return null;
};

/**
 * Transcode a video to WebM through WebCodecs.
 * @param {File} file
 * @param {{maxDimension?: number}} [options]
 * @returns {Promise<File>}
 */
export const optimizeVideoToWebM = async (file, { maxDimension = VIDEO_MAX_DIMENSION } = {}) => {
  if (typeof globalThis.VideoEncoder === "undefined") {
    logger.warn("WebCodecs is unavailable; the video is uploaded without compression.", file.name);
    return file;
  }

  if (file.size > MAX_VIDEO_BYTES) {
    logger.warn("The video is too large to be transcoded in the browser; uploading it unchanged.", {
      name: file.name,
      size: file.size,
    });
    return file;
  }

  const { ALL_FORMATS, BlobSource, BufferTarget, Conversion, Input, Output, QUALITY_MEDIUM, WebMOutputFormat } =
    await import("mediabunny");

  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  const track = await input.getPrimaryVideoTrack();
  if (!track) {
    logger.warn("The video has no readable video track; uploading it unchanged.", file.name);
    return file;
  }

  const sourceWidth = await track.getDisplayWidth();
  const sourceHeight = await track.getDisplayHeight();
  const scale = maxDimension > 0 ? Math.min(1, maxDimension / Math.max(sourceWidth, sourceHeight)) : 1;
  const width = Math.max(2, Math.round((sourceWidth * scale) / 2) * 2);
  const height = Math.max(2, Math.round((sourceHeight * scale) / 2) * 2);

  const codec = await selectVideoCodec({ width, height });
  if (!codec) {
    logger.warn("No WebM video codec is available in this browser; uploading the video unchanged.", file.name);
    return file;
  }

  const output = new Output({ format: new WebMOutputFormat(), target: new BufferTarget() });
  const conversion = await Conversion.init({
    input,
    output,
    video: { codec, quality: QUALITY_MEDIUM, width, height, fit: "contain", forceTranscode: true },
    showWarnings: false,
  });

  if (!conversion.isValid) {
    logger.warn(
      "The browser cannot convert this video; uploading it unchanged.",
      file.name,
      conversion.discardedTracks,
    );
    return file;
  }

  await conversion.execute();
  const buffer = output.target.buffer;
  if (!buffer) throw new Error("The video conversion produced no output buffer.");

  return new File([buffer], replaceFileExtension(file.name, ".webm"), { type: "video/webm" });
};

/**
 * Compress one queued file, falling back to the original whenever the result is unusable.
 * @param {File} file
 * @param {{image?: {quality?: number, maxDimension?: number}, video?: {maxDimension?: number}}} [options]
 * @returns {Promise<File>}
 */
export const optimizeMediaFile = async (file, options = {}) => {
  const strategy = selectMediaStrategy(file);
  if (strategy === "passthrough") return file;

  try {
    const optimized =
      strategy === "image"
        ? await optimizeImageToWebP(file, options.image)
        : await optimizeVideoToWebM(file, options.video);

    if (!optimized || optimized.size >= file.size) {
      logger.debug("The compressed media is not smaller; keeping the original file.", {
        name: file.name,
        size: file.size,
        compressedSize: optimized?.size,
      });
      return file;
    }

    logger.debug("Compressed a queued media file.", {
      name: file.name,
      size: file.size,
      compressedSize: optimized.size,
      type: optimized.type,
    });
    return optimized;
  } catch (error) {
    logger.warn(`Could not compress ${file.name}; uploading the original file.`, error);
    return file;
  }
};
