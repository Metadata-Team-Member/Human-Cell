/**
 * Organelle metadata grounded in Junqueira's Basic Histology: Text and Atlas
 * and standard human cell biology. Plain Australian English, colour-blind
 * accessible via distinct shape symbols and numbered IDs.
 */

export const ORGANELLES = [
  {
    id: "membrane",
    num: "01",
    symbol: "◎",
    name: "Plasma Membrane",
    category: "Cell Boundary",
    scale: "7.5–10 nm thick · Cell Ø ~10–30 µm",
    accent: "#63d2c6",
    summary: "A flexible phospholipid bilayer that encloses the cell and controls what enters and leaves.",
    structure:
      "Two layers of phospholipid molecules arranged tail-to-tail, stabilised by cholesterol and studded with transmembrane protein channels, pumps, and surface glycoprotein receptors (the glycocalyx).",
    functions: [
      "Forms a selective physical barrier separating the cell's interior from extracellular fluid.",
      "Transports ions and nutrients through specialised protein channels and active pumps.",
      "Receives chemical signals via surface receptors — the same receptors viruses can exploit to dock.",
      "Allows endocytosis (engulfing particles) and exocytosis (releasing packaged molecules)."
    ],
    focus: { pos: [8.8, 5.2, 8.8], target: [0.0, -0.4, 0.0] },
    labelPos: [4.85, 0.35, 1.35]
  },
  {
    id: "nucleus",
    num: "02",
    symbol: "◉",
    name: "Nucleus & Nucleolus",
    category: "Genetic Command",
    scale: "5–10 µm diameter",
    accent: "#a78bfa",
    summary: "The cell's genetic vault, housing nearly all human DNA and coordinating gene expression.",
    structure:
      "Enclosed by a double-layered nuclear envelope perforated by octagonal Nuclear Pore Complexes (NPCs) and reinforced by the nuclear lamina. Inside sit euchromatin (active DNA), heterochromatin (condensed DNA), and the dense nucleolus.",
    functions: [
      "Protects 46 chromosomes (~2 metres of DNA packed into a microscopic sphere) from cytoplasmic damage.",
      "Copies the entire genome accurately during S-phase via semi-conservative DNA replication.",
      "Transcribes DNA into messenger RNA (mRNA) to instruct protein synthesis.",
      "Assembles ribosomal subunits inside the nucleolus and exports them through nuclear pores."
    ],
    focus: { pos: [3.2, 2.35, 3.6], target: [0.0, -0.25, 0.0] },
    labelPos: [0.0, 1.65, 0.0],
    hasNucleusAction: true
  },
  {
    id: "mitochondria",
    num: "03",
    symbol: "⬢",
    name: "Mitochondria",
    category: "Energy Production",
    scale: "0.5–1 µm wide · 1–4 µm long",
    accent: "#f59e0b",
    summary: "Double-membraned powerhouses that convert nutrients into ATP, the cell's energy currency.",
    structure:
      "A smooth outer membrane surrounds a deeply folded inner membrane whose shelf-like infoldings (cristae) vastly increase surface area around a central enzyme-rich matrix containing its own circular mitochondrial DNA.",
    functions: [
      "Generates most of the cell's adenosine triphosphate (ATP) via oxidative phosphorylation.",
      "Runs the citric acid (Krebs) cycle and fatty acid breakdown inside the inner matrix.",
      "Helps regulate intracellular calcium levels and cellular heat production.",
      "Triggers programmed cell death (apoptosis) when a cell is severely damaged."
    ],
    focus: { pos: [4.6, 2.1, -3.5], target: [2.55, -0.55, -1.85] },
    labelPos: [2.85, 0.35, -2.05]
  },
  {
    id: "rough_er",
    num: "04",
    symbol: "▤",
    name: "Rough Endoplasmic Reticulum",
    category: "Protein Synthesis",
    scale: "Cisternae ~20–50 nm lumen",
    accent: "#38bdf8",
    summary: "Ribosome-studded membrane sheets wrapped around the nucleus that build and fold proteins.",
    structure:
      "Interconnected flattened sacs (cisternae) continuous with the outer nuclear envelope, covered on their outer surface with bound polyribosomes that give the organelle its granular appearance under an electron microscope.",
    functions: [
      "Synthesises proteins destined for secretion, the plasma membrane, or lysosomes.",
      "Folds nascent polypeptide chains into accurate 3D shapes with chaperone proteins.",
      "Adds initial sugar chains (glycosylation) and checks quality before export.",
      "Packages finished proteins into transport vesicles bound for the Golgi apparatus."
    ],
    focus: { pos: [-4.2, 2.6, -3.4], target: [-1.85, -0.40, -1.35] },
    labelPos: [-2.45, 0.65, -0.55]
  },
  {
    id: "smooth_er",
    num: "05",
    symbol: "⑂",
    name: "Smooth Endoplasmic Reticulum",
    category: "Lipids & Detoxification",
    scale: "Tubules ~30–60 nm diameter",
    accent: "#7dd3fc",
    summary: "A branching network of smooth membrane tubules that builds lipids and neutralises toxins.",
    structure:
      "An anastomosing mesh of curved, ribosome-free membrane tubules extending seamlessly from the Rough ER, especially abundant in liver cells, muscle fibres, and steroid-producing glands.",
    functions: [
      "Synthesises phospholipids, cholesterol, and steroid hormones.",
      "Stores and rapidly releases calcium ions (Ca²⁺) to trigger signalling and muscle contraction.",
      "Detoxifies drugs, alcohol, and metabolic by-products using cytochrome P450 enzymes.",
      "Assists in glycogen breakdown in liver cells to help maintain blood glucose."
    ],
    focus: { pos: [-5.1, 2.1, -3.5], target: [-2.95, -0.45, -1.65] },
    labelPos: [-3.15, 0.65, -2.45]
  },
  {
    id: "golgi",
    num: "06",
    symbol: "≡",
    name: "Golgi Apparatus",
    category: "Sorting & Packaging",
    scale: "Stacks ~1–3 µm wide",
    accent: "#f4a261",
    summary: "The cell's postal hub: modifies, sorts, and ships proteins and lipids to their destinations.",
    structure:
      "A curved stack of 4 to 8 flattened, saucer-shaped membrane sacs (cisternae) with a receiving cis face near the ER and a shipping trans face budding off secretory vesicles.",
    functions: [
      "Refines sugar and phosphate tags on proteins arriving from the Rough ER.",
      "Sorts cargo into specific vesicles headed for the plasma membrane, lysosomes, or secretion.",
      "Synthesises complex polysaccharides and membrane glycolipids.",
      "Replenishes and recycles plasma membrane components continuously."
    ],
    focus: { pos: [4.5, 2.15, 4.3], target: [2.25, -0.45, 2.05] },
    labelPos: [2.15, 0.05, 2.55]
  },
  {
    id: "ribosomes",
    num: "07",
    symbol: "●",
    name: "Ribosomes",
    category: "Molecular Builders",
    scale: "~20–30 nm diameter",
    accent: "#facc15",
    summary: "Tiny molecular machines that read mRNA instructions and assemble amino acids into proteins.",
    structure:
      "Non-membranous complexes composed of ribosomal RNA (rRNA) and dozens of proteins, split into a large (60S) and small (40S) subunit. They operate either free in the cytosol or docked onto the Rough ER.",
    functions: [
      "Translates the genetic code carried by messenger RNA (mRNA) codon by codon.",
      "Links amino acids together via peptide bonds into growing polypeptide chains.",
      "Free cytosolic ribosomes build proteins used directly inside the cell.",
      "Can be hijacked by viral mRNA to mass-produce viral proteins during infection."
    ],
    focus: { pos: [1.6, 2.5, 4.4], target: [0.35, -0.55, 2.05] },
    labelPos: [-0.45, 0.25, 2.35]
  },
  {
    id: "lysosomes",
    num: "08",
    symbol: "◆",
    name: "Lysosomes",
    category: "Cellular Recycling",
    scale: "0.2–0.8 µm diameter",
    accent: "#fb7185",
    summary: "Acidic digestive vesicles that break down worn-out organelles, debris, and engulfed microbes.",
    structure:
      "Spherical, single-membrane sacs filled with over 40 hydrolytic enzymes active at acidic pH (~4.8), protected from self-digestion by a heavily glycosylated inner membrane coat.",
    functions: [
      "Digests worn-out cellular components through autophagy so raw materials can be reused.",
      "Destroys engulfed bacteria, cellular debris, and extracellular particles.",
      "Recycles amino acids, sugars, and lipids back into the cytosol.",
      "Protects the rest of the cell by keeping digestive enzymes safely compartmentalised."
    ],
    focus: { pos: [-2.8, 2.0, 5.2], target: [-1.35, -0.60, 3.15] },
    labelPos: [-2.25, 0.20, 3.25]
  },
  {
    id: "peroxisomes",
    num: "09",
    symbol: "⬡",
    name: "Peroxisomes",
    category: "Oxidative Defence",
    scale: "0.2–0.6 µm diameter",
    accent: "#2dd4bf",
    summary: "Specialised oxidative vesicles that break down very-long-chain fatty acids and neutralise peroxide.",
    structure:
      "Small single-membrane organelles containing dense crystalline cores of oxidative enzymes — notably catalase — which give them a distinct faceted interior.",
    functions: [
      "Shortens very-long-chain fatty acids via beta-oxidation so mitochondria can finish burning them.",
      "Uses catalase to rapidly convert toxic hydrogen peroxide (H₂O₂) into harmless water and oxygen.",
      "Synthesises plasmalogens, specialised phospholipids vital for brain and heart tissue.",
      "Helps neutralise reactive oxygen species and alcohol in liver and kidney cells."
    ],
    focus: { pos: [2.8, 2.0, -5.1], target: [1.35, -0.65, -3.15] },
    labelPos: [1.15, 0.55, -3.55]
  },
  {
    id: "centrosome",
    num: "10",
    symbol: "✦",
    name: "Centrosome & Cytoskeleton",
    category: "Structure & Highways",
    scale: "Centrioles ~0.2 × 0.5 µm · Microtubules 25 nm",
    accent: "#4ade80",
    summary: "The cell's structural hub, organising microtubule highways for internal transport and cell division.",
    structure:
      "Two barrel-shaped centrioles arranged at right angles — each built from nine microtubule triplets — embedded in pericentriolar material from which hollow microtubule tracks radiate across the cytoplasm.",
    functions: [
      "Anchors and grows the cell's microtubule network, maintaining cell shape and organelle positions.",
      "Provides directional tracks along which motor proteins (dynein and kinesin) haul vesicles.",
      "Forms the mitotic spindle that pulls duplicated chromosomes apart during cell division.",
      "Inadvertently serves as an express highway that certain viruses ride straight to the nucleus."
    ],
    focus: { pos: [3.8, 2.1, -2.0], target: [1.95, -0.20, -0.55] },
    labelPos: [2.25, 0.85, -0.35]
  }
];

export const DEFAULT_CAMERA = {
  pos: [8.4, 6.2, 8.6],
  target: [0.0, -0.35, 0.0]
};

export function getOrganelleById(id) {
  return ORGANELLES.find((o) => o.id === id) || null;
}
