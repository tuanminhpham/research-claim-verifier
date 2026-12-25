"""Replay the four trusted repository notebooks offline without Jupyter."""

import contextlib
import io
import json
import os
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
NOTEBOOKS = (
    "Edge-Denominator-Audit.ipynb",
    "ANET_Claim_Audit_SUMO.ipynb",
    "Joint-Caption-Consistency.ipynb",
    "CSV-to-Caption.ipynb",
)


def replay(name):
    notebook = json.loads((ROOT / name).read_text(encoding="utf-8"))
    namespace = {"__name__": "__main__"}
    checked = 0
    for index, cell in enumerate(notebook["cells"], start=1):
        if cell["cell_type"] != "code":
            continue
        label = f"{name} cell {index}"
        # Keep notebook assertions active even when the interpreter uses -O.
        code = compile("".join(cell["source"]), label, "exec", optimize=0)
        output = io.StringIO()
        with contextlib.redirect_stdout(output):
            exec(code, namespace)
        expected = "".join("".join(item["text"]) for item in cell["outputs"])
        if output.getvalue() != expected:
            raise AssertionError(f"{label}: expected {expected!r}, saw {output.getvalue()!r}")
        print(expected, end="")
        checked += 1
    if not checked:
        raise AssertionError(f"No Python cells found in {name}")
    print(f"{name} reproduced all {checked} code cells.\n")


if __name__ == "__main__":
    os.chdir(ROOT)
    sys.path.insert(0, str(ROOT))
    for notebook_name in NOTEBOOKS:
        replay(notebook_name)
