"""Review 'A leads B' and two printed percentages directly from CSV evidence."""

import argparse
import csv
import hashlib
import io
import json
from fractions import Fraction
from pathlib import Path

from . import _milliseconds, audit_counts
from .inputs import check_register_file, parse_rows
from .joint import _matching_counts, check_caption

KEYS = ["algorithm", "request_id"]
VERSION = "rcv-caption-2"


def _read(files, role, path, run_id, field=None):
    # Parse the very bytes we hash. Paths are relative to the replay directory.
    raw = Path(path).read_bytes()
    files[role] = {"path": Path(path).as_posix(), "sha256": hashlib.sha256(raw).hexdigest()}
    header = KEYS + ([field] if field else [])
    stream = io.StringIO(raw.decode("utf-8-sig"), newline="")
    return list(parse_rows(stream, path, header, run_id))


def _describe(name, group, printed, guaranteed):
    n, hits, unknown = group
    if guaranteed:
        return f"{name}'s rate rounds to {printed}%."
    if unknown:
        return f"{name} has {hits} confirmed on-time jobs out of {n}, with {unknown} unresolved."
    digits = len(printed.partition(".")[2])
    scale = 10 ** digits
    whole, decimals = divmod(round(Fraction(100 * hits * scale, n)), scale)
    rate = f"{whole}.{decimals:0{digits}d}" if digits else str(whole)
    return f"{name} met the deadline for {hits} of {n} jobs ({rate}%)."


def _ranking(a, b):
    na, sa, ua = a
    nb, sb, ub = b
    low = sa * nb - (sb + ub) * na
    high = (sa + ua) * nb - sb * na
    if low > 0:
        return "A had a higher on-time rate than B."
    if high < 0:
        return "B had a higher on-time rate than A."
    if low == high == 0:
        return "The two on-time rates were equal."
    if low == 0:
        return "A led or tied B."
    if high == 0:
        return "B led or tied A."
    return "The records do not establish a winner."


def _decision(a, b, match_a, match_b, result):
    if result["joint"] == "all":
        return "Every admissible completion supports the full caption."
    if result["joint"] == "some":
        return "The witness is one possible completion. Other completions refute the caption."
    if match_a is None or match_b is None:
        failed = " and ".join(k for k, m in (("A", match_a), ("B", match_b)) if m is None)
        return f"No attainable count matches the printed rate for {failed}."
    return (f"Even the largest compatible A rate ({match_a[1]}/{a[0]}) cannot exceed "
            f"the smallest compatible B rate ({match_b[0]}/{b[0]}).")


def review_csv(submitted, completed, *, register, rates, deadline, run_id=None,
               timeouts=None, outcome_model="free"):
    """Return a JSON-ready audit of one fixed caption template for groups A and B.

    The caller supplies a separately sourced register and confirms a common clock,
    the observation window and the free-outcome model. Times are milliseconds.
    The action applies to the original caption. A possible caption requires
    further evidence before it can be retained. Use revised_caption meanwhile.
    """
    if not isinstance(rates, (tuple, list)) or len(rates) != 2:
        raise ValueError("Expected two printed percentage strings, A then B")
    pa, pb = rates
    check_register_file(submitted, register)
    files = {}
    roster = _read(files, "submitted", submitted, run_id)
    events = _read(files, "completed", completed, run_id, "elapsed_ms")
    reference = _read(files, "register", register, run_id)
    misses = (_read(files, "timeouts", timeouts, run_id, "deadline_ms")
              if timeouts is not None else [])
    counts = audit_counts(roster, events, misses, deadline, register=reference)
    if set(counts) != {"A", "B"}:
        raise ValueError("The caption template requires exactly two algorithms named A and B")
    a, b = counts["A"], counts["B"]
    result = check_caption(a, b, pa, pb, outcome_model=outcome_model)
    original = (f"A had a higher on-time rate than B. "
                f"A's rate rounds to {pa}%. B's rate rounds to {pb}%.")
    revised = " ".join((_ranking(a, b),
                        _describe("A", a, pa, result["rate_a"] == "all"),
                        _describe("B", b, pb, result["rate_b"] == "all")))

    limit = _milliseconds(deadline)
    known = {(g, i) for g, i, _ in events + misses}
    groups = {}
    for name, printed in (("A", pa), ("B", pb)):
        group = counts[name]
        n, s, u = group
        match = _matching_counts(group, printed)
        groups[name] = {
            "total": n, "confirmed_on_time": s, "unknown": u,
            "printed_percent": printed,
            "matching_success_counts_inclusive": list(match) if match else None,
            "late_ids": sorted(i for g, i, t in events if g == name and _milliseconds(t) > limit),
            "timeout_ids": sorted(i for g, i, _ in misses if g == name),
            "unresolved_ids": sorted(i for g, i in roster if g == name and (g, i) not in known),
        }

    argv = ["python", "-m", "claim_verifier.caption", Path(submitted).as_posix(), Path(completed).as_posix(),
            "--register", Path(register).as_posix(), "--deadline", str(deadline), "--rates", pa, pb]
    if run_id is not None:
        argv += ["--run-id", run_id]
    if timeouts is not None:
        argv += ["--timeouts", Path(timeouts).as_posix()]
    return {
        "schema": VERSION, "run_id": run_id, "deadline_ms": str(deadline),
        "rule": "All registered jobs. Elapsed time <= deadline. Compare exact rates. "
                "Round once to the printed precision, ties to even.",
        "assumptions": [
            "The register is independent, complete and authoritative.",
            "Both groups use a common clock origin and observation window.",
            "Unresolved outcomes may vary independently.",
            ("The supplied run label matches every row. Labels alone cannot prove origin."
             if run_id is not None else "Untagged data. Run identity was not checked."),
        ],
        "original_caption": original, "revised_caption": revised,
        "verdict": result,
        "action": {"none": "revise", "some": "recover", "all": "retain"}[result["joint"]],
        "reason": _decision(a, b, groups["A"]["matching_success_counts_inclusive"],
                            groups["B"]["matching_success_counts_inclusive"], result),
        "groups": groups, "sources": files, "replay_argv": argv,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__, allow_abbrev=False)
    parser.add_argument("submitted", help="Roster CSV with algorithm,request_id")
    parser.add_argument("completed", help="Completion CSV with an additional elapsed_ms column")
    parser.add_argument("--register", required=True, help="Independent register CSV in roster format")
    parser.add_argument("--deadline", required=True, help="Inclusive deadline in milliseconds")
    parser.add_argument("--rates", required=True, nargs=2, metavar=("A", "B"),
                        help="Printed percentages without %% signs. Keep trailing zeros.")
    parser.add_argument("--run-id", help="Enforce this leading run_id in every CSV row")
    parser.add_argument("--timeouts", help="CSV of confirmed misses with deadline_ms")
    parser.add_argument("--outcome-model", action="append", metavar="MODEL",
                        help="Protocol assumption (default free). Linked or unknown models withhold the review.")
    args = parser.parse_args()
    if args.outcome_model and len(args.outcome_model) != 1:
        parser.error("Supply exactly one outcome model")
    args.outcome_model = args.outcome_model[0] if args.outcome_model else "free"
    try:
        report = review_csv(**vars(args))
    except (OSError, ValueError, csv.Error) as exc:
        parser.error(str(exc))
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
