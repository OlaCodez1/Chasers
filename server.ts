import express from 'express';
import fs from 'fs';
import http from 'http';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocket, WebSocketServer } from 'ws';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

type GameMode =
  | 'tag'
  | 'freeze_tag'
  | 'hide_seek'
  | 'infection'
  | 'prop_hunt'
  | 'last_standing';

const MODE_DURATIONS: Record<GameMode, number> = {
  tag: 90,
  freeze_tag: 105,
  hide_seek: 105,
  infection: 95,
  prop_hunt: 110,
  last_standing: 90,
};

interface LanPlayer {
  uid: string;
  isBot: boolean;
  name: string;
  jacketColor: string;
  hatStyle: 'none' | 'cap' | 'beanie' | 'headphones';
  bodyStyle: 'masculine' | 'feminine';
  role: string;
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

interface LanEvent {
  id: string;
  actorUid: string;
  text: string;
  tone: 'info' | 'warning' | 'success' | 'danger';
}

interface LanRoom {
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
  players: Map<string, LanPlayer>;
  events: LanEvent[];
  dirty: boolean;
}

interface ClientSession {
  ws: WebSocket;
  clientId: string;
  roomId: string | null;
}

const rooms = new Map<string, LanRoom>();
const clients = new Map<WebSocket, ClientSession>();
const clientById = new Map<string, ClientSession>();
const disconnectTimers = new Map<string, NodeJS.Timeout>();

function clamp(v: unknown, min: number, max: number, fallback = 0): number {
  const n = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function sanitizeName(name: unknown, max = 20, fallback = 'Runner'): string {
  if (typeof name !== 'string') return fallback;
  const clean = name.trim().replace(/\s+/g, ' ');
  return (clean || fallback).slice(0, max);
}

function sanitizeColor(hex: unknown): string {
  return typeof hex === 'string' && /^#[0-9A-Fa-f]{6}$/.test(hex) ? hex : '#2563EB';
}

function sanitizeHat(hat: unknown): LanPlayer['hatStyle'] {
  if (hat === 'cap' || hat === 'beanie' || hat === 'headphones') return hat;
  return 'none';
}

function sanitizeBodyStyle(style: unknown): LanPlayer['bodyStyle'] {
  return style === 'feminine' ? 'feminine' : 'masculine';
}

function sanitizeMode(mode: unknown): GameMode {
  if (
    mode === 'tag' ||
    mode === 'freeze_tag' ||
    mode === 'hide_seek' ||
    mode === 'infection' ||
    mode === 'prop_hunt' ||
    mode === 'last_standing'
  ) {
    return mode;
  }
  return 'freeze_tag';
}

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 20; attempt++) {
    let out = '';
    for (let i = 0; i < 6; i++) {
      out += chars[Math.floor(Math.random() * chars.length)];
    }
    if (!rooms.has(out)) return out;
  }
  return `L${Date.now().toString(36).toUpperCase().slice(-5)}`;
}

function getLanNetworkInfo(port: number) {
  const interfaces = os.networkInterfaces();
  const ips: string[] = [];
  for (const name of Object.keys(interfaces)) {
    const addrs = interfaces[name];
    if (!addrs) continue;
    for (const addr of addrs) {
      if (addr.family === 'IPv4' && !addr.internal) {
        ips.push(addr.address);
      }
    }
  }
  const uniqueIps = Array.from(new Set(ips));
  return {
    port,
    hostname: os.hostname(),
    ips: uniqueIps,
    urls: uniqueIps.map((ip) => `http://${ip}:${port}`),
  };
}

function serializeRoomDoc(r: LanRoom) {
  let humans = 0;
  for (const p of r.players.values()) {
    if (!p.isBot) humans++;
  }
  r.playerCount = humans;
  return {
    roomId: r.roomId,
    hostUid: r.hostUid,
    hostName: r.hostName,
    mode: r.mode,
    status: r.status,
    maxPlayers: r.maxPlayers,
    playerCount: humans,
    botCount: r.botCount,
    roundDurationSec: r.roundDurationSec,
    matchStartEpochMs: r.matchStartEpochMs,
    stormActive: r.stormActive,
    stormRadius: r.stormRadius,
    winnerTeam: r.winnerTeam,
    summaryText: r.summaryText,
  };
}

function getWaitingRoomsList() {
  const list = [];
  for (const r of rooms.values()) {
    if (r.status === 'waiting') {
      list.push(serializeRoomDoc(r));
    }
  }
  return list;
}

function sendJson(ws: WebSocket, payload: unknown): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcastRoomSnapshot(room: LanRoom): void {
  const roomDoc = serializeRoomDoc(room);
  const players = Array.from(room.players.values());
  const msg = JSON.stringify({
    type: 'room_snapshot',
    room: roomDoc,
    players,
    events: room.events,
  });
  for (const session of clients.values()) {
    if (session.roomId === room.roomId && session.ws.readyState === WebSocket.OPEN) {
      session.ws.send(msg);
    }
  }
  room.dirty = false;
}

function broadcastWaitingRooms(): void {
  const msg = JSON.stringify({
    type: 'rooms_list',
    rooms: getWaitingRoomsList(),
  });
  for (const session of clients.values()) {
    if (!session.roomId && session.ws.readyState === WebSocket.OPEN) {
      session.ws.send(msg);
    }
  }
}

function removePlayerFromRoom(clientId: string, explicitLeave: boolean): void {
  const existingSession = clientById.get(clientId);
  for (const room of rooms.values()) {
    if (!room.players.has(clientId)) continue;

    if (room.hostUid === clientId) {
      room.status = 'closed';
      const closeMsg = JSON.stringify({
        type: 'room_closed',
        roomId: room.roomId,
        reason: explicitLeave ? 'The host closed the LAN room.' : 'Host disconnected from LAN room.',
      });
      for (const session of clients.values()) {
        if (session.roomId === room.roomId) {
          session.roomId = null;
          if (session.ws.readyState === WebSocket.OPEN) {
            session.ws.send(closeMsg);
          }
        }
      }
      rooms.delete(room.roomId);
      broadcastWaitingRooms();
      return;
    }

    room.players.delete(clientId);
    if (existingSession) existingSession.roomId = null;
    if (room.players.size === 0) {
      rooms.delete(room.roomId);
    } else {
      broadcastRoomSnapshot(room);
    }
    broadcastWaitingRooms();
    return;
  }
}

async function startServer() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, mode: IS_PROD ? 'production' : 'development' });
  });

  app.get('/api/lan/info', (_req, res) => {
    res.json(getLanNetworkInfo(PORT));
  });

  app.get('/api/lan/rooms', (_req, res) => {
    res.json({ rooms: getWaitingRoomsList() });
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws/lan' });

  wss.on('connection', (ws) => {
    const tempId = `lan_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    const session: ClientSession = { ws, clientId: tempId, roomId: null };
    clients.set(ws, session);
    clientById.set(tempId, session);

    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(raw.toString()) as Record<string, unknown>;
      } catch {
        return;
      }

      const type = msg.type;
      if (type === 'ping') {
        sendJson(ws, { type: 'pong', ts: Date.now() });
        return;
      }

      if (type === 'hello') {
        const requestedId =
          typeof msg.clientId === 'string' && /^[A-Za-z0-9_-]{6,48}$/.test(msg.clientId)
            ? msg.clientId
            : session.clientId;

        const pendingTimer = disconnectTimers.get(requestedId);
        if (pendingTimer) {
          clearTimeout(pendingTimer);
          disconnectTimers.delete(requestedId);
        }

        if (requestedId !== session.clientId) {
          clientById.delete(session.clientId);
          session.clientId = requestedId;
          clientById.set(requestedId, session);
        }

        // Reattach to existing room if reconnecting cleanly
        for (const room of rooms.values()) {
          if (room.players.has(session.clientId)) {
            session.roomId = room.roomId;
            sendJson(ws, {
              type: 'room_joined',
              room: serializeRoomDoc(room),
              players: Array.from(room.players.values()),
              events: room.events,
            });
            break;
          }
        }

        sendJson(ws, {
          type: 'welcome',
          clientId: session.clientId,
          rooms: getWaitingRoomsList(),
          lanInfo: getLanNetworkInfo(PORT),
        });
        return;
      }

      if (type === 'list_rooms') {
        sendJson(ws, {
          type: 'rooms_list',
          rooms: getWaitingRoomsList(),
          lanInfo: getLanNetworkInfo(PORT),
        });
        return;
      }

      if (type === 'create_room') {
        if (session.roomId) {
          removePlayerFromRoom(session.clientId, true);
        }
        const mode = sanitizeMode(msg.mode);
        const botCount = clamp(msg.botCount, 0, 8, 5);
        const maxPlayers = clamp(msg.maxPlayers, 2, 12, 12);
        const custom = (msg.customization ?? {}) as Record<string, unknown>;
        const hostName = sanitizeName(custom.name, 20, 'Host');
        const roomId = generateRoomCode();

        const hostPlayer: LanPlayer = {
          uid: session.clientId,
          isBot: false,
          name: hostName,
          jacketColor: sanitizeColor(custom.jacketColor),
          hatStyle: sanitizeHat(custom.hatStyle),
          bodyStyle: sanitizeBodyStyle(custom.bodyStyle),
          role: 'runner',
          x: 0,
          y: 0,
          z: 4,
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
          ready: true,
        };

        const room: LanRoom = {
          roomId,
          hostUid: session.clientId,
          hostName,
          mode,
          status: 'waiting',
          maxPlayers,
          playerCount: 1,
          botCount,
          roundDurationSec: MODE_DURATIONS[mode],
          matchStartEpochMs: 0,
          stormActive: false,
          stormRadius: 37,
          winnerTeam: '',
          summaryText: '',
          players: new Map([[session.clientId, hostPlayer]]),
          events: [],
          dirty: false,
        };

        rooms.set(roomId, room);
        session.roomId = roomId;

        sendJson(ws, {
          type: 'room_joined',
          room: serializeRoomDoc(room),
          players: Array.from(room.players.values()),
          events: room.events,
        });
        broadcastWaitingRooms();
        return;
      }

      if (type === 'join_room') {
        const code =
          typeof msg.roomId === 'string'
            ? msg.roomId.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12)
            : '';
        const room = rooms.get(code);
        if (!room) {
          sendJson(ws, { type: 'lan_error', message: `LAN Room ${code || '?'} was not found.` });
          return;
        }
        if (room.status !== 'waiting' && !room.players.has(session.clientId)) {
          sendJson(ws, { type: 'lan_error', message: `Room ${code} is already ${room.status}.` });
          return;
        }
        const humanCount = Array.from(room.players.values()).filter((p) => !p.isBot).length;
        if (!room.players.has(session.clientId) && humanCount >= room.maxPlayers) {
          sendJson(ws, {
            type: 'lan_error',
            message: `Room ${code} is full (${room.maxPlayers}/${room.maxPlayers}).`,
          });
          return;
        }

        if (session.roomId && session.roomId !== code) {
          removePlayerFromRoom(session.clientId, true);
        }

        const custom = (msg.customization ?? {}) as Record<string, unknown>;
        const existing = room.players.get(session.clientId);
        const player: LanPlayer = existing
          ? {
              ...existing,
              name: sanitizeName(custom.name, 20, existing.name),
              jacketColor: sanitizeColor(custom.jacketColor),
              hatStyle: sanitizeHat(custom.hatStyle),
              bodyStyle: sanitizeBodyStyle(custom.bodyStyle),
              ready: true,
            }
          : {
              uid: session.clientId,
              isBot: false,
              name: sanitizeName(custom.name, 20, 'Runner'),
              jacketColor: sanitizeColor(custom.jacketColor),
              hatStyle: sanitizeHat(custom.hatStyle),
              bodyStyle: sanitizeBodyStyle(custom.bodyStyle),
              role: 'runner',
              x: (Math.random() - 0.5) * 10,
              y: 0,
              z: 4 + (Math.random() - 0.5) * 4,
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
              ready: true,
            };

        room.players.set(session.clientId, player);
        session.roomId = room.roomId;

        sendJson(ws, {
          type: 'room_joined',
          room: serializeRoomDoc(room),
          players: Array.from(room.players.values()),
          events: room.events,
        });
        broadcastRoomSnapshot(room);
        broadcastWaitingRooms();
        return;
      }

      if (type === 'leave_room') {
        removePlayerFromRoom(session.clientId, true);
        return;
      }

      if (type === 'update_config') {
        const room = session.roomId ? rooms.get(session.roomId) : undefined;
        if (!room || room.hostUid !== session.clientId) return;
        room.mode = sanitizeMode(msg.mode);
        room.botCount = clamp(msg.botCount, 0, 8, room.botCount);
        room.roundDurationSec = MODE_DURATIONS[room.mode];
        broadcastRoomSnapshot(room);
        broadcastWaitingRooms();
        return;
      }

      if (type === 'update_appearance') {
        const room = session.roomId ? rooms.get(session.roomId) : undefined;
        if (!room || room.status !== 'waiting') return;
        const player = room.players.get(session.clientId);
        if (!player) return;
        const custom = (msg.customization ?? {}) as Record<string, unknown>;
        player.name = sanitizeName(custom.name, 20, player.name);
        player.jacketColor = sanitizeColor(custom.jacketColor);
        player.hatStyle = sanitizeHat(custom.hatStyle);
        player.bodyStyle = sanitizeBodyStyle(custom.bodyStyle);
        if (room.hostUid === session.clientId) {
          room.hostName = player.name;
        }
        broadcastRoomSnapshot(room);
        broadcastWaitingRooms();
        return;
      }

      if (type === 'start_match') {
        const room = session.roomId ? rooms.get(session.roomId) : undefined;
        if (!room || room.hostUid !== session.clientId) return;

        const mode = sanitizeMode(msg.mode ?? room.mode);
        const requestedBots = clamp(msg.botCount ?? room.botCount, 0, 8, 5);
        const spawnPoints = Array.isArray(msg.spawnPoints) && msg.spawnPoints.length > 0
          ? (msg.spawnPoints as Array<{ x: number; y: number; z: number }>)
          : [{ x: 0, y: 0, z: 4 }];
        const seekerSpawn =
          msg.seekerSpawn && typeof msg.seekerSpawn === 'object'
            ? (msg.seekerSpawn as { x: number; y: number; z: number })
            : { x: 0, y: 0, z: -16.5 };

        // Remove old bots
        for (const [id, p] of room.players) {
          if (p.isBot) room.players.delete(id);
        }

        const humans = Array.from(room.players.values());
        const totalBots = clamp(requestedBots, 0, Math.max(0, 12 - humans.length), 0);
        const totalEntities = humans.length + totalBots;
        const hunterIdx = mode === 'last_standing' ? -1 : Math.floor(Math.random() * totalEntities);

        const assignRole = (idx: number): string => {
          const isHunter = idx === hunterIdx;
          if (mode === 'last_standing') return 'contender';
          if (mode === 'hide_seek' || mode === 'prop_hunt') return isHunter ? 'seeker' : 'hider';
          if (mode === 'infection') return isHunter ? 'infected' : 'survivor';
          return isHunter ? 'chaser' : 'runner';
        };

        humans.forEach((hp, idx) => {
          hp.role = assignRole(idx);
          hp.frozen = false;
          hp.freezeThawProgress = 0;
          hp.tagsLanded = 0;
          hp.rescuesMade = 0;
          hp.timeAsChaser = 0;
          hp.survivedSec = 0;
          hp.disguiseProp = '';
          hp.propLocked = false;
        });

        const BOT_NAMES = ['Maya', 'Leo', 'Sam', 'Zoe', 'Kai', 'Nora', 'Toby', 'Aria'];
        const BOT_COLORS = ['#0EA5E9', '#8B5CF6', '#EC4899', '#16A34A', '#EAB308', '#DC2626', '#6366F1', '#06B6D4'];
        const BOT_HATS: LanPlayer['hatStyle'][] = ['none', 'cap', 'beanie', 'headphones'];
        const BOT_STYLES: LanPlayer['bodyStyle'][] = [
          'feminine',
          'masculine',
          'masculine',
          'feminine',
          'masculine',
          'feminine',
          'masculine',
          'feminine',
        ];

        for (let b = 0; b < totalBots; b++) {
          const botId = `bot_${b}`;
          const idx = humans.length + b;
          const role = assignRole(idx);
          const sp =
            role === 'chaser' || role === 'seeker' || role === 'infected'
              ? seekerSpawn
              : spawnPoints[idx % spawnPoints.length];
          room.players.set(botId, {
            uid: botId,
            isBot: true,
            name: BOT_NAMES[b % BOT_NAMES.length],
            jacketColor: BOT_COLORS[b % BOT_COLORS.length],
            hatStyle: BOT_HATS[b % BOT_HATS.length],
            bodyStyle: BOT_STYLES[b % BOT_STYLES.length],
            role,
            x: clamp((sp.x ?? 0) + (Math.random() - 0.5) * 1.4, -49, 49),
            y: clamp(sp.y ?? 0, -4, 39),
            z: clamp((sp.z ?? 4) + (Math.random() - 0.5) * 1.4, -49, 49),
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
            ready: true,
          });
        }

        room.mode = mode;
        room.botCount = totalBots;
        room.status = 'countdown';
        room.roundDurationSec = MODE_DURATIONS[mode];
        room.matchStartEpochMs = Date.now() + 3000;
        room.stormActive = false;
        room.stormRadius = 37;
        room.winnerTeam = '';
        room.summaryText = '';
        room.events = [];

        broadcastRoomSnapshot(room);
        broadcastWaitingRooms();
        return;
      }

      if (type === 'player_transform') {
        const room = session.roomId ? rooms.get(session.roomId) : undefined;
        if (!room) return;
        const player = room.players.get(session.clientId);
        if (!player) return;
        const data = (msg.data ?? {}) as Record<string, unknown>;
        player.x = clamp(data.x, -49, 49, player.x);
        player.y = clamp(data.y, -4, 39, player.y);
        player.z = clamp(data.z, -49, 49, player.z);
        player.vx = clamp(data.vx, -39, 39, 0);
        player.vz = clamp(data.vz, -39, 39, 0);
        player.yaw = clamp(data.yaw, -19, 19, player.yaw);
        player.sprinting = Boolean(data.sprinting);
        player.crouching = Boolean(data.crouching);
        player.grounded = Boolean(data.grounded);
        player.propLocked = Boolean(data.propLocked);
        player.disguiseProp = typeof data.disguiseProp === 'string' ? data.disguiseProp.slice(0, 16) : '';
        room.dirty = true;
        return;
      }

      if (type === 'host_batch') {
        const room = session.roomId ? rooms.get(session.roomId) : undefined;
        if (!room || room.hostUid !== session.clientId) return;

        let critical = false;
        const roomUpdates = msg.roomUpdates as Record<string, unknown> | undefined;
        if (roomUpdates && typeof roomUpdates === 'object') {
          if (
            roomUpdates.status === 'waiting' ||
            roomUpdates.status === 'countdown' ||
            roomUpdates.status === 'hiding' ||
            roomUpdates.status === 'playing' ||
            roomUpdates.status === 'ended'
          ) {
            room.status = roomUpdates.status;
            critical = true;
          }
          if (typeof roomUpdates.stormActive === 'boolean') {
            if (room.stormActive !== roomUpdates.stormActive) critical = true;
            room.stormActive = roomUpdates.stormActive;
          }
          if (roomUpdates.stormRadius !== undefined) {
            room.stormRadius = clamp(roomUpdates.stormRadius, 4, 49, room.stormRadius);
          }
          if (typeof roomUpdates.winnerTeam === 'string') {
            room.winnerTeam = roomUpdates.winnerTeam.slice(0, 40);
            critical = true;
          }
          if (typeof roomUpdates.summaryText === 'string') {
            room.summaryText = roomUpdates.summaryText.slice(0, 140);
            critical = true;
          }
        }

        const applyPlayerPatch = (uid: string, d: Record<string, unknown>) => {
          const p = room.players.get(uid);
          if (!p) return;
          if (typeof d.role === 'string') p.role = d.role;
          if (d.x !== undefined) p.x = clamp(d.x, -49, 49, p.x);
          if (d.y !== undefined) p.y = clamp(d.y, -4, 39, p.y);
          if (d.z !== undefined) p.z = clamp(d.z, -49, 49, p.z);
          if (d.vx !== undefined) p.vx = clamp(d.vx, -39, 39, p.vx);
          if (d.vz !== undefined) p.vz = clamp(d.vz, -39, 39, p.vz);
          if (d.yaw !== undefined) p.yaw = clamp(d.yaw, -19, 19, p.yaw);
          if (typeof d.sprinting === 'boolean') p.sprinting = d.sprinting;
          if (typeof d.crouching === 'boolean') p.crouching = d.crouching;
          if (typeof d.grounded === 'boolean') p.grounded = d.grounded;
          if (typeof d.frozen === 'boolean') p.frozen = d.frozen;
          if (typeof d.propLocked === 'boolean') p.propLocked = d.propLocked;
          if (typeof d.disguiseProp === 'string') p.disguiseProp = d.disguiseProp.slice(0, 16);
          if (d.freezeThawProgress !== undefined) {
            p.freezeThawProgress = clamp(d.freezeThawProgress, 0, 1, p.freezeThawProgress);
          }
          if (d.tagsLanded !== undefined) p.tagsLanded = clamp(d.tagsLanded, 0, 500, p.tagsLanded);
          if (d.rescuesMade !== undefined) p.rescuesMade = clamp(d.rescuesMade, 0, 500, p.rescuesMade);
          if (d.timeAsChaser !== undefined) p.timeAsChaser = clamp(d.timeAsChaser, 0, 1000, p.timeAsChaser);
          if (d.survivedSec !== undefined) p.survivedSec = clamp(d.survivedSec, 0, 1000, p.survivedSec);
        };

        if (Array.isArray(msg.botUpdates)) {
          for (const b of msg.botUpdates as Array<{ uid: string; data: Record<string, unknown> }>) {
            if (b && typeof b.uid === 'string' && b.data) applyPlayerPatch(b.uid, b.data);
          }
        }
        if (Array.isArray(msg.humanStateUpdates)) {
          for (const h of msg.humanStateUpdates as Array<{ uid: string; data: Record<string, unknown> }>) {
            if (h && typeof h.uid === 'string' && h.data) {
              applyPlayerPatch(h.uid, h.data);
              critical = true;
            }
          }
        }

        if (critical) {
          broadcastRoomSnapshot(room);
        } else {
          room.dirty = true;
        }
        return;
      }

      if (type === 'room_event') {
        const room = session.roomId ? rooms.get(session.roomId) : undefined;
        if (!room || room.hostUid !== session.clientId) return;
        const tone =
          msg.tone === 'warning' || msg.tone === 'success' || msg.tone === 'danger'
            ? msg.tone
            : 'info';
        const evt: LanEvent = {
          id: `lan_evt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          actorUid: session.clientId,
          text: sanitizeName(msg.text, 120, 'Event'),
          tone,
        };
        room.events = [evt, ...room.events].slice(0, 12);
        broadcastRoomSnapshot(room);
      }
    });

    ws.on('close', () => {
      clients.delete(ws);
      const current = clientById.get(session.clientId);
      if (current && current.ws === ws) {
        const cid = session.clientId;
        const timer = setTimeout(() => {
          disconnectTimers.delete(cid);
          const latest = clientById.get(cid);
          if (!latest || latest.ws === ws) {
            clientById.delete(cid);
            removePlayerFromRoom(cid, false);
          }
        }, 4000);
        disconnectTimers.set(cid, timer);
      }
    });
  });

  // 25 Hz delta snapshot flush for active LAN rooms
  const flushTimer = setInterval(() => {
    for (const room of rooms.values()) {
      if (room.dirty) {
        broadcastRoomSnapshot(room);
      }
    }
  }, 40);

  server.on('close', () => {
    clearInterval(flushTimer);
  });

  server.listen(PORT, '0.0.0.0', () => {
    const info = getLanNetworkInfo(PORT);
    console.log(`[Chasers Server] Listening on http://0.0.0.0:${PORT}`);
    if (info.urls.length > 0) {
      console.log(`[Chasers LAN] Share any of these URLs on your Wi-Fi / LAN:`);
      for (const u of info.urls) {
        console.log(`  -> ${u}`);
      }
    }
  });
}

startServer().catch((err) => {
  console.error('Failed to start Chasers server:', err);
  process.exit(1);
});
