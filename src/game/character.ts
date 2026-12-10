import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { ActorRole, HatStyle, PropType } from './types';
import { buildPropMesh } from './world';

export interface CharacterActor {
  id: string;
  name: string;
  isPlayer: boolean;
  isRemote?: boolean;
  color: string;
  hatStyle: HatStyle;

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
  const geo = new THREE.SphereGeometry(1, 12, 10);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);

    const t = THREE.MathUtils.clamp((vy + 1) * 0.5, 0, 1);
    const radialScale = Math.sqrt(Math.max(0.0001, 1 - vy * vy));
    const nx = vx / radialScale;
    const nz = vz / radialScale;

    // Plump lower-mid belly tapering cleanly to a soft sculpted anime tip
    const profile =
      Math.sin(Math.pow(t, 0.72) * Math.PI) * 0.92 +
      Math.pow(1 - t, 1.3) * 0.25;

    const px = nx * profile * halfWidth;
    const py = t * length;
    const pz = nz * profile * halfThickness + bend * t * t;

    pos.setXYZ(i, px, py, pz);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

// Shared cached tuft geometries for performance across all actors
let cachedBangTuftGeo: THREE.BufferGeometry | null = null;
let cachedCrownTuftGeo: THREE.BufferGeometry | null = null;
let cachedWideTuftGeo: THREE.BufferGeometry | null = null;
let cachedSideTuftGeo: THREE.BufferGeometry | null = null;

function getHairGeometries() {
  if (!cachedBangTuftGeo) {
    cachedBangTuftGeo = createHairTuftGeometry(0.072, 0.22, 0.042, 0.055);
    cachedCrownTuftGeo = createHairTuftGeometry(0.095, 0.26, 0.062, -0.065);
    cachedWideTuftGeo = createHairTuftGeometry(0.115, 0.29, 0.072, -0.05);
    cachedSideTuftGeo = createHairTuftGeometry(0.058, 0.19, 0.04, 0.03);
  }
  return {
    bang: cachedBangTuftGeo,
    crown: cachedCrownTuftGeo!,
    wide: cachedWideTuftGeo!,
    side: cachedSideTuftGeo!,
  };
}

export function createCharacterActor(params: {
  id: string;
  name: string;
  isPlayer: boolean;
  isRemote?: boolean;
  color: string;
  hatStyle: HatStyle;
  role: ActorRole;
  spawnPos: THREE.Vector3;
}): CharacterActor {
  const root = new THREE.Group();
  root.position.copy(params.spawnPos);

  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const jacketMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(params.color),
    roughness: 0.58,
    metalness: 0.03,
  });
  const whiteTrimMat = new THREE.MeshStandardMaterial({
    color: 0xf4f6f9,
    roughness: 0.48,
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
    roughness: 0.58,
    metalness: 0.01,
  });
  const blushMat = new THREE.MeshBasicMaterial({
    color: 0xf28b82,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: 0x452b23,
    roughness: 0.68,
    metalness: 0.03,
  });
  const eyeDarkMat = new THREE.MeshStandardMaterial({
    color: 0x1a1210,
    roughness: 0.14,
    metalness: 0.12,
  });
  const mouthMat = new THREE.MeshStandardMaterial({
    color: 0xb97156,
    roughness: 0.6,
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

  // Subtle Role ring on ground (hidden in menu showcase)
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
  // PELVIS & BAGGY TRACK PANTS WITH WHITE SIDE STRIPES + CHUNKY SNEAKERS
  // Hip height y = 0.72
  // =========================================================================
  const pelvis = new THREE.Mesh(
    new RoundedBoxGeometry(0.45, 0.18, 0.28, 3, 0.06),
    pantsMat
  );
  pelvis.position.set(0, 0.70, 0);
  pelvis.castShadow = true;
  bodyPivot.add(pelvis);

  const buildLeg = (side: -1 | 1) => {
    const hipPivot = new THREE.Group();
    hipPivot.position.set(side * 0.145, 0.68, 0);

    // Smooth hip joint
    const hipBall = new THREE.Mesh(new THREE.SphereGeometry(0.118, 12, 10), pantsMat);
    hipPivot.add(hipBall);

    // Baggy upper pant leg
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.112, 0.128, 0.27, 14), pantsMat);
    thigh.position.y = -0.135;
    thigh.castShadow = true;
    hipPivot.add(thigh);

    // Crisp white outer track stripe (upper)
    const stripeTop = new THREE.Mesh(
      new RoundedBoxGeometry(0.032, 0.26, 0.052, 2, 0.012),
      whiteTrimMat
    );
    stripeTop.position.set(side * 0.112, -0.135, 0);
    hipPivot.add(stripeTop);

    // Knee / Shin Pivot
    const shinPivot = new THREE.Group();
    shinPivot.position.set(0, -0.265, 0);
    hipPivot.add(shinPivot);

    const kneeBall = new THREE.Mesh(new THREE.SphereGeometry(0.122, 12, 10), pantsMat);
    shinPivot.add(kneeBall);

    // Flared baggy lower pant leg + subtle cuff fold
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.124, 0.136, 0.27, 14), pantsMat);
    shin.position.y = -0.135;
    shin.castShadow = true;
    shinPivot.add(shin);

    const pantCuff = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.025, 8, 14), pantsMat);
    pantCuff.rotation.x = Math.PI / 2;
    pantCuff.position.y = -0.265;
    shinPivot.add(pantCuff);

    // Crisp white outer track stripe (lower)
    const stripeBot = new THREE.Mesh(
      new RoundedBoxGeometry(0.032, 0.26, 0.052, 2, 0.012),
      whiteTrimMat
    );
    stripeBot.position.set(side * 0.122, -0.135, 0);
    shinPivot.add(stripeBot);

    // Chunky Stylized Sneaker (bottom sits right at y = -0.415 -> world y = 0.00)
    const shoeGroup = new THREE.Group();
    shoeGroup.position.set(0, -0.35, 0.045);
    shinPivot.add(shoeGroup);

    // Dark rubber outsole tread
    const outsole = new THREE.Mesh(
      new RoundedBoxGeometry(0.225, 0.024, 0.34, 2, 0.008),
      rubberSoleMat
    );
    outsole.position.set(0, -0.053, 0);
    shoeGroup.add(outsole);

    // Thick white sculpted midsole
    const midsole = new THREE.Mesh(
      new RoundedBoxGeometry(0.235, 0.064, 0.355, 3, 0.024),
      whiteTrimMat
    );
    midsole.position.set(0, -0.02, 0);
    midsole.castShadow = true;
    shoeGroup.add(midsole);

    // Colored sneaker upper + heel collar
    const shoeUpper = new THREE.Mesh(
      new RoundedBoxGeometry(0.205, 0.092, 0.26, 3, 0.032),
      shoeAccentMat
    );
    shoeUpper.position.set(0, 0.034, -0.025);
    shoeUpper.castShadow = true;
    shoeGroup.add(shoeUpper);

    // White rounded toe cap
    const toeCap = new THREE.Mesh(
      new RoundedBoxGeometry(0.195, 0.068, 0.13, 3, 0.03),
      whiteTrimMat
    );
    toeCap.position.set(0, 0.02, 0.115);
    shoeGroup.add(toeCap);

    // White tongue + 2 crisp laces
    const tongue = new THREE.Mesh(
      new RoundedBoxGeometry(0.13, 0.075, 0.06, 2, 0.02),
      whiteTrimMat
    );
    tongue.position.set(0, 0.07, 0.035);
    tongue.rotation.x = -0.32;
    shoeGroup.add(tongue);

    for (const lz of [0.05, 0.085]) {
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
  // TORSO: TWO-TONE COLOR-BLOCKED HOODIE (Matches Spec Turnaround!)
  // =========================================================================
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 0.72, 0);
  bodyPivot.add(torsoGroup);

  // Sculpted tapered main hoodie shell (jacketColor on back, shoulders, upper chest)
  const jacketBody = new THREE.Mesh(
    new RoundedBoxGeometry(0.49, 0.52, 0.31, 4, 0.095),
    jacketMat
  );
  jacketBody.position.set(0, 0.27, 0);
  jacketBody.castShadow = true;
  jacketBody.receiveShadow = true;
  torsoGroup.add(jacketBody);

  // Slightly flared bottom hem skirt of the hoodie (all around)
  const jacketHem = new THREE.Mesh(
    new RoundedBoxGeometry(0.51, 0.13, 0.325, 3, 0.055),
    jacketMat
  );
  jacketHem.position.set(0, 0.075, 0);
  jacketHem.castShadow = true;
  torsoGroup.add(jacketHem);

  // Color-blocked White Front Lower Belly Panel (matches Front & Side turnaround!)
  const whiteLowerFront = new THREE.Mesh(
    new RoundedBoxGeometry(0.42, 0.24, 0.11, 3, 0.042),
    whiteTrimMat
  );
  whiteLowerFront.position.set(0, 0.135, 0.118);
  whiteLowerFront.castShadow = true;
  torsoGroup.add(whiteLowerFront);

  // Crisp White Center Chest Bib / V-Stripe rising to the collar
  const whiteChestStripe = new THREE.Mesh(
    new RoundedBoxGeometry(0.18, 0.26, 0.09, 3, 0.036),
    whiteTrimMat
  );
  whiteChestStripe.position.set(0, 0.34, 0.122);
  torsoGroup.add(whiteChestStripe);

  // Rounded Kangaroo Pocket on Front
  const pocket = new THREE.Mesh(
    new RoundedBoxGeometry(0.32, 0.145, 0.06, 3, 0.025),
    pocketShadeMat
  );
  pocket.position.set(0, 0.105, 0.155);
  torsoGroup.add(pocket);

  // Subtle center zipper seam
  const zipperLine = new THREE.Mesh(
    new THREE.BoxGeometry(0.014, 0.41, 0.015),
    pocketShadeMat
  );
  zipperLine.position.set(0, 0.27, 0.172);
  torsoGroup.add(zipperLine);

  // Two hanging white drawstrings from collar
  for (const dx of [-0.045, 0.045]) {
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.16, 8), whiteTrimMat);
    cord.position.set(dx, 0.39, 0.178);
    torsoGroup.add(cord);

    const aglet = new THREE.Mesh(new THREE.SphereGeometry(0.015, 8, 8), whiteTrimMat);
    aglet.position.set(dx, 0.31, 0.178);
    torsoGroup.add(aglet);
  }

  // Thick Padded Hood Collar around Neck + Draped Back Hood (Back & Side view!)
  const hoodCollar = new THREE.Mesh(
    new THREE.TorusGeometry(0.155, 0.062, 10, 18),
    jacketMat
  );
  hoodCollar.rotation.x = Math.PI / 2 - 0.15;
  hoodCollar.position.set(0, 0.51, -0.01);
  hoodCollar.castShadow = true;
  torsoGroup.add(hoodCollar);

  const backHood = new THREE.Mesh(
    new RoundedBoxGeometry(0.38, 0.21, 0.22, 4, 0.085),
    jacketMat
  );
  backHood.position.set(0, 0.44, -0.15);
  backHood.rotation.x = 0.35;
  backHood.castShadow = true;
  torsoGroup.add(backHood);

  // =========================================================================
  // ARTICULATED PUFFY HOODIE SLEEVES, WHITE CUFFS & SCULPTED HANDS
  // =========================================================================
  const buildArm = (side: -1 | 1) => {
    const shoulderPivot = new THREE.Group();
    shoulderPivot.position.set(side * 0.295, 0.46, 0);

    // Puffy hoodie shoulder ball
    const shoulderCap = new THREE.Mesh(new THREE.SphereGeometry(0.105, 12, 10), jacketMat);
    shoulderCap.castShadow = true;
    shoulderPivot.add(shoulderCap);

    const upperArm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.088, 0.098, 0.21, 12),
      jacketMat
    );
    upperArm.position.y = -0.105;
    upperArm.castShadow = true;
    shoulderPivot.add(upperArm);

    const forearmPivot = new THREE.Group();
    forearmPivot.position.set(0, -0.205, 0);
    shoulderPivot.add(forearmPivot);

    const elbowBall = new THREE.Mesh(new THREE.SphereGeometry(0.096, 12, 10), jacketMat);
    forearmPivot.add(elbowBall);

    const lowerArm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.096, 0.084, 0.16, 12),
      jacketMat
    );
    lowerArm.position.y = -0.08;
    lowerArm.castShadow = true;
    forearmPivot.add(lowerArm);

    // Crisp White Ribbed Wrist Cuff
    const cuff = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.084, 0.052, 12),
      whiteTrimMat
    );
    cuff.position.y = -0.175;
    cuff.castShadow = true;
    forearmPivot.add(cuff);

    // Sculpted Stylized Hand (Palm + Thumb)
    const palm = new THREE.Mesh(
      new RoundedBoxGeometry(0.102, 0.11, 0.095, 3, 0.038),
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
  // CHIBI-ACTION ROUNDED HEAD, EXPRESSIVE FACE & LAYERED SPIKY ANIME HAIR
  // =========================================================================
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.54, 0);
  torsoGroup.add(headGroup);

  // Neck
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.11, 0.1, 12), skinMat);
  neck.position.set(0, 0.02, 0);
  headGroup.add(neck);

  // Softly Rounded Chibi-Action Head (Squircle cheeks & smooth jaw!)
  const headMesh = new THREE.Mesh(
    new RoundedBoxGeometry(0.50, 0.43, 0.46, 5, 0.135),
    skinMat
  );
  headMesh.position.set(0, 0.24, 0.01);
  headMesh.castShadow = true;
  headMesh.receiveShadow = true;
  headGroup.add(headMesh);

  // Soft Rounded Ears
  for (const ex of [-0.255, 0.255]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 10), skinMat);
    ear.scale.set(0.65, 1.05, 0.85);
    ear.position.set(ex, 0.215, 0.005);
    headGroup.add(ear);
  }

  // Expressive Vertical Pill Eyes + Crisp Specular Glints + Determined Brows
  for (const side of [-1, 1] as const) {
    const eye = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.048, 6, 12), eyeDarkMat);
    eye.scale.set(1.0, 1.0, 0.45);
    eye.position.set(side * 0.098, 0.22, 0.228);
    headGroup.add(eye);

    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 8), whiteTrimMat);
    glint.scale.set(1, 1, 0.5);
    glint.position.set(side * 0.098 - 0.012, 0.245, 0.242);
    headGroup.add(glint);

    // Subtle rosy cheek blush
    const cheek = new THREE.Mesh(new THREE.CircleGeometry(0.044, 14), blushMat);
    cheek.position.set(side * 0.145, 0.155, 0.236);
    headGroup.add(cheek);

    // Thick Determined Dark-Brown Eyebrows
    const brow = new THREE.Mesh(
      new RoundedBoxGeometry(0.098, 0.028, 0.026, 2, 0.01),
      hairMat
    );
    brow.position.set(side * 0.102, 0.296, 0.232);
    brow.rotation.z = side * -0.15;
    headGroup.add(brow);
  }

  // Confident Small Smile
  const mouth = new THREE.Mesh(
    new THREE.TorusGeometry(0.03, 0.0075, 6, 12, Math.PI * 0.55),
    mouthMat
  );
  mouth.position.set(0, 0.135, 0.234);
  mouth.rotation.z = Math.PI + Math.PI * 0.225;
  headGroup.add(mouth);

  // =========================================================================
  // SCULPTED LAYERED HAIR (Matches Front, Side, Back & Hero Silhouette!)
  // =========================================================================
  const hairGeos = getHairGeometries();

  // Voluminous rounded crown cap
  const hairCrown = new THREE.Mesh(new THREE.SphereGeometry(0.285, 18, 14), hairMat);
  hairCrown.scale.set(1.02, 0.72, 1.04);
  hairCrown.position.set(0, 0.355, -0.015);
  hairCrown.castShadow = true;
  headGroup.add(hairCrown);

  // Rounded back skull hair covering the back down to the nape
  const hairBack = new THREE.Mesh(new THREE.SphereGeometry(0.272, 16, 12), hairMat);
  hairBack.scale.set(1.03, 0.92, 0.78);
  hairBack.position.set(0, 0.265, -0.085);
  hairBack.castShadow = true;
  headGroup.add(hairBack);

  // Back hairline nape tufts (4 soft downward locks matching Back turnaround!)
  const napeSpecs: [number, number, number, number][] = [
    [-0.15, 0.17, -0.22, -0.18],
    [-0.05, 0.16, -0.24, -0.06],
    [0.06, 0.16, -0.24, 0.08],
    [0.16, 0.17, -0.22, 0.2],
  ];
  for (const [nx, ny, nz, rz] of napeSpecs) {
    const napeTuft = new THREE.Mesh(hairGeos.side, hairMat);
    napeTuft.position.set(nx, ny, nz);
    napeTuft.rotation.set(Math.PI - 0.25, 0, rz);
    napeTuft.scale.set(1.15, 0.85, 1.0);
    napeTuft.castShadow = true;
    headGroup.add(napeTuft);
  }

  // Temple / Sideburn locks framing the ears
  for (const side of [-1, 1] as const) {
    const temple = new THREE.Mesh(hairGeos.side, hairMat);
    temple.position.set(side * 0.245, 0.34, 0.08);
    temple.rotation.set(Math.PI + 0.12, 0, side * 0.16);
    temple.scale.set(1.1, 1.05, 1.0);
    temple.castShadow = true;
    headGroup.add(temple);

    const cheekLock = new THREE.Mesh(hairGeos.side, hairMat);
    cheekLock.position.set(side * 0.23, 0.31, 0.16);
    cheekLock.rotation.set(Math.PI + 0.28, 0, side * 0.25);
    cheekLock.scale.set(0.95, 0.9, 0.9);
    headGroup.add(cheekLock);
  }

  // Swept Layered Front Bangs (hovering cleanly right at eyebrow height)
  const frontBangs: [number, number, number, number, number, number, number][] = [
    [-0.15, 0.42, 0.18, Math.PI * 0.72, 0.22, 0.32, 1.05],
    [-0.055, 0.435, 0.20, Math.PI * 0.68, 0.05, 0.12, 1.1],
    [0.045, 0.435, 0.205, Math.PI * 0.68, -0.05, -0.14, 1.15],
    [0.145, 0.42, 0.18, Math.PI * 0.72, -0.22, -0.34, 1.05],
  ];
  for (const [bx, by, bz, rx, ry, rz, sc] of frontBangs) {
    const bang = new THREE.Mesh(hairGeos.bang, hairMat);
    bang.position.set(bx, by, bz);
    bang.rotation.set(rx, ry, rz);
    bang.scale.setScalar(sc);
    bang.castShadow = true;
    headGroup.add(bang);
  }

  // Crown & Messy Top Spikes (Wide sculpted tufts creating exact silhouette!)
  const crownTufts: [number, number, number, number, number, number, number][] = [
    [-0.02, 0.49, 0.03, -0.15, 0.1, 0.18, 1.18],   // Center-left hero crest
    [0.09, 0.48, 0.04, -0.12, -0.1, -0.32, 1.12],  // Center-right crest
    [-0.16, 0.44, -0.01, -0.22, 0.2, 0.68, 1.05],  // Left upper flare
    [0.17, 0.44, -0.01, -0.22, -0.2, -0.68, 1.05], // Right upper flare
    [-0.21, 0.36, -0.06, -0.25, 0.1, 1.02, 0.92],  // Left side mid tuft
    [0.21, 0.36, -0.06, -0.25, -0.1, -1.02, 0.92], // Right side mid tuft
    [0.0, 0.46, -0.13, -0.68, 0, 0.05, 1.15],      // Upper-back cowlick
    [-0.12, 0.42, -0.15, -0.78, 0.15, 0.48, 1.0],  // Left back-crown tuft
    [0.12, 0.42, -0.15, -0.78, -0.15, -0.48, 1.0], // Right back-crown tuft
  ];
  for (const [sx, sy, sz, rx, ry, rz, sc] of crownTufts) {
    const tuft = new THREE.Mesh(sc > 1.1 ? hairGeos.wide : hairGeos.crown, hairMat);
    tuft.position.set(sx, sy, sz);
    tuft.rotation.set(rx, ry, rz);
    tuft.scale.setScalar(sc);
    tuft.castShadow = true;
    headGroup.add(tuft);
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

  // Jagged Translucent Cyan Ice Crystal Group (Matches Spec Sheet "Frozen" Pose!)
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

  // Thaw Aura (Rising Glow Ring + Light Shards when rescued!)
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

  if (actor.role === 'infected') {
    actor.jacketMaterial.color.setHex(0x65a30d);
    actor.shoeMaterial.color.setHex(0x65a30d);
  } else if (actor.role === 'chaser' || actor.role === 'seeker') {
    actor.jacketMaterial.color.setHex(roleColor);
    actor.shoeMaterial.color.setHex(roleColor);
  } else if (actor.role === 'eliminated') {
    actor.jacketMaterial.color.setHex(0x475569);
    actor.shoeMaterial.color.setHex(0x475569);
  } else {
    actor.jacketMaterial.color.set(actor.color);
    actor.shoeMaterial.color.set(actor.color);
  }

  actor.root.visible = actor.role !== 'eliminated';
}

export function updateCharacterAnimation(actor: CharacterActor, dt: number, globalTime: number): void {
  actor.root.position.copy(actor.position);

  // Ice crystals & Thaw visuals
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

  // Rotation
  if (actor.disguiseProp && actor.propLocked) {
    actor.bodyPivot.rotation.y = actor.propLockedYaw;
    actor.disguiseGroup.rotation.y = actor.propLockedYaw;
  } else {
    actor.bodyPivot.rotation.y = actor.yaw;
    actor.disguiseGroup.rotation.y = actor.yaw;
  }

  // Frozen pose (spec sheet: upright tense pose inside ice crystals)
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

  // Thaw celebration wave (spec sheet "Thaw" thumbnail)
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

  // Airborne Jump vs Fall poses (matching spec sheet Jump & Fall!)
  if (!actor.grounded) {
    if (actor.velocity.y < -3.0) {
      // Fall pose: tilted back/sideways with arms & legs flailing!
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
      // Jump pose: tucked knee, arms lifting energetically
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

  // Tag lunge pose (leaning forward, right arm outstretched, matching "Tag" thumbnail)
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
    // Walk / Run / Sprint articulated cycle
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
    // Spec Sheet Idle Pose: relaxed A-frame arms, grounded feet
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
