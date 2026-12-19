/**
 * Smooth, continuous 6-stage timelines for DNA Replication and Virus Infection.
 * Pure math module (no Three.js dependency) so it can be strictly unit-tested
 * for continuity and zero camera jumps.
 */

export const DNA_DURATION = 90;
export const VIRUS_DURATION = 90;

export function clamp01(v) {
  return v <= 0 ? 0 : v >= 1 ? 1 : v;
}

export function smootherstep(t) {
  const x = clamp01(t);
  return x * x * x * (x * (x * 6 - 15) + 10);
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function lerp3(a, b, t) {
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t
  ];
}

function sampleKeyframes3(keyframes, t) {
  if (t <= keyframes[0].t) return keyframes[0].v.slice();
  const last = keyframes[keyframes.length - 1];
  if (t >= last.t) return last.v.slice();
  for (let i = 0; i < keyframes.length - 1; i++) {
    const k0 = keyframes[i];
    const k1 = keyframes[i + 1];
    if (t >= k0.t && t <= k1.t) {
      const u = smootherstep((t - k0.t) / (k1.t - k0.t));
      return lerp3(k0.v, k1.v, u);
    }
  }
  return last.v.slice();
}

export const DNA_STAGES = [
  {
    id: 1,
    start: 0,
    end: 15,
    short: "1. Open Nucleus",
    title: "1. Opening the Nucleus",
    caption:
      "The double-layered nuclear envelope parts smoothly, revealing coiled chromatin unwinding into a DNA double helix with sugar-phosphate backbones and paired bases (A–T, C–G)."
  },
  {
    id: 2,
    start: 15,
    end: 30,
    short: "2. Helicase Unzips",
    title: "2. Helicase Unzips the Helix",
    caption:
      "A ring-shaped Helicase enzyme glides along the double helix, breaking the hydrogen bonds between base pairs to open a Y-shaped replication fork."
  },
  {
    id: 3,
    start: 30,
    end: 45,
    short: "3. Priming Strands",
    title: "3. Primase Lays RNA Primers",
    caption:
      "Because DNA polymerase cannot start from scratch, Primase lays short RNA primers onto both antiparallel template strands (3'→5' and 5'→3') to provide starting hooks."
  },
  {
    id: 4,
    start: 45,
    end: 60,
    short: "4. Leading & Lagging",
    title: "4. Leading & Lagging Strands",
    caption:
      "Two DNA Polymerase complexes move in opposite directions: one builds the leading strand continuously, while the other synthesises the lagging strand in short Okazaki fragments."
  },
  {
    id: 5,
    start: 60,
    end: 75,
    short: "5. Base-Pairing & Proofreading",
    title: "5. Base-Pairing, Proofreading & Ligase",
    caption:
      "Complementary nucleotides (A with T, C with G) snap into place. DNA Polymerase proofreads each match for errors, and DNA Ligase seals the backbone gaps between Okazaki fragments."
  },
  {
    id: 6,
    start: 75,
    end: 90,
    short: "6. Two Identical Helices",
    title: "6. Two Identical DNA Helices",
    caption:
      "Replication finishes with two identical semi-conservative double helices — each retaining one original template strand paired with one newly synthesised strand."
  }
];

const DNA_CAM_POS = [
  { t: 0, v: [6.8, 4.8, 6.8] },
  { t: 14, v: [2.85, 1.55, 3.35] },
  { t: 30, v: [2.15, 0.95, 2.85] },
  { t: 45, v: [1.55, 0.72, 2.75] },
  { t: 60, v: [0.35, 0.78, 2.95] },
  { t: 75, v: [-0.95, 0.95, 3.15] },
  { t: 90, v: [0.0, 1.15, 3.55] }
];

const DNA_CAM_TARGET = [
  { t: 0, v: [0.0, -0.30, 0.0] },
  { t: 15, v: [0.0, -0.05, 0.0] },
  { t: 45, v: [0.05, -0.02, 0.0] },
  { t: 75, v: [0.0, 0.0, 0.0] },
  { t: 90, v: [0.0, 0.0, 0.0] }
];

export function evaluateDnaTimeline(rawTime) {
  const t = Math.max(0, Math.min(DNA_DURATION, rawTime));
  let stageIndex = DNA_STAGES.length - 1;
  for (let i = 0; i < DNA_STAGES.length; i++) {
    if (t < DNA_STAGES[i].end) {
      stageIndex = i;
      break;
    }
  }
  const stage = DNA_STAGES[stageIndex];

  // Nucleus opens smoothly during stage 1 (0..11s) and stays open
  const lidOpen = smootherstep(t / 11.0);
  // DNA helix fades/scales into view (3..12s)
  const dnaReveal = smootherstep((t - 3.0) / 9.0);
  // Helicase enters and unzips from 15..75s (0 -> 1)
  const forkProgress = smootherstep((t - 15.0) / 55.0);
  // Primase active 29..45s
  const primerProgress = smootherstep((t - 30.0) / 14.0);
  // Leading & lagging polymerases build complementary bases 42..74s
  const synthesisProgress = smootherstep((t - 42.0) / 30.0);
  // Ligase seals Okazaki fragments 62..76s
  const ligaseProgress = smootherstep((t - 62.0) / 13.0);
  // Final separation into two clean daughter helices 74..88s
  const splitProgress = smootherstep((t - 74.0) / 13.0);

  return {
    t,
    duration: DNA_DURATION,
    stageIndex,
    stage,
    lidOpen,
    dnaReveal,
    forkProgress,
    primerProgress,
    synthesisProgress,
    ligaseProgress,
    splitProgress,
    cameraPos: sampleKeyframes3(DNA_CAM_POS, t),
    cameraTarget: sampleKeyframes3(DNA_CAM_TARGET, t)
  };
}

export const VIRUS_STAGES = [
  {
    id: 1,
    start: 0,
    end: 15,
    short: "1. Attachment",
    title: "1. Receptor Attachment",
    caption:
      "An enveloped virus approaches the plasma membrane. Its surface spike glycoproteins bind specifically to a matching host cell receptor like a key fitting a lock."
  },
  {
    id: 2,
    start: 15,
    end: 30,
    short: "2. Entry & Uncoating",
    title: "2. Endocytosis & Uncoating",
    caption:
      "The plasma membrane dimples inward, drawing the virus inside an endocytic vesicle. The viral envelope fuses and releases the protective icosahedral capsid into the cytoplasm."
  },
  {
    id: 3,
    start: 30,
    end: 45,
    short: "3. Microtubule Highway",
    title: "3. Highway to the Nucleus",
    caption:
      "Rather than drifting randomly, the viral capsid latches onto a host microtubule track and rides motor proteins (dynein) directly toward the centrosome and nucleus."
  },
  {
    id: 4,
    start: 45,
    end: 60,
    short: "4. Nuclear Injection",
    title: "4. Docking & Nuclear Injection",
    caption:
      "At a Nuclear Pore Complex, the capsid docks and injects its viral genetic material and viral regulatory proteins straight through the pore into the nucleus."
  },
  {
    id: 5,
    start: 60,
    end: 75,
    short: "5. Hijacking Machinery",
    title: "5. Hijacking the Host Cell",
    caption:
      "Inside the nucleus, viral genes co-opt host polymerases to copy viral genomes and transcribe viral mRNA, which exits to host ribosomes, Rough ER, and Golgi to mass-produce viral proteins."
  },
  {
    id: 6,
    start: 75,
    end: 90,
    short: "6. Assembly & Release",
    title: "6. Assembly & Budding Release",
    caption:
      "Fresh viral genomes and proteins assemble into new virions near the plasma membrane, budding outward wrapped in host membrane lipid to infect neighbouring cells."
  }
];

const VIRUS_CAM_POS = [
  { t: 0, v: [8.6, 3.6, 5.8] },
  { t: 15, v: [7.6, 2.8, 4.4] },
  { t: 30, v: [5.9, 3.1, 4.8] },
  { t: 45, v: [3.8, 2.4, 3.8] },
  { t: 60, v: [4.5, 3.6, 5.2] },
  { t: 75, v: [6.8, 4.2, 6.2] },
  { t: 90, v: [8.6, 4.4, 6.6] }
];

const VIRUS_CAM_TARGET = [
  { t: 0, v: [4.8, 0.10, 0.0] },
  { t: 15, v: [4.6, 0.05, 0.0] },
  { t: 30, v: [3.3, -0.15, -0.1] },
  { t: 45, v: [1.1, -0.18, 0.0] },
  { t: 60, v: [0.6, -0.25, 0.4] },
  { t: 75, v: [2.8, -0.10, 1.0] },
  { t: 90, v: [4.2, 0.20, 0.6] }
];

export function evaluateVirusTimeline(rawTime) {
  const t = Math.max(0, Math.min(VIRUS_DURATION, rawTime));
  let stageIndex = VIRUS_STAGES.length - 1;
  for (let i = 0; i < VIRUS_STAGES.length; i++) {
    if (t < VIRUS_STAGES[i].end) {
      stageIndex = i;
      break;
    }
  }
  const stage = VIRUS_STAGES[stageIndex];

  // Approach & dock on receptor (0..14s)
  const approachProgress = smootherstep(t / 13.5);
  // Endocytosis & uncoating (15..29s)
  const entryProgress = smootherstep((t - 15.0) / 14.0);
  // Microtubule ride to nuclear pore (30..45s)
  const highwayProgress = smootherstep((t - 30.0) / 14.5);
  // Nucleus opens during injection & hijacking (45..76s)
  const lidOpen = smootherstep((t - 44.0) / 6.0) * (1.0 - smootherstep((t - 73.0) / 6.0));
  // Injection stream into nucleus (46..59s)
  const injectProgress = smootherstep((t - 46.0) / 12.5);
  // Hijacking pulses to ribosomes/ER/Golgi (60..75s)
  const hijackProgress = smootherstep((t - 60.0) / 14.0);
  // Assembly & budding release (74..90s)
  const releaseProgress = smootherstep((t - 74.0) / 15.0);

  return {
    t,
    duration: VIRUS_DURATION,
    stageIndex,
    stage,
    approachProgress,
    entryProgress,
    highwayProgress,
    lidOpen,
    injectProgress,
    hijackProgress,
    releaseProgress,
    cameraPos: sampleKeyframes3(VIRUS_CAM_POS, t),
    cameraTarget: sampleKeyframes3(VIRUS_CAM_TARGET, t)
  };
}
