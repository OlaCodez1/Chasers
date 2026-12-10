import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { ActorRole, BodyStyle, GameMode, HatStyle, PropType } from './types';
import { buildPropMesh } from './world';

export interface CharacterActor {
  id: string;
  name: string;
  isPlayer: boolean;
  isRemote?: boolean;
  color: string;
  hatStyle: HatStyle;
  bodyStyle: BodyStyle;

  // Physics & movement state
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  targetNetPos?: THREE.Vector3;
  targetNetYaw?: number;
  yaw: number;
  targetYaw: number;
  grounded: boolean;
  wasGrounded: boolean;
  sprinting: boolean;
  crouching: boolean;
  speedRatio: number;
  animTime: number;
  lungeTimer: number;
  thawTimer: number;
  landSquashTimer: number;
  blinkTimer: number;
  crouchBlend: number;

  // Gameplay state
  role: ActorRole;
  frozen: boolean;
  freezeThawProgress: number;
  tagImmunity: number;
  stamina: number;
  maxStamina: number;
  disguiseProp: PropType | null;
  propLocked: boolean;
  propLockedYaw: number;

  // Match stats
  tagsLanded: number;
  rescuesMade: number;
  timeAsChaser: number;
  survivedSec: number;

  // AI helper state
  aiWaypoint: THREE.Vector3;
  aiRetargetTimer: number;
  aiStuckTimer: number;
  aiLastPos: THREE.Vector3;

  // 3D Rig references
  root: THREE.Group;
  bodyPivot: THREE.Group;
  pelvisGroup: THREE.Group;
  torsoGroup: THREE.Group;
  headGroup: THREE.Group;
  leftEyeGroup: THREE.Group;
  rightEyeGroup: THREE.Group;
  leftArmPivot: THREE.Group;
  leftForearmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  rightForearmPivot: THREE.Group;
  leftLegPivot: THREE.Group;
  leftShinPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  rightShinPivot: THREE.Group;
  roleRing: THREE.Mesh;
  dangerPulseRing: THREE.Mesh;
  dangerPulseMaterial: THREE.MeshBasicMaterial;
  iceGroup: THREE.Group;
  thawRing: THREE.Mesh;
  thawAura: THREE.Group;
  disguiseGroup: THREE.Group;
  jacketMaterial: THREE.MeshStandardMaterial;
  sleeveAccentMaterial: THREE.MeshStandardMaterial;
  shoeMaterial: THREE.MeshStandardMaterial;
  roleRingMaterial: THREE.MeshBasicMaterial;
  chaserBadge: THREE.Group;
  chaserBadgeCore: THREE.Mesh;
  nameSprite: THREE.Sprite;
  lastTagKey: string;
}

const ROLE_COLORS: Record<ActorRole, number> = {
  chaser: 0xf97316,
  runner: 0x0ea5e9,
  seeker: 0xef4444,
  hider: 0x8b5cf6,
  infected: 0x84cc16,
  survivor: 0x38bdf8,
  contender: 0xeab308,
  eliminated: 0x64748b,
};

const _tmpColor = new THREE.Color();
const _whiteColor = new THREE.Color(0xffffff);

function computeLightSleeveColor(baseHex: string | number): THREE.Color {
  _tmpColor.set(baseHex);
  return _tmpColor.clone().lerp(_whiteColor, 0.42);
}

/**
 * Generates a smooth, watertight, curved anime hair spike/lock from a deformed SphereGeometry.
 * Base sits at local origin (0,0,0) and tapers cleanly to (0, length, bend).
 */
function createHairTuftGeometry(
  halfWidth: number,
  length: number,
  halfThickness: number,
  bend: number,
  sharpness = 0.72
): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, 14, 10);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);

    const t = THREE.MathUtils.clamp((vy + 1) * 0.5, 0, 1);
    const radialScale = Math.sqrt(Math.max(0.0001, 1 - vy * vy));
    const nx = vx / radialScale;
    const nz = vz / radialScale;

    const profile =
      Math.sin(Math.pow(t, sharpness) * Math.PI) * 0.94 +
      Math.pow(1 - t, 1.4) * 0.22;

    const px = nx * profile * halfWidth;
    const py = t * length;
    const pz = nz * profile * halfThickness + bend * t * t;

    pos.setXYZ(i, px, py, pz);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

let cachedBangTuftGeo: THREE.BufferGeometry | null = null;
let cachedMaleBangGeo: THREE.BufferGeometry | null = null;
let cachedCrownTuftGeo: THREE.BufferGeometry | null = null;
let cachedWideTuftGeo: THREE.BufferGeometry | null = null;
let cachedMaleSpikeGeo: THREE.BufferGeometry | null = null;
let cachedSideTuftGeo: THREE.BufferGeometry | null = null;
let cachedSideburnGeo: THREE.BufferGeometry | null = null;
let cachedPonytailGeo: THREE.BufferGeometry | null = null;

function getHairGeometries() {
  if (!cachedBangTuftGeo) {
    cachedBangTuftGeo = createHairTuftGeometry(0.068, 0.20, 0.042, 0.052, 0.72);
    cachedMaleBangGeo = createHairTuftGeometry(0.066, 0.165, 0.042, 0.048, 0.85);
    cachedCrownTuftGeo = createHairTuftGeometry(0.092, 0.25, 0.062, -0.06, 0.78);
    cachedWideTuftGeo = createHairTuftGeometry(0.115, 0.29, 0.072, -0.05, 0.82);
    cachedMaleSpikeGeo = createHairTuftGeometry(0.094, 0.28, 0.066, -0.045, 0.88);
    cachedSideTuftGeo = createHairTuftGeometry(0.058, 0.19, 0.042, 0.028, 0.72);
    cachedSideburnGeo = createHairTuftGeometry(0.048, 0.105, 0.036, 0.015, 0.86);
    cachedPonytailGeo = createHairTuftGeometry(0.102, 0.37, 0.082, -0.082, 0.72);
  }
  return {
    bang: cachedBangTuftGeo,
    maleBang: cachedMaleBangGeo!,
    crown: cachedCrownTuftGeo!,
    wide: cachedWideTuftGeo!,
    maleSpike: cachedMaleSpikeGeo!,
    side: cachedSideTuftGeo!,
    sideburn: cachedSideburnGeo!,
    ponytail: cachedPonytailGeo!,
  };
}

function drawNameplateCanvas(
  canvas: HTMLCanvasElement,
  name: string,
  badgeText: string,
  badgeBg: string,
  borderColor: string,
  textColor = '#ffffff'
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  // Outer card background
  const rx = 8;
  const ry = 8;
  const rw = w - 16;
  const rh = h - 16;
  const r = 16;

  ctx.beginPath();
  ctx.moveTo(rx + r, ry);
  ctx.lineTo(rx + rw - r, ry);
  ctx.quadraticCurveTo(rx + rw, ry, rx + rw, ry + r);
  ctx.lineTo(rx + rw, ry + rh - r);
  ctx.quadraticCurveTo(rx + rw, ry + rh, rx + rw - r, ry + rh);
  ctx.lineTo(rx + r, ry + rh);
  ctx.quadraticCurveTo(rx, ry + rh, rx, ry + rh - r);
  ctx.lineTo(rx, ry + r);
  ctx.quadraticCurveTo(rx, ry, rx + r, ry);
  ctx.closePath();

  ctx.fillStyle = 'rgba(10, 15, 30, 0.86)';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = borderColor;
  ctx.stroke();

  // Role tag strip on left
  ctx.font = '800 19px "Outfit", system-ui, sans-serif';
  const tagPad = 12;
  const tagTextW = ctx.measureText(badgeText).width;
  const tagW = tagTextW + tagPad * 2;
  const tagX = rx + 8;
  const tagY = ry + 8;
  const tagH = rh - 16;
  const tr = 10;

  ctx.beginPath();
  ctx.moveTo(tagX + tr, tagY);
  ctx.lineTo(tagX + tagW - tr, tagY);
  ctx.quadraticCurveTo(tagX + tagW, tagY, tagX + tagW, tagY + tr);
  ctx.lineTo(tagX + tagW, tagY + tagH - tr);
  ctx.quadraticCurveTo(tagX + tagW, tagY + tagH, tagX + tagW - tr, tagY + tagH);
  ctx.lineTo(tagX + tr, tagY + tagH);
  ctx.quadraticCurveTo(tagX, tagY + tagH, tagX, tagY + tagH - tr);
  ctx.lineTo(tagX, tagY + tr);
  ctx.quadraticCurveTo(tagX, tagY, tagX + tr, tagY);
  ctx.closePath();
  ctx.fillStyle = badgeBg;
  ctx.fill();

  ctx.fillStyle = textColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(badgeText, tagX + tagW / 2, tagY + tagH / 2 + 1);

  // Player name on right
  ctx.font = '700 21px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillStyle = '#f8fafc';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const maxNameW = w - (tagX + tagW + 26);
  let clipped = name;
  while (clipped.length > 1 && ctx.measureText(clipped).width > maxNameW) {
    clipped = clipped.slice(0, -1);
  }
  if (clipped !== name) clipped = `${clipped.slice(0, -1)}…`;
  ctx.fillText(clipped, tagX + tagW + 12, ry + rh / 2 + 1);
}

export function createCharacterActor(params: {
  id: string;
  name: string;
  isPlayer: boolean;
  isRemote?: boolean;
  color: string;
  hatStyle: HatStyle;
  bodyStyle?: BodyStyle;
  role: ActorRole;
  spawnPos: THREE.Vector3;
}): CharacterActor {
  const bodyStyle: BodyStyle = params.bodyStyle ?? 'masculine';
  const isFem = bodyStyle === 'feminine';

  const root = new THREE.Group();
  root.position.copy(params.spawnPos);

  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  // Pelvis group moves smoothly during crouch & run bounce without squashing the head!
  const pelvisGroup = new THREE.Group();
  pelvisGroup.position.set(0, 0.70, 0);
  bodyPivot.add(pelvisGroup);

  const jacketMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(params.color),
    roughness: 0.54,
    metalness: 0.03,
  });
  const sleeveAccentMat = new THREE.MeshStandardMaterial({
    color: computeLightSleeveColor(params.color),
    roughness: 0.52,
    metalness: 0.03,
  });
  const hoodInnerMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.85,
  });
  const whiteTrimMat = new THREE.MeshStandardMaterial({
    color: 0xf4f6f9,
    roughness: 0.44,
    metalness: 0.02,
  });
  const pocketShadeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.5,
    metalness: 0.02,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: 0x26293b,
    roughness: 0.78,
    metalness: 0.03,
  });
  const shoeAccentMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(params.color),
    roughness: 0.38,
    metalness: 0.06,
  });
  const rubberSoleMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.88,
    metalness: 0.02,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xf5bc94,
    roughness: 0.54,
    metalness: 0.01,
  });
  const skinShadeMat = new THREE.MeshStandardMaterial({
    color: 0xe39e74,
    roughness: 0.6,
    metalness: 0.01,
  });
  const blushMat = new THREE.MeshBasicMaterial({
    color: 0xf28b82,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: isFem ? 0x563024 : 0x3d2219,
    roughness: 0.56,
    metalness: 0.04,
  });
  const eyeDarkMat = new THREE.MeshStandardMaterial({
    color: 0x150d0a,
    roughness: 0.14,
    metalness: 0.12,
  });
  const eyeAmberMat = new THREE.MeshStandardMaterial({
    color: 0x62311d,
    roughness: 0.2,
    metalness: 0.08,
  });
  const mouthMat = new THREE.MeshStandardMaterial({
    color: 0xb56b51,
    roughness: 0.56,
  });

  // Ground contact shadow
  const shadowDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.5, 22),
    new THREE.MeshBasicMaterial({
      color: 0x020617,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
    })
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.02;
  root.add(shadowDisc);

  // Role ring on ground (hidden in menu showcase)
  const roleRingMat = new THREE.MeshBasicMaterial({
    color: ROLE_COLORS[params.role],
    transparent: true,
    opacity: params.id.startsWith('demo_') ? 0 : 0.72,
    side: THREE.DoubleSide,
  });
  const roleRing = new THREE.Mesh(new THREE.RingGeometry(0.52, 0.63, 28), roleRingMat);
  roleRing.rotation.x = -Math.PI / 2;
  roleRing.position.y = 0.03;
  roleRing.visible = !params.id.startsWith('demo_');
  root.add(roleRing);

  // Outer pulsing danger halo for hostile enemies
  const dangerPulseMaterial = new THREE.MeshBasicMaterial({
    color: 0xef4444,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const dangerPulseRing = new THREE.Mesh(
    new THREE.RingGeometry(0.68, 0.88, 28),
    dangerPulseMaterial
  );
  dangerPulseRing.rotation.x = -Math.PI / 2;
  dangerPulseRing.position.y = 0.036;
  dangerPulseRing.visible = false;
  root.add(dangerPulseRing);

  // =========================================================================
  // PELVIS & TRACK PANTS WITH WHITE SIDE STRIPES + CHUNKY SNEAKERS
  // =========================================================================
  const legRadiusScale = isFem ? 0.93 : 1.04;
  const pelvis = new THREE.Mesh(
    new RoundedBoxGeometry(isFem ? 0.43 : 0.47, 0.18, 0.28, 3, 0.055),
    pantsMat
  );
  pelvis.castShadow = true;
  pelvisGroup.add(pelvis);

  const buildLeg = (side: -1 | 1) => {
    const hipPivot = new THREE.Group();
    hipPivot.position.set(side * (isFem ? 0.14 : 0.155), -0.02, 0);

    const hipBall = new THREE.Mesh(new THREE.SphereGeometry(0.116 * legRadiusScale, 12, 10), pantsMat);
    hipPivot.add(hipBall);

    const thigh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11 * legRadiusScale, 0.125 * legRadiusScale, 0.27, 14),
      pantsMat
    );
    thigh.position.y = -0.135;
    thigh.castShadow = true;
    hipPivot.add(thigh);

    const stripeTop = new THREE.Mesh(
      new RoundedBoxGeometry(0.034, 0.26, 0.052, 2, 0.012),
      whiteTrimMat
    );
    stripeTop.position.set(side * 0.112 * legRadiusScale, -0.135, 0);
    hipPivot.add(stripeTop);

    const shinPivot = new THREE.Group();
    shinPivot.position.set(0, -0.265, 0);
    hipPivot.add(shinPivot);

    const kneeBall = new THREE.Mesh(new THREE.SphereGeometry(0.12 * legRadiusScale, 12, 10), pantsMat);
    shinPivot.add(kneeBall);

    const shin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.122 * legRadiusScale, 0.132 * legRadiusScale, 0.27, 14),
      pantsMat
    );
    shin.position.y = -0.135;
    shin.castShadow = true;
    shinPivot.add(shin);

    const pantCuff = new THREE.Mesh(new THREE.TorusGeometry(0.118 * legRadiusScale, 0.026, 8, 14), pantsMat);
    pantCuff.rotation.x = Math.PI / 2;
    pantCuff.position.y = -0.265;
    shinPivot.add(pantCuff);

    const stripeBot = new THREE.Mesh(
      new RoundedBoxGeometry(0.034, 0.26, 0.052, 2, 0.012),
      whiteTrimMat
    );
    stripeBot.position.set(side * 0.12 * legRadiusScale, -0.135, 0);
    shinPivot.add(stripeBot);

    const shoeGroup = new THREE.Group();
    shoeGroup.position.set(0, -0.35, 0.045);
    shinPivot.add(shoeGroup);

    const outsole = new THREE.Mesh(
      new RoundedBoxGeometry(0.228, 0.024, 0.35, 2, 0.008),
      rubberSoleMat
    );
    outsole.position.set(0, -0.053, 0);
    shoeGroup.add(outsole);

    const midsole = new THREE.Mesh(
      new RoundedBoxGeometry(0.24, 0.068, 0.365, 3, 0.024),
      whiteTrimMat
    );
    midsole.position.set(0, -0.02, 0);
    midsole.castShadow = true;
    shoeGroup.add(midsole);

    const shoeUpper = new THREE.Mesh(
      new RoundedBoxGeometry(0.208, 0.096, 0.265, 3, 0.032),
      shoeAccentMat
    );
    shoeUpper.position.set(0, 0.035, -0.025);
    shoeUpper.castShadow = true;
    shoeGroup.add(shoeUpper);

    const ankleCollar = new THREE.Mesh(
      new THREE.TorusGeometry(0.088, 0.026, 8, 14),
      whiteTrimMat
    );
    ankleCollar.rotation.x = Math.PI / 2;
    ankleCollar.position.set(0, 0.075, -0.05);
    shoeGroup.add(ankleCollar);

    const vampStrap = new THREE.Mesh(
      new RoundedBoxGeometry(0.214, 0.036, 0.055, 2, 0.014),
      shoeAccentMat
    );
    vampStrap.position.set(0, 0.042, 0.088);
    shoeGroup.add(vampStrap);

    const toeCap = new THREE.Mesh(
      new RoundedBoxGeometry(0.198, 0.068, 0.13, 3, 0.03),
      whiteTrimMat
    );
    toeCap.position.set(0, 0.02, 0.118);
    shoeGroup.add(toeCap);

    const tongue = new THREE.Mesh(
      new RoundedBoxGeometry(0.13, 0.082, 0.06, 2, 0.02),
      whiteTrimMat
    );
    tongue.position.set(0, 0.074, 0.035);
    tongue.rotation.x = -0.32;
    shoeGroup.add(tongue);

    for (const lz of [0.052, 0.088]) {
      const lace = new THREE.Mesh(
        new RoundedBoxGeometry(0.115, 0.018, 0.024, 2, 0.008),
        whiteTrimMat
      );
      lace.position.set(0, 0.078 - lz * 0.16, lz);
      shoeGroup.add(lace);
    }

    return { hipPivot, shinPivot };
  };

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);
  pelvisGroup.add(leftLeg.hipPivot, rightLeg.hipPivot);

  // =========================================================================
  // TORSO: ATHLETIC MASCULINE VS FITTED FEMININE TWO-TONE HOODIE
  // =========================================================================
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 0.02, 0);
  pelvisGroup.add(torsoGroup);

  const torsoW = isFem ? 0.45 : 0.54;
  const torsoD = isFem ? 0.295 : 0.325;
  const jacketBody = new THREE.Mesh(
    new RoundedBoxGeometry(torsoW, 0.52, torsoD, 4, isFem ? 0.095 : 0.072),
    jacketMat
  );
  jacketBody.position.set(0, 0.27, 0);
  jacketBody.castShadow = true;
  jacketBody.receiveShadow = true;
  torsoGroup.add(jacketBody);

  const jacketHem = new THREE.Mesh(
    new RoundedBoxGeometry(isFem ? 0.48 : 0.535, 0.125, torsoD + 0.012, 3, isFem ? 0.055 : 0.04),
    jacketMat
  );
  jacketHem.position.set(0, 0.075, -0.008);
  jacketHem.castShadow = true;
  torsoGroup.add(jacketHem);

  const whiteLowerFront = new THREE.Mesh(
    new RoundedBoxGeometry(isFem ? 0.39 : 0.45, 0.26, 0.125, 3, 0.04),
    whiteTrimMat
  );
  whiteLowerFront.position.set(0, 0.135, isFem ? 0.11 : 0.122);
  whiteLowerFront.castShadow = true;
  torsoGroup.add(whiteLowerFront);

  const whiteChestStripe = new THREE.Mesh(
    new RoundedBoxGeometry(isFem ? 0.16 : 0.19, 0.26, 0.095, 3, 0.032),
    whiteTrimMat
  );
  whiteChestStripe.position.set(0, 0.345, isFem ? 0.116 : 0.128);
  torsoGroup.add(whiteChestStripe);

  const pocket = new THREE.Mesh(
    new RoundedBoxGeometry(isFem ? 0.29 : 0.35, 0.145, 0.06, 3, 0.024),
    pocketShadeMat
  );
  pocket.position.set(0, 0.115, isFem ? 0.152 : 0.165);
  torsoGroup.add(pocket);

  const zipperLine = new THREE.Mesh(
    new THREE.BoxGeometry(0.014, 0.42, 0.015),
    pocketShadeMat
  );
  zipperLine.position.set(0, 0.275, isFem ? 0.169 : 0.181);
  torsoGroup.add(zipperLine);

  for (const dx of [-0.045, 0.045]) {
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.16, 8), whiteTrimMat);
    cord.position.set(dx, 0.395, isFem ? 0.173 : 0.186);
    torsoGroup.add(cord);

    const aglet = new THREE.Mesh(new THREE.SphereGeometry(0.015, 8, 8), whiteTrimMat);
    aglet.position.set(dx, 0.315, isFem ? 0.173 : 0.186);
    torsoGroup.add(aglet);
  }

  const hoodCollar = new THREE.Mesh(
    new THREE.TorusGeometry(isFem ? 0.152 : 0.17, 0.066, 10, 18),
    jacketMat
  );
  hoodCollar.rotation.x = Math.PI / 2 - 0.16;
  hoodCollar.position.set(0, 0.515, -0.012);
  hoodCollar.castShadow = true;
  torsoGroup.add(hoodCollar);

  const backHood = new THREE.Mesh(
    new RoundedBoxGeometry(isFem ? 0.38 : 0.42, 0.22, 0.23, 4, 0.084),
    jacketMat
  );
  backHood.position.set(0, 0.44, -0.155);
  backHood.rotation.x = 0.36;
  backHood.castShadow = true;
  torsoGroup.add(backHood);

  const backHoodLining = new THREE.Mesh(
    new RoundedBoxGeometry(isFem ? 0.26 : 0.29, 0.13, 0.09, 3, 0.04),
    hoodInnerMat
  );
  backHoodLining.position.set(0, 0.47, -0.16);
  backHoodLining.rotation.x = 0.36;
  torsoGroup.add(backHoodLining);

  // =========================================================================
  // PUFFY TWO-TONE HOODIE SLEEVES, WHITE CUFFS & SCULPTED HANDS
  // =========================================================================
  const shoulderX = isFem ? 0.272 : 0.326;
  const armThick = isFem ? 0.92 : 1.06;
  const buildArm = (side: -1 | 1) => {
    const shoulderPivot = new THREE.Group();
    shoulderPivot.position.set(side * shoulderX, 0.46, 0);

    const shoulderCap = new THREE.Mesh(new THREE.SphereGeometry(0.105 * armThick, 12, 10), jacketMat);
    shoulderCap.castShadow = true;
    shoulderPivot.add(shoulderCap);

    const upperArm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09 * armThick, 0.1 * armThick, 0.21, 12),
      jacketMat
    );
    upperArm.position.y = -0.105;
    upperArm.castShadow = true;
    shoulderPivot.add(upperArm);

    const forearmPivot = new THREE.Group();
    forearmPivot.position.set(0, -0.205, 0);
    shoulderPivot.add(forearmPivot);

    const elbowBall = new THREE.Mesh(new THREE.SphereGeometry(0.096 * armThick, 12, 10), sleeveAccentMat);
    forearmPivot.add(elbowBall);

    const lowerArm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.096 * armThick, 0.084 * armThick, 0.16, 12),
      sleeveAccentMat
    );
    lowerArm.position.y = -0.08;
    lowerArm.castShadow = true;
    forearmPivot.add(lowerArm);

    const cuff = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09 * armThick, 0.083 * armThick, 0.054, 12),
      whiteTrimMat
    );
    cuff.position.y = -0.175;
    cuff.castShadow = true;
    forearmPivot.add(cuff);

    const palm = new THREE.Mesh(
      new RoundedBoxGeometry(0.098 * armThick, 0.095, 0.092 * armThick, 3, 0.036),
      skinMat
    );
    palm.position.set(0, -0.238, 0.008);
    palm.castShadow = true;
    forearmPivot.add(palm);

    const fingers = new THREE.Mesh(
      new RoundedBoxGeometry(0.092 * armThick, 0.055, 0.072 * armThick, 3, 0.026),
      skinMat
    );
    fingers.position.set(0, -0.282, 0.015);
    fingers.rotation.x = 0.18;
    forearmPivot.add(fingers);

    const thumb = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.023, 0.036, 4, 8),
      skinMat
    );
    thumb.position.set(-side * 0.046, -0.228, 0.048);
    thumb.rotation.z = side * 0.55;
    thumb.rotation.x = 0.45;
    forearmPivot.add(thumb);

    return { shoulderPivot, forearmPivot };
  };

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);
  torsoGroup.add(leftArm.shoulderPivot, rightArm.shoulderPivot);

  // =========================================================================
  // HEAD, EXPRESSIVE FACE (WITH BLINKING EYES) & GENDER-DISTINCT SCULPTED HAIR
  // =========================================================================
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.54, 0);
  torsoGroup.add(headGroup);

  const neck = new THREE.Mesh(
    new THREE.CylinderGeometry(isFem ? 0.086 : 0.108, isFem ? 0.1 : 0.124, 0.1, 12),
    skinMat
  );
  neck.position.set(0, 0.02, 0);
  headGroup.add(neck);

  const headMesh = new THREE.Mesh(
    new RoundedBoxGeometry(
      isFem ? 0.485 : 0.52,
      isFem ? 0.435 : 0.425,
      0.465,
      5,
      isFem ? 0.145 : 0.098
    ),
    skinMat
  );
  headMesh.position.set(0, 0.24, 0.01);
  headMesh.castShadow = true;
  headMesh.receiveShadow = true;
  headGroup.add(headMesh);

  for (const side of [-1, 1] as const) {
    const ex = side * (isFem ? 0.248 : 0.266);
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 10), skinMat);
    ear.scale.set(0.65, 1.05, 0.85);
    ear.position.set(ex, 0.215, 0.005);
    headGroup.add(ear);

    const earInner = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 8), skinShadeMat);
    earInner.scale.set(0.45, 0.82, 0.65);
    earInner.position.set(ex + side * 0.016, 0.215, 0.012);
    headGroup.add(earInner);
  }

  const buildEye = (side: -1 | 1) => {
    const eyeGroup = new THREE.Group();
    eyeGroup.position.set(side * 0.102, 0.222, 0.232);

    const eye = new THREE.Mesh(
      new THREE.CapsuleGeometry(isFem ? 0.038 : 0.033, isFem ? 0.05 : 0.036, 6, 12),
      eyeDarkMat
    );
    eye.scale.set(1.0, 1.0, 0.45);
    eyeGroup.add(eye);

    const irisLower = new THREE.Mesh(
      new THREE.SphereGeometry(isFem ? 0.029 : 0.023, 10, 8),
      eyeAmberMat
    );
    irisLower.scale.set(1.0, 0.72, 0.42);
    irisLower.position.set(0, -0.022, 0.006);
    eyeGroup.add(irisLower);

    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 8), whiteTrimMat);
    glint.scale.set(1, 1, 0.5);
    glint.position.set(-0.011, 0.022, 0.016);
    eyeGroup.add(glint);

    if (isFem) {
      const lash = new THREE.Mesh(
        new RoundedBoxGeometry(0.036, 0.015, 0.02, 1, 0.005),
        eyeDarkMat
      );
      lash.position.set(side * 0.03, 0.034, 0.006);
      lash.rotation.z = side * 0.35;
      eyeGroup.add(lash);
    }

    headGroup.add(eyeGroup);
    return eyeGroup;
  };

  const leftEyeGroup = buildEye(-1);
  const rightEyeGroup = buildEye(1);

  for (const side of [-1, 1] as const) {
    if (isFem) {
      const cheek = new THREE.Mesh(new THREE.CircleGeometry(0.042, 14), blushMat);
      cheek.position.set(side * 0.148, 0.156, 0.242);
      headGroup.add(cheek);
    }

    const brow = new THREE.Mesh(
      new RoundedBoxGeometry(isFem ? 0.092 : 0.114, isFem ? 0.022 : 0.035, 0.028, 2, 0.008),
      hairMat
    );
    brow.position.set(side * 0.104, isFem ? 0.302 : 0.286, 0.238);
    brow.rotation.z = side * (isFem ? -0.10 : -0.22);
    headGroup.add(brow);
  }

  const nose = new THREE.Mesh(new THREE.SphereGeometry(isFem ? 0.014 : 0.018, 8, 6), skinShadeMat);
  nose.scale.set(1.0, 0.75, 0.65);
  nose.position.set(0, 0.176, 0.244);
  headGroup.add(nose);

  if (isFem) {
    const mouth = new THREE.Mesh(
      new THREE.TorusGeometry(0.029, 0.0075, 6, 12, Math.PI * 0.55),
      mouthMat
    );
    mouth.position.set(0, 0.132, 0.239);
    mouth.rotation.z = Math.PI + Math.PI * 0.225;
    headGroup.add(mouth);
  } else {
    // Masculine confident flat/smirk mouth line
    const mouth = new THREE.Mesh(
      new RoundedBoxGeometry(0.072, 0.014, 0.014, 2, 0.005),
      mouthMat
    );
    mouth.position.set(0.005, 0.128, 0.242);
    mouth.rotation.z = 0.07;
    headGroup.add(mouth);
  }

  // =========================================================================
  // HAIR: CRISP SHORT SPIKY BOYISH ANIME CROWN VS SWEPT FEMININE + PONYTAIL
  // =========================================================================
  const hairGeos = getHairGeometries();

  const hairCrown = new THREE.Mesh(new THREE.SphereGeometry(0.288, 18, 14), hairMat);
  hairCrown.scale.set(1.04, isFem ? 0.74 : 0.70, 1.04);
  hairCrown.position.set(0, isFem ? 0.355 : 0.362, -0.015);
  hairCrown.castShadow = true;
  headGroup.add(hairCrown);

  const hairBack = new THREE.Mesh(new THREE.SphereGeometry(0.274, 16, 12), hairMat);
  hairBack.scale.set(1.03, isFem ? 0.94 : 0.84, 0.78);
  hairBack.position.set(0, isFem ? 0.265 : 0.28, -0.09);
  hairBack.castShadow = true;
  headGroup.add(hairBack);

  if (isFem) {
    // Feminine framing temple & cheek locks + soft nape + sporty high ponytail
    const napeSpecs: [number, number, number, number][] = [
      [-0.155, 0.17, -0.225, -0.18],
      [-0.055, 0.16, -0.245, -0.06],
      [0.055, 0.16, -0.245, 0.08],
      [0.16, 0.17, -0.225, 0.2],
    ];
    for (const [nx, ny, nz, rz] of napeSpecs) {
      const napeTuft = new THREE.Mesh(hairGeos.side, hairMat);
      napeTuft.position.set(nx, ny, nz);
      napeTuft.rotation.set(Math.PI - 0.25, 0, rz);
      napeTuft.scale.set(1.16, 1.05, 1.0);
      napeTuft.castShadow = true;
      headGroup.add(napeTuft);
    }

    for (const side of [-1, 1] as const) {
      const temple = new THREE.Mesh(hairGeos.side, hairMat);
      temple.position.set(side * 0.252, 0.34, 0.08);
      temple.rotation.set(Math.PI + 0.12, 0, side * 0.16);
      temple.scale.set(1.12, 1.24, 1.0);
      temple.castShadow = true;
      headGroup.add(temple);

      const cheekLock = new THREE.Mesh(hairGeos.side, hairMat);
      cheekLock.position.set(side * 0.236, 0.31, 0.162);
      cheekLock.rotation.set(Math.PI + 0.28, 0, side * 0.24);
      cheekLock.scale.set(0.98, 1.15, 0.92);
      headGroup.add(cheekLock);
    }

    const frontBangs: [number, number, number, number, number, number, number][] = [
      [-0.165, 0.415, 0.175, Math.PI * 0.72, 0.24, 0.36, 1.02],
      [-0.085, 0.435, 0.20, Math.PI * 0.69, 0.10, 0.16, 1.08],
      [0.0, 0.44, 0.21, Math.PI * 0.67, -0.02, -0.06, 1.12],
      [0.085, 0.432, 0.20, Math.PI * 0.69, -0.12, -0.18, 1.06],
      [0.165, 0.415, 0.175, Math.PI * 0.72, -0.24, -0.36, 1.02],
    ];
    for (const [bx, by, bz, rx, ry, rz, sc] of frontBangs) {
      const bang = new THREE.Mesh(hairGeos.bang, hairMat);
      bang.position.set(bx, by, bz);
      bang.rotation.set(rx, ry, rz);
      bang.scale.setScalar(sc);
      bang.castShadow = true;
      headGroup.add(bang);
    }

    const femCrown: [number, number, number, number, number, number, number][] = [
      [-0.02, 0.485, 0.03, -0.15, 0.1, 0.18, 0.98],
      [0.095, 0.475, 0.04, -0.12, -0.1, -0.32, 0.92],
      [-0.16, 0.435, -0.01, -0.22, 0.2, 0.66, 0.88],
      [0.17, 0.435, -0.01, -0.22, -0.2, -0.66, 0.88],
      [0.0, 0.455, -0.13, -0.66, 0, 0.05, 0.92],
    ];
    for (const [sx, sy, sz, rx, ry, rz, sc] of femCrown) {
      const tuft = new THREE.Mesh(hairGeos.crown, hairMat);
      tuft.position.set(sx, sy, sz);
      tuft.rotation.set(rx, ry, rz);
      tuft.scale.setScalar(sc);
      tuft.castShadow = true;
      headGroup.add(tuft);
    }

    const hairTie = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.018, 8, 14), jacketMat);
    hairTie.position.set(0, 0.36, -0.26);
    hairTie.rotation.x = 0.75;
    headGroup.add(hairTie);

    const ponytail = new THREE.Mesh(hairGeos.ponytail, hairMat);
    ponytail.position.set(0, 0.36, -0.27);
    ponytail.rotation.x = Math.PI - 0.52;
    ponytail.castShadow = true;
    headGroup.add(ponytail);
  } else {
    // MASCULINE: Clean short sideburns (NO dangling cheek locks!) + dynamic spiky anime boy hair
    for (const side of [-1, 1] as const) {
      const sideburn = new THREE.Mesh(hairGeos.sideburn, hairMat);
      sideburn.position.set(side * 0.258, 0.34, 0.068);
      sideburn.rotation.set(Math.PI + 0.06, 0, side * 0.08);
      sideburn.scale.set(1.0, 1.0, 0.95);
      sideburn.castShadow = true;
      headGroup.add(sideburn);

      // Short upper temple spike flaring slightly outward above the ear
      const earSpike = new THREE.Mesh(hairGeos.maleBang, hairMat);
      earSpike.position.set(side * 0.245, 0.37, 0.015);
      earSpike.rotation.set(0.18, 0, -side * 1.18);
      earSpike.scale.set(1.05, 1.08, 1.05);
      earSpike.castShadow = true;
      headGroup.add(earSpike);
    }

    // Crisp asymmetrical boyish bangs sitting cleanly above the eyebrows
    const maleBangs: [number, number, number, number, number, number, number][] = [
      [-0.175, 0.422, 0.175, Math.PI * 0.66, 0.28, 0.44, 1.05],
      [-0.105, 0.442, 0.198, Math.PI * 0.62, 0.16, 0.26, 1.12],
      [-0.025, 0.452, 0.208, Math.PI * 0.58, 0.04, 0.08, 1.18],
      [0.055, 0.448, 0.205, Math.PI * 0.60, -0.10, -0.14, 1.16],
      [0.135, 0.435, 0.190, Math.PI * 0.64, -0.22, -0.32, 1.08],
      [0.195, 0.415, 0.155, Math.PI * 0.68, -0.32, -0.48, 0.98],
    ];
    for (const [bx, by, bz, rx, ry, rz, sc] of maleBangs) {
      const bang = new THREE.Mesh(hairGeos.maleBang, hairMat);
      bang.position.set(bx, by, bz);
      bang.rotation.set(rx, ry, rz);
      bang.scale.setScalar(sc);
      bang.castShadow = true;
      headGroup.add(bang);
    }

    // Energetic spiky top & rear crown matching Chasers_1cf71ecc.png silhouette
    const maleSpikes: [number, number, number, number, number, number, number][] = [
      [-0.03, 0.488, 0.055, 0.24, 0.12, 0.22, 1.18],
      [0.095, 0.482, 0.045, 0.16, -0.12, -0.36, 1.15],
      [-0.155, 0.455, 0.02, -0.10, 0.20, 0.68, 1.12],
      [0.168, 0.452, 0.015, -0.10, -0.20, -0.68, 1.10],
      [-0.22, 0.39, -0.05, -0.22, 0.12, 1.04, 1.02],
      [0.22, 0.39, -0.05, -0.22, -0.12, -1.04, 1.02],
      [0.0, 0.47, -0.11, -0.62, 0.0, 0.06, 1.22],
      [-0.125, 0.435, -0.14, -0.74, 0.16, 0.48, 1.08],
      [0.125, 0.435, -0.14, -0.74, -0.16, -0.48, 1.08],
      [-0.075, 0.365, -0.225, -1.16, 0.1, 0.24, 0.96],
      [0.085, 0.365, -0.225, -1.16, -0.1, -0.24, 0.96],
    ];
    for (const [sx, sy, sz, rx, ry, rz, sc] of maleSpikes) {
      const spike = new THREE.Mesh(sc >= 1.15 ? hairGeos.wide : hairGeos.maleSpike, hairMat);
      spike.position.set(sx, sy, sz);
      spike.rotation.set(rx, ry, rz);
      spike.scale.setScalar(sc);
      spike.castShadow = true;
      headGroup.add(spike);
    }

    // Crisp short tapered nape points at the neckline (no long hair)
    const maleNape: [number, number, number, number][] = [
      [-0.135, 0.215, -0.225, -0.22],
      [-0.045, 0.205, -0.242, -0.07],
      [0.045, 0.205, -0.242, 0.07],
      [0.135, 0.215, -0.225, 0.22],
    ];
    for (const [nx, ny, nz, rz] of maleNape) {
      const nape = new THREE.Mesh(hairGeos.sideburn, hairMat);
      nape.position.set(nx, ny, nz);
      nape.rotation.set(Math.PI - 0.32, 0, rz);
      nape.scale.set(1.1, 0.95, 0.95);
      headGroup.add(nape);
    }
  }

  // Optional Headgear Overlay
  const hatAccentMat = new THREE.MeshStandardMaterial({
    color: params.isPlayer ? 0xfacc15 : 0x38bdf8,
    roughness: 0.42,
    metalness: 0.08,
  });
  if (params.hatStyle === 'cap') {
    const crown = new THREE.Mesh(
      new RoundedBoxGeometry(0.55, 0.16, 0.52, 3, 0.06),
      hatAccentMat
    );
    crown.position.set(0, 0.48, -0.01);
    headGroup.add(crown);
    const brim = new THREE.Mesh(
      new RoundedBoxGeometry(0.50, 0.045, 0.24, 3, 0.02),
      hatAccentMat
    );
    brim.position.set(0, 0.42, 0.28);
    headGroup.add(brim);
  } else if (params.hatStyle === 'beanie') {
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.305, 14, 12, 0, Math.PI * 2, 0, Math.PI / 2),
      hatAccentMat
    );
    dome.position.set(0, 0.42, -0.01);
    headGroup.add(dome);
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), whiteTrimMat);
    pom.position.set(0, 0.74, -0.01);
    headGroup.add(pom);
  } else if (params.hatStyle === 'headphones') {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.315, 0.038, 8, 18, Math.PI), eyeDarkMat);
    band.position.set(0, 0.30, 0.01);
    headGroup.add(band);
    for (const hx of [-0.308, 0.308]) {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.112, 0.112, 0.088, 14), hatAccentMat);
      cup.rotation.z = Math.PI / 2;
      cup.position.set(hx, 0.22, 0.01);
      headGroup.add(cup);
    }
  }

  // Chaser / Seeker / Infected Overhead Beacon (vivid spinning diamond + halo ring)
  const chaserBadge = new THREE.Group();
  chaserBadge.position.set(0, 2.38, 0);
  chaserBadge.visible = false;

  const badgeMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xef4444,
    emissiveIntensity: 0.95,
    roughness: 0.18,
  });
  const chaserBadgeCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.19, 0), badgeMat);
  chaserBadge.add(chaserBadgeCore);

  const badgeHalo = new THREE.Mesh(
    new THREE.TorusGeometry(0.25, 0.025, 8, 20),
    new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.92 })
  );
  badgeHalo.rotation.x = Math.PI / 2;
  chaserBadge.add(badgeHalo);
  root.add(chaserBadge);

  // Floating Nameplate & Threat Tag Sprite (hidden on self & menu showcase)
  const npCanvas = document.createElement('canvas');
  npCanvas.width = 320;
  npCanvas.height = 68;
  const npTexture = new THREE.CanvasTexture(npCanvas);
  npTexture.colorSpace = THREE.SRGBColorSpace;
  npTexture.minFilter = THREE.LinearFilter;
  const npMat = new THREE.SpriteMaterial({
    map: npTexture,
    transparent: true,
    depthWrite: false,
    depthTest: false,
  });
  const nameSprite = new THREE.Sprite(npMat);
  nameSprite.position.set(0, 2.02, 0);
  nameSprite.scale.set(1.75, 0.37, 1);
  nameSprite.renderOrder = 20;
  nameSprite.visible = !params.isPlayer && !params.id.startsWith('demo_');
  root.add(nameSprite);

  // Jagged Translucent Cyan Ice Crystal Group
  const iceGroup = new THREE.Group();
  iceGroup.visible = false;
  const iceMat = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.45,
    roughness: 0.12,
    metalness: 0.22,
    transparent: true,
    opacity: 0.65,
  });
  const spikeCount = 8;
  for (let i = 0; i < spikeCount; i++) {
    const a = (i / spikeCount) * Math.PI * 2;
    const h = 1.05 + (i % 2) * 0.35;
    const shard = new THREE.Mesh(new THREE.ConeGeometry(0.22, h, 5), iceMat);
    shard.position.set(Math.cos(a) * 0.48, h * 0.45, Math.sin(a) * 0.48);
    shard.rotation.z = -Math.cos(a) * 0.34;
    shard.rotation.x = Math.sin(a) * 0.34;
    iceGroup.add(shard);
  }
  const iceCore = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.62, 1.05, 8), iceMat);
  iceCore.position.y = 0.52;
  iceGroup.add(iceCore);
  root.add(iceGroup);

  // Thaw Aura
  const thawAura = new THREE.Group();
  thawAura.visible = false;
  const thawAuraMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
  });
  const thawCone = new THREE.Mesh(
    new THREE.CylinderGeometry(0.72, 0.52, 1.45, 16, 1, true),
    thawAuraMat
  );
  thawCone.position.y = 0.72;
  thawAura.add(thawCone);
  root.add(thawAura);

  // Thaw progress ring on floor
  const thawRing = new THREE.Mesh(
    new THREE.RingGeometry(0.76, 0.92, 28),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.92,
    })
  );
  thawRing.rotation.x = -Math.PI / 2;
  thawRing.position.y = 0.045;
  thawRing.visible = false;
  root.add(thawRing);

  // Prop Hunt Disguise Container
  const disguiseGroup = new THREE.Group();
  disguiseGroup.visible = false;
  root.add(disguiseGroup);

  const actor: CharacterActor = {
    id: params.id,
    name: params.name,
    isPlayer: params.isPlayer,
    isRemote: params.isRemote,
    color: params.color,
    hatStyle: params.hatStyle,
    bodyStyle,
    position: params.spawnPos.clone(),
    velocity: new THREE.Vector3(),
    targetNetPos: params.spawnPos.clone(),
    targetNetYaw: 0,
    yaw: 0,
    targetYaw: 0,
    grounded: true,
    wasGrounded: true,
    sprinting: false,
    crouching: false,
    speedRatio: 0,
    animTime: Math.random() * 10,
    lungeTimer: 0,
    thawTimer: 0,
    landSquashTimer: 0,
    blinkTimer: 1.5 + Math.random() * 2.5,
    crouchBlend: 0,
    role: params.role,
    frozen: false,
    freezeThawProgress: 0,
    tagImmunity: 0,
    stamina: 100,
    maxStamina: 100,
    disguiseProp: null,
    propLocked: false,
    propLockedYaw: 0,
    tagsLanded: 0,
    rescuesMade: 0,
    timeAsChaser: 0,
    survivedSec: 0,
    aiWaypoint: params.spawnPos.clone(),
    aiRetargetTimer: 0,
    aiStuckTimer: 0,
    aiLastPos: params.spawnPos.clone(),
    root,
    bodyPivot,
    pelvisGroup,
    torsoGroup,
    headGroup,
    leftEyeGroup,
    rightEyeGroup,
    leftArmPivot: leftArm.shoulderPivot,
    leftForearmPivot: leftArm.forearmPivot,
    rightArmPivot: rightArm.shoulderPivot,
    rightForearmPivot: rightArm.forearmPivot,
    leftLegPivot: leftLeg.hipPivot,
    leftShinPivot: leftLeg.shinPivot,
    rightLegPivot: rightLeg.hipPivot,
    rightShinPivot: rightLeg.shinPivot,
    roleRing,
    dangerPulseRing,
    dangerPulseMaterial,
    iceGroup,
    thawRing,
    thawAura,
    disguiseGroup,
    jacketMaterial: jacketMat,
    sleeveAccentMaterial: sleeveAccentMat,
    shoeMaterial: shoeAccentMat,
    roleRingMaterial: roleRingMat,
    chaserBadge,
    chaserBadgeCore,
    nameSprite,
    lastTagKey: '',
  };

  syncActorRoleVisuals(actor, 'runner', 'tag');
  return actor;
}

export function setActorDisguise(actor: CharacterActor, propType: PropType | null): void {
  actor.disguiseProp = propType;
  while (actor.disguiseGroup.children.length > 0) {
    const child = actor.disguiseGroup.children.pop()!;
    actor.disguiseGroup.remove(child);
  }
  if (propType) {
    const mesh = buildPropMesh(propType);
    actor.disguiseGroup.add(mesh);
    actor.disguiseGroup.visible = true;
    actor.bodyPivot.visible = false;
    actor.roleRing.visible = actor.isPlayer;
  } else {
    actor.disguiseGroup.visible = false;
    actor.bodyPivot.visible = true;
    actor.roleRing.visible = !actor.id.startsWith('demo_');
  }
}

export function isHunterRole(role: ActorRole): boolean {
  return role === 'chaser' || role === 'seeker' || role === 'infected';
}

export function isEnemyRelativeTo(
  actorRole: ActorRole,
  localRole: ActorRole,
  mode: GameMode
): boolean {
  if (actorRole === 'eliminated' || localRole === 'eliminated') return false;
  if (mode === 'last_standing') return actorRole === 'contender' && localRole === 'contender';
  const actorHunter = isHunterRole(actorRole);
  const localHunter = isHunterRole(localRole);
  return actorHunter !== localHunter;
}

export function syncActorRoleVisuals(
  actor: CharacterActor,
  localPlayerRole: ActorRole = 'runner',
  mode: GameMode = 'tag'
): void {
  const isDemo = actor.id.startsWith('demo_');
  const isHunter = isHunterRole(actor.role);
  const isEnemy = !actor.isPlayer && isEnemyRelativeTo(actor.role, localPlayerRole, mode);

  const roleColor = ROLE_COLORS[actor.role];
  const ringHex = isEnemy && isHunter ? 0xef4444 : roleColor;
  actor.roleRingMaterial.color.setHex(ringHex);

  actor.chaserBadge.visible = isHunter && !actor.disguiseProp && !isDemo;
  const badgeColor = isEnemy ? 0xef4444 : roleColor;
  (actor.chaserBadgeCore.material as THREE.MeshStandardMaterial).color.setHex(badgeColor);
  (actor.chaserBadgeCore.material as THREE.MeshStandardMaterial).emissive.setHex(badgeColor);

  actor.dangerPulseRing.visible = isEnemy && !actor.disguiseProp && !isDemo && actor.role !== 'eliminated';
  actor.dangerPulseMaterial.color.setHex(isHunter ? 0xef4444 : 0xf59e0b);

  let activeColor: string | number = actor.color;
  if (actor.role === 'infected') activeColor = 0x65a30d;
  else if (actor.role === 'chaser' || actor.role === 'seeker') activeColor = 0xef4444;
  else if (actor.role === 'eliminated') activeColor = 0x475569;

  actor.jacketMaterial.color.set(activeColor);
  actor.shoeMaterial.color.set(activeColor);
  actor.sleeveAccentMaterial.color.copy(computeLightSleeveColor(activeColor));

  // Hide disguised hiders' nameplates from seekers in Prop Hunt
  const hideNameInPropHunt =
    !actor.isPlayer && mode === 'prop_hunt' && actor.disguiseProp !== null && localPlayerRole === 'seeker';

  actor.nameSprite.visible = !isDemo && !actor.isPlayer && actor.role !== 'eliminated' && !hideNameInPropHunt;

  if (actor.nameSprite.visible) {
    let badgeText = 'ALLY';
    let badgeBg = '#0284c7';
    let borderColor = 'rgba(56, 189, 248, 0.7)';
    let textColor = '#ffffff';

    if (actor.frozen) {
      badgeText = 'THAW!';
      badgeBg = '#38bdf8';
      borderColor = 'rgba(125, 211, 252, 0.95)';
      textColor = '#0f172a';
    } else if (actor.role === 'chaser') {
      badgeText = isEnemy ? '! CHASER' : 'CHASER';
      badgeBg = isEnemy ? '#dc2626' : '#f97316';
      borderColor = isEnemy ? '#fca5a5' : '#fdba74';
    } else if (actor.role === 'seeker') {
      badgeText = isEnemy ? '! SEEKER' : 'SEEKER';
      badgeBg = '#dc2626';
      borderColor = '#fca5a5';
    } else if (actor.role === 'infected') {
      badgeText = isEnemy ? '! INFECTED' : 'INFECTED';
      badgeBg = isEnemy ? '#dc2626' : '#65a30d';
      borderColor = isEnemy ? '#fca5a5' : '#bef264';
    } else if (actor.role === 'contender') {
      badgeText = 'RIVAL';
      badgeBg = '#d97706';
      borderColor = '#fde047';
    } else if (isEnemy) {
      badgeText = 'TARGET';
      badgeBg = '#f59e0b';
      borderColor = '#fde68a';
      textColor = '#0f172a';
    }

    const key = `${actor.name}|${badgeText}|${badgeBg}|${borderColor}`;
    if (actor.lastTagKey !== key) {
      actor.lastTagKey = key;
      const mat = actor.nameSprite.material as THREE.SpriteMaterial;
      const tex = mat.map as THREE.CanvasTexture | null;
      if (tex && tex.image instanceof HTMLCanvasElement) {
        drawNameplateCanvas(tex.image, actor.name, badgeText, badgeBg, borderColor, textColor);
        tex.needsUpdate = true;
      }
    }
  }

  actor.root.visible = actor.role !== 'eliminated';
}

export function disposeCharacterActor(actor: CharacterActor): void {
  const spriteMat = actor.nameSprite.material as THREE.SpriteMaterial;
  spriteMat.map?.dispose();
  spriteMat.dispose();
}

export function updateCharacterAnimation(actor: CharacterActor, dt: number, globalTime: number): void {
  actor.root.position.copy(actor.position);

  actor.iceGroup.visible = actor.frozen;
  actor.thawRing.visible = actor.frozen && actor.freezeThawProgress > 0.02;
  if (actor.thawRing.visible) {
    const s = 0.65 + actor.freezeThawProgress * 0.55;
    actor.thawRing.scale.set(s, s, 1);
  }

  if (actor.thawTimer > 0) {
    actor.thawTimer = Math.max(0, actor.thawTimer - dt);
    actor.thawAura.visible = true;
    actor.thawAura.rotation.y += dt * 4;
    const p = actor.thawTimer / 0.9;
    actor.thawAura.scale.set(1.25 - p * 0.25, 1.3 - p * 0.4, 1.25 - p * 0.25);
  } else {
    actor.thawAura.visible = false;
  }

  if (actor.chaserBadge.visible) {
    actor.chaserBadge.rotation.y = globalTime * 3.6;
    actor.chaserBadge.position.y = 2.42 + Math.sin(globalTime * 4.8) * 0.09;
    const pulse = 1 + Math.sin(globalTime * 6.5) * 0.14;
    actor.chaserBadge.scale.setScalar(pulse);
  }

  if (actor.dangerPulseRing.visible) {
    const t = (globalTime * 1.9) % 1;
    const scale = 0.92 + t * 0.52;
    actor.dangerPulseRing.scale.set(scale, scale, 1);
    actor.dangerPulseMaterial.opacity = (1 - t) * 0.72;
  }

  // Natural Eye Blinking
  actor.blinkTimer -= dt;
  if (actor.blinkTimer <= -0.12) {
    actor.blinkTimer = 2.6 + Math.random() * 2.4;
  }
  const eyeScaleY = actor.blinkTimer < 0 && !actor.frozen ? 0.1 : 1.0;
  actor.leftEyeGroup.scale.y = THREE.MathUtils.damp(actor.leftEyeGroup.scale.y, eyeScaleY, 34, dt);
  actor.rightEyeGroup.scale.y = THREE.MathUtils.damp(actor.rightEyeGroup.scale.y, eyeScaleY, 34, dt);

  // Landing impulse detection
  if (!actor.wasGrounded && actor.grounded) {
    actor.landSquashTimer = 0.18;
  }
  actor.wasGrounded = actor.grounded;
  if (actor.landSquashTimer > 0) {
    actor.landSquashTimer = Math.max(0, actor.landSquashTimer - dt);
  }

  if (actor.disguiseProp && actor.propLocked) {
    actor.bodyPivot.rotation.y = actor.propLockedYaw;
    actor.disguiseGroup.rotation.y = actor.propLockedYaw;
  } else {
    actor.bodyPivot.rotation.y = actor.yaw;
    actor.disguiseGroup.rotation.y = actor.yaw;
  }

  if (actor.frozen) {
    const shiver = actor.freezeThawProgress > 0.01 ? Math.sin(globalTime * 42) * 0.035 : 0;
    actor.pelvisGroup.position.set(shiver, 0.70, 0);
    actor.bodyPivot.rotation.x = 0;
    actor.leftArmPivot.rotation.set(0, 0, -0.28);
    actor.rightArmPivot.rotation.set(0, 0, 0.28);
    actor.leftForearmPivot.rotation.x = -0.3;
    actor.rightForearmPivot.rotation.x = -0.3;
    actor.leftLegPivot.rotation.x = 0;
    actor.rightLegPivot.rotation.x = 0;
    actor.leftShinPivot.rotation.x = 0;
    actor.rightShinPivot.rotation.x = 0;
    actor.torsoGroup.rotation.set(0.03, 0, 0);
    actor.headGroup.rotation.set(0, 0, 0);
    return;
  }

  if (actor.lungeTimer > 0) {
    actor.lungeTimer = Math.max(0, actor.lungeTimer - dt);
  }

  if (actor.thawTimer > 0.45) {
    actor.pelvisGroup.position.y = THREE.MathUtils.damp(actor.pelvisGroup.position.y, 0.74, 14, dt);
    actor.bodyPivot.rotation.x = 0;
    actor.rightArmPivot.rotation.set(-2.35, 0, 0.35);
    actor.rightForearmPivot.rotation.x = -0.25;
    actor.leftArmPivot.rotation.set(-1.9, 0, -0.35);
    actor.torsoGroup.rotation.set(-0.1, 0, 0);
    actor.headGroup.rotation.set(-0.15, 0, 0);
    return;
  }

  // Smooth crouch blend (genuine knee bend + pelvis drop, never squashes head!)
  actor.crouchBlend = THREE.MathUtils.damp(actor.crouchBlend, actor.crouching ? 1 : 0, 14, dt);
  const crouchDrop = actor.crouchBlend * 0.22;
  const landDip = actor.landSquashTimer > 0 ? Math.sin((actor.landSquashTimer / 0.18) * Math.PI) * 0.11 : 0;

  const horizSpeed = Math.hypot(actor.velocity.x, actor.velocity.z);
  actor.speedRatio = THREE.MathUtils.clamp(horizSpeed / 9.5, 0, 1.35);

  if (!actor.grounded) {
    // Smooth airborne Jump & Fall poses
    const isFalling = actor.velocity.y < -2.4;
    const tBodyX = isFalling ? -0.18 : 0.06;
    actor.bodyPivot.rotation.x = THREE.MathUtils.damp(actor.bodyPivot.rotation.x, tBodyX, 10, dt);
    actor.pelvisGroup.position.y = THREE.MathUtils.damp(actor.pelvisGroup.position.y, 0.72, 12, dt);

    actor.leftArmPivot.rotation.x = THREE.MathUtils.damp(actor.leftArmPivot.rotation.x, isFalling ? -0.7 : -1.45, 12, dt);
    actor.leftArmPivot.rotation.z = THREE.MathUtils.damp(actor.leftArmPivot.rotation.z, isFalling ? -1.05 : -0.4, 12, dt);
    actor.rightArmPivot.rotation.x = THREE.MathUtils.damp(actor.rightArmPivot.rotation.x, isFalling ? -0.45 : -0.8, 12, dt);
    actor.rightArmPivot.rotation.z = THREE.MathUtils.damp(actor.rightArmPivot.rotation.z, isFalling ? 1.05 : 0.4, 12, dt);
    actor.leftForearmPivot.rotation.x = THREE.MathUtils.damp(actor.leftForearmPivot.rotation.x, -0.58, 12, dt);
    actor.rightForearmPivot.rotation.x = THREE.MathUtils.damp(actor.rightForearmPivot.rotation.x, -0.68, 12, dt);

    actor.leftLegPivot.rotation.x = THREE.MathUtils.damp(actor.leftLegPivot.rotation.x, isFalling ? -0.62 : -0.96, 12, dt);
    actor.leftShinPivot.rotation.x = THREE.MathUtils.damp(actor.leftShinPivot.rotation.x, isFalling ? 0.62 : 1.28, 12, dt);
    actor.rightLegPivot.rotation.x = THREE.MathUtils.damp(actor.rightLegPivot.rotation.x, isFalling ? 0.22 : 0.34, 12, dt);
    actor.rightShinPivot.rotation.x = THREE.MathUtils.damp(actor.rightShinPivot.rotation.x, isFalling ? 0.44 : 0.42, 12, dt);

    actor.torsoGroup.rotation.x = THREE.MathUtils.damp(actor.torsoGroup.rotation.x, 0.16, 10, dt);
    actor.torsoGroup.rotation.y = THREE.MathUtils.damp(actor.torsoGroup.rotation.y, 0, 10, dt);
    actor.headGroup.rotation.x = THREE.MathUtils.damp(actor.headGroup.rotation.x, isFalling ? 0.14 : -0.1, 10, dt);
    return;
  }

  actor.bodyPivot.rotation.x = THREE.MathUtils.damp(actor.bodyPivot.rotation.x, 0, 14, dt);

  if (actor.lungeTimer > 0) {
    // Dynamic forward reach lunge for tagging / bumping
    actor.pelvisGroup.position.y = THREE.MathUtils.damp(actor.pelvisGroup.position.y, 0.64, 18, dt);
    actor.torsoGroup.rotation.x = THREE.MathUtils.damp(actor.torsoGroup.rotation.x, 0.44, 18, dt);
    actor.torsoGroup.rotation.y = THREE.MathUtils.damp(actor.torsoGroup.rotation.y, -0.38, 18, dt);
    actor.rightArmPivot.rotation.set(-1.62, 0, 0.24);
    actor.rightForearmPivot.rotation.x = -0.08;
    actor.leftArmPivot.rotation.set(0.92, 0, -0.32);
    actor.leftForearmPivot.rotation.x = -0.62;
    actor.leftLegPivot.rotation.x = -0.74;
    actor.rightLegPivot.rotation.x = 0.64;
    actor.leftShinPivot.rotation.x = 0.56;
    actor.rightShinPivot.rotation.x = 0.36;
    actor.headGroup.rotation.set(-0.28, 0.24, 0);
    return;
  }

  if (actor.speedRatio > 0.08) {
    const isRun = actor.speedRatio > 0.52;
    const freq = actor.sprinting ? 15.8 : isRun ? 11.8 : 8.4;
    actor.animTime += dt * freq * Math.max(0.55, actor.speedRatio);
    const amp = actor.sprinting ? 1.08 : isRun ? 0.80 : 0.48;
    const phase = actor.animTime;

    const crouchLegOffset = actor.crouchBlend * -0.58;
    const crouchKneeOffset = actor.crouchBlend * 0.96;

    const legL = Math.sin(phase) * amp + crouchLegOffset;
    const legR = Math.sin(phase + Math.PI) * amp + crouchLegOffset;
    actor.leftLegPivot.rotation.x = THREE.MathUtils.damp(actor.leftLegPivot.rotation.x, legL, 22, dt);
    actor.rightLegPivot.rotation.x = THREE.MathUtils.damp(actor.rightLegPivot.rotation.x, legR, 22, dt);

    const shinL = Math.max(0.08, -Math.cos(phase) * (actor.sprinting ? 1.18 : 0.78) + 0.26) + crouchKneeOffset;
    const shinR = Math.max(0.08, -Math.cos(phase + Math.PI) * (actor.sprinting ? 1.18 : 0.78) + 0.26) + crouchKneeOffset;
    actor.leftShinPivot.rotation.x = THREE.MathUtils.damp(actor.leftShinPivot.rotation.x, shinL, 22, dt);
    actor.rightShinPivot.rotation.x = THREE.MathUtils.damp(actor.rightShinPivot.rotation.x, shinR, 22, dt);

    const armSwingScale = actor.sprinting ? 0.96 : isRun ? 0.86 : 0.72;
    actor.leftArmPivot.rotation.x = THREE.MathUtils.damp(actor.leftArmPivot.rotation.x, -Math.sin(phase) * amp * armSwingScale, 20, dt);
    actor.rightArmPivot.rotation.x = THREE.MathUtils.damp(actor.rightArmPivot.rotation.x, -Math.sin(phase + Math.PI) * amp * armSwingScale, 20, dt);
    actor.leftArmPivot.rotation.z = THREE.MathUtils.damp(actor.leftArmPivot.rotation.z, -0.22 - actor.crouchBlend * 0.14, 16, dt);
    actor.rightArmPivot.rotation.z = THREE.MathUtils.damp(actor.rightArmPivot.rotation.z, 0.22 + actor.crouchBlend * 0.14, 16, dt);

    const elbowBend = actor.sprinting ? -1.32 : isRun ? -0.92 : -0.48;
    actor.leftForearmPivot.rotation.x = THREE.MathUtils.damp(actor.leftForearmPivot.rotation.x, elbowBend, 18, dt);
    actor.rightForearmPivot.rotation.x = THREE.MathUtils.damp(actor.rightForearmPivot.rotation.x, elbowBend, 18, dt);

    const lean = (actor.sprinting ? 0.36 : isRun ? 0.18 : 0.06) + actor.crouchBlend * 0.26;
    actor.torsoGroup.rotation.x = THREE.MathUtils.damp(actor.torsoGroup.rotation.x, lean, 14, dt);
    actor.torsoGroup.rotation.y = THREE.MathUtils.damp(actor.torsoGroup.rotation.y, Math.sin(phase) * (actor.sprinting ? 0.14 : 0.08), 16, dt);
    actor.torsoGroup.rotation.z = THREE.MathUtils.damp(actor.torsoGroup.rotation.z, Math.cos(phase) * 0.04, 16, dt);

    // Stabilize head upright against torso lean
    actor.headGroup.rotation.x = THREE.MathUtils.damp(actor.headGroup.rotation.x, -lean * 0.65, 14, dt);
    actor.headGroup.rotation.y = THREE.MathUtils.damp(actor.headGroup.rotation.y, -Math.sin(phase) * 0.05, 12, dt);

    const bob = Math.abs(Math.cos(phase)) * (actor.sprinting ? 0.095 : isRun ? 0.055 : 0.028);
    const targetPelvisY = 0.70 - crouchDrop - landDip + bob;
    actor.pelvisGroup.position.y = THREE.MathUtils.damp(actor.pelvisGroup.position.y, targetPelvisY, 20, dt);
  } else {
    // Expressive Idle / Crouched Idle
    actor.animTime += dt * 2.3;
    const breath = Math.sin(actor.animTime) * 0.022;
    const weightShift = Math.sin(actor.animTime * 0.5) * 0.022;

    const crouchLegOffset = actor.crouchBlend * -0.78;
    const crouchKneeOffset = actor.crouchBlend * 1.42;

    actor.leftLegPivot.rotation.x = THREE.MathUtils.damp(actor.leftLegPivot.rotation.x, crouchLegOffset, 14, dt);
    actor.rightLegPivot.rotation.x = THREE.MathUtils.damp(actor.rightLegPivot.rotation.x, crouchLegOffset, 14, dt);
    actor.leftShinPivot.rotation.x = THREE.MathUtils.damp(actor.leftShinPivot.rotation.x, 0.04 + crouchKneeOffset, 14, dt);
    actor.rightShinPivot.rotation.x = THREE.MathUtils.damp(actor.rightShinPivot.rotation.x, 0.04 + crouchKneeOffset, 14, dt);

    actor.leftArmPivot.rotation.x = THREE.MathUtils.damp(actor.leftArmPivot.rotation.x, 0.04 + actor.crouchBlend * 0.25, 12, dt);
    actor.rightArmPivot.rotation.x = THREE.MathUtils.damp(actor.rightArmPivot.rotation.x, -0.04 + actor.crouchBlend * 0.25, 12, dt);
    actor.leftArmPivot.rotation.z = THREE.MathUtils.damp(actor.leftArmPivot.rotation.z, -0.22 - breath * 0.6, 12, dt);
    actor.rightArmPivot.rotation.z = THREE.MathUtils.damp(actor.rightArmPivot.rotation.z, 0.22 + breath * 0.6, 12, dt);
    actor.leftForearmPivot.rotation.x = THREE.MathUtils.damp(actor.leftForearmPivot.rotation.x, -0.18 - actor.crouchBlend * 0.35, 12, dt);
    actor.rightForearmPivot.rotation.x = THREE.MathUtils.damp(actor.rightForearmPivot.rotation.x, -0.18 - actor.crouchBlend * 0.35, 12, dt);

    const idleLean = actor.crouchBlend * 0.34;
    actor.torsoGroup.rotation.x = THREE.MathUtils.damp(actor.torsoGroup.rotation.x, idleLean + breath * 0.5, 12, dt);
    actor.torsoGroup.rotation.y = THREE.MathUtils.damp(actor.torsoGroup.rotation.y, 0, 12, dt);
    actor.torsoGroup.rotation.z = THREE.MathUtils.damp(actor.torsoGroup.rotation.z, weightShift, 10, dt);

    actor.headGroup.rotation.x = THREE.MathUtils.damp(actor.headGroup.rotation.x, -idleLean * 0.7, 12, dt);
    actor.headGroup.rotation.y = THREE.MathUtils.damp(actor.headGroup.rotation.y, Math.sin(actor.animTime * 0.45) * 0.14, 10, dt);

    const targetPelvisY = 0.70 - crouchDrop - landDip + Math.max(0, breath * 0.35);
    actor.pelvisGroup.position.y = THREE.MathUtils.damp(actor.pelvisGroup.position.y, targetPelvisY, 14, dt);
  }
}
