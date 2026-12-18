import {
  DEFAULT_APPOINTMENT_DURATIONS,
  normalizeAppointmentDurations,
  syncLegacyDurationLabels,
  type AppointmentDurationOption,
} from "./appointment/appointment-durations";
import { normalizeHireTerms, type HireTerm } from "./hire-terms";
import { normalizeHireDurations } from "./hire-durations";
import {
  DEFAULT_WIDGET_CONFIG,
  parseWidgetConfig,
  serializeWidgetConfig,
  type WidgetConfig,
} from "./shop-settings";
import {
  normalizeWidgetBackground,
  normalizeWidgetFontFamily,
  normalizeWidgetFontSize,
  parseWidgetFieldRadius,
  parseWidgetVisibleFields,
} from "./widget-appearance";
import { parseWidgetColors } from "./widget-colors";
import {
  DEFAULT_BUFFER_CONFIG,
  parseBufferConfig,
  type BufferConfig,
} from "./booking/buffer-config";
import {
  DEFAULT_SEARCH_COLORS,
  parseSearchColors,
  searchColorsFromFormData,
  type SearchColorScheme,
} from "./search-colors";
import {
  DEFAULT_SEARCH_LAYOUT,
  parseSearchLayout,
  searchLayoutFromFormData,
  type SearchLayoutSettings,
} from "./search-layout";
import {
  DEFAULT_NOTIFICATIONS_CONFIG,
  normalizeNotificationsConfig,
} from "./notifications/notification-config";
import type { NotificationsConfig } from "./notifications/notification.types";
import {
  DEFAULT_CLUTCH_UPSELL_CONFIG,
  clutchUpsellConfigFromFormData,
  normalizeClutchUpsellConfig,
  type ClutchUpsellConfig,
} from "./cart/clutch-upsell-config";
import {
  DEFAULT_BACKUP_DRESS_DISCOUNT_CONFIG,
  normalizeBackupDressDiscountConfig,
  type BackupDressDiscountConfig,
} from "./booking/backup-dress-discount-config";

export type AppointmentConfig = {
  introText: string;
  timezoneLabel: string;
  dayTypeLabel: string;
  weekdayDayLabel: string;
  weekendDayLabel: string;
  durationTypeLabel: string;
  duration50Label: string;
  duration30Label: string;
  duration20Label: string;
  appointmentDurations: AppointmentDurationOption[];
  weekdayStart: string;
  weekdayEnd: string;
  saturdayStart: string;
  saturdayEnd: string;
  sundayStart: string;
  sundayEnd: string;
  capacity50: number;
  capacity30: number;
  capacity20: number;
  changeRoomCount: number;
  slotInterval50: number;
  slotInterval30: number;
  slotInterval20: number;
  timeSlotLabel: string;
  slotPlaceholder: string;
  slotLoadingText: string;
  slotSoldOutText: string;
  slotAvailableSingularText: string;
  slotAvailablePluralText: string;
  loadingCalendarText: string;
  priceLabel: string;
  backLabel: string;
  selectTimeLabel: string;
  bookCheckoutLabel: string;
  confirmTitle: string;
  confirmSubtitle: string;
  additionalInfoTitle: string;
  availabilityNote: string;
  specificItemsLabel: string;
  specificItemsPlaceholder: string;
  eventDateLabel: string;
  availabilityCheckboxLabel: string;
  instagramLabel: string;
  tryOnTerms: HireTerm[];
  tryOnVariantId: string;
  tryOnProductTitle: string;
  tryOnPriceCents: number;
  creditEnabled: boolean;
  creditExpiryDays: number;
  creditRedemptionCollectionHandle: string;
};

export type SearchConfig = {
  pageTitle: string;
  formButtonLabel: string;
  deliveryExpressLabel: string;
  deliveryStudioLabel: string;
  eventDateLabel: string;
  sizeLabel: string;
  sizePlaceholder: string;
  sizeOptions: string;
  refineSearchLabel: string;
  emptyResultsLabel: string;
  loadingLabel: string;
  defaultDurationDays: number;
  collectionHandle: string;
  resultsPageUrl: string;
  colors: SearchColorScheme;
  layout: SearchLayoutSettings;
};

export type RentalDurationMode = "predefined" | "manual";

export type OnboardingConfig = {
  completed: boolean;
  rentalDurationMode: RentalDurationMode;
  durationModeConfirmed: boolean;
};

export type WaitlistConfig = {
  claimWindowHours: number;
};

export type ShopConfig = {
  widget: WidgetConfig;
  appointment: AppointmentConfig;
  search: SearchConfig;
  buffers: BufferConfig;
  onboarding: OnboardingConfig;
  waitlist: WaitlistConfig;
  notifications: NotificationsConfig;
  clutchUpsell: ClutchUpsellConfig;
  backupDressDiscount: BackupDressDiscountConfig;
};

export const DEFAULT_WAITLIST_CONFIG: WaitlistConfig = {
  claimWindowHours: 48,
};

export const DEFAULT_ONBOARDING_CONFIG: OnboardingConfig = {
  completed: false,
  rentalDurationMode: "predefined",
  durationModeConfirmed: false,
};

export const DEFAULT_APPOINTMENT_CONFIG: AppointmentConfig = {
  introText: "Select your appointment time",
  timezoneLabel: "Brisbane",
  dayTypeLabel: "Day",
  weekdayDayLabel: "Monday-Friday",
  weekendDayLabel: "Saturday-Sunday",
  durationTypeLabel: "Duration",
  duration50Label: "50 minute Appointment (recommended)",
  duration30Label: "30 minute Appointment",
  duration20Label: "20 minute (Cocktail wear & re-try only)",
  appointmentDurations: DEFAULT_APPOINTMENT_DURATIONS.map((entry) => ({ ...entry })),
  weekdayStart: "10:00",
  weekdayEnd: "17:00",
  saturdayStart: "10:00",
  saturdayEnd: "14:00",
  sundayStart: "10:00",
  sundayEnd: "13:00",
  capacity50: 1,
  capacity30: 1,
  capacity20: 1,
  changeRoomCount: 2,
  slotInterval50: 60,
  slotInterval30: 30,
  slotInterval20: 30,
  timeSlotLabel: "Available times",
  slotPlaceholder: "Select a time",
  slotLoadingText: "Loading times…",
  slotSoldOutText: "Sold out",
  slotAvailableSingularText: "1 Space Available",
  slotAvailablePluralText: "{count} Spaces Available",
  loadingCalendarText: "Loading availability…",
  priceLabel: "Price",
  backLabel: "Back",
  selectTimeLabel: "Select a Time",
  bookCheckoutLabel: "Book & Checkout",
  confirmTitle: "Confirm your appointment",
  confirmSubtitle: "Review your booking details before checkout.",
  additionalInfoTitle: "Additional information",
  availabilityNote: "Our styles book out, it is important to check availability:",
  specificItemsLabel: "Please list any specific items you would like to try on:",
  specificItemsPlaceholder: "Style & Size",
  eventDateLabel: "Your Event Date:",
  availabilityCheckboxLabel:
    "I have/will check outfit availability for my event date",
  instagramLabel: "Instagram handle",
  tryOnTerms: [
    {
      id: "try-on-terms",
      label: "I agree to the GK.Drobe try-on terms and conditions",
    },
  ],
  tryOnVariantId: "",
  tryOnProductTitle: "",
  tryOnPriceCents: 0,
  creditEnabled: true,
  creditExpiryDays: 90,
  creditRedemptionCollectionHandle: "",
};

export const DEFAULT_SEARCH_CONFIG: SearchConfig = {
  pageTitle: "Search By Date",
  formButtonLabel: "Find your dream 'Fit",
  deliveryExpressLabel: "Express Post",
  deliveryStudioLabel: "Sydney Studio Pickup",
  eventDateLabel: "Your event date",
  sizeLabel: "Size",
  sizePlaceholder: "Select size",
  sizeOptions: "S,M,L,6,8,10,12,14",
  refineSearchLabel: "Search",
  emptyResultsLabel: "No gowns found for these dates and size.",
  loadingLabel: "Searching available gowns…",
  defaultDurationDays: 4,
  collectionHandle: "all",
  resultsPageUrl: "/pages/search-by-date",
  colors: { ...DEFAULT_SEARCH_COLORS },
  layout: { ...DEFAULT_SEARCH_LAYOUT },
};

function parseIntegerField(
  value: FormDataEntryValue | null,
  fallback: number,
): number {
  const parsed = Number.parseInt(String(value ?? ""), 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function parseAppointmentDurationsField(formData: FormData) {
  const raw = String(formData.get("appointmentDurationsJson") ?? "").trim();
  if (!raw) {
    return DEFAULT_APPOINTMENT_DURATIONS.map((entry) => ({ ...entry }));
  }

  try {
    return normalizeAppointmentDurations(JSON.parse(raw));
  } catch {
    return DEFAULT_APPOINTMENT_DURATIONS.map((entry) => ({ ...entry }));
  }
}

function parseTryOnTermsField(formData: FormData) {
  const raw = String(formData.get("tryOnTermsJson") ?? "").trim();
  if (!raw) {
    return DEFAULT_APPOINTMENT_CONFIG.tryOnTerms.map((entry) => ({ ...entry }));
  }

  try {
    return normalizeHireTerms(JSON.parse(raw));
  } catch {
    return DEFAULT_APPOINTMENT_CONFIG.tryOnTerms.map((entry) => ({ ...entry }));
  }
}

export function appointmentConfigFromFormData(formData: FormData): AppointmentConfig {
  const appointmentDurations = parseAppointmentDurationsField(formData);
  const legacyDurationLabels = syncLegacyDurationLabels(appointmentDurations);

  return {
    introText: String(formData.get("introText") ?? DEFAULT_APPOINTMENT_CONFIG.introText),
    timezoneLabel: String(
      formData.get("timezoneLabel") ?? DEFAULT_APPOINTMENT_CONFIG.timezoneLabel,
    ),
    dayTypeLabel: String(
      formData.get("dayTypeLabel") ?? DEFAULT_APPOINTMENT_CONFIG.dayTypeLabel,
    ),
    weekdayDayLabel: String(
      formData.get("weekdayDayLabel") ?? DEFAULT_APPOINTMENT_CONFIG.weekdayDayLabel,
    ),
    weekendDayLabel: String(
      formData.get("weekendDayLabel") ?? DEFAULT_APPOINTMENT_CONFIG.weekendDayLabel,
    ),
    durationTypeLabel: String(
      formData.get("durationTypeLabel") ?? DEFAULT_APPOINTMENT_CONFIG.durationTypeLabel,
    ),
    ...legacyDurationLabels,
    appointmentDurations,
    weekdayStart: String(
      formData.get("weekdayStart") ?? DEFAULT_APPOINTMENT_CONFIG.weekdayStart,
    ),
    weekdayEnd: String(
      formData.get("weekdayEnd") ?? DEFAULT_APPOINTMENT_CONFIG.weekdayEnd,
    ),
    saturdayStart: String(
      formData.get("saturdayStart") ?? DEFAULT_APPOINTMENT_CONFIG.saturdayStart,
    ),
    saturdayEnd: String(
      formData.get("saturdayEnd") ?? DEFAULT_APPOINTMENT_CONFIG.saturdayEnd,
    ),
    sundayStart: String(
      formData.get("sundayStart") ?? DEFAULT_APPOINTMENT_CONFIG.sundayStart,
    ),
    sundayEnd: String(formData.get("sundayEnd") ?? DEFAULT_APPOINTMENT_CONFIG.sundayEnd),
    capacity50: parseIntegerField(formData.get("capacity50"), DEFAULT_APPOINTMENT_CONFIG.capacity50),
    capacity30: parseIntegerField(formData.get("capacity30"), DEFAULT_APPOINTMENT_CONFIG.capacity30),
    capacity20: parseIntegerField(formData.get("capacity20"), DEFAULT_APPOINTMENT_CONFIG.capacity20),
    changeRoomCount: parseIntegerField(
      formData.get("changeRoomCount"),
      DEFAULT_APPOINTMENT_CONFIG.changeRoomCount,
    ),
    slotInterval50: parseIntegerField(
      formData.get("slotInterval50"),
      DEFAULT_APPOINTMENT_CONFIG.slotInterval50,
    ),
    slotInterval30: parseIntegerField(
      formData.get("slotInterval30"),
      DEFAULT_APPOINTMENT_CONFIG.slotInterval30,
    ),
    slotInterval20: parseIntegerField(
      formData.get("slotInterval20"),
      DEFAULT_APPOINTMENT_CONFIG.slotInterval20,
    ),
    timeSlotLabel: String(
      formData.get("timeSlotLabel") ?? DEFAULT_APPOINTMENT_CONFIG.timeSlotLabel,
    ),
    slotPlaceholder: String(
      formData.get("slotPlaceholder") ?? DEFAULT_APPOINTMENT_CONFIG.slotPlaceholder,
    ),
    slotLoadingText: String(
      formData.get("slotLoadingText") ?? DEFAULT_APPOINTMENT_CONFIG.slotLoadingText,
    ),
    slotSoldOutText: String(
      formData.get("slotSoldOutText") ?? DEFAULT_APPOINTMENT_CONFIG.slotSoldOutText,
    ),
    slotAvailableSingularText: String(
      formData.get("slotAvailableSingularText") ??
        DEFAULT_APPOINTMENT_CONFIG.slotAvailableSingularText,
    ),
    slotAvailablePluralText: String(
      formData.get("slotAvailablePluralText") ??
        DEFAULT_APPOINTMENT_CONFIG.slotAvailablePluralText,
    ),
    loadingCalendarText: String(
      formData.get("loadingCalendarText") ??
        DEFAULT_APPOINTMENT_CONFIG.loadingCalendarText,
    ),
    priceLabel: String(formData.get("priceLabel") ?? DEFAULT_APPOINTMENT_CONFIG.priceLabel),
    backLabel: String(formData.get("backLabel") ?? DEFAULT_APPOINTMENT_CONFIG.backLabel),
    selectTimeLabel: String(
      formData.get("selectTimeLabel") ?? DEFAULT_APPOINTMENT_CONFIG.selectTimeLabel,
    ),
    bookCheckoutLabel: String(
      formData.get("bookCheckoutLabel") ?? DEFAULT_APPOINTMENT_CONFIG.bookCheckoutLabel,
    ),
    confirmTitle: String(
      formData.get("confirmTitle") ?? DEFAULT_APPOINTMENT_CONFIG.confirmTitle,
    ),
    confirmSubtitle: String(
      formData.get("confirmSubtitle") ?? DEFAULT_APPOINTMENT_CONFIG.confirmSubtitle,
    ),
    additionalInfoTitle: String(
      formData.get("additionalInfoTitle") ?? DEFAULT_APPOINTMENT_CONFIG.additionalInfoTitle,
    ),
    availabilityNote: String(
      formData.get("availabilityNote") ?? DEFAULT_APPOINTMENT_CONFIG.availabilityNote,
    ),
    specificItemsLabel: String(
      formData.get("specificItemsLabel") ?? DEFAULT_APPOINTMENT_CONFIG.specificItemsLabel,
    ),
    specificItemsPlaceholder: String(
      formData.get("specificItemsPlaceholder") ??
        DEFAULT_APPOINTMENT_CONFIG.specificItemsPlaceholder,
    ),
    eventDateLabel: String(
      formData.get("eventDateLabel") ?? DEFAULT_APPOINTMENT_CONFIG.eventDateLabel,
    ),
    availabilityCheckboxLabel: String(
      formData.get("availabilityCheckboxLabel") ??
        DEFAULT_APPOINTMENT_CONFIG.availabilityCheckboxLabel,
    ),
    instagramLabel: String(
      formData.get("instagramLabel") ?? DEFAULT_APPOINTMENT_CONFIG.instagramLabel,
    ),
    tryOnTerms: parseTryOnTermsField(formData),
    tryOnVariantId: String(formData.get("tryOnVariantId") ?? "").trim(),
    tryOnProductTitle: String(formData.get("tryOnProductTitle") ?? "").trim(),
    tryOnPriceCents: parseIntegerField(
      formData.get("tryOnPriceCents"),
      DEFAULT_APPOINTMENT_CONFIG.tryOnPriceCents,
    ),
    creditEnabled: String(formData.get("creditEnabled") ?? "true") === "true",
    creditExpiryDays: parseIntegerField(
      formData.get("creditExpiryDays"),
      DEFAULT_APPOINTMENT_CONFIG.creditExpiryDays,
    ),
    creditRedemptionCollectionHandle: String(
      formData.get("creditRedemptionCollectionHandle") ??
        DEFAULT_APPOINTMENT_CONFIG.creditRedemptionCollectionHandle,
    ).trim(),
  };
}

export function searchConfigFromFormData(formData: FormData): SearchConfig {
  const durationDays = parseIntegerField(
    formData.get("defaultDurationDays"),
    DEFAULT_SEARCH_CONFIG.defaultDurationDays,
  );

  return {
    pageTitle: String(formData.get("pageTitle") ?? DEFAULT_SEARCH_CONFIG.pageTitle),
    formButtonLabel: String(
      formData.get("formButtonLabel") ?? DEFAULT_SEARCH_CONFIG.formButtonLabel,
    ),
    deliveryExpressLabel: String(
      formData.get("deliveryExpressLabel") ??
        DEFAULT_SEARCH_CONFIG.deliveryExpressLabel,
    ).trim() || DEFAULT_SEARCH_CONFIG.deliveryExpressLabel,
    deliveryStudioLabel: String(
      formData.get("deliveryStudioLabel") ??
        DEFAULT_SEARCH_CONFIG.deliveryStudioLabel,
    ).trim() || DEFAULT_SEARCH_CONFIG.deliveryStudioLabel,
    eventDateLabel: String(
      formData.get("eventDateLabel") ?? DEFAULT_SEARCH_CONFIG.eventDateLabel,
    ),
    sizeLabel: String(formData.get("sizeLabel") ?? DEFAULT_SEARCH_CONFIG.sizeLabel),
    sizePlaceholder: String(
      formData.get("sizePlaceholder") ?? DEFAULT_SEARCH_CONFIG.sizePlaceholder,
    ),
    sizeOptions: String(
      formData.get("sizeOptions") ?? DEFAULT_SEARCH_CONFIG.sizeOptions,
    ).trim() || DEFAULT_SEARCH_CONFIG.sizeOptions,
    refineSearchLabel: String(
      formData.get("refineSearchLabel") ?? DEFAULT_SEARCH_CONFIG.refineSearchLabel,
    ),
    emptyResultsLabel: String(
      formData.get("emptyResultsLabel") ?? DEFAULT_SEARCH_CONFIG.emptyResultsLabel,
    ),
    loadingLabel: String(
      formData.get("loadingLabel") ?? DEFAULT_SEARCH_CONFIG.loadingLabel,
    ),
    defaultDurationDays: durationDays === 8 ? 8 : 4,
    collectionHandle: String(
      formData.get("collectionHandle") ?? DEFAULT_SEARCH_CONFIG.collectionHandle,
    ).trim() || DEFAULT_SEARCH_CONFIG.collectionHandle,
    resultsPageUrl: String(
      formData.get("resultsPageUrl") ?? DEFAULT_SEARCH_CONFIG.resultsPageUrl,
    ).trim() || DEFAULT_SEARCH_CONFIG.resultsPageUrl,
    colors: searchColorsFromFormData(formData),
    layout: searchLayoutFromFormData(formData),
  };
}

export const DEFAULT_SHOP_CONFIG: ShopConfig = {
  widget: DEFAULT_WIDGET_CONFIG,
  appointment: DEFAULT_APPOINTMENT_CONFIG,
  search: DEFAULT_SEARCH_CONFIG,
  buffers: DEFAULT_BUFFER_CONFIG,
  onboarding: { ...DEFAULT_ONBOARDING_CONFIG },
  waitlist: { ...DEFAULT_WAITLIST_CONFIG },
  notifications: { ...DEFAULT_NOTIFICATIONS_CONFIG },
  clutchUpsell: { ...DEFAULT_CLUTCH_UPSELL_CONFIG },
  backupDressDiscount: { ...DEFAULT_BACKUP_DRESS_DISCOUNT_CONFIG },
};

export function parseShopConfig(raw: string | null | undefined): ShopConfig {
  if (!raw) {
    return structuredClone(DEFAULT_SHOP_CONFIG);
  }

  try {
    const parsed = JSON.parse(raw) as Partial<ShopConfig> & Partial<WidgetConfig>;

    if ("widget" in parsed || "appointment" in parsed || "search" in parsed) {
      return {
        widget: {
          ...DEFAULT_WIDGET_CONFIG,
          ...(parsed.widget ?? {}),
          hireDurations: normalizeHireDurations(
            (parsed.widget as Partial<WidgetConfig> | undefined)?.hireDurations,
          ),
          colors: parseWidgetColors(
            (parsed.widget as Partial<WidgetConfig> | undefined)?.colors,
          ),
          visibleFields: parseWidgetVisibleFields(
            (parsed.widget as Partial<WidgetConfig> | undefined)?.visibleFields,
          ),
          widgetBackgroundColor: normalizeWidgetBackground(
            (parsed.widget as Partial<WidgetConfig> | undefined)?.widgetBackgroundColor,
          ),
          fieldRadius: parseWidgetFieldRadius(
            (parsed.widget as Partial<WidgetConfig> | undefined)?.fieldRadius,
          ),
          fontFamily: normalizeWidgetFontFamily(
            (parsed.widget as Partial<WidgetConfig> | undefined)?.fontFamily,
          ),
          fontSize: normalizeWidgetFontSize(
            (parsed.widget as Partial<WidgetConfig> | undefined)?.fontSize,
          ),
          headingFontFamily: normalizeWidgetFontFamily(
            (parsed.widget as Partial<WidgetConfig> | undefined)?.headingFontFamily,
          ),
          headingFontSize: normalizeWidgetFontSize(
            (parsed.widget as Partial<WidgetConfig> | undefined)?.headingFontSize,
          ),
        },
        appointment: {
          ...DEFAULT_APPOINTMENT_CONFIG,
          ...(parsed.appointment ?? {}),
          appointmentDurations: normalizeAppointmentDurations(
            (parsed.appointment as Partial<AppointmentConfig> | undefined)
              ?.appointmentDurations,
          ),
          ...syncLegacyDurationLabels(
            normalizeAppointmentDurations(
              (parsed.appointment as Partial<AppointmentConfig> | undefined)
                ?.appointmentDurations,
            ),
          ),
          tryOnTerms: normalizeHireTerms(
            (parsed.appointment as Partial<AppointmentConfig> | undefined)?.tryOnTerms,
          ),
        },
        search: {
          ...DEFAULT_SEARCH_CONFIG,
          ...(parsed.search ?? {}),
          colors: parseSearchColors(
            (parsed.search as Partial<SearchConfig> | undefined)?.colors,
          ),
          layout: parseSearchLayout(
            (parsed.search as Partial<SearchConfig> | undefined)?.layout,
          ),
        },
        buffers: parseBufferConfig(parsed.buffers),
        onboarding: {
          ...DEFAULT_ONBOARDING_CONFIG,
          ...(parsed.onboarding ?? {}),
        },
        waitlist: {
          ...DEFAULT_WAITLIST_CONFIG,
          ...(parsed.waitlist ?? {}),
        },
        notifications: normalizeNotificationsConfig(parsed.notifications),
        clutchUpsell: normalizeClutchUpsellConfig(parsed.clutchUpsell),
        backupDressDiscount: normalizeBackupDressDiscountConfig(parsed.backupDressDiscount),
      };
    }

    return {
      widget: parseWidgetConfig(raw),
      appointment: { ...DEFAULT_APPOINTMENT_CONFIG },
      search: { ...DEFAULT_SEARCH_CONFIG },
      buffers: { ...DEFAULT_BUFFER_CONFIG },
      onboarding: { ...DEFAULT_ONBOARDING_CONFIG },
      waitlist: { ...DEFAULT_WAITLIST_CONFIG },
      notifications: { ...DEFAULT_NOTIFICATIONS_CONFIG },
      clutchUpsell: { ...DEFAULT_CLUTCH_UPSELL_CONFIG },
      backupDressDiscount: { ...DEFAULT_BACKUP_DRESS_DISCOUNT_CONFIG },
    };
  } catch {
    return structuredClone(DEFAULT_SHOP_CONFIG);
  }
}

export function serializeShopConfig(config: ShopConfig): string {
  return JSON.stringify(config);
}

export function shopConfigFromWidgetForm(
  widget: WidgetConfig,
  existing?: ShopConfig,
): ShopConfig {
  return {
    widget,
    appointment: existing?.appointment ?? { ...DEFAULT_APPOINTMENT_CONFIG },
    search: existing?.search ?? { ...DEFAULT_SEARCH_CONFIG },
    buffers: existing?.buffers ?? { ...DEFAULT_BUFFER_CONFIG },
    onboarding: existing?.onboarding ?? { ...DEFAULT_ONBOARDING_CONFIG },
    waitlist: existing?.waitlist ?? { ...DEFAULT_WAITLIST_CONFIG },
    notifications: existing?.notifications ?? { ...DEFAULT_NOTIFICATIONS_CONFIG },
  };
}

export { serializeWidgetConfig, parseWidgetConfig };
