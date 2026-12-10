import * as THREE from 'three';
import { SchoolWorld } from './world';

export interface NavNode {
  id: number;
  x: number;
  y: number;
  z: number;
  tag: 'courtyard' | 'school' | 'playground' | 'court' | 'perimeter' | 'elevated';
  neighbors: { id: number; cost: number; isBounce?: boolean }[];
}

export interface NavGraph {
  nodes: NavNode[];
  nextHop: Int16Array; // [from * n + to] -> next node id
  distMatrix: Float32Array; // [from * n + to] -> shortest distance
}

const graphCache = new WeakMap<SchoolWorld, NavGraph>();

export function getNavGraph(world: SchoolWorld): NavGraph {
  const existing = graphCache.get(world);
  if (existing) return existing;

  const rawNodes: Array<{ x: number; y: number; z: number; tag: NavNode['tag'] }> = [
    // 0-3: Courtyard Ring around Fountain (0, -4)
    { x: 0, y: 0, z: -12.0, tag: 'courtyard' },       // 0: North Fountain / School Steps approach
    { x: -7.5, y: 0, z: -4.0, tag: 'courtyard' },     // 1: West Fountain
    { x: 7.5, y: 0, z: -4.0, tag: 'courtyard' },      // 2: East Fountain
    { x: 0, y: 0, z: 4.5, tag: 'courtyard' },         // 3: South Fountain

    // 4-7: Promenade & Flanking Courtyard Lanes
    { x: -16.2, y: 0, z: -18.0, tag: 'courtyard' },   // 4: West School Stairs Foot
    { x: 0, y: 0, z: -18.2, tag: 'courtyard' },       // 5: Center School Stairs Foot
    { x: 16.2, y: 0, z: -18.0, tag: 'courtyard' },    // 6: East School Stairs Foot
    { x: -15.2, y: 0, z: -4.0, tag: 'courtyard' },    // 7: West Hedge Lane Mid

    // 8-13: Enterable School Interior (y = 0.6) + Back Exit
    { x: 0, y: 0.6, z: -26.2, tag: 'school' },        // 8: Lobby South Entrance
    { x: 0, y: 0.6, z: -30.2, tag: 'school' },        // 9: Lobby Center
    { x: -16.2, y: 0.6, z: -25.4, tag: 'school' },    // 10: West Wing Entry (Classrooms/Library)
    { x: -19.8, y: 0.6, z: -29.8, tag: 'school' },    // 11: Classrooms Center
    { x: 16.2, y: 0.6, z: -25.4, tag: 'school' },     // 12: East Wing Entry (Cafeteria)
    { x: 16.2, y: 0.6, z: -29.8, tag: 'school' },     // 13: Cafeteria Center
    { x: 0, y: 0, z: -39.2, tag: 'perimeter' },       // 14: School Back North Lane

    // 15-19: Southern Courtyard & Corners
    { x: -7.5, y: 0, z: 12.5, tag: 'courtyard' },     // 15: SW Fountain Plaza
    { x: 7.5, y: 0, z: 12.5, tag: 'courtyard' },      // 16: SE Fountain Plaza
    { x: 0, y: 0, z: 24.5, tag: 'courtyard' },        // 17: South Plaza Center
    { x: -15.2, y: 0, z: 14.5, tag: 'courtyard' },    // 18: SW Courtyard Gate
    { x: 13.6, y: 0, z: 14.5, tag: 'courtyard' },     // 19: SE Courtyard Lane

    // 20-25: West Playground, School Bus & Brick Shed
    { x: -31.5, y: 0, z: -19.0, tag: 'perimeter' },   // 20: North of School Bus
    { x: -34.0, y: 0, z: -8.0, tag: 'playground' },   // 21: Playground NW
    { x: -24.5, y: 0, z: -10.5, tag: 'playground' },  // 22: South of Bus / Swings Approach
    { x: -32.0, y: 0, z: 3.5, tag: 'playground' },    // 23: Playground Ramp Foot
    { x: -24.5, y: 2.2, z: 3.5, tag: 'elevated' },    // 24: Playground Tower Deck
    { x: -18.5, y: 0, z: 3.5, tag: 'playground' },    // 25: Slide Exit

    // 26-30: South-West Brick Shed & South Perimeter
    { x: -19.5, y: 0, z: 22.0, tag: 'playground' },  // 26: Shed Bounce Pad
    { x: -29.5, y: 4.4, z: 26.0, tag: 'elevated' },   // 27: Brick Shed Roof
    { x: -18.5, y: 0, z: 33.5, tag: 'perimeter' },    // 28: South of Shed Lane
    { x: -36.5, y: 0, z: 15.0, tag: 'perimeter' },    // 29: Far West Sand Edge
    { x: -36.5, y: 0, z: 33.5, tag: 'perimeter' },    // 30: SW Corner behind Shed

    // 31-38: East Basketball Court, Bleachers & Shipping Container
    { x: 13.5, y: 0, z: 3.5, tag: 'court' },          // 31: Court Center Gate / Bounce Pad
    { x: 24.5, y: 0, z: 3.5, tag: 'court' },          // 32: Basketball Court Center
    { x: 24.5, y: 0, z: -12.5, tag: 'court' },        // 33: North of Court
    { x: 24.5, y: 0, z: 19.2, tag: 'court' },         // 34: South of Court
    { x: 18.2, y: 0, z: 24.5, tag: 'court' },         // 35: Container Bounce Pad
    { x: 25.0, y: 3.0, z: 25.0, tag: 'elevated' },    // 36: Shipping Container Roof
    { x: 25.0, y: 0, z: 33.5, tag: 'perimeter' },     // 37: South of Container
    { x: 36.5, y: 0, z: -13.0, tag: 'perimeter' },    // 38: NE Corner / North of Bleachers
    { x: 35.5, y: 1.5, z: 3.5, tag: 'elevated' },     // 39: Bleachers Mid
    { x: 36.5, y: 0, z: 19.5, tag: 'perimeter' },     // 40: SE Corner / South of Bleachers
    { x: -34.0, y: 0, z: -34.0, tag: 'perimeter' },    // 41: NW Corner behind School
    { x: 34.0, y: 0, z: -34.0, tag: 'perimeter' },    // 42: NE Corner behind School
  ];

  const nodes: NavNode[] = rawNodes.map((n, id) => ({ ...n, id, neighbors: [] }));

  const connect = (a: number, b: number, bidirectional = true, costScale = 1.0, isBounce = false) => {
    const na = nodes[a];
    const nb = nodes[b];
    const cost = Math.hypot(na.x - nb.x, na.z - nb.z) * costScale;
    na.neighbors.push({ id: b, cost, isBounce });
    if (bidirectional) {
      nb.neighbors.push({ id: a, cost, isBounce });
    }
  };

  // Courtyard Ring & Plaza
  connect(0, 1);
  connect(0, 2);
  connect(1, 3);
  connect(2, 3);
  connect(0, 5);
  connect(4, 5);
  connect(5, 6);
  connect(1, 7);
  connect(7, 4);
  connect(3, 15);
  connect(3, 16);
  connect(15, 16);
  connect(15, 17);
  connect(16, 17);
  connect(15, 18);
  connect(16, 19);
  connect(18, 7);
  connect(18, 26);
  connect(17, 26);
  connect(17, 35);
  connect(19, 31);
  connect(19, 34);
  connect(2, 31);
  connect(6, 33);
  connect(19, 35);

  // School Entrances & Interior Archways
  connect(5, 8);
  connect(8, 9);
  connect(9, 14);
  connect(4, 10);
  connect(10, 11);
  connect(11, 9); // Interior archway between West Wing & Lobby!
  connect(6, 12);
  connect(12, 13);
  connect(13, 9); // Interior archway between East Cafeteria & Lobby!
  connect(14, 41);
  connect(14, 42);
  connect(41, 20);
  connect(42, 38);

  // Playground, Bus & Shed
  connect(4, 20);
  connect(20, 21);
  connect(4, 22);
  connect(22, 21);
  connect(22, 7);
  connect(21, 23);
  connect(23, 24, true, 1.15); // Playground deck ramp
  connect(24, 25, false, 0.85); // Fast slide exit!
  connect(25, 7);
  connect(25, 18);
  connect(23, 29);
  connect(29, 18);
  connect(29, 30);
  connect(30, 28);
  connect(28, 26);
  connect(28, 17);
  connect(26, 27, true, 1.1, true); // Bounce pad <-> Shed roof (drop down or bounce up)

  // Basketball Court, Bleachers & Container
  connect(31, 32);
  connect(32, 39, true, 1.15);
  connect(39, 38);
  connect(39, 40);
  connect(33, 38);
  connect(33, 6);
  connect(34, 40);
  connect(34, 35);
  connect(35, 36, true, 1.1, true); // Bounce pad <-> Container roof
  connect(35, 37);
  connect(37, 40);
  connect(37, 17);

  // All-pairs shortest path via Floyd-Warshall (43 nodes -> < 80,000 tiny ops once at startup!)
  const n = nodes.length;
  const distMatrix = new Float32Array(n * n);
  const nextHop = new Int16Array(n * n);
  distMatrix.fill(1e6);
  nextHop.fill(-1);

  for (let i = 0; i < n; i++) {
    distMatrix[i * n + i] = 0;
    nextHop[i * n + i] = i;
    for (const edge of nodes[i].neighbors) {
      distMatrix[i * n + edge.id] = edge.cost;
      nextHop[i * n + edge.id] = edge.id;
    }
  }

  for (let k = 0; k < n; k++) {
    for (let i = 0; i < n; i++) {
      const dik = distMatrix[i * n + k];
      if (dik >= 1e5) continue;
      for (let j = 0; j < n; j++) {
        const alt = dik + distMatrix[k * n + j];
        if (alt < distMatrix[i * n + j]) {
          distMatrix[i * n + j] = alt;
          nextHop[i * n + j] = nextHop[i * n + k];
        }
      }
    }
  }

  const graph = { nodes, nextHop, distMatrix };
  graphCache.set(world, graph);
  return graph;
}

export function findNearestNavNode(graph: NavGraph, x: number, y: number, z: number): number {
  let bestId = 0;
  let bestD = Infinity;
  for (let i = 0; i < graph.nodes.length; i++) {
    const node = graph.nodes[i];
    // Penalize elevated roof nodes unless actor is already elevated
    const elevPenalty = node.y > 1.2 && y < 1.0 ? 8.5 : Math.abs(node.y - y) * 2.2;
    const d = Math.hypot(node.x - x, node.z - z) + elevPenalty;
    if (d < bestD) {
      bestD = d;
      bestId = i;
    }
  }
  return bestId;
}

/**
 * Computes the next intermediate steer point along the campus NavGraph when direct path is blocked.
 */
export function resolveNavSteerTarget(
  world: SchoolWorld,
  from: THREE.Vector3,
  to: THREE.Vector3,
  outTarget: THREE.Vector3
): boolean {
  const directDist = Math.hypot(to.x - from.x, to.z - from.z);
  if (directDist < 4.5 && Math.abs(to.y - from.y) < 1.3 && hasLineOfSight(world, from, to)) {
    outTarget.copy(to);
    return false;
  }

  if (Math.abs(to.y - from.y) < 1.2 && hasLineOfSight(world, from, to)) {
    outTarget.copy(to);
    return false;
  }

  const graph = getNavGraph(world);
  const startId = findNearestNavNode(graph, from.x, from.y, from.z);
  const goalId = findNearestNavNode(graph, to.x, to.y, to.z);

  if (startId === goalId) {
    outTarget.copy(to);
    return false;
  }

  const n = graph.nodes.length;
  const hop1 = graph.nextHop[startId * n + goalId];
  if (hop1 < 0) {
    outTarget.copy(to);
    return false;
  }

  // Smooth lookahead: if we are already close to hop1 or can see hop2 clearly, step ahead!
  const n1 = graph.nodes[hop1];
  const distToHop1 = Math.hypot(n1.x - from.x, n1.z - from.z);
  const hop2 = graph.nextHop[hop1 * n + goalId];
  if (hop2 >= 0 && hop2 !== hop1 && distToHop1 < 3.2) {
    const n2 = graph.nodes[hop2];
    outTarget.set(n2.x, n2.y, n2.z);
    return true;
  }

  outTarget.set(n1.x, n1.y, n1.z);
  return true;
}

/**
 * Fast 2D slab raycast against tall world colliders (walls, hedges, bus, shed, container).
 */
export function hasLineOfSight(
  world: SchoolWorld,
  from: THREE.Vector3,
  to: THREE.Vector3
): boolean {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.5) return true;

  const eyeY = Math.max(from.y, to.y) + 1.05;
  const invDx = Math.abs(dx) > 1e-5 ? 1 / dx : 1e9;
  const invDz = Math.abs(dz) > 1e-5 ? 1 / dz : 1e9;

  for (const c of world.colliders) {
    // Low curbs / steps / benches below eye height don't block sightlines
    if (c.maxY <= eyeY - 0.1 || c.minY > eyeY + 0.5) continue;
    // Ignore tiny fence posts / lamp poles
    if (c.maxX - c.minX < 0.6 && c.maxZ - c.minZ < 0.6) continue;

    const t1 = (c.minX - from.x) * invDx;
    const t2 = (c.maxX - from.x) * invDx;
    const t3 = (c.minZ - from.z) * invDz;
    const t4 = (c.maxZ - from.z) * invDz;

    const tmin = Math.max(Math.min(t1, t2), Math.min(t3, t4));
    const tmax = Math.min(Math.max(t1, t2), Math.max(t3, t4));

    if (tmax >= 0 && tmin <= tmax && tmin < 0.96 && tmax > 0.04) {
      return false;
    }
  }
  return true;
}
