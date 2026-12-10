import { useState } from 'react';
import {
  Check,
  Copy,
  DoorOpen,
  Play,
  RefreshCw,
  Server,
  Users,
  Wifi,
} from 'lucide-react';
import { LanConnectionStatus, LanInfo } from '../game/lan';
import { GAME_MODES, GameMode, RoomDoc, RoomPlayerDoc } from '../game/types';

interface LanLobbyPanelProps {
  localClientId: string;
  lanStatus: LanConnectionStatus;
  lanInfo: LanInfo | null;
  serverAddress: string;
  activeRoom: RoomDoc | null;
  roomPlayers: RoomPlayerDoc[];
  openRooms: RoomDoc[];
  selectedMode: GameMode;
  botCount: number;
  errorMsg: string | null;
  onConnectAddress: (addr: string) => void;
  onRefreshRooms: () => void;
  onCreateRoom: () => void;
  onJoinRoom: (code: string) => void;
  onLeaveRoom: () => void;
  onStartLanMatch: () => void;
  onHostChangeConfig: (mode: GameMode, botCount: number) => void;
}

export function LanLobbyPanel({
  localClientId,
  lanStatus,
  lanInfo,
  serverAddress,
  activeRoom,
  roomPlayers,
  openRooms,
  selectedMode,
  botCount,
  errorMsg,
  onConnectAddress,
  onRefreshRooms,
  onCreateRoom,
  onJoinRoom,
  onLeaveRoom,
  onStartLanMatch,
  onHostChangeConfig,
}: LanLobbyPanelProps) {
  const [joinCode, setJoinCode] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [showCustomServer, setShowCustomServer] = useState(false);
  const [addrInput, setAddrInput] = useState(serverAddress);

  const shareUrl = lanInfo?.urls?.[0] || (typeof window !== 'undefined' ? window.location.origin : '');
  const isConnected = lanStatus === 'connected';

  const copyText = (text: string, which: 'code' | 'url') => {
    navigator.clipboard?.writeText(text).catch(() => {});
    if (which === 'code') {
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1500);
    } else {
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 1500);
    }
  };

  if (activeRoom) {
    const isHost = activeRoom.hostUid === localClientId;
    const modeInfo = GAME_MODES.find((m) => m.id === activeRoom.mode)!;

    return (
      <div className="space-y-3 pt-1">
        <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-900 border border-white/10 px-3.5 py-2.5">
          <div>
            <div className="text-[11px] text-slate-400 font-medium">LAN Room Code</div>
            <div className="font-mono-tabular text-lg font-bold tracking-wider text-emerald-300">
              {activeRoom.roomId}
            </div>
          </div>
          <button
            type="button"
            onClick={() => copyText(activeRoom.roomId, 'code')}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 cursor-pointer"
          >
            {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedCode ? 'Copied' : 'Copy'}</span>
          </button>
        </div>

        {shareUrl && (
          <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-900/70 border border-emerald-400/20 px-3 py-2 text-[11px]">
            <div className="truncate text-slate-300">
              <span className="text-emerald-300 font-semibold mr-1.5">Wi-Fi URL:</span>
              <span className="font-mono-tabular text-slate-100">{shareUrl}</span>
            </div>
            <button
              type="button"
              onClick={() => copyText(shareUrl, 'url')}
              className="shrink-0 px-2 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold cursor-pointer"
            >
              {copiedUrl ? 'Copied' : 'Copy URL'}
            </button>
          </div>
        )}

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
                  className="w-24 accent-emerald-400 cursor-pointer"
                />
                <span className="font-mono-tabular w-4 text-right">{botCount}</span>
              </div>
            </div>
          )}
        </div>

        <div className="space-y-1.5 max-h-32 overflow-y-auto pr-1">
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
              onClick={onStartLanMatch}
              className="flex-1 flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-display font-extrabold text-sm cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Start LAN Match</span>
            </button>
          ) : (
            <div className="flex-1 text-center text-xs font-medium text-emerald-300 py-2">
              Waiting for host to start...
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3 pt-1">
      <div className="flex items-center justify-between gap-2 text-xs text-slate-300">
        <div className="flex items-center gap-1.5 truncate">
          <Wifi className="w-3.5 h-3.5 shrink-0 text-emerald-400" />
          <span className="truncate">Local Wi-Fi / LAN · No login needed</span>
        </div>
        <button
          type="button"
          onClick={() => setShowCustomServer((v) => !v)}
          className="flex items-center gap-1 text-[11px] text-sky-300 hover:text-sky-200 cursor-pointer shrink-0"
        >
          <Server className="w-3 h-3" />
          <span>{showCustomServer ? 'Hide Host' : 'Server'}</span>
        </button>
      </div>

      {showCustomServer && (
        <div className="space-y-1.5 rounded-xl bg-slate-900/90 border border-white/10 p-2.5">
          <div className="text-[11px] text-slate-400">
            LAN host address (leave blank to use current page host)
          </div>
          <div className="flex gap-1.5">
            <input
              type="text"
              value={addrInput}
              onChange={(e) => setAddrInput(e.target.value)}
              placeholder="e.g. 192.168.1.42:3000"
              className="flex-1 rounded-lg bg-slate-950 border border-white/15 px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-400"
            />
            <button
              type="button"
              onClick={() => onConnectAddress(addrInput)}
              className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs cursor-pointer"
            >
              Connect
            </button>
          </div>
        </div>
      )}

      {lanInfo && lanInfo.urls.length > 0 && (
        <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-900/70 border border-emerald-400/20 px-3 py-2 text-[11px]">
          <div className="truncate text-slate-300">
            <span className="text-emerald-300 font-semibold mr-1">Join URL:</span>
            <span className="font-mono-tabular text-slate-100">{lanInfo.urls[0]}</span>
          </div>
          <button
            type="button"
            onClick={() => copyText(lanInfo.urls[0], 'url')}
            className="shrink-0 px-2 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold cursor-pointer"
          >
            {copiedUrl ? 'Copied' : 'Copy'}
          </button>
        </div>
      )}

      <button
        type="button"
        onClick={onCreateRoom}
        disabled={!isConnected}
        className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-display font-extrabold text-sm cursor-pointer disabled:opacity-50"
      >
        <Users className="w-4 h-4" />
        <span>Host LAN Room</span>
      </button>

      <div className="flex gap-2">
        <input
          type="text"
          maxLength={12}
          value={joinCode}
          onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
          placeholder="Room code (e.g. K4M9P2)"
          className="flex-1 rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-xs text-white placeholder:text-slate-500 uppercase focus:outline-none focus:border-emerald-400"
        />
        <button
          type="button"
          onClick={() => onJoinRoom(joinCode)}
          disabled={!isConnected || joinCode.trim().length < 4}
          className="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-xs cursor-pointer disabled:opacity-50"
        >
          Join
        </button>
      </div>

      <div className="rounded-xl bg-slate-900/75 border border-white/10 p-3">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-semibold text-slate-300">Open LAN Rooms</span>
          <button
            type="button"
            onClick={onRefreshRooms}
            className="flex items-center gap-1 text-[11px] text-emerald-300 hover:text-emerald-200 cursor-pointer"
          >
            <RefreshCw className="w-3 h-3" />
            <span>Refresh</span>
          </button>
        </div>

        {openRooms.length === 0 ? (
          <p className="text-[11px] text-slate-400 py-2 text-center">
            No LAN rooms open yet. Host one or open the Join URL on another device!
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
                <span className="font-mono-tabular text-emerald-300 shrink-0">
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
