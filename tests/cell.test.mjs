import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ORGANELLES, VIRUSES, ZONES, getOrganelleById, getVirusById } from "../src/organelles.js";
import {
  DNA_DURATION,
  DNA_START_TIME,
  DNA_STAGES,
  evaluateDnaTimeline,
  evaluateNucleusOpacity,
  evaluateNuclearActivity,
  VIRUS_ATTACK_TIMELINES,
  evaluateVirusAttack
} from "../src/timelines.js";
import { MAX_PITCH_RAD, clampPitch, safeHorizontalRight, createScrubState, spriteScaleFactor, isInteractInFront, interactSearchLimit, pickClosestToView, kinesinHandPose, kinesinTrackProgress, iggDefenceState, getFocusVisibility, shouldShowIggPatrolLabel } from "../src/controlsMath.js";
import { MITO_LABELS } from "../src/cellMachinery.js";

const indexHtml = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const mainSrc = readFileSync(new URL("../src/main.js", import.meta.url), "utf8");
const machinerySrc = readFileSync(new URL("../src/cellMachinery.js", import.meta.url), "utf8");
const stylesSrc = readFileSync(new URL("../css/styles.css", import.meta.url), "utf8");

function zoneButtonText(zone) {
  const match = indexHtml.match(new RegExp(`data-zone="${zone}"[^>]*>([^<]+)</button>`));
  assert.ok(match, `missing zone button ${zone}`);
  return match[1].trim();
}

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
  assert.equal(Object.keys(ZONES).length, 6);
  assert.ok(ZONES.ribosomes);
  assert.equal(ZONES.ribosomes.target[0], 0.25);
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
  assert.equal(VIRUS_ATTACK_TIMELINES.polyhedral.stages.length, 6);
  assert.equal(VIRUS_ATTACK_TIMELINES.spherical.stages.length, 4);
  assert.equal(VIRUS_ATTACK_TIMELINES.helical.stages.length, 2);
  assert.equal(VIRUS_ATTACK_TIMELINES.complex.stages.length, 2);
});

test("HUD zone symbols match organelle glyphs and the membrane is not Golgi", () => {
  assert.equal(getOrganelleById("membrane").symbol, "◎");
  assert.equal(getOrganelleById("golgi").symbol, "≡");
  assert.equal(getOrganelleById("mitochondria").symbol, "⬢");
  assert.equal(getOrganelleById("nucleus").symbol, "◉");
  assert.ok(zoneButtonText("bilayer").startsWith("◎"));
  assert.equal(zoneButtonText("bilayer").includes("≡"), false);
  assert.ok(zoneButtonText("mitochondrion").includes("⬢"));
  assert.ok(zoneButtonText("nucleus").includes("◉"));
  assert.ok(zoneButtonText("viruses").includes(getVirusById("polyhedral").symbol));
  assert.ok(zoneButtonText("ribosomes").startsWith(getOrganelleById("ribosomes").symbol));
  assert.ok(zoneButtonText("overview").startsWith("★"));
  assert.equal(zoneButtonText("overview").includes("⌖"), false);
  assert.equal(zoneButtonText("overview").includes("□"), false);
  const used = new Set([...ORGANELLES, ...VIRUSES].map((item) => item.symbol));
  assert.equal(used.has("★"), false);
  assert.equal(zoneButtonText("overview").includes("◎"), false);
  assert.equal(zoneButtonText("overview").includes("≡"), false);
  assert.equal(zoneButtonText("overview").includes("◉"), false);
});

test("DNA playback starts at stage 1, not mid-fork", () => {
  assert.equal(DNA_START_TIME, 0);
  assert.equal(evaluateDnaTimeline(DNA_START_TIME).stageIndex, 0);
  assert.match(mainSrc, /dnaTime:\s*DNA_START_TIME/);
  assert.doesNotMatch(mainSrc, /dnaTime:\s*46/);
});

test("Strafe right stays a finite horizontal vector when looking straight up or down", () => {
  const ahead = safeHorizontalRight([0, 0, -1]);
  assert.ok(Math.abs(ahead[0] - 1) < 1e-6);
  assert.ok(Math.abs(ahead[1]) < 1e-6);
  assert.ok(Math.abs(ahead[2]) < 1e-6);

  for (const forward of [[0, 1, 0], [0, -1, 0], [0, 0.999, 0.01], [0.02, -0.999, 0]]) {
    const right = safeHorizontalRight(forward);
    assert.equal(right.length, 3);
    for (const component of right) assert.ok(Number.isFinite(component));
    const len = Math.hypot(...right);
    assert.ok(Math.abs(len - 1) < 1e-6);
    assert.ok(Math.abs(right[1]) < 1e-6);
  }

  assert.equal(clampPitch(Math.PI / 2), MAX_PITCH_RAD);
  assert.equal(clampPitch(-2), -MAX_PITCH_RAD);
  assert.equal(clampPitch(Number.NaN), 0);
  assert.ok(MAX_PITCH_RAD < Math.PI / 2);
});

test("Scrubber flag blocks slider writes while dragging and releases on pointerup or change", () => {
  const scrub = createScrubState();
  assert.equal(scrub.shouldWriteSlider(), true);
  scrub.onPointerDown();
  assert.equal(scrub.isScrubbing, true);
  assert.equal(scrub.shouldWriteSlider(), false);
  scrub.onInput();
  assert.equal(scrub.shouldWriteSlider(), false);
  scrub.onPointerUp();
  assert.equal(scrub.shouldWriteSlider(), true);
  scrub.onInput();
  scrub.onChange();
  assert.equal(scrub.isScrubbing, false);
  assert.equal(scrub.shouldWriteSlider(), true);
});

test("Close-up sprite scale shrinks and never exceeds the authored size", () => {
  assert.equal(spriteScaleFactor(0.2), 0.26);
  assert.ok(spriteScaleFactor(1.1) < 0.4);
  assert.ok(spriteScaleFactor(2.2) > 0.45 && spriteScaleFactor(2.2) < 0.6);
  assert.equal(spriteScaleFactor(9), 1);
  assert.equal(spriteScaleFactor(Number.NaN), 0.26);
  assert.ok(spriteScaleFactor(0.5) < spriteScaleFactor(4));
});

test("Interact targeting ignores points behind the camera when the view is tight", () => {
  const cam = [1.2, -0.2, 0.1];
  const look = [-1, 0, 0];
  assert.equal(isInteractInFront(cam, look, [0.2, -0.2, 0.1], 0.45), true);
  assert.equal(isInteractInFront(cam, look, [4.2, -0.4, 2.0], 0.45), false);
  assert.equal(interactSearchLimit(true), 2.4);
  assert.equal(interactSearchLimit(false), 14);
  assert.ok(interactSearchLimit(true) < 3);
});

test("v4 molecular models are loaded with a settled fallback and cache key", () => {
  for (const name of ["ribosome_translation", "atp_synthase", "nuclear_pore_complex"]) {
    assert.match(mainSrc, new RegExp(`"${name}"`));
  }
  assert.match(mainSrc, /Promise\.allSettled/);
  assert.match(indexHtml, /styles\.css\?v=7/);
  assert.match(indexHtml, /app\.js\?v=7/);
  assert.match(mainSrc, /glb\?v=7/);
});

test("v6 enzymes, kinesin, and IgG are loaded and their state machines behave", () => {
  for (const name of ["rna_polymerase_ii", "topoisomerase_ii", "kinesin_motor", "antibody_igg"]) {
    assert.match(mainSrc, new RegExp(`"${name}"`));
  }
  assert.match(mainSrc, /createKinesinHighway/);
  assert.match(mainSrc, /createAntibodyPatrol/);
  assert.match(indexHtml, /id="btn-igg"/);
  assert.match(indexHtml, /✚ IgG: Off/);

  const leadRight = kinesinHandPose(0.25);
  const leadLeft = kinesinHandPose(0.75);
  assert.equal(leadRight.leading, "right");
  assert.equal(leadLeft.leading, "left");
  assert.ok(leadRight.headLeftX < 0 && leadRight.headRightX > 0);
  assert.ok(leadLeft.headLeftX > 0 && leadLeft.headRightX < 0);
  assert.notEqual(leadRight.neckLeft, leadLeft.neckLeft);

  const early = kinesinTrackProgress(0.2, 0, 0.12);
  const late = kinesinTrackProgress(0.9 / 0.12, 0, 0.12);
  assert.equal(early.released, false);
  assert.equal(late.released, true);
  assert.ok(late.progress > early.progress);
  assert.ok(late.progress < 1);

  assert.equal(iggDefenceState({ deployed: false }).mode, "off");
  assert.equal(iggDefenceState({ deployed: false, attackStage: 0 }).blocked, false);
  const seeking = iggDefenceState({ deployed: true, distance: 2.4, attackStage: 0 });
  assert.equal(seeking.mode, "seeking");
  assert.equal(seeking.blocked, true);
  const neutral = iggDefenceState({ deployed: true, distance: 0.2, attackStage: 0 });
  assert.equal(neutral.mode, "neutralised");
  assert.equal(neutral.blocked, true);
  assert.match(neutral.label, /Spike Blocked/);
  const inside = iggDefenceState({ deployed: true, distance: 0.1, attackStage: 3 });
  assert.equal(inside.mode, "too-late");
  assert.equal(inside.blocked, false);
  const parked = iggDefenceState({ deployed: true, distance: 0.1, attackStage: null });
  assert.equal(parked.mode, "neutralised");
  assert.equal(parked.blocked, false);
});

test("Procedural DNA, mRNA, and enzyme rings stay sleek", () => {
  assert.match(machinerySrc, /SphereGeometry\(0\.022, 10, 8\)/);
  assert.match(machinerySrc, /CylinderGeometry\(0\.009, 0\.009, 1, 8\)/);
  assert.match(machinerySrc, /CylinderGeometry\(0\.010, 0\.010, 1, 8\)/);
  assert.match(machinerySrc, /SphereGeometry\(0\.018, 8, 6\)/);
  assert.match(machinerySrc, /CylinderGeometry\(0\.008, 0\.008, 1, 6\)/);
  assert.match(machinerySrc, /SphereGeometry\(0\.016, 8, 6\)/);
  assert.match(machinerySrc, /SphereGeometry\(0\.020, 8, 6\)/);
  assert.match(machinerySrc, /TorusGeometry\(0\.19, 0\.020, 10, 16\)/);
  assert.match(machinerySrc, /TorusGeometry\(0\.21, 0\.022, 10, 18\)/);
  assert.match(machinerySrc, /TorusGeometry\(0\.14, 0\.022, 10, 16, Math\.PI \* 1\.45\)/);
  assert.match(machinerySrc, /TorusGeometry\(0\.12, 0\.018, 10, 16\)/);
  assert.doesNotMatch(machinerySrc, /SphereGeometry\(0\.044/);
  assert.doesNotMatch(machinerySrc, /SphereGeometry\(0\.036/);
  assert.doesNotMatch(machinerySrc, /SphereGeometry\(0\.045/);
  assert.doesNotMatch(machinerySrc, /TorusGeometry\(0\.21, 0\.058/);
  const dy = Math.abs(MITO_LABELS.synthase[1] - MITO_LABELS.mtdna[1]);
  const dx = Math.abs(MITO_LABELS.synthase[0] - MITO_LABELS.mtdna[0]);
  assert.ok(dy >= 0.28);
  assert.ok(dx >= 0.28);
});

test("Protein Synthesis [F] prefers the centred hero ribosome over a nearer side Golgi", () => {
  const cam = [0.95, 0.55, 3.35];
  const lookTarget = [0.25, -0.42, 2.05];
  const look = lookTarget.map((value, i) => value - cam[i]);
  const len = Math.hypot(...look);
  look.forEach((_, i) => { look[i] /= len; });
  const picked = pickClosestToView(cam, look, [
    { id: "org:golgi", pos: [2.25, 0.4, 2.05], radius: 3.6 },
    { id: "org:ribosomes", pos: [0.25, -0.5, 2.05], radius: 3.2 },
    { id: "org:lysosomes", pos: [-1.45, 0.18, 3.15], radius: 3.2 }
  ], { minFacing: 0.35, maxDistance: 14, maxLateral: 1.05 });
  assert.equal(picked, "org:ribosomes");

  const nearerSide = pickClosestToView([0, 0, 4], [0, 0, -1], [
    { id: "org:golgi", pos: [1.15, 0.1, 2.6], radius: 6 },
    { id: "org:ribosomes", pos: [0.05, -0.1, 1.2], radius: 6 }
  ]);
  assert.equal(nearerSide, "org:ribosomes");
  assert.match(mainSrc, /registerPickable\("org:ribosomes", ribo\.group\)/);
  assert.match(mainSrc, /pickClosestToView/);
  assert.match(stylesSrc, /--npc-clearance:\s*104px/);
  assert.match(stylesSrc, /--npc-clearance:\s*176px/);
});

test("v7 cache-busting, HUD buttons, and bacterium_host model are wired", () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const mainSrc = readFileSync(new URL("../src/main.js", import.meta.url), "utf8");
  const virusSrc = readFileSync(new URL("../src/virusEngine.js", import.meta.url), "utf8");
  assert.match(html, /css\/styles\.css\?v=7/);
  assert.match(html, /js\/app\.js\?v=7/);
  assert.match(html, /id="btn-label-mode"/);
  assert.match(html, /id="btn-whole-cell"/);
  assert.match(html, /id="btn-igg"/);
  assert.match(html, /id="btn-drawer-toggle"/);
  assert.match(html, /id="btn-focus-mode"/);
  assert.match(mainSrc, /"bacterium_host"/);
  assert.match(mainSrc, /\.glb\?v=7/);
  assert.match(virusSrc, /models\.bacterium_host/);
  assert.match(virusSrc, /Bact_Flagellum/);
});

test("Clean Focus Mode hides clutter during active animations and restores during exploration or Surroundings", () => {
  // DNA Replication in Clean Focus Mode
  const dnaClean = getFocusVisibility({ activeZone: "nucleus", insideNucleusUI: true, attackType: null, focusMode: true });
  assert.equal(dnaClean.isAnimationActive, true);
  assert.equal(dnaClean.cleanFocus, true);
  assert.equal(dnaClean.showNucleusInterior, false);
  assert.equal(dnaClean.showNpcCallouts, false);
  assert.equal(dnaClean.showInteractPrompt, false);
  assert.equal(dnaClean.showBackgroundLabels, false);

  // DNA Replication toggled to Surroundings
  const dnaSurround = getFocusVisibility({ activeZone: "nucleus", insideNucleusUI: true, attackType: null, focusMode: false });
  assert.equal(dnaSurround.cleanFocus, false);
  assert.equal(dnaSurround.showNucleusInterior, true);
  assert.equal(dnaSurround.showNpcCallouts, true);
  assert.equal(dnaSurround.showInteractPrompt, true);
  assert.equal(dnaSurround.showBackgroundLabels, true);

  // Virus Attack in Clean Focus Mode
  const virusClean = getFocusVisibility({ activeZone: "viruses", insideNucleusUI: false, attackType: "complex_phage", focusMode: true });
  assert.equal(virusClean.isAnimationActive, true);
  assert.equal(virusClean.cleanFocus, true);
  assert.equal(virusClean.showNucleusInterior, true);
  assert.equal(virusClean.showNpcCallouts, false);
  assert.equal(virusClean.showInteractPrompt, false);
  assert.equal(virusClean.showBackgroundLabels, false);

  // Free exploration auto-restores everything even with focusMode=true
  const explore = getFocusVisibility({ activeZone: "overview", insideNucleusUI: false, attackType: null, focusMode: true });
  assert.equal(explore.isAnimationActive, false);
  assert.equal(explore.cleanFocus, false);
  assert.equal(explore.showNucleusInterior, true);
  assert.equal(explore.showNpcCallouts, true);
  assert.equal(explore.showInteractPrompt, true);
  assert.equal(explore.showBackgroundLabels, true);
});

test("IgG ambient patrol label stays hidden during an active virus attack to prevent duplicate stacked badges", () => {
  assert.equal(shouldShowIggPatrolLabel(true), false);
  assert.equal(shouldShowIggPatrolLabel(false), true);
});
