"""
SOL-02 (SYNC-002): Master Lane Cove PBR Material Library & Look-Dev Calibration Strip.

Generates 9 seamless 2K (2048x2048) PBR material packs:
  - BaseColor (sRGB PNG)
  - OpenGL Tangent-Space Normal (Non-Color PNG)
  - Packed ORM (R=AO, G=Roughness, B=Metallic, Non-Color PNG)
  - Seamless 512x512 Micro-Detail Normal (Non-Color PNG)

Outputs:
  - assets-src/materials/materials.spec.json
  - assets-src/materials/lane_cove_pbr_materials.blend
  - packages/assets/materials/<material_id>/{albedo,normal,orm,detail_normal}.png
  - packages/assets/manifest.json
  - apps/game/public/assets/p1_lane_cove_material_calibration.glb
"""
import json
import math
import os
import struct
import sys
import tempfile
import zlib
import bpy
import bmesh
import numpy as np
from mathutils import Euler, Matrix, Vector

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
ASSETS_SRC_DIR = os.path.join(REPO_ROOT, 'assets-src', 'materials')
PKG_MATS_DIR = os.path.join(REPO_ROOT, 'packages', 'assets', 'materials')
PKG_MANIFEST = os.path.join(REPO_ROOT, 'packages', 'assets', 'manifest.json')
PUBLIC_ASSETS_DIR = os.path.join(REPO_ROOT, 'apps', 'game', 'public', 'assets')
OUT_GLB = os.path.join(PUBLIC_ASSETS_DIR, 'p1_lane_cove_material_calibration.glb')
OUT_BLEND = os.path.join(ASSETS_SRC_DIR, 'lane_cove_pbr_materials.blend')

os.makedirs(ASSETS_SRC_DIR, exist_ok=True)
os.makedirs(PKG_MATS_DIR, exist_ok=True)
os.makedirs(PUBLIC_ASSETS_DIR, exist_ok=True)

TEX_SIZE = 2048
DETAIL_SIZE = 512
EMBED_SIZE = 512  # Compact embedded resolution for the Look-Dev calibration .glb


def write_rgb_png_fast(filepath, rgb_u8):
    """Writes an (H, W, 3) uint8 numpy array to a compact RGB PNG with Sub filter."""
    h, w, _ = rgb_u8.shape
    # PNG Sub filter (type 1): each byte minus left pixel's corresponding channel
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
    png = b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', ihdr) + chunk(b'IDAT', idat) + chunk(b'IEND', b'')
    with open(filepath, 'wb') as f:
        f.write(png)


def downsample_u8(img_u8, target_size):
    h, w, _ = img_u8.shape
    if h == target_size and w == target_size:
        return img_u8
    step = h // target_size
    return img_u8.reshape(target_size, step, target_size, step, 3).mean(axis=(1, 3)).astype(np.uint8)


def _upsample_periodic_2d(arr, target_size):
    src_h, src_w = arr.shape
    if src_h == target_size and src_w == target_size:
        return arr
    # Fast exact bilinear upsample for power-of-two grids
    factor = target_size // src_h
    t = np.linspace(0.0, 1.0, factor, endpoint=False, dtype=np.float32)
    # Horizontal interpolate
    nxt_x = np.roll(arr, -1, axis=1)
    interp_x = (arr[:, :, None] * (1.0 - t[None, None, :]) + nxt_x[:, :, None] * t[None, None, :]).reshape(src_h, target_size)
    # Vertical interpolate
    nxt_y = np.roll(interp_x, -1, axis=0)
    interp_xy = (interp_x[:, None, :] * (1.0 - t[None, :, None]) + nxt_y[:, None, :] * t[None, :, None]).reshape(target_size, target_size)
    return interp_xy


def periodic_value_noise(size, period_x, period_y, seed):
    """Exact seamless periodic 2D value noise via bilinear quintic interpolation."""
    # Evaluate low-frequency octaves at a smaller power-of-two grid and upsample seamlessly
    eval_size = size
    max_p = max(period_x, period_y)
    if size >= 2048 and max_p <= 160:
        eval_size = 512
    elif size >= 2048:
        eval_size = 1024

    rng = np.random.default_rng(seed)
    grid = rng.random((period_y, period_x), dtype=np.float32)

    y = np.linspace(0.0, period_y, eval_size, endpoint=False, dtype=np.float32)
    x = np.linspace(0.0, period_x, eval_size, endpoint=False, dtype=np.float32)
    yi = np.floor(y).astype(np.int32)
    xi = np.floor(x).astype(np.int32)
    yf = y - yi
    xf = x - xi
    v = yf * yf * yf * (yf * (yf * 6.0 - 15.0) + 10.0)
    u = xf * xf * xf * (xf * (xf * 6.0 - 15.0) + 10.0)

    yi0 = yi % period_y
    yi1 = (yi + 1) % period_y
    xi0 = xi % period_x
    xi1 = (xi + 1) % period_x

    a = grid[np.ix_(yi0, xi0)]
    b = grid[np.ix_(yi0, xi1)]
    c = grid[np.ix_(yi1, xi0)]
    d = grid[np.ix_(yi1, xi1)]

    u2 = u[None, :]
    v2 = v[:, None]
    out = a * (1.0 - u2) * (1.0 - v2) + b * u2 * (1.0 - v2) + c * (1.0 - u2) * v2 + d * u2 * v2
    return _upsample_periodic_2d(out, size)


def periodic_fbm(size, base_px, base_py=None, octaves=4, seed=0):
    if base_py is None:
        base_py = base_px
    acc = np.zeros((size, size), dtype=np.float32)
    amp = 0.5
    norm = 0.0
    for i in range(octaves):
        px = min(size // 2, base_px * (1 << i))
        py = min(size // 2, base_py * (1 << i))
        acc += amp * periodic_value_noise(size, max(2, px), max(2, py), seed + i * 37)
        norm += amp
        amp *= 0.5
    return acc / max(norm, 1e-6)


def height_to_normal(height, strength=3.0):
    """Converts a seamless periodic float32 heightfield into an OpenGL tangent-space normal map."""
    dx = (np.roll(height, -1, axis=1) - np.roll(height, 1, axis=1)) * (0.5 * strength)
    dy = (np.roll(height, -1, axis=0) - np.roll(height, 1, axis=0)) * (0.5 * strength)
    nx = -dx
    ny = dy  # OpenGL +Y up tangent space (image row increases downward)
    nz = np.ones_like(height, dtype=np.float32)
    inv_len = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz)
    nrm = np.stack([nx * inv_len, ny * inv_len, nz * inv_len], axis=-1)
    return np.clip((nrm * 0.5 + 0.5) * 255.0, 0, 255).astype(np.uint8)


def pack_rgb(r, g, b):
    return np.clip(np.stack([r, g, b], axis=-1) * 255.0, 0, 255).astype(np.uint8)


def uv_grids(size):
    lin = np.linspace(0.0, 1.0, size, endpoint=False, dtype=np.float32)
    return np.meshgrid(lin, lin)  # U (cols), V (rows)


# ---------------------------------------------------------------------------
# 9 Authentic Lane Cove NSW Material Generators (Seamless Periodic 2048x2048)
# ---------------------------------------------------------------------------

def gen_hawkesbury_sandstone(size):
    u, v = uv_grids(size)
    warp = periodic_fbm(size, 4, 4, 4, seed=101)
    strata = 0.5 + 0.5 * np.sin((v * 14.0 + warp * 1.45) * math.pi * 2.0)
    iron = np.clip((periodic_fbm(size, 6, 10, 3, seed=107) - 0.58) * 3.0, 0.0, 1.0)
    grain = periodic_fbm(size, 32, 32, 4, seed=113)
    fine = periodic_fbm(size, 96, 96, 2, seed=119)
    bedding = np.clip(1.0 - np.abs(np.sin((v * 4.0 + warp * 0.12) * math.pi)) * 18.0, 0.0, 1.0)

    warm = 0.60 + 0.19 * strata + 0.11 * grain - 0.12 * bedding
    r = np.clip(warm * 0.96 + iron * 0.11, 0.0, 1.0)
    g = np.clip(warm * 0.79 + iron * 0.03, 0.0, 1.0)
    b = np.clip(warm * 0.56 - iron * 0.04, 0.0, 1.0)

    height = (0.45 * grain + 0.30 * strata + 0.25 * fine) * (1.0 - 0.55 * bedding)
    ao = np.clip(0.84 + 0.16 * grain - 0.42 * bedding, 0.35, 1.0)
    rough = np.clip(0.72 + 0.22 * (1.0 - grain) + 0.08 * bedding, 0.55, 0.96)
    met = np.zeros_like(rough)
    detail_h = periodic_fbm(DETAIL_SIZE, 24, 24, 3, seed=127)
    return pack_rgb(r, g, b), height_to_normal(height, 4.5), pack_rgb(ao, rough, met), height_to_normal(detail_h, 3.0)


def gen_sydney_asphalt_wet(size):
    agg = periodic_fbm(size, 48, 48, 4, seed=201)
    fine_agg = periodic_fbm(size, 160, 160, 2, seed=209)
    puddle_field = periodic_fbm(size, 4, 4, 3, seed=215)
    wet = np.clip((puddle_field - 0.52) * 5.2, 0.0, 1.0)
    # Subtle hairline asphalt crack network
    crack_noise = periodic_fbm(size, 8, 8, 3, seed=223)
    crack = np.clip(1.0 - np.abs(crack_noise - 0.5) * 48.0, 0.0, 1.0) * (1.0 - wet)

    dry_val = 0.15 + 0.085 * agg + 0.04 * fine_agg
    base = dry_val * (1.0 - 0.48 * wet) * (1.0 - 0.55 * crack)
    r = base * 0.98
    g = base * 1.00
    b = base * 1.05

    height = (0.62 * agg + 0.38 * fine_agg) * (1.0 - 0.92 * wet) - 0.35 * crack
    ao = np.clip(0.76 + 0.24 * agg - 0.45 * crack + 0.14 * wet, 0.25, 1.0)
    rough = np.clip(0.88 - 0.80 * wet - 0.06 * fine_agg, 0.06, 0.94)
    met = np.zeros_like(rough)
    detail_h = periodic_fbm(DETAIL_SIZE, 48, 48, 3, seed=231)
    return pack_rgb(r, g, b), height_to_normal(height, 5.0), pack_rgb(ao, rough, met), height_to_normal(detail_h, 3.4)


def gen_federation_red_brick(size):
    u, v = uv_grids(size)
    rows = 16
    cols = 8
    row_idx = np.floor(v * rows).astype(np.int32)
    u_shifted = (u * cols + 0.5 * (row_idx % 2)) % cols
    col_idx = np.floor(u_shifted).astype(np.int32)

    fu = u_shifted - col_idx
    fv = (v * rows) - row_idx

    # Mortar bed joints (recessed with soft bevel)
    mortar_u = np.clip((0.045 - np.minimum(fu, 1.0 - fu)) / 0.015, 0.0, 1.0)
    mortar_v = np.clip((0.11 - np.minimum(fv, 1.0 - fv)) / 0.03, 0.0, 1.0)
    mortar = np.maximum(mortar_u, mortar_v)

    # Deterministic per-brick kiln color hash (uint32-safe on Windows 32-bit C long)
    brick_hash = ((row_idx.astype(np.uint32) * np.uint32(73) + col_idx.astype(np.uint32) * np.uint32(151)) * np.uint32(2654435761)) & np.uint32(0xFFFF)
    brick_var = (brick_hash.astype(np.float32) / 65535.0)
    clinker = (brick_var > 0.86).astype(np.float32)

    clay = periodic_fbm(size, 32, 32, 4, seed=307)
    fine = periodic_fbm(size, 96, 96, 2, seed=313)

    br = (0.48 + 0.16 * brick_var + 0.08 * clay) * (1.0 - 0.45 * clinker)
    bg = (0.17 + 0.06 * brick_var + 0.04 * clay) * (1.0 - 0.35 * clinker)
    bb = (0.12 + 0.04 * brick_var + 0.03 * clay) * (1.0 - 0.20 * clinker)

    # Sandy Sydney lime mortar
    mr = 0.67 + 0.09 * clay
    mg = 0.63 + 0.08 * clay
    mb = 0.54 + 0.07 * clay

    r = np.clip(br * (1.0 - mortar) + mr * mortar, 0.0, 1.0)
    g = np.clip(bg * (1.0 - mortar) + mg * mortar, 0.0, 1.0)
    b = np.clip(bb * (1.0 - mortar) + mb * mortar, 0.0, 1.0)

    height = (0.68 + 0.20 * clay + 0.12 * fine) * (1.0 - mortar) + (0.20 + 0.15 * fine) * mortar
    ao = np.clip(0.95 - 0.45 * mortar - 0.10 * (1.0 - clay), 0.35, 1.0)
    rough = np.clip(0.76 + 0.14 * (1.0 - clay) + 0.12 * mortar, 0.60, 0.96)
    met = np.zeros_like(rough)
    detail_h = periodic_fbm(DETAIL_SIZE, 36, 36, 3, seed=319)
    return pack_rgb(r, g, b), height_to_normal(height, 6.0), pack_rgb(ao, rough, met), height_to_normal(detail_h, 3.2)


def gen_terracotta_roof_tile(size):
    u, v = uv_grids(size)
    cols = 10
    rows = 8
    fu = (u * cols) % 1.0
    fv = (v * rows) % 1.0
    col_i = np.floor(u * cols).astype(np.int32)
    row_i = np.floor(v * rows).astype(np.int32)

    # Classic Sydney Marseilles double-flute terracotta profile
    flute = 0.5 + 0.5 * np.cos(fu * math.pi * 4.0)
    lock_groove = np.clip((0.06 - np.minimum(fu, 1.0 - fu)) / 0.025, 0.0, 1.0)
    step_lap = fv  # Higher toward bottom lip of each overlapping tile
    lip_shadow = np.clip((0.10 - fv) / 0.10, 0.0, 1.0)

    tile_hash = ((((row_i.astype(np.uint32) * np.uint32(47) + col_i.astype(np.uint32) * np.uint32(97)) * np.uint32(2654435761)) & np.uint32(0xFFFF)).astype(np.float32)) / 65535.0
    weath = periodic_fbm(size, 16, 16, 4, seed=401)
    lichen = np.clip((periodic_fbm(size, 12, 12, 3, seed=409) - 0.68) * 3.2, 0.0, 1.0) * lip_shadow

    r = np.clip(0.56 + 0.14 * tile_hash + 0.08 * weath - 0.24 * lip_shadow - 0.12 * lichen, 0.0, 1.0)
    g = np.clip(0.24 + 0.07 * tile_hash + 0.05 * weath - 0.12 * lip_shadow + 0.04 * lichen, 0.0, 1.0)
    b = np.clip(0.14 + 0.04 * tile_hash + 0.03 * weath - 0.08 * lip_shadow - 0.02 * lichen, 0.0, 1.0)

    height = (0.35 * flute + 0.45 * step_lap + 0.10 * weath) * (1.0 - 0.55 * lock_groove)
    ao = np.clip(0.95 - 0.50 * lip_shadow - 0.28 * lock_groove - 0.12 * (1.0 - flute), 0.25, 1.0)
    rough = np.clip(0.56 + 0.20 * weath + 0.18 * lichen, 0.42, 0.92)
    met = np.zeros_like(rough)
    detail_h = periodic_fbm(DETAIL_SIZE, 28, 28, 3, seed=419)
    return pack_rgb(r, g, b), height_to_normal(height, 6.5), pack_rgb(ao, rough, met), height_to_normal(detail_h, 2.5)


def gen_colorbond_corrugated(size):
    u, v = uv_grids(size)
    # Australian Colorbond Custom Orb sinusoidal ribs (20 ribs per 1.5m sheet)
    rib = 0.5 + 0.5 * np.sin(u * 20.0 * math.pi * 2.0)
    seam = np.clip(1.0 - np.abs(v - 0.5) * 160.0, 0.0, 1.0)
    micro = periodic_fbm(size, 24, 64, 3, seed=503)
    streak = periodic_fbm(size, 16, 4, 3, seed=509)

    # Colorbond "Monument" architectural charcoal-slate finish
    base = 0.17 + 0.04 * rib + 0.025 * streak - 0.06 * seam
    r = base * 0.97
    g = base * 1.00
    b = base * 1.05

    height = 0.78 * rib + 0.08 * micro - 0.22 * seam
    ao = np.clip(0.68 + 0.32 * rib - 0.30 * seam, 0.32, 1.0)
    rough = np.clip(0.32 + 0.14 * streak + 0.08 * (1.0 - rib), 0.24, 0.56)
    met = np.full_like(rough, 0.48, dtype=np.float32)
    detail_h = periodic_fbm(DETAIL_SIZE, 32, 64, 3, seed=521)
    return pack_rgb(r, g, b), height_to_normal(height, 8.0), pack_rgb(ao, rough, met), height_to_normal(detail_h, 2.0)


def gen_canopy_timber_batten(size):
    u, v = uv_grids(size)
    slats = 16
    fu = (u * slats) % 1.0
    slat_i = np.floor(u * slats).astype(np.int32)
    gap = np.clip((0.12 - np.minimum(fu, 1.0 - fu)) / 0.025, 0.0, 1.0)

    # Elongated Australian Spotted Gum wood grain along V
    grain_base = periodic_fbm(size, 48, 6, 4, seed=601)
    rings = 0.5 + 0.5 * np.sin((u * 38.0 + grain_base * 4.5) * math.pi * 2.0)
    slat_tone = ((((slat_i.astype(np.uint32) * np.uint32(83) + np.uint32(17)) * np.uint32(2654435761)) & np.uint32(0xFFFF)).astype(np.float32)) / 65535.0
    fine_fiber = periodic_fbm(size, 128, 16, 2, seed=613)

    wood = 0.52 + 0.14 * slat_tone + 0.12 * rings + 0.06 * fine_fiber
    r = np.clip(wood * 0.94 * (1.0 - 0.78 * gap), 0.0, 1.0)
    g = np.clip(wood * 0.64 * (1.0 - 0.80 * gap), 0.0, 1.0)
    b = np.clip(wood * 0.37 * (1.0 - 0.82 * gap), 0.0, 1.0)

    height = (0.72 + 0.16 * rings + 0.12 * fine_fiber) * (1.0 - gap)
    ao = np.clip(0.96 - 0.72 * gap - 0.08 * (1.0 - rings), 0.18, 1.0)
    rough = np.clip(0.46 + 0.22 * (1.0 - rings) + 0.25 * gap, 0.36, 0.92)
    met = np.zeros_like(rough)
    detail_h = periodic_fbm(DETAIL_SIZE, 64, 12, 3, seed=619)
    return pack_rgb(r, g, b), height_to_normal(height, 6.5), pack_rgb(ao, rough, met), height_to_normal(detail_h, 2.8)


def gen_concrete_paver_plaza(size):
    u, v = uv_grids(size)
    rows = 6
    cols = 4
    row_i = np.floor(v * rows).astype(np.int32)
    u_off = (u * cols + 0.5 * (row_i % 2)) % cols
    col_i = np.floor(u_off).astype(np.int32)
    fu = u_off - col_i
    fv = (v * rows) - row_i

    joint_u = np.clip((0.022 - np.minimum(fu, 1.0 - fu)) / 0.008, 0.0, 1.0)
    joint_v = np.clip((0.032 - np.minimum(fv, 1.0 - fv)) / 0.010, 0.0, 1.0)
    joint = np.maximum(joint_u, joint_v)

    slab_var = ((((row_i.astype(np.uint32) * np.uint32(59) + col_i.astype(np.uint32) * np.uint32(107)) * np.uint32(2654435761)) & np.uint32(0xFFFF)).astype(np.float32)) / 65535.0
    agg = periodic_fbm(size, 64, 64, 4, seed=701)
    fleck = periodic_fbm(size, 180, 180, 2, seed=709)

    val = (0.58 + 0.07 * slab_var + 0.10 * agg + 0.05 * fleck) * (1.0 - 0.45 * joint)
    r = np.clip(val * 0.96, 0.0, 1.0)
    g = np.clip(val * 0.93, 0.0, 1.0)
    b = np.clip(val * 0.87, 0.0, 1.0)

    height = (0.65 + 0.22 * agg + 0.13 * fleck) * (1.0 - joint) + 0.15 * joint
    ao = np.clip(0.95 - 0.48 * joint - 0.10 * (1.0 - agg), 0.35, 1.0)
    rough = np.clip(0.68 + 0.18 * (1.0 - agg) + 0.14 * joint, 0.52, 0.95)
    met = np.zeros_like(rough)
    detail_h = periodic_fbm(DETAIL_SIZE, 48, 48, 3, seed=719)
    return pack_rgb(r, g, b), height_to_normal(height, 4.8), pack_rgb(ao, rough, met), height_to_normal(detail_h, 3.0)


def gen_eucalyptus_bark(size):
    u, v = uv_grids(size)
    # Peeling Sydney gum ribbons (warm pale cream inner bark vs weathered grey-brown outer strips)
    peel_field = periodic_fbm(size, 6, 3, 4, seed=809)
    peel = np.clip((peel_field - 0.46) * 4.0, 0.0, 1.0)
    fibers = periodic_fbm(size, 48, 10, 4, seed=811)
    fissure = np.clip(1.0 - np.abs(periodic_fbm(size, 20, 6, 3, seed=821) - 0.5) * 14.0, 0.0, 1.0)

    # Outer fibrous grey-ochre bark
    out_r = 0.36 + 0.12 * fibers - 0.16 * fissure
    out_g = 0.32 + 0.10 * fibers - 0.14 * fissure
    out_b = 0.27 + 0.08 * fibers - 0.12 * fissure

    # Smooth pale eucalyptus inner bark
    in_r = 0.72 + 0.10 * fibers
    in_g = 0.68 + 0.09 * fibers
    in_b = 0.59 + 0.08 * fibers

    r = np.clip(out_r * (1.0 - peel) + in_r * peel, 0.0, 1.0)
    g = np.clip(out_g * (1.0 - peel) + in_g * peel, 0.0, 1.0)
    b = np.clip(out_b * (1.0 - peel) + in_b * peel, 0.0, 1.0)

    height = (0.35 + 0.55 * fibers - 0.40 * fissure) * (1.0 - 0.65 * peel) + (0.28 + 0.12 * fibers) * peel
    ao = np.clip(0.88 - 0.42 * fissure * (1.0 - peel) - 0.15 * (1.0 - fibers), 0.28, 1.0)
    rough = np.clip(0.86 - 0.24 * peel + 0.08 * fissure, 0.52, 0.96)
    met = np.zeros_like(rough)
    detail_h = periodic_fbm(DETAIL_SIZE, 40, 12, 3, seed=829)
    return pack_rgb(r, g, b), height_to_normal(height, 6.2), pack_rgb(ao, rough, met), height_to_normal(detail_h, 3.2)


def gen_gum_foliage_sss(size):
    # Compute dense leaf stamping at 1024x1024 and upsample cleanly to 2048x2048 + 2K fine grain
    work_size = min(size, 1024)
    u, v = uv_grids(work_size)
    rng = np.random.default_rng(907)
    base_noise = periodic_fbm(work_size, 16, 16, 4, seed=911)
    leaf_h = np.full((work_size, work_size), 0.18, dtype=np.float32) + 0.12 * base_noise
    leaf_r = 0.14 + 0.06 * base_noise
    leaf_g = 0.24 + 0.09 * base_noise
    leaf_b = 0.15 + 0.06 * base_noise
    leaf_ao = np.full((work_size, work_size), 0.42, dtype=np.float32)

    # Stamp 42 periodic lance-shaped gum leaves with midrib veins
    for idx in range(42):
        cx = float(rng.random())
        cy = float(rng.random())
        ang = float(rng.uniform(0.0, math.pi * 2.0))
        length = float(rng.uniform(0.11, 0.20))
        width = length * float(rng.uniform(0.22, 0.30))
        ca, sa = math.cos(ang), math.sin(ang)

        du = ((u - cx + 0.5) % 1.0) - 0.5
        dv = ((v - cy + 0.5) % 1.0) - 0.5
        lu = du * ca + dv * sa
        lv = -du * sa + dv * ca

        t = lu / length
        inside_len = np.abs(t) < 1.0
        half_w = width * np.sqrt(np.clip(1.0 - t * t, 0.0, 1.0)) * (1.0 - 0.25 * np.abs(t))
        dist_w = np.abs(lv) / np.maximum(half_w, 1e-4)
        mask = np.logical_and(inside_len, dist_w < 1.0)

        midrib = np.exp(-np.square(lv / (width * 0.14)))
        layer_h = 0.35 + 0.55 * (idx / 42.0) + 0.08 * (1.0 - dist_w) + 0.05 * midrib
        tint = float(rng.uniform(-0.04, 0.05))
        lr = 0.18 + tint * 0.7 + 0.08 * midrib
        lg = 0.33 + tint + 0.09 * midrib
        lb = 0.22 + tint * 0.8 + 0.04 * midrib

        update = np.logical_and(mask, layer_h >= leaf_h)
        leaf_h = np.where(update, layer_h, leaf_h)
        leaf_r = np.where(update, lr, leaf_r)
        leaf_g = np.where(update, lg, leaf_g)
        leaf_b = np.where(update, lb, leaf_b)
        leaf_ao = np.where(update, 0.62 + 0.36 * (idx / 42.0), leaf_ao)

    r = np.clip(_upsample_periodic_2d(leaf_r, size), 0.0, 1.0)
    g = np.clip(_upsample_periodic_2d(leaf_g, size), 0.0, 1.0)
    b = np.clip(_upsample_periodic_2d(leaf_b, size), 0.0, 1.0)
    h_full = _upsample_periodic_2d(leaf_h, size)
    ao_full = _upsample_periodic_2d(leaf_ao, size)
    rough = np.clip(0.38 + 0.14 * _upsample_periodic_2d(base_noise, size), 0.32, 0.58)
    met = np.zeros_like(rough)
    detail_h = periodic_fbm(DETAIL_SIZE, 32, 32, 3, seed=929)
    return pack_rgb(r, g, b), height_to_normal(h_full, 5.5), pack_rgb(ao_full, rough, met), height_to_normal(detail_h, 2.2)


MATERIAL_SPECS = [
    {
        'id': 'mat_hawkesbury_sandstone',
        'label': 'Hawkesbury Sandstone (Weathered Sedimentary)',
        'tilingMeters': [2.0, 2.0],
        'microDetailTiling': 8.0,
        'normalScale': 0.9,
        'shaderHint': 'triplanar-sandstone',
        'doubleSided': False,
        'sss': False,
        'generator': gen_hawkesbury_sandstone,
    },
    {
        'id': 'mat_sydney_asphalt_wet',
        'label': 'Sydney Wet Asphalt & Puddle Mask',
        'tilingMeters': [3.0, 3.0],
        'microDetailTiling': 10.0,
        'normalScale': 0.85,
        'shaderHint': 'wet-asphalt-puddle',
        'doubleSided': False,
        'sss': False,
        'generator': gen_sydney_asphalt_wet,
    },
    {
        'id': 'mat_federation_red_brick',
        'label': 'Federation Red Brick (Lower North Shore 1920s)',
        'tilingMeters': [2.0, 2.0],
        'microDetailTiling': 8.0,
        'normalScale': 1.0,
        'shaderHint': 'standard-pbr',
        'doubleSided': False,
        'sss': False,
        'generator': gen_federation_red_brick,
    },
    {
        'id': 'mat_terracotta_roof_tile',
        'label': 'Sydney Marseilles Terracotta Roof Tile',
        'tilingMeters': [1.8, 1.8],
        'microDetailTiling': 6.0,
        'normalScale': 1.0,
        'shaderHint': 'standard-pbr',
        'doubleSided': False,
        'sss': False,
        'generator': gen_terracotta_roof_tile,
    },
    {
        'id': 'mat_colorbond_corrugated',
        'label': 'Colorbond Corrugated Iron (Monument)',
        'tilingMeters': [1.5, 1.5],
        'microDetailTiling': 6.0,
        'normalScale': 1.0,
        'shaderHint': 'metallic-roof',
        'doubleSided': False,
        'sss': False,
        'generator': gen_colorbond_corrugated,
    },
    {
        'id': 'mat_canopy_timber_batten',
        'label': 'The Canopy Spotted Gum Timber Batten',
        'tilingMeters': [2.0, 2.0],
        'microDetailTiling': 8.0,
        'normalScale': 0.95,
        'shaderHint': 'standard-pbr',
        'doubleSided': False,
        'sss': False,
        'generator': gen_canopy_timber_batten,
    },
    {
        'id': 'mat_concrete_paver_plaza',
        'label': 'Lane Cove Plaza Honed Concrete Pavers',
        'tilingMeters': [2.4, 2.4],
        'microDetailTiling': 8.0,
        'normalScale': 0.85,
        'shaderHint': 'standard-pbr',
        'doubleSided': False,
        'sss': False,
        'generator': gen_concrete_paver_plaza,
    },
    {
        'id': 'mat_eucalyptus_bark',
        'label': 'Sydney Eucalyptus / Turpentine Gum Bark',
        'tilingMeters': [1.5, 2.5],
        'microDetailTiling': 8.0,
        'normalScale': 1.0,
        'shaderHint': 'standard-pbr',
        'doubleSided': False,
        'sss': False,
        'generator': gen_eucalyptus_bark,
    },
    {
        'id': 'mat_gum_foliage_sss',
        'label': 'Peppermint & Turpentine Gum Foliage (SSS)',
        'tilingMeters': [1.0, 1.0],
        'microDetailTiling': 4.0,
        'normalScale': 0.8,
        'shaderHint': 'foliage-sss',
        'doubleSided': True,
        'sss': True,
        'sssColor': '#7ea852',
        'generator': gen_gum_foliage_sss,
    },
]


def create_blender_pbr_material(mat_id, alb_path, nrm_path, orm_path, normal_scale=0.9, double_sided=False):
    alb_img = bpy.data.images.load(alb_path)
    alb_img.colorspace_settings.name = 'sRGB'
    orm_img = bpy.data.images.load(orm_path)
    orm_img.colorspace_settings.name = 'Non-Color'
    nrm_img = bpy.data.images.load(nrm_path)
    nrm_img.colorspace_settings.name = 'Non-Color'

    mat = bpy.data.materials.new(name=mat_id)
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

    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
    return mat


def add_bevelled_architectural_sample(
    name,
    size_xyz,
    loc_xyz,
    rot_xyz,
    mat,
    bevel_width=0.018,
    segments=3,
    uv_tile_meters=0.72,
):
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
    uv_layer = bm.loops.layers.uv.new('UVMap')
    scale_uv = 1.0 / max(0.1, uv_tile_meters)
    for face in bm.faces:
        n = face.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for loop in face.loops:
            co = loop.vert.co
            if az >= ax and az >= ay:
                u_val, v_val = co.x * scale_uv + 0.5, co.y * scale_uv + 0.5
            elif ay >= ax:
                u_val, v_val = co.x * scale_uv + 0.5, co.z * scale_uv + 0.5
            else:
                u_val, v_val = co.y * scale_uv + 0.5, co.z * scale_uv + 0.5
            loop[uv_layer].uv = (u_val, v_val)

    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    obj.location = Vector(loc_xyz)
    obj.rotation_euler = Euler(rot_xyz, 'XYZ')
    obj.data.materials.append(mat)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.shade_flat()
    obj.select_set(False)
    return obj


def add_sculpted_trunk_sample(name, loc_xyz, mat):
    """Organic fluted eucalyptus trunk sample built with bmesh (no raw cylinder primitive)."""
    bm = bmesh.new()
    rings = 14
    segs = 28
    height = 0.86
    base_r = 0.21
    ring_verts = []
    for r_idx in range(rings):
        t = r_idx / (rings - 1)
        z = (t - 0.5) * height
        taper = 1.0 - 0.14 * t + 0.05 * math.sin(t * math.pi * 2.0)
        row = []
        for s_idx in range(segs):
            ang = (s_idx / segs) * math.pi * 2.0
            flute = 1.0 + 0.06 * math.sin(ang * 5.0 + t * 2.2) + 0.03 * math.cos(ang * 9.0 - t * 3.1)
            rad = base_r * taper * flute
            x = math.cos(ang) * rad
            y = math.sin(ang) * rad
            row.append(bm.verts.new((x, y, z)))
        ring_verts.append(row)

    for r_idx in range(rings - 1):
        for s_idx in range(segs):
            sn = (s_idx + 1) % segs
            bm.faces.new((
                ring_verts[r_idx][s_idx],
                ring_verts[r_idx][sn],
                ring_verts[r_idx + 1][sn],
                ring_verts[r_idx + 1][s_idx],
            ))

    # Cap top and bottom with bevelled organic rings
    top_center = bm.verts.new((0.0, 0.0, height * 0.5 + 0.015))
    bot_center = bm.verts.new((0.0, 0.0, -height * 0.5 - 0.01))
    for s_idx in range(segs):
        sn = (s_idx + 1) % segs
        bm.faces.new((ring_verts[-1][s_idx], ring_verts[-1][sn], top_center))
        bm.faces.new((ring_verts[0][sn], ring_verts[0][s_idx], bot_center))

    uv_layer = bm.loops.layers.uv.new('UVMap')
    for face in bm.faces:
        for loop in face.loops:
            co = loop.vert.co
            u_val = (math.atan2(co.y, co.x) / (math.pi * 2.0)) + 0.5
            v_val = (co.z / height) + 0.5
            loop[uv_layer].uv = (u_val, v_val)

    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    obj.location = Vector(loc_xyz)
    obj.data.materials.append(mat)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.shade_smooth()
    obj.select_set(False)
    return obj


def add_foliage_canopy_sample(name, loc_xyz, mat):
    """Organic arched multi-frond eucalyptus foliage spray for Look-Dev SSS calibration."""
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new('UVMap')

    fronds = [
        (0.0, 0.0, 0.0, 0.0, 0.18, 0.0, 0.64, 0.64),
        (-0.08, -0.05, 0.08, 0.30, -0.35, 0.40, 0.56, 0.56),
        (0.09, -0.04, 0.12, -0.22, 0.42, -0.55, 0.54, 0.54),
        (0.0, 0.06, -0.04, 0.48, 0.15, 0.90, 0.58, 0.58),
    ]
    for ox, oy, oz, rx, ry, rz, sx, sy in fronds:
        rot = Euler((rx, ry, rz), 'XYZ').to_matrix().to_4x4()
        grid_n = 5
        verts = []
        for j in range(grid_n):
            row = []
            vf = j / (grid_n - 1)
            for i in range(grid_n):
                uf = i / (grid_n - 1)
                lx = (uf - 0.5) * sx
                ly = (vf - 0.5) * sy
                # Gentle natural leaf-canopy arch
                lz = -0.14 * ((uf - 0.5) ** 2 + (vf - 0.5) ** 2) * 4.0 + 0.03 * math.sin(uf * math.pi * 2.0)
                p = rot @ Vector((lx, ly, lz)) + Vector((ox, oy, oz))
                row.append((bm.verts.new(p), uf, vf))
            verts.append(row)
        for j in range(grid_n - 1):
            for i in range(grid_n - 1):
                v00, u00, w00 = verts[j][i]
                v10, u10, w10 = verts[j][i + 1]
                v11, u11, w11 = verts[j + 1][i + 1]
                v01, u01, w01 = verts[j + 1][i]
                face = bm.faces.new((v00, v10, v11, v01))
                for loop, uv in zip(face.loops, [(u00, w00), (u10, w10), (u11, w11), (u01, w01)]):
                    loop[uv_layer].uv = uv

    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    obj.location = Vector(loc_xyz)
    obj.data.materials.append(mat)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.shade_smooth()
    obj.select_set(False)
    return obj


def build_library_and_calibration_strip(strip_only=False):
    bpy.ops.wm.read_factory_settings(use_empty=True)

    manifest_materials = {}
    blender_materials = {}
    spec_export = []

    embed_tmp = os.path.join(tempfile.gettempdir(), 'cove_p1_embed_512')
    os.makedirs(embed_tmp, exist_ok=True)

    for spec in MATERIAL_SPECS:
        mat_id = spec['id']
        mat_pkg_dir = os.path.join(PKG_MATS_DIR, mat_id)
        os.makedirs(mat_pkg_dir, exist_ok=True)

        alb_pkg = os.path.join(mat_pkg_dir, 'albedo.png')
        nrm_pkg = os.path.join(mat_pkg_dir, 'normal.png')
        orm_pkg = os.path.join(mat_pkg_dir, 'orm.png')
        det_pkg = os.path.join(mat_pkg_dir, 'detail_normal.png')

        alb_emb = os.path.join(embed_tmp, f"{mat_id}_albedo.png")
        nrm_emb = os.path.join(embed_tmp, f"{mat_id}_normal.png")
        orm_emb = os.path.join(embed_tmp, f"{mat_id}_orm.png")

        if strip_only and os.path.exists(alb_emb) and os.path.exists(nrm_emb) and os.path.exists(orm_emb):
            print(f"[SOL-02] Reusing cached 512px Look-Dev maps for: {mat_id}", flush=True)
        else:
            print(f"[SOL-02] Generating 2K PBR pack: {mat_id} ...", flush=True)
            albedo_2k, normal_2k, orm_2k, detail_512 = spec['generator'](TEX_SIZE)
            write_rgb_png_fast(alb_pkg, albedo_2k)
            write_rgb_png_fast(nrm_pkg, normal_2k)
            write_rgb_png_fast(orm_pkg, orm_2k)
            write_rgb_png_fast(det_pkg, detail_512)
            write_rgb_png_fast(alb_emb, downsample_u8(albedo_2k, EMBED_SIZE))
            write_rgb_png_fast(nrm_emb, downsample_u8(normal_2k, EMBED_SIZE))
            write_rgb_png_fast(orm_emb, downsample_u8(orm_2k, EMBED_SIZE))

        blender_materials[mat_id] = create_blender_pbr_material(
            mat_id,
            alb_emb,
            nrm_emb,
            orm_emb,
            normal_scale=spec['normalScale'],
            double_sided=spec['doubleSided'],
        )

        entry = {
            'id': mat_id,
            'label': spec['label'],
            'resolution': TEX_SIZE,
            'detailResolution': DETAIL_SIZE,
            'tilingMeters': spec['tilingMeters'],
            'microDetailTiling': spec['microDetailTiling'],
            'normalScale': spec['normalScale'],
            'shaderHint': spec['shaderHint'],
            'doubleSided': spec['doubleSided'],
            'sss': spec['sss'],
            'maps': {
                'albedo': f"materials/{mat_id}/albedo.png",
                'normal': f"materials/{mat_id}/normal.png",
                'orm': f"materials/{mat_id}/orm.png",
                'detailNormal': f"materials/{mat_id}/detail_normal.png",
            },
        }
        if 'sssColor' in spec:
            entry['sssColor'] = spec['sssColor']
        manifest_materials[mat_id] = entry
        spec_export.append(entry)

    # Write packages/assets/manifest.json & assets-src/materials/materials.spec.json
    manifest_payload = {
        'schemaVersion': 1,
        'generatedBy': 'tools/blender-scripts/build_p1_pbr_material_library.py',
        'ownerMachine': 'SOL COMPUTER',
        'syncId': 'SYNC-002',
        'calibrationModel': '/assets/p1_lane_cove_material_calibration.glb',
        'materials': manifest_materials,
    }
    with open(PKG_MANIFEST, 'w', encoding='utf-8') as f:
        json.dump(manifest_payload, f, indent=2)
        f.write('\n')

    with open(os.path.join(ASSETS_SRC_DIR, 'materials.spec.json'), 'w', encoding='utf-8') as f:
        json.dump(spec_export, f, indent=2)
        f.write('\n')

    # Build the 9-material architectural Look-Dev Calibration Strip
    # Base plinth deck using Plaza Concrete Pavers + Wet Asphalt front apron (real metric UV tiling)
    add_bevelled_architectural_sample(
        'LookDev_Apron_WetAsphalt',
        (8.6, 2.2, 0.14),
        (0.0, -1.15, -0.07),
        (0.0, 0.0, 0.0),
        blender_materials['mat_sydney_asphalt_wet'],
        bevel_width=0.02,
        uv_tile_meters=3.0,
    )
    add_bevelled_architectural_sample(
        'LookDev_Plinth_PlazaDeck',
        (8.6, 1.9, 0.16),
        (0.0, 0.55, 0.04),
        (0.0, 0.0, 0.0),
        blender_materials['mat_concrete_paver_plaza'],
        bevel_width=0.018,
        uv_tile_meters=2.2,
    )

    # 9 sculpted architectural material monoliths arranged in a clean Look-Dev gallery row
    # Note: Camera is at Blender -Y looking toward +Y, so +X rotation tilts top face TOWARD camera!
    xs = [-3.6, -2.7, -1.8, -0.9, 0.0, 0.9, 1.8, 2.7, 3.6]

    # 1. Hawkesbury Sandstone Ashlar Pier
    add_bevelled_architectural_sample(
        'Sample_01_HawkesburySandstone',
        (0.70, 0.42, 0.88),
        (xs[0], 0.35, 0.56),
        (0.0, 0.0, 0.08),
        blender_materials['mat_hawkesbury_sandstone'],
    )
    # 2. Sydney Wet Asphalt Tilted Inspection Slab (tilted toward camera + grounded)
    add_bevelled_architectural_sample(
        'Sample_02_SydneyWetAsphalt',
        (0.72, 0.78, 0.16),
        (xs[1], 0.35, 0.40),
        (0.85, 0.0, 0.04),
        blender_materials['mat_sydney_asphalt_wet'],
        uv_tile_meters=1.1,
    )
    # 3. Federation Red Brick Wall Section
    add_bevelled_architectural_sample(
        'Sample_03_FederationRedBrick',
        (0.70, 0.36, 0.92),
        (xs[2], 0.35, 0.58),
        (0.0, 0.0, 0.03),
        blender_materials['mat_federation_red_brick'],
    )
    # 4. Sydney Marseilles Terracotta Pitched Roof Sample (tilted toward camera + grounded)
    add_bevelled_architectural_sample(
        'Sample_04_TerracottaRoofTile',
        (0.72, 0.84, 0.14),
        (xs[3], 0.35, 0.44),
        (0.88, 0.0, 0.02),
        blender_materials['mat_terracotta_roof_tile'],
    )
    # 5. Colorbond Corrugated Iron Pitched Awning Sample (tilted toward camera + grounded)
    add_bevelled_architectural_sample(
        'Sample_05_ColorbondCorrugated',
        (0.72, 0.84, 0.10),
        (xs[4], 0.35, 0.44),
        (0.88, 0.0, 0.0),
        blender_materials['mat_colorbond_corrugated'],
    )
    # 6. The Canopy Spotted Gum Timber Batten Screen
    add_bevelled_architectural_sample(
        'Sample_06_CanopyTimberBatten',
        (0.70, 0.24, 0.94),
        (xs[5], 0.35, 0.59),
        (0.0, 0.0, -0.03),
        blender_materials['mat_canopy_timber_batten'],
    )
    # 7. Lane Cove Plaza Honed Paver Monolith (tilted toward camera + grounded)
    add_bevelled_architectural_sample(
        'Sample_07_ConcretePaverPlaza',
        (0.72, 0.78, 0.16),
        (xs[6], 0.35, 0.40),
        (0.85, 0.0, -0.04),
        blender_materials['mat_concrete_paver_plaza'],
    )
    # 8. Organic Sculpted Eucalyptus Bark Trunk Section
    add_sculpted_trunk_sample(
        'Sample_08_EucalyptusBark',
        (xs[7], 0.35, 0.55),
        blender_materials['mat_eucalyptus_bark'],
    )
    # 9. Organic Arched Gum Foliage SSS Cluster seated on a sandstone planter plinth
    add_bevelled_architectural_sample(
        'Sample_09_PlanterPlinth',
        (0.58, 0.58, 0.28),
        (xs[8], 0.35, 0.26),
        (0.0, 0.0, -0.06),
        blender_materials['mat_hawkesbury_sandstone'],
    )
    add_foliage_canopy_sample(
        'Sample_09_GumFoliageSSS',
        (xs[8], 0.35, 0.56),
        blender_materials['mat_gum_foliage_sss'],
    )

    # Save master Blender library source file (use relative texture paths)
    bpy.ops.wm.save_as_mainfile(filepath=OUT_BLEND)

    # Export Look-Dev Calibration Strip .glb
    bpy.ops.export_scene.gltf(
        filepath=OUT_GLB,
        export_format='GLB',
        export_texcoords=True,
        export_normals=True,
        export_materials='EXPORT',
        export_apply=True,
    )
    print(f"[SOL-02] Saved Blender library -> {OUT_BLEND}")
    print(f"[SOL-02] Exported Look-Dev Calibration Strip -> {OUT_GLB}")
    print(f"[SOL-02] Wrote manifest -> {PKG_MANIFEST}")


if __name__ == '__main__':
    build_library_and_calibration_strip(strip_only='--strip-only' in sys.argv)
