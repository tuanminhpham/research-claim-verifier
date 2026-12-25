import {replayView, validateKeys} from "./params.js?v=5";
import {initJoint} from "./joint-ui.js?v=5";
import {runIds, runOptions, runReport} from "./runs.js?v=5";
import {provenance} from "./provenance.js?v=5";
import {rosterQuery, rosterReplay} from "./roster.js?v=5";
import {scenario, selfCheck} from "./verifier.js";
import {sumoScenario, recoveryScenario, original, source, presets as tripPresets, missingIds, cutoff} from "./cases.js?v=5";

const byId = id => document.getElementById(id);
const slider = byId("k");
const presets = document.querySelectorAll("[data-k]");

function bar(label, data, all, name = "Algorithm " + label) {
  const {low, high} = data;
  const total = all ? data.n : data.completed;
  const start = 100 * low / total;
  const end = all ? 100 * high / total : start;
  const span = start === end ? "" : "–" + end;
  const count = start === end ? low : low + "–" + high;
  return `<div class="bar">
    <div><b>${name}</b><span class="fraction">${count} / ${total}</span>
    <strong>${start}${span}%</strong></div>
    <div class="track" aria-hidden="true">
      <div class="solid ${label}" style="width:${start}%"></div>
      <div class="potential" style="width:${end-start}%"></div>
    </div>
  </div>`;
}

function jobMap(label, jobs, counts) {
  const tiles = jobs.map(s => '<i class="' + (s === "?" ? "unresolved" : s) + '"></i>');
  return `<div class="batch"><b>Algorithm ${label}</b>
    <span>${counts.low} on time · ${counts.late} late · ${counts.timeouts} timed out · ${counts.unknown} unknown</span>
    <div class="tiles" aria-hidden="true">${tiles.join("")}</div></div>`;
}

function render(value) {
  const k = Math.max(0, Math.min(20, value));
  slider.value = k;
  share({timeouts: k});
  slider.style.setProperty("--progress", k * 5 + "%");
  slider.setAttribute("aria-valuetext", k + " confirmed timeouts out of 20");
  const {a,b,jobsA,jobsB,rank,claim} = scenario(k);
  byId("confirmed").textContent = k;
  byId("unknown").textContent = a.unknown;
  byId("less").disabled = k === 0;
  byId("more").disabled = k === 20;
  for (const preset of presets) preset.setAttribute("aria-pressed", Number(preset.dataset.k) === k);
  byId("completed").innerHTML = bar("A", a, false) + bar("B", b, false);
  byId("submitted").innerHTML = bar("A", a, true) + bar("B", b, true);
  byId("rank").textContent = rank === "B"
    ? k === 20 ? "B leads by 10 percentage points"
               : "B leads by at least " + (90 - a.high) + " percentage point" + (k === 11 ? "" : "s")
    : k === 10 ? "B can win or tie" : "The winner is uncertain";
  byId("explanation").textContent = k === 20
    ? "The timeout records account for every missing job. Counting all 100 submissions reverses the ranking."
    : k > 10
      ? "Even if every unknown job finished on time, A could reach only " + a.high + "%. B is at 90%."
      : k === 10
        ? "If all 10 unknown jobs succeeded, A would tie B at 90%. A cannot win, but a tie is still possible."
        : "A could finish anywhere from 80% to " + a.high + "% on time. The hatched range includes 90%, so either algorithm could win or they could tie.";
  byId("verdict").textContent = claim === "CONTRADICTED" ? "Contradicted" : "Insufficient evidence";
  byId("verdict").className = claim === "CONTRADICTED" ? "refuted" : "open";
  byId("map").innerHTML = jobMap("A", jobsA, a) + jobMap("B", jobsB, b);
  const ids = (first, last) => first > last ? "none" : first === last ? first : first + "–" + last;
  byId("ids").textContent = "A’s timeout IDs: " + ids(81,80 + k) + ". Unresolved IDs: " + ids(81 + k,100) + ".";
}

slider.oninput = () => render(slider.valueAsNumber);
for (const preset of presets) preset.onclick = () => render(Number(preset.dataset.k));
byId("less").onclick = () => render(slider.valueAsNumber - 1);
byId("more").onclick = () => render(slider.valueAsNumber + 1);

byId("check").onclick = () => {
  const report = byId("report");
  try {
    const {checked, totals} = selfCheck();
    report.textContent = `${checked.toLocaleString("en-US")} of 4,096 cases agree on both checks. A wins ${totals.A}, B wins ${totals.B}, ${totals.TIE} are ties and ${totals.UNDETERMINED.toLocaleString("en-US")} have no unique ranking.`;
    byId("check").textContent = "Run again";
  } catch (err) {
    report.textContent = "Check failed. " + err.message;
  }
};

byId("export").onclick = () => {
  const k = slider.valueAsNumber;
  const result = {
    ...provenance("edge-200", ["examples/submitted.csv", "examples/completed.csv",
      ...(k ? ["examples/timeouts.csv"] : [])]),
    timeoutSelection: "First " + k + " timeout rows in file order",
    experiment: "Synthetic edge scheduling, 100 submissions per algorithm",
    claimText: "A has a strictly higher on-time share than B among all submitted jobs",
    inclusiveDeadlineMs: 100,
    confirmedTimeoutsA: k,
    jobKey: "Position i is request ID i + 1 (zero-based array)",
    states: {W: "on time", L: "late", X: "confirmed timeout", "?": "unknown"},
    units: "low and high are counts out of n submitted jobs",
    completedOnlyPercent: {A: 100, B: 90},
    ...scenario(k)
  };
  download(result, "claim-audit-" + k + "-timeouts.json");
};

function download(result, filename) {
  const link = document.createElement("a");
  if (!result.replay) result = {...result, replay: "https://tuanminhpham.github.io/research-claim-verifier/" + location.search};
  link.href = URL.createObjectURL(new Blob([JSON.stringify(result, null, 2) + "\n"], {type: "application/json"}));
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

function share(values) {
  const url = "?" + new URLSearchParams(values);
  if (location.search !== url) history.replaceState(null, "", url);
}

function badge(id, claim) {
  const [label, style] = {
    SUPPORTED: ["Supported", "supported"],
    INSUFFICIENT_EVIDENCE: ["Insufficient evidence", "open"],
    CONTRADICTED: ["Contradicted", "refuted"]
  }[claim];
  byId(id).textContent = label;
  byId(id).className = "badge " + style;
}

function rate({low, high, n}) {
  const range = low === high ? "" : "–" + (100 * high / n);
  return (100 * low / n) + range + "%";
}

function lead({rank, claim, a, b}) {
  if (rank === "TIE") return "The two groups tie.";
  if (rank !== "UNDETERMINED") return rank + " leads.";
  if (claim === "CONTRADICTED") return "B can win or tie.";
  return a.low === b.high ? "A can win or tie." : "Either group can lead or they can tie.";
}

const car = `<svg aria-hidden="true" viewBox="0 0 32 21" width="32" height="21" fill="none">
  <path d="M6 10l3-6q.5-1 2-1h10q1.5 0 2 1l3 6 2 2v5H4v-5z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>
  <path d="M6 10h20M3 8h3m20 0h3M6 18v2m20-2v2M8 13.5h2m12 0h2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
</svg>`;

function initTrips(params) {
  const names = {W:"On time", L:"Missed", U:"Unknown"};
  let state;
  const next = {U:"W", W:"L", L:"U"};
  const inputs = sumoScenario().trips.map((t,i) => {
    const el = document.createElement(t.recorded ? "div" : "button");
    el.innerHTML = '<small>' + t.id + '</small>' + car + '<span></span>';
    if (!t.recorded) {
      el.setAttribute("aria-describedby", "trip-instructions");
      el.onclick = () => {
        const m = [...state.mask];
        const j = missingIds.indexOf(t.id);
        m[j] = next[m[j]];
        update(m.join(""));
      };
    }
    byId(i < 5 ? "fleet-a" : "fleet-b").append(el);
    return el;
  });
  byId("schedule-link").href = source + "input_routes.rou.xml";
  byId("log-link").href = source + "tripinfos.sumo";
  const controls = document.querySelectorAll("[data-mask]");
  for (const button of controls) button.onclick = () => update(tripPresets[button.dataset.mask]);
  function update(mask) {
    state = sumoScenario(mask);
    const {a,b,trips,totals,claim,rank} = state;
    const isOriginal = mask === original;
    const unknown = a.unknown + b.unknown;
    if (!isOriginal || location.search) share(isOriginal ? {example:"sumo"} : {example:"sumo", outcomes:mask});
    for (const button of controls) {
      button.setAttribute("aria-pressed", tripPresets[button.dataset.mask] === mask);
    }
    trips.forEach((t,i) => {
      const el = inputs[i];
      el.className = "trip state-" + t.status;
      el.querySelector("span").textContent = t.recorded ? t.arrival + " s" : names[t.status];
      const description = "Trip " + t.id + ", scheduled at " + t.scheduled + " s. " +
        (t.recorded ? "Recorded arrival at " + t.arrival + " s. " : "Unrecorded. ") + names[t.status] + ".";
      el.title = description;
      if (!t.recorded) el.setAttribute("aria-label", description + " Change to " + names[next[t.status]]);
    });
    byId("sumo-mode").textContent = (isOriginal ? "ORIGINAL RECORDS" : "WHAT IF") + "  /  " + unknown + " UNKNOWN";
    byId("sumo-bars").innerHTML = bar("A",a,true,"First five") + bar("B",b,true,"Last five");
    badge("sumo-verdict",claim);
    let explanation;
    if (isOriginal) explanation = "Only four arrivals were logged. If all three missing trips in A missed the cutoff and all three in B met it, B would win 3 to 2.";
    else if (rank === "TIE") explanation = "Each group has the same on-time rate. A tie rules out a strict lead for A.";
    else if (rank === "UNDETERMINED") {
      if (claim === "CONTRADICTED") explanation = "A can at best tie B. This rules out a strict lead for A, even though a tie remains possible.";
      else if (totals.B === 0) explanation = "A can win or tie. A tie is enough to rule out certainty about a strict lead.";
      else explanation = "Either group could still win. Change the remaining unknown trips to see how their outcomes affect the ranking.";
    } else explanation = rank === "A"
      ? "A’s lowest possible rate exceeds B’s highest under these assumptions."
      : "B’s lowest possible rate exceeds A’s highest under these assumptions.";
    byId("sumo-text").textContent = explanation;
    byId("sumo-count").textContent = totals.A + totals.TIE + totals.B;
    byId("sumo-count").nextElementSibling.textContent = unknown ? "assignments" : "assignment";
    byId("sumo-a").textContent = totals.A;
    byId("sumo-b").textContent = totals.B;
    byId("sumo-tie").textContent = totals.TIE;
    byId("caption-label").textContent = isOriginal ? "A defensible caption" : "Hypothetical result";
    byId("caption").textContent = isOriginal
      ? "Among recorded trips, 2 of 2 in A and 0 of 2 in B arrived by 180 s. The records do not establish which group led across all ten trips."
      : "With these assumptions, A’s rate is " + rate(a) + " and B’s is " + rate(b) + ". " +
        lead(state);
  }
  byId("sumo-export").onclick = () => download({
    ...provenance("probability_by_type-flow-0", ["docs/cases.js"]),
    experiment: "SUMO probability_by_type, flow 0, illustrative grouping and cutoff",
    sourceSchedule: byId("schedule-link").href, sourceLog: byId("log-link").href,
    claimText: "The first five scheduled trips (A) have a higher on-time rate than the last five (B).",
    units: "Absolute simulation seconds. Bounds are counts out of 5 per group.",
    inclusiveCutoff: cutoff, maskOrder: missingIds, statuses: {W:"on time", L:"missed cutoff", U:"unknown"},
    hypothetical: state.mask !== original, recordedOnly: {A:"2/2",B:"0/2"},
    note: "Unrecorded outcomes are assumptions. Totals count logical assignments, not probabilities.",
    caption: byId("caption").textContent, ...state
  }, "sumo-" + state.mask + ".json");
  const mask = params.get("outcomes") ?? original;
  if (params.getAll("outcomes").length > 1 || !/^[UWL]{6}$/.test(mask)) {
    throw new RangeError("Choose one sequence of six U, W or L outcomes.");
  }
  update(mask);
}

function initRecovery(params) {
  const control = byId("successes");
  const buttons = document.querySelectorAll("[data-success]");
  let state;
  function update(n) {
    state = recoveryScenario(n);
    const {a,b,missed,rank,claim} = state;
    share({example:"eleven", successes:n});
    control.value = n;
    control.style.setProperty("--progress", n * 100 / 11 + "%");
    control.setAttribute("aria-valuetext", n + " out of 11 on time");
    byId("down").disabled = n === 0;
    byId("up").disabled = n === 11;
    for (const button of buttons) button.setAttribute("aria-pressed", Number(button.dataset.success) === n);
    byId("wins").textContent = n;
    byId("misses").textContent = missed;
    byId("mix-bars").innerHTML = bar("A",a,true) + bar("B",b,true);
    byId("rate-check").textContent = missed ? "100% is ruled out" : "100% is possible, but unverified";
    byId("rate-detail").textContent = missed
      ? "Even if all nine unknown jobs succeeded, A would reach only " + a.high + "%."
      : "All nine remaining jobs would need to be on time to confirm the reported rate.";
    badge("mix-verdict",claim);
    byId("mix-heading").textContent = lead(state);
    const needed = (k, word) => k + " more " + word + (k === 1 ? "" : "es");
    byId("mix-detail").textContent = rank === "A"
      ? "A already has 91 on-time jobs. It beats B’s 90 even if all nine remaining jobs missed their deadlines."
      : rank === "B" ? "The 11 misses cap A at 89%. The ranking is settled even though A’s exact rate is unknown."
      : claim === "CONTRADICTED" ? "A can reach 90% only if all nine remaining jobs succeeded. One more miss establishes B’s lead."
      : needed(91-a.low,"success") + " would establish A’s lead. " + needed(a.high-90,"miss") + " would rule it out while leaving a tie possible.";
    byId("mix-caption").textContent = "A met " + rate(a) + " of deadlines across all 100 jobs. B met 90%. " + lead(state);
    const ids = (start,end) => start === end ? start : start + "–" + end;
    byId("mix-ids").textContent = (n ? "On time: " + ids(81,80+n) + ". " : "") +
      (missed ? "Missed: " + ids(81+n,91) + ". " : "") + "Unknown: 92–100. " +
      "The second source confirms deadline outcomes only. No timeout records were supplied.";
  }
  control.oninput = () => update(control.valueAsNumber);
  byId("down").onclick = () => update(state.onTime - 1);
  byId("up").onclick = () => update(state.onTime + 1);
  for (const button of buttons) button.onclick = () => update(Number(button.dataset.success));
  byId("mix-export").onclick = () => download({
    ...provenance("edge-200-recovery", ["examples/submitted.csv", "examples/completed.csv", "docs/cases.js"]),
    experiment:"Alternative evidence about A's jobs 81–91. Jobs 92–100 remain unknown.",
    claimText:"A has a higher on-time share than B among all submitted jobs",
    inclusiveDeadlineMs:100,
    states: {W:"logged on time", L:"logged late", R:"recovered on time",
      M:"recovered deadline miss, completion status unknown", "?":"unknown"},
    evidenceNote:"The second source confirms deadline outcomes only. No timeout records were supplied.",
    jobKey:"Array position i is request i + 1. Bounds are counts out of 100.",
    exactRate:byId("rate-check").textContent, caption:byId("mix-caption").textContent, ...state
  }, "eleven-" + state.onTime + "-on-time.json");
  const n = params.get("successes") ?? "5";
  if (params.getAll("successes").length > 1 || !/^(?:[0-9]|1[01])$/.test(n)) {
    throw new RangeError("Choose one success count between 0 and 11.");
  }
  update(Number(n));
}

function initRoster(params) {
  const controls = document.querySelectorAll("#roster [data-setting]");
  let result;
  const status = {
    omitted: ["omitted", "Omitted from list", "The copied list leaves out 20 submissions. Each outlined tile is a job missing from both the log and the proposed list."],
    invalid: ["invalid", "Wrong deadline", "The timeout file covers these jobs at 100 ms. Their status at 105 ms is unknown."],
    "?": ["unresolved", "Unknown", "The register includes these jobs, but there is no completion or timeout evidence for them."],
    X: ["X", "Confirmed timeout", "All 20 jobs have separate timeout records at the requested deadline."]
  };
  function drawGroup(name) {
    const jobs = result.jobs.filter(j => j.id.startsWith(name + ":"));
    const tiles = jobs.map(j => '<i class="' + (j.state === "?" ? "unresolved" : j.state) + '"></i>');
    const included = jobs.filter(j => j.state !== "omitted").length;
    return '<div class="batch"><b>Scheduler ' + name + '</b><span>' + included + ' of 100 IDs listed</span>' +
      '<div class="tiles" aria-hidden="true">' + tiles.join("") + '</div></div>';
  }
  function renderRoster(edited = false) {
    const {choice, invalid, report} = rosterReplay(params);
    result = report;
    if (edited) share(result ? rosterQuery(result) : params);
    for (const btn of controls) {
      btn.setAttribute("aria-pressed", String(choice[btn.dataset.setting]) === btn.value);
    }
    byId("roster-export").disabled = !result;
    document.querySelector("#roster .legend").hidden = !result;
    document.querySelector("#roster .roster-map .finding").hidden = !result;
    if (!result) {
      const fixes = {
        source: "Select the copied list or the register.",
        timeouts: "Choose no timeouts or include all 20.",
        deadline: "Choose 100 ms or 105 ms."
      };
      byId("coverage").textContent = "Check the shared link";
      byId("roster-map").textContent = "Each setting needs one valid value. No default was substituted for an invalid choice.";
      byId("roster-verdict").className = "badge withheld";
      byId("roster-verdict").textContent = "Withheld";
      byId("roster-basis").textContent = "No rates or ranking calculated";
      byId("roster-bars").textContent = "";
      byId("roster-heading").textContent = "Invalid " + invalid.map(i => i.key).join(" / ");
      byId("roster-reason").style.overflowWrap = "anywhere";
      byId("roster-reason").textContent = invalid.map(({key, values}) =>
        key + " = " + values.map(v => JSON.stringify(v)).join(", ")).join(" · ");
      byId("roster-label").textContent = "How to repair the link";
      byId("roster-caption").textContent = invalid.map(i => fixes[i.key]).join(" ");
      return;
    }
    const {deadline, audit, submitted, expected, logged} = result;
    byId("coverage").textContent = submitted + " of " + expected + " IDs listed";
    byId("roster-map").innerHTML = drawGroup("A") + drawGroup("B");
    const [key, label, detail] = status[result.jobs.find(j => j.id === "A:81").state];
    byId("roster-key").className = key;
    byId("roster-legend").textContent = label;
    byId("roster-detail").textContent = detail;

    if (audit) {
      badge("roster-verdict", audit.claim);
      byId("roster-basis").textContent = "All submitted jobs · " + deadline + " ms";
      byId("roster-bars").innerHTML = bar("A", audit.a, true, "A") + bar("B", audit.b, true, "B");
    } else {
      byId("roster-verdict").className = "badge withheld";
      byId("roster-verdict").textContent = "Withheld";
      byId("roster-basis").textContent = "Logged completions only · " + deadline + " ms";
      byId("roster-bars").innerHTML = bar("A", logged.A, false, "A") + bar("B", logged.B, false, "B");
    }
    byId("roster-heading").textContent = result.heading;
    byId("roster-reason").textContent = result.reviewNote;
    byId("roster-label").textContent = audit ? "A defensible caption" : "How to resolve the warning";
    byId("roster-caption").textContent = result.caption ?? result.nextStep;
  }
  for (const btn of controls) btn.onclick = () => {
    params.set(btn.dataset.setting, btn.value);
    renderRoster(true);
  };
  byId("roster-export").onclick = () => {
    if (result) download(result, "roster-" + result.submitted + "-ids-" + result.timeouts + "-timeouts-" + result.deadline + "ms.json");
  };
  renderRoster();
}

function initRuns(params) {
  const choice = runOptions(params);
  const buttons = document.querySelectorAll("[data-run-field]");
  const repo = "https://github.com/tuanminhpham/research-claim-verifier/blob/main/examples/runs/";
  let result;
  function renderPair() {
    result = runReport(choice);
    const {run, log} = choice;
    for (const button of buttons) {
      button.setAttribute("aria-pressed", button.value === choice[button.dataset.runField]);
    }
    byId("run-log-title").textContent = "Completion log · " + log;
    for (const job of result.jobs) {
      const key = job.algorithm.toLowerCase();
      const hit = job.elapsed_ms <= result.inclusiveDeadlineMs;
      byId("run-time-" + key).textContent = job.elapsed_ms + " ms";
      const cell = byId("run-hit-" + key);
      cell.textContent = hit ? "Yes" : "No";
      cell.dataset.hit = hit;
    }
    byId("run-expected").textContent = run;
    byId("run-found").textContent = log;
    if (result.audit) {
      badge("run-verdict", result.audit.claim);
      byId("run-heading").textContent = result.audit.rank + " leads in " + run;
    } else {
      byId("run-verdict").className = "badge withheld";
      byId("run-verdict").textContent = "Withheld";
      byId("run-heading").textContent = "Run ID mismatch";
    }
    byId("run-reason").textContent = result.reviewNote;
    byId("run-label").textContent = result.audit ? "A defensible caption" : "What to do before publishing";
    byId("run-caption").textContent = result.caption ?? result.nextStep;
    byId("run-command").textContent = result.command;
    byId("run-roster-link").href = repo + run + "-submitted.csv";
    byId("run-log-link").href = repo + log + "-completed.csv";
    byId("match-run").textContent = result.audit ? "Swap the log" : "Attach matching log";
  }
  function change(key, value) {
    choice[key] = value;
    share({example:"runs", ...choice});
    renderPair();
  }
  for (const button of buttons) {
    button.onclick = () => change(button.dataset.runField, button.value);
  }
  byId("match-run").onclick = () => {
    change("log", result.audit ? runIds.find(id => id !== choice.run) : choice.run);
  };
  byId("run-export").onclick = () => download(result, choice.run + "-with-" + choice.log + ".json");
  renderPair();
}

const params = new URLSearchParams(location.search);
const view = replayView(params);
const active = document.querySelector('[data-view="' + view + '"]');
active.setAttribute("aria-current", "page");

function openExample() {
  validateKeys(params, view);
  if (view === "joint") {
    initJoint(params, share, download);
    byId("notebook").href = "https://github.com/tuanminhpham/research-claim-verifier/blob/main/Joint-Caption-Consistency.ipynb";
  }
  if (view === "runs") {
    initRuns(params);
    byId("notebook").href = "https://github.com/tuanminhpham/research-claim-verifier/tree/main/examples/runs";
    byId("notebook").textContent = "CSV files ↗";
  }
  if (view === "sumo") initTrips(params);
  if (view === "eleven") initRecovery(params);
  if (view === "edge" || view === "roster") {
    byId("notebook").href = byId("notebook").href.replace("ANET_Claim_Audit_SUMO", "Edge-Denominator-Audit");
  }
  if (view === "roster") initRoster(params);
  if (view === "edge") {
    const requested = params.get("timeouts") ?? "20";
    if (params.getAll("timeouts").length > 1 || !/^(?:[0-9]|1[0-9]|20)$/.test(requested)) {
      throw new RangeError("Choose one timeout count between 0 and 20.");
    }
    render(Number(requested));
  }
  byId(view).hidden = false;
}

try {
  openExample();
} catch (error) {
  if (!(error instanceof RangeError)) throw error;
  for (const button of document.querySelectorAll(".export")) button.disabled = true;
  byId("link-warning").style.overflowWrap = "anywhere";
  byId("link-warning").textContent = error.message + " No ranking was calculated.";
  byId("reset-link").href = active.href;
  byId("link-error").hidden = false;
}
