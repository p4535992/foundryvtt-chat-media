/**
 * Attach the upload controls to the chat sidebar.
 * @module
 */

/** @import { JQuery } from "../types.js" */

import { initChatSidebar } from "./components/ChatSidebar.js";
import { initUploadArea } from "./components/UploadArea.js";
import { initUploadButton } from "./components/UploadButton.js";
import { logger } from "../logger.js";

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
 * Initialize the chat upload controls, retrying once when the sidebar is not ready yet.
 * @returns {void}
 */
export function initializeChatMediaUi() {
  if (!globalThis.document) return;

  if (initializeChat()) {
    logger.debug("Chat media upload controls initialized.");
    return;
  }

  setTimeout(() => {
    if (!initializeChat()) logger.warn("Could not initialize the chat media controls: chat elements not found.");
  }, 500);
}
