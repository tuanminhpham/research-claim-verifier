// All ranks are for the named batch and strict claim A > B.
// Binary completions are logical possibilities, not traffic forecasts.
import {bounds, decide} from "./verifier.js";

export const source = "https://github.com/eclipse-sumo/sumo/blob/8cea183e4404c56dcb28a0420ffbb60341eee54c/tests/sumo/output/tripinfo/probability_by_type/";
export const cutoff = 180;
export const original = "UUUUUU";

// Only flow 0. Array index i maps to vehicle 0.i, scheduled at 2*i seconds.
const arrivals = [null,null,175,179,null,187,null,195,null,null];
export const missingIds = arrivals.flatMap((t,i) => t === null ? ["0." + i] : []);
export const presets = {
  recorded: original, first: "WWWLLL", last: "LLLWWW", tie: "LLLLWW"
};

function countCompletions(a, b) {
  const totals = {A: 0, B: 0, TIE: 0};
  for (let mask = 0; mask < 2 ** (a.unknown + b.unknown); mask++) {
    let difference = a.low - b.low;
    for (let i = 0; i < a.unknown + b.unknown; i++) {
      if (mask & (1 << i)) difference += i < a.unknown ? 1 : -1;
    }
    totals[difference > 0 ? "A" : difference < 0 ? "B" : "TIE"]++;
  }
  return totals;
}

export function sumoScenario(mask = original) {
  if (typeof mask !== "string" || !/^[UWL]{6}$/.test(mask)) {
    throw new RangeError("Expected six U, W or L statuses for missing trips");
  }
  let next = 0;
  const trips = arrivals.map((arrival, i) => {
    const recorded = arrival !== null;
    const status = recorded ? (arrival <= cutoff ? "W" : "L") : mask[next++];
    return {id: "0." + i, scheduled: i * 2, arrival, recorded, status};
  });
  const states = trips.map(t => t.status === "U" ? "?" : t.status);
  // A hypothetical miss tells us nothing about eventual completion.
  // Export only counts that have a defined meaning for this cutoff.
  function tripBounds(group) {
    const {n, low, high, unknown} = bounds(group);
    return {n, low, high, unknown, missed: n - high};
  }
  const a = tripBounds(states.slice(0,5)), b = tripBounds(states.slice(5));
  return {mask, trips, a, b, ...decide(a, b), totals: countCompletions(a,b)};
}

// The original log contains W (on time) or L (late). The second source
// establishes only whether a job met the deadline. M does not tell us
// whether it eventually finished, so it cannot be counted as a timeout.
function recoveryBounds(jobs) {
  const count = key => jobs.filter(state => state === key).length;
  const loggedOnTime = count("W"), loggedLate = count("L");
  const recoveredOnTime = count("R"), recoveredMisses = count("M");
  const unknown = count("?"), low = loggedOnTime + recoveredOnTime;
  return {
    n: jobs.length, low, high: low + unknown, unknown,
    loggedCompletions: loggedOnTime + loggedLate, loggedOnTime, loggedLate,
    recoveredOnTime, recoveredMisses,
    confirmedDeadlineMisses: loggedLate + recoveredMisses, confirmedTimeouts: 0
  };
}

// Each scenario supplies alternative evidence for jobs 81–91. Never combine
// these records with the timeout file for the separate Edge jobs example.
export function recoveryScenario(onTime) {
  if (!Number.isInteger(onTime) || onTime < 0 || onTime > 11) {
    throw new RangeError("Expected 0 to 11 on-time jobs");
  }
  const missed = 11 - onTime;
  const jobsA = [...("W".repeat(80) + "R".repeat(onTime) + "M".repeat(missed) + "?".repeat(9))];
  const jobsB = [...("W".repeat(90) + "L".repeat(10))];
  const a = recoveryBounds(jobsA), b = recoveryBounds(jobsB);
  return {onTime, missed, jobsA, jobsB, a, b, ...decide(a,b)};
}
