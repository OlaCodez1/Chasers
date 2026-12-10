import { useEffect, useRef, useState } from 'react';
import { Eye, EyeOff, Maximize2, Minimize2 } from 'lucide-react';
import { ActorRole, GameMode, MinimapActor } from '../game/types';
import { MapRect } from '../game/world';

interface MinimapProps {
  actors: MinimapActor[];
  mapRects: MapRect[];
  arenaHalfSize: number;
  mode: GameMode;
  playerRole: ActorRole;
  stormRadius: number;
  visible: boolean;
  size: 'sm' | 'md';
  onToggleVisible: () => void;
  onToggleSize: () => void;
}

const ROLE_DOT_COLORS: Record<MinimapActor['role'], string> = {
  chaser: '#ef4444',
  runner: '#38bdf8',
  seeker: '#ef4444',
  hider: '#a855f7',
  infected: '#84cc16',
  survivor: '#38bdf8',
  contender: '#eab308',
  eliminated: '#64748b',
};

function isHunter(role: ActorRole): boolean {
  return role === 'chaser' || role === 'seeker' || role === 'infected';
}

export function Minimap({
  actors,
  mapRects,
  arenaHalfSize,
  mode,
  playerRole,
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

    ctx.save();
    ctx.beginPath();
    ctx.arc(half, half, half - 2, 0, Math.PI * 2);
    ctx.clip();

    ctx.fillStyle = '#0c1c2c';
    ctx.fillRect(0, 0, pxSize, pxSize);

    const toMap = (v: number) => ((v + arenaHalfSize) / (arenaHalfSize * 2)) * pxSize;
    const scale = pxSize / (arenaHalfSize * 2);

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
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

    for (const r of mapRects) {
      const rx = toMap(r.x - r.w / 2);
      const rz = toMap(r.z - r.d / 2);
      ctx.fillStyle =
        r.kind === 'building'
          ? 'rgba(217, 119, 6, 0.55)'
          : r.kind === 'court'
            ? 'rgba(239, 68, 68, 0.42)'
            : r.kind === 'playground'
              ? 'rgba(250, 204, 21, 0.52)'
              : r.kind === 'paver'
                ? 'rgba(148, 163, 184, 0.32)'
                : 'rgba(34, 197, 94, 0.42)';
      ctx.fillRect(rx, rz, r.w * scale, r.d * scale);
    }

    if (mode === 'last_standing') {
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(half, half, stormRadius * scale, 0, Math.PI * 2);
      ctx.stroke();
    }

    const playerIsHunter = isHunter(playerRole);

    for (const a of actors) {
      if (!a.visibleOnMap) continue;
      const ax = toMap(a.x);
      const az = toMap(a.z);

      if (a.isPlayer) {
        ctx.save();
        ctx.translate(ax, az);
        ctx.rotate(-a.yaw + Math.PI);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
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
        const actorIsHunter = isHunter(a.role);
        const hostile =
          mode === 'last_standing'
            ? a.role === 'contender' && playerRole === 'contender'
            : actorIsHunter !== playerIsHunter;

        if (actorIsHunter && hostile) {
          // High-visibility Crimson Danger Diamond + Halo
          ctx.beginPath();
          ctx.arc(ax, az, 7.5, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(239, 68, 68, 0.28)';
          ctx.fill();

          ctx.save();
          ctx.translate(ax, az);
          ctx.rotate(Math.PI / 4);
          ctx.fillStyle = '#ef4444';
          ctx.strokeStyle = '#fef08a';
          ctx.lineWidth = 1.2;
          ctx.fillRect(-3.6, -3.6, 7.2, 7.2);
          ctx.strokeRect(-3.6, -3.6, 7.2, 7.2);
          ctx.restore();
        } else if (a.frozen) {
          ctx.beginPath();
          ctx.arc(ax, az, 5.2, 0, Math.PI * 2);
          ctx.fillStyle = '#7dd3fc';
          ctx.fill();
          ctx.lineWidth = 1.5;
          ctx.strokeStyle = '#ffffff';
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.arc(ax, az, hostile ? 4.2 : 3.4, 0, Math.PI * 2);
          ctx.fillStyle = hostile && mode === 'last_standing' ? '#f59e0b' : ROLE_DOT_COLORS[a.role];
          ctx.fill();
          ctx.lineWidth = 1;
          ctx.strokeStyle = '#0f172a';
          ctx.stroke();
        }
      }
    }

    ctx.restore();

    ctx.strokeStyle = 'rgba(125, 211, 252, 0.7)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(half, half, half - 1.5, 0, Math.PI * 2);
    ctx.stroke();
  }, [actors, mapRects, arenaHalfSize, mode, playerRole, stormRadius, visible, pxSize]);

  if (!visible) {
    return (
      <button
        type="button"
        onClick={onToggleVisible}
        className="flex items-center gap-1.5 rounded-lg bg-slate-950/88 backdrop-blur-sm border border-white/15 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-900 transition-colors cursor-pointer"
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
          className="block rounded-full shadow-2xl"
        />
        <div className="absolute -bottom-1 right-0 flex items-center gap-1 rounded-lg bg-slate-950/92 border border-white/15 px-1.5 py-0.5">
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
