import * as THREE from 'three';
import { PropType } from './types';
import {
  createBookshelfTexture,
  createBrickTexture,
  createChainLinkTexture,
  createChalkboardTexture,
  createChasersBannerTexture,
  createChasersSignTexture,
  createClockFaceTexture,
  createCourtTexture,
  createGrassTexture,
  createInteriorTileTexture,
  createPaverTexture,
  createSandTexture,
  createSchoolStuccoTexture,
  createWoodTexture,
} from './textures';

export interface AABBCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  minY: number;
  maxY: number;
  walkable?: boolean;
  blocksCamera?: boolean;
  label?: string;
}

export interface RampSurface {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  startY: number;
  endY: number;
  axis: 'x' | 'z';
  direction: 1 | -1;
}

export interface BouncePad {
  x: number;
  y: number;
  z: number;
  radius: number;
  boostY: number;
  ringMesh: THREE.Mesh;
}

export interface PropNode {
  id: string;
  type: PropType;
  label: string;
  x: number;
  y: number;
  z: number;
}

export interface MapRect {
  x: number;
  z: number;
  w: number;
  d: number;
  color: string;
  kind: 'building' | 'court' | 'paver' | 'playground' | 'cover';
}

export interface SchoolWorld {
  root: THREE.Group;
  arenaHalfSize: number;
  colliders: AABBCollider[];
  ramps: RampSurface[];
  bouncePads: BouncePad[];
  props: PropNode[];
  hidingSpots: THREE.Vector3[];
  spawnPoints: THREE.Vector3[];
  seekerSpawn: THREE.Vector3;
  cameraOccluders: THREE.Object3D[];
  stormRing: THREE.Mesh;
  stormField: THREE.Mesh;
  mapRects: MapRect[];
  disposables: { geometries: THREE.BufferGeometry[]; materials: THREE.Material[]; textures: THREE.Texture[] };
  getGroundHeightAt: (x: number, z: number, currentY: number) => number;
  resolveActorCollision: (pos: THREE.Vector3, radius: number, height: number) => void;
  update: (time: number) => void;
  dispose: () => void;
}

export const PROP_LABELS: Record<PropType, string> = {
  crate: 'Wooden Crate',
  cone: 'Traffic Cone',
  bin: 'Recycling Bin',
  bench: 'Park Bench',
  bush: 'Hedge Bush',
};

export function buildPropMesh(type: PropType, woodTex?: THREE.Texture): THREE.Group {
  const g = new THREE.Group();

  if (type === 'crate') {
    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0xd3914f,
      map: woodTex || null,
      roughness: 0.78,
      metalness: 0.04,
    });
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x995e2d,
      roughness: 0.85,
      metalness: 0.05,
    });
    const core = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.15, 1.15), bodyMat);
    core.position.y = 0.575;
    core.castShadow = true;
    core.receiveShadow = true;
    g.add(core);

    const trimH = new THREE.BoxGeometry(1.22, 0.14, 1.22);
    const topTrim = new THREE.Mesh(trimH, frameMat);
    topTrim.position.y = 1.09;
    topTrim.castShadow = true;
    g.add(topTrim);

    const botTrim = new THREE.Mesh(trimH, frameMat);
    botTrim.position.y = 0.07;
    g.add(botTrim);

    const brace = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.14, 0.16), frameMat);
    brace.position.set(0, 0.58, 0.54);
    brace.rotation.z = Math.PI / 4;
    g.add(brace);
  } else if (type === 'cone') {
    const baseMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.8, metalness: 0.1 });
    const orangeMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.42, metalness: 0.05 });
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3, metalness: 0.05 });

    const base = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.1, 0.78), baseMat);
    base.position.y = 0.05;
    base.castShadow = true;
    g.add(base);

    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.05, 16), orangeMat);
    cone.position.y = 0.6;
    cone.castShadow = true;
    g.add(cone);

    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.23, 0.22, 16), stripeMat);
    band.position.y = 0.64;
    g.add(band);
  } else if (type === 'bin') {
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.45, metalness: 0.15 });
    const lidMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.65, metalness: 0.2 });
    const accentMat = new THREE.MeshStandardMaterial({ color: 0x93c5fd, roughness: 0.35, metalness: 0.1 });

    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.38, 1.05, 14), bodyMat);
    body.position.y = 0.525;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.49, 0.49, 0.1, 14), lidMat);
    rim.position.y = 1.06;
    rim.castShadow = true;
    g.add(rim);

    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), lidMat);
    dome.position.y = 1.08;
    dome.castShadow = true;
    g.add(dome);

    const badge = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 0.06), accentMat);
    badge.position.set(0, 0.58, 0.42);
    g.add(badge);
  } else if (type === 'bench') {
    const woodMat = new THREE.MeshStandardMaterial({
      color: 0xc87d42,
      map: woodTex || null,
      roughness: 0.72,
      metalness: 0.05,
    });
    const metalMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.65 });

    const seat = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.12, 0.68), woodMat);
    seat.position.y = 0.52;
    seat.castShadow = true;
    seat.receiveShadow = true;
    g.add(seat);

    const back = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.44, 0.1), woodMat);
    back.position.set(0, 0.88, -0.29);
    back.rotation.x = -0.14;
    back.castShadow = true;
    g.add(back);

    for (const sx of [-0.82, 0.82]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.52, 0.56), metalMat);
      leg.position.set(sx, 0.26, 0);
      leg.castShadow = true;
      g.add(leg);

      const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.52, 0.1), metalMat);
      post.position.set(sx, 0.72, -0.28);
      g.add(post);
    }
  } else {
    // bush
    const leafMat1 = new THREE.MeshStandardMaterial({ color: 0x54b838, roughness: 0.85, metalness: 0.0 });
    const leafMat2 = new THREE.MeshStandardMaterial({ color: 0x76d444, roughness: 0.8, metalness: 0.0 });
    const blobs: [number, number, number, number, THREE.Material][] = [
      [0, 0.55, 0, 0.68, leafMat1],
      [-0.42, 0.45, 0.18, 0.48, leafMat2],
      [0.42, 0.44, -0.14, 0.5, leafMat2],
      [0.1, 0.82, 0.12, 0.44, leafMat2],
    ];
    for (const [bx, by, bz, r, mat] of blobs) {
      const m = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), mat);
      m.position.set(bx, by, bz);
      m.castShadow = true;
      m.receiveShadow = true;
      g.add(m);
    }
  }

  return g;
}

export function createSchoolWorld(anisotropy: number): SchoolWorld {
  const root = new THREE.Group();
  const arenaHalfSize = 42;
  const colliders: AABBCollider[] = [];
  const ramps: RampSurface[] = [];
  const bouncePads: BouncePad[] = [];
  const props: PropNode[] = [];
  const hidingSpots: THREE.Vector3[] = [];
  const cameraOccluders: THREE.Object3D[] = [];
  const mapRects: MapRect[] = [];

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // Procedural Textures
  const grassTex = createGrassTexture(anisotropy);
  const sandTex = createSandTexture(anisotropy);
  const paverTex = createPaverTexture(anisotropy);
  const courtTex = createCourtTexture(anisotropy);
  const brickTex = createBrickTexture(anisotropy);
  const stuccoTex = createSchoolStuccoTexture(anisotropy);
  const woodTex = createWoodTexture(anisotropy);
  const signTex = createChasersSignTexture(anisotropy);
  const bannerTex = createChasersBannerTexture(anisotropy);
  const clockTex = createClockFaceTexture(anisotropy);
  const chainTex = createChainLinkTexture(anisotropy);
  const tileTex = createInteriorTileTexture(anisotropy);
  const bookshelfTex = createBookshelfTexture(anisotropy);
  const chalkboardTex = createChalkboardTexture(anisotropy);
  textures.push(
    grassTex,
    sandTex,
    paverTex,
    courtTex,
    brickTex,
    stuccoTex,
    woodTex,
    signTex,
    bannerTex,
    clockTex,
    chainTex,
    tileTex,
    bookshelfTex,
    chalkboardTex
  );

  const addBoxCollider = (
    cx: number,
    cy: number,
    cz: number,
    w: number,
    h: number,
    d: number,
    walkable = false,
    blocksCamera = true,
    label?: string
  ) => {
    colliders.push({
      minX: cx - w / 2,
      maxX: cx + w / 2,
      minY: cy - h / 2,
      maxY: cy + h / 2,
      minZ: cz - d / 2,
      maxZ: cz + d / 2,
      walkable,
      blocksCamera,
      label,
    });
  };

  // 0. Sunlit Sky Dome, Drifting Clouds & Distant Stylized City Skyline
  const skyGeo = trackGeo(new THREE.SphereGeometry(210, 24, 16));
  const skyMat = trackMat(
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color(0x2d8cff) },
        midColor: { value: new THREE.Color(0x91d5ff) },
        bottomColor: { value: new THREE.Color(0xffe9c9) },
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 midColor;
        uniform vec3 bottomColor;
        varying vec3 vWorldPos;
        void main() {
          float h = normalize(vWorldPos).y;
          vec3 col = mix(bottomColor, midColor, smoothstep(-0.04, 0.24, h));
          col = mix(col, topColor, smoothstep(0.24, 0.78, h));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    })
  );
  root.add(new THREE.Mesh(skyGeo, skyMat));

  const cloudGroup = new THREE.Group();
  const cloudMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.9,
      metalness: 0.0,
      emissive: 0xfff7ed,
      emissiveIntensity: 0.28,
    })
  );
  const cloudPuffGeo = trackGeo(new THREE.DodecahedronGeometry(3.6, 1));
  for (let c = 0; c < 14; c++) {
    const cg = new THREE.Group();
    const angle = (c / 14) * Math.PI * 2;
    const dist = 76 + (c % 3) * 20;
    cg.position.set(Math.cos(angle) * dist, 30 + (c % 4) * 5, Math.sin(angle) * dist);
    for (let p = 0; p < 3; p++) {
      const puff = new THREE.Mesh(cloudPuffGeo, cloudMat);
      puff.position.set((p - 1) * 3.4, p === 1 ? 1.2 : 0, (p % 2) * 0.9);
      puff.scale.set(1.25, 0.65, 0.95);
      cg.add(puff);
    }
    cloudGroup.add(cg);
  }
  root.add(cloudGroup);

  // Distant Stylized City Skyline beyond the campus trees
  const skylineMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x8ea9d9,
      roughness: 0.85,
      metalness: 0.05,
    })
  );
  const skylineWinMat = trackMat(
    new THREE.MeshBasicMaterial({ color: 0xcbe2ff })
  );
  const towerGeo = trackGeo(new THREE.BoxGeometry(1, 1, 1));
  for (let i = 0; i < 28; i++) {
    const angle = (i / 28) * Math.PI * 2 + 0.08;
    const dist = 104 + (i % 4) * 10;
    const w = 7 + (i % 3) * 3.5;
    const h = 16 + ((i * 7) % 22);
    const d = 7 + ((i + 1) % 3) * 3;
    const bx = Math.cos(angle) * dist;
    const bz = Math.sin(angle) * dist;
    const bldg = new THREE.Mesh(towerGeo, skylineMat);
    bldg.position.set(bx, h / 2 - 1, bz);
    bldg.scale.set(w, h, d);
    bldg.lookAt(0, h / 2 - 1, 0);
    root.add(bldg);

    const roofBand = new THREE.Mesh(towerGeo, skylineWinMat);
    roofBand.position.set(bx, h - 2.2, bz);
    roofBand.scale.set(w * 0.72, 1.1, d * 1.02);
    roofBand.lookAt(0, h - 2.2, 0);
    root.add(roofBand);
  }

  // 1. Extended Ground + Courtyard Plaza + Sand Pit + Basketball Court
  const outerGroundMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x67c74a,
      map: grassTex,
      roughness: 0.88,
      metalness: 0.0,
    })
  );
  const outerGround = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(360, 360)), outerGroundMat);
  outerGround.rotation.x = -Math.PI / 2;
  outerGround.receiveShadow = true;
  root.add(outerGround);

  // Rolling horizon hills
  const hillMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x57b83e, roughness: 0.94 }));
  const hillGeo = trackGeo(new THREE.SphereGeometry(28, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2));
  for (let h = 0; h < 10; h++) {
    const a = (h / 10) * Math.PI * 2 + 0.2;
    const dist = 92 + (h % 3) * 14;
    const hill = new THREE.Mesh(hillGeo, hillMat);
    hill.position.set(Math.cos(a) * dist, -0.8, Math.sin(a) * dist);
    hill.scale.set(1.7, 0.42 + (h % 3) * 0.14, 1.3);
    root.add(hill);
  }

  // Warm Peach-Sandstone Cobblestone Courtyard Plaza (Center & Foreground)
  const plazaMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf4cfb5,
      map: paverTex,
      roughness: 0.84,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const mainPlaza = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(34, 0.08, 48)), plazaMat);
  mainPlaza.position.set(0, 0.04, 5);
  mainPlaza.receiveShadow = true;
  root.add(mainPlaza);
  mapRects.push({ x: 0, z: 5, w: 34, d: 48, color: '#e9bf9e', kind: 'paver' });

  // Upper Promenade linking School Front Steps to Playground & Court
  const promenade = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(74, 0.08, 11)), plazaMat);
  promenade.position.set(0, 0.04, -17.5);
  promenade.receiveShadow = true;
  root.add(promenade);
  mapRects.push({ x: 0, z: -17.5, w: 74, d: 11, color: '#e9bf9e', kind: 'paver' });

  // Southern Foreground Plaza
  const southPlaza = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(68, 0.08, 16)), plazaMat);
  southPlaza.position.set(0, 0.04, 29);
  southPlaza.receiveShadow = true;
  root.add(southPlaza);

  // Playground Golden Sand Pit (West)
  const sandMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf6c373,
      map: sandTex,
      roughness: 0.92,
      metalness: 0.0,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const sandPit = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(19, 0.08, 22)), sandMat);
  sandPit.position.set(-25.5, 0.04, 2);
  sandPit.receiveShadow = true;
  root.add(sandPit);
  mapRects.push({ x: -25.5, z: 2, w: 19, d: 22, color: '#f3ba6b', kind: 'playground' });

  // Curbed border around Sand Pit
  const curbMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.65 }));
  const sandCurbN = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(19.4, 0.18, 0.4)), curbMat);
  sandCurbN.position.set(-25.5, 0.09, -9);
  const sandCurbS = sandCurbN.clone();
  sandCurbS.position.set(-25.5, 0.09, 13);
  root.add(sandCurbN, sandCurbS);

  // Terracotta Basketball Court (East)
  const courtMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: courtTex,
      roughness: 0.72,
      metalness: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const court = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(15.5, 0.09, 21.5)), courtMat);
  court.position.set(24.5, 0.045, 3.5);
  court.receiveShadow = true;
  root.add(court);
  mapRects.push({ x: 24.5, z: 3.5, w: 15.5, d: 21.5, color: '#df6854', kind: 'court' });

  // =========================================================================
  // 2. THE SCHOOL BUILDING (Enterable Classrooms, Library, Lobby, Cafeteria!)
  // North side: x = -25..+25, z = -36..-23.5
  // Ground floor deck at y = 0.6, Ceiling underside at y = 5.0, Upper story to y = 9.2
  // =========================================================================
  const buildMainSchool = () => {
    const school = new THREE.Group();
    const stuccoMat = trackMat(new THREE.MeshStandardMaterial({ map: stuccoTex, roughness: 0.82, metalness: 0.02 }));
    const coralTrimMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xeb6a49, roughness: 0.62, metalness: 0.05 }));
    const slateTrimMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.58, metalness: 0.18 }));
    const creamTrimMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf8f1e7, roughness: 0.6 }));
    const glassMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x60a5fa,
        roughness: 0.14,
        metalness: 0.4,
        emissive: 0x1d4ed8,
        emissiveIntensity: 0.25,
      })
    );
    const tileMat = trackMat(new THREE.MeshStandardMaterial({ map: tileTex, roughness: 0.6, metalness: 0.04 }));
    const signMat = trackMat(new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.4 }));
    const bannerMat = trackMat(new THREE.MeshStandardMaterial({ map: bannerTex, roughness: 0.6, side: THREE.DoubleSide }));
    const clockMat = trackMat(new THREE.MeshStandardMaterial({ map: clockTex, roughness: 0.35 }));
    const lockerMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.45, metalness: 0.25 }));
    const woodDeskMat = trackMat(new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.72 }));
    const shelfMat = trackMat(new THREE.MeshStandardMaterial({ map: bookshelfTex, roughness: 0.75 }));
    const chalkMat = trackMat(new THREE.MeshStandardMaterial({ map: chalkboardTex, roughness: 0.65 }));

    // Walkable Ground-Floor Plinth (y = 0 .. 0.6)
    const plinth = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(50, 0.6, 13)), slateTrimMat);
    plinth.position.set(0, 0.3, -29.8);
    plinth.receiveShadow = true;
    school.add(plinth);
    addBoxCollider(0, 0.3, -29.8, 50, 0.6, 13, true, false, 'School Floor');

    // Interior Checkered Tile Floor (y = 0.61)
    const interiorFloor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(49.2, 0.04, 12.2)), tileMat);
    interiorFloor.position.set(0, 0.61, -29.8);
    interiorFloor.receiveShadow = true;
    school.add(interiorFloor);

    // 3 Walkable Entrance Staircase Ramps (Center Lobby, West Classrooms, East Cafeteria)
    const stepConfigs: [number, number, number][] = [
      [0, -21.8, 7.0],     // Center grand staircase
      [-16.2, -21.8, 4.0], // West Classroom entrance ramp
      [16.2, -21.8, 4.0],  // East Cafeteria entrance ramp
    ];
    for (const [sx, sz, sw] of stepConfigs) {
      const rampGeo = trackGeo(new THREE.BoxGeometry(sw, 0.2, 3.2));
      const rampMesh = new THREE.Mesh(rampGeo, slateTrimMat);
      rampMesh.position.set(sx, 0.26, sz);
      rampMesh.rotation.x = 0.19;
      rampMesh.receiveShadow = true;
      school.add(rampMesh);

      // Decorative stepped risers visual
      for (let st = 0; st < 4; st++) {
        const step = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(sw, 0.15, 0.75)), creamTrimMat);
        step.position.set(sx, 0.075 + st * 0.145, -20.6 - st * 0.72);
        step.receiveShadow = true;
        school.add(step);
      }

      ramps.push({
        minX: sx - sw / 2,
        maxX: sx + sw / 2,
        minZ: -23.35,
        maxZ: -20.2,
        startY: 0.6,
        endY: 0,
        axis: 'z',
        direction: 1,
      });
    }

    // Back exit stairs at Lobby Back Door (x = 0, z = -36.5)
    const backRamp = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.4, 0.2, 2.8)), slateTrimMat);
    backRamp.position.set(0, 0.26, -37.2);
    backRamp.rotation.x = -0.22;
    school.add(backRamp);
    ramps.push({
      minX: -2.2,
      maxX: 2.2,
      minZ: -38.5,
      maxZ: -36.0,
      startY: 0,
      endY: 0.6,
      axis: 'z',
      direction: 1,
    });

    // Helper for ground-floor exterior/interior walls (height 4.4m from y=0.6 to y=5.0)
    const addWallSegment = (cx: number, cz: number, w: number, d: number, h = 4.4, yBase = 0.6) => {
      const m = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), stuccoMat);
      m.position.set(cx, yBase + h / 2, cz);
      m.castShadow = true;
      m.receiveShadow = true;
      school.add(m);
      cameraOccluders.push(m);
      addBoxCollider(cx, yBase + h / 2, cz, w, h, d, false, true, 'School Wall');
    };

    // Front South Wall (z = -23.8) with 3 wide open doorways:
    // West door (-18..-14.4), Center grand doors (-2.6..+2.6), East Cafeteria door (+14.4..+18)
    addWallSegment(-21.5, -23.8, 7.0, 0.7);
    addWallSegment(-8.5, -23.8, 11.8, 0.7);
    addWallSegment(8.5, -23.8, 11.8, 0.7);
    addWallSegment(21.5, -23.8, 7.0, 0.7);
    // Transoms above doorways (visual lintels)
    for (const [tx, tw] of [[-16.2, 3.6], [0, 5.2], [16.2, 3.6]] as [number, number][]) {
      const lintel = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(tw, 1.3, 0.72)), stuccoMat);
      lintel.position.set(tx, 4.35, -23.8);
      school.add(lintel);
      cameraOccluders.push(lintel);
    }

    // Back North Wall (z = -35.8) with Center Lobby Back Exit (-2.2..+2.2)
    addWallSegment(-13.6, -35.8, 22.8, 0.7);
    addWallSegment(13.6, -35.8, 22.8, 0.7);
    const backLintel = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.4, 1.3, 0.72)), stuccoMat);
    backLintel.position.set(0, 4.35, -35.8);
    school.add(backLintel);

    // West & East End Walls
    addWallSegment(-24.65, -29.8, 0.7, 12.0);
    addWallSegment(24.65, -29.8, 0.7, 12.0);

    // Interior Dividing Walls (Lobby <-> Library/Classrooms at x=-7.2, Lobby <-> Cafeteria at x=+7.2)
    // Wide 4.0m central archways at z = -31.8 .. -27.8
    addWallSegment(-7.2, -25.6, 0.55, 3.6);
    addWallSegment(-7.2, -34.0, 0.55, 3.6);
    addWallSegment(7.2, -25.6, 0.55, 3.6);
    addWallSegment(7.2, -34.0, 0.55, 3.6);

    // Second Story & Upper Facade (y = 5.0 .. 9.0, solid roof/upper block)
    const ceilingSlab = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(50.8, 0.45, 13.4)), coralTrimMat);
    ceilingSlab.position.set(0, 5.2, -29.8);
    ceilingSlab.castShadow = true;
    school.add(ceilingSlab);
    cameraOccluders.push(ceilingSlab);

    // Central Upper Hall + Flanking Wings (matches tiered silhouette in Chasers__The_School_Map!)
    const upperCenter = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(16.4, 4.2, 12.6)), stuccoMat);
    upperCenter.position.set(0, 7.3, -29.8);
    upperCenter.castShadow = true;
    upperCenter.receiveShadow = true;
    school.add(upperCenter);

    const upperCenterCornice = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(17.2, 0.55, 13.4)), coralTrimMat);
    upperCenterCornice.position.set(0, 9.6, -29.8);
    upperCenterCornice.castShadow = true;
    school.add(upperCenterCornice);

    for (const side of [-1, 1]) {
      const wingUpper = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(16.8, 3.4, 12.0)), stuccoMat);
      wingUpper.position.set(side * 16.6, 6.9, -29.8);
      wingUpper.castShadow = true;
      school.add(wingUpper);

      const wingCornice = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(17.4, 0.5, 12.6)), coralTrimMat);
      wingCornice.position.set(side * 16.6, 8.8, -29.8);
      wingCornice.castShadow = true;
      school.add(wingCornice);
    }

    // Grand Central Clock Tower (y = 9.8 .. 14.2)
    const tower = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.2, 3.6, 4.8)), stuccoMat);
    tower.position.set(0, 11.4, -27.2);
    tower.castShadow = true;
    school.add(tower);

    const towerCap = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.8, 0.65, 5.4)), coralTrimMat);
    towerCap.position.set(0, 13.5, -27.2);
    towerCap.castShadow = true;
    school.add(towerCap);

    const clockRim = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.42, 1.42, 0.24, 24)), slateTrimMat);
    clockRim.rotation.x = Math.PI / 2;
    clockRim.position.set(0, 11.55, -24.75);
    school.add(clockRim);

    const clockFace = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.28, 1.28, 0.26, 24)), clockMat);
    clockFace.rotation.x = Math.PI / 2;
    clockFace.position.set(0, 11.55, -24.74);
    school.add(clockFace);

    // Front Entrance Portico, CHASERS Sign & Royal Blue Crown Banners
    const portico = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(7.6, 0.7, 2.8)), slateTrimMat);
    portico.position.set(0, 4.55, -22.8);
    portico.castShadow = true;
    school.add(portico);

    const signBoard = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.6, 1.1, 0.22)), signMat);
    signBoard.position.set(0, 4.55, -21.35);
    school.add(signBoard);

    for (const bx of [-4.9, 4.9]) {
      const banner = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.45, 2.9)), bannerMat);
      banner.position.set(bx, 5.9, -23.38);
      school.add(banner);
    }

    // Blue-Framed Exterior Windows along Ground & Second Floor
    const windowXs = [-21.5, -18.5, -11.5, -8.5, 8.5, 11.5, 18.5, 21.5];
    for (const wx of windowXs) {
      // Second floor windows
      const w2 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.0, 1.65, 0.16)), glassMat);
      w2.position.set(wx, 7.0, -23.75);
      school.add(w2);
      const f2 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.22, 1.85, 0.1)), coralTrimMat);
      f2.position.set(wx, 7.0, -23.8);
      school.add(f2);
    }
    // Center 2nd floor tall glass bay
    const centerGlass = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.6, 2.4, 0.18)), glassMat);
    centerGlass.position.set(0, 7.3, -23.45);
    school.add(centerGlass);

    // Ground floor exterior windows (between doorways)
    for (const wx of [-21.5, -11.2, -5.0, 5.0, 11.2, 21.5]) {
      const w1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.2, 1.9, 0.16)), glassMat);
      w1.position.set(wx, 2.8, -23.4);
      school.add(w1);
      const f1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.42, 2.1, 0.1)), coralTrimMat);
      f1.position.set(wx, 2.8, -23.45);
      school.add(f1);
    }

    // East Wing Coral-Red & Blue Porch Awning (Cafeteria Exterior Porch!)
    const awning = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(10.5, 0.24, 3.2)), coralTrimMat);
    awning.position.set(16.2, 3.85, -22.2);
    awning.rotation.x = 0.18;
    awning.castShadow = true;
    school.add(awning);
    for (const px of [11.5, 20.9]) {
      const post = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.12, 0.12, 3.8, 8)), slateTrimMat);
      post.position.set(px, 1.9, -20.8);
      post.castShadow = true;
      school.add(post);
      addBoxCollider(px, 1.9, -20.8, 0.4, 3.8, 0.4, false, false);
    }

    // --- INTERIOR PROPS: Lobby Lockers, Classrooms Desks, Library Shelves, Cafeteria Tables ---
    // 1. Lobby Lockers
    for (const lx of [-5.2, -4.0, 4.0, 5.2]) {
      const locker = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.95, 2.2, 0.7)), lockerMat);
      locker.position.set(lx, 1.7, -34.9);
      locker.castShadow = true;
      school.add(locker);
      addBoxCollider(lx, 1.7, -34.9, 0.95, 2.2, 0.7, false, false);
    }

    // 2. Classrooms (West Half: x = -24..-16)
    const chalkboard = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.4, 1.8, 0.15)), chalkMat);
    chalkboard.position.set(-20, 2.4, -35.3);
    school.add(chalkboard);

    const teacherDesk = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.2, 0.85, 1.0)), woodDeskMat);
    teacherDesk.position.set(-20, 1.02, -33.2);
    teacherDesk.castShadow = true;
    school.add(teacherDesk);
    addBoxCollider(-20, 1.02, -33.2, 2.2, 0.85, 1.0, true, false);

    for (const dx of [-22.2, -17.8]) {
      for (const dz of [-30.2, -27.2]) {
        const desk = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.3, 0.72, 0.85)), woodDeskMat);
        desk.position.set(dx, 0.96, dz);
        desk.castShadow = true;
        school.add(desk);
        addBoxCollider(dx, 0.96, dz, 1.3, 0.72, 0.85, true, false);
      }
    }

    // 3. Library (West-Center: x = -14.2..-8.4)
    for (const sx of [-13.6, -10.8]) {
      const shelf = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.75, 2.5, 4.0)), shelfMat);
      shelf.position.set(sx, 1.85, -31.8);
      shelf.castShadow = true;
      school.add(shelf);
      addBoxCollider(sx, 1.85, -31.8, 0.75, 2.5, 4.0, false, true);
    }
    const libTable = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.4, 0.8, 1.4)), woodDeskMat);
    libTable.position.set(-11.4, 1.0, -26.8);
    libTable.castShadow = true;
    school.add(libTable);
    addBoxCollider(-11.4, 1.0, -26.8, 2.4, 0.8, 1.4, true, false);

    // 4. Cafeteria (East Wing: x = +8.5..+23.5)
    const counter = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(7.2, 1.05, 1.1)), slateTrimMat);
    counter.position.set(16.0, 1.12, -34.2);
    counter.castShadow = true;
    school.add(counter);
    addBoxCollider(16.0, 1.12, -34.2, 7.2, 1.05, 1.1, true, false);

    for (const tx of [12.0, 20.0]) {
      for (const tz of [-30.8, -27.2]) {
        const cTable = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.2, 0.78, 1.35)), woodDeskMat);
        cTable.position.set(tx, 0.99, tz);
        cTable.castShadow = true;
        school.add(cTable);
        addBoxCollider(tx, 0.99, tz, 3.2, 0.78, 1.35, true, false);
      }
    }

    mapRects.push({ x: 0, z: -29.8, w: 50, d: 13, color: '#e4a787', kind: 'building' });
    root.add(school);
  };
  buildMainSchool();

  // =========================================================================
  // 3. CENTRAL OCTAGONAL FOUNTAIN, HEDGES & PLAZA BENCHES
  // =========================================================================
  const fountainWaterStreams: THREE.Mesh[] = [];
  const buildCourtyardFountain = () => {
    const fg = new THREE.Group();
    fg.position.set(0, 0, -4);

    const stoneMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.55, metalness: 0.05 }));
    const waterMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x22d3ee,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.35,
        roughness: 0.12,
        metalness: 0.15,
      })
    );
    const sprayMat = trackMat(
      new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.75 })
    );
    const hedgeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x6ac736, roughness: 0.85 }));

    // Outer octagonal basin rim
    const basinOuter = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(3.6, 3.85, 0.72, 8)), stoneMat);
    basinOuter.position.y = 0.36;
    basinOuter.castShadow = true;
    basinOuter.receiveShadow = true;
    fg.add(basinOuter);
    addBoxCollider(0, 0.36, -4, 6.4, 0.72, 6.4, true, false, 'Fountain Rim');

    // Glowing cyan water surface
    const pool = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(3.15, 3.15, 0.62, 8)), waterMat);
    pool.position.y = 0.38;
    fg.add(pool);

    // Center tiered pedestal & upper basin
    const col1 = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.62, 0.88, 1.65, 10)), stoneMat);
    col1.position.y = 1.25;
    col1.castShadow = true;
    fg.add(col1);

    const bowl1 = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.7, 0.8, 0.42, 8)), stoneMat);
    bowl1.position.y = 2.05;
    bowl1.castShadow = true;
    fg.add(bowl1);

    const col2 = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.32, 0.45, 1.1, 10)), stoneMat);
    col2.position.y = 2.65;
    fg.add(col2);

    const finial = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.42, 12, 10)), stoneMat);
    finial.position.y = 3.32;
    fg.add(finial);

    // Animated water arcs / fountain spray puffs
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const jet = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.18, 8, 8)), sprayMat);
      jet.position.set(Math.cos(a) * 1.15, 2.4, Math.sin(a) * 1.15);
      jet.userData = { angle: a, phase: i * 1.05 };
      fg.add(jet);
      fountainWaterStreams.push(jet);
    }
    addBoxCollider(0, 1.8, -4, 1.8, 3.6, 1.8, false, true);

    // 4 Diagonal Trimmed Hedge Planters + 4 Wooden Benches facing the Fountain
    for (let i = 0; i < 4; i++) {
      const angle = (i * Math.PI) / 2 + Math.PI / 4;
      const hx = Math.cos(angle) * 5.2;
      const hz = Math.sin(angle) * 5.2;
      const hedge = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.6, 0.72, 0.95)), hedgeMat);
      hedge.position.set(hx, 0.36, hz);
      hedge.rotation.y = -angle + Math.PI / 2;
      hedge.castShadow = true;
      hedge.receiveShadow = true;
      fg.add(hedge);

      const bench = buildPropMesh('bench', woodTex);
      bench.position.set(Math.cos(angle) * 6.45, 0, Math.sin(angle) * 6.45);
      bench.rotation.y = -angle - Math.PI / 2;
      fg.add(bench);
      addBoxCollider(Math.cos(angle) * 6.45, 0.5, -4 + Math.sin(angle) * 6.45, 1.9, 1.0, 1.9, true, false);
    }

    mapRects.push({ x: 0, z: -4, w: 7.5, d: 7.5, color: '#38bdf8', kind: 'cover' });
    root.add(fg);
  };
  buildCourtyardFountain();

  // Trimmed Lawn Planters & Lime-Green Hedges framing the Courtyard
  const hedgeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x70cf38, roughness: 0.84 }));
  const lawnPlanterMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x5ab838, roughness: 0.9 }));
  const planterSpecs: [number, number, number, number, number][] = [
    [-11.5, -11.5, 4.4, 1.1, 1.4],
    [11.5, -11.5, 4.4, 1.1, 1.4],
    [-11.5, 4.0, 1.5, 1.1, 5.2],
    [11.5, 4.0, 1.5, 1.1, 5.2],
    [-11.5, 15.5, 4.6, 1.1, 1.4],
    [11.5, 15.5, 4.6, 1.1, 1.4],
  ];
  for (const [px, pz, pw, ph, pd] of planterSpecs) {
    const curb = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(pw + 0.4, 0.24, pd + 0.4)), curbMat);
    curb.position.set(px, 0.12, pz);
    curb.receiveShadow = true;
    root.add(curb);

    const grassPatch = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(pw + 0.2, 0.25, pd + 0.2)), lawnPlanterMat);
    grassPatch.position.set(px, 0.125, pz);
    root.add(grassPatch);

    const hedge = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(pw, ph, pd)), hedgeMat);
    hedge.position.set(px, 0.24 + ph / 2, pz);
    hedge.castShadow = true;
    hedge.receiveShadow = true;
    root.add(hedge);
    cameraOccluders.push(hedge);
    addBoxCollider(px, ph / 2, pz, pw, ph + 0.2, pd, true, true);
    mapRects.push({ x: px, z: pz, w: pw, d: pd, color: '#64bd2d', kind: 'cover' });
  }

  // Classic Streetlamps around Courtyard
  const lampPostMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.65 }));
  const lampGlowMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xfde047, emissiveIntensity: 0.95, roughness: 0.2 })
  );
  const lampCoords: [number, number][] = [
    [-7.5, -13.5],
    [7.5, -13.5],
    [-7.5, 7.5],
    [7.5, 7.5],
  ];
  for (const [lx, lz] of lampCoords) {
    const lamp = new THREE.Group();
    lamp.position.set(lx, 0, lz);
    const pole = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.09, 0.14, 4.0, 8)), lampPostMat);
    pole.position.y = 2.0;
    pole.castShadow = true;
    lamp.add(pole);
    const bulb = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.26, 10, 8)), lampGlowMat);
    bulb.position.y = 4.15;
    lamp.add(bulb);
    const cap = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.36, 0.24, 8)), lampPostMat);
    cap.position.y = 4.42;
    lamp.add(cap);
    root.add(lamp);
    addBoxCollider(lx, 2.0, lz, 0.35, 4.0, 0.35, false, false);
  }

  // =========================================================================
  // 4. PLAYGROUND ZONE (West: Climbing Tower + Slide + Swings + School Bus!)
  // =========================================================================
  const buildPlayground = () => {
    const cx = -24.5;
    const cz = 3.5;
    const pg = new THREE.Group();
    pg.position.set(cx, 0, cz);

    const postMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.45, metalness: 0.25 }));
    const deckMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.55, metalness: 0.05 }));
    const slideMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.24, metalness: 0.1 }));
    const railMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.45 }));
    const roofMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.52 }));

    // Elevated Deck (y = 2.2)
    const deck = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.4, 0.3, 4.4)), deckMat);
    deck.position.set(0, 2.05, 0);
    deck.castShadow = true;
    deck.receiveShadow = true;
    pg.add(deck);
    addBoxCollider(cx, 2.05, cz, 4.4, 0.3, 4.4, true, false);

    for (const px of [-2.0, 2.0]) {
      for (const pz of [-2.0, 2.0]) {
        const post = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.14, 0.14, 4.9, 10)), postMat);
        post.position.set(px, 2.45, pz);
        post.castShadow = true;
        pg.add(post);
      }
    }

    // Red hipped pyramid roof
    const canopy = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(3.5, 1.6, 4)), roofMat);
    canopy.rotation.y = Math.PI / 4;
    canopy.position.set(0, 5.5, 0);
    canopy.castShadow = true;
    pg.add(canopy);

    // Colorful railings on deck
    const railBack = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.0, 0.65, 0.12)), railMat);
    railBack.position.set(0, 2.65, -2.05);
    pg.add(railBack);

    // Walkable Ramp from -X side
    const rampLen = 4.6;
    const rampAngle = Math.atan2(2.2, rampLen);
    const rampHyp = Math.hypot(rampLen, 2.2);
    const rampMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(rampHyp, 0.24, 2.2)), railMat);
    rampMesh.position.set(-2.2 - rampLen / 2, 1.1, 0);
    rampMesh.rotation.z = rampAngle;
    rampMesh.castShadow = true;
    pg.add(rampMesh);
    ramps.push({
      minX: cx - 2.2 - rampLen,
      maxX: cx - 2.2,
      minZ: cz - 1.1,
      maxZ: cz + 1.1,
      startY: 0,
      endY: 2.2,
      axis: 'x',
      direction: 1,
    });

    // Bright Yellow Slide sweeping toward +X (courtyard!)
    const slideLen = 4.4;
    const slideMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(slideLen, 0.22, 1.7)), slideMat);
    slideMesh.position.set(2.2 + 2.0, 1.1, 0);
    slideMesh.rotation.z = -0.5;
    slideMesh.castShadow = true;
    pg.add(slideMesh);
    ramps.push({
      minX: cx + 2.2,
      maxX: cx + 6.2,
      minZ: cz - 0.85,
      maxZ: cz + 0.85,
      startY: 2.2,
      endY: 0.1,
      axis: 'x',
      direction: 1,
    });

    root.add(pg);
  };
  buildPlayground();

  // Swingset next to Climbing Tower
  const buildSwingset = (sx: number, sz: number) => {
    const swing = new THREE.Group();
    swing.position.set(sx, 0, sz);
    const frameMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.45, metalness: 0.3 }));
    const seatMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.65 }));
    const chainMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.4, metalness: 0.7 }));

    const topBar = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.09, 0.09, 5.0, 10)), frameMat);
    topBar.rotation.z = Math.PI / 2;
    topBar.position.y = 3.2;
    topBar.castShadow = true;
    swing.add(topBar);

    for (const lx of [-2.3, 2.3]) {
      for (const tilt of [-0.36, 0.36]) {
        const leg = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.08, 0.09, 3.5, 8)), frameMat);
        leg.position.set(lx, 1.6, tilt * 2.2);
        leg.rotation.x = tilt;
        leg.castShadow = true;
        swing.add(leg);
      }
      addBoxCollider(sx + lx, 1.6, sz, 0.5, 3.2, 1.8, false, false);
    }

    for (const ox of [-0.85, 0.85]) {
      const seat = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.75, 0.09, 0.38)), seatMat);
      seat.position.set(ox, 0.85, 0);
      swing.add(seat);
      for (const cx of [-0.3, 0.3]) {
        const ch = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.015, 0.015, 2.35, 6)), chainMat);
        ch.position.set(ox + cx, 2.02, 0);
        swing.add(ch);
      }
    }
    root.add(swing);
  };
  buildSwingset(-24.5, -5.0);

  // Iconic Parked Yellow School Bus (North-West lane, matching Chasers__The_School_Map!)
  const buildSchoolBus = (bx: number, bz: number) => {
    const bus = new THREE.Group();
    bus.position.set(bx, 0, bz);

    const busYellowMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.38, metalness: 0.08 }));
    const busBlackMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.75, metalness: 0.2 }));
    const winGlassMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.15, metalness: 0.45 }));
    const chromeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.25, metalness: 0.7 }));

    // Main cabin + nose hood
    const body = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(8.2, 2.35, 2.75)), busYellowMat);
    body.position.set(-0.4, 1.75, 0);
    body.castShadow = true;
    body.receiveShadow = true;
    bus.add(body);

    const hood = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.75, 1.45, 2.5)), busYellowMat);
    hood.position.set(4.35, 1.3, 0);
    hood.castShadow = true;
    bus.add(hood);

    const blackStripe = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(8.3, 0.18, 2.8)), busBlackMat);
    blackStripe.position.set(-0.4, 1.45, 0);
    bus.add(blackStripe);

    const winStrip = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(7.3, 0.78, 2.8)), winGlassMat);
    winStrip.position.set(-0.2, 2.28, 0);
    bus.add(winStrip);

    const windshield = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.18, 0.85, 2.35)), winGlassMat);
    windshield.position.set(3.68, 2.28, 0);
    bus.add(windshield);

    const bumperF = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.3, 0.32, 2.7)), chromeMat);
    bumperF.position.set(5.25, 0.65, 0);
    bus.add(bumperF);

    // 4 chunky wheels
    const wheelGeo = trackGeo(new THREE.CylinderGeometry(0.54, 0.54, 0.42, 16));
    for (const wx of [-2.6, 3.0]) {
      for (const wz of [-1.3, 1.3]) {
        const wheel = new THREE.Mesh(wheelGeo, busBlackMat);
        wheel.rotation.x = Math.PI / 2;
        wheel.position.set(wx, 0.54, wz);
        wheel.castShadow = true;
        bus.add(wheel);
      }
    }

    addBoxCollider(bx, 1.5, bz, 10.2, 3.0, 2.9, true, true, 'School Bus');
    mapRects.push({ x: bx, z: bz, w: 10.2, d: 2.9, color: '#eab308', kind: 'cover' });
    root.add(bus);
  };
  buildSchoolBus(-31.5, -14.5);

  // =========================================================================
  // 5. FOREGROUND-LEFT BRICK UTILITY SHED + AC UNIT + TIRES + CRATE
  // =========================================================================
  const buildBrickUtilityBuilding = () => {
    const bx = -29.5;
    const bz = 26.0;
    const g = new THREE.Group();
    g.position.set(bx, 0, bz);

    const bMat = trackMat(new THREE.MeshStandardMaterial({ map: brickTex, roughness: 0.82 }));
    const roofCapMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.6 }));
    const doorMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.45, metalness: 0.25 }));
    const acMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.45, metalness: 0.2 }));
    const fanMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.6 }));
    const tireMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.88 }));

    const body = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(10.5, 4.0, 8.8)), bMat);
    body.position.set(0, 2.0, 0);
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);
    cameraOccluders.push(body);

    const roof = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(11.1, 0.45, 9.4)), roofCapMat);
    roof.position.set(0, 4.15, 0);
    roof.castShadow = true;
    roof.receiveShadow = true;
    g.add(roof);

    // Blue steel door facing courtyard (+X side)
    const door = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.16, 2.5, 1.5)), doorMat);
    door.position.set(5.28, 1.25, -0.6);
    g.add(door);

    // Wall-mounted AC condenser unit on North face (-Z side)
    const acBox = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.4, 1.0, 0.55)), acMat);
    acBox.position.set(-1.5, 1.85, -4.65);
    acBox.castShadow = true;
    g.add(acBox);
    const acFan = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.36, 0.36, 0.08, 14)), fanMat);
    acFan.rotation.x = Math.PI / 2;
    acFan.position.set(-1.5, 1.85, -4.93);
    g.add(acFan);

    // Stacked rubber tires right outside the door
    for (const ty of [0.22, 0.58]) {
      const tire = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.42, 0.18, 10, 16)), tireMat);
      tire.rotation.x = Math.PI / 2;
      tire.position.set(6.4, ty, -2.5);
      tire.castShadow = true;
      g.add(tire);
    }
    addBoxCollider(bx + 6.4, 0.45, bz - 2.5, 1.2, 0.9, 1.2, true, false);

    addBoxCollider(bx, 2.2, bz, 10.8, 4.4, 9.0, true, true, 'Utility Shed');
    mapRects.push({ x: bx, z: bz, w: 10.8, d: 9.0, color: '#d96945', kind: 'building' });
    root.add(g);
  };
  buildBrickUtilityBuilding();

  // =========================================================================
  // 6. BASKETBALL COURT HOOPS, BLEACHERS & FOREGROUND SHIPPING CONTAINER
  // =========================================================================
  const buildHoop = (hx: number, hz: number, rotY: number) => {
    const hoop = new THREE.Group();
    hoop.position.set(hx, 0, hz);
    hoop.rotation.y = rotY;

    const poleMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.65 }));
    const boardMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25, metalness: 0.1 }));
    const rimMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.35, metalness: 0.6 }));

    const pole = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.14, 0.16, 4.2, 10)), poleMat);
    pole.position.y = 2.1;
    pole.castShadow = true;
    hoop.add(pole);

    const arm = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 0.14, 1.1)), poleMat);
    arm.position.set(0, 3.85, 0.55);
    hoop.add(arm);

    const board = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.1, 1.35, 0.1)), boardMat);
    board.position.set(0, 3.9, 1.1);
    board.castShadow = true;
    hoop.add(board);

    const rim = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.32, 0.04, 8, 18)), rimMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(0, 3.42, 1.48);
    hoop.add(rim);

    addBoxCollider(hx, 2.1, hz, 0.5, 4.2, 0.5, false, false);
    root.add(hoop);
  };
  buildHoop(24.5, -6.5, 0);
  buildHoop(24.5, 13.5, Math.PI);

  // Walkable Tiered Bleachers along East sideline of Basketball Court
  const buildBleachers = () => {
    const bx = 35.5;
    const bz = 3.5;
    const seatMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.5, metalness: 0.35 }));
    const supportMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.55, metalness: 0.45 }));

    for (let tier = 0; tier < 4; tier++) {
      const h = (tier + 1) * 0.52;
      const tx = bx + (tier - 1.5) * 1.1;
      const plank = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.05, 0.22, 16.5)), seatMat);
      plank.position.set(tx, h - 0.11, bz);
      plank.castShadow = true;
      plank.receiveShadow = true;
      root.add(plank);

      const frame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.95, h - 0.2, 16.0)), supportMat);
      frame.position.set(tx, (h - 0.2) / 2, bz);
      root.add(frame);

      addBoxCollider(tx, h / 2, bz, 1.05, h, 16.5, true, false, 'Bleacher');
    }
    mapRects.push({ x: bx, z: bz, w: 4.5, d: 16.5, color: '#94a3b8', kind: 'cover' });
  };
  buildBleachers();

  // Foreground-Right Royal Blue Corrugated Shipping Container
  const buildShippingContainer = () => {
    const cx = 25.0;
    const cz = 25.0;
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);

    const blueMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.48, metalness: 0.28 }));
    const darkBlueMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.52, metalness: 0.32 }));

    const mainBox = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(8.6, 3.0, 3.6)), blueMat);
    mainBox.position.y = 1.5;
    mainBox.castShadow = true;
    mainBox.receiveShadow = true;
    g.add(mainBox);
    cameraOccluders.push(mainBox);

    // Corrugated ribs along front & back
    const ribGeo = trackGeo(new THREE.BoxGeometry(0.28, 2.75, 3.74));
    for (let rx = -3.8; rx <= 3.8; rx += 0.68) {
      const rib = new THREE.Mesh(ribGeo, darkBlueMat);
      rib.position.set(rx, 1.5, 0);
      g.add(rib);
    }

    addBoxCollider(cx, 1.5, cz, 8.7, 3.0, 3.75, true, true, 'Shipping Container');
    mapRects.push({ x: cx, z: cz, w: 8.7, d: 3.75, color: '#2563eb', kind: 'cover' });
    root.add(g);
  };
  buildShippingContainer();

  // =========================================================================
  // 7. BLUE-FRAMED CHAIN-LINK FENCES (Perimeter + Court Enclosure w/ Gates!)
  // =========================================================================
  const fencePostMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.45, metalness: 0.4 }));
  const chainMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: chainTex,
      transparent: true,
      alphaTest: 0.1,
      side: THREE.DoubleSide,
      roughness: 0.5,
      metalness: 0.3,
    })
  );

  const addFenceRun = (x1: number, z1: number, x2: number, z2: number, height = 2.0, addCollider = false) => {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    const angle = Math.atan2(dx, dz);
    const mx = (x1 + x2) / 2;
    const mz = (z1 + z2) / 2;

    const panel = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(len, height - 0.2)), chainMat);
    panel.position.set(mx, height / 2, mz);
    panel.rotation.y = angle + Math.PI / 2;
    root.add(panel);

    const rail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.1, 0.1, len)), fencePostMat);
    rail.position.set(mx, height, mz);
    rail.rotation.y = angle;
    root.add(rail);

    const postCount = Math.max(2, Math.round(len / 4) + 1);
    for (let i = 0; i < postCount; i++) {
      const t = i / (postCount - 1);
      const px = THREE.MathUtils.lerp(x1, x2, t);
      const pz = THREE.MathUtils.lerp(z1, z2, t);
      const post = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.09, 0.1, height + 0.15, 8)), fencePostMat);
      post.position.set(px, (height + 0.15) / 2, pz);
      post.castShadow = true;
      root.add(post);
    }

    if (addCollider) {
      const isHoriz = Math.abs(dx) > Math.abs(dz);
      addBoxCollider(
        mx,
        height / 2,
        mz,
        isHoriz ? len : 0.35,
        height,
        isHoriz ? 0.35 : len,
        false,
        false
      );
    }
  };

  // Campus Perimeter Fence (±42)
  addFenceRun(-42, -42, 42, -42, 2.2);
  addFenceRun(-42, 42, 42, 42, 2.2);
  addFenceRun(-42, -42, -42, 42, 2.2);
  addFenceRun(42, -42, 42, 42, 2.2);

  // Inner Sports Fence separating Basketball Court from Courtyard (with wide open N/Mid/S gates!)
  addFenceRun(15.8, -8.5, 15.8, -1.5, 1.9, true);
  addFenceRun(15.8, 8.5, 15.8, 15.5, 1.9, true);
  addFenceRun(15.8, 15.5, 33.2, 15.5, 1.9, true);
  addFenceRun(15.8, -8.5, 33.2, -8.5, 1.9, true);

  // Foreground-Left Fence bordering Brick Building grass corner
  addFenceRun(-24.0, 21.2, -16.5, 21.2, 1.7, true);

  // =========================================================================
  // 8. BOUNCE PADS & WORLD PROPS (Prop Hunt Disguise Targets!)
  // =========================================================================
  const padCoords: [number, number][] = [
    [13.5, 3.5],    // Basketball court central gateway
    [-19.5, 22.0],  // Utility shed launch pad (lets you jump onto shed roof!)
    [18.2, 24.5],   // Shipping container launch pad (lets you jump onto container roof!)
  ];
  const padBaseMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.4 }));
  const padGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.9,
      roughness: 0.2,
    })
  );
  for (const [px, pz] of padCoords) {
    const base = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.15, 1.35, 0.22, 18)), padBaseMat);
    base.position.set(px, 0.11, pz);
    base.receiveShadow = true;
    root.add(base);

    const ring = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.9, 0.9, 0.26, 18)), padGlowMat);
    ring.position.set(px, 0.16, pz);
    root.add(ring);

    bouncePads.push({
      x: px,
      y: 0.25,
      z: pz,
      radius: 1.25,
      boostY: 14.5,
      ringMesh: ring,
    });
  }

  const propPlacements: { type: PropType; x: number; z: number; rot: number }[] = [
    { type: 'crate', x: -22.5, z: 22.6, rot: 0.15 },
    { type: 'crate', x: 20.0, z: 22.4, rot: 0.35 },
    { type: 'crate', x: 30.2, z: 24.8, rot: -0.25 },
    { type: 'crate', x: -12.5, z: -18.5, rot: 0.1 },
    { type: 'cone', x: 19.2, z: 27.2, rot: 0 },
    { type: 'cone', x: 30.4, z: 27.2, rot: 0.4 },
    { type: 'cone', x: -25.0, z: -12.0, rot: 0.2 },
    { type: 'bin', x: 7.5, z: -18.5, rot: 0 },
    { type: 'bin', x: -7.5, z: -18.5, rot: 0 },
    { type: 'bin', x: 32.5, z: 14.2, rot: 0 },
    { type: 'bench', x: 13.8, z: 12.0, rot: Math.PI / 2 },
    { type: 'bench', x: -14.2, z: 10.5, rot: -Math.PI / 2 },
    { type: 'bench', x: -4.8, z: 21.0, rot: 0 },
    { type: 'bush', x: 14.5, z: -15.5, rot: 0.3 },
    { type: 'bush', x: -17.5, z: 13.5, rot: 1.1 },
    { type: 'bush', x: 8.5, z: 24.0, rot: 2.1 },
    { type: 'bush', x: -33.5, z: -5.5, rot: 0.7 },
  ];

  propPlacements.forEach((p, idx) => {
    const mesh = buildPropMesh(p.type, woodTex);
    mesh.position.set(p.x, 0, p.z);
    mesh.rotation.y = p.rot;
    root.add(mesh);

    const dims: Record<PropType, [number, number, number]> = {
      crate: [1.2, 1.2, 1.2],
      cone: [0.7, 1.1, 0.7],
      bin: [0.95, 1.3, 0.95],
      bench: [2.2, 1.0, 0.8],
      bush: [1.3, 1.1, 1.3],
    };
    const [w, h, d] = dims[p.type];
    addBoxCollider(p.x, h / 2, p.z, w, h, d, p.type === 'crate' || p.type === 'bench', false);
    props.push({
      id: `prop_${idx}`,
      type: p.type,
      label: PROP_LABELS[p.type],
      x: p.x,
      y: 0,
      z: p.z,
    });
  });

  // =========================================================================
  // 9. LUSH FACETED SCHOOLYARD TREES (Interior Corners + Perimeter Grove)
  // =========================================================================
  const treeCoords: [number, number][] = [
    [-36, -34],
    [36, -34],
    [-37, 17],
    [37, -14],
    [37, 25],
    [-14.5, -18.5],
    [13.5, -18.5],
    [-36, 35],
    [14, 34],
  ];
  for (let i = 0; i < 48; i++) {
    const angle = (i / 48) * Math.PI * 2;
    const dist = 49 + (i % 3) * 8 + Math.sin(i * 3.1) * 3;
    treeCoords.push([Math.cos(angle) * dist, Math.sin(angle) * dist]);
  }

  const trunkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x7c4a27, roughness: 0.9 }));
  const leafMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78 }));
  const trunkGeo = trackGeo(new THREE.CylinderGeometry(0.3, 0.44, 2.8, 8));
  const crownGeo1 = trackGeo(new THREE.DodecahedronGeometry(1.9, 1));
  const crownGeo2 = trackGeo(new THREE.DodecahedronGeometry(1.4, 1));

  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCoords.length);
  const crownInst1 = new THREE.InstancedMesh(crownGeo1, leafMat, treeCoords.length);
  const crownInst2 = new THREE.InstancedMesh(crownGeo2, leafMat, treeCoords.length);
  trunkInst.castShadow = true;
  crownInst1.castShadow = true;
  crownInst2.castShadow = true;

  const dummy = new THREE.Object3D();
  const tintColor = new THREE.Color();
  treeCoords.forEach(([tx, tz], idx) => {
    const s = 0.88 + ((idx * 37) % 28) / 100;
    dummy.position.set(tx, 1.4 * s, tz);
    dummy.rotation.set(0, idx * 0.7, 0);
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(tx, 3.4 * s, tz);
    dummy.scale.set(s, s * 1.06, s);
    dummy.updateMatrix();
    crownInst1.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(tx + 0.35 * s, 4.6 * s, tz - 0.25 * s);
    dummy.scale.set(s * 0.9, s * 0.9, s * 0.9);
    dummy.updateMatrix();
    crownInst2.setMatrixAt(idx, dummy.matrix);

    tintColor.setHSL(0.28 + ((idx % 5) - 2) * 0.014, 0.64, 0.46 + (idx % 3) * 0.04);
    crownInst1.setColorAt(idx, tintColor);
    tintColor.offsetHSL(0.01, 0.04, 0.06);
    crownInst2.setColorAt(idx, tintColor);

    if (Math.abs(tx) < 40 && Math.abs(tz) < 40) {
      addBoxCollider(tx, 1.4 * s, tz, 0.95, 2.9, 0.95, false, false);
    }
  });
  trunkInst.computeBoundingSphere();
  crownInst1.computeBoundingSphere();
  crownInst2.computeBoundingSphere();
  root.add(trunkInst, crownInst1, crownInst2);

  // =========================================================================
  // 10. SHRINKING STORM RING (Last Player Standing)
  // =========================================================================
  const stormMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.7,
      side: THREE.DoubleSide,
    })
  );
  const stormRing = new THREE.Mesh(trackGeo(new THREE.RingGeometry(0.97, 1.0, 64)), stormMat);
  stormRing.rotation.x = -Math.PI / 2;
  stormRing.position.y = 0.095;
  stormRing.visible = false;
  root.add(stormRing);

  const stormWallMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  const stormField = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1, 1, 7, 48, 1, true)), stormWallMat);
  stormField.position.y = 3.5;
  stormField.visible = false;
  root.add(stormField);

  // Strategic Hiding Spots (Courtyard, Classrooms, Library, Cafeteria, Playground, Bleachers, Shed, Container!)
  hidingSpots.push(
    new THREE.Vector3(-20, 0.6, -29),    // Classrooms
    new THREE.Vector3(-11.4, 0.6, -29.5),// Library
    new THREE.Vector3(16, 0.6, -29.5),   // Cafeteria
    new THREE.Vector3(0, 0.6, -32.5),    // Lobby
    new THREE.Vector3(-24.5, 2.2, 3.5),  // Playground Tower Deck
    new THREE.Vector3(-29.5, 4.4, 26),   // Brick Utility Shed Roof
    new THREE.Vector3(25, 3.0, 25),      // Shipping Container Roof
    new THREE.Vector3(35.5, 1.5, 3.5),   // Bleachers
    new THREE.Vector3(-33, 0, -21),      // Behind School Bus
    new THREE.Vector3(11.5, 0, 18.5)     // Courtyard Corner
  );

  const spawnPoints = [
    new THREE.Vector3(0, 0, 8.5),
    new THREE.Vector3(-8.5, 0, 4.0),
    new THREE.Vector3(8.5, 0, 4.0),
    new THREE.Vector3(-16.5, 0, 8.0),
    new THREE.Vector3(22.0, 0, 3.5),
    new THREE.Vector3(-6.0, 0, 20.0),
    new THREE.Vector3(6.5, 0, 20.0),
    new THREE.Vector3(-15.5, 0.6, -28.0),
    new THREE.Vector3(15.5, 0.6, -28.0),
  ];
  const seekerSpawn = new THREE.Vector3(0, 0, -16.5);

  const getGroundHeightAt = (x: number, z: number, currentY: number): number => {
    let groundY = 0;

    for (const r of ramps) {
      if (x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ) {
        const t =
          r.axis === 'x'
            ? (x - r.minX) / Math.max(0.001, r.maxX - r.minX)
            : (z - r.minZ) / Math.max(0.001, r.maxZ - r.minZ);
        const h = r.direction === 1 ? THREE.MathUtils.lerp(r.startY, r.endY, t) : THREE.MathUtils.lerp(r.endY, r.startY, t);
        if (currentY + 0.75 >= h && h > groundY) {
          groundY = h;
        }
      }
    }

    for (const c of colliders) {
      if (!c.walkable) continue;
      if (x >= c.minX - 0.15 && x <= c.maxX + 0.15 && z >= c.minZ - 0.15 && z <= c.maxZ + 0.15) {
        if (currentY + 0.45 >= c.maxY && c.maxY > groundY) {
          groundY = c.maxY;
        }
      }
    }

    return groundY;
  };

  const resolveActorCollision = (pos: THREE.Vector3, radius: number, height: number) => {
    const limit = arenaHalfSize - radius - 0.45;
    pos.x = THREE.MathUtils.clamp(pos.x, -limit, limit);
    pos.z = THREE.MathUtils.clamp(pos.z, -limit, limit);

    for (const c of colliders) {
      if (pos.y + 0.35 >= c.maxY || pos.y + height <= c.minY) continue;
      const closestX = THREE.MathUtils.clamp(pos.x, c.minX, c.maxX);
      const closestZ = THREE.MathUtils.clamp(pos.z, c.minZ, c.maxZ);
      const dx = pos.x - closestX;
      const dz = pos.z - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < radius * radius) {
        const dist = Math.sqrt(distSq);
        if (dist > 0.0001) {
          const push = radius - dist;
          pos.x += (dx / dist) * push;
          pos.z += (dz / dist) * push;
        } else {
          const penLeft = Math.abs(pos.x - c.minX);
          const penRight = Math.abs(c.maxX - pos.x);
          const penTop = Math.abs(pos.z - c.minZ);
          const penBot = Math.abs(c.maxZ - pos.z);
          const minPen = Math.min(penLeft, penRight, penTop, penBot);
          if (minPen === penLeft) pos.x = c.minX - radius;
          else if (minPen === penRight) pos.x = c.maxX + radius;
          else if (minPen === penTop) pos.z = c.minZ - radius;
          else pos.z = c.maxZ + radius;
        }
      }
    }
  };

  const update = (time: number) => {
    cloudGroup.rotation.y = time * 0.01;
    for (let i = 0; i < bouncePads.length; i++) {
      const pad = bouncePads[i];
      pad.ringMesh.position.y = 0.16 + Math.sin(time * 4 + i) * 0.04;
    }
    // Gentle animated water spray in Courtyard Fountain
    for (let i = 0; i < fountainWaterStreams.length; i++) {
      const jet = fountainWaterStreams[i];
      const { angle, phase } = jet.userData as { angle: number; phase: number };
      const cycle = ((time * 1.6 + phase) % 1);
      const r = THREE.MathUtils.lerp(0.65, 2.25, cycle);
      const y = 2.25 + Math.sin(cycle * Math.PI) * 0.7 - cycle * 1.45;
      jet.position.set(Math.cos(angle) * r, y, Math.sin(angle) * r);
      const sc = 0.7 + Math.sin(cycle * Math.PI) * 0.45;
      jet.scale.setScalar(sc);
    }
  };

  const dispose = () => {
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
  };

  return {
    root,
    arenaHalfSize,
    colliders,
    ramps,
    bouncePads,
    props,
    hidingSpots,
    spawnPoints,
    seekerSpawn,
    cameraOccluders,
    stormRing,
    stormField,
    mapRects,
    disposables: { geometries, materials, textures },
    getGroundHeightAt,
    resolveActorCollision,
    update,
    dispose,
  };
}
