"""Verify strict on-time rate comparisons against a roster of submitted jobs."""

from collections import Counter
from decimal import Decimal, InvalidOperation
from fractions import Fraction
from typing import Iterable, Union

Job = tuple[str, Union[str, int]]
Milliseconds = Union[int, float, Decimal, str]
Completion = tuple[str, Union[str, int], Milliseconds]
Bounds = dict[str, tuple[Fraction, Fraction]]

__all__ = ["on_time", "audit", "compare", "verdict"]


def _milliseconds(value: Milliseconds) -> Decimal:
    try:
        number = Decimal(str(value))
    except InvalidOperation:
        raise ValueError(f"Invalid time in milliseconds: {value!r}") from None
    if not number.is_finite() or number < 0:
        raise ValueError(f"Expected a finite, nonnegative time: {value!r}")
    return number


def _job(algorithm: str, request_id: Union[str, int]) -> Job:
    if (not isinstance(algorithm, str) or not algorithm or algorithm != algorithm.strip()
            or algorithm in {"TIE", "UNDETERMINED"}):
        raise ValueError(f"Invalid or reserved algorithm name: {algorithm!r}")
    if isinstance(request_id, str):
        if not request_id or request_id != request_id.strip():
            raise ValueError(f"Empty or untrimmed request ID: {request_id!r}")
    elif type(request_id) is not int:
        raise ValueError(f"Invalid request ID: {request_id!r}")
    return algorithm, request_id


def on_time(events: Iterable[Completion], deadline: Milliseconds = 100) -> dict[str, float]:
    """Baseline percentage among completed jobs only. Assumes a clean log."""
    limit = _milliseconds(deadline)
    totals, timely = Counter(), Counter()
    for name, _, delay in events:
        totals[name] += 1
        timely[name] += _milliseconds(delay) <= limit
    return {name: 100 * timely[name] / n for name, n in totals.items()}


def audit(roster: Iterable[Job], events: Iterable[Completion],
          missed: Iterable[Job] = (), deadline: Milliseconds = 100) -> Bounds:
    """Return exact lower and upper on-time proportions for each algorithm.

    Each (algorithm, request_id) must occur once in the roster. 'missed'
    contains only independently confirmed deadline misses without a completion
    record. An ID with no evidence is unresolved, never an inferred timeout.
    """
    limit = _milliseconds(deadline)
    remaining = set()
    totals, successes = Counter(), Counter()
    for name, request_id in roster:
        key = _job(name, request_id)
        if key in remaining:
            raise ValueError(f"Duplicate submission: {key!r}")
        remaining.add(key)
        totals[name] += 1
    if not remaining:
        raise ValueError("An independent, nonempty submission roster is required")

    def consume(key: Job) -> None:
        if key not in remaining:
            raise ValueError(f"Duplicate, conflicting or unregistered outcome: {key!r}")
        remaining.remove(key)

    for name, request_id, delay in events:
        consume(_job(name, request_id))
        successes[name] += _milliseconds(delay) <= limit
    for name, request_id in missed:
        consume(_job(name, request_id))

    unknown = Counter(name for name, _ in remaining)
    return {
        name: (Fraction(successes[name], n), Fraction(successes[name] + unknown[name], n))
        for name, n in totals.items()
    }


def _pair(bounds: Bounds, a: str, b: str):
    if a == b or a not in bounds or b not in bounds:
        raise ValueError("Choose two distinct algorithms present in the submission roster")
    return bounds[a], bounds[b]


def compare(bounds: Bounds, a: str = "A", b: str = "B") -> str:
    """Return the guaranteed leader, TIE for known equality, else UNDETERMINED."""
    (lo_a, hi_a), (lo_b, hi_b) = _pair(bounds, a, b)
    if lo_a > hi_b:
        return a
    if lo_b > hi_a:
        return b
    if lo_a == hi_a == lo_b == hi_b:
        return "TIE"
    return "UNDETERMINED"


def verdict(bounds: Bounds, a: str = "A", b: str = "B") -> str:
    """Check the strict claim a > b. Even a possible tie can prevent support."""
    (lo_a, hi_a), (lo_b, hi_b) = _pair(bounds, a, b)
    if lo_a > hi_b:
        return "SUPPORTED"
    if hi_a <= lo_b:
        return "CONTRADICTED"
    return "INSUFFICIENT_EVIDENCE"
