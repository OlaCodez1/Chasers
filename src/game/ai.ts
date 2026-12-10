import * as THREE from 'three';
import { CharacterActor, setActorDisguise } from './character';
import { GameMode, PropType } from './types';
import { SchoolWorld } from './world';

const _toTarget = new THREE.Vector3();
const _steer = new THREE.Vector3();
const _avoid = new THREE.Vector3();

export interface BotDecision {
  moveX: number;
  moveZ: number;
  sprint: boolean;
  jump: boolean;
  crouch: boolean;
}

function isHunterRole(role: CharacterActor['role']): boolean {
  return role === 'chaser' || role === 'seeker' || role === 'infected';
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
    return { moveX: 0, moveZ: 0, sprint: false, jump: false, crouch: false };
  }

  // Wait at spawn if seeker during hiding phase
  if (phase === 'hiding' && isHunterRole(bot.role)) {
    return { moveX: 0, moveZ: 0, sprint: false, jump: false, crouch: false };
  }

  bot.aiRetargetTimer -= dt;

  // Stuck detection & recovery
  const movedDist = bot.position.distanceTo(bot.aiLastPos);
  if (movedDist < 0.35 * dt && bot.speedRatio > 0.1) {
    bot.aiStuckTimer += dt;
  } else {
    bot.aiStuckTimer = Math.max(0, bot.aiStuckTimer - dt * 2);
  }
  bot.aiLastPos.copy(bot.position);

  let jump = false;
  const roamBound = world.arenaHalfSize - 5;
  if (bot.aiStuckTimer > 0.55) {
    jump = bot.grounded;
    bot.aiRetargetTimer = 0;
    bot.aiStuckTimer = 0;
    const angle = Math.random() * Math.PI * 2;
    bot.aiWaypoint.set(
      THREE.MathUtils.clamp(bot.position.x + Math.cos(angle) * 10, -roamBound, roamBound),
      0,
      THREE.MathUtils.clamp(bot.position.z + Math.sin(angle) * 10, -roamBound, roamBound)
    );
  }

  // Menu showcase: playful wandering across campus
  if (phase === 'menu') {
    if (bot.aiRetargetTimer <= 0 || bot.position.distanceTo(bot.aiWaypoint) < 2.2) {
      bot.aiRetargetTimer = 2.5 + Math.random() * 3;
      const spot = world.spawnPoints[Math.floor(Math.random() * world.spawnPoints.length)];
      bot.aiWaypoint.set(
        THREE.MathUtils.clamp(spot.x + (Math.random() - 0.5) * 14, -roamBound, roamBound),
        0,
        THREE.MathUtils.clamp(spot.z + (Math.random() - 0.5) * 14, -roamBound, roamBound)
      );
    }
    _steer.subVectors(bot.aiWaypoint, bot.position);
    _steer.y = 0;
    if (_steer.lengthSq() > 0.01) _steer.normalize();
    applyObstacleAvoidance(bot, world, _steer);
    return { moveX: _steer.x, moveZ: _steer.z, sprint: false, jump, crouch: false };
  }

  let sprint = false;
  let crouch = false;
  _steer.set(0, 0, 0);

  if (mode === 'last_standing') {
    // Stay inside shrinking storm ring and bump nearest rival when safe
    const distFromCenter = Math.hypot(bot.position.x, bot.position.z);
    if (distFromCenter > stormRadius * 0.78) {
      _steer.set(-bot.position.x, 0, -bot.position.z).normalize();
      sprint = distFromCenter > stormRadius * 0.9;
    } else {
      let nearestEnemy: CharacterActor | null = null;
      let nearestD = Infinity;
      for (const other of allActors) {
        if (other.id === bot.id || other.role === 'eliminated') continue;
        const d = bot.position.distanceTo(other.position);
        if (d < nearestD) {
          nearestD = d;
          nearestEnemy = other;
        }
      }
      if (nearestEnemy && nearestD < 14) {
        _steer.subVectors(nearestEnemy.position, bot.position);
        _steer.y = 0;
        _steer.normalize();
        sprint = nearestD < 7 && bot.stamina > 35;
      } else {
        if (bot.aiRetargetTimer <= 0 || bot.position.distanceTo(bot.aiWaypoint) < 2) {
          bot.aiRetargetTimer = 2 + Math.random() * 2;
          const a = Math.random() * Math.PI * 2;
          const r = Math.random() * Math.max(4, stormRadius * 0.65);
          bot.aiWaypoint.set(Math.cos(a) * r, 0, Math.sin(a) * r);
        }
        _steer.subVectors(bot.aiWaypoint, bot.position);
        _steer.y = 0;
        if (_steer.lengthSq() > 0.01) _steer.normalize();
      }
    }
  } else if (isHunterRole(bot.role)) {
    // Chaser / Seeker / Infected AI
    let bestTarget: CharacterActor | null = null;
    let bestDist = Infinity;

    for (const other of allActors) {
      if (other.id === bot.id || other.frozen || other.role === 'eliminated' || isHunterRole(other.role)) continue;
      if (other.tagImmunity > 0) continue;
      const d = bot.position.distanceTo(other.position);
      // In Hide & Seek / Prop Hunt, slightly lower detection bias unless closer
      const effectiveDist = (mode === 'hide_seek' || mode === 'prop_hunt') && d > 18 ? d * 1.45 : d;
      if (effectiveDist < bestDist) {
        bestDist = effectiveDist;
        bestTarget = other;
      }
    }

    if (bestTarget && (bestDist < 22 || mode === 'tag' || mode === 'freeze_tag' || mode === 'infection')) {
      // Predictive lead intercept
      _toTarget.copy(bestTarget.position).addScaledVector(bestTarget.velocity, 0.25);
      _steer.subVectors(_toTarget, bot.position);
      _steer.y = 0;
      if (_steer.lengthSq() > 0.01) _steer.normalize();
      sprint = bestDist < 14 && bot.stamina > 25;
    } else {
      // Patrol hiding spots
      if (bot.aiRetargetTimer <= 0 || bot.position.distanceTo(bot.aiWaypoint) < 2.2) {
        bot.aiRetargetTimer = 2.4 + Math.random() * 2.5;
        const spot = world.hidingSpots[Math.floor(Math.random() * world.hidingSpots.length)];
        bot.aiWaypoint.copy(spot);
      }
      _steer.subVectors(bot.aiWaypoint, bot.position);
      _steer.y = 0;
      if (_steer.lengthSq() > 0.01) _steer.normalize();
    }
  } else {
    // Runner / Hider / Survivor AI
    let nearestThreat: CharacterActor | null = null;
    let threatDist = Infinity;
    for (const other of allActors) {
      if (other.id === bot.id || !isHunterRole(other.role)) continue;
      const d = bot.position.distanceTo(other.position);
      if (d < threatDist) {
        threatDist = d;
        nearestThreat = other;
      }
    }

    // Freeze Tag: prioritize rescuing frozen allies if threat isn't right on top of us
    let frozenAlly: CharacterActor | null = null;
    if (mode === 'freeze_tag') {
      let bestAllyDist = Infinity;
      for (const other of allActors) {
        if (other.id === bot.id || !other.frozen || isHunterRole(other.role)) continue;
        const d = bot.position.distanceTo(other.position);
        if (d < bestAllyDist) {
          bestAllyDist = d;
          frozenAlly = other;
        }
      }
    }

    // Prop Hunt disguise behavior
    if (mode === 'prop_hunt' && !bot.disguiseProp && phase === 'hiding') {
      const choices: PropType[] = ['crate', 'cone', 'bin', 'bench', 'bush'];
      setActorDisguise(bot, choices[Math.floor(Math.random() * choices.length)]);
    }

    if (nearestThreat && threatDist < 15) {
      // Flee away from nearest hunter
      _steer.subVectors(bot.position, nearestThreat.position);
      _steer.y = 0;
      if (_steer.lengthSq() > 0.01) _steer.normalize();
      // Add slight lateral juke so bots don't run straight into walls
      const side = (bot.id.charCodeAt(bot.id.length - 1) % 2 === 0 ? 1 : -1) * 0.35;
      const sx = _steer.x - _steer.z * side;
      const sz = _steer.z + _steer.x * side;
      _steer.set(sx, 0, sz).normalize();
      sprint = threatDist < 10.5 && bot.stamina > 20;
      if (bot.disguiseProp) bot.propLocked = false;
    } else if (frozenAlly && (!nearestThreat || threatDist > 9)) {
      _steer.subVectors(frozenAlly.position, bot.position);
      _steer.y = 0;
      const d = _steer.length();
      if (d > 1.2) {
        _steer.normalize();
        sprint = d > 6 && bot.stamina > 35;
      } else {
        _steer.set(0, 0, 0);
      }
    } else if (mode === 'hide_seek' || mode === 'prop_hunt') {
      if (phase === 'hiding') {
        if (bot.aiRetargetTimer <= 0) {
          bot.aiRetargetTimer = 6;
          const spot = world.hidingSpots[Math.floor(Math.random() * world.hidingSpots.length)];
          bot.aiWaypoint.copy(spot);
        }
        _steer.subVectors(bot.aiWaypoint, bot.position);
        _steer.y = 0;
        if (_steer.length() > 1.6) {
          _steer.normalize();
          sprint = bot.stamina > 35;
        } else {
          _steer.set(0, 0, 0);
        }
      } else {
        // Hold still at hiding spot when safe!
        if (bot.position.distanceTo(bot.aiWaypoint) < 2.5) {
          _steer.set(0, 0, 0);
          crouch = mode === 'hide_seek';
          if (bot.disguiseProp) bot.propLocked = true;
        } else {
          _steer.subVectors(bot.aiWaypoint, bot.position);
          _steer.y = 0;
          if (_steer.lengthSq() > 0.01) _steer.normalize();
        }
      }
    } else {
      // Roam safely across campus
      if (bot.aiRetargetTimer <= 0 || bot.position.distanceTo(bot.aiWaypoint) < 2.2) {
        bot.aiRetargetTimer = 2.5 + Math.random() * 2.5;
        const spot = world.spawnPoints[Math.floor(Math.random() * world.spawnPoints.length)];
        bot.aiWaypoint.set(
          THREE.MathUtils.clamp(spot.x + (Math.random() - 0.5) * 14, -roamBound, roamBound),
          0,
          THREE.MathUtils.clamp(spot.z + (Math.random() - 0.5) * 14, -roamBound, roamBound)
        );
      }
      _steer.subVectors(bot.aiWaypoint, bot.position);
      _steer.y = 0;
      if (_steer.lengthSq() > 0.01) _steer.normalize();
    }
  }

  if (_steer.lengthSq() > 0.001) {
    applyObstacleAvoidance(bot, world, _steer);
  }

  return {
    moveX: _steer.x,
    moveZ: _steer.z,
    sprint,
    jump,
    crouch,
  };
}

function applyObstacleAvoidance(bot: CharacterActor, world: SchoolWorld, steer: THREE.Vector3): void {
  _avoid.set(0, 0, 0);
  const lookAheadX = bot.position.x + steer.x * 2.0;
  const lookAheadZ = bot.position.z + steer.z * 2.0;

  // Avoid campus perimeter walls
  const bound = world.arenaHalfSize - 2.5;
  if (lookAheadX > bound) _avoid.x -= 1.2;
  if (lookAheadX < -bound) _avoid.x += 1.2;
  if (lookAheadZ > bound) _avoid.z -= 1.2;
  if (lookAheadZ < -bound) _avoid.z += 1.2;

  for (const c of world.colliders) {
    if (bot.position.y + 0.4 >= c.maxY) continue;
    const cx = (c.minX + c.maxX) * 0.5;
    const cz = (c.minZ + c.maxZ) * 0.5;
    const hw = (c.maxX - c.minX) * 0.5 + 1.3;
    const hd = (c.maxZ - c.minZ) * 0.5 + 1.3;

    if (Math.abs(lookAheadX - cx) < hw && Math.abs(lookAheadZ - cz) < hd) {
      const dx = bot.position.x - cx;
      const dz = bot.position.z - cz;
      const len = Math.hypot(dx, dz) || 1;
      _avoid.x += (dx / len) * 1.4;
      _avoid.z += (dz / len) * 1.4;
    }
  }

  if (_avoid.lengthSq() > 0.001) {
    steer.add(_avoid).normalize();
  }
}
