import * as THREE from 'three';
import { PropType } from './types';
import {
  createBrickTexture,
  createCourtTexture,
  createGrassTexture,
  createPaverTexture,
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
  bench: 'Picnic Bench',
  bush: 'Hedge Bush',
};

export function buildPropMesh(type: PropType, woodTex?: THREE.Texture): THREE.Group {
  const g = new THREE.Group();

  if (type === 'crate') {
    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0xc98a4b,
      map: woodTex || null,
      roughness: 0.78,
      metalness: 0.04,
    });
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x8f592a,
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
    const orangeMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.45, metalness: 0.05 });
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
      color: 0xb7773c,
      map: woodTex || null,
      roughness: 0.72,
      metalness: 0.05,
    });
    const metalMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.7 });

    const seat = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.12, 0.68), woodMat);
    seat.position.y = 0.54;
    seat.castShadow = true;
    seat.receiveShadow = true;
    g.add(seat);

    const back = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.42, 0.1), woodMat);
    back.position.set(0, 0.9, -0.29);
    back.rotation.x = -0.14;
    back.castShadow = true;
    g.add(back);

    for (const sx of [-0.78, 0.78]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.54, 0.56), metalMat);
      leg.position.set(sx, 0.27, 0);
      leg.castShadow = true;
      g.add(leg);

      const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.52, 0.1), metalMat);
      post.position.set(sx, 0.74, -0.28);
      g.add(post);
    }
  } else {
    // bush
    const leafMat1 = new THREE.MeshStandardMaterial({ color: 0x3b9b3c, roughness: 0.85, metalness: 0.0 });
    const leafMat2 = new THREE.MeshStandardMaterial({ color: 0x4fb848, roughness: 0.8, metalness: 0.0 });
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
  const arenaHalfSize = 38;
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
  const paverTex = createPaverTexture(anisotropy);
  const courtTex = createCourtTexture(anisotropy);
  const brickTex = createBrickTexture(anisotropy);
  const woodTex = createWoodTexture(anisotropy);
  textures.push(grassTex, paverTex, courtTex, brickTex, woodTex);

  // 0. Stylized Atmospheric Gradient Sky Dome + Drifting Clouds
  const skyGeo = trackGeo(new THREE.SphereGeometry(175, 24, 16));
  const skyMat = trackMat(
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color(0x3b9eff) },
        midColor: { value: new THREE.Color(0x9bd8ff) },
        bottomColor: { value: new THREE.Color(0xffe7c2) },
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
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  root.add(skyDome);

  const cloudGroup = new THREE.Group();
  const cloudMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0.0, emissive: 0xfff7ed, emissiveIntensity: 0.25 }));
  const cloudPuffGeo = trackGeo(new THREE.DodecahedronGeometry(3.2, 1));
  for (let c = 0; c < 12; c++) {
    const cg = new THREE.Group();
    const angle = (c / 12) * Math.PI * 2;
    const dist = 68 + (c % 3) * 18;
    cg.position.set(Math.cos(angle) * dist, 28 + (c % 4) * 5, Math.sin(angle) * dist);
    for (let p = 0; p < 3; p++) {
      const puff = new THREE.Mesh(cloudPuffGeo, cloudMat);
      puff.position.set((p - 1) * 3.1, p === 1 ? 1.1 : 0, (p % 2) * 0.9);
      puff.scale.set(1.2, 0.65, 0.95);
      cg.add(puff);
    }
    cloudGroup.add(cg);
  }
  root.add(cloudGroup);

  // 1. Extended Ground + Distant Rolling Terrain (no floating box!)
  const outerGroundMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x52c44d,
      map: grassTex,
      roughness: 0.88,
      metalness: 0.0,
    })
  );
  const outerGround = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(340, 340)), outerGroundMat);
  outerGround.rotation.x = -Math.PI / 2;
  outerGround.receiveShadow = true;
  root.add(outerGround);

  // Subtle stylized surrounding hills outside fence for rich horizon
  const hillMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x4ab846, roughness: 0.94 }));
  const hillGeo = trackGeo(new THREE.SphereGeometry(26, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2));
  for (let h = 0; h < 10; h++) {
    const a = (h / 10) * Math.PI * 2 + 0.2;
    const dist = 85 + (h % 3) * 14;
    const hill = new THREE.Mesh(hillGeo, hillMat);
    hill.position.set(Math.cos(a) * dist, -0.5, Math.sin(a) * dist);
    hill.scale.set(1.6, 0.42 + (h % 3) * 0.14, 1.3);
    root.add(hill);
  }

  // Courtyard stone plaza
  const plazaMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe6e1d6,
      map: paverTex,
      roughness: 0.85,
      metalness: 0.03,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const plaza = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(28, 0.08, 22)), plazaMat);
  plaza.position.set(0, 0.04, -12);
  plaza.receiveShadow = true;
  root.add(plaza);
  mapRects.push({ x: 0, z: -12, w: 28, d: 22, color: '#cbd5e1', kind: 'paver' });

  // Walkway paths
  const pathFront = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(8, 0.07, 26)), plazaMat);
  pathFront.position.set(0, 0.035, 11);
  pathFront.receiveShadow = true;
  root.add(pathFront);
  mapRects.push({ x: 0, z: 11, w: 8, d: 26, color: '#cbd5e1', kind: 'paver' });

  // Basketball Half-Court (East side)
  const courtMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: courtTex,
      roughness: 0.72,
      metalness: 0.05,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const court = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(16, 0.09, 20)), courtMat);
  court.position.set(22, 0.045, 6);
  court.receiveShadow = true;
  root.add(court);
  mapRects.push({ x: 22, z: 6, w: 16, d: 20, color: '#2b86a8', kind: 'court' });

  // Helper to add collider box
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

  // 2. Main School Building (North side, composite multi-part group)
  const buildSchoolBuilding = () => {
    const school = new THREE.Group();
    school.position.set(0, 0, -27);

    const brickMat = trackMat(new THREE.MeshStandardMaterial({ map: brickTex, roughness: 0.85, metalness: 0.02 }));
    const trimMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf1ede4, roughness: 0.65, metalness: 0.05 }));
    const roofMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.6, metalness: 0.2 }));
    const glassMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x7dd3fc, roughness: 0.15, metalness: 0.45, emissive: 0x0c4a6e, emissiveIntensity: 0.25 })
    );
    const doorMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.55, metalness: 0.1 }));

    // Main central hall
    const mainHall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(24, 7.5, 9)), brickMat);
    mainHall.position.set(0, 3.75, 0);
    mainHall.castShadow = true;
    mainHall.receiveShadow = true;
    school.add(mainHall);
    cameraOccluders.push(mainHall);

    // Left & Right wings (creating fun alleyways/nooks behind & beside)
    for (const side of [-1, 1]) {
      const wing = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(8, 6.2, 11)), brickMat);
      wing.position.set(side * 16, 3.1, 1);
      wing.castShadow = true;
      wing.receiveShadow = true;
      school.add(wing);
      cameraOccluders.push(wing);

      const wingRoof = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(8.6, 0.7, 11.6)), roofMat);
      wingRoof.position.set(side * 16, 6.55, 1);
      wingRoof.castShadow = true;
      school.add(wingRoof);

      // Wing windows
      for (const wz of [-2.2, 2.2]) {
        const win = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.1, 1.8, 0.2)), glassMat);
        win.position.set(side * 16, 3.6, 6.55);
        school.add(win);
        const frame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.3, 2.0, 0.12)), trimMat);
        frame.position.set(side * 16, 3.6, 6.5);
        school.add(frame);

        const sideWin = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.2, 1.7, 2.0)), glassMat);
        sideWin.position.set(side * 20.02, 3.5, 1 + wz);
        school.add(sideWin);
      }

      addBoxCollider(side * 16, 3.1, -26, 8, 6.2, 11, false, true, 'School Wing');
      mapRects.push({ x: side * 16, z: -26, w: 8, d: 11, color: '#b4533c', kind: 'building' });
    }

    // Main roof + cornice
    const cornice = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(24.8, 0.45, 9.6)), trimMat);
    cornice.position.set(0, 7.65, 0);
    cornice.castShadow = true;
    school.add(cornice);

    const pitchedRoof = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(16, 3.4, 4)), roofMat);
    pitchedRoof.rotation.y = Math.PI / 4;
    pitchedRoof.scale.set(1.15, 1, 0.5);
    pitchedRoof.position.set(0, 9.5, 0);
    pitchedRoof.castShadow = true;
    school.add(pitchedRoof);

    // Clock Tower Cupola
    const tower = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.4, 3.4, 3.4)), trimMat);
    tower.position.set(0, 10.6, 0);
    tower.castShadow = true;
    school.add(tower);

    const towerCap = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(2.7, 2.2, 4)), roofMat);
    towerCap.rotation.y = Math.PI / 4;
    towerCap.position.set(0, 13.4, 0);
    towerCap.castShadow = true;
    school.add(towerCap);

    const clockMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.3, emissive: 0xfde68a, emissiveIntensity: 0.25 }));
    const clockFace = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.05, 1.05, 0.16, 20)), clockMat);
    clockFace.rotation.x = Math.PI / 2;
    clockFace.position.set(0, 10.8, 1.72);
    school.add(clockFace);

    // Entrance Portico & Columns
    const portico = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(7.6, 0.5, 3.4)), trimMat);
    portico.position.set(0, 4.4, 5.8);
    portico.castShadow = true;
    school.add(portico);

    for (const cx of [-3.1, 3.1]) {
      const col = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.28, 0.32, 4.2, 12)), trimMat);
      col.position.set(cx, 2.1, 7.1);
      col.castShadow = true;
      school.add(col);
      addBoxCollider(cx, 2.1, -19.9, 0.7, 4.2, 0.7, false, false);
    }

    // Steps (walkable!)
    const step1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(6.8, 0.3, 1.6)), trimMat);
    step1.position.set(0, 0.15, 5.2);
    step1.receiveShadow = true;
    school.add(step1);
    addBoxCollider(0, 0.15, -21.8, 6.8, 0.3, 1.6, true, false);

    // Double Doors + Windows
    const door = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.8, 3.1, 0.25)), doorMat);
    door.position.set(0, 1.65, 4.55);
    school.add(door);

    for (const wx of [-8.4, -5.2, 5.2, 8.4]) {
      for (const wy of [2.4, 5.3]) {
        const win = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.8, 1.6, 0.18)), glassMat);
        win.position.set(wx, wy, 4.55);
        school.add(win);
        const frame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.05, 1.85, 0.1)), trimMat);
        frame.position.set(wx, wy, 4.5);
        school.add(frame);
      }
    }

    addBoxCollider(0, 3.75, -27, 24, 7.5, 9, false, true, 'Main School');
    mapRects.push({ x: 0, z: -27, w: 24, d: 9, color: '#c85b42', kind: 'building' });
    root.add(school);
  };
  buildSchoolBuilding();

  // 3. Gym / Covered Pavilion (West side, open shelter + pillars to weave around)
  const buildGymPavilion = () => {
    const pav = new THREE.Group();
    pav.position.set(-24, 0, 10);

    const pillarMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.5, metalness: 0.3 }));
    const roofMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.55, metalness: 0.15 }));
    const floorMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.85 }));

    const floor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(11, 0.18, 15)), floorMat);
    floor.position.y = 0.09;
    floor.receiveShadow = true;
    pav.add(floor);
    addBoxCollider(-24, 0.09, 10, 11, 0.18, 15, true, false);

    for (const px of [-4.6, 4.6]) {
      for (const pz of [-6.4, 0, 6.4]) {
        const pillar = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.28, 0.32, 4.4, 12)), pillarMat);
        pillar.position.set(px, 2.2, pz);
        pillar.castShadow = true;
        pav.add(pillar);
        addBoxCollider(-24 + px, 2.2, 10 + pz, 0.7, 4.4, 0.7, false, true);
      }
    }

    const roof = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(12.2, 0.5, 16.2)), roofMat);
    roof.position.y = 4.65;
    roof.castShadow = true;
    roof.receiveShadow = true;
    pav.add(roof);

    // Center dividing wall with gaps (great for juking & Hide & Seek!)
    const wallMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.65 }));
    const divider = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.2, 2.6, 5.2)), wallMat);
    divider.position.set(0, 1.3, 0);
    divider.castShadow = true;
    divider.receiveShadow = true;
    pav.add(divider);
    cameraOccluders.push(divider);
    addBoxCollider(-24, 1.3, 10, 1.2, 2.6, 5.2, true, true, 'Pavilion Wall');

    mapRects.push({ x: -24, z: 10, w: 11, d: 15, color: '#0f766e', kind: 'building' });
    root.add(pav);
  };
  buildGymPavilion();

  // 4. Playground Climbing Tower + Ramp + Slide (Center-West)
  const buildPlaygroundStructure = () => {
    const pg = new THREE.Group();
    const cx = -11;
    const cz = 14;
    pg.position.set(cx, 0, cz);

    const postMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.45, metalness: 0.25 }));
    const deckMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.6, metalness: 0.05 }));
    const slideMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.25, metalness: 0.1 }));
    const roofMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.5 }));

    // Main elevated deck (walkable at y=2.2)
    const deck = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.4, 0.3, 4.4)), deckMat);
    deck.position.set(0, 2.05, 0);
    deck.castShadow = true;
    deck.receiveShadow = true;
    pg.add(deck);
    addBoxCollider(cx, 2.05, cz, 4.4, 0.3, 4.4, true, false);

    // 4 Corner posts + canopy roof
    for (const px of [-2.0, 2.0]) {
      for (const pz of [-2.0, 2.0]) {
        const post = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.14, 0.14, 4.8, 10)), postMat);
        post.position.set(px, 2.4, pz);
        post.castShadow = true;
        pg.add(post);
      }
    }
    const canopy = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(3.4, 1.5, 4)), roofMat);
    canopy.rotation.y = Math.PI / 4;
    canopy.position.set(0, 5.4, 0);
    canopy.castShadow = true;
    pg.add(canopy);

    // Walkable Ramp leading up from -X side
    const rampLen = 4.6;
    const rampAngle = Math.atan2(2.2, rampLen);
    const rampHyp = Math.hypot(rampLen, 2.2);
    const rampMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(rampHyp, 0.24, 2.2)), deckMat);
    rampMesh.position.set(-2.2 - rampLen / 2, 1.1, 0);
    rampMesh.rotation.z = rampAngle;
    rampMesh.castShadow = true;
    rampMesh.receiveShadow = true;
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

    // Slide going down +Z side
    const slideMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.7, 0.2, 4.6)), slideMat);
    slideMesh.position.set(0, 1.1, 2.2 + 2.0);
    slideMesh.rotation.x = 0.5;
    slideMesh.castShadow = true;
    slideMesh.receiveShadow = true;
    pg.add(slideMesh);

    ramps.push({
      minX: cx - 0.85,
      maxX: cx + 0.85,
      minZ: cz + 2.2,
      maxZ: cz + 6.2,
      startY: 2.2,
      endY: 0.1,
      axis: 'z',
      direction: 1,
    });

    // Low step platform on +X side
    const stepDeck = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.4, 1.1, 2.4)), postMat);
    stepDeck.position.set(3.4, 0.55, 0);
    stepDeck.castShadow = true;
    stepDeck.receiveShadow = true;
    pg.add(stepDeck);
    addBoxCollider(cx + 3.4, 0.55, cz, 2.4, 1.1, 2.4, true, false);

    mapRects.push({ x: cx, z: cz, w: 6, d: 6, color: '#facc15', kind: 'playground' });
    root.add(pg);
  };
  buildPlaygroundStructure();

  // 5. Basketball Hoops (2 on the court)
  const buildHoop = (hx: number, hz: number, rotY: number) => {
    const hoop = new THREE.Group();
    hoop.position.set(hx, 0, hz);
    hoop.rotation.y = rotY;

    const poleMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.7 }));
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

    addBoxCollider(hx, 2.1, hz, 0.45, 4.2, 0.45, false, false);
    root.add(hoop);
  };
  buildHoop(22, -3.5, 0);
  buildHoop(22, 15.5, Math.PI);

  // 6. Swingset + Bleachers + Cover Hedges
  const buildSwingset = (sx: number, sz: number) => {
    const swing = new THREE.Group();
    swing.position.set(sx, 0, sz);
    const frameMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.45, metalness: 0.3 }));
    const seatMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 }));

    const topBar = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.09, 0.09, 5.2, 10)), frameMat);
    topBar.rotation.z = Math.PI / 2;
    topBar.position.y = 3.2;
    topBar.castShadow = true;
    swing.add(topBar);

    for (const lx of [-2.4, 2.4]) {
      for (const tilt of [-0.36, 0.36]) {
        const leg = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.08, 0.09, 3.5, 8)), frameMat);
        leg.position.set(lx, 1.6, tilt * 2.2);
        leg.rotation.x = tilt;
        leg.castShadow = true;
        swing.add(leg);
      }
      addBoxCollider(sx + lx, 1.6, sz, 0.5, 3.2, 1.8, false, false);
    }

    for (const ox of [-0.9, 0.9]) {
      const seat = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.7, 0.08, 0.36)), seatMat);
      seat.position.set(ox, 0.85, 0);
      swing.add(seat);
    }
    root.add(swing);
  };
  buildSwingset(-11, 28);

  // Campus Lampposts along the main walkway
  const lampPostMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.65 }));
  const lampGlowMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xfde047, emissiveIntensity: 0.9, roughness: 0.2 })
  );
  const lampCoords: [number, number][] = [
    [-4.8, 0],
    [4.8, 0],
    [-4.8, 12],
    [4.8, 12],
    [-4.8, -10],
    [4.8, -10],
  ];
  for (const [lx, lz] of lampCoords) {
    const lamp = new THREE.Group();
    lamp.position.set(lx, 0, lz);
    const pole = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.08, 0.12, 3.8, 8)), lampPostMat);
    pole.position.y = 1.9;
    pole.castShadow = true;
    lamp.add(pole);
    const bulb = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.24, 10, 8)), lampGlowMat);
    bulb.position.y = 3.95;
    lamp.add(bulb);
    const cap = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.34, 0.22, 8)), lampPostMat);
    cap.position.y = 4.2;
    lamp.add(cap);
    root.add(lamp);
    addBoxCollider(lx, 1.9, lz, 0.35, 3.8, 0.35, false, false);
  }

  // Low Cover Walls / Hedges around courtyard & field for juking and hiding
  const hedgeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x2f8530, roughness: 0.88 }));
  const brickWallMat = trackMat(new THREE.MeshStandardMaterial({ map: brickTex, roughness: 0.85 }));
  const hedgeSpecs: [number, number, number, number, number, boolean][] = [
    [-7.5, -5, 4.5, 1.4, 1.1, false],
    [7.5, -5, 4.5, 1.4, 1.1, false],
    [9.5, 15, 1.2, 1.5, 5.5, true],
    [-2.5, 22, 5.5, 1.5, 1.2, true],
    [13.5, -14, 1.2, 1.6, 5.0, false],
    [-14, -14, 1.2, 1.6, 5.0, false],
    [29, -12, 4.5, 1.5, 1.2, true],
    [-30, -8, 1.2, 1.6, 5.5, true],
  ];
  for (const [hx, hz, hw, hh, hd, isBrick] of hedgeSpecs) {
    const m = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(hw, hh, hd)), isBrick ? brickWallMat : hedgeMat);
    m.position.set(hx, hh / 2, hz);
    m.castShadow = true;
    m.receiveShadow = true;
    root.add(m);
    cameraOccluders.push(m);
    addBoxCollider(hx, hh / 2, hz, hw, hh, hd, true, true);
    mapRects.push({ x: hx, z: hz, w: hw, d: hd, color: isBrick ? '#b4533c' : '#2f8530', kind: 'cover' });
  }

  // 7. Bounce Pads (3 playful spring pads across the playground!)
  const padCoords: [number, number][] = [
    [12, 6],
    [-16, -2],
    [0, 26],
  ];
  const padBaseMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.4 }));
  const padGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.85,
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

  // 8. World Props (also usable as Prop Hunt disguise templates!)
  const propPlacements: { type: PropType; x: number; z: number; rot: number }[] = [
    { type: 'crate', x: -4, z: 3, rot: 0.2 },
    { type: 'crate', x: -2.6, z: 3.4, rot: -0.4 },
    { type: 'crate', x: -20, z: -15, rot: 0.15 },
    { type: 'crate', x: 18, z: -15, rot: 0.5 },
    { type: 'cone', x: 13.5, z: 1, rot: 0 },
    { type: 'cone', x: 13.5, z: 11, rot: 0.4 },
    { type: 'cone', x: -5, z: 18, rot: 0.2 },
    { type: 'bin', x: 10.5, z: -19, rot: 0 },
    { type: 'bin', x: -10.5, z: -19, rot: 0 },
    { type: 'bin', x: 30, z: 16, rot: 0 },
    { type: 'bench', x: 6.5, z: 2, rot: Math.PI / 2 },
    { type: 'bench', x: -16, z: 22, rot: 0 },
    { type: 'bench', x: 26, z: 20, rot: -0.3 },
    { type: 'bush', x: 12, z: -8, rot: 0.3 },
    { type: 'bush', x: -19, z: 2, rot: 1.1 },
    { type: 'bush', x: 4, z: 28, rot: 2.1 },
    { type: 'bush', x: -29, z: -20, rot: 0.7 },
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
      bench: [2.1, 1.0, 0.8],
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

  // 9. Perimeter Fence + Instanced Trees (Natural Outdoor Framing)
  const fencePostMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.5, metalness: 0.5 }));
  const fenceRailMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.4, metalness: 0.6 }));

  const postPositions: [number, number][] = [];
  for (let i = -38; i <= 38; i += 4.75) {
    postPositions.push([i, -38], [i, 38], [-38, i], [38, i]);
  }
  const postGeo = trackGeo(new THREE.CylinderGeometry(0.1, 0.1, 2.2, 8));
  const postInst = new THREE.InstancedMesh(postGeo, fencePostMat, postPositions.length);
  postInst.castShadow = true;
  const dummy = new THREE.Object3D();
  postPositions.forEach(([x, z], idx) => {
    dummy.position.set(x, 1.1, z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    postInst.setMatrixAt(idx, dummy.matrix);
  });
  postInst.computeBoundingSphere();
  root.add(postInst);

  // Fence rails on 4 sides
  for (const y of [0.8, 1.8]) {
    const rN = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(76, 0.1, 0.1)), fenceRailMat);
    rN.position.set(0, y, -38);
    const rS = rN.clone();
    rS.position.set(0, y, 38);
    const rW = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.1, 0.1, 76)), fenceRailMat);
    rW.position.set(-38, y, 0);
    const rE = rW.clone();
    rE.position.set(38, y, 0);
    root.add(rN, rS, rW, rE);
  }

  // Instanced Trees (inside corners + dense exterior grove around campus)
  const treeCoords: [number, number][] = [
    [-32, -32],
    [32, -32],
    [-33, 30],
    [33, 30],
    [-34, 0],
    [34, -18],
    [16, 32],
    [-20, 32],
  ];
  // Outer forest ring beyond the fence
  for (let i = 0; i < 48; i++) {
    const angle = (i / 48) * Math.PI * 2;
    const dist = 44 + (i % 3) * 8 + Math.sin(i * 3.1) * 3;
    treeCoords.push([Math.cos(angle) * dist, Math.sin(angle) * dist]);
  }

  const trunkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x7c4a27, roughness: 0.9 }));
  const leafMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82 }));
  const trunkGeo = trackGeo(new THREE.CylinderGeometry(0.28, 0.4, 2.6, 8));
  const crownGeo1 = trackGeo(new THREE.DodecahedronGeometry(1.75, 1));
  const crownGeo2 = trackGeo(new THREE.DodecahedronGeometry(1.3, 1));

  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCoords.length);
  const crownInst1 = new THREE.InstancedMesh(crownGeo1, leafMat, treeCoords.length);
  const crownInst2 = new THREE.InstancedMesh(crownGeo2, leafMat, treeCoords.length);
  trunkInst.castShadow = true;
  crownInst1.castShadow = true;
  crownInst2.castShadow = true;

  const tintColor = new THREE.Color();
  treeCoords.forEach(([tx, tz], idx) => {
    const s = 0.85 + ((idx * 37) % 30) / 100; // ±15% scale variation
    dummy.position.set(tx, 1.3 * s, tz);
    dummy.rotation.set(0, idx * 0.7, 0);
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(tx, 3.2 * s, tz);
    dummy.scale.set(s, s * 1.05, s);
    dummy.updateMatrix();
    crownInst1.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(tx + 0.35 * s, 4.35 * s, tz - 0.25 * s);
    dummy.scale.set(s * 0.9, s * 0.9, s * 0.9);
    dummy.updateMatrix();
    crownInst2.setMatrixAt(idx, dummy.matrix);

    tintColor.setHSL(0.32 + ((idx % 5) - 2) * 0.012, 0.56, 0.42 + (idx % 3) * 0.04);
    crownInst1.setColorAt(idx, tintColor);
    tintColor.offsetHSL(0.01, 0.04, 0.05);
    crownInst2.setColorAt(idx, tintColor);

    if (Math.abs(tx) < 36 && Math.abs(tz) < 36) {
      addBoxCollider(tx, 1.3 * s, tz, 0.9, 2.8, 0.9, false, false);
    }
  });
  trunkInst.computeBoundingSphere();
  crownInst1.computeBoundingSphere();
  crownInst2.computeBoundingSphere();
  root.add(trunkInst, crownInst1, crownInst2);

  // 10. Shrinking Storm Ring for Last Player Standing (hidden unless active)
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
  stormRing.position.y = 0.09;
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

  // Strategic hiding spots & spawn points
  hidingSpots.push(
    new THREE.Vector3(-16, 0, -34),
    new THREE.Vector3(16, 0, -34),
    new THREE.Vector3(-27, 0, 12),
    new THREE.Vector3(-24, 0, 4),
    new THREE.Vector3(-11, 2.2, 14),
    new THREE.Vector3(29, 0, -14),
    new THREE.Vector3(-31, 0, -10),
    new THREE.Vector3(11, 0, 15),
    new THREE.Vector3(-3, 0, 24),
    new THREE.Vector3(28, 0, 22)
  );

  const spawnPoints = [
    new THREE.Vector3(0, 0, 4),
    new THREE.Vector3(-8, 0, 2),
    new THREE.Vector3(8, 0, 2),
    new THREE.Vector3(-16, 0, 8),
    new THREE.Vector3(16, 0, 8),
    new THREE.Vector3(-6, 0, 18),
    new THREE.Vector3(6, 0, 18),
    new THREE.Vector3(15, 0, -6),
  ];
  const seekerSpawn = new THREE.Vector3(0, 0, -15);

  const getGroundHeightAt = (x: number, z: number, currentY: number): number => {
    let groundY = 0;

    for (const r of ramps) {
      if (x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ) {
        const t =
          r.axis === 'x'
            ? (x - r.minX) / Math.max(0.001, r.maxX - r.minX)
            : (z - r.minZ) / Math.max(0.001, r.maxZ - r.minZ);
        const h = r.direction === 1 ? THREE.MathUtils.lerp(r.startY, r.endY, t) : THREE.MathUtils.lerp(r.endY, r.startY, t);
        if (currentY + 0.7 >= h && h > groundY) {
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
    const limit = arenaHalfSize - radius - 0.35;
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
          // Inside box: push out along shallowest axis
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
    cloudGroup.rotation.y = time * 0.012;
    for (let i = 0; i < bouncePads.length; i++) {
      const pad = bouncePads[i];
      pad.ringMesh.position.y = 0.16 + Math.sin(time * 4 + i) * 0.04;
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
