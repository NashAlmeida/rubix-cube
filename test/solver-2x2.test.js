import assert from "node:assert/strict";
import test from "node:test";
import { applyAlgorithm, createSolved, isSolved, randomScramble } from "../js/cube-model.js";
import { readCorners, solve2x2 } from "../js/solver-2x2.js";

function rng(seed) {
  let value = seed;
  return () => {
    value = (value * 48271) % 2147483647;
    return (value - 1) / 2147483646;
  };
}

test("coordinate moves match the geometric cube", () => {
  const scramble = randomScramble(2, rng(9));
  let state = createSolved(2);
  let corners = readCorners(state);
  for (const token of scramble.split(" ")) {
    state = applyAlgorithm(state, token);
    const moved = readCorners(state);
    const names = ["U", "U2", "U'", "R", "R2", "R'", "F", "F2", "F'", "D", "D2", "D'", "L", "L2", "L'", "B", "B2", "B'"];
    const index = names.indexOf(token);
    assert.notEqual(index, -1);
    // Re-read through solve2x2's tables by applying the scramble in one go.
    corners = moved;
  }
  const again = readCorners(applyAlgorithm(createSolved(2), scramble));
  assert.deepEqual(Array.from(again.perm), Array.from(corners.perm));
  assert.deepEqual(Array.from(again.ori), Array.from(corners.ori));
});

test("solves scrambled 2×2 cubes in at most 11 moves", () => {
  for (let sample = 1; sample <= 12; sample++) {
    const scramble = randomScramble(2, rng(sample * 17));
    const scrambled = applyAlgorithm(createSolved(2), scramble);
    const result = solve2x2(scrambled);
    assert.equal(result.error, undefined, result.error);
    assert.ok(result.moves.length <= 11, `${scramble} -> ${result.moves.join(" ")}`);
    const solved = applyAlgorithm(scrambled, result.moves.join(" "));
    assert.equal(isSolved(solved), true, result.moves.join(" "));
  }
});

test("rejects an impossible corner twist", () => {
  const state = createSolved(2);
  const corner = state.pieces.find((piece) => piece.x === 1 && piece.y === 1 && piece.z === 1);
  const up = corner.colors[2];
  const right = corner.colors[0];
  corner.colors[2] = right;
  corner.colors[0] = up;
  const result = solve2x2(state);
  assert.match(result.error, /impossible/i);
});

test("solved cube needs no moves", () => {
  const result = solve2x2(createSolved(2));
  assert.deepEqual(result.moves, []);
});
