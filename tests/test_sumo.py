"""Regression cases for the selective-logging example. No simulator or network needed."""

from collections import Counter
from fractions import Fraction as F
from itertools import product
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

from claim_verifier import compare, verdict
from claim_verifier.sumo import completion_counts, evaluate, load_example


class SumoAuditTests(unittest.TestCase):
    def setUp(self):
        self.schedule, self.arrivals = load_example()

    def test_logged_only_and_full_population(self):
        a, b, bounds = evaluate(self.schedule, self.arrivals)
        self.assertEqual((a, b), ("??11?", "0?0??"))
        self.assertEqual(bounds, {"A": (F(2, 5), F(1)), "B": (F(0), F(3, 5))})
        self.assertEqual(compare(bounds), "UNDETERMINED")
        self.assertEqual(verdict(bounds), "INSUFFICIENT_EVIDENCE")
        self.assertEqual(completion_counts(a, b), {"A": 57, "B": 1, "TIE": 6})

    def test_schedule_order_is_independent_of_file_order(self):
        reverse = dict(reversed(list(self.schedule.items())))
        self.assertEqual(evaluate(reverse, self.arrivals), evaluate(self.schedule, self.arrivals))

    def test_cutoff_10_rules_out_b_win(self):
        a, b, bounds = evaluate(self.schedule, self.arrivals, cutoff=10)
        self.assertEqual((a, b), ("??00?", "00000"))
        self.assertEqual(bounds, {"A": (0, F(3, 5)), "B": (0, 0)})
        self.assertEqual(completion_counts(a, b), {"A": 7, "TIE": 1})
        self.assertEqual(compare(bounds), "UNDETERMINED")
        self.assertEqual(verdict(bounds), "INSUFFICIENT_EVIDENCE")

    def test_departure_at_cutoff_remains_eligible(self):
        # Never infer a positive minimum journey time from the schedule alone.
        self.assertEqual(evaluate(self.schedule, {}, cutoff=0)[:2], ("?0000", "00000"))
        self.assertEqual(evaluate(self.schedule, {}, cutoff=10)[:2], ("?????", "?0000"))
        self.assertEqual(evaluate(self.schedule, self.arrivals, cutoff=11)[1], "00000")
        self.assertEqual(evaluate(self.schedule, self.arrivals, cutoff=12)[1], "0?000")
        observed = {**self.arrivals, "0.6": 12}
        self.assertEqual(evaluate(self.schedule, observed, cutoff=12)[1], "01000")

    def test_cutoff_sweep_matches_schedule_feasible_assignments(self):
        # Independently enumerate all 64 assignments, discarding any that
        # require an arrival before departure. Do not use the state strings.
        missing = [0, 1, 4, 6, 8, 9]
        for cutoff in range(197):
            with self.subTest(cutoff=cutoff):
                scores = []
                for bits in product((0, 1), repeat=len(missing)):
                    if any(hit and 2 * i > cutoff for i, hit in zip(missing, bits)):
                        continue
                    first = (175 <= cutoff) + (179 <= cutoff) + sum(bits[:3])
                    last = (187 <= cutoff) + (195 <= cutoff) + sum(bits[3:])
                    scores.append((first, last))
                wins = Counter("A" if x > y else "B" if x < y else "TIE" for x, y in scores)
                a, b, bounds = evaluate(self.schedule, self.arrivals, cutoff)
                self.assertEqual(completion_counts(a, b), wins)
                for group, values in zip("AB", zip(*scores)):
                    self.assertEqual(bounds[group], (F(min(values), 5), F(max(values), 5)))

    def test_cli_distinguishes_schedule_exclusions_and_observed_misses(self):
        result = subprocess.run([sys.executable, "-m", "claim_verifier.sumo", "--cutoff", "10"],
                                cwd=Path(__file__).resolve().parents[1],
                                capture_output=True, text=True, check=True)
        self.assertIn("B: 00000  recorded 0/2, all scheduled 0% to 0%", result.stdout)
        self.assertIn("Unrecorded misses scheduled after cutoff: 0.6, 0.8, 0.9", result.stdout)
        self.assertIn("8 possible assignments: A wins 7, B wins 0, ties 1", result.stdout)

    def test_absolute_cutoff_includes_exact_arrival_time(self):
        for cutoff, states in [(174, "??00?0?0??"), (175, "??10?0?0??"),
                               (179, "??11?0?0??"), (187, "??11?1?0??"),
                               (195, "??11?1?1??")]:
            with self.subTest(cutoff=cutoff):
                a, b, bounds = evaluate(self.schedule, self.arrivals, cutoff)
                self.assertEqual(a + b, states)
                for group, s in zip("AB", (a, b)):
                    self.assertEqual(bounds[group], (F(s.count("1"), 5), F(5-s.count("0"), 5)))

    def test_both_possible_rankings_preserve_observed_trips(self):
        # Hypothetical binary completions, not additional SUMO observations.
        for winner in "AB":
            completed = self.arrivals.copy()
            for i in range(10):
                group = "A" if i < 5 else "B"
                completed.setdefault(f"0.{i}", 180 if group == winner else 181)
            a, b, bounds = evaluate(self.schedule, completed)
            self.assertEqual(compare(bounds), winner)
            self.assertEqual(completion_counts(a, b), {winner: 1})
            expected = "SUPPORTED" if winner == "A" else "CONTRADICTED"
            self.assertEqual(verdict(bounds), expected)

    def test_no_log_is_not_a_failure_record(self):
        a, b, ranges = evaluate(self.schedule, {})
        self.assertEqual((a, b), ("?????", "?????"))
        self.assertEqual(ranges, {"A": (0, 1), "B": (0, 1)})

    def test_reject_invalid_data(self):
        for cutoff in (-1, True, 0.5):
            with self.assertRaises(ValueError):
                evaluate(self.schedule, self.arrivals, cutoff)
        for arrivals in ({"1.2": 175}, {"0.3": -1}, {"0.9": 15}):
            with self.assertRaises(ValueError):
                evaluate(self.schedule, arrivals)
        self.schedule.pop("0.8")
        with self.assertRaises(ValueError):
            evaluate(self.schedule, self.arrivals)
        self.assertEqual(len(load_example()[0]), 10)

    def test_cli(self):
        result = subprocess.run([sys.executable, "-m", "claim_verifier.sumo"],
                                cwd=Path(__file__).resolve().parents[1],
                                capture_output=True, text=True, check=True)
        self.assertIn("64 possible assignments", result.stdout)
        self.assertIn("Claim A > B: INSUFFICIENT_EVIDENCE", result.stdout)
        invalid = subprocess.run([sys.executable, "-m", "claim_verifier.sumo", "--cutoff", "1_80"],
                                 cwd=Path(__file__).resolve().parents[1], capture_output=True, text=True)
        self.assertEqual(invalid.returncode, 2)
        self.assertEqual(invalid.stdout, "")


class SumoXmlTests(unittest.TestCase):
    """Minimal inputs constructed for testing the fields used by this audit."""

    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.directory = Path(temp.name)
        self.routes = self.directory / "input_routes.rou.xml"
        self.trips = self.directory / "tripinfos.sumo"
        self.route_xml = (
            '<routes><vType id="t1"><param key="device.tripinfo.probability" value="0.5"/>'
            '</vType><flow type="t1" id="0" begin="0" number="10" period="2"/></routes>'
        )
        self.trip_xml = "<tripinfos>" + "".join(
            f'<tripinfo id="0.{i}" vType="t1" arrival="{t}.00"/>'
            for i, t in [(7, 195), (5, 187), (3, 179), (2, 175)]
        ) + "</tripinfos>"
        self.routes.write_text(self.route_xml, encoding="utf-8")
        self.trips.write_text(self.trip_xml, encoding="utf-8")

    def test_xml_and_offline_inputs_agree(self):
        self.assertEqual(load_example(self.directory), load_example())

    def test_reject_wrong_schedule_or_sampling(self):
        for key, value in [('number="10"', 'number="9"'), ('period="2"', 'period="3"'),
                           ('value="0.5"', 'value="1"'), ('id="0"', 'id="1"')]:
            with self.subTest(key=key):
                self.routes.write_text(self.route_xml.replace(key, value), encoding="utf-8")
                with self.assertRaises(ValueError):
                    load_example(self.directory)

    def test_reject_duplicate_foreign_or_changed_records(self):
        for old, new in [('0.7', '0.2'), ('0.7', '1.7'), ('195.00', '194.99'),
                         ('195.00', '1__95.00'), ('195.00', 'NaN'), ('arrival="195.00"', ''), ('t1', 't2')]:
            with self.subTest(new=new):
                self.trips.write_text(self.trip_xml.replace(old, new), encoding="utf-8")
                with self.assertRaises(ValueError):
                    load_example(self.directory)


if __name__ == "__main__":
    unittest.main()
