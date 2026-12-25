// The demo enumerates each unresolved outcome. Python inverts rounding intervals
// instead, so the two implementations can check one another.
import {validateKeys} from "./params.js?v=7";
import {provenance} from "./provenance.js?v=7";

const maxJobs = 1000000;
function masks(unknown) {
  // The position of each + or − identifies a particular unresolved job.
  return Array.from({length: 2 ** unknown}, (_, i) =>
    i.toString(2).padStart(unknown, "0").replaceAll("0", "+").replaceAll("1", "−"));
}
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
  const modes = params.getAll("mode");
  if (modes.length > 1 || (modes.length && !["80", "100", "advanced"].includes(modes[0]))) {
    throw new RangeError("Choose 100, 80 or advanced.");
  }
  if (modes[0] === "advanced") {
    if (params.has("n") || params.has("digits")) {
      throw new RangeError("The unequal groups have fixed totals and precision. Choose 3 or 4 unknowns in A.");
    }
    return {mode:"advanced", unknown:integer("unknown", 3, 3, 4)};
  }
  if (params.has("unknown")) throw new RangeError("Only the unequal groups allow the unknown setting.");
  if (modes[0] === "80") {
    const n = integer("n", 1000, 1000, 3000);
    const digits = integer("digits", 1, 1, 1);
    validateBatch(n, digits);
    return {mode:"80", n, digits};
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

function validateBatch(n, digits) {
  if (![1000, 3000].includes(n) || digits !== 1) {
    throw new RangeError("The 80.0% example uses 1,000 or 3,000 jobs and one decimal place.");
  }
}

export function jointScenario(n, digits, mode = "100") {
  if (mode === "80") validateBatch(n, digits);
  else if (mode !== "100" || n < 2) throw new RangeError("Choose a valid example and group size.");
  const unknown = mode === "80" ? n / 1000 : 2;
  const known = mode === "80" ? 799 * unknown : n - unknown;
  const printed = percent(known + unknown, n, digits);
  const groups = masks(unknown).map(mask => {
    const successes = known + hits(mask);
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
  const match = assignments.filter(row => row.joint);
  const pairCount = rows => new Set(rows.map(r => r.a.successes + "," + r.b.successes)).size;
  // As in the Python checker, choose the strongest admissible lead.
  const best = match.reduce((lead, r) =>
    !lead || r.a.successes - r.b.successes > lead.a.successes - lead.b.successes ? r : lead, null);
  return {mode, n, digits, printed, counts, total, verdicts, assignments,
    groupInputs: {totalPerGroup:n, onTimePerGroup:known, unknownPerGroup:unknown},
    compatibleCountPairs: pairCount(match), totalCountPairs: pairCount(assignments),
    witness: best ? [best.a.successes, best.b.successes] : null};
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

// A compatible caption needs evidence before publication. An impossible one
// must change even if every missing outcome becomes available.
function decision(witness, recovery) {
  return witness
    ? {action:"recover", nextStep:recovery}
    : {action:"revise", nextStep:"Even complete recovery of the missing records cannot confirm all three claims. Use the supported wording below."};
}

export function jointReport(n, digits, mode = "100") {
  const s = jointScenario(n, digits, mode);
  const {onTimePerGroup: known, unknownPerGroup: unknown} = s.groupInputs;
  const claim = `A had a higher on-time rate than B. Both rates rounded to ${s.printed}%.`;
  const batch = mode === "80";
  const query = batch ? "mode=80&n=" + n : "n=" + n + "&digits=" + digits;
  const command = batch ? "--mode 80 --n " + n : "--n " + n + " --digits " + digits;
  const evidence = batch ? {
    logged: {onTime:known, total:n-unknown, printed:percent(known, n-unknown, digits)},
    bounds: [percent(known, n, digits), percent(known+unknown, n, digits)],
    explanation: s.witness
      ? "Both 2,399 and 2,400 on-time jobs round to 80.0%. A can lead only with 2,400 against 2,399. Any one of B’s three unresolved jobs can be the miss, so three assignments give that same pair."
      : "Only 800 on-time jobs out of 1,000 round to 80.0%. Both schedulers would need exactly 800, forcing a tie. Each clause is possible on its own.",
    revision: `Each scheduler’s on-time rate is between 79.9% and 80.0% across all ${n} jobs. Either scheduler could lead, or they could tie.`
  } : {
    explanation: s.witness
      ? `A can have ${n} on-time jobs and B can have ${s.witness[1]}. Both rates round to ${s.printed}%. The records also allow a tie or a B win.`
      : `One miss gives ${n-1}/${n}, which rounds to ${percent(n-1,n,digits)}%. Both groups would need perfect records to show ${s.printed}%, forcing a tie.`,
    revision: `Each group has ${n-2} confirmed on-time jobs out of ${n}, with two outcomes unresolved. The evidence does not establish a winner.`
  };
  return {
    ...provenance(batch ? "joint-80-" + n : "joint-" + n + "-" + digits, ["docs/joint.js"], "rcv-demo-7"),
    experiment: "Synthetic equal groups. Each unresolved job can vary freely.",
    rule: "Strict lead on unrounded rates across all jobs. Round once, ties to even.",
    maskKey: "+ met the deadline, − missed it. Positions identify unresolved jobs.",
    note: "Counts refer to assignments. Multiple assignments may give the same pair of success counts. No likelihoods are assumed.",
    claim, ...evidence,
    ...decision(s.witness, batch
      ? "Check whether all three missing A jobs and exactly two of B’s three met the deadline. Only then can the original caption stand."
      : "Recover the missing jobs to verify the exact ranking and both rates before keeping the caption."),
    replay: "https://tuanminhpham.github.io/research-claim-verifier/?example=joint&" + query,
    command: "python -m claim_verifier.joint " + command,
    ...s
  };
}

// Use one tile per pair of success counts. Group assignments with identical
// counts, retaining their multiplicities for comparison with the Python replay.
function buckets(total, known, unknown) {
  const ways = Array(unknown + 1).fill(0);
  for (const mask of masks(unknown)) ways[hits(mask)]++;
  return ways.map((count, extra) => ({
    extra, successes:known + extra, rate:percent(known + extra, total, 1), ways:count
  }));
}

export function advancedReport(unknown) {
  if (![3,4].includes(unknown)) throw new RangeError("Choose 3 or 4 unresolved A jobs.");
  const a = [10000,7994,unknown], b = [3001,2394,7];
  const left = buckets(...a), right = buckets(...b);
  const printed = "80.0";
  const matching = groups => groups.filter(r => r.rate === printed).map(r => r.successes);
  const matchingA = matching(left), matchingB = matching(right);
  const bestPair = [Math.max(...matchingA), Math.min(...matchingB)];
  const countPairs = [];
  const counts = {ranking:0, rate_a:0, rate_b:0, joint:0};
  for (const x of left) for (const y of right) {
    // The denominators differ. Use the unrounded rates for every decision.
    const ranking = x.successes * b[0] > y.successes * a[0];
    const rate_a = x.rate === printed, rate_b = y.rate === printed;
    const checks = {ranking, rate_a, rate_b, joint:ranking && rate_a && rate_b};
    const ways = x.ways * y.ways;
    countPairs.push({a:x, b:y, ways, ...checks});
    for (const key of Object.keys(counts)) if (checks[key]) counts[key] += ways;
  }
  const total = 2 ** (a[2] + b[2]);
  const verdicts = Object.fromEntries(Object.entries(counts).map(([k,v]) => [k,level(v,total)]));
  const witness = counts.joint ? bestPair : null;
  const replay = "https://tuanminhpham.github.io/research-claim-verifier/?example=joint&mode=advanced&unknown=" + unknown;
  return {
    ...provenance("joint-unequal-80-" + unknown, ["docs/joint.js"], "rcv-demo-7"),
    mode:"advanced", printed, digits:1, replay,
    command:"python -m claim_verifier.joint --mode advanced --unknown " + unknown,
    experiment:"Synthetic unequal groups. Assess each export separately. Each unresolved outcome can vary freely.",
    claim:"A had a higher on-time rate than B. Both rates rounded to 80.0%.",
    rule:"Compare exact fractions across all jobs. Round once to one decimal place, ties to even.",
    note:"Group inputs give total jobs, confirmed successes and unknowns. Each tile counts ways to reach a pair of success counts. No probabilities are assumed.",
    groupInputs:{a,b}, matchingA, matchingB, bestPair, witness, counts, verdicts,
    total, countPairs, totalCountPairs:countPairs.length,
    compatibleCountPairs:countPairs.filter(r => r.joint).length,
    explanation:witness
      ? "A can lead at 7,998 against 2,400. The seven ways to reach this pair differ only in which B job missed its deadline."
      : "Even A’s highest compatible rate falls below B’s lowest. A can lead only if at least one printed rate changes.",
    ...decision(witness, "All four missing A jobs and exactly six of B’s seven must be on time. A single confirmed miss in A rules out the caption."),
    revision:"A has 7,994 confirmed on-time jobs out of 10,000 with " + unknown +
      " outcomes unresolved. B has 2,394 confirmed on-time jobs out of 3,001 with seven unresolved. The records establish no winner."
  };
}
