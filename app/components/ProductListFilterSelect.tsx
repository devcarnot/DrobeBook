const CHEVRON = "▾";

export function ProductListFilterSelect({
  id,
  label,
  value,
  options,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  options: Array<{ value: string; label: string }>;
  onChange: (value: string) => void;
}) {
  return (
    <div className="gk-filter-field">
      <label className="gk-filter-field__label" htmlFor={id}>
        {label}
      </label>
      <div className="gk-filter-field__control">
        <select
          id={id}
          className="gk-filter-field__trigger gk-products-select"
          value={value}
          onChange={(event) => onChange(event.currentTarget.value)}
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <span className="gk-products-select__chevron" aria-hidden="true">
          {CHEVRON}
        </span>
      </div>
    </div>
  );
}