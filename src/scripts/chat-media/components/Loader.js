/**
 * Toggle the chat input and upload spinner while files are processed.
 * @module
 */

/** @import { JQuery } from "../../types.js" */

import { append, attr, create, find, focus, remove, removeAttr } from "../utils/jquery-wrappers.js";

/**
 * Disable or re-enable the chat input.
 * @param {JQuery} chat
 * @param {boolean} toggle
 * @returns {void}
 */
const toggleChat = (chat, toggle) => {
  if (!toggle) {
    attr(chat, "disabled", true);
    return;
  }
  removeAttr(chat, "disabled");
  focus(chat);
};

/**
 * Show or hide the upload spinner inside the chat form.
 * @param {JQuery} chatForm
 * @param {boolean} toggle
 * @returns {void}
 */
const toggleSpinner = (chatForm, toggle) => {
  const spinnerId = "chat-media-spinner";
  const spinner = find(`#${spinnerId}`, chatForm);

  if (!toggle && spinner[0]) {
    remove(spinner);
    return;
  }

  if (toggle && !spinner[0]) {
    const newSpinner = create(`<div id="${spinnerId}"></div>`);
    append(chatForm, newSpinner);
  }
};

/**
 * Busy-state controls for the chat sidebar.
 * @typedef {object} UploadingStates
 * @property {() => void} on - Disable the chat input and show the upload spinner.
 * @property {() => void} off - Re-enable the chat input and hide the upload spinner.
 */

/**
 * Create the busy-state controls for the chat sidebar.
 * @param {JQuery} sidebar
 * @returns {UploadingStates}
 */
export const getUploadingStates = (sidebar) => {
  const chatForm = sidebar;
  const chat = find("#chat-message", sidebar);

  return {
    /** Enter the uploading state. */
    on() {
      toggleChat(chat, false);
      toggleSpinner(chatForm, true);
    },
    /** Leave the uploading state. */
    off() {
      toggleChat(chat, true);
      toggleSpinner(chatForm, false);
    },
  };
};
