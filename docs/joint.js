// The demo enumerates four binary outcomes. Python inverts rounding intervals
// instead, so the two implementations can check one another.
import {validateKeys} from "./params.js?v=5";
import {provenance} from "./provenance.js?v=5";

const maxJobs = 1000000;
const modes = ["++", "+−", "−+", "−−"]; // order of two unknown jobs per group
const hits = mask => [...mask].filter(c => c === "+").length;
const level = (k, total) => k === 0 ? "none" : k === total ? "all" : "some";

export function jointOptions(params) {
  validateKeys(params, "joint");
  function integer(key, fallback, min, max) {
    const values = params.getAll(key);
    if (!values.length) return fallback;
    const n = Number(values[0]);
    if (values.length !== 1 || !/^(0|[1-9][0-9]*)$/.test(values[0]) || n < min || n > max) {
      throw new RangeError(`Choose one integer for ${key} between ${min} and ${max}.`);
    }
    return n;
  }
  return {n: integer("n", 1999, 2, maxJobs), digits: integer("digits", 1, 0, 2)};
}

// Integer quotient and remainder, with a tie going to the even last digit.
// At most 10^10 in the teaching cases, within the exact integer range of JS.
export function percent(k, n, digits) {
  if (![k, n, digits].every(Number.isInteger) || n < 1 || n > maxJobs ||
      k < 0 || k > n || digits < 0 || digits > 2) throw new RangeError("Invalid count or precision.");
  const scaled = k * 100 * 10 ** digits;
  let q = Math.floor(scaled / n);
  const r = scaled % n;
  if (2 * r > n || (2 * r === n && q % 2 === 1)) q++;
  const s = String(q).padStart(digits + 1, "0");
  return digits ? s.slice(0, -digits) + "." + s.slice(-digits) : s;
}

export function jointScenario(n, digits) {
  if (n < 2) throw new RangeError("Two jobs per group are unresolved.");
  const printed = percent(n, n, digits);
  const groups = modes.map(mask => {
    const successes = n - 2 + hits(mask);
    return {mask, successes, rate: percent(successes, n, digits)};
  });
  const assignments = [];
  const counts = {ranking: 0, rate_a: 0, rate_b: 0, joint: 0};
  for (const a of groups) for (const b of groups) {
    const ranking = a.successes > b.successes;
    const rate_a = a.rate === printed, rate_b = b.rate === printed;
    const checks = {ranking, rate_a, rate_b, joint: ranking && rate_a && rate_b};
    for (const key of Object.keys(counts)) counts[key] += Number(checks[key]);
    assignments.push({a, b, ...checks});
  }
  const total = assignments.length;
  const verdicts = Object.fromEntries(Object.entries(counts).map(([k, v]) => [k, level(v, total)]));
  const witness = assignments.slice().reverse().find(row => row.joint && row.a.successes === n);
  return {n, digits, printed, counts, total, verdicts, assignments,
    witness: witness ? [witness.a.successes, witness.b.successes] : null};
}

export function rateExamples() {
  return ["80", "80.0", "80.2"].map(printed => {
    const places = (printed.split(".")[1] || "").length;
    const cases = [250, 500].map(n => {
      const successes = n * 4 / 5, unknown = n / 250;
      const possible = Array.from({length: unknown + 1}, (_, k) => successes + k);
      const matching = possible.filter(k => percent(k, n, places) === printed);
      return {n, successes, unknown, matching, verdict:level(matching.length, possible.length)};
    });
    return {printed, cases};
  });
}

export function jointReport(n, digits) {
  const s = jointScenario(n, digits);
  const claim = `A had a higher on-time rate than B. Both rates rounded to ${s.printed}%.`;
  const explanation = s.witness
    ? `A can have ${n} on-time jobs and B can have ${s.witness[1]}. Both rates round to ${s.printed}%. The records also allow a tie or a B win.`
    : `One miss gives ${n-1}/${n}, which rounds to ${percent(n-1,n,digits)}%. Both groups would need perfect records to show ${s.printed}%, forcing a tie.`;
  return {
    ...provenance("joint-" + n + "-" + digits, ["docs/joint.js"]),
    experiment: "Synthetic equal groups, two unknown jobs each. Each unknown can vary freely.",
    groupInputs: {totalPerGroup:n, onTimePerGroup:n-2, unknownPerGroup:2},
    rule: "Strict lead on unrounded rates. Report percentages rounded once, ties to even.",
    maskKey: "+ met the deadline, − missed it. Positions identify the two unknown jobs.",
    note: "Counts refer to assignments. No likelihoods are assumed.",
    claim, explanation,
    revision: `Each group has ${n-2} confirmed on-time jobs out of ${n}, with two outcomes unresolved. The evidence does not establish a winner.`,
    replay: "https://tuanminhpham.github.io/research-claim-verifier/?example=joint&n=" + n + "&digits=" + digits,
    command: "python -m claim_verifier.joint --n " + n + " --digits " + digits,
    ...s
  };
}
