import { Clock, Pause, Snowflake, Zap } from 'lucide-react';
import { GAME_MODES, HUDState } from '../game/types';
import { MapRect } from '../game/world';
import { Minimap } from './Minimap';

interface GameHUDProps {
  hud: HUDState;
  mapRects: MapRect[];
  arenaHalfSize: number;
  showMinimap: boolean;
  minimapSize: 'sm' | 'md';
  onToggleMinimap: () => void;
  onToggleMinimapSize: () => void;
  onPause: () => void;
}

const ROLE_LABELS: Record<HUDState['playerRole'], { text: string; bg: string }> = {
  chaser: { text: 'Chaser', bg: 'bg-orange-500 text-slate-950' },
  runner: { text: 'Runner', bg: 'bg-sky-400 text-slate-950' },
  seeker: { text: 'Seeker', bg: 'bg-red-500 text-white' },
  hider: { text: 'Hider', bg: 'bg-violet-500 text-white' },
  infected: { text: 'Infected', bg: 'bg-lime-400 text-slate-950' },
  survivor: { text: 'Survivor', bg: 'bg-sky-400 text-slate-950' },
  contender: { text: 'Contender', bg: 'bg-amber-400 text-slate-950' },
  eliminated: { text: 'Spectating', bg: 'bg-slate-700 text-slate-200' },
};

function formatClock(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m.toString().padStart(2, '0')}:${rem.toString().padStart(2, '0')}`;
}

export function GameHUD({
  hud,
  mapRects,
  arenaHalfSize,
  showMinimap,
  minimapSize,
  onToggleMinimap,
  onToggleMinimapSize,
  onPause,
}: GameHUDProps) {
  const modeInfo = GAME_MODES.find((m) => m.id === hud.mode)!;
  const roleBadge = ROLE_LABELS[hud.playerRole];

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-3 sm:p-5">
      {/* Top Row: Mode + Time Card (Left, matching spec sheet!), Role/Room + Pause (Center/Left), Radar Minimap (Right) */}
      <div className="flex items-start justify-between gap-3">
        {/* Top-Left: Spec-Inspired Match Card + Notifications */}
        <div className="flex flex-col items-start gap-2.5">
          <div className="flex items-start gap-2">
            <div className="rounded-xl bg-slate-950/88 border border-white/15 px-3.5 py-2.5 shadow-xl min-w-[148px]">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-bold text-white">{modeInfo.title}</span>
                <span className={`px-2 py-0.5 rounded text-[11px] font-bold ${roleBadge.bg}`}>
                  {hud.playerFrozen ? 'Frozen' : roleBadge.text}
                </span>
              </div>

              <div className="flex items-center gap-1.5 mt-1.5 text-white">
                <Clock className="w-4 h-4 text-slate-300" />
                <span className="font-mono-tabular text-xl font-bold tracking-tight">
                  {hud.phase === 'hiding'
                    ? formatClock(hud.countdownRemaining)
                    : formatClock(hud.timeRemaining)}
                </span>
              </div>

              <div className="text-[11px] text-slate-300 mt-1">
                {hud.aliveRunners} Active
                {hud.mode === 'freeze_tag' ? ` · ${hud.frozenCount} Frozen` : ''}
                {hud.isOnline && hud.roomCode ? ` · Room ${hud.roomCode}` : ''}
              </div>
            </div>

            <button
              type="button"
              onClick={onPause}
              className="pointer-events-auto flex items-center gap-1.5 rounded-xl bg-slate-950/85 border border-white/15 px-3 py-2 text-xs font-semibold text-slate-100 hover:bg-slate-900 transition-colors cursor-pointer"
              title="Pause (Esc)"
            >
              <Pause className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Pause</span>
            </button>
          </div>

          <div className="space-y-1 max-w-[260px]">
            {hud.notifications.map((n) => (
              <div
                key={n.id}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium border bg-slate-950/84 ${
                  n.tone === 'success'
                    ? 'border-emerald-400/40 text-emerald-200'
                    : n.tone === 'danger'
                      ? 'border-red-400/40 text-red-200'
                      : n.tone === 'warning'
                        ? 'border-amber-400/40 text-amber-200'
                        : 'border-white/10 text-slate-200'
                }`}
              >
                {n.text}
              </div>
            ))}
          </div>
        </div>

        {/* Top-Right: Circular Radar Minimap */}
        <div className="pointer-events-auto">
          <Minimap
            actors={hud.minimapActors}
            mapRects={mapRects}
            arenaHalfSize={arenaHalfSize}
            mode={hud.mode}
            stormRadius={hud.stormRadius}
            visible={showMinimap}
            size={minimapSize}
            onToggleVisible={onToggleMinimap}
            onToggleSize={onToggleMinimapSize}
          />
        </div>
      </div>

      {/* Phase Banners (Countdown / Hiding / Freeze Storm / Frozen Alert) */}
      <div className="flex flex-col items-center gap-2 pointer-events-none">
        {hud.phase === 'countdown' && (
          <div className="rounded-2xl bg-slate-950/88 border border-white/15 px-8 py-4 text-center shadow-2xl">
            <div className="text-xs font-semibold text-slate-300">Get Ready</div>
            <div className="font-display font-extrabold text-5xl text-amber-400 font-mono-tabular mt-1">
              {Math.max(1, Math.ceil(hud.countdownRemaining))}
            </div>
          </div>
        )}

        {hud.phase === 'hiding' && (
          <div className="rounded-xl bg-violet-950/90 border border-violet-400/40 px-5 py-2 text-xs sm:text-sm font-semibold text-violet-100 shadow-lg">
            {hud.playerRole === 'seeker'
              ? `Waiting for Hiders (${Math.ceil(hud.countdownRemaining)}s)`
              : `Hiding Phase — Find cover before Seekers release (${Math.ceil(hud.countdownRemaining)}s)`}
          </div>
        )}

        {hud.stormActive && hud.phase === 'playing' && (
          <div className="flex items-center gap-2 rounded-xl bg-sky-950/90 border border-sky-400/40 px-4 py-1.5 text-xs font-semibold text-sky-100">
            <Snowflake className="w-4 h-4 text-sky-300" />
            <span>Freeze Storm Active — Chasers move faster!</span>
          </div>
        )}

        {hud.playerFrozen && (
          <div className="rounded-xl bg-sky-950/92 border border-sky-300/50 px-5 py-2.5 text-center shadow-xl">
            <div className="text-sm font-bold text-sky-100">You are Frozen in Ice!</div>
            <div className="text-xs text-sky-300 mt-0.5">
              Wait for a Runner to thaw you ({Math.round(hud.rescueProgress * 100)}%)
            </div>
          </div>
        )}

        {hud.canRescue && hud.rescueProgress > 0 && (
          <div className="rounded-xl bg-emerald-950/92 border border-emerald-400/50 px-4 py-2 text-center shadow-lg">
            <div className="text-xs font-bold text-emerald-200">
              Rescuing teammate — {Math.round(hud.rescueProgress * 100)}%
            </div>
          </div>
        )}
      </div>

      {/* Bottom Row: Spec-Inspired Green Stamina Bar (Bottom-Left) + Contextual Action Prompt (Bottom-Center) */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        {/* Bottom-Left Stamina Bar */}
        <div className="rounded-xl bg-slate-950/88 border border-white/15 px-3.5 py-2.5 shadow-xl flex items-center gap-3 w-fit">
          <div className="w-7 h-7 rounded-lg bg-amber-400/20 flex items-center justify-center text-amber-300 shrink-0">
            <Zap className="w-4 h-4 fill-current" />
          </div>
          <div className="w-36 sm:w-44">
            <div className="flex justify-between text-[11px] font-bold text-slate-200 mb-1">
              <span>Stamina</span>
              <span className="font-mono-tabular">{Math.round(hud.stamina)}%</span>
            </div>
            <div className="h-2.5 rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-lime-400 to-emerald-400 transition-all duration-75"
                style={{ width: `${(hud.stamina / hud.maxStamina) * 100}%` }}
              />
            </div>
          </div>
          <div className="hidden md:flex items-center gap-2.5 text-xs text-slate-300 border-l border-white/10 pl-3 font-mono-tabular">
            <span>Tags: {hud.tagsLanded}</span>
            {hud.mode === 'freeze_tag' && <span>Rescues: {hud.rescuesMade}</span>}
            {hud.playerProp && <span className="text-pink-300">Prop: {hud.playerProp}</span>}
          </div>
        </div>

        {/* Contextual Action Prompt */}
        {hud.actionPrompt && (
          <div className="rounded-xl bg-slate-950/88 border border-white/15 px-4 py-2 text-xs font-semibold text-amber-300 shadow-lg self-center sm:self-end">
            {hud.actionPrompt}
          </div>
        )}
      </div>
    </div>
  );
}
