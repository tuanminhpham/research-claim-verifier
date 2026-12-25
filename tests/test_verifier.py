"""Reproduce the two original checks, eight audit checks and a small exact oracle."""

import unittest
from fractions import Fraction
from itertools import product

from claim_verifier import audit, audit_counts, compare, on_time, verdict


class TestOnTime(unittest.TestCase):
    """These checks pass even when the caption refers to all submissions."""

    def test_threshold_and_groups(self):
        events = [("A", 1, 100), ("B", 1, 99), ("A", 2, 101), ("C", 1, 120)]
        self.assertEqual(on_time(events), {"A": 50.0, "B": 100.0, "C": 0.0})

    def test_empty(self):
        self.assertEqual(on_time([]), {})


class TestClaim(unittest.TestCase):
    def setUp(self):
        self.submitted = list(product("AB", range(1, 101)))
        self.completed = [("A", i, 80) for i in range(1, 81)]
        self.completed += [("B", i, 100 if i <= 90 else 110) for i in range(1, 101)]
        self.timeouts = [("A", i, 100) for i in range(81, 101)]

    def test_ranking(self):
        self.assertEqual(on_time(self.completed), {"A": 100, "B": 90})
        bounds = audit(self.submitted, self.completed, self.timeouts)
        self.assertEqual(bounds["A"], (Fraction(4, 5),) * 2)
        self.assertEqual(bounds["B"], (Fraction(9, 10),) * 2)
        self.assertEqual(compare(bounds), "B")
        self.assertEqual(verdict(bounds), "CONTRADICTED")

    def test_missing_is_not_failure(self):
        bounds = audit(self.submitted, self.completed)
        self.assertEqual(bounds["A"], (Fraction(4, 5), 1))
        self.assertEqual(compare(bounds), "UNDETERMINED")
        self.assertEqual(verdict(bounds), "INSUFFICIENT_EVIDENCE")

    def test_resolved_enough_to_rank(self):
        bounds = audit(self.submitted, self.completed, self.timeouts[:11])
        self.assertEqual(bounds["A"][1], Fraction(89, 100))
        self.assertEqual(compare(bounds), "B")

    def test_confirmed_extra_timeout(self):
        events = [("A", 1, 100)]
        first = audit([("A", 1)], events)
        second = audit([("A", 1), ("A", 2)], events, [("A", 2, 100)])
        self.assertEqual((first["A"][0], second["A"][0]), (1, Fraction(1, 2)))
        self.assertEqual(on_time(events)["A"], 100)

    def test_complete_control(self):
        roster = [(a, i) for a, i, _ in self.completed]
        for name, (low, high) in audit(roster, self.completed).items():
            self.assertEqual(low, high)
            self.assertEqual(float(100 * low), on_time(self.completed)[name])

    def test_duplicate_rejected(self):
        with self.assertRaises(ValueError):
            audit(self.submitted, self.completed + self.completed[:1])

    def test_conflicting_outcome_rejected(self):
        with self.assertRaises(ValueError):
            audit(self.submitted, self.completed, [("A", 1, 100)])

    def test_no_completions_and_tie(self):
        roster = [("A", 1), ("B", 1)]
        bounds = audit(roster, [], [(*key, 100) for key in roster])
        self.assertEqual(compare(bounds), "TIE")
        self.assertEqual(verdict(bounds), "CONTRADICTED")


def possible_rankings(states):
    """Enumerate all ways unresolved jobs can succeed or fail without using bounds."""
    answers = set()
    for assignment in product("WL", repeat=states.count("?")):
        fills = iter(assignment)
        resolved = [next(fills) if s == "?" else s for s in states]
        a = resolved[:3].count("W")
        b = resolved[3:].count("W")
        answers.add("A" if a > b else "B" if a < b else "TIE")
    return answers


class TestExhaustive(unittest.TestCase):
    def test_all_4096_small_batches(self):
        roster = list(product("AB", range(3)))
        checked = 0
        for states in product("WLX?", repeat=6):
            events = [(*key, 100 if s == "W" else 101)
                      for key, s in zip(roster, states) if s in "WL"]
            missed = [(*key, 100) for key, s in zip(roster, states) if s == "X"]
            expected = possible_rankings(states)
            rank = next(iter(expected)) if len(expected) == 1 else "UNDETERMINED"
            if expected == {"A"}:
                claim = "SUPPORTED"
            elif "A" not in expected:
                claim = "CONTRADICTED"
            else:
                claim = "INSUFFICIENT_EVIDENCE"
            bounds = audit(roster, events, missed)
            self.assertEqual(compare(bounds), rank, states)
            self.assertEqual(verdict(bounds), claim, states)
            checked += 1
        self.assertEqual(checked, 4096)


class TestBoundaries(unittest.TestCase):
    def test_tie_possible_but_strict_claim_already_contradicted(self):
        roster = list(product("AB", range(1, 101)))
        events = [("A", i, 99) for i in range(1, 81)]
        events += [("B", i, 100 if i <= 90 else 110) for i in range(1, 101)]
        bounds = audit(roster, events, [("A", i, 100) for i in range(81, 91)])
        self.assertEqual(bounds["A"][1], bounds["B"][0])
        self.assertEqual(compare(bounds), "UNDETERMINED")
        self.assertEqual(verdict(bounds), "CONTRADICTED")
        self.assertEqual(verdict(bounds, "B", "A"), "INSUFFICIENT_EVIDENCE")

    def test_unequal_sizes_and_exact_decimal_threshold(self):
        roster = [("X", "1"), ("Y", "1"), ("Y", "2")]
        events = [("X", "1", "0.1"), ("Y", "1", "0.10000000000000001")]
        bounds = audit(roster, events, deadline="0.1")
        self.assertEqual(bounds["Y"], (0, Fraction(1, 2)))
        self.assertEqual(compare(bounds, "X", "Y"), "X")
        self.assertEqual(verdict(bounds, "X", "Y"), "SUPPORTED")

    def test_invalid_records(self):
        roster = [("A", 1)]
        for rows, events, missed in [
            ([], [], []), (roster * 2, [], []), ([("", 1)], [], []),
            ([("A", "")], [], []), ([("A", " 1")], [], []),
            (roster, [("B", 1, 10)], []), (roster, [], [("A", 2, 100)]),
            (roster, [], [("A", 1, 100)] * 2),
        ]:
            with self.subTest(rows=rows, events=events, missed=missed):
                with self.assertRaises(ValueError):
                    audit(rows, events, missed)

    def test_invalid_times(self):
        for value in [-1, "NaN", "inf", "bad", None]:
            with self.subTest(value=value):
                with self.assertRaises(ValueError):
                    audit([("A", 1)], [("A", 1, value)])
                with self.assertRaises(ValueError):
                    audit([("A", 1)], [], deadline=value)

    def test_missing_or_identical_comparators(self):
        bounds = audit([("A", 1)], [])
        with self.assertRaises(ValueError):
            compare(bounds)
        with self.assertRaises(ValueError):
            verdict(bounds, "A", "A")


class TestEvidence(unittest.TestCase):
    roster = [("A", "1"), ("B", "1")]

    def test_exact_timeout_deadline(self):
        misses = [("A", "1", "100.0")]
        bounds = audit(self.roster, [], misses, deadline=100)
        self.assertEqual(bounds["A"], (0, 0))
        self.assertEqual(bounds["B"], (0, 1))
        for deadline in (99, 105, "100.00000000000000001"):
            with self.subTest(deadline=deadline):
                with self.assertRaisesRegex(ValueError, "Timeout deadline mismatch"):
                    audit(self.roster, [], misses, deadline=deadline)

    def test_mixed_timeout_deadlines(self):
        misses = [("A", "1", "100"), ("B", "1", "105")]
        with self.assertRaisesRegex(ValueError, "mismatch.*105 ms.*100 ms"):
            audit(self.roster, [], iter(misses))

    def test_missing_or_invalid_timeout_deadline(self):
        rows = [("A", "1")] + [("A", "1", t) for t in ("", None, "NaN", "inf", -1, "100ms")]
        for row in rows:
            with self.subTest(row=row):
                with self.assertRaisesRegex(ValueError, "deadline_ms"):
                    audit(self.roster, [], [row])

    def test_register_order_and_algorithm_scoping(self):
        events = [("A", "1", 100)]
        expected = audit(self.roster, events)
        self.assertEqual(audit(self.roster, events, register=reversed(self.roster)), expected)
        self.assertEqual(expected["B"], (0, 1))

    def test_roster_cannot_be_its_own_register(self):
        for check in (audit, audit_counts):
            for rows in (self.roster, iter(self.roster)):
                with self.subTest(check=check.__name__, rows=type(rows)):
                    with self.assertRaisesRegex(ValueError, "independent register"):
                        check(rows, [], register=rows)
            independent = [("A", "1"), ("B", "1")]
            self.assertEqual(check(self.roster, [], register=independent),
                             check(self.roster, []))

    def test_register_same_size_wrong_key(self):
        for register in [[("A", "1"), ("B", "01")], [("A", "1"), ("C", "1")]]:
            with self.subTest(register=register):
                with self.assertRaisesRegex(ValueError, "1 missing from roster.*1 extra in roster"):
                    audit(self.roster, [], register=register)

    def test_invalid_register(self):
        for register in [[], self.roster * 2, [("A", "1"), ("B", " ")]]:
            with self.subTest(register=register):
                with self.assertRaises(ValueError):
                    audit(self.roster, [], register=register)
