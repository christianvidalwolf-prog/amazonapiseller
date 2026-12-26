import { formatEurFull, formatPct } from "@/lib/salesFormat";

interface RevenueBreakdownProps {
  summary: {
    totalRevenue: number;
    productRevenue?: number;
    shippingRevenue?: number;
    productTax?: number;
    shippingTax?: number;
    promotions?: number;
    customerReimbursements?: number;
  };
}

/** Gross = product + shipping, VAT included. Promotions and other amounts are informative and not added up (sales.spec §2.4). */
export function RevenueBreakdown({ summary }: RevenueBreakdownProps) {
  const product = summary.productRevenue ?? 0;
  const shipping = summary.shippingRevenue ?? 0;
  const base = product + shipping;
  if (base <= 0) return null;
  const productPct = (product / base) * 100;
  const vat = (summary.productTax ?? 0) + (summary.shippingTax ?? 0);

  return (
    <section aria-label="Composición de la facturación bruta" className="rounded-xl border border-slate-800 bg-slate-900 px-5 py-4">
      <div className="flex h-2 gap-0.5 overflow-hidden rounded-full" aria-hidden="true">
        <div className="bg-slate-300" style={{ width: `${productPct}%` }} />
        <div className="flex-1 bg-slate-600" />
      </div>
      <dl className="mt-3 flex flex-wrap gap-x-8 gap-y-2 text-xs">
        {[
          { label: "Producto", value: product, note: formatPct(productPct), dot: "bg-slate-300" },
          { label: "Envíos", value: shipping, note: formatPct(100 - productPct), dot: "bg-slate-600" },
          { label: "IVA", value: vat, note: "incluido en lo anterior" },
          { label: "Promociones", value: summary.promotions ?? 0, note: "informativo" },
          { label: "Otros", value: summary.customerReimbursements ?? 0, note: "informativo" },
        ].map(({ label, value, note, dot }) => (
          <div key={label} className="flex items-center gap-1.5">
            {dot && <span className={`h-2 w-2 rounded-sm ${dot}`} />}
            <dt className="text-slate-400">{label}</dt>
            <dd className="tabular-nums text-slate-400">
              <span className="font-semibold text-slate-100">{formatEurFull(value)}</span> {note}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
