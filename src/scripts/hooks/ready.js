/**
 * Activate the query service, initialize the chat controls and publish the ready hook.
 * @module
 */

import { markModuleReady, moduleApi } from "../api.js";
import { createUploadFolder } from "../chat-media/settings.js";
import { initializeChatMediaUi } from "../chat-media/ui.js";
import { MODULE_ID, MODULE_PATH } from "../constants.js";
import { registerModuleSocket } from "../module-registry.js";
import { moduleSocket } from "../socket/module-socket.js";

/**
 * Activate services, initialize the chat controls and announce API readiness.
 * @returns {Promise<void>}
 */
export async function onReady() {
  await foundry.applications.handlebars.loadTemplates([
    `${MODULE_PATH}/templates/module-settings.hbs`,
    `${MODULE_PATH}/templates/media-popout-dialog.hbs`,
  ]);
  await createUploadFolder();
  moduleSocket.activate();
  try {
    registerModuleSocket(moduleSocket);
  } catch (error) {
    moduleSocket.deactivate();
    throw error;
  }
  markModuleReady();
  Hooks.callAll(`${MODULE_ID}.ready`, moduleApi);
  initializeChatMediaUi();
}
