// Check the browser's 16 assignments against exact fractions and the
// independent Python integer-interval checker, including rounding thresholds.
import {strict as assert} from "node:assert";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {jointOptions, jointReport, jointScenario, percent, rateExamples} from "../docs/joint.js";

const params = s => new URLSearchParams(s);
assert.deepEqual(jointOptions(params("example=joint")), {n:1999, digits:1});
for (const invalid of ["n=1", "n=1000001", "n=2&n=2", "n=09", "n=2e3", "n=", "n=1999.0",
  "n=2%0A", "n=2000&digits=1&digits=1", "digits=-1", "digits=3", "digits=0.5",
  "digits=", "digits=01", "digit=1", "run_id=01", "deadline=100"]) {
  assert.throws(() => jointOptions(params("example=joint&" + invalid)), RangeError, invalid);
}
for (const args of [[0,1,3], [11,10,1], [3,1.5,0], [1,NaN,1], [-1,5,0]]) {
  assert.throws(() => percent(...args), RangeError);
}
assert.equal(percent(1,160,2), "0.62");
assert.equal(percent(23,160,2), "14.38");
assert.equal(percent(1998,1999,1), "99.9");
assert.equal(percent(1999,2000,1), "100.0");
assert.deepEqual(rateExamples().map(row => row.cases.map(c => c.verdict)),
  [["all","all"],["some","some"],["none","some"]]);
assert.deepEqual(rateExamples()[2].cases.map(c => c.matching), [[], [401]]);

const reference = JSON.parse(execFileSync(process.env.PYTHON || "python", ["-c", `
from fractions import Fraction
from itertools import product
from claim_verifier.joint import check_caption
import json

rows = []
sizes = [2, 3, 10, 199, 200, 201, 399, 400, 401, 1999, 2000, 2001, 3999, 4000, 4001,
         19999, 20000, 20001, 39999, 40000, 40001, 1000000]
for n, d in product(sizes, range(3)):
    target = "100" + ("." + "0"*d if d else "")
    g = (n, n-2, 2)
    labels = check_caption(g, g, target, target)
    rates = {k: round(Fraction(100*k, n), d) for k in range(n-2, n+1)}
    assignments = []
    for x, y, u, v in product([1,0], repeat=4):
        a, b = n-2+x+y, n-2+u+v
        assignments.append([a,b,a>b,rates[a]==100,rates[b]==100])
    rows.append([n, d, target, labels, assignments])
print(json.dumps(rows))
`], {encoding:"utf8"}));
for (const [n, digits, printed, labels, expected] of reference) {
  const report = jointReport(n, digits);
  const {assignments, counts, verdicts, witness} = report;
  assert.equal(report.printed, printed);
  assert.deepEqual({...verdicts, witness}, labels);
  assert.equal(new Set(assignments.map(r => r.a.mask + r.b.mask)).size, 16);
  assert.deepEqual(assignments.map(r => [r.a.successes,r.b.successes,r.ranking,r.rate_a,r.rate_b]), expected);
  assert.equal(counts.joint, expected.filter(([, , x, y, z]) => x && y && z).length);
  assert.ok(assignments.every(r => r.joint === (r.ranking && r.rate_a && r.rate_b)));
  assert.equal(counts.ranking, 5);
  assert.deepEqual(jointOptions(new URL(report.replay).searchParams), {n,digits});
}
const digest = createHash("sha256").update(readFileSync("docs/joint.js")).digest("hex");
const saved = JSON.parse(readFileSync("examples/joint-decisions.json", "utf8"));
assert.deepEqual(saved,[jointReport(1999,1),jointReport(2000,1)]);
assert.deepEqual(saved.map(r => r.counts.joint), [0,2]);
assert.deepEqual(saved.map(r => r.witness), [null,[2000,1999]]);
for (const item of saved) assert.equal(item.inputSha256["docs/joint.js"],digest);
assert.deepEqual([0,1,2].map(d => jointScenario(2000,d).counts.joint), [5,2,0]);
console.log(reference.length + " joint settings checked against Python, six precision controls and both audit files verified.");
