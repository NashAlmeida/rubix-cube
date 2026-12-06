// Logical cube. Colors are face letters U R F D L B, stored per piece
// on world axes. Moves are quarter turns of one layer, so the same
// model drives the 3D animation and the solver facelet string.

export const FACE_LETTERS = ["U", "R", "F", "D", "L", "B"];

export const COLOR_HEX = {
  U: "#ffffff",
  R: "#b71234",
  F: "#009b48",
  D: "#ffd500",
  L: "#ff5800",
  B: "#0046ad",
};

export const COLOR_NAMES = {
  U: "White",
  R: "Red",
  F: "Green",
  D: "Yellow",
  L: "Orange",
  B: "Blue",
};

// Axis index: 0 +x, 1 -x, 2 +y, 3 -y, 4 +z, 5 -z.
const AXIS = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
];

const AXIS_COLOR = ["R", "L", "U", "D", "F", "B"];

// Clockwise when looking at that face from outside.
// dir +1 is a right-hand +90° turn around the axis.
const MOVE_FACE = {
  U: { axis: "y", layer: 1, dir: -1 },
  D: { axis: "y", layer: -1, dir: 1 },
  R: { axis: "x", layer: 1, dir: -1 },
  L: { axis: "x", layer: -1, dir: 1 },
  F: { axis: "z", layer: 1, dir: -1 },
  B: { axis: "z", layer: -1, dir: 1 },
};

function coord(index, size) {
  if (size === 2) return index === 0 ? -1 : 1;
  return index - 1;
}

function axisOf(x, y, z) {
  for (let i = 0; i < 6; i++) {
    if (AXIS[i][0] === x && AXIS[i][1] === y && AXIS[i][2] === z) return i;
  }
  throw new Error(`Not an axis: ${x},${y},${z}`);
}

function rotatePoint(x, y, z, axis, dir) {
  if (axis === "x") return dir === 1 ? [x, -z, y] : [x, z, -y];
  if (axis === "y") return dir === 1 ? [z, y, -x] : [-z, y, x];
  return dir === 1 ? [-y, x, z] : [y, -x, z];
}

function rotateColors(colors, axis, dir) {
  const next = [null, null, null, null, null, null];
  for (let a = 0; a < 6; a++) {
    const [x, y, z] = AXIS[a];
    const [x2, y2, z2] = rotatePoint(x, y, z, axis, dir);
    next[axisOf(x2, y2, z2)] = colors[a];
  }
  return next;
}

export function createSolved(size) {
  if (size !== 2 && size !== 3) throw new Error("Size must be 2 or 3");
  const values = size === 2 ? [-1, 1] : [-1, 0, 1];
  const pieces = [];
  let id = 0;
  for (const y of values) {
    for (const x of values) {
      for (const z of values) {
        if (x === 0 && y === 0 && z === 0) continue;
        const colors = [null, null, null, null, null, null];
        if (x === 1) colors[0] = "R";
        if (x === -1) colors[1] = "L";
        if (y === 1) colors[2] = "U";
        if (y === -1) colors[3] = "D";
        if (z === 1) colors[4] = "F";
        if (z === -1) colors[5] = "B";
        pieces.push({ id: id++, x, y, z, colors });
      }
    }
  }
  return { size, pieces };
}

export function cloneState(state) {
  return {
    size: state.size,
    pieces: state.pieces.map((piece) => ({
      id: piece.id,
      x: piece.x,
      y: piece.y,
      z: piece.z,
      colors: piece.colors.slice(),
    })),
  };
}

export function parseMove(token) {
  const face = token[0];
  const spec = MOVE_FACE[face];
  if (!spec || (token.length > 2 && token !== `${face}2`)) {
    throw new Error(`Invalid move: ${token}`);
  }
  const suffix = token.slice(1);
  if (suffix !== "" && suffix !== "'" && suffix !== "2") {
    throw new Error(`Invalid move: ${token}`);
  }
  const times = suffix === "2" ? 2 : 1;
  const sign = suffix === "'" ? -1 : 1;
  return {
    token,
    face,
    axis: spec.axis,
    layer: spec.layer,
    dir: spec.dir,
    signed: sign,
    times,
    angle: spec.dir * sign * times * (Math.PI / 2),
  };
}

function turnOnce(state, axis, layer, dir) {
  for (const piece of state.pieces) {
    if (piece[axis] !== layer) continue;
    const [x, y, z] = rotatePoint(piece.x, piece.y, piece.z, axis, dir);
    piece.x = x;
    piece.y = y;
    piece.z = z;
    piece.colors = rotateColors(piece.colors, axis, dir);
  }
}

export function applyMove(state, token) {
  const move = parseMove(token);
  const dir = move.signed === 1 ? move.dir : -move.dir;
  for (let i = 0; i < move.times; i++) turnOnce(state, move.axis, move.layer, dir);
  return state;
}

export function applyAlgorithm(state, algorithm) {
  const next = cloneState(state);
  const tokens = algorithm.trim() ? algorithm.trim().split(/\s+/) : [];
  for (const token of tokens) applyMove(next, token);
  return next;
}

function facePosition(face, row, col, size) {
  const n = size;
  const c = (index) => coord(index, n);
  const flip = (index) => coord(n - 1 - index, n);
  switch (face) {
    case "U":
      return [c(col), 1, c(row)];
    case "R":
      return [1, flip(row), flip(col)];
    case "F":
      return [c(col), flip(row), 1];
    case "D":
      return [c(col), -1, flip(row)];
    case "L":
      return [-1, flip(row), c(col)];
    case "B":
      return [flip(col), flip(row), -1];
    default:
      throw new Error(`Unknown face ${face}`);
  }
}

const FACE_COLOR_AXIS = { U: 2, R: 0, F: 4, D: 3, L: 1, B: 5 };

export function findPiece(state, x, y, z) {
  return state.pieces.find((piece) => piece.x === x && piece.y === y && piece.z === z);
}

export function stickerAt(state, face, row, col) {
  const [x, y, z] = facePosition(face, row, col, state.size);
  const piece = findPiece(state, x, y, z);
  if (!piece) throw new Error(`Missing piece at ${x},${y},${z}`);
  const axis = FACE_COLOR_AXIS[face];
  return { piece, axis, color: piece.colors[axis], x, y, z };
}

export function toFacelets(state) {
  let out = "";
  for (const face of FACE_LETTERS) {
    for (let row = 0; row < state.size; row++) {
      for (let col = 0; col < state.size; col++) {
        const sticker = stickerAt(state, face, row, col);
        if (!sticker.color) throw new Error(`Empty sticker on ${face}`);
        out += sticker.color;
      }
    }
  }
  return out;
}

export function solvedFacelets(size) {
  const perFace = size * size;
  return FACE_LETTERS.map((face) => face.repeat(perFace)).join("");
}

export function isSolved(state) {
  return toFacelets(state) === solvedFacelets(state.size);
}

export function isCenterPiece(piece, size) {
  if (size !== 3) return false;
  let zeros = 0;
  if (piece.x === 0) zeros++;
  if (piece.y === 0) zeros++;
  if (piece.z === 0) zeros++;
  return zeros === 2;
}

export function paintSticker(state, pieceId, axis, color) {
  if (!FACE_LETTERS.includes(color)) throw new Error("Unknown color");
  const next = cloneState(state);
  const piece = next.pieces.find((item) => item.id === pieceId);
  if (!piece || piece.colors[axis] == null) return next;
  if (isCenterPiece(piece, next.size)) return next;
  piece.colors[axis] = color;
  return next;
}

export function stickerGrid(state) {
  return FACE_LETTERS.map((face) => {
    const cells = [];
    for (let row = 0; row < state.size; row++) {
      for (let col = 0; col < state.size; col++) {
        const sticker = stickerAt(state, face, row, col);
        cells.push({
          face,
          row,
          col,
          pieceId: sticker.piece.id,
          axis: sticker.axis,
          color: sticker.color,
          locked: isCenterPiece(sticker.piece, state.size),
        });
      }
    }
    return { face, cells };
  });
}

export function colorCountsOk(state) {
  const need = state.size * state.size;
  const counts = Object.fromEntries(FACE_LETTERS.map((face) => [face, 0]));
  const facelets = toFacelets(state);
  for (const color of facelets) {
    if (counts[color] == null) return { ok: false, reason: "Unknown sticker color." };
    counts[color]++;
  }
  for (const face of FACE_LETTERS) {
    if (counts[face] !== need) {
      return {
        ok: false,
        reason: `Each color needs ${need} stickers. ${COLOR_NAMES[face]} has ${counts[face]}.`,
      };
    }
  }
  if (state.size === 3) {
    const centers = [4, 13, 22, 31, 40, 49];
    for (let i = 0; i < 6; i++) {
      if (facelets[centers[i]] !== FACE_LETTERS[i]) {
        return { ok: false, reason: "Center stickers stay fixed on a 3×3." };
      }
    }
  }
  return { ok: true, facelets };
}

const FACES = ["U", "D", "L", "R", "F", "B"];
const SUFFIXES = ["", "'", "2"];

export function randomScramble(size, random = Math.random) {
  const length = size === 2 ? 12 : 22;
  const moves = [];
  let previous = "";
  let guard = 0;
  while (moves.length < length && guard < length * 20) {
    guard++;
    const face = FACES[(random() * FACES.length) | 0];
    if (face === previous) continue;
    previous = face;
    moves.push(face + SUFFIXES[(random() * SUFFIXES.length) | 0]);
  }
  return moves.join(" ");
}

export function invertMove(token) {
  parseMove(token);
  if (token.endsWith("2")) return token;
  if (token.endsWith("'")) return token[0];
  return `${token[0]}'`;
}

export function invertAlgorithm(algorithm) {
  const tokens = algorithm.trim() ? algorithm.trim().split(/\s+/) : [];
  return tokens.reverse().map(invertMove).join(" ");
}

// Used by the view to spin the same layer the model turns.
export function moveRotation(token) {
  const move = parseMove(token);
  return { axis: move.axis, layer: move.layer, angle: move.angle };
}

export { AXIS_COLOR };
