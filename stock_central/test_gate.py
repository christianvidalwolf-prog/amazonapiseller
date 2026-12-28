import datetime as dt
import unittest
from controller import select
from audit import compare, index, streak

class Gate(unittest.TestCase):
    def test_calendar(self):
        day=dt.date(2027,1,4)
        history={(day-dt.timedelta(days=i)).isoformat():dict(equal=True,build="a") for i in range(1,8)}
        self.assertTrue(select(day,history,"a"))
        self.assertFalse(select(day,history,"b"))
        item=history["2027-01-01"]
        item["build"]="b"
        self.assertEqual(streak(history,day-dt.timedelta(days=1)),2)
        self.assertFalse(select(day,history,"a"))
        item.update(equal=False,build="a")
        self.assertFalse(select(day,history,"a"))
        del history["2027-01-01"]
        self.assertFalse(select(day,history,"a"))

    def test_duplicate(self):
        self.assertEqual(compare(index([("a",1),("a",2)]),index([("a",1)])),[["a",2,[2],None]])

if __name__=="__main__":
    unittest.main()
