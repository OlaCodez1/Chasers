import * as THREE from 'three';
import { CharacterActor, setActorDisguise } from './character';
import { findNearestNavNode, getNavGraph, hasLineOfSight, NavGraph, resolveNavSteerTarget } from './nav';
import { GameMode, PropType } from './types';
import { SchoolWorld } from './world';

export type PersonalityArchetype =
  | 'aggressive'
  | 'cautious'
  | 'strategic'
  | 'playful'
  | 'opportunistic'
  | 'unpredictable';

export type BotState =
  | 'roam'
  | 'pursue'
  | 'investigate'
  | 'flee'
  | 'rescue'
  | 'distract'
  | 'hide'
  | 'search'
  | 'recover'
  | 'hesitate';

export interface BotTraits {
  archetype: PersonalityArchetype;
  aggression: number;       // Pursuit eagerness & risky bump/tag willingness
  caution: number;          // Distance at which bot breaks off / respects danger zones
  curiosity: number;        // Tendency to investigate sounds, props, and side rooms
  patience: number;         // Willingness to wait/ambush/hold hiding spot or stick to a route
  mistakeRate: number;      // Chance of sub-optimal route pick, brief hesitation, or misread
  reactionDelay: number;    // Seconds before reacting cleanly to newly spotted threats
  preferredSide: 1 | -1;    // Natural lateral flanking / juke bias
  sprintDiscipline: number; // Stamina reserve threshold before conserving energy
}

export interface TargetMemory {
  id: string;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  seenAt: number;
  confident: boolean;
  isMovingProp: boolean;
}

export interface DangerZone {
  x: number;
  z: number;
  severity: number;
  recordedAt: number;
}

export interface BotBrain {
  traits: BotTraits;
  state: BotState;
  prevState: BotState;
  simTime: number;
  decisionTimer: number;
  hesitateTimer: number;
  jukeTimer: number;
  jukeSign: 1 | -1;
  lungeCooldown: number;
  reactionCooldown: number;
  recoverTimer: number;
  recoverPhase: number;
  stallCheckTimer: number;
  lastProgressPos: THREE.Vector3;
  goalPos: THREE.Vector3;
  hasGoal: boolean;
  currentTargetId: string | null;
  chaseDuration: number;
  targetFrustration: Map<string, number>;
  lastKnownTargets: Map<string, TargetMemory>;
  dangerZones: DangerZone[];
  visitedNodes: Map<number, number>;
  searchedNodes: Map<number, number>;
  hidingNodeId: number | null;
  hidingHoldPos: THREE.Vector3;
  smoothSteer: THREE.Vector3;
  lastRole: CharacterActor['role'];
  lastMode: GameMode | null;
  // Transient per-tick perception snapshot (no allocations)
  visibleEnemies: CharacterActor[];
  visiblePrey: CharacterActor[];
  visibleFrozenAllies: CharacterActor[];
  nearestThreat: CharacterActor | null;
  nearestThreatDist: number;
  audibleAlertPos: THREE.Vector3 | null;
  audibleAlertUrgency: number;
  suspiciousPropPos: THREE.Vector3 | null;
}

export interface BotDecision {
  moveX: number;
  moveZ: number;
  sprint: boolean;
  jump: boolean;
  crouch: boolean;
  lunge: boolean;
}

const ARCHETYPES: PersonalityArchetype[] = [
  'aggressive',
  'cautious',
  'strategic',
  'playful',
  'opportunistic',
  'unpredictable',
];

const ARCHETYPE_BASE: Record<
  PersonalityArchetype,
  Omit<BotTraits, 'archetype' | 'preferredSide'>
> = {
  aggressive: {
    aggression: 0.9,
    caution: 0.25,
    curiosity: 0.52,
    patience: 0.35,
    mistakeRate: 0.11,
    reactionDelay: 0.14,
    sprintDiscipline: 0.3,
  },
  cautious: {
    aggression: 0.32,
    caution: 0.92,
    curiosity: 0.38,
    patience: 0.78,
    mistakeRate: 0.07,
    reactionDelay: 0.16,
    sprintDiscipline: 0.72,
  },
  strategic: {
    aggression: 0.62,
    caution: 0.68,
    curiosity: 0.64,
    patience: 0.85,
    mistakeRate: 0.05,
    reactionDelay: 0.12,
    sprintDiscipline: 0.65,
  },
  playful: {
    aggression: 0.55,
    caution: 0.42,
    curiosity: 0.88,
    patience: 0.4,
    mistakeRate: 0.16,
    reactionDelay: 0.22,
    sprintDiscipline: 0.42,
  },
  opportunistic: {
    aggression: 0.74,
    caution: 0.58,
    curiosity: 0.6,
    patience: 0.68,
    mistakeRate: 0.08,
    reactionDelay: 0.15,
    sprintDiscipline: 0.55,
  },
  unpredictable: {
    aggression: 0.68,
    caution: 0.48,
    curiosity: 0.78,
    patience: 0.3,
    mistakeRate: 0.22,
    reactionDelay: 0.2,
    sprintDiscipline: 0.45,
  },
};

const brainStore = new WeakMap<CharacterActor, BotBrain>();

// Scratch vectors reused across ticks
const _navTarget = new THREE.Vector3();
const _steer = new THREE.Vector3();
const _avoid = new THREE.Vector3();
const _tmp = new THREE.Vector3();
const _whiskerL = new THREE.Vector3();
const _whiskerR = new THREE.Vector3();

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function jitter(base: number, span: number): number {
  return clamp01(base + (Math.random() - 0.5) * span);
}

function createTraits(bot: CharacterActor): BotTraits {
  const matchIdx = /_(\d+)$/.exec(bot.id);
  const idx = matchIdx ? parseInt(matchIdx[1], 10) : hashString(bot.id);
  const nameHash = hashString(bot.name);
  const archetype = ARCHETYPES[(idx + (nameHash % 2)) % ARCHETYPES.length];
  const preset = ARCHETYPE_BASE[archetype];
  return {
    archetype,
    aggression: jitter(preset.aggression, 0.18),
    caution: jitter(preset.caution, 0.18),
    curiosity: jitter(preset.curiosity, 0.2),
    patience: jitter(preset.patience, 0.2),
    mistakeRate: clamp01(preset.mistakeRate + (Math.random() - 0.5) * 0.06),
    reactionDelay: Math.max(0.08, preset.reactionDelay + (Math.random() - 0.5) * 0.08),
    preferredSide: (idx + nameHash) % 2 === 0 ? 1 : -1,
    sprintDiscipline: jitter(preset.sprintDiscipline, 0.16),
  };
}

function getOrCreateBrain(bot: CharacterActor, mode: GameMode): BotBrain {
  let brain = brainStore.get(bot);
  if (!brain) {
    const traits = createTraits(bot);
    brain = {
      traits,
      state: 'roam',
      prevState: 'roam',
      simTime: Math.random() * 0.3, // Stagger evaluation ticks across bots
      decisionTimer: 0.05 + Math.random() * 0.15,
      hesitateTimer: 0,
      jukeTimer: 0.5 + Math.random(),
      jukeSign: traits.preferredSide,
      lungeCooldown: 0.5 + Math.random() * 0.6,
      reactionCooldown: 0,
      recoverTimer: 0,
      recoverPhase: 0,
      stallCheckTimer: 0,
      lastProgressPos: bot.position.clone(),
      goalPos: bot.position.clone(),
      hasGoal: false,
      currentTargetId: null,
      chaseDuration: 0,
      targetFrustration: new Map(),
      lastKnownTargets: new Map(),
      dangerZones: [],
      visitedNodes: new Map(),
      searchedNodes: new Map(),
      hidingNodeId: null,
      hidingHoldPos: bot.position.clone(),
      smoothSteer: new THREE.Vector3(),
      lastRole: bot.role,
      lastMode: mode,
      visibleEnemies: [],
      visiblePrey: [],
      visibleFrozenAllies: [],
      nearestThreat: null,
      nearestThreatDist: Infinity,
      audibleAlertPos: null,
      audibleAlertUrgency: 0,
      suspiciousPropPos: null,
    };
    brainStore.set(bot, brain);
  }
  return brain;
}

export function resetBotBrain(bot: CharacterActor): void {
  brainStore.delete(bot);
}

export function getBotDebugInfo(bot: CharacterActor): {
  archetype: PersonalityArchetype;
  state: BotState;
} | null {
  const brain = brainStore.get(bot);
  if (!brain) return null;
  return { archetype: brain.traits.archetype, state: brain.state };
}

function isHunterRole(role: CharacterActor['role']): boolean {
  return role === 'chaser' || role === 'seeker' || role === 'infected';
}

function isPreyRole(role: CharacterActor['role']): boolean {
  return role === 'runner' || role === 'hider' || role === 'survivor';
}

function chooseWeighted<T>(
  items: Array<{ item: T; score: number }>,
  temperature = 0.25
): T {
  let maxScore = -Infinity;
  for (const entry of items) {
    if (entry.score > maxScore) maxScore = entry.score;
  }
  const invT = 1 / Math.max(0.05, temperature);
  let sum = 0;
  const weights: number[] = new Array(items.length);
  for (let i = 0; i < items.length; i++) {
    const w = Math.exp(Math.max(-12, (items[i].score - maxScore) * invT));
    weights[i] = w;
    sum += w;
  }
  let roll = Math.random() * sum;
  for (let i = 0; i < items.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return items[i].item;
  }
  return items[items.length - 1].item;
}

function computeDangerPenalty(brain: BotBrain, x: number, z: number): number {
  let penalty = 0;
  for (const dz of brain.dangerZones) {
    const age = brain.simTime - dz.recordedAt;
    const freshness = clamp01(1 - age / 14);
    const d = Math.hypot(x - dz.x, z - dz.z);
    if (d < 12) {
      penalty += dz.severity * freshness * (1 - d / 12);
    }
  }
  return penalty;
}

function pickPropNearLocation(world: SchoolWorld, pos: THREE.Vector3): PropType {
  let bestType: PropType = 'crate';
  let bestD = Infinity;
  for (const p of world.props) {
    const d = Math.hypot(pos.x - p.x, pos.z - p.z);
    if (d < bestD) {
      bestD = d;
      bestType = p.type;
    }
  }
  if (bestD < 14) return bestType;
  const fallback: PropType[] = ['crate', 'cone', 'bin', 'bench', 'bush'];
  return fallback[Math.floor(Math.random() * fallback.length)];
}

/**
 * Updates realistic sensory awareness (sight cones + LOS raycasts + audible movement cues)
 * and short-term memory without giving bots wallhack omniscience.
 */
function updatePerception(
  bot: CharacterActor,
  brain: BotBrain,
  allActors: CharacterActor[],
  world: SchoolWorld,
  mode: GameMode,
  phase: 'menu' | 'countdown' | 'hiding' | 'playing' | 'ended',
  dt: number
): void {
  const now = brain.simTime;
  brain.visibleEnemies.length = 0;
  brain.visiblePrey.length = 0;
  brain.visibleFrozenAllies.length = 0;
  brain.nearestThreat = null;
  brain.nearestThreatDist = Infinity;
  brain.audibleAlertPos = null;
  brain.audibleAlertUrgency = 0;
  brain.suspiciousPropPos = null;

  // Expire stale target memories & decay frustration
  for (const [id, mem] of brain.lastKnownTargets) {
    if (now - mem.seenAt > 9.0) {
      brain.lastKnownTargets.delete(id);
    }
  }
  for (const [id, f] of brain.targetFrustration) {
    const decayed = f - dt * 0.12;
    if (decayed <= 0) brain.targetFrustration.delete(id);
    else brain.targetFrustration.set(id, decayed);
  }
  // Prune decayed danger zones
  for (let i = brain.dangerZones.length - 1; i >= 0; i--) {
    if (now - brain.dangerZones[i].recordedAt > 14.0) {
      brain.dangerZones.splice(i, 1);
    }
  }

  // Record node freshness when traversing the campus
  const graph = getNavGraph(world);
  const myNodeId = findNearestNavNode(graph, bot.position.x, bot.position.y, bot.position.z);
  const myNode = graph.nodes[myNodeId];
  if (Math.hypot(bot.position.x - myNode.x, bot.position.z - myNode.z) < 4.4) {
    brain.visitedNodes.set(myNodeId, now);
    if (isHunterRole(bot.role)) {
      brain.searchedNodes.set(myNodeId, now);
    }
  }

  const forwardX = Math.sin(bot.yaw);
  const forwardZ = Math.cos(bot.yaw);
  const botIsHunter = isHunterRole(bot.role);

  for (const other of allActors) {
    if (other.id === bot.id || other.role === 'eliminated') continue;

    const dx = other.position.x - bot.position.x;
    const dz = other.position.z - bot.position.z;
    const dist = Math.hypot(dx, dz);

    // Frozen teammates in Freeze Tag emit visual beacon/shout awareness across reasonable range
    if (mode === 'freeze_tag' && other.frozen && !botIsHunter) {
      if (dist < 32 || hasLineOfSight(world, bot.position, other.position)) {
        brain.visibleFrozenAllies.push(other);
      }
      continue;
    }

    if (other.frozen) continue;

    // Determine whether other is a threat, prey, or rival
    const isThreat =
      (mode === 'last_standing' && other.role === 'contender') ||
      (!botIsHunter && isHunterRole(other.role));
    const isPrey =
      (mode === 'last_standing' && other.role === 'contender') ||
      (botIsHunter && isPreyRole(other.role) && other.tagImmunity <= 0);

    if (!isThreat && !isPrey) continue;

    // Visual cone + stealth modifiers
    const invD = dist > 0.01 ? 1 / dist : 1;
    const dot = (dx * invD) * forwardX + (dz * invD) * forwardZ;
    const inVisionCone = dot > -0.35 || dist < 6.5; // ~220 deg awareness + close sixth-sense radius

    let maxSightDist = mode === 'hide_seek' || mode === 'prop_hunt' ? 25.0 : 30.0;
    if (other.crouching && isPrey) maxSightDist *= 0.48;

    // Prop Hunt camouflage: disguised stationary props don't trigger instant target recognition unless suspiciously close!
    let disguiseBlocksSight = false;
    const movingProp = Boolean(other.disguiseProp && other.speedRatio > 0.16);
    if (mode === 'prop_hunt' && other.disguiseProp && isPrey && !movingProp) {
      if (dist > 3.8) {
        disguiseBlocksSight = true;
      }
    }

    const canSee =
      dist < maxSightDist &&
      inVisionCone &&
      !disguiseBlocksSight &&
      hasLineOfSight(world, bot.position, other.position);

    // Audible footstep / jump detection (works through walls at realistic earshot)
    let audibleRadius = 2.0;
    if (other.crouching) {
      audibleRadius = 1.6;
    } else if (!other.grounded && Math.abs(other.velocity.y) > 2.0) {
      audibleRadius = 9.5;
    } else if (other.sprinting || other.speedRatio > 0.78) {
      audibleRadius = 14.5;
    } else if (other.speedRatio > 0.28) {
      audibleRadius = 6.8;
    }
    const canHear = dist < audibleRadius && !(mode === 'prop_hunt' && other.disguiseProp && !movingProp);

    if (canSee) {
      if (isThreat) {
        brain.visibleEnemies.push(other);
        if (dist < brain.nearestThreatDist) {
          brain.nearestThreatDist = dist;
          brain.nearestThreat = other;
        }
      }
      if (isPrey) {
        brain.visiblePrey.push(other);
      }

      // Refresh short-term target memory
      const prevMem = brain.lastKnownTargets.get(other.id);
      if (prevMem) {
        prevMem.pos.copy(other.position);
        prevMem.vel.copy(other.velocity);
        prevMem.seenAt = now;
        prevMem.confident = true;
        prevMem.isMovingProp = movingProp;
      } else {
        brain.lastKnownTargets.set(other.id, {
          id: other.id,
          pos: other.position.clone(),
          vel: other.velocity.clone(),
          seenAt: now,
          confident: true,
          isMovingProp: movingProp,
        });
      }

      // Record danger zone if threat gets dangerously close
      if (isThreat && dist < 11.5 && mode !== 'last_standing') {
        const alreadyNear = brain.dangerZones.some(
          (dz) => Math.hypot(dz.x - other.position.x, dz.z - other.position.z) < 6.0 && now - dz.recordedAt < 3.0
        );
        if (!alreadyNear) {
          brain.dangerZones.push({
            x: other.position.x,
            z: other.position.z,
            severity: clamp01(1.15 - dist / 12),
            recordedAt: now,
          });
        }
      }
    } else if (canHear) {
      // Audible hint — triggers reaction or investigation without full lock-on
      const urgency = clamp01(1 - dist / audibleRadius);
      if (urgency > brain.audibleAlertUrgency) {
        brain.audibleAlertUrgency = urgency;
        if (!brain.audibleAlertPos) brain.audibleAlertPos = new THREE.Vector3();
        brain.audibleAlertPos.copy(other.position);
      }

      if (isThreat && dist < 8.5 && dist < brain.nearestThreatDist) {
        brain.nearestThreatDist = dist;
        brain.nearestThreat = other;
      }

      if (isPrey && phase === 'playing') {
        const prevMem = brain.lastKnownTargets.get(other.id);
        if (!prevMem || now - prevMem.seenAt > 0.8) {
          if (prevMem) {
            prevMem.pos.copy(other.position);
            prevMem.vel.set(0, 0, 0);
            prevMem.seenAt = now;
            prevMem.confident = false;
            prevMem.isMovingProp = movingProp;
          } else {
            brain.lastKnownTargets.set(other.id, {
              id: other.id,
              pos: other.position.clone(),
              vel: new THREE.Vector3(),
              seenAt: now,
              confident: false,
              isMovingProp: movingProp,
            });
          }
        }
      }
    }
  }

  // Prop Hunt Hunter curiosity: notice a nearby prop cluster to inspect
  if (mode === 'prop_hunt' && botIsHunter && phase === 'playing' && brain.visiblePrey.length === 0) {
    let bestProp: THREE.Vector3 | null = null;
    let bestScore = -Infinity;
    for (const p of world.props) {
      const d = Math.hypot(p.x - bot.position.x, p.z - bot.position.z);
      if (d > 24 || d < 2.2) continue;
      const pNode = findNearestNavNode(graph, p.x, p.y, p.z);
      const lastCheck = brain.searchedNodes.get(pNode) ?? -99;
      if (now - lastCheck < 14) continue;
      const score = (26 - d) * 0.04 + brain.traits.curiosity * 0.5;
      if (score > bestScore) {
        bestScore = score;
        bestProp = new THREE.Vector3(p.x, p.y, p.z);
      }
    }
    brain.suspiciousPropPos = bestProp;
  }
}

function selectBestEscapeNode(
  bot: CharacterActor,
  brain: BotBrain,
  world: SchoolWorld,
  threats: CharacterActor[],
  stormRadius: number,
  mode: GameMode
): THREE.Vector3 {
  const graph = getNavGraph(world);
  const myNodeId = findNearestNavNode(graph, bot.position.x, bot.position.y, bot.position.z);
  const myNode = graph.nodes[myNodeId];
  const n = graph.nodes.length;

  // Candidate pool: neighbors + 2-hop / bounce pad hubs
  const candidates: Array<{ item: THREE.Vector3; score: number }> = [];

  for (let i = 0; i < graph.nodes.length; i++) {
    const node = graph.nodes[i];
    if (i === myNodeId) continue;
    const travel = graph.distMatrix[myNodeId * n + i];
    if (travel > 34 || travel < 4) continue;

    // Storm safety check
    if (mode === 'last_standing' && Math.hypot(node.x, node.z) > stormRadius * 0.82) continue;

    let minThreatDist = Infinity;
    let awayAlignment = 0;
    for (const t of threats) {
      const td = Math.hypot(node.x - t.position.x, node.z - t.position.z);
      if (td < minThreatDist) minThreatDist = td;
      const toNodeX = node.x - bot.position.x;
      const toNodeZ = node.z - bot.position.z;
      const awayX = bot.position.x - t.position.x;
      const awayZ = bot.position.z - t.position.z;
      const l1 = Math.hypot(toNodeX, toNodeZ) || 1;
      const l2 = Math.hypot(awayX, awayZ) || 1;
      awayAlignment += (toNodeX / l1) * (awayX / l2) + (toNodeZ / l1) * (awayZ / l2);
    }

    // Penalize routes that pass straight toward nearest threat
    const dangerPen = computeDangerPenalty(brain, node.x, node.z);
    const lastVisit = brain.visitedNodes.get(i) ?? -99;
    const freshness = clamp01((brain.simTime - lastVisit) / 14);
    const bounceBonus =
      node.tag === 'elevated' || myNode.neighbors.some((e) => e.id === i && e.isBounce)
        ? 0.45 * (0.4 + brain.traits.curiosity * 0.6)
        : 0;
    const schoolCoverBonus = node.tag === 'school' ? 0.25 * brain.traits.caution : 0;

    let score =
      minThreatDist * 0.09 +
      awayAlignment * 0.65 +
      freshness * 0.45 +
      bounceBonus +
      schoolCoverBonus -
      dangerPen * 0.9 -
      travel * 0.025;

    // Slight imperfection based on mistakeRate
    if (Math.random() < brain.traits.mistakeRate * 0.5) {
      score += (Math.random() - 0.5) * 0.7;
    }

    candidates.push({
      item: new THREE.Vector3(node.x, node.y, node.z),
      score,
    });
  }

  if (candidates.length === 0) {
    // Fallback vector directly away from nearest threat
    const t = threats[0];
    if (t) {
      _tmp.subVectors(bot.position, t.position).setY(0);
      if (_tmp.lengthSq() > 0.01) _tmp.normalize();
      return bot.position.clone().addScaledVector(_tmp, 12);
    }
    return new THREE.Vector3(0, 0, 0);
  }

  candidates.sort((a, b) => b.score - a.score);
  return chooseWeighted(candidates.slice(0, 4), 0.18 + brain.traits.mistakeRate * 0.4);
}

function selectRoamOrSearchNode(
  bot: CharacterActor,
  brain: BotBrain,
  world: SchoolWorld,
  mode: GameMode,
  stormRadius: number,
  preferHidingSpots: boolean
): THREE.Vector3 {
  const graph = getNavGraph(world);
  const myNodeId = findNearestNavNode(graph, bot.position.x, bot.position.y, bot.position.z);
  const n = graph.nodes.length;
  const now = brain.simTime;

  const candidates: Array<{ item: THREE.Vector3; score: number }> = [];

  if (preferHidingSpots) {
    for (const spot of world.hidingSpots) {
      const nodeId = findNearestNavNode(graph, spot.x, spot.y, spot.z);
      const dist = Math.hypot(spot.x - bot.position.x, spot.z - bot.position.z);
      if (dist < 3.5) continue;
      const lastSearched = brain.searchedNodes.get(nodeId) ?? -99;
      const unsearchedBonus = clamp01((now - lastSearched) / 22) * 1.4;
      const distFactor = -dist * 0.02;
      const personalityBias =
        brain.traits.archetype === 'strategic' ? unsearchedBonus * 0.35 : Math.random() * 0.25;
      candidates.push({
        item: spot.clone(),
        score: unsearchedBonus + distFactor + personalityBias,
      });
    }
  }

  for (let i = 0; i < graph.nodes.length; i++) {
    const node = graph.nodes[i];
    if (i === myNodeId) continue;
    if (mode === 'last_standing' && Math.hypot(node.x, node.z) > stormRadius * 0.72) continue;

    const travel = graph.distMatrix[myNodeId * n + i];
    if (travel > 45) continue;

    const mapUsed = preferHidingSpots ? brain.searchedNodes : brain.visitedNodes;
    const lastSeen = mapUsed.get(i) ?? -99;
    const ageScore = clamp01((now - lastSeen) / 20);
    const dangerPen = computeDangerPenalty(brain, node.x, node.z);

    let tagBonus = 0;
    if (brain.traits.archetype === 'playful' && (node.tag === 'playground' || node.tag === 'elevated')) {
      tagBonus = 0.45;
    } else if (brain.traits.archetype === 'strategic' && (node.tag === 'school' || node.tag === 'courtyard')) {
      tagBonus = 0.3;
    } else if (brain.traits.archetype === 'cautious' && node.tag === 'perimeter') {
      tagBonus = 0.28;
    }

    const distSweetSpot = 1 - Math.abs(travel - 18) / 28;
    const score =
      ageScore * 1.35 +
      distSweetSpot * 0.45 +
      tagBonus -
      dangerPen * 0.85;

    candidates.push({
      item: new THREE.Vector3(node.x, node.y, node.z),
      score,
    });
  }

  if (candidates.length === 0) {
    return new THREE.Vector3((Math.random() - 0.5) * 16, 0, (Math.random() - 0.5) * 16);
  }
  candidates.sort((a, b) => b.score - a.score);
  const topN = brain.traits.archetype === 'unpredictable' ? 6 : 4;
  return chooseWeighted(candidates.slice(0, topN), 0.22 + brain.traits.mistakeRate * 0.5);
}

function selectHidingSpot(
  bot: CharacterActor,
  brain: BotBrain,
  allActors: CharacterActor[],
  world: SchoolWorld,
  mode: GameMode
): THREE.Vector3 {
  const candidates: Array<{ item: THREE.Vector3; score: number }> = [];

  for (const spot of world.hidingSpots) {
    const distFromSeekerSpawn = Math.hypot(
      spot.x - world.seekerSpawn.x,
      spot.z - world.seekerSpawn.z
    );

    // Avoid crowding with other hiders
    let crowdPenalty = 0;
    for (const other of allActors) {
      if (other.id === bot.id || isHunterRole(other.role)) continue;
      const d = Math.hypot(other.position.x - spot.x, other.position.z - spot.z);
      if (d < 6.0) crowdPenalty += (6.0 - d) * 0.35;
    }

    // In Prop Hunt, bias toward spots that have actual props nearby!
    let propCoverBonus = 0;
    if (mode === 'prop_hunt') {
      for (const p of world.props) {
        const pd = Math.hypot(p.x - spot.x, p.z - spot.z);
        if (pd < 5.5) {
          propCoverBonus = Math.max(propCoverBonus, (5.5 - pd) * 0.22);
        }
      }
    }

    // Strategic/cautious bots favor deeper rooms & elevated corners away from seeker spawn
    const depthBonus = clamp01(distFromSeekerSpawn / 38) * (0.65 + brain.traits.caution * 0.65);
    const travel = Math.hypot(spot.x - bot.position.x, spot.z - bot.position.z);
    const reachability = -travel * 0.015;

    // Slight randomness so bots spread differently each match
    const quirk =
      brain.traits.archetype === 'playful' || brain.traits.archetype === 'unpredictable'
        ? (Math.random() - 0.5) * 0.5
        : (Math.random() - 0.5) * 0.2;

    candidates.push({
      item: spot.clone(),
      score: depthBonus + propCoverBonus + reachability - crowdPenalty + quirk,
    });
  }

  candidates.sort((a, b) => b.score - a.score);
  const picked = chooseWeighted(candidates.slice(0, 4), 0.2 + brain.traits.mistakeRate * 0.4);
  // Subtle natural offset so bot sits tucked slightly near cover rather than exact grid center
  picked.x = THREE.MathUtils.clamp(picked.x + (Math.random() - 0.5) * 1.4, -world.arenaHalfSize + 3, world.arenaHalfSize - 3);
  picked.z = THREE.MathUtils.clamp(picked.z + (Math.random() - 0.5) * 1.4, -world.arenaHalfSize + 3, world.arenaHalfSize - 3);
  return picked;
}

/**
 * Utility-based Finite State Machine evaluator: scores valid states using
 * mode context, personality traits, memory, and hysteresis so bots make varied,
 * human-like decisions without ping-ponging.
 */
function evaluateStateMachine(
  bot: CharacterActor,
  brain: BotBrain,
  allActors: CharacterActor[],
  world: SchoolWorld,
  mode: GameMode,
  phase: 'menu' | 'countdown' | 'hiding' | 'playing' | 'ended',
  stormRadius: number
): void {
  const t = brain.traits;
  const now = brain.simTime;
  const botIsHunter = isHunterRole(bot.role);
  const hysteresis = 0.22;

  // 1. Menu showcase: playful lively roaming across campus
  if (phase === 'menu') {
    if (!brain.hasGoal || bot.position.distanceTo(brain.goalPos) < 2.4 || brain.decisionTimer <= 0) {
      brain.goalPos.copy(selectRoamOrSearchNode(bot, brain, world, 'tag', stormRadius, false));
      brain.hasGoal = true;
      brain.state = 'roam';
      brain.decisionTimer = 2.6 + Math.random() * 2.2;
    }
    return;
  }

  // 2. Hiding phase setup
  if (phase === 'hiding') {
    if (botIsHunter) {
      brain.state = 'hesitate';
      brain.hasGoal = false;
      return;
    }
    if (mode === 'prop_hunt' && !bot.disguiseProp) {
      // Pick believable prop soon after hiding starts
      const propChoice = pickPropNearLocation(world, brain.hasGoal ? brain.goalPos : bot.position);
      setActorDisguise(bot, propChoice);
    }
    if (brain.state !== 'hide' || !brain.hasGoal) {
      brain.hidingHoldPos.copy(selectHidingSpot(bot, brain, allActors, world, mode));
      brain.goalPos.copy(brain.hidingHoldPos);
      brain.hasGoal = true;
      brain.state = 'hide';
      if (mode === 'prop_hunt') {
        setActorDisguise(bot, pickPropNearLocation(world, brain.hidingHoldPos));
      }
    }
    return;
  }

  const actions: Array<{ item: BotState; score: number }> = [];

  // Calculate Infection dynamic survivor pressure (survivors get sharper & more evasive as swarm grows)
  let activeSurvivors = 0;
  let totalPlaying = 0;
  if (mode === 'infection') {
    for (const a of allActors) {
      if (a.role === 'eliminated') continue;
      totalPlaying++;
      if (a.role === 'survivor') activeSurvivors++;
    }
  }
  const infectionPressure =
    mode === 'infection' && totalPlaying > 1 ? 1 - activeSurvivors / totalPlaying : 0;

  if (mode === 'last_standing') {
    const distFromCenter = Math.hypot(bot.position.x, bot.position.z);
    const stormUrgency = clamp01((distFromCenter - stormRadius * 0.64) / Math.max(2, stormRadius * 0.34));

    if (stormUrgency > 0.25) {
      actions.push({ item: 'flee', score: 0.75 + stormUrgency * 1.15 });
    }

    // Score chasing/bumping a contender near the ring edge
    let bestTarget: CharacterActor | null = null;
    let bestTargetScore = -Infinity;
    for (const rival of brain.visiblePrey) {
      const d = bot.position.distanceTo(rival.position);
      const rivalEdge = clamp01(Math.hypot(rival.position.x, rival.position.z) / Math.max(4, stormRadius));
      const frust = brain.targetFrustration.get(rival.id) ?? 0;
      const sc = (1 - d / 26) * 0.75 + rivalEdge * 0.7 + t.aggression * 0.45 - frust * 0.6;
      if (sc > bestTargetScore) {
        bestTargetScore = sc;
        bestTarget = rival;
      }
    }

    if (bestTarget && stormUrgency < 0.65) {
      actions.push({
        item: 'pursue',
        score: Math.max(0.2, bestTargetScore) + (brain.state === 'pursue' ? hysteresis : 0),
      });
    }

    actions.push({
      item: 'roam',
      score: 0.48 + (1 - stormUrgency) * 0.2 + (brain.state === 'roam' ? hysteresis * 0.6 : 0),
    });

    const chosen = chooseWeighted(actions, 0.14 + t.mistakeRate * 0.3);
    applyChosenState(bot, brain, chosen, bestTarget, null, allActors, world, mode, stormRadius);
    return;
  }

  // ==================== HUNTER ROLE UTILITY ====================
  if (botIsHunter) {
    let bestPrey: CharacterActor | null = null;
    let bestPreyScore = -Infinity;

    for (const prey of brain.visiblePrey) {
      const d = bot.position.distanceTo(prey.position);
      const frust = brain.targetFrustration.get(prey.id) ?? 0;
      const movingPropBonus = mode === 'prop_hunt' && prey.disguiseProp && prey.speedRatio > 0.16 ? 0.55 : 0;

      // Opportunistic bots prefer closer or isolated targets; strategic bots factor speed/intercept
      const distScore = clamp01(1 - d / 28) * 1.05;
      const isolatedBonus =
        t.archetype === 'opportunistic' && prey.stamina < 40 ? 0.25 : 0;
      const sc = distScore + movingPropBonus + isolatedBonus + t.aggression * 0.35 - frust * 0.65;

      if (sc > bestPreyScore) {
        bestPreyScore = sc;
        bestPrey = prey;
      }
    }

    if (bestPrey) {
      actions.push({
        item: 'pursue',
        score: 0.65 + bestPreyScore + (brain.state === 'pursue' ? hysteresis : 0),
      });
    }

    // Check short-term memory for last-known prey or audible sound or suspicious prop
    let bestMem: TargetMemory | null = null;
    let bestMemScore = -Infinity;
    for (const [, mem] of brain.lastKnownTargets) {
      const age = now - mem.seenAt;
      if (age > 7.5) continue;
      const frust = brain.targetFrustration.get(mem.id) ?? 0;
      const d = bot.position.distanceTo(mem.pos);
      const sc = clamp01(1 - age / 7.5) * 0.8 + clamp01(1 - d / 30) * 0.4 + (mem.confident ? 0.25 : 0) - frust * 0.5;
      if (sc > bestMemScore) {
        bestMemScore = sc;
        bestMem = mem;
      }
    }

    if (bestMem || brain.audibleAlertUrgency > 0.25 || brain.suspiciousPropPos) {
      const invBase = bestMem
        ? 0.52 + bestMemScore * 0.65
        : brain.audibleAlertPos
          ? 0.48 + brain.audibleAlertUrgency * 0.55
          : 0.46 + t.curiosity * 0.4;
      actions.push({
        item: 'investigate',
        score: invBase + (brain.state === 'investigate' ? hysteresis : 0),
      });
    }

    // Search campus (in Freeze Tag, strategic/patient hunters sometimes patrol near frozen runners to ambush rescuers)
    let guardPos: THREE.Vector3 | null = null;
    if (mode === 'freeze_tag' && !bestPrey && t.patience > 0.55) {
      const frozenOne = allActors.find((a) => a.frozen && !isHunterRole(a.role));
      if (frozenOne) {
        guardPos = frozenOne.position;
      }
    }

    actions.push({
      item: 'search',
      score:
        (mode === 'freeze_tag' ? 0.44 + t.patience * 0.2 : 0.42 + t.curiosity * 0.18) +
        (brain.state === 'search' ? hysteresis : 0),
    });

    const chosen = chooseWeighted(actions, 0.14 + t.mistakeRate * 0.35);
    applyChosenState(bot, brain, chosen, bestPrey, bestMem, allActors, world, mode, stormRadius, guardPos);
    return;
  }

  // ==================== PREY / RUNNER / HIDER / SURVIVOR UTILITY ====================
  const threat = brain.nearestThreat;
  const threatDist = brain.nearestThreatDist;
  const panicThreshold = 13.0 + t.caution * 6.5 + infectionPressure * 4.0;

  if (threat && threatDist < panicThreshold) {
    const urgency = clamp01(1 - threatDist / panicThreshold);
    const fleeScore =
      0.72 +
      urgency * (0.95 + t.caution * 0.45) +
      infectionPressure * 0.35 +
      (brain.state === 'flee' ? hysteresis : 0);
    actions.push({ item: 'flee', score: fleeScore });
  } else if (brain.audibleAlertUrgency > 0.38 && mode !== 'hide_seek' && mode !== 'prop_hunt') {
    // Heard footsteps nearby even without seeing hunter yet
    actions.push({
      item: 'flee',
      score: 0.45 + brain.audibleAlertUrgency * 0.5 * t.caution,
    });
  }

  // Freeze Tag: rescue frozen teammate if reasonably safe (avoid suicide runs if hunter is guarding closely!)
  let bestRescueTarget: CharacterActor | null = null;
  if (mode === 'freeze_tag' && brain.visibleFrozenAllies.length > 0) {
    let bestRescueScore = -Infinity;
    for (const ally of brain.visibleFrozenAllies) {
      const d = bot.position.distanceTo(ally.position);
      let guardDist = Infinity;
      for (const other of allActors) {
        if (isHunterRole(other.role)) {
          const hd = other.position.distanceTo(ally.position);
          if (hd < guardDist) guardDist = hd;
        }
      }
      // Is a hunter camping/guarding this frozen teammate?
      const isGuarded = guardDist < 7.8;
      const safetyFactor = isGuarded
        ? -0.85 * (0.4 + t.caution * 0.8) + t.aggression * 0.25
        : clamp01((guardDist - 7.5) / 14) * 0.75;
      const distBonus = clamp01(1 - d / 28) * 0.7;
      const sc = 0.55 + safetyFactor + distBonus + ally.freezeThawProgress * 0.55;
      if (sc > bestRescueScore) {
        bestRescueScore = sc;
        bestRescueTarget = ally;
      }
    }
    if (bestRescueTarget && bestRescueScore > 0.25) {
      actions.push({
        item: 'rescue',
        score: bestRescueScore + (brain.state === 'rescue' ? hysteresis : 0),
      });
    }
  }

  // Classic Tag / Freeze Tag cooperative distraction: playful/aggressive/strategic runners
  // occasionally lure an approaching chaser away from a group or frozen ally
  if (
    (mode === 'tag' || mode === 'freeze_tag') &&
    threat &&
    threatDist > 7.5 &&
    threatDist < 16.0 &&
    (t.archetype === 'playful' || t.archetype === 'strategic' || t.archetype === 'aggressive')
  ) {
    const distractBonus =
      mode === 'freeze_tag' && brain.visibleFrozenAllies.length > 0 ? 0.35 : 0.15;
    actions.push({
      item: 'distract',
      score: 0.45 + distractBonus + t.aggression * 0.28 - t.caution * 0.25,
    });
  }

  // Hide & Seek / Prop Hunt hiding vs relocating
  if (mode === 'hide_seek' || mode === 'prop_hunt') {
    const spotThreat = threat ? threat.position.distanceTo(brain.hidingHoldPos) : Infinity;
    const spotCompromised =
      (threat && threatDist < (mode === 'prop_hunt' ? 4.6 : 8.5)) ||
      (spotThreat < 6.0 && brain.visibleEnemies.length > 0);

    if (!spotCompromised) {
      actions.push({
        item: 'hide',
        score: 0.78 + t.patience * 0.42 + (brain.state === 'hide' ? hysteresis : 0),
      });
    } else if (mode === 'prop_hunt' && bot.disguiseProp) {
      // Compromised prop breaks lock and bolts!
      bot.propLocked = false;
    }

    actions.push({
      item: 'roam',
      score: 0.3 + (1 - t.patience) * 0.28,
    });
  } else {
    actions.push({
      item: 'roam',
      score: 0.48 + t.curiosity * 0.15 + (brain.state === 'roam' ? hysteresis * 0.7 : 0),
    });
  }

  const chosen = chooseWeighted(actions, 0.15 + t.mistakeRate * 0.35);
  applyChosenState(
    bot,
    brain,
    chosen,
    bestRescueTarget,
    null,
    allActors,
    world,
    mode,
    stormRadius
  );
}

function applyChosenState(
  bot: CharacterActor,
  brain: BotBrain,
  nextState: BotState,
  primaryActor: CharacterActor | null,
  memTarget: TargetMemory | null,
  allActors: CharacterActor[],
  world: SchoolWorld,
  mode: GameMode,
  stormRadius: number,
  guardPos: THREE.Vector3 | null = null
): void {
  const changed = nextState !== brain.state;
  if (changed) {
    brain.prevState = brain.state;
    brain.state = nextState;

    // Brief human-like hesitation when suddenly switching strategies (unless panic-fleeing from immediate contact)
    if (
      nextState !== 'recover' &&
      !(nextState === 'flee' && brain.nearestThreatDist < 6.5) &&
      Math.random() < 0.28 + brain.traits.mistakeRate * 0.5
    ) {
      brain.hesitateTimer = brain.traits.reactionDelay * (0.6 + Math.random() * 0.8);
    }
  }

  if (nextState === 'pursue' && primaryActor) {
    if (brain.currentTargetId !== primaryActor.id) {
      brain.currentTargetId = primaryActor.id;
      brain.chaseDuration = 0;
    }
    // Predictive intercept lead scaled by distance
    const dist = bot.position.distanceTo(primaryActor.position);
    const leadTime = clamp01(dist / 18) * 0.45;
    brain.goalPos
      .copy(primaryActor.position)
      .addScaledVector(primaryActor.velocity, leadTime);
    brain.hasGoal = true;
    brain.decisionTimer = 0.22 + Math.random() * 0.12;
  } else if (nextState === 'investigate') {
    brain.currentTargetId = null;
    if (memTarget) {
      // Predict slightly along last seen velocity
      brain.goalPos
        .copy(memTarget.pos)
        .addScaledVector(memTarget.vel, 0.65);
    } else if (brain.audibleAlertPos) {
      brain.goalPos.copy(brain.audibleAlertPos);
    } else if (brain.suspiciousPropPos) {
      brain.goalPos.copy(brain.suspiciousPropPos);
    }
    brain.hasGoal = true;
    brain.decisionTimer = 0.45 + Math.random() * 0.3;
  } else if (nextState === 'flee') {
    brain.currentTargetId = null;
    const threats = brain.visibleEnemies.length > 0
      ? brain.visibleEnemies
      : brain.nearestThreat
        ? [brain.nearestThreat]
        : [];
    if (mode === 'last_standing' && Math.hypot(bot.position.x, bot.position.z) > stormRadius * 0.72) {
      // Run inward toward safe high ground / center
      const inwardAngle = Math.atan2(-bot.position.z, -bot.position.x) + (Math.random() - 0.5) * 0.45;
      brain.goalPos.set(
        bot.position.x + Math.cos(inwardAngle) * 12,
        0,
        bot.position.z + Math.sin(inwardAngle) * 12
      );
    } else if (changed || !brain.hasGoal || bot.position.distanceTo(brain.goalPos) < 3.2 || brain.decisionTimer <= 0) {
      brain.goalPos.copy(selectBestEscapeNode(bot, brain, world, threats, stormRadius, mode));
    }
    brain.hasGoal = true;
    brain.decisionTimer = 0.4 + Math.random() * 0.25;
  } else if (nextState === 'rescue' && primaryActor) {
    brain.currentTargetId = primaryActor.id;
    brain.goalPos.copy(primaryActor.position);
    brain.hasGoal = true;
    brain.decisionTimer = 0.35;
  } else if (nextState === 'distract' && brain.nearestThreat) {
    // Kiting tangent around the threat at ~10m range
    const toMeX = bot.position.x - brain.nearestThreat.position.x;
    const toMeZ = bot.position.z - brain.nearestThreat.position.z;
    const len = Math.hypot(toMeX, toMeZ) || 1;
    const tangX = (-toMeZ / len) * brain.traits.preferredSide;
    const tangZ = (toMeX / len) * brain.traits.preferredSide;
    brain.goalPos.set(
      THREE.MathUtils.clamp(bot.position.x + tangX * 8 + (toMeX / len) * 3, -world.arenaHalfSize + 4, world.arenaHalfSize - 4),
      0,
      THREE.MathUtils.clamp(bot.position.z + tangZ * 8 + (toMeZ / len) * 3, -world.arenaHalfSize + 4, world.arenaHalfSize - 4)
    );
    brain.hasGoal = true;
    brain.decisionTimer = 0.55;
  } else if (nextState === 'hide') {
    brain.currentTargetId = null;
    if (changed || !brain.hasGoal || brain.hidingHoldPos.lengthSq() < 0.01) {
      brain.hidingHoldPos.copy(selectHidingSpot(bot, brain, allActors, world, mode));
    }
    brain.goalPos.copy(brain.hidingHoldPos);
    brain.hasGoal = true;
    brain.decisionTimer = 0.75;
  } else if (nextState === 'search' || nextState === 'roam') {
    brain.currentTargetId = null;
    const reachedGoal = brain.hasGoal && Math.hypot(bot.position.x - brain.goalPos.x, bot.position.z - brain.goalPos.z) < 2.6;
    if (changed || !brain.hasGoal || reachedGoal || brain.decisionTimer <= 0) {
      if (nextState === 'search' && guardPos && Math.random() < 0.45) {
        const orbitAngle = Math.random() * Math.PI * 2;
        brain.goalPos.set(
          THREE.MathUtils.clamp(guardPos.x + Math.cos(orbitAngle) * 5.2, -world.arenaHalfSize + 4, world.arenaHalfSize - 4),
          0,
          THREE.MathUtils.clamp(guardPos.z + Math.sin(orbitAngle) * 5.2, -world.arenaHalfSize + 4, world.arenaHalfSize - 4)
        );
      } else {
        const preferHiding = nextState === 'search';
        brain.goalPos.copy(selectRoamOrSearchNode(bot, brain, world, mode, stormRadius, preferHiding));
      }
      brain.hasGoal = true;
      brain.decisionTimer = 2.0 + Math.random() * 1.8;
    } else {
      brain.decisionTimer = 0.4;
    }
  }
}

function applyObstacleAvoidance(bot: CharacterActor, world: SchoolWorld, steer: THREE.Vector3): void {
  _avoid.set(0, 0, 0);
  const lookDist = 2.15;
  const lookAheadX = bot.position.x + steer.x * lookDist;
  const lookAheadZ = bot.position.z + steer.z * lookDist;

  // Soft perimeter boundary repulsion
  const bound = world.arenaHalfSize - 2.6;
  if (lookAheadX > bound) _avoid.x -= (lookAheadX - bound) * 0.95 + 0.5;
  if (lookAheadX < -bound) _avoid.x += (-bound - lookAheadX) * 0.95 + 0.5;
  if (lookAheadZ > bound) _avoid.z -= (lookAheadZ - bound) * 0.95 + 0.5;
  if (lookAheadZ < -bound) _avoid.z += (-bound - lookAheadZ) * 0.95 + 0.5;

  // Dual feeler points (+/- 32 deg) for smoother obstacle hugging
  const cosA = 0.848;
  const sinA = 0.53;
  _whiskerL.set(
    bot.position.x + (steer.x * cosA - steer.z * sinA) * 1.65,
    0,
    bot.position.z + (steer.x * sinA + steer.z * cosA) * 1.65
  );
  _whiskerR.set(
    bot.position.x + (steer.x * cosA + steer.z * sinA) * 1.65,
    0,
    bot.position.z + (-steer.x * sinA + steer.z * cosA) * 1.65
  );

  for (const c of world.colliders) {
    if (bot.position.y + 0.45 >= c.maxY || bot.position.y + 1.65 <= c.minY) continue;
    const cx = (c.minX + c.maxX) * 0.5;
    const cz = (c.minZ + c.maxZ) * 0.5;
    const hw = (c.maxX - c.minX) * 0.5 + 1.05;
    const hd = (c.maxZ - c.minZ) * 0.5 + 1.05;

    const hitCenter = Math.abs(lookAheadX - cx) < hw && Math.abs(lookAheadZ - cz) < hd;
    const hitLeft = Math.abs(_whiskerL.x - cx) < hw * 0.92 && Math.abs(_whiskerL.z - cz) < hd * 0.92;
    const hitRight = Math.abs(_whiskerR.x - cx) < hw * 0.92 && Math.abs(_whiskerR.z - cz) < hd * 0.92;

    if (hitCenter || hitLeft || hitRight) {
      const dx = bot.position.x - cx;
      const dz = bot.position.z - cz;
      const len = Math.hypot(dx, dz) || 1;
      const weight = hitCenter ? 1.25 : 0.72;
      _avoid.x += (dx / len) * weight;
      _avoid.z += (dz / len) * weight;
      // Add slight tangential nudge when one whisker hits so bot slides cleanly around corners
      if (hitLeft && !hitRight) {
        _avoid.x += steer.z * 0.65;
        _avoid.z += -steer.x * 0.65;
      } else if (hitRight && !hitLeft) {
        _avoid.x += -steer.z * 0.65;
        _avoid.z += steer.x * 0.65;
      }
    }
  }

  if (_avoid.lengthSq() > 0.001) {
    steer.add(_avoid);
    if (steer.lengthSq() > 0.001) steer.normalize();
  }
}

export function computeBotDecision(
  bot: CharacterActor,
  allActors: CharacterActor[],
  world: SchoolWorld,
  mode: GameMode,
  phase: 'menu' | 'countdown' | 'hiding' | 'playing' | 'ended',
  stormRadius: number,
  dt: number
): BotDecision {
  if (bot.frozen || bot.role === 'eliminated') {
    return { moveX: 0, moveZ: 0, sprint: false, jump: false, crouch: false, lunge: false };
  }

  const brain = getOrCreateBrain(bot, mode);
  brain.simTime += dt;
  brain.decisionTimer -= dt;
  brain.jukeTimer -= dt;
  if (brain.lungeCooldown > 0) brain.lungeCooldown = Math.max(0, brain.lungeCooldown - dt);
  if (brain.reactionCooldown > 0) brain.reactionCooldown = Math.max(0, brain.reactionCooldown - dt);

  // Reset short-term mode state if role/mode transitioned mid-session (e.g. Classic Tag swap)
  if (brain.lastMode !== mode) {
    brain.lastMode = mode;
    brain.hasGoal = false;
    brain.searchedNodes.clear();
    brain.targetFrustration.clear();
  }
  if (brain.lastRole !== bot.role) {
    brain.lastRole = bot.role;
    brain.hasGoal = false;
    brain.currentTargetId = null;
    brain.chaseDuration = 0;
    brain.decisionTimer = 0; // React immediately when tagged!
  }

  // Wait cleanly at Seeker spawn during hiding countdown
  if (phase === 'hiding' && isHunterRole(bot.role)) {
    return { moveX: 0, moveZ: 0, sprint: false, jump: false, crouch: false, lunge: false };
  }

  // Update sightlines, sound alerts, and short-term memory
  updatePerception(bot, brain, allActors, world, mode, phase, dt);

  // Track chase frustration so hunters don't tunnel one runner forever
  if (brain.state === 'pursue' && brain.currentTargetId) {
    brain.chaseDuration += dt;
    if (brain.chaseDuration > 5.5) {
      const prev = brain.targetFrustration.get(brain.currentTargetId) ?? 0;
      brain.targetFrustration.set(brain.currentTargetId, Math.min(1.5, prev + dt * 0.25));
    }
  } else {
    brain.chaseDuration = Math.max(0, brain.chaseDuration - dt * 2);
  }

  // Emergency immediate interrupt if a threat closes in while unaware/roaming/hiding
  const immediateDanger =
    brain.nearestThreat !== null &&
    brain.nearestThreatDist < 8.5 &&
    brain.state !== 'flee' &&
    brain.state !== 'recover' &&
    !isHunterRole(bot.role) &&
    mode !== 'last_standing' &&
    brain.reactionCooldown <= 0;

  // Stuck detection & intelligent multi-stage recovery
  let jump = false;
  const tryingToMove = brain.state !== 'hide' && brain.state !== 'hesitate';
  brain.stallCheckTimer += dt;
  if (brain.stallCheckTimer >= 0.45) {
    const progress = bot.position.distanceTo(brain.lastProgressPos);
    brain.lastProgressPos.copy(bot.position);
    brain.stallCheckTimer = 0;

    if (tryingToMove && progress < 0.38 && bot.speedRatio > 0.08) {
      brain.recoverTimer += 0.45;
    } else {
      brain.recoverTimer = Math.max(0, brain.recoverTimer - 0.5);
    }

    if (brain.recoverTimer >= 0.9 && brain.state !== 'recover') {
      brain.prevState = brain.state;
      brain.state = 'recover';
      brain.recoverPhase = (brain.recoverPhase + 1) % 3;
      brain.recoverTimer = 0.65;
      jump = bot.grounded;
      // Switch side & pick a fresh alternate waypoint
      brain.jukeSign = brain.jukeSign === 1 ? -1 : 1;
      brain.hasGoal = false;
    }
  }

  if (brain.state === 'recover') {
    brain.recoverTimer -= dt;
    if (brain.recoverTimer <= 0) {
      brain.state = brain.prevState === 'recover' ? 'roam' : brain.prevState;
      brain.decisionTimer = 0;
    } else {
      const angle = bot.yaw + brain.jukeSign * (brain.recoverPhase === 1 ? 1.7 : 2.35);
      _steer.set(Math.sin(angle), 0, Math.cos(angle)).normalize();
      return {
        moveX: _steer.x,
        moveZ: _steer.z,
        sprint: false,
        jump,
        crouch: false,
        lunge: false,
      };
    }
  }

  // Human hesitation pause
  if (brain.hesitateTimer > 0) {
    brain.hesitateTimer -= dt;
    brain.smoothSteer.multiplyScalar(Math.max(0, 1 - dt * 10));
    return {
      moveX: brain.smoothSteer.x * 0.25,
      moveZ: brain.smoothSteer.z * 0.25,
      sprint: false,
      jump: false,
      crouch: false,
      lunge: false,
    };
  }

  // Periodic or interrupt-driven utility evaluation
  if (immediateDanger) {
    brain.reactionCooldown = brain.traits.reactionDelay;
    evaluateStateMachine(bot, brain, allActors, world, mode, phase, stormRadius);
  } else if (brain.decisionTimer <= 0) {
    evaluateStateMachine(bot, brain, allActors, world, mode, phase, stormRadius);
  }

  // Execute current FSM state movement & actions
  let sprint = false;
  let crouch = false;
  let lunge = false;
  _steer.set(0, 0, 0);

  if (brain.state === 'hide') {
    const distToSpot = Math.hypot(
      bot.position.x - brain.hidingHoldPos.x,
      bot.position.z - brain.hidingHoldPos.z
    );
    if (distToSpot > 1.7) {
      resolveNavSteerTarget(world, bot.position, brain.hidingHoldPos, _navTarget);
      _steer.subVectors(_navTarget, bot.position).setY(0);
      if (_steer.lengthSq() > 0.01) _steer.normalize();
      sprint = phase === 'hiding' && bot.stamina > 25;
      if (bot.disguiseProp) bot.propLocked = false;
    } else {
      _steer.set(0, 0, 0);
      crouch = mode === 'hide_seek' && phase === 'playing';
      if (mode === 'prop_hunt' && bot.disguiseProp) {
        bot.propLocked = true;
      }
    }
  } else if (brain.state === 'rescue' && brain.currentTargetId) {
    const ally = allActors.find((a) => a.id === brain.currentTargetId);
    if (!ally || !ally.frozen) {
      brain.decisionTimer = 0;
    } else {
      const dist = bot.position.distanceTo(ally.position);
      if (dist > 1.45) {
        resolveNavSteerTarget(world, bot.position, ally.position, _navTarget);
        _steer.subVectors(_navTarget, bot.position).setY(0);
        if (_steer.lengthSq() > 0.01) _steer.normalize();
        sprint = dist > 5.5 && bot.stamina > 35;
      } else {
        // Hold steady next to frozen teammate to thaw them!
        _steer.set(0, 0, 0);
      }
    }
  } else if (brain.hasGoal) {
    // Live update goal if actively pursuing a visible target
    let liveTarget: CharacterActor | null = null;
    if (brain.state === 'pursue' && brain.currentTargetId) {
      liveTarget = brain.visiblePrey.find((p) => p.id === brain.currentTargetId) ?? null;
      if (liveTarget) {
        const d = bot.position.distanceTo(liveTarget.position);
        const lead = clamp01(d / 18) * 0.42;
        brain.goalPos
          .copy(liveTarget.position)
          .addScaledVector(liveTarget.velocity, lead);
      }
    }

    resolveNavSteerTarget(world, bot.position, brain.goalPos, _navTarget);
    _steer.subVectors(_navTarget, bot.position).setY(0);
    const goalDist = _steer.length();
    if (goalDist > 0.2) {
      _steer.normalize();
    } else {
      _steer.set(0, 0, 0);
    }

    // Add natural evasive lateral juking when actively being chased closely
    if (brain.state === 'flee' && brain.nearestThreat && brain.nearestThreatDist < 12.5) {
      if (brain.jukeTimer <= 0) {
        brain.jukeTimer = 0.65 + Math.random() * 0.85;
        if (Math.random() < 0.62) brain.jukeSign = brain.jukeSign === 1 ? -1 : 1;
      }
      const jukeAmp = brain.traits.archetype === 'unpredictable' ? 0.42 : 0.28;
      const sx = _steer.x - _steer.z * jukeAmp * brain.jukeSign;
      const sz = _steer.z + _steer.x * jukeAmp * brain.jukeSign;
      _steer.set(sx, 0, sz);
      if (_steer.lengthSq() > 0.001) _steer.normalize();
    }

    // Stamina-disciplined sprinting
    const staminaFloor = 18 + brain.traits.sprintDiscipline * 28;
    if (brain.state === 'pursue') {
      const targetDist = liveTarget
        ? bot.position.distanceTo(liveTarget.position)
        : goalDist;
      sprint = targetDist < 17 && bot.stamina > staminaFloor * 0.7;

      // Smart Lunge / Bump Dash timing when lined up close!
      if (
        liveTarget &&
        targetDist > 1.7 &&
        targetDist < 4.2 &&
        brain.lungeCooldown <= 0 &&
        bot.stamina >= 22 &&
        hasLineOfSight(world, bot.position, liveTarget.position)
      ) {
        const toTargetX = (liveTarget.position.x - bot.position.x) / targetDist;
        const toTargetZ = (liveTarget.position.z - bot.position.z) / targetDist;
        const facingDot = toTargetX * Math.sin(bot.yaw) + toTargetZ * Math.cos(bot.yaw);
        if (facingDot > 0.72) {
          lunge = true;
          brain.lungeCooldown = 1.45 + (1 - brain.traits.aggression) * 1.1;
        }
      }
    } else if (brain.state === 'flee') {
      sprint =
        (brain.nearestThreatDist < 11.5 ||
          (mode === 'last_standing' && Math.hypot(bot.position.x, bot.position.z) > stormRadius * 0.82)) &&
        bot.stamina > 16;
      // Occasional panic jump over low curbs / bounce pad approach
      if (bot.grounded && brain.nearestThreatDist < 6.0 && Math.random() < 0.025) {
        jump = true;
      }
    } else if (brain.state === 'investigate') {
      sprint = goalDist > 8 && bot.stamina > staminaFloor;
    } else if (brain.state === 'distract') {
      sprint = brain.nearestThreatDist < 10 && bot.stamina > staminaFloor;
    }
  }

  if (_steer.lengthSq() > 0.001) {
    applyObstacleAvoidance(bot, world, _steer);
    // Smooth steering inertia prevents twitchy frame-to-frame direction snaps
    const turnResponsiveness = brain.state === 'flee' || brain.state === 'pursue' ? 11 : 7.5;
    brain.smoothSteer.x = THREE.MathUtils.damp(brain.smoothSteer.x, _steer.x, turnResponsiveness, dt);
    brain.smoothSteer.z = THREE.MathUtils.damp(brain.smoothSteer.z, _steer.z, turnResponsiveness, dt);
    const len = Math.hypot(brain.smoothSteer.x, brain.smoothSteer.z);
    if (len > 1) {
      brain.smoothSteer.x /= len;
      brain.smoothSteer.z /= len;
    }
  } else {
    brain.smoothSteer.x = THREE.MathUtils.damp(brain.smoothSteer.x, 0, 12, dt);
    brain.smoothSteer.z = THREE.MathUtils.damp(brain.smoothSteer.z, 0, 12, dt);
  }

  return {
    moveX: brain.smoothSteer.x,
    moveZ: brain.smoothSteer.z,
    sprint,
    jump,
    crouch,
    lunge,
  };
}
