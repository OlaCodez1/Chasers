import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { computeBotDecision } from './ai';
import { soundEngine } from './audio';
import {
  CharacterActor,
  createCharacterActor,
  disposeCharacterActor,
  isEnemyRelativeTo,
  isHunterRole,
  setActorDisguise,
  syncActorRoleVisuals,
  updateCharacterAnimation,
} from './character';
import {
  hostUpdateMatchBatch,
  pushOwnPlayerTransform,
  sendRoomEvent,
} from './firebase';
import { lanClient } from './lan';
import {
  ActorRole,
  GAME_MODES,
  GameMode,
  GameSettings,
  HUDState,
  MatchResult,
  MinimapActor,
  NotificationItem,
  PlayerCustomization,
  PropType,
  RoomDoc,
  RoomEventDoc,
  RoomPlayerDoc,
} from './types';
import { createSchoolWorld, PROP_LABELS, SchoolWorld } from './world';

const _camTarget = new THREE.Vector3();
const _camDesired = new THREE.Vector3();
const _camDir = new THREE.Vector3();
const _moveDir = new THREE.Vector3();
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _raycaster = new THREE.Raycaster();

const BOT_NAMES = ['Maya', 'Leo', 'Sam', 'Zoe', 'Kai', 'Nora', 'Toby', 'Aria'];
const BOT_COLORS = ['#0EA5E9', '#8B5CF6', '#EC4899', '#16A34A', '#EAB308', '#DC2626', '#6366F1', '#06B6D4'];
const BOT_HATS: ('none' | 'cap' | 'beanie' | 'headphones')[] = ['none', 'cap', 'beanie', 'headphones'];
const BOT_STYLES: ('masculine' | 'feminine')[] = [
  'feminine',
  'masculine',
  'masculine',
  'feminine',
  'masculine',
  'feminine',
  'masculine',
  'feminine',
];

export interface TouchInputState {
  moveX: number;
  moveZ: number;
  sprint: boolean;
  jumpPressed: boolean;
  actionPressed: boolean;
}

export class ChasersEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private world: SchoolWorld;
  private keyLight: THREE.DirectionalLight;
  private isSoftwareGl: boolean;
  private resizeObserver: ResizeObserver | null = null;

  private actors: CharacterActor[] = [];
  private player: CharacterActor | null = null;

  private frameId = 0;
  private clock = new THREE.Clock();
  private globalTime = 0;
  private destroyed = false;

  // Camera state
  private camYaw = 0;
  private camPitch = 0.28;
  private targetCamYaw = 0;
  private targetCamPitch = 0.28;
  private currentCamDist = 6.6;
  private pointerLocked = false;
  private isDraggingLook = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private menuSpinYaw = 0.25;
  private isDraggingMenu = false;

  // Input state
  private keys: Record<string, boolean> = {};
  public touchInput: TouchInputState = {
    moveX: 0,
    moveZ: 0,
    sprint: false,
    jumpPressed: false,
    actionPressed: false,
  };

  // Match state
  private phase: HUDState['phase'] = 'menu';
  private paused = false;
  private mode: GameMode = 'freeze_tag';
  private botCount = 7;
  private timeRemaining = 90;
  private countdownRemaining = 3;
  private lastCountdownInt = 4;
  private matchElapsed = 0;
  private stormActive = false;
  private stormRadius = 37;
  private freezeStormTriggered = false;
  private tagActionCooldown = 0;

  // Online / LAN Multiplayer state
  private isOnline = false;
  private networkMode: 'firebase' | 'lan' = 'firebase';
  private onlineRoomId: string | null = null;
  private onlineUid: string | null = null;
  private onlineIsHost = false;
  private onlineMatchStartEpochMs = 0;
  private onlineSyncTimer = 0;
  private onlineHostBatchTimer = 0;
  private lastSentTransform = { x: 0, y: 0, z: 0, yaw: 0, moving: false };
  private seenEventIds = new Set<string>();
  private onlineResultEmitted = false;

  private settings: GameSettings;
  private customization: PlayerCustomization;
  private notifications: NotificationItem[] = [];
  private nextNotifId = 1;
  private hudSyncTimer = 0;

  // Freeze Storm particle cloud
  private stormParticles: THREE.Points;
  private stormParticlePos: Float32Array;

  // Callbacks to React UI
  private onHUDUpdate: (hud: HUDState) => void;
  private onMatchEnd: (result: MatchResult) => void;
  private onPauseRequested: () => void;

  constructor(params: {
    container: HTMLElement;
    settings: GameSettings;
    customization: PlayerCustomization;
    onHUDUpdate: (hud: HUDState) => void;
    onMatchEnd: (result: MatchResult) => void;
    onPauseRequested: () => void;
  }) {
    this.container = params.container;
    this.settings = { ...params.settings };
    this.customization = { ...params.customization };
    this.onHUDUpdate = params.onHUDUpdate;
    this.onMatchEnd = params.onMatchEnd;
    this.onPauseRequested = params.onPauseRequested;

    this.isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && this.settings.shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(this.container.clientWidth, this.container.clientHeight);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x9bd8ff);
    this.scene.fog = new THREE.FogExp2(0xb6e2ff, 0.0068);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const aspect = Math.max(0.5, this.container.clientWidth / Math.max(1, this.container.clientHeight));
    this.camera = new THREE.PerspectiveCamera(64, aspect, 0.15, 240);

    // 3-Point Warm Sunlit Outdoor Rig
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x4d7c0f, 0.94);
    this.scene.add(hemi);

    this.keyLight = new THREE.DirectionalLight(0xffefd1, 1.6);
    this.keyLight.position.set(38, 52, 34);
    this.keyLight.castShadow = !this.isSoftwareGl && this.settings.shadows;
    this.keyLight.shadow.mapSize.width = 2048;
    this.keyLight.shadow.mapSize.height = 2048;
    const d = 50;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 145;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.025;
    this.scene.add(this.keyLight);

    const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.45);
    rimLight.position.set(-28, 18, -32);
    this.scene.add(rimLight);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.world = createSchoolWorld(maxAniso);
    this.scene.add(this.world.root);
    this.stormRadius = this.world.arenaHalfSize - 1;

    // Freeze Storm particle cloud
    const pCount = 280;
    const pSpan = this.world.arenaHalfSize * 2;
    this.stormParticlePos = new Float32Array(pCount * 3);
    for (let i = 0; i < pCount; i++) {
      this.stormParticlePos[i * 3] = (Math.random() - 0.5) * pSpan;
      this.stormParticlePos[i * 3 + 1] = Math.random() * 14;
      this.stormParticlePos[i * 3 + 2] = (Math.random() - 0.5) * pSpan;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(this.stormParticlePos, 3));
    const pMat = new THREE.PointsMaterial({ color: 0xe0f2fe, size: 0.35, transparent: true, opacity: 0.78 });
    this.stormParticles = new THREE.Points(pGeo, pMat);
    this.stormParticles.visible = false;
    this.scene.add(this.stormParticles);

    this.bindEvents();
    this.setupMenuShowcase();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.clock.start();
    this.tick();
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('orientationchange', this.handleResize);
    window.visualViewport?.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    document.addEventListener('pointerlockchange', this.handlePointerLockChange);
    document.addEventListener('mousemove', this.handleMouseMove);
    window.addEventListener('mouseup', this.handleMouseUp);
    this.renderer.domElement.addEventListener('mousedown', this.handleCanvasMouseDown);
    this.renderer.domElement.addEventListener('touchstart', this.handleCanvasTouchStart, { passive: true });
    this.renderer.domElement.addEventListener('touchmove', this.handleCanvasTouchMove, { passive: true });
    this.renderer.domElement.addEventListener('touchend', this.handleMouseUp, { passive: true });
    this.renderer.domElement.addEventListener('contextmenu', this.handleContextMenu);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(this.container);
    }
  }

  private unbindEvents(): void {
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('orientationchange', this.handleResize);
    window.visualViewport?.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    document.removeEventListener('pointerlockchange', this.handlePointerLockChange);
    document.removeEventListener('mousemove', this.handleMouseMove);
    window.removeEventListener('mouseup', this.handleMouseUp);
    this.renderer.domElement.removeEventListener('mousedown', this.handleCanvasMouseDown);
    this.renderer.domElement.removeEventListener('touchstart', this.handleCanvasTouchStart);
    this.renderer.domElement.removeEventListener('touchmove', this.handleCanvasTouchMove);
    this.renderer.domElement.removeEventListener('touchend', this.handleMouseUp);
    this.renderer.domElement.removeEventListener('contextmenu', this.handleContextMenu);
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
  }

  private handleContextMenu = (e: MouseEvent) => e.preventDefault();

  private handleCanvasTouchStart = (e: TouchEvent) => {
    soundEngine.unlock();
    if (this.phase === 'menu' && e.touches.length > 0) {
      this.isDraggingMenu = true;
      this.lastPointerX = e.touches[0].clientX;
    }
  };

  private handleCanvasTouchMove = (e: TouchEvent) => {
    if (this.phase === 'menu' && this.isDraggingMenu && e.touches.length > 0) {
      const dx = THREE.MathUtils.clamp(e.touches[0].clientX - this.lastPointerX, -90, 90);
      this.lastPointerX = e.touches[0].clientX;
      this.menuSpinYaw += dx * 0.015;
    }
  };

  private handleResize = () => {
    if (this.destroyed) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(w, h);
  };

  private handlePointerLockChange = () => {
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
    this.pushHUD();
  };

  private handleCanvasMouseDown = (e: MouseEvent) => {
    soundEngine.unlock();
    if (this.phase === 'menu') {
      this.isDraggingMenu = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      return;
    }
    if (this.phase === 'ended' || this.paused) return;

    this.isDraggingLook = true;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;

    const isCoarse = window.matchMedia?.('(pointer: coarse)').matches;
    if (e.button === 0 && !isCoarse) {
      if (this.pointerLocked) {
        this.performPlayerAction(true);
      } else if (this.settings.cameraMode === 'pointerlock') {
        this.requestLock();
      } else if (this.settings.cameraMode === 'auto' && !this.isSoftwareGl) {
        this.requestLock();
      }
    }
  };

  private handleMouseUp = () => {
    this.isDraggingLook = false;
    this.isDraggingMenu = false;
  };

  private handleMouseMove = (e: MouseEvent) => {
    if (this.phase === 'menu') {
      if (this.isDraggingMenu) {
        const dx = THREE.MathUtils.clamp(e.clientX - this.lastPointerX, -90, 90);
        this.lastPointerX = e.clientX;
        this.menuSpinYaw += dx * 0.012;
      }
      return;
    }
    if (this.phase === 'ended' || this.paused) return;

    let dx = 0;
    let dy = 0;

    if (this.pointerLocked) {
      dx = e.movementX;
      dy = e.movementY;
    } else if (this.isDraggingLook) {
      dx = e.clientX - this.lastPointerX;
      dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    } else {
      return;
    }

    dx = THREE.MathUtils.clamp(dx, -90, 90);
    dy = THREE.MathUtils.clamp(dy, -90, 90);
    this.applyCameraDelta(dx, dy);
  };

  public applyCameraDelta(dx: number, dy: number): void {
    const sensX = 0.0034 * this.settings.sensitivityX;
    const sensY = 0.0028 * this.settings.sensitivityY * (this.settings.invertY ? -1 : 1);
    this.targetCamYaw -= dx * sensX;
    this.targetCamPitch = THREE.MathUtils.clamp(this.targetCamPitch + dy * sensY, -0.35, 1.05);
  }

  public unlockAudio(): void {
    soundEngine.unlock();
  }

  public togglePlayerCrouch(): void {
    if (this.phase === 'menu' || this.phase === 'ended' || this.paused) return;
    if (this.player && !this.player.frozen) {
      this.player.crouching = !this.player.crouching;
      soundEngine.playClick();
      this.pushHUD();
    }
  }

  public cyclePlayerProp(): void {
    if (this.phase === 'menu' || this.phase === 'ended' || this.paused) return;
    if (this.mode === 'prop_hunt') {
      this.cyclePlayerDisguise();
      this.pushHUD();
    }
  }

  public togglePropLock(): void {
    if (this.phase === 'menu' || this.phase === 'ended' || this.paused) return;
    if (this.player && this.player.disguiseProp) {
      this.player.propLocked = !this.player.propLocked;
      this.player.propLockedYaw = this.player.yaw;
      soundEngine.playClick();
      this.pushHUD();
    }
  }

  private handleKeyDown = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    this.keys[e.code] = true;

    if (e.code === 'Escape') {
      if (this.phase !== 'menu' && this.phase !== 'ended') {
        if (this.pointerLocked) document.exitPointerLock?.();
        this.onPauseRequested();
      }
      return;
    }

    if (this.phase === 'menu' || this.phase === 'ended' || this.paused) return;

    if (e.code === 'Space') {
      e.preventDefault();
      this.tryPlayerJump();
    } else if (e.code === 'KeyE') {
      this.performPlayerAction(false);
    } else if (e.code === 'KeyC') {
      if (this.player && !this.player.frozen) {
        this.player.crouching = !this.player.crouching;
      }
    } else if (e.code === 'KeyF') {
      if (this.player && this.player.disguiseProp) {
        this.player.propLocked = !this.player.propLocked;
        this.player.propLockedYaw = this.player.yaw;
        soundEngine.playClick();
      }
    } else if (e.code === 'KeyQ' && this.mode === 'prop_hunt') {
      this.cyclePlayerDisguise();
    }
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys[e.code] = false;
  };

  public requestLock(): void {
    try {
      const promise = this.renderer.domElement.requestPointerLock?.() as unknown as Promise<void> | undefined;
      if (promise && typeof promise.catch === 'function') {
        promise.catch(() => {});
      }
    } catch {
      // Seamless drag-look fallback
    }
  }

  public releaseLock(): void {
    if (document.pointerLockElement) {
      document.exitPointerLock?.();
    }
  }

  public updateSettings(next: GameSettings): void {
    this.settings = { ...next };
    soundEngine.setVolumes(next.masterVolume, next.sfxVolume);
    const shadowsOn = !this.isSoftwareGl && next.shadows;
    this.renderer.shadowMap.enabled = shadowsOn;
    this.keyLight.castShadow = shadowsOn;
    if (next.cameraMode === 'drag' && this.pointerLocked) {
      this.releaseLock();
    }
  }

  public updateCustomization(next: PlayerCustomization): void {
    this.customization = { ...next };
    if (this.phase === 'menu') {
      this.setupMenuShowcase();
    }
  }

  public setPaused(p: boolean): void {
    this.paused = p;
    if (p) this.releaseLock();
    this.clock.getDelta();
  }

  public getSpawnConfig() {
    return {
      spawnPoints: this.world.spawnPoints.map((p) => ({ x: p.x, y: p.y, z: p.z })),
      seekerSpawn: { x: this.world.seekerSpawn.x, y: this.world.seekerSpawn.y, z: this.world.seekerSpawn.z },
    };
  }

  private clearActors(): void {
    for (const a of this.actors) {
      disposeCharacterActor(a);
      this.scene.remove(a.root);
    }
    this.actors = [];
    this.player = null;
  }

  private syncAllActorVisuals(): void {
    const localRole = this.player?.role ?? 'runner';
    for (const a of this.actors) {
      syncActorRoleVisuals(a, localRole, this.mode);
    }
  }

  private addNotification(text: string, tone: NotificationItem['tone'] = 'info'): void {
    this.notifications = [{ id: this.nextNotifId++, text, tone }, ...this.notifications].slice(0, 4);
  }

  public setupMenuShowcase(): void {
    this.clearActors();
    this.isOnline = false;
    this.onlineRoomId = null;
    this.onlineUid = null;
    this.onlineIsHost = false;
    this.phase = 'menu';
    this.paused = false;
    this.stormActive = false;
    this.world.stormRing.visible = false;
    this.world.stormField.visible = false;
    this.stormParticles.visible = false;

    for (let i = 0; i < 6; i++) {
      const spawn =
        i === 0
          ? new THREE.Vector3(0, 0, 11.5)
          : this.world.spawnPoints[i % this.world.spawnPoints.length].clone();
      const actor = createCharacterActor({
        id: `demo_${i}`,
        name: BOT_NAMES[i],
        isPlayer: i === 0,
        color: i === 0 ? this.customization.jacketColor : BOT_COLORS[i],
        hatStyle: i === 0 ? this.customization.hatStyle : BOT_HATS[i % BOT_HATS.length],
        bodyStyle: i === 0 ? this.customization.bodyStyle : BOT_STYLES[i % BOT_STYLES.length],
        role: i === 1 ? 'chaser' : 'runner',
        spawnPos: spawn,
      });
      if (i === 0) {
        actor.yaw = 0.22;
      }
      this.actors.push(actor);
      this.scene.add(actor.root);
    }
    this.pushHUD();
  }

  public startMatch(mode: GameMode, botCount = 7): void {
    soundEngine.unlock();
    this.clearActors();
    this.notifications = [];
    this.isOnline = false;
    this.onlineRoomId = null;
    this.onlineUid = null;
    this.onlineIsHost = false;
    this.mode = mode;
    this.botCount = THREE.MathUtils.clamp(botCount, 3, 8);
    this.paused = false;

    const info = GAME_MODES.find((m) => m.id === mode)!;
    this.timeRemaining = info.durationSec;
    this.countdownRemaining = 3;
    this.lastCountdownInt = 4;
    this.matchElapsed = 0;
    this.phase = 'countdown';
    this.stormActive = false;
    this.freezeStormTriggered = false;
    this.stormRadius = this.world.arenaHalfSize - 1;
    this.tagActionCooldown = 0;

    this.world.stormRing.visible = mode === 'last_standing';
    this.world.stormField.visible = mode === 'last_standing';
    this.stormParticles.visible = false;

    const total = this.botCount + 1;
    let hunterIdx = Math.floor(Math.random() * total);
    if (mode === 'hide_seek' || mode === 'prop_hunt') {
      hunterIdx = 1;
    }

    for (let i = 0; i < total; i++) {
      const isPlayer = i === 0;
      const isHunter = mode !== 'last_standing' && i === hunterIdx;

      let role: ActorRole = 'runner';
      if (mode === 'last_standing') role = 'contender';
      else if (mode === 'hide_seek' || mode === 'prop_hunt') role = isHunter ? 'seeker' : 'hider';
      else if (mode === 'infection') role = isHunter ? 'infected' : 'survivor';
      else role = isHunter ? 'chaser' : 'runner';

      const spawn = isHunter
        ? this.world.seekerSpawn.clone()
        : this.world.spawnPoints[i % this.world.spawnPoints.length].clone();
      spawn.x += (Math.random() - 0.5) * 1.4;
      spawn.z += (Math.random() - 0.5) * 1.4;

      const actor = createCharacterActor({
        id: isPlayer ? 'player' : `bot_${i}`,
        name: isPlayer ? this.customization.name.trim() || 'Runner' : BOT_NAMES[(i - 1) % BOT_NAMES.length],
        isPlayer,
        color: isPlayer ? this.customization.jacketColor : BOT_COLORS[(i - 1) % BOT_COLORS.length],
        hatStyle: isPlayer ? this.customization.hatStyle : BOT_HATS[i % BOT_HATS.length],
        bodyStyle: isPlayer ? this.customization.bodyStyle : BOT_STYLES[(i - 1) % BOT_STYLES.length],
        role,
        spawnPos: spawn,
      });

      if (isPlayer) {
        this.player = actor;
        this.camYaw = 0;
        this.targetCamYaw = 0;
        this.camPitch = 0.28;
        this.targetCamPitch = 0.28;
      }

      this.actors.push(actor);
      this.scene.add(actor.root);
    }

    this.syncAllActorVisuals();
    this.addNotification(`Starting ${info.title}!`, 'info');
    this.pushHUD();
  }

  public startOnlineMatch(
    room: RoomDoc,
    players: RoomPlayerDoc[],
    localUid: string,
    networkMode: 'firebase' | 'lan' = 'firebase'
  ): void {
    soundEngine.unlock();
    this.clearActors();
    this.notifications = [];
    this.seenEventIds.clear();
    this.isOnline = true;
    this.networkMode = networkMode;
    this.onlineRoomId = room.roomId;
    this.onlineUid = localUid;
    this.onlineIsHost = room.hostUid === localUid;
    this.onlineResultEmitted = false;
    this.paused = false;

    this.mode = room.mode;
    this.onlineMatchStartEpochMs = room.matchStartEpochMs || Date.now() + 3000;
    const info = GAME_MODES.find((m) => m.id === room.mode)!;
    this.timeRemaining = room.roundDurationSec || info.durationSec;
    this.countdownRemaining = Math.max(0, (this.onlineMatchStartEpochMs - Date.now()) / 1000);
    this.lastCountdownInt = 4;
    this.matchElapsed = 0;
    this.phase = room.status === 'waiting' || room.status === 'closed' ? 'countdown' : room.status;
    this.stormActive = room.stormActive;
    this.stormRadius = room.stormRadius || this.world.arenaHalfSize - 1;
    this.freezeStormTriggered = room.stormActive;
    this.tagActionCooldown = 0;

    this.world.stormRing.visible = this.mode === 'last_standing';
    this.world.stormField.visible = this.mode === 'last_standing';
    this.stormParticles.visible = this.stormActive;

    this.syncOnlineSnapshot(room, players, []);
    this.onlineSyncTimer = 2.0; // Force immediate initial spawn broadcast
    this.addNotification(`Online Match: ${info.title}`, 'info');
    this.pushHUD();
  }

  public syncOnlineSnapshot(room: RoomDoc, players: RoomPlayerDoc[], events: RoomEventDoc[]): void {
    if (!this.isOnline || room.roomId !== this.onlineRoomId) return;

    this.mode = room.mode;
    this.onlineMatchStartEpochMs = room.matchStartEpochMs;
    this.stormActive = room.stormActive;
    if (this.stormActive && !this.stormParticles.visible) {
      this.stormParticles.visible = true;
      soundEngine.playStormAlert();
    }
    if (!this.onlineIsHost) {
      this.stormRadius = room.stormRadius;
      this.world.stormRing.scale.set(this.stormRadius, this.stormRadius, 1);
      this.world.stormField.scale.set(this.stormRadius, 1, this.stormRadius);
    }

    // Reconcile room phase for non-hosts
    if (!this.onlineIsHost) {
      if (room.status === 'countdown' || room.status === 'hiding' || room.status === 'playing') {
        this.phase = room.status;
      } else if (room.status === 'ended' && !this.onlineResultEmitted) {
        this.phase = 'ended';
      }
    }

    // Add/update actors from Firestore
    const activeIds = new Set(players.map((p) => p.uid));
    this.actors = this.actors.filter((a) => {
      if (!activeIds.has(a.id)) {
        disposeCharacterActor(a);
        this.scene.remove(a.root);
        return false;
      }
      return true;
    });

    for (let i = 0; i < players.length; i++) {
      const rp = players[i];
      const isLocal = rp.uid === this.onlineUid;
      const isBotOwnedByHost = rp.isBot && this.onlineIsHost;
      let actor = this.actors.find((a) => a.id === rp.uid);

      if (!actor) {
        const sp =
          rp.role === 'chaser' || rp.role === 'seeker' || rp.role === 'infected'
            ? this.world.seekerSpawn.clone()
            : this.world.spawnPoints[i % this.world.spawnPoints.length].clone();
        if (isLocal) {
          sp.x += (Math.random() - 0.5) * 1.4;
          sp.z += (Math.random() - 0.5) * 1.4;
        }
        const initPos = isLocal ? sp : new THREE.Vector3(rp.x || sp.x, rp.y || sp.y, rp.z || sp.z);
        actor = createCharacterActor({
          id: rp.uid,
          name: rp.name,
          isPlayer: isLocal,
          isRemote: !isLocal && !isBotOwnedByHost,
          color: rp.jacketColor,
          hatStyle: rp.hatStyle,
          bodyStyle: rp.bodyStyle ?? (isLocal ? this.customization.bodyStyle : 'masculine'),
          role: rp.role,
          spawnPos: initPos,
        });
        this.actors.push(actor);
        this.scene.add(actor.root);
        if (isLocal) {
          this.player = actor;
          this.camYaw = 0;
          this.targetCamYaw = 0;
          this.camPitch = 0.28;
          this.targetCamPitch = 0.28;
        }
      }

      // Sync authoritative role/frozen/stats from Firestore
      const wasFrozen = actor.frozen;
      const prevRole = actor.role;

      if (!this.onlineIsHost || !rp.isBot) {
        // Non-host reads authoritative role/freeze from host; host reads only transforms from remote humans
        if (!this.onlineIsHost || !isLocal) {
          if (actor.role !== rp.role) {
            actor.role = rp.role;
            syncActorRoleVisuals(actor);
          }
          actor.frozen = rp.frozen;
          actor.freezeThawProgress = rp.freezeThawProgress;
          actor.tagsLanded = rp.tagsLanded;
          actor.rescuesMade = rp.rescuesMade;
          actor.timeAsChaser = rp.timeAsChaser;
          actor.survivedSec = rp.survivedSec;
        } else if (this.onlineIsHost && isLocal) {
          // Host still preserves its own authoritative frozen/role locally
        } else {
          void prevRole;
        }
      }

      if (wasFrozen && !actor.frozen) {
        actor.thawTimer = 0.9;
        soundEngine.playRescue();
      } else if (!wasFrozen && actor.frozen) {
        soundEngine.playFreeze();
      }

      // Update remote player target transform
      if (!isLocal && !isBotOwnedByHost) {
        actor.isRemote = true;
        actor.targetNetPos?.set(rp.x, rp.y, rp.z);
        actor.targetNetYaw = rp.yaw;
        actor.velocity.set(rp.vx, 0, rp.vz);
        actor.sprinting = rp.sprinting;
        actor.crouching = rp.crouching;
        actor.grounded = rp.grounded;
        actor.propLocked = rp.propLocked;
        const propVal = (rp.disguiseProp || null) as PropType | null;
        if (actor.disguiseProp !== propVal) {
          setActorDisguise(actor, propVal);
        }
      }
    }

    this.syncAllActorVisuals();

    // Play incoming room events
    for (const evt of events) {
      if (!this.seenEventIds.has(evt.id)) {
        this.seenEventIds.add(evt.id);
        this.addNotification(evt.text, evt.tone);
      }
    }

    // Non-host handles match end once room.status === 'ended'
    if (!this.onlineIsHost && room.status === 'ended' && !this.onlineResultEmitted) {
      this.onlineResultEmitted = true;
      const playerActor = this.player;
      const won =
        (room.winnerTeam === 'Chasers' && playerActor?.role === 'chaser') ||
        (room.winnerTeam === 'Runners' && playerActor?.role === 'runner') ||
        (room.winnerTeam === 'Seekers' && playerActor?.role === 'seeker') ||
        (room.winnerTeam === 'Hiders' && playerActor?.role === 'hider') ||
        (room.winnerTeam === 'Infected Swarm' && playerActor?.role === 'infected') ||
        (room.winnerTeam === 'Survivors' && playerActor?.role === 'survivor') ||
        room.winnerTeam === playerActor?.name;

      this.finishMatch(room.winnerTeam || 'Winners', won, room.summaryText || 'Online match complete!', true);
    }
  }

  private tryPlayerJump(): void {
    const p = this.player;
    if (!p || p.frozen || p.role === 'eliminated') return;
    if (this.phase === 'countdown') return;
    if (p.grounded) {
      p.velocity.y = 9.4;
      p.grounded = false;
      p.crouching = false;
      soundEngine.playJump();
    }
  }

  private cyclePlayerDisguise(): void {
    const p = this.player;
    if (!p || this.mode !== 'prop_hunt' || p.role !== 'hider') return;
    const order: PropType[] = ['crate', 'cone', 'bin', 'bench', 'bush'];
    const nextIdx = p.disguiseProp ? (order.indexOf(p.disguiseProp) + 1) % order.length : 0;
    const nextProp = order[nextIdx];
    setActorDisguise(p, nextProp);
    soundEngine.playDisguise();
    this.addNotification(`Disguised as ${PROP_LABELS[nextProp]}`, 'info');
  }

  private findNearbyProp(actor: CharacterActor): PropType | null {
    let best: PropType | null = null;
    let bestD = 3.2;
    for (const prop of this.world.props) {
      const d = Math.hypot(actor.position.x - prop.x, actor.position.z - prop.z);
      if (d < bestD) {
        bestD = d;
        best = prop.type;
      }
    }
    return best;
  }

  private performPlayerAction(fromClick: boolean): void {
    const p = this.player;
    if (!p || p.frozen || p.role === 'eliminated' || this.phase === 'countdown') return;

    // 1. Freeze Tag: Rescue nearby frozen ally (host or solo applies immediately)
    if (this.mode === 'freeze_tag' && p.role === 'runner') {
      const frozenAlly = this.findFrozenAllyNear(p, 3.0);
      if (frozenAlly) {
        if (!this.isOnline || this.onlineIsHost) {
          frozenAlly.freezeThawProgress = Math.min(1, frozenAlly.freezeThawProgress + 0.35);
          if (frozenAlly.freezeThawProgress >= 1) {
            this.rescueActor(frozenAlly, p);
          }
        }
        return;
      }
    }

    // 2. Prop Hunt Hider: Disguise
    if (this.mode === 'prop_hunt' && p.role === 'hider' && !fromClick) {
      const near = this.findNearbyProp(p);
      if (near) {
        setActorDisguise(p, near);
        soundEngine.playDisguise();
        this.addNotification(`Disguised as ${PROP_LABELS[near]}`, 'info');
      } else {
        this.cyclePlayerDisguise();
      }
      return;
    }

    // 3. Hunter Tag Lunge / Last Player Standing Bump Dash
    const canLunge =
      p.role === 'chaser' ||
      p.role === 'seeker' ||
      p.role === 'infected' ||
      this.mode === 'last_standing';

    if (canLunge && this.tagActionCooldown <= 0 && p.stamina >= 18) {
      this.tagActionCooldown = 0.75;
      p.stamina -= 18;
      p.lungeTimer = 0.28;
      const forwardX = Math.sin(p.yaw);
      const forwardZ = Math.cos(p.yaw);
      p.velocity.x += forwardX * 7.5;
      p.velocity.z += forwardZ * 7.5;
      soundEngine.playDash();

      if (this.mode === 'last_standing' && (!this.isOnline || this.onlineIsHost)) {
        for (const other of this.actors) {
          if (other.id === p.id || other.role === 'eliminated') continue;
          const dist = p.position.distanceTo(other.position);
          if (dist < 2.6) {
            const pushDir = _camDir.subVectors(other.position, p.position).setY(0).normalize();
            other.velocity.x += pushDir.x * 13;
            other.velocity.z += pushDir.z * 13;
            other.velocity.y = 4.5;
            other.grounded = false;
            soundEngine.playTag();
          }
        }
      }
    }
  }

  private findFrozenAllyNear(actor: CharacterActor, range: number): CharacterActor | null {
    let best: CharacterActor | null = null;
    let bestD = range;
    for (const other of this.actors) {
      if (other.id === actor.id || !other.frozen) continue;
      const d = actor.position.distanceTo(other.position);
      if (d < bestD) {
        bestD = d;
        best = other;
      }
    }
    return best;
  }

  private rescueActor(frozenAlly: CharacterActor, rescuer: CharacterActor): void {
    frozenAlly.frozen = false;
    frozenAlly.freezeThawProgress = 0;
    frozenAlly.thawTimer = 0.9;
    frozenAlly.tagImmunity = 2.0;
    rescuer.rescuesMade += 1;
    this.syncAllActorVisuals();
    soundEngine.playRescue();
    const msg = `${rescuer.name} rescued ${frozenAlly.name}!`;
    this.addNotification(msg, 'success');
    if (this.isOnline && this.onlineIsHost && this.onlineRoomId && this.onlineUid) {
      this.netSendEvent(msg, 'success');
    }
  }

  private netPushTransform(data: {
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
    if (!this.onlineRoomId || !this.onlineUid) return;
    if (this.networkMode === 'lan') {
      lanClient.pushOwnTransform(data);
    } else {
      pushOwnPlayerTransform(this.onlineRoomId, this.onlineUid, data).catch(() => {});
    }
  }

  private netHostUpdateBatch(params: {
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
    if (!this.onlineRoomId) return;
    if (this.networkMode === 'lan') {
      lanClient.hostUpdateMatchBatch(params);
    } else {
      hostUpdateMatchBatch({ roomId: this.onlineRoomId, ...params }).catch(() => {});
    }
  }

  private netSendEvent(text: string, tone: NotificationItem['tone']): void {
    if (!this.onlineRoomId || !this.onlineUid) return;
    if (this.networkMode === 'lan') {
      lanClient.sendRoomEvent(text, tone);
    } else {
      sendRoomEvent(this.onlineRoomId, this.onlineUid, text, tone).catch(() => {});
    }
  }

  private tick = () => {
    if (this.destroyed) return;
    const rawDt = this.clock.getDelta();
    const dt = Math.min(rawDt, 0.05);
    this.globalTime += dt;

    if (!this.paused) {
      this.stepSimulation(dt);
    }

    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.destroyed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private stepSimulation(dt: number): void {
    this.world.update(this.globalTime);

    if (this.tagActionCooldown > 0) {
      this.tagActionCooldown = Math.max(0, this.tagActionCooldown - dt);
    }

    // Menu Showcase: keep hero character (demo_0) framed cleanly above/beside the menu cards
    if (this.phase === 'menu') {
      for (const actor of this.actors) {
        if (actor.id === 'demo_0') {
          actor.velocity.set(0, 0, 0);
          if (!this.isDraggingMenu) {
            this.menuSpinYaw += dt * 0.35;
          }
          actor.yaw = this.menuSpinYaw;
          updateCharacterAnimation(actor, dt, this.globalTime);
        } else {
          const decision = computeBotDecision(actor, this.actors, this.world, 'tag', 'menu', this.world.arenaHalfSize, dt);
          this.applyActorPhysics(actor, decision.moveX, decision.moveZ, false, decision.jump, false, dt);
          updateCharacterAnimation(actor, dt, this.globalTime);
        }
      }
      const hero = this.actors[0];
      const hx = hero ? hero.position.x : 0;
      const hz = hero ? hero.position.z : 11.5;
      const sway = Math.sin(this.globalTime * 0.35) * 0.48;
      this.camera.position.set(hx + sway, 1.42, hz + 3.75);
      this.camera.lookAt(hx, 0.32, hz);
      return;
    }

    // Sync clock in Online Mode
    const info = GAME_MODES.find((m) => m.id === this.mode)!;

    // Countdown Phase
    if (this.phase === 'countdown') {
      if (this.isOnline) {
        this.countdownRemaining = Math.max(0, (this.onlineMatchStartEpochMs - Date.now()) / 1000);
      } else {
        this.countdownRemaining -= dt;
      }

      const ceilVal = Math.ceil(this.countdownRemaining);
      if (ceilVal < this.lastCountdownInt && ceilVal > 0) {
        this.lastCountdownInt = ceilVal;
        soundEngine.playCountdown(false);
      }
      if (this.countdownRemaining <= 0) {
        soundEngine.playCountdown(true);
        if (info.hidingSec > 0) {
          this.phase = 'hiding';
          this.countdownRemaining = info.hidingSec;
          this.addNotification('Hiding phase! Find cover!', 'warning');
          if (this.isOnline && this.onlineIsHost && this.onlineRoomId) {
            this.netHostUpdateBatch({ roomUpdates: { status: 'hiding' } });
          }
        } else {
          this.phase = 'playing';
          this.addNotification('GO! Match started!', 'success');
          if (this.isOnline && this.onlineIsHost && this.onlineRoomId) {
            this.netHostUpdateBatch({ roomUpdates: { status: 'playing' } });
          }
        }
      }
      for (const a of this.actors) updateCharacterAnimation(a, dt, this.globalTime);
      this.updateThirdPersonCamera(dt);
      this.syncHUDPeriodic(dt);
      return;
    }

    if (this.phase === 'ended') {
      for (const a of this.actors) updateCharacterAnimation(a, dt, this.globalTime);
      this.updateThirdPersonCamera(dt);
      return;
    }

    // Hiding Phase
    if (this.phase === 'hiding') {
      if (this.isOnline) {
        const elapsedSinceStart = Math.max(0, (Date.now() - this.onlineMatchStartEpochMs) / 1000);
        this.countdownRemaining = Math.max(0, info.hidingSec - elapsedSinceStart);
      } else {
        this.countdownRemaining -= dt;
      }

      if (this.countdownRemaining <= 0) {
        this.phase = 'playing';
        soundEngine.playStormAlert();
        this.addNotification('Seekers are loose!', 'danger');
        if (this.isOnline && this.onlineIsHost && this.onlineRoomId) {
          this.netHostUpdateBatch({ roomUpdates: { status: 'playing' } });
        }
      }
    } else if (this.phase === 'playing') {
      if (this.isOnline) {
        const activeStartMs = this.onlineMatchStartEpochMs + info.hidingSec * 1000;
        this.matchElapsed = Math.max(0, (Date.now() - activeStartMs) / 1000);
        this.timeRemaining = Math.max(0, info.durationSec - this.matchElapsed);
      } else {
        this.timeRemaining = Math.max(0, this.timeRemaining - dt);
        this.matchElapsed += dt;
      }
    }

    // Dynamic Mode Events
    if (this.phase === 'playing') {
      if (this.mode === 'freeze_tag' && !this.freezeStormTriggered && this.timeRemaining <= 38) {
        this.freezeStormTriggered = true;
        this.stormActive = true;
        this.stormParticles.visible = true;
        soundEngine.playStormAlert();
        this.addNotification('FREEZE STORM! Chasers gain icy speed!', 'danger');
        if (this.isOnline && this.onlineIsHost && this.onlineRoomId) {
          this.netHostUpdateBatch({ roomUpdates: { stormActive: true } });
        }
      }

      if (this.stormParticles.visible) {
        const arr = this.stormParticlePos;
        const half = this.world.arenaHalfSize;
        for (let i = 0; i < arr.length; i += 3) {
          arr[i] += dt * 7;
          arr[i + 1] -= dt * 4.5;
          if (arr[i] > half) arr[i] = -half;
          if (arr[i + 1] < 0) arr[i + 1] = 14;
        }
        this.stormParticles.geometry.attributes.position.needsUpdate = true;
      }

      if (this.mode === 'last_standing' && (!this.isOnline || this.onlineIsHost)) {
        const progress = 1 - this.timeRemaining / info.durationSec;
        this.stormRadius = THREE.MathUtils.lerp(this.world.arenaHalfSize - 1, 7.5, progress);
        this.world.stormRing.scale.set(this.stormRadius, this.stormRadius, 1);
        this.world.stormField.scale.set(this.stormRadius, 1, this.stormRadius);
      }
    }

    // Keyboard Camera Turning (Arrow keys or I/J/K/L)
    const keyTurnSpeed = 2.2 * this.settings.sensitivityX;
    const keyPitchSpeed = 1.6 * this.settings.sensitivityY;
    if (this.keys['ArrowLeft'] || this.keys['KeyJ']) this.targetCamYaw += keyTurnSpeed * dt;
    if (this.keys['ArrowRight'] || this.keys['KeyL']) this.targetCamYaw -= keyTurnSpeed * dt;
    if (this.keys['ArrowUp'] || this.keys['KeyI']) {
      this.targetCamPitch = THREE.MathUtils.clamp(this.targetCamPitch - keyPitchSpeed * dt, -0.35, 1.05);
    }
    if (this.keys['ArrowDown'] || this.keys['KeyK']) {
      this.targetCamPitch = THREE.MathUtils.clamp(this.targetCamPitch + keyPitchSpeed * dt, -0.35, 1.05);
    }

    // Update Local Player, Remote Players, and AI Bots
    for (const actor of this.actors) {
      if (actor.tagImmunity > 0) actor.tagImmunity = Math.max(0, actor.tagImmunity - dt);

      if (actor.role === 'chaser' || actor.role === 'seeker' || actor.role === 'infected') {
        actor.timeAsChaser += dt;
      } else if (actor.role !== 'eliminated' && !actor.frozen) {
        actor.survivedSec += dt;
      }

      if (actor.isPlayer) {
        this.stepPlayerInput(actor, dt);
      } else if (actor.isRemote) {
        this.stepRemoteActorInterpolation(actor, dt);
      } else {
        const dec = computeBotDecision(actor, this.actors, this.world, this.mode, this.phase, this.stormRadius, dt);
        actor.crouching = dec.crouch;
        if (dec.lunge && actor.stamina >= 18 && actor.lungeTimer <= 0 && !actor.frozen && actor.role !== 'eliminated') {
          actor.stamina -= 18;
          actor.lungeTimer = 0.28;
          const fx = Math.sin(actor.yaw);
          const fz = Math.cos(actor.yaw);
          actor.velocity.x += fx * 7.5;
          actor.velocity.z += fz * 7.5;

          if (this.mode === 'last_standing' && (!this.isOnline || this.onlineIsHost)) {
            for (const other of this.actors) {
              if (other.id === actor.id || other.role === 'eliminated') continue;
              const dist = actor.position.distanceTo(other.position);
              if (dist < 2.6) {
                const pushDir = _camDir.subVectors(other.position, actor.position).setY(0).normalize();
                other.velocity.x += pushDir.x * 13;
                other.velocity.z += pushDir.z * 13;
                other.velocity.y = 4.5;
                other.grounded = false;
                if (other.isPlayer) soundEngine.playTag();
              }
            }
          }
        }
        this.applyActorPhysics(actor, dec.moveX, dec.moveZ, dec.sprint, dec.jump, true, dt);
      }

      updateCharacterAnimation(actor, dt, this.globalTime);
    }

    // Authoritative Interactions (Solo or Online Host)
    if (this.phase === 'playing' && (!this.isOnline || this.onlineIsHost)) {
      this.resolveInteractions(dt);
      this.checkWinConditions();
    }

    // Online Network Sync (throttled for Firestore quota efficiency)
    if (this.isOnline) {
      this.stepOnlineSync(dt);
    }

    this.updateThirdPersonCamera(dt);
    this.syncHUDPeriodic(dt);
  }

  private stepRemoteActorInterpolation(actor: CharacterActor, dt: number): void {
    if (!actor.targetNetPos) return;
    // Dead-reckoning + smooth exponential damp
    actor.targetNetPos.x += actor.velocity.x * dt * 0.65;
    actor.targetNetPos.z += actor.velocity.z * dt * 0.65;

    actor.position.x = THREE.MathUtils.damp(actor.position.x, actor.targetNetPos.x, 14, dt);
    actor.position.y = THREE.MathUtils.damp(actor.position.y, actor.targetNetPos.y, 16, dt);
    actor.position.z = THREE.MathUtils.damp(actor.position.z, actor.targetNetPos.z, 14, dt);

    if (actor.targetNetYaw !== undefined) {
      let diff = actor.targetNetYaw - actor.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      actor.yaw += diff * Math.min(1, 14 * dt);
    }
  }

  private stepOnlineSync(dt: number): void {
    if (!this.onlineRoomId || !this.onlineUid) return;
    const p = this.player;
    this.onlineSyncTimer += dt;
    this.onlineHostBatchTimer += dt;

    const isLan = this.networkMode === 'lan';

    // 1. Push own transform (~22 Hz on LAN, ~5.5 Hz on Firebase)
    if (p) {
      const moved =
        Math.hypot(p.position.x - this.lastSentTransform.x, p.position.z - this.lastSentTransform.z) > 0.04 ||
        Math.abs(p.position.y - this.lastSentTransform.y) > 0.04 ||
        Math.abs(p.yaw - this.lastSentTransform.yaw) > 0.05;
      const interval = isLan ? (moved ? 0.045 : 0.45) : moved ? 0.18 : 1.1;

      if (this.onlineSyncTimer >= interval) {
        this.onlineSyncTimer = 0;
        this.lastSentTransform = {
          x: p.position.x,
          y: p.position.y,
          z: p.position.z,
          yaw: p.yaw,
          moving: moved,
        };
        this.netPushTransform({
          x: p.position.x,
          y: p.position.y,
          z: p.position.z,
          vx: p.velocity.x,
          vz: p.velocity.z,
          yaw: p.yaw,
          sprinting: p.sprinting,
          crouching: p.crouching,
          grounded: p.grounded,
          propLocked: p.propLocked,
          disguiseProp: p.disguiseProp ?? '',
        });
      }
    }

    // 2. Host syncs bot positions + stormRadius (~22 Hz on LAN, ~4.5 Hz on Firebase)
    const hostInterval = isLan ? 0.045 : 0.22;
    if (this.onlineIsHost && this.onlineHostBatchTimer >= hostInterval) {
      this.onlineHostBatchTimer = 0;
      const botUpdates = this.actors
        .filter((a) => a.id.startsWith('bot_'))
        .map((b) => ({
          uid: b.id,
          data: {
            role: b.role,
            x: b.position.x,
            y: b.position.y,
            z: b.position.z,
            vx: b.velocity.x,
            vz: b.velocity.z,
            yaw: b.yaw,
            sprinting: b.sprinting,
            crouching: b.crouching,
            grounded: b.grounded,
            frozen: b.frozen,
            propLocked: b.propLocked,
            disguiseProp: b.disguiseProp ?? '',
            freezeThawProgress: b.freezeThawProgress,
            tagsLanded: b.tagsLanded,
            rescuesMade: b.rescuesMade,
            timeAsChaser: b.timeAsChaser,
            survivedSec: b.survivedSec,
          },
        }));

      const roomUpdates =
        this.mode === 'last_standing' ? { stormRadius: this.stormRadius } : undefined;

      if (botUpdates.length > 0 || roomUpdates) {
        this.netHostUpdateBatch({
          roomUpdates,
          botUpdates,
        });
      }
    }
  }

  private stepPlayerInput(player: CharacterActor, dt: number): void {
    if (player.frozen || player.role === 'eliminated') {
      this.applyActorPhysics(player, 0, 0, false, false, false, dt);
      return;
    }

    if (this.phase === 'hiding' && player.role === 'seeker') {
      this.applyActorPhysics(player, 0, 0, false, false, false, dt);
      return;
    }

    let inX = 0;
    let inZ = 0;
    if (this.keys['KeyW']) inZ -= 1;
    if (this.keys['KeyS']) inZ += 1;
    if (this.keys['KeyA']) inX -= 1;
    if (this.keys['KeyD']) inX += 1;

    inX += this.touchInput.moveX;
    inZ += this.touchInput.moveZ;

    if (this.touchInput.jumpPressed) {
      this.touchInput.jumpPressed = false;
      this.tryPlayerJump();
    }
    if (this.touchInput.actionPressed) {
      this.touchInput.actionPressed = false;
      this.performPlayerAction(false);
    }

    _forward.set(-Math.sin(this.camYaw), 0, -Math.cos(this.camYaw)).normalize();
    _right.set(Math.cos(this.camYaw), 0, -Math.sin(this.camYaw)).normalize();

    _moveDir.set(0, 0, 0);
    _moveDir.addScaledVector(_forward, -inZ);
    _moveDir.addScaledVector(_right, inX);
    if (_moveDir.lengthSq() > 1) _moveDir.normalize();

    const sprintWanted = Boolean(this.keys['ShiftLeft'] || this.keys['ShiftRight'] || this.touchInput.sprint);
    this.applyActorPhysics(player, _moveDir.x, _moveDir.z, sprintWanted, false, false, dt);
  }

  private applyActorPhysics(
    actor: CharacterActor,
    moveX: number,
    moveZ: number,
    sprintWanted: boolean,
    jumpWanted: boolean,
    isBot: boolean,
    dt: number
  ): void {
    if (actor.frozen || actor.role === 'eliminated') {
      actor.velocity.set(0, 0, 0);
      return;
    }

    if (jumpWanted && actor.grounded) {
      actor.velocity.y = 9.4;
      actor.grounded = false;
      actor.crouching = false;
    }

    const moving = Math.hypot(moveX, moveZ) > 0.08;
    if (moving && sprintWanted && actor.stamina > 2 && !actor.crouching) {
      actor.sprinting = true;
      actor.stamina = Math.max(0, actor.stamina - 28 * dt);
    } else {
      actor.sprinting = false;
      actor.stamina = Math.min(actor.maxStamina, actor.stamina + (moving ? 14 : 24) * dt);
    }

    const isHunter = actor.role === 'chaser' || actor.role === 'seeker' || actor.role === 'infected';
    let baseSpeed = isHunter ? 7.9 : 7.3;
    if (isHunter && this.stormActive) baseSpeed += 1.4;
    if (actor.sprinting) baseSpeed *= 1.38;
    if (actor.crouching) baseSpeed *= 0.52;
    if (isBot && !isHunter) baseSpeed *= 0.96;

    const targetVx = moveX * baseSpeed;
    const targetVz = moveZ * baseSpeed;
    const accel = actor.grounded ? 16 : 6;
    actor.velocity.x = THREE.MathUtils.damp(actor.velocity.x, targetVx, accel, dt);
    actor.velocity.z = THREE.MathUtils.damp(actor.velocity.z, targetVz, accel, dt);

    actor.velocity.y -= 23.5 * dt;

    actor.position.x += actor.velocity.x * dt;
    actor.position.y += actor.velocity.y * dt;
    actor.position.z += actor.velocity.z * dt;

    this.world.resolveActorCollision(actor.position, 0.45, actor.crouching ? 1.1 : 1.75);
    const groundY = this.world.getGroundHeightAt(actor.position.x, actor.position.z, actor.position.y);
    if (actor.position.y <= groundY) {
      actor.position.y = groundY;
      actor.velocity.y = 0;
      actor.grounded = true;
    } else {
      actor.grounded = false;
    }

    for (const pad of this.world.bouncePads) {
      const d = Math.hypot(actor.position.x - pad.x, actor.position.z - pad.z);
      if (d < pad.radius && actor.position.y <= pad.y + 0.4 && actor.velocity.y <= 1) {
        actor.velocity.y = pad.boostY;
        actor.grounded = false;
        if (actor.isPlayer) soundEngine.playBouncePad();
      }
    }

    if (actor.isPlayer && actor.grounded && Math.hypot(actor.velocity.x, actor.velocity.z) > 1.5) {
      soundEngine.playFootstep(actor.sprinting);
    }

    const horizSpeed = Math.hypot(actor.velocity.x, actor.velocity.z);
    if (horizSpeed > 0.4) {
      actor.targetYaw = Math.atan2(actor.velocity.x, actor.velocity.z);
      let diff = actor.targetYaw - actor.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      actor.yaw += diff * Math.min(1, 14 * dt);
    }
  }

  private resolveInteractions(dt: number): void {
    const humanStateUpdates: Array<{
      uid: string;
      data: Partial<Pick<RoomPlayerDoc, 'role' | 'frozen' | 'freezeThawProgress' | 'tagsLanded' | 'rescuesMade' | 'disguiseProp'>>;
    }> = [];

    // 1. Freeze Tag passive proximity rescue
    if (this.mode === 'freeze_tag') {
      for (const frozenActor of this.actors) {
        if (!frozenActor.frozen) continue;
        let beingRescued = false;
        let rescuer: CharacterActor | null = null;
        for (const ally of this.actors) {
          if (ally.id === frozenActor.id || ally.frozen || ally.role !== 'runner') continue;
          if (ally.position.distanceTo(frozenActor.position) < 2.3) {
            beingRescued = true;
            rescuer = ally;
            break;
          }
        }
        if (beingRescued && rescuer) {
          frozenActor.freezeThawProgress += dt / 1.55;
          if (frozenActor.freezeThawProgress >= 1) {
            this.rescueActor(frozenActor, rescuer);
            if (this.isOnline && this.onlineIsHost) {
              if (!frozenActor.id.startsWith('bot_')) {
                humanStateUpdates.push({
                  uid: frozenActor.id,
                  data: { frozen: false, freezeThawProgress: 0 },
                });
              }
              if (!rescuer.id.startsWith('bot_')) {
                humanStateUpdates.push({
                  uid: rescuer.id,
                  data: { rescuesMade: rescuer.rescuesMade },
                });
              }
            }
          }
        } else {
          frozenActor.freezeThawProgress = Math.max(0, frozenActor.freezeThawProgress - dt * 0.4);
        }
      }
    }

    // 2. Last Player Standing storm elimination
    if (this.mode === 'last_standing') {
      for (const actor of this.actors) {
        if (actor.role === 'eliminated') continue;
        const dist = Math.hypot(actor.position.x, actor.position.z);
        if (dist > this.stormRadius + 0.5) {
          actor.role = 'eliminated';
          syncActorRoleVisuals(actor);
          if (actor.isPlayer) soundEngine.playDefeat();
          else soundEngine.playTag();
          const msg = `${actor.name} fell into the storm!`;
          this.addNotification(msg, 'danger');
          if (this.isOnline && this.onlineIsHost && !actor.id.startsWith('bot_')) {
            humanStateUpdates.push({ uid: actor.id, data: { role: 'eliminated' } });
          }
        }
      }
      if (humanStateUpdates.length > 0 && this.onlineRoomId) {
        this.netHostUpdateBatch({ humanStateUpdates });
      }
      return;
    }

    // 3. Tagging contacts
    const hunters = this.actors.filter(
      (a) => a.role === 'chaser' || a.role === 'seeker' || a.role === 'infected'
    );
    const targets = this.actors.filter(
      (a) => (a.role === 'runner' || a.role === 'hider' || a.role === 'survivor') && !a.frozen && a.tagImmunity <= 0
    );

    for (const hunter of hunters) {
      if (hunter.tagImmunity > 0) continue;
      for (const target of targets) {
        if (target.frozen || target.tagImmunity > 0) continue;
        const tagRange = hunter.lungeTimer > 0 ? 1.85 : 1.38;
        if (hunter.position.distanceTo(target.position) < tagRange) {
          this.handleTagHit(hunter, target, humanStateUpdates);
          break;
        }
      }
    }

    if (humanStateUpdates.length > 0 && this.onlineRoomId) {
      this.netHostUpdateBatch({ humanStateUpdates });
    }
  }

  private handleTagHit(
    hunter: CharacterActor,
    target: CharacterActor,
    humanUpdates: Array<{
      uid: string;
      data: Partial<Pick<RoomPlayerDoc, 'role' | 'frozen' | 'freezeThawProgress' | 'tagsLanded' | 'rescuesMade' | 'disguiseProp'>>;
    }>
  ): void {
    hunter.tagsLanded += 1;
    let msg = '';
    let tone: NotificationItem['tone'] = 'warning';

    if (this.mode === 'tag') {
      hunter.role = 'runner';
      hunter.tagImmunity = 2.4;
      target.role = 'chaser';
      target.tagImmunity = 1.4;
      this.syncAllActorVisuals();
      soundEngine.playTag();
      msg = `${hunter.name} tagged ${target.name}!`;
      tone = target.isPlayer ? 'danger' : 'warning';
    } else if (this.mode === 'freeze_tag') {
      target.frozen = true;
      target.freezeThawProgress = 0;
      this.syncAllActorVisuals();
      soundEngine.playFreeze();
      msg = `${hunter.name} froze ${target.name}!`;
    } else if (this.mode === 'infection') {
      target.role = 'infected';
      target.tagImmunity = 1.2;
      this.syncAllActorVisuals();
      soundEngine.playTag();
      msg = `${target.name} was infected!`;
      tone = target.isPlayer ? 'danger' : 'warning';
    } else if (this.mode === 'hide_seek' || this.mode === 'prop_hunt') {
      target.role = 'eliminated';
      setActorDisguise(target, null);
      this.syncAllActorVisuals();
      soundEngine.playTag();
      msg = `${hunter.name} caught ${target.name}!`;
      tone = target.isPlayer ? 'danger' : 'info';
    }

    if (msg) {
      this.addNotification(msg, tone);
      if (this.isOnline && this.onlineIsHost && this.onlineRoomId && this.onlineUid) {
        this.netSendEvent(msg, tone);
      }
    }

    if (this.isOnline && this.onlineIsHost) {
      if (!hunter.id.startsWith('bot_')) {
        humanUpdates.push({
          uid: hunter.id,
          data: { role: hunter.role, tagsLanded: hunter.tagsLanded },
        });
      }
      if (!target.id.startsWith('bot_')) {
        humanUpdates.push({
          uid: target.id,
          data: {
            role: target.role,
            frozen: target.frozen,
            freezeThawProgress: target.freezeThawProgress,
            disguiseProp: target.disguiseProp ?? '',
          },
        });
      }
    }
  }

  private checkWinConditions(): void {
    const runners = this.actors.filter((a) => a.role === 'runner' || a.role === 'hider' || a.role === 'survivor');
    const activeRunners = runners.filter((a) => !a.frozen);
    const contenders = this.actors.filter((a) => a.role === 'contender');

    if (this.mode === 'freeze_tag' && activeRunners.length === 0) {
      this.finishMatch('Chasers', this.player?.role === 'chaser', 'Every Runner was frozen in ice!');
      return;
    }
    if ((this.mode === 'infection' || this.mode === 'hide_seek' || this.mode === 'prop_hunt') && activeRunners.length === 0) {
      const winnerLabel = this.mode === 'infection' ? 'Infected Swarm' : 'Seekers';
      const playerIsHunter = this.player?.role === 'seeker' || this.player?.role === 'infected';
      this.finishMatch(winnerLabel, Boolean(playerIsHunter), 'All hiders and survivors were caught!');
      return;
    }
    if (this.mode === 'last_standing' && contenders.length <= 1) {
      const champ = contenders[0];
      const won = Boolean(champ && champ.isPlayer);
      this.finishMatch(champ ? champ.name : 'Draw', won, champ ? `${champ.name} outlasted everyone!` : 'Everyone fell in the storm!');
      return;
    }

    if (this.timeRemaining <= 0) {
      if (this.mode === 'tag') {
        const sorted = [...this.actors].sort((a, b) => a.timeAsChaser - b.timeAsChaser);
        const best = sorted[0];
        const playerWon = this.player?.role === 'runner' || best.isPlayer;
        this.finishMatch(
          this.player?.role === 'runner' ? 'Runners' : best.name,
          playerWon,
          `${best.name} spent the least time as Chaser (${best.timeAsChaser.toFixed(1)}s).`
        );
      } else if (this.mode === 'freeze_tag') {
        this.finishMatch('Runners', this.player?.role === 'runner', `${activeRunners.length} Runner(s) survived the Freeze Storm!`);
      } else if (this.mode === 'hide_seek' || this.mode === 'prop_hunt') {
        this.finishMatch('Hiders', this.player?.role === 'hider', `${activeRunners.length} Hider(s) stayed hidden until the bell!`);
      } else if (this.mode === 'infection') {
        this.finishMatch('Survivors', this.player?.role === 'survivor', `${activeRunners.length} Survivor(s) outlasted the swarm!`);
      } else {
        const won = this.player?.role === 'contender';
        this.finishMatch(won ? this.player!.name : 'Survivors', won, 'Time expired inside the safe ring!');
      }
    }
  }

  private finishMatch(winnerTeam: string, playerWon: boolean, summaryText: string, skipHostBroadcast = false): void {
    this.phase = 'ended';
    this.releaseLock();
    if (playerWon) soundEngine.playVictory();
    else soundEngine.playDefeat();

    if (this.isOnline && this.onlineIsHost && !skipHostBroadcast && this.onlineRoomId) {
      this.netHostUpdateBatch({
        roomUpdates: {
          status: 'ended',
          winnerTeam: winnerTeam.slice(0, 40),
          summaryText: summaryText.slice(0, 160),
        },
        humanStateUpdates: this.actors
          .filter((a) => !a.id.startsWith('bot_'))
          .map((h) => ({
            uid: h.id,
            data: {
              role: h.role,
              frozen: h.frozen,
              tagsLanded: h.tagsLanded,
              rescuesMade: h.rescuesMade,
              timeAsChaser: h.timeAsChaser,
              survivedSec: h.survivedSec,
            },
          })),
      });
    }

    const result: MatchResult = {
      mode: this.mode,
      winnerTeam,
      playerWon,
      summaryText,
      durationSec: this.matchElapsed,
      actors: this.actors.map((a) => ({
        id: a.id,
        name: a.name,
        isPlayer: a.isPlayer,
        role: a.role,
        frozen: a.frozen,
        tagsLanded: a.tagsLanded,
        rescuesMade: a.rescuesMade,
        timeAsChaser: a.timeAsChaser,
        survivedSec: a.survivedSec,
        color: a.color,
      })),
    };

    this.pushHUD();
    this.onMatchEnd(result);
  }

  private updateThirdPersonCamera(dt: number): void {
    const p = this.player;
    if (!p) return;

    this.camYaw = THREE.MathUtils.damp(this.camYaw, this.targetCamYaw, 22, dt);
    this.camPitch = THREE.MathUtils.damp(this.camPitch, this.targetCamPitch, 22, dt);

    const lookHeight = p.crouching ? 0.95 : 1.28;
    _camTarget.set(p.position.x, p.position.y + lookHeight, p.position.z);

    const targetFov = p.sprinting ? 70 : 62;
    if (Math.abs(this.camera.fov - targetFov) > 0.1) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 10, dt);
      this.camera.updateProjectionMatrix();
    }

    const desiredDist = p.sprinting ? 5.65 : 5.05;
    const cosP = Math.cos(this.camPitch);
    _camDir.set(Math.sin(this.camYaw) * cosP, Math.sin(this.camPitch), Math.cos(this.camYaw) * cosP).normalize();

    let safeDist = desiredDist;
    _raycaster.set(_camTarget, _camDir);
    _raycaster.far = desiredDist + 0.5;
    const hits = _raycaster.intersectObjects(this.world.cameraOccluders, false);
    if (hits.length > 0 && hits[0].distance < desiredDist) {
      safeDist = Math.max(1.8, hits[0].distance - 0.45);
    }

    this.currentCamDist = THREE.MathUtils.damp(this.currentCamDist, safeDist, 18, dt);
    _camDesired.copy(_camTarget).addScaledVector(_camDir, this.currentCamDist);
    _camDesired.y = Math.max(0.55, _camDesired.y);

    this.camera.position.lerp(_camDesired, 1 - Math.exp(-20 * dt));
    this.camera.lookAt(_camTarget);
  }

  private syncHUDPeriodic(dt: number): void {
    this.hudSyncTimer += dt;
    if (this.hudSyncTimer >= 0.075) {
      this.hudSyncTimer = 0;
      this.pushHUD();
    }
  }

  private pushHUD(): void {
    const p = this.player;
    const frozenAlly = p && this.mode === 'freeze_tag' && p.role === 'runner' && !p.frozen ? this.findFrozenAllyNear(p, 3.0) : null;
    const nearProp = p && this.mode === 'prop_hunt' && p.role === 'hider' && !p.frozen ? this.findNearbyProp(p) : null;

    let actionPrompt: string | null = null;
    if (p && !p.frozen && p.role !== 'eliminated') {
      if (frozenAlly) actionPrompt = `Hold/Tap E — Rescue ${frozenAlly.name}`;
      else if (nearProp) actionPrompt = `Press E — Disguise as ${PROP_LABELS[nearProp]}`;
      else if (this.mode === 'prop_hunt' && p.role === 'hider') actionPrompt = 'Q: Cycle Prop · F: Lock Rotation';
      else if (p.role === 'chaser' || p.role === 'seeker' || p.role === 'infected') actionPrompt = 'Click or E — Tag Dash';
      else if (this.mode === 'last_standing') actionPrompt = 'Click or E — Bump Dash';
      else if (this.mode === 'hide_seek' && p.role === 'hider') actionPrompt = 'C — Crouch to stay low';
    }

    const minimapActors: MinimapActor[] = this.actors.map((a) => {
      const isHiddenFromSeeker =
        (this.mode === 'hide_seek' || this.mode === 'prop_hunt') &&
        p?.role === 'seeker' &&
        a.role === 'hider' &&
        p.position.distanceTo(a.position) > 9.5;
      return {
        id: a.id,
        x: a.position.x,
        z: a.position.z,
        yaw: a.yaw,
        role: a.role,
        frozen: a.frozen,
        isPlayer: a.isPlayer,
        crouching: a.crouching,
        disguised: Boolean(a.disguiseProp),
        visibleOnMap: a.role !== 'eliminated' && !isHiddenFromSeeker,
      };
    });

    const runners = this.actors.filter((a) => a.role === 'runner' || a.role === 'hider' || a.role === 'survivor' || a.role === 'contender');
    const frozenCount = runners.filter((a) => a.frozen).length;
    const chasersCount = this.actors.filter((a) => a.role === 'chaser' || a.role === 'seeker' || a.role === 'infected').length;

    let nearestEnemyDist: number | null = null;
    let nearestEnemyBearing: number | null = null;
    let enemyRoleLabel: string | null = null;

    if (p && p.role !== 'eliminated' && this.phase === 'playing') {
      const camForwardX = -Math.sin(this.camYaw);
      const camForwardZ = -Math.cos(this.camYaw);
      const camForwardAngle = Math.atan2(camForwardX, camForwardZ);

      for (const a of this.actors) {
        if (a.isPlayer || a.role === 'eliminated') continue;
        if (!isEnemyRelativeTo(a.role, p.role, this.mode)) continue;
        if (this.mode === 'prop_hunt' && p.role === 'seeker' && a.disguiseProp) continue;

        const d = p.position.distanceTo(a.position);
        if (nearestEnemyDist === null || d < nearestEnemyDist) {
          nearestEnemyDist = d;
          const dx = a.position.x - p.position.x;
          const dz = a.position.z - p.position.z;
          const worldAngle = Math.atan2(dx, dz);
          let rel = worldAngle - camForwardAngle;
          while (rel > Math.PI) rel -= Math.PI * 2;
          while (rel < -Math.PI) rel += Math.PI * 2;
          nearestEnemyBearing = rel;
          enemyRoleLabel = isHunterRole(a.role)
            ? a.role === 'seeker'
              ? 'Seeker'
              : a.role === 'infected'
                ? 'Infected'
                : 'Chaser'
            : a.role === 'contender'
              ? 'Rival'
              : 'Target';
        }
      }
    }

    this.onHUDUpdate({
      phase: this.phase,
      mode: this.mode,
      timeRemaining: this.timeRemaining,
      countdownRemaining: this.countdownRemaining,
      playerRole: p?.role ?? 'runner',
      playerFrozen: p?.frozen ?? false,
      playerCrouching: p?.crouching ?? false,
      playerProp: p?.disguiseProp ?? null,
      propLocked: p?.propLocked ?? false,
      stamina: p?.stamina ?? 100,
      maxStamina: p?.maxStamina ?? 100,
      tagCooldown: this.tagActionCooldown,
      rescueProgress: frozenAlly ? frozenAlly.freezeThawProgress : p?.frozen ? p.freezeThawProgress : 0,
      canRescue: Boolean(frozenAlly),
      canDisguise: Boolean(nearProp),
      nearbyPropLabel: nearProp ? PROP_LABELS[nearProp] : null,
      stormActive: this.stormActive,
      stormRadius: this.stormRadius,
      aliveRunners: runners.length - frozenCount,
      frozenCount,
      chasersCount,
      totalPlayers: this.actors.length,
      tagsLanded: p?.tagsLanded ?? 0,
      rescuesMade: p?.rescuesMade ?? 0,
      pointerLocked: this.pointerLocked,
      actionPrompt,
      nearestEnemyDist,
      nearestEnemyBearing,
      enemyRoleLabel,
      minimapActors,
      notifications: this.notifications,
      isOnline: this.isOnline,
      roomCode: this.onlineRoomId,
    });
  }

  public getWorldMapRects() {
    return this.world.mapRects;
  }

  public getArenaHalfSize(): number {
    return this.world.arenaHalfSize;
  }

  public dispose(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.unbindEvents();
    this.releaseLock();
    this.clearActors();
    this.world.dispose();
    this.stormParticles.geometry.dispose();
    (this.stormParticles.material as THREE.Material).dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
