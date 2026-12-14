/**
 * Attach the upload controls to the chat sidebar.
 * @module
 */

/** @import { JQuery } from "../types.js" */

import { initChatSidebar } from "./components/chat-sidebar.js";
import { initUploadArea } from "./components/upload-area.js";
import { initUploadButton } from "./components/upload-button.js";
import { logger } from "../logger.js";

/** Whether the chat upload controls were already attached to the sidebar. */
let initialized = false;

/**
 * Initialize the chat upload controls when the sidebar is rendered.
 * @returns {boolean}
 */
function initializeChat() {
  if (!globalThis.document) return false;

  const chatMessage = document.querySelector("#chat-message");
  if (!chatMessage) return false;

  const parent = chatMessage.closest("#sidebar") || chatMessage.parentElement?.parentElement;
  if (!parent) return false;

  const jqueryParent = $(parent);
  initUploadArea(jqueryParent);
  initUploadButton(jqueryParent);
  initChatSidebar(jqueryParent);
  return true;
}

/**
 * Attach the chat controls once, even when the sidebar is rendered again.
 * @returns {boolean}
 */
function tryInitializeChat() {
  if (initialized) return true;
  if (!initializeChat()) return false;
  initialized = true;
  return true;
}

/**
 * Initialize the chat upload controls, retrying once when the sidebar is not ready yet.
 * @returns {void}
 */
export function initializeChatMediaUi() {
  if (!globalThis.document) return;

  if (tryInitializeChat()) {
    logger.debug("Chat media upload controls initialized.");
    return;
  }

  setTimeout(() => {
    if (tryInitializeChat()) return;
    logger.warn("Could not initialize the chat media controls: chat elements not found.");
  }, 500);
}
