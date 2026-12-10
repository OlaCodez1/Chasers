import * as THREE from 'three';

function createCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
  clampEdge = false
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = clampEdge ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.wrapT = clampEdge ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createGrassTexture(anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(256, 256);
  ctx.fillStyle = '#60c443';
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = '#56b53a';
  ctx.fillRect(0, 0, 128, 256);

  for (let i = 0; i < 650; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    ctx.fillStyle = Math.random() > 0.5 ? '#72d451' : '#4a9e33';
    ctx.fillRect(x, y, 2, 5);
  }
  return finalizeTexture(canvas, anisotropy, 26, 26);
}

export function createSandTexture(anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(256, 256);
  ctx.fillStyle = '#eab366';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 900; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    ctx.fillStyle = Math.random() > 0.5 ? '#f5c77e' : '#d89b4f';
    ctx.fillRect(x, y, 3, 2);
  }
  return finalizeTexture(canvas, anisotropy, 5, 5);
}

export function createPaverTexture(anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(256, 256);
  // Warm sunlit sandy-peach courtyard pavers matching The School Map 01
  ctx.fillStyle = '#cba184';
  ctx.fillRect(0, 0, 256, 256);

  const size = 32;
  for (let y = 0; y < 256; y += size) {
    const rowShift = ((y / size) % 2) * (size * 0.5);
    for (let x = -size; x < 256 + size; x += size) {
      const jitter = Math.floor((Math.random() - 0.5) * 14);
      const r = 232 + jitter;
      const g = 186 + Math.floor(jitter * 0.85);
      const b = 154 + Math.floor(jitter * 0.75);
      ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
      ctx.fillRect(x + rowShift + 1.5, y + 1.5, size - 3, size - 3);
    }
  }
  return finalizeTexture(canvas, anisotropy, 12, 12);
}

export function createCourtTexture(anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(512, 640);
  // Terracotta red basketball court matching The School Map 01
  ctx.fillStyle = '#be4f3f';
  ctx.fillRect(0, 0, 512, 640);

  // Inner painted court floor
  ctx.fillStyle = '#df6854';
  ctx.fillRect(24, 24, 464, 592);

  // Outer boundary lines
  ctx.strokeStyle = '#fffaf5';
  ctx.lineWidth = 7;
  ctx.strokeRect(24, 24, 464, 592);

  // Center line & circle
  ctx.beginPath();
  ctx.moveTo(24, 320);
  ctx.lineTo(488, 320);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(256, 320, 62, 0, Math.PI * 2);
  ctx.stroke();

  // Top & Bottom Key Paint + Free Throw Circles + 3-Point Arcs
  ctx.fillStyle = '#c85341';
  // Top key
  ctx.fillRect(190, 24, 132, 118);
  ctx.strokeRect(190, 24, 132, 118);
  ctx.beginPath();
  ctx.arc(256, 142, 48, 0, Math.PI, false);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(256, 70, 178, 0.14 * Math.PI, 0.86 * Math.PI, false);
  ctx.stroke();

  // Bottom key
  ctx.fillRect(190, 498, 132, 118);
  ctx.strokeRect(190, 498, 132, 118);
  ctx.beginPath();
  ctx.arc(256, 498, 48, Math.PI, 0, false);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(256, 570, 178, 1.14 * Math.PI, 1.86 * Math.PI, false);
  ctx.stroke();

  return finalizeTexture(canvas, anisotropy, 1, 1, true);
}

export function createBrickTexture(anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(256, 256);
  ctx.fillStyle = '#d96945';
  ctx.fillRect(0, 0, 256, 256);

  const rowH = 24;
  const colW = 48;
  for (let r = 0; r < 11; r++) {
    const y = r * rowH;
    const offset = (r % 2) * (colW / 2);
    ctx.fillStyle = '#e7d5c5';
    ctx.fillRect(0, y, 256, 2.5);
    for (let c = -1; c < 7; c++) {
      const x = c * colW + offset;
      const v = Math.floor((Math.random() - 0.5) * 18);
      ctx.fillStyle = `rgb(${219 + v}, ${108 + Math.floor(v * 0.6)}, ${72 + Math.floor(v * 0.5)})`;
      ctx.fillRect(x + 2, y + 2.5, colW - 4, rowH - 2.5);
    }
  }
  return finalizeTexture(canvas, anisotropy, 3, 2);
}

export function createSchoolStuccoTexture(anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(256, 256);
  // Warm peach-tan school facade color
  ctx.fillStyle = '#e4a787';
  ctx.fillRect(0, 0, 256, 256);

  const rowH = 32;
  for (let y = 0; y < 256; y += rowH) {
    ctx.fillStyle = 'rgba(180, 112, 82, 0.16)';
    ctx.fillRect(0, y, 256, 2);
  }
  for (let i = 0; i < 420; i++) {
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255, 224, 200, 0.14)' : 'rgba(170, 95, 65, 0.10)';
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 6, 4);
  }
  return finalizeTexture(canvas, anisotropy, 4, 2);
}

export function createWoodTexture(anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(256, 256);
  ctx.fillStyle = '#c47e43';
  ctx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 32) {
    ctx.fillStyle = '#8b572c';
    ctx.fillRect(0, y, 256, 2);
    for (let i = 0; i < 12; i++) {
      ctx.fillStyle = 'rgba(92, 54, 22, 0.18)';
      ctx.fillRect(0, y + 4 + Math.random() * 24, 256, 2);
    }
  }
  return finalizeTexture(canvas, anisotropy, 1, 1);
}

export function createChasersSignTexture(anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(512, 128);
  ctx.fillStyle = '#1e3a8a';
  ctx.fillRect(0, 0, 512, 128);

  // Subtle accent bevel border
  ctx.strokeStyle = '#60a5fa';
  ctx.lineWidth = 6;
  ctx.strokeRect(6, 6, 500, 116);

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 72px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('CHASERS', 256, 66);

  return finalizeTexture(canvas, anisotropy, 1, 1, true);
}

export function createChasersBannerTexture(anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(256, 512);
  ctx.fillStyle = '#1d4ed8';
  ctx.fillRect(0, 0, 256, 512);

  // Subtle vertical royal stripe
  ctx.fillStyle = '#2563eb';
  ctx.fillRect(28, 24, 200, 444);

  // Crisp White 3-point Crown Emblem matching The School Map 01
  ctx.strokeStyle = '#ffffff';
  ctx.fillStyle = '#ffffff';
  ctx.lineWidth = 10;
  ctx.lineJoin = 'round';

  ctx.beginPath();
  ctx.moveTo(64, 300);
  ctx.lineTo(54, 195);
  ctx.lineTo(98, 242);
  ctx.lineTo(128, 172);
  ctx.lineTo(158, 242);
  ctx.lineTo(202, 195);
  ctx.lineTo(192, 300);
  ctx.closePath();
  ctx.stroke();

  ctx.fillRect(62, 314, 132, 18);

  return finalizeTexture(canvas, anisotropy, 1, 1, true);
}

export function createClockFaceTexture(anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(256, 256);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 12;
  ctx.beginPath();
  ctx.arc(128, 128, 116, 0, Math.PI * 2);
  ctx.stroke();

  // Hour tick marks
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const inner = i % 3 === 0 ? 84 : 94;
    ctx.lineWidth = i % 3 === 0 ? 7 : 4;
    ctx.beginPath();
    ctx.moveTo(128 + Math.cos(a) * inner, 128 + Math.sin(a) * inner);
    ctx.lineTo(128 + Math.cos(a) * 106, 128 + Math.sin(a) * 106);
    ctx.stroke();
  }

  // Hands (10:10 classic playful pose)
  ctx.lineCap = 'round';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(128, 128);
  ctx.lineTo(84, 90);
  ctx.stroke();

  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(128, 128);
  ctx.lineTo(176, 82);
  ctx.stroke();

  ctx.fillStyle = '#ef4444';
  ctx.beginPath();
  ctx.arc(128, 128, 8, 0, Math.PI * 2);
  ctx.fill();

  return finalizeTexture(canvas, anisotropy, 1, 1, true);
}

export function createChainLinkTexture(anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(128, 128);
  ctx.clearRect(0, 0, 128, 128);

  ctx.strokeStyle = 'rgba(203, 213, 225, 0.88)';
  ctx.lineWidth = 3.2;

  const step = 32;
  for (let i = -128; i <= 256; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 128, 128);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(i, 128);
    ctx.lineTo(i + 128, 0);
    ctx.stroke();
  }

  return finalizeTexture(canvas, anisotropy, 8, 2);
}

export function createInteriorTileTexture(anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(256, 256);
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(0, 0, 256, 256);

  const s = 64;
  for (let y = 0; y < 256; y += s) {
    for (let x = 0; x < 256; x += s) {
      const alt = ((x + y) / s) % 2 === 0;
      ctx.fillStyle = alt ? '#f1f5f9' : '#cbd5e1';
      ctx.fillRect(x + 1, y + 1, s - 2, s - 2);
    }
  }
  return finalizeTexture(canvas, anisotropy, 6, 4);
}

export function createBookshelfTexture(anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(256, 256);
  ctx.fillStyle = '#78350f';
  ctx.fillRect(0, 0, 256, 256);

  const bookColors = ['#ef4444', '#3b82f6', '#eab308', '#22c55e', '#a855f7', '#f97316', '#06b6d4'];
  for (let shelf = 0; shelf < 4; shelf++) {
    const sy = shelf * 64;
    ctx.fillStyle = '#451a03';
    ctx.fillRect(10, sy + 8, 236, 46);

    let bx = 14;
    while (bx < 230) {
      const bw = 10 + Math.floor(Math.random() * 10);
      const bh = 32 + Math.floor(Math.random() * 12);
      ctx.fillStyle = bookColors[Math.floor(Math.random() * bookColors.length)];
      ctx.fillRect(bx, sy + 54 - bh, bw - 2, bh);
      bx += bw;
    }

    ctx.fillStyle = '#92400e';
    ctx.fillRect(0, sy + 54, 256, 10);
  }

  return finalizeTexture(canvas, anisotropy, 1, 1, true);
}

export function createChalkboardTexture(anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(512, 256);
  ctx.fillStyle = '#14532d';
  ctx.fillRect(0, 0, 512, 256);

  ctx.strokeStyle = '#b45309';
  ctx.lineWidth = 14;
  ctx.strokeRect(7, 7, 498, 242);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.fillText('CHASERS ACADEMY', 42, 72);
  ctx.font = '22px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(226, 232, 240, 0.78)';
  ctx.fillText('1. Run Fast   2. Tag!   3. Survive', 42, 128);
  ctx.fillText('Recess Rules: Watch the Clock!', 42, 174);

  return finalizeTexture(canvas, anisotropy, 1, 1, true);
}
