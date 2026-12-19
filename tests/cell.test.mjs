import test from "node:test";
import assert from "node:assert/strict";
import { ORGANELLES, DEFAULT_CAMERA, getOrganelleById } from "../src/organelles.js";
import {
  DNA_DURATION,
  DNA_STAGES,
  evaluateDnaTimeline,
  VIRUS_DURATION,
  VIRUS_STAGES,
  evaluateVirusTimeline
} from "../src/timelines.js";

test("Organelle dataset has all 10 required structures with complete histology fields", () => {
  assert.equal(ORGANELLES.length, 10);
  const ids = new Set(ORGANELLES.map((o) => o.id));
  for (const required of [
    "membrane",
    "nucleus",
    "mitochondria",
    "rough_er",
    "smooth_er",
    "golgi",
    "ribosomes",
    "lysosomes",
    "peroxisomes",
    "centrosome"
  ]) {
    assert.ok(ids.has(required), `Missing organelle: ${required}`);
  }

  // Distinct shape symbols for colour-blind accessibility
  const symbols = new Set(ORGANELLES.map((o) => o.symbol));
  assert.equal(symbols.size, 10, "Every organelle must have a unique shape symbol");

  for (const o of ORGANELLES) {
    assert.ok(o.name.length > 2);
    assert.ok(o.scale.length > 2);
    assert.ok(o.summary.length > 15);
    assert.ok(o.structure.length > 30);
    assert.ok(Array.isArray(o.functions) && o.functions.length >= 3);
    assert.equal(o.focus.pos.length, 3);
    assert.equal(o.focus.target.length, 3);
    assert.equal(o.labelPos.length, 3);
  }
  assert.equal(getOrganelleById("nucleus").hasNucleusAction, true);
  assert.equal(DEFAULT_CAMERA.pos.length, 3);
});

function dist3(a, b) {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

test("DNA Replication timeline covers 6 contiguous stages with zero camera jumps", () => {
  assert.equal(DNA_STAGES.length, 6);
  assert.equal(DNA_STAGES[0].start, 0);
  assert.equal(DNA_STAGES[5].end, DNA_DURATION);
  for (let i = 0; i < 5; i++) {
    assert.equal(DNA_STAGES[i].end, DNA_STAGES[i + 1].start);
  }

  let prev = evaluateDnaTimeline(0);
  for (let t = 0.25; t <= DNA_DURATION; t += 0.25) {
    const cur = evaluateDnaTimeline(t);
    assert.ok(dist3(prev.cameraPos, cur.cameraPos) < 0.25, `Camera jump at t=${t}`);
    assert.ok(dist3(prev.cameraTarget, cur.cameraTarget) < 0.15, `Target jump at t=${t}`);
    assert.ok(cur.lidOpen >= 0 && cur.lidOpen <= 1);
    assert.ok(cur.forkProgress >= prev.forkProgress - 1e-9);
    prev = cur;
  }
  assert.equal(evaluateDnaTimeline(DNA_DURATION).splitProgress, 1);
});

test("Virus Infection timeline covers 6 contiguous stages with zero camera jumps", () => {
  assert.equal(VIRUS_STAGES.length, 6);
  assert.equal(VIRUS_STAGES[0].start, 0);
  assert.equal(VIRUS_STAGES[5].end, VIRUS_DURATION);
  for (let i = 0; i < 5; i++) {
    assert.equal(VIRUS_STAGES[i].end, VIRUS_STAGES[i + 1].start);
  }

  let prev = evaluateVirusTimeline(0);
  for (let t = 0.25; t <= VIRUS_DURATION; t += 0.25) {
    const cur = evaluateVirusTimeline(t);
    assert.ok(dist3(prev.cameraPos, cur.cameraPos) < 0.25, `Virus camera jump at t=${t}`);
    assert.ok(dist3(prev.cameraTarget, cur.cameraTarget) < 0.25, `Virus target jump at t=${t}`);
    assert.ok(cur.lidOpen >= 0 && cur.lidOpen <= 1);
    prev = cur;
  }
  assert.equal(evaluateVirusTimeline(VIRUS_DURATION).releaseProgress, 1);
});
