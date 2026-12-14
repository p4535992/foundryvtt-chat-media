import { translationKey } from "../../constants.js";

/** Foundry data source that owns uploaded chat media. */
export const ORIGIN_FOLDER = "data";

/**
 * Localize a chat media translation key.
 * @param {string} key
 * @returns {string}
 */
export const i18n = (key) => game.i18n.localize(translationKey(key));

/**
 * Localize a chat media translation key and fill its placeholders.
 * @param {string} key
 * @param {object} [data]
 * @returns {string}
 */
export const i18nFormat = (key, data = {}) => game.i18n.format(translationKey(key), data);

/**
 * Create a random identifier for a queued upload.
 * @returns {string}
 */
export const randomString = () =>
  Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);

/**
 * Check whether the current user may upload files.
 * @param {boolean} [silent] - Skip the warning notification.
 * @returns {boolean}
 */
export const userCanUpload = (silent = false) => {
  const userRole = game?.user?.role;
  const fileUploadPermissions = game?.permissions?.FILES_UPLOAD;

  if (!userRole || !fileUploadPermissions) {
    if (!silent) ui.notifications?.warn(i18n("uploadPermissions"));
    return false;
  }

  const uploadPermission = fileUploadPermissions.includes(userRole);
  if (!uploadPermission && !silent) ui.notifications?.warn(i18n("uploadPermissions"));

  return uploadPermission;
};
