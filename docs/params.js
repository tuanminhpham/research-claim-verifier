// Validate the URL before taking defaults or replacing it with a shorter link.
// Per-view parsers check values. The roster lets readers repair invalid values
// one at a time without erasing the other evidence in the link.
const fields = new Map([
  ["sumo", ["outcomes"]],
  ["edge", ["timeouts", "deadline"]],
  ["eleven", ["successes", "deadline"]],
  ["roster", ["source", "timeouts", "deadline"]],
  ["runs", ["run", "log", "deadline"]],
  ["joint", ["n", "digits", "mode", "unknown"]]
]);

export function replayView(params) {
  const requested = params.get("example");
  // Keep the original ?timeouts=... Edge links and the SUMO landing page.
  if (fields.has(requested)) return requested;
  return params.has("timeouts") ? "edge" : "sumo";
}

export function validateKeys(params, view = replayView(params)) {
  const examples = params.getAll("example");
  const allowed = fields.get(view);
  if (!allowed || examples.length > 1 || (examples.length && examples[0] !== view)) {
    throw new RangeError("Choose one example from the navigation above.");
  }
  for (const key of params.keys()) {
    if (key === "example" || allowed.includes(key)) continue;
    if (view === "sumo" && (key === "deadline" || key === "cutoff")) {
      throw new RangeError("SUMO uses a fixed cutoff of 180 seconds. Remove " + key + " from the link.");
    }
    if (view === "runs" && key === "run_id") {
      throw new RangeError("In shared links use run for the figure and log for the completion log. The CSV field run_id is not a link setting.");
    }
    throw new RangeError("Unsupported setting " + JSON.stringify(key) + ". Allowed settings: " +
      ["example", ...allowed].join(", ") + ".");
  }
  if (view !== "roster" && params.has("deadline") &&
      (params.getAll("deadline").length !== 1 || params.get("deadline") !== "100")) {
    throw new RangeError("This example uses a fixed deadline of 100 ms.");
  }
}
