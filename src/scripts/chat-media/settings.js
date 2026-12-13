/**
 * Register the upload and video preferences for chat media.
 * @module
 */

import { MODULE_ID, translationKey } from "../constants.js";
import { ORIGIN_FOLDER } from "./utils/Utils.js";

/** Module-scoped setting keys for chat media. */
export const MEDIA_SETTING_KEYS = Object.freeze({
  uploadButton: "uploadButton",
  uploadLocation: "uploadLocation",
  videoAutoplay: "videoAutoplay",
  videoLoop: "videoLoop",
  videoMuted: "videoMuted",
  videoControls: "videoControls",
});

/** Folder created below the Foundry data directory when no location is configured. */
const DEFAULT_UPLOAD_LOCATION = "uploaded-chat-media";

/**
 * Create the configured upload folder when it is still missing.
 * @param {string} [uploadLocation]
 * @returns {Promise<void>}
 */
export async function createUploadFolder(uploadLocation = "") {
  const FilePickerImpl = globalThis.foundry?.applications?.apps?.FilePicker?.implementation ?? globalThis.FilePicker;
  if (!FilePickerImpl) return;

  const location = uploadLocation || getMediaSetting(MEDIA_SETTING_KEYS.uploadLocation);
  try {
    const folderLocation = await FilePickerImpl.browse(ORIGIN_FOLDER, location);
    if (folderLocation.target === ".") await FilePickerImpl.createDirectory(ORIGIN_FOLDER, location, {});
  } catch (_error) {
    await FilePickerImpl.createDirectory(ORIGIN_FOLDER, location, {});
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
  if (shouldChangeLocation) await setMediaSetting(MEDIA_SETTING_KEYS.uploadLocation, location);
}

/**
 * Build the registered definitions for the media preferences.
 * @returns {{key: string, options: Record<string, unknown>}[]}
 */
export function getMediaSettings() {
  return [
    {
      key: MEDIA_SETTING_KEYS.uploadButton,
      options: {
        name: translationKey("uploadButton"),
        hint: translationKey("uploadButtonHint"),
        type: Boolean,
        default: true,
        config: true,
        requiresReload: true,
      },
    },
    {
      key: MEDIA_SETTING_KEYS.uploadLocation,
      options: {
        name: translationKey("uploadLocation"),
        hint: translationKey("uploadLocationHint"),
        type: String,
        default: DEFAULT_UPLOAD_LOCATION,
        scope: "world",
        config: true,
        restricted: true,
        onChange: updateUploadLocation,
      },
    },
    {
      key: MEDIA_SETTING_KEYS.videoAutoplay,
      options: {
        name: translationKey("videoAutoplay"),
        hint: translationKey("videoAutoplayHint"),
        type: Boolean,
        default: true,
        config: true,
      },
    },
    {
      key: MEDIA_SETTING_KEYS.videoLoop,
      options: {
        name: translationKey("videoLoop"),
        hint: translationKey("videoLoopHint"),
        type: Boolean,
        default: true,
        config: true,
      },
    },
    {
      key: MEDIA_SETTING_KEYS.videoMuted,
      options: {
        name: translationKey("videoMuted"),
        hint: translationKey("videoMutedHint"),
        type: Boolean,
        default: true,
        config: true,
      },
    },
    {
      key: MEDIA_SETTING_KEYS.videoControls,
      options: {
        name: translationKey("videoControls"),
        hint: translationKey("videoControlsHint"),
        type: Boolean,
        default: false,
        config: true,
      },
    },
  ];
}

/**
 * Register every media preference with Foundry.
 * @returns {void}
 */
export function registerMediaSettings() {
  for (const { key, options } of getMediaSettings()) game.settings.register(MODULE_ID, key, options);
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
