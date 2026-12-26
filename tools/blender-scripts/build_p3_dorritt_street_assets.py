"""
SOL-05 (SYNC-005): Custom Blender 5.2 PBR Models for Dorritt Street (1-36) & Pottery Green.

Builds and exports 6 custom bevelled, UV-mapped, multi-material PBR `.glb` assets
reusing the SOL-02 Master Lane Cove PBR Material Library (`packages/assets/materials/`):
  1. bldg_hero_dorritt_01_safehouse.glb  (1 Dorritt St — Enterable Federation Brick Safehouse)
  2. bldg_kit_federation_red_brick.glb   (Lower North Shore 1920s Federation home kit)
  3. bldg_kit_californian_bungalow.glb   (Sydney Californian Bungalow double-gable kit)
  4. bldg_kit_north_shore_duplex.glb     (Rendered + Spotted Gum timber batten duplex kit)
  5. bldg_kit_modern_townhouse.glb       (Contemporary Lane Cove architectural townhouse kit)
  6. env_hero_pottery_green_oval.glb     (1 Phoenix St — Pottery Green Oval + Bushcare Creek + Speed Cushions)

Outputs:
  - apps/game/public/assets/models/<assetId>.glb
  - assets-src/blender/hero/p3_dorritt_street_and_pottery_green.blend
  - Updates packages/assets/manifest.json with registered `models` entries.
"""
import json
import math
import os
import random
import struct
import tempfile
import zlib
import bpy
import bmesh
import numpy as np
from mathutils import Euler, Vector

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
PKG_MATS_DIR = os.path.join(REPO_ROOT, 'packages', 'assets', 'materials')
PKG_MANIFEST = os.path.join(REPO_ROOT, 'packages', 'assets', 'manifest.json')
MODELS_OUT_DIR = os.path.join(REPO_ROOT, 'apps', 'game', 'public', 'assets', 'models')
HERO_BLEND_DIR = os.path.join(REPO_ROOT, 'assets-src', 'blender', 'hero')
os.makedirs(MODELS_OUT_DIR, exist_ok=True)
os.makedirs(HERO_BLEND_DIR, exist_ok=True)


def write_rgb_png(filepath, rgb_u8):
    h, w, _ = rgb_u8.shape
    filtered = np.empty((h, w * 3 + 1), dtype=np.uint8)
    filtered[:, 0] = 1
    flat = rgb_u8.reshape(h, w * 3)
    filtered[:, 1:4] = flat[:, 0:3]
    filtered[:, 4:] = (flat[:, 3:].astype(np.int16) - flat[:, :-3].astype(np.int16)) & 0xFF

    def chunk(tag, data):
        return (
            struct.pack('>I', len(data))
            + tag
            + data
            + struct.pack('>I', zlib.crc32(tag + data) & 0xFFFFFFFF)
        )

    ihdr = struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0)
    idat = zlib.compress(filtered.tobytes(), level=4)
    with open(filepath, 'wb') as f:
        f.write(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', ihdr) + chunk(b'IDAT', idat) + chunk(b'IEND', b''))


def load_or_make_cached_512_maps(mat_id):
    """Downsamples SOL-02 2K PNG maps once into temp 512px PNGs for compact GLB embedding."""
    tmp_dir = os.path.join(tempfile.gettempdir(), 'cove_p1_embed_512')
    os.makedirs(tmp_dir, exist_ok=True)
    paths = {}
    for map_key in ('albedo', 'normal', 'orm'):
        dst = os.path.join(tmp_dir, f"{mat_id}_{map_key}.png")
        if not os.path.exists(dst):
            src = os.path.join(PKG_MATS_DIR, mat_id, f"{map_key}.png")
            img = bpy.data.images.load(src)
            img.scale(512, 512)
            img.filepath_raw = dst
            img.file_format = 'PNG'
            img.save()
            bpy.data.images.remove(img)
        paths[map_key] = dst
    return paths


def make_procedural_accent_material(name, base_rgb, rough=0.55, met=0.0, noise_amp=0.06, size=128):
    """Generates a compact textured PBR material (no flat solid-color materials!)."""
    rng = np.random.default_rng(abs(hash(name)) % (2**31))
    grid = rng.random((size, size), dtype=np.float32)
    # Smooth 3x3 average for realistic micro-variation
    smooth = (
        grid
        + np.roll(grid, 1, axis=0)
        + np.roll(grid, -1, axis=0)
        + np.roll(grid, 1, axis=1)
        + np.roll(grid, -1, axis=1)
    ) / 5.0

    r = np.clip(base_rgb[0] + (smooth - 0.5) * noise_amp, 0.0, 1.0)
    g = np.clip(base_rgb[1] + (smooth - 0.5) * noise_amp, 0.0, 1.0)
    b = np.clip(base_rgb[2] + (smooth - 0.5) * noise_amp, 0.0, 1.0)
    alb = np.clip(np.stack([r, g, b], axis=-1) * 255.0, 0, 255).astype(np.uint8)

    ao_c = np.clip((0.90 + 0.10 * smooth) * 255.0, 0, 255).astype(np.uint8)
    rgh_c = np.clip((rough + (smooth - 0.5) * 0.08) * 255.0, 15, 250).astype(np.uint8)
    met_c = np.full((size, size), int(met * 255.0), dtype=np.uint8)
    orm = np.stack([ao_c, rgh_c, met_c], axis=-1)

    dx = (np.roll(smooth, -1, axis=1) - np.roll(smooth, 1, axis=1)) * 1.6
    dy = (np.roll(smooth, -1, axis=0) - np.roll(smooth, 1, axis=0)) * 1.6
    nz = np.ones_like(smooth)
    inv = 1.0 / np.sqrt(dx * dx + dy * dy + nz * nz)
    nrm = np.clip((np.stack([-dx * inv, dy * inv, nz * inv], axis=-1) * 0.5 + 0.5) * 255.0, 0, 255).astype(np.uint8)

    tmp_dir = os.path.join(tempfile.gettempdir(), 'cove_p3_accents')
    os.makedirs(tmp_dir, exist_ok=True)
    alb_p = os.path.join(tmp_dir, f"{name}_alb.png")
    orm_p = os.path.join(tmp_dir, f"{name}_orm.png")
    nrm_p = os.path.join(tmp_dir, f"{name}_nrm.png")
    write_rgb_png(alb_p, alb)
    write_rgb_png(orm_p, orm)
    write_rgb_png(nrm_p, nrm)
    return build_blender_mat(name, alb_p, nrm_p, orm_p, normal_scale=0.6)


def build_blender_mat(name, alb_p, nrm_p, orm_p, normal_scale=0.9, double_sided=False, emissive_rgb=None):
    alb_img = bpy.data.images.load(alb_p, check_existing=True)
    alb_img.colorspace_settings.name = 'sRGB'
    orm_img = bpy.data.images.load(orm_p, check_existing=True)
    orm_img.colorspace_settings.name = 'Non-Color'
    nrm_img = bpy.data.images.load(nrm_p, check_existing=True)
    nrm_img.colorspace_settings.name = 'Non-Color'

    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    mat.use_backface_culling = not double_sided
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new('ShaderNodeOutputMaterial')
    bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')

    tex_alb = nt.nodes.new('ShaderNodeTexImage')
    tex_alb.image = alb_img
    nt.links.new(tex_alb.outputs['Color'], bsdf.inputs['Base Color'])

    tex_orm = nt.nodes.new('ShaderNodeTexImage')
    tex_orm.image = orm_img
    sep = nt.nodes.new('ShaderNodeSeparateColor')
    nt.links.new(tex_orm.outputs['Color'], sep.inputs['Color'])
    nt.links.new(sep.outputs['Green'], bsdf.inputs['Roughness'])
    nt.links.new(sep.outputs['Blue'], bsdf.inputs['Metallic'])

    tex_nrm = nt.nodes.new('ShaderNodeTexImage')
    tex_nrm.image = nrm_img
    nrm_map = nt.nodes.new('ShaderNodeNormalMap')
    nrm_map.inputs['Strength'].default_value = normal_scale
    nt.links.new(tex_nrm.outputs['Color'], nrm_map.inputs['Color'])
    nt.links.new(nrm_map.outputs['Normal'], bsdf.inputs['Normal'])

    if emissive_rgb is not None:
        bsdf.inputs['Emission Color'].default_value = (emissive_rgb[0], emissive_rgb[1], emissive_rgb[2], 1.0)
        bsdf.inputs['Emission Strength'].default_value = 0.45

    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
    return mat


def load_material_palette():
    """Loads all 9 SOL-02 master Lane Cove PBR materials plus architectural accent materials."""
    mats = {}
    sol02_ids = [
        ('sandstone', 'mat_hawkesbury_sandstone', 0.9, False),
        ('asphalt', 'mat_sydney_asphalt_wet', 0.85, False),
        ('brick', 'mat_federation_red_brick', 1.0, False),
        ('terracotta', 'mat_terracotta_roof_tile', 1.0, False),
        ('colorbond', 'mat_colorbond_corrugated', 1.0, False),
        ('timber', 'mat_canopy_timber_batten', 0.9, False),
        ('paver', 'mat_concrete_paver_plaza', 0.85, False),
        ('bark', 'mat_eucalyptus_bark', 1.0, False),
        ('foliage', 'mat_gum_foliage_sss', 0.8, True),
    ]
    for short, mat_id, nscale, ds in sol02_ids:
        p = load_or_make_cached_512_maps(mat_id)
        mats[short] = build_blender_mat(mat_id, p['albedo'], p['normal'], p['orm'], nscale, ds)

    # Architectural accent PBR materials (all textured, zero flat solid materials)
    mats['render_cream'] = make_procedural_accent_material('SydneyCreamRender', (0.86, 0.83, 0.76), 0.78, 0.0, 0.05)
    mats['render_warm_grey'] = make_procedural_accent_material('NorthShoreWarmGreyRender', (0.64, 0.63, 0.60), 0.76, 0.0, 0.05)
    mats['trim_white'] = make_procedural_accent_material('FederationCreamTrim', (0.91, 0.89, 0.83), 0.48, 0.0, 0.03)
    mats['glass_warm'] = make_procedural_accent_material('WindowGlassInteriorWarm', (0.05, 0.09, 0.13), 0.05, 0.28, 0.02)
    mats['glass_balustrade'] = make_procedural_accent_material('ArchitecturalGlassBalustrade', (0.24, 0.36, 0.42), 0.06, 0.18, 0.02)
    mats['grass_oval'] = make_procedural_accent_material('SydneyBuffaloTurfGrass', (0.17, 0.30, 0.11), 0.90, 0.0, 0.11)
    mats['creek_water'] = make_procedural_accent_material('BushcareCreekWater', (0.09, 0.21, 0.22), 0.08, 0.10, 0.05)
    mats['bin_red'] = make_procedural_accent_material('CouncilBinRedLid', (0.68, 0.11, 0.10), 0.42, 0.0, 0.04)
    mats['bin_yellow'] = make_procedural_accent_material('CouncilBinYellowLid', (0.82, 0.66, 0.10), 0.42, 0.0, 0.04)
    mats['bin_green'] = make_procedural_accent_material('CouncilBinGreenBody', (0.10, 0.26, 0.14), 0.48, 0.0, 0.04)
    mats['brass'] = make_procedural_accent_material('LetterboxBrassPlaque', (0.76, 0.58, 0.24), 0.28, 0.88, 0.05)
    mats['interior_floor'] = make_procedural_accent_material('BlackbuttInteriorFloor', (0.48, 0.31, 0.17), 0.38, 0.0, 0.07)
    mats['interior_wall'] = make_procedural_accent_material('PlasterboardInteriorWall', (0.88, 0.86, 0.82), 0.82, 0.0, 0.03)
    mats['chalk_white'] = make_procedural_accent_material('OvalLineChalkWhite', (0.92, 0.93, 0.90), 0.84, 0.0, 0.04)
    mats['speed_yellow'] = make_procedural_accent_material('NswChevronYellow', (0.88, 0.68, 0.08), 0.42, 0.0, 0.04)
    return mats


def apply_box_uv(bm, tile_m=2.0):
    uv_layer = bm.loops.layers.uv.verify()
    s = 1.0 / max(0.2, tile_m)
    for face in bm.faces:
        n = face.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for loop in face.loops:
            co = loop.vert.co
            if az >= ax and az >= ay:
                loop[uv_layer].uv = (co.x * s, co.y * s)
            elif ay >= ax:
                loop[uv_layer].uv = (co.x * s, co.z * s)
            else:
                loop[uv_layer].uv = (co.y * s, co.z * s)


def add_bevelled_part(col, name, size_xyz, loc_xyz, mat, bevel=0.025, segs=2, rot_xyz=(0, 0, 0), tile_m=2.0):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size_xyz), verts=bm.verts)
    if bevel > 0:
        bmesh.ops.bevel(
            bm,
            geom=list(bm.edges),
            offset=min(bevel, min(size_xyz) * 0.28),
            segments=segs,
            affect='EDGES',
            clamp_overlap=True,
        )
    apply_box_uv(bm, tile_m)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    obj.location = Vector(loc_xyz)
    obj.rotation_euler = Euler(rot_xyz, 'XYZ')
    obj.data.materials.append(mat)
    col.objects.link(obj)
    return obj


def add_hipped_roof(col, name, width_x, depth_y, ridge_height, ridge_len_x, loc_xyz, mat, tile_m=1.8):
    """Sculpts a bevelled architectural hipped/gabled Australian roof with overhanging eaves."""
    bm = bmesh.new()
    hx = width_x * 0.5
    hy = depth_y * 0.5
    hr = max(0.0, min(hx - 0.1, ridge_len_x * 0.5))

    # Bottom eave thickness (0.14m fascia depth)
    b0 = bm.verts.new((-hx, -hy, 0.0))
    b1 = bm.verts.new((hx, -hy, 0.0))
    b2 = bm.verts.new((hx, hy, 0.0))
    b3 = bm.verts.new((-hx, hy, 0.0))

    e0 = bm.verts.new((-hx, -hy, 0.14))
    e1 = bm.verts.new((hx, -hy, 0.14))
    e2 = bm.verts.new((hx, hy, 0.14))
    e3 = bm.verts.new((-hx, hy, 0.14))

    r0 = bm.verts.new((-hr, 0.0, ridge_height))
    r1 = bm.verts.new((hr, 0.0, ridge_height))

    # Fascia rim & soffit
    bm.faces.new((b3, b2, b1, b0))
    bm.faces.new((b0, b1, e1, e0))
    bm.faces.new((b1, b2, e2, e1))
    bm.faces.new((b2, b3, e3, e2))
    bm.faces.new((b3, b0, e0, e3))

    # Sloped roof planes
    bm.faces.new((e0, e1, r1, r0))
    bm.faces.new((e2, e3, r0, r1))
    bm.faces.new((e1, e2, r1))
    bm.faces.new((e3, e0, r0))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bmesh.ops.bevel(bm, geom=list(bm.edges), offset=0.02, segments=2, affect='EDGES', clamp_overlap=True)
    apply_box_uv(bm, tile_m)

    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    obj.location = Vector(loc_xyz)
    obj.data.materials.append(mat)
    col.objects.link(obj)
    return obj


def add_recessed_window(col, prefix, loc_xyz, width, height, wall_facing_y_sign, mats):
    """Builds a deep recessed timber-framed Federation/Sydney window with dark glass, mullions & sill."""
    s = wall_facing_y_sign  # -1 = front (-Y), +1 = back (+Y)
    # Dark interior backing + reflective glass placed proud of wall face inside outer reveal box
    add_bevelled_part(col, f"{prefix}_Glass", (width - 0.02, 0.04, height - 0.02), (loc_xyz[0], loc_xyz[1] + s * 0.05, loc_xyz[2]), mats['glass_warm'], 0.005, 1, tile_m=1.0)
    # Outer projecting timber surround creating a real 12cm architectural reveal
    add_bevelled_part(col, f"{prefix}_Sill", (width + 0.18, 0.24, 0.09), (loc_xyz[0], loc_xyz[1] + s * 0.12, loc_xyz[2] - height * 0.5 - 0.045), mats['trim_white'], 0.012, 2, tile_m=1.0)
    add_bevelled_part(col, f"{prefix}_Header", (width + 0.16, 0.20, 0.10), (loc_xyz[0], loc_xyz[1] + s * 0.10, loc_xyz[2] + height * 0.5 + 0.05), mats['trim_white'], 0.012, 2, tile_m=1.0)
    add_bevelled_part(col, f"{prefix}_JambL", (0.10, 0.18, height), (loc_xyz[0] - width * 0.5 - 0.04, loc_xyz[1] + s * 0.09, loc_xyz[2]), mats['trim_white'], 0.01, 2, tile_m=1.0)
    add_bevelled_part(col, f"{prefix}_JambR", (0.10, 0.18, height), (loc_xyz[0] + width * 0.5 + 0.04, loc_xyz[1] + s * 0.09, loc_xyz[2]), mats['trim_white'], 0.01, 2, tile_m=1.0)
    # Crisp white timber cross mullions in front of glass
    add_bevelled_part(col, f"{prefix}_MullionV", (0.055, 0.07, height - 0.02), (loc_xyz[0], loc_xyz[1] + s * 0.09, loc_xyz[2]), mats['trim_white'], 0.006, 1, tile_m=1.0)
    add_bevelled_part(col, f"{prefix}_MullionH", (width - 0.02, 0.07, 0.055), (loc_xyz[0], loc_xyz[1] + s * 0.09, loc_xyz[2] + height * 0.14), mats['trim_white'], 0.006, 1, tile_m=1.0)


def add_eucalyptus_tree(col, prefix, loc_xyz, height, seed, mats):
    """Organic smooth-shaded Sydney Eucalyptus / Scribbly Gum tree: fluted trunk + lush multi-clump canopy."""
    rng = random.Random(seed)
    bm = bmesh.new()
    rings = 10
    segs = 16
    base_r = 0.23 * (height / 7.0)
    lean_x = rng.uniform(-0.35, 0.35)
    lean_y = rng.uniform(-0.35, 0.35)
    ring_verts = []
    for r_idx in range(rings):
        t = r_idx / (rings - 1)
        z = t * height * 0.68
        cx = lean_x * t * t
        cy = lean_y * t * t
        rad = base_r * (1.0 - 0.56 * t)
        row = []
        for s_idx in range(segs):
            ang = (s_idx / segs) * math.pi * 2.0
            flute = 1.0 + 0.08 * math.sin(ang * 4.0 + t * 2.5)
            row.append(bm.verts.new((cx + math.cos(ang) * rad * flute, cy + math.sin(ang) * rad * flute, z)))
        ring_verts.append(row)
    for r_idx in range(rings - 1):
        for s_idx in range(segs):
            sn = (s_idx + 1) % segs
            bm.faces.new((ring_verts[r_idx][s_idx], ring_verts[r_idx][sn], ring_verts[r_idx + 1][sn], ring_verts[r_idx + 1][s_idx]))
    apply_box_uv(bm, 1.8)
    trunk_mesh = bpy.data.meshes.new(f"{prefix}_Trunk")
    bm.to_mesh(trunk_mesh)
    bm.free()
    trunk_mesh.polygons.foreach_set('use_smooth', [True] * len(trunk_mesh.polygons))
    trunk_obj = bpy.data.objects.new(f"{prefix}_Trunk", trunk_mesh)
    trunk_obj.location = Vector(loc_xyz)
    trunk_obj.data.materials.append(mats['bark'])
    col.objects.link(trunk_obj)

    # Lush smooth-shaded multi-cluster eucalyptus foliage crowns
    bm_c = bmesh.new()
    crown_clusters = [
        (lean_x, lean_y, height * 0.80, height * 0.34, height * 0.23),
        (lean_x - height * 0.20, lean_y + height * 0.12, height * 0.70, height * 0.26, height * 0.18),
        (lean_x + height * 0.21, lean_y - height * 0.11, height * 0.73, height * 0.27, height * 0.19),
        (lean_x + height * 0.05, lean_y + height * 0.19, height * 0.87, height * 0.24, height * 0.17),
        (lean_x - height * 0.12, lean_y - height * 0.18, height * 0.67, height * 0.22, height * 0.16),
        (lean_x + height * 0.16, lean_y + height * 0.14, height * 0.76, height * 0.21, height * 0.15),
    ]
    for cx, cy, cz, rx, rz in crown_clusters:
        ret = bmesh.ops.create_icosphere(bm_c, subdivisions=3, radius=1.0)
        for v in ret['verts']:
            wobble = 0.88 + 0.22 * math.sin(v.co.x * 5.0 + v.co.y * 4.0) * math.cos(v.co.z * 6.0)
            v.co.x = cx + v.co.x * rx * wobble
            v.co.y = cy + v.co.y * rx * wobble
            v.co.z = cz + v.co.z * rz * wobble
    apply_box_uv(bm_c, 1.3)
    canopy_mesh = bpy.data.meshes.new(f"{prefix}_Canopy")
    bm_c.to_mesh(canopy_mesh)
    bm_c.free()
    canopy_mesh.polygons.foreach_set('use_smooth', [True] * len(canopy_mesh.polygons))
    canopy_obj = bpy.data.objects.new(f"{prefix}_Canopy", canopy_mesh)
    canopy_obj.location = Vector(loc_xyz)
    canopy_obj.data.materials.append(mats['foliage'])
    col.objects.link(canopy_obj)


def add_council_wheelie_bins(col, prefix, loc_xyz, mats):
    """Authentic Lane Cove Council red/yellow/green kerbside wheelie bins."""
    specs = [
        ('Red', -0.62, mats['bin_red']),
        ('Yellow', 0.0, mats['bin_yellow']),
        ('Green', 0.62, mats['bin_green']),
    ]
    for label, ox, lid_mat in specs:
        bx, by, bz = loc_xyz[0] + ox, loc_xyz[1], loc_xyz[2]
        add_bevelled_part(col, f"{prefix}_BinBody_{label}", (0.48, 0.56, 0.92), (bx, by, bz + 0.46), mats['bin_green'], 0.03, 2, tile_m=1.0)
        add_bevelled_part(col, f"{prefix}_BinLid_{label}", (0.52, 0.60, 0.09), (bx, by, bz + 0.96), lid_mat, 0.02, 2, tile_m=1.0)


def export_collection_glb(col, filepath):
    bpy.ops.object.select_all(action='DESELECT')
    for obj in col.objects:
        obj.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=filepath,
        use_selection=True,
        export_format='GLB',
        export_texcoords=True,
        export_normals=True,
        export_materials='EXPORT',
        export_apply=True,
    )
    tris = sum(len(o.data.polygons) * 2 for o in col.objects if o.type == 'MESH')
    size_kb = os.path.getsize(filepath) / 1024.0
    print(f"[SOL-05] Exported {os.path.basename(filepath)} ({len(col.objects)} meshes, ~{tris} tris, {size_kb:.0f} KB)", flush=True)
    return len(col.objects), tris, round(size_kb, 1)


# ---------------------------------------------------------------------------
# 1. HERO ASSET: 1 Dorritt Street Player Safehouse (bldg_hero_dorritt_01_safehouse)
# ---------------------------------------------------------------------------
def build_dorritt_01_safehouse(mats):
    col = bpy.data.collections.new('bldg_hero_dorritt_01_safehouse')
    bpy.context.scene.collection.children.link(col)

    # 1. Deep Hawkesbury Sandstone retaining foundation skirt (prevents floating on Dorritt St hills!) + lot lawn & pavers
    add_bevelled_part(col, 'Safehouse_SlopeRetainingBase', (15.4, 24.8, 2.8), (0.0, 0.0, -1.52), mats['sandstone'], 0.04, 2, tile_m=2.6)
    add_bevelled_part(col, 'Safehouse_LawnPad', (15.6, 25.0, 0.22), (0.0, 0.0, -0.09), mats['grass_oval'], 0.04, 2, tile_m=3.5)
    add_bevelled_part(col, 'Safehouse_Footpath', (16.0, 2.2, 0.16), (0.0, -11.4, -0.02), mats['paver'], 0.02, 2, tile_m=2.2)
    add_bevelled_part(col, 'Safehouse_Driveway', (3.8, 19.5, 0.10), (4.8, -3.5, 0.04), mats['paver'], 0.02, 2, tile_m=2.4)
    add_bevelled_part(col, 'Safehouse_EntryPath', (1.5, 6.2, 0.08), (-1.2, -7.8, 0.05), mats['paver'], 0.02, 2, tile_m=1.8)

    # 2. Hawkesbury Sandstone Front Retaining Wall, Entry Piers & Letterbox #1
    add_bevelled_part(col, 'Safehouse_FrontWall_Left', (5.4, 0.42, 0.88), (-4.9, -10.3, 0.44), mats['sandstone'], 0.025, 3, tile_m=2.0)
    add_bevelled_part(col, 'Safehouse_FrontWall_Mid', (3.6, 0.42, 0.88), (1.1, -10.3, 0.44), mats['sandstone'], 0.025, 3, tile_m=2.0)
    for idx, px in enumerate((-2.0, -0.4, 2.95, 6.8)):
        add_bevelled_part(col, f'Safehouse_SandstonePier_{idx}', (0.58, 0.58, 1.18), (px, -10.3, 0.59), mats['sandstone'], 0.025, 3, tile_m=1.8)
        add_bevelled_part(col, f'Safehouse_PierCap_{idx}', (0.68, 0.68, 0.10), (px, -10.3, 1.22), mats['sandstone'], 0.02, 3, tile_m=1.8)
    # Brick & brass letterbox #1
    add_bevelled_part(col, 'Safehouse_LetterboxBody', (0.44, 0.44, 1.05), (-2.65, -10.35, 0.52), mats['brick'], 0.02, 2, tile_m=1.5)
    add_bevelled_part(col, 'Safehouse_LetterboxCap', (0.52, 0.52, 0.08), (-2.65, -10.35, 1.08), mats['sandstone'], 0.015, 2, tile_m=1.2)
    add_bevelled_part(col, 'Safehouse_LetterboxBrass01', (0.28, 0.03, 0.14), (-2.65, -10.58, 0.82), mats['brass'], 0.005, 1, tile_m=0.5)

    # 3. Main Federation Red-Brick Residence (with Sandstone Footing + Enterable Open Interior Shell)
    # Sandstone foundation plinth
    add_bevelled_part(col, 'Safehouse_SandstoneFooting', (10.2, 12.0, 0.62), (-1.4, 1.8, 0.31), mats['sandstone'], 0.025, 3, tile_m=2.0)
    # Interior Blackbutt timber floor & partition walls (visible when entering front door!)
    add_bevelled_part(col, 'Safehouse_InteriorFloor', (9.6, 11.4, 0.10), (-1.4, 1.8, 0.64), mats['interior_floor'], 0.01, 1, tile_m=2.0)
    add_bevelled_part(col, 'Safehouse_InteriorPartition', (0.18, 7.2, 2.95), (-1.4, 2.6, 2.15), mats['interior_wall'], 0.01, 1, tile_m=2.0)
    # Interior furniture props: living room sofa, bedroom wardrobe, gear locker
    add_bevelled_part(col, 'Safehouse_LivingSofa', (2.2, 0.92, 0.78), (-4.2, 0.8, 1.08), mats['render_warm_grey'], 0.06, 2, tile_m=1.5)
    add_bevelled_part(col, 'Safehouse_BedroomWardrobe', (1.9, 0.65, 2.15), (1.6, 5.8, 1.76), mats['timber'], 0.02, 2, tile_m=1.5)

    # Perimeter Federation Red-Brick walls (split front wall for authentic recessed front doorway!)
    wall_h = 3.25
    wall_z = 0.62 + wall_h * 0.5
    # Left, Right, Back walls
    add_bevelled_part(col, 'Safehouse_WallLeft', (0.34, 11.8, wall_h), (-6.33, 1.8, wall_z), mats['brick'], 0.02, 2, tile_m=2.0)
    add_bevelled_part(col, 'Safehouse_WallRight', (0.34, 11.8, wall_h), (3.53, 1.8, wall_z), mats['brick'], 0.02, 2, tile_m=2.0)
    add_bevelled_part(col, 'Safehouse_WallBack', (10.2, 0.34, wall_h), (-1.4, 7.63, wall_z), mats['brick'], 0.02, 2, tile_m=2.0)
    # Front wall flanking recessed timber entrance door at x = -1.2
    add_bevelled_part(col, 'Safehouse_WallFrontLeft', (4.4, 0.36, wall_h), (-4.3, -4.02, wall_z), mats['brick'], 0.02, 2, tile_m=2.0)
    add_bevelled_part(col, 'Safehouse_WallFrontRight', (4.1, 0.36, wall_h), (1.65, -4.02, wall_z), mats['brick'], 0.02, 2, tile_m=2.0)
    add_bevelled_part(col, 'Safehouse_WallFrontLintels', (1.7, 0.36, 0.92), (-1.2, -4.02, 3.41), mats['brick'], 0.02, 2, tile_m=2.0)
    # Hollow 3-piece Timber Front Door Architrave + Spotted Gum Panelled Front Door & Brass Handle
    add_bevelled_part(col, 'Safehouse_DoorJambL', (0.12, 0.26, 2.36), (-1.84, -4.10, 1.80), mats['trim_white'], 0.012, 2, tile_m=1.2)
    add_bevelled_part(col, 'Safehouse_DoorJambR', (0.12, 0.26, 2.36), (-0.56, -4.10, 1.80), mats['trim_white'], 0.012, 2, tile_m=1.2)
    add_bevelled_part(col, 'Safehouse_DoorHeader', (1.42, 0.26, 0.14), (-1.20, -4.10, 2.94), mats['trim_white'], 0.012, 2, tile_m=1.2)
    add_bevelled_part(col, 'Safehouse_FrontDoorLeaf', (1.16, 0.09, 2.24), (-1.20, -4.04, 1.76), mats['timber'], 0.015, 2, tile_m=1.4)
    add_bevelled_part(col, 'Safehouse_FrontDoorGlass', (0.62, 0.04, 0.72), (-1.20, -4.10, 2.24), mats['glass_warm'], 0.006, 1, tile_m=1.0)
    add_bevelled_part(col, 'Safehouse_FrontDoorHandle', (0.04, 0.09, 0.16), (-0.76, -4.13, 1.56), mats['brass'], 0.008, 2, tile_m=0.4)

    # Recessed Federation Front Bay & Casement Windows (proud of brick wall at y=-4.20)
    add_recessed_window(col, 'Safehouse_WinFrontL', (-4.35, -4.22, 2.28), 2.15, 1.48, -1, mats)
    add_recessed_window(col, 'Safehouse_WinFrontR', (1.55, -4.22, 2.28), 1.95, 1.48, -1, mats)

    # 4. Wrap-Around Spotted Gum Timber Verandah, Steps, Turned Posts & Fretwork Rail
    add_bevelled_part(col, 'Safehouse_VerandahDeck', (10.5, 2.55, 0.22), (-1.4, -5.35, 0.52), mats['timber'], 0.02, 2, tile_m=1.8)
    add_bevelled_part(col, 'Safehouse_VerandahSteps1', (1.85, 0.44, 0.18), (-1.2, -6.78, 0.34), mats['sandstone'], 0.018, 2, tile_m=1.5)
    add_bevelled_part(col, 'Safehouse_VerandahSteps2', (1.95, 0.44, 0.16), (-1.2, -7.16, 0.16), mats['sandstone'], 0.018, 2, tile_m=1.5)
    for idx, vx in enumerate((-6.35, -3.9, -2.08, -0.32, 1.65, 3.60)):
        add_bevelled_part(col, f'Safehouse_VerandahPost_{idx}', (0.14, 0.14, 2.95), (vx, -6.48, 2.08), mats['trim_white'], 0.015, 2, tile_m=1.2)
    add_bevelled_part(col, 'Safehouse_VerandahBeam', (10.5, 0.20, 0.24), (-1.4, -6.48, 3.55), mats['trim_white'], 0.015, 2, tile_m=1.4)
    # Verandah balustrades left & right of entry steps
    add_bevelled_part(col, 'Safehouse_RailLeft', (4.2, 0.09, 0.85), (-4.22, -6.48, 1.06), mats['trim_white'], 0.012, 2, tile_m=1.2)
    add_bevelled_part(col, 'Safehouse_RailRight', (3.9, 0.09, 0.85), (1.64, -6.48, 1.06), mats['trim_white'], 0.012, 2, tile_m=1.2)

    # 5. Authentic Sydney Marseilles Terracotta Hipped Roof + Front Federation Gable + Brick Chimney
    add_hipped_roof(col, 'Safehouse_MainRoof', 11.4, 15.8, 3.15, 4.8, (-1.4, 0.7, 3.78), mats['terracotta'], tile_m=1.8)
    add_hipped_roof(col, 'Safehouse_FrontGable', 5.4, 4.8, 2.35, 0.1, (-4.25, -4.4, 3.82), mats['terracotta'], tile_m=1.6)
    add_bevelled_part(col, 'Safehouse_ChimneyStack', (0.72, 0.72, 2.35), (-5.1, 3.4, 5.85), mats['brick'], 0.02, 2, tile_m=1.5)
    add_bevelled_part(col, 'Safehouse_ChimneyCap', (0.86, 0.86, 0.14), (-5.1, 3.4, 7.05), mats['sandstone'], 0.02, 2, tile_m=1.2)

    # 6. Detached Single-Car Garage (Partially-Open Colorbond Roller Door + Weapon/Gear Locker inside)
    add_bevelled_part(col, 'Safehouse_GarageSlab', (4.2, 6.8, 0.18), (5.5, 3.6, 0.09), mats['paver'], 0.02, 2, tile_m=2.0)
    add_bevelled_part(col, 'Safehouse_GarageWallL', (0.30, 6.6, 2.85), (3.55, 3.6, 1.56), mats['brick'], 0.02, 2, tile_m=2.0)
    add_bevelled_part(col, 'Safehouse_GarageWallR', (0.30, 6.6, 2.85), (7.45, 3.6, 1.56), mats['brick'], 0.02, 2, tile_m=2.0)
    add_bevelled_part(col, 'Safehouse_GarageWallBack', (4.2, 0.30, 2.85), (5.5, 6.84, 1.56), mats['brick'], 0.02, 2, tile_m=2.0)
    add_bevelled_part(col, 'Safehouse_GarageFrontJambL', (0.46, 0.32, 2.85), (3.63, 0.36, 1.56), mats['brick'], 0.02, 2, tile_m=2.0)
    add_bevelled_part(col, 'Safehouse_GarageFrontJambR', (0.46, 0.32, 2.85), (7.37, 0.36, 1.56), mats['brick'], 0.02, 2, tile_m=2.0)
    add_bevelled_part(col, 'Safehouse_GarageHeader', (4.2, 0.32, 0.56), (5.5, 0.36, 2.72), mats['brick'], 0.02, 2, tile_m=2.0)
    # Partially raised Monument Colorbond roller door (inviting player to park Ute & access gear locker)
    add_bevelled_part(col, 'Safehouse_GarageRollerDoor', (3.34, 0.12, 0.92), (5.5, 0.42, 2.02), mats['colorbond'], 0.015, 2, tile_m=1.4)
    add_bevelled_part(col, 'Safehouse_WeaponGearLocker', (1.35, 0.58, 1.98), (6.45, 6.20, 1.16), mats['colorbond'], 0.02, 2, tile_m=1.2)
    add_hipped_roof(col, 'Safehouse_GarageRoof', 4.9, 7.6, 1.45, 2.2, (5.5, 3.6, 2.95), mats['terracotta'], tile_m=1.8)

    # 7. Mature Sydney Eucalyptus Trees & Council Wheelie Bins on Nature Strip
    add_eucalyptus_tree(col, 'Safehouse_StreetGumL', (-5.4, -12.1, 0.0), 7.8, 101, mats)
    add_eucalyptus_tree(col, 'Safehouse_GardenGumBack', (-6.0, 9.2, 0.0), 8.6, 202, mats)
    add_council_wheelie_bins(col, 'Safehouse', (1.2, -11.9, 0.04), mats)

    return col


# ---------------------------------------------------------------------------
# 2-5. Modular Lower North Shore Residential Kits (2-36 Dorritt St)
# ---------------------------------------------------------------------------
def build_federation_kit(mats):
    col = bpy.data.collections.new('bldg_kit_federation_red_brick')
    bpy.context.scene.collection.children.link(col)
    add_bevelled_part(col, 'Fed_SlopeBase', (12.6, 23.8, 2.8), (0.0, 0.0, -1.52), mats['sandstone'], 0.03, 2, tile_m=2.6)
    add_bevelled_part(col, 'Fed_Lawn', (12.8, 24.0, 0.16), (0.0, 0.0, -0.08), mats['grass_oval'], 0.03, 2, tile_m=3.5)
    add_bevelled_part(col, 'Fed_Driveway', (3.0, 14.0, 0.08), (4.4, -3.5, 0.04), mats['paver'], 0.02, 2, tile_m=2.2)
    add_bevelled_part(col, 'Fed_FrontWall', (8.2, 0.38, 0.78), (-1.8, -10.0, 0.39), mats['sandstone'], 0.02, 3, tile_m=2.0)
    add_bevelled_part(col, 'Fed_Footing', (9.2, 11.4, 0.55), (-0.6, 1.2, 0.28), mats['sandstone'], 0.02, 3, tile_m=2.0)
    add_bevelled_part(col, 'Fed_Body', (9.0, 11.0, 3.15), (-0.6, 1.2, 2.12), mats['brick'], 0.02, 2, tile_m=2.0)
    add_bevelled_part(col, 'Fed_Verandah', (9.2, 2.2, 0.20), (-0.6, -5.2, 0.45), mats['timber'], 0.02, 2, tile_m=1.8)
    for idx, vx in enumerate((-5.0, -2.2, 0.8, 3.8)):
        add_bevelled_part(col, f'Fed_Post_{idx}', (0.13, 0.13, 2.85), (vx, -6.18, 1.98), mats['trim_white'], 0.012, 2, tile_m=1.2)
    add_recessed_window(col, 'Fed_WinL', (-3.2, -4.32, 2.15), 1.9, 1.38, -1, mats)
    add_recessed_window(col, 'Fed_WinR', (1.8, -4.32, 2.15), 1.9, 1.38, -1, mats)
    add_hipped_roof(col, 'Fed_Roof', 10.4, 14.8, 2.95, 4.2, (-0.6, 0.2, 3.66), mats['terracotta'], tile_m=1.8)
    add_eucalyptus_tree(col, 'Fed_Gum', (-4.8, -8.2, 0.0), 6.8, 303, mats)
    return col


def build_californian_bungalow_kit(mats):
    col = bpy.data.collections.new('bldg_kit_californian_bungalow')
    bpy.context.scene.collection.children.link(col)
    add_bevelled_part(col, 'Cal_SlopeBase', (12.6, 23.8, 2.8), (0.0, 0.0, -1.52), mats['sandstone'], 0.03, 2, tile_m=2.6)
    add_bevelled_part(col, 'Cal_Lawn', (12.8, 24.0, 0.16), (0.0, 0.0, -0.08), mats['grass_oval'], 0.03, 2, tile_m=3.5)
    add_bevelled_part(col, 'Cal_Driveway', (3.0, 14.0, 0.08), (-4.4, -3.5, 0.04), mats['paver'], 0.02, 2, tile_m=2.2)
    add_bevelled_part(col, 'Cal_FrontWall', (8.0, 0.40, 0.72), (1.8, -10.0, 0.36), mats['sandstone'], 0.02, 3, tile_m=2.0)
    add_bevelled_part(col, 'Cal_Footing', (9.4, 11.4, 0.62), (0.6, 1.2, 0.31), mats['sandstone'], 0.02, 3, tile_m=2.0)
    add_bevelled_part(col, 'Cal_LowerBrick', (9.2, 11.0, 1.75), (0.6, 1.2, 1.48), mats['brick'], 0.02, 2, tile_m=2.0)
    add_bevelled_part(col, 'Cal_UpperRender', (9.25, 11.05, 1.35), (0.6, 1.2, 3.02), mats['render_cream'], 0.02, 2, tile_m=2.2)
    add_bevelled_part(col, 'Cal_PorchDeck', (6.4, 2.6, 0.24), (1.6, -5.4, 0.48), mats['timber'], 0.02, 2, tile_m=1.8)
    for idx, px in enumerate((-1.2, 1.6, 4.4)):
        add_bevelled_part(col, f'Cal_BatteredPier_{idx}', (0.48, 0.48, 1.35), (px, -6.45, 1.15), mats['sandstone'], 0.025, 3, tile_m=1.6)
        add_bevelled_part(col, f'Cal_UpperPost_{idx}', (0.20, 0.20, 1.55), (px, -6.45, 2.55), mats['trim_white'], 0.015, 2, tile_m=1.2)
    add_recessed_window(col, 'Cal_WinL', (-2.1, -4.35, 2.15), 2.0, 1.35, -1, mats)
    add_recessed_window(col, 'Cal_WinR', (2.6, -4.35, 2.15), 2.1, 1.35, -1, mats)
    # Signature Californian Bungalow double-gable roof
    add_hipped_roof(col, 'Cal_MainRoof', 10.6, 13.6, 2.45, 0.2, (0.6, 1.2, 3.65), mats['terracotta'], tile_m=1.8)
    add_hipped_roof(col, 'Cal_PorchGable', 7.2, 4.6, 1.85, 0.1, (1.6, -5.1, 3.32), mats['terracotta'], tile_m=1.7)
    add_eucalyptus_tree(col, 'Cal_Gum', (4.8, -8.5, 0.0), 6.5, 404, mats)
    return col


def build_north_shore_duplex_kit(mats):
    col = bpy.data.collections.new('bldg_kit_north_shore_duplex')
    bpy.context.scene.collection.children.link(col)
    add_bevelled_part(col, 'Dup_SlopeBase', (12.6, 23.8, 2.8), (0.0, 0.0, -1.52), mats['sandstone'], 0.03, 2, tile_m=2.6)
    add_bevelled_part(col, 'Dup_Lawn', (12.8, 24.0, 0.16), (0.0, 0.0, -0.08), mats['grass_oval'], 0.03, 2, tile_m=3.5)
    add_bevelled_part(col, 'Dup_DriveL', (2.9, 10.0, 0.08), (-3.8, -6.0, 0.04), mats['paver'], 0.02, 2, tile_m=2.2)
    add_bevelled_part(col, 'Dup_DriveR', (2.9, 10.0, 0.08), (3.8, -6.0, 0.04), mats['paver'], 0.02, 2, tile_m=2.2)
    add_bevelled_part(col, 'Dup_GroundFloor', (10.6, 12.6, 3.15), (0.0, 1.4, 1.58), mats['render_warm_grey'], 0.025, 2, tile_m=2.4)
    add_bevelled_part(col, 'Dup_UpperFloor', (10.8, 12.2, 3.05), (0.0, 1.1, 4.65), mats['render_cream'], 0.025, 2, tile_m=2.4)
    add_bevelled_part(col, 'Dup_TimberFeature', (3.2, 0.24, 3.15), (0.0, -5.05, 4.65), mats['timber'], 0.02, 2, tile_m=1.8)
    add_bevelled_part(col, 'Dup_GarageL', (2.7, 0.12, 2.25), (-3.7, -4.92, 1.15), mats['colorbond'], 0.015, 2, tile_m=1.5)
    add_bevelled_part(col, 'Dup_GarageR', (2.7, 0.12, 2.25), (3.7, -4.92, 1.15), mats['colorbond'], 0.015, 2, tile_m=1.5)
    add_bevelled_part(col, 'Dup_BalconySlab', (10.6, 1.6, 0.22), (0.0, -5.65, 3.15), mats['paver'], 0.02, 2, tile_m=2.0)
    add_bevelled_part(col, 'Dup_Balustrade', (10.4, 0.08, 1.02), (0.0, -6.38, 3.76), mats['glass_balustrade'], 0.01, 2, tile_m=2.0)
    add_recessed_window(col, 'Dup_UpWinL', (-3.4, -5.02, 4.65), 2.4, 1.65, -1, mats)
    add_recessed_window(col, 'Dup_UpWinR', (3.4, -5.02, 4.65), 2.4, 1.65, -1, mats)
    add_hipped_roof(col, 'Dup_ColorbondRoof', 11.4, 13.4, 1.75, 5.5, (0.0, 1.1, 6.15), mats['colorbond'], tile_m=1.6)
    return col


def build_modern_townhouse_kit(mats):
    col = bpy.data.collections.new('bldg_kit_modern_townhouse')
    bpy.context.scene.collection.children.link(col)
    add_bevelled_part(col, 'Twn_SlopeBase', (12.6, 23.8, 2.8), (0.0, 0.0, -1.52), mats['sandstone'], 0.03, 2, tile_m=2.6)
    add_bevelled_part(col, 'Twn_Lawn', (12.8, 24.0, 0.16), (0.0, 0.0, -0.08), mats['grass_oval'], 0.03, 2, tile_m=3.5)
    add_bevelled_part(col, 'Twn_Terrace', (10.4, 4.2, 0.24), (0.0, -7.2, 0.12), mats['sandstone'], 0.02, 3, tile_m=2.0)
    add_bevelled_part(col, 'Twn_Ground', (10.2, 12.0, 3.2), (0.0, 1.2, 1.60), mats['sandstone'], 0.025, 2, tile_m=2.2)
    add_bevelled_part(col, 'Twn_Level2', (10.6, 11.4, 3.0), (0.0, 0.8, 4.70), mats['render_cream'], 0.025, 2, tile_m=2.2)
    add_bevelled_part(col, 'Twn_TimberLouversL', (2.6, 0.24, 2.9), (-3.8, -5.0, 4.70), mats['timber'], 0.02, 2, tile_m=1.6)
    add_bevelled_part(col, 'Twn_TimberLouversR', (2.6, 0.24, 2.9), (3.8, -5.0, 4.70), mats['timber'], 0.02, 2, tile_m=1.6)
    add_bevelled_part(col, 'Twn_ParapetRoof', (11.0, 12.2, 0.44), (0.0, 0.8, 6.46), mats['colorbond'], 0.025, 2, tile_m=1.6)
    add_recessed_window(col, 'Twn_WinG', (0.0, -4.84, 1.75), 4.2, 2.2, -1, mats)
    add_recessed_window(col, 'Twn_WinU', (0.0, -4.92, 4.75), 3.6, 2.0, -1, mats)
    add_eucalyptus_tree(col, 'Twn_CourtyardGum', (-4.6, -8.4, 0.0), 5.8, 505, mats)
    return col


# ---------------------------------------------------------------------------
# 6. HERO ENVIRONMENT: Pottery Green Oval & Bushcare Sandstone Creek (1 Phoenix St)
# ---------------------------------------------------------------------------
def build_pottery_green_oval(mats):
    col = bpy.data.collections.new('env_hero_pottery_green_oval')
    bpy.context.scene.collection.children.link(col)

    # 1. Main Sporting Oval Turf Deck (sculpted bevelled park plateau, 56m x 42m core showcase scale)
    add_bevelled_part(col, 'PotteryGreen_TurfField', (44.0, 34.0, 0.32), (-4.0, 0.0, -0.16), mats['grass_oval'], 0.06, 2, tile_m=5.0)
    # Crisp white oval soccer field markings (flush raised chalk strips)
    add_bevelled_part(col, 'PotteryGreen_LineN', (34.0, 0.18, 0.03), (-4.0, 12.5, 0.015), mats['chalk_white'], 0.005, 1, tile_m=2.0)
    add_bevelled_part(col, 'PotteryGreen_LineS', (34.0, 0.18, 0.03), (-4.0, -12.5, 0.015), mats['chalk_white'], 0.005, 1, tile_m=2.0)
    add_bevelled_part(col, 'PotteryGreen_LineW', (0.18, 25.0, 0.03), (-21.0, 0.0, 0.015), mats['chalk_white'], 0.005, 1, tile_m=2.0)
    add_bevelled_part(col, 'PotteryGreen_LineE', (0.18, 25.0, 0.03), (13.0, 0.0, 0.015), mats['chalk_white'], 0.005, 1, tile_m=2.0)
    add_bevelled_part(col, 'PotteryGreen_LineHalf', (0.18, 25.0, 0.03), (-4.0, 0.0, 0.015), mats['chalk_white'], 0.005, 1, tile_m=2.0)

    # Soccer goal posts (bevelled white frames on West & East ends)
    for side, gx in (('West', -21.1), ('East', 13.1)):
        add_bevelled_part(col, f'Goal_{side}_PostL', (0.14, 0.14, 2.45), (gx, -3.6, 1.22), mats['trim_white'], 0.02, 2, tile_m=1.0)
        add_bevelled_part(col, f'Goal_{side}_PostR', (0.14, 0.14, 2.45), (gx, 3.6, 1.22), mats['trim_white'], 0.02, 2, tile_m=1.0)
        add_bevelled_part(col, f'Goal_{side}_Crossbar', (0.14, 7.34, 0.14), (gx, 0.0, 2.42), mats['trim_white'], 0.02, 2, tile_m=1.0)

    # 2. Perimeter Concrete Jogging Path & Spotted Gum Park Benches
    add_bevelled_part(col, 'PotteryGreen_PathSouth', (46.0, 2.2, 0.12), (-3.0, -18.2, 0.04), mats['paver'], 0.02, 2, tile_m=2.4)
    add_bevelled_part(col, 'PotteryGreen_PathEast', (2.2, 36.0, 0.12), (18.8, -1.0, 0.04), mats['paver'], 0.02, 2, tile_m=2.4)
    for idx, bx in enumerate((-14.0, -4.0, 6.0)):
        add_bevelled_part(col, f'ParkBench_Seat_{idx}', (2.1, 0.52, 0.08), (bx, -16.8, 0.48), mats['timber'], 0.015, 2, tile_m=1.4)
        add_bevelled_part(col, f'ParkBench_Back_{idx}', (2.1, 0.08, 0.42), (bx, -17.04, 0.78), mats['timber'], 0.015, 2, tile_m=1.4)
        add_bevelled_part(col, f'ParkBench_LegL_{idx}', (0.10, 0.48, 0.46), (bx - 0.85, -16.8, 0.23), mats['colorbond'], 0.01, 2, tile_m=1.0)
        add_bevelled_part(col, f'ParkBench_LegR_{idx}', (0.10, 0.48, 0.46), (bx + 0.85, -16.8, 0.23), mats['colorbond'], 0.01, 2, tile_m=1.0)

    # 3. Phoenix Street Road Edge + Raised Crossing + Lane Cove Council Speed Cushions
    add_bevelled_part(col, 'PhoenixSt_Asphalt', (46.0, 6.4, 0.16), (-3.0, -22.6, -0.06), mats['asphalt'], 0.025, 2, tile_m=3.2)
    add_bevelled_part(col, 'PhoenixSt_RaisedCrossing', (4.2, 6.2, 0.14), (-4.0, -22.6, 0.05), mats['paver'], 0.04, 3, tile_m=1.8)
    # Pair of Lane Cove Council rubber/asphalt speed cushions with yellow chevron strips
    for idx, cy in enumerate((-21.0, -24.2)):
        add_bevelled_part(col, f'SpeedCushion_{idx}', (2.4, 1.75, 0.11), (-11.0, cy, 0.045), mats['colorbond'], 0.04, 3, tile_m=1.2)
        add_bevelled_part(col, f'SpeedCushionChevron_{idx}', (0.9, 0.24, 0.03), (-11.0, cy, 0.105), mats['speed_yellow'], 0.005, 1, tile_m=0.8)

    # 4. Authentic Dorritt/Phoenix Bushcare Hawkesbury Sandstone Creek & Stepping Stones
    add_bevelled_part(col, 'Bushcare_CreekWaterBed', (6.4, 36.0, 0.14), (23.2, -1.0, -0.32), mats['creek_water'], 0.02, 2, tile_m=2.5)
    rng = random.Random(707)
    for i in range(18):
        cy = -17.0 + i * 2.0
        # Sculpted sandstone creek bank boulders on both sides
        for side_x in (20.4, 26.0):
            bw = 1.4 + rng.random() * 1.1
            bd = 1.5 + rng.random() * 1.0
            bh = 0.75 + rng.random() * 0.65
            add_bevelled_part(
                col,
                f'CreekBoulder_{i}_{int(side_x)}',
                (bw, bd, bh),
                (side_x + rng.uniform(-0.4, 0.4), cy, bh * 0.32 - 0.18),
                mats['sandstone'],
                0.08,
                3,
                rot_xyz=(rng.uniform(-0.08, 0.08), rng.uniform(-0.08, 0.08), rng.uniform(0, 0.6)),
                tile_m=2.0,
            )
    # Sandstone stepping stones across creek
    for idx, (sx, sy) in enumerate(((21.8, -4.2), (23.0, -3.9), (24.2, -4.3), (25.3, -4.0))):
        add_bevelled_part(col, f'CreekSteppingStone_{idx}', (0.78, 0.62, 0.22), (sx, sy, -0.18), mats['sandstone'], 0.05, 3, tile_m=1.2)

    # 5. Turpentine & Sydney Peppermint Gum Stand shading the Bushcare Creek & Oval perimeter
    tree_spots = [
        (21.2, -14.5, 10.5, 801),
        (26.8, -8.2, 11.4, 802),
        (20.6, 2.5, 10.2, 803),
        (27.2, 9.8, 12.0, 804),
        (21.5, 15.2, 9.8, 805),
        (-22.5, 14.5, 9.2, 806),
        (-16.0, -16.2, 8.8, 807),
    ]
    for idx, (tx, ty, th, seed) in enumerate(tree_spots):
        add_eucalyptus_tree(col, f'BushcareGum_{idx}', (tx, ty, 0.0), th, seed, mats)

    return col


def build_all_sol05():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    mats = load_material_palette()

    builders = [
        ('bldg_hero_dorritt_01_safehouse', '1 Dorritt Street — Enterable Federation Brick Safehouse', 'hero', build_dorritt_01_safehouse),
        ('bldg_kit_federation_red_brick', 'Lower North Shore 1920s Federation Red-Brick House Kit', 'modular-kit', build_federation_kit),
        ('bldg_kit_californian_bungalow', 'Sydney Californian Bungalow Double-Gable House Kit', 'modular-kit', build_californian_bungalow_kit),
        ('bldg_kit_north_shore_duplex', 'Lower North Shore Rendered & Timber Batten Duplex Kit', 'modular-kit', build_north_shore_duplex_kit),
        ('bldg_kit_modern_townhouse', 'Lane Cove Contemporary Architectural Townhouse Kit', 'modular-kit', build_modern_townhouse_kit),
        ('env_hero_pottery_green_oval', '1 Phoenix St — Pottery Green Oval, Bushcare Creek & Speed Cushions', 'hero', build_pottery_green_oval),
    ]

    model_entries = {}
    for asset_id, label, tier, fn in builders:
        col = fn(mats)
        out_glb = os.path.join(MODELS_OUT_DIR, f"{asset_id}.glb")
        mesh_count, tris, size_kb = export_collection_glb(col, out_glb)
        model_entries[asset_id] = {
            'id': asset_id,
            'label': label,
            'tier': tier,
            'url': f"/assets/models/{asset_id}.glb",
            'meshes': mesh_count,
            'triangles': tris,
            'sizeKB': size_kb,
            'syncId': 'SYNC-005',
        }

    # Save master Blender hero source scene
    blend_path = os.path.join(HERO_BLEND_DIR, 'p3_dorritt_street_and_pottery_green.blend')
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)
    print(f"[SOL-05] Saved Blender source -> {blend_path}", flush=True)

    # Update packages/assets/manifest.json preserving existing materials
    with open(PKG_MANIFEST, 'r', encoding='utf-8') as f:
        manifest = json.load(f)
    models_dict = manifest.get('models', {})
    models_dict.update(model_entries)
    manifest['models'] = models_dict
    with open(PKG_MANIFEST, 'w', encoding='utf-8') as f:
        json.dump(manifest, f, indent=2)
        f.write('\n')
    print(f"[SOL-05] Updated manifest -> {PKG_MANIFEST} ({len(models_dict)} models registered)", flush=True)


if __name__ == '__main__':
    build_all_sol05()
