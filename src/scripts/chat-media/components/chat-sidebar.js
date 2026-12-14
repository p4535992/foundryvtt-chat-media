/**
 * Connect the chat input to the media upload pipeline.
 * @module
 */

/** @import { JQuery } from "../../types.js" */

import { find, on } from "../utils/jquery-wrappers.js";
import { getImageQueue, processDropAndPasteImages, removeAllFromQueue } from "../processors/file-processor.js";
import { i18n } from "../utils/utils.js";
import { logger } from "../../logger.js";
import { getUploadingStates } from "./loader.js";
import { getMediaSetting } from "../settings.js";

let hookIsHandlingTheMessage = false;
let eventIsHandlingTheMessage = false;
let processingDropOrPaste = false;
let messageHookRegistered = false;

/**
 * Render one queued image, video or audio preview for the outgoing message.
 * @param {{imageSrc: string, type?: string, name?: string}} imageProps
 * @returns {string}
 */
const imageTemplate = (imageProps) => {
  const isVideo = imageProps.type && imageProps.type.startsWith("video/");
  const isAudio = imageProps.type && imageProps.type.startsWith("audio/");

  if (isAudio) {
    return `<div class="chat-media-image">
  <audio class="chat-media-audio" data-src="${imageProps.imageSrc}" src="${imageProps.imageSrc}" controls preload="metadata"></audio></div>`;
  }

  if (isVideo) {
    const autoplay = getMediaSetting("videoAutoplay");
    const loop = getMediaSetting("videoLoop");
    const muted = getMediaSetting("videoMuted");
    const controls = getMediaSetting("videoControls");

    return `<div class="chat-media-image">
  <video class="chat-media-video" data-src="${imageProps.imageSrc}" src="${imageProps.imageSrc}"${autoplay ? " autoplay" : ""}${loop ? " loop" : ""}${muted ? " muted" : ""}${controls ? " controls" : ""}>
    <source src="${imageProps.imageSrc}" type="${imageProps.type}">
  </video></div>`;
  }

  return `<div class="chat-media-image">
  <img data-src="${imageProps.imageSrc}" src="${imageProps.imageSrc}" alt="${
    imageProps.name || i18n("unableToLoadImage")
  }" /></div>`;
};

/**
 * Render every queued preview as the message media block.
 * @param {{imageSrc: string, type?: string, name?: string}[]} imageQueue
 * @returns {string}
 */
const messageTemplate = (imageQueue) => {
  const imageTemplates = imageQueue.map((imageProps) => imageTemplate(imageProps));
  return `<div class="chat-media-message">${imageTemplates.join("")}</div>`;
};

/**
 * Prepend the queued media to a message that is about to be created.
 * @param {JQuery} sidebar
 * @returns {(chatMessage: object, userOptions: object, messageOptions: object) => void}
 */
export const preCreateChatMessageHandler = (sidebar) => (chatMessage, userOptions, messageOptions) => {
  if (eventIsHandlingTheMessage) return;

  hookIsHandlingTheMessage = true;
  const imageQueue = getImageQueue();
  if (!imageQueue.length) {
    hookIsHandlingTheMessage = false;
    return;
  }

  const uploadState = getUploadingStates(sidebar);
  uploadState.on();

  const content = `${messageTemplate(imageQueue)}<div class="chat-media-notes">${chatMessage.content}</div>`;

  chatMessage.content = content;
  chatMessage._source.content = content;
  messageOptions.chatBubble = false;

  removeAllFromQueue(sidebar);
  hookIsHandlingTheMessage = false;
  uploadState.off();
};

/**
 * Send a media-only message when the chat input is submitted with queued files.
 * @param {JQuery} sidebar
 * @returns {(event: JQuery.KeyboardEvent) => Promise<void>}
 */
const emptyChatEventHandler = (sidebar) => async (event) => {
  if (hookIsHandlingTheMessage || (event.code !== "Enter" && event.code !== "NumpadEnter") || event.shiftKey) return;
  eventIsHandlingTheMessage = true;

  const uploadState = getUploadingStates(sidebar);
  const imageQueue = getImageQueue();
  if (!imageQueue.length) {
    eventIsHandlingTheMessage = false;
    return;
  }
  uploadState.on();

  const messageData = {
    content: messageTemplate(imageQueue),
    style: CONST.CHAT_MESSAGE_STYLES?.OOC || CONST.CHAT_MESSAGE_TYPES?.OOC || 1,
    user: game.user,
  };
  await ChatMessage.create(messageData);
  removeAllFromQueue(sidebar);
  uploadState.off();
  eventIsHandlingTheMessage = false;
};

/**
 * Queue the media carried by a paste or drop event.
 * @param {JQuery} sidebar
 * @returns {(event: {type?: string, originalEvent?: Event}) => Promise<void>}
 */
const pasteAndDropEventHandler = (sidebar) => async (event) => {
  if (processingDropOrPaste) {
    logger.debug("A paste or drop event is already being processed; ignoring the duplicate.");
    return;
  }

  processingDropOrPaste = true;
  logger.debug("Paste or drop event triggered.", event.type, event);

  try {
    const originalEvent = event.originalEvent || event;
    const eventData = originalEvent.clipboardData || originalEvent.dataTransfer;

    logger.debug("Paste or drop event data received.", { originalEvent, eventData });

    if (!eventData) {
      logger.debug("The paste or drop event carried no data.");
      return;
    }

    if (originalEvent.type === "drop") {
      originalEvent.preventDefault();
      originalEvent.stopPropagation();
    }

    await processDropAndPasteImages(eventData, sidebar);
  } finally {
    processingDropOrPaste = false;
  }
};

/**
 * Attach the media handlers to the chat input of the sidebar.
 * @param {JQuery} sidebar
 * @returns {void}
 */
export const initChatSidebar = (sidebar) => {
  if (!messageHookRegistered) {
    messageHookRegistered = true;
    Hooks.on("preCreateChatMessage", preCreateChatMessageHandler(sidebar));
  }

  logger.debug("Initializing the chat sidebar handlers.", { sidebar });

  const sidebarElement = sidebar[0] || sidebar;
  const textArea = sidebarElement.querySelector ? sidebarElement.querySelector("#chat-message") : null;
  const chatMessage = textArea ? $(textArea) : find("#chat-message", sidebar);

  if (!chatMessage || !chatMessage[0]) {
    logger.warn("Could not find the #chat-message element for the drag and drop handlers.");
    return;
  }

  const textAreaElement = chatMessage[0];

  on(chatMessage, "keyup", emptyChatEventHandler(sidebar));

  textAreaElement.addEventListener("paste", (event) => {
    logger.debug("Native paste event.", event);
    void pasteAndDropEventHandler(sidebar)({ originalEvent: event });
  });

  textAreaElement.addEventListener("drop", (event) => {
    logger.debug("Native drop event.", event);
    event.preventDefault();
    void pasteAndDropEventHandler(sidebar)({ originalEvent: event });
  });

  textAreaElement.addEventListener("dragover", (event) => {
    event.preventDefault();
    event.stopPropagation();
  });

  textAreaElement.addEventListener("dragenter", (event) => {
    event.preventDefault();
    event.stopPropagation();
  });
};
