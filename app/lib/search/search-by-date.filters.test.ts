import { describe, expect, it } from "vitest";

import {
  classifySearchCategories,
  classifySearchOccasions,
} from "./search-filters";

describe("search collection filters", () => {
  it("maps mini dress tags onto the collection category and occasion labels", () => {
    expect(
      classifySearchCategories({
        tags: ["cocktail", "Dresses", "Minidress", "New-In", "Not Too Dressy"],
      }),
    ).toEqual(["New In", "Dresses", "Minis"]);

    expect(
      classifySearchOccasions([
        "cocktail",
        "Dresses",
        "Minidress",
        "New-In",
        "Not Too Dressy",
      ]),
    ).toEqual(["Cocktail", "Not Too Dressy"]);
  });

  it("maps maxi, midi, set, and occasion tags used on the collection page", () => {
    expect(
      classifySearchCategories({
        tags: ["Black Tie", "Booking", "cocktail", "Dresses", "Formal", "Maxis"],
      }),
    ).toEqual(["Dresses", "Maxis"]);

    expect(
      classifySearchOccasions([
        "Black Tie",
        "cocktail",
        "Formal",
        "sparkly",
        "Wedding Guest",
      ]),
    ).toEqual(["Sparkly", "Black Tie", "Formal", "Wedding Guest", "Cocktail"]);

    expect(classifySearchCategories({ tags: ["Sets", "Midi-Dresses"] })).toEqual([
      "Sets",
      "Midis",
    ]);
  });

  it("treats vintage collections as Vintage Edit", () => {
    expect(
      classifySearchCategories({
        tags: ["Dresses"],
        collections: ["vintage-collection"],
      }),
    ).toEqual(["Dresses", "Vintage Edit"]);
  });
});
