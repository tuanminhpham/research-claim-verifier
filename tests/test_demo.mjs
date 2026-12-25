// Run from the repository root with Node 22.7+ and Python 3.9+ on PATH.
import {strict as assert} from "node:assert";
import {execFileSync} from "node:child_process";
import {scenario, selfCheck} from "../docs/verifier.js";

const expected = JSON.parse(execFileSync(process.env.PYTHON || "python", ["-c", `
import csv, json
from claim_verifier import audit, compare, verdict

def records(name):
    with open("examples/" + name + ".csv", newline="", encoding="utf-8") as f:
        return list(csv.reader(f))[1:]

submitted, completed, missed = map(records, ["submitted", "completed", "timeouts"])
out = []
for k in range(len(missed) + 1):
    b = audit(submitted, completed, missed[:k])
    out.append([compare(b), verdict(b), *[int(v*100) for a in "AB" for v in b[a]]])
print(json.dumps(out))
`], {encoding: "utf8"}));
assert.equal(expected.length, 21);
for (let k = 0; k <= 20; k++) {
  const {a,b,rank,claim} = scenario(k);
  assert.deepEqual([rank, claim, a.low, a.high, b.low, b.high], expected[k], "timeouts: " + k);
  assert.equal(a.timeouts, k);
  assert.equal(a.unknown, 20 - k);
  assert.equal(a.completed, 80);
  assert.equal(b.completed, 100);
}
for (const k of [-1, 2.5, 21, NaN]) assert.throws(() => scenario(k), RangeError);
console.log("All 21 slider settings match the Python audit of the CSVs.");
const result = selfCheck();
assert.equal(result.checked, 4096);
console.log("Exhaustive check passed.", result);
