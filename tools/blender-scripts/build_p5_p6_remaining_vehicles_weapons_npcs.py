"""
SOL-07A: Remaining Phase 4-6 Custom Blender 5.2 PBR Assets:
  - Remaining 13 Vehicles from LANE_COVE_VEHICLE_CATALOG (completing all 19/19!)
  - Remaining 4 Weapons from LANE_COVE_WEAPON_CATALOG (completing all 9/9!)
  - 6 Custom Sculpted PBR Character & NPC Archetypes (Player, Commuter, Cafe Local, Tradie, NSW Police, Dog)
"""
import json
import math
import os
import struct
import tempfile
import zlib
import bpy
import bmesh
import numpy as np
from mathutils import Euler, Vector

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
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
        return struct.pack('>I', len(data)) + tag + data + struct.pack('>I', zlib.crc32(tag + data) & 0xFFFFFFFF)

    ihdr = struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0)
    idat = zlib.compress(filtered.tobytes(), level=5)
    with open(filepath, 'wb') as f:
        f.write(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', ihdr) + chunk(b'IDAT', idat) + chunk(b'IEND', b''))


def make_mat(name, rgb, rough=0.22, met=0.55, noise=0.02, normal_scale=0.04, emissive_rgb=None, emissive_strength=0.0, size=64):
    rng = np.random.default_rng(abs(hash(name)) % (2**31))
    g0 = rng.random((size, size), dtype=np.float32)
    sm = (g0 + np.roll(g0, 1, 0) + np.roll(g0, -1, 0) + np.roll(g0, 1, 1) + np.roll(g0, -1, 1)) / 5.0
    alb = np.clip(
        np.stack([rgb[0] + (sm - 0.5) * noise, rgb[1] + (sm - 0.5) * noise, rgb[2] + (sm - 0.5) * noise], -1) * 255.0,
        0,
        255,
    ).astype(np.uint8)
    orm = np.stack([
        np.clip((0.95 + 0.05 * sm) * 255.0, 0, 255).astype(np.uint8),
        np.clip((rough + (sm - 0.5) * 0.04) * 255.0, 8, 248).astype(np.uint8),
        np.full((size, size), int(met * 255.0), dtype=np.uint8),
    ], -1)
    dx = (np.roll(sm, -1, 1) - np.roll(sm, 1, 1)) * 0.4
    dy = (np.roll(sm, -1, 0) - np.roll(sm, 1, 0)) * 0.4
    nz = np.ones_like(sm)
    inv = 1.0 / np.sqrt(dx * dx + dy * dy + nz * nz)
    nrm = np.clip((np.stack([-dx * inv, dy * inv, nz * inv], -1) * 0.5 + 0.5) * 255.0, 0, 255).astype(np.uint8)

    tmp_dir = os.path.join(tempfile.gettempdir(), 'cove_p5_p6_tex')
    os.makedirs(tmp_dir, exist_ok=True)
    ap = os.path.join(tmp_dir, f"{name}_a.png")
    op = os.path.join(tmp_dir, f"{name}_o.png")
    np_ = os.path.join(tmp_dir, f"{name}_n.png")
    write_rgb_png(ap, alb)
    write_rgb_png(op, orm)
    write_rgb_png(np_, nrm)

    alb_img = bpy.data.images.load(ap, check_existing=True)
    alb_img.colorspace_settings.name = 'sRGB'
    orm_img = bpy.data.images.load(op, check_existing=True)
    orm_img.colorspace_settings.name = 'Non-Color'
    nrm_img = bpy.data.images.load(np_, check_existing=True)
    nrm_img.colorspace_settings.name = 'Non-Color'

    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    ta = nt.nodes.new('ShaderNodeTexImage')
    ta.image = alb_img
    nt.links.new(ta.outputs['Color'], bsdf.inputs['Base Color'])
    to = nt.nodes.new('ShaderNodeTexImage')
    to.image = orm_img
    sep = nt.nodes.new('ShaderNodeSeparateColor')
    nt.links.new(to.outputs['Color'], sep.inputs['Color'])
    nt.links.new(sep.outputs['Green'], bsdf.inputs['Roughness'])
    nt.links.new(sep.outputs['Blue'], bsdf.inputs['Metallic'])
    tn = nt.nodes.new('ShaderNodeTexImage')
    tn.image = nrm_img
    nm = nt.nodes.new('ShaderNodeNormalMap')
    nm.inputs['Strength'].default_value = normal_scale
    nt.links.new(tn.outputs['Color'], nm.inputs['Color'])
    nt.links.new(nm.outputs['Normal'], bsdf.inputs['Normal'])
    if emissive_rgb and emissive_strength > 0:
        bsdf.inputs['Emission Color'].default_value = (*emissive_rgb, 1.0)
        bsdf.inputs['Emission Strength'].default_value = emissive_strength
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
    return mat


def load_palette():
    return {
        'suv_silver': make_mat('EuroSuvMetallicSilver', (0.72, 0.75, 0.78), 0.16, 0.82),
        'hatch_teal': make_mat('ElectricHatchTeal', (0.14, 0.52, 0.62), 0.18, 0.62),
        'super_orange': make_mat('CoastalGTSunsetOrange', (0.92, 0.32, 0.06), 0.12, 0.85),
        'moto_blue': make_mat('SportsMotoCobalt', (0.06, 0.24, 0.78), 0.16, 0.76),
        'deck_maple': make_mat('SkateboardMapleDeck', (0.76, 0.56, 0.34), 0.54, 0.0, 0.06, 0.18),
        'white_fleet': make_mat('FleetWhiteBody', (0.93, 0.94, 0.95), 0.22, 0.26),
        'council_green': make_mat('LaneCoveCouncilGreen', (0.07, 0.42, 0.22), 0.26, 0.32),
        'tow_amber': make_mat('RecoveryTowYellow', (0.94, 0.68, 0.08), 0.22, 0.40),
        'taxi_yellow': make_mat('SydneyTaxiCanaryYellow', (0.96, 0.76, 0.06), 0.20, 0.35),
        'amb_red': make_mat('NSWAmbulanceRedStripe', (0.86, 0.10, 0.10), 0.20, 0.30),
        'fire_red': make_mat('FireRescueNSWRed', (0.78, 0.06, 0.06), 0.16, 0.55),
        'polair_navy': make_mat('NSWPolAirDarkNavy', (0.05, 0.11, 0.28), 0.20, 0.52),
        'glass': make_mat('TintedVehicleGlass', (0.06, 0.09, 0.14), 0.05, 0.30),
        'tire': make_mat('TireRubberDark', (0.08, 0.08, 0.09), 0.84, 0.0, 0.05, 0.25),
        'alloy': make_mat('ChromeAlloySteel', (0.80, 0.82, 0.86), 0.16, 0.94),
        'polymer': make_mat('MattePolymerBlack', (0.11, 0.11, 0.12), 0.74, 0.06, 0.04, 0.18),
        'gunmetal': make_mat('TacticalGunmetal', (0.17, 0.18, 0.20), 0.28, 0.88, 0.03, 0.12),
        'olive_drab': make_mat('GrenadeOliveDrab', (0.22, 0.28, 0.16), 0.58, 0.25, 0.05, 0.20),
        'headlight': make_mat('LEDHeadlight', (0.98, 0.98, 1.0), 0.08, 0.1, 0.01, 0.02, (1.0, 0.98, 0.92), 3.0),
        'taillight': make_mat('LEDTaillight', (0.95, 0.08, 0.06), 0.10, 0.1, 0.01, 0.02, (1.0, 0.10, 0.05), 2.5),
        'led_red': make_mat('EmergencyRedLED', (1.0, 0.08, 0.08), 0.08, 0.1, 0.01, 0.02, (1.0, 0.08, 0.08), 3.2),
        'led_blue': make_mat('EmergencyBlueLED', (0.08, 0.42, 1.0), 0.08, 0.1, 0.01, 0.02, (0.08, 0.45, 1.0), 3.2),
        'led_amber': make_mat('BeaconAmberLED', (1.0, 0.70, 0.08), 0.08, 0.1, 0.01, 0.02, (1.0, 0.70, 0.08), 3.0),
        'searchlight': make_mat('PolAirSearchlightGlow', (0.94, 0.97, 1.0), 0.05, 0.1, 0.01, 0.02, (0.95, 0.98, 1.0), 4.0),
        # Character PBR materials
        'skin_warm': make_mat('CharacterSkinWarm', (0.76, 0.58, 0.46), 0.62, 0.0, 0.04, 0.12),
        'hair_dark': make_mat('CharacterHairDark', (0.14, 0.11, 0.09), 0.76, 0.0, 0.06, 0.22),
        'denim_blue': make_mat('NorthShoreDenim', (0.16, 0.25, 0.39), 0.84, 0.0, 0.06, 0.25),
        'jacket_olive': make_mat('PlayerJacketOlive', (0.22, 0.29, 0.22), 0.78, 0.0, 0.05, 0.22),
        'suit_charcoal': make_mat('CommuterSuitCharcoal', (0.16, 0.17, 0.20), 0.76, 0.0, 0.04, 0.20),
        'cafe_linen': make_mat('CafeLocalLinenCream', (0.82, 0.78, 0.70), 0.84, 0.0, 0.05, 0.22),
        'hivis_yellow': make_mat('TradieHiVisFluoro', (0.92, 0.86, 0.08), 0.64, 0.0, 0.04, 0.15),
        'dog_golden': make_mat('GoldenRetrieverCoat', (0.74, 0.54, 0.26), 0.88, 0.0, 0.08, 0.30),
    }


def box_uv(bm, tile=1.2):
    uv = bm.loops.layers.uv.verify()
    s = 1.0 / max(0.15, tile)
    for f in bm.faces:
        n = f.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for l in f.loops:
            c = l.vert.co
            if az >= ax and az >= ay:
                l[uv].uv = (c.x * s, c.y * s)
            elif ay >= ax:
                l[uv].uv = (c.x * s, c.z * s)
            else:
                l[uv].uv = (c.y * s, c.z * s)


def add_sculpt(col, name, size_xyz, loc_xyz, mat, bevel=0.04, segs=2, rot_xyz=(0, 0, 0), smooth=False):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size_xyz), verts=bm.verts)
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=min(bevel, min(size_xyz) * 0.34), segments=segs, affect='EDGES', clamp_overlap=True)
    box_uv(bm)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    if smooth:
        mesh.polygons.foreach_set('use_smooth', [True] * len(mesh.polygons))
    obj = bpy.data.objects.new(name, mesh)
    obj.location = Vector(loc_xyz)
    obj.rotation_euler = Euler(rot_xyz, 'XYZ')
    obj.data.materials.append(mat)
    col.objects.link(obj)
    return obj


def add_wheel(col, name, loc_xyz, r, w, mats):
    bm = bmesh.new()
    segs = 20
    rl, rr = [], []
    for i in range(segs):
        a = (i / segs) * math.tau
        rl.append(bm.verts.new((-w * 0.5, math.cos(a) * r, math.sin(a) * r)))
        rr.append(bm.verts.new((w * 0.5, math.cos(a) * r, math.sin(a) * r)))
    for i in range(segs):
        inext = (i + 1) % segs
        bm.faces.new((rl[i], rr[i], rr[inext], rl[inext]))
    bm.faces.new(list(reversed(rl)))
    bm.faces.new(rr)
    bmesh.ops.bevel(bm, geom=list(bm.edges), offset=min(0.03, w * 0.16), segments=2, affect='EDGES', clamp_overlap=True)
    box_uv(bm, 0.8)
    tm = bpy.data.meshes.new(f"{name}_T")
    bm.to_mesh(tm)
    bm.free()
    tm.polygons.foreach_set('use_smooth', [True] * len(tm.polygons))
    to = bpy.data.objects.new(f"{name}_T", tm)
    to.location = Vector(loc_xyz)
    to.data.materials.append(mats['tire'])
    col.objects.link(to)
    add_sculpt(col, f"{name}_R", (w + 0.025, r * 1.22, r * 1.22), loc_xyz, mats['alloy'], bevel=r * 0.24, segs=2, smooth=True)


def add_cabin(col, name, bw, tw, bl, tl, h, loc, mat):
    bm = bmesh.new()
    v = [
        bm.verts.new((-bw * 0.5, -bl * 0.5, 0)),
        bm.verts.new((bw * 0.5, -bl * 0.5, 0)),
        bm.verts.new((bw * 0.5, bl * 0.5, 0)),
        bm.verts.new((-bw * 0.5, bl * 0.5, 0)),
        bm.verts.new((-tw * 0.5, -tl * 0.42, h)),
        bm.verts.new((tw * 0.5, -tl * 0.42, h)),
        bm.verts.new((tw * 0.5, tl * 0.48, h)),
        bm.verts.new((-tw * 0.5, tl * 0.48, h)),
    ]
    for f in ((3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)):
        bm.faces.new([v[i] for i in f])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bmesh.ops.bevel(bm, geom=list(bm.edges), offset=0.06, segments=2, affect='EDGES', clamp_overlap=True)
    box_uv(bm, 1.5)
    m = bpy.data.meshes.new(name)
    bm.to_mesh(m)
    bm.free()
    m.polygons.foreach_set('use_smooth', [True] * len(m.polygons))
    o = bpy.data.objects.new(name, m)
    o.location = Vector(loc)
    o.data.materials.append(mat)
    col.objects.link(o)


def build_standard_4wheel(col, mats, body_mat, dims, wheel_r=0.36, wb_y=1.42, cabin_l=2.6, roof_h=0.62, extra_fn=None):
    w, l, h = dims
    add_sculpt(col, f"{col.name}_Body", (w, l, h), (0, 0, wheel_r + h * 0.45), body_mat, 0.11, 3, smooth=True)
    add_cabin(col, f"{col.name}_Roof", w * 0.92, w * 0.76, cabin_l, cabin_l * 0.72, roof_h, (0, 0.15, wheel_r + h * 0.85), body_mat)
    add_cabin(col, f"{col.name}_Glass", w * 0.94, w * 0.78, cabin_l * 0.92, cabin_l * 0.65, roof_h * 0.80, (0, 0.15, wheel_r + h * 0.92), mats['glass'])
    for sx in (-w * 0.36, w * 0.36):
        add_sculpt(col, f"{col.name}_HL_{int(sx*10)}", (0.34, 0.10, 0.14), (sx, -l * 0.5, wheel_r + h * 0.55), mats['headlight'], 0.02, 2)
        add_sculpt(col, f"{col.name}_TL_{int(sx*10)}", (0.36, 0.10, 0.14), (sx, l * 0.5, wheel_r + h * 0.60), mats['taillight'], 0.02, 2)
    for wx in (-w * 0.49, w * 0.49):
        add_wheel(col, f"{col.name}_WF_{int(wx*10)}", (wx, -wb_y, wheel_r), wheel_r, 0.25, mats)
        add_wheel(col, f"{col.name}_WR_{int(wx*10)}", (wx, wb_y, wheel_r), wheel_r, 0.26, mats)
    if extra_fn:
        extra_fn(col, mats)


def build_humanoid(col, mats, torso_mat, legs_mat, accent_mat=None, hat_mat=None):
    """Sculpted bevelled PBR humanoid character (1.76m tall, zero raw primitives)."""
    # Boots & Legs
    for sx in (-0.11, 0.11):
        add_sculpt(col, f'{col.name}_Shoe_{int(sx*100)}', (0.12, 0.26, 0.10), (sx, -0.04, 0.05), mats['polymer'], 0.03, 2, smooth=True)
        add_sculpt(col, f'{col.name}_Leg_{int(sx*100)}', (0.15, 0.16, 0.78), (sx, 0.0, 0.49), legs_mat, 0.04, 2, smooth=True)
    # Torso & Shoulders
    add_sculpt(col, f'{col.name}_Torso', (0.42, 0.24, 0.58), (0.0, 0.0, 1.16), torso_mat, 0.06, 3, smooth=True)
    if accent_mat:
        add_sculpt(col, f'{col.name}_AccentVest', (0.44, 0.26, 0.36), (0.0, 0.0, 1.18), accent_mat, 0.04, 2, smooth=True)
    # Arms & Hands
    for sx in (-0.27, 0.27):
        add_sculpt(col, f'{col.name}_Arm_{int(sx*100)}', (0.12, 0.12, 0.56), (sx, 0.0, 1.12), torso_mat, 0.035, 2, smooth=True)
        add_sculpt(col, f'{col.name}_Hand_{int(sx*100)}', (0.09, 0.10, 0.12), (sx, 0.0, 0.80), mats['skin_warm'], 0.025, 2, smooth=True)
    # Neck, Head & Hair/Cap
    add_sculpt(col, f'{col.name}_Neck', (0.11, 0.11, 0.10), (0.0, 0.0, 1.48), mats['skin_warm'], 0.03, 2, smooth=True)
    add_sculpt(col, f'{col.name}_Head', (0.20, 0.22, 0.24), (0.0, 0.0, 1.63), mats['skin_warm'], 0.06, 3, smooth=True)
    add_sculpt(col, f'{col.name}_HairCap', (0.21, 0.23, 0.11), (0.0, 0.01, 1.72), hat_mat or mats['hair_dark'], 0.04, 2, smooth=True)


def build_dog(col, mats):
    """Pottery Green friendly golden retriever."""
    add_sculpt(col, 'Dog_Body', (0.28, 0.68, 0.30), (0, 0, 0.42), mats['dog_golden'], 0.08, 3, smooth=True)
    add_sculpt(col, 'Dog_Head', (0.20, 0.26, 0.22), (0, -0.42, 0.58), mats['dog_golden'], 0.06, 3, smooth=True)
    add_sculpt(col, 'Dog_Tail', (0.08, 0.32, 0.08), (0, 0.44, 0.54), mats['dog_golden'], 0.02, 2, rot_xyz=(0.5, 0, 0), smooth=True)
    for lx in (-0.10, 0.10):
        for ly in (-0.24, 0.24):
            add_sculpt(col, f'Dog_Leg_{int(lx*100)}_{int(ly*100)}', (0.08, 0.08, 0.34), (lx, ly, 0.17), mats['dog_golden'], 0.02, 2, smooth=True)


def export_col(col, filepath):
    bpy.ops.object.select_all(action='DESELECT')
    for o in col.objects:
        o.select_set(True)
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
    kb = os.path.getsize(filepath) / 1024.0
    print(f"[SOL-07A] Exported {os.path.basename(filepath)} ({len(col.objects)} meshes, ~{tris} tris, {kb:.0f} KB)", flush=True)
    return len(col.objects), tris, round(kb, 1)


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    mats = load_palette()
    entries = {}

    def reg(asset_id, label, tier, build_fn):
        col = bpy.data.collections.new(asset_id)
        bpy.context.scene.collection.children.link(col)
        build_fn(col)
        mc, tris, kb = export_col(col, os.path.join(MODELS_OUT_DIR, f"{asset_id}.glb"))
        entries[asset_id] = {
            'id': asset_id,
            'label': label,
            'tier': tier,
            'url': f"/assets/models/{asset_id}.glb",
            'meshes': mc,
            'triangles': tris,
            'sizeKB': kb,
            'syncId': 'SYNC-007',
        }

    # --- 13 REMAINING VEHICLES ---
    reg('veh_north_shore_euro_suv', 'North Shore Euro Luxury SUV', 'vehicle',
        lambda c: build_standard_4wheel(c, mats, mats['suv_silver'], (2.02, 4.92, 0.84), 0.42, 1.48, 3.15, 0.72))
    reg('veh_electric_hatch', 'Urban Electric Hatch', 'vehicle',
        lambda c: build_standard_4wheel(c, mats, mats['hatch_teal'], (1.80, 4.18, 0.68), 0.34, 1.28, 2.55, 0.60))
    reg('veh_coastal_gt_supercar', 'Coastal GT Supercar', 'vehicle',
        lambda c: build_standard_4wheel(c, mats, mats['super_orange'], (2.04, 4.62, 0.56), 0.36, 1.38, 2.25, 0.46,
            lambda col, m: add_sculpt(col, 'GT_Wing', (1.94, 0.30, 0.08), (0, 2.18, 1.02), m['polymer'], 0.02, 2)))
    reg('veh_sydney_taxi', 'Sydney Metro Taxi', 'vehicle',
        lambda c: build_standard_4wheel(c, mats, mats['taxi_yellow'], (1.88, 4.78, 0.68), 0.36, 1.42, 2.65, 0.60,
            lambda col, m: add_sculpt(col, 'Taxi_RoofSign', (0.58, 0.24, 0.18), (0, -0.10, 1.62), m['led_amber'], 0.03, 2)))

    def build_van(c, body_m, stripe_m=None, siren=False):
        add_sculpt(c, f'{c.name}_Body', (2.06, 5.45, 1.85), (0, 0.2, 1.35), body_m, 0.10, 3, smooth=True)
        add_sculpt(c, f'{c.name}_GlassF', (1.92, 0.12, 0.82), (0, -2.52, 1.68), mats['glass'], 0.02, 2)
        if stripe_m:
            add_sculpt(c, f'{c.name}_Stripe', (2.10, 5.20, 0.28), (0, 0.2, 1.10), stripe_m, 0.02, 2)
        if siren:
            add_sculpt(c, f'{c.name}_BarR', (0.65, 0.28, 0.14), (-0.42, -1.55, 2.34), mats['led_red'], 0.03, 2)
            add_sculpt(c, f'{c.name}_BarB', (0.65, 0.28, 0.14), (0.42, -1.55, 2.34), mats['led_blue'], 0.03, 2)
        for wx in (-1.00, 1.00):
            add_wheel(c, f'{c.name}_WF_{int(wx*10)}', (wx, -1.62, 0.40), 0.40, 0.26, mats)
            add_wheel(c, f'{c.name}_WR_{int(wx*10)}', (wx, 1.72, 0.40), 0.40, 0.26, mats)

    reg('veh_courier_van', 'Express Courier Van', 'vehicle', lambda c: build_van(c, mats['white_fleet'], mats['hatch_teal'], False))
    reg('veh_nsw_ambulance', 'NSW Ambulance Paramedic Van', 'vehicle', lambda c: build_van(c, mats['white_fleet'], mats['amb_red'], True))

    def build_heavy_truck(c, cab_m, rear_m, siren=False, boom=False):
        add_sculpt(c, f'{c.name}_Cab', (2.42, 2.35, 2.25), (0, -2.85, 1.62), cab_m, 0.10, 3, smooth=True)
        add_sculpt(c, f'{c.name}_Glass', (2.26, 0.12, 0.92), (0, -4.02, 2.02), mats['glass'], 0.02, 2)
        add_sculpt(c, f'{c.name}_RearBody', (2.46, 5.45, 2.35 if not boom else 0.72), (0, 1.15, 1.68 if not boom else 0.92), rear_m, 0.08, 2)
        if boom:
            add_sculpt(c, f'{c.name}_TowBoom', (0.42, 3.6, 0.36), (0, 1.85, 1.85), mats['alloy'], 0.04, 2, rot_xyz=(-0.38, 0, 0))
            add_sculpt(c, f'{c.name}_Beacon', (1.2, 0.28, 0.16), (0, -2.8, 2.82), mats['led_amber'], 0.03, 2)
        if siren:
            add_sculpt(c, f'{c.name}_Siren', (1.6, 0.28, 0.16), (0, -3.1, 2.82), mats['led_red'], 0.03, 2)
            add_sculpt(c, f'{c.name}_Ladder', (0.72, 5.2, 0.24), (0, 1.15, 2.98), mats['alloy'], 0.03, 2)
        for wx in (-1.18, 1.18):
            add_wheel(c, f'{c.name}_WF_{int(wx*10)}', (wx, -2.85, 0.50), 0.50, 0.30, mats)
            add_wheel(c, f'{c.name}_WR_{int(wx*10)}', (wx, 2.20, 0.50), 0.50, 0.36, mats)

    reg('veh_council_garbage_truck', 'Lane Cove Council Waste Truck', 'vehicle', lambda c: build_heavy_truck(c, mats['white_fleet'], mats['council_green']))
    reg('veh_tow_truck', 'North Shore Recovery Tow Truck', 'vehicle', lambda c: build_heavy_truck(c, mats['tow_amber'], mats['polymer'], False, True))
    reg('veh_fire_rescue_pumper', 'Fire & Rescue NSW Pumper', 'vehicle', lambda c: build_heavy_truck(c, mats['fire_red'], mats['fire_red'], True, False))

    def build_moto(c):
        add_wheel(c, 'Moto_WF', (0, -0.72, 0.34), 0.34, 0.14, mats)
        add_wheel(c, 'Moto_WR', (0, 0.72, 0.34), 0.34, 0.18, mats)
        add_sculpt(c, 'Moto_Fairing', (0.48, 1.48, 0.56), (0, -0.06, 0.74), mats['moto_blue'], 0.10, 3, smooth=True)
        add_sculpt(c, 'Moto_Screen', (0.38, 0.38, 0.32), (0, -0.58, 1.06), mats['glass'], 0.04, 2, rot_xyz=(-0.6, 0, 0))
        add_sculpt(c, 'Moto_Seat', (0.32, 0.58, 0.14), (0, 0.34, 0.88), mats['polymer'], 0.04, 2)

    reg('veh_sports_motorbike', 'Pacific Street Motorbike', 'vehicle', build_moto)

    def build_skateboard(c):
        add_sculpt(c, 'Skate_Deck', (0.22, 0.82, 0.025), (0, 0, 0.11), mats['deck_maple'], 0.01, 2)
        for wx in (-0.09, 0.09):
            for wy in (-0.26, 0.26):
                add_wheel(c, f'Skate_W_{int(wx*100)}_{int(wy*100)}', (wx, wy, 0.045), 0.045, 0.035, mats)

    reg('veh_skateboard', 'Cruiser Skateboard', 'vehicle', build_skateboard)

    def build_speedboat(c):
        add_sculpt(c, 'Boat_Hull', (2.35, 6.8, 0.92), (0, 0, 0.42), mats['white_fleet'], 0.22, 3, smooth=True)
        add_sculpt(c, 'Boat_Stripe', (2.40, 6.4, 0.22), (0, 0, 0.62), mats['moto_blue'], 0.04, 2)
        add_cabin(c, 'Boat_Windshield', 2.0, 1.7, 1.8, 1.1, 0.58, (0, -0.4, 0.88), mats['glass'])
        add_sculpt(c, 'Boat_Outboard', (0.42, 0.55, 0.95), (0, 3.45, 0.65), mats['polymer'], 0.06, 2)

    reg('veh_harbour_speedboat', 'Tambourine Bay Speedboat', 'vehicle', build_speedboat)

    def build_polair(c):
        add_sculpt(c, 'Heli_Fuselage', (2.15, 5.4, 1.95), (0, -0.6, 1.75), mats['polair_navy'], 0.32, 3, smooth=True)
        add_cabin(c, 'Heli_CockpitGlass', 1.98, 1.65, 2.2, 1.4, 1.05, (0, -2.05, 1.55), mats['glass'])
        add_sculpt(c, 'Heli_TailBoom', (0.48, 5.8, 0.56), (0, 4.4, 1.95), mats['polair_navy'], 0.12, 2, smooth=True)
        add_sculpt(c, 'Heli_TailFin', (0.16, 0.95, 1.75), (0, 7.1, 2.35), mats['white_fleet'], 0.04, 2)
        # Main & Tail Rotors + Landing Skids + Nose Searchlight
        add_sculpt(c, 'Heli_MainRotorA', (10.4, 0.28, 0.06), (0, -0.4, 3.12), mats['polymer'], 0.015, 2)
        add_sculpt(c, 'Heli_MainRotorB', (0.28, 10.4, 0.06), (0, -0.4, 3.12), mats['polymer'], 0.015, 2)
        for sx in (-1.12, 1.12):
            add_sculpt(c, f'Heli_Skid_{int(sx*10)}', (0.12, 3.8, 0.12), (sx, -0.6, 0.18), mats['alloy'], 0.03, 2)
        add_sculpt(c, 'Heli_Searchlight', (0.34, 0.42, 0.32), (0, -3.35, 1.05), mats['searchlight'], 0.06, 2, smooth=True)

    reg('veh_polair_helicopter', 'NSW PolAir Searchlight Helicopter', 'vehicle', build_polair)

    # --- 4 REMAINING WEAPONS ---
    reg('wpn_smg_compact', 'Compact Tactical SMG', 'weapon', lambda c: (
        add_sculpt(c, 'SMG_Body', (0.042, 0.34, 0.068), (0, 0, 0.12), mats['gunmetal'], 0.005, 2),
        add_sculpt(c, 'SMG_Mag', (0.026, 0.038, 0.18), (0, -0.04, 0.01), mats['polymer'], 0.004, 2),
    ))
    reg('wpn_sniper_rifle', 'Long-Range Precision Rifle', 'weapon', lambda c: (
        add_sculpt(c, 'Sniper_Body', (0.046, 0.46, 0.072), (0, 0, 0.12), mats['gunmetal'], 0.005, 2),
        add_sculpt(c, 'Sniper_Barrel', (0.026, 0.68, 0.026), (0, -0.52, 0.135), mats['gunmetal'], 0.006, 2, smooth=True),
        add_sculpt(c, 'Sniper_Scope', (0.044, 0.28, 0.044), (0, -0.02, 0.195), mats['polymer'], 0.008, 2, smooth=True),
        add_sculpt(c, 'Sniper_Stock', (0.044, 0.32, 0.11), (0, 0.36, 0.10), mats['polymer'], 0.006, 2),
    ))
    reg('wpn_frag_grenade', 'M67 Fragmentation Grenade', 'weapon', lambda c: (
        add_sculpt(c, 'Frag_Body', (0.068, 0.068, 0.088), (0, 0, 0.05), mats['olive_drab'], 0.022, 3, smooth=True),
        add_sculpt(c, 'Frag_Fuse', (0.024, 0.024, 0.036), (0, 0, 0.105), mats['alloy'], 0.004, 2),
    ))
    reg('wpn_smoke_canister', 'Tactical Smoke Canister', 'weapon', lambda c: (
        add_sculpt(c, 'Smoke_Body', (0.062, 0.062, 0.145), (0, 0, 0.075), mats['polymer'], 0.018, 3, smooth=True),
        add_sculpt(c, 'Smoke_Band', (0.065, 0.065, 0.024), (0, 0, 0.095), mats['led_amber'], 0.004, 2),
    ))

    # --- 6 PLAYER & NPC CHARACTER ARCHETYPES ---
    reg('char_player_north_shore', 'Player Character — North Shore Casual', 'npc',
        lambda c: build_humanoid(c, mats, mats['jacket_olive'], mats['denim_blue']))
    reg('npc_commuter_business', 'Lane Cove Interchange Commuter', 'npc',
        lambda c: build_humanoid(c, mats, mats['suit_charcoal'], mats['suit_charcoal']))
    reg('npc_cafe_local', 'Lane Cove Plaza / Canopy Cafe Local', 'npc',
        lambda c: build_humanoid(c, mats, mats['cafe_linen'], mats['denim_blue']))
    reg('npc_tradie_hivis', 'Lower North Shore Hi-Vis Tradie', 'npc',
        lambda c: build_humanoid(c, mats, mats['hivis_yellow'], mats['suit_charcoal'], mats['hivis_yellow']))
    reg('npc_nsw_police_officer', 'NSW Police Force Officer', 'npc',
        lambda c: build_humanoid(c, mats, mats['polair_navy'], mats['polair_navy'], mats['polymer'], mats['polair_navy']))
    reg('npc_pottery_green_dog', 'Pottery Green Golden Retriever', 'npc',
        lambda c: build_dog(c, mats))

    blend_path = os.path.join(HERO_BLEND_DIR, 'p5_p6_vehicles_weapons_npcs.blend')
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)

    with open(PKG_MANIFEST, 'r', encoding='utf-8') as f:
        manifest = json.load(f)
    models = manifest.get('models', {})
    models.update(entries)
    manifest['models'] = models
    with open(PKG_MANIFEST, 'w', encoding='utf-8') as f:
        json.dump(manifest, f, indent=2)
        f.write('\n')
    print(f"[SOL-07A] Registered {len(entries)} models -> total {len(models)} in manifest.", flush=True)


if __name__ == '__main__':
    main()
