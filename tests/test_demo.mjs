// Run from the repository root with Node 22.7+ and Python 3.9+ on PATH.
import {strict as assert} from "node:assert";
import {execFileSync} from "node:child_process";
import {scenario, selfCheck} from "../docs/verifier.js";
import {sumoScenario, recoveryScenario} from "../docs/cases.js";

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

// Enumerate complete assignments independently of the demo's bounds and verdicts.
function words(alphabet, length) {
  let rows = [""];
  while (length--) rows = rows.flatMap(row => [...alphabet].map(ch => row + ch));
  return rows;
}
const wins = s => [...s].filter(ch => ch === "W").length;
function checkCases(label, actual, n, pairs) {
  const left = pairs.map(p => p[0]), right = pairs.map(p => p[1]);
  const totals = {A: 0, B: 0, TIE: 0};
  for (const [x, y] of pairs) totals[x > y ? "A" : x < y ? "B" : "TIE"]++;
  const rank = Object.keys(totals).find(k => totals[k] === pairs.length) || "UNDETERMINED";
  const claim = rank === "A" ? "SUPPORTED" : totals.A ? "INSUFFICIENT_EVIDENCE" : "CONTRADICTED";
  const {a, b} = actual;
  assert.deepEqual([a.n, a.low, a.high, b.n, b.low, b.high, actual.rank, actual.claim],
    [n, Math.min(...left), Math.max(...left), n, Math.min(...right), Math.max(...right), rank, claim], label);
  return totals;
}

// Two observed successes in the first five trips, two misses in the last five.
const assignments = words("WL", 6);
const arrivals = [null, null, 175, 179, null, 187, null, 195, null, null];
assert.deepEqual(sumoScenario().trips.map(t => t.arrival), arrivals);
for (const mask of words("UWL", 6)) {
  const pairs = assignments.filter(s => [...mask].every((ch, i) => ch === "U" || ch === s[i]))
    .map(s => [2 + wins(s.slice(0, 3)), wins(s.slice(3))]);
  const result = sumoScenario(mask);
  assert.deepEqual(result.trips.filter(t => !t.recorded).map(t => t.id),
    ["0.0", "0.1", "0.4", "0.6", "0.8", "0.9"], mask);
  assert.equal(result.trips.filter(t => !t.recorded).map(t => t.status).join(""), mask);
  assert.deepEqual(result.trips.filter(t => t.recorded).map(t => t.status), ["W","W","L","L"]);
  assert.deepEqual(result.totals, checkCases(mask, result, 5, pairs), mask);
  for (const side of [result.a, result.b]) {
    assert.equal(side.low + side.missed + side.unknown, 5, mask);
  }
}
assert.deepEqual(sumoScenario().totals, {A: 57, B: 1, TIE: 6});
for (const mask of ["", "UUUUU", "UUUUUUU", "UUUUXW"]) {
  assert.throws(() => sumoScenario(mask), RangeError);
}
console.log("All 729 SUMO states agree with enumeration of compatible trips.");

const nineUnknown = words("WL", 9);
for (let k = 0; k <= 11; k++) {
  const pairs = nineUnknown.map(s => [80 + k + wins(s), 90]);
  checkCases("recovered on time: " + k, recoveryScenario(k), 100, pairs);
}
for (const k of [-1, 0.5, 12, NaN]) assert.throws(() => recoveryScenario(k), RangeError);
console.log("All 12 recovery settings agree with the 512 assignments of nine unknown outcomes.");
