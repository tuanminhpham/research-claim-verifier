# Evaluating a caption checker on unseen records

**Study plan.** The [prototype](README.md) runs the public examples today. The four study-specific export readers, protocol approval step and full tracing of claims to source rows are planned work. Neither field pilot has started. There are no user trial or held-out scores to report.

The question is whether checking a ranking and two rounded rates together helps authors decide what to retain, when to revise a caption and which records could settle an open question.

| Evidence | Unit of analysis | What to report |
| --- | --- | --- |
| Public examples | Eight matched pairs and one additional pair | Reproduction and regression checks, separately for each set |
| Application cases | 16 source runs, three views per run | 48 reviews grouped by source run |
| Blind challenge | Four new synthetic pairs, one per format | Eight complete workflow results |
| Field pilots | One caption per group | Two decisions on real exports, including unchanged decisions |
| Usability trial | Individual researchers from both groups | Unaided edits and decisions on fresh cases |

Publish and freeze the protocol, formats, scoring rules and exclusions before testing. Keep the six demos, all variants, public controls, the 48 synthetic teaching cases, tutorial exercises and pilot data out of both scored datasets. Preserve the original results if a repair changes the output.

## Keep the matched controls separate

Run `python -m claim_verifier.controls --advanced`. The [eight pairs](examples/matched-controls.json) each contain one impossible caption and one possible caption. Every clause is individually possible. Check for eight detected conflicts, no rejected feasible captions and a valid supporting pair for each feasible case. Replaying the same 16 cases through the [CSV workflow](CSV-to-Caption.ipynb) adds no independent cases.

In the [additional 80.0% pair](examples/advanced-80.json), each group has several attainable counts matching its printed rate. A rule that compares only unique counts catches every original conflict but cannot distinguish these exports. Reproduce both [Demo 6 decisions](README.md#unequal-groups-at-800) separately.

| Unknown outcomes in A | Assignments supporting the full caption | Expected result |
| ---: | ---: | --- |
| 3 | 0 of 1,024 | Revise. Even A’s largest matching rate falls short of B’s smallest. |
| 4 | 7 of 2,048 | Seek evidence. All seven assignments give the same pair of counts (7,998 and 2,400). |

These are counts of possibilities. The second export omits a miss recorded in the first. If both are available, retain the known miss. Do not count the two exports as independent research runs.

## Freeze the inputs

For each case record the code revision, file digests, inclusion rule, independently sourced register, expected run, clock origin and unit, observation window, deadline, rounding convention and assumptions about unknown outcomes. Record who approved them. A matching list of IDs cannot establish source independence.

### Check the figure before scoring

Rank the exact fractions. For this study, round each percentage once to one decimal place, with [ties to even](README.md#how-percentages-are-rounded). Verify the figure’s formatting separately before interpreting a verdict.

1. For each group, use its actual denominator and the range of attainable success counts. At each rounding boundary in that range, test the exact tie and the nearest count on either side wherever attainable. Also replay the original numerator and denominator used to plot the figure.
2. Replay those counts through the original calculation and formatter at the figure’s precision. Compare the output with exact arithmetic. Record the tool version, counts, denominator, precision, expected text and actual text. Keep the original export.
3. **Withhold the verdict** if the rule is unknown or any output differs. Resolve the discrepancy and repeat the check before scoring. A formatting difference alone cannot establish that the scientific claim is false. The current prototype relies on the reviewer to perform this step.

Passing a single tie check is insufficient. At one decimal place, 9/400 (2.25%) rounds down to 2.2% and 11/400 (2.75%) rounds up to 2.8%. A formatter can pass both and still print 80.3% for 1,607/2,000 (80.35%) after a floating-point conversion. The exact result is **80.4%**.

The [joint regression](tests/test_joint.py) holds B at 1,606/2,000 (80.3%). A leads by one job regardless of how the figure displays the rates. Under the confirmed rule, only 80.4% for A supports the full caption at one decimal place. The [CSV check](tests/test_caption.py) verifies the correction and the [browser check](tests/test_joint.mjs) verifies the display. These public checks stay outside the scored sets.

### Verify the readers and approval step

1. **20 reader checks.** Freeze one export template each for edge jobs, time-limited machine learning trials, ns-3 packets and SUMO trips. Per format, accept one valid bundle and reject four single changes with a specific reason. Remove a required roster ID while keeping the independent register intact, change a timeout deadline, swap in a different run, or change the clock origin. This gives four acceptances and 16 refusals. An absent outcome for a registered ID may simply be unknown.
2. **Two approval checks.** Stop once for missing protocol approval and once for an unresolved dependency among outcomes. For example, fixing four successes among six unknown jobs in the 3,000-job example leaves 15 assignments and no solution. Do not apply the free-outcome rule under that constraint.
3. **Four independent replays.** A second reviewer installs the frozen revision in a clean environment and reproduces one report per format. Trace every retained or edited clause to input rows and the rule applied.

Run [file identity](tests/test_cli.py) and [command-line](tests/test_repeated_options.py) regressions separately. A roster reused as its own register, including a link to the same file, must fail. A separate copy still needs a provenance check. Repeated options must fail in either order before reading records or printing a verdict. These regressions do not inflate the 20 reader checks.

## Build two disjoint evaluation sets

### Application cases

**Select runs before seeing verifier output.** The evaluation lead fixes the candidate and replacement order separately for each export format and original winner. Take the first two eligible A wins and the first two eligible B wins in each format. Determine the winner from the complete records using exact rates.

1. Check eligibility from the source data. A complete run must permit two masked copies. Keep the register intact and hide the same number of outcomes in A across both copies, and likewise in B. Vary which IDs are hidden. Set the masking rule and how to choose among valid masks in advance.
2. In the first copy, every admissible completion must preserve the original strict winner. In the second, at least one completion must allow A > B and another must allow A ≤ B. If B can win or tie but A can never win, the claim A > B is already false.
3. Record each exclusion, its reason and the next candidate in the same format and winner group. Report any shortfall. Never replace a run because the methods agree or because no conflict occurs.
4. Relabel IDs separately in each copy, preserve joins within it and conceal the mapping. Freeze the selected runs and masks before comparing methods.

**Example with one hidden result per side.** If A scores 4/4 and B scores 0/4, A still has at least 3/4 and B at most 1/4. This mask size cannot produce an unresolved view. With A at 3/4 and B at 2/4, hiding an A miss and a B success preserves A’s lead. Hiding an A success and a B miss instead lets each side have two or three successes. Both A > B and a tie are possible. These examples illustrate selection and stay outside the scored sets.

Review the strict claim A > B and the two logged percentages printed to one decimal place. Compare all methods on the same caption and evidence. The 16 originals and 32 masked copies give 48 reviews. Analyze paired differences within the **16 source runs**.

### Blind challenge

After freezing the readers, verifier and report code, a case designer generates four private pairs with fresh counts. In each pair, the two printed rates are equal, both groups admit several matching counts and each individual clause is possible. One full caption is impossible and one is possible but unverified.

Run all eight raw input bundles through the ordinary command, including protocol approval, the format reader, record matching, joint checking and report generation. A call to the count function alone cannot pass this test. Score these eight cases separately from the 48 application reviews.

### Independent reference

The case designer shuffles the bundles and withholds the generator keys, pair labels and expected answers. With one pair per format, the format itself may suggest which cases belong together. Require a separate calculation for every case.

Two reviewers work independently from raw files without the reader or decision functions under test. Each records the attainable counts, the calculation, the verdicts and a supporting pair or reason for rejection. Lock these records before sharing either reviewer's work, the key or tool output. Lock all 32 masked reviews before either reviewer sees the originals. Apply the same independent process to all eight challenge cases.

Report initial agreement. Resolve differences by separate exact enumeration of attainable counts. Check each supporting pair against the records, the exact ranking and both printed rates.

## Score the same caption on the same evidence

Apply the five comparisons below to both sets. Record what each method can establish, including any missing or invalid supporting pair.

| Method | Question |
| --- | --- |
| Exact rate bounds | Is a strict lead guaranteed, possible or impossible? |
| Separate checks | Can each clause hold individually, with a compatible printed order? |
| Sample sizes and rounding | Do the extreme counts allowed by rounding alone also fit the evidence? |
| Unique-count rule | Does comparing the exact rates only when both counts are unique detect the conflict? |
| Joint check | Does one attainable pair satisfy all three clauses? Which counts support it or why is it impossible? |

A full review labels each of the three clauses and their conjunction as true in all, some or no admissible completions. It supplies a valid pair whenever the full caption is possible. Retain guaranteed clauses, revise impossible claims and seek missing evidence for possible but unverified claims. If the missing records cannot be recovered, keep the original claim unverified and use the supported wording in [`revised_caption`](README.md#from-csv-to-a-corrected-caption). Count incorrect additions and supported facts dropped during editing.

| Frozen study measure | Target |
| --- | --- |
| Application rankings | 48/48 correct, including 16 unresolved |
| Application full reviews | At least 44/48 correct, at most one false endorsement and one false alarm |
| Blind challenge | 8/8 correct count sets, full reviews, actions and links to rows and rules. Revise four captions and recommend evidence recovery for four. |
| Both sets | No missed joint conflicts or invalid supporting pairs. Crashes and unjustified refusals count as failures. |

A false endorsement calls an unsupported claim guaranteed. A false alarm challenges a guaranteed claim. Apply the targets to the frozen results and keep the [release decision](#release-decisions) separate.

### When does the joint check change the decision?

Score all 48 views. Only **16 unresolved views** can reveal a conflict missed by separate checks. In the other 32, either A’s lead is guaranteed for every attainable pair or the lead already fails on its own. This reasoning assumes the unknown outcomes can vary freely.

| Report | How to count |
| --- | --- |
| Separate checks passed | Among the 16 unresolved views, count those where each clause is possible on its own and A’s printed rate is at least B’s. |
| Conflicts missed by separate checks | Among the views that pass, count those for which the independent reference finds no pair satisfying all three clauses together. |
| Detection rate | Divide the number of those conflicts found by the verifier by the number established by the reference. If the reference finds zero, report zero conflicts and leave the rate undefined. |
| Changes in action | For the same views, tabulate the action recommended by separate checks against the action recommended by joint checking. Include unchanged decisions and identify changes supported by the reference. |

Report equal printed rates separately. Within them, show how many views have unequal denominators **and** several matching counts on each side, how many contain a conflict and how often the decision changes. Keep conflicts with unique matching counts in the overall totals. Never pool the synthetic challenge or public controls with these counts. The selected runs cannot estimate the prevalence of errors in published work.

## Keep generated captions separate

Freeze the model, token limits, inputs and scoring first. The cap is 56 model calls with no replacement attempts.

- **Eight generations.** Use two fresh sessions per format with identical data, register and test requests. Only one prompt specifies the denominator. Keep each first program, tests and caption template, including failures. Record executability, jobs counted, self-test results, abstentions and unscorable outputs. Report how many pass their own tests out of eight.
- **48 direct reviews.** Ask the model to assess each application caption once. Exclude the blind challenge.
- **Local reuse.** Freeze passing programs and run each on its format's 12 unseen cases. This yields at most 96 outputs with no additional model calls. Retain program and run IDs. Report missing outputs, failures, warnings on unsupported claims and false alarms on supported claims by prompt. Leave rates with zero denominators undefined.

Report the four prompt comparisons as exploratory. Keep direct reviews and program outputs separate from one another and from the verifier's scores.

## Field pilots

Four researchers have confirmed participation, two from each group. Both groups have access to an independent run register and outcome logs. Each group will check one AI-assisted caption. Neither pilot has started.

**One timed-trial reader for both pilots.** Before freezing the four formats, map sample Spark and NetLogo exports to the same timed-trial template used for machine learning trials. Keep one record per registered job or run, with its method, ID, clock origin, unit, observation window, outcome and links to the source rows. Preserve the original units. Keep pilot records separate from development and scoring.

Ask each group to export its own register and logs, match IDs and verify clock origins, units and observation windows. For each step record elapsed time, obstacles, requests for help and assistance received. Report preparation time separately from time spent running the check and interpreting the report. Include incomplete attempts.

Before comparing methods, test all three outcomes for each workflow with separate example records. Keep these mapping checks out of the 20 reader checks and the two pilot decisions.

| Workflow and unit | Success | Confirmed miss | Unknown |
| --- | --- | --- | --- |
| Spark training, bagging versus boosting. Count every submitted job per method. Start the clock at submission. | Valid output arrives at or before the preset deadline. | Elapsed time to valid output exceeds the deadline, or a timeout is confirmed at that deadline. | No valid output is recorded and the evidence cannot establish a miss. |
| NetLogo traffic, DQN versus SARSA. Count every scheduled run per method. Use ten consecutive, non-overlapping 5,000-step windows through step 50,000. | Mean traffic speed reaches the preset target in any window, even if later windows are missing. | All ten windows are observed and below target. | No observed window reaches the target and at least one window is missing or incomplete. |

Compare separate and joint checks on each original caption. Record the two denominators, matching count ranges, original and supported wording, action, source rows and rule. Report whether the action changed, including no change. Report how often each group admitted multiple counts and whether any joint conflict occurred. Do not create extra observations from simulation steps or Spark subtasks to force a rounding example. Use pilot feedback to improve the tutorial.

## Record a user trial

Use fresh figures and a frozen answer key. Plan for four researchers, two per group, within a range of three to five with both groups represented. Record participation and prior exposure separately from invitations. Each researcher first reviews a figure using their usual spreadsheet or Python workflow, takes the tutorial and uses the verifier on another figure. Alternate figure order. Record the tools used, elapsed time, retained findings and errors. This design measures usability and cannot isolate the effect of the tutorial.

Score edits and decisions separately. To pass, **at least three participants** must each make a correct edit and distinguish revision from recovery on two further unseen cases. All three tasks must be completed without staff help.

| Task | Evidence of success |
| --- | --- |
| Edit | Preserve all guaranteed findings and add no unsupported claim. |
| Revise | Explain why no admissible counts support the original caption. |
| Recover | Give a valid pair of counts and identify the records needed to verify it. |

Record an anonymous group code, date, revision, initial and final answers, help and unfinished tasks. Report invitations, starts, completions, withdrawals, assistance and per-task results. For the first attempt, divide the number passing **all three tasks unaided** by **everyone who started**, including those who stopped early. For example, if four start and three finish and pass unaided, the result is 3/4 and the count target is met.

If fewer than three pass unaided, revise the instructions and retest once on fresh cases. Publish the retest with its own denominator alongside the first attempt. Keep identities, source logs and correspondence private. Share only authorized, anonymized examples and feedback.

## Release decisions

Meeting the study targets alone does not authorize version 1.0. An unsupported clause or full caption marked guaranteed, a missed joint conflict or an invalid supporting pair blocks release, even if the aggregate study score passes.

Keep the frozen scores unchanged. After each repair a second team member must verify the regression test and replay the full workflow before the project lead approves release. Report original and corrected results separately. If release stays blocked, label the build experimental and publish reproducible examples, limitations, the tutorial and findings without disclosing private data.

### Maintaining the readers

The software maintainer will triage issues and document how to add a reader with a public example. If a reader needs more than 30 hours, the verification researcher will take on packaging or public regression tests and prepare fewer optional teaching examples. Preserve all four formats, the scored cases and the user trial. The evaluation lead keeps the private answer key separate from this work.

Archive the reproducible build, results and tutorial on Zenodo. Include the code revision, instructions for replay and known limitations. Use MIT for code, CC0 for original public example data and CC BY 4.0 for protocols, prompts, reports and tutorials. Respect third-party licenses and the pilot permissions above.
