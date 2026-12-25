"""Regression checks for the public, deliberately matched caption controls."""

import io
import json
import subprocess
import sys
import unittest
from contextlib import redirect_stderr, redirect_stdout
from fractions import Fraction
from itertools import product
from pathlib import Path
from unittest.mock import patch

from claim_verifier import controls
from claim_verifier.joint import check_caption


class TestMatchedControls(unittest.TestCase):
    def setUp(self):
        self.manifest = controls.load_manifest()
        self.pairs = {p["id"]: p for p in self.manifest["pairs"]}

    def test_cli_replay(self):
        process = subprocess.run(
            [sys.executable, "-B", "-m", "claim_verifier.controls"],
            cwd=Path(__file__).resolve().parents[1], text=True, capture_output=True,
        )
        self.assertEqual(process.returncode, 0, process.stderr)
        self.assertEqual(json.loads(process.stdout), {
            "pairs": 8, "impossible": 8, "possible": 8,
            "separate": dict(detected=0, missed=8, rejected=0, invalid=0),
            "joint": dict(detected=8, missed=0, rejected=0, invalid=0),
        })

    def test_same_bounds_different_integer_counts(self):
        for case in self.pairs["same-bounds-80"]["cases"]:
            for group in (case["a"], case["b"]):
                n, s, u = group
                self.assertEqual((Fraction(s, n), Fraction(s + u, n)),
                                 (Fraction(799, 1000), Fraction(4, 5)))
            result = check_caption(case["a"], case["b"], "80.0", "80.0")
            self.assertEqual(result["joint"], case["expected"])
            self.assertEqual(result["witness"], [2400, 2399] if n == 3000 else None)

    def test_smaller_winning_count_with_unchanged_observed_lead(self):
        for case in self.pairs["logged-lead-75"]["cases"]:
            a, b = case["a"], case["b"]
            self.assertEqual(Fraction(a[1], a[0] - a[2]), Fraction(748, 997))
            self.assertEqual(Fraction(b[1], b[0] - b[2]), Fraction(751, 1002))
            result = check_caption(a, b, "75.0", "75.0")
            self.assertEqual(result["witness"], [750, 752] if a[0] == 1000 else None)
            self.assertEqual(result["joint"], case["expected"])

    def test_reject_incorrect_fixture_labels_and_observed_rates(self):
        pair = self.pairs["ceiling-100"]
        first, second = pair["cases"]
        first["expected"], second["expected"] = "some", "none"
        with self.assertRaisesRegex(ValueError, "Incorrect expected verdict"):
            controls.evaluate(self.manifest)
        first["expected"], second["expected"] = "none", "some"
        first["a"][1] -= 5
        with self.assertRaisesRegex(ValueError, "observed rate"):
            controls.evaluate(self.manifest)

    def test_false_rejection_differs_from_invalid_witness(self):
        def reject_all(*args):
            return dict(check_caption(*args), joint="none", witness=None)

        with patch.object(controls, "check_caption", reject_all):
            stats = controls.evaluate(self.manifest)["joint"]
            self.assertEqual(stats, dict(detected=8, missed=0, rejected=8, invalid=0))

    def test_bad_witness_fails_cli_even_with_correct_joint_verdicts(self):
        def wrong_witness(*args):
            result = check_caption(*args)
            if result["witness"]:
                result["witness"] = [0, 0]
            return result

        output = io.StringIO()
        with patch.object(controls, "check_caption", wrong_witness), \
                patch.object(sys, "argv", ["controls"]), \
                redirect_stdout(output), redirect_stderr(io.StringIO()):
            self.assertEqual(controls.main(), 1)
        self.assertEqual(json.loads(output.getvalue())["joint"],
                         dict(detected=8, missed=0, rejected=0, invalid=8))


class TestAdvancedControls(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cli = subprocess.run(
            [sys.executable, "-B", "-m", "claim_verifier.controls", "--advanced"],
            cwd=Path(__file__).resolve().parents[1], text=True, capture_output=True, check=True,
        )
        report = json.loads(cli.stdout)
        cls.original = report["original"]
        cls.advanced = report["advanced"]

    def test_four_methods_on_two_separate_sets(self):
        methods = ("separate", "n_only", "unique_only", "joint")
        for report, n, detected in ((self.original, 8, [0, 6, 8, 8]),
                                    (self.advanced, 1, [0, 0, 0, 1])):
            self.assertEqual((report["pairs"], report["impossible"], report["possible"]),
                             (n, n, n))
            for method, hits in zip(methods, detected):
                score = report[method]
                self.assertEqual((score["detected"], score["missed"], score["rejected"]),
                                 (hits, n - hits, 0), method)
            self.assertEqual(report["joint"]["valid_witnesses"], n)
            self.assertEqual(report["joint"]["invalid"], 0)
        self.assertEqual(self.original["n_only"]["valid_witnesses"], 5)
        self.assertEqual(self.advanced["n_only"]["valid_witnesses"], 0)

    def test_one_more_hidden_miss_preserves_logged_lead_and_reverses_feasibility(self):
        cases = self.advanced["cases"]
        self.assertEqual([case["a"] for case in cases], [[10000, 7994, 3], [10000, 7994, 4]])
        for case in cases:
            a, b = case["a"], case["b"]
            self.assertEqual(b, [3001, 2394, 7])
            self.assertGreater(Fraction(a[1], a[0] - a[2]), Fraction(b[1], b[0] - b[2]))
            self.assertEqual(case["matching_a"], list(range(7995, 7994 + a[2] + 1)))
            self.assertEqual(case["matching_b"], [2400, 2401])
            self.assertEqual(case["n_only_pair"], [8005, 2400])
            self.assertGreater(case["n_only_pair"][0], a[1] + a[2])
            self.assertEqual(case["best_pair"], [a[1] + a[2], 2400])
        self.assertEqual([case["joint"] for case in cases], ["none", "some"])
        self.assertEqual([case["witness"] for case in cases], [None, [7998, 2400]])

    def test_assignment_counts_by_enumerating_binary_outcomes(self):
        for case in self.advanced["cases"]:
            na, sa, ua = case["a"]
            nb, sb, ub = case["b"]
            total = hits = 0
            pairs = set()
            for bits in product((0, 1), repeat=ua + ub):
                total += 1
                x, y = sa + sum(bits[:ua]), sb + sum(bits[ua:])
                left, right = Fraction(100 * x, na), Fraction(100 * y, nb)
                if left > right and round(left, 1) == round(right, 1) == 80:
                    hits += 1
                    pairs.add((x, y))
            self.assertEqual((hits, total), (0, 1024) if ua == 3 else (7, 2048))
            self.assertEqual((case["compatible_assignments"], case["total_assignments"]),
                             (hits, total))
            self.assertEqual(case["compatible_count_pairs"], len(pairs))
            self.assertEqual(pairs, set() if ua == 3 else {(7998, 2400)})

    def test_invalid_advanced_witness_fails_despite_correct_original_scores(self):
        def broken(a, b, *args):
            result = check_caption(a, b, *args)
            if a == [10000, 7994, 4]:
                result["witness"] = [8005, 2400]
            return result

        output = io.StringIO()
        with patch.object(controls, "check_caption", broken), \
                patch.object(sys, "argv", ["controls", "--advanced"]), \
                redirect_stdout(output), redirect_stderr(io.StringIO()):
            self.assertEqual(controls.main(), 1)
        report = json.loads(output.getvalue())
        self.assertEqual(report["original"], self.original)
        self.assertEqual(report["advanced"]["joint"]["valid_witnesses"], 0)
        self.assertEqual(report["advanced"]["joint"]["invalid"], 1)
