"""
Headless Blender 5.3.1 script generating the Phase 0 custom PBR Lane Cove asset:
A bevelled Hawkesbury sandstone street plinth, segmented sandstone kerb,
cambered Sydney asphalt apron, footpath pavers, and fluted NSW street sign post.

Exports packed PBR textures (BaseColor, Normal, Roughness/Metallic) into:
  apps/game/public/assets/p0_lane_cove_plinth.glb
"""
import math
import os
import random
import struct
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


def make_pbr_image_material(name, size, generator_fn, metallic_val=0.0, base_roughness=0.75):
    """Generates real PNG BaseColor, Normal, and ORM textures and loads them cleanly for glTF PBR."""
    heights = [0.0] * (size * size)
    albedo_rgb = bytearray(size * size * 3)
    orm_rgb = bytearray(size * size * 3)

    for y in range(size):
        v = y / size
        for x in range(size):
            u = x / size
            r, g, b, h, rough = generator_fn(u, v)
            idx = y * size + x
            heights[idx] = h
            p = idx * 3
            albedo_rgb[p] = int(max(0.0, min(1.0, r)) * 255)
            albedo_rgb[p + 1] = int(max(0.0, min(1.0, g)) * 255)
            albedo_rgb[p + 2] = int(max(0.0, min(1.0, b)) * 255)

            orm_rgb[p] = 255  # AO (R)
            orm_rgb[p + 1] = int(max(0.08, min(0.98, rough)) * 255)  # Roughness (G)
            orm_rgb[p + 2] = int(max(0.0, min(1.0, metallic_val)) * 255)  # Metallic (B)

    normal_rgb = bytearray(size * size * 3)
    strength = 2.8
    for y in range(size):
        ym = (y - 1) % size
        yp = (y + 1) % size
        for x in range(size):
            xm = (x - 1) % size
            xp = (x + 1) % size
            dx = (heights[y * size + xp] - heights[y * size + xm]) * strength
            dy = (heights[yp * size + x] - heights[ym * size + x]) * strength
            nx, ny, nz = -dx, -dy, 1.0
            inv_len = 1.0 / math.sqrt(nx * nx + ny * ny + nz * nz)
            p = (y * size + x) * 3
            normal_rgb[p] = int(((nx * inv_len) * 0.5 + 0.5) * 255)
            normal_rgb[p + 1] = int(((ny * inv_len) * 0.5 + 0.5) * 255)
            normal_rgb[p + 2] = int(((nz * inv_len) * 0.5 + 0.5) * 255)

    tex_tmp = os.path.join('/tmp', 'cove_p0_tex')
    os.makedirs(tex_tmp, exist_ok=True)
    alb_path = os.path.join(tex_tmp, f"{name}_albedo.png")
    orm_path = os.path.join(tex_tmp, f"{name}_orm.png")
    nrm_path = os.path.join(tex_tmp, f"{name}_normal.png")
    write_rgb_png(alb_path, size, size, albedo_rgb)
    write_rgb_png(orm_path, size, size, orm_rgb)
    write_rgb_png(nrm_path, size, size, normal_rgb)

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
    nrm_map.inputs['Strength'].default_value = 0.85
    nt.links.new(tex_nrm.outputs['Color'], nrm_map.inputs['Color'])
    nt.links.new(nrm_map.outputs['Normal'], bsdf.inputs['Normal'])

    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
    return mat


def sandstone_gen(u, v):
    strata = math.sin((v * 14.0 + fbm(u * 4.0, v * 4.0, 3, 1) * 1.4) * math.pi) * 0.5 + 0.5
    grain = fbm(u * 24.0, v * 24.0, 4, 2)
    fine = fbm(u * 60.0, v * 60.0, 2, 3)
    warm = 0.62 + 0.18 * strata + 0.10 * grain
    r = warm * 0.96
    g = warm * 0.80
    b = warm * 0.60
    h = 0.5 * grain + 0.3 * strata + 0.2 * fine
    rough = 0.72 + 0.22 * (1.0 - grain)
    return r, g, b, h, rough


def asphalt_gen(u, v):
    agg = fbm(u * 48.0, v * 48.0, 4, 11)
    puddle = fbm(u * 3.5, v * 3.5, 3, 12)
    wet = max(0.0, (puddle - 0.56) * 3.5)
    base = (0.14 + 0.08 * agg) * (1.0 - 0.35 * min(1.0, wet))
    h = agg * (1.0 - 0.65 * min(1.0, wet))
    rough = 0.86 - 0.70 * min(1.0, wet)
    return base, base * 1.02, base * 1.06, h, rough


def galvanized_metal_gen(u, v):
    spangle = fbm(u * 32.0, v * 32.0, 3, 21)
    vval = 0.58 + 0.14 * spangle
    return vval, vval * 1.01, vval * 1.03, spangle * 0.3, 0.28 + 0.18 * spangle


def nsw_sign_green_gen(u, v):
    grain = fbm(u * 20.0, v * 20.0, 2, 31)
    border = (u < 0.05 or u > 0.95 or v < 0.12 or v > 0.88)
    if border:
        return 0.82, 0.84, 0.82, 0.7, 0.32
    return 0.04 + 0.02 * grain, 0.30 + 0.04 * grain, 0.16 + 0.02 * grain, 0.4 + 0.05 * grain, 0.36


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
        rng = random.Random(hash(name))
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


def build_scene():
    clear_scene()

    mat_sandstone = make_pbr_image_material("HawkesburySandstone", 256, sandstone_gen, 0.0, 0.80)
    mat_asphalt = make_pbr_image_material("SydneyWetAsphalt", 256, asphalt_gen, 0.0, 0.55)
    mat_metal = make_pbr_image_material("GalvanizedSteel", 128, galvanized_metal_gen, 0.88, 0.34)
    mat_sign = make_pbr_image_material("NSWStreetSignGreen", 128, nsw_sign_green_gen, 0.15, 0.35)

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
            displace=0.005,
        )

    # 3. Footpath sandstone pavers behind kerb
    add_bevelled_block("FootpathBase", (3.5, 1.35, 0.12), (0.0, -1.35, 0.04), 0.015, 2, mat_sandstone, displace=0.003)

    # 4. Tiered Hawkesbury Sandstone Corner Plinth (Dorritt Street entry marker)
    add_bevelled_block("PlinthFooting", (0.96, 0.96, 0.18), (-0.35, -0.05, 0.09), 0.022, 3, mat_sandstone, displace=0.006)
    add_bevelled_block("PlinthCourse1", (0.80, 0.80, 0.34), (-0.35, -0.05, 0.34), 0.020, 3, mat_sandstone, displace=0.007)
    add_bevelled_block("PlinthCourse2", (0.76, 0.76, 0.34), (-0.35, -0.05, 0.67), 0.020, 3, mat_sandstone, displace=0.007)
    add_bevelled_block("PlinthCopingCap", (0.90, 0.90, 0.11), (-0.35, -0.05, 0.89), 0.026, 4, mat_sandstone, displace=0.004)

    # 5. Galvanized Steel Street Sign Post + Fluted Base Collar + NSW Street Blade ("DORRITT ST")
    bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=0.036, depth=1.68, location=(0.68, -0.25, 0.84))
    post = bpy.context.active_object
    post.name = "NSWStreetSignPost"
    post.data.materials.append(mat_metal)
    bpy.ops.object.shade_smooth()

    add_bevelled_block("SignCollarBase", (0.14, 0.14, 0.08), (0.68, -0.25, 0.04), 0.015, 3, mat_metal)
    add_bevelled_block("SignBlade_DorrittSt", (0.74, 0.026, 0.17), (0.68, -0.25, 1.56), 0.006, 2, mat_sign)
    add_bevelled_block("SignBracket", (0.12, 0.07, 0.05), (0.68, -0.25, 1.46), 0.005, 2, mat_metal)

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
