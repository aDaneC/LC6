"""
SOL-07B: Remaining Village Shopfronts + District B & C Peninsula Landmarks + Sydney CBD Skyline HLOD.

Exports 12 custom Blender 5.2 PBR `.glb` assets completing 100% of `lane-cove-2066.json` assetIds:
  Village Kits:
    - bldg_kit_civic_hall.glb
    - bldg_kit_village_cafe_awning.glb
    - bldg_kit_north_shore_retail_brick.glb
    - bldg_kit_modern_glass_midrise.glb
  District B & C Peninsula Heroes:
    - env_hero_lane_cove_tunnel_portal.glb   (Epping Rd Tunnel Portal w/ amber/green lane LEDs)
    - env_hero_pacific_hwy_interchange.glb   (Gore Hill Freeway Overpass & Gantry)
    - env_hero_tambourine_bay_reserve.glb    (Harbour Foreshore Park, Jetty & Boat Ramp)
    - env_hero_valentia_st_wharf.glb         (Longueville Sydney Ferries F8 Green-and-Gold Wharf)
    - env_hero_burns_bay_reserve.glb         (Burns Bay Parkland & Sandstone Foreshore)
    - env_hero_bushland_park_trails.glb      (Hawkesbury Sandstone Fire-Trails & Gum Gully)
    - bldg_hero_riverview_village.glb        (Riverview Tambourine Bay Rd Village Shops)
    - env_hero_sydney_cbd_skyline_hlod.glb   (Distant Sydney Harbour Bridge + Sydney Tower + CBD HLOD)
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


def build_pbr(name, ap, np_, op, nscale=0.85, em_rgb=None, em_str=0.0):
    ai = bpy.data.images.load(ap, check_existing=True)
    ai.colorspace_settings.name = 'sRGB'
    oi = bpy.data.images.load(op, check_existing=True)
    oi.colorspace_settings.name = 'Non-Color'
    ni = bpy.data.images.load(np_, check_existing=True)
    ni.colorspace_settings.name = 'Non-Color'
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    ta = nt.nodes.new('ShaderNodeTexImage')
    ta.image = ai
    nt.links.new(ta.outputs['Color'], bsdf.inputs['Base Color'])
    to = nt.nodes.new('ShaderNodeTexImage')
    to.image = oi
    sep = nt.nodes.new('ShaderNodeSeparateColor')
    nt.links.new(to.outputs['Color'], sep.inputs['Color'])
    nt.links.new(sep.outputs['Green'], bsdf.inputs['Roughness'])
    nt.links.new(sep.outputs['Blue'], bsdf.inputs['Metallic'])
    tn = nt.nodes.new('ShaderNodeTexImage')
    tn.image = ni
    nm = nt.nodes.new('ShaderNodeNormalMap')
    nm.inputs['Strength'].default_value = nscale
    nt.links.new(tn.outputs['Color'], nm.inputs['Color'])
    nt.links.new(nm.outputs['Normal'], bsdf.inputs['Normal'])
    if em_rgb and em_str > 0:
        bsdf.inputs['Emission Color'].default_value = (*em_rgb, 1.0)
        bsdf.inputs['Emission Strength'].default_value = em_str
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
    return mat


def load_256(mat_id):
    tmp = os.path.join(tempfile.gettempdir(), 'cove_p3_embed_256')
    os.makedirs(tmp, exist_ok=True)
    res = {}
    for k in ('albedo', 'normal', 'orm'):
        dst = os.path.join(tmp, f"{mat_id}_{k}.png")
        if not os.path.exists(dst):
            img = bpy.data.images.load(os.path.join(PKG_MATS_DIR, mat_id, f"{k}.png"))
            img.scale(256, 256)
            img.filepath_raw = dst
            img.file_format = 'PNG'
            img.save()
            bpy.data.images.remove(img)
        res[k] = dst
    return res


def make_acc(name, rgb, rough=0.55, met=0.0, em_rgb=None, em_str=0.0, size=64):
    rng = np.random.default_rng(abs(hash(name)) % (2**31))
    g0 = rng.random((size, size), dtype=np.float32)
    sm = (g0 + np.roll(g0, 1, 0) + np.roll(g0, -1, 0) + np.roll(g0, 1, 1) + np.roll(g0, -1, 1)) / 5.0
    alb = np.clip(np.stack([rgb[0] + (sm - 0.5) * 0.04, rgb[1] + (sm - 0.5) * 0.04, rgb[2] + (sm - 0.5) * 0.04], -1) * 255, 0, 255).astype(np.uint8)
    orm = np.stack([np.full((size, size), 240, np.uint8), np.full((size, size), int(rough * 255), np.uint8), np.full((size, size), int(met * 255), np.uint8)], -1)
    nrm = np.full((size, size, 3), (128, 128, 255), np.uint8)
    tmp = os.path.join(tempfile.gettempdir(), 'cove_p7_acc')
    os.makedirs(tmp, exist_ok=True)
    ap, op, np_ = os.path.join(tmp, f"{name}_a.png"), os.path.join(tmp, f"{name}_o.png"), os.path.join(tmp, f"{name}_n.png")
    write_rgb_png(ap, alb)
    write_rgb_png(op, orm)
    write_rgb_png(np_, nrm)
    return build_pbr(name, ap, np_, op, 0.35, em_rgb, em_str)


def load_palette():
    m = {}
    for short, mid in [
        ('sandstone', 'mat_hawkesbury_sandstone'),
        ('asphalt', 'mat_sydney_asphalt_wet'),
        ('brick', 'mat_federation_red_brick'),
        ('terracotta', 'mat_terracotta_roof_tile'),
        ('colorbond', 'mat_colorbond_corrugated'),
        ('timber', 'mat_canopy_timber_batten'),
        ('paver', 'mat_concrete_paver_plaza'),
        ('bark', 'mat_eucalyptus_bark'),
        ('foliage', 'mat_gum_foliage_sss'),
    ]:
        p = load_256(mid)
        m[short] = build_pbr(mid, p['albedo'], p['normal'], p['orm'])
    m['concrete'] = make_acc('PeninsulaConcrete', (0.66, 0.65, 0.63), 0.78)
    m['glass'] = make_acc('ShopfrontGlass', (0.14, 0.24, 0.34), 0.07, 0.30)
    m['warm_win'] = make_acc('WarmShopfront', (0.94, 0.78, 0.50), 0.12, 0.15, (1.0, 0.76, 0.42), 1.3)
    m['ferry_green'] = make_acc('WharfFerryGreen', (0.05, 0.36, 0.20), 0.36, 0.18)
    m['ferry_gold'] = make_acc('WharfFerryGold', (0.92, 0.72, 0.12), 0.32, 0.35)
    m['tunnel_dark'] = make_acc('TunnelInteriorVoid', (0.05, 0.06, 0.07), 0.92)
    m['led_green'] = make_acc('TunnelLaneGreenLED', (0.12, 0.92, 0.34), 0.15, 0.1, (0.12, 0.95, 0.35), 2.8)
    m['led_amber'] = make_acc('TunnelSodiumGlow', (0.98, 0.64, 0.14), 0.15, 0.1, (1.0, 0.64, 0.12), 2.5)
    m['steel'] = make_acc('BridgeGantrySteel', (0.48, 0.52, 0.56), 0.38, 0.82)
    m['grass'] = make_acc('ReserveParkGrass', (0.20, 0.42, 0.16), 0.88)
    m['harbour'] = make_acc('LaneCoveRiverWater', (0.06, 0.24, 0.34), 0.06, 0.15)
    m['cbd_tower'] = make_acc('SydneyCbdTowerHLOD', (0.44, 0.52, 0.62), 0.30, 0.45)
    return m


def add_part(col, name, size_xyz, loc_xyz, mat, bevel=0.04, rot_xyz=(0, 0, 0), tile=2.4):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size_xyz), verts=bm.verts)
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=min(bevel, min(size_xyz) * 0.28), segments=2, affect='EDGES', clamp_overlap=True)
    uv = bm.loops.layers.uv.verify()
    s = 1.0 / max(0.2, tile)
    for f in bm.faces:
        n = f.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for l in f.loops:
            c = l.vert.co
            l[uv].uv = (c.x * s, c.y * s) if (az >= ax and az >= ay) else ((c.x * s, c.z * s) if ay >= ax else (c.y * s, c.z * s))
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = Vector(loc_xyz)
    obj.rotation_euler = Euler(rot_xyz, 'XYZ')
    obj.data.materials.append(mat)
    col.objects.link(obj)
    return obj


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
    print(f"[SOL-07B] Exported {os.path.basename(filepath)} ({len(col.objects)} meshes, ~{tris} tris, {kb:.0f} KB)", flush=True)
    return len(col.objects), tris, round(kb, 1)


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    m = load_palette()
    entries = {}

    def reg(asset_id, label, tier, fn):
        col = bpy.data.collections.new(asset_id)
        bpy.context.scene.collection.children.link(col)
        fn(col)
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

    # --- 4 VILLAGE SHOPFRONT & CIVIC KITS ---
    reg('bldg_kit_civic_hall', 'Lane Cove Music & Cultural Civic Hall', 'modular-kit', lambda c: (
        add_part(c, 'Hall_Base', (20.0, 16.0, 0.5), (0, 0, 0.25), m['sandstone']),
        add_part(c, 'Hall_Body', (18.5, 14.5, 6.2), (0, 0, 3.6), m['brick']),
        add_part(c, 'Hall_Glass', (12.0, 0.2, 4.0), (0, -7.32, 2.8), m['warm_win']),
        add_part(c, 'Hall_Roof', (20.5, 16.5, 0.55), (0, 0, 6.95), m['colorbond']),
    ))
    reg('bldg_kit_village_cafe_awning', 'Longueville Rd Cafe & Awning Shopfront', 'modular-kit', lambda c: (
        add_part(c, 'Cafe_Body', (12.0, 16.0, 7.6), (0, 0, 3.8), m['concrete']),
        add_part(c, 'Cafe_ShopGlass', (10.4, 0.2, 3.1), (0, -8.08, 1.8), m['warm_win']),
        add_part(c, 'Cafe_Awning', (12.4, 2.8, 0.26), (0, -9.3, 3.65), m['timber']),
        add_part(c, 'Cafe_UpperWin', (9.2, 0.2, 2.2), (0, -8.08, 5.8), m['glass']),
    ))
    reg('bldg_kit_north_shore_retail_brick', 'Lower North Shore 2-Storey Brick Retail', 'modular-kit', lambda c: (
        add_part(c, 'Ret_Body', (12.5, 16.0, 8.2), (0, 0, 4.1), m['brick']),
        add_part(c, 'Ret_Glass', (10.8, 0.2, 3.2), (0, -8.08, 1.8), m['warm_win']),
        add_part(c, 'Ret_Awning', (12.8, 2.6, 0.30), (0, -9.2, 3.7), m['colorbond']),
        add_part(c, 'Ret_Parapet', (12.9, 16.4, 0.7), (0, 0, 8.4), m['sandstone']),
    ))
    reg('bldg_kit_modern_glass_midrise', 'Lane Cove Village Modern Glass Mid-Rise', 'modular-kit', lambda c: (
        add_part(c, 'Mid_Podium', (13.0, 16.5, 3.8), (0, 0, 1.9), m['sandstone']),
        add_part(c, 'Mid_GlassGround', (11.5, 0.2, 3.0), (0, -8.32, 1.7), m['warm_win']),
        add_part(c, 'Mid_Upper', (13.2, 15.8, 10.5), (0, 0.2, 9.0), m['concrete']),
        add_part(c, 'Mid_CurtainGlass', (11.8, 0.22, 9.4), (0, -7.78, 9.0), m['glass']),
        add_part(c, 'Mid_TimberLouvers', (3.2, 0.28, 9.4), (4.2, -7.95, 9.0), m['timber']),
    ))

    # --- 7 DISTRICT B & C PENINSULA HERO LANDMARKS ---
    reg('env_hero_lane_cove_tunnel_portal', 'Epping Rd — Lane Cove Tunnel Portal', 'hero', lambda c: (
        add_part(c, 'Tun_Road', (24.0, 32.0, 0.22), (0, 0, -0.11), m['asphalt']),
        add_part(c, 'Tun_WallL', (2.6, 18.0, 7.6), (-11.2, 4.0, 3.8), m['concrete']),
        add_part(c, 'Tun_WallR', (2.6, 18.0, 7.6), (11.2, 4.0, 3.8), m['concrete']),
        add_part(c, 'Tun_Headwall', (25.0, 4.0, 3.4), (0, 4.0, 7.6), m['concrete']),
        add_part(c, 'Tun_Void', (20.0, 14.0, 6.2), (0, 11.0, 3.1), m['tunnel_dark']),
        add_part(c, 'Tun_LaneGreen1', (1.4, 0.2, 1.0), (-5.5, 1.85, 6.8), m['led_green']),
        add_part(c, 'Tun_LaneGreen2', (1.4, 0.2, 1.0), (0.0, 1.85, 6.8), m['led_green']),
        add_part(c, 'Tun_LaneAmber3', (1.4, 0.2, 1.0), (5.5, 1.85, 6.8), m['led_amber']),
    ))
    reg('env_hero_pacific_hwy_interchange', 'Pacific Hwy / Gore Hill Freeway Interchange', 'hero', lambda c: (
        add_part(c, 'Hwy_Deck', (48.0, 16.0, 1.1), (0, 0, 5.8), m['concrete']),
        add_part(c, 'Hwy_Asphalt', (48.0, 14.4, 0.16), (0, 0, 6.42), m['asphalt']),
        add_part(c, 'Hwy_PierL', (2.2, 12.0, 5.8), (-14.0, 0, 2.9), m['concrete']),
        add_part(c, 'Hwy_PierR', (2.2, 12.0, 5.8), (14.0, 0, 2.9), m['concrete']),
        add_part(c, 'Hwy_Gantry', (18.0, 0.6, 1.4), (0, -7.8, 10.6), m['steel']),
    ))
    reg('env_hero_tambourine_bay_reserve', 'Tambourine Bay Reserve, Jetty & Boat Launch', 'hero', lambda c: (
        add_part(c, 'Tmb_ParkLawn', (46.0, 34.0, 0.6), (0, -10.0, 0.3), m['grass']),
        add_part(c, 'Tmb_ShoreRocks', (46.0, 4.2, 0.9), (0, 8.0, 0.25), m['sandstone']),
        add_part(c, 'Tmb_Water', (52.0, 26.0, 0.16), (0, 22.0, -0.15), m['harbour']),
        add_part(c, 'Tmb_TimberJetty', (3.6, 18.0, 0.26), (4.0, 16.5, 0.65), m['timber']),
        add_part(c, 'Tmb_BoatRamp', (6.5, 14.0, 0.22), (-10.0, 12.0, 0.12), m['concrete'], rot_xyz=(-0.10, 0, 0)),
        add_part(c, 'Tmb_ShelterRoof', (7.5, 5.5, 0.28), (2.0, -6.0, 3.2), m['colorbond']),
    ))
    reg('env_hero_valentia_st_wharf', 'Valentia Street Wharf (Longueville F8 Ferry)', 'hero', lambda c: (
        add_part(c, 'Whf_Water', (34.0, 26.0, 0.16), (0, 6.0, -0.18), m['harbour']),
        add_part(c, 'Whf_Gangway', (3.4, 14.0, 0.24), (0, -5.0, 1.1), m['timber']),
        add_part(c, 'Whf_Pontoon', (12.0, 6.8, 0.85), (0, 6.0, 0.35), m['concrete']),
        add_part(c, 'Whf_CanopyRoof', (11.6, 6.2, 0.34), (0, 6.0, 3.85), m['ferry_green']),
        add_part(c, 'Whf_GoldBand', (11.8, 0.18, 0.26), (0, 2.85, 3.85), m['ferry_gold']),
        add_part(c, 'Whf_Fender', (12.2, 0.32, 0.42), (0, 9.5, 0.45), m['tunnel_dark']),
    ))
    reg('env_hero_burns_bay_reserve', 'Burns Bay Reserve & Foreshore Parkland', 'hero', lambda c: (
        add_part(c, 'Bbr_Lawn', (48.0, 38.0, 0.5), (0, 0, 0.25), m['grass']),
        add_part(c, 'Bbr_SandstoneEdge', (48.0, 3.8, 0.85), (0, 19.0, 0.35), m['sandstone']),
        add_part(c, 'Bbr_Path', (48.0, 2.6, 0.14), (0, 15.0, 0.55), m['paver']),
    ))
    reg('env_hero_bushland_park_trails', 'Lane Cove Bushland Park Sandstone Fire-Trails', 'hero', lambda c: (
        add_part(c, 'Bsh_Ground', (52.0, 52.0, 0.4), (0, 0, 0.2), m['grass']),
        add_part(c, 'Bsh_Trail', (4.2, 52.0, 0.16), (0, 0, 0.44), m['sandstone']),
        add_part(c, 'Bsh_OutcropL', (12.0, 18.0, 3.6), (-14.0, 4.0, 1.8), m['sandstone']),
        add_part(c, 'Bsh_OutcropR', (11.0, 16.0, 4.2), (15.0, -8.0, 2.1), m['sandstone']),
    ))
    reg('bldg_hero_riverview_village', 'Riverview Village Shops (Tambourine Bay Rd)', 'hero', lambda c: (
        add_part(c, 'Riv_Paving', (28.0, 18.0, 0.24), (0, 0, 0.12), m['paver']),
        add_part(c, 'Riv_Shops', (24.0, 12.0, 6.6), (0, 2.0, 3.5), m['brick']),
        add_part(c, 'Riv_Glass', (20.0, 0.22, 2.9), (0, -4.08, 1.8), m['warm_win']),
        add_part(c, 'Riv_Awning', (24.6, 3.0, 0.28), (0, -5.4, 3.5), m['terracotta']),
    ))
    reg('env_hero_sydney_cbd_skyline_hlod', 'Distant Sydney CBD Skyline & Harbour Bridge HLOD', 'hero', lambda c: (
        # Iconic distant Sydney Harbour Bridge arch + CBD towers + Sydney Tower Eye
        add_part(c, 'CBD_BridgeDeck', (140.0, 12.0, 4.0), (-60.0, 0.0, 38.0), m['steel']),
        add_part(c, 'CBD_PylonL', (14.0, 16.0, 68.0), (-120.0, 0.0, 34.0), m['sandstone']),
        add_part(c, 'CBD_PylonR', (14.0, 16.0, 68.0), (0.0, 0.0, 34.0), m['sandstone']),
        add_part(c, 'CBD_BridgeArch', (110.0, 8.0, 24.0), (-60.0, 0.0, 62.0), m['steel'], bevel=8.0),
        add_part(c, 'CBD_Tower1', (24.0, 24.0, 155.0), (45.0, 20.0, 77.5), m['cbd_tower']),
        add_part(c, 'CBD_Tower2', (22.0, 22.0, 190.0), (82.0, 10.0, 95.0), m['cbd_tower']),
        add_part(c, 'CBD_SydneyTowerShaft', (8.0, 8.0, 235.0), (122.0, 15.0, 117.5), m['steel']),
        add_part(c, 'CBD_SydneyTowerTurret', (22.0, 22.0, 18.0), (122.0, 15.0, 218.0), m['ferry_gold']),
        add_part(c, 'CBD_Tower3', (26.0, 26.0, 145.0), (158.0, 25.0, 72.5), m['cbd_tower']),
    ))

    blend_path = os.path.join(HERO_BLEND_DIR, 'p7_peninsula_districts_bc_and_skyline.blend')
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)

    with open(PKG_MANIFEST, 'r', encoding='utf-8') as f:
        manifest = json.load(f)
    models = manifest.get('models', {})
    models.update(entries)
    manifest['models'] = models
    with open(PKG_MANIFEST, 'w', encoding='utf-8') as f:
        json.dump(manifest, f, indent=2)
        f.write('\n')
    print(f"[SOL-07B] Registered {len(entries)} models -> total {len(models)} in manifest.", flush=True)


if __name__ == '__main__':
    main()
