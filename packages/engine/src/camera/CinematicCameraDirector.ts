import * as THREE from 'three/webgpu';
import type { CameraCheckpoint, CameraMode } from '@cove-vi/shared';

export class CinematicCameraDirector {
  public readonly camera: THREE.PerspectiveCamera;
  private mode: CameraMode = 'cinematic-auto';
  private orbitAngle = 0.65;
  private readonly target = new THREE.Vector3(0, 0.72, 0);

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(42, aspect, 0.08, 600);
    this.camera.position.set(2.9, 1.45, 3.2);
    this.camera.lookAt(this.target);
  }

  public getMode(): CameraMode {
    return this.mode;
  }

  public setMode(mode: CameraMode): void {
    this.mode = mode;
    if (mode === 'first-person') {
      this.camera.fov = 62;
    } else if (mode === 'cinematic-auto') {
      this.camera.fov = 38;
    } else {
      this.camera.fov = 48;
    }
    this.camera.updateProjectionMatrix();
  }

  public cycleMode(): CameraMode {
    const order: CameraMode[] = ['cinematic-auto', 'third-person', 'first-person'];
    const idx = order.indexOf(this.mode);
    const next = order[(idx + 1) % order.length] ?? 'cinematic-auto';
    this.setMode(next);
    return next;
  }

  public applyCheckpoint(cp: CameraCheckpoint): void {
    this.mode = 'qa-locked';
    this.camera.fov = cp.fov;
    this.camera.position.set(cp.position[0], cp.position[1], cp.position[2]);
    this.target.set(cp.target[0], cp.target[1], cp.target[2]);
    this.camera.lookAt(this.target);
    this.camera.updateProjectionMatrix();
  }

  public resize(width: number, height: number): void {
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
  }

  public update(dtSeconds: number, deterministicFrozen: boolean): void {
    if (this.mode === 'qa-locked' || deterministicFrozen) {
      this.camera.lookAt(this.target);
      return;
    }

    this.orbitAngle += dtSeconds * (this.mode === 'cinematic-auto' ? 0.16 : 0.05);

    if (this.mode === 'cinematic-auto') {
      // Smooth low-angle telephoto dolly inspired by GTA 6 cinematic mode
      const radius = 3.6;
      this.camera.position.set(
        Math.cos(this.orbitAngle) * radius,
        1.15 + Math.sin(this.orbitAngle * 0.7) * 0.28,
        Math.sin(this.orbitAngle) * radius
      );
      this.camera.lookAt(this.target);
    } else if (this.mode === 'third-person') {
      this.camera.position.set(2.8, 1.75, 3.1);
      this.camera.lookAt(this.target);
    } else if (this.mode === 'first-person') {
      this.camera.position.set(0.0, 1.65, 2.2);
      this.camera.lookAt(0, 1.05, 0);
    }
  }
}
