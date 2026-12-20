/**
 * Organelle, bilayer, virus, and zone metadata for The Human Cell v2.
 * Grounded in Junqueira's Basic Histology: Text and Atlas and modern cell biology.
 * Plain Australian English; colour-blind accessible via unique shape symbols & IDs.
 */

export const ORGANELLES = [
  {
    id: "membrane",
    num: "01",
    symbol: "◎",
    name: "Plasma Membrane & Bilayer",
    category: "Selective Boundary",
    scale: "7.5–10 nm thick · Cell Ø ~10–30 µm",
    accent: "#5eead4",
    summary: "A double layer of phospholipids whose hydrophilic heads and hydrophobic tails decide what can enter or leave the cell.",
    structure:
      "Two sheets of phospholipids arranged tail-to-tail: water-loving (hydrophilic) phosphate heads face the watery outside and inside, while water-fearing (hydrophobic) fatty-acid tails form an oily core stabilised by cholesterol and pierced by transmembrane channel proteins and surface receptors.",
    functions: [
      "Hydrophobic core blocks large or charged polar molecules (like ions and glucose) from slipping straight through.",
      "Tiny uncharged gases (O₂, CO₂) diffuse freely across the phospholipid bilayer.",
      "Transmembrane channel & carrier proteins act as selective gates for ions and water-soluble nutrients.",
      "Surface glycoprotein receptors sense chemical signals — and can be exploited by viruses to dock."
    ],
    focus: { pos: [2.75, 1.55, 7.65], target: [1.53, 0.22, 4.60] },
    npcPos: [1.53, 0.92, 4.60],
    npcRadius: 4.5,
    npcStatus: "Hydrophobic tails blocking polar ions — only channel proteins let them pass",
    npcActionLabel: "Inspect Bilayer"
  },
  {
    id: "nucleus",
    num: "02",
    symbol: "◉",
    name: "Nucleus & Nuclear Machinery",
    category: "Genetic Command",
    scale: "5–10 µm diameter",
    accent: "#a78bfa",
    summary: "The cell's genetic vault. Fly closer and its double-layered walls turn transparent to reveal live DNA replication and transcription.",
    structure:
      "Enclosed by a continuous double-layered nuclear envelope studded with octagonal Nuclear Pore Complexes (NPCs) and reinforced inside by the nuclear lamina. Inside sit loose active euchromatin, condensed peripheral heterochromatin, and the dense nucleolus.",
    functions: [
      "Protects 46 chromosomes (~2 metres of DNA) while exchanging RNA and proteins selectively through Nuclear Pore Complexes.",
      "Copies the entire genome accurately during S-phase via Helicase, Primase, DNA Polymerases (leading & lagging Okazaki strands), and Ligase.",
      "Transcribes active genes into messenger RNA (mRNA) via RNA Polymerase II, exporting transcripts out through nuclear pores.",
      "Assembles ribosomal subunits inside the nucleolus for export to the cytoplasm."
    ],
    focus: { pos: [0.25, 0.65, 2.55], target: [0.0, -0.25, 0.0] },
    npcPos: [0.0, 1.45, 0.0],
    npcRadius: 4.4,
    npcStatus: "Fly closer to phase through the nuclear envelope & activate DNA machinery",
    npcActionLabel: "Watch DNA Steps →",
    hasNucleusAction: true
  },
  {
    id: "mitochondria",
    num: "03",
    symbol: "⬢",
    name: "Mitochondria",
    category: "ATP Powerhouse",
    scale: "0.5–1 µm wide · 1–4 µm long",
    accent: "#f59e0b",
    summary: "Living power plants whose folded inner cristae house spinning ATP Synthase turbines fuelled by a proton (H⁺) gradient.",
    structure:
      "A smooth outer membrane encloses an intermembrane space and a deeply folded inner membrane (cristae) packed with electron-transport complexes and ATP Synthase turbines, surrounding an enzyme-rich matrix with its own circular mitochondrial DNA (mtDNA) and mitoribosomes.",
    functions: [
      "Pumps H⁺ protons across the inner cristae membrane to build an electrochemical gradient.",
      "Spins ATP Synthase molecular turbines to forge ATP — the cell's rechargeable energy currency.",
      "Runs the citric acid (Krebs) cycle and fatty-acid oxidation inside the matrix.",
      "Replicates its own circular mtDNA and helps regulate calcium signalling and apoptosis."
    ],
    focus: { pos: [4.25, 1.05, -3.15], target: [2.65, -0.45, -1.85] },
    npcPos: [2.65, 0.35, -1.85],
    npcRadius: 3.8,
    npcStatus: "ATP Synthase spinning on cristae — forging ATP from the H⁺ gradient",
    npcActionLabel: "Inspect Mitochondrion"
  },
  {
    id: "rough_er",
    num: "04",
    symbol: "▤",
    name: "Rough Endoplasmic Reticulum",
    category: "Protein Synthesis",
    scale: "Cisternae ~20–50 nm lumen",
    accent: "#38bdf8",
    summary: "Ribosome-studded membrane sheets continuous with the outer nuclear envelope that build and fold proteins.",
    structure:
      "Interconnected flattened sacs (cisternae) wrapping around the nucleus, studded on their cytosolic surface with bound polyribosomes that thread newly made polypeptide chains into the lumen.",
    functions: [
      "Synthesises proteins destined for secretion, the plasma membrane, or lysosomes.",
      "Folds polypeptide chains into exact 3D shapes with molecular chaperones.",
      "Adds initial sugar tags (glycosylation) and checks quality before export.",
      "Packages finished proteins into transport vesicles bound for the Golgi apparatus."
    ],
    focus: { pos: [-4.2, 1.9, -3.1], target: [-1.95, -0.35, -1.25] },
    npcPos: [-2.25, 0.45, -1.15],
    npcRadius: 3.6,
    npcStatus: "Bound ribosomes threading new proteins into ER cisternae",
    npcActionLabel: "Inspect Rough ER"
  },
  {
    id: "smooth_er",
    num: "05",
    symbol: "⑂",
    name: "Smooth Endoplasmic Reticulum",
    category: "Lipids & Detoxification",
    scale: "Tubules ~30–60 nm diameter",
    accent: "#7dd3fc",
    summary: "A branching network of ribosome-free tubules that builds membrane lipids, stores calcium, and neutralises toxins.",
    structure:
      "An anastomosing mesh of smooth cylindrical membrane tubules extending seamlessly from the Rough ER, especially rich in liver cells and steroid-producing glands.",
    functions: [
      "Synthesises phospholipids, cholesterol, and steroid hormones for new membranes.",
      "Stores and rapidly releases calcium ions (Ca²⁺) to trigger cellular signalling.",
      "Detoxifies drugs, alcohol, and metabolic by-products via cytochrome P450 enzymes.",
      "Assists liver cells in breaking down glycogen to maintain blood glucose."
    ],
    focus: { pos: [-5.0, 1.7, -3.4], target: [-2.95, -0.45, -1.75] },
    npcPos: [-3.10, 0.35, -2.05],
    npcRadius: 3.5,
    npcStatus: "Synthesising fresh membrane phospholipids & buffering Ca²⁺ ions",
    npcActionLabel: "Inspect Smooth ER"
  },
  {
    id: "golgi",
    num: "06",
    symbol: "≡",
    name: "Golgi Apparatus",
    category: "Sorting & Packaging",
    scale: "Stacks ~1–3 µm wide",
    accent: "#f4a261",
    summary: "The cell's postal hub: modifies, addresses, and ships proteins and lipids inside secretory vesicles.",
    structure:
      "A curved stack of 4 to 8 flattened saucer-shaped cisternae with a receiving cis face near the ER and a shipping trans face budding off secretory vesicles.",
    functions: [
      "Refines sugar and phosphate address tags on proteins arriving from the Rough ER.",
      "Sorts cargo into vesicles headed for the plasma membrane, lysosomes, or secretion.",
      "Loads those vesicles onto Kinesin-1, which walks them outward to the microtubule plus end and the cell surface.",
      "Synthesises complex glycolipids and extracellular polysaccharides.",
      "Continuously replenishes plasma membrane lipids and surface receptors."
    ],
    focus: { pos: [4.2, 1.65, 4.1], target: [2.25, -0.45, 2.05] },
    npcPos: [2.25, 0.40, 2.05],
    npcRadius: 3.6,
    npcStatus: "Trans face budding vesicles — Kinesin-1 carries them outward (+ end)",
    npcActionLabel: "Inspect Golgi"
  },
  {
    id: "ribosomes",
    num: "07",
    symbol: "●",
    name: "Free Ribosomes",
    category: "Molecular Builders",
    scale: "~20–30 nm diameter",
    accent: "#facc15",
    summary: "80S protein factories. mRNA runs through the cleft while tRNA visits the A, P and E sites and a polypeptide chain grows from the large subunit.",
    structure:
      "Non-membranous ribonucleoprotein complexes, assembled in the nucleolus, split into a large 60S subunit and a small 40S subunit. Messenger RNA threads along the cleft. Aminoacyl-tRNA enters the A (aminoacyl) site, the growing chain is held at the P (peptidyl) site, and spent tRNA leaves at the E (exit) site. The nascent polypeptide emerges from the 60S subunit. Junqueira's Basic Histology describes these as the cell's protein-building machines, free in the cytosol or bound to rough endoplasmic reticulum.",
    functions: [
      "Completes the central dogma: DNA is transcribed to mRNA, mRNA leaves a nuclear pore, and the ribosome translates codons into protein.",
      "Free cytosolic ribosomes build enzymes and structural proteins used inside the cell.",
      "Rough-ER ribosomes thread new polypeptides into the ER lumen for secretion or membranes.",
      "Hijacked by invading viral mRNA to mass-produce viral capsids and spikes."
    ],
    focus: { pos: [0.95, 0.55, 3.35], target: [0.25, -0.42, 2.05] },
    npcPos: [0.25, 0.22, 2.05],
    npcRadius: 2.6,
    npcStatus: "80S ribosome · A, P and E sites translating mRNA into protein",
    npcActionLabel: "Inspect Protein Synthesis"
  },
  {
    id: "lysosomes",
    num: "08",
    symbol: "◆",
    name: "Lysosomes",
    category: "Cellular Recycling",
    scale: "0.2–0.8 µm diameter",
    accent: "#fb7185",
    summary: "Acidic digestive vesicles that break down worn-out organelles, debris, and engulfed pathogens.",
    structure:
      "Single-membrane spherical sacs containing over 40 hydrolytic enzymes active at acidic pH (~4.8), shielded internally by a heavily glycosylated membrane lining.",
    functions: [
      "Recycles damaged organelles through autophagy into reusable amino acids and lipids.",
      "Destroys engulfed microbes and fuses with endosomes to digest cargo.",
      "Maintains an acidic interior via membrane proton pumps.",
      "Protects the rest of the cell by keeping digestive enzymes sealed inside."
    ],
    focus: { pos: [-2.8, 1.6, 5.0], target: [-1.35, -0.55, 3.15] },
    npcPos: [-1.45, 0.18, 3.15],
    npcRadius: 3.2,
    npcStatus: "Acidic hydrolytic enzymes (pH 4.8) recycling cellular debris",
    npcActionLabel: "Inspect Lysosome"
  },
  {
    id: "peroxisomes",
    num: "09",
    symbol: "⬡",
    name: "Peroxisomes",
    category: "Oxidative Defence",
    scale: "0.2–0.6 µm diameter",
    accent: "#2dd4bf",
    summary: "Faceted crystalline-core vesicles that break down long-chain fatty acids and neutralise hydrogen peroxide.",
    structure:
      "Small single-membrane organelles housing dense crystalline cores of oxidative enzymes — especially catalase — giving them a characteristic faceted core.",
    functions: [
      "Shortens very-long-chain fatty acids so mitochondria can finish burning them for energy.",
      "Uses catalase to convert toxic hydrogen peroxide (H₂O₂) into harmless water and oxygen.",
      "Synthesises plasmalogens essential for myelin sheaths in the brain.",
      "Helps neutralise reactive oxygen species and alcohol in liver and kidney cells."
    ],
    focus: { pos: [2.6, 1.6, -4.9], target: [1.35, -0.60, -3.15] },
    npcPos: [1.35, 0.18, -3.15],
    npcRadius: 3.2,
    npcStatus: "Catalase crystal core converting toxic H₂O₂ into water & oxygen",
    npcActionLabel: "Inspect Peroxisome"
  },
  {
    id: "centrosome",
    num: "10",
    symbol: "✦",
    name: "Centrosome & Microtubules",
    category: "Cytoskeleton Hub",
    scale: "Centrioles ~0.2 × 0.5 µm · Microtubules 25 nm",
    accent: "#4ade80",
    summary: "The cell's structural hub: orthogonal centrioles organising microtubule highways across the cytoplasm.",
    structure:
      "Two barrel-shaped centrioles at right angles — each built from nine microtubule triplets — embedded in pericentriolar material anchoring hollow 25 nm microtubule tracks.",
    functions: [
      "Grows and anchors the microtubule network that gives the cell shape and internal polarity.",
      "Provides directional highways for motor proteins (dynein walks inward to the minus end, Kinesin-1 walks outward to the plus end).",
      "Forms the mitotic spindle that pulls duplicated chromosomes apart during cell division.",
      "Inadvertently serves as an express track that viruses like Adenovirus ride to the nucleus."
    ],
    focus: { pos: [3.6, 1.7, -1.8], target: [1.95, -0.20, -0.55] },
    npcPos: [1.95, 0.58, -0.55],
    npcRadius: 3.4,
    npcStatus: "Microtubule highways — dynein inward (− end), Kinesin-1 outward (+ end)",
    npcActionLabel: "Inspect Centrosome"
  }
];

export const VIRUSES = [
  {
    id: "helical",
    num: "V1",
    symbol: "〰",
    name: "Helical Virus",
    example: "Tobacco Mosaic Virus (TMV)",
    host: "Plant cells (not human cells)",
    genome: "Single-stranded RNA",
    canInfectHuman: false,
    accent: "#f59e0b",
    stagePos: [9.2, 0.55, -2.55],
    summary: "A slinky-shaped helical protein capsid coiling tightly around an internal spiral of RNA.",
    structure:
      "Hundreds of identical protein subunits wind in a tight helix around a central single-stranded RNA genome, forming a rigid rod-shaped capsid without a lipid envelope.",
    mechanism:
      "Infects plant leaves through microscopic wounds and spreads cell-to-cell via plant plasmodesmata. Its proteins do not match human plasma membrane receptors, so it bounces harmlessly off human cells.",
    attackLabel: "Test on Human Cell →",
    npcStatus: "Helical capsid + spiral RNA · Plant virus (incompatible with human receptors)"
  },
  {
    id: "polyhedral",
    num: "V2",
    symbol: "⬟",
    name: "Polyhedral Virus",
    example: "Adenovirus",
    host: "Human cells (targets the Nucleus!)",
    genome: "Double-stranded DNA",
    canInfectHuman: true,
    accent: "#4ade80",
    stagePos: [9.2, 0.55, -0.85],
    summary: "A geometric 20-faced icosahedral capsid tipped with glycoprotein fibre spikes, housing double-stranded DNA.",
    structure:
      "Built from 20 triangular protein faces (icosahedron) with 12 vertex glycoprotein fibres that lock onto host cell receptors, protecting an internal double-stranded DNA genome and core proteins.",
    mechanism:
      "Docks via fibre spikes → enters inside a clathrin-coated Endosome → escapes into the cytosol → hitches a ride on a Dynein motor protein along a Microtubule highway → docks at a Nuclear Pore Complex and injects its viral DNA + core proteins straight into the nucleus to hijack host RNA Polymerase and ribosomes!",
    attackLabel: "Launch Nuclear Attack & Follow →",
    npcStatus: "20-faced DNA capsid · Docks at Nuclear Pore & hijacks host nucleus"
  },
  {
    id: "spherical",
    num: "V3",
    symbol: "✹",
    name: "Spherical Enveloped Virus",
    example: "Coronavirus-style",
    host: "Human cells (Cytoplasm & Golgi)",
    genome: "Single-stranded RNA (helical core)",
    canInfectHuman: true,
    accent: "#38bdf8",
    stagePos: [9.2, 0.55, 0.85],
    summary: "A helical RNA nucleocapsid wrapped inside a lipid envelope studded with club-shaped glycoprotein spikes.",
    structure:
      "A host-derived phospholipid envelope studded with trimeric surface glycoprotein spikes encloses an internal coiled helical capsid protecting its RNA genome.",
    mechanism:
      "Spikes lock onto a human receptor → viral lipid envelope fuses directly with the cell's phospholipid bilayer → releases helical RNA straight into the cytoplasm → hijacks host ribosomes & Rough ER immediately (no nucleus needed!) → assembles and buds through the Golgi out of the cell.",
    attackLabel: "Launch Fusion Attack & Follow →",
    npcStatus: "Spiked lipid envelope + helical RNA · Fuses with bilayer & hijacks ribosomes"
  },
  {
    id: "complex",
    num: "V4",
    symbol: "❖",
    name: "Complex Virus",
    example: "Bacteriophage (T4-style)",
    host: "Bacteria (not human cells)",
    genome: "Double-stranded DNA",
    canInfectHuman: false,
    accent: "#fb7185",
    stagePos: [9.2, 0.55, 2.55],
    summary: "Resembles a lunar lander: a polyhedral DNA head, spring-loaded helical tail sheath, and jointed tail fibres.",
    structure:
      "Combines a faceted icosahedral DNA head with a contractile helical tail sheath, hexagonal baseplate, and six spider-like tail fibres that recognise bacterial cell walls.",
    mechanism:
      "Cannot infect human cells (receptor mismatch), making phages harmless to us and even useful in phage therapy. On a bacterium, its tail fibres anchor, the helical sheath contracts like a spring, and it syringes DNA straight through the bacterial wall!",
    attackLabel: "Test on Human Cell →",
    secondaryLabel: "Watch Phage Syringe (Bacterial Wall) →",
    npcStatus: "Lunar-lander phage · Anchors on bacteria & contracts tail sheath like a syringe"
  }
];

export const ZONES = {
  overview: { label: "Cell Overview", pos: [8.4, 6.0, 9.2], target: [0.6, -0.35, 0.0] },
  bilayer: { label: "Membrane Wall", pos: [2.55, 1.35, 7.35], target: [1.53, 0.22, 4.60] },
  mitochondrion: { label: "Mitochondrion", pos: [4.15, 0.95, -3.05], target: [2.65, -0.45, -1.85] },
  nucleus: { label: "Inside Nucleus", pos: [0.30, 0.42, 2.35], target: [0.0, -0.18, 0.0] },
  ribosomes: { label: "Protein Synthesis", pos: [0.95, 0.55, 3.35], target: [0.25, -0.42, 2.05] },
  viruses: { label: "Virus Zone", pos: [14.4, 3.2, 5.2], target: [9.0, 0.45, 0.0] }
};

export function getOrganelleById(id) {
  return ORGANELLES.find((o) => o.id === id) || null;
}

export function getVirusById(id) {
  return VIRUSES.find((v) => v.id === id) || null;
}
