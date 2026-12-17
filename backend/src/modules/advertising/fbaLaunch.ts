/**
 * Automated FBA launch playbook logic (spec advertising §18).
 * Pure evaluator: filters SKUs by live FBA stock, Buy Box and unit profit,
 * and computes a conservative initial Auto bid (0.05-0.25 EUR).
 */
export const MIN_LAUNCH_PROFIT = 3;
export const MIN_LAUNCH_CPC = 0.05;
export const MAX_LAUNCH_CPC = 0.25;
export const SD_DEFENSE_BID = 0.12;
const TARGET_ACOS_SHARE = 0.65;

export interface FbaLaunchCandidateInput {
  sku: string;
  asin: string | null;
  fulfillable: number;
  hasBuyBox: boolean | null;
  price: number | null;
  unitProfit: number | null;
  breakEvenAcos: number | null;
}

export interface LaunchReadySku {
  sku: string;
  asin: string;
  fulfillable: number;
  price: number;
  unitProfit: number;
  breakEvenAcos: number;
  launchBid: number;
}

export interface FbaLaunchEvaluation {
  eligible: LaunchReadySku[];
  excluded: Array<{ sku: string; reason: string }>;
}

const round2 = (n: number) => Math.round(n * 100) / 100;
const clamp = (n: number, min: number, max: number) => round2(Math.min(max, Math.max(min, n)));

/** Evaluates which newly-stocked FBA SKUs should enter the Auto Launch + SD Defense structure. */
export function evaluateFbaLaunchCandidates(inputs: FbaLaunchCandidateInput[], accountCvr = 0.03): FbaLaunchEvaluation {
  const eligible: LaunchReadySku[] = [];
  const excluded: Array<{ sku: string; reason: string }> = [];

  for (const c of inputs) {
    if (!c.asin) {
      excluded.push({ sku: c.sku, reason: "Sin ASIN asignado" });
      continue;
    }
    if (c.fulfillable <= 0) {
      excluded.push({ sku: c.sku, reason: "Sin stock vendible FBA" });
      continue;
    }
    if (c.hasBuyBox === false) {
      excluded.push({ sku: c.sku, reason: "Sin Buy Box propia" });
      continue;
    }
    if (c.price === null || c.unitProfit === null || c.breakEvenAcos === null || c.breakEvenAcos <= 0) {
      excluded.push({ sku: c.sku, reason: "Margen o precio incompleto" });
      continue;
    }
    if (c.unitProfit < MIN_LAUNCH_PROFIT) {
      excluded.push({ sku: c.sku, reason: `Beneficio unitario ${c.unitProfit.toFixed(2)} € < ${MIN_LAUNCH_PROFIT} €` });
      continue;
    }
    const rawCpc = c.price * accountCvr * (c.breakEvenAcos / 100) * TARGET_ACOS_SHARE;
    const launchBid = clamp(rawCpc, MIN_LAUNCH_CPC, MAX_LAUNCH_CPC);
    eligible.push({
      sku: c.sku,
      asin: c.asin,
      fulfillable: c.fulfillable,
      price: c.price,
      unitProfit: round2(c.unitProfit),
      breakEvenAcos: round2(c.breakEvenAcos),
      launchBid,
    });
  }
  return { eligible, excluded };
}

export function medianLaunchBid(items: LaunchReadySku[]): number {
  if (!items.length) return MIN_LAUNCH_CPC;
  const s = items.map((i) => i.launchBid).sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return round2(s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2);
}
