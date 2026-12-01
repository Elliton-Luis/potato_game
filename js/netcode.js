// HOT POTATO — Netcode: Snapshots, Prediction, Reconciliation, Interpolation, Critical ACKs
import { CONFIG } from './config.js';
import { getMap } from './maps.js';
import { createEmptyInput, sanitizeInput, packPlayerSnapshot, unpackPlayerSnapshot } from './player.js';
import { packProjectile, unpackProjectile, packDroppedWeapon, unpackDroppedWeapon } from './weapons.js';
import { packBombSnapshot, unpackBombSnapshot } from './bomb.js';
import { packEventSnapshot, unpackEventSnapshot } from './events.js';
import { stepSinglePlayerPhysics } from './physics.js';

/**
 * Frame-rate-independent position blending based on reference blendPos(cur, target, 0.45).
 * At 60Hz (dt = 1/60), factor === alphaAt60Hz.
 * Large errors (teleports/respawns) snap immediately.
 */
export function blendPos(cur, target, alphaAt60Hz = CONFIG.RECONCILE_BLEND_ALPHA, dt = CONFIG.FIXED_DT, snapDist = CONFIG.RECONCILE_SNAP_DIST) {
  const diff = target - cur;
  if (Math.abs(diff) >= snapDist) return target;
  if (Math.abs(diff) <= CONFIG.RECONCILE_EPSILON) return target;
  const clampedDt = Math.max(0.001, Math.min(0.1, dt));
  const factor = 1 - Math.pow(1 - Math.max(0.01, Math.min(0.99, alphaAt60Hz)), clampedDt * 60);
  return cur + diff * factor;
}

/**
 * Deduplicates audiovisual & critical events by unique ID so sounds/VFX never play twice
 * even when an event appears across multiple snapshots or retries.
 */
export class EventDeduplicator {
  constructor(maxSize = CONFIG.MAX_EVENT_HISTORY) {
    this.maxSize = maxSize;
    this.seen = new Set();
    this.order = [];
  }

  shouldProcess(id) {
    if (id === undefined || id === null) return true;
    if (this.seen.has(id)) return false;
    this.seen.add(id);
    this.order.push(id);
    if (this.order.length > this.maxSize) {
      const oldest = this.order.shift();
      this.seen.delete(oldest);
    }
    return true;
  }

  reset() {
    this.seen.clear();
    this.order.length = 0;
  }
}

/**
 * Explicit ACK + retry layer for critical messages over the reliable channel.
 */
export class CriticalMessenger {
  constructor(sendFn) {
    this.sendFn = sendFn; // (peerId, msg) => boolean
    this.nextMid = 1;
    this.pending = new Map(); // key: `${peerId}:${mid}` -> { peerId, msg, sentAt, retries }
    this.receivedIds = new EventDeduplicator(512);
  }

  sendCritical(peerId, payload) {
    const mid = this.nextMid++;
    const msg = { ...payload, __mid: mid };
    const key = `${peerId}:${mid}`;
    this.pending.set(key, {
      peerId,
      msg,
      sentAt: Date.now(),
      retries: 0,
    });
    this.sendFn(peerId, msg);
    return mid;
  }

  handleIncoming(peerId, msg) {
    if (!msg || typeof msg !== 'object') return { handled: false, duplicate: false };
    if (msg.t === '__ack' && msg.mid) {
      this.pending.delete(`${peerId}:${msg.mid}`);
      return { handled: true, duplicate: false };
    }
    if (msg.__mid) {
      // Immediately send ACK
      this.sendFn(peerId, { t: '__ack', mid: msg.__mid });
      const key = `${peerId}:${msg.__mid}`;
      if (!this.receivedIds.shouldProcess(key)) {
        return { handled: false, duplicate: true };
      }
    }
    return { handled: false, duplicate: false };
  }

  tick(nowMs = Date.now()) {
    for (const [key, item] of this.pending.entries()) {
      if (nowMs - item.sentAt >= CONFIG.CRITICAL_RETRY_MS) {
        if (item.retries >= CONFIG.CRITICAL_MAX_RETRIES) {
          this.pending.delete(key);
          continue;
        }
        item.retries += 1;
        item.sentAt = nowMs;
        this.sendFn(item.peerId, item.msg);
      }
    }
  }

  clearPeer(peerId) {
    for (const key of this.pending.keys()) {
      if (key.startsWith(`${peerId}:`)) {
        this.pending.delete(key);
      }
    }
  }

  reset() {
    this.pending.clear();
    this.receivedIds.reset();
  }
}

/**
 * Compact snapshot serializer (never sends static map geometry or redundant blobs).
 */
export function buildSnapshot(state, seq, recentAvEvents = []) {
  return {
    t: 'snap',
    s: seq,
    m: state.matchId,
    tk: state.simTick,
    ph: state.phase,
    mp: state.mapId,
    w: state.winnerId || '',
    b: packBombSnapshot(state.bomb),
    e: packEventSnapshot(state.events),
    p: state.players.map(packPlayerSnapshot),
    pr: state.projectiles.map(packProjectile),
    dw: state.droppedWeapons.map(packDroppedWeapon),
    ev: recentAvEvents,
  };
}

export function parseSnapshot(raw) {
  if (!raw || raw.t !== 'snap') return null;
  return {
    seq: Number(raw.s) || 0,
    matchId: Number(raw.m) || 0,
    simTick: Number(raw.tk) || 0,
    phase: raw.ph || 'playing',
    mapId: raw.mp || 'factory',
    winnerId: raw.w || null,
    bomb: unpackBombSnapshot(raw.b),
    events: unpackEventSnapshot(raw.e),
    players: Array.isArray(raw.p) ? raw.p.map(unpackPlayerSnapshot) : [],
    projectiles: Array.isArray(raw.pr) ? raw.pr.map(unpackProjectile) : [],
    droppedWeapons: Array.isArray(raw.dw) ? raw.dw.map(unpackDroppedWeapon) : [],
    avEvents: Array.isArray(raw.ev) ? raw.ev : [],
  };
}

/**
 * Host-side netcode coordinator:
 * - Validates & rate-limits guest inputs
 * - Broadcasts snapshots at 30Hz (or 60Hz) with congestion buffer dropping
 * - Sends critical messages with ACK/retry
 * - Manages recent AV event window for packet-loss recovery
 */
export class HostNetcode {
  constructor(online, options = {}) {
    this.online = online;
    this.snapshotHz = options.snapshotHz || CONFIG.DEFAULT_SNAPSHOT_HZ;
    this.maxBufferedAmount = options.maxBufferedAmount || CONFIG.MAX_BUFFERED_AMOUNT;
    this.snapSeq = 0;
    this.lastSnapTick = -1;
    this.droppedSnapshots = 0;
    this.recentAvEvents = []; // Rolling buffer of last ~10 AV events included in snapshots
    this.inputRateTracker = new Map(); // peerId -> { count, windowStart }
    this.critical = new CriticalMessenger((peerId, msg) =>
      this.online.sendTo(peerId, msg, { reliable: true })
    );
  }

  setSnapshotHz(hz) {
    this.snapshotHz = hz >= 60 ? 60 : 30;
  }

  resetMatch() {
    this.snapSeq = 0;
    this.lastSnapTick = -1;
    this.recentAvEvents = [];
  }

  /**
   * Validate and apply incoming guest input packet to the corresponding player.
   */
  handleGuestInput(peerId, msg, player, nowMs = Date.now()) {
    if (!player || !msg || msg.t !== 'in') return false;

    // Rate limit (allow up to 100 packets/sec per peer to avoid flood)
    let tracker = this.inputRateTracker.get(peerId);
    if (!tracker || nowMs - tracker.windowStart >= 1000) {
      tracker = { count: 0, windowStart: nowMs };
      this.inputRateTracker.set(peerId, tracker);
    }
    tracker.count += 1;
    if (tracker.count > 120) return false;

    const seq = Math.floor(Number(msg.q) || 0);
    if (seq <= 0 || seq <= player.lastInputSeq) {
      return false; // Discard out-of-order / duplicate input packet
    }

    const clean = sanitizeInput(msg.i);
    // Preserve newer punctual action IDs if a packet arrived slightly consolidated
    player.input = {
      ...clean,
      jumpId: Math.max(clean.jumpId, player.input.jumpId),
      dashId: Math.max(clean.dashId, player.input.dashId),
      fireId: Math.max(clean.fireId, player.input.fireId),
      pickupId: Math.max(clean.pickupId, player.input.pickupId),
      throwId: Math.max(clean.throwId, player.input.throwId),
      shoveId: Math.max(clean.shoveId, player.input.shoveId),
    };
    player.lastInputSeq = seq;
    player.lastInputAt = nowMs;
    return true;
  }

  recordAvEvents(avEvents) {
    if (!avEvents || !avEvents.length) return;
    for (const ev of avEvents) {
      this.recentAvEvents.push(ev);
    }
    if (this.recentAvEvents.length > 12) {
      this.recentAvEvents.splice(0, this.recentAvEvents.length - 12);
    }
  }

  broadcastCritical(payload, excludePeerId = null) {
    const peers = this.online.getPeers();
    for (const peer of peers) {
      if (!peer.connected || peer.peerId === excludePeerId) continue;
      this.critical.sendCritical(peer.peerId, payload);
    }
  }

  sendCriticalTo(peerId, payload) {
    return this.critical.sendCritical(peerId, payload);
  }

  /**
   * Called after each 60Hz simulation tick on host.
   */
  afterSimTick(state, nowMs = Date.now()) {
    this.critical.tick(nowMs);
    this.recordAvEvents(state.pendingEvents);

    // Send critical match events (bomb transfer, match result) immediately via reliable+ACK
    if (state.pendingCritical && state.pendingCritical.length) {
      for (const crit of state.pendingCritical) {
        this.broadcastCritical(crit);
      }
    }

    // Send snapshots at snapshotHz (every 2 ticks for 30Hz, every 1 tick for 60Hz)
    const stride = Math.max(1, Math.round(CONFIG.FIXED_HZ / this.snapshotHz));
    if (state.simTick - this.lastSnapTick < stride && state.phase === 'playing') {
      return false;
    }

    this.lastSnapTick = state.simTick;
    this.snapSeq += 1;
    const snap = buildSnapshot(state, this.snapSeq, this.recentAvEvents);

    const peers = this.online.getPeers();
    for (const peer of peers) {
      if (!peer.connected) continue;
      // Monitor send buffer: drop disposable snapshot if peer channel is congested
      if (this.online.getBufferedAmount(peer.peerId) > this.maxBufferedAmount) {
        this.droppedSnapshots += 1;
        continue;
      }
      this.online.sendTo(peer.peerId, snap, {
        reliable: false,
        maxBufferedAmount: this.maxBufferedAmount,
      });
    }
    return true;
  }
}

/**
 * Client-side netcode coordinator:
 * - Queues & sends inputs with sequence numbers and pending punctual actions
 * - Discards out-of-order snapshots
 * - Predicts local player movement & reconciles smoothly with blendPos
 * - Interpolates remote players with bounded short extrapolation
 * - Synchronizes bomb countdown to host simulation tick
 * - Deduplicates audiovisual events
 */
export class ClientNetcode {
  constructor(online, options = {}) {
    this.online = online;
    this.localPlayerId = options.localPlayerId || null;
    this.blendAlpha = options.blendAlpha || CONFIG.RECONCILE_BLEND_ALPHA;
    this.snapDist = options.snapDist || CONFIG.RECONCILE_SNAP_DIST;
    this.interpDelayMs = options.interpDelayMs || CONFIG.INTERP_DELAY_MS;
    this.maxExtrapMs = options.maxExtrapMs || CONFIG.MAX_EXTRAP_MS;

    this.inputSeq = 0;
    this.lastSentInput = createEmptyInput();
    this.lastInputSendAt = 0;
    this.unackedInputs = []; // { seq, input, sentAt }
    this.pendingActions = {
      jumpId: { id: 0, seq: 0, expiresAt: 0 },
      dashId: { id: 0, seq: 0, expiresAt: 0 },
      fireId: { id: 0, seq: 0, expiresAt: 0 },
      pickupId: { id: 0, seq: 0, expiresAt: 0 },
      throwId: { id: 0, seq: 0, expiresAt: 0 },
      shoveId: { id: 0, seq: 0, expiresAt: 0 },
    };

    this.currentMatchId = 0;
    this.lastSnapSeq = 0;
    this.lastSnapReceivedAt = 0;
    this.lastHostTick = 0;
    this.estimatedHostTick = 0;

    this.snapBuffer = []; // { receivedAt, snap }
    this.predictedLocal = null;
    this.renderState = null;

    this.eventDedup = new EventDeduplicator();
    this.onAvEvent = options.onAvEvent || null;

    this.critical = new CriticalMessenger((peerId, msg) =>
      this.online.sendTo(peerId, msg, { reliable: true })
    );
  }

  resetMatch(matchId = 0) {
    this.currentMatchId = matchId;
    this.lastSnapSeq = 0;
    this.lastHostTick = 0;
    this.estimatedHostTick = 0;
    this.snapBuffer = [];
    this.unackedInputs = [];
    this.predictedLocal = null;
    this.renderState = null;
    this.eventDedup.reset();
    for (const k of Object.keys(this.pendingActions)) {
      this.pendingActions[k] = { id: 0, seq: 0, expiresAt: 0 };
    }
  }

  /**
   * Called each 60Hz local tick with current input state.
   * Immediately predicts local player and sends input packet when changed or due.
   */
  pushLocalInput(rawInput, nowMs = Date.now()) {
    const clean = sanitizeInput(rawInput);

    // Track punctual actions until acknowledged by host snapshot or expired (450ms)
    const actionKeys = ['jumpId', 'dashId', 'fireId', 'pickupId', 'throwId', 'shoveId'];
    let hasNewAction = false;
    for (const key of actionKeys) {
      const incomingId = clean[key];
      const slot = this.pendingActions[key];
      if (incomingId > 0 && incomingId !== slot.id) {
        slot.id = incomingId;
        slot.seq = this.inputSeq + 1;
        slot.expiresAt = nowMs + 450;
        hasNewAction = true;
      } else if (slot.id > 0 && nowMs < slot.expiresAt) {
        clean[key] = slot.id;
      } else if (nowMs >= slot.expiresAt) {
        slot.id = 0;
      }
    }

    const changed =
      hasNewAction ||
      clean.left !== this.lastSentInput.left ||
      clean.right !== this.lastSentInput.right ||
      clean.up !== this.lastSentInput.up ||
      clean.down !== this.lastSentInput.down ||
      clean.fireHeld !== this.lastSentInput.fireHeld ||
      Math.abs(clean.aimX - this.lastSentInput.aimX) > 0.04 ||
      Math.abs(clean.aimY - this.lastSentInput.aimY) > 0.04;

    const minInterval = 1000 / CONFIG.INPUT_SEND_HZ;
    if (changed || nowMs - this.lastInputSendAt >= minInterval) {
      this.inputSeq += 1;
      this.lastInputSendAt = nowMs;
      this.lastSentInput = { ...clean };
      this.unackedInputs.push({ seq: this.inputSeq, input: clean, sentAt: nowMs });
      if (this.unackedInputs.length > 90) {
        this.unackedInputs.splice(0, this.unackedInputs.length - 90);
      }

      if (this.online && this.online.role === 'guest') {
        this.online.send({ t: 'in', q: this.inputSeq, i: clean }, { reliable: false });
      }
    }

    // Immediate local client-side prediction
    if (this.predictedLocal && this.predictedLocal.alive && this.renderState) {
      const map = getMap(this.renderState.mapId);
      const isHolder =
        this.renderState.bomb &&
        this.renderState.bomb.state === 'armed' &&
        this.renderState.bomb.holderId === this.localPlayerId;
      stepSinglePlayerPhysics(this.predictedLocal, clean, map, this.renderState.events, isHolder);
    }
  }

  /**
   * Handle incoming authoritative bomb transfer critical message (faster than waiting for next snapshot).
   */
  handleBombTransfer(msg) {
    if (!this.renderState || !this.renderState.bomb) return;
    if (msg.transferId > (this.renderState.bomb.lastTransferId || 0)) {
      this.renderState.bomb.holderId = msg.toId || null;
      this.renderState.bomb.explodeTick = msg.explodeTick;
      this.renderState.bomb.immunityUntilTick = msg.immunityUntilTick;
      this.renderState.bomb.lastTransferId = msg.transferId;
      this.renderState.bomb.state = 'armed';
    }
  }

  /**
   * Process incoming snapshot from host. Discards out-of-order packets, reconciles local player,
   * buffers for remote interpolation, and deduplicates audiovisual events.
   */
  handleSnapshot(rawSnap, nowMs = Date.now()) {
    const snap = parseSnapshot(rawSnap);
    if (!snap) return false;

    // Handle new match ID cleanly
    if (snap.matchId > this.currentMatchId) {
      this.resetMatch(snap.matchId);
    } else if (snap.matchId < this.currentMatchId) {
      return false;
    }

    // Discard out-of-order / duplicate snapshots
    if (snap.seq <= this.lastSnapSeq) {
      return false;
    }
    this.lastSnapSeq = snap.seq;
    this.lastSnapReceivedAt = nowMs;
    this.lastHostTick = snap.simTick;
    if (this.estimatedHostTick === 0 || Math.abs(this.estimatedHostTick - snap.simTick) > 20) {
      this.estimatedHostTick = snap.simTick;
    }

    // Buffer snapshot for remote player interpolation
    this.snapBuffer.push({ receivedAt: nowMs, snap });
    if (this.snapBuffer.length > 20) {
      this.snapBuffer.shift();
    }

    // Deduplicate & dispatch audiovisual events
    if (snap.avEvents && snap.avEvents.length) {
      for (const ev of snap.avEvents) {
        if (this.eventDedup.shouldProcess(ev.id)) {
          if (this.onAvEvent) this.onAvEvent(ev);
        }
      }
    }

    // Reconcile local player
    const authLocal = snap.players.find((p) => p.id === this.localPlayerId);
    if (authLocal) {
      this._reconcileLocal(authLocal, snap);
    }

    // Update base renderState immediately
    if (!this.renderState) {
      this.renderState = {
        matchId: snap.matchId,
        mapId: snap.mapId,
        phase: snap.phase,
        simTick: snap.simTick,
        winnerId: snap.winnerId,
        bomb: { ...snap.bomb },
        events: { ...snap.events },
        players: snap.players.map((p) => ({ ...p })),
        projectiles: snap.projectiles.map((pr) => ({ ...pr })),
        droppedWeapons: snap.droppedWeapons.map((dw) => ({ ...dw })),
      };
    } else {
      this.renderState.phase = snap.phase;
      this.renderState.mapId = snap.mapId;
      this.renderState.simTick = snap.simTick;
      this.renderState.winnerId = snap.winnerId;
      // Only update bomb if snapshot has newer or equal transferId
      if (snap.bomb.lastTransferId >= (this.renderState.bomb.lastTransferId || 0) || snap.bomb.state !== 'armed') {
        this.renderState.bomb = { ...snap.bomb };
      }
      this.renderState.events = { ...snap.events };
      this.renderState.projectiles = snap.projectiles.map((pr) => ({ ...pr }));
      this.renderState.droppedWeapons = snap.droppedWeapons.map((dw) => ({ ...dw }));
    }

    return true;
  }

  _reconcileLocal(authLocal, snap) {
    // Drop acknowledged inputs
    const ackSeq = authLocal.lastInputSeq || 0;
    while (this.unackedInputs.length && this.unackedInputs[0].seq <= ackSeq) {
      this.unackedInputs.shift();
    }
    // Clear acknowledged pending punctual actions
    for (const key of Object.keys(this.pendingActions)) {
      if (this.pendingActions[key].seq > 0 && this.pendingActions[key].seq <= ackSeq) {
        this.pendingActions[key].id = 0;
        this.pendingActions[key].seq = 0;
      }
    }

    if (!this.predictedLocal || !authLocal.alive) {
      this.predictedLocal = {
        ...authLocal,
        coyoteTicks: 0,
        jumpBufferTicks: 0,
        airJumpsLeft: CONFIG.MAX_AIR_JUMPS,
        wallDir: 0,
        wallCoyoteTicks: 0,
        lastWallDir: 0,
        dashDirX: authLocal.facing || 1,
        dashDirY: 0,
        shoveCooldown: 0,
        fireCooldown: 0,
        dropThroughTicks: 0,
        processedActions: { jumpId: 0, dashId: 0, fireId: 0, pickupId: 0, throwId: 0, shoveId: 0 },
      };
      return;
    }

    // Re-simulate from authoritative state with remaining unacknowledged inputs
    const replay = {
      ...authLocal,
      coyoteTicks: this.predictedLocal.coyoteTicks,
      jumpBufferTicks: this.predictedLocal.jumpBufferTicks,
      airJumpsLeft: this.predictedLocal.airJumpsLeft,
      wallDir: this.predictedLocal.wallDir,
      wallCoyoteTicks: this.predictedLocal.wallCoyoteTicks,
      lastWallDir: this.predictedLocal.lastWallDir,
      dashDirX: this.predictedLocal.dashDirX,
      dashDirY: this.predictedLocal.dashDirY,
      shoveCooldown: this.predictedLocal.shoveCooldown,
      fireCooldown: this.predictedLocal.fireCooldown,
      dropThroughTicks: this.predictedLocal.dropThroughTicks,
      processedActions: { ...this.predictedLocal.processedActions },
    };

    const map = getMap(snap.mapId);
    const isHolder = snap.bomb && snap.bomb.state === 'armed' && snap.bomb.holderId === this.localPlayerId;
    const replayCount = Math.min(this.unackedInputs.length, 16);
    for (let i = this.unackedInputs.length - replayCount; i < this.unackedInputs.length; i++) {
      stepSinglePlayerPhysics(replay, this.unackedInputs[i].input, map, snap.events, isHolder);
    }

    // Store reconciliation target; actual smooth blend happens each render frame in getInterpolatedState()
    this.predictedLocal._targetX = replay.x;
    this.predictedLocal._targetY = replay.y;
    this.predictedLocal.vx = replay.vx;
    this.predictedLocal.vy = replay.vy;
    this.predictedLocal.onGround = replay.onGround;
    this.predictedLocal.weaponId = authLocal.weaponId;
    this.predictedLocal.ammo = authLocal.ammo;
    this.predictedLocal.alive = authLocal.alive;
    this.predictedLocal.dashTicks = authLocal.dashTicks;
    this.predictedLocal.dashCooldown = authLocal.dashCooldown;
    this.predictedLocal.shoveFlashTicks = authLocal.shoveFlashTicks;
    this.predictedLocal.transfers = authLocal.transfers;
    this.predictedLocal.eliminations = authLocal.eliminations;
  }

  /**
   * Produces the smooth renderable state at any monitor refresh rate (60Hz, 120Hz, 144Hz...).
   */
  getInterpolatedState(dt, nowMs = Date.now()) {
    this.critical.tick(nowMs);
    if (!this.renderState || !this.snapBuffer.length) return null;

    // Smoothly advance estimatedHostTick for jitter-free bomb countdown
    const elapsedSinceSnapSec = Math.min(0.25, Math.max(0, (nowMs - this.lastSnapReceivedAt) / 1000));
    const targetHostTick = this.lastHostTick + elapsedSinceSnapSec * CONFIG.FIXED_HZ;
    this.estimatedHostTick += (targetHostTick - this.estimatedHostTick) * Math.min(1, dt * 12);

    // Smoothly reconcile local predicted position
    if (this.predictedLocal && typeof this.predictedLocal._targetX === 'number') {
      const dist = Math.hypot(
        this.predictedLocal._targetX - this.predictedLocal.x,
        this.predictedLocal._targetY - this.predictedLocal.y
      );
      if (dist >= this.snapDist) {
        this.predictedLocal.x = this.predictedLocal._targetX;
        this.predictedLocal.y = this.predictedLocal._targetY;
      } else {
        this.predictedLocal.x = blendPos(this.predictedLocal.x, this.predictedLocal._targetX, this.blendAlpha, dt, this.snapDist);
        this.predictedLocal.y = blendPos(this.predictedLocal.y, this.predictedLocal._targetY, this.blendAlpha, dt, this.snapDist);
      }
    }

    // Interpolate remote players using buffered snapshots
    const renderTime = nowMs - this.interpDelayMs;
    const buf = this.snapBuffer;
    let older = buf[0];
    let newer = buf[buf.length - 1];

    for (let i = buf.length - 1; i >= 1; i--) {
      if (buf[i - 1].receivedAt <= renderTime && buf[i].receivedAt >= renderTime) {
        older = buf[i - 1];
        newer = buf[i];
        break;
      }
    }

    const latest = buf[buf.length - 1];
    const players = latest.snap.players.map((latestP) => {
      if (latestP.id === this.localPlayerId && this.predictedLocal) {
        return { ...latestP, x: this.predictedLocal.x, y: this.predictedLocal.y, vx: this.predictedLocal.vx, vy: this.predictedLocal.vy };
      }

      if (renderTime <= newer.receivedAt && newer.receivedAt > older.receivedAt) {
        const pA = older.snap.players.find((p) => p.id === latestP.id);
        const pB = newer.snap.players.find((p) => p.id === latestP.id);
        if (pA && pB) {
          const t = Math.max(0, Math.min(1, (renderTime - older.receivedAt) / (newer.receivedAt - older.receivedAt)));
          const jumpDist = Math.hypot(pB.x - pA.x, pB.y - pA.y);
          if (jumpDist < this.snapDist) {
            return {
              ...pB,
              x: pA.x + (pB.x - pA.x) * t,
              y: pA.y + (pB.y - pA.y) * t,
            };
          }
          return { ...pB };
        }
      }

      // Bounded short extrapolation when packets arrive slightly late
      const extrapMs = Math.max(0, Math.min(this.maxExtrapMs, renderTime - latest.receivedAt));
      if (extrapMs > 0 && latestP.alive && !latestP.disconnected) {
        const exSec = extrapMs / 1000;
        return {
          ...latestP,
          x: latestP.x + latestP.vx * exSec,
          y: latestP.y + latestP.vy * exSec,
        };
      }
      return { ...latestP };
    });

    return {
      ...this.renderState,
      simTick: this.estimatedHostTick,
      players,
    };
  }
}
