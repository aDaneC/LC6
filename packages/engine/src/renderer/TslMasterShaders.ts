import * as THREE from 'three/webgpu';
import {
  color,
  dot,
  float,
  fract,
  mix,
  normalWorld,
  positionLocal,
  positionWorld,
  sin,
  smoothstep,
  texture,
  time,
  uniform,
  uv,
  vec2,
  vec3,
} from 'three/tsl';

export interface TslSurfaceUniforms {
  readonly uWetness: ReturnType<typeof uniform<number>>;
  readonly uRainRipples: ReturnType<typeof uniform<number>>;
  readonly uWindStrength: ReturnType<typeof uniform<number>>;
  readonly uNightWindowGlow: ReturnType<typeof uniform<number>>;
}

export function createTslSurfaceUniforms(): TslSurfaceUniforms {
  return {
    uWetness: uniform(0.28),
    uRainRipples: uniform(0.0),
    uWindStrength: uniform(0.25),
    uNightWindowGlow: uniform(0.0),
  };
}

/**
 * Upgrades loaded glTF MeshStandardMaterials into TSL-enhanced NodeMaterials
 * matching Lane Cove's signature surfaces (wet asphalt puddles, triplanar
 * Hawkesbury sandstone strata, eucalyptus foliage wind/SSS).
 */
export function upgradeMaterialWithTSL(
  source: THREE.Material,
  uniforms: TslSurfaceUniforms,
  enableAdvancedTSL: boolean
): THREE.Material {
  if (!enableAdvancedTSL) return source;
  if (!(source instanceof THREE.MeshStandardMaterial)) return source;

  const matName = (source.name || '').toLowerCase();

  // 1. Sydney Wet Asphalt + Dynamic Puddles & Rain Ripples
  if (matName.includes('asphalt')) {
    const nodeMat = new THREE.MeshPhysicalNodeMaterial();
    nodeMat.name = `${source.name}_TSL_WetAsphalt`;
    nodeMat.map = source.map;
    nodeMat.normalMap = source.normalMap;
    nodeMat.normalScale = source.normalScale.clone();
    nodeMat.roughnessMap = source.roughnessMap;
    nodeMat.metalnessMap = source.metalnessMap;
    nodeMat.aoMap = source.aoMap;
    nodeMat.roughness = source.roughness;
    nodeMat.metalness = source.metalness;
    nodeMat.clearcoat = 0.0;

    // World-space organic puddle mask modulated by uWetness
    const wp = positionWorld.xz.mul(0.55);
    const waveA = sin(wp.x.mul(1.7).add(wp.y.mul(1.1))).mul(0.5).add(0.5);
    const waveB = sin(wp.x.mul(-2.3).add(wp.y.mul(2.6))).mul(0.5).add(0.5);
    const puddleField = waveA.mul(0.55).add(waveB.mul(0.45));
    const puddleMask = smoothstep(
      float(0.76).sub(uniforms.uWetness.mul(0.46)),
      float(0.92).sub(uniforms.uWetness.mul(0.32)),
      puddleField
    ).mul(smoothstep(float(0.55), float(0.95), normalWorld.y));

    // Animated raindrop ripple ring shimmer inside puddles during rain
    const cell = fract(positionWorld.xz.mul(2.4)).sub(0.5);
    const dist = cell.length();
    const ripplePhase = fract(time.mul(1.6).add(waveA.mul(3.14)));
    const rippleRing = smoothstep(float(0.06), float(0.0), dist.sub(ripplePhase.mul(0.45)).abs())
      .mul(float(1.0).sub(ripplePhase))
      .mul(puddleMask)
      .mul(uniforms.uRainRipples);

    if (source.map) {
      const baseTex = texture(source.map, uv());
      // Wet asphalt darkens due to reduced subsurface scatter in water film
      const wetDarken = float(1.0).sub(uniforms.uWetness.mul(0.26)).sub(puddleMask.mul(0.24));
      nodeMat.colorNode = baseTex.rgb.mul(wetDarken).add(vec3(0.08, 0.10, 0.13).mul(rippleRing));
    }

    if (source.roughnessMap) {
      const ormRough = texture(source.roughnessMap, uv()).g;
      const dryWetRough = ormRough.mul(float(1.0).sub(uniforms.uWetness.mul(0.25)));
      nodeMat.roughnessNode = mix(dryWetRough, float(0.05), puddleMask.mul(0.92)).clamp(0.04, 0.95);
    } else {
      nodeMat.roughnessNode = mix(float(0.84), float(0.06), puddleMask).clamp(0.05, 0.95);
    }

    nodeMat.clearcoatNode = puddleMask.mul(0.85).add(uniforms.uWetness.mul(0.25)).clamp(0.0, 1.0);
    nodeMat.clearcoatRoughnessNode = mix(float(0.28), float(0.04), puddleMask);
    return nodeMat;
  }

  // 2. Hawkesbury Sandstone — World-Space Sedimentary Stratification & Wet Darkening
  if (matName.includes('sandstone')) {
    const nodeMat = new THREE.MeshStandardNodeMaterial();
    nodeMat.name = `${source.name}_TSL_Sandstone`;
    nodeMat.map = source.map;
    nodeMat.normalMap = source.normalMap;
    nodeMat.normalScale = source.normalScale.clone();
    nodeMat.roughnessMap = source.roughnessMap;
    nodeMat.aoMap = source.aoMap;
    nodeMat.roughness = source.roughness;
    nodeMat.metalness = 0.0;

    // Subtle world-space horizontal Sydney Hawkesbury sedimentary veining
    const strataWave = sin(
      positionWorld.y.mul(11.5).add(sin(positionWorld.x.mul(2.1).add(positionWorld.z.mul(1.8))).mul(1.4))
    )
      .mul(0.5)
      .add(0.5);
    const strataTint = mix(vec3(0.92, 0.87, 0.80), vec3(1.04, 0.99, 0.92), strataWave);
    const rainDarken = float(1.0).sub(uniforms.uWetness.mul(0.18).mul(smoothstep(float(0.1), float(0.9), normalWorld.y)));

    if (source.map) {
      nodeMat.colorNode = texture(source.map, uv()).rgb.mul(strataTint).mul(rainDarken);
    }
    if (source.roughnessMap) {
      nodeMat.roughnessNode = texture(source.roughnessMap, uv())
        .g.mul(float(1.0).sub(uniforms.uWetness.mul(0.28)))
        .clamp(0.28, 0.96);
    }
    return nodeMat;
  }

  // 3. Eucalyptus & Peppermint Gum Foliage — Wind Gust Sway + Sunlit SSS Tint
  if (matName.includes('foliage')) {
    const nodeMat = new THREE.MeshStandardNodeMaterial();
    nodeMat.name = `${source.name}_TSL_FoliageSSS`;
    nodeMat.map = source.map;
    nodeMat.normalMap = source.normalMap;
    nodeMat.normalScale = source.normalScale.clone();
    nodeMat.roughnessMap = source.roughnessMap;
    nodeMat.side = THREE.DoubleSide;
    nodeMat.roughness = 0.82;
    nodeMat.metalness = 0.0;
    nodeMat.roughnessNode = float(0.82);

    // Gentle Sydney harbour breeze vertex sway
    const gust = sin(time.mul(2.2).add(positionWorld.x.mul(3.5)).add(positionWorld.z.mul(2.8)))
      .mul(0.018)
      .mul(uniforms.uWindStrength);
    nodeMat.positionNode = positionLocal.add(vec3(gust, gust.mul(0.35), gust.mul(0.6)));

    if (source.map) {
      const baseLeaf = texture(source.map, uv()).rgb;
      // Subtle translucent olive-gold SSS glow on sunlit upward/angled fronds
      const sssGlow = color('#7ea852').mul(smoothstep(float(-0.2), float(0.8), normalWorld.y)).mul(0.16);
      nodeMat.colorNode = baseLeaf.add(sssGlow);
    }
    return nodeMat;
  }

  return source;
}

/**
 * TSL Interior Parallax Window Material for Lane Cove shopfronts & Dorritt St homes:
 * Projects a depth-offset virtual lit interior room behind reflective glass without
 * rendering hidden room geometry.
 */
export function createInteriorParallaxWindowMaterial(
  uniforms: TslSurfaceUniforms,
  roomTint = '#ffcf92'
): THREE.MeshPhysicalNodeMaterial {
  const mat = new THREE.MeshPhysicalNodeMaterial();
  mat.name = 'LaneCove_TSL_InteriorParallaxGlass';
  mat.roughness = 0.08;
  mat.metalness = 0.12;
  mat.clearcoat = 1.0;
  mat.clearcoatRoughness = 0.06;

  // Virtual interior ceiling/wall gradient using world-space depth hint
  const roomUv = uv().mul(vec2(2.0, 2.0)).fract();
  const warmRoom = color(roomTint).mul(smoothstep(float(0.05), float(0.95), roomUv.y).mul(0.7).add(0.3));
  const venetian = sin(roomUv.y.mul(28.0)).mul(0.08).add(0.92);
  const glassBase = color('#1d2c3a');

  mat.colorNode = mix(glassBase, warmRoom.mul(venetian), uniforms.uNightWindowGlow.mul(0.75).add(0.18));
  mat.emissiveNode = warmRoom.mul(venetian).mul(uniforms.uNightWindowGlow.mul(1.35));
  return mat;
}

/**
 * Multi-layer metallic clearcoat car paint TSL material ready for Phase 4 hero vehicles.
 */
export function createCarClearcoatMaterial(paintHex: string, metallic = 0.78): THREE.MeshPhysicalNodeMaterial {
  const mat = new THREE.MeshPhysicalNodeMaterial();
  mat.name = `LaneCove_TSL_CarPaint_${paintHex}`;
  mat.metalness = metallic;
  mat.roughness = 0.24;
  mat.clearcoat = 1.0;
  mat.clearcoatRoughness = 0.05;

  // Subtle fresnel metallic flake shift
  const fresnel = float(1.0).sub(dot(normalWorld, vec3(0.0, 1.0, 0.0)).abs()).pow(2.5);
  mat.colorNode = mix(color(paintHex), color(paintHex).mul(1.22), fresnel.mul(0.35));
  return mat;
}
