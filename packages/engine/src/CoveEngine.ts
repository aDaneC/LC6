import * as THREE from 'three/webgpu';
import { color, dot, float, mix, normalize, positionLocal, pow, smoothstep } from 'three/tsl';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  QUALITY_PRESETS,
  type CameraCheckpoint,
  type GameMetrics,
  type QualityPreset,
  type QualityTier,
  type ScenePrimitiveAudit,
} from '@cove-vi/shared';
import { CinematicCameraDirector } from './camera/CinematicCameraDirector.js';
import {
  CoveRenderer,
  SydneyAtmosphere,
  createTslSurfaceUniforms,
  upgradeMaterialWithTSL,
  type DoFParameters,
  type SydneyAtmosphereState,
  type TslSurfaceUniforms,
} from './renderer/index.js';

const BANNED_GEOMETRY_TYPES = new Set([
  'BoxGeometry',
  'SphereGeometry',
  'CylinderGeometry',
  'ConeGeometry',
  'TorusGeometry',
  'DodecahedronGeometry',
  'IcosahedronGeometry',
  'OctahedronGeometry',
  'TetrahedronGeometry',
]);

export interface CoveEngineOptions {
  readonly container: HTMLElement;
  readonly qualityTier: QualityTier;
  readonly qaMode: boolean;
  readonly currentAddress: string;
}

export class CoveEngine {
  public readonly scene: THREE.Scene;
  public readonly director: CinematicCameraDirector;
  public readonly preset: QualityPreset;
  public readonly atmosphere: SydneyAtmosphere;
  public readonly tslUniforms: TslSurfaceUniforms;

  private readonly container: HTMLElement;
  private readonly coveRenderer: CoveRenderer;
  private readonly gltfLoader = new GLTFLoader();
  private readonly qaMode: boolean;
  private readonly currentAddress: string;
  private shaderErrors = 0;
  private lastFrameMs = 16.6;
  private lastTime = performance.now();
  private rafId = 0;
  private disposed = false;
  private initialized = false;
  private onFrameUpdate: ((dtSeconds: number) => void) | null = null;

  constructor(options: CoveEngineOptions) {
    this.container = options.container;
    this.preset = QUALITY_PRESETS[options.qualityTier];
    this.qaMode = options.qaMode;
    this.currentAddress = options.currentAddress;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#c7ddf2');

    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);

    this.director = new CinematicCameraDirector(width / height);
    this.coveRenderer = new CoveRenderer(this.container, this.preset);
    this.tslUniforms = createTslSurfaceUniforms();
    this.atmosphere = new SydneyAtmosphere(this.scene, this.preset);

    window.addEventListener('resize', this.handleResize);
  }

  /**
   * Initializes the WebGPU (or automatic WebGL2 fallback) backend, PMREM IBL
   * reflections, and tier-scaled TSL PostProcessing graph (GTAO, SSR, Bloom, DoF).
   */
  public async init(): Promise<void> {
    if (this.initialized) return;
    await this.coveRenderer.init();

    // Genuine Sydney Outdoor Sky/Horizon/Eucalyptus PMREM IBL (no white fluorescent studio box!)
    const pmrem = new THREE.PMREMGenerator(this.coveRenderer.renderer);
    const envScene = new THREE.Scene();
    const envGeo = new THREE.SphereGeometry(20, 24, 16); // @allow-primitive: sky
    const envMat = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide });
    const envDir = normalize(positionLocal);
    const skyMix = pow(smoothstep(float(-0.05), float(0.75), envDir.y), float(0.65));
    const upper = mix(color('#a8cff0'), color('#1e57a8'), skyMix);
    const ground = mix(color('#2d3a24'), color('#5b6a48'), smoothstep(float(-0.6), float(0.0), envDir.y));
    const baseEnv = mix(ground, upper, smoothstep(float(-0.04), float(0.06), envDir.y));
    const sunGlint = pow(dot(envDir, normalize(color('#99b870').xyz)).max(0.0), float(32.0)).mul(0.8);
    envMat.colorNode = baseEnv.add(color('#fff0d2').mul(sunGlint));
    const envMesh = new THREE.Mesh(envGeo, envMat);
    envMesh.userData.allowPrimitive = 'sky';
    envScene.add(envMesh);

    const envTex = pmrem.fromScene(envScene, 0.04).texture;
    this.scene.environment = envTex;
    this.scene.environmentIntensity = this.preset.tier === 'low' ? 0.62 : 0.72;
    envGeo.dispose();
    envMat.dispose();
    pmrem.dispose();

    this.coveRenderer.configurePostProcessing(this.scene, this.director.camera);
    this.initialized = true;
  }

  public setEnvironment(state: SydneyAtmosphereState): void {
    this.atmosphere.apply(state, this.scene);
    const isRain = state.weather === 'rain';
    const isDuskNight = state.timeOfDay < 6.2 || state.timeOfDay > 18.2;
    this.tslUniforms.uWetness.value = isRain ? 0.95 : state.weather === 'overcast' ? 0.45 : 0.28;
    this.tslUniforms.uRainRipples.value = isRain ? 1.0 : 0.0;
    this.tslUniforms.uWindStrength.value = isRain ? 1.65 : 0.35;
    this.tslUniforms.uNightWindowGlow.value = isDuskNight ? 1.0 : 0.0;
  }

  public setDoF(params: DoFParameters): void {
    this.coveRenderer.setDoF(params);
  }

  public async loadCustomModel(url: string): Promise<THREE.Group> {
    const gltf = await this.gltfLoader.loadAsync(url);
    const enableTSL = this.preset.tier !== 'low';

    gltf.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;

        if (Array.isArray(obj.material)) {
          obj.material = obj.material.map((m) =>
            upgradeMaterialWithTSL(m, this.tslUniforms, enableTSL)
          );
        } else if (obj.material) {
          obj.material = upgradeMaterialWithTSL(
            obj.material,
            this.tslUniforms,
            enableTSL
          );
        }
      }
    });
    this.scene.add(gltf.scene);
    return gltf.scene;
  }

  public auditScenePrimitives(): ScenePrimitiveAudit {
    let totalMeshes = 0;
    const violations: string[] = [];

    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        // Skip explicitly tagged engine sky dome / particle VFX primitives
        if (obj.userData?.allowPrimitive === 'sky' || obj.userData?.allowPrimitive === 'vfx') {
          return;
        }
        totalMeshes += 1;
        const geomType = obj.geometry?.type ?? 'Unknown';
        if (BANNED_GEOMETRY_TYPES.has(geomType)) {
          violations.push(`${obj.name || 'unnamed'} uses banned ${geomType}`);
        }
      }
    });

    return {
      totalMeshes,
      bannedPrimitivesFound: violations.length,
      violations,
    };
  }

  public getMetrics(): GameMetrics {
    const info = this.coveRenderer.getRenderInfo();
    return {
      fps: Number((1000 / Math.max(1, this.lastFrameMs)).toFixed(1)),
      frameTimeMs: Number(this.lastFrameMs.toFixed(2)),
      drawCalls: info.calls,
      triangles: info.triangles,
      qualityTier: this.preset.tier,
      rendererBackend: this.coveRenderer.getBackend(),
      cameraMode: this.director.getMode(),
      currentAddress: this.currentAddress,
      shaderErrors: this.shaderErrors,
    };
  }

  public applyCheckpoint(
    cp: CameraCheckpoint,
    options?: {
      readonly rig?: import('./camera/CinematicCameraDirector.js').CinematicShotRig;
      readonly enableDoF?: boolean;
      readonly focalLengthMm?: number;
      readonly fStop?: number;
    }
  ): void {
    this.director.applyCheckpoint(cp, options);
    this.setEnvironment({ timeOfDay: cp.timeOfDay, weather: cp.weather });
    this.coveRenderer.setDoF(this.director.getDoFParameters());
  }

  public renderWarmupFrames(count = 5): void {
    if (!this.initialized) return;
    this.coveRenderer.setDoF(this.director.getDoFParameters());
    for (let i = 0; i < count; i += 1) {
      this.coveRenderer.render(this.scene, this.director.camera);
    }
    // Measure steady-state post-compile frame time cleanly
    const t0 = performance.now();
    this.coveRenderer.render(this.scene, this.director.camera);
    const steadyMs = Math.max(1, performance.now() - t0);
    this.lastFrameMs = steadyMs;
    this.lastTime = performance.now();
  }

  public setFrameCallback(cb: ((dtSeconds: number) => void) | null): void {
    this.onFrameUpdate = cb;
  }

  public start(): void {
    const tick = (now: number) => {
      if (this.disposed) return;
      const dtMs = Math.max(1, now - this.lastTime);
      this.lastTime = now;
      this.lastFrameMs = this.lastFrameMs * 0.85 + dtMs * 0.15;

      const dtSeconds = Math.min(0.05, dtMs / 1000);
      if (this.onFrameUpdate) {
        // Playable mode: frame callback drives camera director once with live player/vehicle motion
        this.onFrameUpdate(dtSeconds);
      } else {
        this.director.update(dtSeconds, this.qaMode);
      }
      this.coveRenderer.setDoF(this.director.getDoFParameters());
      this.coveRenderer.render(this.scene, this.director.camera);

      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private readonly handleResize = (): void => {
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.director.resize(width, height);
    this.coveRenderer.resize(width, height);
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    this.atmosphere.dispose();
    this.coveRenderer.dispose();
  }
}
