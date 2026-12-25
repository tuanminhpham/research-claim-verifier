"""Exercise the documented commands against the published CSV example."""

import csv
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


class TestCLI(unittest.TestCase):
    def run_cli(self, *extra, submitted="examples/submitted.csv"):
        return subprocess.run(
            [sys.executable, "-m", "claim_verifier", submitted,
             "examples/completed.csv", *extra],
            cwd=ROOT, text=True, capture_output=True,
        )

    def assert_withheld(self, command, message):
        self.assertEqual(command.returncode, 2)
        self.assertIn(message, command.stderr)
        self.assertEqual(command.stdout, "")

    def test_confirmed_timeouts(self):
        command = self.run_cli("--timeouts", "examples/timeouts.csv")
        self.assertEqual(command.returncode, 0, command.stderr)
        self.assertIn("Ranking: B", command.stdout)
        self.assertIn("Claim A > B: CONTRADICTED", command.stdout)

    def test_unknown_outcomes(self):
        command = self.run_cli()
        self.assertEqual(command.returncode, 0, command.stderr)
        self.assertIn("unresolved: 20", command.stdout)
        self.assertIn("Claim A > B: INSUFFICIENT_EVIDENCE", command.stdout)

    def test_wrong_header(self):
        command = self.run_cli("--timeouts", "examples/completed.csv")
        self.assert_withheld(command, "expected CSV header")

    def test_timeout_from_wrong_deadline(self):
        command = self.run_cli("--timeouts", "examples/timeouts.csv", "--deadline", "105")
        self.assert_withheld(command, "evidence 100 ms, requested 105 ms")
        without = self.run_cli("--deadline", "105")
        self.assertEqual(without.returncode, 0, without.stderr)
        self.assertIn("Claim A > B: INSUFFICIENT_EVIDENCE", without.stdout)

    def test_legacy_timeout_csv(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "legacy.csv"
            path.write_text("algorithm,request_id\nA,81\n", encoding="utf-8")
            self.assert_withheld(self.run_cli("--timeouts", path),
                                 "expected CSV header algorithm,request_id,deadline_ms")

    def test_mixed_timeout_csv(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "mixed.csv"
            path.write_text("algorithm,request_id,deadline_ms\nA,81,100\nA,82,105\n",
                            encoding="utf-8")
            self.assert_withheld(self.run_cli("--timeouts", path),
                                 "evidence 105 ms, requested 100 ms")

    def test_copied_roster_and_independent_register(self):
        # Reconstruct the 180-ID subset from the actual completion log.
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "roster.csv"
            with (ROOT / "examples/completed.csv").open(newline="", encoding="utf-8") as src:
                with path.open("w", newline="", encoding="utf-8") as dst:
                    csv.writer(dst).writerows(row[:2] for row in csv.reader(src))
            unchecked = self.run_cli(submitted=path)
            self.assertEqual(unchecked.returncode, 0, unchecked.stderr)
            self.assertIn("no register supplied", unchecked.stdout)
            self.assertIn("Claim A > B: SUPPORTED", unchecked.stdout)
            checked = self.run_cli("--register", "examples/submitted.csv", submitted=path)
            self.assert_withheld(checked, "20 missing from roster")

    def test_matching_register_does_not_resolve_unknowns(self):
        command = self.run_cli("--register", "examples/submitted.csv")
        self.assertEqual(command.returncode, 0, command.stderr)
        self.assertIn("all 200 IDs match", command.stdout)
        self.assertIn("unresolved: 20", command.stdout)
        self.assertIn("Claim A > B: INSUFFICIENT_EVIDENCE", command.stdout)
