import { SegmentedControl } from "@/components/sales/SegmentedControl";
import { panelYears } from "@/lib/salesYears";

/** Year the custom dates or months belong to. Hidden while there is only one to choose. */
export function YearSwitch({ year, onChange }: { year: number; onChange: (year: number) => void }) {
  const years = panelYears();
  if (years.length < 2) return null;
  return (
    <SegmentedControl
      label="Año"
      options={years.map((y) => [String(y), String(y)] as const)}
      value={String(year)}
      onChange={(value) => onChange(Number(value))}
    />
  );
}
