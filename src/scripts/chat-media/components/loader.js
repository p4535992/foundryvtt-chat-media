/**
 * Toggle the chat input and upload spinner while files are processed.
 * @module
 */

/**
 * Disable or re-enable the chat input.
 * @param {HTMLElement | null} chat
 * @param {boolean} enabled
 * @returns {void}
 */
const toggleChat = (chat, enabled) => {
  if (!chat) return;
  if (!enabled) {
    chat.setAttribute("disabled", "disabled");
    return;
  }
  chat.removeAttribute("disabled");
  chat.focus?.();
};

/**
 * Show or hide the upload spinner inside the chat form.
 * @param {HTMLElement} chatForm
 * @param {boolean} enabled
 * @returns {void}
 */
const toggleSpinner = (chatForm, enabled) => {
  const spinnerId = "chat-media-spinner";
  const spinner = chatForm.querySelector(`#${spinnerId}`);

  if (!enabled) {
    spinner?.remove();
    return;
  }

  if (!spinner) {
    const newSpinner = document.createElement("div");
    newSpinner.id = spinnerId;
    chatForm.append(newSpinner);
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
 * @param {HTMLElement} sidebar
 * @returns {UploadingStates}
 */
export const getUploadingStates = (sidebar) => {
  const chat = sidebar.querySelector("#chat-message");

  return {
    /** Enter the uploading state. */
    on() {
      toggleChat(chat, false);
      toggleSpinner(sidebar, true);
    },
    /** Leave the uploading state. */
    off() {
      toggleChat(chat, true);
      toggleSpinner(sidebar, false);
    },
  };
};
