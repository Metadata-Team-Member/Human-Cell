/**
 * Pure, unit-tested math timelines for The Human Cell v2:
 * - Distance-driven Nuclear Envelope glass transparency & nuclear machinery spool-up
 * - 6-stage DNA Replication timeline inside the nucleus
 * - Detailed multi-virus attack timelines (Polyhedral Adenovirus, Spherical Enveloped,
 *   Helical TMV mismatch, Complex Bacteriophage mismatch + Bacterial Syringe Injection)
 */

export const DNA_DURATION = 90;

/** Stage 1. Playback starts at chromatin unwinding, never mid-fork. */
export const DNA_START_TIME = 0;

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

/**
 * Distance-driven nuclear envelope opacity:
 * Far away (dist >= 5.2) -> rich translucent purple (0.90)
 * Close / inside (dist <= 2.35) -> crystal-clear glass (0.10) so you fly straight inside!
 */
export function evaluateNucleusOpacity(distanceToNucleus) {
  const t = smootherstep((distanceToNucleus - 2.35) / (5.2 - 2.35));
  return lerp(0.10, 0.90, t);
}

/**
 * Living nuclear machinery spool-up factor (0.25 gentle idle -> 1.0 full active inside nucleus)
 */
export function evaluateNuclearActivity(distanceToNucleus) {
  const inside = 1.0 - smootherstep((distanceToNucleus - 2.4) / (4.6 - 2.4));
  return lerp(0.25, 1.0, inside);
}

export const DNA_STAGES = [
  {
    id: 1,
    start: 0,
    end: 15,
    short: "1. Chromatin Unwinds",
    title: "1. Chromatin Unwinds & Topoisomerase Relieves Tension",
    caption:
      "Inside the transparent nuclear envelope, loose euchromatin unwinds into a glowing DNA double helix while Topoisomerase relaxes supercoiling ahead of the fork."
  },
  {
    id: 2,
    start: 15,
    end: 30,
    short: "2. Helicase Unzips",
    title: "2. Helicase Unzips the Double Helix",
    caption:
      "The ring-shaped Helicase enzyme glides along the helix, breaking hydrogen bonds between A–T and C–G base pairs to open a Y-shaped replication fork."
  },
  {
    id: 3,
    start: 30,
    end: 45,
    short: "3. Primase Primers",
    title: "3. Primase Lays Short RNA Primers",
    caption:
      "Primase lays short emerald RNA primers on both antiparallel template strands (3'→5' and 5'→3') so DNA Polymerase has a starting hook."
  },
  {
    id: 4,
    start: 45,
    end: 60,
    short: "4. Leading & Lagging",
    title: "4. Leading Strand & Lagging Okazaki Fragments",
    caption:
      "Two DNA Polymerase clamps copy simultaneously: one synthesises the continuous leading strand (5'→3'), while the other builds the lagging strand in stitched Okazaki fragments."
  },
  {
    id: 5,
    start: 60,
    end: 75,
    short: "5. Proofread & Ligase",
    title: "5. Proofreading & DNA Ligase Sealing",
    caption:
      "DNA Polymerase proofreads every A–T and C–G match for accuracy while DNA Ligase seals the backbone nicks between Okazaki fragments."
  },
  {
    id: 6,
    start: 75,
    end: 90,
    short: "6. Two Identical Helices",
    title: "6. Two Identical Semi-Conservative Helices",
    caption:
      "Replication completes with two identical DNA double helices — each keeping one original template strand paired with one newly built strand."
  }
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
  return {
    t,
    duration: DNA_DURATION,
    stageIndex,
    stage: DNA_STAGES[stageIndex],
    forkProgress: smootherstep((t - 12.0) / 58.0),
    primerProgress: smootherstep((t - 28.0) / 14.0),
    synthesisProgress: smootherstep((t - 40.0) / 32.0),
    ligaseProgress: smootherstep((t - 60.0) / 14.0),
    splitProgress: smootherstep((t - 74.0) / 13.0)
  };
}

// ---------------------------------------------------------------------------
// Multi-Virus Attack Timelines
// ---------------------------------------------------------------------------
export const VIRUS_ATTACK_TIMELINES = {
  polyhedral: {
    duration: 72,
    label: "Polyhedral Virus (Adenovirus) · Nuclear Hijacking",
    stages: [
      {
        start: 0, end: 12, short: "1. Spike Docking",
        title: "1. Glycoprotein Fibre–Receptor Docking",
        caption: "The 20-faced Adenovirus approaches the outer plasma membrane and locks its corner glycoprotein fibres onto a matching host surface receptor."
      },
      {
        start: 12, end: 24, short: "2. Endocytosis",
        title: "2. Clathrin-Mediated Endocytosis",
        caption: "Unable to slip past the hydrophobic bilayer core directly, the virus triggers the plasma membrane to wrap around it inside a membrane-bound Endosome Vesicle."
      },
      {
        start: 24, end: 36, short: "3. Endosomal Escape",
        title: "3. Endosomal Escape of the Icosahedral Capsid",
        caption: "Acidification inside the endosome triggers viral membrane-lytic proteins, rupturing the vesicle and releasing the intact 20-faced icosahedral capsid into the cytosol."
      },
      {
        start: 36, end: 48, short: "4. Dynein Highway",
        title: "4. Dynein Motor Transport on Microtubule Track",
        caption: "A host Dynein motor protein grabs the icosahedral capsid and walks it briskly inward along an existing cytoskeletal Microtubule track toward the centrosome and nucleus."
      },
      {
        start: 48, end: 60, short: "5. Nuclear Pore Injection",
        title: "5. Nuclear Pore Docking & Viral DNA Injection",
        caption: "Docking directly onto an octagonal Nuclear Pore Complex, the capsid disassembles and threads its double-stranded viral DNA and core proteins straight into the nucleus."
      },
      {
        start: 60, end: 72, short: "6. Hijacking & Assembly",
        title: "6. Nuclear Hijacking, Ribosome Translation & Release",
        caption: "Host RNA Polymerase transcribes viral DNA into viral mRNA, which exits to host ribosomes and Rough ER to build new 20-faced Adenoviruses that assemble and exit."
      }
    ]
  },
  spherical: {
    duration: 56,
    label: "Spherical Enveloped Virus · Cytoplasmic Hijacking",
    stages: [
      {
        start: 0, end: 14, short: "1. Spike Binding",
        title: "1. Trimeric Spike–Receptor Binding",
        caption: "Club-shaped surface glycoprotein spikes on the spherical virus lock specifically onto a host cell receptor protruding from the plasma membrane."
      },
      {
        start: 14, end: 28, short: "2. Envelope Fusion",
        title: "2. Direct Lipid Envelope Fusion",
        caption: "Because the virus wears its own phospholipid envelope, its membrane fuses directly with the host phospholipid bilayer — releasing its coiled helical RNA core into the cytoplasm."
      },
      {
        start: 28, end: 42, short: "3. Ribosome Hijack",
        title: "3. Cytoplasmic Ribosome & Rough ER Hijacking",
        caption: "Unlike Adenovirus, this RNA virus never needs the nucleus! Host cytosolic ribosomes and Rough ER immediately read its viral RNA to mass-produce viral spike and capsid proteins."
      },
      {
        start: 42, end: 56, short: "4. Golgi Budding",
        title: "4. Golgi Packaging & Secretory Budding",
        caption: "Fresh helical RNA copies bud through the Golgi apparatus inside spike-studded vesicles and release outside the plasma membrane as new enveloped virions."
      }
    ]
  },
  helical: {
    duration: 24,
    label: "Helical Virus (TMV) · Receptor Mismatch",
    stages: [
      {
        start: 0, end: 12, short: "1. Approach",
        title: "1. Approaching the Human Plasma Membrane",
        caption: "The rod-shaped helical Tobacco Mosaic Virus drifts toward the human cell's glycoprotein receptors and hydrophilic outer surface."
      },
      {
        start: 12, end: 24, short: "2. Receptor Mismatch",
        title: "2. Receptor Mismatch — Blocked!",
        caption: "TMV's helical protein coat has no matching key for human surface receptors (it infects plant cells via leaf wounds and plasmodesmata), so it rebounds harmlessly."
      }
    ]
  },
  complex: {
    duration: 24,
    label: "Complex Virus (Bacteriophage) · Human Cell Mismatch",
    stages: [
      {
        start: 0, end: 12, short: "1. Approach",
        title: "1. Approaching the Human Plasma Membrane",
        caption: "The lunar-lander Bacteriophage descends toward the human cell membrane with its six tail fibres extended."
      },
      {
        start: 12, end: 24, short: "2. Receptor Mismatch",
        title: "2. Receptor Mismatch — Harmless to Humans",
        caption: "Bacteriophage tail fibres only recognise specific bacterial cell-wall receptors, not human glycoproteins — so it detaches without injecting. Try 'Watch Phage Syringe' to see it infect a bacterium!"
      }
    ]
  },
  complex_phage: {
    duration: 30,
    label: "Bacteriophage · Syringe Injection on Bacterial Wall",
    stages: [
      {
        start: 0, end: 10, short: "1. Tail Fibre Landing",
        title: "1. Tail Fibres Anchor on Bacterial Cell Wall",
        caption: "The Bacteriophage lands like a lunar module on a bacterial cell wall, locking all six jointed tail fibres onto bacterial surface receptors."
      },
      {
        start: 10, end: 20, short: "2. Sheath Contraction",
        title: "2. Helical Tail Sheath Contracts Like a Spring",
        caption: "The baseplate locks down and the coiled helical tail sheath contracts sharply, driving the hollow central needle straight through the bacterial wall."
      },
      {
        start: 20, end: 30, short: "3. DNA Syringe",
        title: "3. Pressurised Viral DNA Injection",
        caption: "Tightly packed double-stranded DNA shoots down from the polyhedral head through the core tube directly into the bacterium, leaving the empty protein shell outside."
      }
    ]
  }
};

export function evaluateVirusAttack(attackType, rawTime) {
  const spec = VIRUS_ATTACK_TIMELINES[attackType] || VIRUS_ATTACK_TIMELINES.polyhedral;
  const t = Math.max(0, Math.min(spec.duration, rawTime));
  let stageIndex = spec.stages.length - 1;
  for (let i = 0; i < spec.stages.length; i++) {
    if (t < spec.stages[i].end) {
      stageIndex = i;
      break;
    }
  }
  const st = spec.stages[stageIndex];
  const stageU = smootherstep((t - st.start) / Math.max(0.001, st.end - st.start));
  return {
    attackType,
    t,
    duration: spec.duration,
    label: spec.label,
    stageIndex,
    stage: st,
    stageU,
    progress: clamp01(t / spec.duration)
  };
}
