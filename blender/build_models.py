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
# Precision Structural Biology Sweep & Rod Helpers (sleek, seamless, zero-bloat)
# ---------------------------------------------------------------------------
def _catmull_rom(pts, steps=4):
    vecs = [Vector(p) for p in pts]
    if len(vecs) < 3 or steps <= 1:
        return vecs
    out = []
    n = len(vecs)
    for i in range(n - 1):
        p0 = vecs[max(0, i - 1)]
        p1 = vecs[i]
        p2 = vecs[i + 1]
        p3 = vecs[min(n - 1, i + 2)]
        for s in range(steps):
            t = s / float(steps)
            t2 = t * t
            t3 = t2 * t
            p = 0.5 * (
                (2.0 * p1)
                + (-p0 + p2) * t
                + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * t2
                + (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * t3
            )
            out.append(p)
    out.append(vecs[-1])
    return out


def add_sleek_sweep(bm, points, radii, segs=12, cap=True, oval_ratio=1.0, smooth_steps=1):
    """Seamless parallel-transport lofted tube with zero overlapping-sphere bloat."""
    pts = _catmull_rom(points, steps=smooth_steps) if smooth_steps > 1 else [Vector(p) for p in points]
    n = len(pts)
    if n < 2:
        return
    if isinstance(radii, (int, float)):
        rads = [float(radii)] * n
    elif len(radii) == n:
        rads = [float(r) for r in radii]
    else:
        rads = []
        src_n = len(radii) - 1
        for i in range(n):
            u = (i / float(n - 1)) * src_n
            lo = min(int(math.floor(u)), src_n)
            hi = min(lo + 1, src_n)
            f = u - lo
            rads.append(float(radii[lo]) * (1.0 - f) + float(radii[hi]) * f)

    tangents = []
    for i in range(n):
        if i == 0:
            t = pts[1] - pts[0]
        elif i == n - 1:
            t = pts[-1] - pts[-2]
        else:
            t = pts[i + 1] - pts[i - 1]
        tangents.append(t.normalized() if t.length > 1e-6 else Vector((0, 0, 1)))

    t0 = tangents[0]
    ref = Vector((0, 0, 1)) if abs(t0.z) < 0.9 else Vector((1, 0, 0))
    norm = t0.cross(ref).normalized()
    rings = []
    for i in range(n):
        t = tangents[i]
        if i > 0:
            proj = norm - t * norm.dot(t)
            if proj.length > 1e-6:
                norm = proj.normalized()
        binorm = t.cross(norm).normalized()
        r = rads[i]
        ring = []
        for s in range(segs):
            ang = s * (2.0 * math.pi / segs)
            offset = norm * (math.cos(ang) * r) + binorm * (math.sin(ang) * r * oval_ratio)
            ring.append(bm.verts.new(pts[i] + offset))
        rings.append(ring)

    for i in range(n - 1):
        r0, r1 = rings[i], rings[i + 1]
        for s in range(segs):
            sn = (s + 1) % segs
            bm.faces.new((r0[s], r0[sn], r1[sn], r1[s]))

    if cap:
        tip0 = bm.verts.new(pts[0] - tangents[0] * (rads[0] * 0.55))
        tip1 = bm.verts.new(pts[-1] + tangents[-1] * (rads[-1] * 0.55))
        for s in range(segs):
            sn = (s + 1) % segs
            bm.faces.new((rings[0][sn], rings[0][s], tip0))
            bm.faces.new((rings[-1][s], rings[-1][sn], tip1))


def add_rod(bm, p0, p1, r0, r1=None, segs=10):
    v0, v1 = Vector(p0), Vector(p1)
    dv = v1 - v0
    dist = dv.length
    if dist < 1e-5:
        return
    mid = (v0 + v1) * 0.5
    rot_q = Vector((0, 0, 1)).rotation_difference(dv.normalized())
    m = Matrix.Translation(mid) @ rot_q.to_matrix().to_4x4()
    bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=False,
        segments=segs,
        radius1=r0,
        radius2=r0 if r1 is None else r1,
        depth=dist,
        matrix=m,
    )


# ---------------------------------------------------------------------------
# 1. Plasma Membrane with Sleek Phospholipid Bilayer, Multi-Helix Channels & Receptors
# ---------------------------------------------------------------------------
def build_plasma_membrane_cutaway():
    reset_scene()
    mat_outer = make_mat("MembraneBody", "#1d5c7a", roughness=0.40, metallic=0.06, emission="#0d3144", emission_strength=0.18)
    mat_heads = make_mat("HydrophilicHeads", "#5eead4", roughness=0.24, metallic=0.12, emission="#14b8a6", emission_strength=0.44)
    mat_tails = make_mat("HydrophobicTails", "#fbbf24", roughness=0.34, metallic=0.06, emission="#b45309", emission_strength=0.30)
    mat_chol = make_mat("CholesterolStruts", "#f472b6", roughness=0.30, metallic=0.10, emission="#be185d", emission_strength=0.30)
    mat_channel = make_mat("TransmembraneChannel", "#818cf8", roughness=0.24, metallic=0.16, emission="#4f46e5", emission_strength=0.38)
    mat_receptor = make_mat("GlycoproteinReceptor", "#38bdf8", roughness=0.24, metallic=0.14, emission="#0284c7", emission_strength=0.48)

    # Exact outer/inner bowl radii preserved (5.05 / 4.65)
    bm_bowl = make_shell_bowl(radius_out=5.05, radius_in=4.65, z_cut=0.14, segs=64, rings=22, invert=False)
    add_mesh_obj("PlasmaMembraneBowl", bm_bowl, mat_outer)

    bm_heads = bmesh.new()
    bm_tails = bmesh.new()
    bm_chol = bmesh.new()

    num_lipids = 104
    z_rim = 0.16
    for i in range(num_lipids):
        a = 2.0 * math.pi * i / num_lipids
        if any(abs((a - ca + math.pi) % (2 * math.pi) - math.pi) < 0.085 for ca in (-1.25, 0.45, 2.35)):
            continue
        ca, sa = math.cos(a), math.sin(a)
        # Sleek smaller hydrophilic phosphate heads (0.044 vs old 0.068)
        for z_off in (0.0, 0.095):
            add_icosphere(bm_heads, radius=0.044, center=(5.04 * ca, 5.04 * sa, z_rim + z_off), subdivisions=1)
            add_icosphere(bm_heads, radius=0.044, center=(4.66 * ca, 4.66 * sa, z_rim + z_off), subdivisions=1)

        # Delicate wavy twin hydrophobic fatty-acid tails pointing inward
        for side_r, dir_r in ((4.99, -1.0), (4.71, 1.0)):
            for t_off in (-0.020, 0.020):
                a_t = a + t_off * 0.26
                ct, st = math.cos(a_t), math.sin(a_t)
                r0 = side_r
                r1 = side_r + dir_r * 0.055
                r2 = side_r + dir_r * 0.118
                pts = [
                    (r0 * ct, r0 * st, z_rim + 0.048),
                    (r1 * ct + (-st) * 0.016, r1 * st + ct * 0.016, z_rim + 0.036),
                    (r2 * ct, r2 * st, z_rim + 0.048),
                ]
                add_sleek_sweep(bm_tails, pts, 0.0095, segs=6, cap=False)

        # Refined cholesterol steroid ring struts wedged between tails
        if i % 6 == 0:
            r_mid = 4.85
            m = Matrix.Translation((r_mid * ca, r_mid * sa, z_rim + 0.048)) @ Euler((0, 0, a), "XYZ").to_matrix().to_4x4()
            bmesh.ops.create_cube(bm_chol, size=0.065, matrix=m @ Matrix.Diagonal((1.35, 0.34, 0.95, 1.0)))

    add_mesh_obj("HydrophilicPhosphateHeads", bm_heads, mat_heads)
    add_mesh_obj("HydrophobicFattyAcidTails", bm_tails, mat_tails)
    add_mesh_obj("CholesterolMolecules", bm_chol, mat_chol)

    # Multi-helix Transmembrane Protein Channels with clear open central pore
    bm_chan = bmesh.new()
    for a in (-1.25, 0.45, 2.35):
        pos = Vector((4.85 * math.cos(a), 4.85 * math.sin(a), z_rim + 0.05))
        normal = Vector((math.cos(a), math.sin(a), 0.0)).normalized()
        rot_q = Vector((0, 0, 1)).rotation_difference(normal)
        m = Matrix.Translation(pos) @ rot_q.to_matrix().to_4x4()
        for k in range(6):
            ka = 2.0 * math.pi * k / 6.0
            pillar_m = m @ Matrix.Translation((0.155 * math.cos(ka), 0.155 * math.sin(ka), 0.0))
            bmesh.ops.create_cone(bm_chan, cap_ends=True, cap_tris=False, segments=10, radius1=0.036, radius2=0.036, depth=0.62, matrix=pillar_m)
        add_torus(bm_chan, major_r=0.165, minor_r=0.022, major_segs=20, minor_segs=8, matrix=m @ Matrix.Translation((0, 0, 0.28)))
        add_torus(bm_chan, major_r=0.165, minor_r=0.022, major_segs=20, minor_segs=8, matrix=m @ Matrix.Translation((0, 0, -0.28)))
    add_mesh_obj("TransmembraneChannels", bm_chan, mat_channel)

    # Sleek branched Y-shaped Glycoprotein Receptors with carbohydrate tips
    bm_rec = bmesh.new()
    for a, elev, scale_r in ((0.0, 0.02, 1.35), (-0.85, 0.02, 1.0), (1.45, -0.04, 0.95), (3.1, -0.05, 0.95)):
        r = 5.06
        pos = Vector((r * math.cos(elev) * math.cos(a), r * math.cos(elev) * math.sin(a), r * math.sin(elev) + 0.14))
        normal = Vector((math.cos(a), math.sin(a), 0.08)).normalized()
        rot_q = Vector((0, 0, 1)).rotation_difference(normal)
        m = Matrix.Translation(pos) @ rot_q.to_matrix().to_4x4()
        bmesh.ops.create_cone(bm_rec, cap_ends=True, cap_tris=False, segments=10, radius1=0.028 * scale_r, radius2=0.034 * scale_r, depth=0.34 * scale_r, matrix=m @ Matrix.Translation((0, 0, 0.15 * scale_r)))
        for sign in (-1, 1):
            arm_m = m @ Matrix.Translation((0, 0, 0.30 * scale_r)) @ Euler((0, sign * 0.50, 0), "XYZ").to_matrix().to_4x4()
            bmesh.ops.create_cone(bm_rec, cap_ends=True, cap_tris=False, segments=10, radius1=0.022 * scale_r, radius2=0.018 * scale_r, depth=0.25 * scale_r, matrix=arm_m @ Matrix.Translation((0, 0, 0.125 * scale_r)))
            tip = (arm_m @ Vector((0, 0, 0.255 * scale_r)))
            add_icosphere(bm_rec, radius=0.032 * scale_r, center=tip, subdivisions=1)
    add_mesh_obj("GlycoproteinReceptors", bm_rec, mat_receptor)

    export_glb("plasma_membrane_cutaway.glb")


# ---------------------------------------------------------------------------
# 2. Plasma Membrane Translucent Upper Dome
# ---------------------------------------------------------------------------
def build_plasma_membrane_shell():
    reset_scene()
    mat_dome = make_mat("MembraneDome", "#38bdf8", roughness=0.20, metallic=0.05, emission="#0c4a6e", emission_strength=0.14, alpha=0.22)
    bm = make_shell_bowl(radius_out=5.06, radius_in=4.98, z_cut=0.14, segs=48, rings=16, invert=True)
    add_mesh_obj("PlasmaMembraneDome", bm, mat_dome)
    export_glb("plasma_membrane_shell.glb")


# ---------------------------------------------------------------------------
# 3 & 4. Continuous Transparent-on-Approach Nuclear Envelope + Fine Interior
# ---------------------------------------------------------------------------
def build_nucleus():
    reset_scene()
    mat_env = make_mat("NuclearEnvelope", "#6d5bd0", roughness=0.30, metallic=0.08, emission="#3b2c91", emission_strength=0.30, alpha=0.92)
    mat_pore = make_mat("NuclearPoreComplex", "#ddd6fe", roughness=0.24, metallic=0.14, emission="#a78bfa", emission_strength=0.44, alpha=0.98)

    # Exact 1.68 radius preserved
    bm_env = bmesh.new()
    bmesh.ops.create_uvsphere(bm_env, u_segments=44, v_segments=26, radius=1.68)
    add_mesh_obj("NuclearEnvelopeOuter", bm_env, mat_env)

    # Sleek, low-profile octagonal pore collars so v4 8-fold NPC models mount cleanly without double-thick clashing
    bm_pores = bmesh.new()
    golden = math.pi * (3.0 - math.sqrt(5.0))
    n_pores = 38
    for i in range(n_pores):
        y = 1.0 - (i / float(n_pores - 1)) * 2.0
        r_xy = math.sqrt(max(0.0, 1.0 - y * y))
        theta = golden * i
        normal = Vector((math.cos(theta) * r_xy, math.sin(theta) * r_xy, y)).normalized()
        pos = normal * 1.685
        rot_q = Vector((0, 0, 1)).rotation_difference(normal)
        m = Matrix.Translation(pos) @ rot_q.to_matrix().to_4x4()
        add_torus(bm_pores, major_r=0.115, minor_r=0.018, major_segs=8, minor_segs=6, matrix=m)
    m_dock = Matrix.Translation((1.69, 0.0, 0.0)) @ Vector((0, 0, 1)).rotation_difference(Vector((1, 0, 0))).to_matrix().to_4x4()
    add_torus(bm_pores, major_r=0.140, minor_r=0.022, major_segs=8, minor_segs=6, matrix=m_dock)
    add_mesh_obj("NuclearPoreComplexes", bm_pores, mat_pore)
    export_glb("nucleus_envelope.glb")

    # Nuclear Interior: Sculpted Nucleolus, sleek Heterochromatin plaques, delicate coiled Euchromatin threads
    reset_scene()
    mat_nucleolus = make_mat("Nucleolus", "#f472b6", roughness=0.30, metallic=0.06, emission="#db2777", emission_strength=0.45)
    mat_hetero = make_mat("Heterochromatin", "#7c3aed", roughness=0.42, metallic=0.04, emission="#4c1d95", emission_strength=0.25)
    mat_eu = make_mat("Euchromatin", "#c4b5fd", roughness=0.34, metallic=0.06, emission="#8b5cf6", emission_strength=0.34)

    bm_nuc = bmesh.new()
    add_icosphere(bm_nuc, radius=0.36, center=(-0.48, 0.42, -0.32), subdivisions=3)
    for dx, dy, dz, r_f in ((0.18, 0.14, 0.10, 0.14), (-0.16, -0.12, 0.14, 0.13), (0.08, -0.18, -0.12, 0.12)):
        add_icosphere(bm_nuc, radius=r_f, center=(-0.48 + dx, 0.42 + dy, -0.32 + dz), subdivisions=2)
    add_mesh_obj("Nucleolus", bm_nuc, mat_nucleolus)

    bm_het = bmesh.new()
    for a in (0.6, 1.8, 3.0, 4.2, 5.4):
        cx, cy = 1.32 * math.cos(a), 1.32 * math.sin(a)
        add_icosphere(bm_het, radius=0.16, center=(cx, cy, -0.45), subdivisions=2, scale=(1.25, 0.65, 0.42))
        add_icosphere(bm_het, radius=0.13, center=(cx * 0.94, cy * 0.94, 0.48), subdivisions=2, scale=(1.15, 0.60, 0.38))
    add_mesh_obj("HeterochromatinClumps", bm_het, mat_hetero)

    # Fine delicate coiled euchromatin chromatin threads (r = 0.012 vs old 0.028!)
    bm_eu = bmesh.new()
    for s in range(6):
        pts = []
        base_a = s * (2.0 * math.pi / 6.0)
        for k in range(36):
            t = k / 35.0
            ang = base_a + t * 3.8
            rad = 0.64 + 0.48 * math.sin(t * math.pi) + 0.04 * math.cos(t * 14.0)
            z = -0.78 + 1.38 * t + 0.12 * math.sin(t * 9.0 + s)
            pts.append((rad * math.cos(ang), rad * math.sin(ang), z))
        add_sleek_sweep(bm_eu, pts, 0.012, segs=8, cap=True)
    add_mesh_obj("EuchromatinFibres", bm_eu, mat_eu)
    export_glb("nucleus_interior.glb")


# ---------------------------------------------------------------------------
# 5. High-Detail Living Mitochondrion (Thin Cutaway Walls, Crisp Cristae, Fine mtDNA)
# ---------------------------------------------------------------------------
def build_mitochondrion_detailed():
    reset_scene()
    mat_outer = make_mat("MitoOuter", "#c2410c", roughness=0.32, metallic=0.08, emission="#7c2d12", emission_strength=0.22)
    mat_inner = make_mat("MitoInnerCristae", "#f59e0b", roughness=0.26, metallic=0.10, emission="#d97706", emission_strength=0.38)
    mat_matrix = make_mat("MitoMatrix", "#fbbf24", roughness=0.40, metallic=0.04, emission="#92400e", emission_strength=0.24)
    mat_mtdna = make_mat("MitoDNA", "#63d2c6", roughness=0.22, metallic=0.14, emission="#14b8a6", emission_strength=0.60)
    mat_mribo = make_mat("Mitoribosomes", "#fef08a", roughness=0.28, metallic=0.08, emission="#eab308", emission_strength=0.45)

    # Exact outer capsule dimensions preserved (length=1.65, rad=0.52) with crisp thinner wall (0.032 vs 0.065)
    bm_out = bmesh.new()
    segs_u, segs_v = 44, 22
    length, rad = 1.65, 0.52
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
    bmesh.ops.solidify(bm_out, geom=bm_out.faces[:] + bm_out.edges[:] + bm_out.verts[:], thickness=0.032)
    add_mesh_obj("MitoOuterMembrane", bm_out, mat_outer)

    # Sleek lower matrix floor leaving deep visible intermembrane space around cristae
    bm_mat = bmesh.new()
    add_uv_sphere(bm_mat, radius=0.36, center=(0, 0.10, -0.13), segs=24, rings=12, scale=(1.86, 0.86, 0.36))
    add_mesh_obj("MitoMatrix", bm_mat, mat_matrix)

    # Sleek thin serpentine inner membrane cristae lamellae (half the old tube bloat!)
    bm_cr = bmesh.new()
    for z_layer in (-0.05, 0.06):
        pts = []
        folds = 11
        for k in range(folds * 12 + 1):
            t = k / float(folds * 12)
            x = (t * 2.0 - 1.0) * 0.67
            env = math.sqrt(max(0.04, 1.0 - ((t * 2.0 - 1.0) ** 2)))
            y = 0.10 + math.sin(t * folds * math.pi) * 0.31 * env
            z = z_layer + 0.022 * math.cos(t * folds * math.pi)
            pts.append((x, y, z))
        add_sleek_sweep(bm_cr, pts, 0.021, segs=10, cap=True, oval_ratio=0.62)
    add_mesh_obj("MitoInnerCristae", bm_cr, mat_inner)

    # Delicate circular mitochondrial DNA (mtDNA) double-rings
    bm_dna = bmesh.new()
    for pos, rot, mr in (((-0.26, 0.08, 0.13), (0.25, 0.18, 0), 0.095), ((0.28, 0.12, 0.13), (-0.2, 0.25, 0), 0.085)):
        m = Matrix.Translation(pos) @ Euler(rot, "XYZ").to_matrix().to_4x4()
        add_torus(bm_dna, major_r=mr, minor_r=0.0085, major_segs=26, minor_segs=8, matrix=m)
        add_torus(bm_dna, major_r=mr * 0.84, minor_r=0.0065, major_segs=24, minor_segs=6, matrix=m @ Matrix.Translation((0, 0, 0.006)))
    add_mesh_obj("MitoCircularDNA", bm_dna, mat_mtdna)

    # Crisp tiny mitoribosomes dotted inside matrix
    bm_mr = bmesh.new()
    for mx, my, mz in ((-0.44, 0.12, 0.11), (-0.12, 0.20, 0.13), (0.08, -0.02, 0.12), (0.44, 0.08, 0.11), (-0.18, -0.04, 0.11), (0.20, 0.24, 0.12), (0.02, 0.14, 0.12), (-0.34, 0.18, 0.11)):
        add_icosphere(bm_mr, radius=0.015, center=(mx, my, mz), subdivisions=1)
    add_mesh_obj("Mitoribosomes", bm_mr, mat_mribo)
    export_glb("mitochondrion_detailed.glb")


# ---------------------------------------------------------------------------
# 6-11. Sleek Rough ER, Smooth ER, Golgi, 9-Triplet Centrosome, Lysosome, Peroxisome
# ---------------------------------------------------------------------------
def build_rough_er():
    reset_scene()
    mat_er = make_mat("RoughERCisternae", "#2d9cdb", roughness=0.34, metallic=0.06, emission="#0c4a6e", emission_strength=0.22)
    mat_rib = make_mat("BoundRibosomes", "#facc15", roughness=0.28, metallic=0.10, emission="#ca8a04", emission_strength=0.36)
    bm_er = bmesh.new()
    bm_rib = bmesh.new()
    layers = [
        (2.02, 0.62, -1.35, 1.30, -0.08),
        (2.34, 0.56, -1.15, 1.15, -0.14),
        (2.66, 0.48, -0.92, 0.96, -0.20),
    ]
    for layer_idx, (rad, height, a0, a1, z_mid) in enumerate(layers):
        segs_a, segs_z = 34, 10
        grid = []
        for i in range(segs_a + 1):
            u = i / segs_a
            ang = a0 + (a1 - a0) * u
            wobble = 0.065 * math.sin(u * math.pi * 5.0 + layer_idx)
            col = []
            for j in range(segs_z + 1):
                v = j / segs_z
                z = z_mid + (v - 0.5) * height + 0.045 * math.sin(u * math.pi * 3.0)
                r = rad + wobble + 0.032 * math.sin(v * math.pi)
                col.append(bm_er.verts.new((r * math.cos(ang), r * math.sin(ang), z)))
            grid.append(col)
            if i % 2 == 1:
                for rz_t in (0.20, 0.44, 0.68, 0.88):
                    zr = z_mid + (rz_t - 0.5) * height
                    rr = rad + wobble + 0.056
                    add_icosphere(bm_rib, radius=0.020, center=(rr * math.cos(ang), rr * math.sin(ang), zr), subdivisions=1)
        for i in range(segs_a):
            for j in range(segs_z):
                bm_er.faces.new((grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1]))
    # Half the old sheet thickness (0.040 vs 0.085) for razor-crisp cisternal lamellae
    bmesh.ops.solidify(bm_er, geom=bm_er.faces[:] + bm_er.edges[:] + bm_er.verts[:], thickness=0.040)
    add_mesh_obj("RoughERSheets", bm_er, mat_er)
    add_mesh_obj("RoughERRibosomes", bm_rib, mat_rib)
    export_glb("rough_er.glb")


def build_smooth_er():
    reset_scene()
    mat_ser = make_mat("SmoothER", "#38bdf8", roughness=0.30, metallic=0.08, emission="#0284c7", emission_strength=0.26)
    bm = bmesh.new()
    branches = [
        [(0.0, 0.0, 0.0), (0.35, 0.15, 0.08), (0.72, 0.05, -0.04), (1.05, 0.25, 0.06)],
        [(0.35, 0.15, 0.08), (0.50, 0.52, 0.18), (0.85, 0.68, 0.05)],
        [(0.35, 0.15, 0.08), (0.48, -0.32, -0.10), (0.90, -0.45, -0.02)],
        [(0.72, 0.05, -0.04), (0.82, 0.36, 0.04), (0.85, 0.68, 0.05)],
        [(0.72, 0.05, -0.04), (0.84, -0.22, -0.04), (0.90, -0.45, -0.02)],
        [(0.0, 0.0, 0.0), (-0.18, 0.42, -0.06), (0.18, 0.68, 0.08), (0.50, 0.52, 0.18)],
        [(0.0, 0.0, 0.0), (-0.15, -0.38, 0.05), (0.22, -0.60, -0.08), (0.48, -0.32, -0.10)],
        [(0.50, 0.52, 0.18), (0.44, 0.72, 0.24), (0.42, 0.88, 0.30)],
        [(0.90, -0.45, -0.02), (1.06, -0.40, 0.08), (1.20, -0.32, 0.16)],
        [(0.18, 0.68, 0.08), (0.52, 0.76, 0.14), (0.85, 0.68, 0.05)],
        [(0.22, -0.60, -0.08), (0.58, -0.56, -0.06), (0.90, -0.45, -0.02)],
    ]
    for pts in branches:
        add_sleek_sweep(bm, pts, 0.040, segs=12, cap=True, smooth_steps=3)
    add_mesh_obj("SmoothERTubules", bm, mat_ser)
    export_glb("smooth_er.glb")


def build_golgi():
    reset_scene()
    mat_golgi = make_mat("GolgiCisternae", "#f4a261", roughness=0.30, metallic=0.08, emission="#9a3412", emission_strength=0.24)
    mat_ves = make_mat("SecretoryVesicles", "#fdba74", roughness=0.24, metallic=0.10, emission="#ea580c", emission_strength=0.36)
    bm_g = bmesh.new()
    # 6 thin, gracefully curved flattened cisternae pancakes with subtle bulbous budding rims
    for s in range(6):
        y_off = (s - 2.5) * 0.18
        arc_len = 1.32 - abs(s - 2.5) * 0.14
        curve = 0.28 + s * 0.035
        pts, rads = [], []
        for k in range(23):
            u = k / 22.0
            v = u * 2.0 - 1.0
            pts.append((v * arc_len * 0.56, y_off + curve * (1.0 - v * v), 0.04 * math.sin(v * math.pi)))
            rads.append(0.032 + 0.026 * (abs(v) ** 3))
        add_sleek_sweep(bm_g, pts, rads, segs=14, cap=True, oval_ratio=0.52)
    add_mesh_obj("GolgiStack", bm_g, mat_golgi)
    bm_v = bmesh.new()
    for vx, vy, vz, vr in ((0.84, 0.06, 0.08, 0.062), (0.96, 0.34, -0.05, 0.054), (-0.82, 0.14, 0.06, 0.060),
                           (-0.74, -0.26, -0.04, 0.050), (0.32, 0.82, 0.12, 0.068), (-0.24, 0.88, -0.06, 0.056),
                           (0.08, 1.08, 0.04, 0.064), (0.64, -0.34, 0.05, 0.048)):
        add_icosphere(bm_v, radius=vr, center=(vx, vy, vz), subdivisions=2)
    add_mesh_obj("GolgiVesicles", bm_v, mat_ves)
    export_glb("golgi_apparatus.glb")


def build_centrosome():
    reset_scene()
    mat_cen = make_mat("CentrioleBlades", "#4ade80", roughness=0.26, metallic=0.16, emission="#15803d", emission_strength=0.34)
    bm = bmesh.new()

    def add_centriole(center, rot_euler):
        base_m = Matrix.Translation(center) @ Euler(rot_euler, "XYZ").to_matrix().to_4x4()
        # Delicate central cartwheel hub + 9 radial spokes at top/mid/bottom
        bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=10, radius1=0.022, radius2=0.022, depth=0.56, matrix=base_m)
        for i in range(9):
            a = 2.0 * math.pi * i / 9.0
            # Sleek 9-fold triplet blades (3 ultra-crisp slender microtubules per triplet!)
            for t in (-1, 0, 1):
                r = 0.215 + t * 0.030
                ang = a + t * 0.105
                p0 = base_m @ Vector((r * math.cos(ang), r * math.sin(ang), -0.31))
                p1 = base_m @ Vector((r * math.cos(ang), r * math.sin(ang), 0.31))
                add_rod(bm, p0, p1, 0.0135, 0.0135, segs=8)
            for zs in (-0.22, 0.0, 0.22):
                p_hub = base_m @ Vector((0.0, 0.0, zs))
                p_rim = base_m @ Vector((0.185 * math.cos(a), 0.185 * math.sin(a), zs))
                add_rod(bm, p_hub, p_rim, 0.0065, 0.0065, segs=6)

    add_centriole((-0.25, 0.0, 0.0), (0.0, 0.0, 0.0))
    add_centriole((0.28, 0.10, 0.04), (math.pi / 2.0, 0.25, 0.4))
    add_mesh_obj("CentrosomePair", bm, mat_cen)
    export_glb("centrosome.glb")


def build_lysosome():
    reset_scene()
    mat_body = make_mat("LysosomeBody", "#fb7185", roughness=0.32, metallic=0.08, emission="#9f1239", emission_strength=0.26)
    mat_band = make_mat("LysosomeBand", "#fda4af", roughness=0.24, metallic=0.14, emission="#e11d48", emission_strength=0.38)
    # Sleek thin-walled cutaway sphere revealing acidic hydrolytic enzyme granules inside
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=28, v_segments=18, radius=0.30)
    to_del = [f for f in bm.faces if f.calc_center_median().y < -0.14 and f.calc_center_median().z > -0.10]
    bmesh.ops.delete(bm, geom=to_del, context="FACES")
    bmesh.ops.solidify(bm, geom=bm.faces[:] + bm.edges[:] + bm.verts[:], thickness=0.022)
    add_mesh_obj("LysosomeSphere", bm, mat_body)

    bm_b = bmesh.new()
    # Delicate hydrolytic enzyme granules inside the lumen + sleek V-ATPase proton-pump rim studs
    for gx, gy, gz, gr in ((0.0, -0.02, 0.04, 0.036), (-0.10, -0.05, -0.04, 0.030), (0.11, -0.04, -0.02, 0.032),
                           (0.04, 0.06, 0.11, 0.028), (-0.08, 0.05, 0.09, 0.026), (0.02, -0.08, -0.11, 0.028)):
        add_icosphere(bm_b, radius=gr, center=(gx, gy, gz), subdivisions=2)
    add_torus(bm_b, major_r=0.302, minor_r=0.013, major_segs=28, minor_segs=8)
    for k in range(8):
        ang = k * (math.pi / 4.0)
        add_rod(bm_b, (0.285 * math.cos(ang), 0.285 * math.sin(ang), 0.0), (0.335 * math.cos(ang), 0.335 * math.sin(ang), 0.0), 0.011, 0.015, segs=8)
    add_mesh_obj("LysosomeStuds", bm_b, mat_band)
    export_glb("lysosome.glb")


def build_peroxisome():
    reset_scene()
    mat_core = make_mat("PeroxisomeCrystal", "#2dd4bf", roughness=0.18, metallic=0.22, emission="#0f766e", emission_strength=0.44)
    mat_ring = make_mat("PeroxisomeRing", "#99f6e4", roughness=0.26, metallic=0.12, emission="#14b8a6", emission_strength=0.28, alpha=0.36)
    # Razor-sharp geometric catalase crystalline core (octahedral + intersecting prismatic crystal)
    bm_c = bmesh.new()
    bmesh.ops.create_icosphere(bm_c, subdivisions=1, radius=0.175)
    for rot in ((0.4, 0.3, 0.2), (-0.5, 0.8, 0.1)):
        m = Euler(rot, "XYZ").to_matrix().to_4x4() @ Matrix.Diagonal((1.45, 0.55, 0.55, 1.0))
        bmesh.ops.create_cube(bm_c, size=0.19, matrix=m)
    add_mesh_obj("PeroxisomeCrystalCore", bm_c, mat_core, smooth=False)

    # Translucent thin cutaway membrane shell + razor-slim hexagonal enzymatic rings
    bm_r = bmesh.new()
    bmesh.ops.create_uvsphere(bm_r, u_segments=26, v_segments=16, radius=0.29)
    to_del = [f for f in bm_r.faces if f.calc_center_median().y < -0.15]
    bmesh.ops.delete(bm_r, geom=to_del, context="FACES")
    bmesh.ops.solidify(bm_r, geom=bm_r.faces[:] + bm_r.edges[:] + bm_r.verts[:], thickness=0.016)
    add_torus(bm_r, major_r=0.295, minor_r=0.011, major_segs=6, minor_segs=8, matrix=Euler((0.45, 0.35, 0), "XYZ").to_matrix().to_4x4())
    add_torus(bm_r, major_r=0.295, minor_r=0.011, major_segs=6, minor_segs=8, matrix=Euler((-0.45, 0.35, 1.05), "XYZ").to_matrix().to_4x4())
    add_mesh_obj("PeroxisomeHexRings", bm_r, mat_ring, smooth=True)
    export_glb("peroxisome.glb")


# ---------------------------------------------------------------------------
# 12. Helical Virus (Tobacco Mosaic Virus — crisp spiral capsomeres + fine RNA)
# ---------------------------------------------------------------------------
def build_virus_helical():
    reset_scene()
    mat_cap = make_mat("HelicalCapsid", "#f59e0b", roughness=0.30, metallic=0.10, emission="#b45309", emission_strength=0.28)
    mat_rna = make_mat("HelicalRNA", "#fde047", roughness=0.20, metallic=0.14, emission="#eab308", emission_strength=0.68)

    # Sleek, crisp wedge-like protein capsomeres arranged in a tight 7-turn spiral around a hollow central channel
    bm_c = bmesh.new()
    turns = 7
    per_turn = 16
    for i in range(turns * per_turn):
        t = i / float(per_turn)
        a = t * 2.0 * math.pi
        z = -0.35 + t * 0.072
        r = 0.225
        pos = Vector((r * math.cos(a), r * math.sin(a), z))
        m = Matrix.Translation(pos) @ Euler((0, 0, a), "XYZ").to_matrix().to_4x4() @ Matrix.Diagonal((1.55, 0.62, 0.56, 1.0))
        bmesh.ops.create_icosphere(bm_c, subdivisions=1, radius=0.044, matrix=m)
    add_mesh_obj("HelicalCapsidSubunits", bm_c, mat_cap)

    # Delicate exposed golden spiral RNA strand emerging cleanly from the hollow core
    bm_r = bmesh.new()
    pts = []
    for k in range(84):
        t = k / 83.0
        a = t * 2.0 * math.pi * 5.0
        z = -0.28 + t * 0.86
        r = 0.115
        pts.append((r * math.cos(a), r * math.sin(a), z))
    add_sleek_sweep(bm_r, pts, 0.011, segs=8, cap=True)
    add_mesh_obj("HelicalRNACore", bm_r, mat_rna)
    export_glb("virus_helical.glb")


# ---------------------------------------------------------------------------
# 13 & 16. Polyhedral Virus (Adenovirus — crisp icosahedron + slender spikes + DNA)
# ---------------------------------------------------------------------------
def build_virus_polyhedral():
    reset_scene()
    mat_cap = make_mat("PolyhedralCapsid", "#4ade80", roughness=0.28, metallic=0.14, emission="#15803d", emission_strength=0.32)
    mat_spike = make_mat("PolyhedralFibreSpikes", "#bef264", roughness=0.22, metallic=0.16, emission="#65a30d", emission_strength=0.46)
    mat_dna = make_mat("PolyhedralDNA", "#fbbf24", roughness=0.22, metallic=0.10, emission="#d97706", emission_strength=0.68)

    # Crisp 20-faced icosahedral capsid with 1 front cutaway facet revealing internal coiled DNA
    bm_c = bmesh.new()
    bmesh.ops.create_icosphere(bm_c, subdivisions=1, radius=0.30)
    verts_12 = [v.co.copy() for v in bm_c.verts]
    front_faces = sorted(bm_c.faces, key=lambda f: f.calc_center_median().y)[:1]
    bmesh.ops.delete(bm_c, geom=front_faces, context="FACES")
    bmesh.ops.solidify(bm_c, geom=bm_c.faces[:] + bm_c.edges[:] + bm_c.verts[:], thickness=0.018)
    add_mesh_obj("IcosahedralCapsid", bm_c, mat_cap, smooth=False)

    # 12 Adenovirus penton base collars + razor-slender fibre shafts + compact trimeric knobs
    bm_s = bmesh.new()
    for vco in verts_12:
        normal = vco.normalized()
        rot_q = Vector((0, 0, 1)).rotation_difference(normal)
        m = Matrix.Translation(normal * 0.295) @ rot_q.to_matrix().to_4x4()
        add_torus(bm_s, major_r=0.032, minor_r=0.010, major_segs=10, minor_segs=6, matrix=m)
        bmesh.ops.create_cone(bm_s, cap_ends=True, cap_tris=False, segments=8, radius1=0.009, radius2=0.008, depth=0.185, matrix=m @ Matrix.Translation((0, 0, 0.092)))
        bmesh.ops.create_icosphere(bm_s, subdivisions=1, radius=0.027, matrix=m @ Matrix.Translation((0, 0, 0.19)))
    add_mesh_obj("AdenovirusSpikes", bm_s, mat_spike)

    # Delicate coiled internal DNA core visible through the cutaway facet
    bm_d = bmesh.new()
    pts = []
    for k in range(52):
        t = k / 51.0
        a = t * 2.0 * math.pi * 3.6
        r = 0.13 * math.sin(t * math.pi)
        pts.append((r * math.cos(a), -0.05 + r * math.sin(a) * 0.75, (t - 0.5) * 0.28))
    add_sleek_sweep(bm_d, pts, 0.011, segs=8, cap=True)
    add_mesh_obj("AdenovirusDNA", bm_d, mat_dna)
    export_glb("virus_polyhedral.glb")

    # Bare Adenovirus capsid (post-endosomal-escape)
    reset_scene()
    mat_cap2 = make_mat("AdenoCapsidBare", "#4ade80", roughness=0.26, metallic=0.16, emission="#16a34a", emission_strength=0.40)
    mat_dna2 = make_mat("AdenoDNAGlow", "#fde047", roughness=0.20, metallic=0.10, emission="#eab308", emission_strength=0.75)
    bm_b = bmesh.new()
    bmesh.ops.create_icosphere(bm_b, subdivisions=1, radius=0.26)
    add_mesh_obj("AdenoBareCapsid", bm_b, mat_cap2, smooth=False)
    bm_g = bmesh.new()
    add_icosphere(bm_g, radius=0.14, subdivisions=2)
    add_mesh_obj("AdenoCoreGlow", bm_g, mat_dna2)
    export_glb("virus_capsid_adeno.glb")


# ---------------------------------------------------------------------------
# 14. Spherical Enveloped Virus (Sleek thin envelope, trimeric spikes, fine RNA)
# ---------------------------------------------------------------------------
def build_virus_spherical():
    reset_scene()
    mat_env = make_mat("SphericalEnvelope", "#38bdf8", roughness=0.30, metallic=0.10, emission="#0369a1", emission_strength=0.32)
    mat_spike = make_mat("SphericalSpikes", "#fb7185", roughness=0.24, metallic=0.14, emission="#e11d48", emission_strength=0.48)
    mat_rna = make_mat("SphericalHelicalRNA", "#fde047", roughness=0.22, metallic=0.08, emission="#eab308", emission_strength=0.70)

    # Thin-walled lipid envelope cutaway (thickness=0.018 vs old 0.035)
    bm_e = bmesh.new()
    bmesh.ops.create_uvsphere(bm_e, u_segments=32, v_segments=20, radius=0.28)
    to_del = [f for f in bm_e.faces if f.calc_center_median().y < -0.16]
    bmesh.ops.delete(bm_e, geom=to_del, context="FACES")
    bmesh.ops.solidify(bm_e, geom=bm_e.faces[:] + bm_e.edges[:] + bm_e.verts[:], thickness=0.018)
    add_mesh_obj("SphericalEnvelopeShell", bm_e, mat_env)

    # 26 sleek trimeric glycoprotein spikes (slender stalks + compact 3-lobe trimeric heads)
    bm_s = bmesh.new()
    n_spikes = 28
    golden = math.pi * (3.0 - math.sqrt(5.0))
    for i in range(n_spikes):
        y = 1.0 - (i / float(n_spikes - 1)) * 2.0
        r_xy = math.sqrt(max(0.0, 1.0 - y * y))
        theta = golden * i
        normal = Vector((math.cos(theta) * r_xy, math.sin(theta) * r_xy, y)).normalized()
        if normal.y < -0.60:
            continue
        rot_q = Vector((0, 0, 1)).rotation_difference(normal)
        m = Matrix.Translation(normal * 0.28) @ rot_q.to_matrix().to_4x4()
        bmesh.ops.create_cone(bm_s, cap_ends=True, cap_tris=False, segments=8, radius1=0.0085, radius2=0.014, depth=0.14, matrix=m @ Matrix.Translation((0, 0, 0.065)))
        for k in range(3):
            a = 2.0 * math.pi * k / 3.0
            bmesh.ops.create_icosphere(bm_s, subdivisions=1, radius=0.020, matrix=m @ Matrix.Translation((0.018 * math.cos(a), 0.018 * math.sin(a), 0.142)))
    add_mesh_obj("SphericalGlycoproteinSpikes", bm_s, mat_spike)

    # Delicate coiled helical nucleocapsid RNA + fine N-protein beads inside cutaway
    bm_r = bmesh.new()
    pts = []
    for k in range(64):
        t = k / 63.0
        a = t * 2.0 * math.pi * 4.2
        r = 0.14 * math.sin(t * math.pi)
        pts.append((r * math.cos(a), r * math.sin(a) * 0.65, (t - 0.5) * 0.36))
    add_sleek_sweep(bm_r, pts, 0.011, segs=8, cap=True)
    for k in range(4, len(pts) - 4, 5):
        add_icosphere(bm_r, radius=0.017, center=pts[k], subdivisions=1)
    add_mesh_obj("InternalHelicalRNA", bm_r, mat_rna)
    export_glb("virus_spherical.glb")


# ---------------------------------------------------------------------------
# 15. Complex Virus (Bacteriophage — sharp head, finely ribbed sheath, slender legs)
# ---------------------------------------------------------------------------
def build_virus_complex():
    reset_scene()
    mat_head = make_mat("PhageHead", "#fb7185", roughness=0.26, metallic=0.18, emission="#be123c", emission_strength=0.36)
    mat_sheath = make_mat("PhageTailSheath", "#f97316", roughness=0.28, metallic=0.16, emission="#c2410c", emission_strength=0.32)
    mat_legs = make_mat("PhageTailFibres", "#fda4af", roughness=0.24, metallic=0.20, emission="#9f1239", emission_strength=0.28)
    mat_dna = make_mat("PhageDNA", "#fde047", roughness=0.20, metallic=0.10, emission="#eab308", emission_strength=0.70)

    # Razor-sharp elongated icosahedral DNA Head at top (z = +0.34)
    bm_h = bmesh.new()
    m_head = Matrix.Translation((0, 0, 0.34)) @ Matrix.Diagonal((1.0, 1.0, 1.30, 1.0))
    bmesh.ops.create_icosphere(bm_h, subdivisions=1, radius=0.21, matrix=m_head)
    add_mesh_obj("PhageHeadCapsid", bm_h, mat_head, smooth=False)

    # Coiled DNA inside head
    bm_d = bmesh.new()
    add_icosphere(bm_d, radius=0.12, center=(0, 0, 0.34), subdivisions=2)
    add_mesh_obj("PhageDNACore", bm_d, mat_dna)

    # Collar + finely ribbed 12-ring Helical Tail Sheath + Hexagonal Baseplate with 6 downward pins
    bm_s = bmesh.new()
    add_torus(bm_s, major_r=0.068, minor_r=0.012, major_segs=18, minor_segs=8, matrix=Matrix.Translation((0, 0, 0.085)))
    bmesh.ops.create_cone(bm_s, cap_ends=True, cap_tris=False, segments=12, radius1=0.024, radius2=0.024, depth=0.46, matrix=Matrix.Translation((0, 0, -0.11)))
    for r_idx in range(12):
        zr = 0.055 - r_idx * 0.033
        add_torus(bm_s, major_r=0.058, minor_r=0.012, major_segs=18, minor_segs=6, matrix=Matrix.Translation((0, 0, zr)))
    bmesh.ops.create_cone(bm_s, cap_ends=True, cap_tris=False, segments=6, radius1=0.135, radius2=0.095, depth=0.045, matrix=Matrix.Translation((0, 0, -0.34)))
    for k in range(6):
        a = k * (math.pi / 3.0)
        add_rod(bm_s, (0.105 * math.cos(a), 0.105 * math.sin(a), -0.36), (0.105 * math.cos(a), 0.105 * math.sin(a), -0.43), 0.008, 0.002, segs=6)
    add_mesh_obj("PhageTailSheath", bm_s, mat_sheath)

    # 6 Ultra-slender Jointed Spider-like Tail Fibres (lunar lander legs with crisp knee joints!)
    bm_l = bmesh.new()
    for k in range(6):
        a = k * (2.0 * math.pi / 6.0)
        ca, sa = math.cos(a), math.sin(a)
        p0 = (0.11 * ca, 0.11 * sa, -0.34)
        p1 = (0.31 * ca, 0.31 * sa, -0.16)
        p2 = (0.43 * ca, 0.43 * sa, -0.58)
        add_rod(bm_l, p0, p1, 0.008, 0.007, segs=8)
        add_rod(bm_l, p1, p2, 0.007, 0.005, segs=8)
        add_icosphere(bm_l, radius=0.012, center=p1, subdivisions=1)
    add_mesh_obj("PhageTailFibres", bm_l, mat_legs)
    export_glb("virus_complex.glb")


# ---------------------------------------------------------------------------
# 17. Anatomically Accurate Hexameric DNA Helicase Ring (v3 — sleek precision)
#     Local X axis = DNA pore axis
#     Child meshes: Subunit_1..6, ATP_Pocket_1..6, Central_Pore_Collar
# ---------------------------------------------------------------------------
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
    mat_pocket = make_mat("ATPPocketGlow", "#fde047", roughness=0.20, metallic=0.18, emission="#f59e0b", emission_strength=0.82)
    mat_collar = make_mat("CentralPoreCollar", "#a78bfa", roughness=0.28, metallic=0.16, emission="#6d28d9", emission_strength=0.38)

    major_r = 0.285
    for idx, (name, base_hex, em_hex) in enumerate(subunit_colors):
        mat = make_mat(f"{name}_Mat", base_hex, roughness=0.28, metallic=0.08, emission=em_hex, emission_strength=0.26)
        bm = bmesh.new()
        a0 = idx * (2.0 * math.pi / 6.0)

        # Sleek curved crescent lobe with clear inter-subunit clefts (no caterpillar ribs)
        pts, rads = [], []
        for k in range(11):
            u = k / 10.0
            ang = a0 + (u - 0.5) * 0.78
            r = major_r + 0.022 * math.sin(u * math.pi)
            x = 0.028 * math.sin((u - 0.5) * math.pi)
            pts.append((x, r * math.cos(ang), r * math.sin(ang)))
            rads.append(0.024 + 0.030 * math.sin(u * math.pi))
        add_sleek_sweep(bm, pts, rads, segs=14, cap=True, oval_ratio=0.74)

        # Fine outer alpha-helix structural ridge accent
        ridge_pts, ridge_rads = [], []
        for k in range(7):
            u = k / 6.0
            ang = a0 + (u - 0.5) * 0.56
            r = major_r + 0.056 + 0.010 * math.sin(u * math.pi)
            x = -0.018 + 0.024 * math.sin((u - 0.5) * math.pi)
            ridge_pts.append((x, r * math.cos(ang), r * math.sin(ang)))
            ridge_rads.append(0.012 + 0.008 * math.sin(u * math.pi))
        add_sleek_sweep(bm, ridge_pts, ridge_rads, segs=10, cap=True)

        # Slender inner DNA-gripping beta-hairpin claw reaching smoothly toward the central pore
        claw_pts = [
            (0.015, (major_r - 0.035) * math.cos(a0 - 0.05), (major_r - 0.035) * math.sin(a0 - 0.05)),
            (-0.025, 0.195 * math.cos(a0 + 0.10), 0.195 * math.sin(a0 + 0.10)),
            (-0.065, 0.145 * math.cos(a0 + 0.22), 0.145 * math.sin(a0 + 0.22)),
        ]
        add_sleek_sweep(bm, claw_pts, [0.020, 0.015, 0.010], segs=10, cap=True, smooth_steps=3)
        add_mesh_obj(name, bm, mat, smooth=True)

        # Crisp recessed glowing ATP-binding cleft jewel between adjacent subunits
        a_int = a0 + (math.pi / 6.0)
        bm_p = bmesh.new()
        p_center = (0.032, (major_r + 0.015) * math.cos(a_int), (major_r + 0.015) * math.sin(a_int))
        add_icosphere(bm_p, radius=0.026, center=p_center, subdivisions=2, scale=(0.85, 1.0, 1.0))
        add_mesh_obj(f"ATP_Pocket_{idx + 1}", bm_p, mat_pocket, smooth=True)

    # Razor-slim central axial pore guide collar (in YZ plane, axis along local X)
    bm_col = bmesh.new()
    m_yz = Euler((0.0, math.pi / 2.0, 0.0), "XYZ").to_matrix().to_4x4()
    add_torus(bm_col, major_r=0.138, minor_r=0.013, major_segs=32, minor_segs=10, matrix=m_yz)
    add_mesh_obj("Central_Pore_Collar", bm_col, mat_collar, smooth=True)
    export_glb("dna_helicase_hexamer.glb")


# ---------------------------------------------------------------------------
# 18. Anatomically Accurate DNA Polymerase III + Sliding Beta-Clamp (v3)
#     Local X axis = DNA strand axis passing through Sliding_Beta_Clamp
#     Child meshes: Sliding_Beta_Clamp, Catalytic_Palm_Fingers_Thumb
# ---------------------------------------------------------------------------
def build_dna_polymerase_clamp():
    reset_scene()
    mat_clamp = make_mat("BetaClampMat", "#2dd4bf", roughness=0.26, metallic=0.14, emission="#0f766e", emission_strength=0.34)
    mat_core = make_mat("PolyCoreMat", "#38bdf8", roughness=0.28, metallic=0.10, emission="#0369a1", emission_strength=0.34)

    # Sleek dimeric Sliding Beta-Clamp ring (half the old tube thickness, crisp clasp collars + inner beta-sheet ribs)
    bm_cl = bmesh.new()
    m_yz = Matrix.Translation((0.12, 0.0, 0.0)) @ Euler((0.0, math.pi / 2.0, 0.0), "XYZ").to_matrix().to_4x4()
    add_torus(bm_cl, major_r=0.185, minor_r=0.024, major_segs=32, minor_segs=12, matrix=m_yz)
    for y_c in (0.185, -0.185):
        add_uv_sphere(bm_cl, radius=0.032, center=(0.12, y_c, 0.0), segs=14, rings=10, scale=(1.25, 0.85, 0.85))
    for k in range(6):
        ang = k * (math.pi / 3.0) + 0.26
        r_in, r_out = 0.145, 0.178
        add_rod(bm_cl, (0.12, r_in * math.cos(ang), r_in * math.sin(ang)), (0.12, r_out * math.cos(ang), r_out * math.sin(ang)), 0.011, 0.013, segs=8)
    add_mesh_obj("Sliding_Beta_Clamp", bm_cl, mat_clamp, smooth=True)

    # Sleek sculpted Catalytic Core: compact Palm plate + 3 distinct slender Fingers helices + arched Thumb + clamp tether
    bm_core = bmesh.new()
    add_uv_sphere(bm_core, radius=0.092, center=(-0.10, 0.0, -0.115), segs=18, rings=12, scale=(1.28, 0.92, 0.44))
    for dx, dy_tip, dz_tip in ((-0.045, 0.02, 0.165), (0.0, 0.0, 0.185), (0.045, 0.03, 0.155)):
        f_pts = [
            (-0.10 + dx, 0.06, -0.10),
            (-0.10 + dx, 0.165, 0.025),
            (-0.10 + dx, 0.115, 0.130),
            (-0.10 + dx, dy_tip, dz_tip),
        ]
        add_sleek_sweep(bm_core, f_pts, [0.020, 0.022, 0.018, 0.014], segs=10, cap=True, smooth_steps=3)
    t_pts = [
        (-0.11, -0.06, -0.10),
        (-0.13, -0.160, 0.020),
        (-0.12, -0.115, 0.118),
        (-0.11, -0.045, 0.140),
    ]
    add_sleek_sweep(bm_core, t_pts, [0.022, 0.024, 0.020, 0.015], segs=10, cap=True, smooth_steps=3)
    tether_pts = [(-0.01, 0.0, -0.115), (0.055, 0.0, -0.155), (0.12, 0.0, -0.178)]
    add_sleek_sweep(bm_core, tether_pts, [0.015, 0.013, 0.014], segs=10, cap=True, smooth_steps=3)
    add_mesh_obj("Catalytic_Palm_Fingers_Thumb", bm_core, mat_core, smooth=True)
    export_glb("dna_polymerase_clamp.glb")


# ---------------------------------------------------------------------------
# 19. ATP Energy Starburst + Triphosphate Chain (v3 — crisp sharp rays & bonds)
#     Child meshes: ATP_Core, Phosphate_1, Phosphate_2, Phosphate_3
# ---------------------------------------------------------------------------
def build_atp_energy_star():
    reset_scene()
    mat_core = make_mat("ATPCoreGlow", "#fde047", roughness=0.18, metallic=0.16, emission="#f59e0b", emission_strength=0.90)
    mat_phos = make_mat("PhosphateMat", "#fb923c", roughness=0.22, metallic=0.16, emission="#ea580c", emission_strength=0.68)

    bm_c = bmesh.new()
    bmesh.ops.create_icosphere(bm_c, subdivisions=1, radius=0.068)
    for v in list(bm_c.verts):
        normal = v.co.normalized()
        rot_q = Vector((0, 0, 1)).rotation_difference(normal)
        m = Matrix.Translation(normal * 0.062) @ rot_q.to_matrix().to_4x4()
        bmesh.ops.create_cone(
            bm_c,
            cap_ends=True,
            cap_tris=False,
            segments=6,
            radius1=0.020,
            radius2=0.002,
            depth=0.098,
            matrix=m @ Matrix.Translation((0, 0, 0.044)),
        )
    add_mesh_obj("ATP_Core", bm_c, mat_core, smooth=False)

    prev_x = 0.070
    for i, x_pos in enumerate((0.175, 0.275, 0.375), start=1):
        bm_p = bmesh.new()
        add_icosphere(bm_p, radius=0.029, center=(x_pos, 0.0, 0.0), subdivisions=2)
        add_rod(bm_p, (prev_x, 0.0, 0.0), (x_pos - 0.024, 0.0, 0.0), 0.008, 0.008, segs=8)
        add_mesh_obj(f"Phosphate_{i}", bm_p, mat_phos, smooth=True)
        prev_x = x_pos + 0.024
    export_glb("atp_energy_star.glb")


# ---------------------------------------------------------------------------
# 20. Cytoplasmic Dynein Motor Protein (v3 — slender AAA+ rings & coiled-coil stalks)
#     Walks along microtubule (-Y in glTF = -Z in Blender), carries cargo at +Y (+Z in Blender)
#     Child meshes: Motor_Head_Left, Motor_Head_Right, Stalk_Left, Stalk_Right, Cargo_Tail_Complex
# ---------------------------------------------------------------------------
def build_dynein_motor():
    reset_scene()
    mat_head = make_mat("DyneinHeadMat", "#4ade80", roughness=0.26, metallic=0.14, emission="#15803d", emission_strength=0.44)
    mat_stalk = make_mat("DyneinStalkMat", "#2dd4bf", roughness=0.28, metallic=0.14, emission="#0f766e", emission_strength=0.40)
    mat_tail = make_mat("DyneinTailMat", "#38bdf8", roughness=0.28, metallic=0.14, emission="#0284c7", emission_strength=0.38)

    for side, y_b in (("Left", -0.115), ("Right", 0.115)):
        bm_h = bmesh.new()
        m_h = Matrix.Translation((0.0, y_b, -0.13)) @ Euler((math.pi / 2.0, 0.0, 0.0), "XYZ").to_matrix().to_4x4()
        add_torus(bm_h, major_r=0.095, minor_r=0.017, major_segs=28, minor_segs=10, matrix=m_h)
        for k in range(6):
            ang = k * (math.pi / 3.0)
            cx = 0.095 * math.cos(ang)
            cz = -0.13 + 0.095 * math.sin(ang)
            add_uv_sphere(bm_h, radius=0.022, center=(cx, y_b, cz), segs=12, rings=8, scale=(1.0, 0.78, 1.0))
        add_mesh_obj(f"Motor_Head_{side}", bm_h, mat_head, smooth=True)

        bm_s = bmesh.new()
        dx_f = 0.042 if side == "Left" else -0.042
        s_pts = [
            (0.0, y_b, -0.22),
            (dx_f * 0.55, y_b * 0.92, -0.31),
            (dx_f, y_b * 0.85, -0.40),
        ]
        add_sleek_sweep(bm_s, s_pts, [0.010, 0.009, 0.009], segs=10, cap=True, smooth_steps=3)
        add_uv_sphere(bm_s, radius=0.022, center=(dx_f, y_b * 0.85, -0.415), segs=12, rings=8, scale=(1.35, 0.85, 0.65))
        add_mesh_obj(f"Stalk_{side}", bm_s, mat_stalk, smooth=True)

    bm_t = bmesh.new()
    add_sleek_sweep(bm_t, [(0.0, -0.115, -0.04), (0.0, -0.055, 0.05), (0.0, 0.0, 0.13)], [0.013, 0.012, 0.013], segs=10, cap=True, smooth_steps=3)
    add_sleek_sweep(bm_t, [(0.0, 0.115, -0.04), (0.0, 0.055, 0.05), (0.0, 0.0, 0.13)], [0.013, 0.012, 0.013], segs=10, cap=True, smooth_steps=3)
    add_sleek_sweep(bm_t, [(0.0, 0.0, 0.12), (0.0, 0.0, 0.25), (0.0, 0.0, 0.36)], [0.015, 0.014, 0.015], segs=12, cap=True)
    add_torus(bm_t, major_r=0.125, minor_r=0.015, major_segs=30, minor_segs=10, matrix=Matrix.Translation((0.0, 0.0, 0.36)))
    add_rod(bm_t, (0.0, 0.0, 0.31), (0.122, 0.0, 0.36), 0.008, 0.008, segs=8)
    add_rod(bm_t, (0.0, 0.0, 0.31), (-0.122, 0.0, 0.36), 0.008, 0.008, segs=8)
    add_mesh_obj("Cargo_Tail_Complex", bm_t, mat_tail, smooth=True)
    export_glb("dynein_motor.glb")


# ---------------------------------------------------------------------------
# 21. Human 80S Ribosome Translating mRNA + tRNA (v3 — sleek cryo-EM silhouette)
#     Local X axis = mRNA strand; +Y (glTF) = +Z (Blender): 60S on top, 40S below
#     Child meshes: Subunit_60S_Large, Subunit_40S_Small, mRNA_Strand,
#                   tRNA_E_Site, tRNA_P_Site, tRNA_A_Site, Nascent_Polypeptide
# ---------------------------------------------------------------------------
def build_ribosome_translation():
    reset_scene()
    mat_60s = make_mat("Ribosome60SMat", "#fb7185", roughness=0.34, metallic=0.06, emission="#be123c", emission_strength=0.22)
    mat_40s = make_mat("Ribosome40SMat", "#38bdf8", roughness=0.34, metallic=0.06, emission="#0369a1", emission_strength=0.24)
    mat_mrna = make_mat("MRNAStrandMat", "#facc15", roughness=0.24, metallic=0.14, emission="#ca8a04", emission_strength=0.58)
    mat_trna_e = make_mat("TRNA_E_Mat", "#a78bfa", roughness=0.28, metallic=0.10, emission="#6d28d9", emission_strength=0.36)
    mat_trna_p = make_mat("TRNA_P_Mat", "#4ade80", roughness=0.26, metallic=0.10, emission="#15803d", emission_strength=0.40)
    mat_trna_a = make_mat("TRNA_A_Mat", "#2dd4bf", roughness=0.26, metallic=0.10, emission="#0f766e", emission_strength=0.38)
    mat_poly = make_mat("PolypeptideMat", "#fde047", roughness=0.24, metallic=0.12, emission="#eab308", emission_strength=0.48)

    # 1. Subunit_60S_Large — sleek, streamlined cryo-EM crown (thin in Y depth, crisp L1 & P stalks, clear decoding cleft)
    bm_60 = bmesh.new()
    arch_pts = [
        (-0.27, -0.02, 0.21),
        (-0.14, -0.03, 0.29),
        (0.00, -0.03, 0.31),
        (0.14, -0.03, 0.29),
        (0.27, -0.02, 0.21),
    ]
    add_sleek_sweep(bm_60, arch_pts, [0.068, 0.102, 0.112, 0.098, 0.064], segs=16, cap=True, oval_ratio=0.72, smooth_steps=3)
    add_uv_sphere(bm_60, radius=0.072, center=(0.0, -0.02, 0.42), segs=16, rings=10, scale=(1.15, 0.72, 0.92))
    add_sleek_sweep(bm_60, [(-0.25, -0.02, 0.24), (-0.34, -0.01, 0.28), (-0.40, 0.01, 0.34)], [0.036, 0.024, 0.016], segs=12, cap=True, smooth_steps=3)
    add_sleek_sweep(bm_60, [(0.25, -0.02, 0.24), (0.35, -0.01, 0.27), (0.43, 0.02, 0.33)], [0.032, 0.020, 0.013], segs=12, cap=True, smooth_steps=3)
    add_torus(bm_60, major_r=0.044, minor_r=0.012, major_segs=20, minor_segs=8, matrix=Matrix.Translation((0.02, -0.02, 0.47)))
    add_mesh_obj("Subunit_60S_Large", bm_60, mat_60s, smooth=True)

    # 2. Subunit_40S_Small — sleek, slim lower decoding subunit (platform -X, body center, head +X)
    bm_40 = bmesh.new()
    s40_pts = [
        (-0.24, -0.02, -0.15),
        (-0.10, -0.02, -0.20),
        (0.06, -0.02, -0.20),
        (0.22, -0.01, -0.14),
    ]
    add_sleek_sweep(bm_40, s40_pts, [0.048, 0.068, 0.072, 0.056], segs=16, cap=True, oval_ratio=0.72, smooth_steps=3)
    add_uv_sphere(bm_40, radius=0.056, center=(0.24, 0.01, -0.11), segs=14, rings=10, scale=(1.18, 0.72, 0.85))
    add_mesh_obj("Subunit_40S_Small", bm_40, mat_40s, smooth=True)

    # 3. mRNA_Strand — delicate golden ribbon along local X with crisp slender codon pins
    bm_m = bmesh.new()
    m_pts = []
    for k in range(25):
        u = k / 24.0
        x = -0.68 + u * 1.36
        y = 0.055 + 0.012 * math.sin(u * math.pi * 4.0)
        z = -0.055 + 0.010 * math.cos(u * math.pi * 3.0)
        m_pts.append((x, y, z))
    add_sleek_sweep(bm_m, m_pts, 0.011, segs=10, cap=True)
    for k in range(19):
        x = -0.61 + k * 0.068
        u = (x + 0.68) / 1.36
        y = 0.055 + 0.012 * math.sin(u * math.pi * 4.0)
        z = -0.055 + 0.010 * math.cos(u * math.pi * 3.0)
        add_rod(bm_m, (x, y, z), (x, y, z + 0.044), 0.0055, 0.0055, segs=8)
        add_icosphere(bm_m, radius=0.0085, center=(x, y, z + 0.046), subdivisions=1)
    add_mesh_obj("mRNA_Strand", bm_m, mat_mrna, smooth=True)

    # 4. Slender L-shaped tRNAs at E (-X), P (center), A (+X) with clear negative space between each
    trna_specs = [
        ("tRNA_E_Site", -0.165, mat_trna_e, -0.03),
        ("tRNA_P_Site", 0.000, mat_trna_p, 0.00),
        ("tRNA_A_Site", 0.165, mat_trna_a, 0.03),
    ]
    for name, tx, mat_t, lean in trna_specs:
        bm_t = bmesh.new()
        pts = [
            (tx, 0.055, -0.015),
            (tx + lean * 0.25, 0.055, 0.075),
            (tx + lean * 0.55, 0.045, 0.165),
            (tx + lean * 0.90, -0.010, 0.205),
            (tx + lean * 1.15, -0.045, 0.185),
        ]
        add_sleek_sweep(bm_t, pts, [0.013, 0.012, 0.014, 0.012, 0.010], segs=10, cap=True, smooth_steps=3)
        add_icosphere(bm_t, radius=0.016, center=(tx, 0.055, -0.012), subdivisions=1)
        add_mesh_obj(name, bm_t, mat_t, smooth=True)

    # 5. Nascent_Polypeptide — fine beaded amino-acid chain emerging gracefully from 60S exit tunnel (+Z)
    bm_p = bmesh.new()
    poly_pts = []
    for k in range(18):
        u = k / 17.0
        px = 0.02 + 0.095 * math.sin(u * math.pi * 2.1) - 0.14 * (u ** 1.3)
        py = -0.02 + 0.065 * math.cos(u * math.pi * 2.0)
        pz = 0.46 + u * 0.42
        poly_pts.append((px, py, pz))
    add_sleek_sweep(bm_p, poly_pts, 0.0095, segs=10, cap=True)
    for k in range(1, len(poly_pts), 2):
        add_icosphere(bm_p, radius=0.019, center=poly_pts[k], subdivisions=2)
    add_mesh_obj("Nascent_Polypeptide", bm_p, mat_poly, smooth=True)
    export_glb("ribosome_translation.glb")


# ---------------------------------------------------------------------------
# 22. Mitochondrial ATP Synthase (F0/F1 Rotary Motor, v3 — precision turbine)
#     Local Y (glTF) = Z (Blender) rotary axis: F0 c-ring at -Y, F1 crown at +Y
#     Child meshes: F0_C_Ring_Rotor, F0_A_Subunit_Channel, Central_Gamma_Stalk,
#                   Peripheral_Stator_Arm, F1_Alpha_1..3, F1_Beta_1..3, OSCP_Crown_Cap
# ---------------------------------------------------------------------------
def build_atp_synthase():
    reset_scene()
    mat_cring = make_mat("F0CRingMat", "#2dd4bf", roughness=0.26, metallic=0.14, emission="#0f766e", emission_strength=0.34)
    mat_asub = make_mat("F0ASubMat", "#818cf8", roughness=0.30, metallic=0.12, emission="#4338ca", emission_strength=0.30)
    mat_gamma = make_mat("GammaStalkMat", "#facc15", roughness=0.22, metallic=0.16, emission="#ca8a04", emission_strength=0.50)
    mat_stator = make_mat("StatorArmMat", "#38bdf8", roughness=0.28, metallic=0.14, emission="#0369a1", emission_strength=0.32)
    mat_alpha = make_mat("F1AlphaMat", "#fbbf24", roughness=0.28, metallic=0.08, emission="#b45309", emission_strength=0.24)
    mat_beta = make_mat("F1BetaMat", "#fb923c", roughness=0.28, metallic=0.08, emission="#c2410c", emission_strength=0.28)
    mat_oscp = make_mat("OSCPCapMat", "#a78bfa", roughness=0.28, metallic=0.14, emission="#6d28d9", emission_strength=0.32)

    # 1. F0_C_Ring_Rotor — 10 slender vertical transmembrane alpha-helix rods with crisp gaps + slim top/bottom loop rings
    bm_cr = bmesh.new()
    r_cring = 0.142
    for k in range(10):
        ang = k * (2.0 * math.pi / 10.0)
        cx, cy = r_cring * math.cos(ang), r_cring * math.sin(ang)
        add_rod(bm_cr, (cx, cy, -0.45), (cx, cy, -0.20), 0.017, 0.017, segs=10)
        add_icosphere(bm_cr, radius=0.018, center=(cx, cy, -0.45), subdivisions=1)
        add_icosphere(bm_cr, radius=0.018, center=(cx, cy, -0.20), subdivisions=1)
    add_torus(bm_cr, major_r=r_cring, minor_r=0.011, major_segs=30, minor_segs=8, matrix=Matrix.Translation((0, 0, -0.445)))
    add_torus(bm_cr, major_r=r_cring, minor_r=0.011, major_segs=30, minor_segs=8, matrix=Matrix.Translation((0, 0, -0.205)))
    add_mesh_obj("F0_C_Ring_Rotor", bm_cr, mat_cring, smooth=True)

    # 2. F0_A_Subunit_Channel — compact 4-helix proton half-channel bundle beside c-ring (no giant egg!)
    bm_a = bmesh.new()
    for dx, dy, tilt in ((0.225, -0.042, 0.03), (0.245, 0.0, -0.02), (0.225, 0.042, 0.03), (0.270, 0.0, 0.01)):
        add_rod(bm_a, (dx - tilt, dy, -0.44), (dx + tilt, dy, -0.21), 0.017, 0.016, segs=10)
    add_torus(bm_a, major_r=0.036, minor_r=0.010, major_segs=18, minor_segs=8, matrix=Matrix.Translation((0.248, 0.0, -0.325)) @ Euler((0, math.pi / 2.0, 0), "XYZ").to_matrix().to_4x4())
    add_mesh_obj("F0_A_Subunit_Channel", bm_a, mat_asub, smooth=True)

    # 3. Central_Gamma_Stalk — sleek twisted double-helix coiled-coil spindle rising from c-ring into F1 crown
    bm_g = bmesh.new()
    for phase in (0.0, math.pi):
        g_pts, g_rads = [], []
        for k in range(13):
            u = k / 12.0
            ang = phase + u * math.pi * 2.2
            rad_off = 0.016 + 0.010 * math.sin(u * math.pi)
            g_pts.append((rad_off * math.cos(ang), rad_off * math.sin(ang), -0.20 + u * 0.44))
            g_rads.append(0.014 - 0.003 * u)
        add_sleek_sweep(bm_g, g_pts, g_rads, segs=10, cap=True)
    add_torus(bm_g, major_r=0.058, minor_r=0.012, major_segs=20, minor_segs=8, matrix=Matrix.Translation((0, 0, -0.195)))
    add_mesh_obj("Central_Gamma_Stalk", bm_g, mat_gamma, smooth=True)

    # 4. Peripheral_Stator_Arm — delicate curved twin-strand b-stalk sweeping from a-subunit up to OSCP crown
    bm_st = bmesh.new()
    for dy_s in (-0.013, 0.013):
        st_pts = [
            (0.248, dy_s, -0.21),
            (0.325, dy_s, -0.02),
            (0.335, dy_s, 0.24),
            (0.255, dy_s * 0.8, 0.46),
            (0.075, dy_s * 0.5, 0.52),
        ]
        add_sleek_sweep(bm_st, st_pts, [0.013, 0.012, 0.012, 0.011, 0.010], segs=10, cap=True, smooth_steps=3)
    add_mesh_obj("Peripheral_Stator_Arm", bm_st, mat_stator, smooth=True)

    # 5. F1 Catalytic Head — 6 sleek, smoothly lofted tapered teardrop domains (zero stacked-cone seams!)
    for idx in range(6):
        is_alpha = (idx % 2 == 0)
        num = (idx // 2) + 1
        name = f"F1_Alpha_{num}" if is_alpha else f"F1_Beta_{num}"
        mat_s = mat_alpha if is_alpha else mat_beta
        bm_s = bmesh.new()
        ang = idx * (2.0 * math.pi / 6.0)
        ca, sa = math.cos(ang), math.sin(ang)
        lobe_pts = []
        lobe_rads = []
        for k in range(11):
            u = k / 10.0
            z = 0.07 + u * 0.39
            r_rad = 0.115 + 0.048 * math.sin(u * math.pi)
            lobe_pts.append((r_rad * ca, r_rad * sa, z))
            lobe_rads.append(0.020 + 0.036 * (math.sin(u * math.pi) ** 0.78))
        add_sleek_sweep(bm_s, lobe_pts, lobe_rads, segs=14, cap=True, oval_ratio=0.78)
        add_mesh_obj(name, bm_s, mat_s, smooth=True)

    # 6. OSCP_Crown_Cap — refined sculpted crown cap atop F1 head
    bm_o = bmesh.new()
    add_uv_sphere(bm_o, radius=0.078, center=(0.0, 0.0, 0.495), segs=18, rings=10, scale=(1.05, 1.05, 0.44))
    add_torus(bm_o, major_r=0.088, minor_r=0.011, major_segs=24, minor_segs=8, matrix=Matrix.Translation((0.0, 0.0, 0.485)))
    add_mesh_obj("OSCP_Crown_Cap", bm_o, mat_oscp, smooth=True)
    export_glb("atp_synthase.glb")


# ---------------------------------------------------------------------------
# 23. Octagonal Nuclear Pore Complex (NPC — 8-Fold Architectural Scaffold, v3)
#     Local Y (glTF) = Z (Blender) pore axis: +Y = Cytoplasmic face, -Y = Nuclear basket
#     Child meshes: NPC_Cytoplasmic_Ring, NPC_Inner_Scaffold_Ring, NPC_Nuclear_Ring,
#                   NPC_Cytoplasmic_Filaments, NPC_FG_Channel_Mesh, NPC_Nuclear_Basket
# ---------------------------------------------------------------------------
def build_nuclear_pore_complex():
    reset_scene()
    mat_cyto = make_mat("NPCCytoRingMat", "#a78bfa", roughness=0.28, metallic=0.14, emission="#6d28d9", emission_strength=0.30)
    mat_inner = make_mat("NPCInnerRingMat", "#818cf8", roughness=0.28, metallic=0.16, emission="#4338ca", emission_strength=0.32)
    mat_nuc = make_mat("NPCNucRingMat", "#c084fc", roughness=0.28, metallic=0.14, emission="#7e22ce", emission_strength=0.28)
    mat_fil = make_mat("NPCFilamentMat", "#2dd4bf", roughness=0.24, metallic=0.14, emission="#0f766e", emission_strength=0.44)
    mat_fg = make_mat("NPCFGMeshMat", "#67e8f9", roughness=0.20, metallic=0.08, emission="#06b6d4", emission_strength=0.38, alpha=0.30)
    mat_bask = make_mat("NPCBasketMat", "#f472b6", roughness=0.26, metallic=0.14, emission="#be185d", emission_strength=0.38)

    r_outer = 0.415
    r_sub = 0.355
    r_inner = 0.255

    # 1. NPC_Cytoplasmic_Ring (Z = +0.15) — delicate twin concentric rings + 8 Y-complex radial forks
    bm_cr = bmesh.new()
    add_torus(bm_cr, major_r=r_outer, minor_r=0.017, major_segs=40, minor_segs=10, matrix=Matrix.Translation((0, 0, 0.15)))
    add_torus(bm_cr, major_r=r_sub, minor_r=0.011, major_segs=36, minor_segs=8, matrix=Matrix.Translation((0, 0, 0.15)))
    for k in range(8):
        a = k * (2.0 * math.pi / 8.0)
        ca, sa = math.cos(a), math.sin(a)
        add_icosphere(bm_cr, radius=0.023, center=(r_outer * ca, r_outer * sa, 0.15), subdivisions=2)
        a_l, a_r = a - 0.14, a + 0.14
        add_rod(bm_cr, (r_outer * ca, r_outer * sa, 0.15), (r_sub * math.cos(a_l), r_sub * math.sin(a_l), 0.15), 0.009, 0.009, segs=8)
        add_rod(bm_cr, (r_outer * ca, r_outer * sa, 0.15), (r_sub * math.cos(a_r), r_sub * math.sin(a_r), 0.15), 0.009, 0.009, segs=8)
    add_mesh_obj("NPC_Cytoplasmic_Ring", bm_cr, mat_cyto, smooth=True)

    # 2. NPC_Inner_Scaffold_Ring (Z = 0.0) — intricate open-lattice 8-spoke inner transport scaffold
    bm_ir = bmesh.new()
    add_torus(bm_ir, major_r=r_inner, minor_r=0.015, major_segs=36, minor_segs=10, matrix=Matrix.Translation((0, 0, 0.0)))
    add_torus(bm_ir, major_r=r_outer - 0.02, minor_r=0.012, major_segs=36, minor_segs=8, matrix=Matrix.Translation((0, 0, 0.0)))
    for k in range(8):
        a = k * (2.0 * math.pi / 8.0)
        ca, sa = math.cos(a), math.sin(a)
        add_rod(bm_ir, ((r_outer - 0.01) * ca, (r_outer - 0.01) * sa, -0.15), ((r_outer - 0.01) * ca, (r_outer - 0.01) * sa, 0.15), 0.012, 0.012, segs=8)
        add_rod(bm_ir, ((r_outer - 0.02) * ca, (r_outer - 0.02) * sa, 0.0), (r_inner * ca, r_inner * sa, 0.0), 0.011, 0.011, segs=8)
        add_rod(bm_ir, (r_sub * ca, r_sub * sa, 0.14), (r_inner * ca, r_inner * sa, 0.0), 0.008, 0.008, segs=6)
        add_rod(bm_ir, (r_sub * ca, r_sub * sa, -0.14), (r_inner * ca, r_inner * sa, 0.0), 0.008, 0.008, segs=6)
        add_icosphere(bm_ir, radius=0.020, center=(r_inner * ca, r_inner * sa, 0.0), subdivisions=2)
    add_mesh_obj("NPC_Inner_Scaffold_Ring", bm_ir, mat_inner, smooth=True)

    # 3. NPC_Nuclear_Ring (Z = -0.15) — delicate twin concentric nuclear rings + 8 Y-complex nodes
    bm_nr = bmesh.new()
    add_torus(bm_nr, major_r=r_outer, minor_r=0.017, major_segs=40, minor_segs=10, matrix=Matrix.Translation((0, 0, -0.15)))
    add_torus(bm_nr, major_r=r_sub, minor_r=0.011, major_segs=36, minor_segs=8, matrix=Matrix.Translation((0, 0, -0.15)))
    for k in range(8):
        a = k * (2.0 * math.pi / 8.0)
        ca, sa = math.cos(a), math.sin(a)
        add_icosphere(bm_nr, radius=0.023, center=(r_outer * ca, r_outer * sa, -0.15), subdivisions=2)
        a_l, a_r = a - 0.14, a + 0.14
        add_rod(bm_nr, (r_outer * ca, r_outer * sa, -0.15), (r_sub * math.cos(a_l), r_sub * math.sin(a_l), -0.15), 0.009, 0.009, segs=8)
        add_rod(bm_nr, (r_outer * ca, r_outer * sa, -0.15), (r_sub * math.cos(a_r), r_sub * math.sin(a_r), -0.15), 0.009, 0.009, segs=8)
    add_mesh_obj("NPC_Nuclear_Ring", bm_nr, mat_nuc, smooth=True)

    # 4. NPC_Cytoplasmic_Filaments — 8 ultra-delicate gracefully arched tapered filaments catching incoming cargo
    bm_cf = bmesh.new()
    for k in range(8):
        a = k * (2.0 * math.pi / 8.0)
        ca, sa = math.cos(a), math.sin(a)
        ta, tb = -sa, ca
        pts = [
            (r_outer * ca, r_outer * sa, 0.16),
            ((r_outer + 0.055) * ca + 0.025 * ta, (r_outer + 0.055) * sa + 0.025 * tb, 0.28),
            ((r_outer + 0.025) * ca + 0.045 * ta, (r_outer + 0.025) * sa + 0.045 * tb, 0.39),
            ((r_outer - 0.075) * ca + 0.020 * ta, (r_outer - 0.075) * sa + 0.020 * tb, 0.46),
        ]
        add_sleek_sweep(bm_cf, pts, [0.012, 0.0095, 0.007, 0.0045], segs=8, cap=True, smooth_steps=3)
    add_mesh_obj("NPC_Cytoplasmic_Filaments", bm_cf, mat_fil, smooth=True)

    # 5. NPC_FG_Channel_Mesh — fine translucent hydrogel sieve web inside central transport channel
    bm_fg = bmesh.new()
    for k in range(8):
        a = k * (math.pi / 4.0)
        ca, sa = math.cos(a), math.sin(a)
        pts = [
            (0.24 * ca, 0.24 * sa, 0.018),
            (0.11 * ca - 0.03 * sa, 0.11 * sa + 0.03 * ca, -0.012),
            (0.0, 0.0, 0.005),
        ]
        add_sleek_sweep(bm_fg, pts, [0.007, 0.006, 0.006], segs=6, cap=True, smooth_steps=2)
    add_uv_sphere(bm_fg, radius=0.22, center=(0, 0, 0), segs=22, rings=10, scale=(1.0, 1.0, 0.10))
    add_mesh_obj("NPC_FG_Channel_Mesh", bm_fg, mat_fg, smooth=True)

    # 6. NPC_Nuclear_Basket — 8 razor-slender curved struts converging cleanly onto a sleek distal terminal ring
    bm_bk = bmesh.new()
    r_distal = 0.205
    for k in range(8):
        a = k * (2.0 * math.pi / 8.0)
        ca, sa = math.cos(a), math.sin(a)
        pts = [
            (r_outer * ca, r_outer * sa, -0.16),
            (0.325 * ca, 0.325 * sa, -0.33),
            (r_distal * ca, r_distal * sa, -0.50),
        ]
        add_sleek_sweep(bm_bk, pts, [0.011, 0.0095, 0.0095], segs=8, cap=True, smooth_steps=3)
        add_icosphere(bm_bk, radius=0.016, center=(r_distal * ca, r_distal * sa, -0.50), subdivisions=1)
    add_torus(bm_bk, major_r=r_distal, minor_r=0.013, major_segs=32, minor_segs=8, matrix=Matrix.Translation((0, 0, -0.50)))
    add_mesh_obj("NPC_Nuclear_Basket", bm_bk, mat_bask, smooth=True)
    export_glb("nuclear_pore_complex.glb")

# ---------------------------------------------------------------------------
# 24. RNA Polymerase II (Crab-Claw Transcription Complex, v6 — sleek precision)
#     Local X = DNA template channel; nascent mRNA exits +Y / -X (glTF) = +Z / -X (Blender)
#     Child meshes: RNAP_Clamp_Upper, RNAP_Core_Lower, RNAP_Active_Site_Mg,
#                   RNAP_Exit_Channel_Collar, RNAP_CTD_Tail
# ---------------------------------------------------------------------------
def build_rna_polymerase_ii():
    reset_scene()
    mat_upper = make_mat("RNAPUpperMat", "#38bdf8", roughness=0.28, metallic=0.10, emission="#0369a1", emission_strength=0.28)
    mat_lower = make_mat("RNAPLowerMat", "#818cf8", roughness=0.30, metallic=0.10, emission="#4338ca", emission_strength=0.26)
    mat_mg = make_mat("RNAPMgSiteMat", "#4ade80", roughness=0.18, metallic=0.18, emission="#16a34a", emission_strength=0.85)
    mat_exit = make_mat("RNAPExitMat", "#2dd4bf", roughness=0.26, metallic=0.14, emission="#0f766e", emission_strength=0.36)
    mat_ctd = make_mat("RNAPCTDMat", "#f472b6", roughness=0.24, metallic=0.12, emission="#db2777", emission_strength=0.46)

    # 1. RNAP_Clamp_Upper — sleek curved Rpb1 upper crab-claw jaw gripping the DNA channel (+Z Blender)
    bm_up = bmesh.new()
    jaw_pts = [
        (-0.24, -0.02, 0.09),
        (-0.14, 0.08, 0.21),
        (0.02, 0.13, 0.24),
        (0.18, 0.09, 0.19),
        (0.28, 0.03, 0.11),
    ]
    add_sleek_sweep(bm_up, jaw_pts, [0.038, 0.056, 0.062, 0.050, 0.030], segs=14, cap=True, oval_ratio=0.72, smooth_steps=3)
    # Secondary outer Rpb1 alpha-helix ribs wrapping over the upper jaw
    for dy_r, dz_r in ((-0.05, 0.04), (0.06, 0.03)):
        r_pts = [
            (-0.18, 0.04 + dy_r, 0.18 + dz_r),
            (0.00, 0.12 + dy_r, 0.27 + dz_r),
            (0.18, 0.06 + dy_r, 0.21 + dz_r),
        ]
        add_sleek_sweep(bm_up, r_pts, [0.014, 0.018, 0.013], segs=10, cap=True, smooth_steps=3)
    # Front clamp rudder gripping across the DNA entry groove
    add_sleek_sweep(bm_up, [(0.16, 0.09, 0.17), (0.21, 0.02, 0.08), (0.18, -0.05, 0.05)], [0.022, 0.016, 0.012], segs=10, cap=True, smooth_steps=3)
    add_mesh_obj("RNAP_Clamp_Upper", bm_up, mat_upper, smooth=True)

    # 2. RNAP_Core_Lower — slender sculpted Rpb2 base cradle + bridge helix rod spanning the active cleft
    bm_lo = bmesh.new()
    lo_pts = [
        (-0.26, -0.02, -0.08),
        (-0.14, -0.09, -0.19),
        (0.03, -0.12, -0.21),
        (0.19, -0.08, -0.17),
        (0.28, -0.02, -0.09),
    ]
    add_sleek_sweep(bm_lo, lo_pts, [0.036, 0.052, 0.058, 0.046, 0.028], segs=14, cap=True, oval_ratio=0.72, smooth_steps=3)
    # Back wall connecting upper & lower crab-claw jaws on -X
    add_sleek_sweep(bm_lo, [(-0.25, -0.02, -0.08), (-0.28, -0.03, 0.01), (-0.24, -0.02, 0.09)], [0.034, 0.040, 0.034], segs=12, cap=True, smooth_steps=3)
    # Crisp Bridge Helix bar spanning transversely across the transcription cleft
    add_rod(bm_lo, (0.02, -0.12, -0.03), (0.02, 0.12, 0.03), 0.016, 0.016, segs=10)
    add_mesh_obj("RNAP_Core_Lower", bm_lo, mat_lower, smooth=True)

    # 3. RNAP_Active_Site_Mg — glowing catalytic Mg2+ ion pair + coordination ring deep inside cleft
    bm_mg = bmesh.new()
    add_icosphere(bm_mg, radius=0.028, center=(-0.03, 0.0, 0.01), subdivisions=2)
    add_icosphere(bm_mg, radius=0.020, center=(0.03, 0.02, -0.01), subdivisions=2)
    add_torus(bm_mg, major_r=0.052, minor_r=0.008, major_segs=22, minor_segs=8, matrix=Matrix.Translation((0.0, 0.0, 0.0)) @ Euler((0, math.pi / 2.0, 0), "XYZ").to_matrix().to_4x4())
    add_mesh_obj("RNAP_Active_Site_Mg", bm_mg, mat_mg, smooth=True)

    # 4. RNAP_Exit_Channel_Collar — sleek funnel collar where nascent mRNA exits (+Z / -X in Blender = +Y / -X in glTF)
    bm_ex = bmesh.new()
    m_ex = Matrix.Translation((-0.20, 0.0, 0.19)) @ Euler((0.0, -0.68, 0.0), "XYZ").to_matrix().to_4x4()
    add_torus(bm_ex, major_r=0.058, minor_r=0.013, major_segs=24, minor_segs=8, matrix=m_ex)
    add_torus(bm_ex, major_r=0.044, minor_r=0.010, major_segs=22, minor_segs=8, matrix=m_ex @ Matrix.Translation((0, 0, -0.045)))
    for k in range(4):
        ang = k * (math.pi / 2.0)
        p0 = m_ex @ Vector((0.044 * math.cos(ang), 0.044 * math.sin(ang), -0.045))
        p1 = m_ex @ Vector((0.058 * math.cos(ang), 0.058 * math.sin(ang), 0.0))
        add_rod(bm_ex, p0, p1, 0.007, 0.007, segs=6)
    add_mesh_obj("RNAP_Exit_Channel_Collar", bm_ex, mat_exit, smooth=True)

    # 5. RNAP_CTD_Tail — delicate curving C-terminal domain phosphorylation tail with tiny P-beads
    bm_ctd = bmesh.new()
    ctd_pts = []
    for k in range(16):
        u = k / 15.0
        tx = -0.26 - 0.24 * u + 0.04 * math.sin(u * math.pi * 2.2)
        ty = -0.04 + 0.09 * math.sin(u * math.pi * 2.0)
        tz = -0.04 + 0.36 * (u ** 1.15)
        ctd_pts.append((tx, ty, tz))
    add_sleek_sweep(bm_ctd, ctd_pts, [0.011 - 0.004 * (k / 15.0) for k in range(16)], segs=8, cap=True)
    for k in (3, 6, 9, 12, 15):
        add_icosphere(bm_ctd, radius=0.016, center=ctd_pts[k], subdivisions=1)
    add_mesh_obj("RNAP_CTD_Tail", bm_ctd, mat_ctd, smooth=True)
    export_glb("rna_polymerase_ii.glb")


# ---------------------------------------------------------------------------
# 25. Topoisomerase II (Homodimer DNA-Gate Enzyme, v6 — sleek precision)
#     Local X = central DNA-passage channel (slides ahead of Helicase)
#     Child meshes: Topo_ATPase_Gate_Left, Topo_ATPase_Gate_Right,
#                   Topo_DNA_Gate_Arch, Topo_C_Gate_Base
# ---------------------------------------------------------------------------
def build_topoisomerase_ii():
    reset_scene()
    mat_atp_l = make_mat("TopoATPLeftMat", "#38bdf8", roughness=0.26, metallic=0.12, emission="#0284c7", emission_strength=0.30)
    mat_atp_r = make_mat("TopoATPRightMat", "#2dd4bf", roughness=0.26, metallic=0.12, emission="#0f766e", emission_strength=0.30)
    mat_arch = make_mat("TopoDNAArchMat", "#a78bfa", roughness=0.28, metallic=0.12, emission="#6d28d9", emission_strength=0.30)
    mat_base = make_mat("TopoCBaseMat", "#f59e0b", roughness=0.26, metallic=0.14, emission="#b45309", emission_strength=0.36)

    # 1 & 2. Paired curved N-terminal ATPase jaws (Left = -Y Blender, Right = +Y Blender) forming upper N-gate
    for side, sgn, mat_s in (("Left", -1.0, mat_atp_l), ("Right", 1.0, mat_atp_r)):
        bm_j = bmesh.new()
        pts = [
            (0.00, sgn * 0.21, 0.08),
            (0.02, sgn * 0.24, 0.21),
            (0.01, sgn * 0.16, 0.34),
            (0.00, sgn * 0.045, 0.38),
        ]
        add_sleek_sweep(bm_j, pts, [0.026, 0.036, 0.032, 0.022], segs=12, cap=True, oval_ratio=0.76, smooth_steps=3)
        # Subtle outer ATPase pocket nodule
        add_icosphere(bm_j, radius=0.026, center=(0.02, sgn * 0.20, 0.28), subdivisions=2)
        add_mesh_obj(f"Topo_ATPase_Gate_{side}", bm_j, mat_s, smooth=True)

    # 3. Topo_DNA_Gate_Arch — sleek symmetric heart-like catalytic cleavage bridge around central X-axis cavity
    bm_a = bmesh.new()
    for sgn in (-1.0, 1.0):
        a_pts = [
            (0.00, sgn * 0.20, 0.08),
            (-0.02, sgn * 0.25, -0.02),
            (0.00, sgn * 0.20, -0.15),
            (0.02, sgn * 0.11, -0.22),
        ]
        add_sleek_sweep(bm_a, a_pts, [0.028, 0.038, 0.032, 0.024], segs=12, cap=True, oval_ratio=0.74, smooth_steps=3)
        # Inner catalytic WHIM cleavage bridge pinching gently toward central DNA channel
        c_pts = [
            (0.00, sgn * 0.21, 0.03),
            (0.03, sgn * 0.13, 0.01),
            (0.00, sgn * 0.08, -0.02),
        ]
        add_sleek_sweep(bm_a, c_pts, [0.018, 0.014, 0.011], segs=10, cap=True, smooth_steps=2)
    # Slim axial DNA-guide ring inside the catalytic cavity (YZ plane, hole along X)
    m_yz = Euler((0.0, math.pi / 2.0, 0.0), "XYZ").to_matrix().to_4x4()
    add_torus(bm_a, major_r=0.145, minor_r=0.011, major_segs=30, minor_segs=8, matrix=Matrix.Translation((0.0, 0.0, -0.03)) @ m_yz)
    add_mesh_obj("Topo_DNA_Gate_Arch", bm_a, mat_arch, smooth=True)

    # 4. Topo_C_Gate_Base — slender lower C-gate exit arch locking the bottom of the homodimer
    bm_b = bmesh.new()
    b_pts = [
        (0.00, -0.13, -0.21),
        (0.00, -0.08, -0.32),
        (0.00, 0.00, -0.35),
        (0.00, 0.08, -0.32),
        (0.00, 0.13, -0.21),
    ]
    add_sleek_sweep(bm_b, b_pts, [0.022, 0.020, 0.024, 0.020, 0.022], segs=12, cap=True, oval_ratio=0.78, smooth_steps=3)
    add_mesh_obj("Topo_C_Gate_Base", bm_b, mat_base, smooth=True)
    export_glb("topoisomerase_ii.glb")


# ---------------------------------------------------------------------------
# 26. Kinesin-1 Outward Microtubule Motor (v6 — sleek hand-over-hand walker)
#     Walks along local +X (staggered heads); microtubule at -Y (glTF), cargo at +Y (glTF)
#     Child meshes: Kinesin_Head_Left, Kinesin_Head_Right, Kinesin_Neck_Linker_Left,
#                   Kinesin_Neck_Linker_Right, Kinesin_Coiled_Coil_Stalk, Kinesin_Cargo_Light_Chains
# ---------------------------------------------------------------------------
def build_kinesin_motor():
    reset_scene()
    mat_head = make_mat("KinesinHeadMat", "#fb923c", roughness=0.26, metallic=0.12, emission="#c2410c", emission_strength=0.36)
    mat_neck = make_mat("KinesinNeckMat", "#facc15", roughness=0.24, metallic=0.14, emission="#ca8a04", emission_strength=0.44)
    mat_stalk = make_mat("KinesinStalkMat", "#2dd4bf", roughness=0.26, metallic=0.16, emission="#0f766e", emission_strength=0.34)
    mat_cargo = make_mat("KinesinCargoMat", "#38bdf8", roughness=0.26, metallic=0.14, emission="#0284c7", emission_strength=0.38)

    # 1 & 2. Staggered sleek teardrop/kidney motor heads (Left trailing at -X, Right leading at +X)
    head_specs = [
        ("Left", -0.105, -0.048, -0.37),
        ("Right", 0.105, 0.048, -0.34),
    ]
    for side, hx, hy, hz in head_specs:
        bm_h = bmesh.new()
        h_pts = [
            (hx - 0.055, hy, hz - 0.015),
            (hx - 0.010, hy, hz + 0.018),
            (hx + 0.045, hy, hz + 0.010),
            (hx + 0.070, hy, hz - 0.020),
        ]
        add_sleek_sweep(bm_h, h_pts, [0.022, 0.042, 0.036, 0.018], segs=12, cap=True, oval_ratio=0.72, smooth_steps=3)
        # Subtle microtubule-binding foot ridge underneath
        add_rod(bm_h, (hx - 0.035, hy, hz - 0.038), (hx + 0.045, hy, hz - 0.038), 0.011, 0.011, segs=8)
        add_mesh_obj(f"Kinesin_Head_{side}", bm_h, mat_head, smooth=True)

        # 3 & 4. Delicate articulated neck-linker ribbons sweeping smoothly up to coiled-coil neck
        bm_n = bmesh.new()
        n_pts = [
            (hx, hy, hz + 0.032),
            (hx * 0.55, hy * 0.65, -0.24),
            (hx * 0.16, hy * 0.20, -0.15),
            (0.0, 0.0, -0.11),
        ]
        add_sleek_sweep(bm_n, n_pts, [0.011, 0.0095, 0.0095, 0.010], segs=8, cap=True, smooth_steps=3)
        add_mesh_obj(f"Kinesin_Neck_Linker_{side}", bm_n, mat_neck, smooth=True)

    # 5. Kinesin_Coiled_Coil_Stalk — crisp twin-helix braided alpha-helical stalk rising smoothly upward
    bm_st = bmesh.new()
    for phase in (0.0, math.pi):
        st_pts = []
        for k in range(28):
            u = k / 27.0
            ang = phase + u * math.pi * 5.5
            r_braid = 0.014
            st_pts.append((r_braid * math.cos(ang), r_braid * math.sin(ang), -0.12 + u * 0.46))
        add_sleek_sweep(bm_st, st_pts, 0.009, segs=8, cap=True)
    add_mesh_obj("Kinesin_Coiled_Coil_Stalk", bm_st, mat_stalk, smooth=True)

    # 6. Kinesin_Cargo_Light_Chains — sleek forked TPR light-chain cargo adaptor cradle at top (+Z Blender = +Y glTF)
    bm_c = bmesh.new()
    for sgn in (-1.0, 1.0):
        c_pts = [
            (0.0, 0.0, 0.33),
            (sgn * 0.065, 0.0, 0.39),
            (sgn * 0.115, 0.0, 0.44),
        ]
        add_sleek_sweep(bm_c, c_pts, [0.014, 0.017, 0.013], segs=10, cap=True, smooth_steps=3)
        add_icosphere(bm_c, radius=0.022, center=(sgn * 0.12, 0.0, 0.445), subdivisions=2)
    add_torus(bm_c, major_r=0.115, minor_r=0.012, major_segs=28, minor_segs=8, matrix=Matrix.Translation((0.0, 0.0, 0.445)))
    add_mesh_obj("Kinesin_Cargo_Light_Chains", bm_c, mat_cargo, smooth=True)
    export_glb("kinesin_motor.glb")


# ---------------------------------------------------------------------------
# 27. IgG Antibody (Y-Shaped Immunoglobulin G, v6 — sleek structural ribbons)
#     Fc stem along -Y (glTF), Fab arms spread in XY plane (+Y, +/-X in glTF)
#     Child meshes: IgG_Fc_Stem, IgG_Hinge_Disulfide, IgG_Fab_Arm_Left,
#                   IgG_Fab_Arm_Right, IgG_Paratope_Tip_Left, IgG_Paratope_Tip_Right
# ---------------------------------------------------------------------------
def build_antibody_igg():
    reset_scene()
    mat_fc = make_mat("IgGFcMat", "#38bdf8", roughness=0.26, metallic=0.12, emission="#0284c7", emission_strength=0.30)
    mat_hinge = make_mat("IgGHingeMat", "#facc15", roughness=0.20, metallic=0.18, emission="#ca8a04", emission_strength=0.55)
    mat_fab = make_mat("IgGFabMat", "#2dd4bf", roughness=0.26, metallic=0.12, emission="#0f766e", emission_strength=0.32)
    mat_tip = make_mat("IgGParatopeMat", "#4ade80", roughness=0.20, metallic=0.16, emission="#16a34a", emission_strength=0.72)

    # 1. IgG_Fc_Stem — sleek twin parallel heavy-chain constant domains (CH2 + CH3) along -Z Blender (-Y glTF)
    bm_fc = bmesh.new()
    for sgn in (-1.0, 1.0):
        # CH3 lower domain + CH2 upper domain sculpted as slim linked beta-barrel beads
        pts = [
            (sgn * 0.042, 0.0, -0.44),
            (sgn * 0.048, 0.0, -0.34),
            (sgn * 0.036, 0.0, -0.24),
            (sgn * 0.048, 0.0, -0.14),
            (sgn * 0.036, 0.0, -0.04),
        ]
        add_sleek_sweep(bm_fc, pts, [0.018, 0.030, 0.016, 0.030, 0.017], segs=12, cap=True, oval_ratio=0.72, smooth_steps=3)
    add_mesh_obj("IgG_Fc_Stem", bm_fc, mat_fc, smooth=True)

    # 2. IgG_Hinge_Disulfide — slender flexible hinge bridge + twin crisp golden disulfide (S-S) cross-bars
    bm_hg = bmesh.new()
    for sgn in (-1.0, 1.0):
        add_sleek_sweep(bm_hg, [(sgn * 0.036, 0.0, -0.04), (sgn * 0.055, 0.0, 0.03), (sgn * 0.095, 0.0, 0.09)], [0.014, 0.012, 0.013], segs=10, cap=True, smooth_steps=3)
    add_rod(bm_hg, (-0.046, 0.0, -0.01), (0.046, 0.0, -0.01), 0.008, 0.008, segs=8)
    add_rod(bm_hg, (-0.055, 0.0, 0.025), (0.055, 0.0, 0.025), 0.008, 0.008, segs=8)
    add_mesh_obj("IgG_Hinge_Disulfide", bm_hg, mat_hinge, smooth=True)

    # 3-6. Articulated Fab Arms (Left = -X, Right = +X) with distinct Heavy + Light chains & glowing Paratope cups
    for side, sgn in (("Left", -1.0), ("Right", 1.0)):
        bm_f = bmesh.new()
        dir_v = Vector((sgn * 0.68, 0.0, 0.73)).normalized()
        perp_v = Vector((-sgn * 0.73, 0.0, 0.68)).normalized()
        origin = Vector((sgn * 0.092, 0.0, 0.088))

        # Inner Heavy Chain (CH1 + VH)
        hc_pts = [
            origin + dir_v * 0.00,
            origin + dir_v * 0.11 + perp_v * 0.012,
            origin + dir_v * 0.21,
            origin + dir_v * 0.31 + perp_v * 0.012,
            origin + dir_v * 0.40,
        ]
        add_sleek_sweep(bm_f, hc_pts, [0.015, 0.027, 0.015, 0.026, 0.015], segs=12, cap=True, oval_ratio=0.72, smooth_steps=3)

        # Outer Light Chain (CL + VL) running cleanly parallel alongside the Heavy Chain
        lc_off = -perp_v * 0.068
        lc_pts = [
            origin + lc_off + dir_v * 0.04,
            origin + lc_off + dir_v * 0.13,
            origin + lc_off + dir_v * 0.22,
            origin + lc_off + dir_v * 0.31,
            origin + lc_off + dir_v * 0.39,
        ]
        add_sleek_sweep(bm_f, lc_pts, [0.013, 0.024, 0.014, 0.024, 0.014], segs=12, cap=True, oval_ratio=0.72, smooth_steps=3)

        # Fine inter-chain disulfide link between Heavy and Light chain
        add_rod(bm_f, origin + dir_v * 0.08, origin + lc_off + dir_v * 0.08, 0.007, 0.007, segs=6)
        add_mesh_obj(f"IgG_Fab_Arm_{side}", bm_f, mat_fab, smooth=True)

        # Glowing concave Paratope antigen-binding pocket cup at the Fab tip
        bm_t = bmesh.new()
        tip_center = origin + dir_v * 0.425 + lc_off * 0.5
        cup_pts = [
            tip_center - perp_v * 0.048 + dir_v * 0.032,
            tip_center - perp_v * 0.028 - dir_v * 0.005,
            tip_center + dir_v * (-0.015),
            tip_center + perp_v * 0.028 - dir_v * 0.005,
            tip_center + perp_v * 0.048 + dir_v * 0.032,
        ]
        add_sleek_sweep(bm_t, cup_pts, [0.012, 0.017, 0.020, 0.017, 0.012], segs=10, cap=True, smooth_steps=3)
        add_mesh_obj(f"IgG_Paratope_Tip_{side}", bm_t, mat_tip, smooth=True)

    export_glb("antibody_igg.glb")

# ---------------------------------------------------------------------------
# 28. Prokaryotic Bacterium Host (E. coli-Style Rod Cutaway, v7 — sleek precision)
#     Lengthwise along local X (-1.25..+1.25); top landing wall at +Y (glTF) = +Z (Blender) = +0.62
#     Front cutaway window faces +Z (glTF) = -Y (Blender) to reveal cytoplasmic DNA injection!
#     Child meshes: Bact_Cell_Wall_Outer, Bact_Plasma_Membrane_Inner, Bact_Nucleoid_DNA,
#                   Bact_Plasmids, Bact_Ribosomes_70S, Bact_Pili_Fimbriae, Bact_Flagellum
# ---------------------------------------------------------------------------
def build_bacterium_host():
    reset_scene()
    mat_wall = make_mat("BactWallMat", "#16a34a", roughness=0.34, metallic=0.08, emission="#14532d", emission_strength=0.22)
    mat_inner = make_mat("BactInnerMemMat", "#2dd4bf", roughness=0.30, metallic=0.10, emission="#0f766e", emission_strength=0.26)
    mat_dna = make_mat("BactNucleoidMat", "#a78bfa", roughness=0.24, metallic=0.12, emission="#6d28d9", emission_strength=0.44)
    mat_plasmid = make_mat("BactPlasmidMat", "#38bdf8", roughness=0.20, metallic=0.16, emission="#0284c7", emission_strength=0.62)
    mat_ribo = make_mat("BactRibo70SMat", "#fde047", roughness=0.28, metallic=0.08, emission="#ca8a04", emission_strength=0.40)
    mat_pili = make_mat("BactPiliMat", "#86efac", roughness=0.30, metallic=0.10, emission="#15803d", emission_strength=0.28)
    mat_flag = make_mat("BactFlagellumMat", "#4ade80", roughness=0.24, metallic=0.16, emission="#16a34a", emission_strength=0.42)

    def make_capsule_cutaway(radius, half_cyl, thickness):
        bm = bmesh.new()
        segs_u = 40
        segs_v = 28
        rings = []
        # Parametric capsule along X from -(half_cyl+radius) to +(half_cyl+radius)
        for i in range(segs_u + 1):
            u = i / float(segs_u)
            if u < 0.25:
                t = u / 0.25
                phi = t * (math.pi * 0.5)
                x = -half_cyl - radius * math.cos(phi)
                r = max(0.004, radius * math.sin(phi))
            elif u <= 0.75:
                t = (u - 0.25) / 0.50
                x = -half_cyl + t * (2.0 * half_cyl)
                r = radius
            else:
                t = (u - 0.75) / 0.25
                phi = t * (math.pi * 0.5)
                x = half_cyl + radius * math.sin(phi)
                r = max(0.004, radius * math.cos(phi))
            ring = []
            for j in range(segs_v):
                ang = j * (2.0 * math.pi / segs_v)
                ring.append(bm.verts.new((x, r * math.cos(ang), r * math.sin(ang))))
            rings.append(ring)
        for i in range(segs_u):
            for j in range(segs_v):
                jn = (j + 1) % segs_v
                bm.faces.new((rings[i][j], rings[i + 1][j], rings[i + 1][jn], rings[i][jn]))
        # Cut open a clean front-viewing window facing -Y (Blender) = +Z (glTF)
        # Keep top (+Z > 0.36) intact so the Bacteriophage lands cleanly on the peptidoglycan wall!
        to_del = []
        for f in bm.faces:
            c = f.calc_center_median()
            if abs(c.x) < 0.88 and c.y < -0.18 and -0.44 < c.z < 0.36:
                to_del.append(f)
        bmesh.ops.delete(bm, geom=to_del, context="FACES")
        bmesh.ops.solidify(bm, geom=bm.faces[:] + bm.edges[:] + bm.verts[:], thickness=thickness)
        return bm

    # 1. Bact_Cell_Wall_Outer (peptidoglycan outer capsule, radius=0.62, length=2.48)
    bm_wall = make_capsule_cutaway(radius=0.62, half_cyl=0.62, thickness=0.030)
    add_mesh_obj("Bact_Cell_Wall_Outer", bm_wall, mat_wall, smooth=True)

    # 2. Bact_Plasma_Membrane_Inner (thin inner lipid membrane lining cutaway)
    bm_in = make_capsule_cutaway(radius=0.555, half_cyl=0.58, thickness=0.016)
    add_mesh_obj("Bact_Plasma_Membrane_Inner", bm_in, mat_inner, smooth=True)

    # 3. Bact_Nucleoid_DNA — sleek tangled supercoiled circular bacterial chromosome floating freely (no nucleus!)
    bm_dna = bmesh.new()
    dna_pts = []
    n_pts = 96
    for k in range(n_pts + 1):
        t = (k / float(n_pts)) * 2.0 * math.pi
        x = 0.56 * math.sin(t) + 0.14 * math.sin(3.0 * t + 0.5)
        y = 0.04 + 0.22 * math.cos(2.0 * t) + 0.08 * math.sin(5.0 * t)
        z = -0.02 + 0.24 * math.sin(2.0 * t + 0.7) * math.cos(t) + 0.07 * math.cos(4.0 * t)
        dna_pts.append((x, y, z))
    add_sleek_sweep(bm_dna, dna_pts, 0.016, segs=10, cap=False)
    add_mesh_obj("Bact_Nucleoid_DNA", bm_dna, mat_dna, smooth=True)

    # 4. Bact_Plasmids — 3 crisp small glowing circular plasmid DNA rings
    bm_pl = bmesh.new()
    for pos, rot, mr in (
        ((-0.64, -0.08, 0.08), (0.55, 0.25, 0.1), 0.105),
        ((0.68, -0.05, -0.08), (-0.45, 0.40, 0.2), 0.115),
        ((0.18, -0.18, -0.24), (0.85, -0.30, 0.4), 0.090),
    ):
        m = Matrix.Translation(pos) @ Euler(rot, "XYZ").to_matrix().to_4x4()
        add_torus(bm_pl, major_r=mr, minor_r=0.010, major_segs=26, minor_segs=8, matrix=m)
    add_mesh_obj("Bact_Plasmids", bm_pl, mat_plasmid, smooth=True)

    # 5. Bact_Ribosomes_70S — crisp tiny cytoplasmic 70S ribosome speckles
    bm_rib = bmesh.new()
    for i in range(26):
        u = (i + 0.5) / 26.0
        ang = i * 2.39996
        rx = -0.82 + u * 1.64
        rr = 0.18 + 0.24 * ((i % 4) / 3.0)
        ry = 0.06 + rr * math.cos(ang) * 0.78
        rz = rr * math.sin(ang) * 0.85
        add_icosphere(bm_rib, radius=0.021, center=(rx, ry, rz), subdivisions=1)
    add_mesh_obj("Bact_Ribosomes_70S", bm_rib, mat_ribo, smooth=True)

    # 6. Bact_Pili_Fimbriae — delicate slender hair-like pili radiating from intact outer wall
    bm_pili = bmesh.new()
    for i in range(28):
        u = (i + 0.5) / 28.0
        x0 = -1.02 + u * 2.04
        ang = i * 2.39996
        # Compute capsule radius at x0
        if abs(x0) <= 0.62:
            r0 = 0.62
        else:
            dx = abs(x0) - 0.62
            r0 = math.sqrt(max(0.02, 0.62 * 0.62 - dx * dx))
        ny, nz = math.cos(ang), math.sin(ang)
        # Skip the cutaway window & the top phage landing zone
        if abs(x0) < 0.92 and ny < -0.15 and -0.46 < nz < 0.38:
            continue
        if abs(x0) < 0.42 and nz > 0.72:
            continue
        p0 = Vector((x0, r0 * ny, r0 * nz))
        n_dir = Vector((0.18 * (1 if x0 >= 0 else -1), ny, nz)).normalized()
        p1 = p0 + n_dir * 0.11 + Vector((0.03, 0.02 * nz, -0.02 * ny))
        p2 = p0 + n_dir * 0.22 + Vector((0.06, 0.04 * nz, -0.03 * ny))
        add_sleek_sweep(bm_pili, [p0, p1, p2], [0.0065, 0.0045, 0.0025], segs=6, cap=True, smooth_steps=2)
    add_mesh_obj("Bact_Pili_Fimbriae", bm_pili, mat_pili, smooth=True)

    # 7. Bact_Flagellum — sleek helical whip-like flagellum + rotary basal-body motor collar at -X pole
    bm_fl = bmesh.new()
    m_col = Matrix.Translation((-1.24, 0.0, 0.0)) @ Euler((0.0, math.pi / 2.0, 0.0), "XYZ").to_matrix().to_4x4()
    add_torus(bm_fl, major_r=0.068, minor_r=0.015, major_segs=22, minor_segs=8, matrix=m_col)
    add_torus(bm_fl, major_r=0.048, minor_r=0.012, major_segs=18, minor_segs=8, matrix=m_col @ Matrix.Translation((0, 0, -0.035)))
    fl_pts, fl_rads = [], []
    for k in range(44):
        u = k / 43.0
        fx = -1.24 - u * 1.48
        amp = 0.02 + 0.16 * (u ** 0.85)
        ang = u * 2.0 * math.pi * 2.6
        fl_pts.append((fx, amp * math.cos(ang), amp * math.sin(ang)))
        fl_rads.append(0.018 * (1.0 - 0.65 * u))
    add_sleek_sweep(bm_fl, fl_pts, fl_rads, segs=10, cap=True)
    add_mesh_obj("Bact_Flagellum", bm_fl, mat_flag, smooth=True)
    export_glb("bacterium_host.glb")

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
    build_rna_polymerase_ii()
    build_topoisomerase_ii()
    build_kinesin_motor()
    build_antibody_igg()
    build_bacterium_host()
    total_kb = sum(p.stat().st_size for p in OUT.glob("*.glb")) / 1024.0
    print(f"All 28 v7 GLB models built successfully. Total payload: {total_kb:.1f} KB")


if __name__ == "__main__":
    import sys
    if "--only-v7" in sys.argv:
        build_bacterium_host()
        print("Built bacterium_host.glb cleanly.")
    elif "--only-v6" in sys.argv:
        build_rna_polymerase_ii()
        build_topoisomerase_ii()
        build_kinesin_motor()
        build_antibody_igg()
        print("Built 4 new v6 GLB models cleanly.")
    else:
        main()
