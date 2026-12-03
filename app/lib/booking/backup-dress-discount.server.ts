const CREATE_AUTOMATIC_APP_DISCOUNT = `#graphql
  mutation CreateBackupDressAutomaticDiscount(
    $functionId: String!
    $title: String!
  ) {
    discountAutomaticAppCreate(
      automaticAppDiscount: {
        title: $title
        functionId: $functionId
        startsAt: "2020-01-01T00:00:00Z"
        combinesWith: {
          orderDiscounts: false
          productDiscounts: true
          shippingDiscounts: true
        }
      }
    ) {
      automaticAppDiscount {
        discountId
      }
      userErrors {
        field
        message
      }
    }
  }
`;

const LIST_AUTOMATIC_APP_DISCOUNTS = `#graphql
  query ListAutomaticAppDiscounts {
    automaticDiscountNodes(first: 50) {
      nodes {
        id
        automaticDiscount {
          ... on DiscountAutomaticApp {
            title
            status
            discountId
            appDiscountType {
              functionId
            }
          }
        }
      }
    }
  }
`;

const ACTIVATE_AUTOMATIC_DISCOUNT = `#graphql
  mutation ActivateAutomaticDiscount($id: ID!) {
    discountAutomaticActivate(id: $id) {
      automaticDiscountNode {
        id
      }
      userErrors {
        field
        message
      }
    }
  }
`;

const FIND_SHOPIFY_FUNCTIONS = `#graphql
  query FindShopifyFunctions {
    shopifyFunctions(first: 25) {
      nodes {
        id
        title
        apiType
      }
    }
  }
`;

const SHOP_CHECKOUT_ELIGIBILITY = `#graphql
  query ShopCheckoutDiscountEligibility {
    shop {
      plan {
        shopifyPlus
        partnerDevelopment
        displayName
      }
    }
  }
`;

import { BACKUP_DRESS_DISCOUNT_TITLE } from "./backup-dress-discount";

const BACKUP_FUNCTION_TITLE_HINTS = ["backup dress", "drobebook", "clutch"];

export type CheckoutDiscountEligibility = {
  allowed: boolean;
  planDisplayName: string | null;
  reason: string | null;
};

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function normalizeShopifyFunctionId(functionId: string): string {
  const trimmed = functionId.trim();
  if (!trimmed) {
    return trimmed;
  }
  if (trimmed.startsWith("gid://")) {
    return trimmed;
  }
  if (/^\d+$/.test(trimmed)) {
    return `gid://shopify/ShopifyFunction/${trimmed}`;
  }
  return trimmed;
}

function functionIdsMatch(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b) {
    return false;
  }
  const na = normalizeShopifyFunctionId(a);
  const nb = normalizeShopifyFunctionId(b);
  if (na === nb) {
    return true;
  }
  const numA = na.match(/(\d+)$/)?.[1];
  const numB = nb.match(/(\d+)$/)?.[1];
  return Boolean(numA && numB && numA === numB);
}

export function humanizeAutomaticDiscountErrors(messages: string[]): string[] {
  return messages.map((message) => {
    const lower = message.toLowerCase();
    if (lower.includes("shopify plus") || lower.includes("plus plan")) {
      return [
        "Shopify does not allow activating checkout discount Functions on this store",
        "(custom single-store apps require Shopify Plus).",
        "Pop-up and cart still show the discounted hire price;",
        "checkout uses the full product variant price unless you upgrade to Plus",
        "or install DrobeBook from the public App Store.",
      ].join(" ");
    }
    if (lower.includes("write_discounts") || lower.includes("access denied")) {
      return "Approve the write_discounts permission: close DrobeBook, open it again from Shopify Admin, accept access, then activate.";
    }
    if (lower.includes("function") && lower.includes("not found")) {
      return "Deploy the gown-backup-discount extension (shopify app deploy), then try again.";
    }
    return message;
  });
}

export async function getCheckoutDiscountEligibility(
  admin: AdminGraphql,
): Promise<CheckoutDiscountEligibility> {
  const response = await admin.graphql(SHOP_CHECKOUT_ELIGIBILITY);
  const json = (await response.json()) as {
    data?: {
      shop?: {
        plan?: {
          shopifyPlus?: boolean;
          partnerDevelopment?: boolean;
          displayName?: string | null;
        };
      };
    };
    errors?: Array<{ message: string }>;
  };

  const plan = json.data?.shop?.plan;
  const planDisplayName = plan?.displayName?.trim() || null;
  const allowed = plan?.shopifyPlus === true || plan?.partnerDevelopment === true;

  if (json.errors?.length) {
    return {
      allowed: true,
      planDisplayName,
      reason: null,
    };
  }

  return {
    allowed,
    planDisplayName,
    reason: allowed
      ? null
      : `Plan ${planDisplayName ?? "on this store"}: checkout discount Functions need Shopify Plus for custom apps (cart clutch display still works).`,
  };
}

type AdminGraphql = {
  graphql: (
    query: string,
    options?: { variables?: Record<string, unknown> },
  ) => Promise<Response>;
};

export type BackupDressDiscountStatus = {
  functionId: string | null;
  functionTitle: string | null;
  discountNodeId: string | null;
  discountTitle: string | null;
  discountStatus: string | null;
  active: boolean;
  loadErrors: string[];
  eligibility: CheckoutDiscountEligibility;
};

export const EMPTY_BACKUP_DRESS_DISCOUNT_STATUS: BackupDressDiscountStatus = {
  functionId: null,
  functionTitle: null,
  discountNodeId: null,
  discountTitle: null,
  discountStatus: null,
  active: false,
  loadErrors: [],
  eligibility: {
    allowed: true,
    planDisplayName: null,
    reason: null,
  },
};

function pickUserErrors(
  userErrors: Array<{ message: string }> | undefined,
  errors: Array<{ message: string }> | undefined,
): string[] {
  return [
    ...(errors ?? []).map((error) => error.message),
    ...(userErrors ?? []).map((error) => error.message),
  ].filter(Boolean);
}

export async function resolveBackupDressFunctionId(
  admin: AdminGraphql,
): Promise<{ id: string | null; title: string | null }> {
  const envId = process.env.BACKUP_DRESS_FUNCTION_ID?.trim();
  if (envId) {
    return { id: envId, title: "Backup dress hire discount (env)" };
  }

  const response = await admin.graphql(FIND_SHOPIFY_FUNCTIONS);
  const json = (await response.json()) as {
    data?: {
      shopifyFunctions?: {
        nodes?: Array<{
          id: string;
          title?: string | null;
          apiType?: string | null;
        }>;
      };
    };
    errors?: Array<{ message: string }>;
  };

  const nodes = json.data?.shopifyFunctions?.nodes ?? [];
  if (json.errors?.length) {
    console.warn(
      "[backup-dress-discount] shopifyFunctions:",
      json.errors.map((error) => error.message).join("; "),
    );
    return { id: null, title: null };
  }
  const match =
    nodes.find((node) =>
      BACKUP_FUNCTION_TITLE_HINTS.some((hint) =>
        String(node.title ?? "")
          .toLowerCase()
          .includes(hint),
      ),
    ) ??
    nodes.find((node) =>
      String(node.apiType ?? "").includes("purchase.product-discount"),
    );

  return {
    id: match?.id ?? null,
    title: match?.title ?? null,
  };
}

function discountNodeMatchesApp(
  node: {
    automaticDiscount?: {
      title?: string | null;
      appDiscountType?: { functionId?: string | null } | null;
    } | null;
  },
  functionId: string | null,
): boolean {
  const title = String(node.automaticDiscount?.title ?? "").toLowerCase();
  const nodeFunctionId = node.automaticDiscount?.appDiscountType?.functionId ?? null;

  if (functionIdsMatch(nodeFunctionId, functionId)) {
    return true;
  }

  if (node.automaticDiscount?.title === BACKUP_DRESS_DISCOUNT_TITLE) {
    return true;
  }

  return BACKUP_FUNCTION_TITLE_HINTS.some((hint) => title.includes(hint));
}

async function activateDiscountNode(
  admin: AdminGraphql,
  discountNodeId: string,
): Promise<{ ok: boolean; errors: string[]; discountNodeId: string }> {
  const activateResponse = await admin.graphql(ACTIVATE_AUTOMATIC_DISCOUNT, {
    variables: { id: discountNodeId },
  });
  const activateJson = (await activateResponse.json()) as {
    data?: {
      discountAutomaticActivate?: {
        automaticDiscountNode?: { id: string } | null;
        userErrors?: Array<{ message: string }>;
      };
    };
    errors?: Array<{ message: string }>;
  };

  const errors = humanizeAutomaticDiscountErrors(
    pickUserErrors(
      activateJson.data?.discountAutomaticActivate?.userErrors,
      activateJson.errors,
    ),
  );

  return {
    ok: errors.length === 0,
    errors,
    discountNodeId:
      activateJson.data?.discountAutomaticActivate?.automaticDiscountNode?.id ??
      discountNodeId,
  };
}

export async function getBackupDressDiscountStatus(
  admin: AdminGraphql,
): Promise<BackupDressDiscountStatus> {
  const loadErrors: string[] = [];
  const eligibility = await getCheckoutDiscountEligibility(admin);
  const { id: functionId, title: functionTitle } =
    await resolveBackupDressFunctionId(admin);

  const listResponse = await admin.graphql(LIST_AUTOMATIC_APP_DISCOUNTS);
  const listJson = (await listResponse.json()) as {
    data?: {
      automaticDiscountNodes?: {
        nodes?: Array<{
          id: string;
          automaticDiscount?: {
            title?: string | null;
            status?: string | null;
            discountId?: string | null;
            appDiscountType?: { functionId?: string | null } | null;
          } | null;
        }>;
      };
    };
    errors?: Array<{ message: string }>;
  };

  if (listJson.errors?.length) {
    loadErrors.push(
      listJson.errors.map((error) => error.message).join("; "),
    );
  }

  const discountNode = (listJson.data?.automaticDiscountNodes?.nodes ?? []).find(
    (node) => discountNodeMatchesApp(node, functionId),
  );

  const status = discountNode?.automaticDiscount?.status ?? null;

  return {
    functionId,
    functionTitle,
    discountNodeId: discountNode?.id ?? null,
    discountTitle: discountNode?.automaticDiscount?.title ?? null,
    discountStatus: status,
    active: status === "ACTIVE",
    loadErrors,
    eligibility,
  };
}

export type EnsureBackupDressDiscountResult = {
  ok: boolean;
  created: boolean;
  activated: boolean;
  discountNodeId: string | null;
  errors: string[];
};

export async function ensureBackupDressAutomaticDiscount(
  admin: AdminGraphql,
  functionId?: string | null,
): Promise<EnsureBackupDressDiscountResult> {
  const eligibility = await getCheckoutDiscountEligibility(admin);
  if (!eligibility.allowed) {
    return {
      ok: false,
      created: false,
      activated: false,
      discountNodeId: null,
      errors: eligibility.reason ? [eligibility.reason] : [],
    };
  }

  const resolvedRaw =
    functionId?.trim() ||
    (await resolveBackupDressFunctionId(admin)).id ||
    "";
  const resolved = normalizeShopifyFunctionId(resolvedRaw);

  if (!resolved) {
    return {
      ok: false,
      created: false,
      activated: false,
      discountNodeId: null,
      errors: [
        "Shopify function not found. Deploy the app extension (gown-backup-discount), then open this page again.",
      ],
    };
  }

  const status = await getBackupDressDiscountStatus(admin);

  if (status.discountNodeId && status.active) {
    return {
      ok: true,
      created: false,
      activated: false,
      discountNodeId: status.discountNodeId,
      errors: [],
    };
  }

  if (status.discountNodeId && !status.active) {
    const activateResult = await activateDiscountNode(admin, status.discountNodeId);
    return {
      ok: activateResult.ok,
      created: false,
      activated: activateResult.ok,
      discountNodeId: activateResult.discountNodeId,
      errors: activateResult.errors,
    };
  }

  const response = await admin.graphql(CREATE_AUTOMATIC_APP_DISCOUNT, {
    variables: {
      functionId: resolved,
      title: BACKUP_DRESS_DISCOUNT_TITLE,
    },
  });

  const json = (await response.json()) as {
    data?: {
      discountAutomaticAppCreate?: {
        automaticAppDiscount?: { discountId?: string | null } | null;
        userErrors?: Array<{ message: string }>;
      };
    };
    errors?: Array<{ message: string }>;
  };

  const errors = humanizeAutomaticDiscountErrors(
    pickUserErrors(
      json.data?.discountAutomaticAppCreate?.userErrors,
      json.errors,
    ),
  );

  if (errors.length) {
    return {
      ok: false,
      created: false,
      activated: false,
      discountNodeId: null,
      errors,
    };
  }

  let afterCreate: BackupDressDiscountStatus | null = null;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    afterCreate = await getBackupDressDiscountStatus(admin);
    if (afterCreate.discountNodeId) {
      break;
    }
    await sleep(350 * (attempt + 1));
  }

  if (!afterCreate?.discountNodeId) {
    return {
      ok: false,
      created: true,
      activated: false,
      discountNodeId: null,
      errors: [
        "Discount was created but could not be loaded yet. Wait a few seconds and click Activate again.",
      ],
    };
  }

  if (afterCreate.active) {
    return {
      ok: true,
      created: true,
      activated: true,
      discountNodeId: afterCreate.discountNodeId,
      errors: [],
    };
  }

  const activateResult = await activateDiscountNode(
    admin,
    afterCreate.discountNodeId,
  );
  const finalStatus = activateResult.ok
    ? await getBackupDressDiscountStatus(admin)
    : afterCreate;

  return {
    ok: activateResult.ok && finalStatus.active,
    created: true,
    activated: activateResult.ok && finalStatus.active,
    discountNodeId: activateResult.discountNodeId,
    errors: activateResult.errors,
  };
}