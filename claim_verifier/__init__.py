"""Verify strict on-time rate comparisons against a roster of submitted jobs."""

import re
from collections import Counter
from decimal import Decimal, InvalidOperation
from fractions import Fraction
from typing import Iterable, Optional, Union

Job = tuple[str, Union[str, int]]
Milliseconds = Union[int, float, Decimal, str]
Completion = tuple[str, Union[str, int], Milliseconds]
DeadlineMiss = tuple[str, Union[str, int], Milliseconds]
Bounds = dict[str, tuple[Fraction, Fraction]]

__all__ = ["on_time", "audit_counts", "audit", "compare", "verdict"]

# Decimal() also accepts underscores and whitespace, even in "1__00".
_DECIMAL = re.compile(r"[+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?")


def _milliseconds(value: Milliseconds) -> Decimal:
    text = str(value)
    if not _DECIMAL.fullmatch(text):
        raise ValueError(f"Invalid time in milliseconds: {value!r}")
    try:
        number = Decimal(text)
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


class _JobKeys:
    """One ID schema per audit, independent of input order or source."""

    def __init__(self):
        self.kind = None

    def key(self, name, request_id) -> Job:
        key = _job(name, request_id)
        kind = str if isinstance(request_id, str) else int
        if self.kind is None:
            self.kind = kind
        elif self.kind is not kind:
            raise ValueError("Mixed request ID types: use only strings or only integers "
                             "across all inputs. Reconcile IDs at the source.")
        return key

    def unique(self, rows: Iterable[Job], source: str) -> set[Job]:
        keys = set()
        for name, request_id in rows:
            key = self.key(name, request_id)
            if key in keys:
                raise ValueError(f"Duplicate ID in {source}: {key!r}")
            keys.add(key)
        if not keys:
            raise ValueError(f"Expected a nonempty {source}")
        return keys


def _completion_rates(events: Iterable[Completion], deadline: Milliseconds) -> dict[str, Fraction]:
    """Exact on-time proportions among completed jobs only."""
    limit = _milliseconds(deadline)
    totals, timely = Counter(), Counter()
    schema = _JobKeys()
    seen = set()
    for name, request_id, delay in events:
        key = schema.key(name, request_id)
        if key in seen:
            raise ValueError(f"Duplicate ID in completion log: {key!r}")
        seen.add(key)
        totals[name] += 1
        timely[name] += _milliseconds(delay) <= limit
    return {name: Fraction(timely[name], n) for name, n in totals.items()}


def on_time(events: Iterable[Completion], deadline: Milliseconds = 100) -> dict[str, float]:
    """Baseline percentage among completed jobs only, with unique typed IDs."""
    return {name: float(100 * rate) for name, rate in _completion_rates(events, deadline).items()}


def _check_register(roster: set[Job], expected: set[Job]) -> None:
    if roster != expected:
        details = []
        for label, keys in (("missing from roster", expected - roster),
                            ("extra in roster", roster - expected)):
            if keys:
                details.append(f"{len(keys)} {label} (e.g. {min(keys, key=repr)!r})")
        raise ValueError("Register mismatch: " + ", ".join(details))


def audit_counts(roster: Iterable[Job], events: Iterable[Completion],
                 missed: Iterable[DeadlineMiss] = (), deadline: Milliseconds = 100,
                 *, register: Optional[Iterable[Job]] = None) -> dict[str, tuple[int, int, int]]:
    """Return (total, confirmed on time, unknown) per algorithm, without reduction.

    Request IDs must be strings throughout or integers throughout, never mixed.
    Text IDs are opaque. For example, "001" and "1" remain distinct.

    Each (algorithm, request_id) must occur once in the roster. If supplied,
    register must be a separate iterable of the same keys. The caller
    establishes its independence.
    Each confirmed miss is (algorithm, request_id, deadline_ms), with no
    completion record. Its deadline must equal the requested deadline exactly.
    A job with no outcome evidence remains unresolved.
    """
    if register is not None and register is roster:
        raise ValueError("Use an independent register distinct from the roster iterable")
    limit = _milliseconds(deadline)
    schema = _JobKeys()
    remaining = schema.unique(roster, "submission roster")
    if register is not None:
        _check_register(remaining, schema.unique(register, "register"))
    totals = Counter(name for name, _ in remaining)
    successes = Counter()

    def consume(key: Job) -> None:
        if key not in remaining:
            raise ValueError(f"Duplicate, conflicting or unregistered outcome: {key!r}")
        remaining.remove(key)

    for name, request_id, delay in events:
        consume(schema.key(name, request_id))
        successes[name] += _milliseconds(delay) <= limit
    for row in missed:
        if not isinstance(row, (list, tuple)) or len(row) != 3:
            raise ValueError("Expected a timeout with algorithm, request_id and deadline_ms")
        name, request_id, deadline_ms = row
        key = schema.key(name, request_id)
        try:
            confirmed = _milliseconds(deadline_ms)
        except ValueError as exc:
            raise ValueError(f"Invalid timeout deadline_ms for {key!r}: {deadline_ms!r}") from exc
        if confirmed != limit:
            raise ValueError(
                f"Timeout deadline mismatch for {key!r}: evidence {confirmed} ms, "
                f"requested {limit} ms. Supply matching evidence or omit the timeouts."
            )
        consume(key)

    unknown = Counter(name for name, _ in remaining)
    return {name: (n, successes[name], unknown[name]) for name, n in totals.items()}


def audit(roster: Iterable[Job], events: Iterable[Completion],
          missed: Iterable[DeadlineMiss] = (), deadline: Milliseconds = 100,
          *, register: Optional[Iterable[Job]] = None) -> Bounds:
    """Exact bounds for each algorithm. See audit_counts for the input contract."""
    counts = audit_counts(roster, events, missed, deadline, register=register)
    return {name: (Fraction(s, n), Fraction(s + u, n))
            for name, (n, s, u) in counts.items()}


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
