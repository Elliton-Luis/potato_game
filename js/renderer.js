// HOT POTATO — Lightweight Acid Arcade Canvas 2D Renderer
import { CONFIG } from './config.js';
import { getMap, getPlayableBounds } from './maps.js';
import { getWeaponDef } from './weapons.js';
import { getBombRemainingSec } from './bomb.js';
import { RANDOM_EVENTS } from './events.js';

export class GameRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.particles = [];
    this.rings = [];
    this.banners = []; // { text, color, life, maxLife }
    this.shakeTime = 0;
    this.shakeMag = 0;
    this.reduceParticles = false;
    this.reduceShake = false;
    this.time = 0;
  }

  setOptions({ reduceParticles, reduceShake }) {
    if (typeof reduceParticles === 'boolean') this.reduceParticles = reduceParticles;
    if (typeof reduceShake === 'boolean') this.reduceShake = reduceShake;
  }

  reset() {
    this.particles = [];
    this.rings = [];
    this.banners = [];
    this.shakeTime = 0;
    this.shakeMag = 0;
  }

  addShake(mag, dur = 0.2) {
    if (this.reduceShake) return;
    this.shakeMag = Math.max(this.shakeMag, mag);
    this.shakeTime = Math.max(this.shakeTime, dur);
  }

  spawnParticles(x, y, color, count = 10, speed = 260, size = 4) {
    const maxCap = this.reduceParticles ? CONFIG.LOW_FX_MAX_PARTICLES : CONFIG.MAX_PARTICLES;
    const actualCount = this.reduceParticles ? Math.max(2, Math.floor(count * 0.35)) : count;
    for (let i = 0; i < actualCount; i++) {
      if (this.particles.length >= maxCap) {
        this.particles.shift();
      }
      const ang = Math.random() * Math.PI * 2;
      const spd = (0.3 + Math.random() * 0.85) * speed;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 40,
        life: 0.28 + Math.random() * 0.32,
        maxLife: 0.6,
        color,
        size: size * (0.65 + Math.random() * 0.7),
      });
    }
  }

  spawnRing(x, y, maxR, color, dur = 0.28) {
    if (this.rings.length > 20) this.rings.shift();
    this.rings.push({ x, y, r: 8, maxR, color, life: dur, maxLife: dur });
  }

  addBanner(text, color = '#a3e635', dur = 2.4) {
    this.banners.push({ text, color, life: dur, maxLife: dur });
    if (this.banners.length > 3) this.banners.shift();
  }

  handleAvEvent(ev) {
    if (!ev) return;
    switch (ev.t) {
      case 'shot': {
        const def = getWeaponDef(ev.w);
        this.spawnParticles(ev.x, ev.y, def ? def.color : '#fff', ev.w === 'shotgun' ? 10 : 5, 220, 3.5);
        if (ev.w === 'rocket' || ev.w === 'shotgun') this.addShake(4, 0.1);
        break;
      }
      case 'impact':
        this.spawnParticles(ev.x, ev.y, '#fef08a', ev.power > 1 ? 10 : 5, 220, 3);
        break;
      case 'dash':
        this.spawnParticles(ev.x, ev.y, '#38bdf8', 7, 180, 3.5);
        break;
      case 'shove':
        this.spawnRing(ev.x, ev.y, CONFIG.SHOVE_RANGE + 8, '#e2e8f0', 0.18);
        break;
      case 'jump_pad':
        this.spawnParticles(ev.x, ev.y, '#a3e635', 10, 260, 4);
        break;
      case 'pickup':
        this.spawnRing(ev.x, ev.y, 38, '#facc15', 0.2);
        break;
      case 'bomb_transfer':
        this.spawnRing(ev.x, ev.y, 75, '#f97316', 0.28);
        this.spawnParticles(ev.x, ev.y, '#fb923c', 16, 320, 4.5);
        this.addShake(5, 0.12);
        break;
      case 'explosion':
        if (ev.kind === 'bomb') {
          this.spawnRing(ev.x, ev.y, ev.radius || 190, '#ef4444', 0.42);
          this.spawnRing(ev.x, ev.y, (ev.radius || 190) * 0.65, '#facc15', 0.3);
          this.spawnParticles(ev.x, ev.y, '#ef4444', 28, 480, 6);
          this.spawnParticles(ev.x, ev.y, '#facc15', 18, 360, 5);
          this.addShake(15, 0.36);
        } else {
          this.spawnRing(ev.x, ev.y, ev.radius || 120, '#f97316', 0.26);
          this.spawnParticles(ev.x, ev.y, '#fb923c', 18, 340, 4.5);
          this.addShake(8, 0.18);
        }
        break;
      case 'elimination':
        this.addBanner(`${ev.victimName || 'Alguém'} EXPLODIU!`, '#f87171', 2.4);
        break;
      case 'global_event':
        this.addBanner(`EVENTO: ${ev.label || ''}`, ev.color || '#facc15', 3.0);
        this.addShake(5, 0.18);
        break;
      case 'victory':
        this.addBanner(`VITÓRIA: ${ev.winnerName || 'Empate'}!`, '#a3e635', 4.0);
        break;
      default:
        break;
    }
  }

  render(state, dt, options = {}) {
    const ctx = this.ctx;
    const W = CONFIG.WORLD_W;
    const H = CONFIG.WORLD_H;
    this.time += dt;

    // Update particles & effects
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      pt.vy += 620 * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
    }
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const rg = this.rings[i];
      rg.life -= dt;
      if (rg.life <= 0) {
        this.rings.splice(i, 1);
        continue;
      }
      const p = 1 - rg.life / rg.maxLife;
      rg.r = 10 + (rg.maxR - 10) * p;
    }
    for (let i = this.banners.length - 1; i >= 0; i--) {
      this.banners[i].life -= dt;
      if (this.banners[i].life <= 0) this.banners.splice(i, 1);
    }

    const map = getMap(state ? state.mapId : 'factory');

    ctx.save();
    // Screen shake offset
    if (this.shakeTime > 0 && !this.reduceShake) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
      const mag = this.shakeMag * (this.shakeTime > 0 ? 1 : 0);
      ctx.translate((Math.random() - 0.5) * mag * 2, (Math.random() - 0.5) * mag * 2);
      this.shakeMag *= 0.9;
    }

    // Background gradient + subtle acid grid
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, map.bgTop);
    grad.addColorStop(1, map.bgBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = 'rgba(255,255,255,0.035)';
    ctx.lineWidth = 1;
    for (let x = 60; x < W; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }
    for (let y = 60; y < H; y += 64) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }

    if (!state) {
      ctx.restore();
      return;
    }

    // Shrinking acid walls
    const shrinkInset = state.events ? state.events.shrinkInset || 0 : 0;
    const bounds = getPlayableBounds(shrinkInset);
    if (shrinkInset > 1) {
      ctx.fillStyle = 'rgba(239, 68, 68, 0.22)';
      ctx.fillRect(60, 50, bounds.left - 60, 600);
      ctx.fillRect(bounds.right, 50, (W - 60) - bounds.right, 600);

      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(bounds.left, 50);
      ctx.lineTo(bounds.left, 650);
      ctx.moveTo(bounds.right, 50);
      ctx.lineTo(bounds.right, 650);
      ctx.stroke();
    }

    // Map solids & platforms
    for (const s of map.solids) {
      if (s.oneWay) {
        ctx.fillStyle = '#243047';
        ctx.fillRect(s.x, s.y, s.w, s.h);
        ctx.fillStyle = map.accent;
        ctx.fillRect(s.x, s.y, s.w, 4);
      } else {
        ctx.fillStyle = '#1b2436';
        ctx.fillRect(s.x, s.y, s.w, s.h);
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 2;
        ctx.strokeRect(s.x + 1, s.y + 1, s.w - 2, s.h - 2);
      }
    }

    // Jump pads
    if (map.jumpPads) {
      const pulse = 0.65 + 0.35 * Math.sin(this.time * 8);
      for (const jp of map.jumpPads) {
        ctx.fillStyle = '#14532d';
        ctx.fillRect(jp.x, jp.y, jp.w, jp.h);
        ctx.fillStyle = `rgba(163, 230, 53, ${pulse})`;
        ctx.fillRect(jp.x + 3, jp.y, jp.w - 6, 5);
      }
    }

    // Dropped weapons
    for (const dw of state.droppedWeapons || []) {
      const def = getWeaponDef(dw.weaponId);
      if (!def) continue;
      const bob = dw.thrown ? 0 : Math.sin(this.time * 5 + dw.id) * 3;
      ctx.save();
      ctx.translate(dw.x, dw.y + bob);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.strokeStyle = def.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-22, -12, 44, 24, 6);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = def.color;
      ctx.font = 'bold 11px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(def.short, 0, 1);
      ctx.restore();
    }

    // Shockwave rings
    for (const rg of this.rings) {
      const alpha = Math.max(0, rg.life / rg.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = rg.color;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(rg.x, rg.y, rg.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Projectiles
    for (const pr of state.projectiles || []) {
      const def = getWeaponDef(pr.weaponId);
      ctx.save();
      ctx.fillStyle = def ? def.color : '#fff';
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, pr.radius || 5, 0, Math.PI * 2);
      ctx.fill();
      if (pr.weaponId === 'rocket') {
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      ctx.restore();
    }

    // Players
    const bomb = state.bomb;
    const remSec = bomb ? getBombRemainingSec(bomb, state.simTick) : 0;
    const urgency = bomb && bomb.fuseTicks > 0 ? Math.max(0, Math.min(1, 1 - remSec / (bomb.fuseTicks / CONFIG.FIXED_HZ))) : 0;

    for (const p of state.players || []) {
      if (!p.alive) continue;
      const isLocal = p.id === options.localPlayerId;
      const isHolder = bomb && bomb.state === 'armed' && bomb.holderId === p.id;
      this._drawPlayer(ctx, p, isLocal, isHolder, remSec, urgency);
    }

    // Particles
    for (const pt of this.particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x - pt.size * 0.5, pt.y - pt.size * 0.5, pt.size, pt.size);
      ctx.restore();
    }

    // Crosshair for local player
    if (options.mouseWorld && options.localAlive) {
      const { x, y } = options.mouseWorld;
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, 8, 0, Math.PI * 2);
      ctx.moveTo(x - 13, y);
      ctx.lineTo(x - 5, y);
      ctx.moveTo(x + 5, y);
      ctx.lineTo(x + 13, y);
      ctx.moveTo(x, y - 13);
      ctx.lineTo(x, y - 5);
      ctx.moveTo(x, y + 5);
      ctx.lineTo(x, y + 13);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();

    // Screen-space HUD overlays (unaffected by shake)
    this._drawHud(ctx, state, remSec, urgency, options);
  }

  _drawPlayer(ctx, p, isLocal, isHolder, remSec, urgency) {
    const r = CONFIG.PLAYER_RADIUS;
    ctx.save();
    ctx.translate(p.x, p.y);

    // Bomb danger aura
    if (isHolder) {
      const pulse = 1 + Math.sin(this.time * (10 + urgency * 22)) * 0.14;
      ctx.save();
      ctx.strokeStyle = urgency > 0.7 ? '#ef4444' : '#f97316';
      ctx.lineWidth = 3;
      ctx.globalAlpha = 0.75;
      ctx.beginPath();
      ctx.arc(0, 0, (r + 12) * pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Dash trail glow
    if (p.dashTicks > 0) {
      ctx.fillStyle = 'rgba(56, 189, 248, 0.35)';
      ctx.beginPath();
      ctx.arc(-p.vx * 0.02, -p.vy * 0.02, r * 1.15, 0, Math.PI * 2);
      ctx.fill();
    }

    // Squash & stretch based on velocity
    const stretchX = 1 + Math.min(0.22, Math.abs(p.vx) / 2200) - Math.min(0.16, Math.abs(p.vy) / 2600);
    const stretchY = 1 / stretchX;

    ctx.save();
    ctx.scale(stretchX, stretchY);
    ctx.fillStyle = p.disconnected ? '#64748b' : p.color;
    ctx.strokeStyle = isLocal ? '#ffffff' : '#0f172a';
    ctx.lineWidth = isLocal ? 3 : 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Expressive eyes looking along aim vector
    const eyeOffX = (p.aimX || p.facing) * 5;
    const eyeOffY = (p.aimY || 0) * 4 - 2;
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(eyeOffX - 4, eyeOffY, 2.8, 0, Math.PI * 2);
    ctx.arc(eyeOffX + 4, eyeOffY, 2.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Equipped weapon indicator
    if (p.weaponId) {
      const def = getWeaponDef(p.weaponId);
      const ang = Math.atan2(p.aimY || 0, p.aimX || p.facing);
      ctx.save();
      ctx.rotate(ang);
      ctx.fillStyle = def ? def.color : '#fff';
      const len = p.weaponId === 'rocket' ? 24 : p.weaponId === 'shotgun' ? 20 : 15;
      const thick = p.weaponId === 'rocket' ? 8 : 5;
      ctx.fillRect(r - 4, -thick / 2, len, thick);
      ctx.restore();
    }

    // Floating Hot Potato Bomb above holder
    if (isHolder) {
      const bounce = Math.sin(this.time * (14 + urgency * 18)) * 3;
      const bx = 0;
      const by = -r - 22 + bounce;
      ctx.fillStyle = urgency > 0.72 && Math.floor(this.time * 16) % 2 === 0 ? '#ef4444' : '#1e293b';
      ctx.strokeStyle = '#fb923c';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(bx, by, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Glowing spark
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(bx + 7, by - 10, 3.5 + Math.random() * 2, 0, Math.PI * 2);
      ctx.fill();

      // Countdown text above bomb
      ctx.font = 'bold 13px monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = urgency > 0.65 ? '#fca5a5' : '#fde047';
      ctx.fillText(`${remSec.toFixed(1)}s`, bx, by - 16);
    }

    // Local player indicator arrow ("VOCÊ")
    if (isLocal) {
      const bob = Math.sin(this.time * 7) * 3;
      const tipY = (isHolder ? -r - 56 : -r - 12) + bob;
      ctx.save();
      ctx.fillStyle = '#a3e635';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.5;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(0, tipY);
      ctx.lineTo(-9, tipY - 12);
      ctx.lineTo(-3.5, tipY - 12);
      ctx.lineTo(-3.5, tipY - 21);
      ctx.lineTo(3.5, tipY - 21);
      ctx.lineTo(3.5, tipY - 12);
      ctx.lineTo(9, tipY - 12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Player name tag
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(15,23,42,0.75)';
    const label = p.disconnected ? `${p.name} (OFF)` : p.name;
    const tw = ctx.measureText(label).width + 10;
    ctx.fillRect(-tw / 2, r + 6, tw, 16);
    ctx.fillStyle = isLocal ? '#a3e635' : '#e2e8f0';
    ctx.fillText(label, 0, r + 18);

    ctx.restore();
  }

  _drawHud(ctx, state, remSec, urgency, options) {
    const W = CONFIG.WORLD_W;

    // Top-center Bomb Timer Pill
    const bomb = state.bomb;
    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
    ctx.strokeStyle = bomb && bomb.state === 'armed' ? (urgency > 0.7 ? '#ef4444' : '#f97316') : '#334155';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(W / 2 - 130, 12, 260, 44, 12);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'center';
    if (bomb && bomb.state === 'armed') {
      const holder = (state.players || []).find((p) => p.id === bomb.holderId);
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.fillStyle = '#fb923c';
      ctx.fillText(`BOMBA COM: ${holder ? holder.name.toUpperCase() : '???'}`, W / 2, 29);
      ctx.font = 'bold 18px monospace';
      ctx.fillStyle = urgency > 0.7 ? '#ef4444' : '#fef08a';
      ctx.fillText(`${remSec.toFixed(1)}s`, W / 2, 49);
    } else if (state.phase === 'playing') {
      ctx.font = 'bold 14px system-ui, sans-serif';
      ctx.fillStyle = '#94a3b8';
      ctx.fillText('PRÓXIMA BOMBA...', W / 2, 39);
    }
    ctx.restore();

    // Active global event pill
    if (state.events && state.events.activeId && RANDOM_EVENTS[state.events.activeId]) {
      const evDef = RANDOM_EVENTS[state.events.activeId];
      ctx.save();
      ctx.fillStyle = 'rgba(15,23,42,0.85)';
      ctx.strokeStyle = evDef.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(W / 2 - 115, 62, 230, 26, 8);
      ctx.fill();
      ctx.stroke();
      ctx.font = 'bold 12px monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = evDef.color;
      ctx.fillText(evDef.label, W / 2, 79);
      ctx.restore();
    }

    // Bottom-left local weapon & cooldowns indicator
    const local = (state.players || []).find((p) => p.id === options.localPlayerId);
    if (local) {
      ctx.save();
      ctx.fillStyle = 'rgba(15,23,42,0.82)';
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(18, CONFIG.WORLD_H - 60, 230, 44, 10);
      ctx.fill();
      ctx.stroke();

      const def = local.weaponId ? getWeaponDef(local.weaponId) : null;
      ctx.font = 'bold 13px monospace';
      ctx.textAlign = 'left';
      ctx.fillStyle = def ? def.color : '#94a3b8';
      ctx.fillText(def ? `${def.name.toUpperCase()} (${local.ammo})` : 'SEM ARMA [E/PEGAR]', 30, CONFIG.WORLD_H - 40);

      const dashReady = (local.dashCooldown || 0) === 0;
      ctx.font = '11px monospace';
      ctx.fillStyle = dashReady ? '#a3e635' : '#64748b';
      ctx.fillText(dashReady ? 'DASH [SHIFT] PRONTO' : 'DASH RECARREGANDO...', 30, CONFIG.WORLD_H - 24);
      ctx.restore();
    }

    // Floating banners
    let by = 112;
    for (const b of this.banners) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, b.life / 0.4);
      ctx.font = 'bold 20px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#0f172a';
      ctx.fillText(b.text, W / 2 + 2, by + 2);
      ctx.fillStyle = b.color;
      ctx.fillText(b.text, W / 2, by);
      ctx.restore();
      by += 30;
    }
  }
}
