import { Form } from "react-router";

import { ClutchDesignColorField } from "./ClutchDesignColorField";
import { ResponsiveGrid } from "./ResponsiveGrid";
import type { ClutchUpsellDesignSettings } from "../lib/cart/clutch-upsell-design";

const COLOR_FALLBACKS: Record<
  keyof Pick<
    ClutchUpsellDesignSettings,
    | "popupBackgroundColor"
    | "asideBackgroundColor"
    | "headingColor"
    | "productTitleColor"
    | "productPriceColor"
    | "descriptionColor"
    | "buttonBackgroundColor"
    | "buttonTextColor"
    | "textColor"
    | "borderColor"
  >,
  string
> = {
  popupBackgroundColor: "#F6F3EE",
  asideBackgroundColor: "#4A101D",
  headingColor: "#FFFFFF",
  productTitleColor: "#2C2624",
  productPriceColor: "#2C2624",
  descriptionColor: "#FFFFFF",
  buttonBackgroundColor: "#4A101D",
  buttonTextColor: "#FFFFFF",
  textColor: "#2C2624",
  borderColor: "#D8D0CB",
};

type Props = {
  design: ClutchUpsellDesignSettings;
  onChange: (design: ClutchUpsellDesignSettings) => void;
  isSaving: boolean;
};

function HiddenDesignFields({ design }: { design: ClutchUpsellDesignSettings }) {
  return (
    <>
      {(Object.keys(design) as Array<keyof ClutchUpsellDesignSettings>).map((key) => (
        <input key={key} type="hidden" name={`design.${key}`} value={design[key]} />
      ))}
    </>
  );
}

export function ClutchUpsellDesignSection({ design, onChange, isSaving }: Props) {
  const patch = (field: keyof ClutchUpsellDesignSettings, value: string) => {
    onChange({ ...design, [field]: value });
  };

  return (
    <s-box padding="large" background="base" border="base" borderRadius="large">
      <HiddenDesignFields design={design} />
      <s-stack direction="block" gap="large">
        <s-stack direction="block" gap="small">
          <s-text type="strong">Pop-up design & styling</s-text>
          <s-paragraph tone="neutral" color="subdued">
            Leave a field empty to keep the built-in pop-up look. Font family and sizes apply to the
            whole pop-up, including the left panel. Colours save with the rest of the cart settings.
          </s-paragraph>
        </s-stack>

        <s-text-field
          label="Font family"
          value={design.fontFamily}
          placeholder="Theme default (inherit)"
          onChange={(event) => patch("fontFamily", event.currentTarget.value)}
          details='Applies to the left panel and product list. Example: Georgia, serif'
        />

        <ResponsiveGrid layout="2">
          <s-text-field
            label="Heading font size"
            value={design.headingFontSize}
            placeholder="e.g. 28px"
            onChange={(event) => patch("headingFontSize", event.currentTarget.value)}
          />
          <s-text-field
            label="Description font size"
            value={design.descriptionFontSize}
            placeholder="e.g. 28px"
            onChange={(event) => patch("descriptionFontSize", event.currentTarget.value)}
          />
          <s-text-field
            label="Product title font size"
            value={design.productTitleFontSize}
            placeholder="e.g. 28px"
            onChange={(event) => patch("productTitleFontSize", event.currentTarget.value)}
          />
          <s-text-field
            label="Product price font size"
            value={design.productPriceFontSize}
            placeholder="e.g. 28px"
            onChange={(event) => patch("productPriceFontSize", event.currentTarget.value)}
          />
          <s-text-field
            label="Button font size"
            value={design.buttonFontSize}
            placeholder="e.g. 28px"
            onChange={(event) => patch("buttonFontSize", event.currentTarget.value)}
          />
        </ResponsiveGrid>

        <s-divider />

        <s-text type="strong">Colours</s-text>
        <ResponsiveGrid layout="2">
          {(Object.keys(COLOR_FALLBACKS) as Array<keyof typeof COLOR_FALLBACKS>).map((key) => (
            <ClutchDesignColorField
              key={key}
              label={colorLabel(key)}
              value={design[key]}
              fallback={COLOR_FALLBACKS[key]}
              onChange={(value) => patch(key, value)}
            />
          ))}
        </ResponsiveGrid>

        <Form method="post">
          <input type="hidden" name="intent" value="reset-design" />
          <s-button type="submit" variant="secondary" {...(isSaving ? { loading: true } : {})}>
            Reset pop-up design to theme defaults
          </s-button>
        </Form>
      </s-stack>
    </s-box>
  );
}

function colorLabel(key: keyof typeof COLOR_FALLBACKS): string {
  const labels: Record<keyof typeof COLOR_FALLBACKS, string> = {
    popupBackgroundColor: "Right panel background",
    asideBackgroundColor: "Left panel background",
    headingColor: "Heading",
    productTitleColor: "Product title",
    productPriceColor: "Product price",
    descriptionColor: "Description",
    buttonBackgroundColor: "Button background",
    buttonTextColor: "Button text",
    textColor: "General text",
    borderColor: "Border",
  };
  return labels[key];
}