// HOT POTATO — Main Application Controller (UI, Game Loop, Host/Guest Orchestration)
import { CONFIG, USER_PREFS_DEFAULT } from './config.js';
import { arenaOnline, normalizeRoomCode } from './online.js';
import { pickRandomMapId } from './maps.js';
import { createPlayer, sanitizeNickname } from './player.js';
import { createMatchState, stepMatchSimulation } from './physics.js';
import { HostNetcode, ClientNetcode } from './netcode.js';
import { InputManager } from './input.js';
import { SoundEngine } from './audio.js';
import { GameRenderer } from './renderer.js';
import { getBombRemainingSec } from './bomb.js';

// --- DOM Helpers ---
const $ = (id) => document.getElementById(id);

const screens = {
  home: $('screen-home'),
  lobby: $('screen-lobby'),
  game: $('screen-game'),
};

const dom = {
  inputNick: $('input-nick'),
  inputRoomCode: $('input-room-code'),
  btnCreateRoom: $('btn-create-room'),
  btnJoinRoom: $('btn-join-room'),
  btnOffline: $('btn-offline'),
  btnHow: $('btn-how-to-play'),
  homeStatus: $('home-status'),

  lobbyRolePill: $('lobby-role-pill'),
  lobbyCode: $('lobby-code'),
  lobbyCount: $('lobby-count'),
  lobbyMaxLabel: $('lobby-max-label'),
  lobbyPlayerList: $('lobby-player-list'),
  lobbyStatus: $('lobby-status'),
  btnCopyLink: $('btn-copy-link'),
  btnLeaveLobby: $('btn-leave-lobby'),
  btnStartMatch: $('btn-start-match'),
  hostSettings: $('host-settings'),
  hostBotControls: $('host-bot-controls'),
  btnAddBot: $('btn-add-bot'),
  btnRemBot: $('btn-rem-bot'),
  selectMap: $('select-map'),
  selectMaxPlayers: $('select-max-players'),
  selectSnapHz: $('select-snap-hz'),
  chkReduceParticles: $('chk-reduce-particles'),
  chkReduceShake: $('chk-reduce-shake'),
  chkMute: $('chk-mute'),

  canvas: $('game-canvas'),
  hudRoomPill: $('hud-room-pill'),
  hudPing: $('hud-ping'),
  hudAlive: $('hud-alive'),
  btnToggleFx: $('btn-toggle-fx'),
  btnToggleMute: $('btn-toggle-mute'),
  btnExitGame: $('btn-exit-game'),

  overlayResult: $('overlay-result'),
  resultTitle: $('result-title'),
  resultStatsBody: $('result-stats-body'),
  btnRematch: $('btn-rematch'),
  btnBackLobby: $('btn-back-lobby'),
  resultWaitMsg: $('result-wait-msg'),

  modalHow: $('modal-how'),
  btnCloseHow: $('btn-close-how'),
  modalNotice: $('modal-notice'),
  noticeTitle: $('notice-title'),
  noticeBody: $('notice-body'),
  btnNoticeMenu: $('btn-notice-menu'),
  btnNoticeCreate: $('btn-notice-create'),
};

// --- Persistent Prefs & Session Token ---
function loadPrefs() {
  try {
    const raw = localStorage.getItem('hot_potato_prefs');
    return { ...USER_PREFS_DEFAULT, ...(raw ? JSON.parse(raw) : {}) };
  } catch {
    return { ...USER_PREFS_DEFAULT };
  }
}

function savePrefs(prefs) {
  try {
    localStorage.setItem('hot_potato_prefs', JSON.stringify(prefs));
  } catch {}
}

function getSessionToken() {
  try {
    let tok = sessionStorage.getItem('hot_potato_token');
    if (!tok) {
      tok = `tok_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;
      sessionStorage.setItem('hot_potato_token', tok);
    }
    return tok;
  } catch {
    return `tok_${Math.random().toString(36).slice(2, 10)}`;
  }
}

// --- App State ---
const prefs = loadPrefs();
const sessionToken = getSessionToken();
const sound = new SoundEngine();
const renderer = new GameRenderer(dom.canvas);
const input = new InputManager(dom.canvas);

const app = {
  mode: null, // 'host' | 'guest' | 'offline' | null
  screen: 'home',
  roomCode: null,
  localPlayerId: null,
  mapId: 'factory',
  maxPlayers: CONFIG.DEFAULT_MAX_PLAYERS,
  matchCounter: 0,
  botCount: 0,

  // Lobby roster: [{ id, peerId, token, name, colorIndex, isHost, isBot, ping, disconnected, disconnectedAt }]
  roster: [],

  // Active match state (host/offline)
  matchState: null,
  hostNet: null,
  clientNet: null,

  // Loop timers
  rafId: null,
  bgTimerId: null,
  lastFrameMs: 0,
  simAccumSec: 0,
  lastTickSoundAt: 0,
  resultShownMatchId: 0,
};

// --- Apply Prefs to UI & Systems ---
function applyPrefs() {
  dom.inputNick.value = prefs.nickname || '';
  dom.chkReduceParticles.checked = prefs.reduceParticles;
  dom.chkReduceShake.checked = prefs.reduceShake;
  dom.chkMute.checked = prefs.muted;
  dom.selectSnapHz.value = String(prefs.snapshotHz || CONFIG.DEFAULT_SNAPSHOT_HZ);

  renderer.setOptions({
    reduceParticles: prefs.reduceParticles,
    reduceShake: prefs.reduceShake,
  });
  sound.setMuted(prefs.muted);
  dom.btnToggleMute.textContent = prefs.muted ? 'Mudo' : 'Som';
  dom.btnToggleFx.textContent = prefs.reduceParticles ? 'FX: Leve' : 'FX: Normal';
}

function showScreen(name) {
  app.screen = name;
  Object.entries(screens).forEach(([k, el]) => {
    el.classList.toggle('active', k === name);
  });
  input.setEnabled(name === 'game');
}

function setStatus(el, text, ok = false) {
  el.textContent = text || '';
  el.classList.toggle('ok', Boolean(ok));
}

function showNotice(title, body) {
  dom.noticeTitle.textContent = title;
  dom.noticeBody.textContent = body;
  dom.modalNotice.classList.remove('hidden');
}

function hideNotice() {
  dom.modalNotice.classList.add('hidden');
}

function getNickname() {
  const nick = sanitizeNickname(dom.inputNick.value, `Batata${Math.floor(10 + Math.random() * 89)}`);
  prefs.nickname = nick;
  dom.inputNick.value = nick;
  savePrefs(prefs);
  return nick;
}

// --- Lobby Rendering ---
function renderLobby() {
  const isHost = app.mode === 'host';
  dom.lobbyRolePill.textContent = isHost ? 'ANFITRIÃO' : 'CONVIDADO';
  dom.lobbyCode.textContent = app.roomCode || '----';
  dom.lobbyCount.textContent = String(app.roster.length);
  dom.lobbyMaxLabel.textContent = String(app.maxPlayers);

  dom.hostSettings.classList.toggle('hidden', !isHost);
  dom.hostBotControls.classList.toggle('hidden', !isHost);
  dom.btnStartMatch.classList.toggle('hidden', !isHost);

  if (isHost) {
    dom.btnStartMatch.disabled = app.roster.length < CONFIG.MIN_PLAYERS;
    setStatus(
      dom.lobbyStatus,
      app.roster.length < CONFIG.MIN_PLAYERS
        ? 'Compartilhe o link ou adicione um bot para iniciar (mín. 2 jogadores).'
        : 'Tudo pronto! Clique em INICIAR PARTIDA.',
      app.roster.length >= CONFIG.MIN_PLAYERS
    );
  } else {
    setStatus(dom.lobbyStatus, 'Aguardando o anfitrião iniciar a partida...', true);
  }

  dom.lobbyPlayerList.innerHTML = '';
  for (const p of app.roster) {
    const li = document.createElement('li');
    li.className = 'player-item';
    const color = CONFIG.PLAYER_COLORS[p.colorIndex % CONFIG.PLAYER_COLORS.length];

    const left = document.createElement('div');
    left.className = 'player-item-left';
    const dot = document.createElement('span');
    dot.className = 'color-dot';
    dot.style.background = color;
    const nameSpan = document.createElement('span');
    const badges = [];
    if (p.isHost) badges.push('HOST');
    if (p.isBot) badges.push('BOT');
    if (p.id === app.localPlayerId) badges.push('VOCÊ');
    if (p.disconnected) badges.push('OFFLINE');
    nameSpan.textContent = badges.length ? `${p.name} [${badges.join(' • ')}]` : p.name;
    left.append(dot, nameSpan);

    const right = document.createElement('div');
    right.className = 'player-item-right';
    const pingSpan = document.createElement('span');
    pingSpan.textContent = p.isHost || p.isBot ? '0 ms' : `${p.ping || 0} ms`;
    right.appendChild(pingSpan);

    if (isHost && !p.isHost && !p.isBot) {
      const kickBtn = document.createElement('button');
      kickBtn.className = 'btn btn-xs btn-danger';
      kickBtn.textContent = 'Remover';
      kickBtn.onclick = () => {
        arenaOnline.kick(p.peerId, 'Você foi removido da sala pelo anfitrião.');
        removeRosterPlayer(p.id);
        broadcastLobbyState();
      };
      right.appendChild(kickBtn);
    }

    li.append(left, right);
    dom.lobbyPlayerList.appendChild(li);
  }
}

function nextFreeColorIndex() {
  const used = new Set(app.roster.map((p) => p.colorIndex));
  for (let i = 0; i < CONFIG.ABS_MAX_PLAYERS; i++) {
    if (!used.has(i)) return i;
  }
  return app.roster.length % CONFIG.PLAYER_COLORS.length;
}

function removeRosterPlayer(playerId) {
  app.roster = app.roster.filter((p) => p.id !== playerId);
  if (app.matchState) {
    const mp = app.matchState.players.find((p) => p.id === playerId);
    if (mp) {
      mp.alive = false;
      mp.disconnected = true;
    }
  }
  renderLobby();
}

function broadcastLobbyState() {
  if (app.mode !== 'host' || !app.hostNet) return;
  app.hostNet.broadcastCritical({
    t: 'lobby',
    mapId: app.mapId,
    maxPlayers: app.maxPlayers,
    roster: app.roster.map((p) => ({
      id: p.id,
      name: p.name,
      colorIndex: p.colorIndex,
      isHost: p.isHost,
      isBot: p.isBot,
      ping: p.ping || 0,
      disconnected: Boolean(p.disconnected),
    })),
  });
}

// --- Match Lifecycle ---
function startHostMatch() {
  if (app.roster.length < CONFIG.MIN_PLAYERS) return;
  sound.unlock();
  app.matchCounter += 1;
  app.resultShownMatchId = 0;
  dom.overlayResult.classList.add('hidden');
  renderer.reset();

  const players = app.roster.map((r) =>
    createPlayer({
      id: r.id,
      peerId: r.peerId,
      token: r.token,
      name: r.name,
      colorIndex: r.colorIndex,
      isBot: r.isBot,
    })
  );

  const chosenMapId = app.mapId === 'random' ? pickRandomMapId() : app.mapId;

  app.matchState = createMatchState({
    matchId: app.matchCounter,
    mapId: chosenMapId,
    players,
  });

  if (app.mode === 'host' && app.hostNet) {
    app.hostNet.resetMatch();
    app.hostNet.broadcastCritical({
      t: 'start',
      matchId: app.matchCounter,
      mapId: chosenMapId,
    });
  }

  dom.hudRoomPill.textContent = app.mode === 'offline' ? 'OFFLINE' : `SALA ${app.roomCode}`;
  showScreen('game');
  startLoop();
}

function showResultOverlay(stats, winnerId) {
  dom.overlayResult.classList.remove('hidden');
  const winner = stats.find((s) => s.id === winnerId);
  dom.resultTitle.textContent = winner ? `${winner.name.toUpperCase()} VENCEU!` : 'EMPATE EXPLOSIVO!';

  dom.resultStatsBody.innerHTML = '';
  const sorted = [...stats].sort((a, b) => (b.alive ? 1 : 0) - (a.alive ? 1 : 0) || b.survivedSec - a.survivedSec);
  for (const s of sorted) {
    const tr = document.createElement('tr');
    const color = CONFIG.PLAYER_COLORS[(s.colorIndex || 0) % CONFIG.PLAYER_COLORS.length];
    tr.innerHTML = `
      <td><span class="color-dot" style="display:inline-block;vertical-align:middle;margin-right:6px;background:${color}"></span>${s.name}${s.alive ? ' 👑' : ''}</td>
      <td>${s.transfers || 0}</td>
      <td>${s.eliminations || 0}</td>
      <td>${s.survivedSec || 0}s</td>
    `;
    dom.resultStatsBody.appendChild(tr);
  }

  const canRestart = app.mode === 'host' || app.mode === 'offline';
  dom.btnRematch.classList.toggle('hidden', !canRestart);
  dom.resultWaitMsg.classList.toggle('hidden', canRestart);
}

// --- Online Wiring ---
let unbindOnline = null;

function bindOnlineCallbacks() {
  if (unbindOnline) unbindOnline();
  unbindOnline = arenaOnline.on({
    onStateChange(status, detail) {
      if (status === 'connecting') {
        setStatus(dom.homeStatus, detail.message || 'Conectando...');
      }
    },
    onPeerJoin(peerId) {
      if (app.mode === 'host') {
        // Wait for guest's 'join' critical message with nickname & reconnect token
        app.hostNet.sendCriticalTo(peerId, { t: 'hello', roomCode: app.roomCode });
      }
    },
    onPeerLeave(peerId) {
      if (app.mode === 'host') {
        const entry = app.roster.find((p) => p.peerId === peerId);
        if (!entry) return;
        if (app.screen === 'game' && app.matchState && app.matchState.phase === 'playing') {
          // Reserve slot for grace period; immediately neutralize inputs!
          entry.disconnected = true;
          entry.disconnectedAt = Date.now();
          const mp = app.matchState.players.find((p) => p.id === entry.id);
          if (mp) {
            mp.disconnected = true;
            mp.disconnectedAt = Date.now();
          }
          app.hostNet.critical.clearPeer(peerId);
          broadcastLobbyState();
        } else {
          app.hostNet.critical.clearPeer(peerId);
          removeRosterPlayer(entry.id);
          broadcastLobbyState();
        }
      }
    },
    onPing(peerId, rttMs) {
      if (app.mode === 'host') {
        const entry = app.roster.find((p) => p.peerId === peerId);
        if (entry) {
          entry.ping = rttMs;
          if (app.screen === 'lobby') renderLobby();
        }
      } else if (app.mode === 'guest') {
        dom.hudPing.textContent = `Ping: ${rttMs} ms`;
      }
    },
    onMessage(peerId, msg) {
      if (app.mode === 'host') {
        handleHostMessage(peerId, msg);
      } else if (app.mode === 'guest') {
        handleGuestMessage(peerId, msg);
      }
    },
    onError(err) {
      if (app.screen === 'home') {
        setStatus(dom.homeStatus, err.message || 'Erro de conexão.');
      } else {
        setStatus(dom.lobbyStatus, err.message || 'Erro de conexão.');
      }
    },
    onRoomClose(reason) {
      if (app.mode === 'guest') {
        stopLoop();
        app.mode = null;
        showScreen('home');
        const text =
          reason === 'host-disconnected' || reason === 'host-closed'
            ? 'O anfitrião saiu da sala e a partida foi encerrada.'
            : typeof reason === 'string' && reason !== 'manual'
            ? reason
            : 'A conexão com a sala foi encerrada.';
        showNotice('Sala encerrada', text);
      }
    },
  });
}

function handleHostMessage(peerId, msg) {
  if (!app.hostNet) return;

  // Fast disposable input message
  if (msg.t === 'in') {
    if (!app.matchState || app.matchState.phase !== 'playing') return;
    const player = app.matchState.players.find((p) => p.peerId === peerId);
    if (player) {
      app.hostNet.handleGuestInput(peerId, msg, player, Date.now());
    }
    return;
  }

  // Critical message ACK + deduplication
  const crit = app.hostNet.critical.handleIncoming(peerId, msg);
  if (crit.handled || crit.duplicate) return;

  if (msg.t === 'join') {
    const nick = sanitizeNickname(msg.name, 'Convidado');
    const token = String(msg.token || peerId);

    // Check if reconnecting within grace period!
    const existing = app.roster.find((r) => r.token === token && r.disconnected);
    if (existing) {
      existing.peerId = peerId;
      existing.name = nick;
      existing.disconnected = false;
      existing.disconnectedAt = 0;
      if (app.matchState) {
        const mp = app.matchState.players.find((p) => p.id === existing.id);
        if (mp) {
          mp.peerId = peerId;
          mp.name = nick;
          mp.disconnected = false;
          mp.disconnectedAt = 0;
          mp.lastInputSeq = 0; // Reset seq on rejoin
        }
      }
      app.hostNet.sendCriticalTo(peerId, {
        t: 'welcome',
        playerId: existing.id,
        roomCode: app.roomCode,
        inMatch: app.screen === 'game' && app.matchState && app.matchState.phase === 'playing',
        matchId: app.matchCounter,
        mapId: app.mapId,
      });
      broadcastLobbyState();
      renderLobby();
      return;
    }

    // New player join
    const playerId = `p_${peerId.slice(-6)}_${Math.floor(Math.random() * 999)}`;
    app.roster.push({
      id: playerId,
      peerId,
      token,
      name: nick,
      colorIndex: nextFreeColorIndex(),
      isHost: false,
      isBot: false,
      ping: 0,
      disconnected: false,
      disconnectedAt: 0,
    });

    app.hostNet.sendCriticalTo(peerId, {
      t: 'welcome',
      playerId,
      roomCode: app.roomCode,
      inMatch: app.screen === 'game' && app.matchState && app.matchState.phase === 'playing',
      matchId: app.matchCounter,
      mapId: app.mapId,
    });
    broadcastLobbyState();
    renderLobby();
  }
}

function handleGuestMessage(peerId, msg) {
  if (!app.clientNet) return;

  // Fast disposable snapshot
  if (msg.t === 'snap') {
    app.clientNet.handleSnapshot(msg, Date.now());
    return;
  }

  // Critical message ACK + deduplication
  const crit = app.clientNet.critical.handleIncoming(peerId, msg);
  if (crit.handled || crit.duplicate) return;

  if (msg.t === 'welcome') {
    app.localPlayerId = msg.playerId;
    app.clientNet.localPlayerId = msg.playerId;
    app.roomCode = msg.roomCode || app.roomCode;
    app.mapId = msg.mapId || 'factory';
    dom.hudRoomPill.textContent = `SALA ${app.roomCode}`;

    if (msg.inMatch) {
      app.clientNet.resetMatch(msg.matchId || 0);
      dom.overlayResult.classList.add('hidden');
      showScreen('game');
      startLoop();
    } else {
      showScreen('lobby');
      renderLobby();
    }
  } else if (msg.t === 'lobby') {
    app.mapId = msg.mapId || 'factory';
    app.maxPlayers = msg.maxPlayers || CONFIG.DEFAULT_MAX_PLAYERS;
    app.roster = Array.isArray(msg.roster) ? msg.roster : [];
    if (app.screen === 'lobby') renderLobby();
  } else if (msg.t === 'start') {
    sound.unlock();
    app.mapId = msg.mapId || 'factory';
    app.resultShownMatchId = 0;
    app.clientNet.resetMatch(msg.matchId || 0);
    renderer.reset();
    dom.overlayResult.classList.add('hidden');
    dom.hudRoomPill.textContent = `SALA ${app.roomCode}`;
    showScreen('game');
    startLoop();
  } else if (msg.t === 'bomb_xfer') {
    app.clientNet.handleBombTransfer(msg);
  } else if (msg.t === 'result') {
    if (app.resultShownMatchId !== msg.matchId) {
      app.resultShownMatchId = msg.matchId;
      showResultOverlay(msg.stats || [], msg.winnerId);
    }
  } else if (msg.t === 'back_lobby') {
    stopLoop();
    dom.overlayResult.classList.add('hidden');
    showScreen('lobby');
    renderLobby();
  }
}

// --- Room Actions ---
async function handleCreateRoom() {
  sound.unlock();
  const nick = getNickname();
  dom.btnCreateRoom.disabled = true;
  dom.btnJoinRoom.disabled = true;
  setStatus(dom.homeStatus, 'Criando sala P2P...');

  try {
    bindOnlineCallbacks();
    const res = await arenaOnline.createRoom({ maxPeers: app.maxPlayers });
    app.mode = 'host';
    app.roomCode = res.roomCode;
    app.localPlayerId = 'host_p1';
    app.hostNet = new HostNetcode(arenaOnline, { snapshotHz: prefs.snapshotHz });
    app.roster = [
      {
        id: app.localPlayerId,
        peerId: res.peerId,
        token: sessionToken,
        name: nick,
        colorIndex: 0,
        isHost: true,
        isBot: false,
        ping: 0,
        disconnected: false,
        disconnectedAt: 0,
      },
    ];
    setStatus(dom.homeStatus, '');
    showScreen('lobby');
    renderLobby();
  } catch (err) {
    setStatus(dom.homeStatus, err.message || 'Erro ao criar sala.');
  } finally {
    dom.btnCreateRoom.disabled = false;
    dom.btnJoinRoom.disabled = false;
  }
}

async function handleJoinRoom(codeOverride) {
  sound.unlock();
  const nick = getNickname();
  const code = normalizeRoomCode(codeOverride || dom.inputRoomCode.value);
  if (!code) {
    setStatus(dom.homeStatus, 'Digite o código da sala (ex: ABCD).');
    return;
  }
  dom.inputRoomCode.value = code;
  dom.btnCreateRoom.disabled = true;
  dom.btnJoinRoom.disabled = true;
  setStatus(dom.homeStatus, `Entrando na sala ${code}...`);

  try {
    bindOnlineCallbacks();
    await arenaOnline.joinRoom(code);
    app.mode = 'guest';
    app.roomCode = code;
    app.clientNet = new ClientNetcode(arenaOnline, {
      onAvEvent: (ev) => {
        sound.playEvent(ev);
        renderer.handleAvEvent(ev);
      },
    });
    app.clientNet.critical.sendCritical(arenaOnline.hostId, {
      t: 'join',
      name: nick,
      token: sessionToken,
    });
    setStatus(dom.homeStatus, '');
  } catch (err) {
    setStatus(dom.homeStatus, err.message || 'Não foi possível entrar na sala.');
  } finally {
    dom.btnCreateRoom.disabled = false;
    dom.btnJoinRoom.disabled = false;
  }
}

function handleOfflineTraining() {
  sound.unlock();
  const nick = getNickname();
  app.mode = 'offline';
  app.roomCode = 'OFFLINE';
  app.localPlayerId = 'local_p1';
  app.mapId = 'random';
  app.roster = [
    { id: 'local_p1', peerId: 'local_p1', token: 'local', name: nick, colorIndex: 0, isHost: true, isBot: false },
    { id: 'bot_1', peerId: 'bot_1', token: 'b1', name: 'Bot Foguete', colorIndex: 1, isHost: false, isBot: true },
    { id: 'bot_2', peerId: 'bot_2', token: 'b2', name: 'Bot Pimenta', colorIndex: 2, isHost: false, isBot: true },
    { id: 'bot_3', peerId: 'bot_3', token: 'b3', name: 'Bot Ácido', colorIndex: 3, isHost: false, isBot: true },
  ];
  startHostMatch();
}

function leaveSession() {
  stopLoop();
  arenaOnline.disconnect('manual');
  app.mode = null;
  app.roomCode = null;
  app.matchState = null;
  app.hostNet = null;
  app.clientNet = null;
  app.roster = [];
  dom.overlayResult.classList.add('hidden');
  showScreen('home');
  // Clear ?sala= query without reload
  if (window.history && window.location.search) {
    window.history.replaceState({}, document.title, window.location.pathname);
  }
}

// --- Fixed 60Hz Simulation + Decoupled Render Loop ---
function stepFixedLogic(nowMs) {
  if (app.mode === 'host' || app.mode === 'offline') {
    if (!app.matchState) return;

    // Sample local host player's input
    const localPlayer = app.matchState.players.find((p) => p.id === app.localPlayerId);
    if (localPlayer && localPlayer.alive) {
      localPlayer.input = input.sample(localPlayer.x, localPlayer.y);
      localPlayer.lastInputAt = nowMs;
    }

    // Expire disconnected guests after grace period
    if (app.mode === 'host') {
      for (const r of [...app.roster]) {
        if (r.disconnected && r.disconnectedAt > 0 && nowMs - r.disconnectedAt >= CONFIG.RECONNECT_GRACE_MS) {
          removeRosterPlayer(r.id);
          broadcastLobbyState();
        }
      }
    }

    stepMatchSimulation(app.matchState, nowMs);

    // Play host audiovisual events locally
    for (const ev of app.matchState.pendingEvents) {
      sound.playEvent(ev);
      renderer.handleAvEvent(ev);
    }

    // Broadcast snapshots & critical events to guests
    if (app.mode === 'host' && app.hostNet) {
      app.hostNet.afterSimTick(app.matchState, nowMs);
    }

    // Show victory modal on host/offline
    if (app.matchState.phase === 'finished' && app.resultShownMatchId !== app.matchState.matchId) {
      app.resultShownMatchId = app.matchState.matchId;
      const stats = app.matchState.players.map((p) => ({
        id: p.id,
        name: p.name,
        colorIndex: p.colorIndex,
        alive: p.alive,
        transfers: p.transfers,
        eliminations: p.eliminations,
        survivedSec: Math.round((p.survivedTicks / CONFIG.FIXED_HZ) * 10) / 10,
      }));
      showResultOverlay(stats, app.matchState.winnerId);
    }
  } else if (app.mode === 'guest' && app.clientNet) {
    const local = app.clientNet.predictedLocal;
    const sampled = input.sample(local ? local.x : CONFIG.WORLD_W / 2, local ? local.y : CONFIG.WORLD_H / 2);
    app.clientNet.pushLocalInput(sampled, nowMs);
  }
}

function updateBombTickAudio(renderState, nowMs) {
  if (!renderState || renderState.phase !== 'playing' || !renderState.bomb || renderState.bomb.state !== 'armed') {
    return;
  }
  const rem = getBombRemainingSec(renderState.bomb, renderState.simTick);
  if (rem <= 0) return;
  const intervalMs = rem < 1.5 ? 150 : rem < 3.5 ? 280 : rem < 6 ? 480 : 800;
  if (nowMs - app.lastTickSoundAt >= intervalMs) {
    app.lastTickSoundAt = nowMs;
    const urgency = Math.max(0, Math.min(1, 1 - rem / 10));
    sound.playTick(urgency);
  }
}

function gameLoop(nowPerf) {
  app.rafId = requestAnimationFrame(gameLoop);
  const nowMs = Date.now();
  const dt = Math.min(CONFIG.MAX_FRAME_ACCUM_SEC, Math.max(0, (nowPerf - app.lastFrameMs) / 1000));
  app.lastFrameMs = nowPerf;

  // Fixed 60Hz simulation step (completely independent of monitor refresh rate!)
  app.simAccumSec += dt;
  let steps = 0;
  while (app.simAccumSec >= CONFIG.FIXED_DT && steps < 5) {
    stepFixedLogic(nowMs);
    app.simAccumSec -= CONFIG.FIXED_DT;
    steps++;
  }
  if (steps === 5) app.simAccumSec = 0;

  // Render latest state
  let renderState = null;
  if (app.mode === 'host' || app.mode === 'offline') {
    renderState = app.matchState;
    if (app.mode === 'host') {
      const peers = arenaOnline.getPeers();
      const avgPing = peers.length ? Math.round(peers.reduce((s, p) => s + (p.ping || 0), 0) / peers.length) : 0;
      dom.hudPing.textContent = `Host (${peers.length}P • ~${avgPing}ms)`;
    } else {
      dom.hudPing.textContent = 'Local 60Hz';
    }
  } else if (app.mode === 'guest' && app.clientNet) {
    renderState = app.clientNet.getInterpolatedState(dt, nowMs);
  }

  if (renderState) {
    const aliveCount = (renderState.players || []).filter((p) => p.alive).length;
    dom.hudAlive.textContent = `Vivos: ${aliveCount}/${(renderState.players || []).length}`;
    const localP = (renderState.players || []).find((p) => p.id === app.localPlayerId);
    updateBombTickAudio(renderState, nowMs);
    const cam = renderer.render(renderState, dt, {
      localPlayerId: app.localPlayerId,
      localAlive: Boolean(localP && localP.alive),
      mouseWorld: { x: input.mouseWorldX, y: input.mouseWorldY },
    });
    if (cam) input.setCamera(cam.x, cam.y);
  }
}

function startLoop() {
  stopLoop();
  app.lastFrameMs = performance.now();
  app.simAccumSec = 0;
  app.rafId = requestAnimationFrame(gameLoop);

  // Fallback timer when host tab is backgrounded so simulation doesn't stall completely
  app.bgTimerId = setInterval(() => {
    if (document.hidden && app.mode === 'host' && app.matchState && app.matchState.phase === 'playing') {
      stepFixedLogic(Date.now());
    }
  }, 50);
}

function stopLoop() {
  if (app.rafId) {
    cancelAnimationFrame(app.rafId);
    app.rafId = null;
  }
  if (app.bgTimerId) {
    clearInterval(app.bgTimerId);
    app.bgTimerId = null;
  }
}

// --- Event Listeners ---
dom.btnCreateRoom.addEventListener('click', handleCreateRoom);
dom.btnJoinRoom.addEventListener('click', () => handleJoinRoom());
dom.inputRoomCode.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') handleJoinRoom();
});
dom.btnOffline.addEventListener('click', handleOfflineTraining);
dom.btnHow.addEventListener('click', () => dom.modalHow.classList.remove('hidden'));
dom.btnCloseHow.addEventListener('click', () => dom.modalHow.classList.add('hidden'));

dom.btnCopyLink.addEventListener('click', async () => {
  const url = `${window.location.origin}${window.location.pathname}?sala=${app.roomCode}`;
  try {
    await navigator.clipboard.writeText(url);
    setStatus(dom.lobbyStatus, 'Link de convite copiado!', true);
  } catch {
    setStatus(dom.lobbyStatus, `Copie o link: ${url}`, true);
  }
});

dom.btnLeaveLobby.addEventListener('click', leaveSession);
dom.btnExitGame.addEventListener('click', leaveSession);
dom.btnStartMatch.addEventListener('click', startHostMatch);
dom.btnRematch.addEventListener('click', startHostMatch);

dom.btnBackLobby.addEventListener('click', () => {
  if (app.mode === 'offline') {
    leaveSession();
    return;
  }
  stopLoop();
  dom.overlayResult.classList.add('hidden');
  if (app.mode === 'host' && app.hostNet) {
    app.hostNet.broadcastCritical({ t: 'back_lobby' });
  }
  showScreen('lobby');
  renderLobby();
});

dom.btnAddBot.addEventListener('click', () => {
  if (app.mode !== 'host' || app.roster.length >= app.maxPlayers) return;
  app.botCount += 1;
  app.roster.push({
    id: `bot_${app.botCount}`,
    peerId: `bot_${app.botCount}`,
    token: `bot_${app.botCount}`,
    name: `Bot ${app.botCount}`,
    colorIndex: nextFreeColorIndex(),
    isHost: false,
    isBot: true,
    ping: 0,
    disconnected: false,
  });
  renderLobby();
  broadcastLobbyState();
});

dom.btnRemBot.addEventListener('click', () => {
  if (app.mode !== 'host') return;
  const idx = [...app.roster].reverse().findIndex((p) => p.isBot);
  if (idx === -1) return;
  const realIdx = app.roster.length - 1 - idx;
  app.roster.splice(realIdx, 1);
  renderLobby();
  broadcastLobbyState();
});

dom.selectMap.addEventListener('change', () => {
  app.mapId = dom.selectMap.value;
  broadcastLobbyState();
});

dom.selectMaxPlayers.addEventListener('change', () => {
  app.maxPlayers = Number(dom.selectMaxPlayers.value) || CONFIG.DEFAULT_MAX_PLAYERS;
  arenaOnline.setMaxPeers(app.maxPlayers);
  renderLobby();
  broadcastLobbyState();
});

dom.selectSnapHz.addEventListener('change', () => {
  prefs.snapshotHz = Number(dom.selectSnapHz.value) === 60 ? 60 : 30;
  savePrefs(prefs);
  if (app.hostNet) app.hostNet.setSnapshotHz(prefs.snapshotHz);
});

dom.chkReduceParticles.addEventListener('change', () => {
  prefs.reduceParticles = dom.chkReduceParticles.checked;
  savePrefs(prefs);
  applyPrefs();
});

dom.chkReduceShake.addEventListener('change', () => {
  prefs.reduceShake = dom.chkReduceShake.checked;
  savePrefs(prefs);
  applyPrefs();
});

dom.chkMute.addEventListener('change', () => {
  prefs.muted = dom.chkMute.checked;
  savePrefs(prefs);
  applyPrefs();
});

dom.btnToggleMute.addEventListener('click', () => {
  prefs.muted = !prefs.muted;
  savePrefs(prefs);
  applyPrefs();
});

dom.btnToggleFx.addEventListener('click', () => {
  prefs.reduceParticles = !prefs.reduceParticles;
  prefs.reduceShake = prefs.reduceParticles;
  savePrefs(prefs);
  applyPrefs();
});

dom.btnNoticeMenu.addEventListener('click', () => {
  hideNotice();
  showScreen('home');
});

dom.btnNoticeCreate.addEventListener('click', () => {
  hideNotice();
  handleCreateRoom();
});

// --- Boot & Invite Link (?sala=XXXX) ---
applyPrefs();

const urlParams = new URLSearchParams(window.location.search);
const inviteCode = normalizeRoomCode(urlParams.get('sala'));
if (inviteCode) {
  dom.inputRoomCode.value = inviteCode;
  if (prefs.nickname) {
    // Auto-join invite link immediately when nickname is already set
    handleJoinRoom(inviteCode);
  } else {
    setStatus(dom.homeStatus, `Convite para sala ${inviteCode}! Digite seu apelido e clique em Entrar.`, true);
    dom.inputNick.focus();
  }
}
