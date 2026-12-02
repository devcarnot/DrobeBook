import { describe, expect, it } from "vitest";

import {
  extractColoursFromColorPatternMetafield,
  extractProductColour,
  mergeProductColours,
} from "./search-by-date.server";

describe("extractProductColour", () => {
  it("reads Color from the matched variant", () => {
    const colour = extractProductColour(
      {
        options: [{ name: "Color", values: ["Black", "Espresso"] }],
      },
      {
        selectedOptions: [
          { name: "Size", value: "6" },
          { name: "Color", value: "Espresso" },
        ],
      },
    );
    expect(colour).toBe("Espresso");
  });

  it("supports Colour spelling", () => {
    const colour = extractProductColour(
      {
        options: [{ name: "Colour", values: ["Into Blue"] }],
      },
      {
        selectedOptions: [
          { name: "Size", value: "8" },
          { name: "Colour", value: "Into Blue" },
        ],
      },
    );
    expect(colour).toBe("Into Blue");
  });

  it("returns null when no colour option exists", () => {
    const colour = extractProductColour(
      {
        options: [{ name: "Size", values: ["6", "8"] }],
      },
      {
        selectedOptions: [{ name: "Size", value: "6" }],
      },
    );
    expect(colour).toBeNull();
  });
});

describe("extractColoursFromColorPatternMetafield", () => {
  it("reads colour labels from taxonomy metaobject references", () => {
    const colours = extractColoursFromColorPatternMetafield({
      type: "list.metaobject_reference",
      references: {
        nodes: [
          {
            displayName: "Blue",
            fields: [
              { key: "label", value: "Blue" },
              { key: "color", value: "#005BD3" },
            ],
          },
          {
            displayName: "White",
            fields: [{ key: "label", value: "White" }],
          },
        ],
      },
    });
    expect(colours).toEqual(["Blue", "White"]);
  });

  it("reads jsonValue colour labels when storefront uses array of objects", () => {
    const colours = extractColoursFromColorPatternMetafield({
      jsonValue: [
        { label: "Blue", color: "#005BD3" },
        { label: "White", color: "#FFFFFF" },
      ],
    });
    expect(colours).toEqual(["Blue", "White"]);
  });

  it("resolves taxonomy metaobject GIDs via label map instead of showing raw GIDs", () => {
    const gid = "gid://shopify/Metaobject/1430016365309";
    const gidLabelMap = new Map<string, string>([[gid, "Blue"]]);
    const colours = extractColoursFromColorPatternMetafield(
      { jsonValue: [gid, "gid://shopify/Metaobject/999"] },
      gidLabelMap,
    );
    expect(colours).toEqual(["Blue"]);
  });
});

describe("mergeProductColours", () => {
  it("merges variant, option, and category metafield colours", () => {
    const colours = mergeProductColours({
      product: {
        options: [{ name: "Size", values: ["6", "8"] }],
        colorPatternMetafield: {
          references: {
            nodes: [
              { displayName: "Blue", fields: [{ key: "label", value: "Blue" }] },
              { displayName: "White", fields: [{ key: "label", value: "White" }] },
            ],
          },
        },
      },
      variantColours: [],
    });
    expect(colours).toEqual(["Blue", "White"]);
  });
});
