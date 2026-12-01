// HOT POTATO — Random chaotic arena events & shrinking bounds
import { CONFIG } from './config.js';

export const RANDOM_EVENTS = {
  low_gravity: {
    id: 'low_gravity',
    label: 'BAIXA GRAVIDADE!',
    color: '#38bdf8',
    gravityMult: 0.48,
    speedMult: 1.05,
    recoilMult: 1.25,
  },
  turbo: {
    id: 'turbo',
    label: 'MODO TURBO!',
    color: '#a3e635',
    gravityMult: 1.0,
    speedMult: 1.42,
    recoilMult: 1.0,
  },
  hyper_recoil: {
    id: 'hyper_recoil',
    label: 'RECUO EXTREMO!',
    color: '#f97316',
    gravityMult: 0.92,
    speedMult: 1.0,
    recoilMult: 2.15,
  },
  weapon_rain: {
    id: 'weapon_rain',
    label: 'CHUVA DE ARMAS!',
    color: '#facc15',
    gravityMult: 1.0,
    speedMult: 1.0,
    recoilMult: 1.0,
  },
};

export const EVENT_IDS = Object.keys(RANDOM_EVENTS);

export function createEventState() {
  return {
    activeId: null,
    endsAtTick: 0,
    nextEventTick: CONFIG.EVENT_INTERVAL_TICKS,
    shrinkInset: 0,
  };
}

export function getActiveEventModifiers(eventState) {
  const def = eventState && eventState.activeId ? RANDOM_EVENTS[eventState.activeId] : null;
  if (!def) {
    return { gravityMult: 1, speedMult: 1, recoilMult: 1, label: '', color: '#a3e635' };
  }
  return def;
}

export function stepEvents(eventState, simTick, rng = Math.random) {
  let triggered = null;

  // Expire active event
  if (eventState.activeId && simTick >= eventState.endsAtTick) {
    eventState.activeId = null;
  }

  // Trigger new event periodically
  if (!eventState.activeId && simTick >= eventState.nextEventTick) {
    const id = EVENT_IDS[Math.floor(rng() * EVENT_IDS.length)];
    eventState.activeId = id;
    eventState.endsAtTick = simTick + CONFIG.EVENT_DURATION_TICKS;
    eventState.nextEventTick = simTick + CONFIG.EVENT_INTERVAL_TICKS + Math.floor(rng() * 180);
    triggered = RANDOM_EVENTS[id];
  }

  // Progressive arena shrinking after SHRINK_START_TICKS
  if (simTick > CONFIG.SHRINK_START_TICKS) {
    const elapsed = simTick - CONFIG.SHRINK_START_TICKS;
    const rate = 2.8 / CONFIG.FIXED_HZ; // ~2.8 px/sec per side
    eventState.shrinkInset = Math.min(CONFIG.SHRINK_MAX_INSET, elapsed * rate);
  } else {
    eventState.shrinkInset = 0;
  }

  return triggered;
}

export function packEventSnapshot(ev) {
  return {
    id: ev.activeId || '',
    e: ev.endsAtTick || 0,
    sh: Math.round((ev.shrinkInset || 0) * 10) / 10,
  };
}

export function unpackEventSnapshot(s) {
  if (!s) return createEventState();
  return {
    activeId: s.id || null,
    endsAtTick: s.e || 0,
    shrinkInset: s.sh || 0,
  };
}
