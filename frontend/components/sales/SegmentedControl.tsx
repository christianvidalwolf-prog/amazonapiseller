export function SegmentedControl<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: ReadonlyArray<readonly [T, string]>;
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <fieldset aria-label={label} className="inline-flex rounded-lg border border-slate-800 bg-slate-950 p-0.5 text-xs">
      {options.map(([key, text]) => (
        <button
          key={key}
          type="button"
          aria-pressed={value === key}
          onClick={() => onChange(key)}
          className={`rounded-md px-3 py-1.5 font-medium transition-colors ${
            value === key ? "bg-indigo-600 text-white" : "text-slate-400 hover:text-slate-50"
          }`}
        >
          {text}
        </button>
      ))}
    </fieldset>
  );
}
