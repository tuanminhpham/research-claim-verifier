import {jointOptions, jointReport, rateExamples} from "./joint.js?v=5";

const el = id => document.getElementById("joint-" + id);
const text = (id, message) => { el(id).textContent = message; };
const format = x => x.toLocaleString("en-US");

export function initJoint(params, share, download) {
  const choice = jointOptions(params);
  const nInput = el("n");
  const sizes = document.querySelectorAll("[data-jobs]");
  const precision = document.querySelectorAll("[data-digits]");
  const clauses = document.querySelectorAll("[data-clause]");
  const masks = ["++", "+−", "−+", "−−"];
  const grid = el("grid");
  const cells = [];
  let report, selected;

  // Build the table once. Updating the values should preserve keyboard focus.
  function header(row, value, scope) {
    const cell = document.createElement("th");
    cell.scope = scope;
    cell.textContent = value;
    row.append(cell);
  }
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
    text("total", report.counts[key] + " / 16");
    for (const button of clauses) {
      const which = button.dataset.clause;
      button.setAttribute("aria-pressed", key === which);
      button.querySelector("span").textContent = report.counts[which] + " / 16";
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
    const raw = nInput.value, n = Number(raw);
    const valid = /^[1-9][0-9]*$/.test(raw) && n >= 2 && n <= 1000000;
    el("error").hidden = valid;
    el("results").hidden = !valid;
    el("export").disabled = !valid;
    nInput.setAttribute("aria-invalid", !valid);
    for (const b of sizes) b.setAttribute("aria-pressed", valid && Number(b.dataset.jobs) === n);
    for (const b of precision) b.setAttribute("aria-pressed", Number(b.dataset.digits) === choice.digits);
    // Invalid edits must not leave a stale report available for download.
    share({example:"joint", n:raw, digits:choice.digits});
    if (!valid) {
      report = null;
      return;
    }
    report = jointReport(n, choice.digits);
    text("claim", "“" + report.claim + "”");
    text("a-label", "A rounds to " + report.printed + "%");
    text("b-label", "B rounds to " + report.printed + "%");
    text("verdict", report.witness ? "Possible, but unverified" : "Impossible together");
    text("reason", report.explanation);
    text("revision", report.revision);
    text("command", report.command);
    highlight(selected || "joint");
  }

  for (const b of sizes) b.onclick = () => { nInput.value = b.dataset.jobs; render(); };
  for (const b of precision) b.onclick = () => { choice.digits = Number(b.dataset.digits); render(); };
  for (const b of clauses) b.onclick = () => highlight(b.dataset.clause);
  nInput.oninput = render;
  el("export").onclick = () => {
    if (report) download(report, "joint-" + report.n + "-d" + report.digits + ".json");
  };
  for (const row of rateExamples()) {
    const tr = el("rates").insertRow();
    header(tr, row.printed + "%", "row");
    for (const group of row.cases) {
      tr.insertCell().textContent = {all:"All", some:"Some", none:"None"}[group.verdict];
    }
  }
  nInput.value = String(choice.n);
  render();
}
