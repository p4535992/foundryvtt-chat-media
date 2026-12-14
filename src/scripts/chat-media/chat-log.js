/**
 * Register the chat message patterns used by Foundry's chat log.
 * @module
 */

import { ChatResolver } from "./components/chat-resolver.js";

/**
 * Teach the chat log about the cimage and cvideo commands.
 * @returns {void}
 */
export function registerChatMessagePatterns() {
  const ChatLogImpl = foundry.applications?.sidebar?.tabs?.ChatLog || globalThis.ChatLog;
  if (!ChatLogImpl?.MESSAGE_PATTERNS) return;
  ChatLogImpl.MESSAGE_PATTERNS.cimage = new RegExp(ChatResolver.PATTERNS.cimage);
  ChatLogImpl.MESSAGE_PATTERNS.cvideo = new RegExp(ChatResolver.PATTERNS.cvideo);
}
