import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { ORGANELLES, VIRUSES, ZONES, getOrganelleById, getVirusById } from "./organelles.js";
import {
  DNA_DURATION,
  DNA_STAGES,
  evaluateDnaTimeline,
  evaluateNucleusOpacity,
  evaluateNuclearActivity,
  VIRUS_ATTACK_TIMELINES,
  evaluateVirusAttack
} from "./timelines.js";
import { createBilayerDemo, createMitochondriaMachinery, createNuclearMachinery } from "./cellMachinery.js";
import { createVirusSystem } from "./virusEngine.js";

const reducedMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// DOM refs
const canvas = document.getElementById("cell-canvas");
const npcLayer = document.getElementById("npc-layer");
const loadingEl = document.getElementById("stage-loading");

const zoneButtons = Array.from(document.querySelectorAll("[data-zone]"));
const btnLabelMode = document.getElementById("btn-label-mode");
const btnWholeCell = document.getElementById("btn-whole-cell");
const btnDrawerToggle = document.getElementById("btn-drawer-toggle");
const btnDrawerClose = document.getElementById("btn-drawer-close");
const drawer = document.getElementById("inspector-drawer");
const drawerBody = document.getElementById("drawer-body");
const drawerTabs = Array.from(document.querySelectorAll("[data-dtab]"));

// Bottom-center live timeline bar (appears when inside nucleus or during a virus attack)
const timelineBar = document.getElementById("timeline-bar");
const tlBadge = document.getElementById("tl-badge");
const tlTime = document.getElementById("tl-time");
const tlTitle = document.getElementById("tl-title");
const tlCaption = document.getElementById("tl-caption");
const btnPlay = document.getElementById("btn-play");
const btnRestart = document.getElementById("btn-restart");
const btnFollow = document.getElementById("btn-follow");
const btnStopAttack = document.getElementById("btn-stop-attack");
const scrubber = document.getElementById("scrubber");
const stepPillsEl = document.getElementById("step-pills");

// Game State
const state = {
  activeZone: "overview",
  labelMode: "proximity", // "proximity" | "all" | "off"
  wholeCell: false,
  drawerOpen: false,
  drawerTab: "inspector", // "inspector" | "organelles" | "viruses" | "notes"
  selectedType: "organelle", // "organelle" | "virus"
  selectedId: "nucleus",
  hoveredKey: null,

  // DNA live simulation inside nucleus
  dnaTime: 46, // starts near active replication fork so flying into nucleus looks alive immediately!
  dnaPlaying: !reducedMotion,
  insideNucleusUI: false,

  // Active Virus Attack (null when exploring freely)
  attackType: null, // "polyhedral" | "spherical" | "helical" | "complex" | "complex_phage"
  attackTime: 0,
  attackPlaying: !reducedMotion,
  followVirus: true,

  // Smooth autopilot flight
  flyActive: false,
  flyCamPos: new THREE.Vector3(...ZONES.overview.pos),
  flyTarget: new THREE.Vector3(...ZONES.overview.target)
};

// Keyboard free-fly state (WASD / Arrows / Q / E / Shift)
const keys = new Set();
window.addEventListener("keydown", (ev) => {
  if (ev.target && (ev.target.tagName === "INPUT" || ev.target.tagName === "TEXTAREA")) return;
  const k = ev.key.toLowerCase();
  if (["w", "a", "s", "d", "q", "e", "shift", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(k)) {
    keys.add(k);
    state.flyActive = false;
    if (state.attackType) state.followVirus = false;
    updateFollowBtn();
  }
});
window.addEventListener("keyup", (ev) => {
  keys.delete(ev.key.toLowerCase());
});

// Renderer & Scene
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x080f1f);
scene.fog = new THREE.FogExp2(0x080f1f, 0.018);

const camera = new THREE.PerspectiveCamera(44, window.innerWidth / window.innerHeight, 0.08, 120);
camera.position.set(...ZONES.overview.pos);

const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.075;
controls.minDistance = 0.7;
controls.maxDistance = 30.0;
controls.target.set(...ZONES.overview.target);

controls.addEventListener("start", () => {
  state.flyActive = false;
});

// Studio & Bioluminescent Lighting
scene.add(new THREE.HemisphereLight(0xdbeafe, 0x172554, 1.1));
const keyLight = new THREE.DirectionalLight(0xffffff, 1.65);
keyLight.position.set(10, 14, 10);
scene.add(keyLight);
const fillLight = new THREE.DirectionalLight(0x7dd3fc, 0.9);
fillLight.position.set(-10, 6, -8);
scene.add(fillLight);
const rimLight = new THREE.DirectionalLight(0xc084fc, 0.7);
rimLight.position.set(0, -6, -10);
scene.add(rimLight);
const nucleusLight = new THREE.PointLight(0xa78bfa, 1.35, 6.0, 1.5);
nucleusLight.position.set(0, -0.25, 0);
scene.add(nucleusLight);
const virusZoneLight = new THREE.PointLight(0x38bdf8, 1.3, 12.0, 1.4);
virusZoneLight.position.set(9.8, 3.2, 0);
scene.add(virusZoneLight);

const cellRoot = new THREE.Group();
scene.add(cellRoot);

// Pickables registry
const pickables = [];
const groupByKey = new Map();
const origEmissive = new WeakMap();

function registerPickable(key, obj) {
  if (!groupByKey.has(key)) groupByKey.set(key, []);
  groupByKey.get(key).push(obj);
  obj.traverse((c) => {
    if (c.isMesh) {
      c.userData.pickKey = key;
      pickables.push(c);
      if (c.material && c.material.emissiveIntensity !== undefined) {
        origEmissive.set(c.material, c.material.emissiveIntensity);
      }
    }
  });
}

// Cytosolic volume disc
const cytosolGeo = new THREE.CircleGeometry(4.64, 64);
cytosolGeo.rotateX(-Math.PI / 2);
const cytosolDisc = new THREE.Mesh(
  cytosolGeo,
  new THREE.MeshStandardMaterial({
    color: 0x0d2138,
    emissive: 0x082f49,
    emissiveIntensity: 0.24,
    transparent: true,
    opacity: 0.44,
    roughness: 0.45,
    side: THREE.DoubleSide
  })
);
cytosolDisc.position.y = -0.35;
cellRoot.add(cytosolDisc);

// Subtle ambient cellular micro-particles for immersive depth
const dustCount = 120;
const dustGeo = new THREE.BufferGeometry();
const dustPos = new Float32Array(dustCount * 3);
for (let i = 0; i < dustCount; i++) {
  const a = i * 2.39996;
  const r = 6.5 + (i % 15) * 1.1;
  dustPos[i * 3] = Math.cos(a) * r;
  dustPos[i * 3 + 1] = ((i % 11) - 5) * 1.3;
  dustPos[i * 3 + 2] = Math.sin(a) * r;
}
dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPos, 3));
scene.add(new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: 0x7dd3fc, size: 0.06, transparent: true, opacity: 0.35 })));

// Cytoskeleton Microtubule Network radiating from Centrosome (1.95, -0.20, -0.55)
const centrosomePos = new THREE.Vector3(1.95, -0.20, -0.55);
const cytoskeletonGroup = new THREE.Group();
const mtMat = new THREE.MeshStandardMaterial({
  color: 0x4ade80,
  emissive: 0x16a34a,
  emissiveIntensity: 0.35,
  transparent: true,
  opacity: 0.42,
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
  new THREE.Vector3(1.68, -0.35, 0.0)
];
for (const endPt of mtEndpoints) {
  const mid = centrosomePos.clone().lerp(endPt, 0.5);
  mid.y -= 0.14;
  const curve = new THREE.CatmullRomCurve3([centrosomePos, mid, endPt]);
  cytoskeletonGroup.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 18, 0.018, 6, false), mtMat));
}
cellRoot.add(cytoskeletonGroup);
registerPickable("org:centrosome", cytoskeletonGroup);

// Free Cytosolic Ribosomes
const riboGroup = new THREE.Group();
const riboMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xca8a04, emissiveIntensity: 0.44, roughness: 0.3 });
const riboGeo = new THREE.SphereGeometry(0.052, 8, 6);
const golden = Math.PI * (3 - Math.sqrt(5));
for (let i = 0; i < 48; i++) {
  const r = 1.98 + (i % 7) * 0.34;
  const a = i * golden;
  const m = new THREE.Mesh(riboGeo, riboMat);
  m.position.set(Math.cos(a) * r, -0.35 - (i % 5) * 0.14, Math.sin(a) * r);
  m.scale.set(1.15, 0.85, 1.0);
  riboGroup.add(m);
}
cellRoot.add(riboGroup);
registerPickable("org:ribosomes", riboGroup);

// Live Sub-Machinery Rigs
const bilayerDemo = createBilayerDemo();
cellRoot.add(bilayerDemo.group);

const heroMitoPos = new THREE.Vector3(2.65, -0.45, -1.85);
const mitoMachinery = createMitochondriaMachinery(heroMitoPos);
cellRoot.add(mitoMachinery.group);

const nucleusCenter = new THREE.Vector3(0, -0.35, 0);
const nucleusGroup = new THREE.Group();
nucleusGroup.position.copy(nucleusCenter);
cellRoot.add(nucleusGroup);

const nuclearMachinery = createNuclearMachinery();
nucleusGroup.add(nuclearMachinery.group);

let nucleusEnvelopeMesh = null;
let plasmaShell = null;
let virusSystem = null;

// Load all 16 Blender 4.5.18 LTS GLB models
const loader = new GLTFLoader();
const modelNames = [
  "plasma_membrane_cutaway",
  "plasma_membrane_shell",
  "nucleus_envelope",
  "nucleus_interior",
  "mitochondrion_detailed",
  "rough_er",
  "smooth_er",
  "golgi_apparatus",
  "centrosome",
  "lysosome",
  "peroxisome",
  "virus_helical",
  "virus_polyhedral",
  "virus_capsid_adeno",
  "virus_spherical",
  "virus_complex"
];

async function loadAllModels() {
  const entries = await Promise.all(
    modelNames.map(
      (name) =>
        new Promise((resolve, reject) => {
          loader.load(
            `./assets/models/${name}.glb?v=2`,
            (gltf) => resolve([name, gltf.scene]),
            undefined,
            (err) => reject(new Error(`Failed loading ${name}.glb: ${err}`))
          );
        })
    )
  );
  const models = Object.fromEntries(entries);

  // 1. Plasma membrane cutaway + detailed bilayer
  cellRoot.add(models.plasma_membrane_cutaway);
  registerPickable("org:membrane", models.plasma_membrane_cutaway);

  plasmaShell = models.plasma_membrane_shell;
  plasmaShell.visible = false;
  plasmaShell.traverse((c) => {
    if (c.isMesh && c.material) {
      c.material.transparent = true;
      c.material.opacity = 0.22;
      c.material.depthWrite = false;
    }
  });
  cellRoot.add(plasmaShell);

  // 2. Continuous Transparent-on-Approach Nuclear Envelope + Interior
  nucleusEnvelopeMesh = models.nucleus_envelope;
  nucleusEnvelopeMesh.traverse((c) => {
    if (c.isMesh && c.material) {
      c.material = c.material.clone();
      c.material.transparent = true;
      c.material.opacity = 0.90;
      c.material.depthWrite = false;
    }
  });
  nucleusGroup.add(nucleusEnvelopeMesh);
  registerPickable("org:nucleus", nucleusEnvelopeMesh);

  nucleusGroup.add(models.nucleus_interior);
  registerPickable("org:nucleus", models.nucleus_interior);

  // 3. Detailed Mitochondria (4 instances; #1 is hero living mitochondrion)
  const mitoPlacements = [
    { pos: [2.65, -0.45, -1.85], rot: [0.12, 0.55, -0.08], scale: 1.08 },
    { pos: [-2.45, -0.52, 2.05], rot: [0.10, -0.95, 0.10], scale: 0.96 },
    { pos: [0.55, -0.78, 3.15], rot: [0.16, 2.35, -0.06], scale: 0.90 },
    { pos: [-3.25, -0.65, 0.35], rot: [0.12, 1.35, 0.08], scale: 0.88 }
  ];
  for (const p of mitoPlacements) {
    const inst = models.mitochondrion_detailed.clone(true);
    inst.position.set(...p.pos);
    inst.rotation.set(...p.rot);
    inst.scale.setScalar(p.scale);
    cellRoot.add(inst);
    registerPickable("org:mitochondria", inst);
  }

  // 4-9. Rough ER, Smooth ER, Golgi, Centrosome, Lysosomes, Peroxisomes
  models.rough_er.position.set(0, -0.35, 0);
  models.rough_er.rotation.y = Math.PI * 0.78;
  cellRoot.add(models.rough_er);
  registerPickable("org:rough_er", models.rough_er);

  models.smooth_er.position.set(-2.65, -0.45, -1.65);
  models.smooth_er.rotation.set(0.08, 2.15, 0.05);
  models.smooth_er.scale.setScalar(1.08);
  cellRoot.add(models.smooth_er);
  registerPickable("org:smooth_er", models.smooth_er);

  models.golgi_apparatus.position.set(2.25, -0.48, 2.05);
  models.golgi_apparatus.rotation.set(0.18, -0.68, 0.06);
  models.golgi_apparatus.scale.setScalar(1.12);
  cellRoot.add(models.golgi_apparatus);
  registerPickable("org:golgi", models.golgi_apparatus);

  models.centrosome.position.copy(centrosomePos);
  models.centrosome.scale.setScalar(0.95);
  cellRoot.add(models.centrosome);
  registerPickable("org:centrosome", models.centrosome);

  for (const pos of [[-1.35, -0.60, 3.15], [3.25, -0.60, 0.95], [-3.15, -0.70, -1.35]]) {
    const inst = models.lysosome.clone(true);
    inst.position.set(...pos);
    cellRoot.add(inst);
    registerPickable("org:lysosomes", inst);
  }
  for (const pos of [[1.35, -0.62, -3.15], [-0.95, -0.70, -3.25], [3.35, -0.70, -0.85]]) {
    const inst = models.peroxisome.clone(true);
    inst.position.set(...pos);
    cellRoot.add(inst);
    registerPickable("org:peroxisomes", inst);
  }

  // 10. Extracellular 4-Virus Staging Zone + Follow-Along Attack Engine
  virusSystem = createVirusSystem(models, registerPickable);
  scene.add(virusSystem.root);

  if (loadingEl) loadingEl.hidden = true;
  renderDrawer();
}

// ---------------------------------------------------------------------------
// Flight, Zones, Selection & Virus Attacks
// ---------------------------------------------------------------------------
function flyTo(posArr, targetArr) {
  state.flyCamPos.set(...posArr);
  state.flyTarget.set(...targetArr);
  state.flyActive = true;
}

function goToZone(zoneKey) {
  const z = ZONES[zoneKey];
  if (!z) return;
  state.activeZone = zoneKey;
  if (zoneKey !== "viruses" && state.attackType) stopVirusAttack();
  flyTo(z.pos, z.target);
  updateZoneButtons();
  if (zoneKey === "nucleus") {
    state.dnaPlaying = !reducedMotion;
    syncTimelineUI();
  }
}

function updateZoneButtons() {
  for (const b of zoneButtons) {
    const active = b.dataset.zone === state.activeZone;
    b.classList.toggle("is-active", active);
    b.setAttribute("aria-pressed", active ? "true" : "false");
  }
}

function openDrawer(tab = "inspector") {
  state.drawerOpen = true;
  state.drawerTab = tab;
  drawer.classList.add("is-open");
  drawer.setAttribute("aria-hidden", "false");
  renderDrawer();
}

function closeDrawer() {
  state.drawerOpen = false;
  drawer.classList.remove("is-open");
  drawer.setAttribute("aria-hidden", "true");
}

function selectOrganelle(id, shouldFly = false, shouldOpenDrawer = true) {
  const org = getOrganelleById(id);
  if (!org) return;
  state.selectedType = "organelle";
  state.selectedId = id;
  if (shouldFly) flyTo(org.focus.pos, org.focus.target);
  if (shouldOpenDrawer) openDrawer("inspector");
  else renderDrawer();
}

function selectVirus(id, shouldFly = false, shouldOpenDrawer = true) {
  const v = getVirusById(id);
  if (!v) return;
  state.selectedType = "virus";
  state.selectedId = id;
  if (shouldFly) {
    flyTo([v.stagePos[0] + 3.2, v.stagePos[1] + 1.2, v.stagePos[2] + 2.2], v.stagePos);
  }
  if (shouldOpenDrawer) openDrawer("inspector");
  else renderDrawer();
}

function startVirusAttack(attackType) {
  state.attackType = attackType;
  state.attackTime = 0;
  state.attackPlaying = !reducedMotion;
  state.followVirus = true;
  state.flyActive = false;
  state.activeZone = "viruses";
  updateZoneButtons();
  updateFollowBtn();
  buildTimelinePills();
  syncTimelineUI();
}

function stopVirusAttack() {
  state.attackType = null;
  state.attackTime = 0;
  syncTimelineUI();
}

function updateFollowBtn() {
  if (!btnFollow) return;
  btnFollow.setAttribute("aria-pressed", state.followVirus ? "true" : "false");
  btnFollow.textContent = state.followVirus ? "Follow Cam: On" : "Follow Cam: Off";
}

// ---------------------------------------------------------------------------
// Drawer Rendering (Inspector / Organelles / Viruses / Histology Notes)
// ---------------------------------------------------------------------------
function renderDrawer() {
  for (const t of drawerTabs) {
    const active = t.dataset.dtab === state.drawerTab;
    t.classList.toggle("is-active", active);
    t.setAttribute("aria-selected", active ? "true" : "false");
  }

  if (state.drawerTab === "inspector") {
    if (state.selectedType === "virus") {
      const v = getVirusById(state.selectedId) || VIRUSES[1];
      const secBtn = v.secondaryLabel
        ? `<button type="button" class="cta-btn cta-sec" id="btn-virus-secondary">${v.secondaryLabel}</button>`
        : "";
      drawerBody.innerHTML = `
        <div class="insp-head">
          <span class="insp-badge">${v.num} · ${v.symbol} ${v.example}</span>
          <span class="insp-scale">${v.genome}</span>
        </div>
        <h2 class="insp-title">${v.name}</h2>
        <p class="insp-summary">${v.summary}</p>
        <div class="host-pill ${v.canInfectHuman ? "is-human" : "is-other"}">Target Host: ${v.host}</div>
        <button type="button" class="cta-btn" id="btn-virus-attack">${v.attackLabel}</button>
        ${secBtn}
        <div class="insp-block"><h3>Morphology &amp; Structure</h3><p>${v.structure}</p></div>
        <div class="insp-block"><h3>Infection Mechanism</h3><p>${v.mechanism}</p></div>
      `;
      document.getElementById("btn-virus-attack")?.addEventListener("click", () => {
        closeDrawer();
        startVirusAttack(v.id);
      });
      document.getElementById("btn-virus-secondary")?.addEventListener("click", () => {
        closeDrawer();
        startVirusAttack("complex_phage");
      });
    } else {
      const o = getOrganelleById(state.selectedId) || ORGANELLES[1];
      const actionBtn = o.hasNucleusAction
        ? `<button type="button" class="cta-btn" id="btn-fly-nucleus">Fly Inside Nucleus &amp; Watch DNA Copy →</button>`
        : `<button type="button" class="cta-btn cta-sec" id="btn-fly-org">Fly Close to ${o.name} →</button>`;
      drawerBody.innerHTML = `
        <div class="insp-head">
          <span class="insp-badge">${o.num} · ${o.symbol} ${o.category}</span>
          <span class="insp-scale">${o.scale}</span>
        </div>
        <h2 class="insp-title">${o.name}</h2>
        <p class="insp-summary">${o.summary}</p>
        ${actionBtn}
        <div class="insp-block"><h3>Structure (Junqueira's Basic Histology)</h3><p>${o.structure}</p></div>
        <div class="insp-block"><h3>Key Functions</h3><ul>${o.functions.map((f) => `<li>${f}</li>`).join("")}</ul></div>
      `;
      document.getElementById("btn-fly-nucleus")?.addEventListener("click", () => {
        closeDrawer();
        goToZone("nucleus");
      });
      document.getElementById("btn-fly-org")?.addEventListener("click", () => {
        closeDrawer();
        flyTo(o.focus.pos, o.focus.target);
      });
    }
  } else if (state.drawerTab === "organelles") {
    drawerBody.innerHTML = `
      <p class="list-intro">Click any structure to fly straight to it and inspect its histology &amp; live machinery.</p>
      <div class="dir-list">
        ${ORGANELLES.map(
          (o) => `<button type="button" class="dir-btn" data-fly-org="${o.id}"><span class="dir-num">${o.num}</span><span aria-hidden="true">${o.symbol}</span><span class="dir-label">${o.name}</span></button>`
        ).join("")}
      </div>
    `;
    drawerBody.querySelectorAll("[data-fly-org]").forEach((b) => {
      b.addEventListener("click", () => selectOrganelle(b.dataset.flyOrg, true, true));
    });
  } else if (state.drawerTab === "viruses") {
    drawerBody.innerHTML = `
      <p class="list-intro">Four major virus morphologies float outside the cell in the <strong>Virus Zone</strong>. Choose one to inspect or launch a follow-along attack.</p>
      <div class="virus-cards">
        ${VIRUSES.map(
          (v) => `
          <div class="v-card">
            <div class="v-card-head"><span>${v.num} · ${v.symbol} <strong>${v.name}</strong></span><span class="v-ex">${v.example}</span></div>
            <p>${v.summary}</p>
            <div class="v-card-actions">
              <button type="button" class="mini-btn" data-v-inspect="${v.id}">Inspect</button>
              <button type="button" class="mini-btn mini-cta" data-v-attack="${v.id}">${v.canInfectHuman ? "Attack & Follow →" : "Test on Cell →"}</button>
              ${v.id === "complex" ? '<button type="button" class="mini-btn" data-v-phage="1">Bacterial Syringe →</button>' : ""}
            </div>
          </div>`
        ).join("")}
      </div>
    `;
    drawerBody.querySelectorAll("[data-v-inspect]").forEach((b) => b.addEventListener("click", () => selectVirus(b.dataset.vInspect, true, true)));
    drawerBody.querySelectorAll("[data-v-attack]").forEach((b) => b.addEventListener("click", () => { closeDrawer(); startVirusAttack(b.dataset.vAttack); }));
    drawerBody.querySelectorAll("[data-v-phage]").forEach((b) => b.addEventListener("click", () => { closeDrawer(); startVirusAttack("complex_phage"); }));
  } else {
    drawerBody.innerHTML = `
      <div class="insp-block">
        <h3>Reference Basis</h3>
        <p>Grounded in <em>Junqueira's Basic Histology: Text and Atlas</em> (Anthony L. Mescher) and modern molecular cell biology.</p>
      </div>
      <div class="insp-block">
        <h3>Hydrophilic vs Hydrophobic Bilayer</h3>
        <p>Phospholipid heads love water and face outward and inward, while oily fatty-acid tails form a hydrophobic core that blocks charged ions and large polar molecules unless they travel through a transmembrane channel protein.</p>
      </div>
      <div class="insp-block">
        <h3>Semi-Conservative DNA Copying</h3>
        <p>Inside the nucleus, Topoisomerase relieves tension, Helicase unzips base pairs (A–T, C–G), Primase lays RNA primers, DNA Polymerase builds the continuous leading strand and lagging Okazaki fragments, and Ligase seals the backbone.</p>
      </div>
      <div class="insp-block">
        <h3>Why Virus Shapes Matter</h3>
        <p>A virus can only infect a cell whose surface receptors fit its viral attachment proteins. Polyhedral Adenovirus hijacks the human nucleus via microtubules; spherical enveloped viruses fuse directly with the bilayer and hijack cytoplasmic ribosomes; plant Helical TMV and bacterial Bacteriophages bounce off human cells.</p>
      </div>
    `;
  }
}

// ---------------------------------------------------------------------------
// Bottom Timeline Bar (shared cleanly between Inside-Nucleus DNA & Virus Attacks)
// ---------------------------------------------------------------------------
function formatSec(sec) {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function buildTimelinePills() {
  stepPillsEl.innerHTML = "";
  const stages = state.attackType ? VIRUS_ATTACK_TIMELINES[state.attackType].stages : DNA_STAGES;
  for (const st of stages) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "step-pill";
    b.textContent = st.short;
    b.addEventListener("click", () => {
      if (state.attackType) state.attackTime = st.start + 0.15;
      else state.dnaTime = st.start + 0.15;
      syncTimelineUI();
    });
    stepPillsEl.appendChild(b);
  }
}

function syncTimelineUI() {
  const show = Boolean(state.attackType) || state.insideNucleusUI;
  timelineBar.hidden = !show;
  if (!show) return;

  const isAttack = Boolean(state.attackType);
  btnFollow.hidden = !isAttack;
  btnStopAttack.hidden = !isAttack;

  if (isAttack) {
    const ev = evaluateVirusAttack(state.attackType, state.attackTime);
    tlBadge.textContent = ev.label;
    tlTitle.textContent = ev.stage.title;
    tlCaption.textContent = ev.stage.caption;
    scrubber.max = String(ev.duration);
    scrubber.value = state.attackTime.toFixed(2);
    tlTime.textContent = `${formatSec(state.attackTime)} / ${formatSec(ev.duration)}`;
    btnPlay.textContent = state.attackPlaying ? "Pause" : "Play";
    stepPillsEl.querySelectorAll(".step-pill").forEach((p, idx) => p.classList.toggle("is-active", idx === ev.stageIndex));
  } else {
    const ev = evaluateDnaTimeline(state.dnaTime);
    tlBadge.textContent = "Inside the Nucleus · Living DNA Machinery";
    tlTitle.textContent = ev.stage.title;
    tlCaption.textContent = ev.stage.caption;
    scrubber.max = String(DNA_DURATION);
    scrubber.value = state.dnaTime.toFixed(2);
    tlTime.textContent = `${formatSec(state.dnaTime)} / ${formatSec(DNA_DURATION)}`;
    btnPlay.textContent = state.dnaPlaying ? "Pause" : "Play";
    stepPillsEl.querySelectorAll(".step-pill").forEach((p, idx) => p.classList.toggle("is-active", idx === ev.stageIndex));
  }
}

// ---------------------------------------------------------------------------
// Video-Game NPC-Style Floating Proximity Callouts (nearest 1-3 structures)
// ---------------------------------------------------------------------------
const npcNodes = [];

function buildNpcNodes() {
  npcLayer.innerHTML = "";
  for (const o of ORGANELLES) {
    const el = document.createElement("div");
    el.className = "npc-card";
    el.innerHTML = `
      <div class="npc-top"><span class="npc-sym" aria-hidden="true">${o.symbol}</span><span class="npc-name">${o.num} · ${o.name}</span></div>
      <div class="npc-status">${o.npcStatus}</div>
      <button type="button" class="npc-btn">${o.npcActionLabel}</button>
    `;
    el.querySelector(".npc-btn").addEventListener("click", (ev) => {
      ev.stopPropagation();
      if (o.hasNucleusAction) goToZone("nucleus");
      else selectOrganelle(o.id, false, true);
    });
    npcLayer.appendChild(el);
    npcNodes.push({ id: o.id, kind: "org", el, worldPos: new THREE.Vector3(...o.npcPos), radius: o.npcRadius });
  }
  for (const v of VIRUSES) {
    const el = document.createElement("div");
    el.className = "npc-card npc-virus";
    el.innerHTML = `
      <div class="npc-top"><span class="npc-sym" aria-hidden="true">${v.symbol}</span><span class="npc-name">${v.num} · ${v.name}</span></div>
      <div class="npc-status">${v.npcStatus}</div>
      <div class="npc-actions">
        <button type="button" class="npc-btn npc-sec" data-act="inspect">Info</button>
        <button type="button" class="npc-btn" data-act="attack">${v.canInfectHuman ? "Launch Attack →" : "Test on Cell →"}</button>
      </div>
    `;
    el.querySelector('[data-act="inspect"]').addEventListener("click", (ev) => { ev.stopPropagation(); selectVirus(v.id, false, true); });
    el.querySelector('[data-act="attack"]').addEventListener("click", (ev) => { ev.stopPropagation(); startVirusAttack(v.id); });
    npcLayer.appendChild(el);
    npcNodes.push({ id: v.id, kind: "virus", el, worldPos: new THREE.Vector3(v.stagePos[0], v.stagePos[1] + 1.35, v.stagePos[2]), radius: 6.8 });
  }
}

const projV = new THREE.Vector3();
function updateNpcCallouts() {
  if (state.labelMode === "off" || state.attackType || state.insideNucleusUI) {
    for (const n of npcNodes) n.el.hidden = true;
    return;
  }

  const w = window.innerWidth;
  const h = window.innerHeight;
  const candidates = [];

  for (const n of npcNodes) {
    const dist = camera.position.distanceTo(n.worldPos);
    if (state.labelMode === "proximity" && dist > n.radius + 3.2) {
      n.el.hidden = true;
      continue;
    }
    projV.copy(n.worldPos).project(camera);
    const onScreen = projV.z < 1 && projV.x > -0.92 && projV.x < 0.92 && projV.y > -0.82 && projV.y < 0.85;
    if (!onScreen) {
      n.el.hidden = true;
      continue;
    }
    candidates.push({ n, dist, px: (projV.x * 0.5 + 0.5) * w, py: (-projV.y * 0.5 + 0.5) * h });
  }

  candidates.sort((a, b) => a.dist - b.dist);
  const maxVisible = state.labelMode === "all" ? 8 : 2;
  const picked = [];
  for (const c of candidates) {
    if (picked.length >= maxVisible) break;
    const collides = picked.some((p) => Math.abs(p.px - c.px) < 258 && Math.abs(p.py - c.py) < 115);
    if (!collides) picked.push(c);
  }
  const shown = new Set(picked.map((c) => c.n));

  for (const n of npcNodes) {
    if (!shown.has(n)) n.el.hidden = true;
  }
  for (const c of picked) {
    c.n.el.hidden = false;
    c.n.el.style.transform = `translate(${c.px.toFixed(1)}px, ${c.py.toFixed(1)}px) translate(-50%, -100%)`;
  }
}

// ---------------------------------------------------------------------------
// Pointer Raycasting & UI Event Wiring
// ---------------------------------------------------------------------------
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let downPos = { x: 0, y: 0 };

function setPointer(ev) {
  pointer.x = (ev.clientX / window.innerWidth) * 2 - 1;
  pointer.y = -(ev.clientY / window.innerHeight) * 2 + 1;
}

canvas.addEventListener("pointerdown", (ev) => { downPos = { x: ev.clientX, y: ev.clientY }; });
canvas.addEventListener("pointermove", (ev) => {
  setPointer(ev);
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(pickables, false);
  const key = hits.length > 0 ? hits[0].object.userData.pickKey : null;
  if (key !== state.hoveredKey) {
    state.hoveredKey = key;
    canvas.classList.toggle("is-pointer", Boolean(key));
  }
});
canvas.addEventListener("pointerup", (ev) => {
  if (Math.hypot(ev.clientX - downPos.x, ev.clientY - downPos.y) > 6) return;
  setPointer(ev);
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(pickables, false);
  if (hits.length > 0 && hits[0].object.userData.pickKey) {
    const key = hits[0].object.userData.pickKey;
    if (key.startsWith("virus:")) selectVirus(key.slice(6), true, true);
    else if (key.startsWith("org:")) selectOrganelle(key.slice(4), true, true);
  }
});
canvas.addEventListener("dblclick", () => goToZone("overview"));

zoneButtons.forEach((b) => b.addEventListener("click", () => goToZone(b.dataset.zone)));

btnLabelMode.addEventListener("click", () => {
  const order = ["proximity", "all", "off"];
  state.labelMode = order[(order.indexOf(state.labelMode) + 1) % order.length];
  const labels = { proximity: "NPC: Proximity", all: "NPC: All", off: "NPC: Off" };
  btnLabelMode.textContent = labels[state.labelMode];
});

btnWholeCell.addEventListener("click", () => {
  state.wholeCell = !state.wholeCell;
  btnWholeCell.setAttribute("aria-pressed", state.wholeCell ? "true" : "false");
  btnWholeCell.textContent = state.wholeCell ? "Whole Cell" : "Cutaway";
  if (plasmaShell) plasmaShell.visible = state.wholeCell;
});

btnDrawerToggle.addEventListener("click", () => (state.drawerOpen ? closeDrawer() : openDrawer("organelles")));
btnDrawerClose.addEventListener("click", closeDrawer);
drawerTabs.forEach((t) => t.addEventListener("click", () => { state.drawerTab = t.dataset.dtab; renderDrawer(); }));

btnPlay.addEventListener("click", () => {
  if (state.attackType) {
    state.attackPlaying = !state.attackPlaying;
    const dur = VIRUS_ATTACK_TIMELINES[state.attackType].duration;
    if (state.attackPlaying && state.attackTime >= dur - 0.1) state.attackTime = 0;
  } else {
    state.dnaPlaying = !state.dnaPlaying;
    if (state.dnaPlaying && state.dnaTime >= DNA_DURATION - 0.1) state.dnaTime = 0;
  }
  syncTimelineUI();
});
btnRestart.addEventListener("click", () => {
  if (state.attackType) { state.attackTime = 0; state.attackPlaying = true; }
  else { state.dnaTime = 0; state.dnaPlaying = true; }
  syncTimelineUI();
});
btnFollow.addEventListener("click", () => {
  state.followVirus = !state.followVirus;
  updateFollowBtn();
});
btnStopAttack.addEventListener("click", () => {
  stopVirusAttack();
  goToZone("viruses");
});
scrubber.addEventListener("input", () => {
  const v = parseFloat(scrubber.value) || 0;
  if (state.attackType) state.attackTime = v;
  else state.dnaTime = v;
  syncTimelineUI();
});

function handleResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight, false);
}
window.addEventListener("resize", handleResize);

// ---------------------------------------------------------------------------
// Main Animation Loop (Free-Fly + Follow-Cam + Distance Transparency + Machinery)
// ---------------------------------------------------------------------------
const clock = new THREE.Clock();
let elapsed = 0;
const flyForward = new THREE.Vector3();
const flyRight = new THREE.Vector3();
const flyMove = new THREE.Vector3();
const upVec = new THREE.Vector3(0, 1, 0);
const followDesiredCam = new THREE.Vector3();
const followOffset = new THREE.Vector3(2.8, 1.55, 3.2);

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  elapsed += dt;

  // 1. Free-Fly WASD / Arrows / Q / E movement
  if (keys.size > 0) {
    camera.getWorldDirection(flyForward);
    flyRight.crossVectors(flyForward, upVec).normalize();
    flyMove.set(0, 0, 0);
    if (keys.has("w") || keys.has("arrowup")) flyMove.add(flyForward);
    if (keys.has("s") || keys.has("arrowdown")) flyMove.sub(flyForward);
    if (keys.has("d") || keys.has("arrowright")) flyMove.add(flyRight);
    if (keys.has("a") || keys.has("arrowleft")) flyMove.sub(flyRight);
    if (keys.has("e")) flyMove.y += 1;
    if (keys.has("q")) flyMove.y -= 1;
    if (flyMove.lengthSq() > 0) {
      const speed = (keys.has("shift") ? 11.5 : 5.2) * dt;
      flyMove.normalize().multiplyScalar(speed);
      camera.position.add(flyMove);
      controls.target.add(flyMove);
    }
  }

  // 2. Smooth autopilot flyTo
  if (state.flyActive) {
    const k = 1 - Math.exp(-5.0 * dt);
    camera.position.lerp(state.flyCamPos, k);
    controls.target.lerp(state.flyTarget, k);
    if (camera.position.distanceTo(state.flyCamPos) < 0.04 && controls.target.distanceTo(state.flyTarget) < 0.04) {
      state.flyActive = false;
    }
  }

  // 3. Virus Attack Engine & Follow-Cam
  let forceNucleusTransparent = false;
  if (virusSystem) {
    let attackState = null;
    if (state.attackType) {
      const dur = VIRUS_ATTACK_TIMELINES[state.attackType].duration;
      if (state.attackPlaying) {
        state.attackTime = Math.min(dur, state.attackTime + dt);
        if (state.attackTime >= dur) state.attackPlaying = false;
        syncTimelineUI();
      }
      attackState = evaluateVirusAttack(state.attackType, state.attackTime);
    }
    const res = virusSystem.update(attackState, elapsed);
    if (res) {
      forceNucleusTransparent = res.forceNucleusTransparent;
      if (state.followVirus) {
        const k = 1 - Math.exp(-4.8 * dt);
        controls.target.lerp(res.focusPos, k);
        followDesiredCam.copy(res.focusPos).add(followOffset);
        camera.position.lerp(followDesiredCam, k * 0.85);
      }
    }
  }

  // 4. Distance-Driven Nuclear Envelope Transparency & Living Nuclear Machinery
  const distToNucleus = camera.position.distanceTo(nucleusCenter);
  const targetOpacity = forceNucleusTransparent ? 0.12 : evaluateNucleusOpacity(distToNucleus);
  const nuclearActivity = forceNucleusTransparent ? 0.95 : evaluateNuclearActivity(distToNucleus);

  if (nucleusEnvelopeMesh) {
    nucleusEnvelopeMesh.traverse((c) => {
      if (c.isMesh && c.material) {
        c.material.opacity += (targetOpacity - c.material.opacity) * (1 - Math.exp(-7.0 * dt));
      }
    });
  }

  // Auto-show compact DNA Replication timeline bar when user enters the nucleus!
  const nowInside = distToNucleus < 3.45 && !state.attackType;
  if (nowInside !== state.insideNucleusUI) {
    state.insideNucleusUI = nowInside;
    if (nowInside) buildTimelinePills();
    syncTimelineUI();
  }

  if (state.dnaPlaying) {
    state.dnaTime = (state.dnaTime + dt * nuclearActivity) % DNA_DURATION;
    if (state.insideNucleusUI) syncTimelineUI();
  }
  const dnaState = evaluateDnaTimeline(state.dnaTime);
  nuclearMachinery.update(dnaState, elapsed, nuclearActivity, state.labelMode !== "off" && !state.attackType);

  // 5. Bilayer Selective Permeability Demo & Living Mitochondria Machinery
  const distToBilayer = camera.position.distanceTo(bilayerDemo.anchor);
  bilayerDemo.update(elapsed, distToBilayer, state.labelMode !== "off");

  const distToMito = camera.position.distanceTo(heroMitoPos);
  mitoMachinery.update(dt, elapsed, distToMito, state.labelMode !== "off");

  controls.update();
  updateNpcCallouts();
  renderer.render(scene, camera);
}

// Deterministic inspection hook for verification captures
window.__CELL_APP__ = {
  goToZone(z) {
    goToZone(z);
    camera.position.copy(state.flyCamPos);
    controls.target.copy(state.flyTarget);
    state.flyActive = false;
    controls.update();
  },
  setDnaTime(sec) {
    state.dnaTime = sec;
    state.dnaPlaying = false;
    syncTimelineUI();
  },
  startVirusAttack(type, sec = 0) {
    startVirusAttack(type);
    state.attackTime = sec;
    state.attackPlaying = false;
    const ev = evaluateVirusAttack(type, sec);
    const res = virusSystem.update(ev, 2.0);
    if (res) {
      controls.target.copy(res.focusPos);
      camera.position.copy(res.focusPos).add(followOffset);
      controls.update();
    }
    syncTimelineUI();
  },
  openDrawer,
  closeDrawer,
  selectVirus
};

// Boot
buildNpcNodes();
handleResize();
loadAllModels().catch((err) => {
  if (loadingEl) loadingEl.textContent = "Could not load 3D cell assets.";
  console.error(err);
});
animate();
