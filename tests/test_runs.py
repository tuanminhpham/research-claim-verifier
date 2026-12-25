"""Two runs share every job ID and the deadline, yet have opposite winners."""

import csv
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from claim_verifier import audit, compare

ROOT = Path(__file__).resolve().parents[1]
RUNS = ROOT / "examples" / "runs"


def run_cli(*extra, submitted=RUNS / "run-01-submitted.csv",
            completed=RUNS / "run-01-completed.csv"):
    return subprocess.run(
        [sys.executable, "-m", "claim_verifier", submitted, completed, *extra],
        cwd=ROOT, text=True, capture_output=True,
    )


class TestRunIdentity(unittest.TestCase):
    def assert_withheld(self, result, message):
        self.assertEqual(result.returncode, 2, result.stderr)
        self.assertIn(message, result.stderr)
        self.assertEqual(result.stdout, "")

    def test_ids_alone_cannot_detect_the_swap(self):
        # Reproduce the failure by deliberately ignoring the run ID.
        def untagged(name):
            with (RUNS / name).open(encoding="utf-8", newline="") as stream:
                rows = csv.reader(stream)
                self.assertEqual(next(rows)[0], "run_id")
                return [row[1:] for row in rows]

        roster = untagged("run-01-submitted.csv")
        self.assertEqual(roster, untagged("run-02-submitted.csv"))
        for run, winner in [("run-01", "A"), ("run-02", "B")]:
            log = untagged(f"{run}-completed.csv")
            self.assertEqual([row[:2] for row in log], roster)
            self.assertEqual(compare(audit(roster, log, deadline=100)), winner)

    def test_matching_and_swapped_logs_in_both_directions(self):
        for run, other, winner, claim in [
            ("run-01", "run-02", "A", "SUPPORTED"),
            ("run-02", "run-01", "B", "CONTRADICTED"),
        ]:
            with self.subTest(run=run):
                roster = RUNS / f"{run}-submitted.csv"
                valid = run_cli("--run-id", run, submitted=roster,
                                completed=RUNS / f"{run}-completed.csv")
                self.assertEqual(valid.returncode, 0, valid.stderr)
                self.assertIn(f"Run ID: {run}", valid.stdout)
                self.assertIn(f"Ranking: {winner}", valid.stdout)
                self.assertIn(f"Claim A > B: {claim}", valid.stdout)
                swapped = run_cli("--run-id", run, submitted=roster,
                                  completed=RUNS / f"{other}-completed.csv")
                self.assert_withheld(swapped, f"expected '{run}', found '{other}'")
                self.assertIn(f"{other}-completed.csv:2:", swapped.stderr)
                self.assertIn(f"Supply the original file for '{run}'", swapped.stderr)

    def test_protocol_applies_even_when_both_files_agree(self):
        # A roster and log can agree with one another but belong to the wrong run.
        result = run_cli("--run-id", "run-02")
        self.assert_withheld(result, "run-01-submitted.csv:2: Run ID mismatch")

    def test_every_row_must_match_exactly(self):
        with tempfile.TemporaryDirectory() as tmp:
            log = Path(tmp) / "mixed.csv"
            for tag in ("run-02", "", " run-01", "run-01 ", "RUN-01"):
                with self.subTest(tag=tag):
                    log.write_text("run_id,algorithm,request_id,elapsed_ms\n"
                                   f"run-01,A,1,100\n{tag},B,1,101\n", encoding="utf-8")
                    result = run_cli("--run-id", "run-01", completed=log)
                    self.assert_withheld(result, "mixed.csv:3: Run ID mismatch")

    def test_register_and_timeouts_also_require_matching_tags(self):
        result = run_cli("--run-id", "run-01", "--register", RUNS / "run-02-submitted.csv")
        self.assert_withheld(result, "run-02-submitted.csv:2: Run ID mismatch")
        with tempfile.TemporaryDirectory() as tmp:
            log, missed = Path(tmp) / "partial.csv", Path(tmp) / "timeouts.csv"
            register = Path(tmp) / "register.csv"
            register.write_text("run_id,algorithm,request_id\nrun-01,B,1\nrun-01,A,1\n",
                                encoding="utf-8")
            log.write_text("run_id,algorithm,request_id,elapsed_ms\nrun-01,A,1,100\n",
                           encoding="utf-8")
            for tag in ("run-01", "run-02"):
                missed.write_text(f"run_id,algorithm,request_id,deadline_ms\n{tag},B,1,100\n",
                                  encoding="utf-8")
                result = run_cli("--run-id", "run-01", "--timeouts", missed,
                                 "--register", register, completed=log)
                if tag == "run-01":
                    self.assertEqual(result.returncode, 0, result.stderr)
                    self.assertIn("Ranking: A", result.stdout)
                else:
                    self.assert_withheld(result, "timeouts.csv:2: Run ID mismatch")

    def test_missing_and_invalid_expected_id(self):
        self.assert_withheld(run_cli(), "supply --run-id")
        for tag in ("", " run-01", "run-01 "):
            with self.subTest(tag=tag):
                self.assert_withheld(run_cli("--run-id", tag), "nonempty --run-id")

    def test_untagged_file_cannot_bypass_run_check(self):
        result = run_cli("--run-id", "run-01", completed="examples/completed.csv")
        self.assert_withheld(result, "expected CSV header run_id,algorithm,request_id,elapsed_ms")
