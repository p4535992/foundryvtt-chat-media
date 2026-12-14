/**
 * Create the preview strip shown above the chat input.
 * @module
 */

/** @import { JQuery } from "../../types.js" */

import { before, create, find } from "../utils/jquery-wrappers.js";

/**
 * Build the empty upload area.
 * @returns {JQuery}
 */
const createUploadArea = () => create(`<div id="chat-media-chat-upload-area" class="hidden"></div>`);

/**
 * Convert vertical wheel scrolling into horizontal scrolling while the sidebar is collapsed.
 * @param {JQuery} uploadArea
 * @returns {void}
 */
const setupHorizontalScrolling = (uploadArea) => {
  const uploadAreaElement = uploadArea[0] || uploadArea;

  if (!uploadAreaElement) return;

  /** @param {WheelEvent} event */
  const handleWheel = (event) => {
    const sidebarContent = document.querySelector("#sidebar-content");
    const isExpanded = sidebarContent && sidebarContent.classList.contains("expanded");

    if (!isExpanded) {
      event.preventDefault();
      uploadAreaElement.scrollLeft += event.deltaY;
    }
  };

  uploadAreaElement.addEventListener("wheel", handleWheel, { passive: false });
};

/**
 * Insert the upload area above the chat input.
 * @param {JQuery} sidebar
 * @returns {void}
 */
export const initUploadArea = (sidebar) => {
  if (find("#chat-media-chat-upload-area", sidebar)[0]) return;

  const uploadArea = createUploadArea();
  const chatMessage = find("#chat-message", sidebar);

  if (chatMessage[0]) {
    before(chatMessage, uploadArea);
  }

  setupHorizontalScrolling(uploadArea);
};
