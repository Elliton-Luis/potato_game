// HOT POTATO — Authoritative 60Hz Fixed-Step Simulation & Shared Player Physics
import { CONFIG } from './config.js';
import { getMap, getPlayableBounds } from './maps.js';
import { createEmptyInput } from './player.js';
import {
  getWeaponDef,
  pickRandomWeaponId,
  createDroppedWeapon,
  createProjectile,
  enforceEntityLimits,
} from './weapons.js';
import {
  createBombState,
  armBombForPlayer,
  transferBomb,
  scheduleNextBomb,
} from './bomb.js';
import {
  createEventState,
  getActiveEventModifiers,
  stepEvents,
} from './events.js';

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function clampSpeed(p) {
  const spd = Math.hypot(p.vx, p.vy);
  if (spd > CONFIG.MAX_SPEED) {
    const s = CONFIG.MAX_SPEED / spd;
    p.vx *= s;
    p.vy *= s;
  }
}

export function createMatchState({ matchId = 1, mapId = 'factory', players = [] } = {}) {
  const map = getMap(mapId);
  const state = {
    matchId,
    mapId: map.id,
    phase: 'playing', // 'lobby' | 'playing' | 'finished'
    simTick: 0,
    winnerId: null,
    players: players,
    projectiles: [],
    droppedWeapons: [],
    bomb: createBombState(),
    events: createEventState(),
    nextEntityId: 1,
    nextEventId: 1,
    nextWeaponSpawnTick: 60,
    pendingEvents: [], // Audio/visual events generated on this tick
    pendingCritical: [], // Critical state notifications (bomb_xfer, result, etc.)
  };

  // Place players on spawns
  players.forEach((p, idx) => {
    const sp = map.spawns[idx % map.spawns.length];
    p.x = sp.x;
    p.y = sp.y;
    p.vx = 0;
    p.vy = 0;
    p.alive = true;
    p.weaponId = null;
    p.ammo = 0;
    p.dashTicks = 0;
    p.dashCooldown = 0;
    p.shoveCooldown = 0;
    p.fireCooldown = 0;
    p.transfers = 0;
    p.eliminations = 0;
    p.survivedTicks = 0;
  });

  // Spawn 4 starter weapons spread across the larger arena
  spawnWeaponOnPad(state, map, 0);
  spawnWeaponOnPad(state, map, 1);
  spawnWeaponOnPad(state, map, 2);
  spawnWeaponOnPad(state, map, 5);

  // Assign initial bomb if >= 2 alive players
  const alive = players.filter((p) => p.alive);
  if (alive.length >= 1) {
    const first = alive[Math.floor(Math.random() * alive.length)];
    armBombForPlayer(state.bomb, first.id, 0);
  }

  return state;
}

function emitAvEvent(state, type, data = {}) {
  const ev = {
    id: state.nextEventId++,
    t: type,
    tk: state.simTick,
    ...data,
  };
  state.pendingEvents.push(ev);
  return ev;
}

function spawnWeaponOnPad(state, map, padIndex = -1, rng = Math.random) {
  if (state.droppedWeapons.length >= CONFIG.MAX_DROPPED_WEAPONS) return;
  const pads = map.weaponSpawns;
  if (!pads || !pads.length) return;

  let pad;
  if (padIndex >= 0 && padIndex < pads.length) {
    pad = pads[padIndex];
  } else {
    // Pick a pad without a nearby weapon
    const free = pads.filter(
      (pt) => !state.droppedWeapons.some((w) => Math.hypot(w.x - pt.x, w.y - pt.y) < 48)
    );
    const pool = free.length ? free : pads;
    pad = pool[Math.floor(rng() * pool.length)];
  }

  const weaponId = pickRandomWeaponId(rng);
  state.droppedWeapons.push(
    createDroppedWeapon({
      id: state.nextEntityId++,
      weaponId,
      x: pad.x,
      y: pad.y,
    })
  );
}

/**
 * Shared single-player movement & map collision step.
 * Used BOTH by authoritative host simulation AND by client-side prediction!
 */
export function stepSinglePlayerPhysics(p, input, map, eventState, isBombHolder = false, onAction = null) {
  const dt = CONFIG.FIXED_DT;
  const r = CONFIG.PLAYER_RADIUS;
  const mods = getActiveEventModifiers(eventState);
  const speedMult = mods.speedMult * (isBombHolder ? CONFIG.BOMB_HOLDER_SPEED_MULT : 1);
  const gravity = CONFIG.GRAVITY * mods.gravityMult;

  // Update aim & facing
  if (Number.isFinite(input.aimX) && Number.isFinite(input.aimY)) {
    p.aimX = input.aimX;
    p.aimY = input.aimY;
    if (Math.abs(p.aimX) > 0.1) {
      p.facing = p.aimX >= 0 ? 1 : -1;
    }
  }

  // Decrement timers
  if (p.coyoteTicks > 0) p.coyoteTicks--;
  if (p.jumpBufferTicks > 0) p.jumpBufferTicks--;
  if (p.wallCoyoteTicks > 0) p.wallCoyoteTicks--;
  if (p.dashCooldown > 0) p.dashCooldown--;
  if (p.shoveCooldown > 0) p.shoveCooldown--;
  if (p.shoveFlashTicks > 0) p.shoveFlashTicks--;
  if (p.fireCooldown > 0) p.fireCooldown--;
  if (p.dropThroughTicks > 0) p.dropThroughTicks--;

  // Check new punctual actions (deduplicated via action IDs)
  const wantJump = input.jumpId > 0 && input.jumpId !== p.processedActions.jumpId;
  if (wantJump) {
    p.processedActions.jumpId = input.jumpId;
    if (input.down && p.onGround) {
      p.dropThroughTicks = 12;
      p.onGround = false;
      p.y += 4;
    } else {
      p.jumpBufferTicks = CONFIG.JUMP_BUFFER_TICKS;
    }
  }

  const wantDash = input.dashId > 0 && input.dashId !== p.processedActions.dashId;
  if (wantDash) {
    p.processedActions.dashId = input.dashId;
    if (p.dashCooldown === 0 && p.dashTicks === 0) {
      let dx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      let dy = (input.down ? 1 : 0) - (input.up ? 1 : 0);
      if (dx === 0 && dy === 0) {
        dx = p.aimX;
        dy = p.aimY * 0.6;
      }
      const len = Math.hypot(dx, dy) || 1;
      p.dashDirX = dx / len;
      p.dashDirY = dy / len;
      p.dashTicks = CONFIG.DASH_DURATION_TICKS;
      p.dashCooldown = CONFIG.DASH_COOLDOWN_TICKS;
      p.vx = p.dashDirX * CONFIG.DASH_SPEED * speedMult;
      p.vy = p.dashDirY * CONFIG.DASH_SPEED * 0.85;
      if (onAction) onAction('dash', p);
    }
  }

  // Horizontal movement (unless currently in active dash burst)
  const moveDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  if (p.dashTicks > 0) {
    p.dashTicks--;
    p.vx = p.dashDirX * CONFIG.DASH_SPEED * speedMult;
    p.vy = p.dashDirY * CONFIG.DASH_SPEED * 0.72;
  } else {
    const accel = p.onGround ? CONFIG.MOVE_ACCEL : CONFIG.AIR_ACCEL;
    const maxRun = CONFIG.MAX_RUN_SPEED * speedMult;
    if (moveDir !== 0) {
      // Allow preserving high knockback/recoil speed if moving same direction
      const targetVx = moveDir * maxRun;
      if (
        (moveDir > 0 && p.vx < targetVx) ||
        (moveDir < 0 && p.vx > targetVx)
      ) {
        p.vx += moveDir * accel * dt;
        if (moveDir > 0 && p.vx > targetVx) p.vx = targetVx;
        if (moveDir < 0 && p.vx < targetVx) p.vx = targetVx;
      }
    } else {
      const drag = p.onGround ? CONFIG.GROUND_FRICTION : CONFIG.AIR_DRAG;
      p.vx -= p.vx * Math.min(1, drag * dt);
      if (Math.abs(p.vx) < 4) p.vx = 0;
    }

    // Gravity + wall slide + fast fall
    p.vy += gravity * dt;
    if (!p.onGround && p.wallDir !== 0 && p.vy > CONFIG.WALL_SLIDE_MAX_VY && !input.down) {
      // Smooth wall slide!
      p.vy = CONFIG.WALL_SLIDE_MAX_VY;
    } else if (input.down && !p.onGround && p.vy > 0) {
      p.vy += CONFIG.FAST_FALL_ACCEL * dt;
    }
  }

  // Execute buffered jump: Ground Jump -> Wall Jump -> Double Jump!
  if (p.jumpBufferTicks > 0) {
    if (p.onGround || p.coyoteTicks > 0) {
      p.vy = CONFIG.JUMP_VEL;
      p.onGround = false;
      p.coyoteTicks = 0;
      p.jumpBufferTicks = 0;
    } else if (p.wallDir !== 0 || p.wallCoyoteTicks > 0) {
      // Crisp Wall Jump away from the wall!
      const wDir = p.wallDir !== 0 ? p.wallDir : p.lastWallDir;
      p.vx = -wDir * CONFIG.WALL_JUMP_VX;
      p.vy = CONFIG.WALL_JUMP_VY;
      p.facing = -wDir || p.facing;
      p.wallDir = 0;
      p.wallCoyoteTicks = 0;
      p.jumpBufferTicks = 0;
      p.airJumpsLeft = CONFIG.MAX_AIR_JUMPS; // Wall jump refreshes double jump!
      if (onAction) onAction('wall_jump', p);
    } else if ((p.airJumpsLeft || 0) > 0) {
      // Air Double Jump!
      p.vy = CONFIG.DOUBLE_JUMP_VEL;
      p.airJumpsLeft -= 1;
      p.jumpBufferTicks = 0;
      if (onAction) onAction('double_jump', p);
    }
  }

  clampSpeed(p);

  const prevY = p.y;
  p.x += p.vx * dt;
  p.y += p.vy * dt;

  // Resolve solid & one-way platform collisions
  const wasOnGround = p.onGround;
  p.onGround = false;
  p.wallDir = 0;

  for (let i = 0; i < map.solids.length; i++) {
    const s = map.solids[i];
    if (s.oneWay) {
      if (p.dropThroughTicks > 0) continue;
      if (p.vy >= 0 && prevY + r <= s.y + 8 && p.y + r >= s.y) {
        if (p.x + r * 0.75 > s.x && p.x - r * 0.75 < s.x + s.w) {
          p.y = s.y - r;
          p.vy = 0;
          p.onGround = true;
        }
      }
      continue;
    }

    // AABB vs Circle
    const closestX = clamp(p.x, s.x, s.x + s.w);
    const closestY = clamp(p.y, s.y, s.y + s.h);
    const dx = p.x - closestX;
    const dy = p.y - closestY;
    const distSq = dx * dx + dy * dy;

    if (distSq < r * r) {
      const overlapLeft = p.x + r - s.x;
      const overlapRight = s.x + s.w - (p.x - r);
      const overlapTop = p.y + r - s.y;
      const overlapBottom = s.y + s.h - (p.y - r);
      const minOverlap = Math.min(overlapLeft, overlapRight, overlapTop, overlapBottom);

      if (minOverlap === overlapTop && p.vy >= 0) {
        p.y = s.y - r;
        p.vy = 0;
        p.onGround = true;
      } else if (minOverlap === overlapBottom && p.vy < 0) {
        p.y = s.y + s.h + r;
        p.vy = 0;
      } else if (minOverlap === overlapLeft) {
        p.x = s.x - r;
        p.vx = Math.min(0, -p.vx * 0.2);
        if (!p.onGround) {
          p.wallDir = 1; // Wall is to our right
          p.lastWallDir = 1;
          p.wallCoyoteTicks = CONFIG.WALL_COYOTE_TICKS;
        }
      } else {
        p.x = s.x + s.w + r;
        p.vx = Math.max(0, -p.vx * 0.2);
        if (!p.onGround) {
          p.wallDir = -1; // Wall is to our left
          p.lastWallDir = -1;
          p.wallCoyoteTicks = CONFIG.WALL_COYOTE_TICKS;
        }
      }
    }
  }

  // Also detect wall-adjacency within 4px so holding toward or slightly off a wall allows reliable wall-jump!
  if (!p.onGround && p.wallDir === 0) {
    for (let i = 0; i < map.solids.length; i++) {
      const s = map.solids[i];
      if (s.oneWay || s.h < 40) continue;
      if (p.y + r * 0.6 > s.y && p.y - r * 0.6 < s.y + s.h) {
        if (Math.abs((p.x + r) - s.x) <= 4) {
          p.wallDir = 1;
          p.lastWallDir = 1;
          p.wallCoyoteTicks = CONFIG.WALL_COYOTE_TICKS;
          break;
        }
        if (Math.abs((p.x - r) - (s.x + s.w)) <= 4) {
          p.wallDir = -1;
          p.lastWallDir = -1;
          p.wallCoyoteTicks = CONFIG.WALL_COYOTE_TICKS;
          break;
        }
      }
    }
  }

  if (p.onGround) {
    p.coyoteTicks = CONFIG.COYOTE_TICKS;
    p.airJumpsLeft = CONFIG.MAX_AIR_JUMPS;
    p.wallDir = 0;
  } else if (wasOnGround && p.vy >= 0) {
    p.coyoteTicks = CONFIG.COYOTE_TICKS;
  }

  // Jump pads
  if (map.jumpPads) {
    for (let i = 0; i < map.jumpPads.length; i++) {
      const jp = map.jumpPads[i];
      if (
        p.x + r > jp.x &&
        p.x - r < jp.x + jp.w &&
        p.y + r >= jp.y &&
        p.y - r <= jp.y + jp.h + 6 &&
        p.vy >= -80
      ) {
        p.vy = jp.vy;
        p.onGround = false;
        p.coyoteTicks = 0;
        p.airJumpsLeft = CONFIG.MAX_AIR_JUMPS;
        if (onAction) onAction('jump_pad', p);
      }
    }
  }

  // Horizontal turbo boost pads!
  if (map.boostPads) {
    for (let i = 0; i < map.boostPads.length; i++) {
      const bp = map.boostPads[i];
      if (
        p.x + r > bp.x &&
        p.x - r < bp.x + bp.w &&
        p.y + r >= bp.y - 2 &&
        p.y - r <= bp.y + bp.h + 6
      ) {
        p.vx = bp.vx;
        p.vy = Math.min(p.vy, -140);
        if (onAction && Math.abs(p.vx) > 500) onAction('dash', p);
      }
    }
  }

  // Shrinking acid walls bounce players strongly inward!
  const bounds = getPlayableBounds(eventState ? eventState.shrinkInset : 0);
  if (p.x - r < bounds.left) {
    p.x = bounds.left + r;
    p.vx = Math.max(460, Math.abs(p.vx) * 0.9);
    p.vy = Math.min(p.vy, -240);
  } else if (p.x + r > bounds.right) {
    p.x = bounds.right - r;
    p.vx = -Math.max(460, Math.abs(p.vx) * 0.9);
    p.vy = Math.min(p.vy, -240);
  }
  if (p.y - r < bounds.top) {
    p.y = bounds.top + r;
    p.vy = Math.max(0, p.vy);
  }
  if (p.y + r > bounds.bottom) {
    p.y = bounds.bottom - r;
    p.vy = 0;
    p.onGround = true;
  }
}

/**
 * Simple AI bot controller for solo training or filling rooms.
 */
function updateBotInput(state, bot) {
  const inp = createEmptyInput();
  const isHolder = state.bomb.state === 'armed' && state.bomb.holderId === bot.id;
  const aliveOthers = state.players.filter((p) => p.alive && p.id !== bot.id);
  if (!aliveOthers.length) {
    bot.input = inp;
    return;
  }

  // Pick nearest other player (or bomb holder if we don't have the bomb)
  let target = aliveOthers[0];
  let bestDist = Infinity;
  for (const other of aliveOthers) {
    const d = Math.hypot(other.x - bot.x, other.y - bot.y);
    if (!isHolder && state.bomb.holderId === other.id) {
      target = other;
      bestDist = d;
      break;
    }
    if (d < bestDist) {
      bestDist = d;
      target = other;
    }
  }

  const dx = target.x - bot.x;
  const dy = target.y - bot.y;
  const dist = Math.hypot(dx, dy) || 1;
  inp.aimX = dx / dist;
  inp.aimY = dy / dist;

  if (isHolder) {
    // Chase target aggressively!
    inp.right = dx > 16;
    inp.left = dx < -16;
    if ((dy < -60 || Math.abs(bot.vx) < 15) && bot.onGround && state.simTick % 24 === 0) {
      inp.jumpId = state.simTick;
    }
    if (dist < 220 && bot.dashCooldown === 0 && state.simTick % 15 === 0) {
      inp.dashId = state.simTick;
    }
    if (dist < CONFIG.SHOVE_RANGE + 14 && bot.shoveCooldown === 0) {
      inp.shoveId = state.simTick;
    }
  } else {
    // Flee from bomb holder!
    const bounds = getPlayableBounds(state.events.shrinkInset);
    if (bot.x < bounds.left + 90) {
      inp.right = true;
    } else if (bot.x > bounds.right - 90) {
      inp.left = true;
    } else {
      inp.right = dx < 0;
      inp.left = dx > 0;
    }
    if (bot.onGround && (dist < 180 || state.simTick % 55 === 0)) {
      inp.jumpId = state.simTick;
    }
    if (dist < 130 && bot.dashCooldown === 0) {
      inp.dashId = state.simTick;
    }
    if (bot.weaponId && dist < 440 && bot.fireCooldown === 0 && state.simTick % 12 === 0) {
      inp.fireId = state.simTick;
      inp.fireHeld = true;
    }
  }

  bot.input = inp;
}

/**
 * Execute one authoritative 60Hz simulation tick on the host.
 */
export function stepMatchSimulation(state, nowMs = Date.now(), rng = Math.random) {
  state.pendingEvents = [];
  state.pendingCritical = [];

  if (state.phase !== 'playing') return state;

  state.simTick += 1;
  const map = getMap(state.mapId);
  const mods = getActiveEventModifiers(state.events);

  // 1. Step random events & arena shrinking
  const triggeredEvent = stepEvents(state.events, state.simTick, rng);
  if (triggeredEvent) {
    emitAvEvent(state, 'global_event', {
      eventId: triggeredEvent.id,
      label: triggeredEvent.label,
      color: triggeredEvent.color,
    });
  }

  // 2. Spawn weapons periodically (faster during weapon_rain)
  if (state.simTick >= state.nextWeaponSpawnTick) {
    spawnWeaponOnPad(state, map, -1, rng);
    const interval = state.events.activeId === 'weapon_rain' ? 75 : 270;
    state.nextWeaponSpawnTick = state.simTick + interval;
  }

  // 3. Step each alive player
  for (let i = 0; i < state.players.length; i++) {
    const p = state.players[i];
    if (!p.alive) continue;
    p.survivedTicks += 1;

    if (p.isBot) {
      updateBotInput(state, p);
    } else if (p.disconnected) {
      // Neutralize inputs immediately on disconnect
      p.input = createEmptyInput();
    } else if (p.lastInputAt > 0 && nowMs - p.lastInputAt > CONFIG.INPUT_TIMEOUT_MS) {
      // Input timeout: neutralize directional holds to prevent stuck movement/shooting
      p.input.left = false;
      p.input.right = false;
      p.input.up = false;
      p.input.down = false;
      p.input.fireHeld = false;
    }

    const isHolder = state.bomb.state === 'armed' && state.bomb.holderId === p.id;
    stepSinglePlayerPhysics(p, p.input, map, state.events, isHolder, (act, pl) => {
      if (act === 'dash') emitAvEvent(state, 'dash', { x: Math.round(pl.x), y: Math.round(pl.y), p: pl.id });
      if (act === 'jump_pad') emitAvEvent(state, 'jump_pad', { x: Math.round(pl.x), y: Math.round(pl.y), p: pl.id });
      if (act === 'wall_jump') emitAvEvent(state, 'wall_jump', { x: Math.round(pl.x), y: Math.round(pl.y), p: pl.id });
      if (act === 'double_jump') emitAvEvent(state, 'double_jump', { x: Math.round(pl.x), y: Math.round(pl.y), p: pl.id });
    });

    // Handle punctual combat actions (shove, pickup, throw, fire)
    handlePlayerCombatActions(state, p, mods, rng);
  }

  // 4. Player-vs-player body collisions & bomb transfer
  resolvePlayerCollisions(state);

  // 5. Step dropped/thrown weapons
  stepDroppedWeapons(state, map);

  // 6. Step projectiles
  stepProjectiles(state, map);

  // 7. Enforce low-end PC entity limits
  enforceEntityLimits(state);

  // 8. Step bomb timer, explosions & win condition
  stepBombAndWinCondition(state, rng);

  return state;
}

function handlePlayerCombatActions(state, p, mods, rng) {
  const inp = p.input;

  // Shove (empurrão corporal)
  if (inp.shoveId > 0 && inp.shoveId !== p.processedActions.shoveId) {
    p.processedActions.shoveId = inp.shoveId;
    if (p.shoveCooldown === 0) {
      p.shoveCooldown = CONFIG.SHOVE_COOLDOWN_TICKS;
      p.shoveFlashTicks = 8;
      emitAvEvent(state, 'shove', { x: Math.round(p.x), y: Math.round(p.y), p: p.id });

      // Apply shove impulse to nearby opponents + transfer bomb if holder
      let closestTarget = null;
      let closestDist = CONFIG.SHOVE_RANGE + CONFIG.PLAYER_RADIUS;
      for (const other of state.players) {
        if (!other.alive || other.id === p.id) continue;
        const dx = other.x - p.x;
        const dy = other.y - p.y;
        const dist = Math.hypot(dx, dy);
        if (dist <= CONFIG.SHOVE_RANGE + CONFIG.PLAYER_RADIUS) {
          const nx = dist > 1 ? dx / dist : p.aimX;
          const ny = dist > 1 ? dy / dist : p.aimY;
          other.vx += nx * CONFIG.SHOVE_FORCE;
          other.vy += ny * CONFIG.SHOVE_FORCE - 160;
          clampSpeed(other);
          emitAvEvent(state, 'impact', { x: Math.round(other.x), y: Math.round(other.y), power: 2 });
          if (dist < closestDist) {
            closestDist = dist;
            closestTarget = other;
          }
        }
      }
      if (closestTarget) {
        tryBombTransfer(state, p, closestTarget);
      }
    }
  }

  // Pickup weapon (manual press OR auto-pickup when hands are empty)
  const wantPickup = inp.pickupId > 0 && inp.pickupId !== p.processedActions.pickupId;
  if (wantPickup) {
    p.processedActions.pickupId = inp.pickupId;
  }
  if (wantPickup || !p.weaponId) {
    for (let i = state.droppedWeapons.length - 1; i >= 0; i--) {
      const dw = state.droppedWeapons[i];
      if (dw.thrownTicks > 0 && dw.thrownBy === p.id) continue;
      if (dw.thrownTicks > 0 && !wantPickup) continue; // Don't auto-grab a flying weapon
      const d = Math.hypot(dw.x - p.x, dw.y - p.y);
      if (d <= CONFIG.PLAYER_RADIUS + 24) {
        // Swap if already holding one and pressed pickup
        if (p.weaponId && wantPickup) {
          state.droppedWeapons.push(
            createDroppedWeapon({
              id: state.nextEntityId++,
              weaponId: p.weaponId,
              x: p.x,
              y: p.y - 6,
              vx: -p.facing * 120,
              vy: -140,
              ammo: p.ammo,
            })
          );
        }
        p.weaponId = dw.weaponId;
        p.ammo = dw.ammo;
        state.droppedWeapons.splice(i, 1);
        emitAvEvent(state, 'pickup', { x: Math.round(p.x), y: Math.round(p.y), w: p.weaponId, p: p.id });
        break;
      }
    }
  }

  // Throw weapon
  if (inp.throwId > 0 && inp.throwId !== p.processedActions.throwId) {
    p.processedActions.throwId = inp.throwId;
    if (p.weaponId) {
      state.droppedWeapons.push(
        createDroppedWeapon({
          id: state.nextEntityId++,
          weaponId: p.weaponId,
          x: p.x + p.aimX * 22,
          y: p.y + p.aimY * 22,
          vx: p.aimX * 780 + p.vx * 0.25,
          vy: p.aimY * 780 - 110,
          ammo: p.ammo,
          thrownBy: p.id,
          thrownTicks: 38,
        })
      );
      p.weaponId = null;
      p.ammo = 0;
      emitAvEvent(state, 'shove', { x: Math.round(p.x), y: Math.round(p.y), p: p.id });
    }
  }

  // Fire weapon (supports both punctual fireId and continuous fireHeld for auto weapons)
  const defForFire = p.weaponId ? getWeaponDef(p.weaponId) : null;
  const newFireTap = inp.fireId > 0 && inp.fireId !== p.processedActions.fireId;
  if (newFireTap) {
    p.processedActions.fireId = inp.fireId;
  }
  const wantAutoFire = Boolean(defForFire && defForFire.auto && inp.fireHeld);

  if ((newFireTap || wantAutoFire) && defForFire && p.ammo > 0 && p.fireCooldown === 0) {
    const def = defForFire;
    p.fireCooldown = def.cooldownTicks;
    p.ammo -= 1;

    if (def.coneRange) {
      // Instant wide push-wave cone (Canhão de Ar)
      const aimAng = Math.atan2(p.aimY, p.aimX);
      let closestHit = null;
      let closestDist = def.coneRange;

      for (const other of state.players) {
        if (!other.alive || other.id === p.id) continue;
        const dx = other.x - p.x;
        const dy = other.y - p.y;
        const dist = Math.hypot(dx, dy);
        if (dist > def.coneRange + CONFIG.PLAYER_RADIUS) continue;
        const angDiff = Math.abs(Math.atan2(Math.sin(Math.atan2(dy, dx) - aimAng), Math.cos(Math.atan2(dy, dx) - aimAng)));
        if (angDiff <= def.coneHalfAngle || dist < CONFIG.PLAYER_RADIUS * 2.2) {
          const falloff = 1 - Math.min(0.65, dist / (def.coneRange * 1.35));
          const nx = dist > 1 ? dx / dist : p.aimX;
          const ny = dist > 1 ? dy / dist : p.aimY;
          other.vx += nx * def.knockback * falloff;
          other.vy += (ny * def.knockback - 240) * falloff;
          clampSpeed(other);
          emitAvEvent(state, 'impact', { x: Math.round(other.x), y: Math.round(other.y), power: 3 });
          if (dist < closestDist) {
            closestDist = dist;
            closestHit = other;
          }
        }
      }

      // Also deflect incoming projectiles inside the air blast!
      for (const pr of state.projectiles) {
        const dx = pr.x - p.x;
        const dy = pr.y - p.y;
        const dist = Math.hypot(dx, dy);
        if (dist <= def.coneRange) {
          const angDiff = Math.abs(Math.atan2(Math.sin(Math.atan2(dy, dx) - aimAng), Math.cos(Math.atan2(dy, dx) - aimAng)));
          if (angDiff <= def.coneHalfAngle) {
            const spd = Math.hypot(pr.vx, pr.vy) || 600;
            pr.vx = p.aimX * spd * 1.15;
            pr.vy = p.aimY * spd * 1.15;
            pr.ownerId = p.id;
          }
        }
      }

      if (closestHit && def.transfersBomb && state.bomb.holderId === p.id) {
        tryBombTransfer(state, p, closestHit);
      }
    } else {
      const baseAngle = Math.atan2(p.aimY, p.aimX);
      for (let k = 0; k < def.pellets; k++) {
        const offset =
          def.pellets === 1
            ? (rng() - 0.5) * def.spreadRad
            : ((k / (def.pellets - 1)) - 0.5) * def.spreadRad + (rng() - 0.5) * 0.05;
        const ang = baseAngle + offset;
        const vx = Math.cos(ang) * def.projSpeed;
        const vy = Math.sin(ang) * def.projSpeed;
        state.projectiles.push(
          createProjectile({
            id: state.nextEntityId++,
            ownerId: p.id,
            weaponId: def.id,
            x: p.x + Math.cos(ang) * (CONFIG.PLAYER_RADIUS + 8),
            y: p.y + Math.sin(ang) * (CONFIG.PLAYER_RADIUS + 8),
            vx,
            vy,
            radius: def.projRadius,
            lifeTicks: def.projLifeTicks,
            knockback: def.knockback,
            blastRadius: def.blastRadius,
          })
        );
      }
    }

    // Apply recoil to shooter (amplified by hyper_recoil event — minigun enables full flight!)
    const recoil = def.recoil * mods.recoilMult;
    p.vx -= p.aimX * recoil;
    p.vy -= p.aimY * recoil;
    if (p.vy < -60) p.onGround = false;
    clampSpeed(p);

    emitAvEvent(state, 'shot', {
      x: Math.round(p.x),
      y: Math.round(p.y),
      ax: Math.round(p.aimX * 100) / 100,
      ay: Math.round(p.aimY * 100) / 100,
      w: def.id,
      p: p.id,
    });

    if (p.ammo <= 0) {
      p.weaponId = null;
      p.ammo = 0;
    }
  }
}

function tryBombTransfer(state, fromPlayer, toPlayer) {
  if (!fromPlayer || !toPlayer || !fromPlayer.alive || !toPlayer.alive) return false;
  const xfer = transferBomb(state.bomb, fromPlayer, toPlayer, state.simTick);
  if (!xfer) return false;

  // Give the passer a clean getaway boost away from the new holder so transfers reward skill, not mosh-pits!
  const dx = fromPlayer.x - toPlayer.x;
  const dy = fromPlayer.y - toPlayer.y;
  const dist = Math.hypot(dx, dy) || 1;
  fromPlayer.vx = (dx / dist) * 440;
  fromPlayer.vy = Math.min(fromPlayer.vy, -240);
  clampSpeed(fromPlayer);

  emitAvEvent(state, 'bomb_transfer', {
    from: fromPlayer.id,
    to: toPlayer.id,
    x: Math.round(toPlayer.x),
    y: Math.round(toPlayer.y),
    tid: xfer.transferId,
  });
  state.pendingCritical.push({
    t: 'bomb_xfer',
    ...xfer,
  });
  return true;
}

function resolvePlayerCollisions(state) {
  const minDist = CONFIG.PLAYER_RADIUS * 2;
  const minDistSq = minDist * minDist;

  // Deterministic order by player index
  for (let i = 0; i < state.players.length; i++) {
    const a = state.players[i];
    if (!a.alive) continue;
    for (let j = i + 1; j < state.players.length; j++) {
      const b = state.players[j];
      if (!b.alive) continue;

      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const distSq = dx * dx + dy * dy;
      if (distSq >= minDistSq) continue;

      const dist = Math.sqrt(distSq) || 0.01;
      const nx = dx / dist;
      const ny = dy / dist;
      const overlap = (minDist - dist) * 0.5;

      a.x -= nx * overlap;
      a.y -= ny * overlap;
      b.x += nx * overlap;
      b.y += ny * overlap;

      // Relative velocity along normal -> body shove bounce
      const rvx = b.vx - a.vx;
      const rvy = b.vy - a.vy;
      const relAlongNormal = rvx * nx + rvy * ny;

      if (relAlongNormal < 0) {
        const dashBonus = a.dashTicks > 0 || b.dashTicks > 0 ? 1.45 : 1.05;
        const impulse = -relAlongNormal * 0.85 * dashBonus + 95;
        a.vx -= nx * impulse;
        a.vy -= ny * impulse * 0.65;
        b.vx += nx * impulse;
        b.vy += ny * impulse * 0.65;
        clampSpeed(a);
        clampSpeed(b);
      }

      // Bomb transfer on contact (only one succeeds per immunity window)
      if (state.bomb.state === 'armed') {
        if (state.bomb.holderId === a.id) {
          tryBombTransfer(state, a, b);
        } else if (state.bomb.holderId === b.id) {
          tryBombTransfer(state, b, a);
        }
      }
    }
  }
}

function stepDroppedWeapons(state, map) {
  const dt = CONFIG.FIXED_DT;
  const bounds = getPlayableBounds(state.events.shrinkInset);

  for (let i = state.droppedWeapons.length - 1; i >= 0; i--) {
    const dw = state.droppedWeapons[i];
    if (dw.thrownTicks > 0) dw.thrownTicks--;

    if (Math.abs(dw.vx) > 2 || Math.abs(dw.vy) > 2 || dw.thrownTicks > 0) {
      dw.vy += CONFIG.GRAVITY * 0.7 * dt;
      dw.x += dw.vx * dt;
      dw.y += dw.vy * dt;

      // Hit players if thrown!
      if (dw.thrownTicks > 0) {
        for (const p of state.players) {
          if (!p.alive || p.id === dw.thrownBy) continue;
          if (Math.hypot(p.x - dw.x, p.y - dw.y) < CONFIG.PLAYER_RADIUS + 14) {
            const spd = Math.hypot(dw.vx, dw.vy) || 1;
            p.vx += (dw.vx / spd) * 460;
            p.vy += (dw.vy / spd) * 320 - 140;
            clampSpeed(p);
            dw.vx *= -0.3;
            dw.vy = -180;
            dw.thrownTicks = 0;
            emitAvEvent(state, 'impact', { x: Math.round(p.x), y: Math.round(p.y), power: 2 });
            const thrower = state.players.find((pl) => pl.id === dw.thrownBy);
            if (thrower && state.bomb.holderId === thrower.id) {
              tryBombTransfer(state, thrower, p);
            }
            break;
          }
        }
      }

      // Simple floor/platform rest
      for (const s of map.solids) {
        if (dw.x > s.x && dw.x < s.x + s.w && dw.y + 10 >= s.y && dw.y - 10 <= s.y + 16 && dw.vy >= 0) {
          dw.y = s.y - 10;
          dw.vy = 0;
          dw.vx *= 0.72;
        }
      }
      if (dw.x < bounds.left + 14) {
        dw.x = bounds.left + 14;
        dw.vx = Math.abs(dw.vx) * 0.5;
      } else if (dw.x > bounds.right - 14) {
        dw.x = bounds.right - 14;
        dw.vx = -Math.abs(dw.vx) * 0.5;
      }
    }
  }
}

function stepProjectiles(state, map) {
  const dt = CONFIG.FIXED_DT;
  const bounds = getPlayableBounds(state.events.shrinkInset);

  for (let i = state.projectiles.length - 1; i >= 0; i--) {
    const pr = state.projectiles[i];
    pr.lifeTicks -= 1;
    pr.x += pr.vx * dt;
    pr.y += pr.vy * dt;

    let hit = pr.lifeTicks <= 0;

    // Out of bounds
    if (!hit && (pr.x < bounds.left || pr.x > bounds.right || pr.y < bounds.top || pr.y > bounds.bottom)) {
      hit = true;
    }

    // Solid wall hit (one-way platforms let projectiles pass through for frantic vertical fights)
    if (!hit) {
      for (const s of map.solids) {
        if (s.oneWay) continue;
        if (pr.x + pr.radius > s.x && pr.x - pr.radius < s.x + s.w && pr.y + pr.radius > s.y && pr.y - pr.radius < s.y + s.h) {
          hit = true;
          break;
        }
      }
    }

    // Player hit
    let hitPlayer = null;
    if (!hit) {
      for (const p of state.players) {
        if (!p.alive || p.id === pr.ownerId) continue;
        const dist = Math.hypot(p.x - pr.x, p.y - pr.y);
        if (dist <= CONFIG.PLAYER_RADIUS + pr.radius) {
          hit = true;
          hitPlayer = p;
          break;
        }
      }
    }

    if (hit) {
      if (pr.blastRadius > 0) {
        // Rocket / Repulsor AoE blast!
        const def = getWeaponDef(pr.weaponId);
        let closestBlastVictim = null;
        let closestBlastDist = pr.blastRadius;
        for (const p of state.players) {
          if (!p.alive) continue;
          const dx = p.x - pr.x;
          const dy = p.y - pr.y;
          const dist = Math.hypot(dx, dy);
          if (dist < pr.blastRadius) {
            const falloff = 1 - dist / pr.blastRadius;
            const nx = dist > 1 ? dx / dist : 0;
            const ny = dist > 1 ? dy / dist : -1;
            const mult = p.id === pr.ownerId ? 0.85 : 1.05;
            p.vx += nx * pr.knockback * falloff * mult;
            p.vy += (ny * pr.knockback - 250) * falloff * mult;
            clampSpeed(p);
            if (p.id !== pr.ownerId && dist < closestBlastDist) {
              closestBlastDist = dist;
              closestBlastVictim = p;
            }
          }
        }
        if (closestBlastVictim && def && def.transfersBomb && state.bomb.holderId === pr.ownerId) {
          const owner = state.players.find((pl) => pl.id === pr.ownerId);
          if (owner) tryBombTransfer(state, owner, closestBlastVictim);
        }
        emitAvEvent(state, 'explosion', {
          x: Math.round(pr.x),
          y: Math.round(pr.y),
          radius: pr.blastRadius,
          kind: pr.weaponId === 'repulsor' ? 'repulsor' : 'rocket',
        });
      } else if (hitPlayer) {
        const spd = Math.hypot(pr.vx, pr.vy) || 1;
        hitPlayer.vx += (pr.vx / spd) * pr.knockback;
        hitPlayer.vy += (pr.vy / spd) * pr.knockback * 0.7 - 90;
        clampSpeed(hitPlayer);
        emitAvEvent(state, 'impact', { x: Math.round(pr.x), y: Math.round(pr.y), power: 1 });

        const def = getWeaponDef(pr.weaponId);
        if (def && def.transfersBomb && state.bomb.holderId === pr.ownerId) {
          const owner = state.players.find((pl) => pl.id === pr.ownerId);
          if (owner) tryBombTransfer(state, owner, hitPlayer);
        }
      } else {
        emitAvEvent(state, 'impact', { x: Math.round(pr.x), y: Math.round(pr.y), power: 0 });
      }
      state.projectiles.splice(i, 1);
    }
  }
}

function stepBombAndWinCondition(state, rng) {
  const bomb = state.bomb;

  if (bomb.state === 'armed') {
    const holder = state.players.find((p) => p.id === bomb.holderId);
    if (!holder || !holder.alive) {
      scheduleNextBomb(bomb, state.simTick);
    } else if (state.simTick >= bomb.explodeTick) {
      // BOOM! Eliminate holder and blast everyone nearby
      holder.alive = false;
      holder.weaponId = null;
      holder.ammo = 0;

      if (bomb.lastHolderId) {
        const killer = state.players.find((p) => p.id === bomb.lastHolderId);
        if (killer && killer.id !== holder.id) {
          killer.eliminations = (killer.eliminations || 0) + 1;
        }
      }

      for (const p of state.players) {
        if (!p.alive || p.id === holder.id) continue;
        const dx = p.x - holder.x;
        const dy = p.y - holder.y;
        const dist = Math.hypot(dx, dy);
        if (dist < CONFIG.BOMB_BLAST_RADIUS) {
          const falloff = 1 - dist / CONFIG.BOMB_BLAST_RADIUS;
          const nx = dist > 1 ? dx / dist : 0;
          const ny = dist > 1 ? dy / dist : -1;
          p.vx += nx * CONFIG.BOMB_BLAST_FORCE * falloff;
          p.vy += (ny * CONFIG.BOMB_BLAST_FORCE - 260) * falloff;
          clampSpeed(p);
        }
      }

      emitAvEvent(state, 'explosion', {
        x: Math.round(holder.x),
        y: Math.round(holder.y),
        radius: CONFIG.BOMB_BLAST_RADIUS,
        kind: 'bomb',
        victim: holder.id,
      });
      emitAvEvent(state, 'elimination', {
        victim: holder.id,
        victimName: holder.name,
        x: Math.round(holder.x),
        y: Math.round(holder.y),
      });

      scheduleNextBomb(bomb, state.simTick);
    }
  } else if (bomb.state === 'cooldown' && state.simTick >= bomb.respawnAtTick) {
    const alive = state.players.filter((p) => p.alive);
    if (alive.length >= 2) {
      const next = alive[Math.floor(rng() * alive.length)];
      armBombForPlayer(bomb, next.id, state.simTick);
      emitAvEvent(state, 'bomb_transfer', {
        from: '',
        to: next.id,
        x: Math.round(next.x),
        y: Math.round(next.y),
        tid: bomb.lastTransferId,
      });
      state.pendingCritical.push({
        t: 'bomb_xfer',
        bombId: bomb.id,
        transferId: bomb.lastTransferId,
        fromId: '',
        toId: next.id,
        explodeTick: bomb.explodeTick,
        immunityUntilTick: bomb.immunityUntilTick,
        simTick: state.simTick,
      });
    }
  }

  // Check victory condition (only 1 survivor left in a match that started with >= 2)
  if (state.players.length >= 2) {
    const alive = state.players.filter((p) => p.alive);
    if (alive.length <= 1) {
      state.phase = 'finished';
      state.winnerId = alive.length === 1 ? alive[0].id : null;
      bomb.state = 'none';
      bomb.holderId = null;
      emitAvEvent(state, 'victory', {
        winnerId: state.winnerId || '',
        winnerName: alive.length === 1 ? alive[0].name : 'Empate',
      });
      state.pendingCritical.push({
        t: 'result',
        matchId: state.matchId,
        winnerId: state.winnerId,
        stats: state.players.map((p) => ({
          id: p.id,
          name: p.name,
          colorIndex: p.colorIndex,
          alive: p.alive,
          transfers: p.transfers,
          eliminations: p.eliminations,
          survivedSec: Math.round((p.survivedTicks / CONFIG.FIXED_HZ) * 10) / 10,
        })),
      });
    }
  }
}
