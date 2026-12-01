// HOT POTATO — Authoritative Bomb State Machine (host tick clock)
import { CONFIG } from './config.js';

export function createBombState() {
  return {
    id: 0,
    holderId: null,
    lastHolderId: null,
    explodeTick: 0,
    fuseTicks: CONFIG.BOMB_BASE_FUSE_TICKS,
    state: 'none', // 'none' | 'armed' | 'cooldown'
    immunityUntilTick: 0,
    respawnAtTick: 0,
    lastTransferId: 0,
    lastTransferTick: 0,
    roundCount: 0,
  };
}

export function armBombForPlayer(bomb, holderId, simTick) {
  bomb.id += 1;
  bomb.roundCount += 1;
  bomb.holderId = holderId;
  bomb.lastHolderId = null;
  const fuse = Math.max(
    CONFIG.BOMB_MIN_FUSE_TICKS,
    CONFIG.BOMB_BASE_FUSE_TICKS - (bomb.roundCount - 1) * 45
  );
  bomb.fuseTicks = fuse;
  bomb.explodeTick = simTick + fuse;
  bomb.state = 'armed';
  bomb.immunityUntilTick = simTick + Math.floor(CONFIG.BOMB_IMMUNITY_TICKS * 0.75);
  bomb.lastTransferId += 1;
  bomb.lastTransferTick = simTick;
  return bomb;
}

export function canTransferBomb(bomb, fromId, toId, simTick) {
  if (bomb.state !== 'armed') return false;
  if (!fromId || !toId || fromId === toId) return false;
  if (bomb.holderId !== fromId) return false;
  if (simTick < bomb.immunityUntilTick) return false;
  return true;
}

export function transferBomb(bomb, fromPlayer, toPlayer, simTick) {
  if (!canTransferBomb(bomb, fromPlayer.id, toPlayer.id, simTick)) {
    return null;
  }
  bomb.lastHolderId = fromPlayer.id;
  bomb.holderId = toPlayer.id;
  bomb.immunityUntilTick = simTick + CONFIG.BOMB_IMMUNITY_TICKS;
  bomb.lastTransferId += 1;
  bomb.lastTransferTick = simTick;

  // Small suspense bump if transferred with < 1.2s left so victim has a split-second chance
  const minRemaining = Math.floor(CONFIG.FIXED_HZ * 1.15);
  if (bomb.explodeTick - simTick < minRemaining) {
    bomb.explodeTick = simTick + minRemaining;
  }

  fromPlayer.transfers = (fromPlayer.transfers || 0) + 1;

  return {
    bombId: bomb.id,
    transferId: bomb.lastTransferId,
    fromId: fromPlayer.id,
    toId: toPlayer.id,
    explodeTick: bomb.explodeTick,
    immunityUntilTick: bomb.immunityUntilTick,
    simTick,
  };
}

export function scheduleNextBomb(bomb, simTick) {
  bomb.holderId = null;
  bomb.state = 'cooldown';
  bomb.respawnAtTick = simTick + CONFIG.BOMB_RESPAWN_DELAY_TICKS;
}

export function getBombRemainingSec(bomb, simTick) {
  if (!bomb || bomb.state !== 'armed') return 0;
  return Math.max(0, (bomb.explodeTick - simTick) / CONFIG.FIXED_HZ);
}

export function packBombSnapshot(bomb) {
  return {
    id: bomb.id,
    h: bomb.holderId || '',
    e: bomb.explodeTick,
    f: bomb.fuseTicks,
    st: bomb.state,
    im: bomb.immunityUntilTick,
    lt: bomb.lastTransferId,
  };
}

export function unpackBombSnapshot(s) {
  if (!s) return createBombState();
  return {
    id: s.id || 0,
    holderId: s.h || null,
    explodeTick: s.e || 0,
    fuseTicks: s.f || CONFIG.BOMB_BASE_FUSE_TICKS,
    state: s.st || 'none',
    immunityUntilTick: s.im || 0,
    lastTransferId: s.lt || 0,
  };
}
