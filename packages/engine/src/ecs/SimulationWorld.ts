/**
 * Deterministic 60 Hz fixed-timestep ECS world & system scheduler (ARI-02).
 * Completely headless — zero dependency on Three.js/DOM so unit tests & workers run cleanly.
 */
export type EntityId = number;

export interface TransformComponent {
  x: number;
  y: number;
  z: number;
  yawRad: number;
}

export interface VelocityComponent {
  vx: number;
  vy: number;
  vz: number;
}

export interface EcsSystem {
  readonly name: string;
  readonly priority: number;
  update(world: SimulationWorld, dtSeconds: number, simTimeSeconds: number): void;
}

export class SimulationWorld {
  public static readonly FIXED_DT = 1 / 60;

  private nextEntityId = 1;
  private accumulator = 0;
  private simTime = 0;
  private tickCount = 0;

  private readonly alive = new Set<EntityId>();
  private readonly transforms = new Map<EntityId, TransformComponent>();
  private readonly velocities = new Map<EntityId, VelocityComponent>();
  private readonly tags = new Map<EntityId, Set<string>>();
  private readonly systems: EcsSystem[] = [];

  public createEntity(tag?: string): EntityId {
    const id = this.nextEntityId++;
    this.alive.add(id);
    if (tag) this.addTag(id, tag);
    return id;
  }

  public destroyEntity(id: EntityId): void {
    this.alive.delete(id);
    this.transforms.delete(id);
    this.velocities.delete(id);
    this.tags.delete(id);
  }

  public isAlive(id: EntityId): boolean {
    return this.alive.has(id);
  }

  public getEntityCount(): number {
    return this.alive.size;
  }

  public addTag(id: EntityId, tag: string): void {
    let set = this.tags.get(id);
    if (!set) {
      set = new Set();
      this.tags.set(id, set);
    }
    set.add(tag);
  }

  public queryTag(tag: string): EntityId[] {
    const out: EntityId[] = [];
    for (const [id, set] of this.tags) {
      if (set.has(tag)) out.push(id);
    }
    return out;
  }

  public setTransform(id: EntityId, t: TransformComponent): void {
    this.transforms.set(id, { ...t });
  }

  public getTransform(id: EntityId): TransformComponent | undefined {
    return this.transforms.get(id);
  }

  public setVelocity(id: EntityId, v: VelocityComponent): void {
    this.velocities.set(id, { ...v });
  }

  public getVelocity(id: EntityId): VelocityComponent | undefined {
    return this.velocities.get(id);
  }

  public registerSystem(system: EcsSystem): void {
    this.systems.push(system);
    this.systems.sort((a, b) => a.priority - b.priority);
  }

  public getSimTimeSeconds(): number {
    return this.simTime;
  }

  public getTickCount(): number {
    return this.tickCount;
  }

  /**
   * Advances simulation in deterministic 1/60s steps (clamps frame spikes to max 5 ticks).
   */
  public step(frameDeltaSeconds: number): number {
    const clamped = Math.min(Math.max(0, frameDeltaSeconds), SimulationWorld.FIXED_DT * 5);
    this.accumulator += clamped;
    let ticksExecuted = 0;

    while (this.accumulator >= SimulationWorld.FIXED_DT - 1e-9) {
      this.accumulator -= SimulationWorld.FIXED_DT;
      this.simTime += SimulationWorld.FIXED_DT;
      this.tickCount += 1;
      ticksExecuted += 1;
      for (const sys of this.systems) {
        sys.update(this, SimulationWorld.FIXED_DT, this.simTime);
      }
    }

    return ticksExecuted;
  }
}
