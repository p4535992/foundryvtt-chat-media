/**
 * Classify chat media sources by their file extension.
 * @module
 */

/** Video extensions understood by the chat media player. */
const VIDEO_EXTENSIONS = new Set(["webm", "m4v", "mp4", "ogv"]);

/**
 * Extract the lowercase extension of a media path.
 * @param {string} source
 * @returns {string | undefined}
 */
function getExtension(source) {
  return /(?:\.([^.]+))?$/.exec(source)?.[1]?.toLowerCase();
}

/**
 * Check whether a source points to a supported video.
 * @param {string} source
 * @returns {boolean}
 */
export function isVideo(source) {
  return VIDEO_EXTENSIONS.has(getExtension(source) ?? "");
}

/**
 * Resolve the MIME type of a supported video source.
 * @param {string} source
 * @returns {string}
 */
export function getVideoType(source) {
  const extension = getExtension(source.toLowerCase());
  if (extension === "webm") return "video/webm";
  if (extension === "ogv") return "video/ogg";
  return "video/mp4";
}
