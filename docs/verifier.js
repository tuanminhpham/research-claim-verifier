// Each state is a submitted job. W = on time, L = late, X = timeout,
// ? = unresolved. This demo compares groups of the same size.
export function bounds(states) {
  const count = symbol => states.filter(s => s === symbol).length;
  const won = count("W"), late = count("L"), unknown = count("?");
  return {
    n: states.length, completed: won + late, late, unknown,
    timeouts: count("X"), low: won, high: won + unknown
  };
}

export function decide(a, b) {
  if (a.n !== b.n || !a.n) throw new Error("Expected two equally sized, nonempty groups");
  const aLeads = a.low > b.high;
  const bLeads = b.low > a.high;
  const equal = a.low === a.high && a.low === b.low && b.low === b.high;
  return {
    rank: aLeads ? "A" : bLeads ? "B" : equal ? "TIE" : "UNDETERMINED",
    claim: aLeads ? "SUPPORTED" : a.high <= b.low ? "CONTRADICTED" : "INSUFFICIENT_EVIDENCE"
  };
}

export function scenario(k) {
  if (!Number.isInteger(k) || k < 0 || k > 20) throw new RangeError("Expected 0 to 20 timeouts");
  const jobsA = [...("W".repeat(80) + "X".repeat(k) + "?".repeat(20 - k))];
  const jobsB = [...("W".repeat(90) + "L".repeat(10))];
  const a = bounds(jobsA), b = bounds(jobsB);
  return {a, b, jobsA, jobsB, ...decide(a, b)};
}

// Independent reference: try both outcomes for every unresolved job and
// record every possible winner. Does not call the interval code.
function enumerate(states, i = 0, diff = 0, possible = new Set()) {
  if (i === states.length) return possible.add(diff > 0 ? "A" : diff < 0 ? "B" : "TIE");
  if (states[i] !== "W") enumerate(states, i + 1, diff, possible);
  if (states[i] === "W" || states[i] === "?") {
    enumerate(states, i + 1, diff + (i < 3 ? 1 : -1), possible);
  }
  return possible;
}

export function selfCheck() {
  let checked = 0;
  const totals = {A: 0, B: 0, TIE: 0, UNDETERMINED: 0};
  for (let n = 0; n < 4 ** 6; n++) {
    const states = Array.from({length: 6}, (_, i) => "WLX?"[Math.floor(n / (4 ** i)) % 4]);
    const actual = decide(bounds(states.slice(0, 3)), bounds(states.slice(3)));
    const outcomes = enumerate(states);
    const rank = outcomes.size === 1 ? [...outcomes][0] : "UNDETERMINED";
    const claim = outcomes.has("A")
      ? outcomes.size === 1 ? "SUPPORTED" : "INSUFFICIENT_EVIDENCE"
      : "CONTRADICTED";
    if (rank !== actual.rank || claim !== actual.claim) {
      throw new Error("Disagreement for " + states.join(""));
    }
    checked++;
    totals[rank]++;
  }
  return {checked, totals};
}
