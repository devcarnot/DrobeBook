export const SEARCH_CATEGORY_OPTIONS = [
  "New In",
  "Dresses",
  "Sets",
  "Midis",
  "Minis",
  "Maxis",
  "Vintage Edit",
] as const;

export const SEARCH_OCCASION_OPTIONS = [
  "Sparkly",
  "Black Tie",
  "Formal",
  "Wedding Guest",
  "Cocktail",
  "Not Too Dressy",
] as const;

export type SearchCategoryOption = (typeof SEARCH_CATEGORY_OPTIONS)[number];
export type SearchOccasionOption = (typeof SEARCH_OCCASION_OPTIONS)[number];

const CATEGORY_TAG_MAP: Record<SearchCategoryOption, string[]> = {
  "New In": ["new-in", "new in", "newin"],
  Dresses: ["dresses", "dress"],
  Sets: ["sets", "set"],
  Midis: ["midi-dresses", "midis", "midi", "midi-dress"],
  Minis: ["minidress", "minis", "mini", "mini-dress", "mini-dresses"],
  Maxis: ["maxis", "maxi", "maxi-dress", "maxi-dresses"],
  "Vintage Edit": ["vintage", "vintage edit", "vintage-edit"],
};

const OCCASION_TAG_MAP: Record<SearchOccasionOption, string[]> = {
  Sparkly: ["sparkly"],
  "Black Tie": ["black tie", "black-tie"],
  Formal: ["formal"],
  "Wedding Guest": ["wedding guest", "wedding-guest"],
  Cocktail: ["cocktail"],
  "Not Too Dressy": ["not too dressy", "not-too-dressy"],
};

const VINTAGE_COLLECTION_HANDLES = new Set([
  "vintage",
  "vintage-collection",
  "the-devil-vintage",
  "vintage-designer-derby-day-collection",
]);

function normalizeToken(value: string): string {
  return value.trim().toLowerCase().replace(/[_]+/g, "-").replace(/\s+/g, " ");
}

function tagSet(tags: string[] | null | undefined): Set<string> {
  return new Set((tags ?? []).map((tag) => normalizeToken(String(tag))).filter(Boolean));
}

function matchesAny(tags: Set<string>, aliases: string[]): boolean {
  return aliases.some((alias) => tags.has(normalizeToken(alias)));
}

export function classifySearchCategories(input: {
  tags?: string[] | null;
  collections?: string[] | null;
}): SearchCategoryOption[] {
  const tags = tagSet(input.tags);
  const collections = new Set(
    (input.collections ?? []).map((handle) => normalizeToken(handle)).filter(Boolean),
  );
  const vintageFromCollection = [...collections].some((handle) =>
    VINTAGE_COLLECTION_HANDLES.has(handle),
  );

  return SEARCH_CATEGORY_OPTIONS.filter((label) => {
    if (label === "Vintage Edit") {
      return vintageFromCollection || matchesAny(tags, CATEGORY_TAG_MAP[label]);
    }
    return matchesAny(tags, CATEGORY_TAG_MAP[label]);
  });
}

export function classifySearchOccasions(
  tags?: string[] | null,
): SearchOccasionOption[] {
  const normalized = tagSet(tags);
  return SEARCH_OCCASION_OPTIONS.filter((label) =>
    matchesAny(normalized, OCCASION_TAG_MAP[label]),
  );
}
