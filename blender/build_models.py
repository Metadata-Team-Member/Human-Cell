"""Build game-level sculptural 3D models for The Human Cell v2 (cell.proteastar.com).

Run headless:
    blender -b --factory-startup --python blender/build_models.py

Exports 16 clean, metadata-stripped .glb files to assets/models/.
Blender (+Z up) -> glTF (+Y up) automatic axis conversion on export.
"""
import json
import math
import struct
from pathlib import Path

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "assets" / "models"
OUT.mkdir(parents=True, exist_ok=True)


def srgb_to_linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hex_rgba(hexstr, alpha=1.0):
    h = hexstr.lstrip("#")
    r, g, b = (int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4))
    return (srgb_to_linear(r), srgb_to_linear(g), srgb_to_linear(b), alpha)


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, hexstr, roughness=0.40, metallic=0.06, emission=None, emission_strength=0.0, alpha=1.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = hex_rgba(hexstr)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if alpha < 0.999:
        bsdf.inputs["Alpha"].default_value = alpha
        mat.blend_method = "BLEND"
    if emission is not None and emission_strength > 0:
        bsdf.inputs["Emission Color"].default_value = hex_rgba(emission)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def add_mesh_obj(name, bm, mat, smooth=True):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    if smooth:
        for p in mesh.polygons:
            p.use_smooth = True
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(mat)
    return obj


def add_icosphere(bm, radius, center=(0, 0, 0), subdivisions=2, scale=(1, 1, 1)):
    mat = Matrix.Translation(center) @ Matrix.Diagonal((scale[0], scale[1], scale[2], 1.0))
    bmesh.ops.create_icosphere(bm, subdivisions=subdivisions, radius=radius, matrix=mat)


def add_uv_sphere(bm, radius, center=(0, 0, 0), segs=16, rings=10, scale=(1, 1, 1), rot=(0, 0, 0)):
    mat = Matrix.Translation(center) @ Euler(rot, "XYZ").to_matrix().to_4x4() @ Matrix.Diagonal((scale[0], scale[1], scale[2], 1.0))
    bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=rings, radius=radius, matrix=mat)


def add_tube(bm, points, radius, segs=10, cap=True, radius_fn=None):
    n = len(points)
    if n < 2:
        return
    rings = []
    prev_up = Vector((0, 0, 1))
    for i, p in enumerate(points):
        p = Vector(p)
        if i == 0:
            tangent = (Vector(points[1]) - p).normalized()
        elif i == n - 1:
            tangent = (p - Vector(points[i - 1])).normalized()
        else:
            tangent = (Vector(points[i + 1]) - Vector(points[i - 1])).normalized()
        if tangent.length < 1e-6:
            tangent = Vector((0, 0, 1))
        if abs(tangent.dot(prev_up)) > 0.96:
            prev_up = Vector((1, 0, 0)) if abs(tangent.x) < 0.8 else Vector((0, 1, 0))
        normal = tangent.cross(prev_up).normalized()
        binormal = tangent.cross(normal).normalized()
        prev_up = binormal
        t = i / max(1, n - 1)
        r = radius_fn(t) if radius_fn else radius
        ring = []
        for j in range(segs):
            a = 2.0 * math.pi * j / segs
            offset = (normal * math.cos(a) + binormal * math.sin(a)) * r
            ring.append(bm.verts.new(p + offset))
        rings.append(ring)

    for i in range(n - 1):
        r0, r1 = rings[i], rings[i + 1]
        for j in range(segs):
            jn = (j + 1) % segs
            bm.faces.new((r0[j], r0[jn], r1[jn], r1[j]))
    if cap:
        bm.faces.new(list(reversed(rings[0])))
        bm.faces.new(rings[-1])


def add_torus(bm, major_r, minor_r, major_segs=18, minor_segs=10, matrix=None):
    if matrix is None:
        matrix = Matrix.Identity(4)
    rings = []
    for i in range(major_segs):
        theta = 2.0 * math.pi * i / major_segs
        ct, st = math.cos(theta), math.sin(theta)
        ring = []
        for j in range(minor_segs):
            phi = 2.0 * math.pi * j / minor_segs
            cp, sp = math.cos(phi), math.sin(phi)
            x = (major_r + minor_r * cp) * ct
            y = (major_r + minor_r * cp) * st
            z = minor_r * sp
            ring.append(bm.verts.new(matrix @ Vector((x, y, z))))
        rings.append(ring)
    for i in range(major_segs):
        r0 = rings[i]
        r1 = rings[(i + 1) % major_segs]
        for j in range(minor_segs):
            jn = (j + 1) % minor_segs
            bm.faces.new((r0[j], r1[j], r1[jn], r0[jn]))


def make_shell_bowl(radius_out, radius_in, z_cut=0.14, segs=56, rings=22, invert=False):
    bm = bmesh.new()
    phi_cut = math.asin(max(-0.98, min(0.98, z_cut / radius_out)))
    if not invert:
        phis = [(-math.pi / 2.0) + (phi_cut + math.pi / 2.0) * (i / rings) for i in range(rings + 1)]
    else:
        phis = [phi_cut + (math.pi / 2.0 - phi_cut) * (i / rings) for i in range(rings + 1)]

    def build_surface(r, flip=False):
        surf_rings = []
        for phi in phis:
            cp, sp = math.cos(phi), math.sin(phi)
            if cp < 1e-4:
                surf_rings.append([bm.verts.new((0.0, 0.0, r * sp))])
            else:
                ring = [bm.verts.new((r * cp * math.cos(2.0 * math.pi * j / segs),
                                      r * cp * math.sin(2.0 * math.pi * j / segs),
                                      r * sp)) for j in range(segs)]
                surf_rings.append(ring)
        for i in range(len(surf_rings) - 1):
            r0, r1 = surf_rings[i], surf_rings[i + 1]
            if len(r0) == 1:
                v = r0[0]
                for j in range(segs):
                    jn = (j + 1) % segs
                    bm.faces.new((v, r1[jn], r1[j]) if not flip else (v, r1[j], r1[jn]))
            elif len(r1) == 1:
                v = r1[0]
                for j in range(segs):
                    jn = (j + 1) % segs
                    bm.faces.new((r0[j], r0[jn], v) if not flip else (r0[jn], r0[j], v))
            else:
                for j in range(segs):
                    jn = (j + 1) % segs
                    bm.faces.new((r0[j], r0[jn], r1[jn], r1[j]) if not flip else (r0[jn], r0[j], r1[j], r1[jn]))
        return surf_rings

    outer_rings = build_surface(radius_out, flip=False)
    inner_rings = build_surface(radius_in, flip=True)
    rim_out = outer_rings[-1] if not invert else outer_rings[0]
    rim_in = inner_rings[-1] if not invert else inner_rings[0]
    for j in range(segs):
        jn = (j + 1) % segs
        if not invert:
            bm.faces.new((rim_out[j], rim_out[jn], rim_in[jn], rim_in[j]))
        else:
            bm.faces.new((rim_in[j], rim_in[jn], rim_out[jn], rim_out[j]))
    return bm


def strip_glb_metadata(path: Path):
    data = path.read_bytes()
    magic, version, total_len = struct.unpack_from("<4sII", data, 0)
    assert magic == b"glTF", f"Not a GLB: {path}"
    json_len, json_type = struct.unpack_from("<I4s", data, 12)
    assert json_type == b"JSON"
    json_start = 20
    json_end = json_start + json_len
    doc = json.loads(data[json_start:json_end].decode("utf-8"))
    doc["asset"] = {"version": doc.get("asset", {}).get("version", "2.0"), "generator": "cell-assets"}
    doc.pop("extras", None)
    new_json = json.dumps(doc, separators=(",", ":")).encode("utf-8")
    pad = (4 - (len(new_json) % 4)) % 4
    new_json += b" " * pad
    rest = data[json_end:]
    new_total = 12 + 8 + len(new_json) + len(rest)
    out = struct.pack("<4sII", magic, version, new_total) + struct.pack("<I4s", len(new_json), b"JSON") + new_json + rest
    path.write_bytes(out)


def export_glb(filename: str):
    out_path = OUT / filename
    bpy.ops.export_scene.gltf(
        filepath=str(out_path),
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_normals=True,
        export_materials="EXPORT",
        export_texcoords=False,
        export_cameras=False,
        export_lights=False,
    )
    strip_glb_metadata(out_path)
    kb = out_path.stat().st_size / 1024.0
    print(f"Exported {filename} ({kb:.1f} KB)")


# ---------------------------------------------------------------------------
# 1. Plasma Membrane with Detailed Hydrophilic / Hydrophobic Phospholipid Bilayer
# ---------------------------------------------------------------------------
def build_plasma_membrane_cutaway():
    reset_scene()
    mat_outer = make_mat("MembraneBody", "#1d5c7a", roughness=0.40, metallic=0.06, emission="#0d3144", emission_strength=0.18)
    mat_heads = make_mat("HydrophilicHeads", "#5eead4", roughness=0.26, metallic=0.10, emission="#14b8a6", emission_strength=0.42)
    mat_tails = make_mat("HydrophobicTails", "#fbbf24", roughness=0.38, metallic=0.04, emission="#b45309", emission_strength=0.30)
    mat_chol = make_mat("CholesterolStruts", "#f472b6", roughness=0.32, metallic=0.08, emission="#be185d", emission_strength=0.28)
    mat_channel = make_mat("TransmembraneChannel", "#818cf8", roughness=0.26, metallic=0.16, emission="#4f46e5", emission_strength=0.36)
    mat_receptor = make_mat("GlycoproteinReceptor", "#38bdf8", roughness=0.24, metallic=0.14, emission="#0284c7", emission_strength=0.48)

    # Thick cutaway bowl (outer radius 5.05, inner 4.65 -> 0.40 bilayer thickness!)
    bm_bowl = make_shell_bowl(radius_out=5.05, radius_in=4.65, z_cut=0.14, segs=64, rings=22, invert=False)
    add_mesh_obj("PlasmaMembraneBowl", bm_bowl, mat_outer)

    # Detailed Phospholipid Bilayer Showcase along the entire cutaway rim!
    # Outer & inner rows of hydrophilic phosphate heads + paired hydrophobic fatty-acid tails
    bm_heads = bmesh.new()
    bm_tails = bmesh.new()
    bm_chol = bmesh.new()

    num_lipids = 88
    z_rim = 0.16
    for i in range(num_lipids):
        a = 2.0 * math.pi * i / num_lipids
        # Leave clean openings for embedded channel proteins at specific angles
        if any(abs((a - ca + math.pi) % (2 * math.pi) - math.pi) < 0.085 for ca in (-1.25, 0.45, 2.35)):
            continue
        ca, sa = math.cos(a), math.sin(a)
        # Outer hydrophilic head (r = 5.04) & inner hydrophilic head (r = 4.66)
        for z_off in (0.0, 0.12):
            add_icosphere(bm_heads, radius=0.068, center=(5.04 * ca, 5.04 * sa, z_rim + z_off), subdivisions=1)
            add_icosphere(bm_heads, radius=0.068, center=(4.66 * ca, 4.66 * sa, z_rim + z_off), subdivisions=1)

        # Two wavy hydrophobic fatty-acid tails per head pointing inward into the core (r = 4.97 -> 4.86 and 4.73 -> 4.84)
        for side_r, dir_r in ((4.97, -1.0), (4.73, 1.0)):
            for t_off in (-0.025, 0.025):
                a_t = a + t_off * 0.28
                ct, st = math.cos(a_t), math.sin(a_t)
                r0 = side_r
                r1 = side_r + dir_r * 0.065
                r2 = side_r + dir_r * 0.115
                pts = [
                    (r0 * ct, r0 * st, z_rim + 0.06),
                    (r1 * ct + (-st) * 0.02, r1 * st + ct * 0.02, z_rim + 0.045),
                    (r2 * ct, r2 * st, z_rim + 0.06),
                ]
                add_tube(bm_tails, pts, radius=0.017, segs=5, cap=False)

        # Cholesterol molecules wedged between hydrophobic tails every 6th lipid
        if i % 6 == 0:
            r_mid = 4.85
            m = Matrix.Translation((r_mid * ca, r_mid * sa, z_rim + 0.06)) @ Euler((0, 0, a), "XYZ").to_matrix().to_4x4()
            bmesh.ops.create_cube(bm_chol, size=0.09, matrix=m @ Matrix.Diagonal((1.4, 0.45, 1.1, 1.0)))

    add_mesh_obj("HydrophilicPhosphateHeads", bm_heads, mat_heads)
    add_mesh_obj("HydrophobicFattyAcidTails", bm_tails, mat_tails)
    add_mesh_obj("CholesterolMolecules", bm_chol, mat_chol)

    # Prominent Transmembrane Protein Channels embedded across the bilayer (especially at front showcase a = -1.25 -> +Z front in glTF!)
    bm_chan = bmesh.new()
    for a in (-1.25, 0.45, 2.35):
        pos = Vector((4.85 * math.cos(a), 4.85 * math.sin(a), z_rim + 0.06))
        normal = Vector((math.cos(a), math.sin(a), 0.0)).normalized()
        rot_q = Vector((0, 0, 1)).rotation_difference(normal)
        m = Matrix.Translation(pos) @ rot_q.to_matrix().to_4x4()
        # Hollow transmembrane pore barrel built from 6 alpha-helix pillars around a central channel!
        for k in range(6):
            ka = 2.0 * math.pi * k / 6.0
            pillar_m = m @ Matrix.Translation((0.16 * math.cos(ka), 0.16 * math.sin(ka), 0.0))
            bmesh.ops.create_cone(bm_chan, cap_ends=True, cap_tris=False, segments=8, radius1=0.065, radius2=0.065, depth=0.64, matrix=pillar_m)
        add_torus(bm_chan, major_r=0.17, minor_r=0.045, major_segs=14, minor_segs=8, matrix=m @ Matrix.Translation((0, 0, 0.28)))
        add_torus(bm_chan, major_r=0.17, minor_r=0.045, major_segs=14, minor_segs=8, matrix=m @ Matrix.Translation((0, 0, -0.28)))
    add_mesh_obj("TransmembraneChannels", bm_chan, mat_channel)

    # Surface Glycoprotein Receptors (including primary viral docking receptor at angle 0 -> +X in glTF!)
    bm_rec = bmesh.new()
    for a, elev, scale_r in ((0.0, 0.02, 1.35), (-0.85, 0.02, 1.0), (1.45, -0.04, 0.95), (3.1, -0.05, 0.95)):
        r = 5.06
        pos = Vector((r * math.cos(elev) * math.cos(a), r * math.cos(elev) * math.sin(a), r * math.sin(elev) + 0.14))
        normal = Vector((math.cos(a), math.sin(a), 0.08)).normalized()
        rot_q = Vector((0, 0, 1)).rotation_difference(normal)
        m = Matrix.Translation(pos) @ rot_q.to_matrix().to_4x4()
        bmesh.ops.create_cone(bm_rec, cap_ends=True, cap_tris=False, segments=10, radius1=0.055 * scale_r, radius2=0.068 * scale_r, depth=0.34 * scale_r, matrix=m @ Matrix.Translation((0, 0, 0.15 * scale_r)))
        for sign in (-1, 1):
            arm_m = m @ Matrix.Translation((0, 0, 0.30 * scale_r)) @ Euler((0, sign * 0.52, 0), "XYZ").to_matrix().to_4x4() @ Matrix.Translation((0, 0, 0.13 * scale_r))
            bmesh.ops.create_cone(bm_rec, cap_ends=True, cap_tris=False, segments=10, radius1=0.046 * scale_r, radius2=0.082 * scale_r, depth=0.26 * scale_r, matrix=arm_m)
    add_mesh_obj("GlycoproteinReceptors", bm_rec, mat_receptor)

    export_glb("plasma_membrane_cutaway.glb")


# ---------------------------------------------------------------------------
# 2. Plasma Membrane Translucent Upper Dome
# ---------------------------------------------------------------------------
def build_plasma_membrane_shell():
    reset_scene()
    mat_dome = make_mat("MembraneDome", "#38bdf8", roughness=0.20, metallic=0.05, emission="#0c4a6e", emission_strength=0.14, alpha=0.22)
    bm = make_shell_bowl(radius_out=5.06, radius_in=4.95, z_cut=0.14, segs=48, rings=16, invert=True)
    add_mesh_obj("PlasmaMembraneDome", bm, mat_dome)
    export_glb("plasma_membrane_shell.glb")


# ---------------------------------------------------------------------------
# 3 & 4. Continuous Transparent-on-Approach Nuclear Envelope + Rich Interior
# ---------------------------------------------------------------------------
def build_nucleus():
    # Continuous double-layered Nuclear Envelope studded with 38 octagonal Nuclear Pore Complexes
    reset_scene()
    mat_env = make_mat("NuclearEnvelope", "#6d5bd0", roughness=0.32, metallic=0.08, emission="#3b2c91", emission_strength=0.32, alpha=0.92)
    mat_pore = make_mat("NuclearPoreComplex", "#ddd6fe", roughness=0.25, metallic=0.14, emission="#a78bfa", emission_strength=0.45, alpha=0.98)

    bm_env = bmesh.new()
    bmesh.ops.create_uvsphere(bm_env, u_segments=40, v_segments=24, radius=1.68)
    add_mesh_obj("NuclearEnvelopeOuter", bm_env, mat_env)

    # 38 Octagonal Nuclear Pore Complexes (NPCs) with cytoplasmic ring + central channel
    bm_pores = bmesh.new()
    golden = math.pi * (3.0 - math.sqrt(5.0))
    n_pores = 38
    for i in range(n_pores):
        y = 1.0 - (i / float(n_pores - 1)) * 2.0
        r_xy = math.sqrt(max(0.0, 1.0 - y * y))
        theta = golden * i
        normal = Vector((math.cos(theta) * r_xy, math.sin(theta) * r_xy, y)).normalized()
        pos = normal * 1.69
        rot_q = Vector((0, 0, 1)).rotation_difference(normal)
        m = Matrix.Translation(pos) @ rot_q.to_matrix().to_4x4()
        add_torus(bm_pores, major_r=0.125, minor_r=0.036, major_segs=8, minor_segs=6, matrix=m)
    # Prominent docking pore right on +X face (1.69, 0, 0) for Adenovirus injection!
    m_dock = Matrix.Translation((1.70, 0.0, 0.0)) @ Vector((0, 0, 1)).rotation_difference(Vector((1, 0, 0))).to_matrix().to_4x4()
    add_torus(bm_pores, major_r=0.155, minor_r=0.044, major_segs=8, minor_segs=6, matrix=m_dock)
    add_mesh_obj("NuclearPoreComplexes", bm_pores, mat_pore)
    export_glb("nucleus_envelope.glb")

    # Nuclear Interior: Dense Nucleolus, Nuclear Lamina mesh, Euchromatin & Heterochromatin
    reset_scene()
    mat_nucleolus = make_mat("Nucleolus", "#f472b6", roughness=0.30, metallic=0.06, emission="#db2777", emission_strength=0.45)
    mat_hetero = make_mat("Heterochromatin", "#7c3aed", roughness=0.44, metallic=0.04, emission="#4c1d95", emission_strength=0.25)
    mat_eu = make_mat("Euchromatin", "#c4b5fd", roughness=0.36, metallic=0.05, emission="#8b5cf6", emission_strength=0.32)

    bm_nuc = bmesh.new()
    add_icosphere(bm_nuc, radius=0.42, center=(-0.48, 0.42, -0.32), subdivisions=3)
    add_mesh_obj("Nucleolus", bm_nuc, mat_nucleolus)

    # Condensed peripheral heterochromatin clumps along inner nuclear lamina
    bm_het = bmesh.new()
    for a in (0.6, 1.8, 3.0, 4.2, 5.4):
        cx, cy = 1.28 * math.cos(a), 1.28 * math.sin(a)
        add_icosphere(bm_het, radius=0.22, center=(cx, cy, -0.45), subdivisions=2, scale=(1.2, 0.8, 0.65))
        add_icosphere(bm_het, radius=0.18, center=(cx * 0.92, cy * 0.92, 0.48), subdivisions=2, scale=(1.1, 0.75, 0.6))
    add_mesh_obj("HeterochromatinClumps", bm_het, mat_hetero)

    # Loose active euchromatin loops threading through the nucleoplasm
    bm_eu = bmesh.new()
    for s in range(5):
        pts = []
        base_a = s * (2.0 * math.pi / 5.0)
        for k in range(24):
            t = k / 23.0
            ang = base_a + t * 3.4
            rad = 0.68 + 0.45 * math.sin(t * math.pi)
            z = -0.78 + 1.35 * t + 0.14 * math.sin(t * 8.0 + s)
            pts.append((rad * math.cos(ang), rad * math.sin(ang), z))
        add_tube(bm_eu, pts, radius=0.028, segs=6)
    add_mesh_obj("EuchromatinFibres", bm_eu, mat_eu)
    export_glb("nucleus_interior.glb")


# ---------------------------------------------------------------------------
# 5. High-Detail Living Mitochondrion (Outer Membrane, Deep Cristae, mtDNA, Mitoribosomes)
# ---------------------------------------------------------------------------
def build_mitochondrion_detailed():
    reset_scene()
    mat_outer = make_mat("MitoOuter", "#c2410c", roughness=0.34, metallic=0.08, emission="#7c2d12", emission_strength=0.22)
    mat_inner = make_mat("MitoInnerCristae", "#f59e0b", roughness=0.28, metallic=0.10, emission="#d97706", emission_strength=0.36)
    mat_matrix = make_mat("MitoMatrix", "#fbbf24", roughness=0.40, metallic=0.04, emission="#92400e", emission_strength=0.26)
    mat_mtdna = make_mat("MitoDNA", "#63d2c6", roughness=0.25, metallic=0.12, emission="#14b8a6", emission_strength=0.58)
    mat_mribo = make_mat("Mitoribosomes", "#fef08a", roughness=0.30, metallic=0.08, emission="#eab308", emission_strength=0.45)

    # Outer smooth capsule cutaway (lower 65% bowl)
    bm_out = bmesh.new()
    segs_u = 42
    segs_v = 20
    length = 1.65
    rad = 0.52
    rings = []
    for i in range(segs_u + 1):
        u = (i / segs_u) * 2.0 - 1.0
        x = u * (length * 0.5)
        bend_y = 0.16 * (1.0 - u * u)
        pr = rad * math.sqrt(max(0.015, 1.0 - u * u))
        ring = []
        for j in range(segs_v + 1):
            ang = -math.pi * 1.12 + (math.pi * 1.24) * (j / segs_v)
            ring.append(bm_out.verts.new((x, bend_y + pr * math.cos(ang), pr * math.sin(ang))))
        rings.append(ring)
    for i in range(segs_u):
        for j in range(segs_v):
            bm_out.faces.new((rings[i][j], rings[i + 1][j], rings[i + 1][j + 1], rings[i][j + 1]))
    bmesh.ops.solidify(bm_out, geom=bm_out.faces[:] + bm_out.edges[:] + bm_out.verts[:], thickness=0.065)
    add_mesh_obj("MitoOuterMembrane", bm_out, mat_outer)

    # Matrix interior floor
    bm_mat = bmesh.new()
    add_uv_sphere(bm_mat, radius=0.38, center=(0, 0.10, -0.10), segs=24, rings=12, scale=(1.88, 0.90, 0.45))
    add_mesh_obj("MitoMatrix", bm_mat, mat_matrix)

    # Deeply folded 3D lamellar inner membrane cristae baffles (7 crisp serpentine folds!)
    bm_cr = bmesh.new()
    for z_layer in (-0.04, 0.08):
        pts = []
        folds = 11
        for k in range(folds * 10 + 1):
            t = k / float(folds * 10)
            x = (t * 2.0 - 1.0) * 0.66
            env = math.sqrt(max(0.04, 1.0 - ((t * 2.0 - 1.0) ** 2)))
            y = 0.10 + math.sin(t * folds * math.pi) * 0.30 * env
            z = z_layer + 0.03 * math.cos(t * folds * math.pi)
            pts.append((x, y, z))
        add_tube(bm_cr, pts, radius=0.042, segs=8)
    add_mesh_obj("MitoInnerCristae", bm_cr, mat_inner)

    # Two circular mitochondrial DNA (mtDNA) plasmids resting in the matrix!
    bm_dna = bmesh.new()
    add_torus(bm_dna, major_r=0.095, minor_r=0.016, major_segs=18, minor_segs=6, matrix=Matrix.Translation((-0.26, 0.08, 0.14)) @ Euler((0.25, 0.18, 0), "XYZ").to_matrix().to_4x4())
    add_torus(bm_dna, major_r=0.085, minor_r=0.016, major_segs=18, minor_segs=6, matrix=Matrix.Translation((0.28, 0.12, 0.14)) @ Euler((-0.2, 0.25, 0), "XYZ").to_matrix().to_4x4())
    add_mesh_obj("MitoCircularDNA", bm_dna, mat_mtdna)

    # Mitoribosomes dotted inside matrix
    bm_mr = bmesh.new()
    for mx, my, mz in ((-0.42, 0.12, 0.12), (-0.08, 0.20, 0.14), (0.08, -0.02, 0.13), (0.44, 0.08, 0.12), (-0.15, -0.04, 0.12), (0.20, 0.24, 0.13)):
        add_icosphere(bm_mr, radius=0.028, center=(mx, my, mz), subdivisions=1)
    add_mesh_obj("Mitoribosomes", bm_mr, mat_mribo)

    export_glb("mitochondrion_detailed.glb")


# ---------------------------------------------------------------------------
# 6-11. Rough ER, Smooth ER, Golgi, Centrosome, Lysosome, Peroxisome
# ---------------------------------------------------------------------------
def build_rough_er():
    reset_scene()
    mat_er = make_mat("RoughERCisternae", "#2d9cdb", roughness=0.38, metallic=0.05, emission="#0c4a6e", emission_strength=0.22)
    mat_rib = make_mat("BoundRibosomes", "#facc15", roughness=0.30, metallic=0.10, emission="#ca8a04", emission_strength=0.34)
    bm_er = bmesh.new()
    bm_rib = bmesh.new()
    layers = [
        (2.02, 0.62, -1.35, 1.30, -0.08),
        (2.34, 0.56, -1.15, 1.15, -0.14),
        (2.66, 0.48, -0.92, 0.96, -0.20),
    ]
    for layer_idx, (rad, height, a0, a1, z_mid) in enumerate(layers):
        segs_a, segs_z = 28, 8
        grid = []
        for i in range(segs_a + 1):
            u = i / segs_a
            ang = a0 + (a1 - a0) * u
            wobble = 0.08 * math.sin(u * math.pi * 5.0 + layer_idx)
            col = []
            for j in range(segs_z + 1):
                v = j / segs_z
                z = z_mid + (v - 0.5) * height + 0.05 * math.sin(u * math.pi * 3.0)
                r = rad + wobble + 0.04 * math.sin(v * math.pi)
                col.append(bm_er.verts.new((r * math.cos(ang), r * math.sin(ang), z)))
            grid.append(col)
            if i % 2 == 1:
                for rz_t in (0.24, 0.54, 0.82):
                    zr = z_mid + (rz_t - 0.5) * height
                    rr = rad + wobble + 0.095
                    add_icosphere(bm_rib, radius=0.036, center=(rr * math.cos(ang), rr * math.sin(ang), zr), subdivisions=1)
        for i in range(segs_a):
            for j in range(segs_z):
                bm_er.faces.new((grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1]))
    bmesh.ops.solidify(bm_er, geom=bm_er.faces[:] + bm_er.edges[:] + bm_er.verts[:], thickness=0.085)
    add_mesh_obj("RoughERSheets", bm_er, mat_er)
    add_mesh_obj("RoughERRibosomes", bm_rib, mat_rib)
    export_glb("rough_er.glb")


def build_smooth_er():
    reset_scene()
    mat_ser = make_mat("SmoothER", "#38bdf8", roughness=0.34, metallic=0.06, emission="#0284c7", emission_strength=0.24)
    bm = bmesh.new()
    branches = [
        [(0.0, 0.0, 0.0), (0.35, 0.15, 0.08), (0.72, 0.05, -0.04), (1.05, 0.25, 0.06)],
        [(0.35, 0.15, 0.08), (0.50, 0.52, 0.18), (0.85, 0.68, 0.05)],
        [(0.35, 0.15, 0.08), (0.48, -0.32, -0.10), (0.90, -0.45, -0.02)],
        [(0.72, 0.05, -0.04), (0.85, 0.68, 0.05)],
        [(0.72, 0.05, -0.04), (0.90, -0.45, -0.02)],
        [(0.0, 0.0, 0.0), (-0.18, 0.42, -0.06), (0.18, 0.68, 0.08), (0.50, 0.52, 0.18)],
        [(0.0, 0.0, 0.0), (-0.15, -0.38, 0.05), (0.22, -0.60, -0.08), (0.48, -0.32, -0.10)],
        [(0.50, 0.52, 0.18), (0.42, 0.85, 0.28)],
        [(0.90, -0.45, -0.02), (1.18, -0.35, 0.14)],
    ]
    for pts in branches:
        add_tube(bm, pts, radius=0.075, segs=10)
        for p in (pts[0], pts[-1]):
            add_icosphere(bm, radius=0.095, center=p, subdivisions=2)
    add_mesh_obj("SmoothERTubules", bm, mat_ser)
    export_glb("smooth_er.glb")


def build_golgi():
    reset_scene()
    mat_golgi = make_mat("GolgiCisternae", "#f4a261", roughness=0.34, metallic=0.06, emission="#9a3412", emission_strength=0.24)
    mat_ves = make_mat("SecretoryVesicles", "#fdba74", roughness=0.28, metallic=0.08, emission="#ea580c", emission_strength=0.34)
    bm_g = bmesh.new()
    for s in range(5):
        y_off = (s - 2.0) * 0.22
        arc_len = 1.28 - abs(s - 2.0) * 0.15
        curve = 0.26 + s * 0.04
        pts = [(((k / 18.0) * 2.0 - 1.0) * arc_len * 0.55,
                y_off + curve * (1.0 - (((k / 18.0) * 2.0 - 1.0) ** 2)),
                0.05 * math.sin(((k / 18.0) * 2.0 - 1.0) * math.pi)) for k in range(19)]
        add_tube(bm_g, pts, radius=0.068, segs=10, radius_fn=lambda u: 0.062 + 0.042 * (abs(u * 2.0 - 1.0) ** 3))
    add_mesh_obj("GolgiStack", bm_g, mat_golgi)
    bm_v = bmesh.new()
    for vx, vy, vz, vr in ((0.84, 0.06, 0.08, 0.10), (0.95, 0.34, -0.05, 0.085), (-0.82, 0.14, 0.06, 0.095),
                           (-0.74, -0.26, -0.04, 0.08), (0.32, 0.82, 0.12, 0.11), (-0.24, 0.88, -0.06, 0.09), (0.08, 1.08, 0.04, 0.105)):
        add_icosphere(bm_v, radius=vr, center=(vx, vy, vz), subdivisions=2)
    add_mesh_obj("GolgiVesicles", bm_v, mat_ves)
    export_glb("golgi_apparatus.glb")


def build_centrosome():
    reset_scene()
    mat_cen = make_mat("CentrioleBlades", "#4ade80", roughness=0.30, metallic=0.14, emission="#15803d", emission_strength=0.32)
    bm = bmesh.new()
    def add_centriole(center, rot_euler):
        base_m = Matrix.Translation(center) @ Euler(rot_euler, "XYZ").to_matrix().to_4x4()
        for i in range(9):
            a = 2.0 * math.pi * i / 9.0
            for t in (-1, 0, 1):
                r = 0.21 + t * 0.032
                ang = a + t * 0.12
                m = base_m @ Matrix.Translation((r * math.cos(ang), r * math.sin(ang), 0.0))
                bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=8, radius1=0.028, radius2=0.028, depth=0.62, matrix=m)
    add_centriole((-0.24, 0.0, 0.0), (0.0, 0.0, 0.0))
    add_centriole((0.28, 0.10, 0.04), (math.pi / 2.0, 0.25, 0.4))
    add_mesh_obj("CentrosomePair", bm, mat_cen)
    export_glb("centrosome.glb")


def build_lysosome():
    reset_scene()
    mat_body = make_mat("LysosomeBody", "#fb7185", roughness=0.36, metallic=0.06, emission="#9f1239", emission_strength=0.26)
    mat_band = make_mat("LysosomeBand", "#fda4af", roughness=0.28, metallic=0.12, emission="#e11d48", emission_strength=0.34)
    bm = bmesh.new()
    add_icosphere(bm, radius=0.30, subdivisions=3)
    add_mesh_obj("LysosomeSphere", bm, mat_body)
    bm_b = bmesh.new()
    add_torus(bm_b, major_r=0.30, minor_r=0.032, major_segs=20, minor_segs=8)
    for ang in (0, math.pi / 2, math.pi, 3 * math.pi / 2):
        add_icosphere(bm_b, radius=0.055, center=(0.28 * math.cos(ang), 0.28 * math.sin(ang), 0.14), subdivisions=1)
        add_icosphere(bm_b, radius=0.055, center=(0.28 * math.cos(ang + 0.78), 0.28 * math.sin(ang + 0.78), -0.14), subdivisions=1)
    add_mesh_obj("LysosomeStuds", bm_b, mat_band)
    export_glb("lysosome.glb")


def build_peroxisome():
    reset_scene()
    mat_core = make_mat("PeroxisomeCrystal", "#2dd4bf", roughness=0.24, metallic=0.16, emission="#0f766e", emission_strength=0.38)
    mat_ring = make_mat("PeroxisomeRing", "#99f6e4", roughness=0.30, metallic=0.10, emission="#14b8a6", emission_strength=0.26)
    bm_c = bmesh.new()
    bmesh.ops.create_icosphere(bm_c, subdivisions=1, radius=0.27)
    add_mesh_obj("PeroxisomeCrystalCore", bm_c, mat_core, smooth=False)
    bm_r = bmesh.new()
    add_torus(bm_r, major_r=0.29, minor_r=0.026, major_segs=6, minor_segs=8, matrix=Euler((0.45, 0.35, 0), "XYZ").to_matrix().to_4x4())
    add_torus(bm_r, major_r=0.29, minor_r=0.026, major_segs=6, minor_segs=8, matrix=Euler((-0.45, 0.35, 1.05), "XYZ").to_matrix().to_4x4())
    add_mesh_obj("PeroxisomeHexRings", bm_r, mat_ring, smooth=True)
    export_glb("peroxisome.glb")


# ---------------------------------------------------------------------------
# 12. Helical Virus (Tobacco Mosaic Virus — coiled capsid + exposed spiral RNA)
# ---------------------------------------------------------------------------
def build_virus_helical():
    reset_scene()
    mat_cap = make_mat("HelicalCapsid", "#f59e0b", roughness=0.34, metallic=0.08, emission="#b45309", emission_strength=0.28)
    mat_rna = make_mat("HelicalRNA", "#fde047", roughness=0.22, metallic=0.10, emission="#eab308", emission_strength=0.65)

    # Stacked helical protein capsomeres forming a slinky-like hollow cylinder
    bm_c = bmesh.new()
    turns = 6
    per_turn = 14
    for i in range(turns * per_turn):
        t = i / float(per_turn)
        a = t * 2.0 * math.pi
        z = -0.34 + t * 0.085
        r = 0.24
        pos = Vector((r * math.cos(a), r * math.sin(a), z))
        m = Matrix.Translation(pos) @ Euler((0, 0, a), "XYZ").to_matrix().to_4x4() @ Matrix.Diagonal((1.45, 0.72, 0.65, 1.0))
        bmesh.ops.create_icosphere(bm_c, subdivisions=1, radius=0.062, matrix=m)
    add_mesh_obj("HelicalCapsidSubunits", bm_c, mat_cap)

    # Exposed golden spiral RNA strand emerging proudly from the top!
    bm_r = bmesh.new()
    pts = []
    for k in range(72):
        t = k / 71.0
        a = t * 2.0 * math.pi * 4.5
        z = -0.26 + t * 0.82
        r = 0.135
        pts.append((r * math.cos(a), r * math.sin(a), z))
    add_tube(bm_r, pts, radius=0.022, segs=8)
    add_mesh_obj("HelicalRNACore", bm_r, mat_rna)
    export_glb("virus_helical.glb")


# ---------------------------------------------------------------------------
# 13 & 16. Polyhedral Virus (Adenovirus — 20-faced icosahedron + corner spikes + DNA)
# ---------------------------------------------------------------------------
def build_virus_polyhedral():
    reset_scene()
    mat_cap = make_mat("PolyhedralCapsid", "#4ade80", roughness=0.30, metallic=0.12, emission="#15803d", emission_strength=0.32)
    mat_spike = make_mat("PolyhedralFibreSpikes", "#bef264", roughness=0.26, metallic=0.14, emission="#65a30d", emission_strength=0.45)
    mat_dna = make_mat("PolyhedralDNA", "#fbbf24", roughness=0.24, metallic=0.08, emission="#d97706", emission_strength=0.65)

    # Crisp 20-faced icosahedral capsid (flat-shaded so all 20 triangular faces read unmistakably!)
    bm_c = bmesh.new()
    bmesh.ops.create_icosphere(bm_c, subdivisions=1, radius=0.30)
    verts_12 = [v.co.copy() for v in bm_c.verts]
    add_mesh_obj("IcosahedralCapsid", bm_c, mat_cap, smooth=False)

    # 12 Adenovirus penton fibre spikes projecting from each of the 12 icosahedron vertices
    bm_s = bmesh.new()
    for vco in verts_12:
        normal = vco.normalized()
        rot_q = Vector((0, 0, 1)).rotation_difference(normal)
        m = Matrix.Translation(normal * 0.30) @ rot_q.to_matrix().to_4x4()
        bmesh.ops.create_cone(bm_s, cap_ends=True, cap_tris=False, segments=8, radius1=0.018, radius2=0.018, depth=0.18, matrix=m @ Matrix.Translation((0, 0, 0.08)))
        bmesh.ops.create_icosphere(bm_s, subdivisions=1, radius=0.048, matrix=m @ Matrix.Translation((0, 0, 0.18)))
    add_mesh_obj("AdenovirusSpikes", bm_s, mat_spike)

    # Glowing coiled DNA core peeking through a sculpted front window ring
    bm_d = bmesh.new()
    pts = []
    for k in range(44):
        t = k / 43.0
        a = t * 2.0 * math.pi * 3.2
        r = 0.12 * math.sin(t * math.pi)
        pts.append((r * math.cos(a), -0.18 + 0.06 * math.sin(a * 2), (t - 0.5) * 0.24))
    add_tube(bm_d, pts, radius=0.020, segs=6)
    add_mesh_obj("AdenovirusDNA", bm_d, mat_dna)
    export_glb("virus_polyhedral.glb")

    # Also export the clean bare Adenovirus capsid (post-endosomal-escape, keeping its unmistakable green 20-faced icosahedron!)
    reset_scene()
    mat_cap2 = make_mat("AdenoCapsidBare", "#4ade80", roughness=0.28, metallic=0.14, emission="#16a34a", emission_strength=0.40)
    mat_dna2 = make_mat("AdenoDNAGlow", "#fde047", roughness=0.22, metallic=0.08, emission="#eab308", emission_strength=0.75)
    bm_b = bmesh.new()
    bmesh.ops.create_icosphere(bm_b, subdivisions=1, radius=0.26)
    add_mesh_obj("AdenoBareCapsid", bm_b, mat_cap2, smooth=False)
    bm_g = bmesh.new()
    add_icosphere(bm_g, radius=0.16, subdivisions=2)
    add_mesh_obj("AdenoCoreGlow", bm_g, mat_dna2)
    export_glb("virus_capsid_adeno.glb")


# ---------------------------------------------------------------------------
# 14. Spherical Enveloped Virus (Coronavirus-style — spiked envelope + internal helical RNA)
# ---------------------------------------------------------------------------
def build_virus_spherical():
    reset_scene()
    mat_env = make_mat("SphericalEnvelope", "#38bdf8", roughness=0.32, metallic=0.10, emission="#0369a1", emission_strength=0.32)
    mat_spike = make_mat("SphericalSpikes", "#fb7185", roughness=0.26, metallic=0.12, emission="#e11d48", emission_strength=0.46)
    mat_rna = make_mat("SphericalHelicalRNA", "#fde047", roughness=0.24, metallic=0.06, emission="#eab308", emission_strength=0.68)

    # Enveloped sphere with a clean front cutaway window revealing the helical nucleocapsid inside!
    bm_e = bmesh.new()
    bmesh.ops.create_uvsphere(bm_e, u_segments=28, v_segments=18, radius=0.28)
    # Remove front-facing faces (-Y in Blender -> +Z in glTF) to create a clean cutaway window
    to_del = [f for f in bm_e.faces if f.calc_center_median().y < -0.17]
    bmesh.ops.delete(bm_e, geom=to_del, context="FACES")
    bmesh.ops.solidify(bm_e, geom=bm_e.faces[:] + bm_e.edges[:] + bm_e.verts[:], thickness=0.035)
    add_mesh_obj("SphericalEnvelopeShell", bm_e, mat_env)

    # 22 club-shaped trimeric glycoprotein spikes around the envelope (skipping cutaway window)
    bm_s = bmesh.new()
    n_spikes = 26
    golden = math.pi * (3.0 - math.sqrt(5.0))
    for i in range(n_spikes):
        y = 1.0 - (i / float(n_spikes - 1)) * 2.0
        r_xy = math.sqrt(max(0.0, 1.0 - y * y))
        theta = golden * i
        normal = Vector((math.cos(theta) * r_xy, math.sin(theta) * r_xy, y)).normalized()
        if normal.y < -0.62:
            continue
        rot_q = Vector((0, 0, 1)).rotation_difference(normal)
        m = Matrix.Translation(normal * 0.28) @ rot_q.to_matrix().to_4x4()
        bmesh.ops.create_cone(bm_s, cap_ends=True, cap_tris=False, segments=8, radius1=0.018, radius2=0.028, depth=0.14, matrix=m @ Matrix.Translation((0, 0, 0.06)))
        for k in range(3):
            a = 2.0 * math.pi * k / 3.0
            bmesh.ops.create_icosphere(bm_s, subdivisions=1, radius=0.034, matrix=m @ Matrix.Translation((0.028 * math.cos(a), 0.028 * math.sin(a), 0.14)))
    add_mesh_obj("SphericalGlycoproteinSpikes", bm_s, mat_spike)

    # Internal coiled helical nucleocapsid RNA visible inside the cutaway window!
    bm_r = bmesh.new()
    pts = []
    for k in range(56):
        t = k / 55.0
        a = t * 2.0 * math.pi * 3.8
        r = 0.13 * math.sin(t * math.pi)
        pts.append((r * math.cos(a), r * math.sin(a) * 0.65, (t - 0.5) * 0.34))
    add_tube(bm_r, pts, radius=0.024, segs=7)
    add_mesh_obj("InternalHelicalRNA", bm_r, mat_rna)
    export_glb("virus_spherical.glb")


# ---------------------------------------------------------------------------
# 15. Complex Virus (Bacteriophage — lunar lander head, coiled tail sheath, 6 jointed legs)
# ---------------------------------------------------------------------------
def build_virus_complex():
    reset_scene()
    mat_head = make_mat("PhageHead", "#fb7185", roughness=0.28, metallic=0.16, emission="#be123c", emission_strength=0.36)
    mat_sheath = make_mat("PhageTailSheath", "#f97316", roughness=0.32, metallic=0.14, emission="#c2410c", emission_strength=0.30)
    mat_legs = make_mat("PhageTailFibres", "#fda4af", roughness=0.28, metallic=0.18, emission="#9f1239", emission_strength=0.26)
    mat_dna = make_mat("PhageDNA", "#fde047", roughness=0.24, metallic=0.08, emission="#eab308", emission_strength=0.68)

    # Elongated icosahedral DNA Head at top (z = +0.34)
    bm_h = bmesh.new()
    m_head = Matrix.Translation((0, 0, 0.34)) @ Matrix.Diagonal((1.0, 1.0, 1.28, 1.0))
    bmesh.ops.create_icosphere(bm_h, subdivisions=1, radius=0.22, matrix=m_head)
    add_mesh_obj("PhageHeadCapsid", bm_h, mat_head, smooth=False)

    # Glowing DNA inside head
    bm_d = bmesh.new()
    add_icosphere(bm_d, radius=0.13, center=(0, 0, 0.34), subdivisions=2)
    add_mesh_obj("PhageDNACore", bm_d, mat_dna)

    # Collar + Coiled Helical Tail Sheath (z = +0.08 down to -0.32) + Hexagonal Baseplate
    bm_s = bmesh.new()
    # Central hollow injection tube
    bmesh.ops.create_cone(bm_s, cap_ends=True, cap_tris=False, segments=10, radius1=0.042, radius2=0.042, depth=0.46, matrix=Matrix.Translation((0, 0, -0.10)))
    # Stacked helical sheath rings (gives unmistakable spring-like look!)
    for r_idx in range(8):
        zr = 0.05 - r_idx * 0.048
        add_torus(bm_s, major_r=0.075, minor_r=0.024, major_segs=14, minor_segs=6, matrix=Matrix.Translation((0, 0, zr)))
    # Hexagonal baseplate + pins at z = -0.34
    bmesh.ops.create_cone(bm_s, cap_ends=True, cap_tris=False, segments=6, radius1=0.15, radius2=0.11, depth=0.06, matrix=Matrix.Translation((0, 0, -0.34)))
    add_mesh_obj("PhageTailSheath", bm_s, mat_sheath)

    # 6 Jointed Spider-like Tail Fibres (lunar lander legs!)
    bm_l = bmesh.new()
    for k in range(6):
        a = k * (2.0 * math.pi / 6.0)
        ca, sa = math.cos(a), math.sin(a)
        pts = [
            (0.12 * ca, 0.12 * sa, -0.34),
            (0.32 * ca, 0.32 * sa, -0.18),
            (0.42 * ca, 0.42 * sa, -0.58),
        ]
        add_tube(bm_l, pts, radius=0.016, segs=6)
    add_mesh_obj("PhageTailFibres", bm_l, mat_legs)
    export_glb("virus_complex.glb")




# ---------------------------------------------------------------------------
# 17. Anatomically Accurate 6-Subunit Hexameric DNA Helicase (v3)
#     Local X axis = DNA translocation pore (dsDNA enters +X, ssDNA splits -X)
#     Child meshes: Subunit_1..6, ATP_Pocket_1..6, Central_Pore_Collar
# ---------------------------------------------------------------------------
def add_smooth_chain(bm, points, radii, segs=12):
    """Connect 3D points with smooth tapered cylinders and spherical joints (zero twist!)."""
    for i, (p, r) in enumerate(zip(points, radii)):
        add_icosphere(bm, radius=r, center=p, subdivisions=2)
        if i < len(points) - 1:
            p0 = Vector(p)
            p1 = Vector(points[i + 1])
            dv = p1 - p0
            dist = dv.length
            if dist > 1e-4:
                mid = (p0 + p1) * 0.5
                rot_q = Vector((0, 0, 1)).rotation_difference(dv.normalized())
                m = Matrix.Translation(mid) @ rot_q.to_matrix().to_4x4()
                bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segs, radius1=r, radius2=radii[i + 1], depth=dist, matrix=m)


def build_dna_helicase_hexamer():
    reset_scene()
    subunit_colors = [
        ("Subunit_1", "#3b82f6", "#1d4ed8"),  # Blue
        ("Subunit_2", "#4ade80", "#15803d"),  # Green
        ("Subunit_3", "#fb923c", "#c2410c"),  # Orange
        ("Subunit_4", "#facc15", "#ca8a04"),  # Yellow
        ("Subunit_5", "#2dd4bf", "#0f766e"),  # Teal
        ("Subunit_6", "#f43f5e", "#be123c"),  # Coral-Rose
    ]
    mat_pocket = make_mat("ATPPocketGlow", "#fde047", roughness=0.24, metallic=0.14, emission="#f59e0b", emission_strength=0.72)
    mat_collar = make_mat("CentralPoreCollar", "#a78bfa", roughness=0.30, metallic=0.12, emission="#6d28d9", emission_strength=0.36)

    major_r = 0.28
    for idx, (name, base_hex, em_hex) in enumerate(subunit_colors):
        mat = make_mat(f"{name}_Mat", base_hex, roughness=0.30, metallic=0.06, emission=em_hex, emission_strength=0.26)
        bm = bmesh.new()
        a0 = idx * (2.0 * math.pi / 6.0)
        # Sculpt a plump, smooth organic kidney-bean protein lobe sweeping ~52 degrees around the ring
        pts = []
        rads = []
        for k in range(7):
            u = k / 6.0
            ang = a0 + (u - 0.5) * 0.88
            r = major_r + 0.030 * math.sin(u * math.pi)
            x = 0.035 * math.sin((u - 0.5) * math.pi)
            pts.append((x, r * math.cos(ang), r * math.sin(ang)))
            rads.append(0.072 + 0.046 * math.sin(u * math.pi))
        add_smooth_chain(bm, pts, rads, segs=14)

        # Inner DNA-gripping beta-hairpin claw reaching smoothly toward central pore
        claw_pts = [
            (0.02, (major_r - 0.03) * math.cos(a0), (major_r - 0.03) * math.sin(a0)),
            (-0.04, 0.175 * math.cos(a0 + 0.14), 0.175 * math.sin(a0 + 0.14)),
            (-0.08, 0.142 * math.cos(a0 + 0.24), 0.142 * math.sin(a0 + 0.24)),
        ]
        add_smooth_chain(bm, claw_pts, [0.044, 0.034, 0.026], segs=10)
        add_mesh_obj(name, bm, mat, smooth=True)

        # Recessed glowing ATP-binding cleft at the interface between Subunit_i and Subunit_(i+1)
        a_int = a0 + (math.pi / 6.0)
        bm_p = bmesh.new()
        p_center = (0.04, (major_r + 0.055) * math.cos(a_int), (major_r + 0.055) * math.sin(a_int))
        add_icosphere(bm_p, radius=0.046, center=p_center, subdivisions=2)
        add_mesh_obj(f"ATP_Pocket_{idx + 1}", bm_p, mat_pocket, smooth=True)

    # Central axial pore guide collar (in YZ plane, axis along local X)
    bm_col = bmesh.new()
    m_yz = Euler((0.0, math.pi / 2.0, 0.0), "XYZ").to_matrix().to_4x4()
    add_torus(bm_col, major_r=0.145, minor_r=0.024, major_segs=24, minor_segs=8, matrix=m_yz)
    add_mesh_obj("Central_Pore_Collar", bm_col, mat_collar, smooth=True)
    export_glb("dna_helicase_hexamer.glb")


# ---------------------------------------------------------------------------
# 18. Anatomically Accurate DNA Polymerase III + Sliding Beta-Clamp (v3)
#     Local X axis = DNA strand axis passing through Sliding_Beta_Clamp
#     Child meshes: Sliding_Beta_Clamp, Catalytic_Palm_Fingers_Thumb
# ---------------------------------------------------------------------------
def build_dna_polymerase_clamp():
    reset_scene()
    mat_clamp = make_mat("BetaClampMat", "#2dd4bf", roughness=0.28, metallic=0.12, emission="#0f766e", emission_strength=0.34)
    mat_core = make_mat("PolyCoreMat", "#38bdf8", roughness=0.30, metallic=0.08, emission="#0369a1", emission_strength=0.34)

    bm_cl = bmesh.new()
    m_yz = Matrix.Translation((0.12, 0.0, 0.0)) @ Euler((0.0, math.pi / 2.0, 0.0), "XYZ").to_matrix().to_4x4()
    add_torus(bm_cl, major_r=0.175, minor_r=0.056, major_segs=24, minor_segs=10, matrix=m_yz)
    add_icosphere(bm_cl, radius=0.068, center=(0.12, 0.18, 0.0), subdivisions=2)
    add_icosphere(bm_cl, radius=0.068, center=(0.12, -0.18, 0.0), subdivisions=2)
    add_mesh_obj("Sliding_Beta_Clamp", bm_cl, mat_clamp, smooth=True)

    # Smooth C-shaped Catalytic Core (Palm, Fingers, Thumb) with zero twist!
    bm_core = bmesh.new()
    add_uv_sphere(bm_core, radius=0.125, center=(-0.10, 0.0, -0.12), segs=18, rings=12, scale=(1.32, 1.05, 0.72))
    add_smooth_chain(bm_core, [(-0.08, 0.08, -0.08), (-0.10, 0.17, 0.04), (-0.10, 0.11, 0.15), (-0.10, 0.01, 0.18)], [0.062, 0.064, 0.058, 0.052], segs=12)
    add_smooth_chain(bm_core, [(-0.12, -0.08, -0.08), (-0.14, -0.16, 0.03), (-0.12, -0.10, 0.13)], [0.058, 0.060, 0.050], segs=12)
    add_smooth_chain(bm_core, [(-0.02, 0.0, -0.12), (0.06, 0.0, -0.15), (0.12, 0.0, -0.17)], [0.038, 0.036, 0.036], segs=10)
    add_mesh_obj("Catalytic_Palm_Fingers_Thumb", bm_core, mat_core, smooth=True)
    export_glb("dna_polymerase_clamp.glb")


# ---------------------------------------------------------------------------
# 19. ATP Energy Starburst + Triphosphate Chain (v3)
#     Child meshes: ATP_Core, Phosphate_1, Phosphate_2, Phosphate_3
# ---------------------------------------------------------------------------
def build_atp_energy_star():
    reset_scene()
    mat_core = make_mat("ATPCoreGlow", "#fde047", roughness=0.20, metallic=0.12, emission="#f59e0b", emission_strength=0.85)
    mat_phos = make_mat("PhosphateMat", "#fb923c", roughness=0.24, metallic=0.14, emission="#ea580c", emission_strength=0.65)

    bm_c = bmesh.new()
    bmesh.ops.create_icosphere(bm_c, subdivisions=1, radius=0.115)
    for v in list(bm_c.verts):
        normal = v.co.normalized()
        rot_q = Vector((0, 0, 1)).rotation_difference(normal)
        m = Matrix.Translation(normal * 0.11) @ rot_q.to_matrix().to_4x4()
        bmesh.ops.create_cone(bm_c, cap_ends=True, cap_tris=False, segments=6, radius1=0.038, radius2=0.004, depth=0.085, matrix=m @ Matrix.Translation((0, 0, 0.035)))
    add_mesh_obj("ATP_Core", bm_c, mat_core, smooth=False)

    for i, x_pos in enumerate((0.18, 0.28, 0.38), start=1):
        bm_p = bmesh.new()
        add_icosphere(bm_p, radius=0.044, center=(x_pos, 0.0, 0.0), subdivisions=2)
        add_mesh_obj(f"Phosphate_{i}", bm_p, mat_phos, smooth=True)
    export_glb("atp_energy_star.glb")


# ---------------------------------------------------------------------------
# 20. Cytoplasmic Dynein Motor Protein (v3)
#     Walks along microtubule (-Y in glTF = -Z in Blender), carries cargo at +Y (+Z in Blender)
#     Child meshes: Motor_Head_Left, Motor_Head_Right, Stalk_Left, Stalk_Right, Cargo_Tail_Complex
# ---------------------------------------------------------------------------
def build_dynein_motor():
    reset_scene()
    mat_head = make_mat("DyneinHeadMat", "#4ade80", roughness=0.28, metallic=0.12, emission="#15803d", emission_strength=0.45)
    mat_stalk = make_mat("DyneinStalkMat", "#2dd4bf", roughness=0.30, metallic=0.14, emission="#0f766e", emission_strength=0.40)
    mat_tail = make_mat("DyneinTailMat", "#38bdf8", roughness=0.30, metallic=0.12, emission="#0284c7", emission_strength=0.38)

    for side, y_b in (("Left", -0.13), ("Right", 0.13)):
        bm_h = bmesh.new()
        m_h = Matrix.Translation((0.0, y_b, -0.14)) @ Euler((math.pi / 2.0, 0.0, 0.0), "XYZ").to_matrix().to_4x4()
        add_torus(bm_h, major_r=0.088, minor_r=0.042, major_segs=18, minor_segs=8, matrix=m_h)
        add_mesh_obj(f"Motor_Head_{side}", bm_h, mat_head, smooth=True)

        bm_s = bmesh.new()
        x_step = 0.05 if side == "Left" else -0.05
        add_smooth_chain(bm_s, [(0.0, y_b, -0.22), (x_step * 0.6, y_b * 0.9, -0.32), (x_step, y_b * 0.85, -0.40)], [0.022, 0.020, 0.038], segs=10)
        add_mesh_obj(f"Stalk_{side}", bm_s, mat_stalk, smooth=True)

    bm_t = bmesh.new()
    add_smooth_chain(bm_t, [(0.0, -0.13, -0.05), (0.0, -0.06, 0.10), (0.0, 0.0, 0.24)], [0.032, 0.030, 0.034], segs=10)
    add_smooth_chain(bm_t, [(0.0, 0.13, -0.05), (0.0, 0.06, 0.10), (0.0, 0.0, 0.24)], [0.032, 0.030, 0.034], segs=10)
    add_torus(bm_t, major_r=0.14, minor_r=0.034, major_segs=18, minor_segs=8, matrix=Matrix.Translation((0.0, 0.0, 0.26)))
    add_mesh_obj("Cargo_Tail_Complex", bm_t, mat_tail, smooth=True)
    export_glb("dynein_motor.glb")



# ---------------------------------------------------------------------------
# 21. Human 80S Ribosome Translating mRNA + tRNAs + Polypeptide (v3 Trio)
#     Local X axis = mRNA strand, +Y = 60S Large Subunit & polypeptide exit, -Y = 40S Small Subunit
#     Child meshes: Subunit_60S_Large, Subunit_40S_Small, mRNA_Strand,
#                   tRNA_A_Site, tRNA_P_Site, tRNA_E_Site, Nascent_Polypeptide
# ---------------------------------------------------------------------------
def build_ribosome_translation():
    reset_scene()
    mat_60s = make_mat("Ribosome60S", "#fb7185", roughness=0.34, metallic=0.06, emission="#be123c", emission_strength=0.26)
    mat_40s = make_mat("Ribosome40S", "#38bdf8", roughness=0.34, metallic=0.06, emission="#0369a1", emission_strength=0.26)
    mat_mrna = make_mat("mRNAStrand", "#fbbf24", roughness=0.26, metallic=0.08, emission="#d97706", emission_strength=0.58)
    mat_trna_e = make_mat("tRNA_E_Mat", "#a78bfa", roughness=0.28, metallic=0.08, emission="#6d28d9", emission_strength=0.45)
    mat_trna_p = make_mat("tRNA_P_Mat", "#4ade80", roughness=0.28, metallic=0.08, emission="#15803d", emission_strength=0.50)
    mat_trna_a = make_mat("tRNA_A_Mat", "#2dd4bf", roughness=0.28, metallic=0.08, emission="#0f766e", emission_strength=0.48)
    mat_poly = make_mat("PolypeptideMat", "#fde047", roughness=0.24, metallic=0.10, emission="#f59e0b", emission_strength=0.62)

    # Note: Blender +Z -> glTF +Y (up), Blender -Y -> glTF +Z (front)
    # 1. Subunit_60S_Large (upper domed crown + central protuberance + L1/P shoulders, open slightly in front so tRNAs are visible!)
    bm_60 = bmesh.new()
    # Main back/top body lobes
    add_uv_sphere(bm_60, radius=0.26, center=(0.0, 0.10, 0.22), segs=22, rings=14, scale=(1.42, 0.85, 0.92))
    # Central protuberance crown at top
    add_uv_sphere(bm_60, radius=0.13, center=(0.0, 0.08, 0.42), segs=16, rings=10, scale=(1.05, 0.88, 0.95))
    # Left (L1) & Right (P-stalk) shoulders
    add_uv_sphere(bm_60, radius=0.14, center=(-0.30, 0.02, 0.26), segs=16, rings=10, scale=(0.95, 0.85, 1.15))
    add_uv_sphere(bm_60, radius=0.13, center=(0.32, 0.04, 0.24), segs=16, rings=10, scale=(1.10, 0.80, 0.92))
    # Polypeptide exit tunnel collar at top-back
    add_torus(bm_60, major_r=0.068, minor_r=0.022, major_segs=16, minor_segs=8, matrix=Matrix.Translation((0.0, 0.08, 0.49)))
    add_mesh_obj("Subunit_60S_Large", bm_60, mat_60s, smooth=True)

    # 2. Subunit_40S_Small (lower decoding cradle with head/beak & body)
    bm_40 = bmesh.new()
    add_uv_sphere(bm_40, radius=0.20, center=(-0.05, 0.06, -0.20), segs=20, rings=12, scale=(1.55, 0.92, 0.72))
    add_uv_sphere(bm_40, radius=0.13, center=(0.24, -0.02, -0.15), segs=16, rings=10, scale=(1.12, 0.88, 0.82))
    add_uv_sphere(bm_40, radius=0.12, center=(-0.26, 0.02, -0.16), segs=16, rings=10, scale=(0.95, 0.88, 0.85))
    add_mesh_obj("Subunit_40S_Small", bm_40, mat_40s, smooth=True)

    # 3. mRNA_Strand threading cleanly along local X axis (-0.68 to +0.68) with codon base teeth
    bm_m = bmesh.new()
    m_pts = [(-0.66 + 1.32 * (k / 14.0), -0.08 + 0.03 * math.sin(k * 0.7), -0.04 + 0.015 * math.cos(k * 0.9)) for k in range(15)]
    add_smooth_chain(bm_m, m_pts, [0.024] * len(m_pts), segs=8)
    for k in range(1, 14):
        px, py, pz = m_pts[k]
        add_icosphere(bm_m, radius=0.022, center=(px, py - 0.02, pz + 0.032), subdivisions=1)
    add_mesh_obj("mRNA_Strand", bm_m, mat_mrna, smooth=True)

    # 4. Three L-shaped tRNAs (E-site left, P-site middle, A-site right) bridging mRNA up into 60S!
    for name, x_off, mat_t in (("tRNA_E_Site", -0.15, mat_trna_e), ("tRNA_P_Site", 0.0, mat_trna_p), ("tRNA_A_Site", 0.15, mat_trna_a)):
        bm_t = bmesh.new()
        pts = [
            (x_off, -0.08, -0.01),   # anticodon loop touching mRNA
            (x_off, -0.11, 0.09),    # vertical stem
            (x_off + 0.02, -0.08, 0.18),  # elbow
            (x_off + 0.04, 0.01, 0.22),   # acceptor arm entering 60S PTC
        ]
        add_smooth_chain(bm_t, pts, [0.030, 0.028, 0.032, 0.026], segs=10)
        add_mesh_obj(name, bm_t, mat_t, smooth=True)

    # 5. Nascent_Polypeptide emerging from top exit tunnel (+Z in Blender = +Y in glTF)
    bm_p = bmesh.new()
    p_pts = []
    for k in range(10):
        t = k / 9.0
        px = 0.02 + 0.16 * math.sin(t * math.pi * 1.4)
        py = 0.08 - 0.10 * t + 0.04 * math.cos(t * math.pi * 2.2)
        pz = 0.44 + t * 0.42
        p_pts.append((px, py, pz))
    add_smooth_chain(bm_p, p_pts, [0.034] * len(p_pts), segs=10)
    add_mesh_obj("Nascent_Polypeptide", bm_p, mat_poly, smooth=True)
    export_glb("ribosome_translation.glb")


# ---------------------------------------------------------------------------
# 22. Mitochondrial ATP Synthase (F0/F1 Rotary Motor) (v3 Trio)
#     Local Y axis = rotary axis (F0 c-ring at -Y, F1 catalytic head at +Y)
#     Child meshes: F0_C_Ring_Rotor, F0_A_Subunit_Channel, Central_Gamma_Stalk,
#                   Peripheral_Stator_Arm, F1_Alpha_1..3, F1_Beta_1..3, OSCP_Crown_Cap
# ---------------------------------------------------------------------------
def build_atp_synthase():
    reset_scene()
    mat_cring = make_mat("F0CRingMat", "#2dd4bf", roughness=0.28, metallic=0.14, emission="#0f766e", emission_strength=0.38)
    mat_asub = make_mat("F0ASubunitMat", "#818cf8", roughness=0.32, metallic=0.10, emission="#4338ca", emission_strength=0.32)
    mat_gamma = make_mat("GammaStalkMat", "#fde047", roughness=0.24, metallic=0.14, emission="#ca8a04", emission_strength=0.58)
    mat_stator = make_mat("StatorArmMat", "#38bdf8", roughness=0.30, metallic=0.14, emission="#0369a1", emission_strength=0.34)
    mat_alpha = make_mat("F1AlphaMat", "#fbbf24", roughness=0.30, metallic=0.08, emission="#b45309", emission_strength=0.28)
    mat_beta = make_mat("F1BetaMat", "#fb923c", roughness=0.28, metallic=0.08, emission="#c2410c", emission_strength=0.34)
    mat_oscp = make_mat("OSCPCapMat", "#a78bfa", roughness=0.28, metallic=0.12, emission="#6d28d9", emission_strength=0.38)

    # 1. F0_C_Ring_Rotor: 8 transmembrane c-subunit helices in a vertical rotor cylinder (Blender Z = -0.46..-0.18)
    bm_cr = bmesh.new()
    c_rad = 0.145
    for k in range(8):
        a = k * (2.0 * math.pi / 8.0)
        cx, cy = c_rad * math.cos(a), c_rad * math.sin(a)
        add_smooth_chain(bm_cr, [(cx, cy, -0.44), (cx, cy, -0.20)], [0.042, 0.042], segs=10)
    add_torus(bm_cr, major_r=c_rad, minor_r=0.022, major_segs=20, minor_segs=6, matrix=Matrix.Translation((0, 0, -0.44)))
    add_torus(bm_cr, major_r=c_rad, minor_r=0.022, major_segs=20, minor_segs=6, matrix=Matrix.Translation((0, 0, -0.20)))
    add_mesh_obj("F0_C_Ring_Rotor", bm_cr, mat_cring, smooth=True)

    # 2. F0_A_Subunit_Channel (proton half-channel housing beside the c-ring at +X)
    bm_a = bmesh.new()
    add_uv_sphere(bm_a, radius=0.11, center=(0.25, 0.0, -0.32), segs=16, rings=12, scale=(0.82, 1.15, 1.35))
    add_mesh_obj("F0_A_Subunit_Channel", bm_a, mat_asub, smooth=True)

    # 3. Central_Gamma_Stalk (asymmetric spinning central axle rising from c-ring into F1 head!)
    bm_g = bmesh.new()
    add_smooth_chain(bm_g, [(0.0, 0.0, -0.20), (0.03, 0.02, -0.04), (-0.02, 0.03, 0.12), (0.0, 0.0, 0.30)], [0.068, 0.046, 0.044, 0.038], segs=12)
    add_mesh_obj("Central_Gamma_Stalk", bm_g, mat_gamma, smooth=True)

    # 4. Peripheral_Stator_Arm (arcs from F0 a-subunit up outside the F1 head to the OSCP cap!)
    bm_st = bmesh.new()
    st_pts = [
        (0.26, 0.0, -0.22),
        (0.35, 0.0, -0.02),
        (0.37, 0.0, 0.22),
        (0.30, 0.0, 0.42),
        (0.10, 0.0, 0.49),
    ]
    add_smooth_chain(bm_st, st_pts, [0.036, 0.032, 0.032, 0.034, 0.038], segs=10)
    add_mesh_obj("Peripheral_Stator_Arm", bm_st, mat_stator, smooth=True)

    # 5. F1 Catalytic Crown: alternating 3 Alpha (F1_Alpha_1..3) and 3 Beta (F1_Beta_1..3) subunits!
    crown_r = 0.185
    for k in range(6):
        a = k * (2.0 * math.pi / 6.0)
        is_alpha = (k % 2 == 0)
        idx = (k // 2) + 1
        name = f"F1_Alpha_{idx}" if is_alpha else f"F1_Beta_{idx}"
        mat_s = mat_alpha if is_alpha else mat_beta
        bm_s = bmesh.new()
        cx, cy = crown_r * math.cos(a), crown_r * math.sin(a)
        add_smooth_chain(bm_s, [(cx * 0.88, cy * 0.88, 0.14), (cx * 1.08, cy * 1.08, 0.28), (cx * 0.82, cy * 0.82, 0.42)], [0.072, 0.098, 0.072], segs=12)
        add_mesh_obj(name, bm_s, mat_s, smooth=True)

    # 6. OSCP_Crown_Cap locking the peripheral stator onto the top of the F1 head
    bm_o = bmesh.new()
    add_uv_sphere(bm_o, radius=0.095, center=(0.0, 0.0, 0.49), segs=16, rings=10, scale=(1.25, 1.25, 0.65))
    add_mesh_obj("OSCP_Crown_Cap", bm_o, mat_oscp, smooth=True)
    export_glb("atp_synthase.glb")


# ---------------------------------------------------------------------------
# 23. Human Octagonal Nuclear Pore Complex (NPC) (v3 Trio)
#     Local Y axis = pore transport axis (+Y Cytoplasmic Filaments, -Y Nuclear Basket)
#     Child meshes: NPC_Cytoplasmic_Ring, NPC_Inner_Scaffold_Ring, NPC_Nuclear_Ring,
#                   NPC_Cytoplasmic_Filaments, NPC_FG_Channel_Mesh, NPC_Nuclear_Basket
# ---------------------------------------------------------------------------
def build_nuclear_pore_complex():
    reset_scene()
    mat_cyto = make_mat("NPCCytoRing", "#c4b5fd", roughness=0.28, metallic=0.12, emission="#7c3aed", emission_strength=0.34)
    mat_inner = make_mat("NPCInnerScaffold", "#818cf8", roughness=0.30, metallic=0.14, emission="#4338ca", emission_strength=0.34)
    mat_nuc = make_mat("NPCNuclearRing", "#a78bfa", roughness=0.30, metallic=0.12, emission="#6d28d9", emission_strength=0.34)
    mat_fil = make_mat("NPCCytoFilaments", "#5eead4", roughness=0.24, metallic=0.10, emission="#14b8a6", emission_strength=0.52)
    mat_fg = make_mat("NPCFGMesh", "#67e8f9", roughness=0.20, metallic=0.05, emission="#06b6d4", emission_strength=0.45, alpha=0.36)
    mat_bask = make_mat("NPCNuclearBasket", "#f472b6", roughness=0.28, metallic=0.12, emission="#db2777", emission_strength=0.42)

    r_outer = 0.42
    r_inner = 0.28

    # 1. NPC_Cytoplasmic_Ring (8-fold symmetric outer ring at Blender Z = +0.11 -> glTF +Y)
    bm_cr = bmesh.new()
    add_torus(bm_cr, major_r=r_outer, minor_r=0.048, major_segs=32, minor_segs=8, matrix=Matrix.Translation((0, 0, 0.11)))
    for k in range(8):
        a = k * (2.0 * math.pi / 8.0)
        add_icosphere(bm_cr, radius=0.072, center=(r_outer * math.cos(a), r_outer * math.sin(a), 0.12), subdivisions=2)
    add_mesh_obj("NPC_Cytoplasmic_Ring", bm_cr, mat_cyto, smooth=True)

    # 2. NPC_Inner_Scaffold_Ring (8-fold symmetric transmembrane transport core at Z = 0.0)
    bm_ir = bmesh.new()
    add_torus(bm_ir, major_r=r_inner, minor_r=0.056, major_segs=32, minor_segs=10)
    for k in range(8):
        a = k * (2.0 * math.pi / 8.0)
        ca, sa = math.cos(a), math.sin(a)
        add_smooth_chain(bm_ir, [(r_inner * ca, r_inner * sa, 0.0), (r_outer * ca, r_outer * sa, 0.0)], [0.050, 0.046], segs=10)
        add_smooth_chain(bm_ir, [(r_outer * ca, r_outer * sa, -0.11), (r_outer * ca, r_outer * sa, 0.11)], [0.042, 0.042], segs=10)
    add_mesh_obj("NPC_Inner_Scaffold_Ring", bm_ir, mat_inner, smooth=True)

    # 3. NPC_Nuclear_Ring (8-fold symmetric inner ring at Blender Z = -0.11 -> glTF -Y)
    bm_nr = bmesh.new()
    add_torus(bm_nr, major_r=r_outer, minor_r=0.046, major_segs=32, minor_segs=8, matrix=Matrix.Translation((0, 0, -0.11)))
    for k in range(8):
        a = k * (2.0 * math.pi / 8.0)
        add_icosphere(bm_nr, radius=0.068, center=(r_outer * math.cos(a), r_outer * math.sin(a), -0.12), subdivisions=2)
    add_mesh_obj("NPC_Nuclear_Ring", bm_nr, mat_nuc, smooth=True)

    # 4. NPC_Cytoplasmic_Filaments (8 curved cargo-catching filaments radiating upward into +Y cytosol)
    bm_cf = bmesh.new()
    for k in range(8):
        a = k * (2.0 * math.pi / 8.0)
        ca, sa = math.cos(a), math.sin(a)
        pts = [
            (r_outer * ca, r_outer * sa, 0.14),
            ((r_outer + 0.05) * ca, (r_outer + 0.05) * sa, 0.28),
            ((r_outer - 0.04) * ca, (r_outer - 0.04) * sa, 0.43),
        ]
        add_smooth_chain(bm_cf, pts, [0.024, 0.018, 0.014], segs=8)
    add_mesh_obj("NPC_Cytoplasmic_Filaments", bm_cf, mat_fil, smooth=True)

    # 5. NPC_FG_Channel_Mesh (translucent central FG-repeat selective hydrogel sieve)
    bm_fg = bmesh.new()
    for k in range(4):
        a = k * (math.pi / 4.0)
        ca, sa = math.cos(a), math.sin(a)
        add_smooth_chain(bm_fg, [(-0.22 * ca, -0.22 * sa, 0.02), (0.0, 0.0, -0.02), (0.22 * ca, 0.22 * sa, 0.02)], [0.014, 0.018, 0.014], segs=6)
    add_uv_sphere(bm_fg, radius=0.21, center=(0, 0, 0), segs=18, rings=10, scale=(1.0, 1.0, 0.22))
    add_mesh_obj("NPC_FG_Channel_Mesh", bm_fg, mat_fg, smooth=True)

    # 6. NPC_Nuclear_Basket (8 struts converging downward from nuclear ring onto distal terminal ring at Z = -0.50)
    bm_bk = bmesh.new()
    r_distal = 0.21
    for k in range(8):
        a = k * (2.0 * math.pi / 8.0)
        ca, sa = math.cos(a), math.sin(a)
        pts = [
            (r_outer * ca, r_outer * sa, -0.14),
            (0.32 * ca, 0.32 * sa, -0.32),
            (r_distal * ca, r_distal * sa, -0.50),
        ]
        add_smooth_chain(bm_bk, pts, [0.022, 0.018, 0.018], segs=8)
    add_torus(bm_bk, major_r=r_distal, minor_r=0.028, major_segs=24, minor_segs=8, matrix=Matrix.Translation((0, 0, -0.50)))
    add_mesh_obj("NPC_Nuclear_Basket", bm_bk, mat_bask, smooth=True)
    export_glb("nuclear_pore_complex.glb")


def main():
    for old in ("nucleus_lower.glb", "nucleus_lid.glb", "mitochondrion.glb", "virus_particle.glb", "virus_capsid.glb"):
        p = OUT / old
        if p.exists():
            p.unlink()

    build_plasma_membrane_cutaway()
    build_plasma_membrane_shell()
    build_nucleus()
    build_mitochondrion_detailed()
    build_rough_er()
    build_smooth_er()
    build_golgi()
    build_centrosome()
    build_lysosome()
    build_peroxisome()
    build_virus_helical()
    build_virus_polyhedral()
    build_virus_spherical()
    build_virus_complex()
    build_dna_helicase_hexamer()
    build_dna_polymerase_clamp()
    build_atp_energy_star()
    build_dynein_motor()
    build_ribosome_translation()
    build_atp_synthase()
    build_nuclear_pore_complex()
    total_kb = sum(p.stat().st_size for p in OUT.glob("*.glb")) / 1024.0
    print(f"All 23 v3 GLB models built successfully. Total payload: {total_kb:.1f} KB")


if __name__ == "__main__":
    main()
