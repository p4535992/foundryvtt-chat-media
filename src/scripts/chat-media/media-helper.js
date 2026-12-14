/**
 * Classify chat media sources and describe their playback preferences.
 * @module
 */

import { getMediaSetting } from "./settings.js";

/** Video extensions understood by the chat media player. */
const VIDEO_EXTENSIONS = new Set(["webm", "m4v", "mp4", "ogv"]);

/**
 * Extract the lowercase extension of a media path, ignoring query strings and fragments.
 * @param {string} source
 * @returns {string | undefined}
 */
function getExtension(source) {
  const path = source.split(/[?#]/u)[0];
  return /(?:\.([^.]+))?$/.exec(path)?.[1]?.toLowerCase();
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

/**
 * Read the video playback preferences of this client.
 * @returns {{autoplay: boolean, loop: boolean, muted: boolean, controls: boolean}}
 */
export function getVideoSettings() {
  return {
    autoplay: getMediaSetting("videoAutoplay"),
    loop: getMediaSetting("videoLoop"),
    muted: getMediaSetting("videoMuted"),
    controls: getMediaSetting("videoControls"),
  };
}

/**
 * Build the video attributes that apply the playback preferences.
 * @param {{autoplay?: boolean, loop?: boolean, muted?: boolean, controls?: boolean}} [settings] Preferences to render.
 * @returns {string} Attributes ready to be interpolated into a `<video>` tag.
 */
export function videoAttributes(settings = getVideoSettings()) {
  return `${settings.autoplay ? " autoplay" : ""}${settings.loop ? " loop" : ""}${settings.muted ? " muted" : ""}${
    settings.controls ? " controls" : ""
  }`;
}
