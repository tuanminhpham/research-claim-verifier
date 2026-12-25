import {jointOptions, jointReport, rateExamples} from "./joint.js?v=6";

const el = id => document.getElementById("joint-" + id);
const text = (id, message) => { el(id).textContent = message; };
const format = x => x.toLocaleString("en-US");

export function initJoint(params, share, download) {
  const choice = jointOptions(params);
  const nInput = el("n");
  const modes = document.querySelectorAll("[data-mode]");
  const batches = document.querySelectorAll("[data-batch]");
  const sizes = document.querySelectorAll("[data-jobs]");
  const precision = document.querySelectorAll("[data-digits]");
  const clauses = document.querySelectorAll("[data-clause]");
  let batch = choice.mode === "80";
  let batchSize = batch ? choice.n : 1000;
  const grid = el("grid");
  const cells = [];
  let report, selected;

  // Reuse the grid when the number of unknowns stays fixed.
  function header(row, value, scope) {
    const cell = document.createElement("th");
    cell.scope = scope;
    cell.textContent = value;
    row.append(cell);
  }
  function buildGrid() {
    if (cells.length === report.total) return;
    grid.replaceChildren();
    cells.length = 0;
    const masks = [...new Set(report.assignments.map(r => r.a.mask))];
    grid.dataset.width = masks.length;
    const top = grid.createTHead().insertRow();
    header(top, "A ↓  B →", "col");
    for (const mask of masks) header(top, mask, "col");
    const tbody = grid.createTBody();
    for (const mask of masks) {
      const tr = tbody.insertRow();
      header(tr, mask, "row");
      for (let j = 0; j < masks.length; j++) {
        const index = cells.length;
        const button = document.createElement("button");
        button.onclick = () => inspect(index);
        tr.insertCell().append(button);
        cells.push(button);
      }
    }
  }

  function inspect(index) {
    const row = report.assignments[index];
    cells.forEach((cell, i) => cell.setAttribute("aria-pressed", i === index));
    for (const group of ["a", "b"]) {
      const {successes, rate} = row[group];
      text("detail-" + group, group.toUpperCase() + "   " + format(successes) + "/" +
        format(report.n) + " → " + rate + "%");
    }
    const lead = row.ranking ? "A leads" : row.a.successes === row.b.successes ? "Tie" : "B leads";
    text("detail-result", lead + (row.joint ? " · Full caption fits" : " · Full caption fails"));
  }

  function highlight(key) {
    selected = key;
    const title = {ranking:"A leads", rate_a:"A prints as " + report.printed + "%",
      rate_b:"B prints as " + report.printed + "%", joint:"Full caption"};
    text("map-title", title[key]);
    text("total", report.counts[key] + " / " + report.total);
    for (const button of clauses) {
      const which = button.dataset.clause;
      button.setAttribute("aria-pressed", key === which);
      button.querySelector("span").textContent = report.counts[which] + " / " + report.total;
    }
    report.assignments.forEach((row, i) => {
      const cell = cells[i], ok = row[key];
      cell.dataset.fits = ok;
      cell.textContent = ok ? "✓" : "×";
      const label = "A " + row.a.successes + " on time, B " + row.b.successes +
        " on time. " + title[key] + (ok ? " holds." : " fails.") + " Inspect assignment " + (i+1);
      cell.setAttribute("aria-label", label);
      cell.title = label;
    });
    const first = report.assignments.findIndex(row => row[key]);
    inspect(first < 0 ? 0 : first);
  }

  function render() {
    const raw = batch ? String(batchSize) : nInput.value, n = Number(raw);
    for (const b of modes) b.setAttribute("aria-pressed", b.dataset.mode === (batch ? "80" : "100"));
    for (const b of batches) b.setAttribute("aria-pressed", Number(b.dataset.batch) === batchSize);
    el("near").hidden = el("precision").hidden = el("how100").hidden = batch;
    el("batch").hidden = el("evidence").hidden = el("how80").hidden = !batch;
    text("intro", batch
      ? "Triple the batch size. The logged rates and the bounds for all jobs stay the same. Does the caption still have the same verdict?"
      : "Each scheduler has two jobs with unknown outcomes. Every other job met its deadline. Check this caption against the same four missing outcomes.");
    text("question", batch ? "Why do identical bounds give different verdicts?" : "Why does one extra job matter?");
    const valid = /^[1-9][0-9]*$/.test(raw) && n >= 2 && n <= 1000000;
    el("error").hidden = valid;
    el("results").hidden = !valid;
    el("export").disabled = !valid;
    nInput.setAttribute("aria-invalid", !valid);
    for (const b of sizes) b.setAttribute("aria-pressed", valid && Number(b.dataset.jobs) === n);
    for (const b of precision) b.setAttribute("aria-pressed", Number(b.dataset.digits) === choice.digits);
    // Invalid edits must not leave a stale report available for download.
    share(batch ? {example:"joint", mode:"80", n} : {example:"joint", n:raw, digits:choice.digits});
    if (!valid) {
      report = null;
      return;
    }
    report = batch ? jointReport(n, 1, "80") : jointReport(n, choice.digits);
    buildGrid();
    const {unknownPerGroup:u, onTimePerGroup:k} = report.groupInputs;
    text("kicker", (2 * u) + " UNKNOWN JOBS · " + report.total + " ASSIGNMENTS");
    if (batch) {
      text("observed", format(k) + " on time · " + (n-k-u) + " misses · " + u + " unknown");
      text("logged", format(k) + "/" + format(n-u) + " → " + report.logged.printed + "%");
      text("bounds", report.bounds.join("–") + "%");
    }
    text("pairs", "Full caption: " + report.compatibleCountPairs + " of " + report.totalCountPairs +
      " distinct count pairs (A, B) · " + report.counts.joint + " of " + report.total + " assignments.");
    text("claim", "“" + report.claim + "”");
    text("a-label", "A rounds to " + report.printed + "%");
    text("b-label", "B rounds to " + report.printed + "%");
    text("verdict", report.witness ? "Possible, but unverified" : "Impossible together");
    text("reason", report.explanation);
    text("revision", report.revision);
    text("command", report.command);
    highlight(selected || "joint");
  }

  for (const b of modes) b.onclick = () => { batch = b.dataset.mode === "80"; render(); };
  for (const b of batches) b.onclick = () => { batchSize = Number(b.dataset.batch); render(); };
  for (const b of sizes) b.onclick = () => { nInput.value = b.dataset.jobs; render(); };
  for (const b of precision) b.onclick = () => { choice.digits = Number(b.dataset.digits); render(); };
  for (const b of clauses) b.onclick = () => highlight(b.dataset.clause);
  nInput.oninput = render;
  el("export").onclick = () => {
    if (report) download(report, (batch ? report.runId : "joint-" + report.n + "-d" + report.digits) + ".json");
  };
  for (const row of rateExamples()) {
    const tr = el("rates").insertRow();
    header(tr, row.printed + "%", "row");
    for (const group of row.cases) {
      tr.insertCell().textContent = {all:"All", some:"Some", none:"None"}[group.verdict];
    }
  }
  nInput.value = batch ? "1999" : String(choice.n);
  render();
}
