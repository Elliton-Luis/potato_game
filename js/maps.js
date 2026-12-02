// HOT POTATO — Large Skill-Based Arenas (2200x1240) with Wall-Jump Towers & Multi-Tier Routes
import { CONFIG } from './config.js';

export const MAPS = {
  factory: {
    id: 'factory',
    name: 'Fábrica Ácida',
    bgTop: '#09090d',
    bgBottom: '#111118',
    accent: '#d9ff00',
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
    bgTop: '#0d0910',
    bgBottom: '#19101f',
    accent: '#ff4d00',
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

  skyscrapers: {
    id: 'skyscrapers',
    name: 'Torres Neon',
    bgTop: '#070c12',
    bgBottom: '#0e1724',
    accent: '#00e5ff',
    solids: [
      // Outer shell
      { x: 60, y: 1160, w: 2080, h: 60 },
      { x: 20, y: 40, w: 40, h: 1180 },
      { x: 2140, y: 40, w: 40, h: 1180 },
      { x: 20, y: 20, w: 2160, h: 30 },

      // 4 tall skyscraper parkour towers (wall-jump chimneys between every tower!)
      { x: 340, y: 460, w: 46, h: 520 },
      { x: 820, y: 340, w: 46, h: 620 },
      { x: 1334, y: 340, w: 46, h: 620 },
      { x: 1814, y: 460, w: 46, h: 520 },

      // Street-level cover blocks
      { x: 1020, y: 1020, w: 160, h: 28 },

      // Mid-level skybridges connecting towers
      { x: 110, y: 840, w: 230, h: 20, oneWay: true },
      { x: 1860, y: 840, w: 230, h: 20, oneWay: true },
      { x: 450, y: 760, w: 310, h: 20, oneWay: true },
      { x: 1440, y: 760, w: 310, h: 20, oneWay: true },
      { x: 930, y: 690, w: 340, h: 22, oneWay: true },

      // High-altitude rooftop walkways
      { x: 140, y: 460, w: 246, h: 22, oneWay: true },
      { x: 1814, y: 460, w: 246, h: 22, oneWay: true },
      { x: 470, y: 470, w: 290, h: 20, oneWay: true },
      { x: 1440, y: 470, w: 290, h: 20, oneWay: true },
      { x: 866, y: 340, w: 468, h: 24, oneWay: true },

      // Penthouse floating platform
      { x: 960, y: 185, w: 280, h: 18, oneWay: true },
    ],
    jumpPads: [
      { x: 150, y: 1146, w: 72, h: 14, vy: -1080 },
      { x: 570, y: 1146, w: 72, h: 14, vy: -1080 },
      { x: 1064, y: 1146, w: 72, h: 14, vy: -1040 },
      { x: 1558, y: 1146, w: 72, h: 14, vy: -1080 },
      { x: 1978, y: 1146, w: 72, h: 14, vy: -1080 },
    ],
    boostPads: [
      { x: 1020, y: 678, w: 160, h: 12, vx: 940 },
      { x: 1020, y: 328, w: 160, h: 12, vx: -940 },
    ],
    weaponSpawns: [
      { x: 220, y: 428 },
      { x: 1980, y: 428 },
      { x: 605, y: 728 },
      { x: 1595, y: 728 },
      { x: 1100, y: 658 },
      { x: 1100, y: 308 },
      { x: 1100, y: 155 },
      { x: 1100, y: 988 },
    ],
    spawns: [
      { x: 220, y: 400 },
      { x: 1980, y: 400 },
      { x: 605, y: 700 },
      { x: 1595, y: 700 },
      { x: 1100, y: 280 },
      { x: 1100, y: 630 },
      { x: 220, y: 780 },
      { x: 1980, y: 780 },
      { x: 605, y: 410 },
      { x: 1595, y: 410 },
      { x: 460, y: 1100 },
      { x: 1740, y: 1100 },
    ],
  },

  pinball: {
    id: 'pinball',
    name: 'Pinball Turbo',
    bgTop: '#120814',
    bgBottom: '#210c24',
    accent: '#ff2a85',
    solids: [
      // Outer shell
      { x: 60, y: 1160, w: 2080, h: 60 },
      { x: 20, y: 40, w: 40, h: 1180 },
      { x: 2140, y: 40, w: 40, h: 1180 },
      { x: 20, y: 20, w: 2160, h: 30 },

      // Staggered solid pinball bumper blocks (great for wall-jumps & rocket bounces!)
      { x: 420, y: 860, w: 110, h: 90 },
      { x: 1670, y: 860, w: 110, h: 90 },
      { x: 1030, y: 720, w: 140, h: 100 },
      { x: 560, y: 460, w: 100, h: 110 },
      { x: 1540, y: 460, w: 100, h: 110 },
      { x: 1055, y: 270, w: 90, h: 110 },

      // High-speed express decks
      { x: 140, y: 980, w: 240, h: 20, oneWay: true },
      { x: 1820, y: 980, w: 240, h: 20, oneWay: true },
      { x: 640, y: 970, w: 920, h: 22, oneWay: true },

      { x: 160, y: 660, w: 320, h: 20, oneWay: true },
      { x: 1720, y: 660, w: 320, h: 20, oneWay: true },
      { x: 660, y: 600, w: 300, h: 20, oneWay: true },
      { x: 1240, y: 600, w: 300, h: 20, oneWay: true },

      { x: 240, y: 340, w: 280, h: 20, oneWay: true },
      { x: 1680, y: 340, w: 280, h: 20, oneWay: true },
      { x: 740, y: 380, w: 260, h: 20, oneWay: true },
      { x: 1200, y: 380, w: 260, h: 20, oneWay: true },
    ],
    jumpPads: [
      { x: 96, y: 1146, w: 74, h: 14, vy: -1120 },
      { x: 2030, y: 1146, w: 74, h: 14, vy: -1120 },
      { x: 1064, y: 1146, w: 72, h: 14, vy: -1020 },
      { x: 290, y: 646, w: 66, h: 14, vy: -960 },
      { x: 1844, y: 646, w: 66, h: 14, vy: -960 },
    ],
    boostPads: [
      { x: 420, y: 1148, w: 170, h: 12, vx: 1120 },
      { x: 1610, y: 1148, w: 170, h: 12, vx: -1120 },
      { x: 740, y: 958, w: 180, h: 12, vx: 1080 },
      { x: 1280, y: 958, w: 180, h: 12, vx: -1080 },
      { x: 740, y: 588, w: 150, h: 12, vx: -1040 },
      { x: 1310, y: 588, w: 150, h: 12, vx: 1040 },
    ],
    weaponSpawns: [
      { x: 475, y: 828 },
      { x: 1725, y: 828 },
      { x: 1100, y: 688 },
      { x: 610, y: 428 },
      { x: 1590, y: 428 },
      { x: 1100, y: 238 },
      { x: 380, y: 308 },
      { x: 1820, y: 308 },
    ],
    spawns: [
      { x: 240, y: 920 },
      { x: 1960, y: 920 },
      { x: 860, y: 910 },
      { x: 1340, y: 910 },
      { x: 320, y: 600 },
      { x: 1880, y: 600 },
      { x: 810, y: 540 },
      { x: 1390, y: 540 },
      { x: 380, y: 280 },
      { x: 1820, y: 280 },
      { x: 870, y: 320 },
      { x: 1330, y: 320 },
    ],
  },

  bunker: {
    id: 'bunker',
    name: 'Bunker Subterrâneo',
    bgTop: '#0f0d08',
    bgBottom: '#1c170d',
    accent: '#ffb800',
    solids: [
      // Outer shell
      { x: 60, y: 1160, w: 2080, h: 60 },
      { x: 20, y: 40, w: 40, h: 1180 },
      { x: 2140, y: 40, w: 40, h: 1180 },
      { x: 20, y: 20, w: 2160, h: 30 },

      // Central armored vault roof & flanking blast walls (open tunnels on left/right + hatch on top!)
      { x: 760, y: 620, w: 240, h: 28 },
      { x: 1200, y: 620, w: 240, h: 28 },
      { x: 760, y: 648, w: 38, h: 260 },
      { x: 1402, y: 648, w: 38, h: 260 },

      // Vault interior floor
      { x: 798, y: 930, w: 604, h: 26, oneWay: true },

      // Side bunker chambers
      { x: 140, y: 780, w: 360, h: 26 },
      { x: 1700, y: 780, w: 360, h: 26 },

      // Vertical parkour access shafts on left & right
      { x: 500, y: 380, w: 38, h: 320 },
      { x: 1662, y: 380, w: 38, h: 320 },

      // Lower tunnel platforms
      { x: 240, y: 1000, w: 340, h: 20, oneWay: true },
      { x: 1620, y: 1000, w: 340, h: 20, oneWay: true },

      // Upper tactical catwalks
      { x: 130, y: 500, w: 310, h: 20, oneWay: true },
      { x: 1760, y: 500, w: 310, h: 20, oneWay: true },
      { x: 640, y: 370, w: 920, h: 22, oneWay: true },
      { x: 960, y: 210, w: 280, h: 18, oneWay: true },
    ],
    jumpPads: [
      { x: 120, y: 1146, w: 68, h: 14, vy: -1020 },
      { x: 2012, y: 1146, w: 68, h: 14, vy: -1020 },
      { x: 1066, y: 1146, w: 68, h: 14, vy: -980 },
      { x: 1066, y: 916, w: 68, h: 14, vy: -960 }, // Launches straight out of the vault roof hatch!
    ],
    boostPads: [
      { x: 560, y: 1148, w: 140, h: 12, vx: 1020 },
      { x: 1500, y: 1148, w: 140, h: 12, vx: -1020 },
      { x: 1030, y: 358, w: 140, h: 12, vx: 900 },
    ],
    weaponSpawns: [
      { x: 1100, y: 896 }, // Inside the vault!
      { x: 320, y: 748 },
      { x: 1880, y: 748 },
      { x: 285, y: 468 },
      { x: 1915, y: 468 },
      { x: 880, y: 588 },
      { x: 1320, y: 588 },
      { x: 1100, y: 180 },
    ],
    spawns: [
      { x: 320, y: 720 },
      { x: 1880, y: 720 },
      { x: 960, y: 870 },
      { x: 1240, y: 870 },
      { x: 285, y: 440 },
      { x: 1915, y: 440 },
      { x: 860, y: 310 },
      { x: 1340, y: 310 },
      { x: 410, y: 940 },
      { x: 1790, y: 940 },
      { x: 640, y: 1100 },
      { x: 1560, y: 1100 },
    ],
  },
};

export const MAP_IDS = Object.keys(MAPS);

export function pickRandomMapId(rng = Math.random) {
  return MAP_IDS[Math.floor(rng() * MAP_IDS.length)];
}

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
