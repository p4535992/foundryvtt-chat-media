/**
 * Connect chat media behavior to Foundry chat hooks.
 * @module
 */

import { initChatMessage } from "./components/ChatMessage.js";
import { ChatResolver } from "./components/ChatResolver.js";

/**
 * Register the chat rendering and creation hooks once during setup.
 * @returns {void}
 */
export function registerChatMediaHooks() {
  Hooks.on("chatMessage", (chatLog, message, chatData) => {
    ChatResolver.onChatMessage(chatLog, message, chatData);
  });

  Hooks.on("preCreateChatMessage", (chatMessage, message, messageData) => {
    ChatResolver.onPreCreateChatMessage(chatMessage, message, messageData);
  });

  Hooks.on("renderChatMessageHTML", (chatMessage, html, messageData) => {
    ChatResolver.onRenderChatMessageHTML(chatMessage, html, messageData);
    if (!html.querySelector(".chat-media-image")) return;
    initChatMessage(html);
  });
}
