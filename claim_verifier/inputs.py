"""Read the audit CSVs, optionally checking every row against a protocol run ID."""

import csv
from pathlib import Path


def check_register_file(submitted, register):
    """Reject the same file under any name, including symbolic and hard links.

    Separate files may contain the same IDs. Their origin remains a caller assumption.
    """
    if register is None or Path(register).samefile(submitted):
        raise ValueError("Use an independent register file distinct from the submission roster")


def read_rows(path, header, run_id=None):
    """Yield the usual audit tuples after checking any required run_id column.

    The caller supplies the expected run independently of the files being read.
    A matching label cannot establish that the underlying measurements are genuine.
    """
    with open(path, encoding="utf-8-sig", newline="") as stream:
        yield from parse_rows(stream, path, header, run_id)


def parse_rows(stream, path, header, run_id=None):
    """Validate a text stream, retaining its source name for diagnostics."""
    if run_id is not None:
        if not isinstance(run_id, str) or not run_id or run_id != run_id.strip():
            raise ValueError("Expected a nonempty --run-id without surrounding whitespace")
        header = ["run_id", *header]

    reader = csv.reader(stream, strict=True)
    columns = next(reader, None)
    if run_id is None and columns and "run_id" in columns:
        raise ValueError(f"{path}: supply --run-id from the study protocol for tagged inputs")
    if columns != header:
        raise ValueError(f"{path}: expected CSV header {','.join(header)}")
    for row in reader:
        if len(row) != len(header):
            raise ValueError(f"{path}:{reader.line_num}: expected {len(header)} columns")
        if run_id is not None:
            if row[0] != run_id:
                raise ValueError(
                    f"{path}:{reader.line_num}: Run ID mismatch: expected {run_id!r}, "
                    f"found {row[0]!r}. Supply the original file for {run_id!r}."
                )
            row = row[1:]
        yield tuple(row)
