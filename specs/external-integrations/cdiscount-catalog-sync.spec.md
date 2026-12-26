# Cdiscount catalog creation and offer activation

## Purpose

Keep the Cdiscount/Octopia product catalog and seller offers aligned with the current Amazon France catalog and daily physical-stock file, without repeatedly submitting known products.

## Source of truth

- Amazon France listings (`catalogo_amazon_fr.csv`) provide active status, valid GTIN/EAN, title, price, and seller SKU.
- The latest `cdisc precio YYYYMMDD.xlsx` provides physical sellable quantity. Missing or zero quantity means do not create or activate an offer.
- Cdiscount `/products` and `/offers` are authoritative for whether a fiche or seller offer exists. Check by seller product reference and GTIN; do not rely on local progress alone.

## Product submission guardrails

1. Submit only active Amazon FR SKUs with a valid numeric EAN/GTIN, positive price, and positive quantity in the latest stock file.
2. Do not create a fiche when the SKU or GTIN already exists in Cdiscount products or offers. Existing fiches need an offer workflow, not another product integration.
   - Marketable existing fiches with positive physical stock and no active offer are queued separately for offer-only upsert.
3. A package must contain at most 25 products. The integration report exposes at most 25 items per package; the hourly job must not override this limit.
4. Do not resubmit a SKU while a recent package is unresolved. Release a legacy pending SKU only after 24 hours and only when live Cdiscount products/offers show neither its seller reference nor GTIN.
5. Mark a fiche integrated only when confirmed by the report or Cdiscount catalog. An existing offer also proves the fiche exists.
6. Accumulate outcomes across all reconciled packages. Activate offers for every newly integrated SKU only with current positive stock, using the exact quantity from the stock file; never substitute a default quantity.
7. Keep blocked data-quality failures out of the automated queue until their underlying data is corrected.
8. Persist offer-level restriction codes (including 3424) separately and never retry restricted offers automatically.

## Cadence and observability

- The creation worker runs at most once per hour, matching the observed approximate limit of 25 new fiches per hour.
- Enforce at least 60 minutes between accepted product packages; if the hourly timer fires slightly early, wait up to 10 minutes for the quota window rather than submitting early.
- Refresh the candidate queue when a newer daily stock file arrives; skip the full catalog scan on hourly runs with unchanged stock.
- Candidate refresh is read-only by default. Applying it updates only local candidate/progress files; it does not call product-creation or offer-write endpoints.
- Log candidate counts, stock-qualified count, pending/blocked exclusions, package ID, integration outcome, and offer-package outcome.
- The hourly worker refreshes the Amazon FR catalog when the local export is older than 24 hours, then reconciles candidates before attempting the next package.
- A separate hourly supervisor must verify worker liveness, last successful submission timestamp, pending queue state, and the authoritative Cdiscount offer count. If the worker is stale or exited unexpectedly, it may restart the worker through the user LaunchAgent; it must never start a concurrent worker.
- Cdiscount reads and package polling must retry transient HTTP 429/5xx and connection-reset/stream errors with bounded backoff. A failed read must not mark products integrated or clear pending state.

## Recovery procedure

1. Back up local progress and candidate files.
2. Read the current Cdiscount product catalog and offers; reconcile local submitted/pending state against seller SKU and GTIN.
3. Rebuild the candidate queue from active Amazon FR rows with positive physical stock, excluding existing products/offers and blocked SKUs.
4. Submit up to 25 fiches, verify each integration-report item, then create offers only for integrated products with positive current stock.
5. Keep unconfirmed items pending; never infer success from package acceptance.
