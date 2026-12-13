/**
 * Install wrappers, initialize client diagnostics and connect chat hooks.
 * @module
 */

import { registerChatMediaHooks } from "../chat-media/hooks.js";
import { initializeSettings } from "../settings.js";
import { registerConfiguredWrappers } from "../wrappers.js";

/**
 * Register configured wrappers, initialize client diagnostics and chat hooks.
 * @returns {void}
 */
export function onSetup() {
  initializeSettings();
  registerConfiguredWrappers();
  registerChatMediaHooks();
}
