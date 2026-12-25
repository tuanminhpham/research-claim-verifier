"""Check a strict lead and two printed percentages against the same outcomes."""

import argparse
import json
import re
from fractions import Fraction
from itertools import product
from typing import Optional

Group = tuple[int, int, int]  # total, confirmed successes, unresolved outcomes
Interval = tuple[int, int]  # inclusive success counts


def _validate(group: Group) -> None:
    if (not isinstance(group, (tuple, list)) or len(group) != 3
            or any(type(x) is not int for x in group)):
        raise ValueError("Expected three integers (total, successes, unknown)")
    n, hits, unknown = group
    if n <= 0 or hits < 0 or unknown < 0 or hits + unknown > n:
        raise ValueError("Expected total > 0 and nonnegative successes + unknown <= total")


def _matching_counts(group: Group, printed: str) -> Optional[Interval]:
    """Invert one rounding bin, then intersect with attainable success counts."""
    if not isinstance(printed, str) or not re.fullmatch(r"[0-9]+(?:\.[0-9]+)?", printed):
        raise ValueError("Pass the printed percent as a decimal string, e.g. '80.0'")
    whole, _, decimals = printed.partition(".")
    scale = 10 ** len(decimals)
    target = int(whole + decimals)
    if target > 100 * scale:
        raise ValueError("Printed percentage must be between 0 and 100")

    # A count k prints as target if 200 * scale * k lies between
    # (2 * target - 1) * n and (2 * target + 1) * n. At an exact tie
    # both endpoints belong to an even target and neither to an odd one.
    n, hits, unknown = group
    divisor = 200 * scale
    odd = target % 2
    lower = (2 * target - 1) * n + odd
    upper = (2 * target + 1) * n - odd
    first = max(hits, (lower + divisor - 1) // divisor)
    last = min(hits + unknown, upper // divisor)
    return (first, last) if first <= last else None


def _coverage(group: Group, matching: Optional[Interval]) -> str:
    if matching is None:
        return "none"
    _, hits, unknown = group
    return "all" if matching == (hits, hits + unknown) else "some"


def check_caption(a: Group, b: Group, a_printed: str, b_printed: str) -> dict:
    """Check A > B on exact rates and both percentages rounded ties-to-even.

    Supply (total, confirmed successes, unknown) for each group. The unknown
    outcomes must be free to vary independently. Use strings without a percent
    sign to preserve the precision, e.g. "80" and "80.0" are different claims.

    Each label describes how many assignments satisfy the indicated claim:
    "all", "some" (at least one but not all), or "none". A joint witness is
    one pair of success counts [A, B] satisfying all three clauses together.
    """
    _validate(a)
    _validate(b)
    na, sa, ua = a
    nb, sb, ub = b
    if sa * nb > (sb + ub) * na:
        ranking = "all"
    elif (sa + ua) * nb <= sb * na:
        ranking = "none"
    else:
        ranking = "some"

    matched_a = _matching_counts(a, a_printed)
    matched_b = _matching_counts(b, b_printed)
    rate_a = _coverage(a, matched_a)
    rate_b = _coverage(b, matched_b)

    # The most favorable compatible pair maximizes A's lead. If it fails,
    # no other pair can work. This also handles unequal group sizes.
    witness = None
    joint = "none"
    if matched_a and matched_b and matched_a[1] * nb > matched_b[0] * na:
        witness = [matched_a[1], matched_b[0]]
        joint = "all" if ranking == rate_a == rate_b == "all" else "some"

    return {"ranking": ranking, "rate_a": rate_a, "rate_b": rate_b,
            "joint": joint, "witness": witness}


def main():
    parser = argparse.ArgumentParser(
        description="Check the two synthetic examples in Demo 6 by exact counts and enumeration.",
        allow_abbrev=False,
    )
    parser.add_argument("--mode", choices=("100", "80"), default="100",
                        help="printed percentage to examine (default 100)")
    parser.add_argument("--n", type=int, help="jobs per group (default 1999, or 1000 in mode 80)")
    parser.add_argument("--digits", type=int, default=1, help="decimal places (default 1)")
    args = parser.parse_args()
    n, digits = args.n, args.digits
    if args.mode == "80":
        n = 1000 if n is None else n
        if n not in (1000, 3000) or digits != 1:
            parser.error("The 80.0% example requires 1000 or 3000 jobs and one decimal place")
        unit = n // 1000
        group = (n, 799 * unit, unit)
    else:
        n = 1999 if n is None else n
        if n < 2 or not 0 <= digits <= 12:
            parser.error("Expected --n >= 2 and --digits between 0 and 12")
        group = (n, n - 2, 2)
    printed = args.mode + ("." + "0" * digits if digits else "")
    result = check_caption(group, group, printed, printed)

    # Different assignments may produce the same pair of success counts.
    _, known, unknown = group
    compatible = 0
    pairs = set()
    for bits in product((0, 1), repeat=2 * unknown):
        x = known + sum(bits[:unknown])
        y = known + sum(bits[unknown:])
        if x > y and all(round(Fraction(100 * k, n), digits) == int(args.mode)
                         for k in (x, y)):
            pairs.add((x, y))
            compatible += 1
    print(json.dumps({"n": n, "printed": printed, **result,
                      "compatible_count_pairs": len(pairs),
                      "compatible_assignments": compatible,
                      "total_assignments": 2 ** (2 * unknown)}, indent=2))


if __name__ == "__main__":
    main()
