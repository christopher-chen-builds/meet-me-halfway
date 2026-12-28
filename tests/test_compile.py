import json
import unittest
from pathlib import Path
from scripts.compile_feed import seconds, services, transfer_graph


class FeedTests(unittest.TestCase):
    def test_rollover(self):
        self.assertEqual(seconds("25:00:30")-seconds("23:59:30"), 3660)
        with self.assertRaises(ValueError):
            seconds("09:60:01")

    def test_holiday(self):
        normal = dict(service_id="work", friday="1", start_date="20261101", end_date="20270515")
        changes = [dict(date="20261225", service_id=key, exception_type=action)
                   for key, action in [("work", "2"), ("rest", "1")]]
        self.assertEqual(services("20261225", [normal], changes), {"rest"})
        self.assertEqual(services("20261218", [normal], changes), {"work"})
        self.assertEqual(services("20261030", [normal], changes), set())

    def test_prohibited_and_timed_transfers(self):
        rows = [dict(from_stop_id=a, to_stop_id=b, transfer_type=t, min_transfer_time=wait)
                for a, b, t, wait in [("X", "Y", 1, ""), ("Y", "X", 3, ""),
                                      ("Y", "Z", 2, "180"), ("Z", "Y", 2, "90")]]
        edges, groups = transfer_graph(rows, "XYZ")
        self.assertEqual(edges, {"X": {"Y": 0}, "Y": {"Z": 180}, "Z": {"Y": 90}})
        self.assertEqual(groups, {"X": "X", "Y": "Y", "Z": "Y"})

    def test_slices(self):
        root = Path("data")
        stations = json.loads((root / "stations.json").read_text())
        self.assertEqual(len({s["group"] for s in stations.values()}), 423)
        for name, count in [("am", 1878), ("pm", 1751), ("sat", 1213)]:
            window = json.loads((root / (name+".json")).read_text())
            self.assertEqual(len(window["trips"]), count)
            for _, _, _, stops in window["trips"]:
                last = 0
                for key, arr, dep, platform in stops:
                    self.assertIn(key, stations)
                    self.assertTrue(platform.startswith(key))
                    self.assertLessEqual(last, arr)
                    self.assertLessEqual(arr, dep)
                    last = dep
