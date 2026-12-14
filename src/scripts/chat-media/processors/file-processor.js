/**
 * Compress, upload and queue the media chosen for a chat message.
 * @module
 */

import { ORIGIN_FOLDER, randomString, i18n, i18nFormat, userCanUpload } from "../utils/utils.js";
import { getFileExtension, optimizeMediaFile } from "./media-optimizer.js";
import { getUploadingStates } from "../components/loader.js";
import { logger } from "../../logger.js";
import { getMediaSetting } from "../settings.js";
import { videoAttributes } from "../media-helper.js";

const RESTRICTED_DOMAINS = ["static.wikia"];

/** A paste or drop queues one media at a time; extra payload entries are ignored. */
const PAYLOAD_MEDIA_LIMIT = 1;

/** Use the response type because a signed image URL may have no extension. */
const MEDIA_EXTENSIONS = new Map([
  ["image/apng", "apng"],
  ["image/avif", "avif"],
  ["image/bmp", "bmp"],
  ["image/gif", "gif"],
  ["image/jpeg", "jpeg"],
  ["image/jpg", "jpg"],
  ["image/png", "png"],
  ["image/svg+xml", "svg"],
  ["image/tiff", "tiff"],
  ["image/webp", "webp"],
  ["video/mp4", "mp4"],
  ["video/ogg", "ogv"],
  ["video/webm", "webm"],
  ["video/x-m4v", "m4v"],
]);

/** Parser reused to read HTML pasted into the chat. */
let domParser;

/**
 * Resolve the HTML parser on first use so importing the module needs no DOM.
 * @returns {DOMParser}
 */
const getDomParser = () => (domParser ??= new DOMParser());

let imageQueue = [];

/**
 * Check whether a file is a supported image.
 * @param {File} file
 * @returns {boolean}
 */
const isFileImage = (file) => {
  const name = file.name || "";
  const extension = name.substring(name.lastIndexOf(".")).toLowerCase();

  const imageExtensions = [".apng", ".avif", ".bmp", ".gif", ".jpeg", ".jpg", ".png", ".svg", ".tiff", ".webp"];
  return imageExtensions.includes(extension);
};

/**
 * Check whether a file is a supported video.
 * @param {File} file
 * @returns {boolean}
 */
const isFileVideo = (file) => {
  const name = file.name || "";
  const extension = name.substring(name.lastIndexOf(".")).toLowerCase();

  const videoExtensions = [".webm", ".m4v", ".mp4", ".ogv"];
  return videoExtensions.includes(extension);
};

/**
 * Check whether a file is a supported audio file.
 * @param {File} file
 * @returns {boolean}
 */
const isFileAudio = (file) => {
  const name = file.name || "";
  const extension = name.substring(name.lastIndexOf(".")).toLowerCase();

  const audioExtensions = [".aac", ".flac", ".m4a", ".mp3", ".oga", ".ogg", ".opus", ".wav", ".weba"];
  return audioExtensions.includes(extension) || Boolean(file.type && file.type.startsWith("audio/"));
};

const isAllowedFile = (file) => {
  return isFileImage(file) || isFileVideo(file) || isFileAudio(file);
};

/**
 * Find the queued preview of one media entry without building a CSS selector from its id.
 * @param {HTMLElement} root
 * @param {string} id
 * @returns {HTMLElement | undefined}
 */
const findPreview = (root, id) =>
  [...root.querySelectorAll(".chat-media-upload-area-image")].find((element) => element.id === id);

/**
 * Build the preview element from its markup.
 * @param {string} html
 * @returns {HTMLElement | null}
 */
const mediaPreviewElement = (html) => {
  const template = document.createElement("template");
  template.innerHTML = html;
  return template.content.firstElementChild;
};

/**
 * Build the preview shown in the upload area for one queued media file.
 * @param {{imageSrc: string, id: string, type?: string}} mediaProps
 * @returns {HTMLElement | null}
 */
const createMediaPreview = ({ imageSrc, id, type }) => {
  const isVideo = type && type.startsWith("video/");
  const isAudio = type && type.startsWith("audio/");

  if (isAudio) {
    return mediaPreviewElement(
      `<div id="${id}" class="chat-media-upload-area-image">
                <i class="chat-media-remove-image-icon fa-regular fa-circle-xmark"></i>
                <audio class="chat-media-audio-preview" data-src="${imageSrc}" src="${imageSrc}" controls preload="metadata">
                    <source src="${imageSrc}" type="${type}">
                </audio>
            </div>`,
    );
  }

  if (isVideo) {
    const attributes = videoAttributes();

    return mediaPreviewElement(
      `<div id="${id}" class="chat-media-upload-area-image">
                <i class="chat-media-remove-image-icon fa-regular fa-circle-xmark"></i>
                <video class="chat-media-image-preview" data-src="${imageSrc}" src="${imageSrc}"${attributes}>
                    <source src="${imageSrc}" type="${type}">
                </video>
            </div>`,
    );
  } else {
    return mediaPreviewElement(
      `<div id="${id}" class="chat-media-upload-area-image">
                <i class="chat-media-remove-image-icon fa-regular fa-circle-xmark"></i>
                <img class="chat-media-image-preview" data-src="${imageSrc}" src="${imageSrc}" alt="${i18n(
                  "unableToLoadImage",
                )}"/>
            </div>`,
    );
  }
};

const addEventToRemoveButton = (removeButton, saveValue, uploadArea) => {
  const removeEventHandler = () => {
    const image = findPreview(uploadArea, saveValue.id);
    image?.remove();
    imageQueue = imageQueue.filter((imgData) => saveValue.id !== imgData.id);

    if (imageQueue.length) return;
    uploadArea.classList.add("hidden");
  };
  removeButton?.addEventListener("click", removeEventHandler);
};

/**
 * Pick an extension for a file that arrived without one.
 * @param {string} [type]
 * @returns {string}
 */
const fallbackExtension = (type = "") => {
  if (type.startsWith("video/")) return ".mp4";
  if (type.startsWith("audio/")) return ".ogg";
  return ".jpeg";
};

/** Bytes allowed by the configured upload limit; zero disables the limit. */
const getMaxUploadBytes = () => {
  const limit = Number(getMediaSetting("maxUploadSize")) || 0;
  return limit > 0 ? limit * 1024 * 1024 : 0;
};

/**
 * Check whether a media fits the configured upload limit.
 * @param {number} size
 * @param {number} maxBytes - Zero disables the limit.
 * @returns {boolean}
 */
export const isWithinUploadLimit = (size, maxBytes) => !maxBytes || size <= maxBytes;

/**
 * Render a byte count for the upload notifications.
 * @param {number} bytes
 * @returns {string}
 */
const formatBytes = (bytes) => {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} kB`;
  return `${Math.round((bytes / (1024 * 1024)) * 10) / 10} MB`;
};

const uploadFile = async (saveValue) => {
  try {
    const optimized = await optimizeMediaFile(saveValue.file, { gifToVideo: getMediaSetting("gifToVideo") });
    const maxBytes = getMaxUploadBytes();

    if (!isWithinUploadLimit(optimized.size, maxBytes)) {
      logger.warn("The media exceeds the configured upload limit and is not uploaded.", {
        name: optimized.name,
        size: optimized.size,
        maxBytes,
      });
      ui.notifications?.warn(
        i18nFormat("uploadTooLarge", {
          name: optimized.name,
          size: formatBytes(optimized.size),
          limit: formatBytes(maxBytes),
        }),
      );
      return null;
    }

    if (!isWithinUploadLimit(saveValue.file.size, maxBytes)) {
      logger.debug("The compression brought the media under the upload limit.", {
        name: optimized.name,
        originalSize: saveValue.file.size,
        size: optimized.size,
        maxBytes,
      });
      ui.notifications?.info(
        i18nFormat("uploadReduced", {
          name: optimized.name,
          original: formatBytes(saveValue.file.size),
          size: formatBytes(optimized.size),
          limit: formatBytes(maxBytes),
        }),
      );
    }

    const extension = getFileExtension(optimized.name) || fallbackExtension(optimized.type);
    const fileToUpload = new File([optimized], `${saveValue.id}${extension}`, { type: optimized.type });

    const uploadLocation = getMediaSetting("uploadLocation");

    const FilePickerImpl = foundry.applications?.apps?.FilePicker?.implementation || FilePicker;
    const fileLocation = await FilePickerImpl.upload(
      ORIGIN_FOLDER,
      uploadLocation,
      fileToUpload,
      {},
      { notify: false },
    );

    if (!fileLocation || !fileLocation.path) return saveValue.imageSrc;

    // The preview and the chat message must describe the file that was actually stored.
    saveValue.type = optimized.type;
    saveValue.name = optimized.name;
    return fileLocation.path;
  } catch (e) {
    logger.error("Could not upload the media file.", e);
    return saveValue.imageSrc;
  }
};

/**
 * Turn a browser-only or external image source into a file for the normal upload pipeline.
 * Keep existing Foundry URLs and fall back to the link if the host blocks the download.
 * @param {string} source
 * @param {string} id
 * @returns {Promise<File | null>}
 */
const fetchMediaFile = async (source, id) => {
  try {
    const url = new URL(source);
    if (url.protocol === "http:" || url.protocol === "https:") {
      if (url.origin === globalThis.location?.origin || url.username || url.password) return null;
    } else if (url.protocol !== "blob:" && url.protocol !== "data:") {
      return null;
    }

    const response = await fetch(source, {
      credentials: "omit",
      referrerPolicy: "no-referrer",
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) return null;
    const type = response.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
    const extension = MEDIA_EXTENSIONS.get(type);
    if (!extension) return null;

    const blob = await response.blob();
    return blob.size ? new File([blob], `${id}.${extension}`, { type }) : null;
  } catch {
    logger.debug("Could not fetch the pasted or dropped media. Keeping the original link.");
    return null;
  }
};

/**
 * Read image URLs from the HTML flavor of a paste or drop payload.
 * @param {DataTransfer} payload
 * @returns {string[] | null}
 */
const extractUrlFromEventData = (payload) => {
  try {
    const html = payload.getData("text/html");
    if (!html) return null;

    const images = getDomParser().parseFromString(html, "text/html").querySelectorAll("img");
    if (!images || !images.length) return null;

    const imageUrls = [...images].map((img) => img.src);
    const imagesContainRestrictedDomains = imageUrls.some((iu) => RESTRICTED_DOMAINS.some((rd) => iu.includes(rd)));
    return imagesContainRestrictedDomains ? null : imageUrls;
  } catch (error) {
    logger.debug("Could not read image URLs from the payload.", error);
    return null;
  }
};

/**
 * Read the supported files from a paste or drop payload.
 * @param {DataTransfer} payload
 * @returns {File[]}
 */
const extractFilesFromEventData = (payload) => {
  logger.debug("Extracting files from the paste or drop payload.", payload);

  if (payload.files?.length) return Array.from(payload.files).filter(isAllowedFile);

  if (!payload.items) {
    logger.debug("The payload has no items.");
    return [];
  }

  const items = payload.items;
  logger.debug("Payload items received.", items, items.length);
  const files = [];

  try {
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      logger.debug("Inspecting a payload item.", item, item.kind, item.type);

      if (item.kind !== "file") {
        logger.debug("Skipping a payload item that is not a file.");
        continue;
      }

      const file = item.getAsFile();
      logger.debug("File read from the payload item.", file);

      if (!file) {
        logger.debug("The payload item did not expose a file.");
        continue;
      }

      if (!isAllowedFile(file)) {
        logger.debug("Skipping an unsupported file type.");
        continue;
      }

      files.push(file);
    }
  } catch (error) {
    logger.error("Could not read the files from the paste or drop payload.", error);
  }

  logger.debug("Files collected from the payload.", files);
  return files;
};

/**
 * Check whether the HTML flavor of a payload carries images and no visible text.
 * A payload that also carries text belongs to the editor, which renders it natively.
 * @param {DataTransfer} payload
 * @returns {boolean}
 */
const isImageOnlyHtml = (payload) => {
  try {
    const html = payload.getData("text/html");
    if (!html) return false;

    const body = getDomParser().parseFromString(html, "text/html").body;
    if (!body?.querySelector("img")) return false;

    return body.textContent.replace(/[\s\u00a0]+/gu, "") === "";
  } catch (error) {
    logger.debug("Could not inspect the HTML flavor of the payload.", error);
    return false;
  }
};

/**
 * Check whether a paste or drop payload carries media this module handles.
 * Foundry 14 uploads pasted and dropped images on its own, so the caller must
 * claim the event before the chat editor sees it.
 * @param {DataTransfer | DataTransferItemList} [eventData]
 * @returns {boolean}
 */
export const payloadCarriesMedia = (eventData) => {
  if (!eventData) return false;

  return extractFilesFromEventData(eventData).length > 0 || isImageOnlyHtml(eventData);
};

/** Matches a source that already carries a scheme. */
const ABSOLUTE_SOURCE = /^[a-z][a-z0-9+.-]*:/iu;

/**
 * Rewrite an absolute source that points to this Foundry instance as a root-relative path.
 * Every client resolves the path against its own host, while the absolute URL only
 * resolves for the client that produced it.
 * @param {string} source
 * @returns {string}
 */
export const normalizeMediaSource = (source) => {
  if (typeof source !== "string" || !ABSOLUTE_SOURCE.test(source)) return source;

  try {
    const url = new URL(source);
    const origin = globalThis.location?.origin;
    if (!origin || url.origin !== origin) return source;
    if (url.protocol !== "http:" && url.protocol !== "https:") return source;

    return `${url.pathname}${url.search}`;
  } catch {
    return source;
  }
};

const addImageToQueue = async (saveValue, sidebar) => {
  const uploadingStates = getUploadingStates(sidebar);

  uploadingStates.on();
  try {
    const uploadArea = sidebar.querySelector("#chat-media-chat-upload-area");
    if (!uploadArea) return;

    if (!saveValue.file && userCanUpload(true)) {
      const file = await fetchMediaFile(saveValue.imageSrc, saveValue.id);
      if (file) {
        saveValue.file = file;
        saveValue.type = file.type;
      }
    }

    if (saveValue.file) {
      if (!userCanUpload()) return;
      const uploadedSrc = await uploadFile(saveValue);
      if (!uploadedSrc) return;
      saveValue.imageSrc = uploadedSrc;
    }

    // A same-origin absolute URL only resolves on the client that pasted it.
    saveValue.imageSrc = normalizeMediaSource(saveValue.imageSrc);

    const imagePreview = createMediaPreview(saveValue);
    if (!imagePreview) return;

    uploadArea.classList.remove("hidden");
    uploadArea.append(imagePreview);
    imageQueue.push(saveValue);

    const removeButton = imagePreview.querySelector(".chat-media-remove-image-icon");
    addEventToRemoveButton(removeButton, saveValue, uploadArea);
  } finally {
    uploadingStates.off();
  }
};

const filesFileReaderHandler = (file, sidebar) => async (evt) => {
  const imageSrc = evt.target?.result;
  const saveValue = { type: file.type, name: file.name, imageSrc: imageSrc, id: randomString(), file: file };
  await addImageToQueue(saveValue, sidebar);
};

/**
 * Queue every supported file selected by the user.
 * @param {FileList | File[]} files
 * @param {HTMLElement} sidebar
 * @returns {void}
 */
export const processFiles = (files, sidebar) => {
  for (let i = 0; i < files.length; i++) {
    const file = files[i];

    if (!isAllowedFile(file)) {
      logger.warn(`Unsupported file type: ${file.name}`);
      continue;
    }

    const reader = new FileReader();
    reader.addEventListener("load", filesFileReaderHandler(file, sidebar));
    reader.readAsDataURL(file);
  }
};

/**
 * Keep the media that a paste or drop is allowed to queue.
 * @param {string[] | File[]} media
 * @returns {string[] | File[]}
 */
export const limitPayloadMedia = (media) => media.slice(0, PAYLOAD_MEDIA_LIMIT);

/**
 * Queue the first media carried by a paste or drop payload.
 * @param {DataTransfer | DataTransferItemList} eventData
 * @param {HTMLElement} sidebar
 * @returns {Promise<void>}
 */
export const processDropAndPasteImages = async (eventData, sidebar) => {
  logger.debug("Processing a paste or drop payload.", { eventData, sidebar });

  if (!eventData) {
    logger.debug("The paste or drop payload is empty.");
    return;
  }

  // Browsers often include both the actual file and a private URL that other players cannot open.
  const filesExtracted = extractFilesFromEventData(eventData);
  if (filesExtracted.length) {
    const filesToQueue = limitPayloadMedia(filesExtracted);
    if (filesToQueue.length < filesExtracted.length) {
      logger.debug("The payload carried more than one media; only the first one is queued.", {
        received: filesExtracted.length,
        queued: filesToQueue.length,
      });
    }
    logger.debug("Queueing the files found in the payload.", filesToQueue);
    return processFiles(filesToQueue, sidebar);
  }

  // A payload that also carries text belongs to the editor, which renders it natively.
  if (isImageOnlyHtml(eventData)) {
    const urls = extractUrlFromEventData(eventData);
    if (urls?.length) {
      for (const imageSrc of limitPayloadMedia(urls)) {
        await addImageToQueue({ imageSrc, id: randomString() }, sidebar);
      }
      return;
    }
  }

  logger.debug("The paste or drop payload carried no supported media.");
};

/**
 * Read a snapshot of the media waiting to be attached to the next message.
 * @returns {{imageSrc: string, id: string, type?: string, name?: string}[]}
 */
export const getImageQueue = () => [...imageQueue];

/**
 * Clear the queued media and hide the upload area.
 * @param {HTMLElement} sidebar
 * @returns {void}
 */
export const removeAllFromQueue = (sidebar) => {
  while (imageQueue.length) {
    const imageData = imageQueue.pop();
    if (!imageData) continue;

    findPreview(sidebar, imageData.id)?.remove();
  }

  sidebar.querySelector("#chat-media-chat-upload-area")?.classList.add("hidden");
};
