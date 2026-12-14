/**
 * Compress the media queued for a chat message before it is uploaded.
 *
 * Images are re-encoded to WebP, videos to WebM and audio to Ogg Opus, every
 * conversion goes through WebCodecs, and every failure falls back to the original
 * file so the upload pipeline keeps working. Animated images become WebM only
 * when the setting asks for it.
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
const IMAGE_EXTENSIONS = [".avif", ".bmp", ".ico", ".jfif", ".jpeg", ".jpg", ".png", ".webp"];
/** Extensions transcoded to WebM: every container mediabunny can demux. */
const VIDEO_EXTENSIONS = [".3gp", ".m2ts", ".m4v", ".mkv", ".mov", ".mp4", ".mts", ".ogv", ".ts", ".webm"];
/** Extensions transcoded to Ogg Opus. */
const AUDIO_EXTENSIONS = [".aac", ".flac", ".m4a", ".mp3", ".oga", ".ogg", ".opus", ".wav", ".weba"];
/** Animated extensions that can be either kept or re-encoded as WebM. */
const ANIMATED_EXTENSIONS = [".apng", ".gif"];
/** Animated MIME types that can be either kept or re-encoded as WebM. */
const ANIMATED_TYPES = ["image/apng", "image/gif"];
/** Extensions uploaded unchanged: vector graphics and formats without a browser decoder. */
const PASSTHROUGH_EXTENSIONS = [".svg", ".tif", ".tiff"];
/** MIME types that must keep their original bytes for the same reasons. */
const PASSTHROUGH_TYPES = ["image/svg+xml", "image/tiff"];
/** MIME types used when an animated file arrives without one. */
const ANIMATION_MIME_TYPES = { ".apng": "image/apng", ".gif": "image/gif", ".webp": "image/webp" };
/** WebM codecs tried in order of preference. */
const VIDEO_CODECS = ["vp9", "vp8"];
/** Ogg audio codecs tried in order of preference. */
const AUDIO_CODECS = ["opus", "vorbis"];
/** Frame duration used when an animated image does not declare one, in seconds. */
const DEFAULT_ANIMATION_FRAME_DURATION = 0.1;
/** Vendored mediabunny build published under `scripts/tools/` by the build. */
const MEDIABUNNY_FILE = "tools/mediabunny/mediabunny.min.js";
/** Vendored jsquash adapter used when the browser cannot encode WebP itself. */
const JSQUASH_FILE = "tools/jsquash/converter.mjs";

/** Cached mediabunny module shared by every conversion. */
let mediabunnyPromise;
/** Cached jsquash adapter, loaded only when the native WebP encoder is missing. */
let jsquashPromise;

/**
 * Resolve a vendored tool that sits next to the published module bundle.
 * @param {string} file
 * @returns {string}
 */
const resolveToolUrl = (file) => new URL("./scripts/" + file, import.meta.url).href;

/**
 * Load the vendored mediabunny build.
 * @returns {Promise<typeof import("mediabunny")>}
 */
const loadMediabunny = () => {
  if (!mediabunnyPromise) mediabunnyPromise = import(resolveToolUrl(MEDIABUNNY_FILE));
  return mediabunnyPromise;
};

/**
 * Load the vendored jsquash WebP encoder.
 * @returns {Promise<{encodeWebp: (image: {data: Uint8ClampedArray, width: number, height: number}, options?: {quality?: number}) => Promise<Blob>}>}
 */
const loadJsquash = () => {
  if (!jsquashPromise) jsquashPromise = import(resolveToolUrl(JSQUASH_FILE));
  return jsquashPromise;
};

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
 * @param {{gifToVideo?: boolean}} [options] Whether animated images should become WebM videos.
 * @returns {"image" | "video" | "audio" | "animation" | "passthrough"}
 */
export const selectMediaStrategy = (file, { gifToVideo = false } = {}) => {
  const extension = getFileExtension(file?.name);
  const type = file?.type ?? "";
  const isAnimated = ANIMATED_EXTENSIONS.includes(extension) || ANIMATED_TYPES.includes(type);

  if (isAnimated) return gifToVideo ? "animation" : "passthrough";
  if (PASSTHROUGH_EXTENSIONS.includes(extension) || PASSTHROUGH_TYPES.includes(type)) return "passthrough";
  if (IMAGE_EXTENSIONS.includes(extension) || type.startsWith("image/")) return "image";
  // The MIME type wins over the extension for the containers shared by audio and video.
  if (type.startsWith("audio/")) return "audio";
  if (VIDEO_EXTENSIONS.includes(extension) || type.startsWith("video/")) return "video";
  if (AUDIO_EXTENSIONS.includes(extension)) return "audio";
  return "passthrough";
};

/**
 * Detect an animated WebP file from the flags of its `VP8X` chunk.
 *
 * Animated WebP shares the `.webp` extension with static images, so the header is
 * the only way to keep the animation instead of flattening it to a single frame.
 * @param {File} file
 * @returns {Promise<boolean>}
 */
export const isAnimatedWebp = async (file) => {
  const isWebp = getFileExtension(file?.name) === ".webp" || file?.type === "image/webp";
  if (!isWebp || typeof file.slice !== "function") return false;

  const header = new Uint8Array(await file.slice(0, 21).arrayBuffer());
  if (header.length < 21) return false;

  // RIFF header, then the `VP8X` chunk whose first payload byte holds the flags.
  const chunkId = String.fromCharCode(...header.subarray(12, 16));
  return chunkId === "VP8X" && (header[20] & 0x02) !== 0;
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
 * @returns {Promise<Blob | null>} The encoded image, or `null` when the browser cannot encode WebP.
 */
const encodeCanvasNatively = async (canvas, quality) => {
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

  return blob.type === "image/webp" ? blob : null;
};

/**
 * Encode a canvas as WebP with the vendored jsquash/libwebp build.
 * @param {OffscreenCanvas | HTMLCanvasElement} canvas
 * @param {number} quality - Quality from 0 to 100.
 * @returns {Promise<Blob>}
 */
const encodeCanvasWithJsquash = async (canvas, quality) => {
  const context = canvas.getContext("2d");
  if (!context) throw new Error("The browser did not provide a 2D canvas context.");

  const { encodeWebp } = await loadJsquash();
  return encodeWebp(context.getImageData(0, 0, canvas.width, canvas.height), { quality });
};

/**
 * Encode a canvas as WebP, preferring the encoder built into the browser.
 * @param {OffscreenCanvas | HTMLCanvasElement} canvas
 * @param {number} quality - Quality from 0 to 100.
 * @returns {Promise<Blob>}
 */
const encodeCanvasAsWebp = async (canvas, quality) => {
  const native = await encodeCanvasNatively(canvas, quality);
  if (native) return native;

  logger.debug("The browser cannot encode WebP, using the vendored jsquash encoder.");
  return encodeCanvasWithJsquash(canvas, quality);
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
  const { canEncodeVideo } = await loadMediabunny();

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
    await loadMediabunny();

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
 * Check whether this browser can play the Ogg Opus output before converting.
 * @returns {boolean}
 */
const canPlayOggAudio = () => {
  if (typeof document === "undefined" || typeof document.createElement !== "function") return true;

  const audio = document.createElement("audio");
  return typeof audio.canPlayType === "function" && audio.canPlayType('audio/ogg; codecs="opus"') !== "";
};

/**
 * Transcode an audio file to Ogg Opus through WebCodecs.
 * @param {File} file
 * @returns {Promise<File>}
 */
export const optimizeAudioToOgg = async (file) => {
  if (typeof globalThis.AudioEncoder === "undefined") {
    logger.warn("WebCodecs is unavailable; the audio is uploaded without compression.", file.name);
    return file;
  }

  if (!canPlayOggAudio()) {
    logger.warn("This browser cannot play Ogg audio; uploading the audio unchanged.", file.name);
    return file;
  }

  const {
    ALL_FORMATS,
    BlobSource,
    BufferTarget,
    Conversion,
    Input,
    OggOutputFormat,
    Output,
    QUALITY_MEDIUM,
    getFirstEncodableAudioCodec,
  } = await loadMediabunny();

  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  const track = await input.getPrimaryAudioTrack();
  if (!track) {
    logger.warn("The file has no readable audio track; uploading it unchanged.", file.name);
    return file;
  }

  const codec = await getFirstEncodableAudioCodec(AUDIO_CODECS);
  if (!codec) {
    logger.warn("No Ogg audio codec is available in this browser; uploading the audio unchanged.", file.name);
    return file;
  }

  const output = new Output({ format: new OggOutputFormat(), target: new BufferTarget() });
  const conversion = await Conversion.init({
    input,
    output,
    audio: { codec, quality: QUALITY_MEDIUM, forceTranscode: true },
    showWarnings: false,
  });

  if (!conversion.isValid) {
    logger.warn(
      "The browser cannot convert this audio; uploading it unchanged.",
      file.name,
      conversion.discardedTracks,
    );
    return file;
  }

  await conversion.execute();
  const buffer = output.target.buffer;
  if (!buffer) throw new Error("The audio conversion produced no output buffer.");

  return new File([buffer], replaceFileExtension(file.name, ".ogg"), { type: "audio/ogg" });
};

/**
 * Re-encode an animated GIF or APNG as a WebM video.
 *
 * Frames are decoded with the WebCodecs `ImageDecoder` and pushed into a
 * `CanvasSource`, so the browser only needs to support VP9 or VP8 encoding.
 * The alpha channel of the source is flattened because the encoder discards it.
 * @param {File} file
 * @param {{maxDimension?: number}} [options]
 * @returns {Promise<File>}
 */
export const optimizeAnimatedImageToWebM = async (file, { maxDimension = VIDEO_MAX_DIMENSION } = {}) => {
  const ImageDecoderImpl = globalThis.ImageDecoder;

  if (typeof ImageDecoderImpl !== "function" || typeof globalThis.VideoEncoder === "undefined") {
    logger.warn("WebCodecs is unavailable; the animated image is uploaded without compression.", file.name);
    return file;
  }

  if (file.size > MAX_VIDEO_BYTES) {
    logger.warn("The animated image is too large to be transcoded in the browser; uploading it unchanged.", {
      name: file.name,
      size: file.size,
    });
    return file;
  }

  const { BufferTarget, CanvasSource, Output, QUALITY_MEDIUM, WebMOutputFormat } = await loadMediabunny();

  const decoder = new ImageDecoderImpl({
    data: await file.arrayBuffer(),
    type: file.type || ANIMATION_MIME_TYPES[getFileExtension(file.name)] || "image/gif",
  });

  try {
    await decoder.tracks.ready;
    const track = decoder.tracks.selectedTrack;
    const frameCount = track?.frameCount ?? 0;
    if (!frameCount) {
      logger.warn("The animated image has no readable frames; uploading it unchanged.", file.name);
      return file;
    }

    const firstFrame = await decoder.decode({ frameIndex: 0 });
    const sourceWidth = firstFrame.image.displayWidth;
    const sourceHeight = firstFrame.image.displayHeight;
    firstFrame.image.close();
    if (!sourceWidth || !sourceHeight) {
      logger.warn("The animated image has no readable size; uploading it unchanged.", file.name);
      return file;
    }

    const scale = maxDimension > 0 ? Math.min(1, maxDimension / Math.max(sourceWidth, sourceHeight)) : 1;
    const width = Math.max(2, Math.round((sourceWidth * scale) / 2) * 2);
    const height = Math.max(2, Math.round((sourceHeight * scale) / 2) * 2);

    const codec = await selectVideoCodec({ width, height });
    if (!codec) {
      logger.warn("No WebM video codec is available in this browser; uploading the image unchanged.", file.name);
      return file;
    }

    const canvas = createCanvas(width, height);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("The browser did not provide a 2D canvas context.");

    const output = new Output({ format: new WebMOutputFormat(), target: new BufferTarget() });
    const source = new CanvasSource(canvas, { codec, quality: QUALITY_MEDIUM, keyFrameInterval: 1 });
    output.addVideoTrack(source, { frameRate: 30 });
    await output.start();

    let timestamp = 0;
    for (let index = 0; index < frameCount; index += 1) {
      const { image } = await decoder.decode({ frameIndex: index });
      const duration =
        image.duration && image.duration > 0 ? image.duration / 1_000_000 : DEFAULT_ANIMATION_FRAME_DURATION;

      // Clearing first keeps transparent pixels of the previous frame from showing through.
      context.clearRect(0, 0, width, height);
      context.drawImage(image, 0, 0, width, height);
      await source.add(timestamp, duration);

      timestamp += duration;
      image.close();
    }

    await output.finalize();
    const buffer = output.target.buffer;
    if (!buffer) throw new Error("The animated image conversion produced no output buffer.");

    return new File([buffer], replaceFileExtension(file.name, ".webm"), { type: "video/webm" });
  } finally {
    decoder.close();
  }
};

/**
 * Compress one queued file, falling back to the original whenever the result is unusable.
 * @param {File} file
 * @param {{gifToVideo?: boolean, image?: {quality?: number, maxDimension?: number}, video?: {maxDimension?: number}, animation?: {maxDimension?: number}}} [options]
 * @returns {Promise<File>}
 */
export const optimizeMediaFile = async (file, options = {}) => {
  const strategy = selectMediaStrategy(file, { gifToVideo: options.gifToVideo });

  // An animated WebP is an image by extension but an animation by content.
  const animatedWebp = strategy === "image" && (await isAnimatedWebp(file));
  if (animatedWebp && !options.gifToVideo) return file;

  const effectiveStrategy = animatedWebp ? "animation" : strategy;
  if (effectiveStrategy === "passthrough") return file;

  try {
    let optimized;
    if (effectiveStrategy === "image") optimized = await optimizeImageToWebP(file, options.image);
    else if (effectiveStrategy === "video") optimized = await optimizeVideoToWebM(file, options.video);
    else if (effectiveStrategy === "audio") optimized = await optimizeAudioToOgg(file);
    else optimized = await optimizeAnimatedImageToWebM(file, options.animation);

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
