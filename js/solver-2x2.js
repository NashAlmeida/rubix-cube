// Optimal 2×2 solver. Corner permutation and orientation pattern
// databases make IDA* finish within God's number (11 face turns).

import { applyAlgorithm, createSolved } from "./cube-model.js";

const SLOTS = [
  { x: 1, y: 1, z: 1, axes: [2, 0, 4] },
  { x: -1, y: 1, z: 1, axes: [2, 4, 1] },
  { x: -1, y: 1, z: -1, axes: [2, 1, 5] },
  { x: 1, y: 1, z: -1, axes: [2, 5, 0] },
  { x: 1, y: -1, z: 1, axes: [3, 4, 0] },
  { x: -1, y: -1, z: 1, axes: [3, 1, 4] },
  { x: -1, y: -1, z: -1, axes: [3, 5, 1] },
  { x: 1, y: -1, z: -1, axes: [3, 0, 5] },
];

const AXIS_COLOR = ["R", "L", "U", "D", "F", "B"];
const PIECE_KEY = SLOTS.map((slot) => slot.axes.map((axis) => AXIS_COLOR[axis]).sort().join(""));
const PRIMARY = SLOTS.map((slot) => AXIS_COLOR[slot.axes[0]]);

const MOVE_NAMES = [
  "U", "U2", "U'",
  "R", "R2", "R'",
  "F", "F2", "F'",
  "D", "D2", "D'",
  "L", "L2", "L'",
  "B", "B2", "B'",
];

const FACT = [1, 1, 2, 6, 24, 120, 720, 5040, 40320];
const OPPOSITE = [3, 4, 5, 0, 1, 2];

let FROM = null;
let ADD = null;
let permDist = null;
let oriDist = null;

function identify(colors) {
  const key = colors.slice().sort().join("");
  return PIECE_KEY.indexOf(key);
}

export function readCorners(state) {
  const perm = new Uint8Array(8);
  const ori = new Uint8Array(8);
  for (let slot = 0; slot < 8; slot++) {
    const place = SLOTS[slot];
    const piece = state.pieces.find((item) => item.x === place.x && item.y === place.y && item.z === place.z);
    if (!piece) return null;
    const colors = place.axes.map((axis) => piece.colors[axis]);
    if (colors.some((color) => color == null)) return null;
    const id = identify(colors);
    if (id < 0) return null;
    const twist = colors.indexOf(PRIMARY[id]);
    if (twist < 0) return null;
    perm[slot] = id;
    ori[slot] = twist;
  }
  return { perm, ori };
}

function rankPerm(perm) {
  let rank = 0;
  const items = [0, 1, 2, 3, 4, 5, 6, 7];
  for (let i = 0; i < 8; i++) {
    const index = items.indexOf(perm[i]);
    rank += index * FACT[7 - i];
    items.splice(index, 1);
  }
  return rank;
}

function unrankPerm(rank) {
  const perm = new Uint8Array(8);
  const items = [0, 1, 2, 3, 4, 5, 6, 7];
  for (let i = 0; i < 8; i++) {
    const fact = FACT[7 - i];
    const index = (rank / fact) | 0;
    rank %= fact;
    perm[i] = items.splice(index, 1)[0];
  }
  return perm;
}

function rankOri(ori) {
  let rank = 0;
  for (let i = 0; i < 8; i++) rank = rank * 3 + ori[i];
  return rank;
}

function unrankOri(rank) {
  const ori = new Uint8Array(8);
  for (let i = 7; i >= 0; i--) {
    ori[i] = rank % 3;
    rank = (rank / 3) | 0;
  }
  return ori;
}

function ensureTables() {
  if (FROM) return;
  FROM = MOVE_NAMES.map(() => new Uint8Array(8));
  ADD = MOVE_NAMES.map(() => new Uint8Array(8));
  MOVE_NAMES.forEach((name, move) => {
    const solved = createSolved(2);
    const turned = applyAlgorithm(solved, name);
    const corners = readCorners(turned);
    for (let dest = 0; dest < 8; dest++) {
      FROM[move][dest] = corners.perm[dest];
      ADD[move][dest] = corners.ori[dest];
    }
  });

  permDist = new Int16Array(40320).fill(-1);
  const queue = new Int32Array(40320);
  let head = 0;
  let tail = 0;
  queue[tail++] = 0;
  permDist[0] = 0;
  while (head < tail) {
    const rank = queue[head++];
    const perm = unrankPerm(rank);
    const distance = permDist[rank];
    for (let move = 0; move < 18; move++) {
      const next = new Uint8Array(8);
      for (let dest = 0; dest < 8; dest++) next[dest] = perm[FROM[move][dest]];
      const nextRank = rankPerm(next);
      if (permDist[nextRank] !== -1) continue;
      permDist[nextRank] = distance + 1;
      queue[tail++] = nextRank;
    }
  }

  oriDist = new Int16Array(6561).fill(-1);
  const oqueue = new Int32Array(6561);
  head = 0;
  tail = 0;
  oqueue[tail++] = 0;
  oriDist[0] = 0;
  while (head < tail) {
    const rank = oqueue[head++];
    const ori = unrankOri(rank);
    const distance = oriDist[rank];
    for (let move = 0; move < 18; move++) {
      const next = new Uint8Array(8);
      for (let dest = 0; dest < 8; dest++) {
        next[dest] = (ori[FROM[move][dest]] + ADD[move][dest]) % 3;
      }
      const nextRank = rankOri(next);
      if (oriDist[nextRank] !== -1) continue;
      oriDist[nextRank] = distance + 1;
      oqueue[tail++] = nextRank;
    }
  }
}

function applyCoords(perm, ori, move) {
  const nextPerm = new Uint8Array(8);
  const nextOri = new Uint8Array(8);
  for (let dest = 0; dest < 8; dest++) {
    const source = FROM[move][dest];
    nextPerm[dest] = perm[source];
    nextOri[dest] = (ori[source] + ADD[move][dest]) % 3;
  }
  return { perm: nextPerm, ori: nextOri };
}

function heuristic(perm, ori) {
  return Math.max(permDist[rankPerm(perm)], oriDist[rankOri(ori)]);
}

function search(perm, ori, bound, lastFace, path) {
  const estimate = heuristic(perm, ori);
  if (estimate === 0) return true;
  if (estimate > bound) return false;
  for (let move = 0; move < 18; move++) {
    const face = (move / 3) | 0;
    if (face === lastFace) continue;
    if (lastFace >= 0 && OPPOSITE[face] === lastFace && face < lastFace) continue;
    const next = applyCoords(perm, ori, move);
    path.push(MOVE_NAMES[move]);
    if (search(next.perm, next.ori, bound - 1, face, path)) return true;
    path.pop();
  }
  return false;
}

export function solve2x2(state) {
  if (state.size !== 2) return { error: "The 2×2 solver only accepts a 2×2 cube." };
  const corners = readCorners(state);
  if (!corners || new Set(corners.perm).size !== 8) {
    return { error: "Those stickers are not a possible 2×2 cube." };
  }
  const twist = corners.ori.reduce((sum, value) => sum + value, 0);
  if (twist % 3 !== 0) return { error: "Corner twist is impossible on a physical 2×2." };
  ensureTables();
  const start = heuristic(corners.perm, corners.ori);
  if (start === 0) return { moves: [] };
  for (let depth = start; depth <= 11; depth++) {
    const path = [];
    if (search(corners.perm, corners.ori, depth, -1, path)) return { moves: path };
  }
  return { error: "No solution found." };
}
