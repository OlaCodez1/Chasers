import { useRef, useState } from 'react';
import { ChasersEngine } from '../game/engine';

interface TouchControlsProps {
  engineRef: React.RefObject<ChasersEngine | null>;
  actionLabel: string;
}

export function TouchControls({ engineRef, actionLabel }: TouchControlsProps) {
  const [knob, setKnob] = useState({ x: 0, y: 0, active: false });
  const joyPointerId = useRef<number | null>(null);
  const joyOrigin = useRef({ x: 0, y: 0 });
  const lookPointerId = useRef<number | null>(null);
  const lookLast = useRef({ x: 0, y: 0 });

  const maxRadius = 44;

  const onJoyDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    joyPointerId.current = e.pointerId;
    const rect = e.currentTarget.getBoundingClientRect();
    joyOrigin.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    updateJoy(e.clientX, e.clientY);
  };

  const onJoyMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerId.current !== e.pointerId) return;
    updateJoy(e.clientX, e.clientY);
  };

  const onJoyUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerId.current !== e.pointerId) return;
    joyPointerId.current = null;
    setKnob({ x: 0, y: 0, active: false });
    if (engineRef.current) {
      engineRef.current.touchInput.moveX = 0;
      engineRef.current.touchInput.moveZ = 0;
      engineRef.current.touchInput.sprint = false;
    }
  };

  const updateJoy = (cx: number, cy: number) => {
    const dx = cx - joyOrigin.current.x;
    const dy = cy - joyOrigin.current.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, maxRadius);
    const angle = Math.atan2(dy, dx);
    const kx = Math.cos(angle) * clamped;
    const ky = Math.sin(angle) * clamped;
    setKnob({ x: kx, y: ky, active: true });

    if (engineRef.current) {
      engineRef.current.touchInput.moveX = kx / maxRadius;
      engineRef.current.touchInput.moveZ = ky / maxRadius;
      engineRef.current.touchInput.sprint = dist > maxRadius * 0.85;
    }
  };

  const onLookDown = (e: React.PointerEvent<HTMLDivElement>) => {
    lookPointerId.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    lookLast.current = { x: e.clientX, y: e.clientY };
  };

  const onLookMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current !== e.pointerId) return;
    const dx = e.clientX - lookLast.current.x;
    const dy = e.clientY - lookLast.current.y;
    lookLast.current = { x: e.clientX, y: e.clientY };
    engineRef.current?.applyCameraDelta(dx * 1.4, dy * 1.4);
  };

  const onLookUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current === e.pointerId) {
      lookPointerId.current = null;
    }
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-20 select-none">
      {/* Right half drag-look surface */}
      <div
        onPointerDown={onLookDown}
        onPointerMove={onLookMove}
        onPointerUp={onLookUp}
        onPointerCancel={onLookUp}
        className="pointer-events-auto absolute right-0 top-16 bottom-28 left-1/2"
      />

      {/* Left Virtual Thumbstick */}
      <div
        onPointerDown={onJoyDown}
        onPointerMove={onJoyMove}
        onPointerUp={onJoyUp}
        onPointerCancel={onJoyUp}
        className="pointer-events-auto absolute bottom-8 left-7 w-32 h-32 rounded-full bg-slate-950/60 border-2 border-white/25 flex items-center justify-center touch-none"
      >
        <div
          style={{
            transform: `translate(${knob.x}px, ${knob.y}px)`,
          }}
          className={`w-14 h-14 rounded-full border-2 border-white/70 transition-colors ${
            knob.active ? 'bg-sky-400/80' : 'bg-white/30'
          }`}
        />
      </div>

      {/* Right Action Cluster */}
      <div className="pointer-events-auto absolute bottom-8 right-7 flex items-end gap-3">
        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            if (engineRef.current) engineRef.current.touchInput.sprint = true;
          }}
          onPointerUp={() => {
            if (engineRef.current) engineRef.current.touchInput.sprint = false;
          }}
          onPointerCancel={() => {
            if (engineRef.current) engineRef.current.touchInput.sprint = false;
          }}
          className="w-14 h-14 rounded-full bg-slate-950/75 border border-white/25 text-xs font-semibold text-white active:scale-95 transition-transform"
        >
          Sprint
        </button>
        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            if (engineRef.current) engineRef.current.touchInput.actionPressed = true;
          }}
          className="w-16 h-16 rounded-full bg-amber-500/90 border border-amber-200/60 text-xs font-bold text-slate-950 active:scale-95 transition-transform px-2 text-center"
        >
          {actionLabel}
        </button>
        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            if (engineRef.current) engineRef.current.touchInput.jumpPressed = true;
          }}
          className="w-16 h-16 rounded-full bg-sky-500/90 border border-sky-200/60 text-xs font-bold text-slate-950 active:scale-95 transition-transform"
        >
          Jump
        </button>
      </div>
    </div>
  );
}
