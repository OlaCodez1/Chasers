export type GameMode =
  | 'tag'
  | 'freeze_tag'
  | 'hide_seek'
  | 'infection'
  | 'prop_hunt'
  | 'last_standing';

export type ActorRole =
  | 'chaser'
  | 'runner'
  | 'seeker'
  | 'hider'
  | 'infected'
  | 'survivor'
  | 'contender'
  | 'eliminated';

export type PropType = 'crate' | 'cone' | 'bin' | 'bench' | 'bush';

export type HatStyle = 'none' | 'cap' | 'beanie' | 'headphones';

export type BodyStyle = 'masculine' | 'feminine';

export type CameraMode = 'auto' | 'drag' | 'pointerlock';

export interface GameSettings {
  sensitivityX: number;
  sensitivityY: number;
  invertY: boolean;
  cameraMode: CameraMode;
  masterVolume: number;
  sfxVolume: number;
  shadows: boolean;
  showMinimap: boolean;
  minimapSize: 'sm' | 'md';
  touchMode: 'auto' | 'on' | 'off';
}

export interface PlayerCustomization {
  name: string;
  jacketColor: string;
  hatStyle: HatStyle;
  bodyStyle: BodyStyle;
}

export interface GameModeInfo {
  id: GameMode;
  title: string;
  tagline: string;
  rules: string;
  durationSec: number;
  hidingSec: number;
  accent: string;
}

export const GAME_MODES: GameModeInfo[] = [
  {
    id: 'tag',
    title: 'Classic Tag',
    tagline: 'Outrun the chaser or pass the tag fast.',
    rules: 'If you get tagged, you become the Chaser. Hold the lowest Chaser time or finish as a Runner to win.',
    durationSec: 90,
    hidingSec: 0,
    accent: '#F97316',
  },
  {
    id: 'freeze_tag',
    title: 'Freeze Tag',
    tagline: 'Freeze runners in ice. Rescue frozen allies.',
    rules: 'Chasers freeze Runners on touch. Stand close to a frozen teammate and hold E (or stay near) to thaw them before Freeze Storm hits.',
    durationSec: 105,
    hidingSec: 0,
    accent: '#0EA5E9',
  },
  {
    id: 'hide_seek',
    title: 'Hide & Seek',
    tagline: '15s head start to vanish into the schoolyard.',
    rules: 'Hiders sprint for cover during the countdown and crouch (C) to stay hidden. Seekers hunt everyone before time runs out.',
    durationSec: 105,
    hidingSec: 15,
    accent: '#8B5CF6',
  },
  {
    id: 'infection',
    title: 'Infection',
    tagline: 'Every tag turns a survivor into an infected.',
    rules: 'One player starts Infected. Tagged survivors immediately join the Infected swarm. Outlast the swarm to win.',
    durationSec: 95,
    hidingSec: 0,
    accent: '#84CC16',
  },
  {
    id: 'prop_hunt',
    title: 'Prop Hunt',
    tagline: 'Disguise as schoolyard props and blend in.',
    rules: 'Hiders press E to disguise as crates, cones, benches, bins, or bushes and F to lock rotation. Seekers tag suspicious props.',
    durationSec: 110,
    hidingSec: 15,
    accent: '#EC4899',
  },
  {
    id: 'last_standing',
    title: 'Last Player Standing',
    tagline: 'Stay inside the shrinking playground storm.',
    rules: 'Dash-bump rivals (Click or E) toward the shrinking storm ring and use jump pads to survive as the final contender.',
    durationSec: 90,
    hidingSec: 0,
    accent: '#EAB308',
  },
];

export interface MinimapActor {
  id: string;
  x: number;
  z: number;
  yaw: number;
  role: ActorRole;
  frozen: boolean;
  isPlayer: boolean;
  crouching: boolean;
  disguised: boolean;
  visibleOnMap: boolean;
}

export interface NotificationItem {
  id: number;
  text: string;
  tone: 'info' | 'warning' | 'success' | 'danger';
}

export interface HUDState {
  phase: 'menu' | 'countdown' | 'hiding' | 'playing' | 'ended';
  mode: GameMode;
  timeRemaining: number;
  countdownRemaining: number;
  playerRole: ActorRole;
  playerFrozen: boolean;
  playerCrouching: boolean;
  playerProp: PropType | null;
  propLocked: boolean;
  stamina: number;
  maxStamina: number;
  tagCooldown: number;
  rescueProgress: number;
  canRescue: boolean;
  canDisguise: boolean;
  nearbyPropLabel: string | null;
  stormActive: boolean;
  stormRadius: number;
  aliveRunners: number;
  frozenCount: number;
  chasersCount: number;
  totalPlayers: number;
  tagsLanded: number;
  rescuesMade: number;
  pointerLocked: boolean;
  actionPrompt: string | null;
  nearestEnemyDist: number | null;
  nearestEnemyBearing: number | null;
  enemyRoleLabel: string | null;
  minimapActors: MinimapActor[];
  notifications: NotificationItem[];
  isOnline?: boolean;
  roomCode?: string | null;
}

export interface MatchActorSummary {
  id: string;
  name: string;
  isPlayer: boolean;
  role: ActorRole;
  frozen: boolean;
  tagsLanded: number;
  rescuesMade: number;
  timeAsChaser: number;
  survivedSec: number;
  color: string;
}

export interface MatchResult {
  mode: GameMode;
  winnerTeam: string;
  playerWon: boolean;
  summaryText: string;
  durationSec: number;
  actors: MatchActorSummary[];
}

export interface LocalCareerStats {
  matchesPlayed: number;
  wins: number;
  tagsLanded: number;
  rescuesMade: number;
}

export interface RoomDoc {
  roomId: string;
  hostUid: string;
  hostName: string;
  mode: GameMode;
  status: 'waiting' | 'countdown' | 'hiding' | 'playing' | 'ended' | 'closed';
  maxPlayers: number;
  playerCount: number;
  botCount: number;
  roundDurationSec: number;
  matchStartEpochMs: number;
  stormActive: boolean;
  stormRadius: number;
  winnerTeam: string;
  summaryText: string;
}

export interface RoomPlayerDoc {
  uid: string;
  isBot: boolean;
  name: string;
  jacketColor: string;
  hatStyle: HatStyle;
  bodyStyle?: BodyStyle;
  role: ActorRole;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  sprinting: boolean;
  crouching: boolean;
  grounded: boolean;
  frozen: boolean;
  propLocked: boolean;
  disguiseProp: string;
  freezeThawProgress: number;
  tagsLanded: number;
  rescuesMade: number;
  timeAsChaser: number;
  survivedSec: number;
  ready: boolean;
}

export interface RoomEventDoc {
  id: string;
  actorUid: string;
  text: string;
  tone: 'info' | 'warning' | 'success' | 'danger';
}

export const DEFAULT_SETTINGS: GameSettings = {
  sensitivityX: 1.0,
  sensitivityY: 1.0,
  invertY: false,
  cameraMode: 'auto',
  masterVolume: 0.7,
  sfxVolume: 0.85,
  shadows: true,
  showMinimap: true,
  minimapSize: 'md',
  touchMode: 'auto',
};

export const DEFAULT_CUSTOMIZATION: PlayerCustomization = {
  name: 'Runner',
  jacketColor: '#2563EB',
  hatStyle: 'none',
  bodyStyle: 'masculine',
};
