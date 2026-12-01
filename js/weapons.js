// HOT POTATO — Weapon definitions, spawning & projectile helpers
import { CONFIG } from './config.js';

export const WEAPONS = {
  pistol: {
    id: 'pistol',
    name: 'Pistola',
    short: 'PST',
    color: '#38bdf8',
    ammo: 8,
    cooldownTicks: 14,
    pellets: 1,
    spreadRad: 0.03,
    projSpeed: 980,
    projRadius: 5,
    projLifeTicks: 65,
    knockback: 420,
    recoil: 170,
    blastRadius: 0,
    transfersBomb: false,
  },
  shotgun: {
    id: 'shotgun',
    name: 'Escopeta',
    short: 'ESC',
    color: '#facc15',
    ammo: 4,
    cooldownTicks: 34,
    pellets: 5,
    spreadRad: 0.28,
    projSpeed: 860,
    projRadius: 4.5,
    projLifeTicks: 26,
    knockback: 310, // per pellet -> massive close-range blast
    recoil: 540,    // strong shotgun-jump recoil!
    blastRadius: 0,
    transfersBomb: true, // close-range blast can knock the bomb onto a target!
  },
  rocket: {
    id: 'rocket',
    name: 'Lança-Foguetes',
    short: 'RPG',
    color: '#f97316',
    ammo: 3,
    cooldownTicks: 46,
    pellets: 1,
    spreadRad: 0.01,
    projSpeed: 640,
    projRadius: 8,
    projLifeTicks: 110,
    knockback: 860,
    recoil: 680, // extreme rocket-jump recoil!
    blastRadius: 128,
    transfersBomb: false,
  },
};

export const WEAPON_LIST = Object.keys(WEAPONS);

export function getWeaponDef(id) {
  return WEAPONS[id] || null;
}

export function pickRandomWeaponId(rng = Math.random) {
  const r = rng();
  if (r < 0.42) return 'pistol';
  if (r < 0.76) return 'shotgun';
  return 'rocket';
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
    radius: def.projRadius,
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
