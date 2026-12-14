/**
 * Small jQuery helpers used by the chat media controls.
 * @module
 */

/** @import { JQuery } from "../../types.js" */

/**
 * Build a jQuery collection from an HTML string.
 * @param {string} html
 * @returns {JQuery}
 */
export const create = (html) => $(html);

/**
 * Insert a node before a reference node.
 * @param {JQuery} referenceNode
 * @param {JQuery} newNode
 * @returns {void}
 */
export const before = (referenceNode, newNode) => referenceNode.before(newNode);

/**
 * Insert a node after a reference node.
 * @param {JQuery} referenceNode
 * @param {JQuery} newNode
 * @returns {void}
 */
export const after = (referenceNode, newNode) => referenceNode.after(newNode);

/**
 * Find a selector inside an optional parent.
 * @param {string} selector
 * @param {JQuery | HTMLElement | HTMLElement[]} [parentNode]
 * @returns {JQuery}
 */
export const find = (selector, parentNode = undefined) => {
  if (parentNode) {
    if (parentNode.find && typeof parentNode.find === "function") {
      return parentNode.find(selector);
    }
    if (parentNode.querySelector) {
      const found = parentNode.querySelector(selector);
      return found ? $(found) : $();
    }
    if (parentNode[0] && parentNode[0].querySelector) {
      const found = parentNode[0].querySelector(selector);
      return found ? $(found) : $();
    }
    return $(parentNode).find(selector);
  }
  return $(selector);
};

/**
 * Append a node to a parent.
 * @param {JQuery} parentNode
 * @param {JQuery} newNode
 * @returns {void}
 */
export const append = (parentNode, newNode) => parentNode.append(newNode);

/**
 * Register an event handler.
 * @param {JQuery} parentNode
 * @param {string} eventType
 * @param {(event: Event) => void} eventFunction
 * @returns {void}
 */
export const on = (parentNode, eventType, eventFunction) => parentNode.on(eventType, eventFunction);

/**
 * Trigger a DOM event.
 * @param {JQuery} parentNode
 * @param {string} eventType
 * @returns {void}
 */
export const trigger = (parentNode, eventType) => parentNode.trigger(eventType);

/**
 * Remove one or more CSS classes.
 * @param {JQuery} parentNode
 * @param {string} classString
 * @returns {void}
 */
export const removeClass = (parentNode, classString) => parentNode.removeClass(classString);

/**
 * Add one or more CSS classes.
 * @param {JQuery} parentNode
 * @param {string} classString
 * @returns {void}
 */
export const addClass = (parentNode, classString) => parentNode.addClass(classString);

/**
 * Remove a node from the document.
 * @param {JQuery} node
 * @returns {void}
 */
export const remove = (node) => node.remove();

/**
 * Read or write an attribute.
 * @param {JQuery} node
 * @param {string} attrId
 * @param {string} [attrValue]
 * @returns {JQuery | string | undefined}
 */
export const attr = (node, attrId, attrValue = undefined) =>
  attrValue ? node.attr(attrId, attrValue) : node.attr(attrId);

/**
 * Remove an attribute.
 * @param {JQuery} node
 * @param {string} attrId
 * @returns {void}
 */
export const removeAttr = (node, attrId) => node.removeAttr(attrId);

/**
 * Move the keyboard focus to a node.
 * @param {JQuery} node
 * @returns {void}
 */
export const focus = (node) => node.focus();

/**
 * Scroll a container to its bottom edge.
 * @param {JQuery} node
 * @returns {void}
 */
export const scrollBottom = (node) => node.animate({ scrollTop: node.height() });

/**
 * Iterate over a jQuery collection.
 * @param {JQuery} node
 * @param {(index: number, element: HTMLElement) => void} handler
 * @returns {void}
 */
export const each = (node, handler) => node.each(handler);
