/**
 * Register services and settings at initialization.
 * @module
 */

import { moduleApi } from "../api.js";
import { registerChatMessagePatterns } from "../chat-media/chat-log.js";
import { registerMediaSettings } from "../chat-media/settings.js";
import { HandlebarsHelpers } from "../handlebars-helpers.js";
import { registerModuleApi } from "../module-registry.js";
import { registerSettings } from "../settings.js";
import { registerSocketHandlers } from "../socket/handlers.js";

/**
 * Register the API, settings, Handlebars helpers, query handlers and chat commands.
 * @returns {void}
 */
export function onInit() {
  registerModuleApi(moduleApi);
  registerSettings();
  registerMediaSettings();
  HandlebarsHelpers.register();
  registerSocketHandlers();
  registerChatMessagePatterns();
}
