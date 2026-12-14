/**
 * Display chat media in a dedicated popout window.
 * @module
 */

import { MODULE_PATH } from "../../constants.js";
import { getVideoType, isVideo } from "../lib/media-helper.js";
import { getMediaSetting } from "../settings.js";

/**
 * Foundry image popout implementation available on the running build.
 * Resolved through `globalThis` so importing the module does not require a live
 * Foundry runtime; the empty fallback keeps the class declaration valid outside it.
 */
const ImagePopoutImpl = globalThis.foundry?.applications?.apps?.ImagePopout ?? globalThis.ImagePopout ?? class {};

/**
 * Extend the default image popout so it can also play videos.
 */
export default class MediaPopout extends ImagePopoutImpl {
  /** Whether the shared source is a video. */
  video;

  /** Reuse the module template for both images and videos. */
  static PARTS = {
    popout: {
      template: `${MODULE_PATH}/templates/media-popout-dialog.hbs`,
    },
  };

  /**
   * Create a popout for the supplied media source.
   * @param {string} src
   * @param {object} [options]
   */
  constructor(src, options = {}) {
    super({ ...options, src });

    this.video = isVideo(src);
  }

  /**
   * Provide the template with the media type and video preferences.
   * @param {object} options
   * @returns {Promise<object>}
   */
  async _prepareContext(options) {
    const data = await super._prepareContext(options);

    data.isVideo = this.video;
    if (this.video) {
      data.video = data.image;

      data.isLoop = getMediaSetting("videoLoop");
      data.isMuted = getMediaSetting("videoMuted");
      data.autoplay = getMediaSetting("videoAutoplay");
      data.controls = getMediaSetting("videoControls");

      data.videoType = getVideoType(data.video);
    }

    return data;
  }

  /**
   * Create a new media popout and display it.
   * @param {string} url
   * @param {string} [title]
   * @param {boolean} [loop]
   * @param {boolean} [mute]
   * @returns {void}
   */
  static _handleShareMedia(url, title = "", loop = false, mute = true) {
    const mediaPopout = new this(url, {
      title,
      shareable: false,
      editable: false,
    }).render({ force: true });

    // Apply the playback options once the rendered video element exists.
    if (mediaPopout.video) {
      setTimeout(() => {
        const video = mediaPopout.element?.querySelector("video");
        if (!video) return;
        video.loop = loop;
        video.muted = mute;
        video.onended = loop ? null : () => mediaPopout.close(true);
        video.play().catch(() => {
          video.muted = true;
          void video.play();
        });
      }, 250);
    }
  }
}
