importScripts("cube.js", "solve.js");

let ready = false;

function explain(cube) {
  if (new Set(cube.cp).size !== 8) return "Those stickers do not form real corner pieces.";
  if (new Set(cube.ep).size !== 12) return "Those stickers do not form real edge pieces.";
  const cornerTwist = cube.co.reduce((sum, value) => sum + value, 0);
  if (cornerTwist % 3 !== 0) return "Corner twist is impossible on a physical cube.";
  const edgeFlip = cube.eo.reduce((sum, value) => sum + value, 0);
  if (edgeFlip % 2 !== 0) return "Edge flip is impossible on a physical cube.";
  if (cube.cornerParity() !== cube.edgeParity()) return "This permutation is impossible on a physical cube.";
  return "";
}

self.onmessage = (event) => {
  const message = event.data;
  if (message.cmd === "init") {
    try {
      if (!ready) Cube.initSolver();
      ready = true;
      self.postMessage({ cmd: "init", ok: true });
    } catch (error) {
      self.postMessage({ cmd: "init", ok: false, error: String(error && error.message ? error.message : error) });
    }
    return;
  }
  if (message.cmd !== "solve") return;
  if (!ready) {
    self.postMessage({ cmd: "solve", id: message.id, error: "Solver is still preparing." });
    return;
  }
  try {
    const cube = Cube.fromString(message.facelets);
    const problem = explain(cube);
    if (problem) {
      self.postMessage({ cmd: "solve", id: message.id, error: problem });
      return;
    }
    if (cube.isSolved()) {
      self.postMessage({ cmd: "solve", id: message.id, algorithm: "" });
      return;
    }
    const algorithm = cube.solve();
    if (algorithm == null) {
      self.postMessage({ cmd: "solve", id: message.id, error: "No solution found." });
      return;
    }
    self.postMessage({ cmd: "solve", id: message.id, algorithm: algorithm.trim() });
  } catch (error) {
    self.postMessage({ cmd: "solve", id: message.id, error: String(error && error.message ? error.message : error) });
  }
};
