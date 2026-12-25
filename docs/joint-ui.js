import {advancedReport, jointOptions, jointReport, rateExamples} from "./joint.js?v=7";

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
  const unknownButtons = document.querySelectorAll("[data-unknown]");
  let mode = choice.mode || "100";
  let batchSize = mode === "80" ? choice.n : 1000;
  let unknown = choice.unknown ?? 3;
  let precisionDigits = choice.digits ?? 1;
  const grid = el("grid");
  const cells = [];
  let report, selected, rows;

  // Equal batches show individual assignments. Unequal groups show a rectangular grid of counts.
  function header(row, value, scope) {
    const cell = document.createElement("th");
    cell.scope = scope;
    cell.textContent = value;
    row.append(cell);
  }
  function buildGrid() {
    if (cells.length === rows.length) return;
    grid.replaceChildren();
    cells.length = 0;
    const labels = key => [...new Set(rows.map(r => r[key].mask ?? r[key].extra))];
    const columns = labels("b");
    grid.dataset.width = columns.length;
    const top = grid.createTHead().insertRow();
    header(top, "A ↓  B →", "col");
    for (const b of columns) header(top, b, "col");
    const tbody = grid.createTBody();
    for (const a of labels("a")) {
      const tr = tbody.insertRow();
      header(tr, a, "row");
      for (let j = 0; j < columns.length; j++) {
        const index = cells.length;
        const button = document.createElement("button");
        button.onclick = () => inspect(index);
        tr.insertCell().append(button);
        cells.push(button);
      }
    }
  }

  function inspect(index) {
    const row = rows[index];
    cells.forEach((cell, i) => cell.setAttribute("aria-pressed", i === index));
    for (const group of ["a", "b"]) {
      const {successes, rate} = row[group];
      text("detail-" + group, group.toUpperCase() + "   " + format(successes) + "/" +
        format(report.n ?? report.groupInputs[group][0]) + " → " + rate + "%");
    }
    const na = report.n ?? report.groupInputs.a[0], nb = report.n ?? report.groupInputs.b[0];
    const lead = row.ranking ? "A leads" : row.a.successes * nb === row.b.successes * na ? "Tie" : "B leads";
    el("weight").hidden = !row.ways;
    if (row.ways) text("weight", row.ways + (row.ways === 1 ? " assignment gives" : " assignments give") + " this pair.");
    text("detail-result", lead + (row.joint ? " · Full caption fits" : " · Full caption fails"));
  }

  function highlight(key) {
    selected = key;
    const title = {ranking:"A leads", rate_a:"A prints as " + report.printed + "%",
      rate_b:"B prints as " + report.printed + "%", joint:"Full caption"};
    text("map-title", title[key]);
    text("total", format(report.counts[key]) + " / " + format(report.total));
    for (const button of clauses) {
      const which = button.dataset.clause;
      button.setAttribute("aria-pressed", key === which);
      button.querySelector("span").textContent = format(report.counts[which]) + " / " + format(report.total);
    }
    rows.forEach((row, i) => {
      const cell = cells[i], ok = row[key];
      cell.dataset.fits = ok;
      cell.textContent = ok ? "✓" : "×";
      const label = "A " + row.a.successes + " on time, B " + row.b.successes +
        " on time. " + title[key] + (ok ? " holds." : " fails.") +
        (row.ways ? " Represented assignments: " + row.ways : " Inspect assignment " + (i+1));
      cell.setAttribute("aria-label", label);
      cell.title = label;
    });
    const first = mode === "advanced" && key === "joint"
      ? rows.findIndex(r => r.a.successes === report.bestPair[0] && r.b.successes === report.bestPair[1])
      : rows.findIndex(row => row[key]);
    inspect(first < 0 ? 0 : first);
  }

  function showUnequal() {
    for (const group of ["a", "b"]) {
      const [n, k, u] = report.groupInputs[group];
      const log = (100 * k / (n-u)).toFixed(4);
      text("data-" + group, format(k) + " on time · " + format(n-k-u) + " misses · " +
        u + " unknown. Logged rate " + log + "%.");
      const counts = group === "a" ? report.matchingA : report.matchingB;
      text("range-" + group, group.toUpperCase() + "   " + counts.map(format).join(", "));
    }
    const [x,y] = report.bestPair;
    const na = report.groupInputs.a[0], nb = report.groupInputs.b[0];
    const sign = x * nb > y * na ? ">" : x * nb === y * na ? "=" : "<";
    text("extreme", "Best for A   " + format(x) + "/" + format(na) + " " +
      sign + " " + format(y) + "/" + format(nb));
  }

  function render() {
    const advanced = mode === "advanced", batch = mode === "80", near = mode === "100";
    const raw = nInput.value, n = Number(raw);
    for (const b of modes) b.setAttribute("aria-pressed", b.dataset.mode === mode);
    for (const b of batches) b.setAttribute("aria-pressed", Number(b.dataset.batch) === batchSize);
    for (const b of unknownButtons) b.setAttribute("aria-pressed", Number(b.dataset.unknown) === unknown);
    for (const id of ["near","precision","how100"]) el(id).hidden = !near;
    for (const id of ["batch","evidence","how80"]) el(id).hidden = !batch;
    for (const id of ["advanced","unequal","how-advanced","proof","weight-key"]) el(id).hidden = !advanced;
    el("mask-key").hidden = el("how-masks").hidden = advanced;
    text("intro", advanced
      ? "A leads in both logs. One export omits a result that the other records as a miss. Judge each export on its own. Can all three claims still hold?"
      : batch
        ? "Triple the batch size. The logged rates and the bounds for all jobs stay the same. Does the caption still have the same verdict?"
        : "Each scheduler has two jobs with unknown outcomes. Every other job met its deadline. Check this caption against the same four missing outcomes.");
    text("question", advanced ? "How does one missing record change the decision?" :
      batch ? "Why do identical bounds give different verdicts?" : "Why does one extra job matter?");
    const valid = !near || (/^[1-9][0-9]*$/.test(raw) && n >= 2 && n <= 1000000);
    el("error").hidden = valid;
    el("results").hidden = !valid;
    el("export").disabled = !valid;
    nInput.setAttribute("aria-invalid", !valid);
    for (const b of sizes) b.setAttribute("aria-pressed", valid && Number(b.dataset.jobs) === n);
    for (const b of precision) b.setAttribute("aria-pressed", Number(b.dataset.digits) === precisionDigits);
    share(advanced ? {example:"joint",mode,unknown} : batch ? {example:"joint",mode,n:batchSize}
      : {example:"joint",n:raw,digits:precisionDigits});
    if (!valid) {
      report = null;
      return;
    }
    report = advanced ? advancedReport(unknown) :
      batch ? jointReport(batchSize, 1, "80") : jointReport(n, precisionDigits);
    rows = report.countPairs ?? report.assignments;
    grid.setAttribute("aria-label", advanced ? "Additional successes in A and B" : "Assignments of unresolved jobs by scheduler");
    buildGrid();
    const {unknownPerGroup:u, onTimePerGroup:k} = report.groupInputs;
    text("kicker", (advanced ? unknown + report.groupInputs.b[2] : 2 * u) + " UNKNOWN JOBS · " + format(report.total) + " ASSIGNMENTS");
    if (advanced) showUnequal();
    if (batch) {
      text("observed", format(k) + " on time · " + (batchSize-k-u) + " misses · " + u + " unknown");
      text("logged", format(k) + "/" + format(batchSize-u) + " → " + report.logged.printed + "%");
      text("bounds", report.bounds.join("–") + "%");
    }
    text("pairs", "Full caption: " + report.compatibleCountPairs + " of " + report.totalCountPairs +
      " distinct count pairs (A, B) · " + report.counts.joint + " of " + format(report.total) + " assignments.");
    text("claim", "“" + report.claim + "”");
    text("a-label", "A rounds to " + report.printed + "%");
    text("b-label", "B rounds to " + report.printed + "%");
    text("verdict", report.witness ? "Possible, but unverified" : "Impossible together");
    text("reason", report.explanation);
    text("action", report.witness ? "Check the missing records" : "Revise the caption");
    text("next", report.nextStep);
    text("revision", report.revision);
    text("command", report.command);
    highlight(selected || "joint");
  }

  for (const b of modes) b.onclick = () => { mode = b.dataset.mode; selected = "joint"; render(); };
  for (const b of unknownButtons) b.onclick = () => { unknown = Number(b.dataset.unknown); render(); };
  for (const b of batches) b.onclick = () => { batchSize = Number(b.dataset.batch); render(); };
  for (const b of sizes) b.onclick = () => { nInput.value = b.dataset.jobs; render(); };
  for (const b of precision) b.onclick = () => { precisionDigits = Number(b.dataset.digits); render(); };
  for (const b of clauses) b.onclick = () => highlight(b.dataset.clause);
  nInput.oninput = render;
  el("export").onclick = () => {
    if (report) download(report, (mode !== "100" ? report.runId : "joint-" + report.n + "-d" + report.digits) + ".json");
  };
  for (const row of rateExamples()) {
    const tr = el("rates").insertRow();
    header(tr, row.printed + "%", "row");
    for (const group of row.cases) {
      tr.insertCell().textContent = {all:"All", some:"Some", none:"None"}[group.verdict];
    }
  }
  nInput.value = mode === "100" ? String(choice.n) : "1999";
  render();
}
