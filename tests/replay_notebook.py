"""Replay this repository's trusted, Python-only notebook without Jupyter."""

import contextlib
import io
import json
from pathlib import Path

NOTEBOOK = Path(__file__).resolve().parents[1] / "Edge-Denominator-Audit.ipynb"


def main():
    notebook = json.loads(NOTEBOOK.read_text(encoding="utf-8"))
    namespace = {"__name__": "__main__"}
    checked = 0
    for index, cell in enumerate(notebook["cells"], start=1):
        if cell["cell_type"] != "code":
            continue
        source = "".join(cell["source"])
        code = compile(source, f"{NOTEBOOK.name} cell {index}", "exec")
        output = io.StringIO()
        with contextlib.redirect_stdout(output):
            exec(code, namespace)
        expected = "".join("".join(item["text"]) for item in cell["outputs"])
        if output.getvalue() != expected:
            raise AssertionError(f"Cell {index}: expected {expected!r}, saw {output.getvalue()!r}")
        print(expected, end="")
        checked += 1
    if not checked:
        raise AssertionError("No Python cells found")
    print(f"{checked} notebook cells reproduced their recorded outputs.")


if __name__ == "__main__":
    main()
