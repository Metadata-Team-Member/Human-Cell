"""Build sculptural 3D models for The Human Cell (cell.proteastar.com).

Run headless:
    blender -b --factory-startup --python blender/build_models.py

Exports clean, metadata-stripped .glb files to assets/models/.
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


def make_mat(name, hexstr, roughness=0.42, metallic=0.05, emission=None, emission_strength=0.0, alpha=1.0):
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


def add_uv_sphere(bm, radius, center=(0, 0, 0), segs=18, rings=12, scale=(1, 1, 1), rot=(0, 0, 0)):
    mat = Matrix.Translation(center) @ Euler(rot, "XYZ").to_matrix().to_4x4() @ Matrix.Diagonal((scale[0], scale[1], scale[2], 1.0))
    bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=rings, radius=radius, matrix=mat)


def add_icosphere(bm, radius, center=(0, 0, 0), subdivisions=2, scale=(1, 1, 1)):
    mat = Matrix.Translation(center) @ Matrix.Diagonal((scale[0], scale[1], scale[2], 1.0))
    bmesh.ops.create_icosphere(bm, subdivisions=subdivisions, radius=radius, matrix=mat)


def add_cylinder(bm, r1, r2, depth, segs=16, center=(0, 0, 0), rot=(0, 0, 0)):
    mat = Matrix.Translation(center) @ Euler(rot, "XYZ").to_matrix().to_4x4()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segs, radius1=r1, radius2=r2, depth=depth, matrix=mat)


def add_tube(bm, points, radius, segs=12, cap=True, radius_fn=None):
    """Sweep a circular cross-section along a 3D polyline."""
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


def make_shell_bowl(radius_out, radius_in, z_cut=0.18, segs=56, rings=24, invert=False):
    """Build a thick hollow hemispherical bowl (or upper lid if invert=True)."""
    bm = bmesh.new()
    # phi from south pole (-pi/2) to cut angle, or cut angle to north pole (+pi/2)
    phi_cut = math.asin(max(-0.98, min(0.98, z_cut / radius_out)))
    if not invert:
        phis = [(-math.pi / 2.0) + (phi_cut + math.pi / 2.0) * (i / rings) for i in range(rings + 1)]
    else:
        phis = [phi_cut + (math.pi / 2.0 - phi_cut) * (i / rings) for i in range(rings + 1)]

    def build_surface(r, flip=False):
        surf_rings = []
        for idx, phi in enumerate(phis):
            cp, sp = math.cos(phi), math.sin(phi)
            if cp < 1e-4:
                v = bm.verts.new((0.0, 0.0, r * sp))
                surf_rings.append([v])
            else:
                ring = []
                for j in range(segs):
                    a = 2.0 * math.pi * j / segs
                    ring.append(bm.verts.new((r * cp * math.cos(a), r * cp * math.sin(a), r * sp)))
                surf_rings.append(ring)
        for i in range(len(surf_rings) - 1):
            r0, r1 = surf_rings[i], surf_rings[i + 1]
            if len(r0) == 1:
                v = r0[0]
                for j in range(segs):
                    jn = (j + 1) % segs
                    tri = (v, r1[jn], r1[j]) if not flip else (v, r1[j], r1[jn])
                    bm.faces.new(tri)
            elif len(r1) == 1:
                v = r1[0]
                for j in range(segs):
                    jn = (j + 1) % segs
                    tri = (r0[j], r0[jn], v) if not flip else (r0[jn], r0[j], v)
                    bm.faces.new(tri)
            else:
                for j in range(segs):
                    jn = (j + 1) % segs
                    quad = (r0[j], r0[jn], r1[jn], r1[j]) if not flip else (r0[jn], r0[j], r1[j], r1[jn])
                    bm.faces.new(quad)
        return surf_rings

    outer_rings = build_surface(radius_out, flip=False)
    inner_rings = build_surface(radius_in, flip=True)
    # Stitch rim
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
    """Strip generator/author/file-path metadata from a binary glTF (.glb) file."""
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
# 1. Plasma Membrane (Cutaway Hemisphere + Transmembrane Channels & Receptors)
# ---------------------------------------------------------------------------
def build_plasma_membrane_cutaway():
    reset_scene()
    mat_outer = make_mat("MembraneOuter", "#2b6f8f", roughness=0.38, metallic=0.06, emission="#123a4f", emission_strength=0.18)
    mat_rim = make_mat("MembraneRim", "#63d2c6", roughness=0.32, metallic=0.08, emission="#2ca69c", emission_strength=0.32)
    mat_channel = make_mat("ProteinChannel", "#f2a93b", roughness=0.30, metallic=0.15, emission="#9a5c10", emission_strength=0.22)
    mat_receptor = make_mat("SurfaceReceptor", "#5eead4", roughness=0.26, metallic=0.12, emission="#2dd4bf", emission_strength=0.45)

    # Outer thick bilayer bowl (cut slightly above equator so interior sits cleanly inside)
    bm_bowl = make_shell_bowl(radius_out=5.0, radius_in=4.74, z_cut=0.12, segs=64, rings=24, invert=False)
    add_mesh_obj("PlasmaMembraneBowl", bm_bowl, mat_outer)

    # Highlighted phospholipid bilayer cross-section rim ring
    bm_rim = bmesh.new()
    add_torus(bm_rim, major_r=4.87, minor_r=0.145, major_segs=64, minor_segs=12, matrix=Matrix.Translation((0, 0, 0.12)))
    add_mesh_obj("BilayerRim", bm_rim, mat_rim)

    # Transmembrane protein channels around the cutaway rim and lower membrane
    bm_chan = bmesh.new()
    channel_angles = [0.25, 0.95, 1.75, 2.55, 3.35, 4.15, 4.95, 5.65]
    for idx, a in enumerate(channel_angles):
        elev = -0.18 - 0.18 * (idx % 3)
        r = 4.90
        pos = Vector((r * math.cos(elev) * math.cos(a), r * math.cos(elev) * math.sin(a), r * math.sin(elev)))
        normal = pos.normalized()
        rot_q = Vector((0, 0, 1)).rotation_difference(normal)
        m = Matrix.Translation(pos) @ rot_q.to_matrix().to_4x4()
        add_torus(bm_chan, major_r=0.16, minor_r=0.07, major_segs=14, minor_segs=8, matrix=m @ Matrix.Translation((0, 0, 0.08)))
        bmesh.ops.create_cone(bm_chan, cap_ends=True, cap_tris=False, segments=12, radius1=0.14, radius2=0.16, depth=0.36, matrix=m)
    add_mesh_obj("TransmembraneChannels", bm_chan, mat_channel)

    # Surface glycoprotein receptors (including prominent viral docking receptor at angle 0, slightly above rim)
    bm_rec = bmesh.new()
    rec_positions = [
        (0.0, 0.02, True),   # primary viral receptor on right (+X) side
        (1.3, -0.05, False),
        (2.9, -0.08, False),
        (4.5, -0.05, False),
    ]
    for a, elev, is_primary in rec_positions:
        r = 5.0
        pos = Vector((r * math.cos(elev) * math.cos(a), r * math.cos(elev) * math.sin(a), r * math.sin(elev)))
        normal = pos.normalized()
        rot_q = Vector((0, 0, 1)).rotation_difference(normal)
        m = Matrix.Translation(pos) @ rot_q.to_matrix().to_4x4()
        s = 1.35 if is_primary else 0.9
        # Stalk
        bmesh.ops.create_cone(bm_rec, cap_ends=True, cap_tris=False, segments=10, radius1=0.055 * s, radius2=0.065 * s, depth=0.32 * s, matrix=m @ Matrix.Translation((0, 0, 0.14 * s)))
        # Y-shaped receptor fork arms
        for sign in (-1, 1):
            arm_m = m @ Matrix.Translation((0, 0, 0.28 * s)) @ Euler((0, sign * 0.55, 0), "XYZ").to_matrix().to_4x4() @ Matrix.Translation((0, 0, 0.13 * s))
            bmesh.ops.create_cone(bm_rec, cap_ends=True, cap_tris=False, segments=10, radius1=0.045 * s, radius2=0.075 * s, depth=0.26 * s, matrix=arm_m)
    add_mesh_obj("SurfaceReceptors", bm_rec, mat_receptor)

    export_glb("plasma_membrane_cutaway.glb")


# ---------------------------------------------------------------------------
# 2. Plasma Membrane Translucent Upper Dome (Whole Cell toggle)
# ---------------------------------------------------------------------------
def build_plasma_membrane_shell():
    reset_scene()
    mat_dome = make_mat("MembraneDome", "#48a9c5", roughness=0.22, metallic=0.05, emission="#164e63", emission_strength=0.14, alpha=0.24)
    bm = make_shell_bowl(radius_out=5.02, radius_in=4.90, z_cut=0.12, segs=48, rings=18, invert=True)
    add_mesh_obj("PlasmaMembraneDome", bm, mat_dome)
    export_glb("plasma_membrane_shell.glb")


# ---------------------------------------------------------------------------
# 3 & 4. Nucleus (Lower Cutaway Bowl + Nucleolus + Chromatin, and Openable Upper Lid)
# ---------------------------------------------------------------------------
def add_nuclear_pores(bm, radius, z_min, z_max, count):
    """Distribute sculpted octagonal Nuclear Pore Complexes across a spherical band."""
    golden = math.pi * (3.0 - math.sqrt(5.0))
    placed = 0
    for i in range(count * 3):
        y = 1.0 - (i / float(count * 3 - 1)) * 2.0
        z = y * radius
        if z < z_min or z > z_max:
            continue
        r_xy = math.sqrt(max(0.0, 1.0 - y * y))
        theta = golden * i
        pos = Vector((math.cos(theta) * r_xy * radius, math.sin(theta) * r_xy * radius, z))
        normal = pos.normalized()
        rot_q = Vector((0, 0, 1)).rotation_difference(normal)
        m = Matrix.Translation(pos) @ rot_q.to_matrix().to_4x4()
        add_torus(bm, major_r=0.11, minor_r=0.036, major_segs=8, minor_segs=6, matrix=m)
        placed += 1
        if placed >= count:
            break


def build_nucleus():
    # Lower bowl + nucleolus + chromatin
    reset_scene()
    mat_env = make_mat("NuclearEnvelope", "#5b4bb7", roughness=0.36, metallic=0.08, emission="#31247a", emission_strength=0.26)
    mat_pore = make_mat("NuclearPore", "#c4b5fd", roughness=0.28, metallic=0.14, emission="#8b5cf6", emission_strength=0.35)
    mat_nucleolus = make_mat("Nucleolus", "#f472b6", roughness=0.34, metallic=0.06, emission="#be185d", emission_strength=0.38)
    mat_chromatin = make_mat("Chromatin", "#a78bfa", roughness=0.40, metallic=0.04, emission="#6d28d9", emission_strength=0.22)

    bm_bowl = make_shell_bowl(radius_out=1.65, radius_in=1.50, z_cut=0.02, segs=48, rings=18, invert=False)
    add_mesh_obj("NucleusLowerEnvelope", bm_bowl, mat_env)

    bm_pores = bmesh.new()
    add_nuclear_pores(bm_pores, radius=1.65, z_min=-1.52, z_max=-0.16, count=20)
    add_mesh_obj("NucleusLowerPores", bm_pores, mat_pore)

    # Dense central Nucleolus (slightly tucked lower-back so DNA replication sits proudly in front)
    bm_nuc = bmesh.new()
    add_icosphere(bm_nuc, radius=0.44, center=(-0.22, 0.25, -0.35), subdivisions=3)
    add_mesh_obj("Nucleolus", bm_nuc, mat_nucleolus)

    # Coiled chromatin fibres resting in lower nuclear hemisphere
    bm_chr = bmesh.new()
    for strand in range(4):
        pts = []
        base_ang = strand * (math.pi / 2.0) + 0.3
        for k in range(28):
            t = k / 27.0
            ang = base_ang + t * 3.8
            rad = 0.55 + 0.55 * math.sin(t * math.pi)
            z = -0.25 - 0.72 * t + 0.16 * math.sin(t * 9.0)
            pts.append((rad * math.cos(ang), rad * math.sin(ang), z))
        add_tube(bm_chr, pts, radius=0.042, segs=7)
    add_mesh_obj("ChromatinStrands", bm_chr, mat_chromatin)
    export_glb("nucleus_lower.glb")

    # Upper openable dome lid
    reset_scene()
    mat_env = make_mat("NuclearEnvelopeLid", "#6d5bd0", roughness=0.34, metallic=0.08, emission="#3b2c91", emission_strength=0.28)
    mat_pore = make_mat("NuclearPoreLid", "#ddd6fe", roughness=0.26, metallic=0.14, emission="#a78bfa", emission_strength=0.40)

    bm_lid = make_shell_bowl(radius_out=1.65, radius_in=1.50, z_cut=0.02, segs=48, rings=18, invert=True)
    add_mesh_obj("NucleusUpperEnvelope", bm_lid, mat_env)

    bm_pores = bmesh.new()
    add_nuclear_pores(bm_pores, radius=1.65, z_min=0.18, z_max=1.52, count=22)
    add_mesh_obj("NucleusUpperPores", bm_pores, mat_pore)
    export_glb("nucleus_lid.glb")


# ---------------------------------------------------------------------------
# 5. Mitochondrion (Cutaway Outer Membrane + Serpentine Inner Cristae)
# ---------------------------------------------------------------------------
def build_mitochondrion():
    reset_scene()
    mat_outer = make_mat("MitoOuter", "#e06d44", roughness=0.36, metallic=0.06, emission="#7c2d12", emission_strength=0.20)
    mat_matrix = make_mat("MitoMatrix", "#f59e0b", roughness=0.42, metallic=0.05, emission="#b45309", emission_strength=0.28)
    mat_cristae = make_mat("MitoCristae", "#fde68a", roughness=0.30, metallic=0.08, emission="#f59e0b", emission_strength=0.36)

    # Bean-shaped outer capsule cutaway (lower half + curved ends)
    bm_out = bmesh.new()
    segs_u = 36
    segs_v = 18
    length = 1.35
    rad = 0.44
    rings = []
    for i in range(segs_u + 1):
        u = (i / segs_u) * 2.0 - 1.0  # -1..1
        x = u * (length * 0.5)
        bend_y = 0.14 * (1.0 - u * u)
        profile_r = rad * math.sqrt(max(0.015, 1.0 - u * u))
        ring = []
        # Sweep only bottom + sides (-pi*1.08 to +0.08*pi) so top is open cutaway
        for j in range(segs_v + 1):
            ang = -math.pi * 1.08 + (math.pi * 1.16) * (j / segs_v)
            y = bend_y + profile_r * math.cos(ang)
            z = profile_r * math.sin(ang)
            ring.append(bm_out.verts.new((x, y, z)))
        rings.append(ring)
    for i in range(segs_u):
        for j in range(segs_v):
            bm_out.faces.new((rings[i][j], rings[i + 1][j], rings[i + 1][j + 1], rings[i][j + 1]))
    # Solidify outer shell slightly
    bmesh.ops.solidify(bm_out, geom=bm_out.faces[:] + bm_out.edges[:] + bm_out.verts[:], thickness=0.065)
    add_mesh_obj("MitoOuterMembrane", bm_out, mat_outer)

    # Matrix bed
    bm_mat = bmesh.new()
    add_uv_sphere(bm_mat, radius=0.34, center=(0, 0.08, -0.06), segs=22, rings=12, scale=(1.75, 0.92, 0.55))
    add_mesh_obj("MitoMatrixBed", bm_mat, mat_matrix)

    # Serpentine folded cristae ribbon inside
    bm_cr = bmesh.new()
    pts = []
    folds = 9
    for k in range(folds * 10 + 1):
        t = k / float(folds * 10)
        x = (t * 2.0 - 1.0) * 0.52
        env = math.sqrt(max(0.05, 1.0 - ((t * 2.0 - 1.0) ** 2)))
        y = 0.08 + math.sin(t * folds * math.pi) * 0.24 * env
        z = 0.06 + 0.04 * math.cos(t * folds * math.pi)
        pts.append((x, y, z))
    add_tube(bm_cr, pts, radius=0.045, segs=8)
    add_mesh_obj("MitoCristae", bm_cr, mat_cristae)

    export_glb("mitochondrion.glb")


# ---------------------------------------------------------------------------
# 6. Rough Endoplasmic Reticulum (Concentric Cisternae + Studded Ribosomes)
# ---------------------------------------------------------------------------
def build_rough_er():
    reset_scene()
    mat_er = make_mat("RoughERCisternae", "#2d9cdb", roughness=0.38, metallic=0.05, emission="#0c4a6e", emission_strength=0.22)
    mat_rib = make_mat("BoundRibosomes", "#facc15", roughness=0.32, metallic=0.10, emission="#ca8a04", emission_strength=0.32)

    bm_er = bmesh.new()
    bm_rib = bmesh.new()

    layers = [
        (1.98, 0.58, -1.35, 1.30, -0.08),
        (2.30, 0.52, -1.15, 1.15, -0.14),
        (2.62, 0.44, -0.92, 0.96, -0.20),
    ]
    for layer_idx, (rad, height, a0, a1, z_mid) in enumerate(layers):
        segs_a = 28
        segs_z = 8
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
            # Place bound ribosomes along outer face
            if i % 2 == 1:
                for rz_t in (0.25, 0.55, 0.82):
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


# ---------------------------------------------------------------------------
# 7. Smooth Endoplasmic Reticulum (Branching Tubular Network)
# ---------------------------------------------------------------------------
def build_smooth_er():
    reset_scene()
    mat_ser = make_mat("SmoothER", "#38bdf8", roughness=0.34, metallic=0.06, emission="#0284c7", emission_strength=0.22)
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
    # Rounded junctions
    for pts in branches:
        for p in (pts[0], pts[-1]):
            add_icosphere(bm, radius=0.095, center=p, subdivisions=2)

    add_mesh_obj("SmoothERTubules", bm, mat_ser)
    export_glb("smooth_er.glb")


# ---------------------------------------------------------------------------
# 8. Golgi Apparatus (Stacked Curved Cisternae + Budding Secretory Vesicles)
# ---------------------------------------------------------------------------
def build_golgi():
    reset_scene()
    mat_golgi = make_mat("GolgiCisternae", "#f4a261", roughness=0.35, metallic=0.06, emission="#9a3412", emission_strength=0.22)
    mat_ves = make_mat("SecretoryVesicles", "#fdba74", roughness=0.28, metallic=0.08, emission="#ea580c", emission_strength=0.32)

    bm_g = bmesh.new()
    for s in range(5):
        y_off = (s - 2.0) * 0.22
        arc_len = 1.25 - abs(s - 2.0) * 0.16
        curve = 0.26 + s * 0.04
        pts = []
        for k in range(19):
            t = (k / 18.0) * 2.0 - 1.0  # -1..1
            x = t * arc_len * 0.55
            y = y_off + curve * (1.0 - t * t)
            z = 0.05 * math.sin(t * math.pi)
            pts.append((x, y, z))
        # Swollen rims at ends of each cisterna
        add_tube(bm_g, pts, radius=0.068, segs=10, radius_fn=lambda u: 0.062 + 0.042 * (abs(u * 2.0 - 1.0) ** 3))
    add_mesh_obj("GolgiStack", bm_g, mat_golgi)

    bm_v = bmesh.new()
    vesicles = [
        (0.84, 0.06, 0.08, 0.10),
        (0.95, 0.34, -0.05, 0.085),
        (-0.82, 0.14, 0.06, 0.095),
        (-0.74, -0.26, -0.04, 0.08),
        (0.32, 0.82, 0.12, 0.11),
        (-0.24, 0.88, -0.06, 0.09),
        (0.08, 1.08, 0.04, 0.105),
    ]
    for vx, vy, vz, vr in vesicles:
        add_icosphere(bm_v, radius=vr, center=(vx, vy, vz), subdivisions=2)
    add_mesh_obj("GolgiVesicles", bm_v, mat_ves)
    export_glb("golgi_apparatus.glb")


# ---------------------------------------------------------------------------
# 9. Centrosome (Orthogonal Pair of 9-Triplet Centrioles)
# ---------------------------------------------------------------------------
def build_centrosome():
    reset_scene()
    mat_cen = make_mat("CentrioleBlades", "#4ade80", roughness=0.30, metallic=0.14, emission="#15803d", emission_strength=0.30)
    bm = bmesh.new()

    def add_centriole(center, rot_euler):
        base_m = Matrix.Translation(center) @ Euler(rot_euler, "XYZ").to_matrix().to_4x4()
        for i in range(9):
            a = 2.0 * math.pi * i / 9.0
            for t in (-1, 0, 1):
                r = 0.21 + t * 0.032
                ang = a + t * 0.12
                pos = Vector((r * math.cos(ang), r * math.sin(ang), 0.0))
                m = base_m @ Matrix.Translation(pos)
                bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=8, radius1=0.028, radius2=0.028, depth=0.62, matrix=m)

    add_centriole((-0.24, 0.0, 0.0), (0.0, 0.0, 0.0))
    add_centriole((0.28, 0.10, 0.04), (math.pi / 2.0, 0.25, 0.4))
    add_mesh_obj("CentrosomePair", bm, mat_cen)
    export_glb("centrosome.glb")


# ---------------------------------------------------------------------------
# 10. Lysosome (Sculpted Digestive Vesicle with Distinct Enzyme Studs)
# ---------------------------------------------------------------------------
def build_lysosome():
    reset_scene()
    mat_body = make_mat("LysosomeBody", "#fb7185", roughness=0.36, metallic=0.06, emission="#9f1239", emission_strength=0.26)
    mat_band = make_mat("LysosomeBand", "#fda4af", roughness=0.28, metallic=0.12, emission="#e11d48", emission_strength=0.32)

    bm = bmesh.new()
    add_icosphere(bm, radius=0.30, subdivisions=3)
    add_mesh_obj("LysosomeSphere", bm, mat_body)

    bm_b = bmesh.new()
    add_torus(bm_b, major_r=0.30, minor_r=0.032, major_segs=20, minor_segs=8)
    for ang in (0, math.pi / 2, math.pi, 3 * math.pi / 2):
        add_icosphere(bm_b, radius=0.055, center=(0.28 * math.cos(ang), 0.28 * math.sin(ang), 0.14), subdivisions=1)
        add_icosphere(bm_b, radius=0.055, center=(0.28 * math.cos(ang + 0.78), 0.28 * math.sin(ang + 0.78), -0.14), subdivisions=1)
    add_mesh_obj("LysosomeEnzymeStuds", bm_b, mat_band)
    export_glb("lysosome.glb")


# ---------------------------------------------------------------------------
# 11. Peroxisome (Distinct Faceted Crystalline-Core Vesicle)
# ---------------------------------------------------------------------------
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
# 12. Enveloped Virus Particle (Spiked Glycoproteins + Lipid Envelope)
# ---------------------------------------------------------------------------
def build_virus_particle():
    reset_scene()
    mat_env = make_mat("VirusEnvelope", "#f43f5e", roughness=0.34, metallic=0.08, emission="#be123c", emission_strength=0.40)
    mat_spike = make_mat("VirusSpikes", "#fbbf24", roughness=0.28, metallic=0.12, emission="#d97706", emission_strength=0.48)

    bm_e = bmesh.new()
    add_icosphere(bm_e, radius=0.26, subdivisions=2)
    add_mesh_obj("VirusEnvelopeSphere", bm_e, mat_env)

    bm_s = bmesh.new()
    # 20 spikes distributed via Fibonacci sphere
    n_spikes = 20
    golden = math.pi * (3.0 - math.sqrt(5.0))
    for i in range(n_spikes):
        y = 1.0 - (i / float(n_spikes - 1)) * 2.0
        r_xy = math.sqrt(max(0.0, 1.0 - y * y))
        theta = golden * i
        normal = Vector((math.cos(theta) * r_xy, math.sin(theta) * r_xy, y)).normalized()
        rot_q = Vector((0, 0, 1)).rotation_difference(normal)
        m = Matrix.Translation(normal * 0.25) @ rot_q.to_matrix().to_4x4()
        # Spike stalk
        bmesh.ops.create_cone(bm_s, cap_ends=True, cap_tris=False, segments=8, radius1=0.022, radius2=0.030, depth=0.16, matrix=m @ Matrix.Translation((0, 0, 0.07)))
        # Trimeric club head (3 small lobes)
        for k in range(3):
            a = 2.0 * math.pi * k / 3.0
            lobe_m = m @ Matrix.Translation((0.030 * math.cos(a), 0.030 * math.sin(a), 0.16))
            bmesh.ops.create_icosphere(bm_s, subdivisions=1, radius=0.036, matrix=lobe_m)
    add_mesh_obj("VirusSpikeProteins", bm_s, mat_spike)
    export_glb("virus_particle.glb")


# ---------------------------------------------------------------------------
# 13. Viral Capsid (Uncoated Icosahedral Protein Shell)
# ---------------------------------------------------------------------------
def build_virus_capsid():
    reset_scene()
    mat_cap = make_mat("ViralCapsid", "#fb7185", roughness=0.26, metallic=0.18, emission="#e11d48", emission_strength=0.45)
    mat_core = make_mat("ViralGenomeGlow", "#fde047", roughness=0.25, metallic=0.05, emission="#facc15", emission_strength=0.75)

    bm_c = bmesh.new()
    bmesh.ops.create_icosphere(bm_c, subdivisions=1, radius=0.22)
    add_mesh_obj("CapsidShell", bm_c, mat_cap, smooth=False)

    bm_g = bmesh.new()
    add_icosphere(bm_g, radius=0.14, subdivisions=2)
    add_mesh_obj("CapsidCore", bm_g, mat_core, smooth=True)
    export_glb("virus_capsid.glb")


def main():
    build_plasma_membrane_cutaway()
    build_plasma_membrane_shell()
    build_nucleus()
    build_mitochondrion()
    build_rough_er()
    build_smooth_er()
    build_golgi()
    build_centrosome()
    build_lysosome()
    build_peroxisome()
    build_virus_particle()
    build_virus_capsid()
    total_kb = sum(p.stat().st_size for p in OUT.glob("*.glb")) / 1024.0
    print(f"All 13 GLB models built successfully. Total payload: {total_kb:.1f} KB")


if __name__ == "__main__":
    main()
