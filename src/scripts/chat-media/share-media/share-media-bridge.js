/**
 * Hand chat media to the optional Share Media module when it is active.
 * @module
 */

import { logger } from "../../logger.js";

/** Id of the optional module that takes over the sharing of chat media. */
const SHARE_MEDIA_MODULE_ID = "share-media";

/**
 * Public surface of the Share Media API used by this module.
 * @typedef {object} ShareMediaApi
 * @property {(src: string, settings?: object) => unknown} [share] Opens the Share Media selector.
 */

/**
 * Resolve the Share Media API when the module is active and exposes one.
 * @returns {ShareMediaApi | undefined}
 */
export const getShareMediaApi = () => {
  const module = globalThis.game?.modules?.get?.(SHARE_MEDIA_MODULE_ID);
  if (!module?.active) return undefined;

  return module.api ?? globalThis.CONFIG?.shareMedia?.api ?? undefined;
};

/**
 * Check whether this client may hand a source to the supplied API.
 * Share Media shares images and videos only, and its API is Gamemaster-only.
 * @param {ShareMediaApi | undefined} api
 * @returns {boolean}
 */
const canShare = (api) => Boolean(api && typeof api.share === "function" && globalThis.game?.user?.isGM);

/**
 * Check whether this client can hand a chat media source to Share Media.
 * @returns {boolean}
 */
export const canShareWithShareMedia = () => canShare(getShareMediaApi());

/**
 * Open the Share Media selector for a chat media source.
 * @param {string} src Media source to share.
 * @param {{loop?: boolean, mute?: boolean}} [settings] Defaults for the share form.
 * @returns {boolean} Whether Share Media took over the source.
 */
export const shareWithShareMedia = (src, settings = {}) => {
  const api = getShareMediaApi();
  if (!src || !canShare(api)) return false;

  try {
    Promise.resolve(api.share(src, { ...settings })).catch((error) => {
      logger.warn("Share Media could not open the share selector.", error);
    });
  } catch (error) {
    logger.warn("Share Media could not open the share selector.", error);
    return false;
  }

  logger.debug("Chat media handed to Share Media.", src);
  return true;
};
