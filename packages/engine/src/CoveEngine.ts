import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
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

  private readonly container: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly gltfLoader = new GLTFLoader();
  private readonly qaMode: boolean;
  private readonly currentAddress: string;
  private shaderErrors = 0;
  private lastFrameMs = 16.6;
  private lastTime = performance.now();
  private rafId = 0;
  private disposed = false;

  constructor(options: CoveEngineOptions) {
    this.container = options.container;
    this.preset = QUALITY_PRESETS[options.qualityTier];
    this.qaMode = options.qaMode;
    this.currentAddress = options.currentAddress;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#c7ddf2');
    this.scene.fog = new THREE.FogExp2('#c9dced', 0.014);

    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);

    this.director = new CinematicCameraDirector(width / height);

    // Phase 0 renderer: WebGL2 PBR + AgX Filmic baseline (SOL upgrades to WebGPURenderer + TSL in Phase 2)
    this.renderer = new THREE.WebGLRenderer({
      antialias: this.preset.tier !== 'low',
      powerPreference: this.preset.tier === 'low' ? 'low-power' : 'high-performance',
    });
    this.renderer.setPixelRatio(
      Math.min(window.devicePixelRatio || 1, this.preset.maxPixelRatio) *
        this.preset.renderScale
    );
    this.renderer.setSize(width, height, false);
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.display = 'block';
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.container.appendChild(this.renderer.domElement);

    // Physically based IBL environment map for realistic PBR sandstone, wet asphalt & metal reflections
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.85;
    pmrem.dispose();

    this.setupSydneyLighting();

    window.addEventListener('resize', this.handleResize);
  }

  private setupSydneyLighting(): void {
    // Crisp Sydney Lower North Shore morning/midday solar light
    const sun = new THREE.DirectionalLight('#fff4df', 3.1);
    sun.position.set(10, 14, 8);
    sun.castShadow = true;
    sun.shadow.mapSize.set(this.preset.shadowMapSize, this.preset.shadowMapSize);
    sun.shadow.camera.near = 0.5;
    sun.shadow.camera.far = 40;
    sun.shadow.camera.left = -6;
    sun.shadow.camera.right = 6;
    sun.shadow.camera.top = 6;
    sun.shadow.camera.bottom = -6;
    sun.shadow.bias = -0.0005;
    this.scene.add(sun);

    const skyBounce = new THREE.HemisphereLight('#9ec7f5', '#876d55', 1.15);
    this.scene.add(skyBounce);

    const rimWarm = new THREE.DirectionalLight('#ffd7a8', 0.55);
    rimWarm.position.set(-8, 4, -7);
    this.scene.add(rimWarm);
  }

  public async loadCustomModel(url: string): Promise<THREE.Group> {
    const gltf = await this.gltfLoader.loadAsync(url);
    gltf.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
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
    const info = this.renderer.info;
    return {
      fps: Number((1000 / Math.max(1, this.lastFrameMs)).toFixed(1)),
      frameTimeMs: Number(this.lastFrameMs.toFixed(2)),
      drawCalls: info.render.calls,
      triangles: info.render.triangles,
      qualityTier: this.preset.tier,
      rendererBackend: 'webgl2',
      cameraMode: this.director.getMode(),
      currentAddress: this.currentAddress,
      shaderErrors: this.shaderErrors,
    };
  }

  public applyCheckpoint(cp: CameraCheckpoint): void {
    this.director.applyCheckpoint(cp);
  }

  public renderWarmupFrames(count = 5): void {
    for (let i = 0; i < count; i += 1) {
      this.renderer.render(this.scene, this.director.camera);
    }
  }

  public start(): void {
    const tick = (now: number) => {
      if (this.disposed) return;
      const dtMs = Math.max(1, now - this.lastTime);
      this.lastTime = now;
      this.lastFrameMs = this.lastFrameMs * 0.85 + dtMs * 0.15;

      this.director.update(dtMs / 1000, this.qaMode);
      this.renderer.render(this.scene, this.director.camera);

      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private readonly handleResize = (): void => {
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.director.resize(width, height);
    this.renderer.setSize(width, height, false);
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    this.renderer.dispose();
  }
}
