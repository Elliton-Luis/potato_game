// HOT POTATO — Player entity model & input sanitization
import { CONFIG } from './config.js';

export function createEmptyInput() {
  return {
    left: false,
    right: false,
    up: false,
    down: false,
    aimX: 1,
    aimY: 0,
    fireHeld: false,
    jumpId: 0,
    dashId: 0,
    fireId: 0,
    pickupId: 0,
    throwId: 0,
    shoveId: 0,
  };
}

export function sanitizeInput(raw) {
  if (!raw || typeof raw !== 'object') return createEmptyInput();
  let aimX = Number(raw.aimX);
  let aimY = Number(raw.aimY);
  if (!Number.isFinite(aimX) || !Number.isFinite(aimY)) {
    aimX = 1;
    aimY = 0;
  } else {
    const len = Math.hypot(aimX, aimY);
    if (len > 0.001) {
      aimX /= len;
      aimY /= len;
    } else {
      aimX = 1;
      aimY = 0;
    }
  }
  const toActionId = (v) => {
    const n = Math.floor(Number(v) || 0);
    return n > 0 && n < 1e9 ? n : 0;
  };
  return {
    left: Boolean(raw.left),
    right: Boolean(raw.right),
    up: Boolean(raw.up),
    down: Boolean(raw.down),
    aimX: Math.round(aimX * 1000) / 1000,
    aimY: Math.round(aimY * 1000) / 1000,
    fireHeld: Boolean(raw.fireHeld),
    jumpId: toActionId(raw.jumpId),
    dashId: toActionId(raw.dashId),
    fireId: toActionId(raw.fireId),
    pickupId: toActionId(raw.pickupId),
    throwId: toActionId(raw.throwId),
    shoveId: toActionId(raw.shoveId),
  };
}

export function sanitizeNickname(raw, fallback = 'Batata') {
  const cleaned = String(raw || '')
    .replace(/[<>&"'`]/g, '')
    .trim()
    .slice(0, 14);
  return cleaned || fallback;
}

export function createPlayer({ id, peerId, name, colorIndex = 0, spawn = { x: 640, y: 400 }, isBot = false, token = '' }) {
  return {
    id,
    peerId: peerId || id,
    token: token || id,
    name: sanitizeNickname(name, `Jogador ${colorIndex + 1}`),
    color: CONFIG.PLAYER_COLORS[colorIndex % CONFIG.PLAYER_COLORS.length],
    colorIndex,
    isBot: Boolean(isBot),

    // Transform & motion
    x: spawn.x,
    y: spawn.y,
    vx: 0,
    vy: 0,
    facing: 1,
    aimX: 1,
    aimY: 0,
    onGround: false,

    // Action timers (in fixed 60Hz ticks)
    coyoteTicks: 0,
    jumpBufferTicks: 0,
    airJumpsLeft: CONFIG.MAX_AIR_JUMPS,
    wallDir: 0,        // -1 touching left wall, +1 touching right wall, 0 none
    wallCoyoteTicks: 0,
    lastWallDir: 0,
    dashTicks: 0,
    dashCooldown: 0,
    dashDirX: 1,
    dashDirY: 0,
    shoveCooldown: 0,
    shoveFlashTicks: 0,
    fireCooldown: 0,
    dropThroughTicks: 0,

    // Weapon state
    weaponId: null, // 'pistol' | 'shotgun' | 'rocket' | null
    ammo: 0,

    // Status
    alive: true,
    disconnected: false,
    disconnectedAt: 0,

    // Match stats
    transfers: 0,
    eliminations: 0,
    survivedTicks: 0,

    // Authoritative input tracking
    input: createEmptyInput(),
    lastInputSeq: 0,
    lastInputAt: 0,
    processedActions: {
      jumpId: 0,
      dashId: 0,
      fireId: 0,
      pickupId: 0,
      throwId: 0,
      shoveId: 0,
    },
  };
}

export function packPlayerSnapshot(p) {
  return {
    id: p.id,
    n: p.name,
    c: p.colorIndex,
    x: Math.round(p.x * 10) / 10,
    y: Math.round(p.y * 10) / 10,
    vx: Math.round(p.vx),
    vy: Math.round(p.vy),
    f: p.facing,
    ax: Math.round(p.aimX * 100) / 100,
    ay: Math.round(p.aimY * 100) / 100,
    g: p.onGround ? 1 : 0,
    d: p.dashTicks,
    dc: p.dashCooldown,
    sf: p.shoveFlashTicks,
    w: p.weaponId || '',
    a: p.ammo,
    al: p.alive ? 1 : 0,
    dx: p.disconnected ? 1 : 0,
    q: p.lastInputSeq,
    tr: p.transfers,
    el: p.eliminations,
    b: p.isBot ? 1 : 0,
  };
}

export function unpackPlayerSnapshot(s) {
  return {
    id: s.id,
    name: s.n,
    colorIndex: s.c,
    color: CONFIG.PLAYER_COLORS[s.c % CONFIG.PLAYER_COLORS.length],
    x: s.x,
    y: s.y,
    vx: s.vx,
    vy: s.vy,
    facing: s.f,
    aimX: s.ax,
    aimY: s.ay,
    onGround: Boolean(s.g),
    dashTicks: s.d,
    dashCooldown: s.dc,
    shoveFlashTicks: s.sf,
    weaponId: s.w || null,
    ammo: s.a,
    alive: Boolean(s.al),
    disconnected: Boolean(s.dx),
    lastInputSeq: s.q,
    transfers: s.tr || 0,
    eliminations: s.el || 0,
    isBot: Boolean(s.b),
  };
}
