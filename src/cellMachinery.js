import * as THREE from "three";

export function make3DLabel(text, accentHex = "#63d2c6", scaleX = 1.65) {
  const canvas = document.createElement("canvas");
  canvas.width = 720;
  canvas.height = 104;
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const padX = 18;
  const padY = 16;
  const w = canvas.width - padX * 2;
  const h = canvas.height - padY * 2;
  const r = h / 2;

  ctx.fillStyle = "rgba(10, 17, 34, 0.90)";
  ctx.beginPath();
  ctx.moveTo(padX + r, padY);
  ctx.lineTo(padX + w - r, padY);
  ctx.arcTo(padX + w, padY, padX + w, padY + r, r);
  ctx.lineTo(padX + w, padY + h - r);
  ctx.arcTo(padX + w, padY + h, padX + w - r, padY + h, r);
  ctx.lineTo(padX + r, padY + h);
  ctx.arcTo(padX, padY + h, padX, padY + h - r, r);
  ctx.lineTo(padX, padY + r);
  ctx.arcTo(padX, padY, padX + r, padY, r);
  ctx.closePath();
  ctx.fill();

  ctx.lineWidth = 4;
  ctx.strokeStyle = accentHex;
  ctx.stroke();

  ctx.fillStyle = "#eef3fb";
  ctx.font = "600 28px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 1);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, opacity: 0 });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(scaleX, scaleX * (104 / 720), 1);
  sprite.renderOrder = 25;
  return sprite;
}

// ---------------------------------------------------------------------------
// 1. Plasma Membrane Bilayer Selective Permeability Demo
//    Positioned at primary front-right Transmembrane Channel (1.53, 0.22, 4.60)
// ---------------------------------------------------------------------------
export function createBilayerDemo() {
  const group = new THREE.Group();
  const chanPos = new THREE.Vector3(1.53, 0.22, 4.60);
  const normal = new THREE.Vector3(1.53, 0, 4.60).normalize();
  const tangent = new THREE.Vector3(-normal.z, 0, normal.x).normalize();

  // O2 / CO2 small non-polar molecules crossing straight through the bilayer!
  const o2Geo = new THREE.SphereGeometry(0.055, 10, 8);
  const o2Mat = new THREE.MeshStandardMaterial({ color: 0x67e8f9, emissive: 0x06b6d4, emissiveIntensity: 0.75, roughness: 0.2 });
  const o2Particles = [];
  for (let i = 0; i < 4; i++) {
    const m = new THREE.Mesh(o2Geo, o2Mat);
    group.add(m);
    o2Particles.push({ mesh: m, phase: i * 0.25, lat: -0.75 - i * 0.14 });
  }

  // Charged polar ions (Na+/K+) passing ONLY through the Transmembrane Channel pore!
  const ionGeo = new THREE.OctahedronGeometry(0.068, 0);
  const ionMat = new THREE.MeshStandardMaterial({ color: 0xa5b4fc, emissive: 0x6366f1, emissiveIntensity: 0.85, roughness: 0.2 });
  const ionParticles = [];
  for (let i = 0; i < 3; i++) {
    const m = new THREE.Mesh(ionGeo, ionMat);
    group.add(m);
    ionParticles.push({ mesh: m, phase: i / 3 });
  }

  // Large polar molecules (Glucose/polar solute) bouncing off the Hydrophobic Core!
  const blockedGeo = new THREE.DodecahedronGeometry(0.095, 0);
  const blockedMat = new THREE.MeshStandardMaterial({ color: 0xfb7185, emissive: 0xe11d48, emissiveIntensity: 0.75, roughness: 0.25 });
  const blockedParticles = [];
  for (let i = 0; i < 2; i++) {
    const m = new THREE.Mesh(blockedGeo, blockedMat);
    group.add(m);
    blockedParticles.push({ mesh: m, phase: i * 0.5, lat: 0.82 + i * 0.35 });
  }

  // Proximity 3D structural callouts right over the phospholipid bilayer wall
  const lblHeads = make3DLabel("Hydrophilic Heads (Water-Loving)", "#5eead4", 1.18);
  const lblTails = make3DLabel("Hydrophobic Core (Blocks Polar Ions)", "#fbbf24", 1.24);
  const lblChan = make3DLabel("Transmembrane Channel (Ion Gate)", "#818cf8", 1.22);

  lblHeads.position.copy(chanPos).addScaledVector(tangent, -1.05).add(new THREE.Vector3(0, 0.42, 0));
  lblTails.position.copy(chanPos).addScaledVector(tangent, 1.05).add(new THREE.Vector3(0, 0.42, 0));
  lblChan.position.copy(chanPos).add(new THREE.Vector3(0, 0.78, 0));
  group.add(lblHeads, lblTails, lblChan);

  const tmp = new THREE.Vector3();

  function update(elapsed, camDistToBilayer, showLabels) {
    // Animate O2 drifting cleanly across bilayer (r: 5.55 -> 4.10)
    for (const p of o2Particles) {
      const u = (elapsed * 0.24 + p.phase) % 1.0;
      const distOut = 0.78 - u * 1.48;
      tmp.copy(chanPos).addScaledVector(tangent, p.lat).addScaledVector(normal, distOut);
      tmp.y += 0.08 + Math.sin(u * Math.PI * 2) * 0.04;
      p.mesh.position.copy(tmp);
    }

    // Animate polar ions streaming through the Transmembrane Channel pore
    for (const p of ionParticles) {
      const u = (elapsed * 0.32 + p.phase) % 1.0;
      const distOut = 0.82 - u * 1.64;
      tmp.copy(chanPos).addScaledVector(normal, distOut);
      tmp.y += 0.04;
      p.mesh.position.copy(tmp);
      p.mesh.rotation.y = elapsed * 2.5;
    }

    // Animate large polar molecules approaching hydrophobic tails and bouncing off!
    for (const p of blockedParticles) {
      const u = (elapsed * 0.34 + p.phase) % 1.0;
      // Approach to 0.32 outside rim, bounce back to 1.05
      const bounce = u < 0.45 ? 1.05 - (u / 0.45) * 0.72 : 0.33 + ((u - 0.45) / 0.55) * 0.72;
      tmp.copy(chanPos).addScaledVector(tangent, p.lat).addScaledVector(normal, bounce);
      tmp.y += 0.08 + Math.sin(u * Math.PI) * 0.14;
      p.mesh.position.copy(tmp);
      p.mesh.rotation.x = elapsed * 1.8;
    }

    // Proximity fade for bilayer structural labels (visible when camera flies near wall)
    const alpha = showLabels ? Math.max(0, Math.min(1, (6.2 - camDistToBilayer) / 2.2)) : 0;
    for (const s of [lblHeads, lblTails, lblChan]) {
      s.material.opacity = alpha * 0.96;
      s.visible = alpha > 0.03;
    }
  }

  return { group, anchor: chanPos, update };
}

// ---------------------------------------------------------------------------
// 2. Living Mitochondria Machinery (ATP Synthase turbines, H+ protons, ATP packets)
// ---------------------------------------------------------------------------
export function createMitochondriaMachinery(heroPos) {
  const group = new THREE.Group();
  group.position.copy(heroPos);

  // 5 spinning ATP Synthase molecular turbines mounted along the inner cristae
  const turbines = [];
  const stalkGeo = new THREE.CylinderGeometry(0.018, 0.022, 0.12, 8);
  const headGeo = new THREE.DodecahedronGeometry(0.058, 0);
  const turbMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.65,
    roughness: 0.22,
    metalness: 0.15
  });
  const turbineOffsets = [
    [-0.45, 0.14, 0.06],
    [-0.22, 0.15, -0.08],
    [0.02, 0.16, 0.08],
    [0.24, 0.15, -0.07],
    [0.46, 0.14, 0.05]
  ];
  for (const [tx, ty, tz] of turbineOffsets) {
    const tGroup = new THREE.Group();
    tGroup.position.set(tx, ty, tz);
    const stalk = new THREE.Mesh(stalkGeo, turbMat);
    const head = new THREE.Mesh(headGeo, turbMat);
    head.position.y = 0.075;
    tGroup.add(stalk, head);
    group.add(tGroup);
    turbines.push(head);
  }

  // 12 H+ Proton gradient particles flowing into the cristae turbines
  const protonGeo = new THREE.SphereGeometry(0.028, 8, 6);
  const protonMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.9 });
  const protons = [];
  for (let i = 0; i < 12; i++) {
    const m = new THREE.Mesh(protonGeo, protonMat);
    group.add(m);
    protons.push({ mesh: m, idx: i % turbineOffsets.length, phase: i / 12 });
  }

  // 8 Glowing ATP Energy Packets launching upward into the cytoplasm!
  const atpGeo = new THREE.OctahedronGeometry(0.055, 0);
  const atpMat = new THREE.MeshStandardMaterial({ color: 0xfde047, emissive: 0xeab308, emissiveIntensity: 0.95, roughness: 0.18 });
  const atps = [];
  for (let i = 0; i < 8; i++) {
    const m = new THREE.Mesh(atpGeo, atpMat);
    group.add(m);
    atps.push({ mesh: m, idx: i % turbineOffsets.length, phase: i / 8, angle: i * 1.1 });
  }

  // Proximity 3D labels over the hero mitochondrion
  const lblSynth = make3DLabel("ATP Synthase Turbines (Cristae)", "#fde047", 1.55);
  const lblMtDna = make3DLabel("Circular mtDNA & H⁺ Gradient", "#5eead4", 1.48);
  lblSynth.position.set(0.05, 0.72, 0.0);
  lblMtDna.position.set(-0.35, 0.42, 0.35);
  group.add(lblSynth, lblMtDna);

  let spinPhase = 0;

  function update(dt, elapsed, camDistToMito, showLabels) {
    const proximityBoost = 1.0 + 1.8 * Math.max(0, Math.min(1, (4.5 - camDistToMito) / 2.6));
    spinPhase += dt * 2.8 * proximityBoost;

    for (let i = 0; i < turbines.length; i++) {
      turbines[i].rotation.y = spinPhase + i * 0.9;
    }
    turbMat.emissiveIntensity = 0.55 + 0.35 * (proximityBoost - 1.0) / 1.8;

    for (const p of protons) {
      const u = (elapsed * 0.48 * (0.7 + 0.3 * proximityBoost) + p.phase) % 1.0;
      const [tx, ty, tz] = turbineOffsets[p.idx];
      p.mesh.position.set(
        tx + Math.cos(u * Math.PI * 2 + p.phase * 6) * 0.10 * (1 - u),
        ty - 0.12 + u * 0.24,
        tz + Math.sin(u * Math.PI * 2 + p.phase * 6) * 0.10 * (1 - u)
      );
    }

    for (const a of atps) {
      const u = (elapsed * 0.34 * (0.7 + 0.3 * proximityBoost) + a.phase) % 1.0;
      const [tx, ty, tz] = turbineOffsets[a.idx];
      a.mesh.position.set(
        tx + Math.cos(a.angle) * u * 0.42,
        ty + 0.10 + u * 0.68,
        tz + Math.sin(a.angle) * u * 0.42
      );
      const sc = Math.sin(u * Math.PI) * 1.15;
      a.mesh.scale.setScalar(Math.max(0.01, sc));
      a.mesh.rotation.y = elapsed * 3.0;
    }

    const alpha = showLabels ? Math.max(0, Math.min(1, (4.6 - camDistToMito) / 1.8)) : 0;
    lblSynth.material.opacity = alpha * 0.96;
    lblSynth.visible = alpha > 0.03;
    lblMtDna.material.opacity = alpha * 0.92;
    lblMtDna.visible = alpha > 0.03;
  }

  return { group, update };
}

// ---------------------------------------------------------------------------
// 3. Living Nuclear Machinery (DNA Replication Fork + RNA Pol II Transcription + Ribosome Export)
// ---------------------------------------------------------------------------
const PAIRS = [
  ["A", "T"], ["C", "G"], ["G", "C"], ["T", "A"], ["A", "T"], ["G", "C"],
  ["C", "G"], ["A", "T"], ["T", "A"], ["C", "G"], ["G", "C"], ["A", "T"],
  ["T", "A"], ["G", "C"], ["C", "G"], ["A", "T"], ["G", "C"], ["T", "A"],
  ["C", "G"], ["A", "T"], ["T", "A"], ["G", "C"], ["C", "G"], ["A", "T"]
];
const BASE_COLORS = { A: 0x4ade80, T: 0xfb7185, C: 0xfbbf24, G: 0x38bdf8 };

export function createNuclearMachinery() {
  const group = new THREE.Group();
  group.position.set(0, 0.12, 0);

  const numPairs = PAIRS.length;
  const spanX = 2.05;
  const baseRadius = 0.24;
  const turns = 2.3;

  const beadGeo = new THREE.SphereGeometry(0.044, 10, 8);
  const rungGeo = new THREE.CylinderGeometry(0.018, 0.018, 1, 8);
  rungGeo.rotateZ(Math.PI / 2);

  const matOrigA = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.45, roughness: 0.3 });
  const matOrigB = new THREE.MeshStandardMaterial({ color: 0xc084fc, emissive: 0x7e22ce, emissiveIntensity: 0.45, roughness: 0.3 });
  const matNewA = new THREE.MeshStandardMaterial({ color: 0x5eead4, emissive: 0x0d9488, emissiveIntensity: 0.55, roughness: 0.28, transparent: true, opacity: 0 });
  const matNewB = new THREE.MeshStandardMaterial({ color: 0xf4a261, emissive: 0xc2410c, emissiveIntensity: 0.55, roughness: 0.28, transparent: true, opacity: 0 });
  const matPrimer = new THREE.MeshStandardMaterial({ color: 0x4ade80, emissive: 0x16a34a, emissiveIntensity: 0.78, roughness: 0.24, transparent: true, opacity: 0 });

  const baseMats = {};
  for (const [k, hex] of Object.entries(BASE_COLORS)) {
    baseMats[k] = new THREE.MeshStandardMaterial({ color: hex, emissive: hex, emissiveIntensity: 0.35, roughness: 0.3 });
  }

  const items = [];
  for (let i = 0; i < numPairs; i++) {
    const [bA, bB] = PAIRS[i];
    const beadA = new THREE.Mesh(beadGeo, matOrigA);
    const beadB = new THREE.Mesh(beadGeo, matOrigB);
    const newBeadA = new THREE.Mesh(beadGeo, matNewA);
    const newBeadB = new THREE.Mesh(beadGeo, matNewB);
    const rungA = new THREE.Mesh(rungGeo, baseMats[bA]);
    const rungB = new THREE.Mesh(rungGeo, baseMats[bB]);
    const newRungA = new THREE.Mesh(rungGeo, baseMats[bB]);
    const newRungB = new THREE.Mesh(rungGeo, baseMats[bA]);
    group.add(beadA, beadB, newBeadA, newBeadB, rungA, rungB, newRungA, newRungB);
    items.push({ i, beadA, beadB, newBeadA, newBeadB, rungA, rungB, newRungA, newRungB });
  }

  // Enzymes: Topoisomerase, Helicase, Primase, Leading/Lagging DNA Polymerases, DNA Ligase
  const topoisomerase = new THREE.Mesh(
    new THREE.TorusGeometry(0.19, 0.045, 10, 16),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.65, roughness: 0.26 })
  );
  topoisomerase.rotation.y = Math.PI / 2;
  group.add(topoisomerase);

  const helicase = new THREE.Group();
  const helRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.21, 0.058, 10, 18),
    new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xd97706, emissiveIntensity: 0.62, roughness: 0.24 })
  );
  helRing.rotation.y = Math.PI / 2;
  helicase.add(helRing);
  group.add(helicase);

  const primase = new THREE.Mesh(
    new THREE.DodecahedronGeometry(0.115, 1),
    new THREE.MeshStandardMaterial({ color: 0x4ade80, emissive: 0x15803d, emissiveIntensity: 0.60, roughness: 0.28 })
  );
  group.add(primase);

  const primerA = new THREE.Mesh(new THREE.CapsuleGeometry(0.038, 0.16, 6, 8), matPrimer);
  primerA.rotation.z = Math.PI / 2;
  const primerB = new THREE.Mesh(new THREE.CapsuleGeometry(0.038, 0.16, 6, 8), matPrimer);
  primerB.rotation.z = Math.PI / 2;
  group.add(primerA, primerB);

  const polyLead = new THREE.Mesh(
    new THREE.TorusGeometry(0.14, 0.055, 10, 16, Math.PI * 1.45),
    new THREE.MeshStandardMaterial({ color: 0x2dd4bf, emissive: 0x0f766e, emissiveIntensity: 0.62, roughness: 0.26 })
  );
  const polyLag = new THREE.Mesh(
    new THREE.TorusGeometry(0.14, 0.055, 10, 16, Math.PI * 1.45),
    new THREE.MeshStandardMaterial({ color: 0xfb923c, emissive: 0xc2410c, emissiveIntensity: 0.62, roughness: 0.26 })
  );
  const ligase = new THREE.Mesh(
    new THREE.TorusGeometry(0.12, 0.042, 10, 16),
    new THREE.MeshStandardMaterial({ color: 0xe879f9, emissive: 0xa21caf, emissiveIntensity: 0.68, roughness: 0.24 })
  );
  ligase.rotation.y = Math.PI / 2;
  group.add(polyLead, polyLag, ligase);

  // Active Transcription: RNA Polymerase II spooling a glowing mRNA strand toward a Nuclear Pore!
  const rnaPol = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.13, 1),
    new THREE.MeshStandardMaterial({ color: 0xf472b6, emissive: 0xdb2777, emissiveIntensity: 0.65, roughness: 0.25 })
  );
  rnaPol.position.set(-0.35, -0.58, 0.52);
  group.add(rnaPol);

  const mrnaBeads = [];
  const mrnaGeo = new THREE.SphereGeometry(0.036, 8, 6);
  const mrnaMat = new THREE.MeshStandardMaterial({ color: 0xfde047, emissive: 0xeab308, emissiveIntensity: 0.85 });
  for (let i = 0; i < 10; i++) {
    const b = new THREE.Mesh(mrnaGeo, mrnaMat);
    group.add(b);
    mrnaBeads.push(b);
  }

  // Crisp 3D labels inside the nucleus (only visible when camera enters nucleus!)
  const labels = {
    topo: make3DLabel("Topoisomerase (Relieves Tension)", "#38bdf8", 1.38),
    helicase: make3DLabel("Helicase (Unzips Double Helix)", "#fbbf24", 1.42),
    primase: make3DLabel("Primase (RNA Primers)", "#4ade80", 1.25),
    leading: make3DLabel("Leading Strand (Continuous 5'→3')", "#2dd4bf", 1.50),
    lagging: make3DLabel("Lagging · Okazaki Fragments", "#fb923c", 1.42),
    ligase: make3DLabel("DNA Ligase (Seals Backbone)", "#e879f9", 1.38),
    rnapol: make3DLabel("RNA Polymerase II → mRNA Export", "#f472b6", 1.48)
  };
  for (const s of Object.values(labels)) group.add(s);

  const v0 = new THREE.Vector3();
  const v1 = new THREE.Vector3();
  const vMid = new THREE.Vector3();
  const vDir = new THREE.Vector3();
  const xAxis = new THREE.Vector3(1, 0, 0);

  function orientRung(mesh, pFrom, pTo, frac = 0.48) {
    vMid.lerpVectors(pFrom, pTo, frac * 0.5);
    vDir.subVectors(pTo, pFrom);
    const len = vDir.length();
    if (len < 1e-4) { mesh.visible = false; return; }
    mesh.visible = true;
    mesh.position.copy(vMid);
    mesh.scale.set(len * frac, 1, 1);
    vDir.divideScalar(len);
    mesh.quaternion.setFromUnitVectors(xAxis, vDir);
  }

  function setLbl(sprite, alpha, x, y, z) {
    sprite.material.opacity = alpha;
    sprite.visible = alpha > 0.03;
    sprite.position.set(x, y, z);
  }

  function update(dnaState, elapsed, nuclearActivity, showLabels) {
    const forkU = dnaState.forkProgress;
    const forkX = -spanX * 0.5 + spanX * forkU;
    const synthU = dnaState.synthesisProgress;
    const split = dnaState.splitProgress;
    const spin = elapsed * (0.35 + 0.45 * nuclearActivity);

    matNewA.opacity = Math.min(1, synthU * 1.4);
    matNewB.opacity = Math.min(1, synthU * 1.4);

    for (let i = 0; i < numPairs; i++) {
      const item = items[i];
      const u = i / (numPairs - 1);
      const x = -spanX * 0.5 + spanX * u;
      const theta = u * Math.PI * 2 * turns + spin;
      const behindFork = Math.max(0, Math.min(1, (forkU - u) / 0.14));
      const branchOffset = (0.36 + 0.12 * split) * behindFork;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      const rA = baseRadius * (1.0 - 0.16 * behindFork + 0.16 * split);

      const yA = branchOffset + rA * cosT;
      const zA = rA * sinT;
      const yB = -branchOffset - rA * cosT;
      const zB = -rA * sinT;

      item.beadA.position.set(x, yA, zA);
      item.beadB.position.set(x, yB, zB);

      if (behindFork < 0.5) {
        v0.set(x, yA, zA);
        v1.set(x, yB, zB);
        orientRung(item.rungA, v0, v1, 0.48);
        orientRung(item.rungB, v1, v0, 0.48);
        item.newBeadA.visible = false;
        item.newBeadB.visible = false;
        item.newRungA.visible = false;
        item.newRungB.visible = false;
      } else {
        const nyA = branchOffset - rA * cosT;
        const nzA = -rA * sinT;
        const nyB = -branchOffset + rA * cosT;
        const nzB = rA * sinT;

        v0.set(x, yA, zA); v1.set(x, nyA, nzA);
        orientRung(item.rungA, v0, v1, 0.44);
        v0.set(x, yB, zB); v1.set(x, nyB, nzB);
        orientRung(item.rungB, v0, v1, 0.44);

        const leadBuilt = u <= Math.min(forkU - 0.02, synthU * 1.05);
        item.newBeadA.visible = leadBuilt && synthU > 0.02;
        item.newRungA.visible = item.newBeadA.visible;
        if (item.newBeadA.visible) {
          item.newBeadA.position.set(x, nyA, nzA);
          v0.set(x, nyA, nzA); v1.set(x, yA, zA);
          orientRung(item.newRungA, v0, v1, 0.44);
        }

        const isOkazakiGap = (i === 7 || i === 15) && dnaState.ligaseProgress < 0.65;
        const lagBuilt = u <= Math.min(forkU - 0.04, synthU * 0.98) && !isOkazakiGap;
        item.newBeadB.visible = lagBuilt && synthU > 0.05;
        item.newRungB.visible = item.newBeadB.visible;
        if (item.newBeadB.visible) {
          item.newBeadB.position.set(x, nyB, nzB);
          v0.set(x, nyB, nzB); v1.set(x, yB, zB);
          orientRung(item.newRungB, v0, v1, 0.44);
        }
      }
    }

    const st = dnaState.stageIndex;
    topoisomerase.visible = forkU < 0.85;
    topoisomerase.position.set(Math.min(spanX * 0.48, forkX + 0.34), 0, 0);
    topoisomerase.rotation.x = -elapsed * 1.8;

    helicase.visible = st >= 1 && st <= 4 && forkU < 0.98;
    helicase.position.set(forkX, 0, 0);
    helicase.rotation.x = elapsed * 2.4;

    primase.visible = st === 2;
    primase.position.set(forkX - 0.22, 0.32 * Math.sin(elapsed * 2.4), 0.18);

    const showPrimers = dnaState.primerProgress > 0.1 && dnaState.splitProgress < 0.6;
    matPrimer.opacity = showPrimers ? 0.92 * (1 - dnaState.splitProgress) : 0;
    primerA.visible = showPrimers;
    primerB.visible = showPrimers;
    primerA.position.set(-spanX * 0.42, 0.38, 0.10);
    primerB.position.set(-spanX * 0.38, -0.38, -0.10);

    const showPoly = st === 3 || st === 4;
    const leadX = -spanX * 0.5 + spanX * Math.min(0.95, synthU * 1.02);
    const lagX = -spanX * 0.5 + spanX * Math.min(0.92, Math.max(0.05, synthU * 0.94));
    polyLead.visible = showPoly;
    polyLead.position.set(leadX, 0.40, 0.14);
    polyLead.rotation.z = elapsed * 2.0;

    polyLag.visible = showPoly;
    polyLag.position.set(lagX, -0.40, -0.14);
    polyLag.rotation.z = -elapsed * 2.0;

    ligase.visible = st === 4;
    const ligX = -spanX * 0.18 + spanX * 0.52 * dnaState.ligaseProgress;
    ligase.position.set(ligX, -0.38, 0.12);
    ligase.rotation.x = elapsed * 3.0;

    // RNA Polymerase II spooling mRNA toward nuclear pore
    rnaPol.rotation.y = elapsed * (0.8 + nuclearActivity);
    for (let i = 0; i < mrnaBeads.length; i++) {
      const u = ((elapsed * 0.30 * nuclearActivity) + i * 0.085) % 1.0;
      mrnaBeads[i].position.set(
        -0.35 + u * 1.65,
        -0.58 + Math.sin(u * Math.PI * 3) * 0.10 + u * 0.15,
        0.52 + u * 0.55
      );
      mrnaBeads[i].scale.setScalar(Math.sin(u * Math.PI) * 1.1);
    }

    // Labels appear cleanly ONLY when user is inside/close to nucleus (nuclearActivity > 0.65)
    const insideAlpha = showLabels ? Math.max(0, Math.min(1, (nuclearActivity - 0.55) / 0.35)) : 0;
    setLbl(labels.topo, insideAlpha * (st === 0 ? 0.95 : 0), topoisomerase.position.x, 0.55, 0.15);
    setLbl(labels.helicase, insideAlpha * (st === 1 || st === 2 ? 0.95 : 0), forkX, 0.52, 0.18);
    setLbl(labels.primase, insideAlpha * (st === 2 ? 0.95 : 0), forkX - 0.25, -0.58, 0.18);
    setLbl(labels.leading, insideAlpha * (st === 3 ? 0.95 : 0), leadX, 0.78, 0.12);
    setLbl(labels.lagging, insideAlpha * (st === 3 ? 0.95 : 0), lagX, -0.78, 0.12);
    setLbl(labels.ligase, insideAlpha * (st === 4 ? 0.95 : 0), ligX, -0.78, 0.12);
    setLbl(labels.rnapol, insideAlpha * 0.90, 0.35, -0.82, 0.85);
  }

  return { group, update };
}
