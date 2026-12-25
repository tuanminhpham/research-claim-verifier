"""Exercise the documented commands against the published CSV example."""

import csv
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


class TestCLI(unittest.TestCase):
    def run_cli(self, *extra, submitted="examples/submitted.csv", completed="examples/completed.csv",
                module="claim_verifier"):
        return subprocess.run(
            [sys.executable, "-m", module, submitted, completed, *extra],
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

    def assert_reused_register_blocked(self, roster, register):
        for module, extra in (
            ("claim_verifier", []),
            ("claim_verifier.caption", ["--deadline", "100", "--rates", "100.0", "90.0"]),
        ):
            with self.subTest(module=module):
                result = self.run_cli("--register", register, *extra, submitted=roster, module=module)
                self.assert_withheld(result, "independent register")

    def test_incomplete_roster_reused_as_register(self):
        for path in ("examples/copied.csv", ROOT / "examples/copied.csv"):
            self.assert_reused_register_blocked("examples/copied.csv", path)

    def test_register_file_aliases(self):
        with tempfile.TemporaryDirectory() as tmp:
            roster = Path(tmp) / "jobs.csv"
            roster.write_bytes((ROOT / "examples/copied.csv").read_bytes())
            for link in (os.link, os.symlink):
                with self.subTest(link=link.__name__):
                    alias = Path(tmp) / (link.__name__ + ".csv")
                    try:
                        link(roster, alias)
                    except (OSError, NotImplementedError) as error:
                        self.skipTest(str(error))
                    self.assert_reused_register_blocked(roster, alias)

    def test_matching_register_does_not_resolve_unknowns(self):
        # Generate an independent list from the planned groups and ID range.
        with tempfile.TemporaryDirectory() as tmp:
            register = Path(tmp) / "plan.csv"
            rows = "".join(f"{a},{i}\n" for a in "AB" for i in range(1, 101))
            register.write_bytes(("algorithm,request_id\n" + rows).encode())
            self.assertEqual(register.read_bytes(), (ROOT / "examples/submitted.csv").read_bytes())
            command = self.run_cli("--register", register)
            caption = self.run_cli("--register", register, "--deadline", "100",
                                   "--rates", "100.0", "90.0", module="claim_verifier.caption")
            self.assertEqual(caption.returncode, 0, caption.stderr)
        self.assertEqual(command.returncode, 0, command.stderr)
        self.assertIn("all 200 IDs match", command.stdout)
        self.assertIn("unresolved: 20", command.stdout)
        self.assertIn("Claim A > B: INSUFFICIENT_EVIDENCE", command.stdout)

    def test_exact_rounding_for_identical_rates(self):
        # Both 14.375% and 0.625% are exact halfway cases. Round toward even.
        with tempfile.TemporaryDirectory() as tmp:
            roster = Path(tmp) / "submitted.csv"
            log = Path(tmp) / "completed.csv"
            keys = [(name, i) for name in "AB" for i in range(160)]
            roster.write_text("algorithm,request_id\n" +
                              "".join(f"{a},{i}\n" for a, i in keys), encoding="utf-8")
            for count, expected in [(23, "14.38%"), (1, "0.62%")]:
                with self.subTest(count=count):
                    log.write_text("algorithm,request_id,elapsed_ms\n" +
                                   "".join(f"{a},{i},{50 if i < count else 110}\n"
                                           for a, i in keys), encoding="utf-8")
                    command = self.run_cli(submitted=roster, completed=log)
                    self.assertEqual(command.returncode, 0, command.stderr)
                    for name in "AB":
                        self.assertIn(
                            f"{name} | completed only: {expected} | all submitted: "
                            f"{count}/160 to {count}/160 ({expected} to {expected})",
                            command.stdout)
                    self.assertIn("Ranking: TIE", command.stdout)

    def test_malformed_time_fields(self):
        for value in ("1__00", "10_0", " 100", "100 "):
            with self.subTest(deadline=value):
                self.assert_withheld(self.run_cli("--deadline", value), "Invalid time")
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "invalid.csv"
            path.write_text("algorithm,request_id,elapsed_ms\nA,1,1__00\n", encoding="utf-8")
            self.assert_withheld(self.run_cli(completed=path), "Invalid time")
            path.write_text("algorithm,request_id,deadline_ms\nA,81,1__00\n", encoding="utf-8")
            self.assert_withheld(self.run_cli("--timeouts", path), "Invalid timeout deadline_ms")
