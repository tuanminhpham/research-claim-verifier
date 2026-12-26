# Evaluating a caption checker on unseen records

**Status: study plan.** This document describes how to test a workflow from source files to an author's decision. The [prototype](README.md) runs the public examples today. The four study-specific export templates, protocol approval step and full source tracing are planned work. We have no pilot, user trial or held-out scores to report.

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

In the [additional 80.0% pair](examples/advanced-80.json), each group has several attainable counts that match its printed rate. Compare the two exports independently. The export with three unresolved A outcomes requires revision. The one with four requires more evidence. Never discard a known miss when assessing a later export of the same run.

## Freeze the inputs

For each case record the code revision, file digests, inclusion rule, independently sourced register, expected run, clock origin and unit, observation window, deadline, rounding convention and assumptions about unknown outcomes. Record who approved them. A matching list of IDs cannot establish source independence.

1. **20 reader checks.** Freeze one export template each for edge jobs, time-limited machine learning trials, ns-3 packets and SUMO trips. Per format, accept one valid bundle and reject four single changes with a specific reason. Remove a required roster ID while keeping the independent register intact, change a timeout deadline, swap in a different run, or change the clock origin. This gives four acceptances and 16 refusals. An absent outcome for a registered ID may simply be unknown.
2. **Two approval checks.** Stop once for missing protocol approval and once for an unresolved dependency among outcomes. For example, fixing four successes among six unknown jobs in the 3,000-job example leaves 15 assignments and no solution. Do not apply the free-outcome rule under that constraint.
3. **Four independent replays.** A second reviewer installs the frozen revision in a clean environment and reproduces one report per format. Trace every retained or edited clause to input rows and the rule applied.

Run [file identity](tests/test_cli.py) and [command-line](tests/test_repeated_options.py) regressions separately. A roster reused as its own register, including a link to the same file, must fail. A separate copy still needs a provenance check. Repeated options must fail in either order before reading records or printing a verdict. These regressions do not inflate the 20 reader checks.

## Build two disjoint evaluation sets

### Application cases

Reserve four new complete runs per format, two favouring each side. For each run make two masked copies. Hide the same number of outcomes per group in the two copies, varying which IDs are hidden. One copy preserves the ranking and the other leaves it unresolved. Relabel IDs separately in each copy, preserve joins within it and conceal the mapping. Keep the register complete.

Review the strict claim A > B and the two logged percentages printed to one decimal place. Compare all methods on the same caption and evidence. The 16 originals and 32 masked copies give 48 reviews, with at most 16 independent run units. Analyse paired differences within runs.

### Blind challenge

After freezing the readers, verifier and report code, a case designer generates four private pairs with fresh counts. In each pair, the two printed rates are equal, both groups admit several matching counts and each individual clause is possible. One full caption is impossible and one is possible but unverified.

Run all eight raw input bundles through the ordinary command, including protocol approval, the format reader, record matching, joint checking and report generation. A call to the count function alone cannot pass this test. Keep the generator keys, pair membership and expected answers hidden during review. Score these eight cases separately from the 48 application reviews.

### Independent reference

The case designer randomizes the order. Two reviewers work independently from raw files, without using the reader or decision functions under test. Lock the 32 masked labels before either reviewer sees the complete records or tool output. Lock all eight challenge labels before revealing tool output or the answer key. Report initial agreement and resolve disagreements by separate exact enumeration of attainable counts. Check every supporting pair against the evidence, the exact ranking and both printed rates.

## Score the same caption on the same evidence

Apply the five comparisons below to both sets. Record what each method can establish, including any missing or invalid supporting pair.

| Method | Question |
| --- | --- |
| Exact rate bounds | Is a strict lead guaranteed, possible or impossible? |
| Separate checks | Can each clause hold individually, with a compatible printed order? |
| Sample sizes and rounding | Do the extreme counts allowed by rounding alone also fit the evidence? |
| Unique-count rule | Does comparing the exact rates only when both counts are unique detect the conflict? |
| Joint check | Does one attainable pair satisfy all three clauses? Which counts support it or why is it impossible? |

A full review labels each of the three clauses and their conjunction as true in all, some or no admissible completions. It supplies a valid pair whenever the full caption is possible. Retain guaranteed clauses, revise impossible claims and seek missing evidence for possible but unverified claims. Count incorrect additions and supported facts dropped during editing.

| Frozen study measure | Target |
| --- | --- |
| Application rankings | 48/48 correct, including 16 unresolved |
| Application full reviews | At least 44/48 correct, at most one false endorsement and one false alarm |
| Blind challenge | 8/8 correct count sets, full reviews, actions and links to rows and rules. Revise four captions and recommend evidence recovery for four. |
| Both sets | No missed joint conflicts or invalid supporting pairs. Crashes and unjustified refusals count as failures. |

A false endorsement calls an unsupported claim guaranteed. A false alarm challenges a guaranteed claim. Report equal printed rates separately. Count cases where each clause is possible but the full caption is impossible. If there are zero application conflicts, report zero and leave the detection rate undefined. These selected cases cannot estimate error prevalence in published work.

## Keep generated captions separate

Freeze the model, token limits, inputs and scoring first. The cap is 56 model calls with no replacement attempts.

- **Eight generations.** Use two fresh sessions per format with identical data, register and test requests. Only one prompt specifies the denominator. Keep each first program, tests and caption template, including failures. Record executability, jobs counted, self-test results, abstentions and unscorable outputs. Report how many pass their own tests out of eight.
- **48 direct reviews.** Ask the model to assess each application caption once. Exclude the blind challenge.
- **Local reuse.** Freeze passing programs and run each on its format's 12 unseen cases. This yields at most 96 outputs with no additional model calls. Retain program and run IDs. Report missing outputs, failures, warnings on unsupported claims and false alarms on supported claims by prompt. Leave rates with zero denominators undefined.

Report the four prompt comparisons as exploratory. Keep direct reviews and program outputs separate from one another and from the verifier's scores.

## Field pilots

Four researchers have confirmed participation, two from each group. The pilots have not started. For each group, check one AI-assisted caption against an independent run register and outcome logs. Use the same machine learning trial template with explicit clock units. Freeze the mapping from source records to success, confirmed miss or unknown before inspecting the comparison.

| Workflow | Denominator and event | Incomplete evidence |
| --- | --- | --- |
| Spark training, bagging versus boosting | All submitted jobs per method. Measure elapsed time from submission to valid output against a predeclared inclusive deadline. | Count confirmed timeouts at that deadline as misses. A missing completion alone is unresolved. |
| NetLogo traffic, DQN versus SARSA | All scheduled runs per method. Check a preset mean traffic speed in ten non-overlapping 5,000-step windows through step 50,000. | A qualifying window establishes success even if later records are missing. Require complete evidence of no qualifying window for a miss. Otherwise leave the run unresolved. |

Compare separate and joint checks on each original caption. Record the two denominators, matching count ranges, original and supported wording, action, source rows and rule. Report whether the action changed, including no change. Report how often each group admitted multiple counts and whether any joint conflict occurred. Do not create extra observations from simulation steps or Spark subtasks to force a rounding example. Use pilot feedback to improve the tutorial.

## Record a user trial

Use fresh figures and a frozen answer key. Plan for four researchers, two per group, within a range of three to five with both groups represented. Record participation and prior exposure separately from invitations. Each researcher first reviews a figure using their usual spreadsheet or Python workflow, takes the tutorial and uses the verifier on another figure. Alternate figure order. Record the tools used, elapsed time, retained findings and errors. This design measures usability and cannot isolate the effect of the tutorial.

Score edits and decisions separately. To pass, **at least three participants** must each make a correct edit and distinguish revision from recovery on two further unseen cases. All three tasks must be completed without staff help.

| Task | Evidence of success |
| --- | --- |
| Edit | Preserve all guaranteed findings and add no unsupported claim. |
| Revise | Explain why no admissible counts support the original caption. |
| Recover | Give a valid pair of counts and identify the records needed to verify it. |

Record anonymous group code, date, revision, initial and final answers, help, unfinished tasks and completions. Report both task scores and how many people passed all requirements. The target is unmet if fewer than three people pass. If missed, revise instructions and retest once with new cases. Keep and report both attempts. Share only authorized anonymized examples and feedback. Keep identities, source logs and correspondence private.

## Release decisions

Meeting the study targets alone does not authorize version 1.0. An unsupported clause or full caption marked guaranteed, a missed joint conflict or an invalid supporting pair blocks release, even if the aggregate study score passes.

Keep the frozen scores unchanged. After each repair a second team member must verify the regression test and replay the full workflow before the project lead approves release. Report original and corrected results separately. If release stays blocked, label the build experimental and publish reproducible examples, limitations, the tutorial and findings without disclosing private data.
