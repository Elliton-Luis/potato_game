// HOT POTATO — Weapon definitions, spawning & projectile helpers
import { CONFIG } from './config.js';

export const WEAPONS = {
  pistol: {
    id: 'pistol',
    name: 'Pistola',
    short: 'PST',
    color: '#38bdf8',
    auto: false,
    ammo: 8,
    cooldownTicks: 13,
    pellets: 1,
    spreadRad: 0.03,
    projSpeed: 1040,
    projRadius: 5.5,
    projLifeTicks: 65,
    knockback: 460,
    recoil: 190,
    blastRadius: 0,
    transfersBomb: false,
  },
  shotgun: {
    id: 'shotgun',
    name: 'Escopeta',
    short: 'ESC',
    color: '#facc15',
    auto: false,
    ammo: 4,
    cooldownTicks: 32,
    pellets: 6,
    spreadRad: 0.3,
    projSpeed: 900,
    projRadius: 4.5,
    projLifeTicks: 26,
    knockback: 340,
    recoil: 600,
    blastRadius: 0,
    transfersBomb: true,
  },
  rocket: {
    id: 'rocket',
    name: 'Lança-Foguetes',
    short: 'RPG',
    color: '#f97316',
    auto: false,
    ammo: 3,
    cooldownTicks: 44,
    pellets: 1,
    spreadRad: 0.01,
    projSpeed: 680,
    projRadius: 8.5,
    projLifeTicks: 115,
    knockback: 980,
    recoil: 740,
    blastRadius: 142,
    transfersBomb: false,
  },
  aircannon: {
    id: 'aircannon',
    name: 'Canhão de Ar',
    short: 'AR!',
    color: '#2dd4bf',
    auto: false,
    ammo: 5,
    cooldownTicks: 28,
    pellets: 0, // Instant wide push-wave cone (no bullet needed!)
    coneRange: 250,
    coneHalfAngle: 0.58,
    knockback: 1220,
    recoil: 540,
    blastRadius: 0,
    transfersBomb: true,
  },
  repulsor: {
    id: 'repulsor',
    name: 'Canhão Repulsor',
    short: 'REP',
    color: '#c084fc',
    auto: false,
    ammo: 4,
    cooldownTicks: 36,
    pellets: 1,
    spreadRad: 0.01,
    projSpeed: 590,
    projRadius: 11,
    projLifeTicks: 95,
    knockback: 1160,
    recoil: 500,
    blastRadius: 185,
    transfersBomb: true,
  },
  megamg: {
    id: 'megamg',
    name: 'Mega Metralhadora',
    short: 'MG+',
    color: '#fb7185',
    auto: true,
    ammo: 28,
    cooldownTicks: 6,
    pellets: 1,
    spreadRad: 0.11,
    projSpeed: 1080,
    projRadius: 5.5,
    projLifeTicks: 52,
    knockback: 420,
    recoil: 210,
    blastRadius: 0,
    transfersBomb: false,
  },
  minigun: {
    id: 'minigun',
    name: 'Minigun Voadora',
    short: 'MNG',
    color: '#a3e635',
    auto: true,
    ammo: 54,
    cooldownTicks: 3, // 20 shots/sec -> JETPACK FLIGHT!
    pellets: 2,
    spreadRad: 0.22,
    projSpeed: 980,
    projRadius: 4,
    projLifeTicks: 38,
    knockback: 230,
    recoil: 295, // Massive continuous thrust -> aim down to fly!
    blastRadius: 0,
    transfersBomb: false,
  },
};

export const WEAPON_LIST = Object.keys(WEAPONS);

export function getWeaponDef(id) {
  return WEAPONS[id] || null;
}

export function pickRandomWeaponId(rng = Math.random) {
  const r = rng();
  if (r < 0.13) return 'pistol';
  if (r < 0.29) return 'shotgun';
  if (r < 0.44) return 'rocket';
  if (r < 0.61) return 'aircannon';
  if (r < 0.75) return 'repulsor';
  if (r < 0.88) return 'megamg';
  return 'minigun';
}

export function createDroppedWeapon({ id, weaponId, x, y, vx = 0, vy = 0, ammo, thrownBy = null, thrownTicks = 0 }) {
  const def = getWeaponDef(weaponId) || WEAPONS.pistol;
  return {
    id,
    weaponId: def.id,
    x,
    y,
    vx,
    vy,
    ammo: typeof ammo === 'number' ? ammo : def.ammo,
    thrownBy,
    thrownTicks,
  };
}

export function createProjectile({ id, ownerId, weaponId, x, y, vx, vy, radius, lifeTicks, knockback, blastRadius }) {
  return {
    id,
    ownerId,
    weaponId,
    x,
    y,
    vx,
    vy,
    radius,
    lifeTicks,
    knockback,
    blastRadius,
  };
}

export function packProjectile(pr) {
  return {
    id: pr.id,
    o: pr.ownerId,
    w: pr.weaponId,
    x: Math.round(pr.x),
    y: Math.round(pr.y),
    vx: Math.round(pr.vx),
    vy: Math.round(pr.vy),
  };
}

export function unpackProjectile(s) {
  const def = getWeaponDef(s.w) || WEAPONS.pistol;
  return {
    id: s.id,
    ownerId: s.o,
    weaponId: s.w,
    x: s.x,
    y: s.y,
    vx: s.vx,
    vy: s.vy,
    radius: def.projRadius || 5,
  };
}

export function packDroppedWeapon(dw) {
  return {
    id: dw.id,
    w: dw.weaponId,
    x: Math.round(dw.x),
    y: Math.round(dw.y),
    a: dw.ammo,
    th: dw.thrownTicks > 0 ? 1 : 0,
  };
}

export function unpackDroppedWeapon(s) {
  return {
    id: s.id,
    weaponId: s.w,
    x: s.x,
    y: s.y,
    ammo: s.a,
    thrown: Boolean(s.th),
  };
}

export function enforceEntityLimits(state) {
  if (state.projectiles.length > CONFIG.MAX_PROJECTILES) {
    state.projectiles.splice(0, state.projectiles.length - CONFIG.MAX_PROJECTILES);
  }
  if (state.droppedWeapons.length > CONFIG.MAX_DROPPED_WEAPONS) {
    state.droppedWeapons.splice(0, state.droppedWeapons.length - CONFIG.MAX_DROPPED_WEAPONS);
  }
}
