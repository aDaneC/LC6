"""
SOL-06A (SYNC-006): Custom Blender 5.2 PBR Models for the 7 Lane Cove Village Hero Landmarks + Interchange.

Reuses the SOL-02 Master Lane Cove PBR Material Library (`packages/assets/materials/`)
with compact 256px embedded maps for fast loading & crisp multi-material PBR detail.

Exports 8 custom hero `.glb` models under `apps/game/public/assets/models/`:
  1. bldg_hero_the_canopy.glb            (2 Rosenthal Ave — Village Green, Amphitheatre & Underground Carpark)
  2. bldg_hero_longueville_hotel.glb     (80 Longueville Rd — "The Longy" 1929 Heritage Pub & Terrace)
  3. bldg_hero_civic_centre.glb          (48 Longueville Rd — Lane Cove Council Civic Centre)
  4. env_hero_lane_cove_plaza.glb        (104 Longueville Rd — Pedestrian Square, Shade Sails & Cafes)
  5. bldg_hero_lane_cove_library.glb     (1 Library Walk — Contemporary Glass & Timber Library)
  6. bldg_hero_market_square.glb         (24 Austin St — Retail Centre & Undercover Carpark)
  7. bldg_hero_aquatic_centre.glb        (2 Little St — 50m Outdoor Heated Pool & Grandstand)
  8. env_hero_lane_cove_interchange.glb  (1 Epping Rd — Busways Stands A/B & 24h Bus Priority Lane)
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
        return struct.pack('>I', len(data)) + tag + data + struct.pack('>I', zlib.crc32(tag + data) & 0xFFFFFFFF)

    ihdr = struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0)
    idat = zlib.compress(filtered.tobytes(), level=5)
    with open(filepath, 'wb') as f:
        f.write(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', ihdr) + chunk(b'IDAT', idat) + chunk(b'IEND', b''))


def load_cached_256_maps(mat_id):
    tmp_dir = os.path.join(tempfile.gettempdir(), 'cove_p3_embed_256')
    os.makedirs(tmp_dir, exist_ok=True)
    paths = {}
    for map_key in ('albedo', 'normal', 'orm'):
        dst = os.path.join(tmp_dir, f"{mat_id}_{map_key}.png")
        if not os.path.exists(dst):
            src = os.path.join(PKG_MATS_DIR, mat_id, f"{map_key}.png")
            img = bpy.data.images.load(src)
            img.scale(256, 256)
            img.filepath_raw = dst
            img.file_format = 'PNG'
            img.save()
            bpy.data.images.remove(img)
        paths[map_key] = dst
    return paths


def build_blender_mat(name, alb_p, nrm_p, orm_p, normal_scale=0.9, double_sided=False, emissive_rgb=None, emissive_strength=0.0):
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

    if emissive_rgb is not None and emissive_strength > 0:
        bsdf.inputs['Emission Color'].default_value = (emissive_rgb[0], emissive_rgb[1], emissive_rgb[2], 1.0)
        bsdf.inputs['Emission Strength'].default_value = emissive_strength

    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
    return mat


def make_accent_mat(name, rgb, rough=0.55, met=0.0, noise=0.05, emissive_rgb=None, emissive_strength=0.0, size=96):
    rng = np.random.default_rng(abs(hash(name)) % (2**31))
    g0 = rng.random((size, size), dtype=np.float32)
    sm = (g0 + np.roll(g0, 1, 0) + np.roll(g0, -1, 0) + np.roll(g0, 1, 1) + np.roll(g0, -1, 1)) / 5.0
    alb = np.clip(
        np.stack([rgb[0] + (sm - 0.5) * noise, rgb[1] + (sm - 0.5) * noise, rgb[2] + (sm - 0.5) * noise], -1) * 255.0,
        0,
        255,
    ).astype(np.uint8)
    orm = np.stack([
        np.clip((0.92 + 0.08 * sm) * 255.0, 0, 255).astype(np.uint8),
        np.clip((rough + (sm - 0.5) * 0.08) * 255.0, 12, 248).astype(np.uint8),
        np.full((size, size), int(met * 255.0), dtype=np.uint8),
    ], -1)
    dx = (np.roll(sm, -1, 1) - np.roll(sm, 1, 1)) * 1.5
    dy = (np.roll(sm, -1, 0) - np.roll(sm, 1, 0)) * 1.5
    nz = np.ones_like(sm)
    inv = 1.0 / np.sqrt(dx * dx + dy * dy + nz * nz)
    nrm = np.clip((np.stack([-dx * inv, dy * inv, nz * inv], -1) * 0.5 + 0.5) * 255.0, 0, 255).astype(np.uint8)

    tmp_dir = os.path.join(tempfile.gettempdir(), 'cove_p3_village_accents')
    os.makedirs(tmp_dir, exist_ok=True)
    ap = os.path.join(tmp_dir, f"{name}_a.png")
    op = os.path.join(tmp_dir, f"{name}_o.png")
    np_ = os.path.join(tmp_dir, f"{name}_n.png")
    write_rgb_png(ap, alb)
    write_rgb_png(op, orm)
    write_rgb_png(np_, nrm)
    return build_blender_mat(name, ap, np_, op, 0.6, False, emissive_rgb, emissive_strength)


def load_palette():
    m = {}
    for short, mid, ns, ds in [
        ('sandstone', 'mat_hawkesbury_sandstone', 0.9, False),
        ('asphalt', 'mat_sydney_asphalt_wet', 0.85, False),
        ('brick', 'mat_federation_red_brick', 1.0, False),
        ('terracotta', 'mat_terracotta_roof_tile', 1.0, False),
        ('colorbond', 'mat_colorbond_corrugated', 1.0, False),
        ('timber', 'mat_canopy_timber_batten', 0.95, False),
        ('paver', 'mat_concrete_paver_plaza', 0.85, False),
        ('bark', 'mat_eucalyptus_bark', 1.0, False),
        ('foliage', 'mat_gum_foliage_sss', 0.8, True),
    ]:
        p = load_cached_256_maps(mid)
        m[short] = build_blender_mat(mid, p['albedo'], p['normal'], p['orm'], ns, ds)

    m['cream_stucco'] = make_accent_mat('LongyHeritageCreamStucco', (0.87, 0.82, 0.72), 0.74, 0.0, 0.05)
    m['pub_green'] = make_accent_mat('LongyHeritagePubGreen', (0.08, 0.28, 0.19), 0.42, 0.12, 0.04)
    m['pub_gold'] = make_accent_mat('LongySignageGoldGlow', (0.94, 0.74, 0.28), 0.25, 0.72, 0.04, (1.0, 0.78, 0.35), 1.6)
    m['warm_window'] = make_accent_mat('VillageShopfrontWarmGlow', (0.95, 0.80, 0.54), 0.10, 0.15, 0.04, (1.0, 0.76, 0.42), 1.35)
    m['glass_civic'] = make_accent_mat('CivicArchitecturalGlazing', (0.16, 0.25, 0.34), 0.07, 0.32, 0.03)
    m['concrete_arch'] = make_accent_mat('CivicOffFormConcrete', (0.68, 0.67, 0.64), 0.76, 0.0, 0.06)
    m['lawn_green'] = make_accent_mat('CanopyVillageGreenLawn', (0.21, 0.44, 0.16), 0.88, 0.0, 0.08)
    m['pool_water'] = make_accent_mat('Aquatic50mHeatedWater', (0.08, 0.56, 0.74), 0.06, 0.12, 0.06)
    m['pool_tile'] = make_accent_mat('AquaticPoolDeckTile', (0.82, 0.85, 0.86), 0.52, 0.0, 0.04)
    m['shade_sail'] = make_accent_mat('PlazaWhiteShadeSail', (0.94, 0.94, 0.92), 0.65, 0.0, 0.03)
    m['bus_lane_red'] = make_accent_mat('TfNSWBusPriorityRedOxide', (0.58, 0.17, 0.14), 0.78, 0.0, 0.06)
    m['tfnsw_blue'] = make_accent_mat('TfNSWBuswaysBlue', (0.06, 0.42, 0.76), 0.35, 0.20, 0.03)
    m['led_amber'] = make_accent_mat('DepartureBoardAmberLED', (0.98, 0.68, 0.12), 0.20, 0.10, 0.03, (1.0, 0.68, 0.10), 2.4)
    m['steel_galv'] = make_accent_mat('CivicGalvanizedSteel', (0.62, 0.64, 0.67), 0.30, 0.86, 0.04)
    m['carpark_dark'] = make_accent_mat('UndergroundCarparkInterior', (0.09, 0.10, 0.12), 0.88, 0.0, 0.04)
    m['umbrella_red'] = make_accent_mat('PlazaCafeUmbrellaTerracotta', (0.72, 0.22, 0.16), 0.68, 0.0, 0.04)
    return m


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


def add_part(col, name, size_xyz, loc_xyz, mat, bevel=0.03, segs=2, rot_xyz=(0, 0, 0), tile_m=2.2):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size_xyz), verts=bm.verts)
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=min(bevel, min(size_xyz) * 0.28), segments=segs, affect='EDGES', clamp_overlap=True)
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


def add_gum_tree(col, prefix, loc_xyz, height, seed, mats):
    rng = random.Random(seed)
    bm = bmesh.new()
    rings, segs = 8, 12
    base_r = 0.22 * (height / 7.5)
    ring_verts = []
    for r_i in range(rings):
        t = r_i / (rings - 1)
        z = t * height * 0.66
        rad = base_r * (1.0 - 0.55 * t)
        ring_verts.append([bm.verts.new((math.cos(s / segs * math.tau) * rad, math.sin(s / segs * math.tau) * rad, z)) for s in range(segs)])
    for r_i in range(rings - 1):
        for s in range(segs):
            sn = (s + 1) % segs
            bm.faces.new((ring_verts[r_i][s], ring_verts[r_i][sn], ring_verts[r_i + 1][sn], ring_verts[r_i + 1][s]))
    apply_box_uv(bm, 1.8)
    tm = bpy.data.meshes.new(f"{prefix}_Trunk")
    bm.to_mesh(tm)
    bm.free()
    tm.polygons.foreach_set('use_smooth', [True] * len(tm.polygons))
    to = bpy.data.objects.new(f"{prefix}_Trunk", tm)
    to.location = Vector(loc_xyz)
    to.data.materials.append(mats['bark'])
    col.objects.link(to)

    bmc = bmesh.new()
    for ox, oy, oz, rx, rz in [
        (0.0, 0.0, height * 0.78, height * 0.34, height * 0.22),
        (-height * 0.18, height * 0.10, height * 0.70, height * 0.24, height * 0.17),
        (height * 0.19, -height * 0.10, height * 0.72, height * 0.25, height * 0.18),
    ]:
        ret = bmesh.ops.create_icosphere(bmc, subdivisions=2, radius=1.0)
        for v in ret['verts']:
            w = 0.88 + 0.18 * math.sin(v.co.x * 5 + seed) * math.cos(v.co.z * 5)
            v.co.x = ox + v.co.x * rx * w
            v.co.y = oy + v.co.y * rx * w
            v.co.z = oz + v.co.z * rz * w
    apply_box_uv(bmc, 1.4)
    cm = bpy.data.meshes.new(f"{prefix}_Canopy")
    bmc.to_mesh(cm)
    bmc.free()
    cm.polygons.foreach_set('use_smooth', [True] * len(cm.polygons))
    co = bpy.data.objects.new(f"{prefix}_Canopy", cm)
    co.location = Vector(loc_xyz)
    co.data.materials.append(mats['foliage'])
    col.objects.link(co)


# 1. THE CANOPY (2 Rosenthal Ave)
def build_the_canopy(mats):
    col = bpy.data.collections.new('bldg_hero_the_canopy')
    bpy.context.scene.collection.children.link(col)
    # Street level Rosenthal Ave wet asphalt + underground carpark ramp portal
    add_part(col, 'Canopy_RosenthalRoad', (46.0, 8.0, 0.20), (0.0, -21.0, -0.10), mats['asphalt'], 0.03, 2, tile_m=3.2)
    add_part(col, 'Canopy_CarparkPodium', (42.0, 32.0, 3.6), (0.0, -1.0, 1.8), mats['concrete_arch'], 0.04, 2, tile_m=3.0)
    # Drivable underground carpark entrance portal & ramp on front-right
    add_part(col, 'Canopy_CarparkPortalDark', (7.8, 1.6, 2.95), (12.5, -16.4, 1.48), mats['carpark_dark'], 0.02, 1, tile_m=2.0)
    add_part(col, 'Canopy_CarparkRamp', (7.4, 6.0, 0.24), (12.5, -18.2, 0.05), mats['asphalt'], 0.02, 2, rot_xyz=(0.08, 0, 0), tile_m=2.6)
    add_part(col, 'Canopy_CarparkSign', (6.8, 0.16, 0.52), (12.5, -17.15, 3.18), mats['led_amber'], 0.015, 2, tile_m=1.2)

    # Elevated Village Green Lawn & Paved Promenade Deck (at z = 3.6m!)
    add_part(col, 'Canopy_PlazaPromenade', (42.4, 32.4, 0.28), (0.0, -1.0, 3.74), mats['paver'], 0.03, 2, tile_m=2.6)
    add_part(col, 'Canopy_VillageGreenLawn', (24.0, 18.0, 0.22), (-3.0, -3.5, 3.88), mats['lawn_green'], 0.05, 2, tile_m=4.0)

    # Signature Tiered Hawkesbury Sandstone Amphitheatre Steps
    for step_i in range(4):
        add_part(
            col,
            f'Canopy_AmphitheatreStep_{step_i}',
            (18.0 - step_i * 1.4, 1.1, 0.42),
            (-3.0, 6.2 + step_i * 1.15, 4.08 + step_i * 0.40),
            mats['sandstone'],
            0.03,
            3,
            tile_m=2.0,
        )

    # Sculptural Spotted Gum Ribbed Timber Amphitheatre Stage Shell!
    add_part(col, 'Canopy_StageDeck', (12.0, 5.2, 0.55), (-3.0, -12.0, 4.12), mats['timber'], 0.03, 2, tile_m=2.0)
    for rib_i in range(9):
        rx = -8.4 + rib_i * 1.35
        # Arched timber rib column + cantilevered acoustic canopy rib
        add_part(col, f'Canopy_StageRibPost_{rib_i}', (0.28, 0.36, 4.6), (rx, -14.1, 6.45), mats['timber'], 0.02, 2, rot_xyz=(0.14, 0, 0), tile_m=1.6)
        add_part(col, f'Canopy_StageRibRoof_{rib_i}', (0.30, 5.6, 0.34), (rx, -11.6, 8.75), mats['timber'], 0.02, 2, rot_xyz=(-0.16, 0, 0), tile_m=1.6)
    add_part(col, 'Canopy_StageAcousticSkin', (12.2, 5.8, 0.16), (-3.0, -11.6, 8.95), mats['colorbond'], 0.02, 2, rot_xyz=(-0.16, 0, 0), tile_m=1.8)

    # "Eat Street" & Coles/Aldi Retail Podium Wing on East & North sides (timber battens + warm glowing shopfronts)
    add_part(col, 'Canopy_RetailWingEast', (10.5, 24.0, 6.4), (15.2, 1.5, 7.05), mats['concrete_arch'], 0.04, 2, tile_m=2.8)
    add_part(col, 'Canopy_RetailTimberScreen', (0.35, 22.8, 3.1), (9.85, 1.5, 8.65), mats['timber'], 0.02, 2, tile_m=2.0)
    for shop_i in range(4):
        sy = -7.5 + shop_i * 5.6
        add_part(col, f'Canopy_EatStreetGlass_{shop_i}', (0.22, 4.4, 2.85), (9.90, sy, 5.45), mats['warm_window'], 0.015, 1, tile_m=1.6)
        add_part(col, f'Canopy_EatStreetAwning_{shop_i}', (2.6, 4.8, 0.18), (8.65, sy, 7.05), mats['timber'], 0.02, 2, tile_m=1.8)

    # Entry steps from Rosenthal Ave up to Village Green + Gum Trees
    for st in range(6):
        add_part(col, f'Canopy_EntryStair_{st}', (8.5, 0.75, 0.32), (-3.0, -17.4 - st * 0.62, 3.6 - st * 0.56), mats['sandstone'], 0.02, 2, tile_m=2.0)
    add_gum_tree(col, 'Canopy_GumW', (-17.5, -10.5, 3.85), 8.2, 601, mats)
    add_gum_tree(col, 'Canopy_GumNW', (-17.0, 9.5, 3.85), 8.8, 602, mats)
    return col


# 2. THE LONGUEVILLE HOTEL / "THE LONGY" (80 Longueville Rd)
def build_longueville_hotel(mats):
    col = bpy.data.collections.new('bldg_hero_longueville_hotel')
    bpy.context.scene.collection.children.link(col)
    # Wet Longueville Rd asphalt + paved footpath
    add_part(col, 'Longy_RoadApron', (32.0, 9.0, 0.18), (0.0, -15.0, -0.09), mats['asphalt'], 0.03, 2, tile_m=3.0)
    add_part(col, 'Longy_Footpath', (32.0, 4.2, 0.18), (0.0, -8.6, 0.05), mats['paver'], 0.025, 2, tile_m=2.2)

    # Iconic 1929 Heritage 2-Storey Corner Pub Building
    add_part(col, 'Longy_GroundPlinth', (22.0, 15.0, 0.72), (-2.0, 0.5, 0.42), mats['sandstone'], 0.03, 3, tile_m=2.0)
    add_part(col, 'Longy_GroundMasonry', (21.6, 14.6, 4.2), (-2.0, 0.5, 2.85), mats['cream_stucco'], 0.03, 2, tile_m=2.4)
    add_part(col, 'Longy_UpperBrickBody', (21.8, 14.8, 4.4), (-2.0, 0.5, 7.15), mats['brick'], 0.03, 2, tile_m=2.2)
    # Heritage Art-Deco Stepped Parapet & Corner Pediment
    add_part(col, 'Longy_ParapetBand', (22.4, 15.4, 0.95), (-2.0, 0.5, 9.80), mats['cream_stucco'], 0.03, 2, tile_m=2.2)
    add_part(col, 'Longy_CornerPediment', (7.6, 1.2, 1.65), (-2.0, -6.95, 10.65), mats['cream_stucco'], 0.03, 2, tile_m=2.0)
    add_part(col, 'Longy_GoldenPubCrest', (5.8, 0.18, 0.65), (-2.0, -7.58, 10.65), mats['pub_gold'], 0.015, 2, tile_m=1.2)
    add_part(col, 'Longy_TerracottaRoof', (21.2, 14.2, 1.2), (-2.0, 0.5, 10.1), mats['terracotta'], 0.04, 2, tile_m=1.8)

    # Deep Cantilevered Heritage Corner Awning (signature Sydney pub verandah!)
    add_part(col, 'Longy_StreetAwning', (24.4, 3.6, 0.46), (-2.0, -8.3, 4.35), mats['pub_green'], 0.025, 2, tile_m=2.0)
    add_part(col, 'Longy_AwningGoldFascia', (24.5, 0.14, 0.24), (-2.0, -10.12, 4.35), mats['pub_gold'], 0.01, 2, tile_m=1.5)

    # Warm Glowing Ground-Floor Bistro/Sports Bar Windows & Corner Entry Doors
    for idx, wx in enumerate((-9.5, -5.8, -2.0, 1.8, 5.5)):
        add_part(col, f'Longy_GroundGlass_{idx}', (2.5, 0.16, 2.75), (wx, -6.85, 2.25), mats['warm_window'], 0.015, 1, tile_m=1.4)
        add_part(col, f'Longy_GroundFrame_{idx}', (2.7, 0.24, 0.16), (wx, -6.90, 3.68), mats['pub_green'], 0.015, 2, tile_m=1.2)
        # Upper heritage mullioned hotel windows
        add_part(col, f'Longy_UpperGlass_{idx}', (1.9, 0.16, 2.25), (wx, -6.94, 7.15), mats['warm_window'], 0.015, 1, tile_m=1.4)
        add_part(col, f'Longy_UpperSill_{idx}', (2.2, 0.28, 0.16), (wx, -7.02, 5.95), mats['cream_stucco'], 0.015, 2, tile_m=1.2)

    # Sunlit Side Garden Terrace ("The Longy Beer Garden") with Timber Pergola & Tables
    add_part(col, 'Longy_TerraceDeck', (8.8, 13.5, 0.35), (12.8, 0.2, 0.22), mats['timber'], 0.03, 2, tile_m=2.0)
    add_part(col, 'Longy_TerraceWall', (8.8, 0.36, 1.35), (12.8, -6.4, 0.90), mats['sandstone'], 0.025, 3, tile_m=2.0)
    for pi in range(5):
        py = -5.0 + pi * 2.6
        add_part(col, f'Longy_PergolaBeam_{pi}', (8.4, 0.24, 0.28), (12.8, py, 3.65), mats['timber'], 0.02, 2, tile_m=1.6)
    for px in (9.0, 16.6):
        for py in (-5.0, 0.2, 5.4):
            add_part(col, f'Longy_PergolaPost_{int(px)}_{int(py)}', (0.20, 0.20, 3.45), (px, py, 1.95), mats['pub_green'], 0.015, 2, tile_m=1.2)
    add_gum_tree(col, 'Longy_TerraceGum', (14.8, 7.6, 0.2), 7.8, 610, mats)
    return col


# 3. LANE COVE COUNCIL CIVIC CENTRE (48 Longueville Rd)
def build_civic_centre(mats):
    col = bpy.data.collections.new('bldg_hero_civic_centre')
    bpy.context.scene.collection.children.link(col)
    add_part(col, 'Civic_Forecourt', (34.0, 24.0, 0.32), (0.0, 0.0, 0.16), mats['paver'], 0.03, 2, tile_m=2.4)
    add_part(col, 'Civic_SandstoneSteps', (14.0, 2.6, 0.45), (0.0, -10.8, 0.32), mats['sandstone'], 0.03, 3, tile_m=2.0)
    add_part(col, 'Civic_MainBuilding', (26.0, 16.0, 10.5), (0.0, 1.5, 5.55), mats['concrete_arch'], 0.04, 2, tile_m=2.8)
    add_part(col, 'Civic_EntryCanopy', (12.0, 4.2, 0.42), (0.0, -8.2, 4.25), mats['colorbond'], 0.03, 2, tile_m=1.8)
    for bay in range(6):
        bx = -10.0 + bay * 4.0
        add_part(col, f'Civic_GlazingBay_{bay}', (2.4, 0.20, 8.2), (bx, -6.58, 5.65), mats['glass_civic'], 0.015, 1, tile_m=2.0)
        add_part(col, f'Civic_MullionFin_{bay}', (0.36, 0.65, 9.2), (bx + 1.9, -6.68, 5.65), mats['sandstone'], 0.02, 2, tile_m=2.0)
    add_part(col, 'Civic_Flagpole', (0.14, 0.14, 9.5), (-11.5, -9.2, 4.95), mats['steel_galv'], 0.02, 2, tile_m=1.0)
    add_part(col, 'Civic_CouncilBanner', (2.2, 0.08, 1.2), (-10.4, -9.2, 8.9), mats['tfnsw_blue'], 0.01, 1, tile_m=1.0)
    return col


# 4. LANE COVE PLAZA (104 Longueville Rd)
def build_lane_cove_plaza(mats):
    col = bpy.data.collections.new('env_hero_lane_cove_plaza')
    bpy.context.scene.collection.children.link(col)
    add_part(col, 'Plaza_MainPavedSquare', (36.0, 28.0, 0.24), (0.0, 0.0, 0.12), mats['paver'], 0.03, 2, tile_m=2.4)
    add_part(col, 'Plaza_SandstoneFeatureBorder', (36.4, 1.2, 0.36), (0.0, -14.2, 0.18), mats['sandstone'], 0.03, 3, tile_m=2.0)
    # Sculptural Architectural White Shade Sails on Angled Steel Masts
    for sx, sy in ((-6.5, -2.0), (6.5, 2.0)):
        add_part(col, f'Plaza_ShadeSail_{int(sx)}', (10.5, 9.2, 0.12), (sx, sy, 5.65), mats['shade_sail'], 0.02, 2, rot_xyz=(0.14, -0.10, 0.25), tile_m=2.0)
        for mx, my in ((-4.8, -4.2), (4.8, -4.2), (-4.8, 4.2), (4.8, 4.2)):
            add_part(col, f'Plaza_Mast_{int(sx)}_{int(mx)}_{int(my)}', (0.18, 0.18, 5.9), (sx + mx, sy + my, 3.05), mats['steel_galv'], 0.02, 2, tile_m=1.2)
    # Outdoor Cafe Umbrellas & Dining Tables
    for idx, (cx, cy) in enumerate(((-10.0, -7.5), (-4.0, -7.5), (4.0, -7.5), (10.0, -7.5))):
        add_part(col, f'Plaza_CafeTable_{idx}', (1.3, 1.3, 0.08), (cx, cy, 0.85), mats['timber'], 0.015, 2, tile_m=1.0)
        add_part(col, f'Plaza_UmbrellaPole_{idx}', (0.08, 0.08, 2.6), (cx, cy, 1.42), mats['steel_galv'], 0.01, 1, tile_m=1.0)
        add_part(col, f'Plaza_UmbrellaCanopy_{idx}', (2.8, 2.8, 0.18), (cx, cy, 2.75), mats['umbrella_red'], 0.04, 2, tile_m=1.4)
    add_gum_tree(col, 'Plaza_TreeW', (-14.5, 9.5, 0.24), 7.8, 620, mats)
    add_gum_tree(col, 'Plaza_TreeE', (14.5, 9.5, 0.24), 8.2, 621, mats)
    return col


# 5. LANE COVE LIBRARY (1 Library Walk)
def build_lane_cove_library(mats):
    col = bpy.data.collections.new('bldg_hero_lane_cove_library')
    bpy.context.scene.collection.children.link(col)
    add_part(col, 'Lib_Plinth', (26.0, 20.0, 0.32), (0.0, 0.0, 0.16), mats['paver'], 0.03, 2, tile_m=2.4)
    add_part(col, 'Lib_ConcreteCore', (22.0, 15.0, 7.2), (0.0, 1.5, 3.92), mats['concrete_arch'], 0.04, 2, tile_m=2.6)
    add_part(col, 'Lib_ReadingHallGlass', (18.5, 0.24, 5.4), (0.0, -6.12, 3.25), mats['warm_window'], 0.02, 1, tile_m=2.0)
    add_part(col, 'Lib_OverhangRoof', (25.6, 18.8, 0.62), (0.0, 0.4, 7.82), mats['colorbond'], 0.03, 2, tile_m=1.8)
    for fi in range(8):
        add_part(col, f'Lib_TimberLouver_{fi}', (0.24, 0.72, 5.8), (-9.1 + fi * 2.6, -6.65, 3.55), mats['timber'], 0.02, 2, tile_m=1.6)
    return col


# 6. LANE COVE MARKET SQUARE (24 Austin St)
def build_market_square(mats):
    col = bpy.data.collections.new('bldg_hero_market_square')
    bpy.context.scene.collection.children.link(col)
    add_part(col, 'Mkt_RoadApron', (42.0, 8.0, 0.18), (0.0, -18.0, -0.09), mats['asphalt'], 0.03, 2, tile_m=3.0)
    add_part(col, 'Mkt_MainMass', (38.0, 26.0, 11.4), (0.0, 0.0, 5.7), mats['cream_stucco'], 0.04, 2, tile_m=2.8)
    add_part(col, 'Mkt_BrickPodiumBand', (38.4, 26.4, 3.8), (0.0, 0.0, 1.9), mats['brick'], 0.03, 2, tile_m=2.2)
    add_part(col, 'Mkt_CarparkEntry', (8.2, 1.2, 3.1), (12.0, -12.85, 1.55), mats['carpark_dark'], 0.02, 1, tile_m=2.0)
    add_part(col, 'Mkt_ShopfrontGlass', (20.0, 0.24, 3.2), (-5.5, -13.28, 1.85), mats['warm_window'], 0.02, 1, tile_m=2.0)
    add_part(col, 'Mkt_EntryAwning', (22.0, 3.2, 0.36), (-5.5, -14.8, 3.85), mats['colorbond'], 0.025, 2, tile_m=1.8)
    add_part(col, 'Mkt_UpperTimberScreen', (34.0, 0.32, 3.6), (0.0, -13.15, 7.8), mats['timber'], 0.02, 2, tile_m=2.0)
    return col


# 7. LANE COVE AQUATIC & LEISURE CENTRE (2 Little St)
def build_aquatic_centre(mats):
    col = bpy.data.collections.new('bldg_hero_aquatic_centre')
    bpy.context.scene.collection.children.link(col)
    # Pool surround deck + signature 50m Heated Outdoor Swimming Pool!
    add_part(col, 'Aq_DeckBase', (56.0, 36.0, 0.45), (0.0, 0.0, 0.22), mats['pool_tile'], 0.04, 2, tile_m=2.4)
    add_part(col, 'Aq_PoolWater50m', (42.0, 18.0, 0.14), (2.0, -3.5, 0.46), mats['pool_water'], 0.02, 1, tile_m=3.0)
    # 7 floating lane ropes + starting blocks
    for lane_i in range(7):
        ly = -10.5 + lane_i * 2.35
        add_part(col, f'Aq_LaneRope_{lane_i}', (41.4, 0.12, 0.10), (2.0, ly, 0.56), mats['tfnsw_blue'], 0.02, 1, tile_m=1.0)
        add_part(col, f'Aq_StartBlock_{lane_i}', (0.65, 0.55, 0.58), (-19.4, ly, 0.72), mats['concrete_arch'], 0.02, 2, tile_m=1.0)
    # Tiered Spectator Grandstand overlooking 50m pool + cantilevered Monument Colorbond Roof
    for tier in range(5):
        add_part(col, f'Aq_GrandstandTier_{tier}', (36.0, 1.15, 0.55), (2.0, 8.8 + tier * 1.15, 0.72 + tier * 0.52), mats['concrete_arch'], 0.025, 2, tile_m=2.2)
    add_part(col, 'Aq_GrandstandBackWall', (36.4, 0.45, 5.4), (2.0, 14.8, 3.2), mats['concrete_arch'], 0.03, 2, tile_m=2.6)
    add_part(col, 'Aq_GrandstandRoof', (38.0, 9.6, 0.45), (2.0, 11.2, 6.45), mats['colorbond'], 0.03, 2, rot_xyz=(-0.10, 0, 0), tile_m=1.8)
    # Glazed Leisure Centre Foyer & Gym Wing on West End
    add_part(col, 'Aq_GymFoyerBody', (12.0, 26.0, 6.8), (-24.0, 2.0, 3.8), mats['concrete_arch'], 0.04, 2, tile_m=2.6)
    add_part(col, 'Aq_GymGlassWall', (0.24, 20.0, 4.8), (-17.9, 2.0, 3.2), mats['glass_civic'], 0.02, 1, tile_m=2.0)
    add_gum_tree(col, 'Aq_ValleyGum', (25.5, -13.5, 0.45), 9.0, 640, mats)
    return col


# 8. LANE COVE INTERCHANGE (1 Epping Rd)
def build_lane_cove_interchange(mats):
    col = bpy.data.collections.new('env_hero_lane_cove_interchange')
    bpy.context.scene.collection.children.link(col)
    add_part(col, 'Int_EppingRoadAsphalt', (44.0, 12.0, 0.20), (0.0, -7.5, -0.10), mats['asphalt'], 0.03, 2, tile_m=3.2)
    # Signature Sydney 24-Hour Red-Oxide Bus Priority Lane!
    add_part(col, 'Int_BusPriorityLaneRed', (44.0, 3.6, 0.05), (0.0, -3.5, 0.02), mats['bus_lane_red'], 0.01, 1, tile_m=2.4)
    add_part(col, 'Int_PlatformFootpath', (44.0, 5.4, 0.24), (0.0, 1.2, 0.12), mats['paver'], 0.03, 2, tile_m=2.2)
    # Stands A & B Cantilevered TfNSW Commuter Shelters + Glowing Amber Departure Boards
    for idx, sx in enumerate((-11.0, 11.0)):
        add_part(col, f'Int_ShelterRoof_{idx}', (14.0, 3.8, 0.28), (sx, 1.4, 3.45), mats['colorbond'], 0.025, 2, tile_m=1.6)
        add_part(col, f'Int_ShelterBlueFascia_{idx}', (14.1, 0.16, 0.36), (sx, -0.52, 3.45), mats['tfnsw_blue'], 0.015, 2, tile_m=1.4)
        add_part(col, f'Int_ShelterGlassBack_{idx}', (13.2, 0.12, 2.75), (sx, 2.95, 1.75), mats['glass_civic'], 0.01, 1, tile_m=2.0)
        add_part(col, f'Int_DepartureBoard_{idx}', (2.4, 0.18, 0.56), (sx, 0.4, 2.85), mats['led_amber'], 0.015, 2, tile_m=1.0)
        add_part(col, f'Int_OpalTapPole_{idx}', (0.16, 0.16, 1.38), (sx - 6.2, -0.9, 0.92), mats['tfnsw_blue'], 0.02, 2, tile_m=0.8)
        for px in (-6.2, 0.0, 6.2):
            add_part(col, f'Int_ShelterCol_{idx}_{int(px)}', (0.20, 0.20, 3.2), (sx + px, 2.85, 1.82), mats['steel_galv'], 0.02, 2, tile_m=1.0)
    return col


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
    size_kb = os.path.getsize(filepath) / 1024.0
    print(f"[SOL-06A] Exported {os.path.basename(filepath)} ({len(col.objects)} meshes, ~{tris} tris, {size_kb:.0f} KB)", flush=True)
    return len(col.objects), tris, round(size_kb, 1)


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    mats = load_palette()

    specs = [
        ('bldg_hero_the_canopy', '2 Rosenthal Ave — The Canopy Village Green, Amphitheatre & Underground Carpark', build_the_canopy),
        ('bldg_hero_longueville_hotel', '80 Longueville Rd — The Longueville Hotel ("The Longy") Heritage Pub', build_longueville_hotel),
        ('bldg_hero_civic_centre', '48 Longueville Rd — Lane Cove Council Civic Centre', build_civic_centre),
        ('env_hero_lane_cove_plaza', '104 Longueville Rd — Lane Cove Plaza Shade Sails & Outdoor Cafes', build_lane_cove_plaza),
        ('bldg_hero_lane_cove_library', '1 Library Walk — Lane Cove Library', build_lane_cove_library),
        ('bldg_hero_market_square', '24 Austin St — Lane Cove Market Square & Carpark', build_market_square),
        ('bldg_hero_aquatic_centre', '2 Little St — Lane Cove Aquatic & Leisure Centre (50m Pool)', build_aquatic_centre),
        ('env_hero_lane_cove_interchange', '1 Epping Rd — Lane Cove Interchange Stands A/B & Bus Priority Lane', build_lane_cove_interchange),
    ]

    entries = {}
    for asset_id, label, fn in specs:
        col = fn(mats)
        out_glb = os.path.join(MODELS_OUT_DIR, f"{asset_id}.glb")
        mc, tris, kb = export_col(col, out_glb)
        entries[asset_id] = {
            'id': asset_id,
            'label': label,
            'tier': 'hero',
            'url': f"/assets/models/{asset_id}.glb",
            'meshes': mc,
            'triangles': tris,
            'sizeKB': kb,
            'syncId': 'SYNC-006',
        }

    blend_path = os.path.join(HERO_BLEND_DIR, 'p3_lane_cove_village_landmarks.blend')
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)

    with open(PKG_MANIFEST, 'r', encoding='utf-8') as f:
        manifest = json.load(f)
    models = manifest.get('models', {})
    models.update(entries)
    manifest['models'] = models
    with open(PKG_MANIFEST, 'w', encoding='utf-8') as f:
        json.dump(manifest, f, indent=2)
        f.write('\n')
    print(f"[SOL-06A] Saved {blend_path} and registered {len(entries)} Village hero landmarks.", flush=True)


if __name__ == '__main__':
    main()
