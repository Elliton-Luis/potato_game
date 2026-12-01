// HOT POTATO — Global configuration (pure constants & tunable settings)

export const CONFIG = {
  // Online / P2P
  PREFIX: 'hot-potato-v1-',
  PEERJS_VERSION: '1.5.4',
  PEERJS_URLS: [
    'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js',
    'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js',
  ],
  ICE_SERVERS: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
    { urls: 'stun:global.stun.twilio.com:3478' },
  ],
  ROOM_CODE_LENGTH: 4,
  ROOM_CODE_ALPHABET: 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789',
  MIN_PLAYERS: 2,
  DEFAULT_MAX_PLAYERS: 8,
  ABS_MAX_PLAYERS: 12,
  CONNECT_TIMEOUT_MS: 12000,
  PING_INTERVAL_MS: 2000,
  INPUT_TIMEOUT_MS: 260,
  RECONNECT_GRACE_MS: 15000,
  CRITICAL_RETRY_MS: 450,
  CRITICAL_MAX_RETRIES: 6,
  MAX_BUFFERED_AMOUNT: 65536, // 64 KB — drop non-critical snapshots above this

  // Fixed simulation & netcode rates
  FIXED_HZ: 60,
  FIXED_DT: 1 / 60,
  DEFAULT_SNAPSHOT_HZ: 30,
  MAX_SNAPSHOT_HZ: 60,
  INPUT_SEND_HZ: 60,
  MAX_FRAME_ACCUM_SEC: 0.2,

  // Prediction, reconciliation & interpolation
  RECONCILE_BLEND_ALPHA: 0.45, // Reference blendPos(cur, target, 0.45) at 60Hz
  RECONCILE_SNAP_DIST: 130,    // Immediate snap for teleports/respawns/large errors
  RECONCILE_EPSILON: 0.5,      // Ignore sub-pixel jitter
  INTERP_DELAY_MS: 55,         // Smooth remote entity interpolation buffer
  MAX_EXTRAP_MS: 110,          // Bounded short extrapolation on packet hiccup
  MAX_EVENT_HISTORY: 256,

  // Arena dimensions (logical world coordinates)
  WORLD_W: 1280,
  WORLD_H: 720,

  // Player physics
  PLAYER_RADIUS: 18,
  GRAVITY: 1580,
  MOVE_ACCEL: 3200,
  AIR_ACCEL: 2100,
  MAX_RUN_SPEED: 380,
  GROUND_FRICTION: 12,
  AIR_DRAG: 1.8,
  JUMP_VEL: -610,
  COYOTE_TICKS: 6,
  JUMP_BUFFER_TICKS: 6,
  FAST_FALL_ACCEL: 900,
  DASH_SPEED: 860,
  DASH_DURATION_TICKS: 9,
  DASH_COOLDOWN_TICKS: 54,
  SHOVE_COOLDOWN_TICKS: 28,
  SHOVE_RANGE: 68,
  SHOVE_FORCE: 740,
  MAX_SPEED: 1650,

  // Bomb mechanics
  BOMB_BASE_FUSE_TICKS: 60 * 11,      // 11 seconds initial fuse
  BOMB_MIN_FUSE_TICKS: 60 * 6,        // Faster fuses in later rounds
  BOMB_IMMUNITY_TICKS: 26,            // ~0.43s immunity after transfer
  BOMB_RESPAWN_DELAY_TICKS: 60 * 2,   // 2s suspense before next bomb
  BOMB_BLAST_RADIUS: 190,
  BOMB_BLAST_FORCE: 980,
  BOMB_HOLDER_SPEED_MULT: 1.12,       // Bomb holder runs slightly faster!

  // Limits for low-end / lab PC performance
  MAX_PROJECTILES: 72,
  MAX_DROPPED_WEAPONS: 10,
  MAX_PARTICLES: 180,
  LOW_FX_MAX_PARTICLES: 40,

  // Events & arena shrink
  EVENT_INTERVAL_TICKS: 60 * 16,
  EVENT_DURATION_TICKS: 60 * 10,
  SHRINK_START_TICKS: 60 * 18,
  SHRINK_MAX_INSET: 240,

  // Vibrant player colors (up to 12 players)
  PLAYER_COLORS: [
    '#a3e635', // acid lime
    '#38bdf8', // cyan
    '#f472b6', // hot pink
    '#facc15', // yellow
    '#c084fc', // violet
    '#fb923c', // orange
    '#2dd4bf', // teal
    '#f87171', // coral red
    '#818cf8', // indigo
    '#4ade80', // emerald
    '#e879f9', // fuchsia
    '#fde047', // lemon
  ],
};

export const USER_PREFS_DEFAULT = {
  nickname: '',
  reduceParticles: false,
  reduceShake: false,
  muted: false,
  snapshotHz: CONFIG.DEFAULT_SNAPSHOT_HZ,
};
