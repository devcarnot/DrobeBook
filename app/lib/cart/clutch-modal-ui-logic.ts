/** Storefront clutch upsell modal — UI pin + footer rules (tested; mirrored in cart-clutch-upsell.js). */

export const CLUTCH_MODAL_UI_PIN_MS = 10 * 60 * 1000;

export function isModalUiPinned(pinnedUntilMs: number, now = Date.now()): boolean {
  return pinnedUntilMs > now;
}

/** When cart sync runs, do not clear an optimistically “added” card while the modal pin is active. */
export function shouldPreserveCardAddedUi(
  linePresentInCart: boolean,
  cardPinned: boolean,
  modalPinned: boolean,
): boolean {
  if (linePresentInCart) {
    return false;
  }
  return cardPinned && modalPinned;
}

export type ClutchModalFooterMode = "checkout-only" | "skip-only";

export function resolveClutchModalFooterMode(input: {
  modalPinned: boolean;
  cartHasLinkedClutch: boolean;
  hasAddedOrPinnedCards: boolean;
}): ClutchModalFooterMode {
  if (input.modalPinned || input.cartHasLinkedClutch || input.hasAddedOrPinnedCards) {
    return "checkout-only";
  }
  return "skip-only";
}

export function modalUiPinnedUntil(now = Date.now()): number {
  return now + CLUTCH_MODAL_UI_PIN_MS;
}