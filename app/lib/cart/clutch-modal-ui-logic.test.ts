import { describe, expect, it } from "vitest";

import {
  CLUTCH_MODAL_UI_PIN_MS,
  isModalUiPinned,
  modalUiPinnedUntil,
  resolveClutchModalFooterMode,
  shouldPreserveCardAddedUi,
} from "./clutch-modal-ui-logic";

describe("clutch modal UI pin", () => {
  it("pins for ten minutes", () => {
    const now = 1_000_000;
    expect(modalUiPinnedUntil(now)).toBe(now + CLUTCH_MODAL_UI_PIN_MS);
    expect(isModalUiPinned(modalUiPinnedUntil(now), now + 1)).toBe(true);
    expect(isModalUiPinned(modalUiPinnedUntil(now), now + CLUTCH_MODAL_UI_PIN_MS)).toBe(false);
  });

  it("preserves card UI when modal pinned and cart line missing", () => {
    expect(shouldPreserveCardAddedUi(false, true, true)).toBe(true);
    expect(shouldPreserveCardAddedUi(true, true, true)).toBe(false);
    expect(shouldPreserveCardAddedUi(false, true, false)).toBe(false);
    expect(shouldPreserveCardAddedUi(false, false, true)).toBe(false);
  });

  it("footer stays checkout-only while pinned or items added", () => {
    expect(
      resolveClutchModalFooterMode({
        modalPinned: true,
        cartHasLinkedClutch: false,
        hasAddedOrPinnedCards: false,
      }),
    ).toBe("checkout-only");

    expect(
      resolveClutchModalFooterMode({
        modalPinned: false,
        cartHasLinkedClutch: true,
        hasAddedOrPinnedCards: false,
      }),
    ).toBe("checkout-only");

    expect(
      resolveClutchModalFooterMode({
        modalPinned: false,
        cartHasLinkedClutch: false,
        hasAddedOrPinnedCards: true,
      }),
    ).toBe("checkout-only");

    expect(
      resolveClutchModalFooterMode({
        modalPinned: false,
        cartHasLinkedClutch: false,
        hasAddedOrPinnedCards: false,
      }),
    ).toBe("skip-only");
  });
});