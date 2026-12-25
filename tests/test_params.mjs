// A malformed replay must never turn into a verdict for another experiment.
import {strict as assert} from "node:assert";
import {replayView, validateKeys} from "../docs/params.js";
import {runOptions, runReport} from "../docs/runs.js";
import {rosterReplay} from "../docs/roster.js";

for (const [query, view] of [
  ["", "sumo"], ["example=sumo&outcomes=LLLWWW", "sumo"],
  ["timeouts=0", "edge"], ["example=edge&timeouts=10&deadline=100", "edge"],
  ["example=eleven&successes=5&deadline=100", "eleven"],
  ["example=roster&source=register&timeouts=20&deadline=105", "roster"],
  ["example=runs&run=run-02&log=run-01&deadline=100", "runs"],
  ["example=joint&n=1999&digits=1", "joint"]
]) {
  const params = new URLSearchParams(query);
  assert.equal(replayView(params), view, query);
  validateKeys(params);
  assert.equal(params.toString(), query);
}

for (const query of [
  "example=", "example=other", "example=runs&example=runs", "example=roster&example=joint",
  "example=constructor", "example=sumo&outcomes=LLLWWW&cutoff=10", "example=sumo&deadline=180",
  "example=edge&outcomes=LLLWWW", "example=edge&deadline=", "example=eleven&deadline=110",
  "example=eleven&successes=11&timeouts=20", "example=roster&run=run-02",
  "example=runs&run_id=run-02&log=run-01", "example=runs&log=run-01&run%5Fid=run-02",
  "example=runs&run=run-01&log=run-01&run_id=run-02", "example=runs&deadline=100&deadline=100",
  "example=joint&n=2000&deadline=100", "example=joint&n=1999&precison=1",
  "timeouts=20&source=register", "timeout=10", "outcomes=LLLWWW&timeouts=10", "run_id=run-02"
]) {
  const params = new URLSearchParams(query), before = params.toString();
  assert.throws(() => validateKeys(params), RangeError, query);
  assert.equal(params.toString(), before);
}

// Confirm the helpers used outside the page also fail closed.
const correct = new URLSearchParams("example=runs&run=run-02&log=run-01");
assert.equal(runReport(runOptions(correct)).sourceCheck, "WITHHELD");
const typo = new URLSearchParams("example=runs&run_id=run-02&log=run-01");
assert.throws(() => runOptions(typo), /run_id/);
assert.throws(() => rosterReplay(new URLSearchParams("example=roster&deadine=105")), RangeError);
const repairable = new URLSearchParams("example=roster&source=register&timeouts=20&deadline=110");
validateKeys(repairable);
assert.equal(rosterReplay(repairable).report, null);
repairable.set("deadline", "105");
assert.equal(rosterReplay(repairable).report.sourceCheck, "WITHHELD");
console.log("All six views reject unknown or cross-example settings and preserve valid links.");
