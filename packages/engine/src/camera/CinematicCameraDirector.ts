import * as THREE from 'three/webgpu';
import type { CameraCheckpoint, CameraMode } from '@cove-vi/shared';
import type { DoFParameters } from '../renderer/CoveRenderer.js';

export type ThirdPersonFraming = 'close' | 'standard' | 'wide';

export type CinematicShotRig =
  | 'low-kerbside-track'
  | 'telephoto-bokeh'
  | 'wheel-arch-chase'
  | 'aerial-crane-glide';

export interface PhotoModeSettings {
  focalLengthMm: number; // 24mm..135mm full-frame equivalent
  fStop: number; // f/1.4..f/16
  focusDistance: number; // meters
  autoFocus: boolean;
  yawRad: number;
  pitchRad: number;
  distance: number;
  ruleOfThirds: boolean;
}

export interface CameraMotionInput {
  readonly subjectPosition?: THREE.Vector3;
  readonly subjectVelocity?: THREE.Vector3;
  readonly subjectForward?: THREE.Vector3;
  readonly subjectYawRad?: number;
  readonly isDriving?: boolean;
  readonly sampleGroundY?: (x: number, z: number) => number;
  readonly walkCadence?: number; // 0..1 when walking/jogging
}

const FULL_FRAME_SENSOR_HEIGHT_MM = 24.0;

/** Converts a 35mm full-frame focal length (mm) to vertical camera FOV (degrees). */
export function focalLengthToVerticalFov(focalLengthMm: number): number {
  const clamped = Math.max(16, Math.min(200, focalLengthMm));
  const rad = 2 * Math.atan(FULL_FRAME_SENSOR_HEIGHT_MM / (2 * clamped));
  return (rad * 180) / Math.PI;
}

/**
 * Computes physically motivated TSL Depth-of-Field parameters from focal length & f-stop.
 */
export function computeOpticalDoF(
  focalLengthMm: number,
  fStop: number,
  focusDistance: number,
  enabled: boolean
): DoFParameters {
  if (!enabled || fStop >= 11) {
    return { enabled: false, focusDistance, aperture: 0, maxBlur: 0 };
  }
  const telephotoBoost = Math.max(0.5, focalLengthMm / 50.0);
  const aperture = (0.00028 * telephotoBoost) / Math.max(1.2, fStop);
  const maxBlur = Math.min(0.014, (0.011 * telephotoBoost) / Math.max(1.4, fStop * 0.72));
  return {
    enabled: true,
    focusDistance: Math.max(0.8, focusDistance),
    aperture,
    maxBlur,
  };
}

const RIG_ORDER: readonly CinematicShotRig[] = [
  'low-kerbside-track',
  'telephoto-bokeh',
  'wheel-arch-chase',
  'aerial-crane-glide',
];

/**
 * SOL-04 Director-Grade Cinematic Camera & Bokeh DoF System.
 *
 * Modes:
 * - `third-person`: Spring-damped dynamic orbit (close/standard/wide) + corner look-ahead + speed FOV
 * - `first-person`: Eye-level immersive view with subtle walking cadence head-bob
 * - `cinematic-auto`: GTA 6 Auto-Director cycling low-angle kerbside tracking, 85-135mm telephoto
 *   bokeh compression, wheel-arch chase rig, and sweeping aerial crane glides
 * - Photo Mode (`photoModeActive`): Full-frame 24-135mm lens + f/1.4-f/16 bokeh DoF + free orbit
 */
export class CinematicCameraDirector {
  public readonly camera: THREE.PerspectiveCamera;

  private mode: CameraMode = 'cinematic-auto';
  private framing: ThirdPersonFraming = 'standard';
  private activeRig: CinematicShotRig = 'telephoto-bokeh';
  private photoModeActive = false;

  private orbitAngle = 0.65;
  private lookYawRad = 1.45; // Direction camera looks toward (+sin(yaw), +cos(yaw))
  private lookPitchRad = 0.22; // Elevation angle above horizon (rad)
  private userDistanceScale = 1.0;
  private manualLookCooldown = 0;
  private rigElapsed = 0;
  private elapsed = 0;
  private readonly rigDurationSeconds = 7.5;

  private readonly target = new THREE.Vector3(0, 0.72, 0);
  private readonly desiredPos = new THREE.Vector3(2.9, 1.45, 3.2);
  private readonly desiredTarget = new THREE.Vector3(0, 0.72, 0);
  private readonly currentLook = new THREE.Vector3(0, 0.72, 0);
  private desiredFov = 42;

  private activeDoF: DoFParameters = {
    enabled: false,
    focusDistance: 4.0,
    aperture: 0,
    maxBlur: 0,
  };

  private readonly photoSettings: PhotoModeSettings = {
    focalLengthMm: 85,
    fStop: 2.0,
    focusDistance: 4.2,
    autoFocus: true,
    yawRad: 0.72,
    pitchRad: 0.24,
    distance: 4.4,
    ruleOfThirds: true,
  };

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(42, aspect, 0.12, 3600);
    this.camera.position.copy(this.desiredPos);
    this.camera.lookAt(this.target);
    this.currentLook.copy(this.target);
  }

  public getMode(): CameraMode {
    return this.mode;
  }

  public getActiveRig(): CinematicShotRig {
    return this.activeRig;
  }

  public isPhotoModeActive(): boolean {
    return this.photoModeActive;
  }

  public getPhotoModeSettings(): Readonly<PhotoModeSettings> {
    return this.photoSettings;
  }

  public getDoFParameters(): DoFParameters {
    return this.activeDoF;
  }

  public setThirdPersonFraming(framing: ThirdPersonFraming): void {
    this.framing = framing;
  }

  public getLookYaw(): number {
    return this.lookYawRad;
  }

  /** Applies mouse movement (pixels) to smoothly rotate third-person / first-person / photo camera. */
  public addLookDelta(dxPixels: number, dyPixels: number, sensitivity = 0.0032): void {
    if (this.photoModeActive) {
      this.photoSettings.yawRad -= dxPixels * sensitivity;
      this.photoSettings.pitchRad = THREE.MathUtils.clamp(
        this.photoSettings.pitchRad + dyPixels * sensitivity,
        -0.35,
        1.15
      );
      return;
    }
    this.lookYawRad -= dxPixels * sensitivity;
    const minPitch = this.mode === 'first-person' ? -0.95 : -0.18;
    const maxPitch = this.mode === 'first-person' ? 0.95 : 1.05;
    this.lookPitchRad = THREE.MathUtils.clamp(
      this.lookPitchRad + dyPixels * sensitivity,
      minPitch,
      maxPitch
    );
    this.manualLookCooldown = 2.4;
  }

  /** Zooms third-person or photo mode camera distance via scroll wheel. */
  public addZoomDelta(deltaY: number): void {
    if (this.photoModeActive) {
      this.photoSettings.distance = THREE.MathUtils.clamp(
        this.photoSettings.distance + deltaY * 0.004,
        1.4,
        18.0
      );
      return;
    }
    this.userDistanceScale = THREE.MathUtils.clamp(
      this.userDistanceScale + deltaY * 0.0008,
      0.65,
      2.0
    );
  }

  /** Immediately snaps the camera behind the subject (no long fly-in from origin on spawn). */
  public snapToSubject(pos: THREE.Vector3, yawRad: number, isDriving = false): void {
    this.lookYawRad = yawRad;
    this.lookPitchRad = isDriving ? 0.24 : 0.22;
    this.target.set(pos.x, pos.y + (isDriving ? 1.45 : 1.55), pos.z);
    const dist = (isDriving ? 7.2 : 4.6) * this.userDistanceScale;
    const horiz = Math.cos(this.lookPitchRad) * dist;
    const vert = Math.sin(this.lookPitchRad) * dist;
    this.desiredPos.set(
      this.target.x - Math.sin(this.lookYawRad) * horiz,
      this.target.y + vert,
      this.target.z - Math.cos(this.lookYawRad) * horiz
    );
    this.desiredTarget.copy(this.target);
    this.camera.position.copy(this.desiredPos);
    this.currentLook.copy(this.desiredTarget);
    this.camera.lookAt(this.currentLook);
    this.camera.updateProjectionMatrix();
  }

  public setMode(mode: CameraMode): void {
    this.mode = mode;
    this.photoModeActive = false;
    if (mode === 'first-person') {
      this.desiredFov = 62;
      this.activeDoF = { enabled: false, focusDistance: 3.0, aperture: 0, maxBlur: 0 };
    } else if (mode === 'cinematic-auto') {
      this.applyRigOptics(this.activeRig);
    } else if (mode === 'third-person') {
      this.desiredFov = this.framing === 'close' ? 44 : this.framing === 'wide' ? 54 : 48;
      this.activeDoF = { enabled: false, focusDistance: 4.0, aperture: 0, maxBlur: 0 };
    }
    this.camera.fov = this.desiredFov;
    this.camera.updateProjectionMatrix();
  }

  public cycleMode(): CameraMode {
    const order: CameraMode[] = ['cinematic-auto', 'third-person', 'first-person'];
    const idx = order.indexOf(this.mode);
    const next = order[(idx + 1) % order.length] ?? 'cinematic-auto';
    this.setMode(next);
    return next;
  }

  public setAutoShotRig(rig: CinematicShotRig, snapImmediately = false): void {
    this.activeRig = rig;
    this.rigElapsed = 0;
    this.applyRigOptics(rig);
    if (snapImmediately) {
      this.computeRigTransform(rig, this.orbitAngle, this.desiredPos, this.desiredTarget);
      this.camera.position.copy(this.desiredPos);
      this.currentLook.copy(this.desiredTarget);
      this.camera.fov = this.desiredFov;
      this.camera.lookAt(this.currentLook);
      this.camera.updateProjectionMatrix();
      this.refreshRigDoF(rig);
    }
  }

  public cycleAutoShotRig(): CinematicShotRig {
    const idx = RIG_ORDER.indexOf(this.activeRig);
    const next = RIG_ORDER[(idx + 1) % RIG_ORDER.length] ?? 'low-kerbside-track';
    this.setAutoShotRig(next, false);
    return next;
  }

  public togglePhotoMode(enable?: boolean): boolean {
    this.photoModeActive = enable ?? !this.photoModeActive;
    if (this.photoModeActive) {
      this.updatePhotoModeCamera(1.0);
    } else {
      this.setMode(this.mode === 'qa-locked' ? 'cinematic-auto' : this.mode);
    }
    return this.photoModeActive;
  }

  public updatePhotoModeSettings(partial: Partial<PhotoModeSettings>): void {
    Object.assign(this.photoSettings, partial);
    if (this.photoModeActive) {
      this.updatePhotoModeCamera(1.0);
    }
  }

  /**
   * Locks a deterministic QA checkpoint with optional cinematic rig & Bokeh DoF override.
   */
  public applyCheckpoint(
    cp: CameraCheckpoint,
    options?: { readonly rig?: CinematicShotRig; readonly enableDoF?: boolean; readonly focalLengthMm?: number; readonly fStop?: number }
  ): void {
    this.mode = 'qa-locked';
    this.photoModeActive = false;

    if (options?.rig) {
      this.activeRig = options.rig;
      this.target.set(cp.target[0], cp.target[1], cp.target[2]);
      this.orbitAngle = 0.78;
      this.applyRigOptics(options.rig);
      this.computeRigTransform(options.rig, this.orbitAngle, this.desiredPos, this.desiredTarget);
      this.camera.position.copy(this.desiredPos);
      this.currentLook.copy(this.desiredTarget);
      this.camera.fov = options.focalLengthMm
        ? focalLengthToVerticalFov(options.focalLengthMm)
        : this.desiredFov;
      this.camera.lookAt(this.currentLook);
      this.camera.updateProjectionMatrix();

      const focusDist = this.camera.position.distanceTo(this.currentLook);
      this.activeDoF = computeOpticalDoF(
        options.focalLengthMm ?? (options.rig === 'telephoto-bokeh' ? 95 : 50),
        options.fStop ?? (options.rig === 'telephoto-bokeh' ? 1.8 : 2.4),
        focusDist,
        options.enableDoF ?? true
      );
      return;
    }

    this.camera.fov = cp.fov;
    this.camera.position.set(cp.position[0], cp.position[1], cp.position[2]);
    this.target.set(cp.target[0], cp.target[1], cp.target[2]);
    this.currentLook.copy(this.target);
    this.camera.lookAt(this.target);
    this.camera.updateProjectionMatrix();

    if (options?.enableDoF) {
      const focusDist = this.camera.position.distanceTo(this.target);
      this.activeDoF = computeOpticalDoF(
        options.focalLengthMm ?? 85,
        options.fStop ?? 1.8,
        focusDist,
        true
      );
    } else {
      this.activeDoF = { enabled: false, focusDistance: 4.0, aperture: 0, maxBlur: 0 };
    }
  }

  public resize(width: number, height: number): void {
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
  }

  public update(
    dtSeconds: number,
    deterministicFrozen: boolean,
    motion?: CameraMotionInput
  ): void {
    const dt = Math.min(0.1, Math.max(0.001, dtSeconds));
    this.elapsed += dt;

    if (this.photoModeActive) {
      this.updatePhotoModeCamera(deterministicFrozen ? 1.0 : 1 - Math.exp(-10 * dt));
      return;
    }

    if (this.mode === 'qa-locked' || deterministicFrozen) {
      this.camera.lookAt(this.currentLook);
      return;
    }

    if (motion?.subjectPosition) {
      const targetHeight = motion.isDriving ? 1.45 : 1.58;
      this.target.set(
        motion.subjectPosition.x,
        motion.subjectPosition.y + targetHeight,
        motion.subjectPosition.z
      );
    }

    const speed = motion?.subjectVelocity ? motion.subjectVelocity.length() : 0;
    const smooth = 1 - Math.exp(-9.5 * dt);
    if (this.manualLookCooldown > 0) {
      this.manualLookCooldown = Math.max(0, this.manualLookCooldown - dt);
    }

    if (this.mode === 'cinematic-auto') {
      this.rigElapsed += dt;
      if (this.rigElapsed >= this.rigDurationSeconds) {
        this.cycleAutoShotRig();
      }
      this.orbitAngle += dt * (this.activeRig === 'aerial-crane-glide' ? 0.14 : 0.19);
      this.computeRigTransform(this.activeRig, this.orbitAngle, this.desiredPos, this.desiredTarget);
      this.camera.position.lerp(this.desiredPos, smooth);
      this.currentLook.lerp(this.desiredTarget, smooth);
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, this.desiredFov, smooth);
      this.camera.updateProjectionMatrix();
      this.camera.lookAt(this.currentLook);
      this.refreshRigDoF(this.activeRig);
      return;
    }

    if (this.mode === 'third-person') {
      // Gently align camera behind a moving vehicle when the user isn't actively orbiting
      if (
        motion?.isDriving &&
        motion.subjectYawRad !== undefined &&
        speed > 1.2 &&
        this.manualLookCooldown <= 0
      ) {
        let diff = motion.subjectYawRad - this.lookYawRad;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.lookYawRad += diff * (1 - Math.exp(-3.2 * dt));
      }

      const baseDist = motion?.isDriving
        ? 7.2
        : this.framing === 'close'
          ? 3.4
          : this.framing === 'wide'
            ? 5.8
            : 4.5;
      const dist = baseDist * this.userDistanceScale;
      const cadence = motion?.walkCadence ?? 0;
      const bobY = motion?.isDriving ? 0 : Math.sin(this.elapsed * 9.0) * 0.02 * cadence;

      const horiz = Math.cos(this.lookPitchRad) * dist;
      const vert = Math.sin(this.lookPitchRad) * dist;
      // Slight GTA over-the-shoulder right offset on foot
      const shoulderOffset = motion?.isDriving ? 0 : 0.38;
      const rightX = -Math.cos(this.lookYawRad);
      const rightZ = Math.sin(this.lookYawRad);

      this.desiredPos.set(
        this.target.x - Math.sin(this.lookYawRad) * horiz + rightX * shoulderOffset,
        this.target.y + vert + bobY,
        this.target.z - Math.cos(this.lookYawRad) * horiz + rightZ * shoulderOffset
      );

      // Clamp camera cleanly above Lane Cove DEM terrain so it never clips underground
      if (motion?.sampleGroundY) {
        const minCamY = motion.sampleGroundY(this.desiredPos.x, this.desiredPos.z) + 0.85;
        if (this.desiredPos.y < minCamY) {
          this.desiredPos.y = minCamY;
        }
      }

      this.desiredTarget.set(
        this.target.x + Math.sin(this.lookYawRad) * 1.8 + rightX * (shoulderOffset * 0.5),
        this.target.y + 0.12,
        this.target.z + Math.cos(this.lookYawRad) * 1.8 + rightZ * (shoulderOffset * 0.5)
      );

      const baseFov = motion?.isDriving ? 56 : this.framing === 'close' ? 46 : this.framing === 'wide' ? 56 : 50;
      this.desiredFov = Math.min(72, baseFov + speed * 0.38);

      this.camera.position.lerp(this.desiredPos, smooth);
      this.currentLook.lerp(this.desiredTarget, smooth);
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, this.desiredFov, smooth);
      this.camera.updateProjectionMatrix();
      this.camera.lookAt(this.currentLook);
      return;
    }

    if (this.mode === 'first-person') {
      const cadence = motion?.walkCadence ?? 0;
      const bobY = motion?.isDriving ? 0 : Math.sin(this.elapsed * 9.0) * 0.025 * cadence;
      const eyeY = motion?.isDriving ? this.target.y + 0.15 : this.target.y + 0.12 + bobY;
      this.desiredPos.set(this.target.x, eyeY, this.target.z);

      const cosP = Math.cos(this.lookPitchRad);
      this.desiredTarget.set(
        this.desiredPos.x + Math.sin(this.lookYawRad) * cosP * 12,
        this.desiredPos.y - Math.sin(this.lookPitchRad) * 12,
        this.desiredPos.z + Math.cos(this.lookYawRad) * cosP * 12
      );

      this.camera.position.copy(this.desiredPos);
      this.currentLook.copy(this.desiredTarget);
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, 68, smooth);
      this.camera.updateProjectionMatrix();
      this.camera.lookAt(this.currentLook);
    }
  }

  private applyRigOptics(rig: CinematicShotRig): void {
    switch (rig) {
      case 'low-kerbside-track':
        this.desiredFov = focalLengthToVerticalFov(50);
        break;
      case 'telephoto-bokeh':
        this.desiredFov = focalLengthToVerticalFov(85);
        break;
      case 'wheel-arch-chase':
        this.desiredFov = focalLengthToVerticalFov(32);
        break;
      case 'aerial-crane-glide':
        this.desiredFov = focalLengthToVerticalFov(42);
        break;
    }
  }

  private computeRigTransform(
    rig: CinematicShotRig,
    angle: number,
    outPos: THREE.Vector3,
    outLook: THREE.Vector3
  ): void {
    outLook.copy(this.target);
    switch (rig) {
      case 'low-kerbside-track': {
        // 42 cm off wet asphalt gliding past the Dorritt St sandstone kerb
        const r = 3.25;
        outPos.set(
          this.target.x + Math.cos(angle) * r,
          0.44 + Math.sin(angle * 0.6) * 0.06,
          this.target.z + Math.sin(angle) * r
        );
        outLook.y = this.target.y + 0.08;
        break;
      }
      case 'telephoto-bokeh': {
        // 85mm telephoto compression framing hero plinth & DORRITT ST blade with shallow bokeh
        const r = 7.6;
        outPos.set(
          this.target.x + Math.cos(angle) * r,
          1.52 + Math.sin(angle * 0.5) * 0.14,
          this.target.z + Math.sin(angle) * r
        );
        outLook.y = this.target.y + 0.34;
        break;
      }
      case 'wheel-arch-chase': {
        // Gritty low bumper/wheel-arch pursuit framing
        const r = 2.55;
        outPos.set(
          this.target.x + Math.cos(angle + 0.35) * r,
          0.62,
          this.target.z + Math.sin(angle + 0.35) * r
        );
        outLook.y = this.target.y + 0.05;
        break;
      }
      case 'aerial-crane-glide': {
        // Sweeping helicopter/crane arc over the streetscape
        const r = 5.1;
        outPos.set(
          this.target.x + Math.cos(angle * 0.85) * r,
          3.45 + Math.sin(angle * 0.6) * 0.45,
          this.target.z + Math.sin(angle * 0.85) * r
        );
        outLook.y = this.target.y - 0.15;
        break;
      }
    }
  }

  private refreshRigDoF(rig: CinematicShotRig): void {
    const focusDist = this.camera.position.distanceTo(this.currentLook);
    if (rig === 'telephoto-bokeh') {
      this.activeDoF = computeOpticalDoF(95, 1.8, focusDist, true);
    } else if (rig === 'low-kerbside-track') {
      this.activeDoF = computeOpticalDoF(50, 2.2, focusDist, true);
    } else {
      this.activeDoF = { enabled: false, focusDistance: focusDist, aperture: 0, maxBlur: 0 };
    }
  }

  private updatePhotoModeCamera(lerpAlpha: number): void {
    const s = this.photoSettings;
    const cosPitch = Math.cos(s.pitchRad);
    this.desiredPos.set(
      this.target.x + Math.cos(s.yawRad) * cosPitch * s.distance,
      this.target.y + Math.sin(s.pitchRad) * s.distance,
      this.target.z + Math.sin(s.yawRad) * cosPitch * s.distance
    );
    this.camera.position.lerp(this.desiredPos, lerpAlpha);
    this.currentLook.lerp(this.target, lerpAlpha);
    this.camera.fov = focalLengthToVerticalFov(s.focalLengthMm);
    this.camera.updateProjectionMatrix();
    this.camera.lookAt(this.currentLook);

    const focusDist = s.autoFocus
      ? this.camera.position.distanceTo(this.currentLook)
      : s.focusDistance;
    this.activeDoF = computeOpticalDoF(s.focalLengthMm, s.fStop, focusDist, true);
  }
}
