"""No audit may silently select one of two settings for the same option."""

from contextlib import redirect_stderr, redirect_stdout
from io import StringIO
import json
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

from claim_verifier import __main__ as audit, caption, controls, joint, sumo
from claim_verifier.cli import AuditParser

FOLDER = Path(__file__).resolve().parents[1] / "examples" / "caption"
ROSTER, LOG, REGISTER, TIMEOUTS = [
    str(FOLDER / name) for name in ("submitted.csv", "completed.csv", "register.csv", "timeouts.csv")
]
CSV = [ROSTER, LOG, "--register", REGISTER, "--deadline", "100",
       "--run-id", "edge-01", "--timeouts", TIMEOUTS]
REVIEW = CSV + ["--rates", "100.0", "90.0", "--outcome-model", "free"]


def invoke(module, args):
    out, err = StringIO(), StringIO()
    with patch.object(sys, "argv", [module.__name__, *args]), redirect_stdout(out), redirect_stderr(err):
        try:
            status = module.main()
        except SystemExit as exc:
            status = exc.code
    return status or 0, out.getvalue(), err.getvalue()


class TestRepeatedOptions(unittest.TestCase):
    def assert_refused(self, module, args, option):
        status, out, err = invoke(module, args)
        self.assertEqual(status, 2, err)
        self.assertEqual(out, "")
        # The usage block lists every option. Check the diagnostic itself.
        self.assertIn(option, err.strip().splitlines()[-1])
        return err

    def check_repeats(self, module, args, alternatives):
        # Each option already occurs once in a working command.
        self.assertEqual(invoke(module, args)[0], 0)
        for flag, other in alternatives.items():
            i = args.index(flag)
            same = args[i + 1:i + 1 + len(other)]
            for extra in ([flag, *same], [flag, *other]):
                forms = [extra]
                if len(extra) == 2:
                    forms.append(["=".join(extra)])
                for form in forms:
                    for command in (form + args, args + form):
                        with self.subTest(module=module.__name__, command=command):
                            error = self.assert_refused(module, command, flag)
                            self.assertIn("Repeated option", error)

    def test_csv_options_on_both_commands(self):
        common = {"--deadline": ["105"], "--register": [ROSTER],
                  "--run-id": ["edge-02"], "--timeouts": [LOG]}
        self.check_repeats(audit, CSV + ["--left", "A", "--right", "B"],
                           {**common, "--left": ["B"], "--right": ["A"]})
        self.check_repeats(caption, REVIEW, {**common, "--rates": ["80.0", "90.0"],
                                             "--outcome-model": ["linked"]})

    def test_joint_options(self):
        self.check_repeats(joint, ["--mode", "advanced", "--unknown", "3"],
                           {"--mode": ["80"], "--unknown": ["4"]})
        self.check_repeats(joint, ["--n", "1999", "--digits", "1"],
                           {"--n": ["2000"], "--digits": ["0"]})

    def test_sumo_cutoff(self):
        self.check_repeats(sumo, ["--cutoff", "180"], {"--cutoff": ["10"]})

    def test_controls_switch(self):
        self.assert_refused(controls, ["--advanced", "--advanced"], "--advanced")

    def test_abbreviations_cannot_override_full_names(self):
        for module, args, short in [(audit, CSV, "--dead=105"),
                                    (caption, REVIEW, "--reg=" + ROSTER),
                                    (joint, ["--mode", "advanced", "--unknown", "3"], "--unk=4"),
                                    (sumo, ["--cutoff", "180"], "--cut=10"),
                                    (controls, ["--advanced"], "--adv")]:
            with self.subTest(module=module.__name__):
                self.assert_refused(module, args + [short], short.split("=")[0])

    def test_each_single_setting_still_replays(self):
        for unknown, matches in [(3, 0), (4, 7)]:
            status, out, err = invoke(joint, ["--mode=advanced", f"--unknown={unknown}"])
            self.assertEqual((status, err), (0, ""))
            self.assertEqual(json.loads(out)["compatible_assignments"], matches)

    def test_values_and_filenames_can_look_like_options(self):
        parser = AuditParser(description="Check literal file names.")
        parser.add_argument("--register")
        parser.add_argument("paths", nargs=2)
        args = parser.parse_args(["--register=--register", "--", "--register", "--register"])
        self.assertEqual(args.register, "--register")
        self.assertEqual(args.paths, ["--register", "--register"])

    def test_rejection_precedes_file_access(self):
        with patch.object(caption, "check_register_file", side_effect=AssertionError("read inputs")):
            self.assert_refused(caption, REVIEW + ["--register=" + REGISTER], "--register")
