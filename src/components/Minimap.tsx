import { useEffect, useRef, useState } from 'react';
import { Eye, EyeOff, Maximize2, Minimize2 } from 'lucide-react';
import { GameMode, MinimapActor } from '../game/types';
import { MapRect } from '../game/world';

interface MinimapProps {
  actors: MinimapActor[];
  mapRects: MapRect[];
  arenaHalfSize: number;
  mode: GameMode;
  stormRadius: number;
  visible: boolean;
  size: 'sm' | 'md';
  onToggleVisible: () => void;
  onToggleSize: () => void;
}

const ROLE_DOT_COLORS: Record<MinimapActor['role'], string> = {
  chaser: '#f97316',
  runner: '#38bdf8',
  seeker: '#ef4444',
  hider: '#a855f7',
  infected: '#84cc16',
  survivor: '#38bdf8',
  contender: '#eab308',
  eliminated: '#64748b',
};

export function Minimap({
  actors,
  mapRects,
  arenaHalfSize,
  mode,
  stormRadius,
  visible,
  size,
  onToggleVisible,
  onToggleSize,
}: MinimapProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isNarrow, setIsNarrow] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false
  );

  useEffect(() => {
    const onResize = () => setIsNarrow(window.innerWidth < 640);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const pxSize = isNarrow ? (size === 'md' ? 112 : 88) : size === 'md' ? 160 : 120;

  useEffect(() => {
    if (!visible) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = pxSize * dpr;
    canvas.height = pxSize * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const half = pxSize / 2;
    ctx.clearRect(0, 0, pxSize, pxSize);

    // Circular Radar Clip (matches spec sheet "In-Game Look")
    ctx.save();
    ctx.beginPath();
    ctx.arc(half, half, half - 2, 0, Math.PI * 2);
    ctx.clip();

    // Dark translucent radar backdrop
    ctx.fillStyle = '#0f2537';
    ctx.fillRect(0, 0, pxSize, pxSize);

    const toMap = (v: number) => ((v + arenaHalfSize) / (arenaHalfSize * 2)) * pxSize;
    const scale = pxSize / (arenaHalfSize * 2);

    // Subtle radar rings & crosshairs
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.18)';
    ctx.lineWidth = 1;
    for (const rFrac of [0.32, 0.64]) {
      ctx.beginPath();
      ctx.arc(half, half, half * rFrac, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(half, 0);
    ctx.lineTo(half, pxSize);
    ctx.moveTo(0, half);
    ctx.lineTo(pxSize, half);
    ctx.stroke();

    // Schoolyard landmarks
    for (const r of mapRects) {
      const rx = toMap(r.x - r.w / 2);
      const rz = toMap(r.z - r.d / 2);
      ctx.fillStyle =
        r.kind === 'building'
          ? 'rgba(217, 119, 6, 0.55)'
          : r.kind === 'court'
            ? 'rgba(14, 165, 233, 0.5)'
            : r.kind === 'playground'
              ? 'rgba(250, 204, 21, 0.55)'
              : r.kind === 'paver'
                ? 'rgba(148, 163, 184, 0.35)'
                : 'rgba(34, 197, 94, 0.45)';
      ctx.fillRect(rx, rz, r.w * scale, r.d * scale);
    }

    // Shrinking storm ring
    if (mode === 'last_standing') {
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(half, half, stormRadius * scale, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Actors
    for (const a of actors) {
      if (!a.visibleOnMap) continue;
      const ax = toMap(a.x);
      const az = toMap(a.z);

      if (a.isPlayer) {
        // FOV cone + directional white arrow
        ctx.save();
        ctx.translate(ax, az);
        ctx.rotate(-a.yaw + Math.PI);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, 22, -Math.PI / 2 - 0.45, -Math.PI / 2 + 0.45);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(0, -6.5);
        ctx.lineTo(4.5, 4.5);
        ctx.lineTo(0, 2.2);
        ctx.lineTo(-4.5, 4.5);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      } else {
        ctx.beginPath();
        ctx.arc(ax, az, 3.6, 0, Math.PI * 2);
        ctx.fillStyle = a.frozen ? '#7dd3fc' : ROLE_DOT_COLORS[a.role];
        ctx.fill();
        ctx.lineWidth = 1;
        ctx.strokeStyle = '#0f172a';
        ctx.stroke();
      }
    }

    ctx.restore();

    // Outer glowing radar rim
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.65)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(half, half, half - 1.5, 0, Math.PI * 2);
    ctx.stroke();
  }, [actors, mapRects, arenaHalfSize, mode, stormRadius, visible, pxSize]);

  if (!visible) {
    return (
      <button
        type="button"
        onClick={onToggleVisible}
        className="flex items-center gap-1.5 rounded-lg bg-slate-950/85 border border-white/15 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-900 transition-colors cursor-pointer"
        title="Show Radar (M)"
      >
        <Eye className="w-3.5 h-3.5" />
        <span>Radar</span>
      </button>
    );
  }

  return (
    <div className="flex flex-col items-end gap-1.5">
      <div className="relative">
        <canvas
          ref={canvasRef}
          style={{ width: pxSize, height: pxSize }}
          className="block rounded-full shadow-xl"
        />
        <div className="absolute -bottom-1 right-0 flex items-center gap-1 rounded-lg bg-slate-950/90 border border-white/15 px-1.5 py-0.5">
          <button
            type="button"
            onClick={onToggleSize}
            className="p-0.5 rounded hover:bg-white/10 text-slate-300 hover:text-white transition-colors cursor-pointer"
            title="Resize Radar"
          >
            {size === 'md' ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
          </button>
          <button
            type="button"
            onClick={onToggleVisible}
            className="p-0.5 rounded hover:bg-white/10 text-slate-300 hover:text-white transition-colors cursor-pointer"
            title="Hide Radar (M)"
          >
            <EyeOff className="w-3 h-3" />
          </button>
        </div>
      </div>
    </div>
  );
}
