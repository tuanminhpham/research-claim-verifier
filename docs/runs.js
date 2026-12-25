// The log is chosen independently of the run named in the figure's protocol.
// tests/test_runs.mjs verifies the four pairings against the actual CSVs and CLI.
import {bounds, decide} from "./verifier.js";
import {provenance} from "./provenance.js";

export const runIds = ["run-01", "run-02"];
const elapsed = {"run-01": [100, 101], "run-02": [101, 100]};
const deadline = 100;

export function runOptions(params) {
  function read(key, fallback) {
    const values = params.getAll(key);
    if (!values.length) return fallback;
    if (values.length === 1 && runIds.includes(values[0])) return values[0];
    throw new RangeError("Choose one run-01 or run-02 value for " + key + ".");
  }
  if (params.has("deadline") && (params.getAll("deadline").length !== 1 ||
      params.get("deadline") !== String(deadline))) {
    throw new RangeError("This example uses a fixed deadline of 100 ms.");
  }
  return {run: read("run", "run-01"), log: read("log", "run-02")};
}

export function runReport({run, log}) {
  if (!runIds.includes(run) || !runIds.includes(log)) throw new RangeError("Unknown run");
  const submitted = "examples/runs/" + run + "-submitted.csv";
  const completed = "examples/runs/" + log + "-completed.csv";
  const jobs = ["A", "B"].map((algorithm, i) => ({
    algorithm, request_id: "1", run_id: log, elapsed_ms: elapsed[log][i]
  }));
  const matches = jobs.every(job => job.run_id === run);
  const command = "python -m claim_verifier " + submitted + " " + completed +
    " --run-id " + run + " --deadline " + deadline;
  const report = {
    ...provenance(run, [submitted, completed]),
    experiment: "Two synthetic runs with the same IDs and opposite winners",
    claimText: "A met a larger share of deadlines than B in " + run + ".",
    inclusiveDeadlineMs: deadline, logRunId: log, jobs,
    sourceCheck: matches ? "PASSED" : "WITHHELD",
    issues: matches ? [] : ["RUN_ID_MISMATCH"],
    replay: "https://tuanminhpham.github.io/research-claim-verifier/?" +
      new URLSearchParams({example: "runs", run, log}),
    command, audit: null, caption: null, nextStep: null
  };
  if (!matches) {
    report.reviewNote = "The figure calls for " + run + ", but the completion log belongs to " +
      log + ". Matching job IDs and deadlines cannot establish which run produced the figure.";
    report.nextStep = "Withhold the comparison until the original " + run + " log is attached.";
    return report;
  }

  const [a, b] = jobs.map(job => bounds([job.elapsed_ms <= deadline ? "W" : "L"]));
  report.audit = {a, b, ...decide(a, b)};
  report.reviewNote = "Both records match " + run + ". A job finishing at exactly 100 ms counts as on time.";
  const winner = report.audit.rank;
  const other = winner === "A" ? "B" : "A";
  report.caption = "In " + run + ", " + winner + " met the 100 ms deadline on 1 of 1 jobs. " +
    other + " met it on 0 of 1 jobs.";
  return report;
}
