"""Run a local audit of a strict pairwise claim using CSV evidence."""

import argparse
import csv
from collections import Counter

from . import audit, compare, on_time, verdict

KEYS = ["algorithm", "request_id"]


def read_rows(path, header):
    with open(path, encoding="utf-8-sig", newline="") as stream:
        reader = csv.reader(stream, strict=True)
        if next(reader, None) != header:
            raise ValueError(f"{path}: expected CSV header {','.join(header)}")
        for row in reader:
            if len(row) != len(header):
                raise ValueError(f"{path}:{reader.line_num}: expected {len(header)} columns")
            yield tuple(row)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("submitted", help="CSV with algorithm,request_id")
    parser.add_argument("completed", help="CSV with algorithm,request_id,elapsed_ms")
    parser.add_argument("--timeouts",
                        help="CSV of confirmed misses with algorithm,request_id,deadline_ms")
    parser.add_argument("--register",
                        help="trusted independent CSV with algorithm,request_id "
                             "to check membership in the submission roster")
    parser.add_argument("--deadline", default="100", help="inclusive deadline in ms (default 100)")
    parser.add_argument("--left", default="A", help="first algorithm in the claim (default A)")
    parser.add_argument("--right", default="B", help="second algorithm in the claim (default B)")
    args = parser.parse_args()
    a, b = args.left, args.right

    try:
        roster = list(read_rows(args.submitted, KEYS))
        events = list(read_rows(args.completed, KEYS + ["elapsed_ms"]))
        missed = (read_rows(args.timeouts, KEYS + ["deadline_ms"])
                  if args.timeouts is not None else ())
        register = read_rows(args.register, KEYS) if args.register is not None else None
        bounds = audit(roster, events, missed, args.deadline, register=register)
        rank = compare(bounds, a, b)
        baseline = on_time(events, args.deadline)
    except (OSError, ValueError, csv.Error) as error:
        parser.error(str(error))

    totals = Counter(name for name, _ in roster)
    if register is None:
        print("Roster: assumed complete (no register supplied)")
    else:
        print(f"Roster: all {len(roster)} IDs match the register (independence assumed)")
    print(f"On-time completion (elapsed time <= {args.deadline} ms)")
    for name in (a, b):
        observed = f"{baseline[name]:.2f}%" if name in baseline else "no completions"
        lo, hi = bounds[name]
        n = totals[name]
        print(f"{name} | completed only: {observed} | all submitted: "
              f"{lo * n}/{n} to {hi * n}/{n} ({float(lo):.2%} to {float(hi):.2%}) "
              f"| unresolved: {(hi - lo) * n}")
    print(f"Ranking: {rank}")
    print(f"Claim {a} > {b}: {verdict(bounds, a, b)}")


if __name__ == "__main__":
    main()
