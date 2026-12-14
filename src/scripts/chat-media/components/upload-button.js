/**
 * Add the upload button to the chat controls.
 * @module
 */

/** @import { JQuery } from "../../types.js" */

import { append, create, find, on, trigger } from "../utils/jquery-wrappers.js";
import { i18n, userCanUpload } from "../utils/utils.js";
import { processFiles } from "../processors/file-processor.js";
import { getMediaSetting } from "../settings.js";

/**
 * Build the upload button.
 * @returns {JQuery}
 */
const createUploadButton = () =>
  create(
    `<button class="ui-control" id="chat-media-upload-image" data-tooltip aria-label="${i18n("uploadButtonTitle")}"><i class="fas fa-images"></i></button>`,
  );

/**
 * Build the hidden file input used by the upload button.
 * @returns {JQuery}
 */
const createHiddenUploadInput = () =>
  create(
    `<input type="file" multiple accept=".apng,.avif,.bmp,.gif,.jpeg,.jpg,.png,.svg,.tiff,.webp,.webm,.m4v,.mp4,.ogv" id="chat-media-upload-image-hidden-input">`,
  );

/**
 * Connect the button and the hidden input to the upload pipeline.
 * @param {JQuery} uploadButton
 * @param {JQuery} hiddenUploadInput
 * @param {JQuery} sidebar
 * @returns {void}
 */
const setupEvents = (uploadButton, hiddenUploadInput, sidebar) => {
  /** @param {JQuery.ChangeEvent} event */
  const hiddenUploadInputChangeEventHandler = (event) => {
    const currentTarget = event.currentTarget;
    const files = currentTarget.files;
    if (!files) return;

    processFiles(files, sidebar);
    currentTarget.value = "";
  };

  /** @param {JQuery.ClickEvent} event */
  const uploadButtonClickEventHandler = (event) => {
    event.preventDefault();
    trigger(hiddenUploadInput, "click");
  };

  on(hiddenUploadInput, "change", hiddenUploadInputChangeEventHandler);
  on(uploadButton, "click", uploadButtonClickEventHandler);
};

/**
 * Insert the upload button when the setting is enabled and the user may upload.
 * @param {JQuery} sidebar
 * @returns {void}
 */
export const initUploadButton = (sidebar) => {
  if (!getMediaSetting("uploadButton")) return;

  const uploadButton = createUploadButton();
  const hiddenUploadInput = createHiddenUploadInput();

  if (!userCanUpload(true)) return;

  const rollPrivacy = find("#roll-privacy", sidebar);
  if (rollPrivacy[0]) {
    append(rollPrivacy, hiddenUploadInput);
    append(rollPrivacy, uploadButton);
  }

  setupEvents(uploadButton, hiddenUploadInput, sidebar);
};
