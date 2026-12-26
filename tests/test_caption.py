"""Exercise the complete CSV path, including failures before a caption is issued."""

import csv
import hashlib
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from claim_verifier.caption import review_csv

ROOT = Path(__file__).resolve().parents[1]
BASE = Path("examples/caption")
ARGS = [(BASE / "submitted.csv").as_posix(), (BASE / "completed.csv").as_posix(),
        "--register", (BASE / "register.csv").as_posix(), "--deadline", "100",
        "--rates", "100.0", "90.0", "--run-id", "edge-01",
        "--timeouts", (BASE / "timeouts.csv").as_posix()]


def cli(*args, module="claim_verifier.caption"):
    return subprocess.run([sys.executable, "-m", module, *args],
                          cwd=ROOT, text=True, capture_output=True)


def example(**overrides):
    folder = ROOT / BASE
    config = dict(submitted=folder / "submitted.csv", completed=folder / "completed.csv",
                  register=folder / "register.csv", timeouts=folder / "timeouts.csv",
                  run_id="edge-01", rates=["100.0", "90.0"], deadline=100)
    return review_csv(**{**config, **overrides})


def symmetric_csv(folder, n, hits, unknown):
    """Materialize two rosters in different orders and a partially observed log."""
    def write(name, header, rows):
        path = folder / (name + ".csv")
        with path.open("w", newline="", encoding="utf-8") as out:
            writer = csv.writer(out)
            writer.writerow(["algorithm", "request_id"] + header)
            writer.writerows(rows)
        return path
    ids = [(g, f"{i:04d}") for g in "AB" for i in range(n)]
    return {
        "submitted": write("jobs", [], ids),
        "register": write("reference", [], reversed(ids)),
        "completed": write("log", ["elapsed_ms"],
                           ((g, i, 100 if int(i) < hits else 101)
                            for g, i in ids if int(i) < n - unknown))
    }


class TestCaption(unittest.TestCase):
    def test_replay_matches_published_bytes_and_keeps_valid_clause(self):
        p = cli(*ARGS)
        self.assertEqual(p.returncode, 0, p.stderr)
        r = json.loads(p.stdout)
        self.assertEqual(r, json.loads((ROOT / BASE / "review.json").read_text()))
        self.assertEqual(r["replay_argv"], ["python", "-m", "claim_verifier.caption", *ARGS])
        self.assertEqual(r["verdict"], dict(ranking="none", rate_a="none",
                                            rate_b="all", joint="none", witness=None))
        self.assertEqual(r["action"], "revise")
        self.assertIn("B had a higher", r["revised_caption"])
        self.assertIn("8 of 10 jobs (80.0%)", r["revised_caption"])
        self.assertIn("B's rate rounds to 90.0%.", r["revised_caption"])
        self.assertEqual(r["groups"]["A"]["timeout_ids"], ["009", "010"])
        self.assertEqual(r["groups"]["B"]["late_ids"], ["010"])
        for item in r["sources"].values():
            digest = hashlib.sha256((ROOT / item["path"]).read_bytes()).hexdigest()
            self.assertEqual(digest, item["sha256"])

    def test_omit_timeouts_without_treating_absence_as_failure(self):
        r = example(timeouts=None)
        self.assertEqual(r["groups"]["A"]["unresolved_ids"], ["009", "010"])
        self.assertEqual(r["verdict"]["joint"], "some")
        self.assertEqual(r["action"], "recover")
        self.assertEqual(r["verdict"]["witness"], [10, 9])
        self.assertIn("do not establish a winner", r["revised_caption"])
        self.assertNotIn("100.0%", r["revised_caption"])
        self.assertIn("90.0%", r["revised_caption"])

    def test_conflicting_sources_withhold_the_entire_report(self):
        for idx, replacement in [(ARGS.index("edge-01"), "edge-02"),
                                 (ARGS.index("100"), "105"),
                                 (ARGS.index("100.0"), "100.0%"),
                                 (ARGS.index("--register")+1, ARGS[0])]:
            args = ARGS.copy()
            args[idx] = replacement
            p = cli(*args)
            self.assertEqual(p.returncode, 2, p)
            self.assertEqual(p.stdout, "")
            self.assertNotIn("Traceback", p.stderr)
        with self.assertRaisesRegex(ValueError, "Run ID mismatch"):
            example(register=ROOT / "examples/runs/run-01-submitted.csv", run_id="edge-01")

    def test_same_length_wrong_register_and_conflicting_evidence(self):
        with tempfile.TemporaryDirectory() as name:
            f = Path(name) / "input.csv"
            folder = ROOT / BASE
            f.write_text((folder / "register.csv").read_text().replace("A,009", "A,9"))
            with self.assertRaisesRegex(ValueError, "Register mismatch"):
                example(register=f)
            f.write_text((folder / "timeouts.csv").read_text().replace("A,009", "B,009"))
            with self.assertRaisesRegex(ValueError, "conflicting"):
                example(timeouts=f)

    def test_equal_intervals_opposite_joint_verdicts_from_csv(self):
        for n, s, u, expected, witness in [(1000, 799, 1, "none", None),
                                          (3000, 2397, 3, "some", [2400, 2399])]:
            with self.subTest(n=n), tempfile.TemporaryDirectory() as name:
                files = symmetric_csv(Path(name), n, s, u)
                r = review_csv(**files, deadline=100, rates=["80.0", "80.0"])
                self.assertEqual(r["verdict"], dict(ranking="some", rate_a="some",
                                                    rate_b="some", joint=expected, witness=witness))
                self.assertEqual(r["action"], "revise" if n == 1000 else "recover")
                self.assertEqual(r["groups"]["A"]["total"], n)
                self.assertEqual(r["groups"]["A"]["unknown"], u)
                self.assertIn("do not establish a winner", r["revised_caption"])
                self.assertNotIn("80.0%", r["revised_caption"])
                coarse = review_csv(**files, deadline=100, rates=["80", "80"])
                self.assertEqual(coarse["revised_caption"].count("80%"), 2)

    def test_exact_rounding_when_correcting_a_printed_rate(self):
        for s, correct in ((1, "0.62%"), (23, "14.38%")):
            with tempfile.TemporaryDirectory() as name:
                files = symmetric_csv(Path(name), 160, s, 0)
                r = review_csv(**files, deadline=100, rates=["0.00", "0.00"])
                self.assertEqual(r["revised_caption"].count(correct), 2)
                self.assertIn("equal", r["revised_caption"])

    def test_csv_corrects_only_the_80_35_percent_tie(self):
        with tempfile.TemporaryDirectory() as name:
            files = symmetric_csv(Path(name), n=2000, hits=1607, unknown=0)
            # One more late job in B gives 1,606 successes against A's 1,607.
            log = files["completed"]
            log.write_text(log.read_text().replace("B,1606,100", "B,1606,101"))
            report = review_csv(**files, deadline=100, rates=["80.3", "80.3"])
            self.assertEqual(report["action"], "revise")
            self.assertEqual(report["revised_caption"], (
                "A had a higher on-time rate than B. "
                "A met the deadline for 1607 of 2000 jobs (80.4%). "
                "B's rate rounds to 80.3%."
            ))
            corrected = review_csv(**files, deadline=100, rates=["80.4", "80.3"])
            self.assertEqual(corrected["action"], "retain")
            self.assertEqual(corrected["verdict"]["witness"], [1607, 1606])

    def test_keep_the_entire_guaranteed_caption(self):
        with tempfile.TemporaryDirectory() as name:
            files = symmetric_csv(Path(name), 10, 9, 0)
            log = files["completed"]
            log.write_text(log.read_text().replace("B,0008,100", "B,0008,101"))
            r = review_csv(**files, deadline=100, rates=["90.0", "80.0"])
            self.assertEqual(r["verdict"]["joint"], "all")
            self.assertEqual(r["action"], "retain")
            self.assertEqual(r["original_caption"], r["revised_caption"])
            self.assertIn("Untagged", r["assumptions"][-1])

    def test_partial_order_retained(self):
        with tempfile.TemporaryDirectory() as name:
            files = symmetric_csv(Path(name), 10, 9, 1)
            log = files["completed"]
            for side, leader in (("A", "B"), ("B", "A")):
                with self.subTest(side=side):
                    with log.open("a") as f:
                        f.write(f"{side},0009,110\n")
                    r = review_csv(**files, deadline=100, rates=["90.0", "90.0"])
                    self.assertIn(leader + " led or tied", r["revised_caption"])
                    log.write_text(log.read_text().replace(f"{side},0009,110\n", ""))

    def test_withhold_when_protocol_does_not_allow_free_outcomes(self):
        for model in ("linked", "unknown", ""):
            with self.subTest(model=model):
                proc = cli(*ARGS, "--outcome-model", model)
                self.assertEqual(proc.returncode, 2)
                self.assertEqual(proc.stdout, "")
                self.assertIn("vary freely", proc.stderr)
        repeated = cli(*ARGS, "--outcome-model", "linked", "--outcome-model", "free")
        self.assertEqual((repeated.returncode, repeated.stdout), (2, ""))
        self.assertEqual(json.loads(cli(*ARGS, "--outcome-model", "free").stdout)["action"], "revise")

    def test_demo_80_cli_counts_and_range(self):
        for n, total, accepted, pairs in [(1000, 4, 0, 0), (3000, 64, 3, 1)]:
            p = cli("--mode", "80", "--n", str(n), module="claim_verifier.joint")
            self.assertEqual(p.returncode, 0, p.stderr)
            r = json.loads(p.stdout)
            self.assertEqual(r["total_assignments"], total)
            self.assertEqual(r["compatible_assignments"], accepted)
            self.assertEqual(r["compatible_count_pairs"], pairs)
        for args in [("--n", "0"), ("--n", "2000"), ("--digits", "0")]:
            p = cli("--mode", "80", *args, module="claim_verifier.joint")
            self.assertEqual(p.returncode, 2)
            self.assertEqual(p.stdout, "")
