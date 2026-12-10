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
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createGrassTexture(anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(256, 256);
  ctx.fillStyle = '#4fb848';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle mowed grass stripes + blades
  ctx.fillStyle = '#46a940';
  ctx.fillRect(0, 0, 128, 256);

  for (let i = 0; i < 650; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    ctx.fillStyle = Math.random() > 0.5 ? '#5bc753' : '#3d9938';
    ctx.fillRect(x, y, 2, 5);
  }
  return finalizeTexture(canvas, anisotropy, 24, 24);
}

export function createPaverTexture(anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(256, 256);
  ctx.fillStyle = '#d4cfc7';
  ctx.fillRect(0, 0, 256, 256);

  const size = 32;
  for (let y = 0; y < 256; y += size) {
    for (let x = 0; x < 256; x += size) {
      const shade = 204 + Math.floor((Math.random() - 0.5) * 14);
      ctx.fillStyle = `rgb(${shade + 4}, ${shade}, ${shade - 6})`;
      ctx.fillRect(x + 1, y + 1, size - 2, size - 2);
    }
  }
  return finalizeTexture(canvas, anisotropy, 8, 8);
}

export function createCourtTexture(anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(512, 512);
  // Teal/blue school court surface
  ctx.fillStyle = '#1f6e8c';
  ctx.fillRect(0, 0, 512, 512);

  // Inner painted court
  ctx.fillStyle = '#2b86a8';
  ctx.fillRect(28, 28, 456, 456);

  // Outer boundary lines
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 8;
  ctx.strokeRect(28, 28, 456, 456);

  // Center line & circle
  ctx.beginPath();
  ctx.moveTo(28, 256);
  ctx.lineTo(484, 256);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(256, 256, 62, 0, Math.PI * 2);
  ctx.stroke();

  // Key areas (orange paint)
  ctx.fillStyle = '#e66c2c';
  ctx.fillRect(186, 28, 140, 108);
  ctx.strokeRect(186, 28, 140, 108);
  ctx.beginPath();
  ctx.arc(256, 136, 52, 0, Math.PI, false);
  ctx.stroke();

  ctx.fillRect(186, 376, 140, 108);
  ctx.strokeRect(186, 376, 140, 108);
  ctx.beginPath();
  ctx.arc(256, 376, 52, Math.PI, 0, false);
  ctx.stroke();

  return finalizeTexture(canvas, anisotropy, 1, 1);
}

export function createBrickTexture(anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(256, 256);
  ctx.fillStyle = '#c85b42';
  ctx.fillRect(0, 0, 256, 256);

  const rowH = 24;
  const colW = 48;
  for (let r = 0; r < 11; r++) {
    const y = r * rowH;
    const offset = (r % 2) * (colW / 2);
    ctx.fillStyle = '#ded7cc';
    ctx.fillRect(0, y, 256, 3);
    for (let c = -1; c < 7; c++) {
      const x = c * colW + offset;
      const v = Math.floor((Math.random() - 0.5) * 20);
      ctx.fillStyle = `rgb(${198 + v}, ${88 + Math.floor(v * 0.5)}, ${65 + Math.floor(v * 0.4)})`;
      ctx.fillRect(x + 2, y + 3, colW - 4, rowH - 3);
    }
  }
  return finalizeTexture(canvas, anisotropy, 4, 2);
}

export function createWoodTexture(anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(256, 256);
  ctx.fillStyle = '#b97b45';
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
