"""
SOL-06B (SYNC-006): Custom Blender 5.2 PBR Hero Vehicles, Live Busways City Bus,
Sydney Ferry F8, Weapon Arsenal & Vehicle Studio Lineup.

Exports under `apps/game/public/assets/models/`:
  Vehicles:
    - veh_busways_city_bus.glb      (Busways / TfNSW Route 261 City Bus w/ interior seats & amber LED board)
    - veh_tradie_4x4_ute.glb        (Tradie Dual-Cab 4x4 Ute w/ bullbar, sports bar & open tray)
    - veh_v8_aussie_sedan.glb       (Southern V8 Sports Sedan w/ fastback roofline, scoop & quad exhaust)
    - veh_nsw_highway_patrol.glb    (NSW Police Highway Patrol Interceptor w/ LED lightbar & livery)
    - veh_share_ebike.glb           (Lane Cove Share E-Bike)
    - veh_sydney_ferry_f8.glb       (Sydney Ferries F8 RiverCat Catamaran)
    - p4_vehicle_studio_lineup.glb  (Hero Vehicle Studio Showcase on wet Lane Cove asphalt)
  Weapons:
    - wpn_pistol_9mm.glb
    - wpn_carbine_rifle.glb
    - wpn_pump_shotgun.glb
    - wpn_cricket_bat.glb
    - wpn_crowbar.glb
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


def build_pbr_mat(name, alb_p, nrm_p, orm_p, normal_scale=0.7, emissive_rgb=None, emissive_strength=0.0):
    alb_img = bpy.data.images.load(alb_p, check_existing=True)
    alb_img.colorspace_settings.name = 'sRGB'
    orm_img = bpy.data.images.load(orm_p, check_existing=True)
    orm_img.colorspace_settings.name = 'Non-Color'
    nrm_img = bpy.data.images.load(nrm_p, check_existing=True)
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

    if emissive_rgb is not None and emissive_strength > 0:
        bsdf.inputs['Emission Color'].default_value = (emissive_rgb[0], emissive_rgb[1], emissive_rgb[2], 1.0)
        bsdf.inputs['Emission Strength'].default_value = emissive_strength

    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
    return mat


def make_paint_mat(name, rgb, rough=0.18, met=0.72, noise=0.015, emissive_rgb=None, emissive_strength=0.0, size=64, normal_scale=0.03):
    rng = np.random.default_rng(abs(hash(name)) % (2**31))
    g0 = rng.random((size, size), dtype=np.float32)
    sm = (g0 + np.roll(g0, 1, 0) + np.roll(g0, -1, 0) + np.roll(g0, 1, 1) + np.roll(g0, -1, 1)) / 5.0
    alb = np.clip(
        np.stack([rgb[0] + (sm - 0.5) * noise, rgb[1] + (sm - 0.5) * noise, rgb[2] + (sm - 0.5) * noise], -1) * 255.0,
        0,
        255,
    ).astype(np.uint8)
    orm = np.stack([
        np.clip((0.96 + 0.04 * sm) * 255.0, 0, 255).astype(np.uint8),
        np.clip((rough + (sm - 0.5) * 0.025) * 255.0, 8, 248).astype(np.uint8),
        np.full((size, size), int(met * 255.0), dtype=np.uint8),
    ], -1)
    dx = (np.roll(sm, -1, 1) - np.roll(sm, 1, 1)) * 0.35
    dy = (np.roll(sm, -1, 0) - np.roll(sm, 1, 0)) * 0.35
    nz = np.ones_like(sm)
    inv = 1.0 / np.sqrt(dx * dx + dy * dy + nz * nz)
    nrm = np.clip((np.stack([-dx * inv, dy * inv, nz * inv], -1) * 0.5 + 0.5) * 255.0, 0, 255).astype(np.uint8)

    tmp_dir = os.path.join(tempfile.gettempdir(), 'cove_p4_veh_tex')
    os.makedirs(tmp_dir, exist_ok=True)
    ap = os.path.join(tmp_dir, f"{name}_a.png")
    op = os.path.join(tmp_dir, f"{name}_o.png")
    np_ = os.path.join(tmp_dir, f"{name}_n.png")
    write_rgb_png(ap, alb)
    write_rgb_png(op, orm)
    write_rgb_png(np_, nrm)
    return build_pbr_mat(name, ap, np_, op, normal_scale, emissive_rgb, emissive_strength)


def load_vehicle_palette():
    m = {}
    # Reuse cached wet asphalt for studio showcase base
    asph_dir = os.path.join(tempfile.gettempdir(), 'cove_p3_embed_256')
    if os.path.exists(os.path.join(asph_dir, 'mat_sydney_asphalt_wet_albedo.png')):
        m['asphalt'] = build_pbr_mat(
            'mat_sydney_asphalt_wet',
            os.path.join(asph_dir, 'mat_sydney_asphalt_wet_albedo.png'),
            os.path.join(asph_dir, 'mat_sydney_asphalt_wet_normal.png'),
            os.path.join(asph_dir, 'mat_sydney_asphalt_wet_orm.png'),
            0.85,
        )
    else:
        m['asphalt'] = make_paint_mat('SydneyWetAsphaltStudio', (0.14, 0.14, 0.16), 0.35, 0.0, 0.08)

    m['tfnsw_blue'] = make_paint_mat('BuswaysTfNSWBlue', (0.04, 0.42, 0.78), 0.20, 0.48)
    m['bus_white'] = make_paint_mat('BuswaysWhiteBody', (0.93, 0.94, 0.95), 0.22, 0.22)
    m['v8_crimson'] = make_paint_mat('AussieV8MetallicCrimson', (0.64, 0.06, 0.09), 0.14, 0.84)
    m['ute_charcoal'] = make_paint_mat('TradieUteGraphiteMetallic', (0.18, 0.20, 0.23), 0.22, 0.72)
    m['police_white'] = make_paint_mat('NSWPoliceWhitePaint', (0.94, 0.95, 0.96), 0.16, 0.38)
    m['police_blue'] = make_paint_mat('NSWPoliceCheckerBlue', (0.04, 0.18, 0.56), 0.20, 0.50)
    m['ebike_lime'] = make_paint_mat('ShareEBikeTealLime', (0.12, 0.72, 0.52), 0.26, 0.40)
    m['ferry_green'] = make_paint_mat('SydneyFerriesEmeraldGreen', (0.05, 0.36, 0.20), 0.26, 0.25)
    m['ferry_gold'] = make_paint_mat('SydneyFerriesGoldStripe', (0.92, 0.70, 0.12), 0.28, 0.35)
    m['glass_tint'] = make_paint_mat('AutoTintedGlass', (0.06, 0.09, 0.13), 0.05, 0.28)
    m['rubber_tire'] = make_paint_mat('VulcanizedTireRubber', (0.08, 0.08, 0.09), 0.82, 0.0, 0.06)
    m['alloy_chrome'] = make_paint_mat('MachinedAlloyWheel', (0.78, 0.80, 0.83), 0.18, 0.94)
    m['gunmetal'] = make_paint_mat('WeaponBluedGunmetal', (0.16, 0.17, 0.19), 0.30, 0.88)
    m['polymer'] = make_paint_mat('TacticalMattePolymer', (0.11, 0.11, 0.12), 0.74, 0.05)
    m['willow_wood'] = make_paint_mat('EnglishWillowCricketBat', (0.82, 0.68, 0.44), 0.44, 0.0, 0.07)
    m['crowbar_red'] = make_paint_mat('ForgedSteelCrowbarRed', (0.58, 0.10, 0.08), 0.38, 0.72)
    m['seat_fabric'] = make_paint_mat('TfNSWBusSeatBlueFabric', (0.12, 0.22, 0.42), 0.86, 0.0, 0.06)
    m['headlight'] = make_paint_mat('LEDHeadlightWhite', (0.98, 0.98, 1.0), 0.08, 0.1, 0.02, (1.0, 0.98, 0.92), 3.0)
    m['taillight'] = make_paint_mat('LEDTaillightRed', (0.95, 0.08, 0.06), 0.12, 0.1, 0.02, (1.0, 0.10, 0.05), 2.6)
    m['led_amber'] = make_paint_mat('Bus261AmberLED', (0.98, 0.68, 0.10), 0.15, 0.1, 0.02, (1.0, 0.68, 0.08), 2.8)
    m['police_red'] = make_paint_mat('PoliceLightbarRed', (1.0, 0.08, 0.08), 0.08, 0.1, 0.02, (1.0, 0.10, 0.08), 3.4)
    m['police_led_blue'] = make_paint_mat('PoliceLightbarBlue', (0.08, 0.42, 1.0), 0.08, 0.1, 0.02, (0.10, 0.48, 1.0), 3.4)
    return m


def box_uv(bm, tile_m=1.2):
    uv = bm.loops.layers.uv.verify()
    s = 1.0 / max(0.15, tile_m)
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


def add_sculpt(col, name, size_xyz, loc_xyz, mat, bevel=0.04, segs=3, rot_xyz=(0, 0, 0), smooth=False):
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


def add_wheel(col, name, loc_xyz, radius, width, mats):
    """Custom bevelled rubber tire + recessed alloy rim hub built via bmesh (not raw primitive)."""
    # Tire ring (extruded bevelled 24-gon)
    bm = bmesh.new()
    segs = 24
    ring_l, ring_r = [], []
    for i in range(segs):
        ang = (i / segs) * math.tau
        y = math.cos(ang) * radius
        z = math.sin(ang) * radius
        ring_l.append(bm.verts.new((-width * 0.5, y, z)))
        ring_r.append(bm.verts.new((width * 0.5, y, z)))
    for i in range(segs):
        inext = (i + 1) % segs
        bm.faces.new((ring_l[i], ring_r[i], ring_r[inext], ring_l[inext]))
    bm.faces.new(list(reversed(ring_l)))
    bm.faces.new(ring_r)
    bmesh.ops.bevel(bm, geom=list(bm.edges), offset=min(0.035, width * 0.16), segments=2, affect='EDGES', clamp_overlap=True)
    box_uv(bm, 0.8)
    tm = bpy.data.meshes.new(f"{name}_Tire")
    bm.to_mesh(tm)
    bm.free()
    tm.polygons.foreach_set('use_smooth', [True] * len(tm.polygons))
    to = bpy.data.objects.new(f"{name}_Tire", tm)
    to.location = Vector(loc_xyz)
    to.data.materials.append(mats['rubber_tire'])
    col.objects.link(to)

    # Alloy rim hubcap proud on outer face
    add_sculpt(col, f"{name}_Rim", (width + 0.03, radius * 1.24, radius * 1.24), loc_xyz, mats['alloy_chrome'], bevel=radius * 0.25, segs=3, smooth=True)


def add_sloped_cabin(col, name, bot_w, top_w, bot_l, top_l, height, loc_xyz, mat):
    """Tapered aerodynamic greenhouse/cabin built from custom bmesh vertices + bevels."""
    bm = bmesh.new()
    bw, tw, bl, tl = bot_w * 0.5, top_w * 0.5, bot_l * 0.5, top_l * 0.5
    v0 = bm.verts.new((-bw, -bl, 0))
    v1 = bm.verts.new((bw, -bl, 0))
    v2 = bm.verts.new((bw, bl, 0))
    v3 = bm.verts.new((-bw, bl, 0))
    v4 = bm.verts.new((-tw, -tl * 0.82, height))
    v5 = bm.verts.new((tw, -tl * 0.82, height))
    v6 = bm.verts.new((tw, tl * 0.92, height))
    v7 = bm.verts.new((-tw, tl * 0.92, height))
    bm.faces.new((v3, v2, v1, v0))
    bm.faces.new((v4, v5, v6, v7))
    bm.faces.new((v0, v1, v5, v4))
    bm.faces.new((v1, v2, v6, v5))
    bm.faces.new((v2, v3, v7, v6))
    bm.faces.new((v3, v0, v4, v7))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bmesh.ops.bevel(bm, geom=list(bm.edges), offset=0.06, segments=3, affect='EDGES', clamp_overlap=True)
    box_uv(bm, 1.5)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    mesh.polygons.foreach_set('use_smooth', [True] * len(mesh.polygons))
    obj = bpy.data.objects.new(name, mesh)
    obj.location = Vector(loc_xyz)
    obj.data.materials.append(mat)
    col.objects.link(obj)
    return obj


# 1. BUSWAYS / TfNSW ROUTE 261 CITY BUS
def build_busways_bus(mats, offset=(0, 0, 0), col=None):
    col = col or bpy.data.collections.new('veh_busways_city_bus')
    if col.name not in bpy.context.scene.collection.children:
        bpy.context.scene.collection.children.link(col)
    ox, oy, oz = offset
    # Main white/TfNSW blue low-floor body (11.2m long x 2.52m wide x 2.95m tall)
    add_sculpt(col, 'Bus_LowerBlueSkirt', (2.52, 11.2, 0.92), (ox, oy, oz + 0.82), mats['tfnsw_blue'], 0.08, 3, smooth=True)
    add_sculpt(col, 'Bus_UpperWhiteFrame', (2.50, 11.1, 1.75), (ox, oy, oz + 2.15), mats['bus_white'], 0.10, 3, smooth=True)
    add_sculpt(col, 'Bus_ACPodRoof', (1.75, 4.4, 0.32), (ox, oy + 0.6, oz + 3.16), mats['bus_white'], 0.08, 2, smooth=True)
    # Panoramic side & front tinted windows + amber '261 CITY' LED destination board!
    add_sculpt(col, 'Bus_FrontWindscreen', (2.34, 0.12, 1.55), (ox, oy - 5.56, oz + 1.88), mats['glass_tint'], 0.03, 2, smooth=True)
    add_sculpt(col, 'Bus_LED261Board', (1.72, 0.14, 0.30), (ox, oy - 5.58, oz + 2.72), mats['led_amber'], 0.015, 2)
    add_sculpt(col, 'Bus_SideGlassL', (0.08, 9.8, 1.18), (ox - 1.24, oy + 0.1, oz + 2.02), mats['glass_tint'], 0.02, 2)
    add_sculpt(col, 'Bus_SideGlassR', (0.08, 9.8, 1.18), (ox + 1.24, oy + 0.1, oz + 2.02), mats['glass_tint'], 0.02, 2)
    # Interior commuter seats visible behind glass
    for row in range(6):
        sy = oy - 3.2 + row * 1.35
        add_sculpt(col, f'Bus_SeatL_{row}', (0.78, 0.48, 0.82), (ox - 0.72, sy, oz + 1.45), mats['seat_fabric'], 0.04, 2)
        add_sculpt(col, f'Bus_SeatR_{row}', (0.78, 0.48, 0.82), (ox + 0.72, sy, oz + 1.45), mats['seat_fabric'], 0.04, 2)
    # Headlights, taillights & 4 heavy bus wheels
    for sx in (-0.96, 0.96):
        add_sculpt(col, f'Bus_Headlight_{int(sx*10)}', (0.36, 0.10, 0.18), (ox + sx, oy - 5.60, oz + 0.78), mats['headlight'], 0.02, 2)
        add_sculpt(col, f'Bus_Taillight_{int(sx*10)}', (0.38, 0.10, 0.22), (ox + sx, oy + 5.60, oz + 0.92), mats['taillight'], 0.02, 2)
    for wx in (-1.22, 1.22):
        add_wheel(col, f'Bus_WheelF_{int(wx*10)}', (ox + wx, oy - 3.35, oz + 0.50), 0.50, 0.30, mats)
        add_wheel(col, f'Bus_WheelR_{int(wx*10)}', (ox + wx, oy + 3.05, oz + 0.50), 0.50, 0.38, mats)
    return col


# 2. TRADIE DUAL-CAB 4x4 UTE (Player's 1 Dorritt St Driveway Ride!)
def build_tradie_ute(mats, offset=(0, 0, 0), col=None):
    col = col or bpy.data.collections.new('veh_tradie_4x4_ute')
    if col.name not in bpy.context.scene.collection.children:
        bpy.context.scene.collection.children.link(col)
    ox, oy, oz = offset
    # Sculpted 4x4 lower chassis & bonnet
    add_sculpt(col, 'Ute_MainBody', (1.96, 5.25, 0.78), (ox, oy, oz + 0.86), mats['ute_charcoal'], 0.10, 3, smooth=True)
    # Dual-cab greenhouse + open rear cargo tray walls
    add_sloped_cabin(col, 'Ute_DualCabRoof', 1.84, 1.54, 2.25, 1.68, 0.76, (ox, oy - 0.35, oz + 1.20), mats['ute_charcoal'])
    add_sloped_cabin(col, 'Ute_CabGlass', 1.86, 1.56, 2.12, 1.55, 0.62, (ox, oy - 0.35, oz + 1.26), mats['glass_tint'])
    # Steel bullbar, alloy sports rollbar & open tray liner
    add_sculpt(col, 'Ute_SteelBullbar', (1.92, 0.24, 0.52), (ox, oy - 2.68, oz + 0.82), mats['alloy_chrome'], 0.04, 2, smooth=True)
    add_sculpt(col, 'Ute_TrayLiner', (1.68, 1.65, 0.16), (ox, oy + 1.68, oz + 1.22), mats['polymer'], 0.02, 2)
    add_sculpt(col, 'Ute_SportsBarL', (0.10, 0.10, 0.68), (ox - 0.82, oy + 0.92, oz + 1.58), mats['alloy_chrome'], 0.02, 2, smooth=True)
    add_sculpt(col, 'Ute_SportsBarR', (0.10, 0.10, 0.68), (ox + 0.82, oy + 0.92, oz + 1.58), mats['alloy_chrome'], 0.02, 2, smooth=True)
    add_sculpt(col, 'Ute_SportsBarTop', (1.74, 0.10, 0.10), (ox, oy + 0.92, oz + 1.92), mats['alloy_chrome'], 0.02, 2, smooth=True)
    for sx in (-0.72, 0.72):
        add_sculpt(col, f'Ute_Headlight_{int(sx*10)}', (0.34, 0.10, 0.18), (ox + sx, oy - 2.62, oz + 1.04), mats['headlight'], 0.02, 2)
        add_sculpt(col, f'Ute_Taillight_{int(sx*10)}', (0.28, 0.10, 0.26), (ox + sx, oy + 2.62, oz + 1.04), mats['taillight'], 0.02, 2)
    for wx in (-0.98, 0.98):
        add_wheel(col, f'Ute_WheelF_{int(wx*10)}', (ox + wx, oy - 1.58, oz + 0.44), 0.44, 0.28, mats)
        add_wheel(col, f'Ute_WheelR_{int(wx*10)}', (ox + wx, oy + 1.56, oz + 0.44), 0.44, 0.28, mats)
    return col


# 3. SOUTHERN V8 SPORTS SEDAN (Aussie Muscle Fastback)
def build_v8_sedan(mats, offset=(0, 0, 0), col=None):
    col = col or bpy.data.collections.new('veh_v8_aussie_sedan')
    if col.name not in bpy.context.scene.collection.children:
        bpy.context.scene.collection.children.link(col)
    ox, oy, oz = offset
    add_sculpt(col, 'V8_SculptedBody', (1.92, 4.86, 0.68), (ox, oy, oz + 0.68), mats['v8_crimson'], 0.12, 3, smooth=True)
    add_sloped_cabin(col, 'V8_FastbackRoof', 1.78, 1.42, 2.65, 1.70, 0.58, (ox, oy + 0.15, oz + 0.96), mats['v8_crimson'])
    add_sloped_cabin(col, 'V8_TintedGreenhouse', 1.80, 1.44, 2.48, 1.55, 0.48, (ox, oy + 0.15, oz + 1.01), mats['glass_tint'])
    add_sculpt(col, 'V8_HoodScoop', (0.72, 0.92, 0.10), (ox, oy - 1.45, oz + 1.05), mats['polymer'], 0.03, 2, smooth=True)
    add_sculpt(col, 'V8_RearSpoiler', (1.76, 0.28, 0.10), (ox, oy + 2.28, oz + 1.12), mats['polymer'], 0.02, 2, smooth=True)
    for sx in (-0.70, 0.70):
        add_sculpt(col, f'V8_Headlight_{int(sx*10)}', (0.38, 0.10, 0.14), (ox + sx, oy - 2.42, oz + 0.78), mats['headlight'], 0.02, 2)
        add_sculpt(col, f'V8_Taillight_{int(sx*10)}', (0.44, 0.10, 0.14), (ox + sx, oy + 2.42, oz + 0.82), mats['taillight'], 0.02, 2)
    for wx in (-0.95, 0.95):
        add_wheel(col, f'V8_WheelF_{int(wx*10)}', (ox + wx, oy - 1.44, oz + 0.36), 0.36, 0.25, mats)
        add_wheel(col, f'V8_WheelR_{int(wx*10)}', (ox + wx, oy + 1.44, oz + 0.36), 0.36, 0.27, mats)
    return col


# 4. NSW POLICE HIGHWAY PATROL INTERCEPTOR
def build_nsw_highway_patrol(mats, offset=(0, 0, 0), col=None):
    col = col or bpy.data.collections.new('veh_nsw_highway_patrol')
    if col.name not in bpy.context.scene.collection.children:
        bpy.context.scene.collection.children.link(col)
    ox, oy, oz = offset
    add_sculpt(col, 'HWP_WhiteBody', (1.92, 4.90, 0.68), (ox, oy, oz + 0.70), mats['police_white'], 0.12, 3, smooth=True)
    add_sculpt(col, 'HWP_BlueLiveryStripe', (1.96, 4.78, 0.20), (ox, oy, oz + 0.74), mats['police_blue'], 0.03, 2, smooth=True)
    add_sloped_cabin(col, 'HWP_CabinRoof', 1.78, 1.44, 2.65, 1.72, 0.60, (ox, oy + 0.12, oz + 0.98), mats['police_white'])
    add_sloped_cabin(col, 'HWP_TintedGlass', 1.80, 1.46, 2.48, 1.56, 0.50, (ox, oy + 0.12, oz + 1.03), mats['glass_tint'])
    # Sculpted Roof LED Red/Blue NSW Highway Patrol Lightbar!
    add_sculpt(col, 'HWP_LightbarCenter', (0.36, 0.28, 0.12), (ox, oy - 0.10, oz + 1.64), mats['polymer'], 0.02, 2)
    add_sculpt(col, 'HWP_LightbarRed', (0.52, 0.28, 0.13), (ox - 0.44, oy - 0.10, oz + 1.64), mats['police_red'], 0.03, 2, smooth=True)
    add_sculpt(col, 'HWP_LightbarBlue', (0.52, 0.28, 0.13), (ox + 0.44, oy - 0.10, oz + 1.64), mats['police_led_blue'], 0.03, 2, smooth=True)
    add_sculpt(col, 'HWP_PushBumper', (1.68, 0.18, 0.36), (ox, oy - 2.50, oz + 0.66), mats['polymer'], 0.03, 2)
    for sx in (-0.70, 0.70):
        add_sculpt(col, f'HWP_Headlight_{int(sx*10)}', (0.38, 0.10, 0.14), (ox + sx, oy - 2.44, oz + 0.80), mats['headlight'], 0.02, 2)
        add_sculpt(col, f'HWP_Taillight_{int(sx*10)}', (0.42, 0.10, 0.14), (ox + sx, oy + 2.44, oz + 0.84), mats['taillight'], 0.02, 2)
    for wx in (-0.95, 0.95):
        add_wheel(col, f'HWP_WheelF_{int(wx*10)}', (ox + wx, oy - 1.44, oz + 0.36), 0.36, 0.25, mats)
        add_wheel(col, f'HWP_WheelR_{int(wx*10)}', (ox + wx, oy + 1.44, oz + 0.36), 0.36, 0.26, mats)
    return col


# 5. LANE COVE SHARE E-BIKE
def build_share_ebike(mats, offset=(0, 0, 0), col=None):
    col = col or bpy.data.collections.new('veh_share_ebike')
    if col.name not in bpy.context.scene.collection.children:
        bpy.context.scene.collection.children.link(col)
    ox, oy, oz = offset
    add_wheel(col, 'EBike_WheelF', (ox, oy - 0.62, oz + 0.34), 0.34, 0.08, mats)
    add_wheel(col, 'EBike_WheelR', (ox, oy + 0.62, oz + 0.34), 0.34, 0.08, mats)
    add_sculpt(col, 'EBike_FrameDown', (0.10, 1.05, 0.12), (ox, oy - 0.05, oz + 0.58), mats['ebike_lime'], 0.02, 2, rot_xyz=(0.35, 0, 0))
    add_sculpt(col, 'EBike_BatteryPack', (0.12, 0.42, 0.14), (ox, oy + 0.12, oz + 0.64), mats['polymer'], 0.02, 2)
    add_sculpt(col, 'EBike_Handlebar', (0.64, 0.06, 0.06), (ox, oy - 0.56, oz + 1.06), mats['polymer'], 0.015, 2)
    add_sculpt(col, 'EBike_FrontBasket', (0.36, 0.28, 0.22), (ox, oy - 0.72, oz + 0.88), mats['alloy_chrome'], 0.02, 2)
    add_sculpt(col, 'EBike_Saddle', (0.18, 0.26, 0.08), (ox, oy + 0.28, oz + 0.94), mats['polymer'], 0.02, 2)
    return col


# 6. SYDNEY FERRIES F8 RIVERCAT CATAMARAN
def build_sydney_ferry_f8(mats):
    col = bpy.data.collections.new('veh_sydney_ferry_f8')
    bpy.context.scene.collection.children.link(col)
    # Twin catamaran hulls
    add_sculpt(col, 'Ferry_HullPort', (2.1, 22.0, 1.65), (-2.6, 0.0, 0.45), mats['ferry_green'], 0.24, 3, smooth=True)
    add_sculpt(col, 'Ferry_HullStbd', (2.1, 22.0, 1.65), (2.6, 0.0, 0.45), mats['ferry_green'], 0.24, 3, smooth=True)
    add_sculpt(col, 'Ferry_MainDeck', (7.6, 20.5, 0.55), (0.0, 0.0, 1.45), mats['bus_white'], 0.12, 2, smooth=True)
    add_sculpt(col, 'Ferry_GoldBand', (7.72, 20.4, 0.34), (0.0, 0.0, 1.65), mats['ferry_gold'], 0.05, 2)
    add_sloped_cabin(col, 'Ferry_PassengerCabin', 6.8, 6.2, 15.0, 13.8, 2.25, (0.0, 0.5, 1.72), mats['bus_white'])
    add_sloped_cabin(col, 'Ferry_CabinGlass', 6.9, 6.3, 14.2, 13.0, 1.45, (0.0, 0.5, 2.15), mats['glass_tint'])
    add_sloped_cabin(col, 'Ferry_UpperWheelhouse', 3.8, 3.2, 4.6, 3.8, 1.45, (0.0, -3.4, 3.92), mats['ferry_green'])
    add_sculpt(col, 'Ferry_WheelhouseGlass', (3.6, 0.24, 0.85), (0.0, -5.62, 4.65), mats['glass_tint'], 0.03, 2)
    return col


# 7. CUSTOM PBR WEAPON ARSENAL (5 flagship models)
def build_weapon_models(mats):
    out = []
    # 9mm Pistol
    c1 = bpy.data.collections.new('wpn_pistol_9mm')
    bpy.context.scene.collection.children.link(c1)
    add_sculpt(c1, 'Pistol_Slide', (0.032, 0.21, 0.034), (0, 0, 0.12), mats['gunmetal'], 0.004, 2)
    add_sculpt(c1, 'Pistol_Grip', (0.030, 0.048, 0.11), (0, 0.065, 0.055), mats['polymer'], 0.005, 2, rot_xyz=(0.24, 0, 0))
    out.append(('wpn_pistol_9mm', '9mm Tactical Sidearm', c1))

    # Carbine Rifle
    c2 = bpy.data.collections.new('wpn_carbine_rifle')
    bpy.context.scene.collection.children.link(c2)
    add_sculpt(c2, 'Carbine_Receiver', (0.046, 0.34, 0.072), (0, 0, 0.12), mats['gunmetal'], 0.005, 2)
    add_sculpt(c2, 'Carbine_BarrelHandguard', (0.042, 0.38, 0.048), (0, -0.34, 0.125), mats['polymer'], 0.006, 2)
    add_sculpt(c2, 'Carbine_Stock', (0.042, 0.24, 0.105), (0, 0.28, 0.105), mats['polymer'], 0.006, 2)
    add_sculpt(c2, 'Carbine_Mag', (0.028, 0.068, 0.17), (0, -0.05, 0.02), mats['gunmetal'], 0.004, 2, rot_xyz=(-0.18, 0, 0))
    out.append(('wpn_carbine_rifle', 'Tactical Carbine Rifle', c2))

    # Pump Shotgun
    c3 = bpy.data.collections.new('wpn_pump_shotgun')
    bpy.context.scene.collection.children.link(c3)
    add_sculpt(c3, 'Shotgun_Receiver', (0.048, 0.26, 0.074), (0, 0, 0.12), mats['gunmetal'], 0.005, 2)
    add_sculpt(c3, 'Shotgun_Barrel', (0.032, 0.56, 0.032), (0, -0.38, 0.138), mats['gunmetal'], 0.008, 3, smooth=True)
    add_sculpt(c3, 'Shotgun_PumpForend', (0.048, 0.22, 0.048), (0, -0.32, 0.102), mats['polymer'], 0.008, 2)
    add_sculpt(c3, 'Shotgun_Stock', (0.044, 0.32, 0.115), (0, 0.28, 0.092), mats['willow_wood'], 0.008, 2, rot_xyz=(0.12, 0, 0))
    out.append(('wpn_pump_shotgun', '12G Pump Action Shotgun', c3))

    # Aussie Cricket Bat
    c4 = bpy.data.collections.new('wpn_cricket_bat')
    bpy.context.scene.collection.children.link(c4)
    add_sculpt(c4, 'CricketBat_WillowBlade', (0.108, 0.052, 0.56), (0, 0, 0.28), mats['willow_wood'], 0.012, 2)
    add_sculpt(c4, 'CricketBat_TapedHandle', (0.034, 0.034, 0.29), (0, 0, 0.70), mats['polymer'], 0.008, 3, smooth=True)
    out.append(('wpn_cricket_bat', 'Aussie English Willow Cricket Bat', c4))

    # Crowbar
    c5 = bpy.data.collections.new('wpn_crowbar')
    bpy.context.scene.collection.children.link(c5)
    add_sculpt(c5, 'Crowbar_Shaft', (0.026, 0.026, 0.68), (0, 0, 0.34), mats['crowbar_red'], 0.006, 2)
    add_sculpt(c5, 'Crowbar_Hook', (0.028, 0.12, 0.028), (0, -0.05, 0.67), mats['gunmetal'], 0.005, 2, rot_xyz=(0.45, 0, 0))
    out.append(('wpn_crowbar', 'Forged Steel Crowbar', c5))
    return out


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
    print(f"[SOL-06B] Exported {os.path.basename(filepath)} ({len(col.objects)} meshes, ~{tris} tris, {size_kb:.0f} KB)", flush=True)
    return len(col.objects), tris, round(size_kb, 1)


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    mats = load_vehicle_palette()
    entries = {}

    # Export individual hero vehicles
    veh_specs = [
        ('veh_busways_city_bus', 'Busways / TfNSW Route 261 City Bus', build_busways_bus),
        ('veh_tradie_4x4_ute', 'Tradie Dual-Cab 4x4 Ute', build_tradie_ute),
        ('veh_v8_aussie_sedan', 'Southern V8 Sports Sedan', build_v8_sedan),
        ('veh_nsw_highway_patrol', 'NSW Highway Patrol Interceptor', build_nsw_highway_patrol),
        ('veh_share_ebike', 'Lane Cove Share E-Bike', build_share_ebike),
        ('veh_sydney_ferry_f8', 'Sydney Ferries F8 RiverCat', lambda m: build_sydney_ferry_f8(m)),
    ]
    for asset_id, label, fn in veh_specs:
        col = fn(mats)
        mc, tris, kb = export_col(col, os.path.join(MODELS_OUT_DIR, f"{asset_id}.glb"))
        entries[asset_id] = {
            'id': asset_id,
            'label': label,
            'tier': 'vehicle',
            'url': f"/assets/models/{asset_id}.glb",
            'meshes': mc,
            'triangles': tris,
            'sizeKB': kb,
            'syncId': 'SYNC-006',
        }

    # Export weapons
    for asset_id, label, col in build_weapon_models(mats):
        mc, tris, kb = export_col(col, os.path.join(MODELS_OUT_DIR, f"{asset_id}.glb"))
        entries[asset_id] = {
            'id': asset_id,
            'label': label,
            'tier': 'weapon',
            'url': f"/assets/models/{asset_id}.glb",
            'meshes': mc,
            'triangles': tris,
            'sizeKB': kb,
            'syncId': 'SYNC-006',
        }

    # Build combined Vehicle Studio Lineup for cam_07_vehicle_studio Playwright QA!
    studio = bpy.data.collections.new('p4_vehicle_studio_lineup')
    bpy.context.scene.collection.children.link(studio)
    add_sculpt(studio, 'Studio_WetAsphaltDeck', (24.0, 18.0, 0.20), (0.0, 0.0, -0.10), mats['asphalt'], 0.03, 2)
    build_busways_bus(mats, offset=(-5.2, 2.2, 0.0), col=studio)
    build_nsw_highway_patrol(mats, offset=(-0.5, -1.2, 0.0), col=studio)
    build_tradie_ute(mats, offset=(3.0, -0.8, 0.0), col=studio)
    build_v8_sedan(mats, offset=(6.4, -1.0, 0.0), col=studio)
    build_share_ebike(mats, offset=(-2.4, -3.2, 0.0), col=studio)
    mc, tris, kb = export_col(studio, os.path.join(MODELS_OUT_DIR, 'p4_vehicle_studio_lineup.glb'))
    entries['p4_vehicle_studio_lineup'] = {
        'id': 'p4_vehicle_studio_lineup',
        'label': 'Lane Cove Hero Vehicle Studio Lineup (Bus 261, HWP, Ute, V8, E-Bike)',
        'tier': 'vehicle',
        'url': '/assets/models/p4_vehicle_studio_lineup.glb',
        'meshes': mc,
        'triangles': tris,
        'sizeKB': kb,
        'syncId': 'SYNC-006',
    }

    blend_path = os.path.join(HERO_BLEND_DIR, 'p4_lane_cove_vehicles_and_weapons.blend')
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)

    with open(PKG_MANIFEST, 'r', encoding='utf-8') as f:
        manifest = json.load(f)
    models = manifest.get('models', {})
    models.update(entries)
    manifest['models'] = models
    with open(PKG_MANIFEST, 'w', encoding='utf-8') as f:
        json.dump(manifest, f, indent=2)
        f.write('\n')
    print(f"[SOL-06B] Saved {blend_path} and registered {len(entries)} vehicle/weapon models.", flush=True)


if __name__ == '__main__':
    main()
