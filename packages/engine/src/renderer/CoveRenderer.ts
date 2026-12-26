import * as THREE from 'three/webgpu';
import { mrt, normalView, output, pass, uniform, float, metalness, mix } from 'three/tsl';
import { bloom } from 'three/examples/jsm/tsl/display/BloomNode.js';
import { ao } from 'three/examples/jsm/tsl/display/GTAONode.js';
import { ssr } from 'three/examples/jsm/tsl/display/SSRNode.js';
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
    this.renderer.toneMappingExposure = 1.05;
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

    if (this.preset.enableSSR) {
      scenePass.setMRT(
        mrt({
          output,
          normal: normalView,
          metalness,
        })
      );
    } else if (this.preset.enableGTAO) {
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

    // Ground Truth Ambient Occlusion (medium & ultra)
    if (this.preset.enableGTAO) {
      const normalNode = scenePass.getTextureNode('normal');
      const aoPass = ao(depthNode, normalNode, camera);
      aoPass.resolutionScale = this.preset.tier === 'ultra' ? 0.75 : 0.5;
      aoPass.radius.value = 0.45;
      aoPass.scale.value = 1.15;
      // Blend subtle natural contact shadows so daylight sandstone stays luminous
      const aoFactor = mix(float(1.0), aoPass.getTextureNode().r, float(0.48));
      composedNode = composedNode.mul(aoFactor);
    }

    // Screen-Space Reflections (ultra — wet Sydney asphalt & metallic glints)
    if (this.preset.enableSSR) {
      const normalNode = scenePass.getTextureNode('normal');
      const metalNode = scenePass.getTextureNode('metalness');
      const ssrPass = ssr(colorNode, depthNode, normalNode, metalNode, camera);
      ssrPass.resolutionScale = 0.5;
      ssrPass.maxDistance.value = 12.0;
      ssrPass.opacity.value = 0.35;
      composedNode = composedNode.add(ssrPass.mul(0.32));
    }

    // Selective physical Bloom (highlights > 1.05 luminance)
    const bloomPass = bloom(
      colorNode,
      this.preset.tier === 'ultra' ? 0.24 : 0.16,
      0.38,
      1.05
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
