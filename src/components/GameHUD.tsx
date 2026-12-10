import { AlertTriangle, Clock, Navigation, Pause, Snowflake, Zap } from 'lucide-react';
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

const ROLE_LABELS: Record<HUDState['playerRole'], { text: string; bg: string; cue: string }> = {
  chaser: { text: 'Chaser', bg: 'bg-red-500 text-white', cue: 'Tag runners to swap roles' },
  runner: { text: 'Runner', bg: 'bg-sky-400 text-slate-950', cue: 'Avoid red Chasers' },
  seeker: { text: 'Seeker', bg: 'bg-red-500 text-white', cue: 'Find & tag hidden players' },
  hider: { text: 'Hider', bg: 'bg-violet-500 text-white', cue: 'Stay hidden from Seekers' },
  infected: { text: 'Infected', bg: 'bg-lime-400 text-slate-950', cue: 'Infect all Survivors' },
  survivor: { text: 'Survivor', bg: 'bg-sky-400 text-slate-950', cue: 'Outlast red/green Infected' },
  contender: { text: 'Contender', bg: 'bg-amber-400 text-slate-950', cue: 'Bump rivals out of the ring' },
  eliminated: { text: 'Spectating', bg: 'bg-slate-700 text-slate-200', cue: 'Watching active match' },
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

  const isPrey =
    hud.playerRole === 'runner' || hud.playerRole === 'hider' || hud.playerRole === 'survivor';
  const enemyClose =
    hud.phase === 'playing' &&
    isPrey &&
    !hud.playerFrozen &&
    hud.nearestEnemyDist !== null &&
    hud.nearestEnemyDist < 14;
  const dangerIntensity =
    enemyClose && hud.nearestEnemyDist !== null
      ? Math.max(0, Math.min(1, (14 - hud.nearestEnemyDist) / 11))
      : 0;

  const staminaBar = (
    <div className="rounded-xl bg-slate-950/88 backdrop-blur-md border border-white/15 px-3 py-2 shadow-xl flex items-center gap-2.5 w-fit">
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
      {/* Subtle Crimson Edge Vignette when an Enemy Hunter is approaching */}
      {dangerIntensity > 0.05 && (
        <div
          className="fixed inset-0 pointer-events-none transition-opacity duration-150"
          style={{
            opacity: dangerIntensity * 0.65,
            boxShadow: 'inset 0 0 90px 24px rgba(239, 68, 68, 0.72)',
          }}
        />
      )}

      {/* Top Row: Mode + Time Card (Left), Radar Minimap (Right) */}
      <div className="relative flex items-start justify-between gap-2 sm:gap-3">
        {/* Top-Left: Match Card + Stamina (on Touch) + Notifications */}
        <div className="flex flex-col items-start gap-2">
          <div className="flex items-start gap-1.5 sm:gap-2">
            <div className="rounded-xl bg-slate-950/90 backdrop-blur-md border border-white/15 px-3 py-2 sm:px-3.5 sm:py-2.5 shadow-xl min-w-[144px] sm:min-w-[174px]">
              <div className="flex items-center justify-between gap-2 sm:gap-3">
                <span className="text-[11px] sm:text-xs font-bold text-white truncate max-w-[92px] sm:max-w-none">
                  {modeInfo.title}
                </span>
                <span className={`px-1.5 sm:px-2 py-0.5 rounded text-[10px] sm:text-[11px] font-extrabold whitespace-nowrap ${roleBadge.bg}`}>
                  {hud.playerFrozen ? 'Frozen' : roleBadge.text}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2 mt-1 text-white">
                <div className="flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-slate-300" />
                  <span className="font-mono-tabular text-lg sm:text-xl font-bold tracking-tight">
                    {hud.phase === 'hiding'
                      ? formatClock(hud.countdownRemaining)
                      : formatClock(hud.timeRemaining)}
                  </span>
                </div>
                {hud.chasersCount > 0 && (
                  <span className="text-[10px] sm:text-[11px] font-bold text-red-300 font-mono-tabular">
                    {hud.chasersCount} {hud.chasersCount === 1 ? 'Enemy' : 'Enemies'}
                  </span>
                )}
              </div>

              <div className="text-[10px] sm:text-[11px] text-slate-300 mt-0.5">
                <span>{roleBadge.cue}</span>
                {hud.mode === 'freeze_tag' && hud.frozenCount > 0 ? ` · ${hud.frozenCount} Frozen` : ''}
                {hud.isOnline && hud.roomCode ? ` · ${hud.roomCode}` : ''}
              </div>
            </div>

            <button
              type="button"
              onClick={onPause}
              className="pointer-events-auto flex items-center gap-1.5 rounded-xl bg-slate-950/88 backdrop-blur-md border border-white/15 p-2 sm:px-3 sm:py-2 text-xs font-semibold text-slate-100 hover:bg-slate-900 transition-colors cursor-pointer"
              title="Pause (Esc)"
              aria-label="Pause Match"
            >
              <Pause className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
              <span className="hidden sm:inline">Pause</span>
            </button>
          </div>

          {touchActive && staminaBar}

          <div className="space-y-1 max-w-[210px] sm:max-w-[270px]">
            {(touchActive ? hud.notifications.slice(0, 2) : hud.notifications).map((n) => (
              <div
                key={n.id}
                className={`rounded-lg px-2.5 py-1 text-[11px] sm:text-xs font-medium border bg-slate-950/88 backdrop-blur-sm ${
                  n.tone === 'success'
                    ? 'border-emerald-400/40 text-emerald-200'
                    : n.tone === 'danger'
                      ? 'border-red-400/45 text-red-200'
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

        {/* Center-Top: Live Enemy Proximity Warning + Directional Arrow */}
        {enemyClose && hud.nearestEnemyDist !== null && (
          <div className="hidden sm:flex items-center gap-2 rounded-xl bg-red-950/90 backdrop-blur-md border border-red-400/60 px-3.5 py-2 text-xs font-bold text-red-100 shadow-xl">
            <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
            <span>
              {hud.enemyRoleLabel || 'Enemy'} {Math.round(hud.nearestEnemyDist)}m
            </span>
            {hud.nearestEnemyBearing !== null && (
              <Navigation
                className="w-4 h-4 text-amber-300 fill-amber-300 shrink-0 transition-transform duration-75"
                style={{
                  transform: `rotate(${(hud.nearestEnemyBearing * 180) / Math.PI}deg)`,
                }}
              />
            )}
          </div>
        )}

        {/* Top-Right: Circular Radar Minimap */}
        <div className="pointer-events-auto shrink-0">
          <Minimap
            actors={hud.minimapActors}
            mapRects={mapRects}
            arenaHalfSize={arenaHalfSize}
            mode={hud.mode}
            playerRole={hud.playerRole}
            stormRadius={hud.stormRadius}
            visible={showMinimap}
            size={minimapSize}
            onToggleVisible={onToggleMinimap}
            onToggleSize={onToggleMinimapSize}
          />
        </div>
      </div>

      {/* Phase Banners + Mobile Enemy Proximity Indicator */}
      <div className="relative flex flex-col items-center gap-2 pointer-events-none">
        {enemyClose && hud.nearestEnemyDist !== null && (
          <div className="sm:hidden flex items-center gap-1.5 rounded-lg bg-red-950/90 border border-red-400/60 px-3 py-1 text-[11px] font-bold text-red-100 shadow-lg">
            <AlertTriangle className="w-3.5 h-3.5 text-red-400 shrink-0" />
            <span>
              {hud.enemyRoleLabel || 'Enemy'} {Math.round(hud.nearestEnemyDist)}m
            </span>
            {hud.nearestEnemyBearing !== null && (
              <Navigation
                className="w-3.5 h-3.5 text-amber-300 fill-amber-300 shrink-0"
                style={{
                  transform: `rotate(${(hud.nearestEnemyBearing * 180) / Math.PI}deg)`,
                }}
              />
            )}
          </div>
        )}

        {hud.phase === 'countdown' && (
          <div className="rounded-2xl bg-slate-950/90 backdrop-blur-md border border-white/15 px-8 py-4 text-center shadow-2xl">
            <div className="text-xs font-semibold text-slate-300">Get Ready</div>
            <div className="font-display font-extrabold text-5xl text-amber-400 font-mono-tabular mt-1">
              {Math.max(1, Math.ceil(hud.countdownRemaining))}
            </div>
          </div>
        )}

        {hud.phase === 'hiding' && (
          <div className="rounded-xl bg-violet-950/90 backdrop-blur-md border border-violet-400/45 px-4 sm:px-5 py-2 text-xs sm:text-sm font-semibold text-violet-100 shadow-lg text-center max-w-[85vw]">
            {hud.playerRole === 'seeker'
              ? `Waiting for Hiders (${Math.ceil(hud.countdownRemaining)}s)`
              : `Hiding Phase — Find cover (${Math.ceil(hud.countdownRemaining)}s)`}
          </div>
        )}

        {hud.stormActive && hud.phase === 'playing' && (
          <div className="flex items-center gap-2 rounded-xl bg-sky-950/90 backdrop-blur-md border border-sky-400/45 px-4 py-1.5 text-xs font-semibold text-sky-100">
            <Snowflake className="w-4 h-4 text-sky-300" />
            <span>Freeze Storm Active!</span>
          </div>
        )}

        {hud.playerFrozen && (
          <div className="rounded-xl bg-sky-950/92 backdrop-blur-md border border-sky-300/50 px-5 py-2.5 text-center shadow-xl">
            <div className="text-sm font-bold text-sky-100">You are Frozen in Ice!</div>
            <div className="text-xs text-sky-300 mt-0.5">
              Wait for a Runner to thaw you ({Math.round(hud.rescueProgress * 100)}%)
            </div>
          </div>
        )}

        {hud.canRescue && hud.rescueProgress > 0 && (
          <div className="rounded-xl bg-emerald-950/92 backdrop-blur-md border border-emerald-400/50 px-4 py-2 text-center shadow-lg">
            <div className="text-xs font-bold text-emerald-200">
              Rescuing teammate — {Math.round(hud.rescueProgress * 100)}%
            </div>
          </div>
        )}
      </div>

      {/* Bottom Row (Desktop Stamina + Action Prompt) */}
      {!touchActive ? (
        <div className="relative flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          {staminaBar}

          {hud.actionPrompt && (
            <div className="rounded-xl bg-slate-950/90 backdrop-blur-md border border-white/15 px-4 py-2 text-xs font-semibold text-amber-300 shadow-lg self-center sm:self-end">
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
