import * as THREE from "three";

function makeVirusLabel(text, accentHex = "#fb7185") {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 112;
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, canvas.width, canvas.height);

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
  ctx.font = "600 30px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 1);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, opacity: 0 });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2.05, 0.45, 1);
  sprite.renderOrder = 26;
  return sprite;
}

export function createVirusInfectionRig(virionPrototype, capsidPrototype) {
  const group = new THREE.Group();
  group.visible = false;

  // Main incoming enveloped virion
  const mainVirion = virionPrototype.clone(true);
  mainVirion.scale.setScalar(1.15);
  group.add(mainVirion);

  // Uncoated icosahedral capsid (rides microtubule to nuclear pore)
  const capsid = capsidPrototype.clone(true);
  capsid.scale.setScalar(1.18);
  capsid.visible = false;
  group.add(capsid);

  // Dynein motor complex glow ring under capsid
  const motorRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.16, 0.045, 10, 16),
    new THREE.MeshStandardMaterial({ color: 0x4ade80, emissive: 0x16a34a, emissiveIntensity: 0.75, roughness: 0.25 })
  );
  motorRing.visible = false;
  group.add(motorRing);

  // Endosome vesicle bubble during Stage 2
  const endosomeMat = new THREE.MeshStandardMaterial({
    color: 0x63d2c6,
    emissive: 0x0d9488,
    emissiveIntensity: 0.35,
    transparent: true,
    opacity: 0,
    roughness: 0.2
  });
  const endosome = new THREE.Mesh(new THREE.SphereGeometry(0.55, 22, 16), endosomeMat);
  endosome.visible = false;
  group.add(endosome);

  // Highlighted microtubule highway curve (Receptor entry -> Centrosome -> Nuclear Pore)
  const highwayCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(4.35, -0.05, 0.0),
    new THREE.Vector3(3.45, -0.18, -0.18),
    new THREE.Vector3(2.45, -0.22, -0.25),
    new THREE.Vector3(1.74, -0.22, -0.04)
  ]);
  const highwayMat = new THREE.MeshStandardMaterial({
    color: 0x4ade80,
    emissive: 0x22c55e,
    emissiveIntensity: 0.55,
    transparent: true,
    opacity: 0.25,
    roughness: 0.3
  });
  const highwayMesh = new THREE.Mesh(new THREE.TubeGeometry(highwayCurve, 40, 0.048, 8, false), highwayMat);
  group.add(highwayMesh);

  // Viral genetic material & viral protein injection stream (12 glowing spheres + core strand)
  const injectParticles = [];
  const injectGeo = new THREE.SphereGeometry(0.068, 10, 8);
  const matGenome = new THREE.MeshStandardMaterial({ color: 0xfde047, emissive: 0xeab308, emissiveIntensity: 0.85, roughness: 0.2 });
  const matVProt = new THREE.MeshStandardMaterial({ color: 0xfb7185, emissive: 0xe11d48, emissiveIntensity: 0.75, roughness: 0.25 });
  for (let i = 0; i < 14; i++) {
    const m = new THREE.Mesh(injectGeo, i % 2 === 0 ? matGenome : matVProt);
    m.visible = false;
    group.add(m);
    injectParticles.push(m);
  }

  // Hijacking viral mRNA pulses travelling from Nucleus -> Rough ER, Ribosomes, and Golgi
  const hijackTargets = [
    new THREE.Vector3(-2.05, -0.30, -1.15), // Rough ER
    new THREE.Vector3(0.45, -0.45, 2.05),   // Free Ribosomes
    new THREE.Vector3(2.25, -0.40, 2.05),   // Golgi Apparatus
    new THREE.Vector3(-1.55, -0.35, 1.45),  // Ribosome cluster
    new THREE.Vector3(2.15, -0.35, 1.15)    // Golgi cis face
  ];
  const mrnaOrbs = [];
  const mrnaGeo = new THREE.OctahedronGeometry(0.095, 1);
  const mrnaMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xf59e0b, emissiveIntensity: 0.85, roughness: 0.2 });
  for (let i = 0; i < hijackTargets.length * 2; i++) {
    const orb = new THREE.Mesh(mrnaGeo, mrnaMat);
    orb.visible = false;
    group.add(orb);
    mrnaOrbs.push({ mesh: orb, target: hijackTargets[i % hijackTargets.length], phase: (i / (hijackTargets.length * 2)) });
  }

  // 8 newly assembled daughter virions that bud out of the plasma membrane in Stage 6
  const budDirs = [
    new THREE.Vector3(0.92, 0.28, 0.28),
    new THREE.Vector3(0.84, 0.42, -0.34),
    new THREE.Vector3(0.68, 0.25, 0.68),
    new THREE.Vector3(0.75, 0.50, 0.42),
    new THREE.Vector3(0.55, 0.35, 0.76),
    new THREE.Vector3(0.90, 0.16, -0.40),
    new THREE.Vector3(0.42, 0.45, 0.78),
    new THREE.Vector3(0.82, 0.52, 0.12)
  ].map((v) => v.normalize());

  const daughters = budDirs.map((dir, idx) => {
    const v = virionPrototype.clone(true);
    v.scale.setScalar(0.82);
    v.visible = false;
    group.add(v);
    return { mesh: v, dir, delay: idx * 0.08 };
  });

  // 3D Stage Labels
  const labels = {
    dock: makeVirusLabel("Spike–Receptor Docking", "#fbbf24"),
    entry: makeVirusLabel("Endocytosis & Uncoating", "#63d2c6"),
    highway: makeVirusLabel("Microtubule + Dynein Motor", "#4ade80"),
    inject: makeVirusLabel("Nuclear Pore Injection", "#fde047"),
    hijack: makeVirusLabel("Host Machinery Hijacked", "#fb923c"),
    bud: makeVirusLabel("New Virions Budding Out", "#fb7185")
  };
  for (const s of Object.values(labels)) group.add(s);

  const tmpPos = new THREE.Vector3();

  function setLabel(sprite, alpha, x, y, z) {
    sprite.material.opacity = alpha;
    sprite.visible = alpha > 0.02;
    sprite.position.set(x, y, z);
  }

  function update(state, elapsed) {
    const st = state.stageIndex;

    // Stage 1: Approach & dock onto primary receptor at (5.38, 0.20, 0)
    const startX = 7.4;
    const dockX = 5.42;
    if (st === 0) {
      mainVirion.visible = true;
      const x = THREE.MathUtils.lerp(startX, dockX, state.approachProgress);
      const bob = Math.sin(elapsed * 2.5) * 0.06 * (1 - state.approachProgress);
      mainVirion.position.set(x, 0.20 + bob, 0);
      mainVirion.rotation.y = elapsed * 0.8;
      mainVirion.scale.setScalar(1.15);
    } else if (st === 1) {
      // Stage 2: Endocytosis into cell & envelope fusion releasing capsid
      const e = state.entryProgress;
      const vx = THREE.MathUtils.lerp(dockX, 4.35, e);
      const vy = THREE.MathUtils.lerp(0.20, -0.05, e);
      mainVirion.visible = e < 0.72;
      mainVirion.position.set(vx, vy, 0);
      mainVirion.scale.setScalar(1.15 * Math.max(0.01, 1 - Math.max(0, (e - 0.45) / 0.30)));

      endosome.visible = true;
      endosome.position.set(vx, vy, 0);
      endosomeMat.opacity = Math.sin(e * Math.PI) * 0.42;
      endosome.scale.setScalar(0.85 + 0.35 * Math.sin(e * Math.PI));

      capsid.visible = e > 0.45;
      capsid.position.set(vx, vy, 0);
      capsid.rotation.y = elapsed * 1.4;
    } else {
      mainVirion.visible = false;
      endosome.visible = false;
    }

    // Stage 3 & 4: Capsid rides microtubule highway to Nuclear Pore Complex
    highwayMat.opacity = st === 2 ? 0.85 : st === 3 ? 0.45 : 0.16;
    if (st === 2) {
      capsid.visible = true;
      highwayCurve.getPoint(state.highwayProgress, tmpPos);
      capsid.position.copy(tmpPos);
      capsid.rotation.y = elapsed * 2.2;
      capsid.rotation.x = elapsed * 1.1;

      motorRing.visible = true;
      motorRing.position.set(tmpPos.x, tmpPos.y - 0.22, tmpPos.z);
      motorRing.rotation.x = Math.PI / 2;
    } else if (st === 3 || st === 4) {
      capsid.visible = st === 3;
      highwayCurve.getPoint(1, tmpPos);
      capsid.position.copy(tmpPos);
      capsid.rotation.y = elapsed * 0.9;
      motorRing.visible = false;
    } else if (st !== 1) {
      capsid.visible = false;
      motorRing.visible = false;
    }

    // Stage 4: Viral genome & protein stream injected into the opened nucleus
    const inj = state.injectProgress;
    for (let i = 0; i < injectParticles.length; i++) {
      const p = injectParticles[i];
      if (st === 3 || (st === 4 && state.hijackProgress < 0.35)) {
        const localT = Math.max(0, Math.min(1, inj * 1.35 - i * 0.045));
        p.visible = localT > 0.02;
        if (p.visible) {
          const px = THREE.MathUtils.lerp(1.68, -0.35 + (i % 5) * 0.16, localT);
          const py = THREE.MathUtils.lerp(-0.22, -0.10 + Math.sin(localT * 8 + i) * 0.22, localT);
          const pz = Math.cos(localT * 8 + i) * 0.22;
          p.position.set(px, py, pz);
        }
      } else {
        p.visible = false;
      }
    }

    // Stage 5: Viral mRNA radiates from Nucleus -> Rough ER, Ribosomes, Golgi
    for (const item of mrnaOrbs) {
      if (st === 4) {
        const cycle = (state.hijackProgress * 1.8 + item.phase) % 1.0;
        item.mesh.visible = true;
        item.mesh.position.set(
          THREE.MathUtils.lerp(0, item.target.x, cycle),
          THREE.MathUtils.lerp(-0.15, item.target.y, cycle) + Math.sin(cycle * Math.PI) * 0.35,
          THREE.MathUtils.lerp(0, item.target.z, cycle)
        );
        item.mesh.rotation.y = elapsed * 3.0;
      } else {
        item.mesh.visible = false;
      }
    }

    // Stage 6: Assembly near Golgi & budding outward through plasma membrane
    for (const d of daughters) {
      if (st === 5) {
        const prog = Math.max(0, Math.min(1, (state.releaseProgress - d.delay) / 0.55));
        d.mesh.visible = prog > 0.02;
        if (d.mesh.visible) {
          const dist = THREE.MathUtils.lerp(2.6, 6.4, prog);
          d.mesh.position.copy(d.dir).multiplyScalar(dist);
          d.mesh.position.y -= 0.25 * (1 - prog);
          d.mesh.rotation.y = elapsed * 1.2 + d.delay * 10;
          d.mesh.scale.setScalar(0.85 * Math.min(1, prog * 2.2));
        }
      } else {
        d.mesh.visible = false;
      }
    }

    // Stage-aware 3D labels
    setLabel(labels.dock, st === 0 ? 0.96 : 0, 5.45, 1.05, 0);
    setLabel(labels.entry, st === 1 ? 0.96 : 0, 4.45, 0.95, 0);
    setLabel(labels.highway, st === 2 ? 0.96 : 0, 3.05, 0.72, -0.2);
    setLabel(labels.inject, st === 3 ? 0.96 : 0, 0.95, 1.05, 0);
    setLabel(labels.hijack, st === 4 ? 0.96 : 0, 0.85, 1.08, 1.25);
    setLabel(labels.bud, st === 5 ? 0.96 : 0, 4.65, 1.55, 1.45);
  }

  return { group, update };
}
