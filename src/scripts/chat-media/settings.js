/**
 * Register, read and persist the chat media preferences.
 * @module
 */

import { MODULE_ID, translationKey } from "../constants.js";
import { logger } from "../logger.js";
import { ORIGIN_FOLDER, userCanUpload } from "./utils/utils.js";

/** Folder created below the Foundry data directory when no location is configured. */
const DEFAULT_UPLOAD_LOCATION = "uploaded-chat-media";

/**
 * Create the configured upload folder when it is still missing.
 * A client without the upload permission never browses or creates it, so the
 * ready hook stays silent for players.
 * @param {string} [uploadLocation]
 * @returns {Promise<void>}
 */
export async function createUploadFolder(uploadLocation = "") {
  const FilePickerImpl = globalThis.foundry?.applications?.apps?.FilePicker?.implementation ?? globalThis.FilePicker;
  if (!FilePickerImpl) return;
  if (!userCanUpload(true)) return;

  const location = uploadLocation || getMediaSetting("uploadLocation");
  try {
    const folderLocation = await FilePickerImpl.browse(ORIGIN_FOLDER, location);
    if (folderLocation.target === ".") await FilePickerImpl.createDirectory(ORIGIN_FOLDER, location, {});
  } catch (_error) {
    // The folder is missing when browsing it fails, so create it once.
    try {
      await FilePickerImpl.createDirectory(ORIGIN_FOLDER, location, {});
    } catch (error) {
      logger.warn("The upload folder could not be created.", error);
    }
  }
}

/**
 * Normalize the configured upload location and create its folder.
 * @param {string} newUploadLocation
 * @returns {Promise<void>}
 */
async function updateUploadLocation(newUploadLocation) {
  let location = newUploadLocation.trim();
  let shouldChangeLocation = false;

  if (!location) {
    location = DEFAULT_UPLOAD_LOCATION;
    shouldChangeLocation = true;
  }

  location = location.replace(/\s+/g, "-");
  if (newUploadLocation !== location) shouldChangeLocation = true;

  await createUploadFolder(location);
  if (shouldChangeLocation) await setMediaSetting("uploadLocation", location);
}

/**
 * Register every media preference with Foundry.
 *
 * Each preference is registered explicitly, in the order it appears in the
 * settings window, so its label, default and behaviour stay readable next to
 * the option that uses them.
 * @returns {void}
 */
export function registerMediaSettings() {
  // Upload controls.
  game.settings.register(MODULE_ID, "uploadButton", {
    name: translationKey("uploadButton"),
    hint: translationKey("uploadButtonHint"),
    type: Boolean,
    default: true,
    config: true,
    requiresReload: true,
  });

  game.settings.register(MODULE_ID, "uploadLocation", {
    name: translationKey("uploadLocation"),
    hint: translationKey("uploadLocationHint"),
    type: String,
    default: DEFAULT_UPLOAD_LOCATION,
    scope: "world",
    config: true,
    restricted: true,
    onChange: updateUploadLocation,
  });

  game.settings.register(MODULE_ID, "maxUploadSize", {
    name: translationKey("maxUploadSize"),
    hint: translationKey("maxUploadSizeHint"),
    type: Number,
    default: 5,
    scope: "world",
    config: true,
    restricted: true,
  });

  // Compression performed in the browser before the upload.
  game.settings.register(MODULE_ID, "gifToVideo", {
    name: translationKey("gifToVideo"),
    hint: translationKey("gifToVideoHint"),
    type: Boolean,
    default: true,
    config: true,
  });

  // Playback of the videos rendered in chat.
  game.settings.register(MODULE_ID, "videoAutoplay", {
    name: translationKey("videoAutoplay"),
    hint: translationKey("videoAutoplayHint"),
    type: Boolean,
    default: true,
    config: true,
  });

  game.settings.register(MODULE_ID, "videoLoop", {
    name: translationKey("videoLoop"),
    hint: translationKey("videoLoopHint"),
    type: Boolean,
    default: true,
    config: true,
  });

  game.settings.register(MODULE_ID, "videoMuted", {
    name: translationKey("videoMuted"),
    hint: translationKey("videoMutedHint"),
    type: Boolean,
    default: true,
    config: true,
  });

  game.settings.register(MODULE_ID, "videoControls", {
    name: translationKey("videoControls"),
    hint: translationKey("videoControlsHint"),
    type: Boolean,
    default: false,
    config: true,
  });
}

/**
 * Read one media preference for this client.
 * @param {string} key
 * @returns {unknown}
 */
export function getMediaSetting(key) {
  return game.settings.get(MODULE_ID, key);
}

/**
 * Persist one media preference.
 * @param {string} key
 * @param {unknown} value
 * @returns {Promise<unknown>}
 */
export function setMediaSetting(key, value) {
  return game.settings.set(MODULE_ID, key, value);
}
