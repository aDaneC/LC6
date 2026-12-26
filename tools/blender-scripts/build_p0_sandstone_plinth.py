"""
Headless Blender 5.x script generating the Phase 0 custom PBR Lane Cove asset:
A bevelled Hawkesbury sandstone street plinth, segmented sandstone kerb,
cambered Sydney asphalt apron with wet puddles, jointed footpath pavers,
fluted NSW street sign post with top saddle bracket, and planar-UV
retroreflective 'DORRITT ST' street blade.

Exports packed PBR textures (BaseColor, Normal, Roughness/Metallic) into:
  apps/game/public/assets/p0_lane_cove_plinth.glb
"""
import math
import os
import random
import struct
import tempfile
import zlib
import bpy
import bmesh
from mathutils import Vector

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT_DIR = os.path.join(REPO_ROOT, 'apps', 'game', 'public', 'assets')
os.makedirs(OUT_DIR, exist_ok=True)
OUT_GLB = os.path.join(OUT_DIR, 'p0_lane_cove_plinth.glb')


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def hash2d(x, y, seed=0):
    n = math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453
    return n - math.floor(n)


def value_noise(x, y, seed=0):
    xi = math.floor(x)
    yi = math.floor(y)
    xf = x - xi
    yf = y - yi
    u = xf * xf * (3.0 - 2.0 * xf)
    v = yf * yf * (3.0 - 2.0 * yf)
    a = hash2d(xi, yi, seed)
    b = hash2d(xi + 1, yi, seed)
    c = hash2d(xi, yi + 1, seed)
    d = hash2d(xi + 1, yi + 1, seed)
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v


def fbm(x, y, octaves=4, seed=0):
    val = 0.0
    amp = 0.5
    freq = 1.0
    for _ in range(octaves):
        val += amp * value_noise(x * freq, y * freq, seed)
        freq *= 2.03
        amp *= 0.5
    return val


def write_rgb_png(filepath, width, height, rgb_bytes):
    def chunk(tag, data):
        return (
            struct.pack('>I', len(data))
            + tag
            + data
            + struct.pack('>I', zlib.crc32(tag + data) & 0xFFFFFFFF)
        )

    raw = bytearray()
    row_stride = width * 3
    for y in range(height):
        raw.append(0)
        start = y * row_stride
        raw.extend(rgb_bytes[start : start + row_stride])

    ihdr = struct.pack('>IIBBBBB', width, height, 8, 2, 0, 0, 0)
    png = (
        b'\x89PNG\r\n\x1a\n'
        + chunk(b'IHDR', ihdr)
        + chunk(b'IDAT', zlib.compress(bytes(raw), 6))
        + chunk(b'IEND', b'')
    )
    with open(filepath, 'wb') as f:
        f.write(png)


def make_pbr_image_material(
    name,
    width,
    height,
    generator_fn,
    metallic_val=0.0,
    base_roughness=0.75,
    normal_strength=2.8,
    normal_map_scale=0.85,
):
    """Generates real PNG BaseColor, Normal, and ORM textures and loads them cleanly for glTF PBR."""
    heights = [0.0] * (width * height)
    albedo_rgb = bytearray(width * height * 3)
    orm_rgb = bytearray(width * height * 3)

    for y in range(height):
        v = y / height  # 0 at top of PNG, 1 at bottom of PNG
        for x in range(width):
            u = x / width
            res = generator_fn(u, v)
            if len(res) == 6:
                r, g, b, h, rough, met = res
            else:
                r, g, b, h, rough = res
                met = metallic_val
            idx = y * width + x
            heights[idx] = h
            p = idx * 3
            albedo_rgb[p] = int(max(0.0, min(1.0, r)) * 255)
            albedo_rgb[p + 1] = int(max(0.0, min(1.0, g)) * 255)
            albedo_rgb[p + 2] = int(max(0.0, min(1.0, b)) * 255)

            orm_rgb[p] = 255  # AO (R)
            orm_rgb[p + 1] = int(max(0.05, min(0.98, rough)) * 255)  # Roughness (G)
            orm_rgb[p + 2] = int(max(0.0, min(1.0, met)) * 255)  # Metallic (B)

    normal_rgb = bytearray(width * height * 3)
    for y in range(height):
        ym = (y - 1) % height
        yp = (y + 1) % height
        for x in range(width):
            xm = (x - 1) % width
            xp = (x + 1) % width
            dx = (heights[y * width + xp] - heights[y * width + xm]) * normal_strength
            dy = (heights[yp * width + x] - heights[ym * width + x]) * normal_strength
            nx, ny, nz = -dx, -dy, 1.0
            inv_len = 1.0 / math.sqrt(nx * nx + ny * ny + nz * nz)
            p = (y * width + x) * 3
            normal_rgb[p] = int(((nx * inv_len) * 0.5 + 0.5) * 255)
            normal_rgb[p + 1] = int(((ny * inv_len) * 0.5 + 0.5) * 255)
            normal_rgb[p + 2] = int(((nz * inv_len) * 0.5 + 0.5) * 255)

    tex_tmp = os.path.join(tempfile.gettempdir(), 'cove_p0_tex')
    os.makedirs(tex_tmp, exist_ok=True)
    alb_path = os.path.join(tex_tmp, f"{name}_albedo.png")
    orm_path = os.path.join(tex_tmp, f"{name}_orm.png")
    nrm_path = os.path.join(tex_tmp, f"{name}_normal.png")
    write_rgb_png(alb_path, width, height, albedo_rgb)
    write_rgb_png(orm_path, width, height, orm_rgb)
    write_rgb_png(nrm_path, width, height, normal_rgb)

    albedo_img = bpy.data.images.load(alb_path)
    albedo_img.colorspace_settings.name = 'sRGB'
    orm_img = bpy.data.images.load(orm_path)
    orm_img.colorspace_settings.name = 'Non-Color'
    normal_img = bpy.data.images.load(nrm_path)
    normal_img.colorspace_settings.name = 'Non-Color'

    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new('ShaderNodeOutputMaterial')
    bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    bsdf.inputs['Metallic'].default_value = metallic_val
    bsdf.inputs['Roughness'].default_value = base_roughness

    tex_alb = nt.nodes.new('ShaderNodeTexImage')
    tex_alb.image = albedo_img
    nt.links.new(tex_alb.outputs['Color'], bsdf.inputs['Base Color'])

    tex_orm = nt.nodes.new('ShaderNodeTexImage')
    tex_orm.image = orm_img
    sep = nt.nodes.new('ShaderNodeSeparateColor')
    nt.links.new(tex_orm.outputs['Color'], sep.inputs['Color'])
    nt.links.new(sep.outputs['Green'], bsdf.inputs['Roughness'])
    nt.links.new(sep.outputs['Blue'], bsdf.inputs['Metallic'])

    tex_nrm = nt.nodes.new('ShaderNodeTexImage')
    tex_nrm.image = normal_img
    nrm_map = nt.nodes.new('ShaderNodeNormalMap')
    nrm_map.inputs['Strength'].default_value = normal_map_scale
    nt.links.new(tex_nrm.outputs['Color'], nrm_map.inputs['Color'])
    nt.links.new(nrm_map.outputs['Normal'], bsdf.inputs['Normal'])

    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
    return mat


def sandstone_gen(u, v):
    # Authentic Sydney Hawkesbury sedimentary banding with ironstone warmth
    strata = math.sin((v * 16.0 + fbm(u * 4.5, v * 4.5, 3, 1) * 1.55) * math.pi) * 0.5 + 0.5
    iron_vein = max(0.0, fbm(u * 7.0, v * 11.0, 3, 4) - 0.62) * 2.2
    grain = fbm(u * 30.0, v * 30.0, 4, 2)
    fine = fbm(u * 72.0, v * 72.0, 2, 3)
    warm = 0.58 + 0.20 * strata + 0.11 * grain - 0.08 * iron_vein
    r = warm * 0.96 + iron_vein * 0.09
    g = warm * 0.79 + iron_vein * 0.03
    b = warm * 0.57
    h = 0.48 * grain + 0.30 * strata + 0.22 * fine
    rough = 0.70 + 0.24 * (1.0 - grain)
    return r, g, b, h, rough


def footpath_paver_gen(u, v):
    # Lane Cove concrete/sandstone aggregate pavers with crisp expansion joints
    gx = (u * 6.0) % 1.0
    gy = (v * 3.0) % 1.0
    joint = 1.0 if (gx < 0.025 or gx > 0.975 or gy < 0.035 or gy > 0.965) else 0.0
    tile_id = hash2d(math.floor(u * 6.0), math.floor(v * 3.0), 19)
    grain = fbm(u * 40.0, v * 40.0, 4, 5)
    fine = fbm(u * 90.0, v * 90.0, 2, 6)
    base = (0.66 + 0.07 * tile_id + 0.09 * grain) * (1.0 - 0.45 * joint)
    r = base * 0.95
    g = base * 0.86
    b = base * 0.73
    h = (0.55 * grain + 0.45 * fine) * (1.0 - joint) + 0.05 * (1.0 - joint)
    rough = 0.80 + 0.14 * (1.0 - grain) + 0.08 * joint
    return r, g, b, h, rough


def asphalt_gen(u, v):
    agg = fbm(u * 64.0, v * 64.0, 4, 11)
    fine_agg = fbm(u * 140.0, v * 140.0, 2, 13)
    puddle = fbm(u * 3.4, v * 3.4, 3, 12)
    wet = max(0.0, min(1.0, (puddle - 0.53) * 4.2))
    base = (0.12 + 0.075 * agg + 0.03 * fine_agg) * (1.0 - 0.44 * wet)
    h = (0.65 * agg + 0.35 * fine_agg) * (1.0 - 0.85 * wet)
    rough = 0.88 - 0.78 * wet
    return base, base * 1.02, base * 1.07, h, rough


def galvanized_metal_gen(u, v):
    spangle = fbm(u * 38.0, v * 38.0, 3, 21)
    brush = fbm(u * 12.0, v * 96.0, 2, 22)
    vval = 0.56 + 0.14 * spangle + 0.06 * brush
    return vval, vval * 1.01, vval * 1.03, spangle * 0.25 + brush * 0.1, 0.26 + 0.20 * spangle


# Clean 5x7 crisp geometric stroke glyphs for NSW Transport-style signage ("DORRITT ST")
# Each glyph is a list of thick capsule segments ((x0, y0), (x1, y1)) in [0..1, 0..1]
SIGN_GLYPHS = {
    'D': [
        ((0.12, 0.08), (0.12, 0.92)),
        ((0.12, 0.08), (0.58, 0.08)),
        ((0.58, 0.08), (0.86, 0.24)),
        ((0.86, 0.24), (0.86, 0.76)),
        ((0.86, 0.76), (0.58, 0.92)),
        ((0.58, 0.92), (0.12, 0.92)),
    ],
    'O': [
        ((0.30, 0.08), (0.70, 0.08)),
        ((0.70, 0.08), (0.88, 0.26)),
        ((0.88, 0.26), (0.88, 0.74)),
        ((0.88, 0.74), (0.70, 0.92)),
        ((0.70, 0.92), (0.30, 0.92)),
        ((0.30, 0.92), (0.12, 0.74)),
        ((0.12, 0.74), (0.12, 0.26)),
        ((0.12, 0.26), (0.30, 0.08)),
    ],
    'R': [
        ((0.14, 0.08), (0.14, 0.92)),
        ((0.14, 0.08), (0.64, 0.08)),
        ((0.64, 0.08), (0.84, 0.20)),
        ((0.84, 0.20), (0.84, 0.40)),
        ((0.84, 0.40), (0.64, 0.52)),
        ((0.64, 0.52), (0.14, 0.52)),
        ((0.52, 0.52), (0.86, 0.92)),
    ],
    'I': [
        ((0.50, 0.08), (0.50, 0.92)),
        ((0.24, 0.08), (0.76, 0.08)),
        ((0.24, 0.92), (0.76, 0.92)),
    ],
    'T': [
        ((0.08, 0.08), (0.92, 0.08)),
        ((0.50, 0.08), (0.50, 0.92)),
    ],
    'S': [
        ((0.82, 0.16), (0.64, 0.08)),
        ((0.64, 0.08), (0.34, 0.08)),
        ((0.34, 0.08), (0.16, 0.20)),
        ((0.16, 0.20), (0.16, 0.38)),
        ((0.16, 0.38), (0.32, 0.48)),
        ((0.32, 0.48), (0.68, 0.52)),
        ((0.68, 0.52), (0.86, 0.64)),
        ((0.86, 0.64), (0.86, 0.80)),
        ((0.86, 0.80), (0.66, 0.92)),
        ((0.66, 0.92), (0.32, 0.92)),
        ((0.32, 0.92), (0.14, 0.82)),
    ],
    ' ': [],
}


def dist_point_to_segment(px, py, ax, ay, bx, by):
    vx = bx - ax
    vy = by - ay
    wx = px - ax
    wy = py - ay
    c1 = wx * vx + wy * vy
    if c1 <= 0.0:
        return math.hypot(px - ax, py - ay)
    c2 = vx * vx + vy * vy
    if c2 <= c1:
        return math.hypot(px - bx, py - by)
    t = c1 / c2
    return math.hypot(px - (ax + t * vx), py - (ay + t * vy))


def smoothstep(edge0, edge1, x):
    t = max(0.0, min(1.0, (x - edge0) / (edge1 - edge0)))
    return t * t * (3.0 - 2.0 * t)


def build_sign_text_mask():
    """Precompute segment list in normalized blade (u, v) coordinates for 'DORRITT ST'."""
    text = "DORRITT ST"
    # Character widths (normalized relative weights)
    weights = {'I': 0.58, ' ': 0.52, 'T': 0.92}
    gap = 0.22
    total_units = sum(weights.get(ch, 1.0) for ch in text) + gap * (len(text) - 1)

    u_start = 0.085
    u_end = 0.915
    v_top = 0.23
    v_bot = 0.77
    u_span = u_end - u_start
    v_span = v_bot - v_top

    # Keep aspect ratio crisp on a 4:1 blade (width:height = 0.74 : 0.17 ~= 4.35)
    aspect = 4.35
    segments = []
    cursor = 0.0
    for ch in text:
        w = weights.get(ch, 1.0)
        cu0 = u_start + (cursor / total_units) * u_span
        cu1 = u_start + ((cursor + w) / total_units) * u_span
        for (ax, ay), (bx, by) in SIGN_GLYPHS.get(ch, []):
            segments.append((
                (cu0 + ax * (cu1 - cu0)) * aspect,
                v_top + ay * v_span,
                (cu0 + bx * (cu1 - cu0)) * aspect,
                v_top + by * v_span,
            ))
        cursor += w + gap
    return segments, aspect


SIGN_SEGMENTS, SIGN_ASPECT = build_sign_text_mask()


def nsw_sign_dorritt_gen(u, v):
    """
    Crisp Lane Cove Council NSW street name blade ('DORRITT ST'):
    - Retroreflective white double-inset border & bold Highway Gothic lettering
    - Deep NSW street-sign emerald green enamel background (#064a28)
    - Subtle glass-bead retroreflective micro-grain & raised vinyl letter relief
    """
    # Rounded-rectangle outer white border inset from the aluminium edge
    au = u * SIGN_ASPECT
    # Distance to inset rounded border box
    pad_u = 0.024 * SIGN_ASPECT
    pad_v = 0.09
    half_w = 0.5 * SIGN_ASPECT - pad_u
    half_h = 0.5 - pad_v
    dx = abs(au - 0.5 * SIGN_ASPECT) - (half_w - 0.07)
    dy = abs(v - 0.5) - (half_h - 0.07)
    sd_box = math.hypot(max(dx, 0.0), max(dy, 0.0)) + min(max(dx, dy), 0.0) - 0.07

    # White border band (thickness ~0.042 in v-units)
    border_dist = abs(sd_box)
    border_alpha = 1.0 - smoothstep(0.020, 0.032, border_dist)
    outer_edge_metal = smoothstep(0.028, 0.042, sd_box)

    # Distance to 'DORRITT ST' glyph strokes
    min_d = 999.0
    if 0.06 <= u <= 0.94 and 0.16 <= v <= 0.84:
        for ax, ay, bx, by in SIGN_SEGMENTS:
            d = dist_point_to_segment(au, v, ax, ay, bx, by)
            if d < min_d:
                min_d = d
    stroke_radius = 0.042
    text_alpha = 1.0 - smoothstep(stroke_radius - 0.008, stroke_radius + 0.008, min_d)

    white_mask = max(border_alpha, text_alpha)

    # Retroreflective micro-bead grain
    bead = fbm(u * 180.0, v * 48.0, 2, 31)
    weath = fbm(u * 16.0, v * 6.0, 3, 33)

    # Base NSW Council street-sign green
    gr = 0.025 + 0.014 * weath
    gg = 0.255 + 0.030 * weath
    gb = 0.135 + 0.018 * weath

    # Retroreflective white sheeting
    wr = 0.92 + 0.04 * bead
    wg = 0.94 + 0.03 * bead
    wb = 0.92 + 0.04 * bead

    r = gr * (1.0 - white_mask) + wr * white_mask
    g = gg * (1.0 - white_mask) + wg * white_mask
    b = gb * (1.0 - white_mask) + wb * white_mask

    # Extruded aluminium rim outside the green enamel
    if outer_edge_metal > 0.0:
        al = 0.66 + 0.08 * bead
        r = r * (1.0 - outer_edge_metal) + al * outer_edge_metal
        g = g * (1.0 - outer_edge_metal) + al * outer_edge_metal
        b = b * (1.0 - outer_edge_metal) + al * outer_edge_metal

    # Raised vinyl lettering + border relief for crisp normal map catchlights
    h = 0.35 + 0.08 * bead + 0.42 * white_mask + 0.12 * outer_edge_metal
    rough = 0.34 - 0.10 * white_mask + 0.05 * bead
    met = 0.08 * (1.0 - outer_edge_metal) + 0.82 * outer_edge_metal
    return r, g, b, h, rough, met


def add_bevelled_block(name, size_xyz, loc_xyz, bevel_width, segments, mat, displace=0.0):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size_xyz), verts=bm.verts)
    bmesh.ops.bevel(
        bm,
        geom=list(bm.edges),
        offset=bevel_width,
        segments=segments,
        affect='EDGES',
        clamp_overlap=True,
    )
    if displace > 0.0:
        bmesh.ops.subdivide_edges(bm, edges=list(bm.edges), cuts=2, use_grid_fill=True)
        rng = random.Random(hash(name) & 0xFFFFFFFF)
        for v in bm.verts:
            v.co.x += (rng.random() - 0.5) * displace
            v.co.y += (rng.random() - 0.5) * displace
            v.co.z += (rng.random() - 0.5) * displace * 0.6

    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    obj.location = Vector(loc_xyz)
    obj.data.materials.append(mat)
    bpy.context.collection.objects.link(obj)

    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=0.02)
    bpy.ops.object.mode_set(mode='OBJECT')
    bpy.ops.object.shade_flat()
    obj.select_set(False)
    return obj


def add_sign_blade_planar_uv(name, size_xyz, loc_xyz, mat_face, mat_rim):
    """
    Creates a bevelled extruded-aluminium NSW street sign blade with exact planar
    front (-Y) and back (+Y) UVs so 'DORRITT ST' reads cleanly left-to-right from
    both directions with zero UV wrap or distortion.
    """
    sx, sy, sz = size_xyz
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size_xyz), verts=bm.verts)
    bmesh.ops.bevel(
        bm,
        geom=list(bm.edges),
        offset=0.005,
        segments=2,
        affect='EDGES',
        clamp_overlap=True,
    )

    uv_layer = bm.loops.layers.uv.new('UVMap')
    hx = sx * 0.5
    hz = sz * 0.5

    for face in bm.faces:
        ny = face.normal.y
        if abs(ny) > 0.85:
            # Front (-Y, facing Dorritt St camera) or Back (+Y) enamel sign face
            face.material_index = 0
            for loop in face.loops:
                co = loop.vert.co
                # Looking at -Y face from -Y: -X is left (u=0), +X is right (u=1)
                # Looking at +Y face from +Y: +X is left (u=0), -X is right (u=1)
                if ny < 0.0:
                    u = (co.x + hx) / sx
                else:
                    u = (hx - co.x) / sx
                v = (co.z + hz) / sz
                loop[uv_layer].uv = (max(0.0, min(1.0, u)), max(0.0, min(1.0, v)))
        else:
            # Extruded aluminium bevel & side edges
            face.material_index = 1
            for loop in face.loops:
                co = loop.vert.co
                loop[uv_layer].uv = ((co.x + hx) / sx, (co.z + hz) / sz)

    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    obj.location = Vector(loc_xyz)
    obj.data.materials.append(mat_face)
    obj.data.materials.append(mat_rim)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.shade_flat()
    obj.select_set(False)
    return obj


def build_scene():
    clear_scene()

    mat_sandstone = make_pbr_image_material("HawkesburySandstone", 512, 512, sandstone_gen, 0.0, 0.80)
    mat_paver = make_pbr_image_material("LaneCoveFootpathPavers", 512, 512, footpath_paver_gen, 0.0, 0.84)
    mat_asphalt = make_pbr_image_material("SydneyWetAsphalt", 512, 512, asphalt_gen, 0.0, 0.50)
    mat_metal = make_pbr_image_material("GalvanizedSteel", 256, 256, galvanized_metal_gen, 0.88, 0.32)
    mat_sign = make_pbr_image_material(
        "NSWStreetSign_DorrittSt",
        1024,
        256,
        nsw_sign_dorritt_gen,
        metallic_val=0.08,
        base_roughness=0.30,
        normal_strength=1.8,
        normal_map_scale=0.65,
    )

    # 1. Cambered Sydney wet asphalt road base (bevelled slab)
    add_bevelled_block("RoadAsphaltApron", (3.6, 3.0, 0.14), (0.0, 0.0, -0.07), 0.025, 3, mat_asphalt)

    # 2. Segmented Hawkesbury sandstone kerb stones
    for i in range(-2, 3):
        add_bevelled_block(
            f"SandstoneKerb_{i+2}",
            (0.68, 0.24, 0.18),
            (i * 0.70, -0.58, 0.07),
            0.018,
            3,
            mat_sandstone,
            displace=0.004,
        )

    # 3. Footpath sandstone/concrete aggregate pavers behind kerb
    add_bevelled_block("FootpathBase", (3.5, 1.35, 0.12), (0.0, -1.35, 0.04), 0.015, 2, mat_paver, displace=0.002)

    # 4. Tiered Hawkesbury Sandstone Corner Plinth (Dorritt Street entry marker)
    add_bevelled_block("PlinthFooting", (0.96, 0.96, 0.18), (-0.35, -0.05, 0.09), 0.022, 3, mat_sandstone, displace=0.005)
    add_bevelled_block("PlinthCourse1", (0.80, 0.80, 0.34), (-0.35, -0.05, 0.34), 0.020, 3, mat_sandstone, displace=0.006)
    add_bevelled_block("PlinthCourse2", (0.76, 0.76, 0.34), (-0.35, -0.05, 0.67), 0.020, 3, mat_sandstone, displace=0.006)
    add_bevelled_block("PlinthCopingCap", (0.90, 0.90, 0.11), (-0.35, -0.05, 0.89), 0.026, 4, mat_sandstone, displace=0.003)

    # 5. Galvanized Steel Street Sign Post terminating cleanly at top saddle bracket
    bpy.ops.mesh.primitive_cylinder_add(vertices=28, radius=0.036, depth=1.46, location=(0.68, -0.25, 0.73))
    post = bpy.context.active_object
    post.name = "NSWStreetSignPost"
    post.data.materials.append(mat_metal)
    bpy.ops.object.shade_smooth()

    add_bevelled_block("SignCollarBase", (0.14, 0.14, 0.08), (0.68, -0.25, 0.04), 0.015, 3, mat_metal)
    # Saddle bracket gripping the bottom edge of the blade (no post piercing the lettering!)
    add_bevelled_block("SignBracket", (0.16, 0.068, 0.058), (0.68, -0.25, 1.465), 0.006, 2, mat_metal)
    add_sign_blade_planar_uv("SignBlade_DorrittSt", (0.82, 0.026, 0.185), (0.68, -0.25, 1.575), mat_sign, mat_metal)

    # Export glTF 2.0 binary (.glb) with embedded PBR textures
    bpy.ops.export_scene.gltf(
        filepath=OUT_GLB,
        export_format='GLB',
        export_texcoords=True,
        export_normals=True,
        export_materials='EXPORT',
        export_apply=True,
    )
    print(f"[build_p0_sandstone_plinth] Exported custom PBR asset -> {OUT_GLB}")


if __name__ == '__main__':
    build_scene()
