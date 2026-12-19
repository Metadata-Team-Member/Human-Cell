import * as THREE from "three";

const PAIRS = [
  ["A", "T"], ["C", "G"], ["G", "C"], ["T", "A"], ["A", "T"], ["G", "C"],
  ["C", "G"], ["A", "T"], ["T", "A"], ["C", "G"], ["G", "C"], ["A", "T"],
  ["T", "A"], ["G", "C"], ["C", "G"], ["A", "T"], ["G", "C"], ["T", "A"],
  ["C", "G"], ["A", "T"], ["T", "A"], ["G", "C"], ["C", "G"], ["A", "T"]
];

const BASE_COLORS = {
  A: 0x4ade80, // Emerald
  T: 0xfb7185, // Rose
  C: 0xfbbf24, // Amber
  G: 0x38bdf8  // Sky
};

function makeSpriteLabel(text, accentHex = "#63d2c6") {
  const canvas = document.createElement("canvas");
  canvas.width = 720;
  canvas.height = 112;
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Pill background
  const padX = 18;
  const padY = 18;
  const w = canvas.width - padX * 2;
  const h = canvas.height - padY * 2;
  const r = h / 2;

  ctx.fillStyle = "rgba(12, 18, 34, 0.90)";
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
  sprite.scale.set(1.62, 0.26, 1);
  sprite.renderOrder = 25;
  return sprite;
}

export function createDnaReplicationRig() {
  const group = new THREE.Group();
  group.position.set(0, -0.05, 0);
  group.visible = false;

  const numPairs = PAIRS.length;
  const spanX = 2.25;
  const baseRadius = 0.28;
  const turns = 2.4;

  // Reusable geometries
  const backboneBeadGeo = new THREE.SphereGeometry(0.052, 12, 10);
  const rungGeo = new THREE.CylinderGeometry(0.022, 0.022, 1, 8);
  rungGeo.rotateZ(Math.PI / 2); // align along X by default; we'll orient via quaternion

  const matOrigA = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.45, roughness: 0.3 });
  const matOrigB = new THREE.MeshStandardMaterial({ color: 0xc084fc, emissive: 0x7e22ce, emissiveIntensity: 0.45, roughness: 0.3 });
  const matNewA = new THREE.MeshStandardMaterial({ color: 0x63d2c6, emissive: 0x0d9488, emissiveIntensity: 0.55, roughness: 0.28, transparent: true, opacity: 0 });
  const matNewB = new THREE.MeshStandardMaterial({ color: 0xf4a261, emissive: 0xc2410c, emissiveIntensity: 0.55, roughness: 0.28, transparent: true, opacity: 0 });
  const matPrimer = new THREE.MeshStandardMaterial({ color: 0x4ade80, emissive: 0x16a34a, emissiveIntensity: 0.75, roughness: 0.25, transparent: true, opacity: 0 });

  const baseMats = {};
  for (const [k, hex] of Object.entries(BASE_COLORS)) {
    baseMats[k] = new THREE.MeshStandardMaterial({ color: hex, emissive: hex, emissiveIntensity: 0.32, roughness: 0.32 });
  }

  // Per-pair objects (zero per-frame allocations)
  const items = [];
  for (let i = 0; i < numPairs; i++) {
    const [bA, bB] = PAIRS[i];
    const beadA = new THREE.Mesh(backboneBeadGeo, matOrigA);
    const beadB = new THREE.Mesh(backboneBeadGeo, matOrigB);

    const newBeadA = new THREE.Mesh(backboneBeadGeo, matNewA); // pairs with origA (leading)
    const newBeadB = new THREE.Mesh(backboneBeadGeo, matNewB); // pairs with origB (lagging)

    const rungA = new THREE.Mesh(rungGeo, baseMats[bA]);
    const rungB = new THREE.Mesh(rungGeo, baseMats[bB]);
    const newRungA = new THREE.Mesh(rungGeo, baseMats[bB]);
    const newRungB = new THREE.Mesh(rungGeo, baseMats[bA]);

    group.add(beadA, beadB, newBeadA, newBeadB, rungA, rungB, newRungA, newRungB);
    items.push({ i, bA, bB, beadA, beadB, newBeadA, newBeadB, rungA, rungB, newRungA, newRungB });
  }

  // Sculpted Enzyme Complexes
  // 1. Helicase (hexameric golden ring)
  const helicase = new THREE.Group();
  const helRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.24, 0.068, 12, 18),
    new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xd97706, emissiveIntensity: 0.55, roughness: 0.25, metalness: 0.15 })
  );
  helRing.rotation.y = Math.PI / 2;
  helicase.add(helRing);
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    const sub = new THREE.Mesh(
      new THREE.SphereGeometry(0.065, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xf59e0b, emissiveIntensity: 0.4, roughness: 0.3 })
    );
    sub.position.set(0, Math.cos(a) * 0.24, Math.sin(a) * 0.24);
    helicase.add(sub);
  }
  group.add(helicase);

  // 2. Primase complex
  const primase = new THREE.Mesh(
    new THREE.DodecahedronGeometry(0.14, 1),
    new THREE.MeshStandardMaterial({ color: 0x4ade80, emissive: 0x15803d, emissiveIntensity: 0.55, roughness: 0.3 })
  );
  group.add(primase);

  // 3. RNA Primer markers (on leading & lagging strands)
  const primerA = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.18, 6, 10), matPrimer);
  primerA.rotation.z = Math.PI / 2;
  const primerB = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.18, 6, 10), matPrimer);
  primerB.rotation.z = Math.PI / 2;
  group.add(primerA, primerB);

  // 4. DNA Polymerase — Leading Strand (cyan C-clamp)
  const polyLead = new THREE.Mesh(
    new THREE.TorusGeometry(0.16, 0.065, 10, 16, Math.PI * 1.45),
    new THREE.MeshStandardMaterial({ color: 0x2dd4bf, emissive: 0x0f766e, emissiveIntensity: 0.55, roughness: 0.28 })
  );
  group.add(polyLead);

  // 5. DNA Polymerase — Lagging Strand (coral C-clamp)
  const polyLag = new THREE.Mesh(
    new THREE.TorusGeometry(0.16, 0.065, 10, 16, Math.PI * 1.45),
    new THREE.MeshStandardMaterial({ color: 0xfb923c, emissive: 0xc2410c, emissiveIntensity: 0.55, roughness: 0.28 })
  );
  group.add(polyLag);

  // 6. DNA Ligase (violet sealing ring)
  const ligase = new THREE.Mesh(
    new THREE.TorusGeometry(0.14, 0.048, 10, 16),
    new THREE.MeshStandardMaterial({ color: 0xe879f9, emissive: 0xa21caf, emissiveIntensity: 0.65, roughness: 0.25 })
  );
  ligase.rotation.y = Math.PI / 2;
  group.add(ligase);

  // 3D Stage Labels
  const labels = {
    helix: makeSpriteLabel("DNA Double Helix (A–T · C–G)", "#63d2c6"),
    helicase: makeSpriteLabel("Helicase · Unzips Fork", "#fbbf24"),
    primase: makeSpriteLabel("Primase · RNA Primers", "#4ade80"),
    leading: makeSpriteLabel("Leading Strand (Continuous 5'→3')", "#2dd4bf"),
    lagging: makeSpriteLabel("Lagging Strand · Okazaki Fragments", "#fb923c"),
    ligase: makeSpriteLabel("DNA Ligase · Seals Gaps", "#e879f9"),
    done: makeSpriteLabel("2 Identical Semi-Conservative Helices", "#63d2c6")
  };
  for (const s of Object.values(labels)) group.add(s);

  // Reusable scratch vectors (zero per-frame GC)
  const v0 = new THREE.Vector3();
  const v1 = new THREE.Vector3();
  const vMid = new THREE.Vector3();
  const vDir = new THREE.Vector3();
  const xAxis = new THREE.Vector3(1, 0, 0);

  function orientRung(mesh, pFrom, pTo, fraction = 0.48) {
    vMid.lerpVectors(pFrom, pTo, fraction * 0.5);
    vDir.subVectors(pTo, pFrom);
    const len = vDir.length();
    if (len < 1e-4) {
      mesh.visible = false;
      return;
    }
    mesh.visible = true;
    mesh.position.copy(vMid);
    mesh.scale.set(len * fraction, 1, 1);
    vDir.divideScalar(len);
    mesh.quaternion.setFromUnitVectors(xAxis, vDir);
  }

  function setLabel(sprite, visibleAlpha, x, y, z) {
    sprite.material.opacity = visibleAlpha;
    sprite.visible = visibleAlpha > 0.02;
    sprite.position.set(x, y, z);
  }

  function update(state, elapsed) {
    const reveal = state.dnaReveal;
    group.visible = reveal > 0.01;
    if (!group.visible) return;

    const s = 0.35 + 0.65 * reveal;
    group.scale.setScalar(s);

    const forkU = state.forkProgress; // 0 (left) -> 1 (right)
    const forkX = -spanX * 0.5 + spanX * forkU;
    const synthU = state.synthesisProgress;
    const split = state.splitProgress;
    const spin = elapsed * 0.55;

    matNewA.opacity = Math.min(1, synthU * 1.4);
    matNewB.opacity = Math.min(1, synthU * 1.4);

    // Update every base pair along the helix
    for (let i = 0; i < numPairs; i++) {
      const item = items[i];
      const u = i / (numPairs - 1);
      const x = -spanX * 0.5 + spanX * u;
      const theta = u * Math.PI * 2 * turns + spin;

      // How unzipped is this base pair?
      const behindFork = Math.max(0, Math.min(1, (forkU - u) / 0.14));
      const branchOffset = (0.42 + 0.14 * split) * behindFork;

      // Original double helix coordinates
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      // Upper branch (Template A) & Lower branch (Template B)
      const rA = baseRadius * (1.0 - 0.18 * behindFork + 0.18 * split);
      const yA = branchOffset + rA * cosT;
      const zA = rA * sinT;

      const yB = -branchOffset - rA * cosT;
      const zB = -rA * sinT;

      item.beadA.position.set(x, yA, zA);
      item.beadB.position.set(x, yB, zB);

      // Original rungs connect A <-> B ahead of fork, and point inward behind fork
      if (behindFork < 0.5) {
        v0.set(x, yA, zA);
        v1.set(x, yB, zB);
        orientRung(item.rungA, v0, v1, 0.48);
        orientRung(item.rungB, v1, v0, 0.48);
      } else {
        // Daughter A new strand position (opposite origA around branchOffset)
        const nyA = branchOffset - rA * cosT;
        const nzA = -rA * sinT;
        const nyB = -branchOffset + rA * cosT;
        const nzB = rA * sinT;

        v0.set(x, yA, zA);
        v1.set(x, nyA, nzA);
        orientRung(item.rungA, v0, v1, 0.44);

        v0.set(x, yB, zB);
        v1.set(x, nyB, nzB);
        orientRung(item.rungB, v0, v1, 0.44);

        // Leading strand (continuous synthesis behind fork up to synthU)
        const leadBuilt = u <= Math.min(forkU - 0.02, synthU * 1.05);
        item.newBeadA.visible = leadBuilt && synthU > 0.02;
        item.newRungA.visible = item.newBeadA.visible;
        if (item.newBeadA.visible) {
          item.newBeadA.position.set(x, nyA, nzA);
          v0.set(x, nyA, nzA);
          v1.set(x, yA, zA);
          orientRung(item.newRungA, v0, v1, 0.44);
        }

        // Lagging strand (synthesised in Okazaki fragments with visible small gaps until Ligase seals them!)
        const isOkazakiGap = (i === 7 || i === 15) && state.ligaseProgress < 0.65;
        const lagBuilt = u <= Math.min(forkU - 0.04, synthU * 0.98) && !isOkazakiGap;
        item.newBeadB.visible = lagBuilt && synthU > 0.05;
        item.newRungB.visible = item.newBeadB.visible;
        if (item.newBeadB.visible) {
          item.newBeadB.position.set(x, nyB, nzB);
          v0.set(x, nyB, nzB);
          v1.set(x, yB, zB);
          orientRung(item.newRungB, v0, v1, 0.44);
        }
        continue;
      }

      item.newBeadA.visible = false;
      item.newBeadB.visible = false;
      item.newRungA.visible = false;
      item.newRungB.visible = false;
    }

    // Helicase sits right at the replication fork (Stages 2–5)
    const helAlpha = state.stageIndex >= 1 && state.stageIndex <= 4 ? 1 : 0;
    helicase.visible = helAlpha > 0 && forkU < 0.98;
    helicase.position.set(forkX, 0, 0);
    helicase.rotation.x = elapsed * 2.2;

    // Primase & RNA primers (Stage 3)
    const showPrimase = state.stageIndex === 2;
    primase.visible = showPrimase;
    primase.position.set(forkX - 0.25, 0.36 * Math.sin(elapsed * 2.4), 0.22);
    primase.rotation.y = elapsed * 1.6;

    const showPrimers = state.primerProgress > 0.1 && state.splitProgress < 0.6;
    matPrimer.opacity = showPrimers ? 0.92 * (1 - state.splitProgress) : 0;
    primerA.visible = showPrimers;
    primerB.visible = showPrimers;
    primerA.position.set(-spanX * 0.42, 0.44, 0.12);
    primerB.position.set(-spanX * 0.38, -0.44, -0.12);

    // DNA Polymerases (Stages 4–5)
    const showPoly = state.stageIndex === 3 || state.stageIndex === 4;
    const leadX = -spanX * 0.5 + spanX * Math.min(0.95, synthU * 1.02);
    const lagX = -spanX * 0.5 + spanX * Math.min(0.92, Math.max(0.05, synthU * 0.94));
    polyLead.visible = showPoly;
    polyLead.position.set(leadX, 0.48, 0.16);
    polyLead.rotation.z = elapsed * 1.8;

    polyLag.visible = showPoly;
    polyLag.position.set(lagX, -0.48, -0.16);
    polyLag.rotation.z = -elapsed * 1.8;

    // DNA Ligase (Stage 5)
    const showLigase = state.stageIndex === 4;
    const ligX = -spanX * 0.2 + spanX * 0.55 * state.ligaseProgress;
    ligase.visible = showLigase;
    ligase.position.set(ligX, -0.46, 0.14);
    ligase.rotation.x = elapsed * 3.0;

    // Stage-aware 3D sprite labels
    const st = state.stageIndex;
    setLabel(labels.helix, st === 0 ? reveal : 0, 0, 0.85, 0);
    setLabel(labels.helicase, st === 1 || st === 2 ? 0.95 : 0, forkX, 0.58, 0.25);
    setLabel(labels.primase, st === 2 ? 0.95 : 0, forkX - 0.35, -0.68, 0.25);
    setLabel(labels.leading, st === 3 ? 0.95 : 0, leadX, 0.96, 0.18);
    setLabel(labels.lagging, st === 3 ? 0.95 : 0, lagX, -0.96, 0.18);
    setLabel(labels.ligase, st === 4 ? 0.95 : 0, ligX, -0.96, 0.18);
    setLabel(labels.done, st === 5 ? 0.96 : 0, 0, 1.05, 0);
  }

  return { group, update };
}
