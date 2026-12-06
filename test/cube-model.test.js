import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";
import {
  applyAlgorithm,
  colorCountsOk,
  createSolved,
  invertAlgorithm,
  isSolved,
  paintSticker,
  randomScramble,
  solvedFacelets,
  toFacelets,
} from "../js/cube-model.js";

const require = createRequire(import.meta.url);
const Cube = require("../vendor/cube.js");

test("solved 3x3 matches Kociemba facelet order", () => {
  const state = createSolved(3);
  assert.equal(toFacelets(state), new Cube().asString());
  assert.equal(toFacelets(state), solvedFacelets(3));
  assert.equal(isSolved(state), true);
});

test("solved 2x2 has four stickers of each color", () => {
  const state = createSolved(2);
  assert.equal(toFacelets(state), solvedFacelets(2));
  assert.equal(colorCountsOk(state).ok, true);
});

test("every face turn matches cubejs", () => {
  const moves = ["U", "D", "L", "R", "F", "B", "U'", "D'", "L'", "R'", "F'", "B'", "U2", "D2", "L2", "R2", "F2", "B2"];
  for (const move of moves) {
    const got = toFacelets(applyAlgorithm(createSolved(3), move));
    const expected = new Cube().move(move).asString();
    assert.equal(got, expected, move);
  }
});

test("algorithms round-trip through cubejs", () => {
  const algorithms = [
    "R U R' U'",
    "F R U R' U' F'",
    "R U2 R' D' R U' R' D",
    "B' R2 D2 L U' F2 D L2 B R' U2",
  ];
  for (const algorithm of algorithms) {
    const got = toFacelets(applyAlgorithm(createSolved(3), algorithm));
    const expected = new Cube().move(algorithm).asString();
    assert.equal(got, expected, algorithm);
    const restored = applyAlgorithm(createSolved(3), `${algorithm} ${invertAlgorithm(algorithm)}`);
    assert.equal(isSolved(restored), true, algorithm);
  }
});

test("four quarter turns restore both sizes", () => {
  for (const size of [2, 3]) {
    for (const face of ["U", "D", "L", "R", "F", "B"]) {
      const state = applyAlgorithm(createSolved(size), `${face} ${face} ${face} ${face}`);
      assert.equal(isSolved(state), true, `${size} ${face}`);
    }
  }
});

test("scramble stays legal and centers stay put on 3x3", () => {
  let seed = 1;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  const scramble = randomScramble(3, random);
  const state = applyAlgorithm(createSolved(3), scramble);
  const check = colorCountsOk(state);
  assert.equal(check.ok, true, check.reason);
  assert.equal(isSolved(state), false);
  assert.equal(check.facelets, new Cube().move(scramble).asString());
});

test("painting a center is ignored and a corner sticker changes", () => {
  const solved = createSolved(3);
  const center = solved.pieces.find((piece) => piece.x === 1 && piece.y === 0 && piece.z === 0);
  const paintedCenter = paintSticker(solved, center.id, 0, "U");
  assert.equal(toFacelets(paintedCenter), solvedFacelets(3));
  const corner = solved.pieces.find((piece) => piece.x === 1 && piece.y === 1 && piece.z === 1);
  const painted = paintSticker(solved, corner.id, 2, "R");
  assert.notEqual(toFacelets(painted), solvedFacelets(3));
  assert.equal(colorCountsOk(painted).ok, false);
});
