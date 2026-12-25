// Fixed teaching example. tests/test_demo.mjs checks these exact keys and
// times against the public CSV files and compares every control state to Python.
import {validateKeys} from "./params.js?v=7";
import {provenance} from "./provenance.js?v=7";
import {bounds, decide} from "./verifier.js";

const ids = name => Array.from({length: 100}, (_, i) => name + ":" + (i + 1));
const register = [...ids("A"), ...ids("B")];
const log = new Map();
const evidence = new Map();
for (let i = 1; i <= 100; i++) {
  if (i <= 80) log.set("A:" + i, 80);
  else evidence.set("A:" + i, 100);
  log.set("B:" + i, i <= 90 ? 100 : 110);
}

const settings = {source: ["copied", "register"], timeouts: [0, 20], deadline: [100, 105]};

// Only absent parameters take defaults. Never coerce an empty, repeated or
// unsupported value into a choice that could change a scientific conclusion.
export function rosterReplay(params) {
  validateKeys(params, "roster");
  const choice = {}, invalid = [];
  for (const [key, options] of Object.entries(settings)) {
    const values = params.getAll(key);
    const selected = values.length ? options.find(v => String(v) === values[0]) : options[0];
    if (values.length > 1 || selected === undefined) invalid.push({key, values});
    else choice[key] = selected;
  }
  return {choice, invalid, report: invalid.length ? null : rosterReport(choice)};
}

export function rosterScenario({source = "copied", timeouts = 0, deadline = 100} = {}) {
  if (!settings.source.includes(source) || !settings.timeouts.includes(timeouts)
      || !settings.deadline.includes(deadline)) throw new RangeError("Unknown roster example setting");

  // The register either checks a proposed list or defines the population directly.
  const proposed = new Set(source === "copied" ? log.keys() : register);
  const missing = source === "copied" ? register.filter(id => !proposed.has(id)) : [];
  const wrongDeadline = timeouts ? [...evidence].filter(([, ms]) => ms !== deadline).map(([id]) => id) : [];
  const issues = [];
  if (missing.length) issues.push("REGISTER_MISMATCH");
  if (wrongDeadline.length) issues.push("TIMEOUT_DEADLINE_MISMATCH");

  const jobs = register.map(id => {
    const elapsedMs = log.get(id) ?? null;
    const timeoutMs = timeouts ? evidence.get(id) ?? null : null;
    let state;
    if (!proposed.has(id)) state = "omitted";
    else if (elapsedMs !== null) state = elapsedMs <= deadline ? "W" : "L";
    else if (timeoutMs === null) state = "?";
    else state = timeoutMs === deadline ? "X" : "invalid";
    return {id, elapsedMs, timeoutMs, state};
  });
  // Keep the observed statistic available, but never turn invalid sources
  // into a claim verdict or use their timeouts as confirmed misses.
  const observed = group => bounds(jobs
    .filter(j => j.id.startsWith(group + ":") && j.elapsedMs !== null).map(j => j.state));
  const logged = {A: observed("A"), B: observed("B")};
  let audit = null;
  if (!issues.length) {
    const group = name => bounds(jobs.filter(j => j.id.startsWith(name + ":")).map(j => j.state));
    const a = group("A"), b = group("B");
    audit = {a, b, ...decide(a, b)};
  }
  return {
    source, deadline, timeouts, submitted: proposed.size, expected: register.length,
    logged, missing, wrongDeadline, issues, audit, jobs
  };
}

export function rosterQuery({source, timeouts, deadline}) {
  const query = {example: "roster"};
  if (source === "register") query.source = source;
  if (timeouts) query.timeouts = timeouts;
  if (deadline !== 100) query.deadline = deadline;
  return query;
}

// The UI, exported audit and published examples use the same decision text.
export function rosterReport(options) {
  const result = rosterScenario(options);
  const {source, deadline, timeouts, audit} = result;
  const query = rosterQuery(result);
  let heading, reason, caption;
  if (!audit) {
    const copied = result.missing.length > 0;
    const wrong = result.wrongDeadline.length > 0;
    heading = copied ? "The copied list hides 20 jobs" : "Timeout deadline mismatch";
    reason = copied ? "A’s apparent lead uses the same incomplete log twice. The independent register lists 100 jobs for A." : "";
    if (copied && timeouts) reason += " All 20 timeout IDs fall outside the copied list.";
    if (wrong) reason += (reason ? " " : "") + "Timeouts at 100 ms cannot establish misses at 105 ms.";
    caption = copied ? "Select 200 registered IDs to check all submissions." : "";
    if (wrong) caption += (caption ? " " : "") + "Remove the 100 ms timeouts or set the deadline back to 100 ms.";
  } else {
    if (audit.rank === "B") {
      heading = "B leads by 10 percentage points";
      reason = "The register includes all 200 jobs. The 20 timeouts apply at this deadline and settle the ranking.";
      caption = "At 100 ms, B met 90 of 100 deadlines and A met 80 of 100. Counting all submissions reverses the lead seen in the log.";
    } else {
      heading = "The ranking is still open";
      reason = "The register confirms who counts. A could beat B with 11 more on-time jobs, tie with 10 or lose with fewer.";
      caption = "At " + deadline + " ms, A met 80–100% of deadlines and B met 90%. The 20 unobserved outcomes prevent a firm ranking.";
    }
  }
  return {
    ...provenance("edge-200", ["examples/submitted.csv", "examples/completed.csv",
      ...(source === "copied" ? ["examples/copied.csv"] : []),
      ...(timeouts ? ["examples/timeouts.csv"] : [])], "rcv-demo-7"),
    experiment: "Synthetic edge scheduling, 200 registered submissions and 180 logged completions",
    claimText: "A has a strictly higher on-time rate than B across all submissions",
    replay: "https://tuanminhpham.github.io/research-claim-verifier/?" + new URLSearchParams(query),
    rosterOrigin: source === "copied" ? "Copied from the completion log"
      : "The original register defines the population directly. No second list was checked.",
    reference: source === "copied" ? "examples/submitted.csv" : null,
    roster: source === "copied" ? "examples/copied.csv" : "examples/submitted.csv",
    completions: "examples/completed.csv",
    timeoutFile: timeouts ? "examples/timeouts.csv" : null,
    units: "Inclusive deadline in ms. Rates use counts out of n. A null audit means the source check failed.",
    states: {W: "on time", L: "late", X: "confirmed timeout", "?": "unknown",
      omitted: "absent from proposed list", invalid: "deadline mismatch"},
    sourceCheck: audit ? "PASSED" : "WITHHELD",
    reviewNote: reason,
    nextStep: audit ? null : caption,
    caption: audit ? caption : null,
    heading,
    ...result
  };
}
