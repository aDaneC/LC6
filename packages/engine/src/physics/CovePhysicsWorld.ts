/**
 * Deterministic 3D Physics & Ground-Contact World (ARI-02).
 * Provides terrain heightfield contact, AABB building collision boxes, raycasts,
 * and dynamic rigid-body integration matching Rapier3D's contract.
 */
export interface StaticBoxCollider {
  readonly id: string;
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
  readonly minZ: number;
  readonly maxZ: number;
}

export interface DynamicBodyState {
  id: string;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  radius: number;
  massKg: number;
  grounded: boolean;
  restitution: number;
  drag: number;
}

export interface RaycastHit {
  readonly colliderId: string;
  readonly distanceM: number;
  readonly hitPoint: readonly [number, number, number];
  readonly surfaceMaterial: 'sandstone' | 'asphalt' | 'metal' | 'foliage';
}

export type TerrainHeightSampler = (x: number, z: number) => number;

export class CovePhysicsWorld {
  public static readonly GRAVITY = -9.81;

  private readonly staticBoxes: StaticBoxCollider[] = [];
  private readonly bodies = new Map<string, DynamicBodyState>();
  private readonly sampleGround: TerrainHeightSampler;

  constructor(sampleGround: TerrainHeightSampler) {
    this.sampleGround = sampleGround;
  }

  public addStaticBox(box: StaticBoxCollider): void {
    this.staticBoxes.push(box);
  }

  public addDynamicBody(body: DynamicBodyState): void {
    this.bodies.set(body.id, { ...body });
  }

  public getBody(id: string): DynamicBodyState | undefined {
    return this.bodies.get(id);
  }

  public applyImpulse(id: string, ix: number, iy: number, iz: number): void {
    const b = this.bodies.get(id);
    if (!b || b.massKg <= 0) return;
    b.vx += ix / b.massKg;
    b.vy += iy / b.massKg;
    b.vz += iz / b.massKg;
  }

  public step(dtSeconds: number): void {
    for (const b of this.bodies.values()) {
      b.vy += CovePhysicsWorld.GRAVITY * dtSeconds;

      const damp = Math.max(0, 1 - b.drag * dtSeconds);
      b.vx *= damp;
      b.vz *= damp;

      b.x += b.vx * dtSeconds;
      b.y += b.vy * dtSeconds;
      b.z += b.vz * dtSeconds;

      // Ground heightfield contact
      const groundY = this.sampleGround(b.x, b.z) + b.radius;
      if (b.y <= groundY) {
        b.y = groundY;
        if (b.vy < -1.2 && b.restitution > 0) {
          b.vy = -b.vy * b.restitution;
          b.grounded = false;
        } else {
          b.vy = 0;
          b.grounded = true;
        }
      } else {
        b.grounded = false;
      }

      // Resolve horizontal AABB building collisions
      for (const box of this.staticBoxes) {
        if (b.y + b.radius < box.minY || b.y - b.radius > box.maxY) continue;
        const closestX = Math.max(box.minX, Math.min(b.x, box.maxX));
        const closestZ = Math.max(box.minZ, Math.min(b.z, box.maxZ));
        const dx = b.x - closestX;
        const dz = b.z - closestZ;
        const distSq = dx * dx + dz * dz;
        if (distSq < b.radius * b.radius && distSq > 1e-8) {
          const dist = Math.sqrt(distSq);
          const push = b.radius - dist;
          const nx = dx / dist;
          const nz = dz / dist;
          b.x += nx * push;
          b.z += nz * push;
          const vn = b.vx * nx + b.vz * nz;
          if (vn < 0) {
            b.vx -= (1 + b.restitution) * vn * nx;
            b.vz -= (1 + b.restitution) * vn * nz;
          }
        }
      }
    }
  }

  /**
   * Slab raycast against static building colliders + terrain surface for weapons & line-of-sight.
   */
  public raycast(
    origin: readonly [number, number, number],
    dir: readonly [number, number, number],
    maxDistM: number
  ): RaycastHit | null {
    const len = Math.hypot(dir[0], dir[1], dir[2]) || 1;
    const dx = dir[0] / len;
    const dy = dir[1] / len;
    const dz = dir[2] / len;

    let closest: RaycastHit | null = null;

    for (const box of this.staticBoxes) {
      let tmin = 0;
      let tmax = maxDistM;

      const axes: [number, number, number, number][] = [
        [origin[0], dx, box.minX, box.maxX],
        [origin[1], dy, box.minY, box.maxY],
        [origin[2], dz, box.minZ, box.maxZ],
      ];

      let hit = true;
      for (const [o, d, minB, maxB] of axes) {
        if (Math.abs(d) < 1e-8) {
          if (o < minB || o > maxB) {
            hit = false;
            break;
          }
        } else {
          let t1 = (minB - o) / d;
          let t2 = (maxB - o) / d;
          if (t1 > t2) [t1, t2] = [t2, t1];
          tmin = Math.max(tmin, t1);
          tmax = Math.min(tmax, t2);
          if (tmin > tmax) {
            hit = false;
            break;
          }
        }
      }

      if (hit && tmin >= 0 && tmin <= maxDistM) {
        if (!closest || tmin < closest.distanceM) {
          closest = {
            colliderId: box.id,
            distanceM: Number(tmin.toFixed(3)),
            hitPoint: [
              origin[0] + dx * tmin,
              origin[1] + dy * tmin,
              origin[2] + dz * tmin,
            ],
            surfaceMaterial: 'sandstone',
          };
        }
      }
    }

    // Coarse terrain march if no closer building hit
    const stepM = 1.5;
    const limit = closest ? closest.distanceM : maxDistM;
    for (let d = stepM; d <= limit; d += stepM) {
      const px = origin[0] + dx * d;
      const py = origin[1] + dy * d;
      const pz = origin[2] + dz * d;
      const gy = this.sampleGround(px, pz);
      if (py <= gy) {
        return {
          colliderId: 'terrain-lane-cove',
          distanceM: Number(d.toFixed(3)),
          hitPoint: [px, gy, pz],
          surfaceMaterial: 'asphalt',
        };
      }
    }

    return closest;
  }
}
