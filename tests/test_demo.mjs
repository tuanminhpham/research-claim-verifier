// Run from the repository root with Node 22.7+ and Python 3.9+ on PATH.
import {strict as assert} from "node:assert";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {rosterReport, rosterReplay} from "../docs/roster.js";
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
  const recovery = recoveryScenario(k);
  checkCases("recovered on time: " + k, recovery, 100, pairs);
  assert.equal(recovery.jobsA.join(""), "W".repeat(80) + "R".repeat(k) + "M".repeat(11-k) + "?".repeat(9));
  assert.equal(recovery.jobsB.join(""), "W".repeat(90) + "L".repeat(10));
  for (const group of [recovery.a, recovery.b]) {
    assert.equal(group.confirmedTimeouts, 0);
    assert.equal(group.loggedCompletions, group.loggedOnTime + group.loggedLate);
    assert.equal(group.low, group.loggedOnTime + group.recoveredOnTime);
    assert.equal(group.confirmedDeadlineMisses, group.loggedLate + group.recoveredMisses);
    assert.equal(group.low + group.confirmedDeadlineMisses + group.unknown, 100);
  }
  assert.deepEqual([recovery.a.loggedCompletions, recovery.a.loggedLate,
    recovery.a.recoveredOnTime, recovery.a.recoveredMisses], [80, 0, k, 11-k]);
  assert.deepEqual([recovery.b.loggedCompletions, recovery.b.loggedLate,
    recovery.b.recoveredOnTime, recovery.b.recoveredMisses], [100, 10, 0, 0]);
}
for (const k of [-1, 0.5, 12, NaN]) assert.throws(() => recoveryScenario(k), RangeError);
console.log("All 12 recovery settings agree with the 512 assignments of nine unknown outcomes.");

// Keep the in-browser example aligned with the actual CSVs, including the
// deliberately incomplete list of IDs copied from the completion log.
const fixture = JSON.parse(execFileSync(process.env.PYTHON || "python", ["-c", `
import csv, json
from itertools import product
from claim_verifier import audit, compare, verdict

def read(name):
    with open("examples/" + name + ".csv", newline="", encoding="utf-8") as f:
        return list(csv.reader(f))[1:]

register, copied, events, misses = map(read, ["submitted", "copied", "completed", "timeouts"])
assert copied == [row[:2] for row in events]
assert len(register) == 200 and len(copied) == 180 and len(misses) == 20
assert verdict(audit(copied, events)) == "SUPPORTED"
cases = []
for source, count, ms in product(["copied", "register"], [0, 20], [100, 105]):
    rows = copied if source == "copied" else register
    try:
        # The trusted list either checks a copied roster or directly defines the population.
        b = audit(rows, events, misses[:count], deadline=ms,
                  register=register if source == "copied" else None)
    except ValueError as e:
        assert str(e).startswith("Register mismatch" if source == "copied" else "Timeout deadline mismatch")
        expected = None
    else:
        expected = [compare(b), verdict(b), *[int(v*100) for a in "AB" for v in b[a]]]
    cases.append([dict(source=source, timeouts=count, deadline=ms), expected])
print(json.dumps(dict(ids=[":".join(row) for row in register],
                      log={a+":"+k: int(t) for a,k,t in events},
                      timeouts={a+":"+k: int(t) for a,k,t in misses}, cases=cases)))
`], {encoding: "utf8"}));
assert.equal(fixture.cases.length, 8);
for (const [options, expected] of fixture.cases) {
  const report = rosterReport(options);
  const {source, timeouts, deadline} = options;
  const {jobs, logged, audit} = report;
  const copied = source === "copied", mismatch = timeouts > 0 && deadline !== 100;
  assert.deepEqual(jobs.map(j => j.id), fixture.ids);
  assert.equal(report.submitted, copied ? 180 : 200);
  assert.equal(report.roster, copied ? "examples/copied.csv" : "examples/submitted.csv");
  assert.equal(report.reference, copied ? "examples/submitted.csv" : null);
  assert.deepEqual(report.missing, copied ? fixture.ids.filter(id => !(id in fixture.log)) : []);
  assert.deepEqual(report.wrongDeadline, mismatch ? Object.keys(fixture.timeouts) : []);
  assert.deepEqual(report.issues, [
    ...(copied ? ["REGISTER_MISMATCH"] : []),
    ...(mismatch ? ["TIMEOUT_DEADLINE_MISMATCH"] : [])
  ]);
  assert.deepEqual([logged.A.low, logged.A.n, logged.B.low, logged.B.n], [80,80,90,100]);
  for (const job of jobs) {
    assert.equal(job.elapsedMs, fixture.log[job.id] ?? null);
    assert.equal(job.timeoutMs, timeouts ? fixture.timeouts[job.id] ?? null : null);
    const status = job.id in fixture.log ? (fixture.log[job.id] <= deadline ? "W" : "L")
      : copied ? "omitted" : mismatch ? "invalid" : timeouts ? "X" : "?";
    assert.equal(job.state, status, job.id);
  }
  const query = new URL(report.replay).searchParams;
  assert.equal(query.get("example"), "roster");
  assert.equal(query.get("source") ?? "copied", source);
  assert.equal(Number(query.get("timeouts") ?? 0), timeouts);
  assert.equal(Number(query.get("deadline") ?? 100), deadline);
  assert.equal(report.sourceCheck, expected ? "PASSED" : "WITHHELD");
  if (expected === null) {
    assert.equal(audit, null);
    assert.equal(report.caption, null);
    assert.ok(report.nextStep);
  } else {
    const {rank, claim, a, b} = audit;
    assert.deepEqual([rank, claim, a.low, a.high, b.low, b.high], expected);
    assert.ok(report.caption);
    assert.equal(report.nextStep, null);
  }
}
for (const invalid of [{source:"other"}, {timeouts:10}, {deadline:110}]) {
  assert.throws(() => rosterReport(invalid), RangeError);
}
const published = JSON.parse(readFileSync("examples/roster-decisions.json", "utf8"));
assert.deepEqual(published, [
  {}, {source:"register"}, {source:"register",timeouts:20}, {source:"register",timeouts:20,deadline:105}
].map(options => {
  const {jobs, ...summary} = rosterReport(options);
  return summary;
}));
console.log("All 8 roster settings agree with Python and the CSVs. Four published decisions reproduced.");

// Shared links must never silently substitute a default for supplied evidence.
for (const [options] of fixture.cases) {
  const report = rosterReport(options);
  const replay = rosterReplay(new URL(report.replay).searchParams);
  assert.deepEqual(replay, {choice: options, invalid: [], report});
}
for (const query of [
  "deadline=110", "deadline=", "deadline", "deadline=100&deadline=105", "deadline=100&deadline=100",
  "deadline=105ms", "deadline=1e2", "deadline=1__00", "deadline=%20100", "deadline=100.0",
  "source=unknown", "source=", "source=copied&source=register",
  "timeouts=10", "timeouts=", "timeouts=0&timeouts=20"
]) {
  const params = new URLSearchParams(query);
  const before = params.toString(), key = params.keys().next().value;
  const {choice, invalid, report} = rosterReplay(params);
  assert.deepEqual(invalid, [{key, values: params.getAll(key)}], query);
  assert.equal(key in choice, false, query);
  assert.equal(report, null, query);
  assert.equal(params.toString(), before, query);
}
const link = new URLSearchParams("example=roster&source=register&timeouts=20&deadline=110");
assert.equal(rosterReplay(link).report, null);
link.set("timeouts", "0");
assert.equal(rosterReplay(link).report, null);
link.set("deadline", "105");
assert.equal(rosterReplay(link).report.audit.claim, "INSUFFICIENT_EVIDENCE");
link.set("timeouts", "20");
assert.equal(rosterReplay(link).report.sourceCheck, "WITHHELD");
link.set("deadline", "100");
assert.equal(rosterReplay(link).report.audit.claim, "CONTRADICTED");
console.log("Roster links preserve valid settings and block unsupported, blank or repeated inputs until repaired.");

await import("./test_params.mjs");
await import("./test_runs.mjs");

await import("./test_joint.mjs");
await import("./test_page.mjs");
