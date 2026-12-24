// @ts-check
import { DiscountApplicationStrategy } from "../generated/api";

/**
 * @typedef {import("../generated/api").RunInput} RunInput
 * @typedef {import("../generated/api").FunctionRunResult} FunctionRunResult
 */

const BACKUP_DISCOUNT_PERCENT = 80;

/**
 * @type {FunctionRunResult}
 */
const EMPTY_DISCOUNT = {
  discountApplicationStrategy: DiscountApplicationStrategy.All,
  discounts: [],
};

/**
 * @param {string | null | undefined}
 */
function normalizeToken(value) {
  return String(value ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/**
 * @param {{ value?: string | null } | null | undefined} attr
 */
function attributeTruthy(attr) {
  return /^true$/i.test(String(attr?.value ?? "").trim());
}

/**
 * @param {RunInput["cart"]["lines"][number]} line
 */
function isGownHireLine(line) {
  if (attributeTruthy(line.clutch)) {
    return false;
  }
  const productTitle =
    line.merchandise?.__typename === "ProductVariant"
      ? line.merchandise?.product?.title
      : "";
  if (/damage\s*protection/i.test(String(productTitle ?? ""))) {
    return false;
  }
  if (line.forItem?.value) {
    return false;
  }
  if (line.linkedBookingId?.value && !line.deliveryDate?.value) {
    return false;
  }
  if (!line.size?.value || !line.duration?.value) {
    return false;
  }
  return Boolean(line.deliveryDate?.value && line.returnDate?.value);
}

/**
 * @param {RunInput["cart"]["lines"][number]} line
 */
function hirePeriodGroupKey(line) {
  const delivery = normalizeToken(line.deliveryDate?.value);
  const returnDate = normalizeToken(line.returnDate?.value);
  const duration = normalizeToken(line.duration?.value);
  if (!delivery || !returnDate) {
    return null;
  }
  return `${delivery}|${returnDate}|${duration}`;
}

/**
 * @param {number} total
 */
function allocateHireTierCounts(total) {
  if (total <= 0) {
    return { fullPriceCount: 0, backupCount: 0 };
  }
  return {
    fullPriceCount: Math.ceil(total / 2),
    backupCount: Math.floor(total / 2),
  };
}

/**
 * @param {string | null | undefined}
 */
function lineAmountCents(amount) {
  const parsed = Number.parseFloat(String(amount ?? "0"));
  if (!Number.isFinite(parsed)) {
    return 0;
  }
  return Math.round(parsed * 100);
}

/**
 * @param {RunInput["cart"]["lines"][number]} line
 */
function lineLooksLikeBackupVariant(line) {
  const variantTitle =
    line.merchandise?.__typename === "ProductVariant"
      ? String(line.merchandise?.title ?? "")
      : "";
  return /backup|80%/i.test(variantTitle);
}

/**
 * Rank and discount from the original hire price. Backup variants are already
 * 20% of Standard, so using their unit price would apply 80% twice.
 *
 * @param {RunInput["cart"]["lines"][number]} line
 */
function catalogAmountCents(line) {
  const quantity = Math.max(1, line.quantity ?? 1);
  const unitCents = lineAmountCents(line.cost?.amountPerQuantity?.amount);
  const subtotalCents = lineAmountCents(line.cost?.subtotalAmount?.amount);
  const catalogUnitCents =
    subtotalCents > 0 ? Math.round(subtotalCents / quantity) : unitCents;
  if (lineLooksLikeBackupVariant(line) && catalogUnitCents > 0) {
    return Math.round(catalogUnitCents / 0.2);
  }
  return catalogUnitCents || unitCents;
}

/**
 * @param {RunInput["cart"]["lines"][number]} line
 */
function alreadyChargedBackupPrice(line) {
  if (lineLooksLikeBackupVariant(line)) {
    return true;
  }
  const catalogCents = catalogAmountCents(line);
  const unitCents = lineAmountCents(line.cost?.amountPerQuantity?.amount);
  if (catalogCents <= 0 || unitCents <= 0) {
    return false;
  }
  return unitCents <= Math.round(catalogCents * 0.2) + 1;
}

/**
 * @param {number} cents
 */
function formatDecimalAmount(cents) {
  return (Math.max(0, cents) / 100).toFixed(2);
}

/**
 * @param {RunInput} input
 * @returns {FunctionRunResult}
 */
export function run(input) {
  const lines = input?.cart?.lines ?? [];

  /** @type {FunctionRunResult["discounts"]} */
  const discounts = [];

  const eligible = lines.filter(isGownHireLine);

  if (eligible.length) {
    /** @type {Map<string, typeof eligible>} */
    const groups = new Map();

    for (const line of eligible) {
      const key = hirePeriodGroupKey(line);
      if (!key) {
        continue;
      }
      const bucket = groups.get(key) ?? [];
      bucket.push(line);
      groups.set(key, bucket);
    }

    /** @type {Array<{ cartLine: { id: string }, quantity: number }>} */
    const targets = [];

    for (const groupLines of groups.values()) {
      const sorted = [...groupLines].sort(
        (a, b) => catalogAmountCents(b) - catalogAmountCents(a),
      );
      const { fullPriceCount } = allocateHireTierCounts(sorted.length);

      sorted.forEach((line, index) => {
        if (index < fullPriceCount) {
          return;
        }
        if (alreadyChargedBackupPrice(line)) {
          return;
        }
        targets.push({
          cartLine: { id: line.id },
          quantity: line.quantity ?? 1,
        });
      });
    }

    if (targets.length) {
      discounts.push({
        targets,
        value: {
          percentage: {
            value: String(BACKUP_DISCOUNT_PERCENT),
          },
        },
        message: "Backup dress — 80% off",
      });
    }
  }

  /** @type {Map<string, typeof lines>} */
  const clutchByPercent = new Map();

  for (const line of lines) {
    if (!attributeTruthy(line.clutch)) {
      continue;
    }

    const unitCents = lineAmountCents(line.cost?.amountPerQuantity?.amount);
    const hireCents = lineAmountCents(line.clutchHirePrice?.value);

    if (hireCents > 0 && unitCents > 0 && hireCents < unitCents) {
      discounts.push({
        targets: [
          {
            cartLine: { id: line.id },
            quantity: line.quantity ?? 1,
          },
        ],
        value: {
          fixedAmount: {
            amount: formatDecimalAmount(unitCents - hireCents),
            appliesToEachItem: true,
          },
        },
        message: "Clutch hire discount",
      });
      continue;
    }

    const pct = Number.parseFloat(String(line.clutchDiscountPct?.value ?? ""));
    if (!Number.isFinite(pct) || pct <= 0 || pct > 90) {
      continue;
    }
    const key = String(pct);
    const bucket = clutchByPercent.get(key) ?? [];
    bucket.push(line);
    clutchByPercent.set(key, bucket);
  }

  for (const [pct, clutchLines] of clutchByPercent) {
    discounts.push({
      targets: clutchLines.map((line) => ({
        cartLine: { id: line.id },
        quantity: line.quantity ?? 1,
      })),
      value: {
        percentage: {
          value: pct,
        },
      },
      message: "Clutch hire discount",
    });
  }

  if (!discounts.length) {
    return EMPTY_DISCOUNT;
  }

  return {
    discountApplicationStrategy: DiscountApplicationStrategy.All,
    discounts,
  };
}