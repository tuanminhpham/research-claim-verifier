"""Replay eight matched pairs or compare them with a separate 80.0% pair."""

import argparse
import json
import re
import sys
from fractions import Fraction
from itertools import product
from math import comb
from pathlib import Path

from .joint import check_caption

MANIFEST = Path(__file__).resolve().parents[1] / "examples" / "matched-controls.json"
ADVANCED = MANIFEST.with_name("advanced-80.json")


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


def _whole_bin(n, target):
    """All counts that print as target before using any observed outcomes."""
    return [k for k in range(n + 1) if round(Fraction(100 * k, n), 1) == target]


def _compare(report, case, target, left, right, separate, witnesses):
    """Score two shortcuts and explain the extra pair by enumeration."""
    expected = "some" if witnesses else "none"
    a, b = case["a"], case["b"]
    na, sa, ua = a
    nb, sb, ub = b
    matching_a = [k for k, _, ok in left if ok]
    matching_b = [k for k, _, ok in right if ok]
    # Each group has a matching count because _reference checked both clauses.
    x, y = max(matching_a), min(matching_b)
    unique = len(matching_a) == len(matching_b) == 1
    unique_only = separate and (not unique or x * nb > y * na)
    _score(report["unique_only"], expected, unique_only)

    i, j = max(_whole_bin(na, target)), min(_whole_bin(nb, target))
    _score(report["n_only"], expected, i * nb > j * na)
    if (i, j) in witnesses:
        report["n_only"]["valid_witnesses"] += 1

    if "cases" in report:
        # Each pair of counts may correspond to multiple assignments of jobs.
        compatible = sum(comb(ua, ka - sa) * comb(ub, kb - sb) for ka, kb in witnesses)
        report["cases"].append({
            "a": a, "b": b, "matching_a": matching_a, "matching_b": matching_b,
            "n_only_pair": [i, j], "best_pair": [x, y],
            "joint": expected, "witness": [x, y] if (x, y) in witnesses else None,
            "compatible_count_pairs": len(witnesses),
            "compatible_assignments": compatible, "total_assignments": 2 ** (ua + ub),
        })


def evaluate(manifest, *, pair_count=8, compare=False):
    """Count impossible captions detected/missed and possible captions rejected.

    Invalid output is counted separately from the yes/no decision. A malformed
    control or a disagreement with the manifest invalidates the benchmark.
    With compare=True, also score two baseline rules on small teaching cases.
    A single pair gets a detailed report of the independently enumerated counts.
    """
    pairs = manifest["pairs"]
    if len(pairs) != pair_count or len({p["id"] for p in pairs}) != pair_count:
        raise ValueError(f"Expected {pair_count} distinct matched pair(s)")
    report = {"pairs": len(pairs), "impossible": 0, "possible": 0}
    for method in ("separate", "joint"):
        report[method] = dict(detected=0, missed=0, rejected=0, invalid=0)

    if compare:
        report["unique_only"] = dict(detected=0, missed=0, rejected=0)
        report["n_only"] = dict(detected=0, missed=0, rejected=0, valid_witnesses=0)
        report["joint"]["valid_witnesses"] = 0
        if pair_count == 1:
            report["cases"] = []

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
            separate = _separate(left, right, target, target)
            _score(report["separate"], expected, separate)
            if compare:
                _compare(report, case, target, left, right, separate, witnesses)
            try:
                result = check_caption(a, b, printed, printed)
                _score(report["joint"], expected, result["joint"] != "none")
                if not _valid(result, witnesses):
                    report["joint"]["invalid"] += 1
                elif compare and witnesses and result["joint"] == "some":
                    report["joint"]["valid_witnesses"] += 1
            except (KeyError, TypeError, ValueError, ArithmeticError):
                report["joint"]["invalid"] += 1
    return report


def compare_controls():
    """Score four checks separately on the original controls and the extra pair."""
    return {
        "original": evaluate(load_manifest(), compare=True),
        "advanced": evaluate(load_manifest(ADVANCED), pair_count=1, compare=True),
    }


def _passed(report):
    n = report["pairs"]
    joint = dict(detected=n, missed=0, rejected=0, invalid=0)
    if "n_only" in report:
        joint["valid_witnesses"] = n
    return (report["joint"] == joint
            and report["separate"] == dict(detected=0, missed=n, rejected=0, invalid=0))


def main():
    parser = argparse.ArgumentParser(description=__doc__, allow_abbrev=False)
    parser.add_argument("manifest", nargs="?", type=Path)
    parser.add_argument("--advanced", action="store_true",
                        help="compare four checks on the original eight pairs and one new pair")
    args = parser.parse_args()
    if args.advanced and args.manifest:
        parser.error("--advanced uses the two built-in manifests")
    try:
        if args.advanced:
            report = compare_controls()
            passed = all(_passed(group) for group in report.values())
        else:
            report = evaluate(load_manifest(args.manifest or MANIFEST))
            passed = _passed(report)
    except (OSError, KeyError, TypeError, ValueError) as error:
        parser.error(str(error))
    print(json.dumps(report, indent=2))
    if not passed:
        print("Matched control results differ from expectations", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
