"""Regression checks for the public, deliberately matched caption controls."""

import io
import json
import subprocess
import sys
import unittest
from contextlib import redirect_stderr, redirect_stdout
from fractions import Fraction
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
