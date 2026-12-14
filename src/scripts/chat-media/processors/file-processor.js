/**
 * Compress, upload and queue the media chosen for a chat message.
 * @module
 */

/** @import { JQuery } from "../../types.js" */

import { ORIGIN_FOLDER, randomString, i18n, userCanUpload } from "../utils/utils.js";
import { addClass, append, create, find, on, remove, removeClass } from "../utils/jquery-wrappers.js";
import imageCompression from "../../browser-image-compression/browser-image-compression.mjs";
import { getUploadingStates } from "../components/loader.js";
import { logger } from "../../logger.js";
import { getMediaSetting } from "../settings.js";

// export const SaveValueType = {
// 	type = "";
// 	name = "";
// 	file = new File;
// 	imageSrc | ArrayBuffer;
// 	id;
// };

const RESTRICTED_DOMAINS = ["static.wikia"];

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

// Ideas for the future?
// const isFileAudio = (file) => {
//     // Handle both File objects and DataTransferItem objects
//     const type = file.type || (file.kind === "file" && file.type);
//     const name = file.name || "";
//     const extension = name.substring(name.lastIndexOf(".")).toLowerCase();

//     // Check by file extension for audio
//     const audioExtensions = [".aac", ".flac", ".m4a", ".mid", ".mp3", ".ogg", ".opus", ".wav"];
//     return audioExtensions.includes(extension);
// };

// const isFileDocument = (file) => {
//     const name = file.name || "";
//     const extension = name.substring(name.lastIndexOf(".")).toLowerCase();

//     // Check by file extension for documents
//     const documentExtensions = [".csv", ".json", ".md", ".pdf", ".tsv", ".txt", ".xml", ".yml", ".yaml"];
//     return documentExtensions.includes(extension);
// };

// const isFileFont = (file) => {
//     const name = file.name || "";
//     const extension = name.substring(name.lastIndexOf(".")).toLowerCase();

//     // Check by file extension for fonts
//     const fontExtensions = [".otf", ".ttf", ".woff", ".woff2"];
//     return fontExtensions.includes(extension);
// };

// const isFile3D = (file) => {
//     const name = file.name || "";
//     const extension = name.substring(name.lastIndexOf(".")).toLowerCase();

//     // Check by file extension for 3D models
//     const modelExtensions = [".fbx", ".glb", ".gltf", ".mtl", ".obj", ".stl", ".usdz"];
//     return modelExtensions.includes(extension);
// };

const isAllowedFile = (file) => {
  return isFileImage(file) || isFileVideo(file);
  // return isFileImage(file) || isFileVideo(file) || isFileAudio(file) || isFileDocument(file) || isFileFont(file) || isFile3D(file);
};

const createMediaPreview = ({ imageSrc, id, type }) => {
  const isVideo = type && type.startsWith("video/");

  if (isVideo) {
    // Get settings for video attributes
    const autoplay = getMediaSetting("videoAutoplay");
    const loop = getMediaSetting("videoLoop");
    const muted = getMediaSetting("videoMuted");
    const controls = getMediaSetting("videoControls");

    return create(
      `<div id="${id}" class="chat-media-upload-area-image">
                <i class="chat-media-remove-image-icon fa-regular fa-circle-xmark"></i>
                <video class="chat-media-image-preview" data-src="${imageSrc}" src="${imageSrc}"${autoplay ? " autoplay" : ""}${loop ? " loop" : ""}${muted ? " muted" : ""}${controls ? " controls" : ""}>
                    <source src="${imageSrc}" type="${type}">
                </video>
            </div>`,
    );
  } else {
    return create(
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
    const image = find(`#${saveValue.id}`, uploadArea);

    remove(image);
    imageQueue = imageQueue.filter((imgData) => saveValue.id !== imgData.id);

    if (imageQueue.length) return;
    addClass(uploadArea, "hidden");
  };
  on(removeButton, "click", removeEventHandler);
};

const uploadFile = async (saveValue) => {
  const generateFileName = (saveValue) => {
    const { type, name, id } = saveValue;
    let fileExtension = name?.substring(name.lastIndexOf("."), name.length);

    if (!fileExtension) {
      if (type?.startsWith("image/")) {
        fileExtension = type.replace("image/", ".") || ".jpeg";
      } else if (type?.startsWith("video/")) {
        fileExtension = type.replace("video/", ".") || ".mp4";
      } else {
        throw new Error("Unsupported file type for upload");
      }
    }

    return `${id}${fileExtension}`;
  };

  try {
    const newName = generateFileName(saveValue);
    let fileToUpload;

    // Only compress raster images (exclude GIFs and SVGs), upload videos, GIFs, and SVGs directly
    if (saveValue.type?.startsWith("image/") && saveValue.type !== "image/gif" && saveValue.type !== "image/svg+xml") {
      const compressedImage = await imageCompression(saveValue.file, {
        maxSizeMB: 1.5,
        useWebWorker: true,
        alwaysKeepResolution: true,
      });
      fileToUpload = new File([compressedImage], newName, { type: saveValue.type });
    } else {
      // For videos, GIFs, SVGs, and other files, upload directly to preserve animation/quality/vector graphics
      fileToUpload = new File([saveValue.file], newName, { type: saveValue.type });
    }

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
    return fileLocation.path;
  } catch (e) {
    logger.error("Could not upload the media file.", e);
    return saveValue.imageSrc;
  }
};

const addImageToQueue = async (saveValue, sidebar) => {
  const uploadingStates = getUploadingStates(sidebar);

  uploadingStates.on();
  try {
    const uploadArea = find("#chat-media-chat-upload-area", sidebar);
    if (!uploadArea || !uploadArea[0]) return;

    if (saveValue.file) {
      if (!userCanUpload()) return;
      saveValue.imageSrc = await uploadFile(saveValue);
    }

    const imagePreview = createMediaPreview(saveValue);
    if (!imagePreview || !imagePreview[0]) return;

    removeClass(uploadArea, "hidden");
    append(uploadArea, imagePreview);
    imageQueue.push(saveValue);

    const removeButton = find(".chat-media-remove-image-icon", imagePreview);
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
 * @param {JQuery} sidebar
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
 * Queue the images and files carried by a paste or drop payload.
 * @param {DataTransfer | DataTransferItemList} eventData
 * @param {JQuery} sidebar
 * @returns {Promise<void>}
 */
export const processDropAndPasteImages = async (eventData, sidebar) => {
  logger.debug("Processing a paste or drop payload.", { eventData, sidebar });

  if (!eventData) {
    logger.debug("The paste or drop payload is empty.");
    return;
  }

  /**
   * Read image URLs from the HTML flavor of the payload.
   * @param {DataTransfer} payload
   * @returns {string[] | null}
   */
  const extractUrlFromEventData = (payload) => {
    try {
      const html = payload.getData("text/html");
      logger.debug("HTML data from the paste or drop event.", html);
      if (!html) return null;

      const images = getDomParser().parseFromString(html, "text/html").querySelectorAll("img");
      if (!images || !images.length) return null;

      const imageUrls = [...images].map((img) => img.src);
      const imagesContainRestrictedDomains = imageUrls.some((iu) => RESTRICTED_DOMAINS.some((rd) => iu.includes(rd)));
      logger.debug("Image URLs found in the payload.", imageUrls, imagesContainRestrictedDomains);
      return imagesContainRestrictedDomains ? null : imageUrls;
    } catch (error) {
      logger.debug("Could not read image URLs from the payload.", error);
      return null;
    }
  };

  /**
   * Queue every URL found in the payload.
   * @param {string[]} urls
   * @returns {Promise<void>}
   */
  const urlsFromEventDataHandler = async (urls) => {
    for (let i = 0; i < urls.length; i++) {
      const url = urls[i];
      const saveValue = { imageSrc: url, id: randomString() };
      await addImageToQueue(saveValue, sidebar);
    }
  };

  const urls = extractUrlFromEventData(eventData);
  if (urls && urls.length) {
    logger.debug("Queueing the URLs found in the payload.", urls);
    return await urlsFromEventDataHandler(urls);
  }

  /**
   * Read the supported files from the payload.
   * @param {DataTransfer} payload
   * @returns {File[]}
   */
  const extractFilesFromEventData = (payload) => {
    logger.debug("Extracting files from the paste or drop payload.", payload);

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

  const filesExtracted = extractFilesFromEventData(eventData);
  if (filesExtracted && filesExtracted.length) {
    logger.debug("Queueing the files found in the payload.", filesExtracted);
    return await processFiles(filesExtracted, sidebar);
  }

  logger.debug("The paste or drop payload carried no supported media.");
};

/**
 * Read the media waiting to be attached to the next message.
 * @returns {{imageSrc: string, id: string, type?: string, name?: string}[]}
 */
export const getImageQueue = () => imageQueue;

/**
 * Clear the queued media and hide the upload area.
 * @param {JQuery} sidebar
 * @returns {void}
 */
export const removeAllFromQueue = (sidebar) => {
  while (imageQueue.length) {
    const imageData = imageQueue.pop();
    if (!imageData) continue;

    const imageElement = find(`#${imageData.id}`, sidebar);
    remove(imageElement);
  }

  const uploadArea = find("#chat-media-chat-upload-area", sidebar);
  addClass(uploadArea, "hidden");
};
