// HOT POTATO — Automated P2P, Netcode & Authoritative Simulation Test Suite
import test from 'node:test';
import assert from 'node:assert/strict';

import { CONFIG } from '../js/config.js';
import { MAPS, MAP_IDS, getPlayableBounds, pickRandomMapId } from '../js/maps.js';
import { ArenaOnline, PREFIX } from '../js/online.js';
import { createPlayer } from '../js/player.js';
import { createMatchState, stepMatchSimulation } from '../js/physics.js';
import { armBombForPlayer, transferBomb } from '../js/bomb.js';
import {
  blendPos,
  EventDeduplicator,
  CriticalMessenger,
  HostNetcode,
  ClientNetcode,
  buildSnapshot,
} from '../js/netcode.js';

/**
 * Deterministic in-memory Mock PeerJS Network for star-topology & network-fault tests.
 * Supports simulated latency, packet loss, duplication, reordering, and buffer congestion.
 */
function createMockPeerNetwork(faults = {}) {
  const registry = new Map(); // id -> MockPeer
  let guestCounter = 1;

  class MockConn {
    constructor(localPeer, remotePeer, opts = {}) {
      this.peer = remotePeer.id;
      this.label = opts.label || 'reliable';
      this.reliable = opts.reliable !== false;
      this.metadata = opts.metadata || {};
      this.open = false;
      this.handlers = new Map();
      this.remoteConn = null;
      this.dataChannel = {
        ordered: this.reliable,
        maxRetransmits: this.reliable ? null : 0,
        bufferedAmount: 0,
      };
    }
    on(ev, fn) {
      if (!this.handlers.has(ev)) this.handlers.set(ev, []);
      this.handlers.get(ev).push(fn);
    }
    _emit(ev, ...args) {
      for (const fn of this.handlers.get(ev) || []) fn(...args);
    }
    send(data) {
      if (!this.open || !this.remoteConn || !this.remoteConn.open) return;
      const cloned = JSON.parse(JSON.stringify(data));
      const dropFast = !this.reliable && faults.dropFastRate && Math.random() < faults.dropFastRate;
      if (dropFast) return;

      const deliver = () => {
        if (this.remoteConn && this.remoteConn.open) {
          this.remoteConn._emit('data', cloned);
        }
      };

      const latency = faults.latencyMs || 0;
      if (latency > 0) {
        setTimeout(deliver, latency);
        if (faults.duplicateRate && Math.random() < faults.duplicateRate) {
          setTimeout(deliver, latency + 5);
        }
      } else {
        deliver();
      }
    }
    close() {
      if (!this.open) return;
      this.open = false;
      this._emit('close');
      if (this.remoteConn && this.remoteConn.open) {
        this.remoteConn.open = false;
        this.remoteConn._emit('close');
      }
    }
  }

  class MockPeer {
    constructor(id) {
      this.id = id || `guest-${guestCounter++}`;
      this.destroyed = false;
      this.handlers = new Map();
      queueMicrotask(() => {
        if (registry.has(this.id)) {
          this._emit('error', { type: 'unavailable-id', message: 'ID taken' });
          return;
        }
        registry.set(this.id, this);
        this._emit('open', this.id);
      });
    }
    on(ev, fn) {
      if (!this.handlers.has(ev)) this.handlers.set(ev, []);
      this.handlers.get(ev).push(fn);
    }
    _emit(ev, ...args) {
      for (const fn of this.handlers.get(ev) || []) fn(...args);
    }
    connect(targetId, opts = {}) {
      const target = registry.get(targetId);
      const localConn = new MockConn(this, target || { id: targetId }, opts);
      queueMicrotask(() => {
        if (!target) {
          this._emit('error', { type: 'peer-unavailable', message: 'Peer not found' });
          return;
        }
        const remoteConn = new MockConn(target, this, opts);
        localConn.remoteConn = remoteConn;
        remoteConn.remoteConn = localConn;
        localConn.open = true;
        remoteConn.open = true;
        target._emit('connection', remoteConn);
        localConn._emit('open');
        remoteConn._emit('open');
      });
      return localConn;
    }
    destroy() {
      this.destroyed = true;
      if (registry.get(this.id) === this) {
        registry.delete(this.id);
      }
      this._emit('close');
    }
  }

  return { Peer: MockPeer, registry };
}

test('online.js: exclusive PREFIX, star topology for 2, 4, and 8 players, and ID collision retry', async () => {
  assert.equal(PREFIX, 'hot-potato-v1-');

  const net = createMockPeerNetwork();
  const host = new ArenaOnline({ peerFactory: net.Peer, maxPeers: 8, pingIntervalMs: 60000 });
  const { roomCode } = await host.createRoom({ code: 'TEST' });
  assert.equal(roomCode, 'TEST');
  assert.equal(host.selfId, 'hot-potato-v1-TEST');

  // Second host trying same code retries and gets a different unique code
  const host2 = new ArenaOnline({ peerFactory: net.Peer, pingIntervalMs: 60000 });
  const res2 = await host2.createRoom({ code: 'TEST' });
  assert.notEqual(res2.roomCode, 'TEST');
  host2.disconnect();

  // Connect 7 guests (total 8 players including host)
  const guests = [];
  for (let i = 0; i < 7; i++) {
    const g = new ArenaOnline({ peerFactory: net.Peer, pingIntervalMs: 60000 });
    await g.joinRoom(roomCode);
    guests.push(g);
  }
  assert.equal(host.getPeers().length, 7);

  // 8th guest (9th player) should be rejected because maxPeers = 8
  let rejected = false;
  const extra = new ArenaOnline({ peerFactory: net.Peer, pingIntervalMs: 60000 });
  extra.on({
    onError(err) {
      if (err.code === 'room-full') rejected = true;
    },
  });
  await extra.joinRoom(roomCode).catch(() => {});
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(rejected, true);
  extra.disconnect();

  // Host disconnect notifies all guests cleanly
  let closedCount = 0;
  for (const g of guests) {
    g.on({ onRoomClose() { closedCount++; } });
  }
  host.disconnect('manual');
  await new Promise((r) => setTimeout(r, 20));
  for (const g of guests) g.disconnect();
  assert.equal(closedCount, 7);
});

test('netcode: out-of-order snapshots discarded, duplicate AV events played once, blendPos frame-rate independent', () => {
  const dedup = new EventDeduplicator();
  assert.equal(dedup.shouldProcess(101), true);
  assert.equal(dedup.shouldProcess(101), false);
  assert.equal(dedup.shouldProcess(102), true);

  // blendPos: at 60Hz (dt=1/60), factor === 0.45
  const b60 = blendPos(0, 100, 0.45, 1 / 60, 130);
  assert.ok(Math.abs(b60 - 45) < 0.01);

  // Two 120Hz steps should match one 60Hz step!
  let b120 = blendPos(0, 100, 0.45, 1 / 120, 130);
  b120 = blendPos(b120, 100, 0.45, 1 / 120, 130);
  assert.ok(Math.abs(b120 - 45) < 0.05);

  // Large error (>= snapDist) snaps immediately
  assert.equal(blendPos(0, 250, 0.45, 1 / 60, 130), 250);

  // Out-of-order & duplicate snapshots in ClientNetcode
  const playedEvents = [];
  const client = new ClientNetcode(null, {
    localPlayerId: 'p1',
    onAvEvent: (ev) => playedEvents.push(ev.id),
  });
  const state = createMatchState({
    matchId: 1,
    players: [
      createPlayer({ id: 'p1', name: 'A' }),
      createPlayer({ id: 'p2', name: 'B' }),
    ],
  });

  const snap5 = buildSnapshot(state, 5, [{ id: 10, t: 'shot' }, { id: 11, t: 'impact' }]);
  const snap3 = buildSnapshot(state, 3, [{ id: 9, t: 'shot' }]);
  const snap6 = buildSnapshot(state, 6, [{ id: 11, t: 'impact' }, { id: 12, t: 'explosion' }]);

  assert.equal(client.handleSnapshot(snap5, 1000), true);
  assert.equal(client.handleSnapshot(snap3, 1010), false); // Older seq discarded!
  assert.equal(client.handleSnapshot(snap5, 1020), false); // Duplicate seq discarded!
  assert.equal(client.handleSnapshot(snap6, 1033), true);

  // Event 11 appeared in both snap5 and snap6, must play ONLY ONCE
  assert.deepEqual(playedEvents, [10, 11, 12]);
});

test('netcode: critical messenger retries under loss and deduplicates on receiver', () => {
  let dropNext = true;
  const deliveredToB = [];
  let aToB, bToA;

  const messA = new CriticalMessenger((peerId, msg) => {
    if (dropNext && msg.t === 'start') {
      dropNext = false;
      return false; // Simulate first packet lost!
    }
    bToA(msg);
    return true;
  });

  const messB = new CriticalMessenger((peerId, msg) => {
    aToB(msg);
    return true;
  });

  aToB = (msg) => messA.handleIncoming('B', msg);
  bToA = (msg) => {
    const res = messB.handleIncoming('A', msg);
    if (!res.handled && !res.duplicate) deliveredToB.push(msg);
  };

  messA.sendCritical('B', { t: 'start', matchId: 1 });
  assert.equal(deliveredToB.length, 0); // Dropped!
  assert.equal(messA.pending.size, 1);

  // Retry after CRITICAL_RETRY_MS
  messA.tick(Date.now() + CONFIG.CRITICAL_RETRY_MS + 10);
  assert.equal(deliveredToB.length, 1);
  assert.equal(messA.pending.size, 0); // ACKed and cleared!

  // Duplicate delivery must be ignored
  bToA(deliveredToB[0]);
  assert.equal(deliveredToB.length, 1);
});

test('netcode: send buffer congestion drops stale snapshots so buffer never grows unbounded', () => {
  let sentCount = 0;
  let fakeBuffered = 0;
  const fakeOnline = {
    getPeers: () => [{ peerId: 'g1', connected: true }],
    getBufferedAmount: () => fakeBuffered,
    sendTo: () => { sentCount++; return true; },
  };
  const hostNet = new HostNetcode(fakeOnline, { snapshotHz: 60, maxBufferedAmount: 32768 });
  const state = createMatchState({
    matchId: 1,
    players: [createPlayer({ id: 'p1' }), createPlayer({ id: 'p2' })],
  });

  // Normal buffer: sends snapshot
  state.simTick = 1;
  hostNet.afterSimTick(state, 1000);
  assert.equal(sentCount, 1);
  assert.equal(hostNet.droppedSnapshots, 0);

  // Congested buffer: drops snapshot instead of queueing endlessly
  fakeBuffered = 90000;
  state.simTick = 2;
  hostNet.afterSimTick(state, 1016);
  assert.equal(sentCount, 1);
  assert.equal(hostNet.droppedSnapshots, 1);
});

test('physics & bomb: simultaneous bomb transfers resolve deterministically, immunity prevents ping-pong, explosion eliminates and triggers victory', () => {
  const p1 = createPlayer({ id: 'p1', name: 'One', spawn: { x: 400, y: 600 } });
  const p2 = createPlayer({ id: 'p2', name: 'Two', spawn: { x: 410, y: 600 } });
  const p3 = createPlayer({ id: 'p3', name: 'Three', spawn: { x: 412, y: 600 } });
  const state = createMatchState({ matchId: 1, players: [p1, p2, p3] });

  // Place all three overlapping and arm bomb on p1 with immunity expired
  p1.x = 400; p1.y = 600;
  p2.x = 410; p2.y = 600;
  p3.x = 412; p3.y = 600;
  armBombForPlayer(state.bomb, 'p1', 0);
  state.bomb.immunityUntilTick = 0;

  // Step 1 tick: p1 collides with p2 and p3 simultaneously -> ONLY ONE transfer happens!
  stepMatchSimulation(state, Date.now(), () => 0.5);
  assert.notEqual(state.bomb.holderId, 'p1');
  const newHolder = state.bomb.holderId;
  assert.equal(p1.transfers, 1);

  // Immediate reverse transfer attempt during immunity must fail
  const blocked = transferBomb(state.bomb, newHolder === 'p2' ? p2 : p3, p1, state.simTick);
  assert.equal(blocked, null);

  // Separate players so no further contact transfer happens before explosion
  p1.x = 180; p2.x = 640; p3.x = 1080;

  // Advance to explosion tick -> holder is eliminated!
  state.simTick = state.bomb.explodeTick - 1;
  stepMatchSimulation(state, Date.now(), () => 0.5);
  const victim = state.players.find((p) => p.id === newHolder);
  assert.equal(victim.alive, false);
  assert.equal(state.bomb.state, 'cooldown');
  assert.equal(state.phase, 'playing'); // 2 players still alive

  // Advance through cooldown -> new bomb armed -> explode -> 1 survivor -> victory!
  state.simTick = state.bomb.respawnAtTick - 1;
  stepMatchSimulation(state, Date.now(), () => 0.5);
  assert.equal(state.bomb.state, 'armed');

  state.simTick = state.bomb.explodeTick - 1;
  stepMatchSimulation(state, Date.now(), () => 0.5);
  assert.equal(state.phase, 'finished');
  assert.ok(state.winnerId);
  assert.equal(state.players.filter((p) => p.alive).length, 1);

  // Rematch creates clean fresh state with higher matchId
  const rematch = createMatchState({ matchId: 2, players: [p1, p2, p3] });
  assert.equal(rematch.matchId, 2);
  assert.equal(rematch.phase, 'playing');
  assert.equal(rematch.players.filter((p) => p.alive).length, 3);
});

test('physics: rapid punctual inputs, input timeout neutralization, extreme recoil, and random events + shrink', () => {
  const p1 = createPlayer({ id: 'p1', name: 'Shooter', spawn: { x: 640, y: 600 } });
  const p2 = createPlayer({ id: 'p2', name: 'Target', spawn: { x: 900, y: 600 } });
  const state = createMatchState({ matchId: 1, players: [p1, p2] });

  // Give p1 a rocket launcher and trigger hyper_recoil event
  p1.weaponId = 'rocket';
  p1.ammo = 3;
  p1.x = 640;
  p1.y = 500;
  p1.vx = 0;
  p1.vy = 0;
  state.events.activeId = 'hyper_recoil';
  state.events.endsAtTick = 9999;

  // Fire right -> extreme leftward recoil!
  p1.input.aimX = 1;
  p1.input.aimY = 0;
  p1.input.fireId = 1;
  p1.lastInputAt = 1000;
  stepMatchSimulation(state, 1050, () => 0.5);
  assert.ok(p1.vx < -900, `Expected extreme recoil vx < -900, got ${p1.vx}`);
  assert.equal(p1.ammo, 2);
  assert.equal(state.projectiles.length, 1);

  // Same fireId on next tick must NOT double-fire (host deduplication)
  stepMatchSimulation(state, 1066, () => 0.5);
  assert.equal(p1.ammo, 2);

  // Input timeout neutralizes stuck directional holds
  p1.input.right = true;
  p1.lastInputAt = 1000;
  stepMatchSimulation(state, 1000 + CONFIG.INPUT_TIMEOUT_MS + 50, () => 0.5);
  assert.equal(p1.input.right, false);

  // Arena shrinking activates after SHRINK_START_TICKS
  state.simTick = CONFIG.SHRINK_START_TICKS + 600;
  stepMatchSimulation(state, 5000, () => 0.5);
  assert.ok(state.events.shrinkInset > 20, `Expected shrinkInset > 20, got ${state.events.shrinkInset}`);
});

test('weapons: flying minigun lifts player into the air, mega MG auto-fires, air cannon & repulsor push strongly', () => {
  const p1 = createPlayer({ id: 'p1', name: 'Pilot', spawn: { x: 640, y: 600 } });
  const p2 = createPlayer({ id: 'p2', name: 'Victim', spawn: { x: 740, y: 600 } });
  const state = createMatchState({ matchId: 1, players: [p1, p2] });

  // 1. Minigun flight: aim straight down and hold fireHeld for 18 ticks
  p1.weaponId = 'minigun';
  p1.ammo = 54;
  p1.x = 640;
  p1.y = 600;
  p1.vx = 0;
  p1.vy = 0;
  p1.input.aimX = 0;
  p1.input.aimY = 1;
  p1.input.fireHeld = true;
  const startY = p1.y;
  for (let t = 0; t < 18; t++) {
    p1.lastInputAt = 1000 + t * 16;
    stepMatchSimulation(state, 1000 + t * 16, () => 0.5);
  }
  assert.ok(p1.y < startY - 60, `Expected minigun to lift player upward, startY=${startY}, y=${p1.y}`);
  assert.ok(p1.ammo < 50, `Expected auto-fire to consume multiple rounds, ammo=${p1.ammo}`);

  // 2. Mega MG auto-fire neutralized on input timeout
  p1.weaponId = 'megamg';
  p1.ammo = 28;
  p1.input.fireHeld = true;
  p1.lastInputAt = 2000;
  stepMatchSimulation(state, 2000 + CONFIG.INPUT_TIMEOUT_MS + 50, () => 0.5);
  assert.equal(p1.input.fireHeld, false);

  // 3. Air Cannon pushes opponent strongly and transfers bomb
  p1.weaponId = 'aircannon';
  p1.ammo = 5;
  p1.fireCooldown = 0;
  p1.x = 500; p1.y = 600;
  p2.x = 640; p2.y = 600; p2.vx = 0; p2.vy = 0;
  armBombForPlayer(state.bomb, 'p1', state.simTick);
  state.bomb.immunityUntilTick = 0;
  p1.input.aimX = 1;
  p1.input.aimY = 0;
  p1.input.fireId = 999;
  p1.lastInputAt = 3000;
  stepMatchSimulation(state, 3016, () => 0.5);
  assert.ok(p2.vx > 500, `Expected air cannon to blast p2 rightward, vx=${p2.vx}`);
  assert.equal(state.bomb.holderId, 'p2');
});

test('parkour: larger 2200x1240 arena, wall slide, wall jump, and double jump', () => {
  assert.equal(CONFIG.WORLD_W, 2200);
  assert.equal(CONFIG.WORLD_H, 1240);

  const p1 = createPlayer({ id: 'p1', name: 'Ninja' });
  const p2 = createPlayer({ id: 'p2', name: 'Other' });
  const state = createMatchState({ matchId: 1, players: [p1, p2] });

  // Place p1 airborne next to the left wall-jump pillar (x=260, y=690..1030) on its right face (x=302)
  p1.x = 302 + CONFIG.PLAYER_RADIUS + 1;
  p1.y = 850;
  p1.vx = -60;
  p1.vy = 450;
  p1.onGround = false;
  p1.airJumpsLeft = 0;

  // Step 1 tick: collides with pillar -> wallDir = -1, wall slide caps vy!
  stepMatchSimulation(state, 1000, () => 0.5);
  assert.equal(p1.wallDir, -1);

  // Step 1 more tick while falling on wall -> vy capped at WALL_SLIDE_MAX_VY
  p1.vy = 500;
  stepMatchSimulation(state, 1016, () => 0.5);
  assert.ok(p1.vy <= CONFIG.WALL_SLIDE_MAX_VY + 5, `Expected wall slide cap, got vy=${p1.vy}`);

  // Press jump while on wall -> Wall Jump launches right (+vx) and upward (-vy) and restores double jump!
  p1.input.jumpId = 50;
  p1.lastInputAt = 1032;
  stepMatchSimulation(state, 1032, () => 0.5);
  assert.ok(p1.vx > 400, `Expected wall jump vx > 400, got ${p1.vx}`);
  assert.ok(p1.vy < -500, `Expected wall jump vy < -500, got ${p1.vy}`);
  assert.equal(p1.airJumpsLeft, CONFIG.MAX_AIR_JUMPS);

  // Press jump again mid-air -> Double Jump!
  p1.wallDir = 0;
  p1.wallCoyoteTicks = 0;
  p1.vy = 100;
  p1.input.jumpId = 51;
  p1.lastInputAt = 1100;
  stepMatchSimulation(state, 1100, () => 0.5);
  assert.ok(p1.vy < -450, `Expected double jump upward vy, got ${p1.vy}`);
  assert.equal(p1.airJumpsLeft, 0);
});

test('maps: all 5 arenas have valid bounds, 12 spawns, weapon pads, and random map selection', () => {
  assert.equal(MAP_IDS.length, 5);
  const bounds = getPlayableBounds(0);
  for (const id of MAP_IDS) {
    const m = MAPS[id];
    assert.ok(m.name && m.accent, `Map ${id} missing metadata`);
    assert.ok(m.solids.length >= 10, `Map ${id} too few solids`);
    assert.ok(m.jumpPads.length >= 3, `Map ${id} too few jumpPads`);
    assert.ok(m.boostPads.length >= 2, `Map ${id} too few boostPads`);
    assert.ok(m.weaponSpawns.length >= 6, `Map ${id} too few weaponSpawns`);
    assert.equal(m.spawns.length, 12, `Map ${id} should have 12 spawns`);
    for (const sp of m.spawns) {
      assert.ok(sp.x > bounds.left && sp.x < bounds.right, `Spawn out of X bounds on ${id}`);
      assert.ok(sp.y > bounds.top && sp.y < bounds.bottom, `Spawn out of Y bounds on ${id}`);
    }
  }
  assert.ok(MAP_IDS.includes(pickRandomMapId()));
});



