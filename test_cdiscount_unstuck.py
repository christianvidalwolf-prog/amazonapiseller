import unittest
from datetime import datetime, timedelta

from cdiscount_attributes import pick_choice
from push_all_product_sheets import product_submission_wait_seconds, settle_items
from refresh_cdiscount_candidates import make_candidates, migrate_progress
from cdiscount_stock_sources import combine_stock, resolve_price


class CdiscountRecoveryTests(unittest.TestCase):
    def test_progress_reconciles_live_catalog_and_releases_only_old_unknowns(self):
        now = datetime(2026, 10, 14, 8, 0, 0)
        progress = {
            "submitted_skus": ["stale"],
            "refused_skus": {"known": "QuotaExceeded", "old": "QuotaExceeded"},
            "blocked_skus": {"catalogued": "bad image"},
            "variant_group_skus": ["catalogued"],
            "attribute_skus": {"catalogued": ["3263"]},
            "last_package_id": "recent",
            "pending_packages": [
                {"packageId": "old", "submittedAt": (now - timedelta(days=3)).isoformat(),
                 "skus": ["known", "old"]},
                {"packageId": "recent", "submittedAt": (now - timedelta(hours=1)).isoformat(),
                 "skus": ["recent"]},
            ],
        }
        migrated, stats = migrate_progress(progress, {"catalogued", "known"}, {}, now)
        self.assertEqual(set(migrated["submitted_skus"]), {"catalogued", "known"})
        self.assertNotIn("known", migrated["refused_skus"])
        self.assertEqual(migrated["pending_packages"][0]["skus"], ["recent"])
        self.assertEqual(stats["released_after_24h_without_catalog_record"], 1)
        self.assertEqual(migrated["last_product_submission_at"], (now - timedelta(hours=1)).isoformat())

    def test_candidates_require_stock_and_absence_from_catalog_and_queue(self):
        rows = {
            "ready": {"sku": "ready", "ean": "1111111111111", "price": 10},
            "existing": {"sku": "existing", "ean": "2222222222222", "price": 10},
            "blocked": {"sku": "blocked", "ean": "3333333333333", "price": 10},
            "pending": {"sku": "pending", "ean": "4444444444444", "price": 10},
            "zero": {"sku": "zero", "ean": "5555555555555", "price": 10},
        }
        progress = {"blocked_skus": {"blocked": "bad data"},
                    "pending_packages": [{"skus": ["pending"]}]}
        candidates, offer_candidates, stats = make_candidates(
            rows, {"ready": 3, "existing": 4, "blocked": 4, "pending": 4, "zero": 0},
            {"existing"}, {"9999999999999"}, set(),
            {"other": {"gtin": "4444444444444", "state": "Active"}}, progress)
        self.assertEqual([c["sku"] for c in candidates], ["ready"])
        self.assertEqual(offer_candidates, [])
        self.assertEqual(stats["blocked"], 1)
        self.assertEqual(stats["young_pending"], 0)

    def test_marketable_existing_fiche_becomes_offer_only_candidate(self):
        row = {"sku": "existing", "ean": "2222222222222", "price": 10}
        new_products, offer_only, stats = make_candidates(
            {"existing": row}, {"existing": 4}, {"existing"}, {"2222222222222"},
            {"2222222222222"}, {}, {"blocked_skus": {}, "pending_packages": []})
        self.assertEqual(new_products, [])
        self.assertEqual([c["sku"] for c in offer_only], ["existing"])
        self.assertEqual(stats["offer_only_ready"], 1)

    def test_restricted_offer_sku_is_not_queued_again(self):
        row = {"sku": "restricted", "ean": "2222222222222", "price": 10}
        new_products, offer_only, _ = make_candidates(
            {"restricted": row}, {"restricted": 4}, {"restricted"}, {"2222222222222"},
            {"2222222222222"}, {}, {"blocked_skus": {}, "offer_blocked_skus": {"restricted": "3424"},
                                   "pending_packages": []})
        self.assertEqual(new_products, [])
        self.assertEqual(offer_only, [])

    def test_product_creation_waits_for_hourly_quota_window(self):
        now = datetime(2026, 10, 14, 9, 14, 22)
        progress = {"pending_packages": [{"submittedAt": "2026-10-14T08:20:51"}]}
        self.assertEqual(product_submission_wait_seconds(progress, now), 389)
        self.assertEqual(product_submission_wait_seconds(progress, now + timedelta(seconds=390)), 0)

    def test_combined_stock_falls_back_to_web_and_amazon_fbm_with_cap(self):
        cdisc = {"cd": {"stock": 5}, "zero": {"stock": 0}, "fbaFBA": {"stock": 0}}
        web = {"zero": 300, "webonly": 0, "fbaFBA": 7}
        amz = {"webonly": {"stock": 4}, "fbaFBA": {"stock": 9}}
        stock = combine_stock(cdisc, web, amz)
        self.assertEqual(stock, {"cd": 5, "zero": 99, "webonly": 4, "fbaFBA": 0})

    def test_price_prefers_amazon_fr_then_cdisc_then_spain_plus_offset(self):
        cdisc = {"a": {"price": 12.5}}
        amz = {"a": {"price": 9.0}, "b": {"price": 10.0}}
        self.assertEqual(resolve_price("a", 20.0, cdisc, amz), 20.0)
        self.assertEqual(resolve_price("a", 0, cdisc, amz), 12.5)
        self.assertEqual(resolve_price("b", 0, cdisc, amz), 16.0)
        self.assertEqual(resolve_price("c", 0, cdisc, amz), 0.0)

    def test_size_choice_uses_size_then_one_size_and_ignores_title_measures(self):
        choices = ["M", "13", "39/42", "Taille Unique", "XL"]
        self.assertEqual(pick_choice(choices, "39/42", ""), "39/42")
        self.assertEqual(pick_choice(choices, "", "Chaussettes 19 x 27 x 13 cm"), "Taille Unique")
        self.assertEqual(pick_choice(choices, "", "T-shirt XL coton"), "XL")
        self.assertEqual(pick_choice(["S", "M", "L"], "", "Bonnet"), "M")

    def test_required_properties_accumulate_and_coexist_with_variant_group(self):
        attribute_skus, variant_group, categories = {"clm": ["3263"]}, set(), {}
        item = {"sellerProductReference": "clm", "status": "Rejected", "categoryCode": "100304",
                "errors": [{"code": "ER400-6067", "field": "46831"},
                           {"code": "ER400-1", "field": "variantGroupReference"}]}
        result = settle_items([item], set(), {}, {}, variant_group, attribute_skus, categories)
        self.assertEqual(attribute_skus["clm"], ["3263", "46831"])
        self.assertIn("clm", variant_group)
        self.assertEqual(categories, {"clm": "100304"})
        self.assertEqual(result["blocked"], [])


if __name__ == "__main__":
    unittest.main()
