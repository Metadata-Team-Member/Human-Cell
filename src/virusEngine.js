import * as THREE from "three";
import { VIRUSES } from "./organelles.js";
import { make3DLabel } from "./cellMachinery.js";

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

    const mesh = modelMap[v.id].clone(true);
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

  // Bacterial Cell Wall target slab (visible ONLY during complex_phage syringe demo!)
  const bactWall = new THREE.Group();
  bactWall.position.set(9.2, -0.82, 2.55);
  bactWall.visible = false;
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
  root.add(bactWall);

  // -------------------------------------------------------------------------
  // 2. Active Attack Actors (shown ONLY during a launched attack)
  // -------------------------------------------------------------------------
  const attackGroup = new THREE.Group();
  attackGroup.visible = false;
  root.add(attackGroup);

  const actorPoly = models.virus_polyhedral.clone(true);
  const actorPolyCapsid = models.virus_capsid_adeno.clone(true);
  const actorSpherical = models.virus_spherical.clone(true);
  const actorHelical = models.virus_helical.clone(true);
  const actorComplex = models.virus_complex.clone(true);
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

  // Highlighted Cytoskeletal Microtubule Highway Track (connects entry -> Centrosome -> +X Nuclear Pore)
  const highwayCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(4.15, -0.15, 0.0),
    new THREE.Vector3(3.25, -0.22, -0.20),
    new THREE.Vector3(2.35, -0.25, -0.24),
    new THREE.Vector3(1.74, -0.35, 0.0)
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

  const polyDaughters = budDirs.map((dir, i) => {
    const m = models.virus_polyhedral.clone(true);
    m.scale.setScalar(0.78);
    attackGroup.add(m);
    return { mesh: m, dir, delay: i * 0.08 };
  });
  const sphDaughters = budDirs.map((dir, i) => {
    const m = models.virus_spherical.clone(true);
    m.scale.setScalar(0.78);
    attackGroup.add(m);
    return { mesh: m, dir, delay: i * 0.08 };
  });

  // Dynamic real-time 3D callout label riding directly above the active virus actor!
  const actionLabel = make3DLabel("Virus Active", "#4ade80", 2.15);
  attackGroup.add(actionLabel);
  let lastLabelText = "";

  function setActionLabel(text, accent, x, y, z) {
    if (text !== lastLabelText) {
      lastLabelText = text;
      const fresh = make3DLabel(text, accent, 2.25);
      actionLabel.material.map.dispose();
      actionLabel.material.map = fresh.material.map;
      actionLabel.material.needsUpdate = true;
      actionLabel.scale.copy(fresh.scale);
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
    for (const p of streamParts) p.visible = false;
    for (const o of mrnaOrbs) o.mesh.visible = false;
    for (const d of polyDaughters) d.mesh.visible = false;
    for (const d of sphDaughters) d.mesh.visible = false;
  }

  const focusPos = new THREE.Vector3(5.2, 0.2, 0);
  const tmpPos = new THREE.Vector3();

  function update(attackState, elapsed) {
    // Gentle idle hover for all 4 viruses in the extracellular staging zone
    for (const [id, entry] of stageMeshes.entries()) {
      entry.mesh.rotation.y = elapsed * 0.55 + (id.length * 0.5);
      entry.mesh.position.y = Math.sin(elapsed * 1.6 + id.length) * 0.08;
    }

    if (!attackState) {
      attackGroup.visible = false;
      bactWall.visible = false;
      return null;
    }

    attackGroup.visible = true;
    hideAllActors();

    const { attackType, stageIndex: st, stageU: u } = attackState;
    let forceNucleusTransparent = false;

    // -----------------------------------------------------------------------
    // A. Polyhedral Virus (Adenovirus) — 6-Stage Nuclear Hijacking
    // -----------------------------------------------------------------------
    if (attackType === "polyhedral") {
      if (st === 0) {
        // Approach from Virus Zone (9.2, 0.55, -0.85) -> Receptor (5.42, 0.24, 0.0)
        actorPoly.visible = true;
        actorPoly.scale.setScalar(1.15);
        actorPoly.position.set(
          THREE.MathUtils.lerp(8.8, 5.42, u),
          THREE.MathUtils.lerp(0.55, 0.24, u),
          THREE.MathUtils.lerp(-0.85, 0.0, u)
        );
        actorPoly.rotation.y = elapsed * 1.0;
        focusPos.copy(actorPoly.position);
        setActionLabel("Adenovirus Spikes Docking on Receptor", "#4ade80", focusPos.x, focusPos.y + 0.85, focusPos.z);
      } else if (st === 1) {
        // Clathrin-Mediated Endocytosis across the phospholipid bilayer!
        actorPoly.visible = true;
        actorPoly.scale.setScalar(1.12);
        actorPoly.position.set(THREE.MathUtils.lerp(5.42, 4.15, u), THREE.MathUtils.lerp(0.24, -0.15, u), 0);
        actorPoly.rotation.y = elapsed * 0.8;
        endosome.visible = true;
        endosome.position.copy(actorPoly.position);
        endosome.scale.setScalar(0.55 + 0.55 * Math.min(1, u * 1.5));
        endosomeMat.opacity = 0.38;
        focusPos.copy(actorPoly.position);
        setActionLabel("Clathrin Endosome Crossing Bilayer", "#5eead4", focusPos.x, focusPos.y + 0.92, focusPos.z);
      } else if (st === 2) {
        // Endosomal Escape: Endosome ruptures, releasing the 20-faced Icosahedral Capsid
        endosome.visible = u < 0.72;
        endosome.position.set(4.15, -0.15, 0);
        endosome.scale.setScalar(1.1 + u * 0.65);
        endosomeMat.opacity = Math.max(0, 0.38 * (1 - u * 1.4));

        actorPolyCapsid.visible = true;
        actorPolyCapsid.scale.setScalar(1.15);
        actorPolyCapsid.position.set(4.15, -0.15, 0);
        actorPolyCapsid.rotation.y = elapsed * 1.4;
        focusPos.copy(actorPolyCapsid.position);
        setActionLabel("Icosahedral Capsid Escapes Endosome", "#4ade80", focusPos.x, focusPos.y + 0.88, focusPos.z);
      } else if (st === 3) {
        // Dynein Motor Protein walks the Icosahedral Capsid along the Microtubule Track!
        highwayMesh.visible = true;
        highwayCurve.getPoint(u, tmpPos);
        actorPolyCapsid.visible = true;
        actorPolyCapsid.scale.setScalar(1.15);
        actorPolyCapsid.position.copy(tmpPos);
        actorPolyCapsid.position.y += 0.20;
        actorPolyCapsid.rotation.y = elapsed * 1.6;

        dynein.visible = true;
        dynein.position.copy(tmpPos);
        footL.position.x = Math.sin(elapsed * 10) * 0.08;
        footR.position.x = -Math.sin(elapsed * 10) * 0.08;

        focusPos.copy(actorPolyCapsid.position);
        setActionLabel("Dynein Motor on Microtubule Track", "#4ade80", focusPos.x, focusPos.y + 0.85, focusPos.z);
      } else if (st === 4) {
        // Nuclear Pore Complex Docking & Viral DNA + Core Protein Injection!
        forceNucleusTransparent = true;
        highwayMesh.visible = true;
        actorPolyCapsid.visible = true;
        actorPolyCapsid.scale.setScalar(1.15);
        actorPolyCapsid.position.set(1.88, -0.35, 0.0);
        actorPolyCapsid.rotation.y = elapsed * 0.6;

        for (let i = 0; i < streamParts.length; i++) {
          const p = streamParts[i];
          const lu = Math.max(0, Math.min(1, u * 1.35 - i * 0.045));
          p.visible = lu > 0.02;
          if (p.visible) {
            p.position.set(
              THREE.MathUtils.lerp(1.74, -0.35 + (i % 5) * 0.16, lu),
              -0.35 + Math.sin(lu * 9 + i) * 0.18,
              Math.cos(lu * 9 + i) * 0.18
            );
          }
        }
        focusPos.set(0.95, -0.30, 0.0);
        setActionLabel("Nuclear Pore: Injecting Viral DNA & Proteins", "#fde047", 0.95, 0.65, 0.0);
      } else {
        // Stage 6: Nuclear Hijacking, Ribosome Translation & New Virion Assembly
        forceNucleusTransparent = true;
        for (const o of mrnaOrbs) {
          const cyc = (u * 1.6 + o.phase) % 1.0;
          o.mesh.visible = true;
          o.mesh.position.set(
            THREE.MathUtils.lerp(0, o.target.x, cyc),
            THREE.MathUtils.lerp(-0.30, o.target.y, cyc) + Math.sin(cyc * Math.PI) * 0.35,
            THREE.MathUtils.lerp(0, o.target.z, cyc)
          );
        }
        for (const d of polyDaughters) {
          const prog = Math.max(0, Math.min(1, (u - d.delay) / 0.55));
          d.mesh.visible = prog > 0.02;
          if (d.mesh.visible) {
            d.mesh.position.copy(d.dir).multiplyScalar(THREE.MathUtils.lerp(2.4, 6.2, prog));
            d.mesh.rotation.y = elapsed * 1.4;
          }
        }
        focusPos.set(2.2, -0.1, 0.6);
        setActionLabel("Host Ribosomes Building New Adenoviruses", "#4ade80", 2.2, 1.15, 0.6);
      }
    }

    // -----------------------------------------------------------------------
    // B. Spherical Enveloped Virus (Coronavirus-style) — 4-Stage Fusion & Cytoplasmic Hijack
    // -----------------------------------------------------------------------
    else if (attackType === "spherical") {
      if (st === 0) {
        actorSpherical.visible = true;
        actorSpherical.scale.setScalar(1.18);
        actorSpherical.position.set(
          THREE.MathUtils.lerp(8.8, 5.38, u),
          THREE.MathUtils.lerp(0.55, 0.24, u),
          THREE.MathUtils.lerp(0.85, 0.0, u)
        );
        actorSpherical.rotation.y = elapsed * 0.9;
        focusPos.copy(actorSpherical.position);
        setActionLabel("Trimeric Spikes Locking onto Receptor", "#38bdf8", focusPos.x, focusPos.y + 0.88, focusPos.z);
      } else if (st === 1) {
        // Direct Lipid Envelope Fusion with the Plasma Membrane Bilayer!
        actorSpherical.visible = u < 0.78;
        actorSpherical.position.set(THREE.MathUtils.lerp(5.38, 4.95, u), 0.22, 0);
        actorSpherical.scale.setScalar(1.18 * Math.max(0.01, 1 - Math.max(0, (u - 0.35) / 0.45)));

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
      actor.scale.setScalar(1.22);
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
    // D. Complex Bacteriophage — Syringe Injection on Bacterial Cell Wall!
    // -----------------------------------------------------------------------
    else if (attackType === "complex_phage") {
      bactWall.visible = true;
      actorComplex.visible = true;
      const baseX = 9.2;
      const baseZ = 2.55;
      if (st === 0) {
        // Descend and lock 6 tail fibres onto bacterial cell wall
        actorComplex.position.set(baseX, THREE.MathUtils.lerp(1.15, 0.02, u), baseZ);
        actorComplex.scale.set(1.38, 1.38, 1.38);
        focusPos.set(baseX, 0.25, baseZ);
        setActionLabel("6 Tail Fibres Anchoring on Bacterial Wall", "#fb7185", baseX, 1.25, baseZ);
      } else if (st === 1) {
        // Helical Tail Sheath contracts like a spring!
        const compress = 1.0 - u * 0.34;
        actorComplex.position.set(baseX, 0.02 - u * 0.16, baseZ);
        actorComplex.scale.set(1.38 * (1 + u * 0.10), 1.38 * compress, 1.38 * (1 + u * 0.10));
        focusPos.set(baseX, 0.0, baseZ);
        setActionLabel("Tail Sheath Contracting Like a Syringe!", "#f97316", baseX, 1.15, baseZ);
      } else {
        // Pressurised DNA shoots straight down through the core tube into bacterium!
        actorComplex.position.set(baseX, -0.14, baseZ);
        actorComplex.scale.set(1.52, 0.91, 1.52);
        for (let i = 0; i < 10; i++) {
          const p = streamParts[i];
          const lu = Math.max(0, Math.min(1, u * 1.3 - i * 0.06));
          p.visible = lu > 0.02;
          if (p.visible) {
            p.position.set(
              baseX + Math.sin(lu * 10 + i) * 0.08 * lu,
              THREE.MathUtils.lerp(0.18, -1.25, lu),
              baseZ + Math.cos(lu * 10 + i) * 0.08 * lu
            );
          }
        }
        focusPos.set(baseX, -0.35, baseZ);
        setActionLabel("Viral DNA Injected Straight Into Bacterium", "#fde047", baseX, 1.05, baseZ);
      }
    }

    return { focusPos, forceNucleusTransparent };
  }

  return { root, update };
}
