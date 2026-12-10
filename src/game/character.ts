import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { ActorRole, BodyStyle, HatStyle, PropType } from './types';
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
  sprinting: boolean;
  crouching: boolean;
  speedRatio: number;
  animTime: number;
  lungeTimer: number;
  thawTimer: number;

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
  torsoGroup: THREE.Group;
  headGroup: THREE.Group;
  leftArmPivot: THREE.Group;
  leftForearmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  rightForearmPivot: THREE.Group;
  leftLegPivot: THREE.Group;
  leftShinPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  rightShinPivot: THREE.Group;
  roleRing: THREE.Mesh;
  iceGroup: THREE.Group;
  thawRing: THREE.Mesh;
  thawAura: THREE.Group;
  disguiseGroup: THREE.Group;
  jacketMaterial: THREE.MeshStandardMaterial;
  sleeveAccentMaterial: THREE.MeshStandardMaterial;
  shoeMaterial: THREE.MeshStandardMaterial;
  roleRingMaterial: THREE.MeshBasicMaterial;
  chaserBadge: THREE.Mesh;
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
 * Generates a smooth, watertight, curved anime hair lock from a deformed SphereGeometry.
 * Base sits at local origin (0,0,0) and tapers organically to (0, length, bend).
 */
function createHairTuftGeometry(
  halfWidth: number,
  length: number,
  halfThickness: number,
  bend: number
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
      Math.sin(Math.pow(t, 0.72) * Math.PI) * 0.94 +
      Math.pow(1 - t, 1.35) * 0.24;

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
let cachedCrownTuftGeo: THREE.BufferGeometry | null = null;
let cachedWideTuftGeo: THREE.BufferGeometry | null = null;
let cachedSideTuftGeo: THREE.BufferGeometry | null = null;
let cachedPonytailGeo: THREE.BufferGeometry | null = null;

function getHairGeometries() {
  if (!cachedBangTuftGeo) {
    cachedBangTuftGeo = createHairTuftGeometry(0.072, 0.225, 0.044, 0.058);
    cachedCrownTuftGeo = createHairTuftGeometry(0.098, 0.27, 0.064, -0.068);
    cachedWideTuftGeo = createHairTuftGeometry(0.118, 0.30, 0.074, -0.055);
    cachedSideTuftGeo = createHairTuftGeometry(0.062, 0.20, 0.044, 0.032);
    cachedPonytailGeo = createHairTuftGeometry(0.105, 0.38, 0.085, -0.085);
  }
  return {
    bang: cachedBangTuftGeo,
    crown: cachedCrownTuftGeo!,
    wide: cachedWideTuftGeo!,
    side: cachedSideTuftGeo!,
    ponytail: cachedPonytailGeo!,
  };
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

  const jacketMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(params.color),
    roughness: 0.56,
    metalness: 0.03,
  });
  const sleeveAccentMat = new THREE.MeshStandardMaterial({
    color: computeLightSleeveColor(params.color),
    roughness: 0.54,
    metalness: 0.03,
  });
  const whiteTrimMat = new THREE.MeshStandardMaterial({
    color: 0xf4f6f9,
    roughness: 0.46,
    metalness: 0.02,
  });
  const pocketShadeMat = new THREE.MeshStandardMaterial({
    color: 0xe6ebf2,
    roughness: 0.52,
    metalness: 0.02,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: 0x2a2b3d,
    roughness: 0.8,
    metalness: 0.03,
  });
  const shoeAccentMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(params.color),
    roughness: 0.4,
    metalness: 0.06,
  });
  const rubberSoleMat = new THREE.MeshStandardMaterial({
    color: 0x3b4254,
    roughness: 0.88,
    metalness: 0.02,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xf5bc94,
    roughness: 0.56,
    metalness: 0.01,
  });
  const noseShadeMat = new THREE.MeshStandardMaterial({
    color: 0xe39e74,
    roughness: 0.62,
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
    color: isFem ? 0x543025 : 0x45281f,
    roughness: 0.60,
    metalness: 0.03,
  });
  const eyeDarkMat = new THREE.MeshStandardMaterial({
    color: 0x160e0b,
    roughness: 0.14,
    metalness: 0.12,
  });
  const eyeAmberMat = new THREE.MeshStandardMaterial({
    color: 0x5c2e1c,
    roughness: 0.2,
    metalness: 0.08,
  });
  const mouthMat = new THREE.MeshStandardMaterial({
    color: 0xb97156,
    roughness: 0.58,
  });

  // Ground contact shadow
  const shadowDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.5, 22),
    new THREE.MeshBasicMaterial({
      color: 0x020617,
      transparent: true,
      opacity: 0.3,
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
    opacity: params.id.startsWith('demo_') ? 0 : 0.65,
    side: THREE.DoubleSide,
  });
  const roleRing = new THREE.Mesh(new THREE.RingGeometry(0.52, 0.61, 28), roleRingMat);
  roleRing.rotation.x = -Math.PI / 2;
  roleRing.position.y = 0.03;
  roleRing.visible = !params.id.startsWith('demo_');
  root.add(roleRing);

  // =========================================================================
  // PELVIS & TRACK PANTS WITH WHITE SIDE STRIPES + CHUNKY SNEAKERS
  // =========================================================================
  const legRadiusScale = isFem ? 0.94 : 1.02;
  const pelvis = new THREE.Mesh(
    new RoundedBoxGeometry(isFem ? 0.44 : 0.46, 0.18, 0.28, 3, 0.055),
    pantsMat
  );
  pelvis.position.set(0, 0.70, 0);
  pelvis.castShadow = true;
  bodyPivot.add(pelvis);

  const buildLeg = (side: -1 | 1) => {
    const hipPivot = new THREE.Group();
    hipPivot.position.set(side * (isFem ? 0.14 : 0.15), 0.68, 0);

    const hipBall = new THREE.Mesh(new THREE.SphereGeometry(0.116 * legRadiusScale, 12, 10), pantsMat);
    hipPivot.add(hipBall);

    const thigh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11 * legRadiusScale, 0.126 * legRadiusScale, 0.27, 14),
      pantsMat
    );
    thigh.position.y = -0.135;
    thigh.castShadow = true;
    hipPivot.add(thigh);

    const stripeTop = new THREE.Mesh(
      new RoundedBoxGeometry(0.032, 0.26, 0.052, 2, 0.012),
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
      new THREE.CylinderGeometry(0.122 * legRadiusScale, 0.134 * legRadiusScale, 0.27, 14),
      pantsMat
    );
    shin.position.y = -0.135;
    shin.castShadow = true;
    shinPivot.add(shin);

    const pantCuff = new THREE.Mesh(new THREE.TorusGeometry(0.118 * legRadiusScale, 0.025, 8, 14), pantsMat);
    pantCuff.rotation.x = Math.PI / 2;
    pantCuff.position.y = -0.265;
    shinPivot.add(pantCuff);

    const stripeBot = new THREE.Mesh(
      new RoundedBoxGeometry(0.032, 0.26, 0.052, 2, 0.012),
      whiteTrimMat
    );
    stripeBot.position.set(side * 0.12 * legRadiusScale, -0.135, 0);
    shinPivot.add(stripeBot);

    const shoeGroup = new THREE.Group();
    shoeGroup.position.set(0, -0.35, 0.045);
    shinPivot.add(shoeGroup);

    const outsole = new THREE.Mesh(
      new RoundedBoxGeometry(0.225, 0.024, 0.345, 2, 0.008),
      rubberSoleMat
    );
    outsole.position.set(0, -0.053, 0);
    shoeGroup.add(outsole);

    const midsole = new THREE.Mesh(
      new RoundedBoxGeometry(0.238, 0.066, 0.36, 3, 0.024),
      whiteTrimMat
    );
    midsole.position.set(0, -0.02, 0);
    midsole.castShadow = true;
    shoeGroup.add(midsole);

    const shoeUpper = new THREE.Mesh(
      new RoundedBoxGeometry(0.205, 0.094, 0.26, 3, 0.032),
      shoeAccentMat
    );
    shoeUpper.position.set(0, 0.035, -0.025);
    shoeUpper.castShadow = true;
    shoeGroup.add(shoeUpper);

    const vampStrap = new THREE.Mesh(
      new RoundedBoxGeometry(0.212, 0.036, 0.055, 2, 0.014),
      shoeAccentMat
    );
    vampStrap.position.set(0, 0.042, 0.088);
    shoeGroup.add(vampStrap);

    const toeCap = new THREE.Mesh(
      new RoundedBoxGeometry(0.195, 0.068, 0.128, 3, 0.03),
      whiteTrimMat
    );
    toeCap.position.set(0, 0.02, 0.118);
    shoeGroup.add(toeCap);

    const tongue = new THREE.Mesh(
      new RoundedBoxGeometry(0.13, 0.08, 0.06, 2, 0.02),
      whiteTrimMat
    );
    tongue.position.set(0, 0.072, 0.035);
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
  bodyPivot.add(leftLeg.hipPivot, rightLeg.hipPivot);

  // =========================================================================
  // TORSO: MASCULINE ATHLETIC VS FEMININE COZY HOODIE PROPORTIONS
  // =========================================================================
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 0.72, 0);
  bodyPivot.add(torsoGroup);

  const torsoW = isFem ? 0.46 : 0.52;
  const torsoD = isFem ? 0.30 : 0.32;
  const jacketBody = new THREE.Mesh(
    new RoundedBoxGeometry(torsoW, 0.52, torsoD, 4, isFem ? 0.095 : 0.075),
    jacketMat
  );
  jacketBody.position.set(0, 0.27, 0);
  jacketBody.castShadow = true;
  jacketBody.receiveShadow = true;
  torsoGroup.add(jacketBody);

  const jacketHem = new THREE.Mesh(
    new RoundedBoxGeometry(isFem ? 0.49 : 0.52, 0.125, torsoD + 0.01, 3, isFem ? 0.055 : 0.042),
    jacketMat
  );
  jacketHem.position.set(0, 0.075, -0.008);
  jacketHem.castShadow = true;
  torsoGroup.add(jacketHem);

  const whiteLowerFront = new THREE.Mesh(
    new RoundedBoxGeometry(isFem ? 0.40 : 0.44, 0.26, 0.125, 3, 0.04),
    whiteTrimMat
  );
  whiteLowerFront.position.set(0, 0.135, isFem ? 0.112 : 0.12);
  whiteLowerFront.castShadow = true;
  torsoGroup.add(whiteLowerFront);

  const whiteChestStripe = new THREE.Mesh(
    new RoundedBoxGeometry(isFem ? 0.165 : 0.185, 0.26, 0.095, 3, 0.032),
    whiteTrimMat
  );
  whiteChestStripe.position.set(0, 0.345, isFem ? 0.118 : 0.126);
  torsoGroup.add(whiteChestStripe);

  const pocket = new THREE.Mesh(
    new RoundedBoxGeometry(isFem ? 0.30 : 0.34, 0.145, 0.06, 3, 0.024),
    pocketShadeMat
  );
  pocket.position.set(0, 0.115, isFem ? 0.155 : 0.162);
  torsoGroup.add(pocket);

  const zipperLine = new THREE.Mesh(
    new THREE.BoxGeometry(0.014, 0.42, 0.015),
    pocketShadeMat
  );
  zipperLine.position.set(0, 0.275, isFem ? 0.172 : 0.178);
  torsoGroup.add(zipperLine);

  for (const dx of [-0.045, 0.045]) {
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.16, 8), whiteTrimMat);
    cord.position.set(dx, 0.395, isFem ? 0.176 : 0.184);
    torsoGroup.add(cord);

    const aglet = new THREE.Mesh(new THREE.SphereGeometry(0.015, 8, 8), whiteTrimMat);
    aglet.position.set(dx, 0.315, isFem ? 0.176 : 0.184);
    torsoGroup.add(aglet);
  }

  const hoodCollar = new THREE.Mesh(
    new THREE.TorusGeometry(isFem ? 0.155 : 0.165, 0.064, 10, 18),
    jacketMat
  );
  hoodCollar.rotation.x = Math.PI / 2 - 0.16;
  hoodCollar.position.set(0, 0.515, -0.012);
  hoodCollar.castShadow = true;
  torsoGroup.add(hoodCollar);

  const backHood = new THREE.Mesh(
    new RoundedBoxGeometry(isFem ? 0.38 : 0.41, 0.22, 0.23, 4, 0.084),
    jacketMat
  );
  backHood.position.set(0, 0.44, -0.155);
  backHood.rotation.x = 0.36;
  backHood.castShadow = true;
  torsoGroup.add(backHood);

  // =========================================================================
  // PUFFY TWO-TONE HOODIE SLEEVES, WHITE CUFFS & SCULPTED HANDS
  // =========================================================================
  const shoulderX = isFem ? 0.278 : 0.316;
  const armThick = isFem ? 0.94 : 1.04;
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
      new RoundedBoxGeometry(0.102 * armThick, 0.11, 0.095 * armThick, 3, 0.036),
      skinMat
    );
    palm.position.set(0, -0.245, 0.008);
    palm.castShadow = true;
    forearmPivot.add(palm);

    const thumb = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.024, 0.038, 4, 8),
      skinMat
    );
    thumb.position.set(-side * 0.045, -0.23, 0.048);
    thumb.rotation.z = side * 0.55;
    thumb.rotation.x = 0.45;
    forearmPivot.add(thumb);

    return { shoulderPivot, forearmPivot };
  };

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);
  torsoGroup.add(leftArm.shoulderPivot, rightArm.shoulderPivot);

  // =========================================================================
  // HEAD, EXPRESSIVE FACE (MASCULINE VS FEMININE FEATURES) & LAYERED HAIR
  // =========================================================================
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.54, 0);
  torsoGroup.add(headGroup);

  const neck = new THREE.Mesh(
    new THREE.CylinderGeometry(isFem ? 0.088 : 0.104, isFem ? 0.102 : 0.12, 0.1, 12),
    skinMat
  );
  neck.position.set(0, 0.02, 0);
  headGroup.add(neck);

  // Masculine has squarer jawline (radius 0.108 vs soft 0.145)
  const headMesh = new THREE.Mesh(
    new RoundedBoxGeometry(
      isFem ? 0.49 : 0.515,
      isFem ? 0.435 : 0.425,
      0.465,
      5,
      isFem ? 0.145 : 0.108
    ),
    skinMat
  );
  headMesh.position.set(0, 0.24, 0.01);
  headMesh.castShadow = true;
  headMesh.receiveShadow = true;
  headGroup.add(headMesh);

  for (const ex of [isFem ? -0.25 : -0.264, isFem ? 0.25 : 0.264]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 10), skinMat);
    ear.scale.set(0.65, 1.05, 0.85);
    ear.position.set(ex, 0.215, 0.005);
    headGroup.add(ear);
  }

  for (const side of [-1, 1] as const) {
    const eye = new THREE.Mesh(
      new THREE.CapsuleGeometry(isFem ? 0.039 : 0.033, isFem ? 0.052 : 0.038, 6, 12),
      eyeDarkMat
    );
    eye.scale.set(1.0, 1.0, 0.45);
    eye.position.set(side * 0.1, 0.22, 0.232);
    headGroup.add(eye);

    const irisLower = new THREE.Mesh(
      new THREE.SphereGeometry(isFem ? 0.03 : 0.024, 10, 8),
      eyeAmberMat
    );
    irisLower.scale.set(1.0, 0.72, 0.42);
    irisLower.position.set(side * 0.1, 0.198, 0.238);
    headGroup.add(irisLower);

    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 8), whiteTrimMat);
    glint.scale.set(1, 1, 0.5);
    glint.position.set(side * 0.1 - 0.011, 0.244, 0.248);
    headGroup.add(glint);

    if (isFem) {
      // Subtle cheek blush + subtle outer upper lash accent for feminine build
      const cheek = new THREE.Mesh(new THREE.CircleGeometry(0.044, 14), blushMat);
      cheek.position.set(side * 0.148, 0.156, 0.242);
      headGroup.add(cheek);

      const lash = new THREE.Mesh(
        new RoundedBoxGeometry(0.035, 0.016, 0.02, 1, 0.005),
        eyeDarkMat
      );
      lash.position.set(side * 0.132, 0.256, 0.238);
      lash.rotation.z = side * 0.35;
      headGroup.add(lash);
    }

    // Thick, angled determined eyebrows on masculine; slightly thinner softer brows on feminine
    const brow = new THREE.Mesh(
      new RoundedBoxGeometry(isFem ? 0.094 : 0.108, isFem ? 0.023 : 0.034, 0.028, 2, 0.008),
      hairMat
    );
    brow.position.set(side * 0.104, isFem ? 0.302 : 0.288, 0.237);
    brow.rotation.z = side * (isFem ? -0.10 : -0.19);
    headGroup.add(brow);
  }

  const nose = new THREE.Mesh(new THREE.SphereGeometry(isFem ? 0.014 : 0.018, 8, 6), noseShadeMat);
  nose.scale.set(1.0, 0.75, 0.65);
  nose.position.set(0, 0.178, 0.243);
  headGroup.add(nose);

  if (isFem) {
    const mouth = new THREE.Mesh(
      new THREE.TorusGeometry(0.03, 0.0075, 6, 12, Math.PI * 0.55),
      mouthMat
    );
    mouth.position.set(0, 0.132, 0.238);
    mouth.rotation.z = Math.PI + Math.PI * 0.225;
    headGroup.add(mouth);
  } else {
    // Masculine confident flat/smirk mouth line
    const mouth = new THREE.Mesh(
      new RoundedBoxGeometry(0.068, 0.014, 0.014, 2, 0.005),
      mouthMat
    );
    mouth.position.set(0.004, 0.128, 0.24);
    mouth.rotation.z = 0.06;
    headGroup.add(mouth);
  }

  // =========================================================================
  // SCULPTED LAYERED HAIR (SPIKY ANIME BOY VS SWEPT + PONYTAIL)
  // =========================================================================
  const hairGeos = getHairGeometries();

  const hairCrown = new THREE.Mesh(new THREE.SphereGeometry(0.292, 18, 14), hairMat);
  hairCrown.scale.set(1.04, 0.74, 1.05);
  hairCrown.position.set(0, 0.355, -0.015);
  hairCrown.castShadow = true;
  headGroup.add(hairCrown);

  const hairBack = new THREE.Mesh(new THREE.SphereGeometry(0.278, 16, 12), hairMat);
  hairBack.scale.set(1.04, 0.94, 0.80);
  hairBack.position.set(0, 0.265, -0.088);
  hairBack.castShadow = true;
  headGroup.add(hairBack);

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
    napeTuft.scale.set(1.16, isFem ? 1.05 : 0.86, 1.0);
    napeTuft.castShadow = true;
    headGroup.add(napeTuft);
  }

  for (const side of [-1, 1] as const) {
    const temple = new THREE.Mesh(hairGeos.side, hairMat);
    temple.position.set(side * 0.252, 0.34, 0.08);
    temple.rotation.set(Math.PI + 0.12, 0, side * 0.16);
    temple.scale.set(1.12, isFem ? 1.24 : 1.02, 1.0);
    temple.castShadow = true;
    headGroup.add(temple);

    const cheekLock = new THREE.Mesh(hairGeos.side, hairMat);
    cheekLock.position.set(side * 0.236, 0.31, 0.162);
    cheekLock.rotation.set(Math.PI + 0.28, 0, side * 0.24);
    cheekLock.scale.set(0.98, isFem ? 1.15 : 0.86, 0.92);
    headGroup.add(cheekLock);
  }

  const frontBangs: [number, number, number, number, number, number, number][] = [
    [-0.17, 0.415, 0.175, Math.PI * 0.72, 0.24, 0.36, 1.05],
    [-0.085, 0.435, 0.20, Math.PI * 0.69, 0.10, 0.16, 1.12],
    [0.0, 0.44, 0.21, Math.PI * 0.67, -0.02, -0.06, 1.16],
    [0.085, 0.432, 0.20, Math.PI * 0.69, -0.12, -0.18, 1.10],
    [0.165, 0.415, 0.175, Math.PI * 0.72, -0.24, -0.36, 1.05],
  ];
  for (const [bx, by, bz, rx, ry, rz, sc] of frontBangs) {
    const bang = new THREE.Mesh(hairGeos.bang, hairMat);
    bang.position.set(bx, by, bz);
    bang.rotation.set(rx, ry, rz);
    bang.scale.setScalar(sc);
    bang.castShadow = true;
    headGroup.add(bang);
  }

  const crownTufts: [number, number, number, number, number, number, number][] = [
    [-0.02, 0.49, 0.03, -0.15, 0.1, 0.18, isFem ? 1.02 : 1.24],
    [0.095, 0.48, 0.04, -0.12, -0.1, -0.34, isFem ? 0.98 : 1.18],
    [-0.165, 0.44, -0.01, -0.22, 0.2, 0.70, isFem ? 0.92 : 1.12],
    [0.175, 0.44, -0.01, -0.22, -0.2, -0.70, isFem ? 0.92 : 1.12],
    [-0.215, 0.36, -0.06, -0.25, 0.1, 1.05, isFem ? 0.85 : 0.98],
    [0.215, 0.36, -0.06, -0.25, -0.1, -1.05, isFem ? 0.85 : 0.98],
    [0.0, 0.46, -0.13, -0.68, 0, 0.05, isFem ? 0.95 : 1.2],
    [-0.125, 0.42, -0.15, -0.78, 0.15, 0.50, isFem ? 0.9 : 1.05],
    [0.125, 0.42, -0.15, -0.78, -0.15, -0.50, isFem ? 0.9 : 1.05],
  ];
  for (const [sx, sy, sz, rx, ry, rz, sc] of crownTufts) {
    const tuft = new THREE.Mesh(sc > 1.1 ? hairGeos.wide : hairGeos.crown, hairMat);
    tuft.position.set(sx, sy, sz);
    tuft.rotation.set(rx, ry, rz);
    tuft.scale.setScalar(sc);
    tuft.castShadow = true;
    headGroup.add(tuft);
  }

  // Feminine style signature: high sporty ponytail with elastic tie!
  if (isFem) {
    const hairTie = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.018, 8, 14), jacketMat);
    hairTie.position.set(0, 0.36, -0.26);
    hairTie.rotation.x = 0.75;
    headGroup.add(hairTie);

    const ponytail = new THREE.Mesh(hairGeos.ponytail, hairMat);
    ponytail.position.set(0, 0.36, -0.27);
    ponytail.rotation.x = Math.PI - 0.52;
    ponytail.castShadow = true;
    headGroup.add(ponytail);
  }

  // Optional Headgear Overlay
  const hatAccentMat = new THREE.MeshStandardMaterial({
    color: params.isPlayer ? 0xfacc15 : 0x38bdf8,
    roughness: 0.45,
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
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.036, 8, 18, Math.PI), eyeDarkMat);
    band.position.set(0, 0.30, 0.01);
    headGroup.add(band);
    for (const hx of [-0.305, 0.305]) {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.085, 14), hatAccentMat);
      cup.rotation.z = Math.PI / 2;
      cup.position.set(hx, 0.22, 0.01);
      headGroup.add(cup);
    }
  }

  // Chaser / Seeker / Infected Overhead Beacon
  const badgeMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    emissive: 0xea580c,
    emissiveIntensity: 0.75,
    roughness: 0.2,
  });
  const chaserBadge = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), badgeMat);
  chaserBadge.position.set(0, 2.38, 0);
  chaserBadge.visible = false;
  root.add(chaserBadge);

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
    sprinting: false,
    crouching: false,
    speedRatio: 0,
    animTime: Math.random() * 10,
    lungeTimer: 0,
    thawTimer: 0,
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
    torsoGroup,
    headGroup,
    leftArmPivot: leftArm.shoulderPivot,
    leftForearmPivot: leftArm.forearmPivot,
    rightArmPivot: rightArm.shoulderPivot,
    rightForearmPivot: rightArm.forearmPivot,
    leftLegPivot: leftLeg.hipPivot,
    leftShinPivot: leftLeg.shinPivot,
    rightLegPivot: rightLeg.hipPivot,
    rightShinPivot: rightLeg.shinPivot,
    roleRing,
    iceGroup,
    thawRing,
    thawAura,
    disguiseGroup,
    jacketMaterial: jacketMat,
    sleeveAccentMaterial: sleeveAccentMat,
    shoeMaterial: shoeAccentMat,
    roleRingMaterial: roleRingMat,
    chaserBadge,
  };

  syncActorRoleVisuals(actor);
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

export function syncActorRoleVisuals(actor: CharacterActor): void {
  const roleColor = ROLE_COLORS[actor.role];
  actor.roleRingMaterial.color.setHex(roleColor);

  const isHunter = actor.role === 'chaser' || actor.role === 'seeker' || actor.role === 'infected';
  actor.chaserBadge.visible = isHunter && !actor.disguiseProp && !actor.id.startsWith('demo_');
  (actor.chaserBadge.material as THREE.MeshStandardMaterial).color.setHex(roleColor);
  (actor.chaserBadge.material as THREE.MeshStandardMaterial).emissive.setHex(roleColor);

  let activeColor: string | number = actor.color;
  if (actor.role === 'infected') activeColor = 0x65a30d;
  else if (actor.role === 'chaser' || actor.role === 'seeker') activeColor = roleColor;
  else if (actor.role === 'eliminated') activeColor = 0x475569;

  actor.jacketMaterial.color.set(activeColor);
  actor.shoeMaterial.color.set(activeColor);
  actor.sleeveAccentMaterial.color.copy(computeLightSleeveColor(activeColor));

  actor.root.visible = actor.role !== 'eliminated';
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
    actor.chaserBadge.rotation.y = globalTime * 3.2;
    actor.chaserBadge.position.y = 2.38 + Math.sin(globalTime * 4.5) * 0.1;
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
    actor.bodyPivot.position.set(shiver, 0, 0);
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
    return;
  }

  if (actor.lungeTimer > 0) {
    actor.lungeTimer = Math.max(0, actor.lungeTimer - dt);
  }

  if (actor.thawTimer > 0.45) {
    actor.bodyPivot.rotation.x = 0;
    actor.rightArmPivot.rotation.set(-2.35, 0, 0.35);
    actor.rightForearmPivot.rotation.x = -0.25;
    actor.leftArmPivot.rotation.set(0.15, 0, -0.32);
    actor.torsoGroup.rotation.set(-0.08, 0, 0);
    return;
  }

  const targetScaleY = actor.crouching ? 0.68 : 1.0;
  actor.bodyPivot.scale.y = THREE.MathUtils.damp(actor.bodyPivot.scale.y, targetScaleY, 14, dt);

  const horizSpeed = Math.hypot(actor.velocity.x, actor.velocity.z);
  actor.speedRatio = THREE.MathUtils.clamp(horizSpeed / 9.5, 0, 1.35);

  if (!actor.grounded) {
    if (actor.velocity.y < -3.0) {
      actor.bodyPivot.rotation.x = THREE.MathUtils.damp(actor.bodyPivot.rotation.x, -0.45, 10, dt);
      actor.leftArmPivot.rotation.set(-0.6, 0, -0.95);
      actor.rightArmPivot.rotation.set(-0.35, 0, 0.95);
      actor.leftForearmPivot.rotation.x = -0.45;
      actor.rightForearmPivot.rotation.x = -0.45;
      actor.leftLegPivot.rotation.x = -0.55;
      actor.rightLegPivot.rotation.x = 0.25;
      actor.leftShinPivot.rotation.x = 0.55;
      actor.rightShinPivot.rotation.x = 0.4;
      actor.torsoGroup.rotation.set(0.18, 0, 0.1);
    } else {
      actor.bodyPivot.rotation.x = THREE.MathUtils.damp(actor.bodyPivot.rotation.x, 0, 14, dt);
      actor.leftArmPivot.rotation.set(-1.3, 0, -0.35);
      actor.rightArmPivot.rotation.set(-0.7, 0, 0.35);
      actor.leftForearmPivot.rotation.x = -0.65;
      actor.rightForearmPivot.rotation.x = -0.75;
      actor.leftLegPivot.rotation.x = -0.92;
      actor.leftShinPivot.rotation.x = 1.25;
      actor.rightLegPivot.rotation.x = 0.28;
      actor.rightShinPivot.rotation.x = 0.38;
      actor.torsoGroup.rotation.set(0.14, 0, 0);
    }
    actor.bodyPivot.position.y = THREE.MathUtils.damp(actor.bodyPivot.position.y, 0, 14, dt);
    return;
  }

  actor.bodyPivot.rotation.x = THREE.MathUtils.damp(actor.bodyPivot.rotation.x, 0, 16, dt);

  if (actor.lungeTimer > 0) {
    actor.torsoGroup.rotation.set(0.42, -0.35, 0);
    actor.rightArmPivot.rotation.set(-1.55, 0, 0.22);
    actor.rightForearmPivot.rotation.x = -0.1;
    actor.leftArmPivot.rotation.set(0.85, 0, -0.28);
    actor.leftForearmPivot.rotation.x = -0.55;
    actor.leftLegPivot.rotation.x = -0.68;
    actor.rightLegPivot.rotation.x = 0.58;
    actor.leftShinPivot.rotation.x = 0.48;
    actor.rightShinPivot.rotation.x = 0.35;
    return;
  }

  if (actor.speedRatio > 0.08) {
    const freq = actor.sprinting ? 15.5 : actor.speedRatio > 0.55 ? 11.5 : 8.2;
    actor.animTime += dt * freq * Math.max(0.55, actor.speedRatio);
    const amp = actor.sprinting ? 1.05 : actor.speedRatio > 0.55 ? 0.78 : 0.46;
    const phase = actor.animTime;

    const legL = Math.sin(phase) * amp;
    const legR = Math.sin(phase + Math.PI) * amp;
    actor.leftLegPivot.rotation.x = legL;
    actor.rightLegPivot.rotation.x = legR;
    actor.leftShinPivot.rotation.x = Math.max(
      0.06,
      -Math.cos(phase) * (actor.sprinting ? 1.15 : 0.75) + 0.28
    );
    actor.rightShinPivot.rotation.x = Math.max(
      0.06,
      -Math.cos(phase + Math.PI) * (actor.sprinting ? 1.15 : 0.75) + 0.28
    );

    actor.leftArmPivot.rotation.set(-legL * 0.88, 0, -0.2);
    actor.rightArmPivot.rotation.set(-legR * 0.88, 0, 0.2);
    const elbowBend = actor.sprinting ? -1.25 : -0.82;
    actor.leftForearmPivot.rotation.x = elbowBend;
    actor.rightForearmPivot.rotation.x = elbowBend;

    const lean = actor.sprinting ? 0.32 : actor.speedRatio > 0.55 ? 0.16 : 0.06;
    actor.torsoGroup.rotation.set(
      THREE.MathUtils.damp(actor.torsoGroup.rotation.x, lean, 12, dt),
      Math.sin(phase) * 0.08,
      0
    );
    actor.headGroup.rotation.y = Math.sin(phase * 0.5) * 0.05;
    const bob = Math.abs(Math.cos(phase)) * (actor.sprinting ? 0.12 : 0.055);
    actor.bodyPivot.position.y = THREE.MathUtils.damp(actor.bodyPivot.position.y, bob, 18, dt);
  } else {
    actor.animTime += dt * 2.4;
    const breath = Math.sin(actor.animTime) * 0.02;
    actor.leftLegPivot.rotation.x = THREE.MathUtils.damp(actor.leftLegPivot.rotation.x, 0, 12, dt);
    actor.rightLegPivot.rotation.x = THREE.MathUtils.damp(actor.rightLegPivot.rotation.x, 0, 12, dt);
    actor.leftShinPivot.rotation.x = THREE.MathUtils.damp(actor.leftShinPivot.rotation.x, 0.04, 12, dt);
    actor.rightShinPivot.rotation.x = THREE.MathUtils.damp(actor.rightShinPivot.rotation.x, 0.04, 12, dt);

    actor.leftArmPivot.rotation.set(0.03, 0, -0.22 - breath * 0.5);
    actor.rightArmPivot.rotation.set(-0.03, 0, 0.22 + breath * 0.5);
    actor.leftForearmPivot.rotation.x = THREE.MathUtils.damp(actor.leftForearmPivot.rotation.x, -0.14, 12, dt);
    actor.rightForearmPivot.rotation.x = THREE.MathUtils.damp(actor.rightForearmPivot.rotation.x, -0.14, 12, dt);

    actor.torsoGroup.rotation.set(THREE.MathUtils.damp(actor.torsoGroup.rotation.x, 0, 12, dt), 0, 0);
    actor.headGroup.rotation.y = Math.sin(actor.animTime * 0.5) * 0.12;
    actor.bodyPivot.position.y = THREE.MathUtils.damp(actor.bodyPivot.position.y, Math.max(0, breath * 0.4), 10, dt);
  }
}
