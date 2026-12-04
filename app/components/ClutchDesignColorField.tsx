export function ClutchDesignColorField({
  label,
  value,
  fallback,
  onChange,
}: {
  label: string;
  value: string;
  fallback: string;
  onChange: (value: string) => void;
}) {
  const display = value || fallback;

  return (
    <label
      className="gk-clutch-design-field"
      style={{
        display: "flex",
        alignItems: "center",
        gap: "12px",
        padding: "10px 0",
        borderBottom: "1px solid #edf0f2",
      }}
    >
      <span style={{ position: "relative", width: "36px", height: "36px", flexShrink: 0 }}>
        <input
          type="color"
          value={display}
          aria-label={`${label} picker`}
          onChange={(event) => onChange(event.currentTarget.value.toUpperCase())}
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            opacity: 0,
            cursor: "pointer",
          }}
        />
        <span
          aria-hidden="true"
          style={{
            display: "block",
            width: "36px",
            height: "36px",
            border: "1px solid rgba(0, 0, 0, 0.08)",
            boxShadow: value ? "inset 0 0 0 1px rgba(255, 255, 255, 0.35)" : undefined,
            background: value
              ? value
              : "repeating-conic-gradient(#e8e8e8 0% 25%, #fff 0% 50%) 50% / 10px 10px",
          }}
        />
      </span>
      <span style={{ display: "grid", gap: "2px", minWidth: 0, flex: 1 }}>
        <span style={{ fontSize: "13px", fontWeight: 550, color: "#202223" }}>{label}</span>
        <span style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
          <input
            type="text"
            value={value}
            placeholder="Theme default"
            onChange={(event) => onChange(event.currentTarget.value.toUpperCase())}
            spellCheck={false}
            style={{
              width: "100%",
              maxWidth: "140px",
              border: "1px solid #dfe3e8",
              borderRadius: "6px",
              padding: "4px 8px",
              font: "inherit",
              fontSize: "12px",
            }}
          />
          {value ? (
            <button
              type="button"
              onClick={() => onChange("")}
              style={{
                border: 0,
                background: "transparent",
                color: "#2c6ecb",
                fontSize: "12px",
                cursor: "pointer",
                padding: 0,
              }}
            >
              Clear
            </button>
          ) : null}
        </span>
      </span>
    </label>
  );
}