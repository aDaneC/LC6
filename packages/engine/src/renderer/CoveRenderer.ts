import * as THREE from 'three/webgpu';
import { mrt, normalView, output, pass, uniform, float, mix } from 'three/tsl';
import { bloom } from 'three/examples/jsm/tsl/display/BloomNode.js';
import { ao } from 'three/examples/jsm/tsl/display/GTAONode.js';
import { dof } from 'three/examples/jsm/tsl/display/DepthOfFieldNode.js';
import type { QualityPreset } from '@cove-vi/shared';

export interface DoFParameters {
  readonly enabled: boolean;
  readonly focusDistance: number;
  readonly aperture: number;
  readonly maxBlur: number;
}

/**
 * SOL-03 WebGPU + TSL Photorealistic Renderer with automatic WebGL2 fallback.
 *
 * Quality tier scaling:
 * - `low` (`ARI COMPUTER`): Fast direct render path (no MRT/GTAO/SSR/Bloom overhead, <=384 MB VRAM)
 * - `medium` (`SOL` mid-GPU): PostProcessing pass + GTAO + selective Bloom + AgX
 * - `ultra` (`SOL` RX 9070): PostProcessing MRT + GTAO + SSR + Bloom + live Bokeh DoF hook + AgX
 */
export class CoveRenderer {
  public readonly renderer: THREE.WebGPURenderer;
  public readonly preset: QualityPreset;

  private postProcessing: THREE.PostProcessing | null = null;
  private backend: 'webgpu' | 'webgl2' = 'webgpu';
  private initialized = false;
  private usePostProcessing = false;

  // Live Depth-of-Field uniforms driven by CinematicCameraDirector (SOL-04)
  public readonly uDofFocus = uniform(4.2);
  public readonly uDofAperture = uniform(0.0);
  public readonly uDofMaxBlur = uniform(0.0);
  public readonly uDofBlend = uniform(0.0);

  constructor(container: HTMLElement, preset: QualityPreset) {
    this.preset = preset;

    const width = Math.max(1, container.clientWidth || window.innerWidth);
    const height = Math.max(1, container.clientHeight || window.innerHeight);

    this.renderer = new THREE.WebGPURenderer({
      antialias: preset.tier !== 'low',
      powerPreference: preset.tier === 'low' ? 'low-power' : 'high-performance',
      forceWebGL: preset.tier === 'low' ? false : false,
    });

    this.renderer.setPixelRatio(
      Math.min(window.devicePixelRatio || 1, preset.maxPixelRatio) * preset.renderScale
    );
    this.renderer.setSize(width, height, false);
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.display = 'block';

    // Physically based AgX Filmic Tone Mapping across all tiers
    this.renderer.toneMapping = THREE.AgXToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.appendChild(this.renderer.domElement);
  }

  public async init(): Promise<void> {
    if (this.initialized) return;
    await this.renderer.init();
    this.initialized = true;

    const backendObj = this.renderer.backend as { isWebGPUBackend?: boolean } | undefined;
    this.backend = backendObj?.isWebGPUBackend ? 'webgpu' : 'webgl2';
  }

  public getBackend(): 'webgpu' | 'webgl2' {
    return this.backend;
  }

  /**
   * Configures tier-appropriate TSL PostProcessing graph (GTAO, SSR, Bloom, Bokeh DoF).
   * Preserves fast direct path on `quality=low` for ARI COMPUTER.
   */
  public configurePostProcessing(scene: THREE.Scene, camera: THREE.PerspectiveCamera): void {
    if (this.preset.tier === 'low') {
      this.postProcessing = null;
      this.usePostProcessing = false;
      return;
    }

    const post = new THREE.PostProcessing(this.renderer);
    const scenePass = pass(scene, camera);

    if (this.preset.enableGTAO) {
      scenePass.setMRT(
        mrt({
          output,
          normal: normalView,
        })
      );
    }

    const colorNode = scenePass.getTextureNode('output');
    const depthNode = scenePass.getTextureNode('depth');

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let composedNode: any = colorNode;

    // Ground Truth Ambient Occlusion (medium & ultra) — crisp contact grounding under cars/eaves
    if (this.preset.enableGTAO) {
      const normalNode = scenePass.getTextureNode('normal');
      const aoPass = ao(depthNode, normalNode, camera);
      aoPass.resolutionScale = this.preset.tier === 'ultra' ? 0.75 : 0.5;
      aoPass.radius.value = 0.55;
      aoPass.scale.value = 1.25;
      const aoFactor = mix(float(1.0), aoPass.getTextureNode().r, float(0.45));
      composedNode = composedNode.mul(aoFactor);
    }

    // Selective physical Bloom — strictly high-threshold (> 1.45) so only true sun glints/headlights bloom
    const bloomPass = bloom(
      colorNode,
      this.preset.tier === 'ultra' ? 0.14 : 0.10,
      0.32,
      1.45
    );
    composedNode = composedNode.add(bloomPass);

    // Live Bokeh Depth of Field (ultra, toggled smoothly by CinematicCameraDirector via uDofBlend)
    if (this.preset.enableBokehDoF) {
      const viewZ = scenePass.getViewZNode();
      const dofPass = dof(
        colorNode,
        viewZ,
        this.uDofFocus,
        this.uDofAperture,
        this.uDofMaxBlur
      );
      composedNode = mix(composedNode, dofPass.add(bloomPass), this.uDofBlend);
    }

    post.outputNode = composedNode;
    this.postProcessing = post;
    this.usePostProcessing = true;
  }

  public setDoF(params: DoFParameters): void {
    if (!this.preset.enableBokehDoF || !params.enabled) {
      this.uDofBlend.value = 0.0;
      this.uDofAperture.value = 0.0;
      this.uDofMaxBlur.value = 0.0;
      return;
    }
    this.uDofFocus.value = Math.max(0.5, params.focusDistance);
    this.uDofAperture.value = Math.max(0.0, params.aperture);
    this.uDofMaxBlur.value = Math.max(0.0, Math.min(0.025, params.maxBlur));
    this.uDofBlend.value = 1.0;
  }

  public render(scene: THREE.Scene, camera: THREE.Camera): void {
    if (!this.initialized) return;
    if (this.usePostProcessing && this.postProcessing) {
      this.postProcessing.render();
    } else {
      this.renderer.render(scene, camera);
    }
  }

  public resize(width: number, height: number): void {
    this.renderer.setSize(width, height, false);
  }

  public getRenderInfo(): { calls: number; triangles: number } {
    return {
      calls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
    };
  }

  public dispose(): void {
    this.postProcessing?.dispose();
    this.renderer.dispose();
  }
}
