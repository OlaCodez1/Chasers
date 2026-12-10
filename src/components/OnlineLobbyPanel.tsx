import { useState } from 'react';
import { User } from 'firebase/auth';
import { Copy, Check, LogIn, LogOut, Play, RefreshCw, Users, DoorOpen } from 'lucide-react';
import { GAME_MODES, GameMode, RoomDoc, RoomPlayerDoc } from '../game/types';

interface OnlineLobbyPanelProps {
  user: User | null;
  authReady: boolean;
  activeRoom: RoomDoc | null;
  roomPlayers: RoomPlayerDoc[];
  openRooms: RoomDoc[];
  selectedMode: GameMode;
  botCount: number;
  loading: boolean;
  errorMsg: string | null;
  onSignIn: () => void;
  onSignOut: () => void;
  onRefreshRooms: () => void;
  onCreateRoom: () => void;
  onJoinRoom: (code: string) => void;
  onLeaveRoom: () => void;
  onStartOnlineMatch: () => void;
  onHostChangeConfig: (mode: GameMode, botCount: number) => void;
}

export function OnlineLobbyPanel({
  user,
  authReady,
  activeRoom,
  roomPlayers,
  openRooms,
  selectedMode,
  botCount,
  loading,
  errorMsg,
  onSignIn,
  onSignOut,
  onRefreshRooms,
  onCreateRoom,
  onJoinRoom,
  onLeaveRoom,
  onStartOnlineMatch,
  onHostChangeConfig,
}: OnlineLobbyPanelProps) {
  const [joinCode, setJoinCode] = useState('');
  const [copied, setCopied] = useState(false);

  if (!authReady) {
    return (
      <div className="py-6 text-center text-xs text-slate-400">
        Connecting to online services...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="space-y-3 pt-1">
        <p className="text-xs text-slate-300 leading-relaxed">
          Sign in with Google to host or join live multiplayer rooms across devices and sync your career stats.
        </p>
        <button
          type="button"
          onClick={onSignIn}
          disabled={loading}
          className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-white hover:bg-slate-100 text-slate-950 font-bold text-sm transition-colors cursor-pointer disabled:opacity-60"
        >
          <LogIn className="w-4 h-4" />
          <span>Sign in with Google</span>
        </button>
        {errorMsg && <p className="text-xs text-red-300">{errorMsg}</p>}
      </div>
    );
  }

  // Active Room View
  if (activeRoom) {
    const isHost = activeRoom.hostUid === user.uid;
    const modeInfo = GAME_MODES.find((m) => m.id === activeRoom.mode)!;

    const copyCode = () => {
      navigator.clipboard?.writeText(activeRoom.roomId).catch(() => {});
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    };

    return (
      <div className="space-y-3.5 pt-1">
        <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-900 border border-white/10 px-3.5 py-2.5">
          <div>
            <div className="text-[11px] text-slate-400 font-medium">Room Code</div>
            <div className="font-mono-tabular text-lg font-bold tracking-wider text-amber-300">
              {activeRoom.roomId}
            </div>
          </div>
          <button
            type="button"
            onClick={copyCode}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
        </div>

        {/* Mode & Bots Summary (Host can edit using the left mode picker & slider!) */}
        <div className="rounded-xl bg-slate-900/70 border border-white/10 px-3.5 py-2.5 text-xs space-y-1.5">
          <div className="flex justify-between">
            <span className="text-slate-400">Mode</span>
            <span className="font-semibold text-white">{modeInfo.title}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400">Players</span>
            <span className="font-mono-tabular text-slate-200">
              {roomPlayers.filter((p) => !p.isBot).length}/{activeRoom.maxPlayers} · {activeRoom.botCount} bots
            </span>
          </div>
          {isHost && (
            <div className="pt-1 flex items-center justify-between gap-2 border-t border-white/10">
              <span className="text-slate-400">Bot Fillers</span>
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min={0}
                  max={8}
                  value={botCount}
                  onChange={(e) => onHostChangeConfig(selectedMode, parseInt(e.target.value, 10))}
                  className="w-24 accent-amber-400 cursor-pointer"
                />
                <span className="font-mono-tabular w-4 text-right">{botCount}</span>
              </div>
            </div>
          )}
        </div>

        {/* Roster */}
        <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
          {roomPlayers
            .filter((p) => !p.isBot)
            .map((p) => (
              <div
                key={p.uid}
                className="flex items-center justify-between rounded-lg bg-slate-900/80 border border-white/5 px-3 py-1.5 text-xs"
              >
                <div className="flex items-center gap-2 truncate">
                  <span
                    className="w-2.5 h-2.5 rounded-sm shrink-0"
                    style={{ backgroundColor: p.jacketColor }}
                  />
                  <span className="font-semibold text-slate-100 truncate">{p.name}</span>
                </div>
                <span className="text-[11px] text-slate-400">
                  {p.uid === activeRoom.hostUid ? 'Host' : 'Ready'}
                </span>
              </div>
            ))}
        </div>

        {errorMsg && <p className="text-xs text-red-300">{errorMsg}</p>}

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onLeaveRoom}
            className="flex items-center justify-center gap-1.5 px-3.5 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 border border-white/10 text-xs font-semibold text-slate-300 cursor-pointer"
          >
            <DoorOpen className="w-4 h-4" />
            <span>Leave</span>
          </button>

          {isHost ? (
            <button
              type="button"
              onClick={onStartOnlineMatch}
              disabled={loading}
              className="flex-1 flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-extrabold text-sm cursor-pointer disabled:opacity-60"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Start Match</span>
            </button>
          ) : (
            <div className="flex-1 text-center text-xs font-medium text-sky-300 py-2">
              Waiting for host to start...
            </div>
          )}
        </div>
      </div>
    );
  }

  // Signed-in Lobby Browser (Create / Join)
  return (
    <div className="space-y-3.5 pt-1">
      <div className="flex items-center justify-between text-xs text-slate-300">
        <span className="truncate">Signed in as <strong className="text-white">{user.displayName || 'Player'}</strong></span>
        <button
          type="button"
          onClick={onSignOut}
          className="flex items-center gap-1 text-slate-400 hover:text-white cursor-pointer shrink-0"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign Out</span>
        </button>
      </div>

      <button
        type="button"
        onClick={onCreateRoom}
        disabled={loading}
        className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-extrabold text-sm cursor-pointer disabled:opacity-60"
      >
        <Users className="w-4 h-4" />
        <span>Host Online Room</span>
      </button>

      {/* Join by Code */}
      <div className="flex gap-2">
        <input
          type="text"
          maxLength={12}
          value={joinCode}
          onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
          placeholder="Room code (e.g. A7K9P2)"
          className="flex-1 rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-xs text-white placeholder:text-slate-500 uppercase focus:outline-none focus:border-sky-400"
        />
        <button
          type="button"
          onClick={() => onJoinRoom(joinCode)}
          disabled={loading || joinCode.trim().length < 4}
          className="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-xs cursor-pointer disabled:opacity-50"
        >
          Join
        </button>
      </div>

      {/* Open Rooms List */}
      <div className="rounded-xl bg-slate-900/75 border border-white/10 p-3">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-semibold text-slate-300">Open Rooms</span>
          <button
            type="button"
            onClick={onRefreshRooms}
            disabled={loading}
            className="flex items-center gap-1 text-[11px] text-sky-300 hover:text-sky-200 cursor-pointer"
          >
            <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>

        {openRooms.length === 0 ? (
          <p className="text-[11px] text-slate-400 py-2 text-center">
            No open rooms found. Host one or enter a code!
          </p>
        ) : (
          <div className="space-y-1.5 max-h-28 overflow-y-auto">
            {openRooms.map((r) => (
              <button
                key={r.roomId}
                type="button"
                onClick={() => onJoinRoom(r.roomId)}
                className="w-full flex items-center justify-between rounded-lg bg-slate-950/70 hover:bg-slate-800 border border-white/10 px-3 py-2 text-xs cursor-pointer transition-colors"
              >
                <div className="text-left truncate">
                  <span className="font-bold text-white">{r.hostName}</span>
                  <span className="text-slate-400 ml-2">
                    {GAME_MODES.find((m) => m.id === r.mode)?.title ?? r.mode}
                  </span>
                </div>
                <span className="font-mono-tabular text-sky-300 shrink-0">
                  {r.playerCount}/{r.maxPlayers} · {r.roomId}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {errorMsg && <p className="text-xs text-red-300">{errorMsg}</p>}
    </div>
  );
}
