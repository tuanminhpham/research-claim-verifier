import {scenario, selfCheck} from "./verifier.js";

const byId = id => document.getElementById(id);
const slider = byId("k");
const presets = document.querySelectorAll("[data-k]");

function bar(label, data, all) {
  const {low, high} = data;
  const total = all ? data.n : data.completed;
  const start = 100 * low / total;
  const end = all ? 100 * high / total : start;
  const span = start === end ? "" : "–" + end;
  const count = start === end ? low : low + "–" + high;
  return `<div class="bar">
    <div><b>Algorithm ${label}</b><span class="fraction">${count} / ${total}</span>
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
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([JSON.stringify(result, null, 2) + "\n"], {type: "application/json"}));
  link.download = "claim-audit-" + k + "-timeouts.json";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
};
const requested = new URLSearchParams(location.search).get("timeouts");
render(/^(?:[0-9]|1[0-9]|20)$/.test(requested) ? Number(requested) : 20);
