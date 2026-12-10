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
  touchActive?: boolean;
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
  touchActive = false,
  onToggleMinimap,
  onToggleMinimapSize,
  onPause,
}: GameHUDProps) {
  const modeInfo = GAME_MODES.find((m) => m.id === hud.mode)!;
  const roleBadge = ROLE_LABELS[hud.playerRole];

  const staminaBar = (
    <div className="rounded-xl bg-slate-950/88 border border-white/15 px-3 py-2 shadow-xl flex items-center gap-2.5 w-fit">
      <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-amber-400/20 flex items-center justify-center text-amber-300 shrink-0">
        <Zap className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-current" />
      </div>
      <div className={touchActive ? 'w-28 sm:w-36' : 'w-36 sm:w-44'}>
        <div className="flex justify-between text-[10px] sm:text-[11px] font-bold text-slate-200 mb-1">
          <span>Stamina</span>
          <span className="font-mono-tabular">{Math.round(hud.stamina)}%</span>
        </div>
        <div className="h-2 sm:h-2.5 rounded-full bg-slate-800 overflow-hidden">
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
  );

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between safe-edges sm:p-5">
      {/* Top Row: Mode + Time Card (Left), Radar Minimap (Right) */}
      <div className="flex items-start justify-between gap-2 sm:gap-3">
        {/* Top-Left: Spec-Inspired Match Card + Stamina (on Touch) + Notifications */}
        <div className="flex flex-col items-start gap-2">
          <div className="flex items-start gap-1.5 sm:gap-2">
            <div className="rounded-xl bg-slate-950/88 border border-white/15 px-3 py-2 sm:px-3.5 sm:py-2.5 shadow-xl min-w-[132px] sm:min-w-[152px]">
              <div className="flex items-center justify-between gap-2 sm:gap-3">
                <span className="text-[11px] sm:text-xs font-bold text-white truncate max-w-[90px] sm:max-w-none">
                  {modeInfo.title}
                </span>
                <span className={`px-1.5 sm:px-2 py-0.5 rounded text-[10px] sm:text-[11px] font-bold ${roleBadge.bg}`}>
                  {hud.playerFrozen ? 'Frozen' : roleBadge.text}
                </span>
              </div>

              <div className="flex items-center gap-1.5 mt-1 text-white">
                <Clock className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-slate-300" />
                <span className="font-mono-tabular text-lg sm:text-xl font-bold tracking-tight">
                  {hud.phase === 'hiding'
                    ? formatClock(hud.countdownRemaining)
                    : formatClock(hud.timeRemaining)}
                </span>
              </div>

              <div className="text-[10px] sm:text-[11px] text-slate-300 mt-0.5">
                {hud.aliveRunners} Active
                {hud.mode === 'freeze_tag' ? ` · ${hud.frozenCount} Frozen` : ''}
                {hud.isOnline && hud.roomCode ? ` · ${hud.roomCode}` : ''}
              </div>
            </div>

            <button
              type="button"
              onClick={onPause}
              className="pointer-events-auto flex items-center gap-1.5 rounded-xl bg-slate-950/85 border border-white/15 p-2 sm:px-3 sm:py-2 text-xs font-semibold text-slate-100 hover:bg-slate-900 transition-colors cursor-pointer"
              title="Pause (Esc)"
              aria-label="Pause Match"
            >
              <Pause className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
              <span className="hidden sm:inline">Pause</span>
            </button>
          </div>

          {/* On mobile/touch devices, place Stamina bar here so bottom corners stay clear for thumbs */}
          {touchActive && staminaBar}

          <div className="space-y-1 max-w-[200px] sm:max-w-[260px]">
            {(touchActive ? hud.notifications.slice(0, 2) : hud.notifications).map((n) => (
              <div
                key={n.id}
                className={`rounded-lg px-2.5 py-1 text-[11px] sm:text-xs font-medium border bg-slate-950/84 ${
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
        <div className="pointer-events-auto shrink-0">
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
          <div className="rounded-xl bg-violet-950/90 border border-violet-400/40 px-4 sm:px-5 py-2 text-xs sm:text-sm font-semibold text-violet-100 shadow-lg text-center max-w-[85vw]">
            {hud.playerRole === 'seeker'
              ? `Waiting for Hiders (${Math.ceil(hud.countdownRemaining)}s)`
              : `Hiding Phase — Find cover (${Math.ceil(hud.countdownRemaining)}s)`}
          </div>
        )}

        {hud.stormActive && hud.phase === 'playing' && (
          <div className="flex items-center gap-2 rounded-xl bg-sky-950/90 border border-sky-400/40 px-4 py-1.5 text-xs font-semibold text-sky-100">
            <Snowflake className="w-4 h-4 text-sky-300" />
            <span>Freeze Storm Active!</span>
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

      {/* Bottom Row (Desktop Stamina + Action Prompt; Hidden on Touch so thumbs have clear space) */}
      {!touchActive ? (
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          {staminaBar}

          {hud.actionPrompt && (
            <div className="rounded-xl bg-slate-950/88 border border-white/15 px-4 py-2 text-xs font-semibold text-amber-300 shadow-lg self-center sm:self-end">
              {hud.actionPrompt}
            </div>
          )}
        </div>
      ) : (
        <div />
      )}
    </div>
  );
}
