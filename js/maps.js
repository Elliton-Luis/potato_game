// HOT POTATO — Arena definitions (pure static geometry, never sent every snapshot)
import { CONFIG } from './config.js';

export const MAPS = {
  factory: {
    id: 'factory',
    name: 'Fábrica Ácida',
    bgTop: '#0b1020',
    bgBottom: '#151c2e',
    accent: '#a3e635',
    // Solid rectangular platforms & walls: { x, y, w, h, oneWay?: boolean }
    solids: [
      // Main floor
      { x: 60, y: 650, w: 1160, h: 40 },
      // Side walls
      { x: 20, y: 40, w: 40, h: 650 },
      { x: 1220, y: 40, w: 40, h: 650 },
      // Ceiling
      { x: 20, y: 20, w: 1240, h: 30 },

      // Lower mid platforms
      { x: 170, y: 520, w: 230, h: 20, oneWay: true },
      { x: 880, y: 520, w: 230, h: 20, oneWay: true },

      // Center island (solid block for cover and wall-bouncing!)
      { x: 520, y: 445, w: 240, h: 26 },

      // Upper side platforms
      { x: 210, y: 315, w: 210, h: 20, oneWay: true },
      { x: 860, y: 315, w: 210, h: 20, oneWay: true },

      // High center bridge
      { x: 515, y: 215, w: 250, h: 18, oneWay: true },
    ],
    // Jump pads for chaotic vertical launches!
    jumpPads: [
      { x: 90, y: 636, w: 56, h: 14, vy: -920 },
      { x: 1134, y: 636, w: 56, h: 14, vy: -920 },
      { x: 612, y: 636, w: 56, h: 14, vy: -840 },
    ],
    // Weapon spawn pads
    weaponSpawns: [
      { x: 285, y: 494 },
      { x: 995, y: 494 },
      { x: 640, y: 418 },
      { x: 315, y: 288 },
      { x: 965, y: 288 },
      { x: 640, y: 188 },
    ],
    // Up to 12 player spawn points
    spawns: [
      { x: 220, y: 600 },
      { x: 1060, y: 600 },
      { x: 640, y: 390 },
      { x: 315, y: 260 },
      { x: 965, y: 260 },
      { x: 640, y: 160 },
      { x: 420, y: 600 },
      { x: 860, y: 600 },
      { x: 285, y: 470 },
      { x: 995, y: 470 },
      { x: 160, y: 600 },
      { x: 1120, y: 600 },
    ],
  },
  cauldron: {
    id: 'cauldron',
    name: 'Caldeirão Caótico',
    bgTop: '#160b1c',
    bgBottom: '#26122c',
    accent: '#fb923c',
    solids: [
      // Floor with slight gap? Keep continuous safe floor so shrinking walls are main hazard
      { x: 60, y: 650, w: 1160, h: 40 },
      { x: 20, y: 40, w: 40, h: 650 },
      { x: 1220, y: 40, w: 40, h: 650 },
      { x: 20, y: 20, w: 1240, h: 30 },

      // Staggered chaotic platforms
      { x: 140, y: 510, w: 180, h: 20, oneWay: true },
      { x: 460, y: 530, w: 360, h: 22, oneWay: true },
      { x: 960, y: 510, w: 180, h: 20, oneWay: true },

      { x: 270, y: 370, w: 220, h: 22 },
      { x: 790, y: 370, w: 220, h: 22 },

      { x: 540, y: 250, w: 200, h: 20, oneWay: true },
      { x: 140, y: 210, w: 170, h: 18, oneWay: true },
      { x: 970, y: 210, w: 170, h: 18, oneWay: true },
    ],
    jumpPads: [
      { x: 370, y: 636, w: 56, h: 14, vy: -900 },
      { x: 854, y: 636, w: 56, h: 14, vy: -900 },
      { x: 612, y: 516, w: 56, h: 14, vy: -860 },
    ],
    weaponSpawns: [
      { x: 640, y: 502 },
      { x: 380, y: 342 },
      { x: 900, y: 342 },
      { x: 640, y: 222 },
      { x: 225, y: 182 },
      { x: 1055, y: 182 },
    ],
    spawns: [
      { x: 200, y: 600 },
      { x: 1080, y: 600 },
      { x: 640, y: 480 },
      { x: 380, y: 320 },
      { x: 900, y: 320 },
      { x: 640, y: 200 },
      { x: 225, y: 160 },
      { x: 1055, y: 160 },
      { x: 500, y: 600 },
      { x: 780, y: 600 },
      { x: 230, y: 460 },
      { x: 1050, y: 460 },
    ],
  },
};

export function getMap(mapId) {
  return MAPS[mapId] || MAPS.factory;
}

export function getPlayableBounds(shrinkInset = 0) {
  const inset = Math.max(0, Math.min(CONFIG.SHRINK_MAX_INSET, shrinkInset || 0));
  return {
    left: 60 + inset,
    right: CONFIG.WORLD_W - 60 - inset,
    top: 50,
    bottom: 650,
  };
}
