"""Cross-check the caption verifier by explicit enumeration of small examples."""

import json
import subprocess
import sys
import unittest
from fractions import Fraction
from itertools import product
from pathlib import Path

from claim_verifier.joint import check_caption


def enumerate_caption(a, b, text_a, text_b):
    """Independent reference using standard-library rounding on exact rates."""
    def possibilities(group, printed):
        total, hits, unknown = group
        digits = len(printed.partition(".")[2])
        for count in range(hits, hits + unknown + 1):
            rate = Fraction(count, total)
            yield count, rate, round(100 * rate, digits) == Fraction(printed)

    def classify(values):
        if all(values):
            return "all"
        return "some" if any(values) else "none"

    cases = []
    witnesses = set()
    for left, right in product(possibilities(a, text_a), possibilities(b, text_b)):
        x, ra, ok_a = left
        y, rb, ok_b = right
        joint = ra > rb and ok_a and ok_b
        cases.append((ra > rb, ok_a, ok_b, joint))
        if joint:
            witnesses.add((x, y))
    labels = dict(zip(("ranking", "rate_a", "rate_b", "joint"),
                      map(classify, zip(*cases))))
    return labels, witnesses


class TestJointCaption(unittest.TestCase):
    def test_individually_possible_but_inconsistent(self):
        for n, joint, witness in ((1999, "none", None), (2000, "some", [2000, 1999])):
            group = (n, n - 2, 2)
            with self.subTest(n=n):
                self.assertEqual(check_caption(group, group, "100.0", "100.0"), {
                    "ranking": "some", "rate_a": "some", "rate_b": "some",
                    "joint": joint, "witness": witness,
                })

    def test_same_bounds_different_attainable_counts(self):
        for n, expected in ((250, ["all", "some", "none"]), (500, ["all", "some", "some"])):
            a = (n, n * 4 // 5, n // 250)
            b = (n, n * 9 // 10, 0)
            # B leads regardless of the unknowns in A. Swap the arguments
            # so that the checker's strict lead is true in every completion.
            for printed, label in zip(("80", "80.0", "80.2"), expected):
                with self.subTest(n=n, printed=printed):
                    result = check_caption(b, a, "90", printed)
                    self.assertEqual(result["ranking"], "all")
                    self.assertEqual(result["rate_b"], label)
                    self.assertEqual(result["joint"], label)

    def test_first_denominator_with_two_counts_printing_as_80_point_0(self):
        # Two identical groups with all outcomes unresolved can show a strict
        # lead at equal printed rates exactly when two distinct counts fit.
        for n in range(1, 1203):
            group = (n, 0, n)
            # Up to n=1,202 a half-bin spans less than one count, so only
            # the integers bracketing 0.8*n can print as 80.0%.
            lo = 4 * n // 5
            counts = [k for k in (lo, lo + 1) if round(Fraction(100 * k, n), 1) == 80]
            self.assertEqual(len(counts) == 2, n == 1202, n)
            result = check_caption(group, group, "80.0", "80.0")
            self.assertEqual(result["joint"], "some" if len(counts) == 2 else "none", n)
        self.assertEqual(result["witness"], [962, 961])

    def test_ties_round_both_ways_to_even(self):
        # 62.5% rounds down to 62%, while 87.5% rounds up to 88%.
        a, b = (8, 7, 0), (8, 5, 0)
        self.assertEqual(check_caption(a, b, "88", "62")["joint"], "all")
        odd = check_caption(a, b, "87", "63")
        self.assertEqual((odd["rate_a"], odd["rate_b"]), ("none", "none"))
        self.assertIsNone(odd["witness"])

    def test_80_35_percent_tie_preserves_the_exact_lead(self):
        # A is exactly halfway between 80.3% and 80.4%. Converting the
        # fraction to a binary float first can move it below that boundary.
        a, b = (2000, 1607, 0), (2000, 1606, 0)
        for printed, label, witness in (("80.4", "all", [1607, 1606]),
                                        ("80.3", "none", None),
                                        ("80.35", "all", [1607, 1606])):
            with self.subTest(printed=printed):
                self.assertEqual(check_caption(a, b, printed, "80.3"), {
                    "ranking": "all", "rate_a": label, "rate_b": "all",
                    "joint": label, "witness": witness,
                })

    def test_sub_float_lead_and_unequal_totals(self):
        n = 10 ** 30
        result = check_caption((n, n - 1, 0), (n - 1, n - 2, 0), "100", "100.0")
        self.assertEqual(result["joint"], "all")
        self.assertEqual(result["witness"], [n - 1, n - 2])

    def test_large_unknown_range(self):
        n = 10 ** 15
        result = check_caption((n, 0, n), (n, 0, n), "50.0", "50.0")
        self.assertEqual(result["joint"], "some")
        self.assertEqual(result["witness"], [500500000000000, 499500000000000])

    def test_small_groups_against_independent_oracle(self):
        groups = [(n, s, u) for n in range(1, 4) for s in range(n + 1)
                  for u in range(n - s + 1)]
        targets = ["0", "33.3", "50", "66.7", "100.0"]
        for a, b, ta, tb in product(groups, groups, targets, targets):
            expected, witnesses = enumerate_caption(a, b, ta, tb)
            result = check_caption(a, b, ta, tb)
            witness = result.pop("witness")
            self.assertEqual(result, expected, (a, b, ta, tb))
            if witnesses:
                self.assertIn(tuple(witness), witnesses, (a, b, ta, tb))
            else:
                self.assertIsNone(witness, (a, b, ta, tb))

    def test_invalid_groups_and_malformed_rates(self):
        valid = (10, 7, 3)
        for bad in ((0, 0, 0), (1, 2, 0), (3, -1, 2), (3, 2, -1), (4, 4, 1),
                    (5, 0, False), (5, 1.0, 2), (1, 0), None, "123"):
            with self.subTest(group=bad), self.assertRaises(ValueError):
                check_caption(bad, valid, "70", "90")
        for text in (None, 80.0, "", "1_0", " 5", "90%", "1e2", "100.1", "-1", "5.", "NaN"):
            with self.subTest(printed=text), self.assertRaises(ValueError):
                check_caption(valid, valid, "80", text)

    def test_linked_outcomes_change_the_answer(self):
        group = (3000, 2397, 3)
        self.assertEqual(check_caption(group, group, "80.0", "80.0")["witness"], [2400, 2399])
        # A counter fixing the six jobs at four hits rules out that pair.
        allowed = [bits for bits in product((0, 1), repeat=6) if sum(bits) == 4]
        self.assertEqual(len(allowed), 15)
        for bits in allowed:
            x, y = 2397 + sum(bits[:3]), 2397 + sum(bits[3:])
            self.assertFalse(x > y and round(Fraction(x, 30), 1) == round(Fraction(y, 30), 1) == 80)
        for model in ("linked", "unknown", None):
            with self.assertRaisesRegex(ValueError, "shared constraints"):
                check_caption(group, group, "80.0", "80.0", outcome_model=model)

    def test_unequal_presets_and_incompatible_settings(self):
        def run(*args):
            return subprocess.run(
                [sys.executable, "-m", "claim_verifier.joint", *args],
                cwd=Path(__file__).resolve().parents[1], text=True, capture_output=True,
            )

        for u, expected in ((3, None), (4, [7998, 2400])):
            result = run("--mode", "advanced", "--unknown", str(u))
            self.assertEqual(result.returncode, 0, result.stderr)
            record = json.loads(result.stdout)
            self.assertEqual((record["a"], record["b"]), ([10000, 7994, u], [3001, 2394, 7]))
            self.assertEqual(record["witness"], expected)
            self.assertEqual(record["compatible_assignments"], 0 if u == 3 else 7)
            self.assertEqual(record["total_assignments"], 2 ** (u + 7))
        for args in (("--mode", "advanced", "--n", "1000"),
                     ("--mode", "advanced", "--digits", "1"),
                     ("--mode", "advanced", "--unknown", "5"),
                     ("--mode", "80", "--unknown", "3")):
            proc = run(*args)
            self.assertEqual(proc.returncode, 2)
            self.assertEqual(proc.stdout, "")

    def test_demo_cli(self):
        for n, digits, count in [(1999, 1, 0), (2000, 1, 2), (2000, 2, 0), (1999, 0, 5)]:
            with self.subTest(n=n, digits=digits):
                p = subprocess.run(
                    [sys.executable, "-m", "claim_verifier.joint",
                     "--n", str(n), "--digits", str(digits)],
                    cwd=Path(__file__).resolve().parents[1], text=True, capture_output=True,
                )
                self.assertEqual(p.returncode, 0, p.stderr)
                result = json.loads(p.stdout)
                self.assertEqual(result["total_assignments"], 16)
                self.assertEqual(result["compatible_assignments"], count)
                self.assertEqual(result["joint"], "some" if count else "none")


if __name__ == "__main__":
    unittest.main()
