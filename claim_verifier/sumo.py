"""Reproduce the selective-logging example from Eclipse SUMO, flow 0 only.

Source: eclipse-sumo/sumo at 8cea183e4404c56dcb28a0420ffbb60341eee54c,
tests/sumo/output/tripinfo/probability_by_type/{input_routes.rou.xml,tripinfos.sumo}.
We chose the two groups and the 180 s cutoff for illustration after seeing the files.
"""

import argparse
from collections import Counter
from decimal import Decimal, InvalidOperation
from itertools import product
from pathlib import Path
from typing import Optional
import xml.etree.ElementTree as ET

from . import Bounds, audit, compare, verdict

# Scheduled departures, not the (potentially delayed) actual departures.
_SCHEDULE = {f"0.{i}": 2 * i for i in range(10)}
_ARRIVALS = {"0.2": 175, "0.3": 179, "0.5": 187, "0.7": 195}


def _one(root, path):
    found = root.findall(path)
    if len(found) != 1:
        raise ValueError(f"Expected exactly one {path}")
    return found[0]


def _number(element, field):
    try:
        value = Decimal(element.get(field, ""))
    except InvalidOperation:
        raise ValueError(f"Invalid or missing {field}") from None
    if not value.is_finite() or value < 0:
        raise ValueError(f"Invalid {field}: {value}")
    return value


def load_example(directory: Optional[Path] = None) -> tuple[dict[str, int], dict[str, int]]:
    """Use the four extracted arrivals, or check the relevant facts in both XML files.

    This reader deliberately accepts only the study example. It does not verify
    unrelated attributes, the identities of the files, or their provenance.
    """
    if directory is None:
        return _SCHEDULE.copy(), _ARRIVALS.copy()
    routes = ET.parse(directory / "input_routes.rou.xml").getroot()
    trips = ET.parse(directory / "tripinfos.sumo").getroot()
    if routes.tag != "routes" or trips.tag != "tripinfos":
        raise ValueError("Expected SUMO routes and tripinfos")
    flow = _one(routes, "flow[@id='0']")
    sampling = _one(_one(routes, "vType[@id='t1']"),
                    "param[@key='device.tripinfo.probability']")
    if flow.get("type") != "t1" or _number(sampling, "value") != Decimal("0.5"):
        raise ValueError("Expected selective logging for vehicle type t1")
    if tuple(_number(flow, k) for k in ("begin", "number", "period")) != (0, 10, 2):
        raise ValueError("Unexpected departure schedule for flow 0")

    arrivals = {}
    for trip in trips.findall("tripinfo"):
        key = trip.get("id")
        if trip.get("vType") != "t1" or key not in _SCHEDULE or key in arrivals:
            raise ValueError(f"Unexpected or duplicate trip: {key!r}")
        arrivals[key] = _number(trip, "arrival")
    if arrivals != _ARRIVALS:
        raise ValueError("Arrival IDs or times differ from the published example")
    return _SCHEDULE.copy(), {key: int(t) for key, t in arrivals.items()}


def evaluate(schedule: dict[str, int], arrivals: dict[str, int],
             cutoff: int = 180) -> tuple[str, str, Bounds]:
    """Check arrival by an inclusive absolute cutoff in whole simulation seconds.

    Keep the schedule fixed. A caller may supply alternative or partial arrivals.
    A and B are the first and last five scheduled vehicles, respectively.
    """
    if schedule != _SCHEDULE:
        raise ValueError("Expected the ten scheduled vehicles of flow 0")
    if type(cutoff) is not int or cutoff < 0:
        raise ValueError("Expected a nonnegative integer cutoff in seconds")
    for key, t in arrivals.items():
        if key not in schedule or type(t) is not int or t < schedule[key]:
            raise ValueError(f"Invalid arrival for {key!r}: {t!r}")

    roster = [("A" if i < 5 else "B", key)
              for i, key in enumerate(sorted(schedule, key=schedule.get))]
    # Convert both absolute times and the cutoff to milliseconds for the core.
    events = [(g, key, arrivals[key] * 1000) for g, key in roster if key in arrivals]
    ranges = audit(roster, events, deadline=cutoff * 1000)
    states = "".join("?" if key not in arrivals else "1" if arrivals[key] <= cutoff else "0"
                     for _, key in roster)
    return states[:5], states[5:], ranges


def completion_counts(a: str, b: str) -> Counter:
    """Count binary assignments by winner, without assigning probabilities."""
    if len(a) != 5 or len(b) != 5 or set(a + b) - set("01?"):
        raise ValueError("Expected two five-trip strings using 0, 1 and ?")
    counts = Counter()
    for values in product("01", repeat=(a + b).count("?")):
        bits = iter(values)
        resolved = "".join(next(bits) if c == "?" else c for c in a + b)
        first, last = resolved[:5].count("1"), resolved[5:].count("1")
        counts["A" if first > last else "B" if first < last else "TIE"] += 1
    return counts


def main():
    parser = argparse.ArgumentParser(description="Audit SUMO flow 0 by scheduled group.")
    parser.add_argument("directory", nargs="?", type=Path,
                        help="optional local directory with the two original SUMO XML files")
    parser.add_argument("--cutoff", type=int, default=180, help="inclusive simulation second")
    args = parser.parse_args()
    try:
        a, b, ranges = evaluate(*load_example(args.directory), cutoff=args.cutoff)
    except (OSError, ET.ParseError, ValueError) as exc:
        parser.error(str(exc))

    print("Source:", "checked XML fields" if args.directory else "embedded extraction")
    print(f"Arrival by {args.cutoff} s: 1 = yes, 0 = no, ? = unknown")
    for group, states in (("A", a), ("B", b)):
        lo, hi = ranges[group]
        observed = states.count("1") + states.count("0")
        print(f"{group}: {states}  recorded {states.count('1')}/{observed}, "
              f"all scheduled {float(lo):.0%} to {float(hi):.0%}")
    counts = completion_counts(a, b)
    print(f"{sum(counts.values())} possible assignments: A wins {counts['A']}, "
          f"B wins {counts['B']}, ties {counts['TIE']}. These are not probabilities.")
    print("Ranking:", compare(ranges))
    print("Claim A > B:", verdict(ranges))


if __name__ == "__main__":
    main()
