import unittest
from unittest.mock import Mock, patch

import requests

import sync_prices_stock as sps


def response(status: int, body: dict = None) -> Mock:
    return Mock(status_code=status, text=str(body), json=Mock(return_value=body or {}))


OK = response(200, {"status": "ACCEPTED", "submissionId": "abc"})
RESET = requests.ConnectionError("Connection reset by peer")


class UpdateListingItemRetryTest(unittest.TestCase):
    def run_update(self, effects):
        with patch.object(sps, "get_access_token", return_value="t"), \
                patch.object(sps, "price_bounds_fix", return_value={}), \
                patch.object(sps, "log"), \
                patch.object(sps.time, "sleep"), \
                patch.object(sps.requests, "patch", side_effect=effects) as mock_patch:
            return sps.update_listing_item("SKU1", price=10.0), mock_patch.call_count

    def test_retries_after_connection_reset(self):
        result, calls = self.run_update([RESET, OK])
        self.assertTrue(result["success"])
        self.assertEqual(calls, 2)

    def test_retries_throttling_and_server_errors(self):
        result, calls = self.run_update([response(429), response(503), OK])
        self.assertTrue(result["success"])
        self.assertEqual(calls, 3)

    def test_persistent_network_failure_returns_error_instead_of_raising(self):
        result, calls = self.run_update([RESET] * sps.MAX_ATTEMPTS)
        self.assertFalse(result["success"])
        self.assertIn("Connection reset", result["error"])
        self.assertEqual(calls, sps.MAX_ATTEMPTS)

    def test_client_error_is_not_retried(self):
        result, calls = self.run_update([response(403)])
        self.assertEqual(result["status_code"], 403)
        self.assertEqual(calls, 1)


if __name__ == "__main__":
    unittest.main()
