"""Request IDs have one type per batch and preserve their textual form."""

import unittest
from fractions import Fraction

from claim_verifier import audit, audit_counts, on_time, verdict


class TestIdentity(unittest.TestCase):
    def test_mixed_type_double_count_can_create_a_spurious_lead(self):
        rows = [("A", 1, 90), ("A", "1", 90), ("A", "2", 110),
                ("B", "1", 90), ("B", "2", 110)]
        for items in (rows, rows[::-1]):
            with self.assertRaisesRegex(ValueError, "Mixed request ID types"):
                audit((r[:2] for r in items), iter(items))
            with self.assertRaisesRegex(ValueError, "Mixed request ID types"):
                on_time(iter(items))
        # Only the source owner can decide if these were the same job.
        valid = rows[1:]
        control = audit((r[:2] for r in valid), valid)
        self.assertEqual(control["A"], control["B"])
        self.assertEqual(verdict(control), "CONTRADICTED")

    def test_one_schema_across_groups_and_sources(self):
        roster = [("A", "1"), ("B", "1")]
        for params in [
            dict(roster=[("A", "1"), ("B", 2)], events=[]),
            dict(roster=roster, events=[("B", 1, 90)]),
            dict(roster=roster, events=[], missed=[("B", 1, 100)]),
            dict(roster=roster, events=[], register=[("A", 1), ("B", 1)]),
        ]:
            with self.subTest(params=params):
                with self.assertRaisesRegex(ValueError, "Mixed request ID types"):
                    audit_counts(**params)

    def test_opaque_ids_and_scope(self):
        keys = [("A", "001"), ("A", "1"), ("B", "1")]
        result = audit_counts(iter(keys), iter([("A", "001", 100), ("B", "1", 105)]),
                              iter([("A", "1", 100)]), register=reversed(keys))
        self.assertEqual(result, {"A": (2, 1, 0), "B": (1, 0, 0)})
        self.assertEqual(on_time([("A", "1", 90), ("A", "001", 105)]), {"A": 50.0})

    def test_integer_ids_and_unreduced_counts(self):
        self.assertEqual(audit_counts([("A", 1), ("A", 2)], []), {"A": (2, 0, 2)})
        for n in (4, 8):
            jobs = [("A", i) for i in range(n)]
            records = [(*job, 80) for job in jobs[:n // 2]]
            self.assertEqual(audit_counts(jobs, records)["A"], (n, n // 2, n // 2))
            self.assertEqual(audit(jobs, records)["A"], (Fraction(1, 2), Fraction(1)))

    def test_invalid_non_ids_and_duplicates(self):
        for key in (True, False, 1.0, None, " 1", "", "1 "):
            with self.subTest(key=key):
                with self.assertRaises(ValueError):
                    audit([("A", key)], [])
                with self.assertRaises(ValueError):
                    on_time([("A", key, 10)])
        with self.assertRaisesRegex(ValueError, "Duplicate ID"):
            on_time([("A", "1", 50), ("A", "1", 60)])
