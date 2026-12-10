import { RotateCcw, Trophy, Home } from 'lucide-react';
import { GAME_MODES, MatchResult } from '../game/types';

interface MatchResultsModalProps {
  result: MatchResult;
  isOnline?: boolean;
  isHost?: boolean;
  onPlayAgain: () => void;
  onBackToMenu: () => void;
}

export function MatchResultsModal({
  result,
  isOnline = false,
  isHost = true,
  onPlayAgain,
  onBackToMenu,
}: MatchResultsModalProps) {
  const modeInfo = GAME_MODES.find((m) => m.id === result.mode)!;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-3 sm:p-4">
      <div className="mobile-scroll w-full max-w-2xl max-h-[90dvh] overflow-y-auto rounded-2xl bg-slate-900 border border-white/15 p-5 sm:p-8 shadow-2xl text-slate-100">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-white/10">
          <div>
            <div className="text-xs font-semibold text-slate-400">
              {modeInfo.title} · {Math.round(result.durationSec)}s{isOnline ? ' · Online' : ''}
            </div>
            <h2 className="font-display text-3xl font-extrabold tracking-tight mt-1 text-white">
              {result.playerWon ? 'Victory!' : `${result.winnerTeam} Win`}
            </h2>
            <p className="text-sm text-slate-300 mt-1">{result.summaryText}</p>
          </div>
          <div
            className={`w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 ${
              result.playerWon ? 'bg-amber-400/20 text-amber-300' : 'bg-slate-800 text-slate-300'
            }`}
          >
            <Trophy className="w-7 h-7" />
          </div>
        </div>

        {/* Scoreboard Table */}
        <div className="mt-5 overflow-x-auto rounded-xl border border-white/10 bg-slate-950/60">
          <table className="w-full min-w-[420px] text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-white/10 text-slate-400">
                <th className="py-2.5 px-4 font-medium">Player</th>
                <th className="py-2.5 px-3 font-medium">Role</th>
                <th className="py-2.5 px-3 font-medium text-right">Tags</th>
                <th className="py-2.5 px-3 font-medium text-right">Rescues</th>
                <th className="py-2.5 px-4 font-medium text-right">Survived</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {result.actors.map((a) => {
                const isHunter = a.role === 'chaser' || a.role === 'seeker' || a.role === 'infected';
                return (
                  <tr key={a.id} className={a.isPlayer ? 'bg-sky-500/12 font-semibold' : ''}>
                    <td className="py-2.5 px-4 flex items-center gap-2.5">
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: a.color }}
                      />
                      <span className="truncate max-w-[120px]">
                        {a.name} {a.isPlayer ? '(You)' : ''}
                      </span>
                    </td>
                    <td
                      className={`py-2.5 px-3 capitalize font-medium ${
                        a.frozen
                          ? 'text-sky-300'
                          : isHunter
                            ? 'text-red-300'
                            : 'text-slate-300'
                      }`}
                    >
                      {a.frozen ? 'Frozen' : a.role}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-tabular">{a.tagsLanded}</td>
                    <td className="py-2.5 px-3 text-right font-mono-tabular">{a.rescuesMade}</td>
                    <td className="py-2.5 px-4 text-right font-mono-tabular">{a.survivedSec.toFixed(0)}s</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          {isOnline && !isHost ? (
            <span className="text-xs text-sky-300 font-medium">
              Waiting for host to start another round...
            </span>
          ) : (
            <span />
          )}
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onBackToMenu}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 text-sm font-semibold transition-colors cursor-pointer"
            >
              <Home className="w-4 h-4" />
              <span>{isOnline ? 'Leave Room' : 'Main Menu'}</span>
            </button>
            {(!isOnline || isHost) && (
              <button
                type="button"
                onClick={onPlayAgain}
                className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-sm font-bold transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>{isOnline ? 'Play Again (Online)' : 'Play Again'}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
