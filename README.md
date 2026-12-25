# Research Claim Verifier

[**Open the interactive demo**](https://tuanminhpham.github.io/research-claim-verifier/) · [Read the notebook](Edge-Denominator-Audit.ipynb) · [Inspect the data](examples/) · [Run the checks](#reproduce-the-checks)

**Two tests pass. The chart puts A first. Twenty missing jobs can put B first.**

This research prototype checks a claim about edge computing: *Does algorithm A finish a strictly larger share of submitted jobs within 100 ms than B?* An AI-assisted analysis counts only jobs in a completion log. Both of its unit tests pass. A reviewer needs a separate record of submissions to decide whether that calculation supports the caption.

The example uses synthetic data. You can explore it in a browser or audit your own local CSV files with Python. Neither route needs a model API, a simulator or a GPU.

## Try the experiment

A and B each receive 100 jobs. A logs 80 completions, all on time. B logs 90 on time and 10 late. A’s other 20 submissions have no completion record. The first calculation reports **80/80 vs. 90/100**. A leads among completed jobs.

Keep that log fixed. In the [demo](https://tuanminhpham.github.io/research-claim-verifier/), adjust the number of missing jobs independently confirmed to have timed out. All other missing outcomes remain unknown.

| Confirmed timeouts for A | A on time, all submissions | B on time | Guaranteed ranking | Claim A > B |
| ---: | ---: | ---: | --- | --- |
| [0](https://tuanminhpham.github.io/research-claim-verifier/?timeouts=0) | 80–100% | 90% | Undetermined | Insufficient evidence |
| [10](https://tuanminhpham.github.io/research-claim-verifier/?timeouts=10) | 80–90% | 90% | B wins or ties | Contradicted |
| [11](https://tuanminhpham.github.io/research-claim-verifier/?timeouts=11) | 80–89% | 90% | B wins | Contradicted |
| [20](https://tuanminhpham.github.io/research-claim-verifier/?timeouts=20) | 80% | 90% | B wins | Contradicted |

At **10** timeouts, A can at best tie B. That rules out a strict A win. The **11th** timeout settles the ranking, even if all nine remaining jobs succeeded. Expand the job map to see which records count, download a JSON audit or run the 4,096-case check in the browser.

## Run the Python prototype

Use Python 3.9 or later from the repository root. The command line and the Python tests use only the standard library.

```bash
git clone https://github.com/tuanminhpham/research-claim-verifier.git
cd research-claim-verifier
python -m claim_verifier examples/submitted.csv examples/completed.csv --timeouts examples/timeouts.csv
```

Expected final lines:

```text
Ranking: B
Claim A > B: CONTRADICTED
```

Omit the timeout file to keep the 20 missing outcomes unresolved:

```bash
python -m claim_verifier examples/submitted.csv examples/completed.csv
```

```text
Ranking: UNDETERMINED
Claim A > B: INSUFFICIENT_EVIDENCE
```

Use `--left`, `--right` and `--deadline` to change the comparison. Times are in milliseconds. A completion exactly at the deadline counts as on time. Check that any timeout evidence still applies to the chosen deadline.

### Supply your own records

Provide UTF-8 CSVs with the exact headers below. Each pair of algorithm and request ID identifies one submission. IDs in CSV files are case-sensitive strings, so `001` and `1` identify different requests.

| Input | Header | Meaning |
| --- | --- | --- |
| [Submitted](examples/submitted.csv) | `algorithm,request_id` | Independent roster of **all** eligible jobs. Required. |
| [Completed](examples/completed.csv) | `algorithm,request_id,elapsed_ms` | One row per observed completion, including late ones. Required. |
| [Timeouts](examples/timeouts.csv) | `algorithm,request_id` | Independently confirmed deadline misses with no completion row. Optional. |

The audit rejects duplicate IDs within the same input, outcomes outside the roster, conflicting completion and timeout records, invalid times and empty rosters. A missing row alone cannot establish failure. Verify that the roster covers the intended population and that the clocks, identifiers and observation windows match.

### Use the Python API

```python
from claim_verifier import audit, compare, verdict

roster = [("A", 1), ("A", 2), ("B", 1), ("B", 2)]
events = [("A", 1, 80), ("B", 1, 95), ("B", 2, 100)]
bounds = audit(roster, events, deadline=100)

print(compare(bounds))  # UNDETERMINED: B could win or tie
print(verdict(bounds))  # CONTRADICTED: A cannot strictly beat B
```

For an algorithm with **N** submitted jobs, **S** confirmed on-time jobs and **U** unknown outcomes, the on-time fraction lies in **[S/N, (S + U)/N]**. The Python implementation compares exact fractions. It allows unequal group sizes.

- `compare` returns the guaranteed winner, `TIE` for certain equality or `UNDETERMINED` when more than one ranking remains possible.
- `verdict` checks the strict claim that the left rate exceeds the right. It returns `SUPPORTED` if the left lower bound exceeds the right upper bound, `CONTRADICTED` if the left upper bound is at most the right lower bound, and `INSUFFICIENT_EVIDENCE` otherwise.

These are bounds for the observed batch. They quantify missing outcomes. They do not provide confidence intervals or evidence of superiority on future workloads.

## Reproduce the checks

```bash
python -m unittest discover -s tests -v
python tests/replay_notebook.py
```

The [Python suite](tests/test_verifier.py) includes the two original checks, eight audit tests, boundary and input validation tests, and an exhaustive comparison. [CLI tests](tests/test_cli.py) exercise the published files. The replay script executes the trusted code cells in this repository’s self-contained notebook and checks the recorded output. You can also open the notebook in Jupyter and choose **Run All**.

For the exhaustive check, each algorithm receives three jobs. Each job can be on time, late, timed out or unknown. For all **4⁶ = 4,096** inputs a separate reference implementation tries every success/failure assignment for the unknown jobs. The notebook checks the ranking. The Python suite and browser demo also check the strict claim. This finite exercise tests the logic on small batches. It does not estimate the frequency of errors in published studies.

With Node.js 22.7+ and Python on your path, compare the [browser implementation](docs/verifier.js) against the Python audit at all 21 slider positions:

```bash
node tests/test_demo.mjs
```

To serve the static demo locally, run the command below and open [http://localhost:8000/](http://localhost:8000/).

```bash
python -m http.server 8000 --bind 127.0.0.1 --directory docs
```

## Scope and provenance

This example was developed with AI assistance. The original AI response supplied the completed-only function and its two tests. The notebook preserves that example. The [Python package](claim_verifier/) adds a CSV interface, input validation and a separate verdict for the claim. The [browser demo](docs/) uses the same synthetic scenario, with fixed group sizes and a fixed deadline. All computations run locally.

A researcher still defines the population, deadline and meaning of each record. The prototype does not read a paper or infer the intended metric from a figure. Its result depends on the quality of the supplied evidence. The example includes no live network measurements or independent user trials.

**Project:** [ANET Lab](https://anet-lab.github.io/), Posts and Telecommunications Institute of Technology (PTIT), Vietnam. Project lead: Tuan-Minh Pham.

**Licensing:** Software, including notebook code, uses the [MIT License](LICENSE). Original explanatory text and notebook prose are available under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The synthetic example data are dedicated to the public domain under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).
