/**
 * Open chat images and videos in a popout window, or hand them to Share Media.
 * @module
 */

import { logger } from "../../logger.js";
import MediaPopout from "../share-media/media-popout.js";
import { shareWithShareMedia } from "../share-media/share-media-bridge.js";

/**
 * Resolve the Foundry image popout implementation available on the running build.
 * @returns {typeof globalThis.ImagePopout | undefined}
 */
const getImagePopoutClass = () => globalThis.foundry?.applications?.apps?.ImagePopout;

/**
 * Attach the popout handlers to the media inside a rendered chat message.
 * @param {HTMLElement} html
 * @returns {void}
 */
export const initChatMessage = (html) => {
  const images = html.querySelectorAll(".chat-media-image img");

  if (images.length > 0) {
    /** @param {MouseEvent} event */
    const clickImageHandle = (event) => {
      const target = /** @type {HTMLImageElement} */ (event.currentTarget);
      const src = target.dataset.src ?? target.src;

      // Share Media owns the sharing UI when it is installed.
      if (shareWithShareMedia(src)) return;

      const options = { src: src, editable: false, shareable: true };
      const ImagePopoutClass = getImagePopoutClass();
      if (!ImagePopoutClass) return;
      new ImagePopoutClass(options).render({ force: true });
    };

    images.forEach((img) => {
      img.addEventListener("click", clickImageHandle);
      img.addEventListener("error", () =>
        logger.warn("A chat media image could not be loaded.", { src: img.dataset.src ?? img.src }),
      );
    });
  }

  const videos = html.querySelectorAll(".chat-media-image video");

  if (videos.length > 0) {
    /** @param {MouseEvent} event */
    const clickVideoHandle = (event) => {
      const target = /** @type {HTMLVideoElement} */ (event.currentTarget);

      if (
        document.fullscreenElement === target ||
        document.webkitFullscreenElement === target ||
        document.mozFullScreenElement === target ||
        document.msFullscreenElement === target
      ) {
        logger.debug("Video is in fullscreen; the popout stays closed.");
        return;
      }

      // Always prevent default to stop video play/pause.
      event.preventDefault();
      event.stopPropagation();

      const rect = target.getBoundingClientRect();
      const clickX = event.clientX - rect.left;
      const clickY = event.clientY - rect.top;

      const hasControls = target.hasAttribute("controls");

      if (hasControls) {
        // Controls are typically at the bottom of the video.
        const controlsHeight = Math.max(30, rect.height * 0.15);
        const isClickOnControls = clickY > rect.height - controlsHeight;

        if (isClickOnControls) {
          logger.debug("Click detected on the video controls; the popout stays closed.");

          // The default action was prevented, so reproduce the play/pause toggle.
          setTimeout(() => {
            const controlAreaCenter = rect.width / 2;
            const isNearPlayButton = Math.abs(clickX - controlAreaCenter) < 50;

            if (isNearPlayButton) {
              if (target.paused) {
                target.play().catch((error) => logger.debug("Video playback failed.", error));
              } else {
                target.pause();
              }
            }
          }, 10);

          return;
        }
      }

      if (target.dataset.clickTimeout) {
        clearTimeout(parseInt(target.dataset.clickTimeout));
        delete target.dataset.clickTimeout;
      }

      // Delay the popout so a double click can request fullscreen instead.
      const clickTimeout = setTimeout(() => {
        if (!target.dataset.doubleClickFlag) {
          const src = target.dataset.src ?? target.src;

          // Share Media owns the sharing UI when it is installed.
          if (!shareWithShareMedia(src, { loop: target.loop, mute: target.muted })) {
            const mediaPopout = new MediaPopout(src, { editable: false, shareable: true });
            mediaPopout.render({ force: true });
          }
        }

        delete target.dataset.clickTimeout;
        delete target.dataset.doubleClickFlag;
      }, 300);

      target.dataset.clickTimeout = clickTimeout.toString();
    };

    /** @param {MouseEvent} event */
    const dblClickVideoHandle = (event) => {
      const target = /** @type {HTMLVideoElement} */ (event.currentTarget);

      logger.debug("Double click detected; requesting fullscreen.");

      target.dataset.doubleClickFlag = "true";

      if (target.dataset.clickTimeout) {
        clearTimeout(parseInt(target.dataset.clickTimeout));
        delete target.dataset.clickTimeout;
      }

      if (target.requestFullscreen) {
        target.requestFullscreen().catch((error) => {
          logger.debug("Fullscreen request failed.", error);
        });
      } else {
        const targetAny = /** @type {any} */ (target);
        if (targetAny.webkitRequestFullscreen) {
          targetAny.webkitRequestFullscreen();
        } else if (targetAny.mozRequestFullScreen) {
          targetAny.mozRequestFullScreen();
        } else if (targetAny.msRequestFullscreen) {
          targetAny.msRequestFullscreen();
        }
      }

      setTimeout(() => {
        delete target.dataset.doubleClickFlag;
      }, 500);
    };

    videos.forEach((video) => {
      video.addEventListener("click", clickVideoHandle);
      video.addEventListener("dblclick", dblClickVideoHandle);
      video.addEventListener("error", () =>
        logger.warn("A chat media video could not be loaded.", { src: video.dataset.src ?? video.src }),
      );
    });
  }
};
