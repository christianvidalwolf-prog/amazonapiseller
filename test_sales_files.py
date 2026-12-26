import csv
import os
import tempfile
import unittest
from datetime import datetime, timezone

from get_sales import build_months
from sales_files import sales_years, upsert_by_year


def upsert(folder, rows):
    return upsert_by_year(folder, "ventas", rows, "purchase-date", lambda r: r["id"], ";", "utf-8-sig")


def read(folder, year):
    with open(os.path.join(folder, f"ventas_{year}.csv"), encoding="utf-8-sig") as f:
        return {r["id"]: r for r in csv.DictReader(f, delimiter=";")}


class SalesFilesTest(unittest.TestCase):
    def test_years_grow_with_the_calendar(self):
        self.assertEqual(sales_years(datetime(2026, 12, 31, tzinfo=timezone.utc)), ["2025", "2026"])
        self.assertEqual(sales_years(datetime(2027, 1, 1, tzinfo=timezone.utc)), ["2025", "2026", "2027"])

    def test_each_order_goes_to_the_file_of_its_year(self):
        with tempfile.TemporaryDirectory() as folder:
            upsert(folder, [{"id": "a", "purchase-date": "2026-12-31T23:59:00+00:00", "order-status": "Pending"}])
            result = upsert(folder, [
                {"id": "a", "purchase-date": "2026-12-31T23:59:00+00:00", "order-status": "Shipped"},
                {"id": "b", "purchase-date": "2027-01-01T00:01:00+00:00", "order-status": "Pending"},
                {"id": "c", "purchase-date": "", "order-status": "Pending"},
            ])
            self.assertEqual(result, {"2026": (0, 1, 1), "2027": (1, 0, 1)})
            self.assertEqual(read(folder, 2026)["a"]["order-status"], "Shipped")
            self.assertEqual(list(read(folder, 2027)), ["b"])

    def test_months_to_download(self):
        january = datetime(2027, 1, 3, 10, tzinfo=timezone.utc)
        self.assertEqual(len(build_months(2026, january)), 12)
        self.assertEqual(build_months(2027, january), [("2027-01-01T00:00:00Z", "2027-01-03T10:00:00Z", "Enero 2027")])
        self.assertEqual(build_months(2028, january), [])


if __name__ == "__main__":
    unittest.main()
