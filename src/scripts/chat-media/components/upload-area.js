/**
 * Create the preview strip shown above the chat input.
 * @module
 */

/**
 * Build the empty upload area.
 * @returns {HTMLElement}
 */
const createUploadArea = () => {
  const uploadArea = document.createElement("div");
  uploadArea.id = "chat-media-chat-upload-area";
  uploadArea.classList.add("hidden");
  return uploadArea;
};

/**
 * Convert vertical wheel scrolling into horizontal scrolling while the sidebar is collapsed.
 * @param {HTMLElement} uploadArea
 * @returns {void}
 */
const setupHorizontalScrolling = (uploadArea) => {
  /** @param {WheelEvent} event */
  const handleWheel = (event) => {
    const sidebarContent = document.querySelector("#sidebar-content");
    const isExpanded = sidebarContent && sidebarContent.classList.contains("expanded");

    if (!isExpanded) {
      event.preventDefault();
      uploadArea.scrollLeft += event.deltaY;
    }
  };

  uploadArea.addEventListener("wheel", handleWheel, { passive: false });
};

/**
 * Insert the upload area above the chat input.
 * @param {HTMLElement} sidebar
 * @returns {void}
 */
export const initUploadArea = (sidebar) => {
  if (sidebar.querySelector("#chat-media-chat-upload-area")) return;

  const uploadArea = createUploadArea();
  const chatMessage = sidebar.querySelector("#chat-message");

  if (chatMessage) {
    chatMessage.before(uploadArea);
  }

  setupHorizontalScrolling(uploadArea);
};
