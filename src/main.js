import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { ORGANELLES, DEFAULT_CAMERA, getOrganelleById } from "./organelles.js";
import {
  DNA_DURATION,
  DNA_STAGES,
  evaluateDnaTimeline,
  VIRUS_DURATION,
  VIRUS_STAGES,
  evaluateVirusTimeline
} from "./timelines.js";
import { createDnaReplicationRig } from "./dnaScene.js";
import { createVirusInfectionRig } from "./virusScene.js";

const reducedMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// DOM references
const canvasWrap = document.getElementById("canvas-wrap");
const canvas = document.getElementById("cell-canvas");
const pinsLayer = document.getElementById("pins-layer");
const loadingEl = document.getElementById("stage-loading");

const modeButtons = Array.from(document.querySelectorAll("[data-mode]"));
const btnLabels = document.getElementById("btn-labels");
const btnCutaway = document.getElementById("btn-cutaway");
const btnReset = document.getElementById("btn-reset");

const stageGrid = document.querySelector(".stage-grid");
const explorePanel = document.getElementById("explore-panel");
const organelleListEl = document.getElementById("organelle-list");
const inspectorEl = document.getElementById("inspector-card");

const timelineBar = document.getElementById("timeline-bar");
const stageBadgeEl = document.getElementById("stage-badge");
const stageTitleEl = document.getElementById("stage-title");
const stageCaptionEl = document.getElementById("stage-caption");
const btnPlay = document.getElementById("btn-play");
const btnRestart = document.getElementById("btn-restart");
const scrubber = document.getElementById("scrubber");
const timeReadout = document.getElementById("time-readout");
const stepPillsEl = document.getElementById("step-pills");

// App state
const state = {
  mode: "explore", // "explore" | "dna" | "virus"
  selectedId: "nucleus",
  hoveredId: null,
  showLabels: true,
  wholeCell: false,
  playing: !reducedMotion,
  time: 0,
  cameraAuto: true,
  targetCamPos: new THREE.Vector3(...DEFAULT_CAMERA.pos),
  targetLookAt: new THREE.Vector3(...DEFAULT_CAMERA.target),
  lidOpenCurrent: 0
};

// Three.js Renderer, Scene & Camera
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b1326);
scene.fog = new THREE.FogExp2(0x0b1326, 0.022);

const camera = new THREE.PerspectiveCamera(42, 16 / 10, 0.1, 100);
camera.position.set(...DEFAULT_CAMERA.pos);

const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.075;
controls.minDistance = 2.0;
controls.maxDistance = 18.5;
controls.maxPolarAngle = Math.PI * 0.88;
controls.target.set(...DEFAULT_CAMERA.target);

// Cancel automatic camera glide when user manually drags/zooms
controls.addEventListener("start", () => {
  state.cameraAuto = false;
});

// Museum-grade studio lighting
const hemi = new THREE.HemisphereLight(0xdbeafe, 0x172554, 1.05);
scene.add(hemi);

const keyLight = new THREE.DirectionalLight(0xffffff, 1.65);
keyLight.position.set(8, 12, 9);
scene.add(keyLight);

const fillLight = new THREE.DirectionalLight(0x7dd3fc, 0.85);
fillLight.position.set(-9, 6, -6);
scene.add(fillLight);

const rimLight = new THREE.DirectionalLight(0xc084fc, 0.65);
rimLight.position.set(0, -6, -9);
scene.add(rimLight);

const nucleusLight = new THREE.PointLight(0xa78bfa, 1.2, 5.5, 1.6);
nucleusLight.position.set(0, 0.2, 0);
scene.add(nucleusLight);

// Subtle ambient cytosolic starfield dust for depth
const cellRoot = new THREE.Group();
scene.add(cellRoot);

// Organelle groups and pickable meshes
const organelleGroups = new Map();
const pickables = [];
const originalEmissive = new WeakMap();

function registerOrganelle(id, obj) {
  if (!organelleGroups.has(id)) organelleGroups.set(id, []);
  organelleGroups.get(id).push(obj);
  obj.traverse((child) => {
    if (child.isMesh) {
      child.userData.organelleId = id;
      pickables.push(child);
      if (child.material && child.material.emissiveIntensity !== undefined) {
        originalEmissive.set(child.material, child.material.emissiveIntensity);
      }
    }
  });
}

// Cytosolic volume disc inside the cutaway bowl
const cytosolGeo = new THREE.CircleGeometry(4.74, 64);
cytosolGeo.rotateX(-Math.PI / 2);
const cytosolMat = new THREE.MeshStandardMaterial({
  color: 0x0f243d,
  emissive: 0x082f49,
  emissiveIntensity: 0.25,
  transparent: true,
  opacity: 0.42,
  roughness: 0.45,
  side: THREE.DoubleSide
});
const cytosolDisc = new THREE.Mesh(cytosolGeo, cytosolMat);
cytosolDisc.position.y = -0.35;
cellRoot.add(cytosolDisc);

// Delicate Cytoskeleton Microtubule Network radiating from Centrosome (1.95, -0.20, -0.55)
const centrosomePos = new THREE.Vector3(1.95, -0.20, -0.55);
const cytoskeletonGroup = new THREE.Group();
const mtMat = new THREE.MeshStandardMaterial({
  color: 0x4ade80,
  emissive: 0x16a34a,
  emissiveIntensity: 0.35,
  transparent: true,
  opacity: 0.36,
  roughness: 0.35
});
const mtEndpoints = [
  new THREE.Vector3(4.55, -0.05, 0.05),
  new THREE.Vector3(3.75, -0.45, 2.25),
  new THREE.Vector3(3.25, -0.55, -2.75),
  new THREE.Vector3(0.45, -0.55, -3.95),
  new THREE.Vector3(-2.65, -0.55, -3.15),
  new THREE.Vector3(-3.85, -0.45, 1.15),
  new THREE.Vector3(-1.45, -0.55, 3.85),
  new THREE.Vector3(1.65, -0.22, -0.05)
];
for (const endPt of mtEndpoints) {
  const mid = centrosomePos.clone().lerp(endPt, 0.5);
  mid.y -= 0.14;
  const curve = new THREE.CatmullRomCurve3([centrosomePos, mid, endPt]);
  const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 18, 0.018, 6, false), mtMat);
  cytoskeletonGroup.add(tube);
}
cellRoot.add(cytoskeletonGroup);
registerOrganelle("centrosome", cytoskeletonGroup);

// Free Cytosolic Ribosomes (cluster of bilobed spheres)
const riboGroup = new THREE.Group();
const riboMat = new THREE.MeshStandardMaterial({
  color: 0xfacc15,
  emissive: 0xca8a04,
  emissiveIntensity: 0.42,
  roughness: 0.32
});
const riboGeo = new THREE.SphereGeometry(0.055, 8, 6);
// Deterministic golden-angle placement inside cytosol ring (r = 1.9..4.15)
const goldenAngle = Math.PI * (3 - Math.sqrt(5));
for (let i = 0; i < 48; i++) {
  const t = i / 48;
  const r = 1.95 + (i % 7) * 0.34;
  const a = i * goldenAngle;
  const x = Math.cos(a) * r;
  const z = Math.sin(a) * r;
  const y = -0.35 - (i % 5) * 0.14;
  const m = new THREE.Mesh(riboGeo, riboMat);
  m.position.set(x, y, z);
  m.scale.set(1.15, 0.85, 1.0);
  riboGroup.add(m);
}
cellRoot.add(riboGroup);
registerOrganelle("ribosomes", riboGroup);

// Nucleus container + DNA Replication Rig
const nucleusGroup = new THREE.Group();
nucleusGroup.position.set(0, -0.35, 0);
cellRoot.add(nucleusGroup);

const dnaRig = createDnaReplicationRig();
dnaRig.group.position.set(0, 0.32, 0);
nucleusGroup.add(dnaRig.group);

let nucleusLid = null;
let plasmaShell = null;
let virusRig = null;

// Load all 13 Blender 4.5.18 LTS GLB models
const loader = new GLTFLoader();
const modelFiles = [
  "plasma_membrane_cutaway",
  "plasma_membrane_shell",
  "nucleus_lower",
  "nucleus_lid",
  "mitochondrion",
  "rough_er",
  "smooth_er",
  "golgi_apparatus",
  "centrosome",
  "lysosome",
  "peroxisome",
  "virus_particle",
  "virus_capsid"
];

async function loadAllModels() {
  const entries = await Promise.all(
    modelFiles.map(
      (name) =>
        new Promise((resolve, reject) => {
          loader.load(
            `./assets/models/${name}.glb`,
            (gltf) => resolve([name, gltf.scene]),
            undefined,
            (err) => reject(new Error(`Failed loading ${name}.glb: ${err}`))
          );
        })
    )
  );
  const models = Object.fromEntries(entries);

  // 1. Plasma membrane cutaway + translucent dome shell
  cellRoot.add(models.plasma_membrane_cutaway);
  registerOrganelle("membrane", models.plasma_membrane_cutaway);

  plasmaShell = models.plasma_membrane_shell;
  plasmaShell.visible = false;
  plasmaShell.traverse((c) => {
    if (c.isMesh && c.material) {
      c.material.transparent = true;
      c.material.opacity = 0.24;
      c.material.depthWrite = false;
    }
  });
  cellRoot.add(plasmaShell);

  // 2. Nucleus lower bowl + openable upper lid
  nucleusGroup.add(models.nucleus_lower);
  registerOrganelle("nucleus", models.nucleus_lower);

  nucleusLid = models.nucleus_lid;
  nucleusLid.traverse((c) => {
    if (c.isMesh && c.material) {
      c.material = c.material.clone();
      c.material.transparent = true;
      c.material.opacity = 1.0;
    }
  });
  nucleusGroup.add(nucleusLid);
  registerOrganelle("nucleus", nucleusLid);

  // 3. Mitochondria (4 sculpted instances)
  const mitoPlacements = [
    { pos: [2.55, -0.55, -1.85], rot: [0.15, 0.55, -0.10], scale: 1.05 },
    { pos: [-2.45, -0.55, 2.05], rot: [0.10, -0.95, 0.12], scale: 0.96 },
    { pos: [0.55, -0.82, 3.20], rot: [0.18, 2.35, -0.08], scale: 0.92 },
    { pos: [-3.30, -0.68, 0.35], rot: [0.12, 1.35, 0.08], scale: 0.88 }
  ];
  for (const p of mitoPlacements) {
    const inst = models.mitochondrion.clone(true);
    inst.position.set(...p.pos);
    inst.rotation.set(...p.rot);
    inst.scale.setScalar(p.scale);
    cellRoot.add(inst);
    registerOrganelle("mitochondria", inst);
  }

  // 4. Rough Endoplasmic Reticulum (hugging back-left of nucleus)
  models.rough_er.position.set(0, -0.35, 0);
  models.rough_er.rotation.y = Math.PI * 0.78;
  cellRoot.add(models.rough_er);
  registerOrganelle("rough_er", models.rough_er);

  // 5. Smooth Endoplasmic Reticulum (extending from Rough ER)
  models.smooth_er.position.set(-2.65, -0.45, -1.65);
  models.smooth_er.rotation.set(0.08, 2.15, 0.05);
  models.smooth_er.scale.setScalar(1.08);
  cellRoot.add(models.smooth_er);
  registerOrganelle("smooth_er", models.smooth_er);

  // 6. Golgi Apparatus (front-right, facing plasma membrane)
  models.golgi_apparatus.position.set(2.25, -0.48, 2.05);
  models.golgi_apparatus.rotation.set(0.18, -0.68, 0.06);
  models.golgi_apparatus.scale.setScalar(1.12);
  cellRoot.add(models.golgi_apparatus);
  registerOrganelle("golgi", models.golgi_apparatus);

  // 7. Centrosome (orthogonal centriole pair at microtubule hub)
  models.centrosome.position.copy(centrosomePos);
  models.centrosome.scale.setScalar(0.95);
  cellRoot.add(models.centrosome);
  registerOrganelle("centrosome", models.centrosome);

  // 8. Lysosomes (3 sculpted instances)
  const lysoPos = [
    [-1.35, -0.62, 3.15],
    [3.25, -0.62, 0.95],
    [-3.15, -0.72, -1.35]
  ];
  for (const pos of lysoPos) {
    const inst = models.lysosome.clone(true);
    inst.position.set(...pos);
    cellRoot.add(inst);
    registerOrganelle("lysosomes", inst);
  }

  // 9. Peroxisomes (3 distinct faceted instances)
  const peroxPos = [
    [1.35, -0.65, -3.15],
    [-0.95, -0.72, -3.25],
    [3.35, -0.72, -0.85]
  ];
  for (const pos of peroxPos) {
    const inst = models.peroxisome.clone(true);
    inst.position.set(...pos);
    cellRoot.add(inst);
    registerOrganelle("peroxisomes", inst);
  }

  // 10. Virus Infection Rig
  virusRig = createVirusInfectionRig(models.virus_particle, models.virus_capsid);
  cellRoot.add(virusRig.group);

  if (loadingEl) loadingEl.hidden = true;
  applyHighlight();
}

// ---------------------------------------------------------------------------
// UI Rendering & Interactions
// ---------------------------------------------------------------------------
const pinElements = new Map();

function buildOrganelleDirectoryAndPins() {
  organelleListEl.innerHTML = "";
  pinsLayer.innerHTML = "";

  for (const org of ORGANELLES) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "org-item";
    btn.dataset.orgId = org.id;
    btn.innerHTML = `<span class="org-num">${org.num}</span><span class="org-sym" aria-hidden="true">${org.symbol}</span><span class="org-name">${org.name}</span>`;
    btn.addEventListener("click", () => selectOrganelle(org.id, true));
    organelleListEl.appendChild(btn);

    const pin = document.createElement("button");
    pin.type = "button";
    pin.className = "pin";
    pin.dataset.orgId = org.id;
    pin.innerHTML = `<span class="pin-sym" aria-hidden="true">${org.symbol}</span><span>${org.num} · ${org.name.split(" ")[0]}</span>`;
    pin.addEventListener("click", () => selectOrganelle(org.id, true));
    pinsLayer.appendChild(pin);
    pinElements.set(org.id, { el: pin, worldPos: new THREE.Vector3(...org.labelPos) });
  }
}

function renderInspector(org) {
  if (!org) return;
  const funcsHtml = org.functions.map((f) => `<li>${f}</li>`).join("");
  const actionHtml = org.hasNucleusAction
    ? `<button type="button" class="cta-btn" id="btn-open-nucleus">Open Nucleus &amp; Watch DNA Copy <span aria-hidden="true">→</span></button>`
    : "";

  inspectorEl.innerHTML = `
    <div class="insp-head">
      <span class="insp-badge">${org.num} · ${org.symbol} ${org.category}</span>
      <span class="insp-scale">${org.scale}</span>
    </div>
    <h2 class="insp-title">${org.name}</h2>
    <p class="insp-summary">${org.summary}</p>
    ${actionHtml}
    <div class="insp-block">
      <h3>Structure</h3>
      <p>${org.structure}</p>
    </div>
    <div class="insp-block">
      <h3>What it does</h3>
      <ul>${funcsHtml}</ul>
    </div>
  `;

  const openBtn = document.getElementById("btn-open-nucleus");
  if (openBtn) {
    openBtn.addEventListener("click", () => setMode("dna"));
  }
}

function applyHighlight() {
  for (const [id, objs] of organelleGroups.entries()) {
    const isSel = state.mode === "explore" && id === state.selectedId;
    const isHov = state.mode === "explore" && id === state.hoveredId;
    for (const root of objs) {
      root.traverse((child) => {
        if (child.isMesh && child.material && child.material.emissiveIntensity !== undefined) {
          const base = originalEmissive.get(child.material) ?? 0.25;
          child.material.emissiveIntensity = isSel ? base + 0.42 : isHov ? base + 0.22 : base;
        }
      });
    }
  }

  for (const btn of organelleListEl.querySelectorAll(".org-item")) {
    const active = btn.dataset.orgId === state.selectedId;
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-pressed", active ? "true" : "false");
  }
  for (const [id, entry] of pinElements.entries()) {
    entry.el.classList.toggle("is-active", id === state.selectedId);
  }
}

function selectOrganelle(id, focusCamera = true) {
  const org = getOrganelleById(id);
  if (!org) return;
  state.selectedId = id;
  renderInspector(org);
  applyHighlight();
  if (focusCamera && state.mode === "explore") {
    state.targetCamPos.set(...org.focus.pos);
    state.targetLookAt.set(...org.focus.target);
    state.cameraAuto = true;
  }
}

function buildStepPills(stages) {
  stepPillsEl.innerHTML = "";
  for (const st of stages) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "step-pill";
    b.textContent = st.short;
    b.dataset.start = String(st.start);
    b.addEventListener("click", () => {
      state.time = st.start + 0.2;
      state.cameraAuto = true;
      updateTimelineUI();
    });
    stepPillsEl.appendChild(b);
  }
}

function formatTime(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, "0")}`;
}

function updateTimelineUI() {
  if (state.mode === "explore") return;
  const evalState = state.mode === "dna" ? evaluateDnaTimeline(state.time) : evaluateVirusTimeline(state.time);
  const dur = evalState.duration;

  stageBadgeEl.textContent = state.mode === "dna" ? "Inside the Nucleus · DNA Replication" : "Viral Entry & Nuclear Hijacking";
  stageTitleEl.textContent = evalState.stage.title;
  stageCaptionEl.textContent = evalState.stage.caption;
  scrubber.max = String(dur);
  scrubber.value = state.time.toFixed(2);
  timeReadout.textContent = `${formatTime(state.time)} / ${formatTime(dur)}`;

  const pills = stepPillsEl.querySelectorAll(".step-pill");
  pills.forEach((pill, idx) => {
    pill.classList.toggle("is-active", idx === evalState.stageIndex);
  });

  btnPlay.textContent = state.playing ? "Pause" : "Play";
}

function setMode(nextMode) {
  state.mode = nextMode;
  state.time = 0;
  state.playing = !reducedMotion;
  state.cameraAuto = true;

  for (const btn of modeButtons) {
    const active = btn.dataset.mode === nextMode;
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-pressed", active ? "true" : "false");
  }

  const isExplore = nextMode === "explore";
  explorePanel.hidden = !isExplore;
  stageGrid.classList.toggle("is-story", !isExplore);
  handleResize();
  timelineBar.hidden = isExplore;
  pinsLayer.classList.toggle("is-hidden", !isExplore || !state.showLabels);

  if (virusRig) virusRig.group.visible = nextMode === "virus";
  if (dnaRig) dnaRig.group.visible = nextMode === "dna";

  if (isExplore) {
    state.targetCamPos.set(...DEFAULT_CAMERA.pos);
    state.targetLookAt.set(...DEFAULT_CAMERA.target);
    applyHighlight();
  } else if (nextMode === "dna") {
    buildStepPills(DNA_STAGES);
    updateTimelineUI();
  } else if (nextMode === "virus") {
    buildStepPills(VIRUS_STAGES);
    updateTimelineUI();
  }
}

// Raycasting for 3D clicking & hover
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let pointerDownPos = { x: 0, y: 0 };

function updatePointer(ev) {
  const rect = canvas.getBoundingClientRect();
  pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
}

canvas.addEventListener("pointerdown", (ev) => {
  pointerDownPos = { x: ev.clientX, y: ev.clientY };
});

canvas.addEventListener("pointermove", (ev) => {
  if (state.mode !== "explore") {
    canvas.classList.remove("is-pointer");
    return;
  }
  updatePointer(ev);
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(pickables, false);
  const hitId = hits.length > 0 ? hits[0].object.userData.organelleId : null;
  if (hitId !== state.hoveredId) {
    state.hoveredId = hitId;
    canvas.classList.toggle("is-pointer", Boolean(hitId));
    applyHighlight();
  }
});

canvas.addEventListener("pointerup", (ev) => {
  if (state.mode !== "explore") return;
  const dist = Math.hypot(ev.clientX - pointerDownPos.x, ev.clientY - pointerDownPos.y);
  if (dist > 6) return; // drag, not click
  updatePointer(ev);
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(pickables, false);
  if (hits.length > 0 && hits[0].object.userData.organelleId) {
    selectOrganelle(hits[0].object.userData.organelleId, true);
  }
});

canvas.addEventListener("dblclick", () => {
  state.targetCamPos.set(...DEFAULT_CAMERA.pos);
  state.targetLookAt.set(...DEFAULT_CAMERA.target);
  state.cameraAuto = true;
});

// Toolbar controls
modeButtons.forEach((btn) => {
  btn.addEventListener("click", () => setMode(btn.dataset.mode));
});

btnLabels.addEventListener("click", () => {
  state.showLabels = !state.showLabels;
  btnLabels.setAttribute("aria-pressed", state.showLabels ? "true" : "false");
  btnLabels.textContent = state.showLabels ? "Labels: On" : "Labels: Off";
  pinsLayer.classList.toggle("is-hidden", state.mode !== "explore" || !state.showLabels);
});

btnCutaway.addEventListener("click", () => {
  state.wholeCell = !state.wholeCell;
  btnCutaway.setAttribute("aria-pressed", state.wholeCell ? "true" : "false");
  btnCutaway.textContent = state.wholeCell ? "View: Whole Cell" : "View: Cutaway";
  if (plasmaShell) plasmaShell.visible = state.wholeCell;
});

btnReset.addEventListener("click", () => {
  state.targetCamPos.set(...DEFAULT_CAMERA.pos);
  state.targetLookAt.set(...DEFAULT_CAMERA.target);
  state.cameraAuto = true;
});

btnPlay.addEventListener("click", () => {
  state.playing = !state.playing;
  const dur = state.mode === "dna" ? DNA_DURATION : VIRUS_DURATION;
  if (state.playing && state.time >= dur - 0.1) state.time = 0;
  updateTimelineUI();
});

btnRestart.addEventListener("click", () => {
  state.time = 0;
  state.playing = true;
  state.cameraAuto = true;
  updateTimelineUI();
});

scrubber.addEventListener("input", () => {
  state.time = parseFloat(scrubber.value) || 0;
  state.cameraAuto = true;
  updateTimelineUI();
});

// Resize handler
function handleResize() {
  const w = canvasWrap.clientWidth || 800;
  const h = canvasWrap.clientHeight || 520;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h, false);
}
window.addEventListener("resize", handleResize);

// Project 3D pins to 2D overlay
const projVec = new THREE.Vector3();
function updatePins() {
  if (state.mode !== "explore" || !state.showLabels) return;
  const w = canvasWrap.clientWidth;
  const h = canvasWrap.clientHeight;
  for (const [, entry] of pinElements.entries()) {
    projVec.copy(entry.worldPos).project(camera);
    const inFront = projVec.z < 1 && projVec.x > -1.05 && projVec.x < 1.05 && projVec.y > -1.05 && projVec.y < 1.05;
    entry.el.hidden = !inFront;
    if (inFront) {
      const px = (projVec.x * 0.5 + 0.5) * w;
      const py = (-projVec.y * 0.5 + 0.5) * h;
      entry.el.style.transform = `translate(${px.toFixed(1)}px, ${py.toFixed(1)}px) translate(-50%, -50%)`;
    }
  }
}

// Main animation loop (frame-rate independent exponential damping)
const clock = new THREE.Clock();
let elapsed = 0;

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  elapsed += dt;

  let desiredLidOpen = 0;

  if (state.mode === "dna") {
    if (state.playing) {
      state.time = Math.min(DNA_DURATION, state.time + dt);
      if (state.time >= DNA_DURATION) state.playing = false;
      updateTimelineUI();
    }
    const dnaState = evaluateDnaTimeline(state.time);
    desiredLidOpen = dnaState.lidOpen;
    dnaRig.update(dnaState, elapsed);
    if (state.cameraAuto) {
      state.targetCamPos.set(...dnaState.cameraPos);
      state.targetLookAt.set(...dnaState.cameraTarget);
    }
  } else if (state.mode === "virus") {
    if (state.playing) {
      state.time = Math.min(VIRUS_DURATION, state.time + dt);
      if (state.time >= VIRUS_DURATION) state.playing = false;
      updateTimelineUI();
    }
    const vState = evaluateVirusTimeline(state.time);
    desiredLidOpen = vState.lidOpen;
    if (virusRig) virusRig.update(vState, elapsed);
    if (state.cameraAuto) {
      state.targetCamPos.set(...vState.cameraPos);
      state.targetLookAt.set(...vState.cameraTarget);
    }
  }

  // Smooth nuclear envelope lid opening (lifts back & fades softly so interior is crystal clear)
  const damp = 1 - Math.exp(-6.5 * dt);
  state.lidOpenCurrent += (desiredLidOpen - state.lidOpenCurrent) * damp;
  if (nucleusLid) {
    const o = state.lidOpenCurrent;
    nucleusLid.position.set(0, o * 1.45, -o * 1.55);
    nucleusLid.rotation.x = -o * 1.15;
    nucleusLid.traverse((c) => {
      if (c.isMesh && c.material) {
        c.material.opacity = Math.max(0.08, 1.0 - o * 0.85);
      }
    });
  }

  // Smooth camera glide
  if (state.cameraAuto) {
    const camDamp = 1 - Math.exp(-5.0 * dt);
    camera.position.lerp(state.targetCamPos, camDamp);
    controls.target.lerp(state.targetLookAt, camDamp);
  }

  controls.update();
  updatePins();
  renderer.render(scene, camera);
}

// Expose deterministic inspection API for automated visual verification
window.__CELL_APP__ = {
  setMode,
  selectOrganelle,
  setTime(sec) {
    state.time = sec;
    state.playing = false;
    state.cameraAuto = true;
    updateTimelineUI();
    // Snap camera immediately for deterministic verification captures
    if (state.mode === "dna") {
      const s = evaluateDnaTimeline(sec);
      camera.position.set(...s.cameraPos);
      controls.target.set(...s.cameraTarget);
      state.lidOpenCurrent = s.lidOpen;
    } else if (state.mode === "virus") {
      const s = evaluateVirusTimeline(sec);
      camera.position.set(...s.cameraPos);
      controls.target.set(...s.cameraTarget);
      state.lidOpenCurrent = s.lidOpen;
    }
    controls.update();
  }
};

// Boot
buildOrganelleDirectoryAndPins();
selectOrganelle("nucleus", false);
handleResize();
loadAllModels().catch((err) => {
  if (loadingEl) loadingEl.textContent = "Could not load 3D cell assets.";
  console.error(err);
});
animate();
