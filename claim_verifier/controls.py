"""Replay eight synthetic matched pairs. These are diagnostic controls."""

import argparse
import json
import re
import sys
from fractions import Fraction
from itertools import product
from pathlib import Path

from .joint import check_caption

MANIFEST = Path(__file__).resolve().parents[1] / "examples" / "matched-controls.json"


def load_manifest(path=MANIFEST):
    return json.loads(Path(path).read_text(encoding="utf-8"))


def _rates(group, target):
    """All attainable counts, exact proportions and matches to the printed rate."""
    if len(group) != 3 or any(type(v) is not int for v in group):
        raise ValueError("Expected integer total, confirmed on time and unknown")
    n, s, u = group
    if not (0 <= s <= n - u and 0 <= u < n):
        raise ValueError("Invalid counts or empty observed sample")
    if round(Fraction(100 * s, n - u), 1) != target:
        raise ValueError("The observed rate does not reproduce the printed percentage")
    return [(k, Fraction(k, n), round(Fraction(100 * k, n), 1) == target)
            for k in range(s, s + u + 1)]


def _separate(left, right, printed_a, printed_b):
    """Could each clause hold separately, with no reversal of displayed order?"""
    return (printed_a >= printed_b and left[-1][1] > right[0][1]
            and any(matches for _, _, matches in left)
            and any(matches for _, _, matches in right))


def _reference(left, right):
    """Enumerate count pairs with Fraction arithmetic, without inverting a bin."""
    clauses = [set(), set(), set()]
    witnesses = set()
    for (a, x, ok_a), (b, y, ok_b) in product(left, right):
        for seen, flag in zip(clauses, (x > y, ok_a, ok_b)):
            seen.add(flag)
        if x > y and ok_a and ok_b:
            witnesses.add((a, b))
    if any(len(seen) != 2 for seen in clauses):
        raise ValueError("Each individual clause must hold in some but not all completions")
    # No joint claim can hold universally when its clauses are contingent.
    return ("some" if witnesses else "none"), witnesses


def _valid(result, witnesses):
    if any(result[key] != "some" for key in ("ranking", "rate_a", "rate_b")):
        return False
    witness = result["witness"]
    if result["joint"] == "none":
        return witness is None
    return (result["joint"] == "some" and isinstance(witness, list)
            and all(type(x) is int for x in witness) and tuple(witness) in witnesses)


def _score(counts, expected, possible):
    if expected == "none":
        counts["missed" if possible else "detected"] += 1
    elif not possible:
        counts["rejected"] += 1


def evaluate(manifest):
    """Count impossible captions detected/missed and possible captions rejected.

    Invalid output is counted separately from the yes/no decision. A malformed
    control or a disagreement with the manifest invalidates the benchmark.
    """
    pairs = manifest["pairs"]
    if len(pairs) != 8 or len({p["id"] for p in pairs}) != 8:
        raise ValueError("Expected eight distinct matched pairs")
    report = {"pairs": len(pairs), "impossible": 0, "possible": 0}
    for method in ("separate", "joint"):
        report[method] = dict(detected=0, missed=0, rejected=0, invalid=0)

    for pair in pairs:
        printed, cases = pair["printed"], pair["cases"]
        if not re.fullmatch(r"[0-9]+\.[0-9]", printed):
            raise ValueError("Expected a percentage with one decimal place")
        if sorted(c["expected"] for c in cases) != ["none", "some"]:
            raise ValueError("Expected one impossible and one possible caption per pair")
        target = Fraction(printed)
        for case in cases:
            a, b = case["a"], case["b"]
            left, right = _rates(a, target), _rates(b, target)
            expected, witnesses = _reference(left, right)
            if expected != case["expected"]:
                raise ValueError(f"Incorrect expected verdict in {pair['id']}")
            report["impossible" if expected == "none" else "possible"] += 1
            _score(report["separate"], expected, _separate(left, right, target, target))
            try:
                result = check_caption(a, b, printed, printed)
                _score(report["joint"], expected, result["joint"] != "none")
                if not _valid(result, witnesses):
                    report["joint"]["invalid"] += 1
            except (KeyError, TypeError, ValueError, ArithmeticError):
                report["joint"]["invalid"] += 1
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("manifest", nargs="?", type=Path, default=MANIFEST)
    args = parser.parse_args()
    try:
        report = evaluate(load_manifest(args.manifest))
    except (OSError, KeyError, TypeError, ValueError) as error:
        parser.error(str(error))
    print(json.dumps(report, indent=2))
    if (report["joint"] != dict(detected=8, missed=0, rejected=0, invalid=0)
            or report["separate"] != dict(detected=0, missed=8, rejected=0, invalid=0)):
        print("Matched control results differ from expectations", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
