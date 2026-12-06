import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";
import { applyAlgorithm, createSolved, isSolved, randomScramble, toFacelets } from "../js/cube-model.js";

const require = createRequire(import.meta.url);
const Cube = require("../vendor/cube.js");
require("../vendor/solve.js");

test("Kociemba solution restores scrambled 3×3 cubes", () => {
  Cube.initSolver();
  let seed = 3;
  const random = () => {
    seed = (seed * 48271) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let sample = 0; sample < 3; sample++) {
    const scramble = randomScramble(3, random);
    const scrambled = applyAlgorithm(createSolved(3), scramble);
    const facelets = toFacelets(scrambled);
    const algorithm = new Cube().move(scramble).solve().trim();
    assert.equal(facelets, new Cube().move(scramble).asString());
    const solved = applyAlgorithm(scrambled, algorithm);
    assert.equal(isSolved(solved), true, `${scramble} => ${algorithm}`);
    assert.ok(algorithm.split(/\s+/).length <= 22);
  }
});
