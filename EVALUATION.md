# Evaluating a caption checker on unseen records

This is a proposed replication protocol. The [six demos](README.md), their variants, the 48 synthetic teaching cases, the eight matched pairs, the separate unequal-group pair below and any preliminary user sessions are excluded from the evaluation. This document reports no pilot measurements or held-out results.

## Keep the matched controls separate

The [eight pairs](examples/matched-controls.json) test one specific conflict. The same rounded rates and the same three individual labels can accompany opposite joint verdicts. Each pair includes one feasible and one infeasible caption. The 80.0% and 100.0% pairs also appear in Demo 6.

Run `python -m claim_verifier.controls`. The separate checks test a possible strict lead, the feasibility of each rate within its evidence and the order of the printed rates. The joint check must use one pair of counts. Independent enumeration supplies the reference verdict and all admissible witnesses. The test requires eight detected conflicts, zero rejected feasible captions and a valid pair for every feasible caption. Replaying the same 16 cases through [CSV](CSV-to-Caption.ipynb) checks integration and adds no independent cases.

The [unequal-group pair](examples/advanced-80.json) tests a limitation of those eight controls. Both groups admit several matching counts. Run `python -m claim_verifier.controls --advanced` and record the results separately for each set. Compare against two more methods. One ignores observations and uses only denominators and rounding. The other applies the separate checks and compares exact rates only when both admissible counts are unique. Check the first method’s proposed extreme counts against the records. It may classify a caption correctly while supplying an infeasible pair.

## Freeze the inputs

1. Record the code revision, input digests, independent roster, expected run, clock origin, observation window, deadline, inclusion rule and rounding convention before testing. Document whether unresolved outcomes can vary freely. If the protocol links unknown outcomes or leaves that assumption open, withhold the free-outcome check. Test that refusal separately from any score on valid inputs. For the 3,000-job teaching example, a counter fixing the six unknowns at four successes leaves 15 assignments and zero joint solutions.
2. For edge jobs, time-limited machine learning runs, ns-3 packets and SUMO trips, prepare a valid example and four copies with one change each. Check for a copied roster, wrong timeout deadline, swapped run and incompatible clock origin. Report acceptance of the four controls and reasons for all 16 expected refusals separately from caption scoring. The current prototype does not infer clock compatibility.
3. For each setting select four new complete runs, two favouring each side. For each run construct two masked copies with equal numbers hidden per group across copies. Change which IDs are hidden so one copy preserves the ranking verdict and one leaves it unresolved. Relabel IDs separately in each copy, retain joins within a copy and keep the mapping from reviewers. Keep masked and complete cases together when analysing uncertainty. There are 16 independent run units at most.

## Score the same caption on the same evidence

Use the strict claim A > B with the two logged rates at one decimal place. Two reviewers label all 32 masked cases independently before seeing the 16 complete cases or tool output. Lock those labels first. Report agreement before resolving disputes by an independent enumeration of attainable counts. Check every returned pair against the original evidence, ranking and both printed values.

| Comparison | Question |
| --- | --- |
| Warn for any gap or no observed A lead | How many supported claims trigger a warning? |
| Exact rate bounds | Does the strict ranking hold in all, some or no completions? |
| Separate integer and precision checks | Can each printed rate occur at the stated sample size, first without and then with evidence restrictions? |
| Joint check | Does one assignment satisfy all three clauses? Can the checker supply the counts or explain the conflict? |

Report equal printed rates separately. Count captions that are individually possible but jointly impossible. If there are none, publish zero cases and leave the detection rate undefined. Keep all 48 reviews paired by their 16 source runs. At a common precision, different feasible printed rates already imply an order under the same monotone rounding rule. Score each clause and the conjunction separately. A correct full review gets all four labels right and supplies a valid pair when possible. Record false endorsements, false alarms, unjustified refusals, crashes and uncertain claims reported as certain. For revisions, retain each guaranteed clause, flag unsupported additions and count how often a defensible clause was dropped. Report paired differences by run and publish individual counts. A balanced exercise cannot estimate error prevalence in papers.

## Keep generated captions separate

For each setting, compare two fresh model sessions with identical inputs, test requests, model version and call budget. Change only whether the prompt specifies the denominator. Save the first program, tests and caption template, including failures. For all eight first attempts, record executability, the population actually counted, whether the program passes its own tests and whether it withholds a claim when evidence is insufficient. Record unscorable outcomes and failures explicitly. Report the number passing their own tests out of eight. Run each passing program on 12 unseen cases, giving at most 96 captions. Programs and datasets recur across outputs. Keep program and run identifiers in the analysis. Track omitted outputs, errors and abstentions. Report warnings on unsupported captions and false alarms on supported captions as separate fractions for each prompt. If a denominator is zero, report the count and leave the rate undefined.

## Record a user trial

Score the wording and the next decision separately. Use unseen examples where a conservative edit can be similar despite different evidence. Freeze the answer key before the session.

| Task | Evidence of a correct answer |
| --- | --- |
| Edit the caption | Retain each guaranteed fact. Remove every unsupported assertion. |
| Decide whether the original can stand | Retain a guaranteed claim. If it is impossible, explain the conflict. If it remains possible, supply valid counts and identify which outcomes would need recovery before publication. |

Count each task correct without help, correct with help, incorrect or unfinished. Report the number invited, the number completing and the two separate success counts. Do not count a cautious edit alone as evidence of understanding.

For each session, record an anonymous group code, date, software revision, task, prior exposure, help received, initial answer, final answer, time, reproducible difficulty and any resulting change. Distinguish a guided walkthrough from a task completed without help. Keep private material out of the public repository and obtain permission before quoting or identifying participants.
