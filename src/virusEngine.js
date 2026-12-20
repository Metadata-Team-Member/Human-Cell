import * as THREE from "three";
import { VIRUSES } from "./organelles.js";
import { make3DLabel, cloneRig } from "./cellMachinery.js";
import { iggDefenceState, shouldShowIggPatrolLabel } from "./controlsMath.js";

/**
 * Extracellular 4-Virus Staging Zone + Follow-Along Multi-Virus Attack Engine.
 * Zero unexplained shapes: every virus keeps its authentic Blender morphology
 * and every intermediate structure (Endosome Vesicle, Icosahedral Capsid,
 * Dynein Motor Protein, Cytoskeletal Microtubule Track, Nuclear Pore Complex,
 * Helical Viral RNA, Bacterial Cell Wall) is explicitly modelled & labelled.
 */
export function createVirusSystem(models, onRegisterPickable) {
  const root = new THREE.Group();

  // -------------------------------------------------------------------------
  // 1. Extracellular 4-Virus Showcase Staging Zone (x = 9.2, z = -2.55..+2.55)
  // -------------------------------------------------------------------------
  const stageGroup = new THREE.Group();
  root.add(stageGroup);

  const stageMeshes = new Map();
  const modelMap = {
    helical: models.virus_helical,
    polyhedral: models.virus_polyhedral,
    spherical: models.virus_spherical,
    complex: models.virus_complex
  };

  for (const v of VIRUSES) {
    const slot = new THREE.Group();
    slot.position.set(...v.stagePos);

    // Subtle holographic staging pedestal ring
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.62, 0.022, 8, 32),
      new THREE.MeshStandardMaterial({
        color: v.accent,
        emissive: v.accent,
        emissiveIntensity: 0.55,
        transparent: true,
        opacity: 0.65
      })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = -0.58;
    slot.add(ring);

    const mesh = modelMap[v.id] ? modelMap[v.id].clone(true) : new THREE.Group();
    mesh.scale.setScalar(1.38);
    slot.add(mesh);

    const lbl = make3DLabel(`${v.num} · ${v.name}`, v.accent, 1.85);
    lbl.material.opacity = 0.94;
    lbl.visible = true;
    lbl.position.set(0, -0.85, 0);
    slot.add(lbl);

    stageGroup.add(slot);
    stageMeshes.set(v.id, { slot, mesh, ring, lbl });
    onRegisterPickable(`virus:${v.id}`, mesh);
  }

  // Sleek 3D cutaway prokaryotic bacterium host (visible ONLY during complex_phage syringe demo!)
  const bactWall = new THREE.Group();
  bactWall.position.set(9.2, -0.68, 2.55);
  bactWall.visible = false;
  let bactFlagellum = null;
  if (models.bacterium_host) {
    const bactRig = cloneRig(models.bacterium_host);
    bactRig.scale.setScalar(1.05);
    bactFlagellum = bactRig.getObjectByName("Bact_Flagellum");
    bactWall.add(bactRig);
  } else {
    const bactSlab = new THREE.Mesh(
      new THREE.CylinderGeometry(1.15, 1.25, 0.34, 24),
      new THREE.MeshStandardMaterial({ color: 0x15803d, emissive: 0x14532d, emissiveIntensity: 0.35, roughness: 0.45 })
    );
    const bactPeptido = new THREE.Mesh(
      new THREE.TorusGeometry(1.16, 0.045, 8, 32),
      new THREE.MeshStandardMaterial({ color: 0x86efac, emissive: 0x22c55e, emissiveIntensity: 0.5 })
    );
    bactPeptido.rotation.x = Math.PI / 2;
    bactPeptido.position.y = 0.16;
    bactWall.add(bactSlab, bactPeptido);
  }
  const bactLabel = make3DLabel("Prokaryotic Bacterium (E. coli) · No Nucleus · Circular DNA", "#86efac", 1.65);
  bactLabel.position.set(0, -0.76, 0.45);
  bactWall.add(bactLabel);
  root.add(bactWall);
  const phageFollowOffset = new THREE.Vector3(0.18, 0.52, 3.65);

  // -------------------------------------------------------------------------
  // 2. Active Attack Actors (shown ONLY during a launched attack)
  // -------------------------------------------------------------------------
  const attackGroup = new THREE.Group();
  attackGroup.visible = false;
  root.add(attackGroup);

  function cloneOrEmpty(src) {
    return src ? src.clone(true) : new THREE.Group();
  }

  const actorPoly = cloneOrEmpty(models.virus_polyhedral);
  const actorPolyCapsid = cloneOrEmpty(models.virus_capsid_adeno);
  const actorSpherical = cloneOrEmpty(models.virus_spherical);
  const actorHelical = cloneOrEmpty(models.virus_helical);
  const actorComplex = cloneOrEmpty(models.virus_complex);
  attackGroup.add(actorPoly, actorPolyCapsid, actorSpherical, actorHelical, actorComplex);

  // Clearly labelled Clathrin-Coated Endosome Vesicle (Stage 2 of Adenovirus)
  const endosomeMat = new THREE.MeshStandardMaterial({
    color: 0x5eead4,
    emissive: 0x0d9488,
    emissiveIntensity: 0.42,
    transparent: true,
    opacity: 0.36,
    roughness: 0.18
  });
  const endosome = new THREE.Mesh(new THREE.IcosahedronGeometry(0.56, 2), endosomeMat);
  const endosomeCage = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.58, 1),
    new THREE.MeshBasicMaterial({ color: 0x5eead4, wireframe: true, transparent: true, opacity: 0.48 })
  );
  endosome.add(endosomeCage);
  attackGroup.add(endosome);

  // Clearly sculpted two-footed Dynein Motor Protein riding the microtubule track!
  const dynein = new THREE.Group();
  const dyneinMat = new THREE.MeshStandardMaterial({ color: 0x4ade80, emissive: 0x16a34a, emissiveIntensity: 0.78, roughness: 0.25 });
  const footL = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 8), dyneinMat);
  const footR = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 8), dyneinMat);
  footL.position.set(-0.07, -0.06, 0.05);
  footR.position.set(0.07, -0.06, -0.05);
  const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.18, 8), dyneinMat);
  stalk.position.y = 0.06;
  dynein.add(footL, footR, stalk);
  attackGroup.add(dynein);

  const DYNEIN_SCALE = 0.38;
  let dyneinRig = null;
  if (models.dynein_motor) {
    dyneinRig = cloneRig(models.dynein_motor);
    dyneinRig.scale.setScalar(DYNEIN_SCALE);
    dyneinRig.visible = false;
    attackGroup.add(dyneinRig);
  }

  const invagination = new THREE.Mesh(
    new THREE.TorusGeometry(0.28, 0.028, 10, 28),
    new THREE.MeshStandardMaterial({
      color: 0x5eead4,
      emissive: 0x0f766e,
      emissiveIntensity: 0.55,
      transparent: true,
      opacity: 0.82,
      side: THREE.DoubleSide
    })
  );
  invagination.rotation.y = Math.PI / 2;
  invagination.visible = false;
  attackGroup.add(invagination);

  // Highlighted Cytoskeletal Microtubule Highway Track (connects entry -> Centrosome -> +X Nuclear Pore)
  const highwayCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(4.15, -0.15, 0.0),
    new THREE.Vector3(3.25, -0.22, -0.20),
    new THREE.Vector3(2.35, -0.25, -0.18),
    new THREE.Vector3(1.70, -0.35, 0.0)
  ]);
  const highwayMat = new THREE.MeshStandardMaterial({
    color: 0x4ade80,
    emissive: 0x22c55e,
    emissiveIntensity: 0.65,
    transparent: true,
    opacity: 0.72
  });
  const highwayMesh = new THREE.Mesh(new THREE.TubeGeometry(highwayCurve, 44, 0.044, 8, false), highwayMat);
  attackGroup.add(highwayMesh);

  // Viral DNA / Viral RNA + Core Protein injection stream particles
  const streamGeo = new THREE.SphereGeometry(0.062, 10, 8);
  const matDNA = new THREE.MeshStandardMaterial({ color: 0xfde047, emissive: 0xeab308, emissiveIntensity: 0.90 });
  const matProt = new THREE.MeshStandardMaterial({ color: 0x4ade80, emissive: 0x16a34a, emissiveIntensity: 0.80 });
  const streamParts = [];
  for (let i = 0; i < 16; i++) {
    const m = new THREE.Mesh(streamGeo, i % 2 === 0 ? matDNA : matProt);
    attackGroup.add(m);
    streamParts.push(m);
  }

  // Helical Viral RNA core released during Spherical Virus lipid fusion
  const viralRnaCoil = new THREE.Mesh(
    new THREE.TorusKnotGeometry(0.18, 0.036, 48, 8, 2, 3),
    new THREE.MeshStandardMaterial({ color: 0xfde047, emissive: 0xeab308, emissiveIntensity: 0.85, roughness: 0.2 })
  );
  attackGroup.add(viralRnaCoil);

  // Hijacking mRNA pulses to Ribosomes, Rough ER & Golgi
  const hijackTargets = [
    new THREE.Vector3(-2.15, -0.35, -1.15), // Rough ER
    new THREE.Vector3(0.25, -0.50, 2.05),   // Free Ribosomes
    new THREE.Vector3(2.25, -0.45, 2.05),   // Golgi Apparatus
    new THREE.Vector3(-1.45, -0.40, 1.35)   // Cytosol Ribosomes
  ];
  const mrnaOrbs = hijackTargets.map((target, idx) => {
    const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.09, 1), matDNA);
    attackGroup.add(m);
    return { mesh: m, target, phase: idx * 0.25 };
  });

  // 6 freshly assembled daughter virions (6 polyhedral + 6 spherical)
  const budDirs = [
    new THREE.Vector3(0.92, 0.28, 0.26),
    new THREE.Vector3(0.84, 0.42, -0.34),
    new THREE.Vector3(0.68, 0.25, 0.68),
    new THREE.Vector3(0.75, 0.50, 0.42),
    new THREE.Vector3(0.55, 0.35, 0.76),
    new THREE.Vector3(0.90, 0.16, -0.40)
  ].map((d) => d.normalize());

  const polyDaughters = models.virus_polyhedral
    ? budDirs.map((dir, i) => {
        const m = models.virus_polyhedral.clone(true);
        m.scale.setScalar(0.42);
        attackGroup.add(m);
        return { mesh: m, dir, delay: i * 0.08 };
      })
    : [];
  const sphDaughters = models.virus_spherical
    ? budDirs.map((dir, i) => {
        const m = models.virus_spherical.clone(true);
        m.scale.setScalar(0.42);
        attackGroup.add(m);
        return { mesh: m, dir, delay: i * 0.08 };
      })
    : [];

  // Dynamic real-time 3D callout label riding directly above the active virus actor!
  const actionLabel = make3DLabel("Virus Active", "#4ade80", 2.15);
  attackGroup.add(actionLabel);
  let lastLabelText = "";

  function setActionLabel(text, accent, x, y, z) {
    if (text !== lastLabelText) {
      lastLabelText = text;
      const fresh = make3DLabel(text, accent, 2.25);
      const newMap = fresh.material.map;
      fresh.material.map = null;
      fresh.material.dispose();
      const oldMap = actionLabel.material.map;
      actionLabel.material.map = newMap;
      actionLabel.material.needsUpdate = true;
      actionLabel.scale.copy(fresh.scale);
      if (actionLabel.userData.baseScale) actionLabel.userData.baseScale.copy(fresh.scale);
      else actionLabel.userData.baseScale = fresh.scale.clone();
      if (oldMap && oldMap !== newMap) oldMap.dispose();
    }
    actionLabel.material.opacity = 0.96;
    actionLabel.visible = true;
    actionLabel.position.set(x, y, z);
  }

  function hideAllActors() {
    actorPoly.visible = false;
    actorPolyCapsid.visible = false;
    actorSpherical.visible = false;
    actorHelical.visible = false;
    actorComplex.visible = false;
    endosome.visible = false;
    dynein.visible = false;
    highwayMesh.visible = false;
    viralRnaCoil.visible = false;
    actionLabel.visible = false;
    bactWall.visible = false;
    invagination.visible = false;
    if (dyneinRig) dyneinRig.visible = false;
    for (const p of streamParts) p.visible = false;
    for (const o of mrnaOrbs) o.mesh.visible = false;
    for (const d of polyDaughters) d.mesh.visible = false;
    for (const d of sphDaughters) d.mesh.visible = false;
  }

  const focusPos = new THREE.Vector3(5.2, 0.2, 0);
  const tmpPos = new THREE.Vector3();

  function update(attackState, elapsed, motionScale = 1, iggDeployed = false, cleanFocus = false) {
    const spin = motionScale > 0 ? motionScale : 0;
    for (const [id, entry] of stageMeshes.entries()) {
      entry.mesh.rotation.y = elapsed * 0.55 * spin + (id.length * 0.5);
      entry.mesh.position.y = Math.sin(elapsed * 1.6 * Math.max(spin, 0) + id.length) * 0.08 * (spin > 0 ? 1 : 0);
    }

    if (!attackState) {
      stageGroup.visible = true;
      attackGroup.visible = false;
      bactWall.visible = false;
      return null;
    }

    stageGroup.visible = !cleanFocus;
    attackGroup.visible = true;
    hideAllActors();

    const { attackType, stageIndex: st } = attackState;
    let u = attackState.stageU;
    const iggHold = Boolean(iggDeployed) && (attackType === "polyhedral" || attackType === "spherical") && st === 0;
    if (iggHold) u = Math.min(u, 0.28);
    let forceNucleusTransparent = false;
    const SHOW_SCALE = 1.38;
    const BIO_SCALE = 0.4;
    const CAPSID_SCALE = 0.48;
    const bioScale = st <= 0 ? THREE.MathUtils.lerp(SHOW_SCALE, BIO_SCALE, u) : BIO_SCALE;
    const liftFor = (scale) => Math.max(0.32, scale * 0.62);

    function placeWalkingDynein(trackPoint) {
      if (dyneinRig) {
        dyneinRig.visible = true;
        dyneinRig.position.copy(trackPoint);
        dyneinRig.position.y += 0.44 * DYNEIN_SCALE;
        const swing = Math.sin(elapsed * 9) * Math.max(spin, 0.35);
        const headL = dyneinRig.getObjectByName("Motor_Head_Left");
        const headR = dyneinRig.getObjectByName("Motor_Head_Right");
        const stalkL = dyneinRig.getObjectByName("Stalk_Left");
        const stalkR = dyneinRig.getObjectByName("Stalk_Right");
        if (headL) headL.rotation.z = swing * 0.3;
        if (headR) headR.rotation.z = -swing * 0.3;
        if (stalkL) stalkL.rotation.z = swing * 0.45;
        if (stalkR) stalkR.rotation.z = -swing * 0.45;
        dyneinRig.updateMatrixWorld(true);
        const cargo = new THREE.Vector3(0, 0.26, 0);
        dyneinRig.localToWorld(cargo);
        cargo.y += 0.06;
        return cargo;
      }
      dynein.visible = true;
      dynein.position.copy(trackPoint);
      footL.position.x = Math.sin(elapsed * 10) * 0.08;
      footR.position.x = -Math.sin(elapsed * 10) * 0.08;
      const fallback = trackPoint.clone();
      fallback.y += 0.2;
      return fallback;
    }

    // -----------------------------------------------------------------------
    // A. Polyhedral Virus (Adenovirus) — 6-Stage Nuclear Hijacking
    // -----------------------------------------------------------------------
    if (attackType === "polyhedral") {
      if (st === 0) {
        actorPoly.visible = true;
        actorPoly.scale.setScalar(bioScale);
        actorPoly.position.set(
          THREE.MathUtils.lerp(8.8, 5.42, u),
          THREE.MathUtils.lerp(0.55, 0.24, u),
          THREE.MathUtils.lerp(-0.85, 0.0, u)
        );
        actorPoly.rotation.y = elapsed * spin;
        if (u > 0.62 && !iggHold) {
          invagination.visible = true;
          invagination.position.set(5.42, 0.24, 0);
          invagination.scale.setScalar(0.55 + (u - 0.62) * 1.4);
        }
        focusPos.copy(actorPoly.position);
        setActionLabel(iggHold ? "✚ IgG Neutralised — Spike Blocked" : "Adenovirus Spikes Docking on Receptor", "#4ade80", focusPos.x, focusPos.y + liftFor(bioScale), focusPos.z);
      } else if (st === 1) {
        actorPoly.visible = true;
        actorPoly.scale.setScalar(BIO_SCALE);
        actorPoly.position.set(THREE.MathUtils.lerp(5.42, 4.15, u), THREE.MathUtils.lerp(0.24, -0.15, u), 0);
        actorPoly.rotation.y = elapsed * 0.8 * Math.max(spin, 0.2);
        endosome.visible = true;
        endosome.position.copy(actorPoly.position);
        endosome.scale.setScalar(0.28 + 0.22 * Math.min(1, u * 1.5));
        endosomeMat.opacity = 0.42;
        invagination.visible = true;
        invagination.position.copy(actorPoly.position);
        invagination.scale.setScalar(1.05 - u * 0.35);
        focusPos.copy(actorPoly.position);
        setActionLabel("Clathrin Endosome Crossing Bilayer", "#5eead4", focusPos.x, focusPos.y + 0.46, focusPos.z);
      } else if (st === 2) {
        endosome.visible = u < 0.72;
        endosome.position.set(4.15, -0.15, 0);
        endosome.scale.setScalar(0.5 + u * 0.28);
        endosomeMat.opacity = Math.max(0, 0.4 * (1 - u * 1.35));

        actorPolyCapsid.visible = true;
        actorPolyCapsid.scale.setScalar(CAPSID_SCALE);
        actorPolyCapsid.position.set(4.15, -0.15, 0);
        actorPolyCapsid.rotation.y = elapsed * 1.4 * Math.max(spin, 0.2);
        focusPos.copy(actorPolyCapsid.position);
        setActionLabel("Icosahedral Capsid Escapes Endosome", "#4ade80", focusPos.x, focusPos.y + 0.42, focusPos.z);
      } else if (st === 3) {
        highwayMesh.visible = true;
        highwayCurve.getPoint(u, tmpPos);
        const cargoPos = placeWalkingDynein(tmpPos);
        actorPolyCapsid.visible = true;
        actorPolyCapsid.scale.setScalar(CAPSID_SCALE);
        actorPolyCapsid.position.copy(cargoPos);
        actorPolyCapsid.rotation.y = elapsed * Math.max(spin, 0.2);
        focusPos.copy(actorPolyCapsid.position);
        setActionLabel("Dynein Motor on Microtubule Track", "#4ade80", focusPos.x, focusPos.y + 0.42, focusPos.z);
      } else if (st === 4) {
        forceNucleusTransparent = true;
        highwayMesh.visible = true;
        actorPolyCapsid.visible = true;
        actorPolyCapsid.scale.setScalar(CAPSID_SCALE);
        actorPolyCapsid.position.set(1.9, -0.35, 0.0);
        actorPolyCapsid.rotation.y = elapsed * 0.6 * Math.max(spin, 0.2);

        for (let i = 0; i < streamParts.length; i++) {
          const p = streamParts[i];
          const lu = Math.max(0, Math.min(1, u * 1.35 - i * 0.045));
          p.visible = lu > 0.02;
          if (p.visible) {
            p.position.set(
              THREE.MathUtils.lerp(1.9, 0.22, lu),
              THREE.MathUtils.lerp(-0.35, -0.23, lu) + Math.sin(lu * 9 + i) * 0.05,
              Math.cos(lu * 9 + i) * 0.05
            );
          }
        }
        focusPos.set(0.85, -0.28, 0.15);
        setActionLabel("Nuclear Pore: Viral DNA Threads Into Helicase", "#fde047", 0.9, 0.28, 0.0);
      } else {
        forceNucleusTransparent = true;
        for (const o of mrnaOrbs) {
          const cyc = (u * 1.6 + o.phase) % 1.0;
          o.mesh.visible = true;
          o.mesh.position.set(
            THREE.MathUtils.lerp(0, o.target.x, cyc),
            THREE.MathUtils.lerp(-0.23, o.target.y, cyc) + Math.sin(cyc * Math.PI) * 0.28,
            THREE.MathUtils.lerp(0, o.target.z, cyc)
          );
        }
        for (const d of polyDaughters) {
          const prog = Math.max(0, Math.min(1, (u - d.delay) / 0.55));
          d.mesh.visible = prog > 0.02;
          if (d.mesh.visible) {
            d.mesh.position.copy(d.dir).multiplyScalar(THREE.MathUtils.lerp(2.2, 6.2, prog));
            d.mesh.rotation.y = elapsed * 1.4 * Math.max(spin, 0.2);
          }
        }
        focusPos.set(
          THREE.MathUtils.lerp(0.12, 2.1, u),
          THREE.MathUtils.lerp(-0.2, -0.05, u),
          THREE.MathUtils.lerp(0.2, 0.55, u)
        );
        setActionLabel("⬟ Host Helicase & Polymerase Hijacked — Replicating Viral Genome!", "#fde047", focusPos.x, focusPos.y + 0.55, focusPos.z);
      }
    }

    // -----------------------------------------------------------------------
    // B. Spherical Enveloped Virus (Coronavirus-style) — 4-Stage Fusion & Cytoplasmic Hijack
    // -----------------------------------------------------------------------
    else if (attackType === "spherical") {
      if (st === 0) {
        actorSpherical.visible = true;
        actorSpherical.scale.setScalar(bioScale);
        actorSpherical.position.set(
          THREE.MathUtils.lerp(8.8, 5.38, u),
          THREE.MathUtils.lerp(0.55, 0.24, u),
          THREE.MathUtils.lerp(0.85, 0.0, u)
        );
        actorSpherical.rotation.y = elapsed * 0.9;
        focusPos.copy(actorSpherical.position);
        setActionLabel(iggHold ? "✚ IgG Neutralised — Spike Blocked" : "Trimeric Spikes Locking onto Receptor", "#38bdf8", focusPos.x, focusPos.y + 0.88, focusPos.z);
      } else if (st === 1) {
        // Direct Lipid Envelope Fusion with the Plasma Membrane Bilayer!
        actorSpherical.visible = u < 0.78;
        actorSpherical.position.set(THREE.MathUtils.lerp(5.38, 4.95, u), 0.22, 0);
        actorSpherical.scale.setScalar(BIO_SCALE * Math.max(0.01, 1 - Math.max(0, (u - 0.35) / 0.45)));

        viralRnaCoil.visible = u > 0.25;
        const ru = Math.max(0, (u - 0.25) / 0.75);
        viralRnaCoil.position.set(THREE.MathUtils.lerp(4.90, 3.15, ru), THREE.MathUtils.lerp(0.18, -0.35, ru), THREE.MathUtils.lerp(0, 1.15, ru));
        viralRnaCoil.rotation.y = elapsed * 2.0;
        focusPos.copy(viralRnaCoil.position);
        setActionLabel("Lipid Envelope Fusion → Helical Viral RNA", "#fde047", focusPos.x, focusPos.y + 0.85, focusPos.z);
      } else if (st === 2) {
        // Cytoplasmic Ribosome & Rough ER Hijacking (NO nucleus needed!)
        viralRnaCoil.visible = true;
        viralRnaCoil.position.set(THREE.MathUtils.lerp(3.15, 0.65, u), -0.38, THREE.MathUtils.lerp(1.15, 2.05, u));
        viralRnaCoil.rotation.y = elapsed * 2.4;
        for (const o of mrnaOrbs) {
          const cyc = (u * 1.8 + o.phase) % 1.0;
          o.mesh.visible = true;
          o.mesh.position.set(
            THREE.MathUtils.lerp(viralRnaCoil.position.x, o.target.x, cyc),
            THREE.MathUtils.lerp(-0.35, o.target.y, cyc) + Math.sin(cyc * Math.PI) * 0.28,
            THREE.MathUtils.lerp(viralRnaCoil.position.z, o.target.z, cyc)
          );
        }
        focusPos.copy(viralRnaCoil.position);
        setActionLabel("Ribosomes & ER Hijacked (No Nucleus Needed)", "#38bdf8", focusPos.x, focusPos.y + 0.92, focusPos.z);
      } else {
        // Golgi Packaging & Secretory Budding
        for (const d of sphDaughters) {
          const prog = Math.max(0, Math.min(1, (u - d.delay) / 0.55));
          d.mesh.visible = prog > 0.02;
          if (d.mesh.visible) {
            d.mesh.position.copy(d.dir).multiplyScalar(THREE.MathUtils.lerp(2.6, 6.2, prog));
            d.mesh.rotation.y = elapsed * 1.2;
          }
        }
        focusPos.set(3.8, 0.35, 1.4);
        setActionLabel("Golgi Packaging & Budding New Virions", "#fb7185", 3.8, 1.35, 1.4);
      }
    }

    // -----------------------------------------------------------------------
    // C. Helical (TMV) & Complex (Bacteriophage) — Human Receptor Mismatch
    // -----------------------------------------------------------------------
    else if (attackType === "helical" || attackType === "complex") {
      const actor = attackType === "helical" ? actorHelical : actorComplex;
      const startZ = attackType === "helical" ? -2.55 : 2.55;
      actor.visible = true;
      actor.scale.setScalar(bioScale);
      if (st === 0) {
        actor.position.set(THREE.MathUtils.lerp(8.8, 5.55, u), THREE.MathUtils.lerp(0.55, 0.28, u), THREE.MathUtils.lerp(startZ, 0.0, u));
        actor.rotation.y = elapsed * 1.1;
        focusPos.copy(actor.position);
        setActionLabel("Testing Human Surface Receptor…", "#fbbf24", focusPos.x, focusPos.y + 0.95, focusPos.z);
      } else {
        // Bounce harmlessly off receptor back toward Virus Zone!
        actor.position.set(THREE.MathUtils.lerp(5.55, 8.2, u), 0.28 + Math.sin(u * Math.PI) * 0.55, THREE.MathUtils.lerp(0.0, startZ * 0.7, u));
        actor.rotation.z = Math.sin(u * Math.PI) * 0.45;
        focusPos.copy(actor.position);
        setActionLabel("Receptor Mismatch — Blocked by Human Cell", "#fb7185", focusPos.x, focusPos.y + 0.95, focusPos.z);
      }
    }

    // -----------------------------------------------------------------------
    // D. Complex Bacteriophage — Syringe Injection on Cutaway Prokaryotic Bacterium!
    // -----------------------------------------------------------------------
    else if (attackType === "complex_phage") {
      bactWall.visible = true;
      actorComplex.visible = true;
      if (bactFlagellum) {
        bactFlagellum.rotation.x = elapsed * 6.5 * motionScale;
      }
      const baseX = 9.2;
      const baseZ = 2.55;
      if (st === 0) {
        // Descend and lock 6 tail fibres onto top emerald peptidoglycan wall (y ≈ -0.03)
        actorComplex.position.set(baseX, THREE.MathUtils.lerp(1.25, 0.24, u), baseZ);
        actorComplex.scale.setScalar(bioScale);
        focusPos.set(baseX, -0.06, baseZ);
        setActionLabel("6 Tail Fibres Anchoring on Peptidoglycan Wall", "#fb7185", baseX, 1.06, baseZ);
      } else if (st === 1) {
        // Helical Tail Sheath contracts like a syringe!
        const compress = 1.0 - u * 0.34;
        actorComplex.position.set(baseX, 0.24 - u * 0.10, baseZ);
        actorComplex.scale.set(BIO_SCALE * (1 + u * 0.10), BIO_SCALE * compress, BIO_SCALE * (1 + u * 0.10));
        focusPos.set(baseX, -0.08, baseZ);
        setActionLabel("Tail Sheath Contracting Like a Syringe!", "#f97316", baseX, 0.98, baseZ);
      } else {
        // Pressurised viral DNA shoots straight down into the open cutaway bacterial cytoplasm!
        actorComplex.position.set(baseX, 0.14, baseZ);
        actorComplex.scale.set(BIO_SCALE * 1.08, BIO_SCALE * 0.66, BIO_SCALE * 1.08);
        for (let i = 0; i < 10; i++) {
          const p = streamParts[i];
          const lu = Math.max(0, Math.min(1, u * 1.35 - i * 0.055));
          p.visible = lu > 0.02;
          if (p.visible) {
            p.position.set(
              baseX + Math.sin(lu * 10 + i) * 0.05 * lu,
              THREE.MathUtils.lerp(0.04, -0.92, lu),
              baseZ + Math.cos(lu * 10 + i) * 0.05 * lu
            );
          }
        }
        focusPos.set(baseX, -0.08, baseZ);
        setActionLabel("Viral DNA Injected Into Bacterial Cytoplasm", "#fde047", baseX, 0.94, baseZ);
      }
    }

    const followDistance = attackType === "complex_phage"
      ? (st <= 0 ? THREE.MathUtils.lerp(4.4, 3.7, u) : 3.7)
      : st <= 0
        ? THREE.MathUtils.lerp(4.6, 1.15, u)
        : attackType === "polyhedral" && st >= 4
          ? 1.05
          : 1.15;
    const followOffsetOverride = attackType === "complex_phage" ? phageFollowOffset : null;
    const viralHijack = attackType === "polyhedral" && st >= 4;
    const viralMix = !viralHijack ? 0 : st >= 5 ? 1 : u;
    const viralPore = attackType === "polyhedral" && st === 4;
    const ribosomeHijack = (attackType === "polyhedral" && st === 5) || (attackType === "spherical" && st === 2);
    const igg = iggDefenceState({ deployed: iggHold, distance: iggHold ? 0.2 : Infinity, attackStage: st });
    return { focusPos, forceNucleusTransparent, followDistance, followOffset: followOffsetOverride, viralHijack, viralMix, viralPore, ribosomeHijack, iggBlocked: igg.blocked, iggLabel: igg.label };
  }

  return { root, update };
}

const _iggGoal = new THREE.Vector3();
const _iggHome = new THREE.Vector3();

export function createAntibodyPatrol(template) {
  const group = new THREE.Group();
  const agents = [];
  for (let i = 0; i < 6; i++) {
    const rig = template ? cloneRig(template) : new THREE.Group();
    if (!template) {
      const stem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.03, 0.04, 0.28, 6),
        new THREE.MeshStandardMaterial({ color: 0xfde047, emissive: 0xca8a04, emissiveIntensity: 0.4 })
      );
      stem.position.y = -0.12;
      const armL = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.025, 0.22, 4, 6),
        new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xeab308, emissiveIntensity: 0.45 })
      );
      armL.position.set(-0.12, 0.12, 0);
      armL.rotation.z = 0.7;
      const armR = armL.clone();
      armR.position.x = 0.12;
      armR.rotation.z = -0.7;
      rig.add(stem, armL, armR);
    }
    rig.scale.setScalar(template ? 0.46 : 1);
    group.add(rig);
    agents.push({
      rig,
      phase: (i / 6) * Math.PI * 2,
      fabL: rig.getObjectByName("IgG_Fab_Arm_Left"),
      fabR: rig.getObjectByName("IgG_Fab_Arm_Right"),
      tipL: rig.getObjectByName("IgG_Paratope_Tip_Left"),
      tipR: rig.getObjectByName("IgG_Paratope_Tip_Right")
    });
  }
  const label = make3DLabel("✚ IgG: Off", "#fde047", 1.35);
  label.position.set(9.2, 1.7, 0);
  group.add(label);
  let nearest = Infinity;

  function update(elapsed, dt, targets, deployed, motionScale = 1, attackActive = false, showAmbientLabel = true) {
    nearest = Infinity;
    const pace = Math.max(motionScale, 0.2);
    agents.forEach((agent, i) => {
      const homeX = 7.6 + (i % 3) * 1.15;
      const homeY = 0.85 + (i % 2) * 0.55;
      const homeZ = -2.4 + i * 0.95;
      _iggHome.set(
        homeX + Math.sin(elapsed * 0.45 * pace + agent.phase) * 0.4,
        homeY + Math.cos(elapsed * 0.55 * pace + i) * 0.16,
        homeZ + Math.cos(elapsed * 0.35 * pace + agent.phase) * 0.28
      );
      if (deployed && targets && targets.length) {
        const target = targets[i % targets.length];
        const side = i % 2 === 0 ? 0.42 : -0.42;
        _iggGoal.set(target.x + side, target.y + 0.28, target.z + (i % 3 - 1) * 0.12);
      } else {
        _iggGoal.copy(_iggHome);
      }
      const k = 1 - Math.exp(-2.4 * dt * pace);
      agent.rig.position.lerp(_iggGoal, k);
      agent.rig.rotation.y = elapsed * 0.4 + agent.phase;
      const reach = agent.rig.position.distanceTo(_iggGoal);
      if (reach < nearest) nearest = reach;
      const docked = deployed && reach < 0.35;
      const flex = docked ? 0.22 : 0.08 * Math.sin(elapsed * 1.6 + i);
      if (agent.fabL) agent.fabL.rotation.z = flex;
      if (agent.fabR) agent.fabR.rotation.z = -flex;
      for (const tip of [agent.tipL, agent.tipR]) {
        if (tip && tip.material && tip.material.emissiveIntensity !== undefined) {
          tip.material.emissiveIntensity = docked ? 1.15 : 0.35;
        }
      }
    });
    const defence = iggDefenceState({
      deployed,
      distance: deployed ? nearest : Infinity,
      attackStage: null
    });
    label.material.opacity = deployed ? 0.96 : 0.7;
    label.visible = shouldShowIggPatrolLabel(attackActive) && showAmbientLabel;
    if (defence.label !== label.userData.caption) {
      const fresh = make3DLabel(defence.label, "#fde047", 1.35);
      const nextMap = fresh.material.map;
      fresh.material.map = null;
      fresh.material.dispose();
      const oldMap = label.material.map;
      label.material.map = nextMap;
      label.material.needsUpdate = true;
      label.scale.copy(fresh.scale);
      if (label.userData.baseScale) label.userData.baseScale.copy(fresh.scale);
      else label.userData.baseScale = fresh.scale.clone();
      if (oldMap && oldMap !== nextMap) oldMap.dispose();
      label.userData.caption = defence.label;
    }
    return { ...defence, nearest };
  }

  return { group, update };
}
