import { useCallback, useEffect, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import { Home, Maximize2, Minimize2, Play, RotateCcw, Settings } from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { GameHUD } from './components/GameHUD';
import { MainMenu } from './components/MainMenu';
import { MatchResultsModal } from './components/MatchResultsModal';
import { SettingsModal } from './components/SettingsModal';
import { TouchControls } from './components/TouchControls';
import { ChasersEngine } from './game/engine';
import {
  createOnlineRoom,
  joinOnlineRoom,
  leaveOnlineRoom,
  listWaitingRooms,
  saveUserMatchStats,
  signInWithGoogle,
  signOutUser,
  startOnlineMatchByHost,
  subscribeAuth,
  subscribeRoom,
  syncOwnRoomAppearance,
  syncUserProfileOnLogin,
  updateRoomConfigByHost,
} from './game/firebase';
import {
  getSavedLanAddress,
  lanClient,
  LanConnectionStatus,
  LanInfo,
} from './game/lan';
import {
  DEFAULT_CUSTOMIZATION,
  DEFAULT_SETTINGS,
  GameMode,
  GameSettings,
  HUDState,
  LocalCareerStats,
  MatchResult,
  PlayerCustomization,
  RoomDoc,
  RoomEventDoc,
  RoomPlayerDoc,
} from './game/types';

const SETTINGS_KEY = 'chasers_settings_v1';
const CUSTOM_KEY = 'chasers_custom_v1';
const STATS_KEY = 'chasers_stats_v1';

function loadJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback;
  } catch {
    return fallback;
  }
}

function parseFriendlyError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.error === 'string') return parsed.error;
  } catch {
    // Plain error
  }
  return raw || 'Something went wrong.';
}

const INITIAL_HUD: HUDState = {
  phase: 'menu',
  mode: 'freeze_tag',
  timeRemaining: 105,
  countdownRemaining: 3,
  playerRole: 'runner',
  playerFrozen: false,
  playerCrouching: false,
  playerProp: null,
  propLocked: false,
  stamina: 100,
  maxStamina: 100,
  tagCooldown: 0,
  rescueProgress: 0,
  canRescue: false,
  canDisguise: false,
  nearbyPropLabel: null,
  stormActive: false,
  stormRadius: 38,
  aliveRunners: 0,
  frozenCount: 0,
  chasersCount: 0,
  totalPlayers: 0,
  tagsLanded: 0,
  rescuesMade: 0,
  pointerLocked: false,
  actionPrompt: null,
  nearestEnemyDist: null,
  nearestEnemyBearing: null,
  enemyRoleLabel: null,
  minimapActors: [],
  notifications: [],
  isOnline: false,
  roomCode: null,
};

function ChasersApp() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<ChasersEngine | null>(null);

  const [settings, setSettings] = useState<GameSettings>(() => loadJSON(SETTINGS_KEY, DEFAULT_SETTINGS));
  const [customization, setCustomization] = useState<PlayerCustomization>(() =>
    loadJSON(CUSTOM_KEY, DEFAULT_CUSTOMIZATION)
  );
  const [stats, setStats] = useState<LocalCareerStats>(() =>
    loadJSON(STATS_KEY, { matchesPlayed: 0, wins: 0, tagsLanded: 0, rescuesMade: 0 })
  );

  const [selectedMode, setSelectedMode] = useState<GameMode>('freeze_tag');
  const [botCount, setBotCount] = useState(7);
  const [hud, setHud] = useState<HUDState>(INITIAL_HUD);
  const [paused, setPaused] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [matchResult, setMatchResult] = useState<MatchResult | null>(null);
  const [isCoarsePointer, setIsCoarsePointer] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Firebase Auth & Online Multiplayer state
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [activeRoom, setActiveRoom] = useState<RoomDoc | null>(null);
  const [roomPlayers, setRoomPlayers] = useState<RoomPlayerDoc[]>([]);
  const [openRooms, setOpenRooms] = useState<RoomDoc[]>([]);
  const [onlineLoading, setOnlineLoading] = useState(false);
  const [onlineError, setOnlineError] = useState<string | null>(null);

  // LAN WebSocket Multiplayer state
  const [playTab, setPlayTab] = useState<'solo' | 'lan' | 'online'>('solo');
  const [lanStatus, setLanStatus] = useState<LanConnectionStatus>('disconnected');
  const [lanInfo, setLanInfo] = useState<LanInfo | null>(null);
  const [lanServerAddress, setLanServerAddress] = useState(() => getSavedLanAddress());
  const [lanActiveRoom, setLanActiveRoom] = useState<RoomDoc | null>(null);
  const [lanRoomPlayers, setLanRoomPlayers] = useState<RoomPlayerDoc[]>([]);
  const [lanOpenRooms, setLanOpenRooms] = useState<RoomDoc[]>([]);
  const [lanError, setLanError] = useState<string | null>(null);

  const userRef = useRef<User | null>(null);
  const customizationRef = useRef(customization);
  const statsRef = useRef(stats);
  const startedEpochRef = useRef<number>(0);
  const lanStartedEpochRef = useRef<number>(0);

  userRef.current = user;
  customizationRef.current = customization;
  statsRef.current = stats;

  const canFullscreen =
    typeof document !== 'undefined' &&
    Boolean(
      document.fullscreenEnabled ||
        (document as Document & { webkitFullscreenEnabled?: boolean }).webkitFullscreenEnabled
    );

  const requestMobileFullscreen = useCallback(() => {
    if (!canFullscreen) return;
    const doc = document as Document & { webkitFullscreenElement?: Element | null };
    if (doc.fullscreenElement || doc.webkitFullscreenElement) return;
    const el = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    };
    try {
      const req = el.requestFullscreen?.() ?? el.webkitRequestFullscreen?.();
      if (req && typeof (req as Promise<void>).catch === 'function') {
        (req as Promise<void>).catch(() => {});
      }
    } catch {
      // Fullscreen unavailable or blocked by iframe/browser policy
    }
  }, [canFullscreen]);

  const toggleFullscreen = useCallback(() => {
    if (!canFullscreen) return;
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void> | void;
    };
    try {
      if (doc.fullscreenElement || doc.webkitFullscreenElement) {
        const exit = doc.exitFullscreen?.() ?? doc.webkitExitFullscreen?.();
        if (exit && typeof (exit as Promise<void>).catch === 'function') {
          (exit as Promise<void>).catch(() => {});
        }
      } else {
        requestMobileFullscreen();
      }
    } catch {
      // Ignore fullscreen toggle errors
    }
  }, [canFullscreen, requestMobileFullscreen]);

  useEffect(() => {
    const syncFs = () => {
      const doc = document as Document & { webkitFullscreenElement?: Element | null };
      setIsFullscreen(Boolean(doc.fullscreenElement || doc.webkitFullscreenElement));
    };
    syncFs();
    document.addEventListener('fullscreenchange', syncFs);
    document.addEventListener('webkitfullscreenchange', syncFs);
    return () => {
      document.removeEventListener('fullscreenchange', syncFs);
      document.removeEventListener('webkitfullscreenchange', syncFs);
    };
  }, []);

  useEffect(() => {
    const mq = window.matchMedia('(pointer: coarse)');
    const checkTouch = () =>
      mq.matches ||
      'ontouchstart' in window ||
      (navigator.maxTouchPoints > 0 && window.innerWidth <= 1024);
    setIsCoarsePointer(checkTouch());
    const onChange = (e: MediaQueryListEvent) => {
      if (e.matches) setIsCoarsePointer(true);
    };
    const onFirstTouch = () => setIsCoarsePointer(true);
    mq.addEventListener?.('change', onChange);
    window.addEventListener('touchstart', onFirstTouch, { once: true, passive: true });
    return () => {
      mq.removeEventListener?.('change', onChange);
      window.removeEventListener('touchstart', onFirstTouch);
    };
  }, []);

  const handleRefreshRooms = useCallback(async () => {
    if (!userRef.current) return;
    setOnlineLoading(true);
    setOnlineError(null);
    try {
      const rooms = await listWaitingRooms();
      setOpenRooms(rooms);
    } catch (err) {
      setOnlineError(parseFriendlyError(err));
    } finally {
      setOnlineLoading(false);
    }
  }, []);

  // Auth listener & profile stats sync
  useEffect(() => {
    const unsub = subscribeAuth(async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);

      if (nextUser && nextUser.emailVerified) {
        try {
          const synced = await syncUserProfileOnLogin(
            nextUser,
            customizationRef.current,
            statsRef.current
          );
          setStats((prev) => {
            const merged: LocalCareerStats = {
              matchesPlayed: Math.max(prev.matchesPlayed, synced.matchesPlayed),
              wins: Math.max(prev.wins, synced.wins),
              tagsLanded: Math.max(prev.tagsLanded, synced.tagsLanded),
              rescuesMade: Math.max(prev.rescuesMade, synced.rescuesMade),
            };
            try {
              localStorage.setItem(STATS_KEY, JSON.stringify(merged));
            } catch {}
            return merged;
          });
          const rooms = await listWaitingRooms();
          setOpenRooms(rooms);
        } catch (err) {
          setOnlineError(parseFriendlyError(err));
        }
      } else {
        setActiveRoomId(null);
        setActiveRoom(null);
        setRoomPlayers([]);
        setOpenRooms([]);
        startedEpochRef.current = 0;
      }
    });
    return unsub;
  }, []);

  // Room real-time subscription
  useEffect(() => {
    if (!authReady || !user || !activeRoomId) return;

    let latestRoom: RoomDoc | null = null;
    let latestPlayers: RoomPlayerDoc[] = [];
    let latestEvents: RoomEventDoc[] = [];

    const reconcile = () => {
      if (!latestRoom) return;
      const engine = engineRef.current;
      if (!engine) return;

      const isActiveMatchPhase =
        latestRoom.status === 'countdown' ||
        latestRoom.status === 'hiding' ||
        latestRoom.status === 'playing';

      if (
        isActiveMatchPhase &&
        latestRoom.matchStartEpochMs > 0 &&
        startedEpochRef.current !== latestRoom.matchStartEpochMs &&
        latestPlayers.length > 0
      ) {
        startedEpochRef.current = latestRoom.matchStartEpochMs;
        setMatchResult(null);
        setPaused(false);
        engine.startOnlineMatch(latestRoom, latestPlayers, user.uid);
        return;
      }

      if (startedEpochRef.current > 0 && startedEpochRef.current === latestRoom.matchStartEpochMs) {
        engine.syncOnlineSnapshot(latestRoom, latestPlayers, latestEvents);
      }
    };

    const unsub = subscribeRoom(
      activeRoomId,
      (room) => {
        if (!room || room.status === 'closed') {
          latestRoom = null;
          setActiveRoomId(null);
          setActiveRoom(null);
          setRoomPlayers([]);
          startedEpochRef.current = 0;
          setMatchResult(null);
          setPaused(false);
          engineRef.current?.setupMenuShowcase();
          setOnlineError(room?.status === 'closed' ? 'The host closed the room.' : 'Room is no longer active.');
          return;
        }
        latestRoom = room;
        setActiveRoom(room);
        if (room.hostUid !== user.uid) {
          setSelectedMode(room.mode);
          setBotCount(room.botCount);
        }
        reconcile();
      },
      (players) => {
        latestPlayers = players;
        setRoomPlayers(players);
        reconcile();
      },
      (events) => {
        latestEvents = events;
        reconcile();
      }
    );

    return () => {
      unsub();
    };
  }, [authReady, user, activeRoomId]);

  const handleMatchEnd = useCallback((result: MatchResult) => {
    setMatchResult(result);
    setPaused(false);
    const playerSummary = result.actors.find((a) => a.isPlayer);
    setStats((prev) => {
      const next: LocalCareerStats = {
        matchesPlayed: prev.matchesPlayed + 1,
        wins: prev.wins + (result.playerWon ? 1 : 0),
        tagsLanded: prev.tagsLanded + (playerSummary?.tagsLanded ?? 0),
        rescuesMade: prev.rescuesMade + (playerSummary?.rescuesMade ?? 0),
      };
      try {
        localStorage.setItem(STATS_KEY, JSON.stringify(next));
      } catch {}
      const activeUser = userRef.current;
      if (activeUser && activeUser.emailVerified) {
        saveUserMatchStats(activeUser, customizationRef.current, next).catch(() => {});
      }
      return next;
    });
  }, []);

  // Mount Three.js engine once
  useEffect(() => {
    const container = canvasMountRef.current;
    if (!container) return;

    const engine = new ChasersEngine({
      container,
      settings,
      customization,
      onHUDUpdate: setHud,
      onMatchEnd: handleMatchEnd,
      onPauseRequested: () => {
        setPaused((prev) => {
          const next = !prev;
          engine.setPaused(next);
          return next;
        });
      },
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync settings to engine & localStorage
  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {}
    engineRef.current?.updateSettings(settings);
  }, [settings]);

  // Sync customization
  useEffect(() => {
    try {
      localStorage.setItem(CUSTOM_KEY, JSON.stringify(customization));
    } catch {}
    engineRef.current?.updateCustomization(customization);
  }, [customization]);

  // Debounce appearance sync into waiting online room
  useEffect(() => {
    if (!user || !activeRoom || activeRoom.status !== 'waiting') return;
    const timer = window.setTimeout(() => {
      syncOwnRoomAppearance(activeRoom.roomId, user.uid, customization).catch(() => {});
    }, 350);
    return () => window.clearTimeout(timer);
  }, [customization, user, activeRoom]);

  // Debounce appearance sync into waiting LAN room
  useEffect(() => {
    if (!lanActiveRoom || lanActiveRoom.status !== 'waiting') return;
    const timer = window.setTimeout(() => {
      lanClient.updateAppearance(customization);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [customization, lanActiveRoom]);

  // LAN WebSocket lifecycle & real-time snapshot reconciliation
  useEffect(() => {
    const reconcileLan = (room: RoomDoc, players: RoomPlayerDoc[], events: RoomEventDoc[]) => {
      const engine = engineRef.current;
      if (!engine) return;
      const localId = lanClient.getClientId();

      if (room.hostUid !== localId && room.status === 'waiting') {
        setSelectedMode(room.mode);
        setBotCount(room.botCount);
      }

      const isActiveMatchPhase =
        room.status === 'countdown' || room.status === 'hiding' || room.status === 'playing';

      if (
        isActiveMatchPhase &&
        room.matchStartEpochMs > 0 &&
        lanStartedEpochRef.current !== room.matchStartEpochMs &&
        players.length > 0
      ) {
        lanStartedEpochRef.current = room.matchStartEpochMs;
        setMatchResult(null);
        setPaused(false);
        engine.startOnlineMatch(room, players, localId, 'lan');
        return;
      }

      if (lanStartedEpochRef.current > 0 && lanStartedEpochRef.current === room.matchStartEpochMs) {
        engine.syncOnlineSnapshot(room, players, events);
      }
    };

    const unsub = lanClient.subscribe({
      onStatus: (status) => {
        setLanStatus(status);
        if (status === 'connected') setLanError(null);
      },
      onLanInfo: (info) => setLanInfo(info),
      onRoomsList: (rooms) => setLanOpenRooms(rooms),
      onRoomJoined: (room, players, events) => {
        setLanError(null);
        setLanActiveRoom(room);
        setLanRoomPlayers(players);
        reconcileLan(room, players, events);
      },
      onRoomSnapshot: (room, players, events) => {
        setLanActiveRoom(room);
        setLanRoomPlayers(players);
        reconcileLan(room, players, events);
      },
      onRoomClosed: (reason) => {
        setLanActiveRoom(null);
        setLanRoomPlayers([]);
        lanStartedEpochRef.current = 0;
        setMatchResult(null);
        setPaused(false);
        engineRef.current?.setupMenuShowcase();
        setLanError(reason);
      },
      onError: (msg) => setLanError(msg),
    });

    return () => {
      unsub();
      lanClient.disconnect();
    };
  }, []);

  // Connect LAN WebSocket when switching to LAN tab
  const handlePlayTabChange = useCallback(
    (tab: 'solo' | 'lan' | 'online') => {
      setPlayTab(tab);
      if (tab === 'lan') {
        setLanError(null);
        lanClient.connect();
      }
    },
    []
  );

  // Shortcut M to toggle Minimap during gameplay
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.code === 'KeyM' && hud.phase !== 'menu') {
        setSettings((prev) => ({ ...prev, showMinimap: !prev.showMinimap }));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [hud.phase]);

  const startSoloMatch = (mode = selectedMode) => {
    if (isCoarsePointer) {
      requestMobileFullscreen();
    }
    setMatchResult(null);
    setPaused(false);
    startedEpochRef.current = 0;
    engineRef.current?.startMatch(mode, botCount);
  };

  const handleLeaveRoom = async () => {
    if (activeRoomId && user) {
      const isHost = activeRoom?.hostUid === user.uid;
      try {
        await leaveOnlineRoom(activeRoomId, user.uid, isHost);
      } catch {
        // Ignore cleanup errors
      }
    }
    setActiveRoomId(null);
    setActiveRoom(null);
    setRoomPlayers([]);
    startedEpochRef.current = 0;
    setMatchResult(null);
    setPaused(false);
    engineRef.current?.setupMenuShowcase();
    handleRefreshRooms();
  };

  const handleLeaveLanRoom = () => {
    lanClient.leaveRoom();
    setLanActiveRoom(null);
    setLanRoomPlayers([]);
    lanStartedEpochRef.current = 0;
    setMatchResult(null);
    setPaused(false);
    engineRef.current?.setupMenuShowcase();
    lanClient.listRooms();
  };

  const backToMenu = async () => {
    if (activeRoomId) {
      await handleLeaveRoom();
    } else if (lanActiveRoom) {
      handleLeaveLanRoom();
    } else {
      setMatchResult(null);
      setPaused(false);
      engineRef.current?.setupMenuShowcase();
    }
  };

  const togglePause = () => {
    const next = !paused;
    setPaused(next);
    engineRef.current?.setPaused(next);
  };

  const handleSignIn = async () => {
    setOnlineLoading(true);
    setOnlineError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setOnlineError(parseFriendlyError(err));
    } finally {
      setOnlineLoading(false);
    }
  };

  const handleSignOut = async () => {
    if (activeRoomId) await handleLeaveRoom();
    await signOutUser();
  };

  const handleCreateRoom = async () => {
    if (!user) return;
    setOnlineLoading(true);
    setOnlineError(null);
    try {
      const roomId = await createOnlineRoom({
        user,
        mode: selectedMode,
        botCount,
        maxPlayers: 12,
        customization,
      });
      setActiveRoomId(roomId);
    } catch (err) {
      setOnlineError(parseFriendlyError(err));
    } finally {
      setOnlineLoading(false);
    }
  };

  const handleJoinRoom = async (code: string) => {
    if (!user) return;
    setOnlineLoading(true);
    setOnlineError(null);
    try {
      const joined = await joinOnlineRoom({
        roomId: code,
        user,
        customization,
      });
      setActiveRoomId(joined.roomId);
    } catch (err) {
      setOnlineError(parseFriendlyError(err));
    } finally {
      setOnlineLoading(false);
    }
  };

  const handleHostChangeConfig = (mode: GameMode, nextBots: number) => {
    setSelectedMode(mode);
    setBotCount(nextBots);
    if (activeRoom && user && activeRoom.hostUid === user.uid && activeRoom.status === 'waiting') {
      updateRoomConfigByHost(activeRoom.roomId, mode, nextBots).catch((err) =>
        setOnlineError(parseFriendlyError(err))
      );
    }
  };

  const handleStartOnlineMatch = async () => {
    if (!user || !activeRoom || activeRoom.hostUid !== user.uid || !engineRef.current) return;
    if (isCoarsePointer) {
      requestMobileFullscreen();
    }
    setOnlineLoading(true);
    setOnlineError(null);
    try {
      const spawns = engineRef.current.getSpawnConfig();
      const humanPlayers = roomPlayers.filter((p) => !p.isBot);
      await startOnlineMatchByHost({
        roomId: activeRoom.roomId,
        mode: selectedMode,
        humanPlayers,
        botCount,
        spawnPoints: spawns.spawnPoints,
        seekerSpawn: spawns.seekerSpawn,
      });
    } catch (err) {
      setOnlineError(parseFriendlyError(err));
    } finally {
      setOnlineLoading(false);
    }
  };

  const handleLanConnectAddress = (addr: string) => {
    setLanServerAddress(addr);
    setLanError(null);
    lanClient.connect(addr);
  };

  const handleLanCreateRoom = () => {
    setLanError(null);
    lanClient.createRoom({
      mode: selectedMode,
      botCount,
      maxPlayers: 12,
      customization,
    });
  };

  const handleLanJoinRoom = (code: string) => {
    setLanError(null);
    lanClient.joinRoom(code, customization);
  };

  const handleLanHostChangeConfig = (mode: GameMode, nextBots: number) => {
    setSelectedMode(mode);
    setBotCount(nextBots);
    if (lanActiveRoom && lanActiveRoom.hostUid === lanClient.getClientId() && lanActiveRoom.status === 'waiting') {
      lanClient.updateConfig(mode, nextBots);
    }
  };

  const handleStartLanMatch = () => {
    if (!lanActiveRoom || lanActiveRoom.hostUid !== lanClient.getClientId() || !engineRef.current) return;
    if (isCoarsePointer) {
      requestMobileFullscreen();
    }
    setLanError(null);
    const spawns = engineRef.current.getSpawnConfig();
    lanClient.startMatch({
      mode: selectedMode,
      botCount,
      spawnPoints: spawns.spawnPoints,
      seekerSpawn: spawns.seekerSpawn,
    });
  };

  const showTouch =
    hud.phase !== 'menu' &&
    hud.phase !== 'ended' &&
    !paused &&
    !showSettings &&
    (settings.touchMode === 'on' || (settings.touchMode === 'auto' && isCoarsePointer));

  const touchActionLabel =
    hud.canRescue
      ? 'Rescue'
      : hud.canDisguise
        ? 'Morph'
        : hud.playerRole === 'chaser' || hud.playerRole === 'seeker' || hud.playerRole === 'infected'
          ? 'Tag'
          : hud.mode === 'last_standing'
            ? 'Bump'
            : 'Action';

  const isOnlineHost = Boolean(activeRoom && user && activeRoom.hostUid === user.uid);
  const isLanHost = Boolean(lanActiveRoom && lanActiveRoom.hostUid === lanClient.getClientId());
  const inAnyRoom = Boolean(activeRoom || lanActiveRoom);
  const isAnyHost = isOnlineHost || isLanHost;

  return (
    <div className="fixed inset-0 w-full h-full overflow-hidden bg-slate-950">
      {/* Dedicated WebGL Mount Container */}
      <div ref={canvasMountRef} className="absolute inset-0 w-full h-full" />

      {/* Main Menu */}
      {hud.phase === 'menu' && (
        <MainMenu
          selectedMode={selectedMode}
          botCount={botCount}
          customization={customization}
          stats={stats}
          user={user}
          authReady={authReady}
          activeRoom={activeRoom}
          roomPlayers={roomPlayers}
          openRooms={openRooms}
          onlineLoading={onlineLoading}
          onlineError={onlineError}
          isFullscreen={isFullscreen}
          canFullscreen={canFullscreen}
          onToggleFullscreen={toggleFullscreen}
          onSelectMode={setSelectedMode}
          onBotCountChange={setBotCount}
          onCustomizationChange={setCustomization}
          onPlaySolo={() => startSoloMatch(selectedMode)}
          onOpenSettings={() => setShowSettings(true)}
          onSignIn={handleSignIn}
          onSignOut={handleSignOut}
          onRefreshRooms={handleRefreshRooms}
          onCreateRoom={handleCreateRoom}
          onJoinRoom={handleJoinRoom}
          onLeaveRoom={handleLeaveRoom}
          onStartOnlineMatch={handleStartOnlineMatch}
          onHostChangeConfig={handleHostChangeConfig}
          playTab={playTab}
          onPlayTabChange={handlePlayTabChange}
          lanClientId={lanClient.getClientId()}
          lanStatus={lanStatus}
          lanInfo={lanInfo}
          lanServerAddress={lanServerAddress}
          lanActiveRoom={lanActiveRoom}
          lanRoomPlayers={lanRoomPlayers}
          lanOpenRooms={lanOpenRooms}
          lanError={lanError}
          onLanConnectAddress={handleLanConnectAddress}
          onLanRefreshRooms={() => lanClient.listRooms()}
          onLanCreateRoom={handleLanCreateRoom}
          onLanJoinRoom={handleLanJoinRoom}
          onLanLeaveRoom={handleLeaveLanRoom}
          onLanStartMatch={handleStartLanMatch}
          onLanHostChangeConfig={handleLanHostChangeConfig}
        />
      )}

      {/* Active Match HUD */}
      {hud.phase !== 'menu' && hud.phase !== 'ended' && engineRef.current && (
        <GameHUD
          hud={hud}
          mapRects={engineRef.current.getWorldMapRects()}
          arenaHalfSize={engineRef.current.getArenaHalfSize()}
          showMinimap={settings.showMinimap}
          minimapSize={settings.minimapSize}
          touchActive={showTouch}
          onToggleMinimap={() =>
            setSettings((prev) => ({ ...prev, showMinimap: !prev.showMinimap }))
          }
          onToggleMinimapSize={() =>
            setSettings((prev) => ({
              ...prev,
              minimapSize: prev.minimapSize === 'md' ? 'sm' : 'md',
            }))
          }
          onPause={togglePause}
        />
      )}

      {/* Touch Controls */}
      {showTouch && <TouchControls engineRef={engineRef} actionLabel={touchActionLabel} hud={hud} />}

      {/* Pause Overlay */}
      {paused && hud.phase !== 'menu' && hud.phase !== 'ended' && !showSettings && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/78 p-4">
          <div className="mobile-scroll max-h-[88dvh] overflow-y-auto w-full max-w-sm rounded-2xl bg-slate-900 border border-white/15 p-6 shadow-2xl space-y-3">
            <h2 className="font-display text-2xl font-bold text-white text-center mb-4">
              Game Paused
            </h2>
            <button
              type="button"
              onClick={togglePause}
              className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-sm cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Resume Match</span>
            </button>
            {canFullscreen && (
              <button
                type="button"
                onClick={toggleFullscreen}
                className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 font-semibold text-sm cursor-pointer"
              >
                {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
                <span>{isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}</span>
              </button>
            )}
            {!hud.isOnline && (
              <button
                type="button"
                onClick={() => startSoloMatch(selectedMode)}
                className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 font-semibold text-sm cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Restart Mode</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowSettings(true)}
              className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 font-semibold text-sm cursor-pointer"
            >
              <Settings className="w-4 h-4" />
              <span>Settings</span>
            </button>
            <button
              type="button"
              onClick={backToMenu}
              className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-slate-950 hover:bg-slate-800 border border-white/10 text-slate-300 font-semibold text-sm cursor-pointer"
            >
              <Home className="w-4 h-4" />
              <span>{hud.isOnline ? 'Leave Online Room' : 'Main Menu'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Match Results */}
      {matchResult && (
        <MatchResultsModal
          result={matchResult}
          isOnline={inAnyRoom}
          isHost={isAnyHost}
          onPlayAgain={() => {
            if (activeRoom) {
              handleStartOnlineMatch();
            } else if (lanActiveRoom) {
              handleStartLanMatch();
            } else {
              startSoloMatch(matchResult.mode);
            }
          }}
          onBackToMenu={backToMenu}
        />
      )}

      {/* Settings Modal */}
      {showSettings && (
        <SettingsModal
          settings={settings}
          onChange={setSettings}
          onClose={() => setShowSettings(false)}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ChasersApp />
    </ErrorBoundary>
  );
}
