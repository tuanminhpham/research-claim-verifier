# Research Claim Verifier

Research Claim Verifier checks a figure caption against an independent register of expected jobs and the available outcome logs. It asks whether **one set of outcomes** can support the claimed winner and both printed percentages.

**Try Demo 6. Should the author revise this caption or look for missing records?**

> A met a higher share of deadlines than B. Both rates rounded to 80.0%.

A leads among the recorded outcomes in both synthetic logs. The three individual checks give the same answer in both files. Each claim holds in some completions of the records. **Checking all three together** reveals why one missing record changes the decision.

- [Three unknown outcomes in A](https://tuanminhpham.github.io/research-claim-verifier/?example=joint&mode=advanced&unknown=3). **Revise.** None of the 1,024 ways to complete the records supports all three claims.
- [Four unknown outcomes in A](https://tuanminhpham.github.io/research-claim-verifier/?example=joint&mode=advanced&unknown=4). **Seek evidence.** Seven of 2,048 assignments work. They all give the same [pair of counts](#unequal-groups-at-800). The caption remains unverified.

Inspect each export on its own. The second omits a confirmed miss in the first. If you have both, keep that miss and revise the caption. If only the second survives, you can write “A led among recorded outcomes. The ranking across all submitted jobs remains unresolved.”

Follow the [CSV walkthrough](CSV-to-Caption.ipynb) from job IDs to an edited caption, [run the prototype](#run-the-python-prototype) locally or see [how we plan to test it on unseen records](#evaluation-on-unseen-records).

| Try it in the browser | What to change | Inspect the calculation |
| --- | --- | --- |
| [SUMO trips](https://tuanminhpham.github.io/research-claim-verifier/?example=sumo) | Keep four arrivals fixed and change six unknown outcomes. | [SUMO notebook](ANET_Claim_Audit_SUMO.ipynb) |
| [Edge jobs](https://tuanminhpham.github.io/research-claim-verifier/?timeouts=20) | Compare completed jobs with all submissions as timeout evidence changes. | [Edge notebook](Edge-Denominator-Audit.ipynb) |
| [Nine unknowns](https://tuanminhpham.github.io/research-claim-verifier/?example=eleven&successes=5) | Resolve the same 11 jobs in different ways. | [SUMO notebook, section 4](ANET_Claim_Audit_SUMO.ipynb) |
| [180 vs 200 IDs](https://tuanminhpham.github.io/research-claim-verifier/?example=roster) | Keep the log fixed. Change the submission list, timeout evidence or audit deadline. | [Four decisions in JSON](examples/roster-decisions.json) · [Edge notebook](Edge-Denominator-Audit.ipynb) |
| [Swapped runs](https://tuanminhpham.github.io/research-claim-verifier/?example=runs) | Keep the job IDs and deadline fixed. Change the figure or its attached log. | [Four pairings](examples/runs/decisions.json) · [Python tests](tests/test_runs.py) |
| [Joint Caption Consistency](https://tuanminhpham.github.io/research-claim-verifier/?example=joint&mode=80&n=1000) | Compare equal bounds, [unequal groups](examples/advanced-80.json) and precision near 100%. Inspect the evidence behind each decision. | [Joint notebook](Joint-Caption-Consistency.ipynb) · [Four JSON reports](examples/joint-decisions.json) |

The demo runs locally in the browser. Share the current URL to reproduce a setting or download the audit as JSON. [Run the checks](#reproduce-the-checks) offline with Python. No simulator, GPU or AI service is required.

## From CSV to a corrected caption

In a synthetic example, our prompt left the denominator implicit. An AI assistant wrote an [analysis and two tests](Edge-Denominator-Audit.ipynb). The program counted only completed jobs. Both tests passed. Once timeouts were confirmed, counting all submissions reversed the ranking.

**What works today.** The local CSV command checks a fixed claim that A leads B and two supplied percentages. It assumes unknown outcomes can vary freely. You must verify the source of the register, timing rules and rounding convention. The [planned workflow](EVALUATION.md#freeze-the-inputs) will require recorded approval before returning a verdict.

In this smaller [example log](examples/caption/completed.csv), A finished on time for 8 of 8 completed jobs and B for 9 of 10. The figure covers **all submitted jobs**. The [register](examples/caption/register.csv) lists ten per scheduler. A’s two missing IDs, `009` and `010`, appear in the [timeout evidence](examples/caption/timeouts.csv) at the figure’s 100 ms deadline.

Run this command from the repository root with Python 3.9 or later. Supply the two printed percentages in order, preserving trailing zeros. For your own figures, [check how the plotting tool rounds percentages](#how-percentages-are-rounded) before acting on the report.

```bash
python -m claim_verifier.caption examples/caption/submitted.csv examples/caption/completed.csv \
  --register examples/caption/register.csv --deadline 100 --rates 100.0 90.0 \
  --run-id edge-01 --timeouts examples/caption/timeouts.csv
```

**Original caption**

> A had a higher on-time rate than B. A's rate rounds to 100.0%. B's rate rounds to 90.0%.

**Revised caption**

> B had a higher on-time rate than A. A met the deadline for 8 of 10 jobs (80.0%). B's rate rounds to 90.0%.

The [JSON review](examples/caption/review.json) preserves B’s supported rate. Read `verdict.joint` and `action` together for the **original** caption.

| Joint verdict | Action | What to do |
| --- | --- | --- |
| `all` | `retain` | Every admissible completion supports the caption. Keep it. |
| `none` | `revise` | No completion supports the caption. Correct the conflict and keep supported findings. |
| `some` | `recover` | At least one completion supports the caption and another contradicts it. Inspect the possible counts and seek the missing records. |

**If `recover` points to records that are permanently lost**, leave the original claim unverified and use `revised_caption` for wording supported now. A missing record alone cannot establish a miss. The report includes exact counts, matching ranges, affected IDs, file digests and replay arguments. Inspect paths and identifiers before sharing it.

To trace the decision from the files to the report, follow these steps.

1. [Check the input files](examples/caption/). The caption command requires a separate register. Confirm its independence, the common time origin and the observation window yourself. For tagged data every row must match the expected run.
2. [Count the outcomes](claim_verifier/__init__.py). `audit_counts()` passes the original total, confirmed successes and unknown count for each group to the joint check. Reducing these to fractional bounds would lose the sample sizes.
3. [Review the caption](claim_verifier/caption.py). The template checks a strict A lead and two printed percentages for A and B. It retains guaranteed clauses and explains a conflict or gives a possible pair of counts. It does not parse arbitrary text.

**Try removing evidence.** Omit `--timeouts examples/caption/timeouts.csv`. A could now have 8, 9 or 10 successes. The pair (10, 9) permits the original caption, but the winner is unresolved. Restore the timeout file and change only `--deadline` to `105`. The conflicting evidence stops the review with exit code 2 and no caption. The [notebook](CSV-to-Caption.ipynb) reproduces all three outcomes, plus refusals for a reused register and linked outcomes.

## Joint Caption Consistency

Select a single statement or **All three together**. The equal groups show one assignment per tile. The unequal groups combine assignments with the same counts in each tile. Select any tile to see the exact counts, printed rates and ranking. The demo ranks unrounded fractions and rounds each percentage once, with ties to even.

### Same bounds at 80.0%

Both schedulers have the same evidence within each row. Tripling every count preserves the logged fraction and both bounds. The larger batch admits additional integer counts between those bounds.

| Jobs per scheduler | On time in the log | Unknown per scheduler | Counts that print as 80.0% | Assignments satisfying all three clauses |
| ---: | ---: | ---: | --- | --- |
| [1,000](https://tuanminhpham.github.io/research-claim-verifier/?example=joint&mode=80&n=1000) | 799/999 | 1 | 800 only | **0 of 4**. Both rates require a tie. |
| [3,000](https://tuanminhpham.github.io/research-claim-verifier/?example=joint&mode=80&n=3000) | 2,397/2,997 | 3 | 2,399 or 2,400 | **3 of 64**. The only winning count pair is (2,400, 2,399). |

Any one of B’s three unknown jobs could be its additional miss. These three assignments yield the same pair of counts. The counts carry no probability weights. Neither batch establishes a winner.

### Unequal groups at 80.0%

Compare the two exports in the [additional pair](examples/advanced-80.json) separately. A has 7,994 confirmed successes across 10,000 jobs. B has 2,394 across 3,001, with seven unresolved. The second export omits one A outcome recorded as a miss in the first. The observed share for A exceeds B’s in both logs. Both logged rates round to 80.0%.

| Unresolved in A | A counts that print as 80.0% | Most favourable comparison for A | What should the author do? |
| --- | --- | --- | --- |
| [3 jobs](https://tuanminhpham.github.io/research-claim-verifier/?example=joint&mode=advanced&unknown=3) | 7,995–7,997 | 7,997/10,000 < 2,400/3,001 | **Revise.** No assignment works out of 1,024. |
| [4 jobs](https://tuanminhpham.github.io/research-claim-verifier/?example=joint&mode=advanced&unknown=4) | 7,995–7,998 | 7,998/10,000 > 2,400/3,001 | **Possible, still unverified.** Seven of 2,048 assignments work. |

B can have 2,400 or 2,401 successes at 80.0%. Only **(7,998, 2,400)** supports the full caption. That requires all four unknown jobs in A and exactly six of seven in B to be on time. If the omitted miss is confirmed, the claim fails again. Never discard known evidence to make a claim possible.

The grid uses the number of additional on-time jobs in A and B. Select the tile at row 4, column 6 in the export with four unknowns in A. Its seven assignments differ only in which B job missed. These counts carry no probability weights. Download the JSON to check the counts, the exact comparison and the next step.

**Does a small study need thousands of runs?** No. You can check the denominator, deadline and missing records at any sample size. For the specific display **80.0%**, the first denominator that admits two distinct success counts under ties-to-even rounding is 1,202. Both 961 and 962 successes then print as 80.0%. The [boundary test](tests/test_joint.py) checks all smaller denominators. The records can narrow the possibilities further. Report the real number of trials, even when there is only one matching count.

### Near 100%

[Try 1,999 jobs](https://tuanminhpham.github.io/research-claim-verifier/?example=joint&n=1999&digits=1) and [2,000 jobs](https://tuanminhpham.github.io/research-claim-verifier/?example=joint&n=2000&digits=1). Each group has two unknown outcomes. All recorded jobs were on time.

| Jobs each | With one miss | What would make both rates print as 100.0%? | Full caption |
| ---: | --- | --- | --- |
| 1,999 | 1,998/1,999 ≈ 99.949975% | Both groups must be perfect, forcing a tie. | **Impossible** · 0/16 |
| 2,000 | 1,999/2,000 = 99.95% | Each group may miss at most one job. A can finish 2,000 on time while B finishes 1,999. | **Possible, unverified** · 2/16 |

The two matching assignments differ in which of B’s jobs missed its deadline. They give one pair of counts. These counts describe possibilities, without assigning probabilities. **The available records establish no winner in either batch.** A defensible caption for both is “Both rates round to 100% at whole-percent precision. The exact ranking remains unresolved.”

### Reproduce the joint check

Run these commands from the repository root. The [standalone notebook](Joint-Caption-Consistency.ipynb) enumerates assignments for the four equal-group presets and both unequal-group exports using exact fractions. The [Python checker](claim_verifier/joint.py) works directly with integer counts. The CLI also counts assignments for this small example.

```bash
python -m claim_verifier.joint --mode 80 --n 1000
python -m claim_verifier.joint --mode 80 --n 3000
python -m claim_verifier.joint --n 1999 --digits 1
python -m claim_verifier.joint --n 2000 --digits 1
python -m claim_verifier.joint --mode advanced --unknown 3
python -m claim_verifier.joint --mode advanced --unknown 4
```

For your own data, give each group as `(total, confirmed on time, unknown)`. Any remaining jobs are confirmed misses. Preserve trailing zeros by passing the printed percentages as strings without the percent sign.

```python
from claim_verifier.joint import check_caption

a = b = (1999, 1997, 2)
print(check_caption(a, b, "100.0", "100.0"))
# {'ranking': 'some', 'rate_a': 'some', 'rate_b': 'some', 'joint': 'none', 'witness': None}

a = b = (2000, 1998, 2)
result = check_caption(a, b, "100.0", "100.0")
assert result["joint"] == "some" and result["witness"] == [2000, 1999]
```

Each label means that **all**, **some** or **none** of the possible assignments satisfy the statement. The checker finds the attainable integer counts that round to each printed rate. It then compares the largest compatible rate for A with the smallest for B. If even that pair fails to put A ahead, the whole caption is impossible. Otherwise the returned `witness` gives one supporting pair of counts. The groups can differ in size. This calculation assumes all unknown outcomes can vary freely. If a counter establishes that exactly four of the six unknown jobs in the 3,000-job example succeeded, the original three solutions disappear. They all require five successes. The [notebook](Joint-Caption-Consistency.ipynb) checks the 15 assignments that remain.

The Python caption functions accept `outcome_model` from the study protocol. Only `"free"` (the default) is supported. Use `outcome_model="linked"` or `"unknown"` to withhold a verdict. The CSV caption command accepts `--outcome-model linked` and stops with status 2. The tool cannot infer a shared constraint from individual job records.

### Eight matched control pairs

**What do the records add?**

Run `python -m claim_verifier.controls` for the [original eight pairs](examples/matched-controls.json). Run `python -m claim_verifier.controls --advanced` to compare four methods on those pairs and on the [additional pair](examples/advanced-80.json) separately. Each pair contains one impossible and one feasible caption. All three clauses are individually possible in every case.

| Method | Conflicts detected on the original eight | Valid pairs supplied on the eight feasible cases | Conflict detected on the additional pair |
| --- | ---: | ---: | ---: |
| Check the lead, each rate and the printed order separately | 0/8 | No pair supplied | No |
| Use sample sizes and rounding only | 6/8 | 5/8 | No |
| Unique-count rule | 8/8 | No pair supplied | No |
| Check all three claims together against the records | 8/8 | 8/8 | Yes |

None of the methods rejected a feasible case. The sample-size check chooses the largest A and smallest B counts that fit the printed rates. That policy can produce counts the records rule out. For example, 8,005 successes in A would print as 80.0% but exceed the maximum in either new export.

**Why does the unique-count rule find 8/8 conflicts yet supply no pairs?** It returns only a decision. After the separate checks pass, it compares exact rates only if each group's records and printed percentage leave exactly one possible success count. Otherwise it leaves the caption possible. All eight original conflicts have a single matching count per group. Both groups in the additional 80.0% pair admit several counts, so only the joint check distinguishes those exports.

Among the **eight feasible captions**, both counts are unique in just **2/8** cases before checking the ranking. Requiring A > B leaves exactly one supporting pair in **8/8**. For example, if each group of 3,000 can have 2,399 or 2,400 successes, only (2,400, 2,399) puts A ahead. [Reproduce the 2/8 and 8/8 results](EVALUATION.md#reproduce-the-unique-count-comparison).

The [reference calculation](claim_verifier/controls.py) independently enumerates attainable pairs. The [CSV notebook](CSV-to-Caption.ipynb) recreates all 18 cases as temporary files and checks both the verdict and the action. These synthetic cases overlap with Demo 6 and stay outside the [planned evaluation](EVALUATION.md). They measure neither the frequency of errors in papers nor the effect on users.

### Why the denominator and precision matter

A [GRIM-style check](https://lhdjung.github.io/scrutiny/reference/grim.html) asks whether an integer count can produce a printed value. The joint check also restricts counts to the available evidence and requires one pair to satisfy the ranking and both rates. Direct bounds already settle which strict rankings are possible under the free-outcome assumption.

Take 200 successes, 49 misses and one unknown. Double all three counts for a second batch. Both ranges are 80–80.4%. The first batch allows 200 or 201 successes. The second allows 400, 401 or 402. Only the second can produce **80.2%** (401/500).

| Printed claim | 250 jobs | 500 jobs |
| --- | --- | --- |
| 80% | All | All |
| 80.0% | Some | Some |
| 80.2% | None | Some |

## Same IDs, different runs

Two runs use the same IDs and the same 100 ms deadline. In the first, A finishes at 100 ms and B at 101 ms. In the second, the times are reversed. Calculating the rates correctly from the wrong log reverses the conclusion. [Try swapping the logs](https://tuanminhpham.github.io/research-claim-verifier/?example=runs&run=run-01&log=run-02), then choose **Attach matching log**.

The [two submission lists and two logs](examples/runs/) each contain jobs A:1 and B:1. The figure identifies the expected run independently of the log. Each job counts as on time if its elapsed time is **at most 100 ms**.

| Figure expects | Attached log | A / B elapsed | Claim A > B |
| --- | --- | --- | --- |
| Run 01 | [Run 01](https://tuanminhpham.github.io/research-claim-verifier/?example=runs&run=run-01&log=run-01) | 100 / 101 ms | Supported |
| Run 01 | [Run 02](https://tuanminhpham.github.io/research-claim-verifier/?example=runs&run=run-01&log=run-02) | 101 / 100 ms | Withheld · wrong run |
| Run 02 | [Run 01](https://tuanminhpham.github.io/research-claim-verifier/?example=runs&run=run-02&log=run-01) | 100 / 101 ms | Withheld · wrong run |
| Run 02 | [Run 02](https://tuanminhpham.github.io/research-claim-verifier/?example=runs&run=run-02&log=run-02) | 101 / 100 ms | Contradicted |

**Shared links.** Use `run` for the figure and `log` for the attached file. The field `run_id` belongs in CSV files and `--run-id` belongs on the command line. A [misspelled replay link](https://tuanminhpham.github.io/research-claim-verifier/?example=runs&run_id=run-02&log=run-01) must withhold the ranking. Each demo rejects unknown keys, repeated settings and parameters for other examples. Share the URL as generated, without tracking parameters. The browser uses a fixed 180 s cutoff for SUMO. Use the SUMO command below for other cutoffs.

### Reproduce the swap

From the repository root, ask Python to check the run named in the figure. This command deliberately exits with status 2 and prints no ranking.

```bash
python -m claim_verifier examples/runs/run-01-submitted.csv examples/runs/run-02-completed.csv --run-id run-01 --deadline 100
```

```text
examples/runs/run-02-completed.csv:2: Run ID mismatch: expected 'run-01', found 'run-02'. Supply the original file for 'run-01'.
```

Keep the figure and deadline fixed. Retrieve the original log for that run.

```bash
python -m claim_verifier examples/runs/run-01-submitted.csv examples/runs/run-01-completed.csv --run-id run-01 --deadline 100
```

> **Corrected caption**
>
> In run-01, A met the 100 ms deadline on 1 of 1 jobs. B met it on 0 of 1 jobs.

The [four audit reports](examples/runs/decisions.json) give the replay links, commands, input checksums and decisions. A mismatch leaves both `audit` and `caption` null. The [regression tests](tests/test_runs.py) also reproduce both opposite winners when the run labels are deliberately ignored. One job per scheduler illustrates a data mix-up. It cannot establish general performance.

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

### Check a shared deadline

[Open the 110 ms link](https://tuanminhpham.github.io/research-claim-verifier/?example=roster&source=register&timeouts=20&deadline=110). The fourth demo supports only `100` and `105` ms. An omitted deadline defaults to 100 ms. A supplied value that is unsupported, empty or repeated stays visible for inspection. The page withholds rates and ranking and disables download until you select a valid setting. Changing only the submission list or timeout file cannot clear a deadline error.

Choose **105 ms** to see a separate warning about the 100 ms timeout file, or **100 ms** to use that evidence. The CLI accepts other valid times when the evidence applies at that deadline.

### Reproduce the input errors

All three commands exit with status 2 and print no ranking. The first exposes 20 missing IDs. The second rejects the 100 ms evidence at 105 ms. The third blocks the copied file from verifying itself.

```bash
python -m claim_verifier examples/copied.csv examples/completed.csv --register examples/submitted.csv
python -m claim_verifier examples/submitted.csv examples/completed.csv --timeouts examples/timeouts.csv --deadline 105
python -m claim_verifier examples/copied.csv examples/completed.csv --register examples/copied.csv
```

Both CSV commands reject a roster reused as its own register through a relative path, a symbolic link or a hard link. The Python audit functions also reject the same iterable in both roles. Independently collected lists may legitimately contain identical bytes. A separate copy of an incomplete list can still fool the check. Verify the origin of each source.

In the fourth demo, choosing the original register as the roster defines the population directly. The JSON then shows `reference: null` because no second list was checked.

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

### How much do the assumptions matter?

[Section 3 of the notebook](ANET_Claim_Audit_SUMO.ipynb) also tests a hypothetical restriction. If arrivals had to follow schedule order, only two of the 64 assignments would remain and both would favour A. The recorded trips do not establish this restriction. The original verdict stays open.

**A separate warning exercise.** Section 5 uses 48 synthetic cases derived from 16 toy runs. A warning is appropriate when the evidence contradicts the strict claim or leaves it unresolved. The reference enumerates the possibilities for each case.

| Warning method | Warnings when needed | False alarms on supported claims |
| --- | ---: | ---: |
| Warn about any gap or failure of A to lead in the log | 32/32 | 8/16 |
| Warn unless A’s lower bound exceeds B’s upper bound | 32/32 | 0/16 |

The eight false alarms occur where A’s known successes already secure a lead despite missing records. These deliberately chosen examples are separate from the traffic data and any future evaluation.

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

An AI-assisted analysis asks whether A finishes a strictly larger share of jobs within 100 ms than B. Its two original tests pass. The tests use a small fixed example and an empty input. Neither checks whether the experimental log includes every submission.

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

In the middle case, the JSON audit preserves **80 logged completions**, **5 recovered successes**, **6 recovered misses**, **0 confirmed timeouts** and **9 unknown outcomes** for A. A recovered deadline miss alone gives no evidence about whether the job completed later. In the job map, `W` and `L` come from the log, `R` and `M` from recovery, and `?` marks an unresolved job.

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

### Use each option once

All five Python commands use [the same argument checks](claim_verifier/cli.py). Write the full option name. A repeated option stops the command with exit status **2**, a diagnostic on standard error and no report on standard output. This applies even to identical values, in either order and when mixing `--name value` with `--name=value` for single values. Supply both percentages together after one `--rates`.

For example, this command intentionally fails before the verifier chooses a case.

```bash
python -m claim_verifier.joint --mode advanced --unknown 3 --unknown=4
```

Run the [two cases separately](#reproduce-the-joint-check). With three unknowns the answer is 0 of 1,024 assignments. With four it is 7 of 2,048. The same rule prevents a second `--deadline`, `--run-id` or `--register` from silently changing a CSV review. To diagnose a failed replay, compare the options with the original protocol and remove the duplicate before trying again.

### How percentages are rounded

The general audit (`python -m claim_verifier`) prints completed-only rates and both bounds to two decimal places. It rounds exact fractions once, with ties to even. For 23 successes in 160 jobs, 14.375% displays as **14.38%**. For 1 in 160, 0.625% displays as **0.62%**. Rankings always use unrounded fractions. The Python `on_time` convenience function returns floating-point percentages.

The caption checker uses the precision of each printed rate, including trailing zeros. At one decimal place, **1,607/2,000 = 80.35%** falls exactly halfway between 80.3% and 80.4%. The last digit of **80.4%** is even. Converting to a binary float first can put the value just below the midpoint and produce 80.3%.

**Check the figure before judging the caption.** Use the original plotting code and precision at [each relevant rounding boundary](EVALUATION.md#check-the-figure-before-scoring). If the rounding rule is unknown or the outputs disagree, withhold the verdict until you resolve the discrepancy. This is a manual check. The prototype cannot infer the source formatter from a printed rate.

For example, A met 1,607 of 2,000 deadlines and B met 1,606 of 2,000. All outcomes are known. Under the exact ties-to-even rule, changing only A’s printed rate changes the decision on the full caption. A still leads in both checks.

```python
from claim_verifier.joint import check_caption

a, b = (2000, 1607, 0), (2000, 1606, 0)
for printed in ("80.3", "80.4"):
    result = check_caption(a, b, printed, "80.3")
    print(printed, result["ranking"], result["joint"], result["witness"])
# 80.3 all none None
# 80.4 all all [1607, 1606]
```

The [CSV regression test](tests/test_caption.py) checks that the correction changes only A’s rate and preserves the lead and B’s 80.3%. The [browser tests](tests/test_joint.mjs) check both tie directions and preserve 80.35% at two decimal places.

### Supply your own records

Provide UTF-8 CSVs with the exact headers below. Each pair of algorithm and request ID identifies one submission. IDs in CSV files are case-sensitive strings, so `001` and `1` identify different requests.

| Input | Header | Meaning |
| --- | --- | --- |
| [Submitted](examples/submitted.csv) | `algorithm,request_id` | Proposed roster of **all** eligible jobs. Required. |
| [Completed](examples/completed.csv) | `algorithm,request_id,elapsed_ms` | One row per observed completion, including late ones. Required. |
| [Timeouts](examples/timeouts.csv) | `algorithm,request_id,deadline_ms` | Independently confirmed misses at this deadline with no completion row. Optional. |
| `--register` | `algorithm,request_id` | Authoritative list of expected submissions, independent of the completion log. Optional. |

**Checking the run.** Add a leading `run_id` column to **every** CSV and specify the expected ID with `--run-id`. For example, the completion header becomes `run_id,algorithm,request_id,elapsed_ms`. Use the ID recorded independently in the figure’s protocol. Each row must match exactly, including register and timeout rows. Tagged files require the flag. Without it the original untagged format still works and no run check takes place. Never relabel records to make them pass.

Elapsed times and deadlines accept finite, nonnegative ASCII decimal numbers, optionally in scientific notation. Blank values, underscores such as `1__00` and surrounding whitespace are rejected.

**Migrating existing timeout files.** Two-column timeout files and Python pairs are no longer accepted. Add the deadline at which each miss was actually confirmed. For example, `A,81,100` records a miss at 100 ms. If you cannot verify the original deadline, leave the outcome unknown. Never relabel a timeout to match a new audit.

**Python ID contract.** Use only strings or only integers across all groups, roster, register, completions and timeout records in an audit. The Python API rejects a mixture such as `1` and `"1"` before it can create a false lead. Reconcile those IDs at the source. CSV IDs remain text. The same ID may appear once for A and once for B in the roster. See the [identity tests](tests/test_ids.py).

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

For an algorithm with **N** submitted jobs, **S** confirmed on-time jobs and **U** unknown outcomes, the on-time fraction lies in **[S/N, (S + U)/N]**. The Python implementation compares exact fractions and allows unequal group sizes. The bounds assume that unknown outcomes can vary freely. If shared constraints restrict the possible assignments, check those constraints separately before interpreting the result.

- `compare` returns the guaranteed winner, `TIE` for certain equality or `UNDETERMINED` when more than one ranking remains possible.
- `verdict` checks the strict claim that the left rate exceeds the right. It returns `SUPPORTED` if the left lower bound exceeds the right upper bound, `CONTRADICTED` if the left upper bound is at most the right lower bound, and `INSUFFICIENT_EVIDENCE` otherwise.

These are bounds for the observed batch. They quantify missing outcomes. They do not provide confidence intervals or evidence of superiority on future workloads.

## Reproduce the checks

```bash
python -m unittest discover -s tests -v
python tests/replay_notebook.py
```

The **102 Python tests** include [repeated options on all five commands](tests/test_repeated_options.py), [source identity checks](tests/test_cli.py), [CSV decisions](tests/test_caption.py), [matched controls](tests/test_controls.py), [run IDs](tests/test_runs.py), [ID types](tests/test_ids.py), [SUMO cutoffs](tests/test_sumo.py) and [audit invariants](tests/test_verifier.py). The [joint tests](tests/test_joint.py) include 9,025 comparisons with independent enumeration, the [80.35% rounding boundary](#how-percentages-are-rounded), unequal groups and a shared constraint. The replay script runs the 27 code cells in the four notebooks and checks every output against the stored result.

For the exhaustive check, each algorithm receives three jobs. Each job can be on time, late, timed out or unknown. For all **4⁶ = 4,096** inputs a separate reference implementation tries every success/failure assignment for the unknown jobs. The edge notebook checks the ranking. The Python suite and browser demo also check the strict claim. This finite exercise tests the logic on small batches. It does not estimate the frequency of errors in published studies.

With Node.js 22.7+ and Python on your path, run the [demo tests](tests/test_demo.mjs). They compare all 21 timeout settings with Python, repeat the 4,096-case check, and independently enumerate outcomes for all 729 SUMO control settings and all 12 ways to choose the number of successes among 11 jobs. The 729 settings allow each of six trips to be unknown, on time or missed. The 64 complete assignments allow only the last two choices. The tests also compare all **eight** source and deadline settings against the Python audit and the four CSVs, then reproduce the four published JSON summaries. They reject malformed replay links and run [all four figure/log pairings](tests/test_runs.mjs) against the Python CLI, checking the saved reports and SHA-256 digests.

[Joint demo tests](tests/test_joint.mjs) compare every tile and verdict with exact Python results across 70 settings. These cover 22 sample sizes at three precisions near 100%, two equal-group examples at 80.0% and all 3,072 assignments in the two unequal-group exports. [Replay tests](tests/test_params.mjs) cover all six example URLs. [Page tests](tests/test_page.mjs) exercise the controls, invalid inputs, recovery fields and JSON downloads using a small DOM substitute in Node.

```bash
node tests/test_demo.mjs
```

To serve the static demo locally, run the command below and open [http://localhost:8000/](http://localhost:8000/).

```bash
python -m http.server 8000 --bind 127.0.0.1 --directory docs
```

## Evaluation on unseen records

The [study plan](EVALUATION.md) covers four new export readers, recorded protocol approval and tracing each claim to source rows and rules. The following checks are planned. Both scored sets exclude demos, public controls, teaching examples and pilot records.

| Check | What will count as evidence? |
| --- | --- |
| [16 new runs, 48 reviews](EVALUATION.md#application-cases) | PTIT will generate edge, timed training, ns-3 and SUMO runs. Each format needs two wins per side. One masked copy preserves the winner and another leaves A’s lead unresolved. We will report [decision changes](EVALUATION.md#when-does-the-joint-check-change-the-decision), including zero. |
| [Eight blind cases](EVALUATION.md#blind-challenge) | Two reviewers will independently check one pair per format from raw files to report. Four captions require revision and four require more evidence. |
| [Four clean replays](EVALUATION.md#verify-the-readers-and-approval-step) | A second reviewer will use separate data on a clean installation. Each reader must retain a fully supported caption and trace all three claims. These replays stay outside both scored sets. |

**Which errors survive a program’s own tests?** We plan [56 model calls](EVALUATION.md#keep-generated-captions-separate) without retries. Eight will request code and tests with the denominator either explicit or implicit. The other 48 will review fixed captions directly. Each passing program will run locally on 12 unseen views, producing up to 96 outputs across all programs.

For each prompt, we will [compare the same scorable captions](EVALUATION.md#compare-whole-captions) using separate checks, the unique-count rule and the joint check. We will count the conflicts each simpler method missed, how many the joint check caught and any extra false alarms. The [scoring rules](EVALUATION.md#decide-which-outputs-can-be-scored) cover B leading A, ties and missing outputs. We will also report how often the verifier flags unsupported claims and preserves supported ones.

**[Two field pilots](EVALUATION.md#field-pilots).** Two researchers per group have confirmed participation. Neither pilot has started. Each group will check one AI-assisted caption. Spark measures time from job submission. NetLogo counts simulation steps per scheduled run. We will record help with data preparation separately from the [user trial](EVALUATION.md#record-a-user-trial), which tests whether participants can edit a caption, explain a conflict and identify missing evidence without help.

A false guarantee, a missed joint conflict or an invalid supporting pair [blocks version 1.0](EVALUATION.md#release-decisions) even if the aggregate score meets its target.

## Scope and provenance

All six browser examples use teaching data. The joint example generates its groups from the selected settings. Each download includes a replay URL, a demo revision (`rcv-demo-7` for examples 4 and 6 and `rcv-demo-5` for the other four), a run identifier and SHA-256 checksums of the relevant example files. The SUMO digest covers the embedded fixture in `docs/cases.js`. The joint digest covers the generator in `docs/joint.js`. The SUMO report links to the upstream files at a fixed commit. For examples without a run column, the run identifier labels the fixture. Only the swapped-run example checks per-row run tags. The live site can change, so keep the JSON and the repository revision with your results.

Run the [edge](Edge-Denominator-Audit.ipynb), [SUMO](ANET_Claim_Audit_SUMO.ipynb), [joint caption](Joint-Caption-Consistency.ipynb) and [CSV review](CSV-to-Caption.ipynb) notebooks from the same checkout. Record the revision with `git rev-parse HEAD`.

The [Python verifier](claim_verifier/) checks a supplied roster and evidence. A researcher must establish the population, identifiers, deadline and observation window independently. The register check detects missing or extra IDs. It is required for the CSV caption review and optional in the general audit. Two lists copied from one incomplete log could still agree. Matching run IDs cannot detect files that have been mislabeled. The verifier cannot establish source independence or verify the origin of a recorded deadline.

The edge records are synthetic. The 48 masking examples in the SUMO notebook are teaching exercises built from 16 toy runs. They are separate from any future held-out evaluation. The SUMO grouping and caption are our illustration. The upstream test intentionally samples records.

We used AI assistance to develop the examples, code and documentation. The [edge notebook](Edge-Denominator-Audit.ipynb) preserves the original AI-generated function and its two tests.

**Project:** [ANET Lab](https://anet-lab.github.io/), Posts and Telecommunications Institute of Technology (PTIT), Vietnam. Project lead: Tuan-Minh Pham.

**Licensing:** Software, including notebook code, uses the [MIT License](LICENSE). Original explanatory text and notebook prose are available under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Our synthetic example data are dedicated to the public domain under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). The linked Eclipse SUMO files retain their upstream licensing.
