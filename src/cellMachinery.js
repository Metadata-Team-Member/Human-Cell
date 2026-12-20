import * as THREE from "three";
import { spriteScaleFactor, kinesinHandPose, kinesinTrackProgress } from "./controlsMath.js";

export const MITO_LABELS = {
  synthase: [0.28, 1.05, 0.02],
  mtdna: [-0.48, 0.16, 0.46]
};

export function make3DLabel(text, accentHex = "#63d2c6", scaleX = 1.65) {
  const font = "600 28px system-ui, -apple-system, sans-serif";
  const probe = document.createElement("canvas").getContext("2d");
  probe.font = font;
  const textW = Math.ceil(probe.measureText(text).width);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(720, textW + 88);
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
  ctx.font = font;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 1);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, opacity: 0 });
  const sprite = new THREE.Sprite(mat);
  const widthScale = scaleX * (canvas.width / 720);
  sprite.scale.set(widthScale, scaleX * (104 / 720), 1);
  sprite.userData.baseScale = sprite.scale.clone();
  sprite.renderOrder = 25;
  return sprite;
}

const watchedLabels = new Set();
const _labelWorld = new THREE.Vector3();

export function watchLabels(root) {
  if (!root) return;
  root.traverse((obj) => {
    if (obj.isSprite && obj.userData.baseScale) watchedLabels.add(obj);
  });
}

export function updateLabelScales(camera) {
  for (const sprite of watchedLabels) {
    if (!sprite.parent) {
      watchedLabels.delete(sprite);
      continue;
    }
    const base = sprite.userData.baseScale;
    sprite.getWorldPosition(_labelWorld);
    const factor = spriteScaleFactor(camera.position.distanceTo(_labelWorld));
    sprite.scale.set(base.x * factor, base.y * factor, base.z * factor);
  }
}

export function cloneRig(src) {
  const rig = src.clone(true);
  rig.traverse((o) => {
    if (o.isMesh && o.material) {
      o.material = Array.isArray(o.material) ? o.material.map((m) => m.clone()) : o.material.clone();
    }
  });
  return rig;
}

function geometryCenter(mesh) {
  if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
  return mesh.geometry.boundingBox.getCenter(new THREE.Vector3());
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
  const lblSynth = make3DLabel("F0/F1 ATP Synthase (Cristae)", "#fde047", 1.55);
  const lblMtDna = make3DLabel("Circular mtDNA & H⁺ Gradient", "#5eead4", 1.48);
  lblSynth.position.set(...MITO_LABELS.synthase);
  lblMtDna.position.set(...MITO_LABELS.mtdna);
  group.add(lblSynth, lblMtDna);

  let spinPhase = 0;
  let atpStars = null;
  let synthases = null;
  const SYNTH_SCALE = 0.24;

  function mountAtpModel(template) {
    if (!template) return;
    atpStars = [];
    for (let i = 0; i < 8; i++) {
      const star = cloneRig(template);
      star.scale.setScalar(0.13);
      group.add(star);
      const p3 = star.getObjectByName("Phosphate_3");
      atpStars.push({ mesh: star, p3, idx: i % turbineOffsets.length, phase: i / 8, angle: i * 1.1 });
    }
    for (const a of atps) a.mesh.visible = false;
  }

  function mountAtpSynthase(template) {
    if (!template) return;
    synthases = turbineOffsets.map(([tx, ty, tz], i) => {
      const rig = cloneRig(template);
      rig.scale.setScalar(SYNTH_SCALE);
      rig.position.set(tx, ty - 0.02, tz);
      rig.rotation.y = i * 0.85;
      group.add(rig);
      const alphas = [1, 2, 3].map((n) => rig.getObjectByName(`F1_Alpha_${n}`)).filter(Boolean);
      const betas = [1, 2, 3].map((n) => rig.getObjectByName(`F1_Beta_${n}`)).filter(Boolean);
      return {
        rig,
        rotor: rig.getObjectByName("F0_C_Ring_Rotor"),
        gamma: rig.getObjectByName("Central_Gamma_Stalk"),
        catalytic: alphas.concat(betas)
      };
    });
    for (const head of turbines) {
      if (head.parent) head.parent.visible = false;
    }
  }

  function channelPoint(index, out) {
    const [tx, ty, tz] = turbineOffsets[index];
    const yaw = synthases ? synthases[index].rig.rotation.y : 0;
    const radial = 0.237 * SYNTH_SCALE;
    out.set(
      tx + radial * Math.cos(yaw),
      ty - 0.02 + -0.325 * SYNTH_SCALE,
      tz - radial * Math.sin(yaw)
    );
    return out;
  }

  const _channel = new THREE.Vector3();

  function update(dt, elapsed, camDistToMito, showLabels, motionScale = 1) {
    const proximityBoost = 1.0 + 1.8 * Math.max(0, Math.min(1, (4.5 - camDistToMito) / 2.6));
    spinPhase += dt * 2.8 * proximityBoost * Math.max(motionScale, 0.15);

    if (synthases) {
      synthases.forEach((synth, i) => {
        const spin = spinPhase * 1.35 + i * 0.4;
        if (synth.rotor) synth.rotor.rotation.y = spin;
        if (synth.gamma) synth.gamma.rotation.y = spin;
        const step = Math.floor(spinPhase * 1.7 + i) % Math.max(1, synth.catalytic.length);
        synth.catalytic.forEach((mesh, k) => {
          if (mesh.material && mesh.material.emissiveIntensity !== undefined) {
            mesh.material.emissiveIntensity = k === step ? 1.05 : 0.2;
          }
        });
      });
    } else {
      for (let i = 0; i < turbines.length; i++) {
        turbines[i].rotation.y = spinPhase + i * 0.9;
      }
      turbMat.emissiveIntensity = 0.55 + 0.35 * (proximityBoost - 1.0) / 1.8;
    }

    for (const p of protons) {
      const u = (elapsed * 0.48 * Math.max(motionScale, 0.2) * (0.7 + 0.3 * proximityBoost) + p.phase) % 1.0;
      const [tx, ty, tz] = turbineOffsets[p.idx];
      if (synthases) channelPoint(p.idx, _channel);
      else _channel.set(tx, ty, tz);
      p.mesh.position.set(
        _channel.x + Math.cos(u * Math.PI * 2 + p.phase * 6) * 0.1 * (1 - u),
        _channel.y - 0.08 + u * 0.22,
        _channel.z + Math.sin(u * Math.PI * 2 + p.phase * 6) * 0.1 * (1 - u)
      );
    }

    const packets = atpStars || atps;
    for (const a of packets) {
      const u = (elapsed * 0.34 * Math.max(motionScale, 0.2) * (0.7 + 0.3 * proximityBoost) + a.phase) % 1.0;
      const [tx, ty, tz] = turbineOffsets[a.idx];
      const launchY = synthases ? ty + 0.5 * SYNTH_SCALE : ty + 0.1;
      a.mesh.position.set(
        tx + Math.cos(a.angle) * u * 0.42,
        launchY + u * 0.62,
        tz + Math.sin(a.angle) * u * 0.42
      );
      const sc = Math.sin(u * Math.PI);
      if (atpStars) a.mesh.scale.setScalar(0.13 * Math.max(0.35, sc));
      else a.mesh.scale.setScalar(Math.max(0.01, sc * 1.15));
      a.mesh.rotation.y = elapsed * 3.0 * Math.max(motionScale, 0.2);
      if (a.p3) {
        const release = u > 0.42 ? (u - 0.42) / 0.58 : 0;
        a.p3.position.set(0.22 * release, 0.1 * release, 0);
      }
    }

    const alpha = showLabels ? Math.max(0, Math.min(1, (4.6 - camDistToMito) / 1.8)) : 0;
    lblSynth.material.opacity = alpha * 0.96;
    lblSynth.visible = alpha > 0.03;
    lblMtDna.material.opacity = alpha * 0.92;
    lblMtDna.visible = alpha > 0.03;
  }

  return { group, update, mountAtpModel, mountAtpSynthase };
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
  const spanX = 1.35;
  const baseRadius = 0.14;
  const turns = 2.3;

  const beadGeo = new THREE.SphereGeometry(0.022, 10, 8);
  const rungGeo = new THREE.CylinderGeometry(0.009, 0.009, 1, 8);
  rungGeo.rotateZ(Math.PI / 2);
  const linkGeo = new THREE.CylinderGeometry(0.010, 0.010, 1, 8);
  linkGeo.rotateZ(Math.PI / 2);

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

  const linksA = [];
  const linksB = [];
  const newLinksA = [];
  const newLinksB = [];
  for (let i = 0; i < numPairs - 1; i++) {
    const linkA = new THREE.Mesh(linkGeo, matOrigA);
    const linkB = new THREE.Mesh(linkGeo, matOrigB);
    const newLinkA = new THREE.Mesh(linkGeo, matNewA);
    const newLinkB = new THREE.Mesh(linkGeo, matNewB);
    group.add(linkA, linkB, newLinkA, newLinkB);
    linksA.push(linkA);
    linksB.push(linkB);
    newLinksA.push(newLinkA);
    newLinksB.push(newLinkB);
  }

  // Enzymes: Topoisomerase, Helicase, Primase, Leading/Lagging DNA Polymerases, DNA Ligase
  const topoisomerase = new THREE.Mesh(
    new THREE.TorusGeometry(0.19, 0.020, 10, 16),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.65, roughness: 0.26 })
  );
  topoisomerase.rotation.y = Math.PI / 2;
  group.add(topoisomerase);

  const helicase = new THREE.Group();
  const helRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.21, 0.022, 10, 18),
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
    new THREE.TorusGeometry(0.14, 0.022, 10, 16, Math.PI * 1.45),
    new THREE.MeshStandardMaterial({ color: 0x2dd4bf, emissive: 0x0f766e, emissiveIntensity: 0.62, roughness: 0.26 })
  );
  const polyLag = new THREE.Mesh(
    new THREE.TorusGeometry(0.14, 0.022, 10, 16, Math.PI * 1.45),
    new THREE.MeshStandardMaterial({ color: 0xfb923c, emissive: 0xc2410c, emissiveIntensity: 0.62, roughness: 0.26 })
  );
  const ligase = new THREE.Mesh(
    new THREE.TorusGeometry(0.12, 0.018, 10, 16),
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
  const mrnaGeo = new THREE.SphereGeometry(0.018, 8, 6);
  const mrnaLinkGeo = new THREE.CylinderGeometry(0.008, 0.008, 1, 6);
  mrnaLinkGeo.rotateZ(Math.PI / 2);
  const mrnaMat = new THREE.MeshStandardMaterial({ color: 0xfde047, emissive: 0xeab308, emissiveIntensity: 0.85 });
  const mrnaLinks = [];
  for (let i = 0; i < 10; i++) {
    const b = new THREE.Mesh(mrnaGeo, mrnaMat);
    group.add(b);
    mrnaBeads.push(b);
    if (i < 9) {
      const link = new THREE.Mesh(mrnaLinkGeo, mrnaMat);
      group.add(link);
      mrnaLinks.push(link);
    }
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

  let helicaseRig = null;
  let topoRig = null;
  let rnapRig = null;
  let subunits = [];
  let pocketCenters = [];
  let polyRigLead = null;
  let polyRigLag = null;
  let atpStars = [];
  const viral = { active: false, mix: 0 };
  const viralBeads = [];
  const viralBeadGeo = new THREE.SphereGeometry(0.016, 8, 6);
  const viralBeadMat = new THREE.MeshStandardMaterial({ color: 0xfde047, emissive: 0xeab308, emissiveIntensity: 0.9 });
  for (let i = 0; i < 8; i++) {
    const b = new THREE.Mesh(viralBeadGeo, viralBeadMat);
    b.visible = false;
    group.add(b);
    viralBeads.push(b);
  }
  const viralLabel = make3DLabel("⬟ Host Helicase & Polymerase Hijacked — Replicating Viral Genome!", "#fde047", 1.55);
  group.add(viralLabel);

  function mountNuclearEnzymes(models) {
    if (models.topoisomerase_ii) {
      topoRig = cloneRig(models.topoisomerase_ii);
      topoRig.scale.setScalar(0.55);
      group.add(topoRig);
      topoisomerase.visible = false;
    }
    if (models.rna_polymerase_ii) {
      rnapRig = cloneRig(models.rna_polymerase_ii);
      rnapRig.scale.setScalar(0.38);
      rnapRig.position.set(-0.22, -0.04, 0.06);
      group.add(rnapRig);
      rnaPol.visible = false;
    }
  }

  function mountMolecularModels(models) {
    if (!models) return;
    mountNuclearEnzymes(models);
    if (models.dna_helicase_hexamer) {
      helicaseRig = cloneRig(models.dna_helicase_hexamer);
      helicaseRig.scale.setScalar(0.4);
      group.add(helicaseRig);
      subunits = [];
      pocketCenters = [];
      for (let i = 1; i <= 6; i++) {
        const subunit = helicaseRig.getObjectByName(`Subunit_${i}`);
        if (subunit) {
          const center = geometryCenter(subunit);
          const radial = new THREE.Vector3(0, center.y, center.z);
          if (radial.lengthSq() < 1e-6) radial.set(0, 1, 0);
          radial.normalize();
          subunit.userData.radial = radial;
          subunits.push(subunit);
        }
        const pocket = helicaseRig.getObjectByName(`ATP_Pocket_${i}`);
        pocketCenters.push(pocket ? geometryCenter(pocket) : null);
      }
    }
    if (models.dna_polymerase_clamp) {
      polyRigLead = cloneRig(models.dna_polymerase_clamp);
      polyRigLag = cloneRig(models.dna_polymerase_clamp);
      polyRigLead.scale.setScalar(0.35);
      polyRigLag.scale.setScalar(0.35);
      group.add(polyRigLead, polyRigLag);
    }
    if (models.atp_energy_star && helicaseRig) {
      atpStars = [];
      for (let i = 0; i < 6; i++) {
        const star = cloneRig(models.atp_energy_star);
        star.scale.setScalar(0.16);
        star.visible = false;
        group.add(star);
        atpStars.push({ mesh: star, p3: star.getObjectByName("Phosphate_3"), phase: i / 6 });
      }
    }
  }

  function setViralMode(active, mix = 1) {
    viral.active = Boolean(active);
    viral.mix = Math.max(0, Math.min(1, mix));
  }

  const v0 = new THREE.Vector3();
  const v1 = new THREE.Vector3();
  const vMid = new THREE.Vector3();
  const vDir = new THREE.Vector3();
  const xAxis = new THREE.Vector3(1, 0, 0);
  const mrnaOrigin = new THREE.Vector3(0.12, -0.12, 0.18);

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

  function update(dnaState, elapsed, nuclearActivity, showLabels, motionScale = 1, cleanFocus = false) {
    const forkU = dnaState.forkProgress;
    const forkX = -spanX * 0.5 + spanX * forkU;
    const synthU = dnaState.synthesisProgress;
    const split = dnaState.splitProgress;
    const spin = elapsed * motionScale * (0.35 + 0.45 * nuclearActivity);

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

    for (let i = 0; i < linksA.length; i++) {
      orientRung(linksA[i], items[i].beadA.position, items[i + 1].beadA.position, 1);
      orientRung(linksB[i], items[i].beadB.position, items[i + 1].beadB.position, 1);
      if (items[i].newBeadA.visible && items[i + 1].newBeadA.visible) {
        orientRung(newLinksA[i], items[i].newBeadA.position, items[i + 1].newBeadA.position, 1);
      } else {
        newLinksA[i].visible = false;
      }
      if (items[i].newBeadB.visible && items[i + 1].newBeadB.visible) {
        orientRung(newLinksB[i], items[i].newBeadB.position, items[i + 1].newBeadB.position, 1);
      } else {
        newLinksB[i].visible = false;
      }
    }

    const st = dnaState.stageIndex;
    const topoX = Math.min(spanX * 0.48, forkX + 0.28);
    if (topoRig) {
      topoisomerase.visible = false;
      topoRig.visible = forkU < 0.92;
      topoRig.position.set(topoX, 0, 0);
      topoRig.rotation.set(0, 0, 0);
      const open = 0.04 * Math.sin(elapsed * 2.4 * Math.max(motionScale, 0.3));
      const gateL = topoRig.getObjectByName("Topo_ATPase_Gate_Left");
      const gateR = topoRig.getObjectByName("Topo_ATPase_Gate_Right");
      if (gateL) gateL.position.z = open;
      if (gateR) gateR.position.z = -open;
      const arch = topoRig.getObjectByName("Topo_DNA_Gate_Arch");
      if (arch && arch.material && arch.material.emissiveIntensity !== undefined) {
        arch.material.emissiveIntensity = 0.35 + 0.6 * (0.5 + 0.5 * Math.sin(elapsed * 3));
      }
    } else {
      topoisomerase.visible = forkU < 0.85;
      topoisomerase.position.set(topoX, 0, 0);
      topoisomerase.rotation.x = -elapsed * 1.8;
    }

    helicase.visible = !helicaseRig && st >= 1 && st <= 4 && forkU < 0.98;
    helicase.position.set(forkX, 0, 0);
    helicase.rotation.x = elapsed * 2.4 * motionScale;

    primase.visible = st === 2;
    primase.position.set(forkX - 0.22, 0.32 * Math.sin(elapsed * 2.4), 0.18);

    const showPrimers = dnaState.primerProgress > 0.1 && dnaState.splitProgress < 0.6;
    matPrimer.opacity = showPrimers ? 0.92 * (1 - dnaState.splitProgress) : 0;
    primerA.visible = showPrimers;
    primerB.visible = showPrimers;
    primerA.position.set(-spanX * 0.42, 0.38, 0.10);
    primerB.position.set(-spanX * 0.38, -0.38, -0.10);

    const showPoly = (st === 3 || st === 4 || viral.active) && !polyRigLead;
    const leadX = -spanX * 0.5 + spanX * Math.min(0.95, synthU * 1.02);
    const lagX = -spanX * 0.5 + spanX * Math.min(0.92, Math.max(0.05, synthU * 0.94));
    polyLead.visible = showPoly;
    polyLead.position.set(leadX, 0.28, 0.08);
    polyLead.rotation.z = elapsed * 2.0 * motionScale;

    polyLag.visible = showPoly;
    polyLag.position.set(lagX, -0.28, -0.08);
    polyLag.rotation.z = -elapsed * 2.0 * motionScale;

    ligase.visible = st === 4;
    const ligX = -spanX * 0.18 + spanX * 0.52 * dnaState.ligaseProgress;
    ligase.position.set(ligX, -0.38, 0.12);
    ligase.rotation.x = elapsed * 3.0;

    // RNA Polymerase II spooling mRNA toward nuclear pore
    if (rnapRig) {
      rnaPol.visible = false;
      const mg = rnapRig.getObjectByName("RNAP_Active_Site_Mg");
      if (mg && mg.material && mg.material.emissiveIntensity !== undefined) {
        mg.material.emissiveIntensity = 0.4 + 0.85 * (0.5 + 0.5 * Math.sin(elapsed * 7 * Math.max(motionScale, 0.3)));
      }
      const clamp = rnapRig.getObjectByName("RNAP_Clamp_Upper");
      if (clamp) clamp.position.y = 0.016 * Math.sin(elapsed * 1.7 * Math.max(motionScale, 0.3));
      const tail = rnapRig.getObjectByName("RNAP_CTD_Tail");
      if (tail) {
        tail.rotation.z = 0.16 * Math.sin(elapsed * 2.2);
        tail.rotation.y = 0.1 * Math.sin(elapsed * 1.3);
      }
      mrnaOrigin.set(-0.22 - 0.073, -0.04 + 0.068, 0.06);
    } else {
      mrnaOrigin.set(0.12, -0.12, 0.18);
      rnaPol.rotation.y = elapsed * motionScale * (0.8 + nuclearActivity);
    }
    let exporting = false;
    for (let i = 0; i < mrnaBeads.length; i++) {
      const u = ((elapsed * 0.30 * motionScale * Math.max(viral.active ? 1 : nuclearActivity, 0.15)) + i * 0.085) % 1.0;
      mrnaBeads[i].position.set(
        THREE.MathUtils.lerp(mrnaOrigin.x, 0.02, u),
        THREE.MathUtils.lerp(mrnaOrigin.y, -0.02, u) + Math.sin(u * 7 + i) * 0.035,
        THREE.MathUtils.lerp(mrnaOrigin.z, 1.42, u)
      );
      mrnaBeads[i].scale.setScalar(Math.sin(u * Math.PI) * (viral.active ? 1.25 : 1.1));
      if (u > 0.62) exporting = true;
    }
    for (let i = 0; i < mrnaLinks.length; i++) {
      const gap = mrnaBeads[i].position.distanceTo(mrnaBeads[i + 1].position);
      if (gap > 0.35) mrnaLinks[i].visible = false;
      else orientRung(mrnaLinks[i], mrnaBeads[i].position, mrnaBeads[i + 1].position, 1);
    }
    api.exportingMrna = exporting && (nuclearActivity > 0.2 || viral.active);

    // Labels appear cleanly ONLY when user is inside/close to nucleus (nuclearActivity > 0.65)
    const insideAlpha = showLabels ? Math.max(0, Math.min(1, (nuclearActivity - 0.55) / 0.35)) : 0;
    const topoLabelX = topoRig ? topoRig.position.x : topoisomerase.position.x;
    setLbl(labels.topo, insideAlpha * (st === 0 ? 0.95 : 0), topoLabelX, 0.55, 0.15);
    setLbl(labels.helicase, insideAlpha * (st === 1 || st === 2 ? 0.95 : 0), forkX, 0.52, 0.18);
    setLbl(labels.primase, insideAlpha * (st === 2 ? 0.95 : 0), forkX - 0.25, -0.58, 0.18);
    setLbl(labels.leading, insideAlpha * (st === 3 ? 0.95 : 0), leadX, 0.52, 0.08);
    setLbl(labels.lagging, insideAlpha * (st === 3 ? 0.95 : 0), lagX, -0.52, 0.08);
    setLbl(labels.ligase, insideAlpha * (st === 4 ? 0.95 : 0), ligX, -0.52, 0.08);
    setLbl(labels.rnapol, insideAlpha * (viral.active || cleanFocus ? 0 : 0.90), rnapRig ? -0.05 : 0.2, rnapRig ? 0.28 : -0.55, rnapRig ? 0.12 : 0.45);

    if (helicaseRig) {
      const showH = viral.active || (forkU > 0.04 && forkU < 0.995);
      helicaseRig.visible = showH;
      helicaseRig.position.set(forkX, 0, 0);
      helicaseRig.rotation.set(0, 0, 0);
      const step = subunits.length ? Math.floor(elapsed * 2.1 * Math.max(motionScale, viral.active ? 1 : 0.35)) % subunits.length : 0;
      subunits.forEach((subunit, i) => {
        const active = i === step && showH;
        const mag = active ? 0.14 + 0.05 * Math.sin(elapsed * 18) : 0;
        const radial = subunit.userData.radial;
        subunit.position.set(radial.x * mag, radial.y * mag, radial.z * mag);
        if (subunit.material && subunit.material.emissiveIntensity !== undefined) {
          subunit.material.emissiveIntensity = active ? 0.95 : viral.active ? 0.55 : 0.26;
        }
      });
      helicaseRig.updateMatrixWorld(true);
      for (let i = 0; i < atpStars.length; i++) {
        const star = atpStars[i];
        const pocket = pocketCenters[i];
        star.mesh.visible = showH && Boolean(pocket);
        if (!pocket) continue;
        const target = pocket.clone().multiplyScalar(0.4);
        target.x += forkX;
        const cycle = (elapsed * 0.62 * Math.max(motionScale, 0.35) + star.phase) % 1;
        const approach = cycle < 0.46 ? 1 - cycle / 0.46 : 0;
        const outward = pocket.clone();
        outward.x = 0;
        if (outward.lengthSq() < 1e-6) outward.set(0, 1, 0);
        outward.normalize();
        star.mesh.position.copy(target);
        star.mesh.position.x += 0.22 * approach;
        star.mesh.position.y += outward.y * 0.12 * approach;
        star.mesh.position.z += outward.z * 0.12 * approach;
        const release = cycle > 0.7 ? (cycle - 0.7) / 0.3 : 0;
        if (star.p3) star.p3.position.set(0.28 * release, 0.1 * release, 0.04 * release);
        const pocketMesh = helicaseRig.getObjectByName(`ATP_Pocket_${i + 1}`);
        if (pocketMesh && pocketMesh.material && pocketMesh.material.emissiveIntensity !== undefined) {
          pocketMesh.material.emissiveIntensity = cycle > 0.46 && cycle < 0.74 ? 1.35 : 0.72;
        }
      }
    }

    const showMolPoly = Boolean(polyRigLead) && (st === 3 || st === 4 || viral.active);
    if (polyRigLead) {
      polyRigLead.visible = showMolPoly;
      polyRigLag.visible = showMolPoly;
      polyRigLead.position.set(leadX, 0.16, 0.04);
      polyRigLag.position.set(lagX, -0.16, -0.04);
      polyRigLead.rotation.set(0, 0, 0.2);
      polyRigLag.rotation.set(0, Math.PI, -0.2);
    }

    const showViralDna = viral.active && viral.mix > 0.05;
    for (let i = 0; i < viralBeads.length; i++) {
      const bead = viralBeads[i];
      bead.visible = showViralDna;
      if (!bead.visible) continue;
      const u = (elapsed * 0.4 * Math.max(motionScale, 0.45) + i * 0.11) % 1;
      bead.position.set(forkX + 0.48 - u * 0.62, Math.sin(u * 8 + i) * 0.045, Math.cos(u * 8 + i) * 0.045);
      bead.scale.setScalar(0.7 + 0.5 * Math.sin(u * Math.PI));
    }
    viralLabel.visible = viral.active && showLabels;
    viralLabel.material.opacity = viral.active ? 0.96 : 0;
    viralLabel.position.set(forkX, 0.62, 0.02);
  }

  const api = { group, update, mountMolecularModels, setViralMode, exportingMrna: false };
  return api;
}

const _up = new THREE.Vector3(0, 1, 0);
const _normal = new THREE.Vector3();

export function createTranslatingRibosome(template) {
  const group = new THREE.Group();
  const rig = cloneRig(template);
  group.add(rig);
  const trnaA = rig.getObjectByName("tRNA_A_Site");
  const trnaP = rig.getObjectByName("tRNA_P_Site");
  const trnaE = rig.getObjectByName("tRNA_E_Site");
  const peptide = rig.getObjectByName("Nascent_Polypeptide");
  const mrna = rig.getObjectByName("mRNA_Strand");
  for (const mesh of [trnaA, trnaP, trnaE, peptide, mrna]) {
    if (mesh && mesh.material) {
      mesh.material = mesh.material.clone();
      mesh.material.transparent = true;
    }
  }
  const codonBeads = [];
  const beadGeo = new THREE.SphereGeometry(0.020, 8, 6);
  const beadMat = new THREE.MeshStandardMaterial({ color: 0xfde047, emissive: 0xeab308, emissiveIntensity: 0.85 });
  for (let i = 0; i < 5; i++) {
    const bead = new THREE.Mesh(beadGeo, beadMat);
    bead.visible = false;
    rig.add(bead);
    codonBeads.push(bead);
  }
  const label = make3DLabel("80S Ribosome · A → P → E sites", "#facc15", 0.95);
  const hijackLabel = make3DLabel("● Host 80S Ribosome Hijacked — Translating Viral Proteins!", "#fde047", 1.05);
  label.position.set(0, 0.52, 0);
  hijackLabel.position.set(0, 0.56, 0);
  group.add(label, hijackLabel);
  let hijack = false;

  function setHijack(on) {
    hijack = Boolean(on);
  }

  function update(elapsed, showLabels, motionScale = 1) {
    const pace = Math.max(motionScale, hijack ? 1 : 0.35);
    const slide = (elapsed * 0.42 * pace) % 1;
    const hop = slide < 0.72 ? slide / 0.72 : 0;
    if (trnaA) trnaA.position.x = -0.16 * hop;
    if (trnaP) trnaP.position.x = -0.16 * hop;
    if (trnaE) {
      trnaE.position.x = -0.1 * hop;
      if (trnaE.material) trnaE.material.opacity = 1 - hop * 0.72;
    }
    if (mrna) {
      mrna.position.x = -0.06 * hop;
      if (mrna.material && mrna.material.emissive) {
        mrna.material.emissive.set(hijack ? 0xfde047 : 0x854d0e);
        mrna.material.emissiveIntensity = hijack ? 0.9 : 0.25;
      }
    }
    if (peptide) {
      const grow = 1 + 0.32 * hop;
      peptide.scale.set(1, grow, 1);
      peptide.position.y = 0.45 * (1 - grow);
    }
    for (let i = 0; i < codonBeads.length; i++) {
      const bead = codonBeads[i];
      bead.visible = hijack;
      if (!bead.visible) continue;
      const u = (slide + i * 0.18) % 1;
      bead.position.set(-0.55 + u * 1.05, -0.03, -0.05);
    }
    const show = showLabels ? 0.95 : 0;
    label.visible = !hijack && show > 0;
    label.material.opacity = hijack ? 0 : show;
    hijackLabel.visible = hijack;
    hijackLabel.material.opacity = hijack ? 0.96 : 0;
  }

  return { group, rig, update, setHijack };
}

export function createNuclearPores(template) {
  const group = new THREE.Group();
  const specs = [
    { n: [1, 0, 0], role: "viral" },
    { n: [0, 0, 1], role: "mrna" },
    { n: [-1, 0, 0], role: "other" },
    { n: [0, 0, -1], role: "other" },
    { n: [0.72, 0.42, 0.55], role: "other" },
    { n: [-0.62, 0.48, 0.62], role: "other" },
    { n: [0.5, -0.42, -0.76], role: "other" },
    { n: [-0.7, -0.32, 0.64], role: "other" },
    { n: [0.22, 0.78, -0.58], role: "other" },
    { n: [-0.28, -0.72, -0.64], role: "other" }
  ];
  const pores = specs.map((spec, i) => {
    const rig = cloneRig(template);
    rig.scale.setScalar(0.4);
    _normal.set(spec.n[0], spec.n[1], spec.n[2]).normalize();
    rig.position.copy(_normal).multiplyScalar(1.7);
    rig.quaternion.setFromUnitVectors(_up, _normal);
    group.add(rig);
    return {
      rig,
      role: spec.role,
      phase: i * 0.6,
      filaments: rig.getObjectByName("NPC_Cytoplasmic_Filaments"),
      channel: rig.getObjectByName("NPC_FG_Channel_Mesh")
    };
  });
  let viralTraffic = false;
  let mrnaTraffic = false;

  function setEnvelopeOpacity(opacity) {
    const faded = Math.max(0.16, Math.min(1, opacity));
    for (const pore of pores) {
      const keep = (pore.role === "viral" && viralTraffic) || (pore.role === "mrna" && mrnaTraffic);
      const value = keep ? Math.max(faded, 0.55) : faded;
      pore.rig.traverse((obj) => {
        if (!obj.material) return;
        obj.material.transparent = true;
        obj.material.opacity = value;
        obj.material.depthWrite = value > 0.72;
      });
    }
  }

  function setTraffic(flags) {
    viralTraffic = Boolean(flags && flags.viral);
    mrnaTraffic = Boolean(flags && flags.mrna);
  }

  function update(elapsed, motionScale = 1) {
    const sway = Math.max(motionScale, 0.35);
    for (const pore of pores) {
      const busy = (pore.role === "viral" && viralTraffic) || (pore.role === "mrna" && mrnaTraffic);
      const amp = busy ? 0.16 : 0.07;
      if (pore.filaments) {
        pore.filaments.rotation.z = Math.sin(elapsed * 1.35 * sway + pore.phase) * amp;
        pore.filaments.rotation.x = Math.cos(elapsed * 1.05 * sway + pore.phase) * amp * 0.65;
      }
      if (pore.channel && pore.channel.material && pore.channel.material.emissiveIntensity !== undefined) {
        const pulse = busy ? 0.85 + 0.45 * Math.sin(elapsed * 6 + pore.phase) : 0.28;
        pore.channel.material.emissiveIntensity = pulse;
      }
    }
  }

  return { group, setEnvelopeOpacity, setTraffic, update };
}

const _kinX = new THREE.Vector3();
const _kinY = new THREE.Vector3();
const _kinZ = new THREE.Vector3();
const _kinUp = new THREE.Vector3(0, 1, 0);
const _kinPos = new THREE.Vector3();
const _kinTan = new THREE.Vector3();
const _kinBasis = new THREE.Matrix4();

export function createKinesinHighway(template) {
  const group = new THREE.Group();
  const start = new THREE.Vector3(2.25, -0.22, 2.05);
  const end = new THREE.Vector3(3.78, 0.02, 3.68);
  const mid = start.clone().lerp(end, 0.5);
  mid.y += 0.16;
  const curve = new THREE.CatmullRomCurve3([start, mid, end]);
  group.add(new THREE.Mesh(
    new THREE.TubeGeometry(curve, 28, 0.018, 6, false),
    new THREE.MeshStandardMaterial({ color: 0x4ade80, emissive: 0x166534, emissiveIntensity: 0.4, roughness: 0.35 })
  ));
  const label = make3DLabel("Kinesin-1 · Outward Vesicle Transport (+ end)", "#4ade80", 1.25);
  label.position.copy(mid);
  label.position.y += 0.62;
  group.add(label);

  const vesicleGeo = new THREE.SphereGeometry(0.065, 10, 8);
  const walkers = [];
  for (let i = 0; i < 3; i++) {
    const rig = template ? cloneRig(template) : new THREE.Group();
    rig.scale.setScalar(0.28);
    group.add(rig);
    const vesicle = new THREE.Mesh(
      vesicleGeo,
      new THREE.MeshStandardMaterial({ color: 0xf4a261, emissive: 0xc2410c, emissiveIntensity: 0.75, transparent: true })
    );
    group.add(vesicle);
    walkers.push({
      rig,
      vesicle,
      phase: i / 3,
      headL: rig.getObjectByName("Kinesin_Head_Left"),
      headR: rig.getObjectByName("Kinesin_Head_Right"),
      neckL: rig.getObjectByName("Kinesin_Neck_Linker_Left"),
      neckR: rig.getObjectByName("Kinesin_Neck_Linker_Right")
    });
  }

  function update(elapsed, motionScale = 1, showLabels = true) {
    label.visible = showLabels;
    const pace = Math.max(motionScale, 0.25);
    for (const walker of walkers) {
      const track = kinesinTrackProgress(elapsed * pace, walker.phase, 0.11);
      curve.getPointAt(track.progress, _kinPos);
      curve.getTangentAt(Math.min(0.999, track.progress), _kinTan);
      _kinX.copy(_kinTan).normalize();
      _kinUp.set(0, 1, 0);
      if (Math.abs(_kinX.dot(_kinUp)) > 0.92) _kinUp.set(0, 0, 1);
      _kinZ.crossVectors(_kinX, _kinUp).normalize();
      _kinY.crossVectors(_kinZ, _kinX).normalize();
      _kinBasis.makeBasis(_kinX, _kinY, _kinZ);
      walker.rig.quaternion.setFromRotationMatrix(_kinBasis);
      walker.rig.position.copy(_kinPos).addScaledVector(_kinY, 0.1);
      const pose = kinesinHandPose(elapsed * 1.7 * pace + walker.phase);
      if (walker.headL) walker.headL.position.x = pose.headLeftX;
      if (walker.headR) walker.headR.position.x = pose.headRightX;
      if (walker.neckL) walker.neckL.rotation.z = pose.neckLeft;
      if (walker.neckR) walker.neckR.rotation.z = pose.neckRight;
      if (track.released) {
        const spill = (track.progress - 0.88) / 0.12;
        walker.vesicle.position.copy(end).addScaledVector(_kinX, 0.28 * spill);
        walker.vesicle.position.y += 0.04;
        walker.vesicle.material.opacity = Math.max(0.05, 1 - spill);
        walker.vesicle.scale.setScalar(0.85 + spill * 0.8);
      } else {
        walker.vesicle.position.copy(walker.rig.position).addScaledVector(_kinY, 0.16);
        walker.vesicle.material.opacity = 1;
        walker.vesicle.scale.setScalar(1);
      }
    }
  }

  return { group, update };
}
