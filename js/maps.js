// HOT POTATO — Large Skill-Based Arenas (2200x1240) with Wall-Jump Towers & Multi-Tier Routes
import { CONFIG } from './config.js';

export const MAPS = {
  factory: {
    id: 'factory',
    name: 'Fábrica Ácida',
    bgTop: '#0b1020',
    bgBottom: '#151c2e',
    accent: '#a3e635',
    // Solid blocks & one-way platforms: { x, y, w, h, oneWay?: boolean }
    solids: [
      // Outer shell (floor at y=1160, ceiling at y=40, walls at x=60 and x=2140)
      { x: 60, y: 1160, w: 2080, h: 60 },
      { x: 20, y: 40, w: 40, h: 1180 },
      { x: 2140, y: 40, w: 40, h: 1180 },
      { x: 20, y: 20, w: 2160, h: 30 },

      // --- WALL-JUMP TOWERS & CHIMNEYS (key parkour pillars!) ---
      // Left & Right tall parkour pillars (create wall-jump chimneys against outer walls!)
      { x: 260, y: 690, w: 42, h: 340 },
      { x: 1898, y: 690, w: 42, h: 340 },

      // Inner mid-arena vertical wall-jump columns
      { x: 760, y: 520, w: 40, h: 270 },
      { x: 1400, y: 520, w: 40, h: 270 },

      // Center solid core platform (cover + wall-bounce)
      { x: 960, y: 810, w: 280, h: 32 },

      // --- TIER 1 (Lower platforms) ---
      { x: 370, y: 980, w: 290, h: 22, oneWay: true },
      { x: 1540, y: 980, w: 290, h: 22, oneWay: true },
      { x: 920, y: 1000, w: 360, h: 22, oneWay: true },

      // --- TIER 2 (Mid-level bridges & flanking decks) ---
      { x: 90, y: 690, w: 170, h: 22, oneWay: true },
      { x: 1940, y: 690, w: 170, h: 22, oneWay: true },
      { x: 420, y: 740, w: 280, h: 22, oneWay: true },
      { x: 1500, y: 740, w: 280, h: 22, oneWay: true },

      // Center mid-high bridge
      { x: 890, y: 560, w: 420, h: 24, oneWay: true },

      // --- TIER 3 (High catwalks — reward wall-jumping & minigun flight!) ---
      { x: 240, y: 420, w: 320, h: 22, oneWay: true },
      { x: 1640, y: 420, w: 320, h: 22, oneWay: true },
      { x: 880, y: 310, w: 440, h: 22, oneWay: true },

      // Upper wall-jump bumper blocks
      { x: 640, y: 210, w: 36, h: 170 },
      { x: 1524, y: 210, w: 36, h: 170 },
    ],
    // Vertical jump pads
    jumpPads: [
      { x: 130, y: 1146, w: 68, h: 14, vy: -1020 },
      { x: 2002, y: 1146, w: 68, h: 14, vy: -1020 },
      { x: 1066, y: 1146, w: 68, h: 14, vy: -960 },
      { x: 525, y: 726, w: 64, h: 14, vy: -920 },
      { x: 1611, y: 726, w: 64, h: 14, vy: -920 },
    ],
    // Horizontal turbo boost strips for fast escapes!
    boostPads: [
      { x: 680, y: 1148, w: 130, h: 12, vx: 980 },
      { x: 1390, y: 1148, w: 130, h: 12, vx: -980 },
      { x: 1030, y: 548, w: 140, h: 12, vx: 820 },
    ],
    // Well-spaced weapon spawn pads across all 3 tiers
    weaponSpawns: [
      { x: 515, y: 948 },
      { x: 1685, y: 948 },
      { x: 1100, y: 778 },
      { x: 175, y: 658 },
      { x: 2025, y: 658 },
      { x: 1100, y: 528 },
      { x: 400, y: 388 },
      { x: 1800, y: 388 },
      { x: 1100, y: 278 },
    ],
    // 12 spread-out spawn points (zero starting pile-ups!)
    spawns: [
      { x: 170, y: 1100 },
      { x: 2030, y: 1100 },
      { x: 515, y: 930 },
      { x: 1685, y: 930 },
      { x: 1100, y: 750 },
      { x: 400, y: 360 },
      { x: 1800, y: 360 },
      { x: 1100, y: 250 },
      { x: 175, y: 630 },
      { x: 2025, y: 630 },
      { x: 960, y: 500 },
      { x: 1240, y: 500 },
    ],
  },

  cauldron: {
    id: 'cauldron',
    name: 'Caldeirão Caótico',
    bgTop: '#160b1c',
    bgBottom: '#26122c',
    accent: '#fb923c',
    solids: [
      // Outer shell
      { x: 60, y: 1160, w: 2080, h: 60 },
      { x: 20, y: 40, w: 40, h: 1180 },
      { x: 2140, y: 40, w: 40, h: 1180 },
      { x: 20, y: 20, w: 2160, h: 30 },

      // Vertical parkour shafts & cover walls
      { x: 480, y: 620, w: 42, h: 350 },
      { x: 1678, y: 620, w: 42, h: 350 },
      { x: 1080, y: 460, w: 40, h: 320 }, // Center spine wall-jump pillar!

      // Solid ledges
      { x: 220, y: 890, w: 220, h: 26 },
      { x: 1760, y: 890, w: 220, h: 26 },

      // Staggered one-way platforms
      { x: 660, y: 980, w: 320, h: 22, oneWay: true },
      { x: 1220, y: 980, w: 320, h: 22, oneWay: true },

      { x: 110, y: 660, w: 280, h: 22, oneWay: true },
      { x: 1810, y: 660, w: 280, h: 22, oneWay: true },

      { x: 620, y: 680, w: 340, h: 22, oneWay: true },
      { x: 1240, y: 680, w: 340, h: 22, oneWay: true },

      { x: 340, y: 410, w: 340, h: 22, oneWay: true },
      { x: 1520, y: 410, w: 340, h: 22, oneWay: true },

      { x: 860, y: 280, w: 480, h: 24, oneWay: true },
    ],
    jumpPads: [
      { x: 120, y: 1146, w: 68, h: 14, vy: -1020 },
      { x: 2012, y: 1146, w: 68, h: 14, vy: -1020 },
      { x: 785, y: 966, w: 64, h: 14, vy: -940 },
      { x: 1351, y: 966, w: 64, h: 14, vy: -940 },
      { x: 1066, y: 1146, w: 68, h: 14, vy: -980 },
    ],
    boostPads: [
      { x: 420, y: 1148, w: 130, h: 12, vx: 980 },
      { x: 1650, y: 1148, w: 130, h: 12, vx: -980 },
    ],
    weaponSpawns: [
      { x: 330, y: 858 },
      { x: 1870, y: 858 },
      { x: 820, y: 948 },
      { x: 1380, y: 948 },
      { x: 790, y: 648 },
      { x: 1410, y: 648 },
      { x: 510, y: 378 },
      { x: 1690, y: 378 },
      { x: 1100, y: 248 },
    ],
    spawns: [
      { x: 200, y: 1100 },
      { x: 2000, y: 1100 },
      { x: 330, y: 830 },
      { x: 1870, y: 830 },
      { x: 820, y: 920 },
      { x: 1380, y: 920 },
      { x: 240, y: 600 },
      { x: 1960, y: 600 },
      { x: 790, y: 620 },
      { x: 1410, y: 620 },
      { x: 510, y: 350 },
      { x: 1690, y: 350 },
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
    bottom: 1160,
  };
}
