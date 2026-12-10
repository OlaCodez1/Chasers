import { useState } from 'react';
import { User } from 'firebase/auth';
import { HelpCircle, Maximize2, Minimize2, Play, Settings, User as UserIcon, X } from 'lucide-react';
import { LanConnectionStatus, LanInfo } from '../game/lan';
import {
  BodyStyle,
  GAME_MODES,
  GameMode,
  HatStyle,
  LocalCareerStats,
  PlayerCustomization,
  RoomDoc,
  RoomPlayerDoc,
} from '../game/types';
import { LanLobbyPanel } from './LanLobbyPanel';
import { OnlineLobbyPanel } from './OnlineLobbyPanel';

interface MainMenuProps {
  selectedMode: GameMode;
  botCount: number;
  customization: PlayerCustomization;
  stats: LocalCareerStats;
  user: User | null;
  authReady: boolean;
  activeRoom: RoomDoc | null;
  roomPlayers: RoomPlayerDoc[];
  openRooms: RoomDoc[];
  onlineLoading: boolean;
  onlineError: string | null;
  isFullscreen?: boolean;
  canFullscreen?: boolean;
  onToggleFullscreen?: () => void;
  onSelectMode: (mode: GameMode) => void;
  onBotCountChange: (count: number) => void;
  onCustomizationChange: (next: PlayerCustomization) => void;
  onPlaySolo: () => void;
  onOpenSettings: () => void;
  onSignIn: () => void;
  onSignOut: () => void;
  onRefreshRooms: () => void;
  onCreateRoom: () => void;
  onJoinRoom: (code: string) => void;
  onLeaveRoom: () => void;
  onStartOnlineMatch: () => void;
  onHostChangeConfig: (mode: GameMode, botCount: number) => void;
  // LAN props
  playTab: 'solo' | 'lan' | 'online';
  onPlayTabChange: (tab: 'solo' | 'lan' | 'online') => void;
  lanClientId: string;
  lanStatus: LanConnectionStatus;
  lanInfo: LanInfo | null;
  lanServerAddress: string;
  lanActiveRoom: RoomDoc | null;
  lanRoomPlayers: RoomPlayerDoc[];
  lanOpenRooms: RoomDoc[];
  lanError: string | null;
  onLanConnectAddress: (addr: string) => void;
  onLanRefreshRooms: () => void;
  onLanCreateRoom: () => void;
  onLanJoinRoom: (code: string) => void;
  onLanLeaveRoom: () => void;
  onLanStartMatch: () => void;
  onLanHostChangeConfig: (mode: GameMode, botCount: number) => void;
}

const JACKET_SWATCHES = ['#2563EB', '#DC2626', '#7C3AED', '#16A34A', '#EAB308', '#0EA5E9', '#EC4899'];
const HAT_OPTIONS: { id: HatStyle; label: string }[] = [
  { id: 'none', label: 'Hair Only' },
  { id: 'cap', label: 'Cap' },
  { id: 'beanie', label: 'Beanie' },
  { id: 'headphones', label: 'Headset' },
];
const BODY_OPTIONS: { id: BodyStyle; label: string }[] = [
  { id: 'masculine', label: 'Masculine' },
  { id: 'feminine', label: 'Feminine' },
];

export function MainMenu({
  selectedMode,
  botCount,
  customization,
  stats,
  user,
  authReady,
  activeRoom,
  roomPlayers,
  openRooms,
  onlineLoading,
  onlineError,
  isFullscreen = false,
  canFullscreen = false,
  onToggleFullscreen,
  onSelectMode,
  onBotCountChange,
  onCustomizationChange,
  onPlaySolo,
  onOpenSettings,
  onSignIn,
  onSignOut,
  onRefreshRooms,
  onCreateRoom,
  onJoinRoom,
  onLeaveRoom,
  onStartOnlineMatch,
  onHostChangeConfig,
  playTab,
  onPlayTabChange,
  lanClientId,
  lanStatus,
  lanInfo,
  lanServerAddress,
  lanActiveRoom,
  lanRoomPlayers,
  lanOpenRooms,
  lanError,
  onLanConnectAddress,
  onLanRefreshRooms,
  onLanCreateRoom,
  onLanJoinRoom,
  onLanLeaveRoom,
  onLanStartMatch,
  onLanHostChangeConfig,
}: MainMenuProps) {
  const [showControls, setShowControls] = useState(false);
  const activeModeInfo = GAME_MODES.find((m) => m.id === selectedMode)!;

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between safe-edges sm:p-6 pointer-events-none">
      {/* Top Bar */}
      <header className="pointer-events-auto flex items-center justify-between gap-2 sm:gap-6 max-w-6xl w-full mx-auto rounded-2xl bg-slate-950/88 backdrop-blur-md border border-white/15 px-3.5 sm:px-5 py-2 sm:py-3 shadow-2xl">
        <div className="flex items-baseline gap-2.5 sm:gap-3 shrink-0">
          <span className="font-display text-xl sm:text-3xl font-extrabold italic tracking-tight text-white">
            CHASERS
          </span>
          <span className="hidden sm:inline text-xs font-semibold text-amber-400">
            Run. Tag. Survive.
          </span>
        </div>

        <div className="hidden md:flex items-center gap-4 text-xs text-slate-300 font-medium font-mono-tabular">
          <span>{stats.matchesPlayed} Matches</span>
          <span aria-hidden="true">·</span>
          <span>{stats.wins} Wins</span>
          <span aria-hidden="true">·</span>
          <span>{stats.tagsLanded} Tags</span>
          <span aria-hidden="true">·</span>
          <span>{stats.rescuesMade} Rescues</span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {canFullscreen && onToggleFullscreen && (
            <button
              type="button"
              onClick={onToggleFullscreen}
              className="flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-white/12 text-xs font-semibold text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
              aria-label={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
              title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              <span className="hidden md:inline">{isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowControls(true)}
            className="flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-white/12 text-xs font-semibold text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
            aria-label="Controls"
          >
            <HelpCircle className="w-4 h-4" />
            <span className="hidden sm:inline">Controls</span>
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            className="flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-white/12 text-xs font-semibold text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
            aria-label="Settings"
          >
            <Settings className="w-4 h-4" />
            <span className="hidden sm:inline">Settings</span>
          </button>
        </div>
      </header>

      {/* Subtle 3D Showcase Hint in the open middle viewport */}
      <div className="hidden md:flex justify-center mt-2">
        <span className="text-[11px] font-medium text-slate-100/80 drop-shadow-[0_1px_4px_rgba(0,0,0,0.65)]">
          Drag open scene to inspect character
        </span>
      </div>

      {/* Main Content Split */}
      <main className="pointer-events-auto mobile-scroll max-w-6xl w-full mx-auto mt-auto mb-1 grid grid-cols-1 md:grid-cols-12 [@media(max-height:540px)_and_(orientation:landscape)]:grid-cols-12 gap-3 sm:gap-4 items-end max-h-[65dvh] [@media(max-height:540px)]:max-h-[78dvh] lg:max-h-[66dvh] overflow-y-auto lg:overflow-visible pr-0.5">
        {/* Game Mode Selector */}
        <section className="order-2 md:order-1 [@media(max-height:540px)_and_(orientation:landscape)]:order-1 md:col-span-7 [@media(max-height:540px)_and_(orientation:landscape)]:col-span-7 rounded-2xl bg-slate-950/88 backdrop-blur-md border border-white/15 p-4 sm:p-5 [@media(max-height:540px)]:p-3.5 shadow-2xl">
          <div className="flex items-baseline justify-between gap-4 mb-3.5">
            <h1 className="font-display text-lg sm:text-xl font-bold text-white">
              Choose Game Mode
            </h1>
            <span className="text-xs text-slate-400">The School · 2–12 Players</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
            {GAME_MODES.map((m) => {
              const selected = m.id === selectedMode;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    onSelectMode(m.id);
                    if (activeRoom && user && activeRoom.hostUid === user.uid) {
                      onHostChangeConfig(m.id, botCount);
                    }
                    if (lanActiveRoom && lanActiveRoom.hostUid === lanClientId) {
                      onLanHostChangeConfig(m.id, botCount);
                    }
                  }}
                  className={`text-left rounded-xl p-3 border transition-all cursor-pointer ${
                    selected
                      ? 'bg-slate-900 border-sky-400 ring-1 ring-sky-400/40 shadow-lg'
                      : 'bg-slate-900/55 border-white/10 hover:border-white/25 hover:bg-slate-900/85'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display font-bold text-sm text-white truncate">
                      {m.title}
                    </span>
                    <span
                      className="w-2.5 h-2.5 rounded-sm shrink-0"
                      style={{ backgroundColor: m.accent }}
                    />
                  </div>
                  <p className="text-xs text-slate-300 mt-1 line-clamp-2 leading-relaxed">
                    {m.tagline}
                  </p>
                </button>
              );
            })}
          </div>

          <div className="mt-3.5 pt-3.5 border-t border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs sm:text-[13px] text-slate-300 leading-relaxed max-w-2xl">
              {activeModeInfo.rules}
            </p>
            <div className="text-xs text-slate-400 font-mono-tabular whitespace-nowrap shrink-0">
              {activeModeInfo.durationSec}s round
            </div>
          </div>
        </section>

        {/* Right Panel: Runner Style + Solo / Online Multiplayer Switch */}
        <section className="order-1 md:order-2 [@media(max-height:540px)_and_(orientation:landscape)]:order-2 md:col-span-5 [@media(max-height:540px)_and_(orientation:landscape)]:col-span-5 rounded-2xl bg-slate-950/90 backdrop-blur-md border border-white/15 p-4 sm:p-5 [@media(max-height:540px)]:p-3.5 shadow-2xl space-y-3 sm:space-y-3.5">
          {/* Mode Switch: Solo vs LAN vs Online */}
          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-900 border border-white/10">
            <button
              type="button"
              onClick={() => onPlayTabChange('solo')}
              className={`py-2 px-2 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                playTab === 'solo'
                  ? 'bg-sky-500 text-slate-950 shadow-sm'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Solo Bots
            </button>
            <button
              type="button"
              onClick={() => onPlayTabChange('lan')}
              className={`py-2 px-2 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                playTab === 'lan'
                  ? 'bg-emerald-400 text-slate-950 shadow-sm'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              LAN Party
            </button>
            <button
              type="button"
              onClick={() => onPlayTabChange('online')}
              className={`py-2 px-2 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                playTab === 'online'
                  ? 'bg-amber-400 text-slate-950 shadow-sm'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Online
            </button>
          </div>

          {/* Choose Your Style */}
          <div className="space-y-2.5 pb-3 border-b border-white/10">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-bold text-white flex items-center gap-1.5">
                <UserIcon className="w-3.5 h-3.5 text-sky-400" />
                <span>Character Studio</span>
              </h2>
              <span className="text-[11px] text-slate-400">Live 3D preview</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                maxLength={14}
                value={customization.name}
                onChange={(e) =>
                  onCustomizationChange({ ...customization, name: e.target.value })
                }
                placeholder="Runner"
                className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
              />

              <div className="flex flex-wrap items-center gap-1.5 justify-start sm:justify-end">
                {JACKET_SWATCHES.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => onCustomizationChange({ ...customization, jacketColor: hex })}
                    className={`w-6 h-6 rounded-lg transition-transform cursor-pointer ${
                      customization.jacketColor === hex
                        ? 'ring-2 ring-white scale-110 shadow'
                        : 'opacity-80 hover:opacity-100'
                    }`}
                    style={{ backgroundColor: hex }}
                    aria-label={`Select hoodie color ${hex}`}
                  />
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              {BODY_OPTIONS.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => onCustomizationChange({ ...customization, bodyStyle: b.id })}
                  className={`py-1.5 px-2 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    (customization.bodyStyle ?? 'masculine') === b.id
                      ? 'bg-amber-400 text-slate-950 shadow-sm'
                      : 'bg-slate-900 text-slate-300 hover:text-white border border-white/10'
                  }`}
                >
                  {b.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-4 gap-1.5">
              {HAT_OPTIONS.map((h) => (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => onCustomizationChange({ ...customization, hatStyle: h.id })}
                  className={`py-1.5 px-1.5 rounded-lg text-[10px] sm:text-[11px] font-semibold transition-colors cursor-pointer truncate ${
                    customization.hatStyle === h.id
                      ? 'bg-sky-500 text-slate-950 shadow-sm'
                      : 'bg-slate-900 text-slate-300 hover:text-white border border-white/10'
                  }`}
                >
                  {h.label}
                </button>
              ))}
            </div>
          </div>

          {playTab === 'solo' ? (
            <div className="space-y-3.5">
              <div>
                <div className="flex justify-between text-xs font-medium text-slate-300 mb-1.5">
                  <span>AI Bots in Match</span>
                  <span className="font-mono-tabular">{botCount} bots</span>
                </div>
                <input
                  type="range"
                  min={3}
                  max={8}
                  step={1}
                  value={botCount}
                  onChange={(e) => onBotCountChange(parseInt(e.target.value, 10))}
                  className="w-full accent-amber-400 cursor-pointer"
                />
              </div>

              <button
                type="button"
                onClick={onPlaySolo}
                className="w-full flex items-center justify-center gap-2.5 py-3.5 px-6 rounded-xl bg-gradient-to-r from-amber-400 to-orange-400 hover:from-amber-300 hover:to-orange-300 text-slate-950 font-display font-extrabold text-base tracking-tight shadow-lg transition-all cursor-pointer"
              >
                <Play className="w-5 h-5 fill-current" />
                <span>Play {activeModeInfo.title}</span>
              </button>
            </div>
          ) : playTab === 'lan' ? (
            <LanLobbyPanel
              localClientId={lanClientId}
              lanStatus={lanStatus}
              lanInfo={lanInfo}
              serverAddress={lanServerAddress}
              activeRoom={lanActiveRoom}
              roomPlayers={lanRoomPlayers}
              openRooms={lanOpenRooms}
              selectedMode={selectedMode}
              botCount={botCount}
              errorMsg={lanError}
              onConnectAddress={onLanConnectAddress}
              onRefreshRooms={onLanRefreshRooms}
              onCreateRoom={onLanCreateRoom}
              onJoinRoom={onLanJoinRoom}
              onLeaveRoom={onLanLeaveRoom}
              onStartLanMatch={onLanStartMatch}
              onHostChangeConfig={onLanHostChangeConfig}
            />
          ) : (
            <OnlineLobbyPanel
              user={user}
              authReady={authReady}
              activeRoom={activeRoom}
              roomPlayers={roomPlayers}
              openRooms={openRooms}
              selectedMode={selectedMode}
              botCount={botCount}
              loading={onlineLoading}
              errorMsg={onlineError}
              onSignIn={onSignIn}
              onSignOut={onSignOut}
              onRefreshRooms={onRefreshRooms}
              onCreateRoom={onCreateRoom}
              onJoinRoom={onJoinRoom}
              onLeaveRoom={onLeaveRoom}
              onStartOnlineMatch={onStartOnlineMatch}
              onHostChangeConfig={onHostChangeConfig}
            />
          )}
        </section>
      </main>

      <footer className="pointer-events-auto max-w-6xl w-full mx-auto flex items-center justify-between text-xs text-slate-100/90 drop-shadow-[0_1px_3px_rgba(0,0,0,0.6)] px-2 [@media(max-height:540px)]:hidden">
        <span className="font-medium">Be the last one standing...</span>
        <span className="hidden sm:inline">WASD Move · Space Jump · Shift Sprint · Drag or Click Camera · M Radar</span>
      </footer>

      {/* Controls Guide Modal */}
      {showControls && (
        <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-slate-950/82 backdrop-blur-sm p-4">
          <div className="mobile-scroll w-full max-w-lg max-h-[88dvh] overflow-y-auto rounded-2xl bg-slate-900 border border-white/15 p-5 sm:p-6 shadow-2xl text-slate-100">
            <div className="flex items-center justify-between pb-3 border-b border-white/10">
              <h3 className="font-display text-lg font-bold">Controls &amp; Tips</h3>
              <button
                type="button"
                onClick={() => setShowControls(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="mt-4 space-y-2.5 text-sm text-slate-300">
              <div className="flex justify-between py-1 border-b border-white/5">
                <span className="font-semibold text-white">Move</span>
                <span>WASD / Touch Joystick</span>
              </div>
              <div className="flex justify-between py-1 border-b border-white/5">
                <span className="font-semibold text-white">Camera Look</span>
                <span>Drag, Click-Lock, or Arrow / IJKL Keys</span>
              </div>
              <div className="flex justify-between py-1 border-b border-white/5">
                <span className="font-semibold text-white">Sprint / Jump</span>
                <span>Shift / Space</span>
              </div>
              <div className="flex justify-between py-1 border-b border-white/5">
                <span className="font-semibold text-white">Rescue / Disguise / Dash</span>
                <span>E or Left Click</span>
              </div>
              <div className="flex justify-between py-1 border-b border-white/5">
                <span className="font-semibold text-white">Crouch / Prop Cycle / Lock</span>
                <span>C / Q / F</span>
              </div>
              <div className="flex justify-between py-1">
                <span className="font-semibold text-white">Radar / Pause</span>
                <span>M / Escape</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
