"""Exercise the documented commands against the published CSV example."""

import subprocess
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


class TestCLI(unittest.TestCase):
    def run_cli(self, *extra):
        return subprocess.run(
            [sys.executable, "-m", "claim_verifier", "examples/submitted.csv",
             "examples/completed.csv", *extra],
            cwd=ROOT, text=True, capture_output=True,
        )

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
        self.assertEqual(command.returncode, 2)
        self.assertIn("expected CSV header", command.stderr)
        self.assertNotIn("Ranking:", command.stdout)
