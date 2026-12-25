// Check the browser's assignments against exact fractions and the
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
  "mode=", "mode=85", "mode=80&mode=80", "mode=80&digits=0", "mode=80&digits=2",
  "mode=80&n=2000", "mode=80&n=3000&n=1000", "mode=080&n=1000", "mode=80&n=01000",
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
cases = [(n, n-2, 2, d, 100) for n, d in product(sizes, range(3))]
cases.extend([(1000, 799, 1, 1, 80), (3000, 2397, 3, 1, 80)])
for n, known, unknown, d, mode in cases:
    target = str(mode) + ("." + "0"*d if d else "")
    g = (n, known, unknown)
    labels = check_caption(g, g, target, target)
    rates = {k: round(Fraction(100*k, n), d) for k in range(known, known+unknown+1)}
    assignments = []
    for bits in product([1,0], repeat=2*unknown):
        a, b = known+sum(bits[:unknown]), known+sum(bits[unknown:])
        assignments.append([a,b,a>b,rates[a]==mode,rates[b]==mode])
    rows.append([n, d, str(mode), target, labels, assignments])
print(json.dumps(rows))
`], {encoding:"utf8"}));
for (const [n, digits, mode, printed, labels, expected] of reference) {
  const report = jointReport(n, digits, mode);
  const {assignments, counts, verdicts, witness} = report;
  assert.equal(report.printed, printed);
  assert.deepEqual({...verdicts, witness}, labels);
  assert.equal(new Set(assignments.map(r => r.a.mask + r.b.mask)).size, expected.length);
  assert.deepEqual(assignments.map(r => [r.a.successes,r.b.successes,r.ranking,r.rate_a,r.rate_b]), expected);
  assert.equal(counts.joint, expected.filter(([, , x, y, z]) => x && y && z).length);
  assert.ok(assignments.every(r => r.joint === (r.ranking && r.rate_a && r.rate_b)));
  const pairs = rows => new Set(rows.map(([a,b]) => [a,b].join(","))).size;
  assert.equal(report.totalCountPairs, pairs(expected));
  assert.equal(report.compatibleCountPairs, pairs(expected.filter(([, , x, y, z]) => x && y && z)));
  assert.equal(counts.ranking, expected.filter(r => r[2]).length);
  const options = jointOptions(new URL(report.replay).searchParams);
  assert.deepEqual(options, mode === "80" ? {n,digits,mode} : {n,digits});
}
const digest = createHash("sha256").update(readFileSync("docs/joint.js")).digest("hex");
const saved = JSON.parse(readFileSync("examples/joint-decisions.json", "utf8"));
assert.deepEqual(saved,[jointReport(1999,1),jointReport(2000,1),jointReport(1000,1,"80"),jointReport(3000,1,"80")]);
assert.deepEqual(saved.map(r => r.counts.joint), [0,2,0,3]);
assert.deepEqual(saved.map(r => r.witness), [null,[2000,1999],null,[2400,2399]]);
assert.deepEqual(saved.map(r => r.compatibleCountPairs), [0,1,0,1]);
assert.deepEqual(saved.map(r => r.totalCountPairs), [9,9,4,16]);
assert.deepEqual(saved.slice(2).map(r => r.logged), [
  {onTime:799,total:999,printed:"80.0"}, {onTime:2397,total:2997,printed:"80.0"}
]);
assert.deepEqual(jointOptions(params("example=joint&mode=80")), {mode:"80",n:1000,digits:1});
for (const item of saved) {
  assert.equal(item.demoVersion, "rcv-demo-6");
  assert.equal(item.inputSha256["docs/joint.js"],digest);
  const {n, mode, printed, verdicts, witness, total, counts, compatibleCountPairs} = item;
  if (mode === "80") {
    assert.deepEqual(item.bounds, ["79.9","80.0"]);
    assert.equal(item.command, "python -m claim_verifier.joint --mode 80 --n " + n);
    assert.deepEqual(verdicts, {ranking:"some",rate_a:"some",rate_b:"some",joint:n===1000?"none":"some"});
  }
  const cli = JSON.parse(execFileSync(process.env.PYTHON || "python", item.command.split(" ").slice(1)));
  assert.deepEqual(cli, {n,printed,...verdicts,witness,compatible_count_pairs:compatibleCountPairs,
    compatible_assignments:counts.joint,total_assignments:total});
}
assert.deepEqual([0,1,2].map(d => jointScenario(2000,d).counts.joint), [5,2,0]);
console.log(reference.length + " joint settings checked against Python, six precision controls and four saved audits verified.");
