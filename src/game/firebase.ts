import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  User,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  increment,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  ActorRole,
  BodyStyle,
  GAME_MODES,
  GameMode,
  HatStyle,
  LocalCareerStats,
  PlayerCustomization,
  RoomDoc,
  RoomEventDoc,
  RoomPlayerDoc,
} from './types';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

const googleProvider = new GoogleAuthProvider();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Startup connectivity test per Firestore SDK guidelines
async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
testConnection();

export function subscribeAuth(cb: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, cb);
}

export async function signInWithGoogle(): Promise<User> {
  try {
    const res = await signInWithPopup(auth, googleProvider);
    return res.user;
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code;
    if (code === 'auth/popup-blocked') {
      throw new Error('Pop-up was blocked by your browser. Please allow pop-ups to sign in with Google.');
    }
    throw err;
  }
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

function sanitizeName(name: string, max = 20): string {
  const clean = name.trim().replace(/\s+/g, ' ');
  return (clean || 'Runner').slice(0, max);
}

function sanitizeHexColor(hex: string): string {
  return /^#[0-9A-Fa-f]{6}$/.test(hex) ? hex : '#2563EB';
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Number.isFinite(v) ? v : 0));
}

function sanitizeBodyStyle(style?: BodyStyle): BodyStyle {
  return style === 'feminine' ? 'feminine' : 'masculine';
}

export async function syncUserProfileOnLogin(
  user: User,
  customization: PlayerCustomization,
  localStats: LocalCareerStats
): Promise<LocalCareerStats> {
  const path = `users/${user.uid}`;
  try {
    const ref = doc(db, 'users', user.uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const payload = {
        uid: user.uid,
        displayName: sanitizeName(customization.name || user.displayName || 'Runner', 20),
        jacketColor: sanitizeHexColor(customization.jacketColor),
        hatStyle: customization.hatStyle,
        bodyStyle: sanitizeBodyStyle(customization.bodyStyle),
        matchesPlayed: clamp(localStats.matchesPlayed, 0, 1000000),
        wins: clamp(localStats.wins, 0, 1000000),
        tagsLanded: clamp(localStats.tagsLanded, 0, 1000000),
        rescuesMade: clamp(localStats.rescuesMade, 0, 1000000),
        updatedAt: serverTimestamp(),
      };
      await setDoc(ref, payload);
      return localStats;
    }
    const d = snap.data();
    return {
      matchesPlayed: Number(d.matchesPlayed ?? localStats.matchesPlayed),
      wins: Number(d.wins ?? localStats.wins),
      tagsLanded: Number(d.tagsLanded ?? localStats.tagsLanded),
      rescuesMade: Number(d.rescuesMade ?? localStats.rescuesMade),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveUserMatchStats(
  user: User,
  customization: PlayerCustomization,
  stats: LocalCareerStats
): Promise<void> {
  const path = `users/${user.uid}`;
  try {
    const ref = doc(db, 'users', user.uid);
    await setDoc(
      ref,
      {
        uid: user.uid,
        displayName: sanitizeName(customization.name || user.displayName || 'Runner', 20),
        jacketColor: sanitizeHexColor(customization.jacketColor),
        hatStyle: customization.hatStyle,
        bodyStyle: sanitizeBodyStyle(customization.bodyStyle),
        matchesPlayed: clamp(stats.matchesPlayed, 0, 1000000),
        wins: clamp(stats.wins, 0, 1000000),
        tagsLanded: clamp(stats.tagsLanded, 0, 1000000),
        rescuesMade: clamp(stats.rescuesMade, 0, 1000000),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export function buildRoomPlayerPayload(params: {
  uid: string;
  isBot: boolean;
  name: string;
  jacketColor: string;
  hatStyle: HatStyle;
  bodyStyle?: BodyStyle;
  role: ActorRole;
  x?: number;
  y?: number;
  z?: number;
  ready?: boolean;
}): Omit<RoomPlayerDoc, 'updatedAt'> & { updatedAt: ReturnType<typeof serverTimestamp> } {
  return {
    uid: params.uid,
    isBot: params.isBot,
    name: sanitizeName(params.name, 20),
    jacketColor: sanitizeHexColor(params.jacketColor),
    hatStyle: params.hatStyle,
    bodyStyle: sanitizeBodyStyle(params.bodyStyle),
    role: params.role,
    x: clamp(params.x ?? 0, -49, 49),
    y: clamp(params.y ?? 0, -4, 39),
    z: clamp(params.z ?? 4, -49, 49),
    vx: 0,
    vz: 0,
    yaw: 0,
    sprinting: false,
    crouching: false,
    grounded: true,
    frozen: false,
    propLocked: false,
    disguiseProp: '',
    freezeThawProgress: 0,
    tagsLanded: 0,
    rescuesMade: 0,
    timeAsChaser: 0,
    survivedSec: 0,
    ready: params.ready ?? true,
    updatedAt: serverTimestamp(),
  };
}

export async function createOnlineRoom(params: {
  user: User;
  mode: GameMode;
  botCount: number;
  maxPlayers?: number;
  customization: PlayerCustomization;
}): Promise<string> {
  const roomId = generateRoomCode();
  const modeInfo = GAME_MODES.find((m) => m.id === params.mode)!;
  const roomPath = `rooms/${roomId}`;

  try {
    const roomRef = doc(db, 'rooms', roomId);
    await setDoc(roomRef, {
      roomId,
      hostUid: params.user.uid,
      hostName: sanitizeName(params.customization.name || params.user.displayName || 'Host', 24),
      mode: params.mode,
      status: 'waiting',
      maxPlayers: clamp(params.maxPlayers ?? 12, 2, 12),
      playerCount: 1,
      botCount: clamp(params.botCount, 0, 8),
      roundDurationSec: modeInfo.durationSec,
      matchStartEpochMs: 0,
      stormActive: false,
      stormRadius: 37,
      winnerTeam: '',
      summaryText: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const hostPlayerRef = doc(db, 'rooms', roomId, 'players', params.user.uid);
    await setDoc(
      hostPlayerRef,
      buildRoomPlayerPayload({
        uid: params.user.uid,
        isBot: false,
        name: params.customization.name || params.user.displayName || 'Host',
        jacketColor: params.customization.jacketColor,
        hatStyle: params.customization.hatStyle,
        bodyStyle: params.customization.bodyStyle,
        role: 'runner',
        x: 0,
        y: 0,
        z: 4,
        ready: true,
      })
    );

    return roomId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, roomPath);
  }
}

export async function listWaitingRooms(): Promise<RoomDoc[]> {
  const path = 'rooms';
  try {
    const q = query(collection(db, 'rooms'), where('status', '==', 'waiting'), limit(12));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as RoomDoc);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function joinOnlineRoom(params: {
  roomId: string;
  user: User;
  customization: PlayerCustomization;
}): Promise<RoomDoc> {
  const code = params.roomId.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
  if (code.length < 4) throw new Error('Enter a valid 4–12 character room code.');
  const roomPath = `rooms/${code}`;

  try {
    const roomRef = doc(db, 'rooms', code);
    const snap = await getDoc(roomRef);
    if (!snap.exists()) {
      throw new Error(`Room ${code} was not found.`);
    }
    const room = snap.data() as RoomDoc;
    if (room.status !== 'waiting') {
      throw new Error(`Room ${code} is already ${room.status}.`);
    }
    if (room.playerCount >= room.maxPlayers) {
      throw new Error(`Room ${code} is full (${room.maxPlayers}/${room.maxPlayers}).`);
    }

    const playerRef = doc(db, 'rooms', code, 'players', params.user.uid);
    const playerSnap = await getDoc(playerRef);

    const batch = writeBatch(db);
    if (!playerSnap.exists()) {
      batch.update(roomRef, {
        playerCount: increment(1),
        updatedAt: serverTimestamp(),
      });
      batch.set(
        playerRef,
        buildRoomPlayerPayload({
          uid: params.user.uid,
          isBot: false,
          name: params.customization.name || params.user.displayName || 'Runner',
          jacketColor: params.customization.jacketColor,
          hatStyle: params.customization.hatStyle,
          bodyStyle: params.customization.bodyStyle,
          role: 'runner',
          x: (Math.random() - 0.5) * 10,
          y: 0,
          z: 4 + (Math.random() - 0.5) * 4,
          ready: true,
        })
      );
    } else {
      batch.update(playerRef, {
        name: sanitizeName(params.customization.name || params.user.displayName || 'Runner', 20),
        jacketColor: sanitizeHexColor(params.customization.jacketColor),
        hatStyle: params.customization.hatStyle,
        bodyStyle: sanitizeBodyStyle(params.customization.bodyStyle),
        ready: true,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return room;
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('Room ')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, roomPath);
  }
}

export async function leaveOnlineRoom(roomId: string, uid: string, isHost: boolean): Promise<void> {
  const roomPath = `rooms/${roomId}`;
  try {
    const roomRef = doc(db, 'rooms', roomId);
    const playerRef = doc(db, 'rooms', roomId, 'players', uid);
    const snap = await getDoc(roomRef);
    if (!snap.exists() || snap.data().status === 'closed') return;

    if (isHost) {
      await updateDoc(roomRef, {
        status: 'closed',
        updatedAt: serverTimestamp(),
      });
    } else {
      const batch = writeBatch(db);
      batch.delete(playerRef);
      if (snap.data().status === 'waiting' && (snap.data().playerCount ?? 1) > 1) {
        batch.update(roomRef, {
          playerCount: increment(-1),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, roomPath);
  }
}

export async function updateRoomConfigByHost(
  roomId: string,
  mode: GameMode,
  botCount: number
): Promise<void> {
  const modeInfo = GAME_MODES.find((m) => m.id === mode)!;
  const path = `rooms/${roomId}`;
  try {
    await updateDoc(doc(db, 'rooms', roomId), {
      mode,
      botCount: clamp(botCount, 0, 8),
      roundDurationSec: modeInfo.durationSec,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function startOnlineMatchByHost(params: {
  roomId: string;
  mode: GameMode;
  humanPlayers: RoomPlayerDoc[];
  botCount: number;
  spawnPoints: { x: number; y: number; z: number }[];
  seekerSpawn: { x: number; y: number; z: number };
}): Promise<void> {
  const { roomId, mode, humanPlayers, botCount, spawnPoints, seekerSpawn } = params;
  const modeInfo = GAME_MODES.find((m) => m.id === mode)!;
  const path = `rooms/${roomId}`;

  const BOT_NAMES = ['Maya', 'Leo', 'Sam', 'Zoe', 'Kai', 'Nora', 'Toby', 'Aria'];
  const BOT_COLORS = ['#0EA5E9', '#8B5CF6', '#EC4899', '#16A34A', '#EAB308', '#DC2626', '#6366F1', '#06B6D4'];
  const BOT_HATS: HatStyle[] = ['none', 'cap', 'beanie', 'headphones'];
  const BOT_STYLES: BodyStyle[] = [
    'feminine',
    'masculine',
    'masculine',
    'feminine',
    'masculine',
    'feminine',
    'masculine',
    'feminine',
  ];

  try {
    const existingPlayersSnap = await getDocs(collection(db, 'rooms', roomId, 'players'));
    const existingIds = new Set(existingPlayersSnap.docs.map((d) => d.id));

    const batch = writeBatch(db);
    const totalBots = clamp(botCount, 0, Math.max(0, 12 - humanPlayers.length));
    const totalEntities = humanPlayers.length + totalBots;
    const hunterIdx = mode === 'last_standing' ? -1 : Math.floor(Math.random() * totalEntities);

    const assignRole = (idx: number): ActorRole => {
      const isHunter = idx === hunterIdx;
      if (mode === 'last_standing') return 'contender';
      if (mode === 'hide_seek' || mode === 'prop_hunt') return isHunter ? 'seeker' : 'hider';
      if (mode === 'infection') return isHunter ? 'infected' : 'survivor';
      return isHunter ? 'chaser' : 'runner';
    };

    // Update human roles & reset stats
    humanPlayers.forEach((hp, idx) => {
      const role = assignRole(idx);
      const sp = role === 'chaser' || role === 'seeker' || role === 'infected'
        ? seekerSpawn
        : spawnPoints[idx % spawnPoints.length];
      batch.update(doc(db, 'rooms', roomId, 'players', hp.uid), {
        role,
        frozen: false,
        freezeThawProgress: 0,
        tagsLanded: 0,
        rescuesMade: 0,
        timeAsChaser: 0,
        survivedSec: 0,
        disguiseProp: '',
        updatedAt: serverTimestamp(),
      });
      void sp;
    });

    // Spawn or overwrite bot docs (bot_0 .. bot_{totalBots-1}) and delete extras only if present
    for (let b = 0; b < 8; b++) {
      const botId = `bot_${b}`;
      const botRef = doc(db, 'rooms', roomId, 'players', botId);
      if (b < totalBots) {
        const idx = humanPlayers.length + b;
        const role = assignRole(idx);
        const sp =
          role === 'chaser' || role === 'seeker' || role === 'infected'
            ? seekerSpawn
            : spawnPoints[idx % spawnPoints.length];
        batch.set(
          botRef,
          buildRoomPlayerPayload({
            uid: botId,
            isBot: true,
            name: BOT_NAMES[b % BOT_NAMES.length],
            jacketColor: BOT_COLORS[b % BOT_COLORS.length],
            hatStyle: BOT_HATS[b % BOT_HATS.length],
            bodyStyle: BOT_STYLES[b % BOT_STYLES.length],
            role,
            x: sp.x + (Math.random() - 0.5) * 1.4,
            y: sp.y,
            z: sp.z + (Math.random() - 0.5) * 1.4,
            ready: true,
          })
        );
      } else if (existingIds.has(botId)) {
        batch.delete(botRef);
      }
    }

    batch.update(doc(db, 'rooms', roomId), {
      mode,
      status: 'countdown',
      roundDurationSec: modeInfo.durationSec,
      matchStartEpochMs: Date.now() + 3000,
      stormActive: false,
      stormRadius: 37,
      winnerTeam: '',
      summaryText: '',
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeRoom(
  roomId: string,
  onRoom: (room: RoomDoc | null) => void,
  onPlayers: (players: RoomPlayerDoc[]) => void,
  onEvents: (events: RoomEventDoc[]) => void
): () => void {
  const roomPath = `rooms/${roomId}`;
  const unsubRoom = onSnapshot(
    doc(db, 'rooms', roomId),
    (snap) => {
      onRoom(snap.exists() ? (snap.data() as RoomDoc) : null);
    },
    (error) => handleFirestoreError(error, OperationType.GET, roomPath)
  );

  const playersPath = `rooms/${roomId}/players`;
  const unsubPlayers = onSnapshot(
    query(collection(db, 'rooms', roomId, 'players'), limit(16)),
    (snap) => {
      onPlayers(snap.docs.map((d) => d.data() as RoomPlayerDoc));
    },
    (error) => handleFirestoreError(error, OperationType.LIST, playersPath)
  );

  const eventsPath = `rooms/${roomId}/events`;
  const unsubEvents = onSnapshot(
    query(collection(db, 'rooms', roomId, 'events'), limit(12)),
    (snap) => {
      onEvents(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<RoomEventDoc, 'id'>),
        }))
      );
    },
    (error) => handleFirestoreError(error, OperationType.LIST, eventsPath)
  );

  return () => {
    unsubRoom();
    unsubPlayers();
    unsubEvents();
  };
}

export async function pushOwnPlayerTransform(
  roomId: string,
  uid: string,
  data: {
    x: number;
    y: number;
    z: number;
    vx: number;
    vz: number;
    yaw: number;
    sprinting: boolean;
    crouching: boolean;
    grounded: boolean;
    propLocked: boolean;
    disguiseProp: string;
  }
): Promise<void> {
  const path = `rooms/${roomId}/players/${uid}`;
  try {
    await updateDoc(doc(db, 'rooms', roomId, 'players', uid), {
      x: clamp(data.x, -49, 49),
      y: clamp(data.y, -4, 39),
      z: clamp(data.z, -49, 49),
      vx: clamp(data.vx, -39, 39),
      vz: clamp(data.vz, -39, 39),
      yaw: clamp(data.yaw, -19, 19),
      sprinting: data.sprinting,
      crouching: data.crouching,
      grounded: data.grounded,
      propLocked: data.propLocked,
      disguiseProp: data.disguiseProp.slice(0, 16),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    // Ignore benign not-found if player left or room closed mid-frame
    if (error instanceof Error && error.message.includes('No document to update')) return;
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function syncOwnRoomAppearance(
  roomId: string,
  uid: string,
  customization: PlayerCustomization
): Promise<void> {
  const path = `rooms/${roomId}/players/${uid}`;
  try {
    await updateDoc(doc(db, 'rooms', roomId, 'players', uid), {
      name: sanitizeName(customization.name, 20),
      jacketColor: sanitizeHexColor(customization.jacketColor),
      hatStyle: customization.hatStyle,
      bodyStyle: sanitizeBodyStyle(customization.bodyStyle),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes('No document to update')) return;
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function hostUpdateMatchBatch(params: {
  roomId: string;
  roomUpdates?: Partial<Pick<RoomDoc, 'status' | 'stormActive' | 'stormRadius' | 'winnerTeam' | 'summaryText'>>;
  botUpdates?: Array<{
    uid: string;
    data: Partial<RoomPlayerDoc>;
  }>;
  humanStateUpdates?: Array<{
    uid: string;
    data: Partial<
      Pick<
        RoomPlayerDoc,
        'role' | 'frozen' | 'freezeThawProgress' | 'tagsLanded' | 'rescuesMade' | 'timeAsChaser' | 'survivedSec' | 'disguiseProp'
      >
    >;
  }>;
}): Promise<void> {
  const path = `rooms/${params.roomId}`;
  try {
    const batch = writeBatch(db);
    let ops = 0;

    if (params.roomUpdates && Object.keys(params.roomUpdates).length > 0) {
      batch.update(doc(db, 'rooms', params.roomId), {
        ...params.roomUpdates,
        updatedAt: serverTimestamp(),
      });
      ops++;
    }

    for (const b of params.botUpdates ?? []) {
      const d = b.data;
      batch.update(doc(db, 'rooms', params.roomId, 'players', b.uid), {
        ...d,
        ...(d.x !== undefined ? { x: clamp(d.x, -49, 49) } : {}),
        ...(d.y !== undefined ? { y: clamp(d.y, -4, 39) } : {}),
        ...(d.z !== undefined ? { z: clamp(d.z, -49, 49) } : {}),
        ...(d.vx !== undefined ? { vx: clamp(d.vx, -39, 39) } : {}),
        ...(d.vz !== undefined ? { vz: clamp(d.vz, -39, 39) } : {}),
        ...(d.yaw !== undefined ? { yaw: clamp(d.yaw, -19, 19) } : {}),
        ...(d.freezeThawProgress !== undefined ? { freezeThawProgress: clamp(d.freezeThawProgress, 0, 1) } : {}),
        ...(d.tagsLanded !== undefined ? { tagsLanded: clamp(d.tagsLanded, 0, 500) } : {}),
        ...(d.rescuesMade !== undefined ? { rescuesMade: clamp(d.rescuesMade, 0, 500) } : {}),
        ...(d.timeAsChaser !== undefined ? { timeAsChaser: clamp(d.timeAsChaser, 0, 1000) } : {}),
        ...(d.survivedSec !== undefined ? { survivedSec: clamp(d.survivedSec, 0, 1000) } : {}),
        ...(d.disguiseProp !== undefined ? { disguiseProp: d.disguiseProp.slice(0, 16) } : {}),
        updatedAt: serverTimestamp(),
      });
      ops++;
    }

    for (const h of params.humanStateUpdates ?? []) {
      const d = h.data;
      batch.update(doc(db, 'rooms', params.roomId, 'players', h.uid), {
        ...d,
        ...(d.freezeThawProgress !== undefined ? { freezeThawProgress: clamp(d.freezeThawProgress, 0, 1) } : {}),
        ...(d.tagsLanded !== undefined ? { tagsLanded: clamp(d.tagsLanded, 0, 500) } : {}),
        ...(d.rescuesMade !== undefined ? { rescuesMade: clamp(d.rescuesMade, 0, 500) } : {}),
        ...(d.timeAsChaser !== undefined ? { timeAsChaser: clamp(d.timeAsChaser, 0, 1000) } : {}),
        ...(d.survivedSec !== undefined ? { survivedSec: clamp(d.survivedSec, 0, 1000) } : {}),
        ...(d.disguiseProp !== undefined ? { disguiseProp: d.disguiseProp.slice(0, 16) } : {}),
        updatedAt: serverTimestamp(),
      });
      ops++;
    }

    if (ops > 0) {
      await batch.commit();
    }
  } catch (error) {
    if (error instanceof Error && error.message.includes('No document to update')) return;
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function sendRoomEvent(
  roomId: string,
  actorUid: string,
  text: string,
  tone: RoomEventDoc['tone']
): Promise<void> {
  const id = `evt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const path = `rooms/${roomId}/events/${id}`;
  try {
    await setDoc(doc(db, 'rooms', roomId, 'events', id), {
      actorUid,
      text: text.slice(0, 120),
      tone,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}
