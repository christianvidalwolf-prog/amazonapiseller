/**
 * Genera el resumen ejecutivo semanal cruzado de Amazon Ads + Rentabilidad + SQP + Change Log.
 * Lee los snapshots locales de backend/data/ads-reports para ES, DE, FR e IT y guarda:
 *   informes-ads/resumen-ejecutivo-YYYY-MM-DD.md
 *
 * Uso: ADS_STORE=file npm run ads:weekly-exec
 */
import fs from "node:fs";
import path from "node:path";
import { AdsApiClient } from "../src/ads/adsClient";
import type { AdvertisedProductReportRow, CampaignReportRow, PlacementReportRow } from "../src/ads/reportTypes";
import { env } from "../src/config/env";
import type { AdContextSnapshot } from "../src/modules/advertising/adContext";
import { loadMarginsForCountry } from "../src/modules/advertising/adMargins";
import { aggregatePlacements } from "../src/modules/advertising/advertising.metrics";
import { adsContextKey, createFileAdsReportStore } from "../src/modules/advertising/adsReports.store";
import { type ChangeLogEntry, changelogKey, maturingEntities } from "../src/modules/advertising/changelog";
import { computeProfitability } from "../src/modules/advertising/profitability";
import { type ExecCountryKpi, type ExecMaturingItem, type ExecPlacementRow, type ExecProfitItem, type ExecSqpSummary, renderWeeklyExec } from "../src/modules/advertising/weeklyExec";
import type { Recommendation } from "../src/modules/brand-analytics/funnelInsights";

const COUNTRIES = (process.env.ADS_PLAN_COUNTRIES ?? "ES,DE,FR,IT").split(",").map((c) => c.trim().toUpperCase());
const num = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const round2 = (n: number) => Math.round(n * 100) / 100;

async function main(): Promise<void> {
  const ads = new AdsApiClient(env.adsApi);
  const profiles = (await ads.getProfiles()).filter((p) => COUNTRIES.includes(p.countryCode));
  const store = createFileAdsReportStore(path.resolve(process.cwd(), "data/ads-reports"));
  const now = new Date();
  const today = now.toISOString().slice(0, 10);

  const countries: ExecCountryKpi[] = [];
  const placements: ExecPlacementRow[] = [];
  const winners: ExecProfitItem[] = [];
  const leaks: ExecProfitItem[] = [];
  const sqp: ExecSqpSummary[] = [];
  const maturing: ExecMaturingItem[] = [];

  for (const cc of COUNTRIES) {
    const profile = profiles.find((p) => p.countryCode === cc);
    if (!profile) continue;
    const pid = String(profile.profileId);

    const campRep = await store.load<CampaignReportRow>(pid, "campaigns");
    const rows = campRep?.rows ?? [];
    const spend = round2(rows.reduce((a, r) => a + num(r.cost), 0));
    const sales = round2(rows.reduce((a, r) => a + num(r.sales7d), 0));
    const clicks = rows.reduce((a, r) => a + num(r.clicks), 0);
    const orders = rows.reduce((a, r) => a + num(r.purchases7d), 0);
    countries.push({
      country: cc,
      window: campRep ? `${campRep.startDate}→${campRep.endDate}` : "—",
      spend,
      sales,
      acos: sales > 0 ? round2((spend / sales) * 100) : null,
      cpc: clicks > 0 ? round2(spend / clicks) : null,
      cvr: clicks > 0 ? round2((orders / clicks) * 100) : null,
      orders,
    });

    const plRep = await store.load<PlacementReportRow>(pid, "placements");
    for (const pl of aggregatePlacements(plRep?.rows ?? [])) {
      placements.push({
        country: cc,
        placement: pl.placement,
        spend: pl.spend,
        sales: pl.sales,
        acos: pl.acos,
        cvr: pl.cvr !== null ? round2(pl.cvr * 100) : null,
        clicks: pl.clicks,
      });
    }

    const prodRep = await store.load<AdvertisedProductReportRow>(pid, "advertisedProducts");
    if (prodRep?.rows?.length) {
      const margins = await loadMarginsForCountry(store, pid, cc);
      const ctx = await store.readSnapshot<AdContextSnapshot>(adsContextKey(pid));
      const prof = computeProfitability(prodRep.rows, margins.items, ctx?.items ?? []);
      const scored = prof.skus.filter((s) => s.profitAfterAds !== null);
      for (const w of scored.filter((s) => (s.profitAfterAds ?? 0) > 0).sort((a, b) => (b.profitAfterAds ?? 0) - (a.profitAfterAds ?? 0)).slice(0, 3)) {
        winners.push({ country: cc, sku: w.sku, profitAfterAds: w.profitAfterAds ?? 0, spend: w.spend });
      }
      for (const l of scored.filter((s) => (s.profitAfterAds ?? 0) < 0).slice(0, 3)) {
        leaks.push({ country: cc, sku: l.sku, profitAfterAds: l.profitAfterAds ?? 0, spend: l.spend });
      }
    }

    const insights = await store.readSnapshot<{ recommendations?: Recommendation[]; cuts?: Recommendation[] }>(`ads:sqp-insights:${pid}`);
    if (insights) {
      const recs = insights.recommendations ?? [];
      const scale = recs.filter((r) => r.kind === "scale");
      sqp.push({
        country: cc,
        scale: scale.length,
        listing: recs.filter((r) => r.kind === "listing").length,
        opportunity: recs.filter((r) => r.kind === "opportunity").length,
        cut: (insights.cuts ?? []).length,
        topScaleTerms: scale.slice(0, 3).map((r) => r.term),
      });
    }

    const changelog = (await store.readSnapshot<ChangeLogEntry[]>(changelogKey(pid))) ?? [];
    const matIds = maturingEntities(changelog, now);
    for (const [id, revDate] of [...matIds].slice(0, 5)) {
      const entry = changelog.find((e) => e.entityId === id && (e.action === "approved" || e.action === "applied"));
      if (entry) maturing.push({ country: cc, text: entry.text, newValue: entry.newValue, reviewDate: revDate });
    }
  }

  const md = renderWeeklyExec({ generatedAt: now.toISOString(), countries, placements, winners, leaks, sqp, maturing });
  const outDir = path.resolve(process.cwd(), "..", "informes-ads");
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, `resumen-ejecutivo-${today}.md`);
  fs.writeFileSync(outPath, md, "utf-8");
  console.log(`Resumen ejecutivo guardado en: ${outPath}`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
