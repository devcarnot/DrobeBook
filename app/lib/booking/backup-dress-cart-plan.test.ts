import { describe, expect, it } from "vitest";

import { applyCatalogHirePrices } from "./backup-dress-cart-plan.server";
import {
  BACKUP_HIRE_TIER,
  computeBackupDressAssignments,
  MAIN_HIRE_TIER,
} from "./backup-dress-pricing";

const hireProperties = {
  _Size: "6",
  _Duration: "4 Days",
  "Delivery Date": "1 January 2027",
  "Return Date": "4 January 2027",
  "Event Date": "4 January 2027",
};

describe("applyCatalogHirePrices", () => {
  it("ranks from catalog hire price when both cart lines are already backup-priced", () => {
    const lines = applyCatalogHirePrices(
      [
        {
          key: "romeo",
          variantId: "romeo-backup",
          priceCents: 2_200,
          properties: hireProperties,
          productTitle: "Ancegria Romeo Gown",
        },
        {
          key: "jude",
          variantId: "jude-backup",
          priceCents: 2_200,
          properties: { ...hireProperties, _Size: "M" },
          productTitle: "Ancegria Jude Set",
        },
      ],
      {
        variants: {
          "romeo-backup": {
            mainVariantId: "romeo-main",
            backupVariantId: "romeo-backup",
            mainPriceCents: 14_700,
            backupPriceCents: 2_940,
            isBackupVariant: true,
          },
          "jude-backup": {
            mainVariantId: "jude-main",
            backupVariantId: "jude-backup",
            mainPriceCents: 11_000,
            backupPriceCents: 2_200,
            isBackupVariant: true,
          },
        },
      },
    );

    const assignments = computeBackupDressAssignments(lines);
    expect(assignments.find((row) => row.key === "romeo")?.tier).toBe(MAIN_HIRE_TIER);
    expect(assignments.find((row) => row.key === "jude")?.tier).toBe(BACKUP_HIRE_TIER);
  });
});
