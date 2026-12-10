import {
  GameMode,
  PlayerCustomization,
  RoomDoc,
  RoomEventDoc,
  RoomPlayerDoc,
} from './types';

export interface LanInfo {
  port: number;
  hostname: string;
  ips: string[];
  urls: string[];
}

export type LanConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'error';

export interface LanSnapshotListeners {
  onStatus?: (status: LanConnectionStatus) => void;
  onLanInfo?: (info: LanInfo) => void;
  onRoomsList?: (rooms: RoomDoc[]) => void;
  onRoomJoined?: (room: RoomDoc, players: RoomPlayerDoc[], events: RoomEventDoc[]) => void;
  onRoomSnapshot?: (room: RoomDoc, players: RoomPlayerDoc[], events: RoomEventDoc[]) => void;
  onRoomClosed?: (reason: string) => void;
  onError?: (message: string) => void;
}

const CLIENT_ID_KEY = 'chasers_lan_client_id_v1';
const SERVER_ADDR_KEY = 'chasers_lan_server_addr_v1';

function getOrCreateClientId(): string {
  try {
    const existing = sessionStorage.getItem(CLIENT_ID_KEY);
    if (existing && /^[A-Za-z0-9_-]{6,48}$/.test(existing)) return existing;
    const generated = `lan_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    sessionStorage.setItem(CLIENT_ID_KEY, generated);
    return generated;
  } catch {
    return `lan_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  }
}

export function getSavedLanAddress(): string {
  try {
    return localStorage.getItem(SERVER_ADDR_KEY) || '';
  } catch {
    return '';
  }
}

export function saveLanAddress(addr: string): void {
  try {
    if (addr.trim()) localStorage.setItem(SERVER_ADDR_KEY, addr.trim());
    else localStorage.removeItem(SERVER_ADDR_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function buildLanWsUrl(customAddress?: string): string {
  const raw = (customAddress ?? '').trim();
  if (!raw) {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${window.location.host}/ws/lan`;
  }

  let normalized = raw;
  if (normalized.startsWith('http://')) {
    normalized = 'ws://' + normalized.slice('http://'.length);
  } else if (normalized.startsWith('https://')) {
    normalized = 'wss://' + normalized.slice('https://'.length);
  } else if (!normalized.startsWith('ws://') && !normalized.startsWith('wss://')) {
    const proto = window.location.protocol === 'https:' ? 'wss://' : 'ws://';
    normalized = proto + normalized;
  }
  normalized = normalized.replace(/\/+$/, '');
  if (!normalized.endsWith('/ws/lan')) {
    normalized += '/ws/lan';
  }
  return normalized;
}

class LanClient {
  private ws: WebSocket | null = null;
  private clientId: string = getOrCreateClientId();
  private status: LanConnectionStatus = 'disconnected';
  private listeners: Set<LanSnapshotListeners> = new Set();
  private reconnectTimer: number | null = null;
  private pingTimer: number | null = null;
  private manualClose = false;
  private currentAddress = getSavedLanAddress();
  private lastLanInfo: LanInfo | null = null;

  public getClientId(): string {
    return this.clientId;
  }

  public getStatus(): LanConnectionStatus {
    return this.status;
  }

  public getCurrentAddress(): string {
    return this.currentAddress;
  }

  public getLastLanInfo(): LanInfo | null {
    return this.lastLanInfo;
  }

  public subscribe(listener: LanSnapshotListeners): () => void {
    this.listeners.add(listener);
    listener.onStatus?.(this.status);
    if (this.lastLanInfo) listener.onLanInfo?.(this.lastLanInfo);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private setStatus(next: LanConnectionStatus): void {
    this.status = next;
    for (const l of this.listeners) l.onStatus?.(next);
  }

  public connect(customAddress?: string): void {
    if (customAddress !== undefined) {
      this.currentAddress = customAddress.trim();
      saveLanAddress(this.currentAddress);
    }

    this.manualClose = false;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      if (customAddress === undefined) return;
      this.ws.close();
    }

    let url: string;
    try {
      url = buildLanWsUrl(this.currentAddress);
    } catch {
      this.setStatus('error');
      for (const l of this.listeners) l.onError?.('Invalid LAN server address.');
      return;
    }

    this.setStatus('connecting');
    try {
      const ws = new WebSocket(url);
      this.ws = ws;

      ws.onopen = () => {
        if (this.ws !== ws) return;
        this.setStatus('connected');
        this.send({ type: 'hello', clientId: this.clientId });
        if (this.pingTimer !== null) window.clearInterval(this.pingTimer);
        this.pingTimer = window.setInterval(() => {
          this.send({ type: 'ping' });
        }, 12000);
      };

      ws.onmessage = (event) => {
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(String(event.data)) as Record<string, unknown>;
        } catch {
          return;
        }
        const type = msg.type;
        if (type === 'welcome') {
          if (typeof msg.clientId === 'string') this.clientId = msg.clientId;
          if (msg.lanInfo) {
            this.lastLanInfo = msg.lanInfo as LanInfo;
            for (const l of this.listeners) l.onLanInfo?.(this.lastLanInfo);
          }
          if (Array.isArray(msg.rooms)) {
            for (const l of this.listeners) l.onRoomsList?.(msg.rooms as RoomDoc[]);
          }
        } else if (type === 'rooms_list') {
          if (msg.lanInfo) {
            this.lastLanInfo = msg.lanInfo as LanInfo;
            for (const l of this.listeners) l.onLanInfo?.(this.lastLanInfo);
          }
          if (Array.isArray(msg.rooms)) {
            for (const l of this.listeners) l.onRoomsList?.(msg.rooms as RoomDoc[]);
          }
        } else if (type === 'room_joined') {
          const room = msg.room as RoomDoc;
          const players = (msg.players as RoomPlayerDoc[]) ?? [];
          const events = (msg.events as RoomEventDoc[]) ?? [];
          for (const l of this.listeners) l.onRoomJoined?.(room, players, events);
        } else if (type === 'room_snapshot') {
          const room = msg.room as RoomDoc;
          const players = (msg.players as RoomPlayerDoc[]) ?? [];
          const events = (msg.events as RoomEventDoc[]) ?? [];
          for (const l of this.listeners) l.onRoomSnapshot?.(room, players, events);
        } else if (type === 'room_closed') {
          const reason = typeof msg.reason === 'string' ? msg.reason : 'The LAN room was closed.';
          for (const l of this.listeners) l.onRoomClosed?.(reason);
        } else if (type === 'lan_error') {
          const message = typeof msg.message === 'string' ? msg.message : 'LAN request failed.';
          for (const l of this.listeners) l.onError?.(message);
        }
      };

      ws.onerror = () => {
        if (this.ws !== ws) return;
        this.setStatus('error');
      };

      ws.onclose = () => {
        if (this.ws !== ws) return;
        this.ws = null;
        if (this.pingTimer !== null) {
          window.clearInterval(this.pingTimer);
          this.pingTimer = null;
        }
        if (!this.manualClose) {
          this.setStatus('disconnected');
          this.reconnectTimer = window.setTimeout(() => {
            this.connect();
          }, 2500);
        } else {
          this.setStatus('disconnected');
        }
      };
    } catch {
      this.setStatus('error');
      for (const l of this.listeners) {
        l.onError?.('Could not open LAN WebSocket. Make sure players open the host http://<LAN-IP>:3000 URL directly.');
      }
    }
  }

  public disconnect(): void {
    this.manualClose = true;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.setStatus('disconnected');
  }

  private send(payload: unknown): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return false;
    }
    this.ws.send(JSON.stringify(payload));
    return true;
  }

  public listRooms(): void {
    if (!this.send({ type: 'list_rooms' })) {
      this.connect();
    }
  }

  public createRoom(params: {
    mode: GameMode;
    botCount: number;
    maxPlayers?: number;
    customization: PlayerCustomization;
  }): boolean {
    return this.send({
      type: 'create_room',
      mode: params.mode,
      botCount: params.botCount,
      maxPlayers: params.maxPlayers ?? 12,
      customization: params.customization,
    });
  }

  public joinRoom(roomId: string, customization: PlayerCustomization): boolean {
    return this.send({
      type: 'join_room',
      roomId,
      customization,
    });
  }

  public leaveRoom(): void {
    this.send({ type: 'leave_room' });
  }

  public updateConfig(mode: GameMode, botCount: number): void {
    this.send({ type: 'update_config', mode, botCount });
  }

  public updateAppearance(customization: PlayerCustomization): void {
    this.send({ type: 'update_appearance', customization });
  }

  public startMatch(params: {
    mode: GameMode;
    botCount: number;
    spawnPoints: { x: number; y: number; z: number }[];
    seekerSpawn: { x: number; y: number; z: number };
  }): void {
    this.send({
      type: 'start_match',
      mode: params.mode,
      botCount: params.botCount,
      spawnPoints: params.spawnPoints,
      seekerSpawn: params.seekerSpawn,
    });
  }

  public pushOwnTransform(data: {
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
  }): void {
    this.send({ type: 'player_transform', data });
  }

  public hostUpdateMatchBatch(params: {
    roomUpdates?: Partial<Pick<RoomDoc, 'status' | 'stormActive' | 'stormRadius' | 'winnerTeam' | 'summaryText'>>;
    botUpdates?: Array<{ uid: string; data: Partial<RoomPlayerDoc> }>;
    humanStateUpdates?: Array<{
      uid: string;
      data: Partial<
        Pick<
          RoomPlayerDoc,
          'role' | 'frozen' | 'freezeThawProgress' | 'tagsLanded' | 'rescuesMade' | 'timeAsChaser' | 'survivedSec' | 'disguiseProp'
        >
      >;
    }>;
  }): void {
    this.send({
      type: 'host_batch',
      roomUpdates: params.roomUpdates,
      botUpdates: params.botUpdates,
      humanStateUpdates: params.humanStateUpdates,
    });
  }

  public sendRoomEvent(text: string, tone: RoomEventDoc['tone']): void {
    this.send({ type: 'room_event', text, tone });
  }
}

export const lanClient = new LanClient();
