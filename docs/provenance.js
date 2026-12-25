// Fixed demo inputs. CI checks these SHA-256 values against the repository.
// The SUMO fixture is the embedded schedule and arrivals in cases.js.
const checksums = {
  "docs/joint.js": "e53a6d667a8f44b2699e199e9a8d59ed40f62d8af0d505f8cc83d8485928c99c",
  "docs/cases.js": "a3b821951ecb32fb03cac73489133ab875b850d38ef6f31a0e0801725288c7b2",
  "examples/completed.csv": "87eba0ded533b0ec728a0d2da058ca2a5af404d7e7f37d58d997399f7aa80c13",
  "examples/copied.csv": "ba66e46648392becb0eadb77ce16a43c782ab89504fecb540647017c4806a658",
  "examples/runs/run-01-completed.csv": "7aa16aa9232a791b3b6a70e7fa6b9ba0199d218f9c65b92c54277568328d54a9",
  "examples/runs/run-01-submitted.csv": "3c1fceb40060c9f963093229d78b4fb9dca7d807632e9b65752eb8e6e5d7a44b",
  "examples/runs/run-02-completed.csv": "b30e2dd8986aad552bec2b6ed13a9f78c4cfe99dfc6ff6d1742c271bc2e3982e",
  "examples/runs/run-02-submitted.csv": "056a6ebd6aebc985bd12e0c323053c22ff8e2d75374f38a2f0b6a8b73f6e3cd3",
  "examples/submitted.csv": "cd70ffe9b6b7dd5076d74b6eb1e3c60579edf8cfc1718230846e12f3ec86e6c4",
  "examples/timeouts.csv": "801bddee99240ee087168c268f4122324688319356522515dff8483bfae5b37d"
};

export function provenance(runId, inputs, demoVersion = "rcv-demo-5") {
  const inputSha256 = {};
  for (const path of inputs) {
    if (!Object.hasOwn(checksums, path)) throw new Error("Unlisted input: " + path);
    inputSha256[path] = checksums[path];
  }
  return {demoVersion, runId, inputSha256};
}
