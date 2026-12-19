import test from "node:test";
import assert from "node:assert/strict";
import { ORGANELLES, VIRUSES, ZONES, getOrganelleById, getVirusById } from "../src/organelles.js";
import {
  DNA_DURATION,
  DNA_STAGES,
  evaluateDnaTimeline,
  evaluateNucleusOpacity,
  evaluateNuclearActivity,
  VIRUS_ATTACK_TIMELINES,
  evaluateVirusAttack
} from "../src/timelines.js";

test("All 10 organelles and 4 virus morphologies are complete and colour-blind accessible", () => {
  assert.equal(ORGANELLES.length, 10);
  assert.equal(new Set(ORGANELLES.map((o) => o.symbol)).size, 10);
  for (const o of ORGANELLES) {
    assert.ok(o.structure.length > 30);
    assert.ok(o.functions.length >= 3);
    assert.ok(o.npcStatus.length > 10);
    assert.equal(o.npcPos.length, 3);
  }
  assert.ok(getOrganelleById("membrane").structure.toLowerCase().includes("hydrophobic"));
  assert.ok(getOrganelleById("membrane").structure.toLowerCase().includes("hydrophilic"));

  assert.equal(VIRUSES.length, 4);
  for (const id of ["helical", "polyhedral", "spherical", "complex"]) {
    const v = getVirusById(id);
    assert.ok(v, `Missing virus: ${id}`);
    assert.equal(v.stagePos.length, 3);
  }
  assert.equal(Object.keys(ZONES).length, 5);
});

test("Distance-driven nuclear transparency smoothly turns glass-clear as camera approaches", () => {
  const farOp = evaluateNucleusOpacity(8.0);
  const midOp = evaluateNucleusOpacity(3.8);
  const insideOp = evaluateNucleusOpacity(1.8);
  assert.ok(farOp >= 0.88);
  assert.ok(insideOp <= 0.12);
  assert.ok(farOp > midOp && midOp > insideOp);

  const farAct = evaluateNuclearActivity(8.0);
  const insideAct = evaluateNuclearActivity(1.8);
  assert.ok(insideAct > farAct && insideAct >= 0.98);
});

test("DNA Replication timeline covers 6 contiguous stages cleanly", () => {
  assert.equal(DNA_STAGES.length, 6);
  assert.equal(DNA_STAGES[0].start, 0);
  assert.equal(DNA_STAGES[5].end, DNA_DURATION);
  let prevFork = 0;
  for (let t = 0; t <= DNA_DURATION; t += 1) {
    const s = evaluateDnaTimeline(t);
    assert.ok(s.forkProgress >= prevFork - 1e-9);
    prevFork = s.forkProgress;
  }
  assert.equal(evaluateDnaTimeline(DNA_DURATION).splitProgress, 1);
});

test("All 5 virus attack timelines (including Bacteriophage syringe) are contiguous and bounded", () => {
  for (const type of ["polyhedral", "spherical", "helical", "complex", "complex_phage"]) {
    const spec = VIRUS_ATTACK_TIMELINES[type];
    assert.ok(spec && spec.stages.length >= 2);
    assert.equal(spec.stages[0].start, 0);
    assert.equal(spec.stages[spec.stages.length - 1].end, spec.duration);
    for (let i = 0; i < spec.stages.length - 1; i++) {
      assert.equal(spec.stages[i].end, spec.stages[i + 1].start);
    }
    const mid = evaluateVirusAttack(type, spec.duration * 0.5);
    assert.ok(mid.progress >= 0.49 && mid.progress <= 0.51);
  }
});
