/**
 * Tiled Navmesh Waypoint & A* Crowd Pathfinder (ARI-02 / ARI-03).
 * Connects Dorritt St footpaths, Pottery Green Oval, Little St, Lane Cove Plaza & The Canopy.
 */
export interface NavNode {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly zone: 'footpath' | 'plaza' | 'oval' | 'bush-track' | 'crosswalk';
  readonly neighbors: readonly string[];
}

export class LaneCoveNavGraph {
  private readonly nodes = new Map<string, NavNode>();

  constructor(nodes: readonly NavNode[] = []) {
    for (const n of nodes) this.nodes.set(n.id, n);
  }

  public addNode(node: NavNode): void {
    this.nodes.set(node.id, node);
  }

  public findNearestNode(x: number, z: number): NavNode | undefined {
    let best: NavNode | undefined;
    let bestD2 = Infinity;
    for (const n of this.nodes.values()) {
      const d2 = (n.x - x) ** 2 + (n.z - z) ** 2;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = n;
      }
    }
    return best;
  }

  public findPath(startId: string, goalId: string): readonly NavNode[] {
    const start = this.nodes.get(startId);
    const goal = this.nodes.get(goalId);
    if (!start || !goal) return [];
    if (startId === goalId) return [start];

    const open = new Set<string>([startId]);
    const cameFrom = new Map<string, string>();
    const gScore = new Map<string, number>([[startId, 0]]);
    const fScore = new Map<string, number>([
      [startId, Math.hypot(goal.x - start.x, goal.z - start.z)],
    ]);

    while (open.size > 0) {
      let currentId = '';
      let lowestF = Infinity;
      for (const id of open) {
        const f = fScore.get(id) ?? Infinity;
        if (f < lowestF) {
          lowestF = f;
          currentId = id;
        }
      }

      if (currentId === goalId) {
        const path: NavNode[] = [];
        let cur: string | undefined = goalId;
        while (cur) {
          const node = this.nodes.get(cur);
          if (node) path.unshift(node);
          cur = cameFrom.get(cur);
        }
        return path;
      }

      open.delete(currentId);
      const current = this.nodes.get(currentId);
      if (!current) continue;

      for (const nbId of current.neighbors) {
        const nb = this.nodes.get(nbId);
        if (!nb) continue;
        const dist = Math.hypot(nb.x - current.x, nb.z - current.z);
        const tentativeG = (gScore.get(currentId) ?? Infinity) + dist;
        if (tentativeG < (gScore.get(nbId) ?? Infinity)) {
          cameFrom.set(nbId, currentId);
          gScore.set(nbId, tentativeG);
          fScore.set(nbId, tentativeG + Math.hypot(goal.x - nb.x, goal.z - nb.z));
          open.add(nbId);
        }
      }
    }

    return [];
  }
}
