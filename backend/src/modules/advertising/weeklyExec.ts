/**
 * Pure Markdown builder for the weekly executive Ads report (spec advertising §18).
 */
export interface ExecCountryKpi {
  country: string;
  window: string;
  spend: number;
  sales: number;
  acos: number | null;
  cpc: number | null;
  cvr: number | null;
  orders: number;
}

export interface ExecPlacementRow {
  country: string;
  placement: string;
  spend: number;
  sales: number;
  acos: number | null;
  cvr: number | null;
  clicks: number;
}

export interface ExecProfitItem {
  country: string;
  sku: string;
  profitAfterAds: number;
  spend: number;
}

export interface ExecSqpSummary {
  country: string;
  scale: number;
  listing: number;
  opportunity: number;
  cut: number;
  topScaleTerms: string[];
}

export interface ExecMaturingItem {
  country: string;
  text: string;
  newValue: string | null;
  reviewDate: string;
}

export interface WeeklyExecData {
  generatedAt: string;
  countries: ExecCountryKpi[];
  placements: ExecPlacementRow[];
  winners: ExecProfitItem[];
  leaks: ExecProfitItem[];
  sqp: ExecSqpSummary[];
  maturing: ExecMaturingItem[];
}

const eur = (n: number) => `${n.toFixed(2)} €`;
const pct = (n: number | null) => (n === null ? "—" : `${n.toFixed(1)} %`);

/** Renders a self-contained Markdown executive summary across EU countries. */
export function renderWeeklyExec(data: WeeklyExecData): string {
  const lines: string[] = [];
  lines.push(`# Resumen Ejecutivo Semanal Amazon Ads (${data.generatedAt.slice(0, 10)})`);
  lines.push("");

  const totSpend = data.countries.reduce((a, c) => a + c.spend, 0);
  const totSales = data.countries.reduce((a, c) => a + c.sales, 0);
  const totOrders = data.countries.reduce((a, c) => a + c.orders, 0);
  const totAcos = totSales > 0 ? (totSpend / totSales) * 100 : null;
  lines.push(`**Total EU:** Gasto **${eur(totSpend)}** · Ventas **${eur(totSales)}** · ACoS **${pct(totAcos)}** · Pedidos **${totOrders}**`);
  lines.push("");

  lines.push("## 1. KPIs por país (objetivo ≤ 22 %)");
  lines.push("| País | Ventana | Gasto | Ventas Ads | ACoS | vs 22 % | CPC | CVR | Pedidos |");
  lines.push("|---|---|---:|---:|---:|---|---:|---:|---:|");
  for (const c of data.countries) {
    const status = c.acos === null ? "○ Sin datos" : c.acos <= 22 ? "✅ En objetivo" : c.acos <= 25 ? "⚠️ Vigilar" : "❌ Sobre 25 %";
    lines.push(`| ${c.country} | ${c.window} | ${eur(c.spend)} | ${eur(c.sales)} | ${pct(c.acos)} | ${status} | ${c.cpc === null ? "—" : eur(c.cpc)} | ${pct(c.cvr)} | ${c.orders} |`);
  }
  lines.push("");

  if (data.placements.length) {
    lines.push("## 2. Desglose por ubicación (*Placements*)");
    lines.push("| País | Ubicación | Gasto | Ventas | ACoS | CVR | Clics |");
    lines.push("|---|---|---:|---:|---:|---:|---:|");
    for (const p of data.placements) {
      lines.push(`| ${p.country} | ${p.placement} | ${eur(p.spend)} | ${eur(p.sales)} | ${pct(p.acos)} | ${pct(p.cvr)} | ${p.clicks} |`);
    }
    lines.push("");
  }

  if (data.winners.length || data.leaks.length) {
    lines.push("## 3. Top Ganadores y Fugas por beneficio tras Ads");
    if (data.winners.length) {
      lines.push("**Top ganadores:**");
      for (const w of data.winners) lines.push(`- \`${w.sku}\` (${w.country}): **+${eur(w.profitAfterAds)}** neto tras Ads (gasto ${eur(w.spend)})`);
    }
    if (data.leaks.length) {
      lines.push("**Mayores fugas:**");
      for (const l of data.leaks) lines.push(`- \`${l.sku}\` (${l.country}): **${eur(l.profitAfterAds)}** tras Ads (gasto ${eur(l.spend)})`);
    }
    lines.push("");
  }

  if (data.sqp.length) {
    lines.push("## 4. Resumen Brand Analytics (SQP × Ads)");
    lines.push("| País | Escalar | Fuga Listing | Oportunidades | Cortar | Términos top a escalar |");
    lines.push("|---|---:|---:|---:|---:|---|");
    for (const s of data.sqp) {
      lines.push(`| ${s.country} | ${s.scale} | ${s.listing} | ${s.opportunity} | ${s.cut} | ${s.topScaleTerms.slice(0, 3).join(", ") || "—"} |`);
    }
    lines.push("");
  }

  lines.push("## 5. Acciones en maduración (próximos 14 días)");
  if (!data.maturing.length) {
    lines.push("- Sin cambios en ventana de maduración.");
  } else {
    for (const m of data.maturing) {
      lines.push(`- **${m.country}** (${m.reviewDate}): ${m.text} → \`${m.newValue ?? "—"}\``);
    }
  }
  lines.push("");
  return lines.join("\n");
}
