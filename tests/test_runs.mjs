// Compare the run selector, downloaded reports and the Python CLI on the same CSVs.
import {strict as assert} from "node:assert";
import {spawnSync} from "node:child_process";
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {provenance} from "../docs/provenance.js";
import {runIds, runOptions, runReport} from "../docs/runs.js";

const read = path => readFileSync(path, "utf8");
function checkInputs(report, paths, version = "rcv-demo-5") {
  assert.equal(report.demoVersion, version);
  assert.deepEqual(Object.keys(report.inputSha256).sort(), [...paths].sort());
  for (const path of paths) {
    assert.equal(report.inputSha256[path], createHash("sha256").update(readFileSync(path)).digest("hex"), path);
  }
}

checkInputs(provenance("probability_by_type-flow-0", ["docs/cases.js"]), ["docs/cases.js"]);
for (const report of JSON.parse(read("examples/roster-decisions.json"))) {
  assert.equal(report.runId, "edge-200");
  const paths = [report.roster, report.completions];
  if (report.reference) paths.push(report.reference);
  if (report.timeoutFile) paths.push(report.timeoutFile);
  checkInputs(report, paths, "rcv-demo-7");
}

assert.deepEqual(runIds, ["run-01", "run-02"]);
assert.deepEqual(runOptions(new URLSearchParams()), {run:"run-01", log:"run-02"});
const reports = [];
for (const run of runIds) for (const log of runIds) {
  const report = runReport({run, log});
  reports.push(report);
  const roster = "examples/runs/" + run + "-submitted.csv";
  const completed = "examples/runs/" + log + "-completed.csv";
  checkInputs(report, [roster, completed]);
  assert.equal(report.runId, run);
  assert.equal(report.logRunId, log);
  assert.equal(report.inclusiveDeadlineMs, 100);
  const query = new URL(report.replay).searchParams;
  assert.equal(query.get("example"), "runs");
  assert.deepEqual(runOptions(query), {run, log});
  assert.deepEqual(read(roster).trim().split("\n"), [
    "run_id,algorithm,request_id", run + ",A,1", run + ",B,1"
  ]);
  assert.deepEqual(read(completed).trim().split("\n"), [
    "run_id,algorithm,request_id,elapsed_ms",
    ...report.jobs.map(j => [j.run_id, j.algorithm, j.request_id, j.elapsed_ms].join(","))
  ]);

  const args = ["-m", "claim_verifier", roster, completed, "--run-id", run, "--deadline", "100"];
  assert.equal(report.command, "python " + args.join(" "));
  const cli = spawnSync(process.env.PYTHON || "python", args, {encoding:"utf8"});
  if (run !== log) {
    assert.equal(cli.status, 2);
    assert.match(cli.stderr, /Run ID mismatch/);
    assert.equal(cli.stdout, "");
    assert.equal(report.sourceCheck, "WITHHELD");
    assert.deepEqual(report.issues, ["RUN_ID_MISMATCH"]);
    assert.equal(report.audit, null);
    assert.equal(report.caption, null);
    assert.ok(report.nextStep.includes(run));
  } else {
    assert.equal(cli.status, 0, cli.stderr);
    assert.equal(report.sourceCheck, "PASSED");
    assert.equal(report.audit.rank, run === "run-01" ? "A" : "B");
    assert.ok(cli.stdout.includes("Ranking: " + report.audit.rank));
    assert.ok(cli.stdout.includes("Claim A > B: " + report.audit.claim));
    assert.ok(report.caption.includes(report.audit.rank + " met the 100 ms deadline"));
    assert.equal(report.nextStep, null);
  }
}
assert.deepEqual(JSON.parse(read("examples/runs/decisions.json")), reports);
for (const query of ["log=", "run=run-03", "run=run-01&run=run-02", "log=run-02&log=run-02",
  "deadline=110", "deadline=", "deadline=100&deadline=105"]) {
  assert.throws(() => runOptions(new URLSearchParams(query)), RangeError);
}
console.log("Both matched and both swapped logs agree with Python. Replay links, CSV hashes and saved reports verified.");
