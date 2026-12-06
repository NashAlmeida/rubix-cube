import {
  COLOR_HEX,
  COLOR_NAMES,
  FACE_LETTERS,
  applyAlgorithm,
  cloneState,
  colorCountsOk,
  createSolved,
  invertMove,
  isCenterPiece,
  paintSticker,
  randomScramble,
  stickerGrid,
} from "./cube-model.js";
import { solve2x2 } from "./solver-2x2.js";
import { createView } from "./view.js";

const statusEl = document.querySelector("#status");
const movesEl = document.querySelector("#moves");
const netEl = document.querySelector("#net");
const playButton = document.querySelector("#play");
const speedInput = document.querySelector("#speed");

let state = createSolved(3);
let solution = [];
let cursor = 0;
let selected = "U";
let playing = false;
let scrambleRun = 0;
let job = null;
let solveGeneration = 0;

const view = createView(document.querySelector("#stage"), {
  onSticker: ({ pieceId, axis }) => paint(pieceId, axis),
  onFrame: (dt) => tick(dt),
});

const worker = new Worker("vendor/cube-worker.js");
let solverReady = null;
const pendingSolves = new Map();

worker.addEventListener("message", (event) => {
  const message = event.data;
  if (message.cmd === "init") {
    if (message.ok) solverReady.resolve();
    else solverReady.reject(new Error(message.error || "Solver failed to start"));
    return;
  }
  if (message.cmd === "solve") {
    const pending = pendingSolves.get(message.id);
    if (!pending) return;
    pendingSolves.delete(message.id);
    pending(message);
  }
});

solverReady = promiseWithResolvers();
worker.postMessage({ cmd: "init" });
setStatus("Preparing the 3×3 solver…");
solverReady.promise.then(() => {
  if (!solution.length && isIdle()) setStatus("Solver ready. Paint stickers or scramble, then solve.");
}).catch(() => setStatus("The 3×3 solver failed to start.", true));

function promiseWithResolvers() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function isIdle() {
  return !job && !playing;
}

function setStatus(text, isError = false) {
  statusEl.textContent = text;
  statusEl.classList.toggle("error", isError);
}

function duration() {
  const slider = Number(speedInput.value);
  return 1100 - slider * 10;
}

function tick(dt) {
  if (!job || job.paused) return;
  job.t += (dt / job.duration) * job.dir;
  if (job.dir === 1 && job.t >= 1) {
    job.t = 1;
    finishJob("forward");
    return;
  }
  if (job.dir === -1 && job.t <= 0) {
    job.t = 0;
    finishJob("back");
    return;
  }
  view.setTurn(state, job.move, job.t);
}

function finishJob(kind) {
  const current = job;
  job = null;
  if (kind === "forward" && current.commit) {
    state = applyAlgorithm(state, current.move);
    if (current.counts) cursor += 1;
  }
  view.clearTurn();
  view.sync(state);
  renderNet();
  renderMoves();
  current.resolve(kind);
}

function startMove(move, dir, ms, commit, counts) {
  if (job) return Promise.reject(new Error("A turn is already running"));
  let resolve;
  const done = new Promise((res) => {
    resolve = res;
  });
  job = {
    move,
    t: dir === 1 ? 0 : 1,
    dir,
    duration: ms,
    commit,
    counts,
    paused: false,
    resolve,
    done,
  };
  view.setTurn(state, move, job.t);
  renderMoves();
  return done;
}

function cancelMotion() {
  playing = false;
  scrambleRun += 1;
  if (!job) return;
  job.resolve("cancel");
  job = null;
  view.clearTurn();
  view.sync(state);
}

function clearSolution() {
  solution = [];
  cursor = 0;
  solveGeneration += 1;
  renderMoves();
}

function renderMoves() {
  const active = job && job.counts ? cursor : cursor - 1;
  movesEl.replaceChildren();
  solution.forEach((move, index) => {
    const item = document.createElement("li");
    item.className = "move";
    item.textContent = move;
    if (index < cursor && index !== active) item.classList.add("done");
    if (index === active) item.classList.add("current");
    movesEl.appendChild(item);
  });
  movesEl.querySelector(".current")?.scrollIntoView({ block: "nearest" });
  updateTransport();
}

function renderNet() {
  const grid = stickerGrid(state);
  netEl.replaceChildren();
  for (const face of grid) {
    const wrap = document.createElement("div");
    wrap.className = `face n${state.size}`;
    wrap.dataset.face = face.face;
    for (const cell of face.cells) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "cell";
      if (cell.locked) button.classList.add("locked");
      button.style.background = COLOR_HEX[cell.color];
      button.title = cell.locked ? "Center" : COLOR_NAMES[cell.color];
      button.setAttribute("aria-label", `${face.face} ${COLOR_NAMES[cell.color]}`);
      button.addEventListener("click", () => paint(cell.pieceId, cell.axis));
      wrap.appendChild(button);
    }
    netEl.appendChild(wrap);
  }
}

function renderPalette() {
  const palette = document.querySelector("#palette");
  palette.replaceChildren();
  for (const face of FACE_LETTERS) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "swatch";
    if (face === selected) button.classList.add("on");
    button.style.background = COLOR_HEX[face];
    button.title = COLOR_NAMES[face];
    button.setAttribute("aria-label", COLOR_NAMES[face]);
    button.setAttribute("aria-pressed", String(face === selected));
    button.addEventListener("click", () => {
      selected = face;
      renderPalette();
    });
    palette.appendChild(button);
  }
}

function updateSizeButtons() {
  document.querySelector("#size2").classList.toggle("on", state.size === 2);
  document.querySelector("#size3").classList.toggle("on", state.size === 3);
}

function updateTransport() {
  const atEnd = solution.length > 0 && cursor >= solution.length && !job;
  playButton.textContent = playing ? "Pause" : atEnd ? "Replay" : "Play";
  document.querySelector("#prev").disabled = cursor === 0 && !(job && job.t > 0);
  document.querySelector("#next").disabled = !solution.length || (cursor >= solution.length && !job);
}

function paint(pieceId, axis) {
  if (job || playing) return;
  const piece = state.pieces.find((item) => item.id === pieceId);
  if (!piece || piece.colors[axis] == null) return;
  if (isCenterPiece(piece, state.size)) {
    setStatus("Centers stay fixed on a 3×3. They name each color.");
    return;
  }
  clearSolution();
  state = paintSticker(state, pieceId, axis, selected);
  view.sync(state);
  renderNet();
  setStatus(`Painted ${COLOR_NAMES[selected]}.`);
}

async function userTurn(token) {
  if (job || playing) return;
  clearSolution();
  await startMove(token, 1, duration(), true, false);
  setStatus(token);
}

let playback = null;

function rewindSolution() {
  if (!cursor) return;
  const back = solution.slice(0, cursor).map(invertMove).reverse().join(" ");
  state = applyAlgorithm(state, back);
  cursor = 0;
  view.sync(state);
  renderNet();
  renderMoves();
}

async function playAll() {
  if (!solution.length) {
    if (!job) setStatus("Solve the cube to get a move list.");
    return;
  }
  if (cursor >= solution.length && !job) rewindSolution();
  playing = true;
  if (job?.paused) job.paused = false;
  updateTransport();
  if (playback) return;
  playback = (async () => {
    try {
      while (playing && cursor < solution.length) {
        if (job?.paused) job.paused = false;
        if (!job) await startMove(solution[cursor], 1, duration(), true, true);
        else await job.done;
      }
    } finally {
      playback = null;
      playing = false;
      if (solution.length && cursor >= solution.length) setStatus(`Solved in ${solution.length} moves.`);
      updateTransport();
    }
  })();
  await playback;
}

function pause() {
  playing = false;
  if (job) job.paused = true;
  setStatus("Paused.");
  updateTransport();
}

async function nextMove() {
  if (!solution.length) return;
  playing = false;
  if (job?.paused) {
    job.paused = false;
    job.duration = Math.min(job.duration, 160);
    await job.done;
    return;
  }
  if (job || cursor >= solution.length) return;
  await startMove(solution[cursor], 1, duration(), true, true);
  setStatus(solution[Math.max(0, cursor - 1)] ?? "");
  updateTransport();
}

async function previousMove() {
  playing = false;
  if (job && job.counts && job.t > 0 && job.dir === 1) {
    job.dir = -1;
    job.commit = false;
    job.counts = false;
    job.paused = false;
    await job.done;
    setStatus("Back.");
    updateTransport();
    return;
  }
  if (job || cursor === 0) return;
  const undo = invertMove(solution[cursor - 1]);
  await startMove(undo, 1, duration(), true, false);
  cursor -= 1;
  setStatus(undo);
  renderMoves();
}

document.querySelector("#play").addEventListener("click", () => {
  if (playing) pause();
  else playAll();
});
document.querySelector("#next").addEventListener("click", () => nextMove());
document.querySelector("#prev").addEventListener("click", () => previousMove());
speedInput.addEventListener("input", () => {
  if (job && !job.paused) job.duration = duration();
});

document.querySelector("#size2").addEventListener("click", () => setSize(2));
document.querySelector("#size3").addEventListener("click", () => setSize(3));

function setSize(size) {
  if (size === state.size) return;
  cancelMotion();
  state = createSolved(size);
  clearSolution();
  view.sync(state);
  renderNet();
  updateSizeButtons();
  setStatus(size === 2 ? "2×2 pocket cube." : "3×3 cube.");
}

document.querySelector("#reset").addEventListener("click", () => {
  cancelMotion();
  state = createSolved(state.size);
  clearSolution();
  view.sync(state);
  renderNet();
  setStatus("Reset to solved.");
});

document.querySelector("#scramble").addEventListener("click", () => scramble());

async function scramble() {
  if (job) return;
  const run = ++scrambleRun;
  playing = false;
  clearSolution();
  const moves = randomScramble(state.size).split(/\s+/);
  setStatus("Scrambling…");
  for (const move of moves) {
    if (run !== scrambleRun) return;
    await startMove(move, 1, 110, true, false);
  }
  if (run === scrambleRun) setStatus("Scrambled. Press Solve.");
}

document.querySelector("#solve").addEventListener("click", () => solveCurrent());

async function solveCurrent() {
  if (job || playing) return;
  const check = colorCountsOk(state);
  if (!check.ok) {
    setStatus(check.reason, true);
    return;
  }
  const generation = ++solveGeneration;
  const button = document.querySelector("#solve");
  button.disabled = true;
  setStatus(state.size === 2 ? "Solving 2×2…" : "Solving 3×3…");
  let moves = null;
  let error = "";
  if (state.size === 2) {
    const result = solve2x2(state);
    if (result.error) error = result.error;
    else moves = result.moves;
  } else {
    try {
      await solverReady.promise;
    } catch {
      error = "The 3×3 solver failed to start.";
    }
    if (!error) {
      const id = generation;
      const answer = await new Promise((resolve) => {
        pendingSolves.set(id, resolve);
        worker.postMessage({ cmd: "solve", id, facelets: check.facelets });
      });
      if (answer.error) error = answer.error;
      else moves = answer.algorithm ? answer.algorithm.split(/\s+/) : [];
    }
  }
  button.disabled = false;
  if (generation !== solveGeneration) return;
  if (error) {
    setStatus(error, true);
    return;
  }
  solution = moves;
  cursor = 0;
  renderMoves();
  if (!moves.length) {
    setStatus("Already solved.");
    return;
  }
  setStatus(`${moves.length} moves.`);
  playAll();
}

window.addEventListener("keydown", (event) => {
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  if (event.target.closest("input, textarea")) return;
  const face = event.key.toUpperCase();
  if (!"UDLRFB".includes(face) || event.key.length !== 1) return;
  event.preventDefault();
  userTurn(event.shiftKey ? `${face}'` : face);
});

renderPalette();
renderNet();
updateSizeButtons();
updateTransport();
view.sync(state);

setTimeout(() => {
  solve2x2(createSolved(2));
}, 60);
