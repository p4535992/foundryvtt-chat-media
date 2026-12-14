/**
 * Add the upload button to the chat controls.
 * @module
 */

import { i18n, userCanUpload } from "../utils/utils.js";
import { processFiles } from "../processors/file-processor.js";
import { getMediaSetting } from "../settings.js";

/**
 * Build the upload button.
 * @returns {HTMLElement}
 */
const createUploadButton = () => {
  const uploadButton = document.createElement("button");
  uploadButton.type = "button";
  uploadButton.className = "ui-control";
  uploadButton.id = "chat-media-upload-image";
  uploadButton.dataset.tooltip = "";
  uploadButton.setAttribute("aria-label", i18n("uploadButtonTitle"));
  uploadButton.classList.add(game.user?.isGM ? "chat-media-control-buttons-gm" : "chat-media-control-buttons-p");

  const icon = document.createElement("i");
  icon.className = "fas fa-images";
  uploadButton.append(icon);

  return uploadButton;
};

/**
 * Build the hidden file input used by the upload button.
 * @returns {HTMLElement}
 */
const createHiddenUploadInput = () => {
  const hiddenUploadInput = document.createElement("input");
  hiddenUploadInput.type = "file";
  hiddenUploadInput.multiple = true;
  hiddenUploadInput.accept = ".apng,.avif,.bmp,.gif,.jpeg,.jpg,.png,.svg,.tiff,.webp,.webm,.m4v,.mp4,.ogv";
  hiddenUploadInput.id = "chat-media-upload-image-hidden-input";

  return hiddenUploadInput;
};

/**
 * Connect the button and the hidden input to the upload pipeline.
 * @param {HTMLElement} uploadButton
 * @param {HTMLElement} hiddenUploadInput
 * @param {HTMLElement} sidebar
 * @returns {void}
 */
const setupEvents = (uploadButton, hiddenUploadInput, sidebar) => {
  /** @param {Event} event */
  const hiddenUploadInputChangeEventHandler = (event) => {
    const currentTarget = /** @type {HTMLInputElement} */ (event.currentTarget);
    const files = currentTarget.files;
    if (!files) return;

    processFiles(files, sidebar);
    currentTarget.value = "";
  };

  /** @param {Event} event */
  const uploadButtonClickEventHandler = (event) => {
    event.preventDefault();
    /** @type {HTMLElement} */ (hiddenUploadInput).click();
  };

  hiddenUploadInput.addEventListener("change", hiddenUploadInputChangeEventHandler);
  uploadButton.addEventListener("click", uploadButtonClickEventHandler);
};

/**
 * Insert the upload button when the setting is enabled and the user may upload.
 * @param {HTMLElement} sidebar
 * @returns {void}
 */
export const initUploadButton = (sidebar) => {
  if (!getMediaSetting("uploadButton")) return;
  if (!userCanUpload(true)) return;
  if (sidebar.querySelector("#chat-media-upload-image")) return;

  const uploadButton = createUploadButton();
  const hiddenUploadInput = createHiddenUploadInput();
  const controls = sidebar.querySelector("#chat-controls .control-buttons") ?? sidebar.querySelector("#chat-controls");
  const legacyAnchor = sidebar.querySelector("#roll-privacy");
  const chatMessage = sidebar.querySelector("#chat-message");

  if (controls) {
    controls.append(hiddenUploadInput);
    controls.append(uploadButton);
  } else if (legacyAnchor) {
    legacyAnchor.append(hiddenUploadInput);
    legacyAnchor.append(uploadButton);
  } else if (chatMessage) {
    chatMessage.before(uploadButton);
    chatMessage.before(hiddenUploadInput);
  }

  setupEvents(uploadButton, hiddenUploadInput, sidebar);
};
