"""Run a local audit of a strict pairwise claim using CSV evidence."""

import csv
from collections import Counter
from fractions import Fraction

from . import _completion_rates, audit, compare, verdict
from .cli import AuditParser
from .inputs import check_register_file, read_rows

KEYS = ["algorithm", "request_id"]


def format_percent(rate: Fraction) -> str:
    """Round once to the nearest 0.01 percentage point, ties to even."""
    whole, hundredths = divmod(round(rate * 10_000), 100)
    return f"{whole}.{hundredths:02d}%"


def main():
    parser = AuditParser(description=__doc__)
    parser.add_argument("submitted", help="CSV with algorithm,request_id")
    parser.add_argument("completed", help="CSV with algorithm,request_id,elapsed_ms")
    parser.add_argument("--timeouts",
                        help="CSV of confirmed misses with algorithm,request_id,deadline_ms")
    parser.add_argument("--register",
                        help="trusted independent CSV with algorithm,request_id "
                             "to check membership in the submission roster")
    parser.add_argument("--run-id", help="expected run from the figure protocol, requiring a leading "
                                         "run_id column in every input CSV")
    parser.add_argument("--deadline", default="100", help="inclusive deadline in ms (default 100)")
    parser.add_argument("--left", default="A", help="first algorithm in the claim (default A)")
    parser.add_argument("--right", default="B", help="second algorithm in the claim (default B)")
    args = parser.parse_args()
    a, b = args.left, args.right

    try:
        if args.register is not None:
            check_register_file(args.submitted, args.register)
        roster = list(read_rows(args.submitted, KEYS, args.run_id))
        events = list(read_rows(args.completed, KEYS + ["elapsed_ms"], args.run_id))
        missed = (read_rows(args.timeouts, KEYS + ["deadline_ms"], args.run_id)
                  if args.timeouts is not None else ())
        register = (read_rows(args.register, KEYS, args.run_id)
                    if args.register is not None else None)
        bounds = audit(roster, events, missed, args.deadline, register=register)
        rank = compare(bounds, a, b)
        baseline = _completion_rates(events, args.deadline)
    except (OSError, ValueError, csv.Error) as error:
        parser.error(str(error))

    totals = Counter(name for name, _ in roster)
    if args.run_id is not None:
        print(f"Run ID: {args.run_id} (all supplied rows match)")
    if register is None:
        print("Roster: assumed complete (no register supplied)")
    else:
        print(f"Roster: all {len(roster)} IDs match the register (independence assumed)")
    print(f"On-time completion (elapsed time <= {args.deadline} ms)")
    for name in (a, b):
        observed = format_percent(baseline[name]) if name in baseline else "no completions"
        lo, hi = bounds[name]
        n = totals[name]
        print(f"{name} | completed only: {observed} | all submitted: "
              f"{lo * n}/{n} to {hi * n}/{n} ({format_percent(lo)} to {format_percent(hi)}) "
              f"| unresolved: {(hi - lo) * n}")
    print(f"Ranking: {rank}")
    print(f"Claim {a} > {b}: {verdict(bounds, a, b)}")


if __name__ == "__main__":
    main()
