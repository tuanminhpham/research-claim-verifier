# Research Claim Verifier

**Can four recorded trips establish which group of five arrived on time more often?**

A figure can reproduce the logged percentages exactly and still make an unsupported claim about the full experiment. This prototype checks a submission list against a reference register when available, verifies the deadline on timeout records and asks whether the conclusion holds for every way the missing outcomes could turn out. It separates a strict claim, **A > B**, from the question of who wins.

| Try it in the browser | What to change | Inspect the calculation |
| --- | --- | --- |
| [SUMO trips](https://tuanminhpham.github.io/research-claim-verifier/?example=sumo) | Keep four arrivals fixed and change six unknown outcomes. | [SUMO notebook](ANET_Claim_Audit_SUMO.ipynb) |
| [Edge jobs](https://tuanminhpham.github.io/research-claim-verifier/?timeouts=20) | Compare completed jobs with all submissions as timeout evidence changes. | [Edge notebook](Edge-Denominator-Audit.ipynb) |
| [Nine unknowns](https://tuanminhpham.github.io/research-claim-verifier/?example=eleven&successes=5) | Resolve the same 11 jobs in different ways. | [SUMO notebook, section 4](ANET_Claim_Audit_SUMO.ipynb) |
| [180 vs 200 IDs](https://tuanminhpham.github.io/research-claim-verifier/?example=roster) | Keep the log fixed. Change the submission list, timeout evidence or audit deadline. | [Four decisions in JSON](examples/roster-decisions.json) · [Edge notebook](Edge-Denominator-Audit.ipynb) |

The demo runs locally in the browser. Share the current URL to reproduce a setting or download the audit as JSON. [Run the checks](#reproduce-the-checks) offline with Python. No simulator, GPU or AI service is required.

## Can a completion log verify itself?

A researcher copies the 180 IDs in a [completion log](examples/completed.csv) into a [submission list](examples/copied.csv). Every row matches. A appears to beat B, **80/80 versus 90/100**. But the [original register](examples/submitted.csv) shows 200 submissions. The same 20 jobs, A’s IDs 81–100, disappeared from both files.

[Try the fourth demo](https://tuanminhpham.github.io/research-claim-verifier/?example=roster). Keep the 180 completions fixed and follow these steps.

| Evidence | What changes for the claim that A beats B across all submissions? |
| --- | --- |
| [180 copied IDs](https://tuanminhpham.github.io/research-claim-verifier/?example=roster) | **Withheld.** The list omits 20 registered jobs. The percentages describe logged completions only. |
| [200 registered IDs](https://tuanminhpham.github.io/research-claim-verifier/?example=roster&source=register) | **Insufficient evidence.** A could reach 80–100%. B is at 90%. |
| [Include 20 timeouts at 100 ms](https://tuanminhpham.github.io/research-claim-verifier/?example=roster&source=register&timeouts=20) | **Contradicted.** A reaches 80% and B reaches 90%. B leads by ten percentage points. |
| [Change the deadline to 105 ms](https://tuanminhpham.github.io/research-claim-verifier/?example=roster&source=register&timeouts=20&deadline=105) | **Withheld.** A job still unfinished at 100 ms could finish at 103 ms. [Remove the timeout file](https://tuanminhpham.github.io/research-claim-verifier/?example=roster&source=register&deadline=105) to leave those outcomes unknown. |

**Withheld** means an input check failed before ranking. **Insufficient evidence** means the supplied inputs passed the checks but allow multiple answers to the claim. The [four JSON summaries](examples/roster-decisions.json) include source filenames, a `replay` URL and either a defensible caption or a corrective step. **Download audit** in the demo adds all 200 jobs. A failed check sets `audit` to `null`.

### Reproduce both input errors

These two commands deliberately exit with status 2 and print no ranking. The first identifies 20 missing IDs. The second rejects the 100 ms evidence at 105 ms.

```bash
python -m claim_verifier examples/copied.csv examples/completed.csv --register examples/submitted.csv
python -m claim_verifier examples/submitted.csv examples/completed.csv --timeouts examples/timeouts.csv --deadline 105
```

Run the first command without `--register` to reproduce the misleading `SUPPORTED` result. The verifier explicitly assumes the supplied list is complete in that mode. A register check compares exact pairs of algorithm and ID, so even a substitution that preserves the row count fails. Researchers must still establish that the reference comes from an independent source.

## Four records for ten SUMO trips

We used the [departure schedule](https://github.com/eclipse-sumo/sumo/blob/8cea183e4404c56dcb28a0420ffbb60341eee54c/tests/sumo/output/tripinfo/probability_by_type/input_routes.rou.xml) and [expected arrival log](https://github.com/eclipse-sumo/sumo/blob/8cea183e4404c56dcb28a0420ffbb60341eee54c/tests/sumo/output/tripinfo/probability_by_type/tripinfos.sumo) from Eclipse SUMO’s published `probability_by_type` test at commit `8cea183`. Flow 0 schedules ten vehicles of type `t1`, two seconds apart. Trip logging samples vehicles of this type with probability 0.5. The four recorded arrivals below come from that test. We did not run a new simulation.

We chose the grouping and cutoff after inspecting the records. Our illustrative caption claims that the first five scheduled trips had a higher on-time rate than the last five. Success means arrival **by simulation time 180 s**, including the boundary. The cutoff uses the simulation clock, independent of each trip’s duration.

| Group in scheduled order | Recorded arrival times | On time among logged trips | On time among all five |
| --- | --- | --- | --- |
| A · vehicles 0.0–0.4 | 175 s, 179 s | 2/2 (100%) | 2–5 of 5 (40–100%) |
| B · vehicles 0.5–0.9 | 187 s, 195 s | 0/2 (0%) | 0–3 of 5 (0–60%) |

**Verdict — insufficient evidence.** Keep all four times fixed. If the three unknown trips in A miss the cutoff and those in B meet it, [B wins 3 to 2](https://tuanminhpham.github.io/research-claim-verifier/?example=sumo&outcomes=LLLWWW). Reverse the assumptions and [A wins 5 to 0](https://tuanminhpham.github.io/research-claim-verifier/?example=sumo&outcomes=WWWLLL). A [tie](https://tuanminhpham.github.io/research-claim-verifier/?example=sumo&outcomes=LLLLWW) is also possible.

Of the 64 binary assignments to the six unknown outcomes, 57 favour A, one favours B and six give a tie. These counts describe logical possibilities. They give no probabilities and make no claim that every assignment is physically feasible.

> **A caption the records support**
>
> Among trips with a recorded arrival, 2 of 2 in the first group and 0 of 2 in the last group arrived by 180 s. The records leave the ranking across all ten trips unresolved.

### Reproduce the SUMO result

From a checkout of this repository, run the first command with Python 3.9 or later. To check the extraction, save the two linked source files in one directory as `input_routes.rou.xml` and `tripinfos.sumo`, then run the second command with that path.

```bash
python -m claim_verifier.sumo
python -m claim_verifier.sumo /path/to/directory
python -m claim_verifier.sumo --cutoff 10
```

The [SUMO adapter](claim_verifier/sumo.py) includes the schedule and four arrivals. Its optional XML check validates the relevant fields of this particular test. It is specific to flow 0 and does not parse arbitrary SUMO scenarios. Use `--cutoff 179` to try a different inclusive cutoff. In the [notebook](ANET_Claim_Audit_SUMO.ipynb), set `xml_directory` to check the same source files from the repository.

### What happens at 10 seconds?

The two logged B trips arrive after 10 s. The three unlogged B trips, `0.6`, `0.8` and `0.9`, are scheduled to depart at 12, 16 and 18 s. None could have arrived by 10 s. B therefore has **0/2 among logged arrivals and 0/5 across the full schedule**. A ranges from 0 to 3 of 5. Of eight remaining assignments, seven give A a win and one gives a tie.

The check rules out an unlogged success only when departure is scheduled **strictly after** the cutoff. An unlogged trip scheduled exactly at the cutoff remains unresolved because the model assumes no minimum journey time. An observed arrival exactly at the cutoff counts as on time. The browser example keeps the cutoff fixed at 180 s.

## When the edge ranking reverses

An AI-assisted analysis asks whether A finishes a strictly larger share of jobs within 100 ms than B. Its two original tests pass. Both tests use the completion log, so neither checks whether that log includes every submission.

A and B each receive 100 jobs. A logs 80 completions, all on time. B logs 90 on time and 10 late. A’s other 20 submissions have no completion record. The first calculation reports **80/80 vs. 90/100**. A leads among completed jobs.

Keep that log fixed. In the [edge demo](https://tuanminhpham.github.io/research-claim-verifier/?timeouts=0), adjust the number of missing jobs independently confirmed to have timed out. All other missing outcomes remain unknown.

| Confirmed timeouts for A | A on time, all submissions | B on time | Guaranteed ranking | Claim A > B |
| ---: | ---: | ---: | --- | --- |
| [0](https://tuanminhpham.github.io/research-claim-verifier/?timeouts=0) | 80–100% | 90% | Undetermined | Insufficient evidence |
| [10](https://tuanminhpham.github.io/research-claim-verifier/?timeouts=10) | 80–90% | 90% | B wins or ties | Contradicted |
| [11](https://tuanminhpham.github.io/research-claim-verifier/?timeouts=11) | 80–89% | 90% | B wins | Contradicted |
| [20](https://tuanminhpham.github.io/research-claim-verifier/?timeouts=20) | 80% | 90% | B wins | Contradicted |

At **10** timeouts, A can at best tie B. That rules out a strict A win. The **11th** timeout settles the ranking, even if all nine remaining jobs succeeded. Expand the job map to see which records count, download a JSON audit or run the 4,096-case check in the browser.

## Same nine unknown jobs, three verdicts

Keep the original completion log. In each alternative scenario, a second source resolves A’s jobs 81–91 while jobs 92–100 remain unknown. B stays at 90%. Use each scenario separately, without adding the timeout file from the previous example.

| On time among the 11 | Missed | A across 100 jobs | Strict claim A > B |
| ---: | ---: | --- | --- |
| [11](https://tuanminhpham.github.io/research-claim-verifier/?example=eleven&successes=11) | 0 | 91–100% | Supported |
| [5](https://tuanminhpham.github.io/research-claim-verifier/?example=eleven&successes=5) | 6 | 85–94% | Insufficient evidence |
| [0](https://tuanminhpham.github.io/research-claim-verifier/?example=eleven&successes=0) | 11 | 80–89% | Contradicted |

In the middle row, six more successes would put A ahead. Four more misses would rule out a strict A lead while leaving a tie possible. In the last row, a reviewer can keep B’s lead without claiming to know A’s exact percentage.

## Run the Python prototype

Use Python 3.9 or later from the repository root. The command line and the Python tests use only the standard library.

```bash
git clone https://github.com/tuanminhpham/research-claim-verifier.git
cd research-claim-verifier
python -m claim_verifier examples/submitted.csv examples/completed.csv --timeouts examples/timeouts.csv
```

With all 20 timeouts confirmed at 100 ms, the command ends with the following result.

```text
Ranking: B
Claim A > B: CONTRADICTED
```

Omit the timeout file to keep the 20 missing outcomes unresolved.

```bash
python -m claim_verifier examples/submitted.csv examples/completed.csv
```

```text
Ranking: UNDETERMINED
Claim A > B: INSUFFICIENT_EVIDENCE
```

Use `--left`, `--right` and `--deadline` to change the comparison. Times are in milliseconds. A completion exactly at the deadline counts as on time. Every timeout must carry the exact audit deadline. If evidence is missing, omit the corresponding row. If a timeout belongs to another deadline, the verifier stops before returning a ranking.

### Supply your own records

Provide UTF-8 CSVs with the exact headers below. Each pair of algorithm and request ID identifies one submission. IDs in CSV files are case-sensitive strings, so `001` and `1` identify different requests.

| Input | Header | Meaning |
| --- | --- | --- |
| [Submitted](examples/submitted.csv) | `algorithm,request_id` | Proposed roster of **all** eligible jobs. Required. |
| [Completed](examples/completed.csv) | `algorithm,request_id,elapsed_ms` | One row per observed completion, including late ones. Required. |
| [Timeouts](examples/timeouts.csv) | `algorithm,request_id,deadline_ms` | Independently confirmed misses at this deadline with no completion row. Optional. |
| `--register` | `algorithm,request_id` | Authoritative list of expected submissions, independent of the completion log. Optional. |

**Migrating existing timeout files.** Two-column timeout files and Python pairs are no longer accepted. Add the deadline at which each miss was actually confirmed. For example, `A,81,100` records a miss at 100 ms. If you cannot verify the original deadline, leave the outcome unknown. Never relabel a timeout to match a new audit.

The audit rejects duplicate IDs within the same input, outcomes outside the roster, conflicting completion and timeout records, invalid times and empty rosters. A missing row alone cannot establish failure. Verify that the roster covers the intended population and that the clocks, identifiers and observation windows match.

### Use the Python API

```python
from claim_verifier import audit, compare, verdict

roster = [("A", 1), ("A", 2), ("B", 1), ("B", 2)]
events = [("A", 1, 80), ("B", 1, 95), ("B", 2, 100)]
bounds = audit(roster, events, deadline=100)

print(compare(bounds))  # UNDETERMINED: B could win or tie
print(verdict(bounds))  # CONTRADICTED: A cannot strictly beat B

# A separate record establishes that job A:2 missed the 100 ms deadline.
confirmed = audit(roster, events, missed=[("A", 2, 100)], deadline=100)
print(compare(confirmed))  # B
```

Use `audit(roster, events, register=reference)` to check a roster against an independent iterable of `(algorithm, request_id)` pairs. A register mismatch, malformed timeout or different deadline raises `ValueError`.

For an algorithm with **N** submitted jobs, **S** confirmed on-time jobs and **U** unknown outcomes, the on-time fraction lies in **[S/N, (S + U)/N]**. The Python implementation compares exact fractions. It allows unequal group sizes.

- `compare` returns the guaranteed winner, `TIE` for certain equality or `UNDETERMINED` when more than one ranking remains possible.
- `verdict` checks the strict claim that the left rate exceeds the right. It returns `SUPPORTED` if the left lower bound exceeds the right upper bound, `CONTRADICTED` if the left upper bound is at most the right lower bound, and `INSUFFICIENT_EVIDENCE` otherwise.

These are bounds for the observed batch. They quantify missing outcomes. They do not provide confidence intervals or evidence of superiority on future workloads.

## Reproduce the checks

```bash
python -m unittest discover -s tests -v
python tests/replay_notebook.py
```

The **44 Python tests** include 30 [audit](tests/test_verifier.py) and [command-line checks](tests/test_cli.py) plus [14 SUMO tests](tests/test_sumo.py). They cover early and inclusive cutoffs, incomplete or substituted IDs, legacy timeout rows and conflicting deadlines. The replay script executes both trusted repository notebooks and compares the outputs of every code cell with the stored results. Alternatively, open either notebook in Jupyter and choose **Run All**.

For the exhaustive check, each algorithm receives three jobs. Each job can be on time, late, timed out or unknown. For all **4⁶ = 4,096** inputs a separate reference implementation tries every success/failure assignment for the unknown jobs. The edge notebook checks the ranking. The Python suite and browser demo also check the strict claim. This finite exercise tests the logic on small batches. It does not estimate the frequency of errors in published studies.

With Node.js 22.7+ and Python on your path, run the [demo tests](tests/test_demo.mjs). They compare all 21 timeout settings with Python, repeat the 4,096-case check, and independently enumerate outcomes for all 729 SUMO control settings and all 12 ways to choose the number of successes among 11 jobs. The 729 settings allow each of six trips to be unknown, on time or missed. The 64 complete assignments allow only the last two choices. The tests also compare all **eight** source and deadline settings against the Python audit and the four CSVs, then reproduce the four published JSON summaries.

```bash
node tests/test_demo.mjs
```

To serve the static demo locally, run the command below and open [http://localhost:8000/](http://localhost:8000/).

```bash
python -m http.server 8000 --bind 127.0.0.1 --directory docs
```

## Scope and provenance

The [Python verifier](claim_verifier/) checks a supplied roster and evidence. A researcher must establish the population, identifiers, deadline and observation window independently. The optional register check detects missing or extra IDs. Two lists copied from one incomplete log could still agree. The verifier cannot establish their independence or verify the origin of a recorded deadline.

The edge records are synthetic. The 48 masking examples in the SUMO notebook are teaching exercises built from 16 toy runs. They are separate from any future held-out evaluation. The SUMO grouping and caption are our illustration. The upstream test intentionally samples records.

We used AI assistance to develop the examples, code and documentation. The [edge notebook](Edge-Denominator-Audit.ipynb) preserves the original AI-generated function and its two tests.

**Project:** [ANET Lab](https://anet-lab.github.io/), Posts and Telecommunications Institute of Technology (PTIT), Vietnam. Project lead: Tuan-Minh Pham.

**Licensing:** Software, including notebook code, uses the [MIT License](LICENSE). Original explanatory text and notebook prose are available under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Our synthetic example data are dedicated to the public domain under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). The linked Eclipse SUMO files retain their upstream licensing.
