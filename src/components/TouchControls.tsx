import { useRef, useState } from 'react';
import { ArrowUp, Footprints, Lock, RefreshCw, Shield } from 'lucide-react';
import { ChasersEngine } from '../game/engine';
import { HUDState } from '../game/types';

interface TouchControlsProps {
  engineRef: React.RefObject<ChasersEngine | null>;
  actionLabel: string;
  hud: HUDState;
}

export function TouchControls({ engineRef, actionLabel, hud }: TouchControlsProps) {
  const [knob, setKnob] = useState({ x: 0, y: 0, active: false });
  const [sprintBtnDown, setSprintBtnDown] = useState(false);

  const joyPointerId = useRef<number | null>(null);
  const joyOrigin = useRef({ x: 0, y: 0 });
  const joySprintRef = useRef(false);
  const btnSprintRef = useRef(false);

  const lookPointerId = useRef<number | null>(null);
  const lookLast = useRef({ x: 0, y: 0 });

  const maxRadius = 40;

  const syncSprint = () => {
    if (engineRef.current) {
      engineRef.current.touchInput.sprint = joySprintRef.current || btnSprintRef.current;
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
      joySprintRef.current = dist > maxRadius * 0.85;
      syncSprint();
    }
  };

  const onJoyDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    engineRef.current?.unlockAudio();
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
    joySprintRef.current = false;
    setKnob({ x: 0, y: 0, active: false });
    if (engineRef.current) {
      engineRef.current.touchInput.moveX = 0;
      engineRef.current.touchInput.moveZ = 0;
      syncSprint();
    }
  };

  const onLookDown = (e: React.PointerEvent<HTMLDivElement>) => {
    engineRef.current?.unlockAudio();
    lookPointerId.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    lookLast.current = { x: e.clientX, y: e.clientY };
  };

  const onLookMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current !== e.pointerId) return;
    const dx = e.clientX - lookLast.current.x;
    const dy = e.clientY - lookLast.current.y;
    lookLast.current = { x: e.clientX, y: e.clientY };
    engineRef.current?.applyCameraDelta(dx * 1.45, dy * 1.45);
  };

  const onLookUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current === e.pointerId) {
      lookPointerId.current = null;
    }
  };

  const showPropControls = hud.mode === 'prop_hunt' && hud.playerRole === 'hider' && !hud.playerFrozen;
  const showCrouch = !hud.playerFrozen && hud.playerRole !== 'eliminated';

  return (
    <div className="pointer-events-none fixed inset-0 z-20 select-none touch-none">
      {/* Right half drag-look surface (sits behind action buttons) */}
      <div
        onPointerDown={onLookDown}
        onPointerMove={onLookMove}
        onPointerUp={onLookUp}
        onPointerCancel={onLookUp}
        className="pointer-events-auto absolute right-0 top-0 bottom-0 left-[40%] touch-none"
      />

      {/* Left Virtual Thumbstick */}
      <div
        onPointerDown={onJoyDown}
        onPointerMove={onJoyMove}
        onPointerUp={onJoyUp}
        onPointerCancel={onJoyUp}
        className="pointer-events-auto absolute bottom-[max(1rem,env(safe-area-inset-bottom))] left-[max(1rem,env(safe-area-inset-left))] sm:bottom-8 sm:left-8 w-24 h-24 sm:w-32 sm:h-32 rounded-full bg-slate-950/55 border-2 border-white/25 flex items-center justify-center touch-none shadow-lg"
      >
        <div
          style={{
            transform: `translate(${knob.x}px, ${knob.y}px)`,
          }}
          className={`w-11 h-11 sm:w-14 sm:h-14 rounded-full border-2 border-white/80 transition-colors ${
            knob.active ? 'bg-sky-400/85' : 'bg-white/30'
          }`}
        />
      </div>

      {/* Right Action Cluster */}
      <div className="pointer-events-auto absolute bottom-[max(1rem,env(safe-area-inset-bottom))] right-[max(1rem,env(safe-area-inset-right))] sm:bottom-8 sm:right-8 flex flex-col items-end gap-2 touch-none z-10">
        {/* Contextual secondary controls (Crouch + Prop Hunt Cycle/Lock) */}
        <div className="flex items-center gap-2">
          {showPropControls && (
            <>
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  engineRef.current?.unlockAudio();
                  engineRef.current?.cyclePlayerProp();
                }}
                className="flex items-center gap-1 px-3 py-1.5 rounded-full bg-slate-950/80 border border-white/25 text-[11px] font-semibold text-white active:scale-95"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Prop</span>
              </button>
              {hud.playerProp && (
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    engineRef.current?.unlockAudio();
                    engineRef.current?.togglePropLock();
                  }}
                  className={`flex items-center gap-1 px-3 py-1.5 rounded-full border text-[11px] font-semibold active:scale-95 ${
                    hud.propLocked
                      ? 'bg-pink-500 border-pink-300 text-slate-950'
                      : 'bg-slate-950/80 border-white/25 text-white'
                  }`}
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>{hud.propLocked ? 'Locked' : 'Lock'}</span>
                </button>
              )}
            </>
          )}

          {showCrouch && (
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                engineRef.current?.unlockAudio();
                engineRef.current?.togglePlayerCrouch();
              }}
              className={`flex items-center gap-1 px-3 py-1.5 rounded-full border text-[11px] font-semibold active:scale-95 ${
                hud.playerCrouching
                  ? 'bg-violet-500 border-violet-300 text-white'
                  : 'bg-slate-950/80 border-white/25 text-slate-100'
              }`}
            >
              <Shield className="w-3.5 h-3.5" />
              <span>{hud.playerCrouching ? 'Standing' : 'Crouch'}</span>
            </button>
          )}
        </div>

        {/* Primary Circular Touch Buttons (Spec-sheet style) */}
        <div className="flex items-end gap-2.5 sm:gap-3">
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              engineRef.current?.unlockAudio();
              e.currentTarget.setPointerCapture(e.pointerId);
              btnSprintRef.current = true;
              setSprintBtnDown(true);
              syncSprint();
            }}
            onPointerUp={() => {
              btnSprintRef.current = false;
              setSprintBtnDown(false);
              syncSprint();
            }}
            onPointerCancel={() => {
              btnSprintRef.current = false;
              setSprintBtnDown(false);
              syncSprint();
            }}
            className={`w-13 h-13 sm:w-14 sm:h-14 rounded-full border backdrop-blur-sm flex flex-col items-center justify-center text-[10px] font-bold active:scale-95 transition-transform shadow-lg ${
              sprintBtnDown
                ? 'bg-emerald-400 border-emerald-200 text-slate-950'
                : 'bg-slate-950/75 border-white/25 text-white'
            }`}
            aria-label="Sprint"
          >
            <Footprints className="w-4 h-4" />
            <span>Sprint</span>
          </button>

          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              engineRef.current?.unlockAudio();
              if (engineRef.current) engineRef.current.touchInput.actionPressed = true;
            }}
            className={`w-15 h-15 sm:w-16 sm:h-16 rounded-full border-2 text-xs font-extrabold active:scale-95 transition-transform px-2 text-center shadow-xl ${
              actionLabel === 'Tag'
                ? 'bg-red-500/95 border-red-200/80 text-white'
                : actionLabel === 'Rescue'
                  ? 'bg-emerald-400/95 border-emerald-200/80 text-slate-950'
                  : actionLabel === 'Morph'
                    ? 'bg-pink-400/95 border-pink-200/80 text-slate-950'
                    : 'bg-amber-400/95 border-amber-200/80 text-slate-950'
            }`}
          >
            {actionLabel}
          </button>

          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              engineRef.current?.unlockAudio();
              if (engineRef.current) engineRef.current.touchInput.jumpPressed = true;
            }}
            className="w-16 h-16 sm:w-18 sm:h-18 rounded-full bg-sky-500/92 border-2 border-sky-200/80 flex flex-col items-center justify-center text-[11px] font-extrabold text-slate-950 active:scale-95 transition-transform shadow-xl"
            aria-label="Jump"
          >
            <ArrowUp className="w-6 h-6 stroke-[2.75]" />
          </button>
        </div>
      </div>
    </div>
  );
}
