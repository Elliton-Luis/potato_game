// HOT POTATO — Clean, Vibrant, Lightweight Canvas 2D Renderer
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
    this.cones = [];   // Directional air-cannon blast waves
    this.flashes = []; // Bright muzzle flashes
    this.banners = []; // { text, color, life, maxLife }
    this.ambient = Array.from({ length: 18 }, () => ({
      x: Math.random() * CONFIG.WORLD_W,
      y: Math.random() * CONFIG.WORLD_H,
      r: 1.5 + Math.random() * 2.5,
      vy: -10 - Math.random() * 18,
      alpha: 0.08 + Math.random() * 0.16,
    }));
    this.shakeTime = 0;
    this.shakeMag = 0;
    this.camX = (CONFIG.WORLD_W - CONFIG.VIEW_W) * 0.5;
    this.camY = (CONFIG.WORLD_H - CONFIG.VIEW_H) * 0.5;
    this.camInitialized = false;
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
    this.cones = [];
    this.flashes = [];
    this.banners = [];
    this.shakeTime = 0;
    this.shakeMag = 0;
    this.camInitialized = false;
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
    if (this.rings.length > 24) this.rings.shift();
    this.rings.push({ x, y, r: 8, maxR, color, life: dur, maxLife: dur });
  }

  spawnCone(x, y, ang, range, color, dur = 0.22) {
    if (this.cones.length > 10) this.cones.shift();
    this.cones.push({ x, y, ang, range, color, life: dur, maxLife: dur });
  }

  spawnFlash(x, y, ang, color, size = 18, dur = 0.06) {
    if (this.flashes.length > 18) this.flashes.shift();
    this.flashes.push({ x, y, ang, color, size, life: dur, maxLife: dur });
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
        const ang = Math.atan2(ev.ay || 0, ev.ax || 1);
        const mx = ev.x + Math.cos(ang) * 26;
        const my = ev.y + Math.sin(ang) * 26;
        const col = def ? def.color : '#fff';

        if (ev.w === 'aircannon') {
          this.spawnCone(mx, my, ang, 240, '#2dd4bf', 0.24);
          this.spawnParticles(mx, my, '#99f6e4', 18, 420, 4.5);
          this.addShake(8, 0.16);
        } else if (ev.w === 'minigun') {
          this.spawnFlash(mx, my, ang, '#fef08a', 20, 0.05);
          this.spawnParticles(mx, my, '#a3e635', 5, 290, 3);
          this.addShake(3.2, 0.06);
        } else if (ev.w === 'megamg') {
          this.spawnFlash(mx, my, ang, '#fda4af', 24, 0.06);
          this.spawnParticles(mx, my, '#fb7185', 8, 300, 3.5);
          this.addShake(4.8, 0.09);
        } else if (ev.w === 'repulsor') {
          this.spawnFlash(mx, my, ang, '#d8b4fe', 26, 0.08);
          this.spawnRing(mx, my, 46, '#c084fc', 0.16);
          this.addShake(6, 0.12);
        } else if (ev.w === 'shotgun') {
          this.spawnFlash(mx, my, ang, '#fef08a', 28, 0.07);
          this.spawnParticles(mx, my, col, 14, 320, 4);
          this.addShake(7, 0.14);
        } else if (ev.w === 'rocket') {
          this.spawnFlash(mx, my, ang, '#fb923c', 30, 0.09);
          this.spawnParticles(mx, my, '#fb923c', 12, 260, 4.5);
          this.addShake(8, 0.16);
        } else {
          this.spawnFlash(mx, my, ang, '#bae6fd', 15, 0.05);
          this.spawnParticles(mx, my, col, 6, 230, 3.5);
          this.addShake(2.5, 0.06);
        }
        break;
      }
      case 'impact':
        this.spawnParticles(ev.x, ev.y, '#fef08a', ev.power >= 2 ? 14 : 6, ev.power >= 2 ? 320 : 220, ev.power >= 2 ? 4.5 : 3);
        if (ev.power >= 2) {
          this.spawnRing(ev.x, ev.y, 48, '#fef08a', 0.16);
          this.addShake(4.5, 0.09);
        }
        break;
      case 'dash':
        this.spawnParticles(ev.x, ev.y, '#38bdf8', 8, 200, 3.5);
        this.spawnRing(ev.x, ev.y, 34, '#38bdf8', 0.16);
        break;
      case 'shove':
        this.spawnRing(ev.x, ev.y, CONFIG.SHOVE_RANGE + 8, '#e2e8f0', 0.18);
        break;
      case 'jump_pad':
        this.spawnParticles(ev.x, ev.y, '#a3e635', 12, 280, 4);
        this.spawnRing(ev.x, ev.y, 42, '#a3e635', 0.2);
        break;
      case 'wall_jump':
        this.spawnParticles(ev.x, ev.y, '#e2e8f0', 9, 220, 3.5);
        this.spawnRing(ev.x, ev.y, 32, '#e2e8f0', 0.16);
        break;
      case 'double_jump':
        this.spawnParticles(ev.x, ev.y + 12, '#38bdf8', 8, 190, 3.2);
        this.spawnRing(ev.x, ev.y + 12, 28, '#38bdf8', 0.15);
        break;
      case 'pickup':
        this.spawnRing(ev.x, ev.y, 40, '#facc15', 0.2);
        break;
      case 'bomb_transfer':
        this.spawnRing(ev.x, ev.y, 82, '#f97316', 0.3);
        this.spawnParticles(ev.x, ev.y, '#fb923c', 18, 340, 4.5);
        this.addShake(6, 0.14);
        break;
      case 'explosion':
        if (ev.kind === 'bomb') {
          this.spawnRing(ev.x, ev.y, ev.radius || 190, '#ef4444', 0.44);
          this.spawnRing(ev.x, ev.y, (ev.radius || 190) * 0.65, '#facc15', 0.32);
          this.spawnParticles(ev.x, ev.y, '#ef4444', 34, 520, 6.5);
          this.spawnParticles(ev.x, ev.y, '#facc15', 22, 400, 5.5);
          this.addShake(18, 0.42);
        } else if (ev.kind === 'repulsor') {
          this.spawnRing(ev.x, ev.y, ev.radius || 185, '#c084fc', 0.34);
          this.spawnRing(ev.x, ev.y, (ev.radius || 185) * 0.55, '#f0abfc', 0.22);
          this.spawnParticles(ev.x, ev.y, '#c084fc', 26, 460, 5);
          this.addShake(13, 0.26);
        } else {
          this.spawnRing(ev.x, ev.y, ev.radius || 140, '#f97316', 0.3);
          this.spawnRing(ev.x, ev.y, (ev.radius || 140) * 0.55, '#fef08a', 0.2);
          this.spawnParticles(ev.x, ev.y, '#fb923c', 22, 390, 5);
          this.addShake(11, 0.22);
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
    const VW = CONFIG.VIEW_W;
    const VH = CONFIG.VIEW_H;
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
    for (let i = this.cones.length - 1; i >= 0; i--) {
      this.cones[i].life -= dt;
      if (this.cones[i].life <= 0) this.cones.splice(i, 1);
    }
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      this.flashes[i].life -= dt;
      if (this.flashes[i].life <= 0) this.flashes.splice(i, 1);
    }
    for (let i = this.banners.length - 1; i >= 0; i--) {
      this.banners[i].life -= dt;
      if (this.banners[i].life <= 0) this.banners.splice(i, 1);
    }

    const map = getMap(state ? state.mapId : 'factory');

    // Smooth follow camera (tracks local player, or bomb holder if spectating)
    if (state && state.players && state.players.length) {
      let focus = state.players.find((p) => p.id === options.localPlayerId && p.alive);
      if (!focus && state.bomb && state.bomb.holderId) {
        focus = state.players.find((p) => p.id === state.bomb.holderId && p.alive);
      }
      if (!focus) {
        focus = state.players.find((p) => p.alive) || state.players[0];
      }
      if (focus) {
        const lookX = (focus.vx || 0) * 0.14;
        const lookY = (focus.vy || 0) * 0.08;
        const targetX = Math.max(0, Math.min(W - VW, focus.x + lookX - VW * 0.5));
        const targetY = Math.max(0, Math.min(H - VH, focus.y + lookY - VH * 0.5));
        if (!this.camInitialized) {
          this.camX = targetX;
          this.camY = targetY;
          this.camInitialized = true;
        } else {
          const smooth = 1 - Math.exp(-8.5 * Math.min(0.1, dt));
          this.camX += (targetX - this.camX) * smooth;
          this.camY += (targetY - this.camY) * smooth;
        }
      }
    }

    // Screen-space atmospheric background
    const grad = ctx.createLinearGradient(0, 0, 0, VH);
    grad.addColorStop(0, map.bgTop);
    grad.addColorStop(1, map.bgBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, VW, VH);

    const spot = ctx.createRadialGradient(VW * 0.5, VH * 0.45, 40, VW * 0.5, VH * 0.5, VW * 0.62);
    spot.addColorStop(0, map.id === 'cauldron' ? 'rgba(251, 146, 60, 0.11)' : 'rgba(163, 230, 53, 0.08)');
    spot.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = spot;
    ctx.fillRect(0, 0, VW, VH);

    ctx.save();
    // Apply camera translation + screen shake
    let shakeX = 0;
    let shakeY = 0;
    if (this.shakeTime > 0 && !this.reduceShake) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
      const mag = this.shakeMag * (this.shakeTime > 0 ? 1 : 0);
      shakeX = (Math.random() - 0.5) * mag * 2;
      shakeY = (Math.random() - 0.5) * mag * 2;
      this.shakeMag *= 0.9;
    }
    ctx.translate(-Math.round(this.camX) + shakeX, -Math.round(this.camY) + shakeY);

    // Modern minimalist architectural dot-matrix + subtle sector lines
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.035)';
    ctx.lineWidth = 1;
    for (let x = 128; x < W; x += 128) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }
    for (let y = 128; y < H; y += 128) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255, 255, 255, 0.09)';
    for (let x = 64; x < W; x += 64) {
      for (let y = 64; y < H; y += 64) {
        ctx.fillRect(x - 1, y - 1, 2, 2);
      }
    }

    // Gentle floating ambient motes (skipped in low-FX mode)
    if (!this.reduceParticles) {
      ctx.fillStyle = map.accent;
      for (const m of this.ambient) {
        m.y += m.vy * dt;
        if (m.y < 30) {
          m.y = H - 40;
          m.x = 70 + Math.random() * (W - 140);
        }
        ctx.globalAlpha = m.alpha;
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    if (!state) {
      ctx.restore();
      return { x: this.camX, y: this.camY };
    }

    // Shrinking acid danger zones with diagonal caution stripes
    const shrinkInset = state.events ? state.events.shrinkInset || 0 : 0;
    const bounds = getPlayableBounds(shrinkInset);
    if (shrinkInset > 1) {
      this._drawHazardWall(ctx, 60, 50, bounds.left - 60, bounds.bottom - 50, true);
      this._drawHazardWall(ctx, bounds.right, 50, (W - 60) - bounds.right, bounds.bottom - 50, false);
    }

    // Map solids & platforms (modern matte obsidian + sharp volt/hot neon trim)
    for (const s of map.solids) {
      if (s.oneWay) {
        ctx.save();
        ctx.fillStyle = '#18181f';
        ctx.fillRect(s.x, s.y, s.w, s.h);
        // Sharp neon top trim
        ctx.fillStyle = map.accent;
        ctx.fillRect(s.x, s.y, s.w, 4);
        // Subtle crisp border
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
        ctx.lineWidth = 1;
        ctx.strokeRect(s.x + 0.5, s.y + 0.5, s.w - 1, s.h - 1);
        ctx.restore();
      } else {
        ctx.save();
        ctx.fillStyle = '#14141a';
        ctx.fillRect(s.x, s.y, s.w, s.h);
        ctx.strokeStyle = '#323240';
        ctx.lineWidth = 2;
        ctx.strokeRect(s.x + 1, s.y + 1, s.w - 2, s.h - 2);
        // Top highlight edge
        ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
        ctx.fillRect(s.x + 2, s.y + 2, s.w - 4, 2);

        // Tall vertical wall-jump towers get crisp neon grip chevrons on both sides!
        if (s.h >= 140 && s.w <= 60) {
          ctx.fillStyle = map.accent;
          for (let gy = s.y + 18; gy < s.y + s.h - 14; gy += 28) {
            ctx.fillRect(s.x, gy, 4, 12);
            ctx.fillRect(s.x + s.w - 4, gy, 4, 12);
          }
        }
        ctx.restore();
      }
    }

    // Subtle weapon spawn pad markers
    if (map.weaponSpawns) {
      for (const pad of map.weaponSpawns) {
        ctx.save();
        ctx.fillStyle = 'rgba(148, 163, 184, 0.14)';
        ctx.beginPath();
        ctx.ellipse(pad.x, pad.y + 18, 22, 5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // Jump pads with rising chevron arrows
    if (map.jumpPads) {
      const pulse = 0.65 + 0.35 * Math.sin(this.time * 8);
      for (const jp of map.jumpPads) {
        ctx.save();
        ctx.fillStyle = '#0f291e';
        ctx.beginPath();
        ctx.roundRect(jp.x, jp.y, jp.w, jp.h, 5);
        ctx.fill();
        ctx.fillStyle = `rgba(163, 230, 53, ${pulse})`;
        ctx.beginPath();
        ctx.roundRect(jp.x + 3, jp.y, jp.w - 6, 5, 3);
        ctx.fill();

        // Animated rising chevron above pad
        const lift = (this.time * 28) % 16;
        const cx = jp.x + jp.w / 2;
        const cy = jp.y - 4 - lift;
        ctx.strokeStyle = `rgba(163, 230, 53, ${Math.max(0, 0.75 - lift / 20)})`;
        ctx.lineWidth = 2.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(cx - 8, cy + 4);
        ctx.lineTo(cx, cy - 2);
        ctx.lineTo(cx + 8, cy + 4);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Horizontal turbo boost strips
    if (map.boostPads) {
      for (const bp of map.boostPads) {
        const dir = bp.vx >= 0 ? 1 : -1;
        ctx.save();
        ctx.fillStyle = 'rgba(14, 116, 144, 0.75)';
        ctx.beginPath();
        ctx.roundRect(bp.x, bp.y, bp.w, bp.h, 5);
        ctx.fill();
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2;
        const shift = ((this.time * 90) % 24) * dir;
        for (let cx = bp.x + 16; cx < bp.x + bp.w - 16; cx += 24) {
          const px = cx + shift * 0.4;
          ctx.beginPath();
          ctx.moveTo(px - 5 * dir, bp.y + 3);
          ctx.lineTo(px + 3 * dir, bp.y + bp.h * 0.5);
          ctx.lineTo(px - 5 * dir, bp.y + bp.h - 3);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    // Dropped weapons (clean glowing badges)
    for (const dw of state.droppedWeapons || []) {
      const def = getWeaponDef(dw.weaponId);
      if (!def) continue;
      const bob = dw.thrown ? 0 : Math.sin(this.time * 5 + dw.id) * 3.5;
      ctx.save();
      ctx.translate(dw.x, dw.y + bob);

      // Soft colored halo
      ctx.fillStyle = def.color;
      ctx.globalAlpha = 0.16;
      ctx.beginPath();
      ctx.arc(0, 0, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;

      ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
      ctx.strokeStyle = def.color;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.roundRect(-24, -13, 48, 26, 8);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = def.color;
      ctx.font = '900 11px monospace';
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
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(rg.x, rg.y, rg.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Air-cannon directional blast waves
    for (const cn of this.cones) {
      const p = 1 - cn.life / cn.maxLife;
      const alpha = Math.max(0, cn.life / cn.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha * 0.85;
      ctx.strokeStyle = cn.color;
      ctx.lineWidth = 6 * (1 - p * 0.5);
      for (let k = 0; k < 3; k++) {
        const rad = Math.max(16, cn.range * (0.25 + p * 0.85 - k * 0.18));
        ctx.beginPath();
        ctx.arc(cn.x, cn.y, rad, cn.ang - 0.52, cn.ang + 0.52);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Muzzle flashes
    for (const fl of this.flashes) {
      const alpha = Math.max(0, fl.life / fl.maxLife);
      ctx.save();
      ctx.translate(fl.x, fl.y);
      ctx.rotate(fl.ang);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = fl.color;
      ctx.beginPath();
      ctx.ellipse(fl.size * 0.4, 0, fl.size * 0.7, fl.size * 0.35, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Projectiles with velocity streaks
    for (const pr of state.projectiles || []) {
      const def = getWeaponDef(pr.weaponId);
      const col = def ? def.color : '#fff';
      ctx.save();
      ctx.strokeStyle = col;
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = Math.max(2.5, (pr.radius || 5) * 1.15);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(pr.x, pr.y);
      ctx.lineTo(pr.x - (pr.vx || 0) * 0.028, pr.y - (pr.vy || 0) * 0.028);
      ctx.stroke();

      ctx.globalAlpha = 1;
      ctx.fillStyle = pr.weaponId === 'minigun' ? '#fef08a' : col;
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, pr.radius || 5, 0, Math.PI * 2);
      ctx.fill();
      if (pr.weaponId === 'rocket' || pr.weaponId === 'repulsor') {
        ctx.strokeStyle = pr.weaponId === 'repulsor' ? '#f5d0fe' : '#fef08a';
        ctx.lineWidth = 2.5;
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

    // Particles (rounded sparks)
    for (const pt of this.particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size * 0.55, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Crisp Crosshair for local player
    if (options.mouseWorld && options.localAlive) {
      const { x, y } = options.mouseWorld;
      ctx.save();
      ctx.strokeStyle = 'rgba(163, 230, 53, 0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, 8, 0, Math.PI * 2);
      ctx.moveTo(x - 14, y);
      ctx.lineTo(x - 5, y);
      ctx.moveTo(x + 5, y);
      ctx.lineTo(x + 14, y);
      ctx.moveTo(x, y - 14);
      ctx.lineTo(x, y - 5);
      ctx.moveTo(x, y + 5);
      ctx.lineTo(x, y + 14);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(x, y, 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();

    // Screen-space HUD overlays (unaffected by camera or shake)
    this._drawHud(ctx, state, remSec, urgency, options);
    return { x: this.camX, y: this.camY };
  }

  _drawHazardWall(ctx, x, y, w, h, isLeft) {
    if (w <= 0) return;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();

    ctx.fillStyle = 'rgba(239, 68, 68, 0.18)';
    ctx.fillRect(x, y, w, h);

    // Subtle animated diagonal hazard stripes
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.24)';
    ctx.lineWidth = 10;
    const offset = (this.time * 36) % 32;
    for (let sy = y - w - 32 + offset; sy < y + h + 32; sy += 32) {
      ctx.beginPath();
      ctx.moveTo(x - 10, sy);
      ctx.lineTo(x + w + 10, sy + w + 20);
      ctx.stroke();
    }
    ctx.restore();

    // Glowing laser edge
    const edgeX = isLeft ? x + w : x;
    ctx.save();
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(edgeX, y);
    ctx.lineTo(edgeX, y + h);
    ctx.stroke();
    ctx.restore();
  }

  _drawPlayer(ctx, p, isLocal, isHolder, remSec, urgency) {
    const r = CONFIG.PLAYER_RADIUS;
    ctx.save();
    ctx.translate(p.x, p.y);

    // Bomb danger aura
    if (isHolder) {
      const pulse = 1 + Math.sin(this.time * (10 + urgency * 22)) * 0.14;
      ctx.save();
      ctx.fillStyle = urgency > 0.7 ? 'rgba(239, 68, 68, 0.14)' : 'rgba(249, 115, 22, 0.12)';
      ctx.beginPath();
      ctx.arc(0, 0, (r + 16) * pulse, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = urgency > 0.7 ? '#ef4444' : '#f97316';
      ctx.lineWidth = 3;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.arc(0, 0, (r + 11) * pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Dash trail glow
    if (p.dashTicks > 0) {
      ctx.fillStyle = 'rgba(56, 189, 248, 0.35)';
      ctx.beginPath();
      ctx.arc(-p.vx * 0.022, -p.vy * 0.022, r * 1.12, 0, Math.PI * 2);
      ctx.fill();
    }

    // Squash & stretch based on velocity
    const stretchX = 1 + Math.min(0.22, Math.abs(p.vx) / 2200) - Math.min(0.16, Math.abs(p.vy) / 2600);
    const stretchY = 1 / stretchX;

    ctx.save();
    ctx.scale(stretchX, stretchY);

    // Character body with subtle dimensional specular highlight
    ctx.fillStyle = p.disconnected ? '#64748b' : p.color;
    ctx.strokeStyle = isLocal ? '#ffffff' : '#0f172a';
    ctx.lineWidth = isLocal ? 3 : 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Soft top-left glossy shine
    ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.beginPath();
    ctx.ellipse(-r * 0.28, -r * 0.34, r * 0.36, r * 0.2, -0.5, 0, Math.PI * 2);
    ctx.fill();

    // Expressive eyes (white sclera + pupils looking toward aim)
    const eyeOffX = (p.aimX || p.facing) * 5;
    const eyeOffY = (p.aimY || 0) * 4 - 1.5;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(eyeOffX - 4.5, eyeOffY, 4.1, 0, Math.PI * 2);
    ctx.arc(eyeOffX + 4.5, eyeOffY, 4.1, 0, Math.PI * 2);
    ctx.fill();

    const pupX = eyeOffX + (p.aimX || p.facing) * 1.5;
    const pupY = eyeOffY + (p.aimY || 0) * 1.5;
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(pupX - 4.5, pupY, 2.2, 0, Math.PI * 2);
    ctx.arc(pupX + 4.5, pupY, 2.2, 0, Math.PI * 2);
    ctx.fill();

    // Intense brow when holding the bomb!
    if (isHolder) {
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(eyeOffX - 8, eyeOffY - 5);
      ctx.lineTo(eyeOffX - 1.5, eyeOffY - 3);
      ctx.moveTo(eyeOffX + 8, eyeOffY - 5);
      ctx.lineTo(eyeOffX + 1.5, eyeOffY - 3);
      ctx.stroke();
    }
    ctx.restore();

    // Equipped weapon indicator (distinct silhouette per weapon)
    if (p.weaponId) {
      const def = getWeaponDef(p.weaponId);
      const ang = Math.atan2(p.aimY || 0, p.aimX || p.facing);
      ctx.save();
      ctx.rotate(ang);
      ctx.fillStyle = def ? def.color : '#fff';
      if (p.weaponId === 'minigun') {
        ctx.fillStyle = '#334155';
        ctx.beginPath();
        ctx.roundRect(r - 4, -7, 14, 14, 3);
        ctx.fill();
        ctx.fillStyle = '#a3e635';
        const spin = Math.sin(this.time * 32) * 1.5;
        ctx.fillRect(r + 8, -6 + spin * 0.4, 20, 3);
        ctx.fillRect(r + 8, -1.5, 22, 3);
        ctx.fillRect(r + 8, 3 - spin * 0.4, 20, 3);
      } else if (p.weaponId === 'megamg') {
        ctx.fillStyle = '#1e293b';
        ctx.beginPath();
        ctx.roundRect(r - 4, -6, 16, 12, 3);
        ctx.fill();
        ctx.fillStyle = '#fb7185';
        ctx.fillRect(r + 8, -3.5, 18, 7);
      } else if (p.weaponId === 'aircannon') {
        ctx.fillStyle = '#2dd4bf';
        ctx.beginPath();
        ctx.moveTo(r - 3, -4);
        ctx.lineTo(r + 20, -10);
        ctx.lineTo(r + 20, 10);
        ctx.lineTo(r - 3, 4);
        ctx.closePath();
        ctx.fill();
      } else if (p.weaponId === 'repulsor') {
        ctx.fillStyle = '#4c1d95';
        ctx.beginPath();
        ctx.roundRect(r - 3, -5, 18, 10, 3);
        ctx.fill();
        ctx.fillStyle = '#e879f9';
        ctx.beginPath();
        ctx.arc(r + 18, 0, 6, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const len = p.weaponId === 'rocket' ? 25 : p.weaponId === 'shotgun' ? 21 : 15;
        const thick = p.weaponId === 'rocket' ? 9 : p.weaponId === 'shotgun' ? 6 : 5;
        ctx.beginPath();
        ctx.roundRect(r - 4, -thick / 2, len, thick, 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Floating Hot Potato Bomb above holder
    if (isHolder) {
      const bounce = Math.sin(this.time * (14 + urgency * 18)) * 3;
      const bx = 0;
      const by = -r - 22 + bounce;

      // Curved fuse cord
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(bx + 3, by - 9);
      ctx.quadraticCurveTo(bx + 10, by - 16, bx + 9, by - 11);
      ctx.stroke();

      // Bomb sphere + specular shine
      ctx.fillStyle = urgency > 0.72 && Math.floor(this.time * 16) % 2 === 0 ? '#ef4444' : '#1e293b';
      ctx.strokeStyle = '#fb923c';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(bx, by, 11.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.beginPath();
      ctx.arc(bx - 3.5, by - 3.5, 3.2, 0, Math.PI * 2);
      ctx.fill();

      // Fiery spark
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(bx + 9, by - 12, 3.5 + Math.random() * 2.2, 0, Math.PI * 2);
      ctx.fill();

      // Countdown text above bomb
      ctx.font = 'bold 13px monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = urgency > 0.65 ? '#fca5a5' : '#fde047';
      ctx.fillText(`${remSec.toFixed(1)}s`, bx, by - 17);
    }

    // Local player indicator arrow
    if (isLocal) {
      const bob = Math.sin(this.time * 7) * 3;
      const tipY = (isHolder ? -r - 58 : -r - 12) + bob;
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

    // Clean pill name tag
    ctx.font = 'bold 11.5px system-ui, sans-serif';
    ctx.textAlign = 'center';
    const label = p.disconnected ? `${p.name} (OFF)` : p.name;
    const tw = ctx.measureText(label).width + 14;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.8)';
    ctx.beginPath();
    ctx.roundRect(-tw / 2, r + 6, tw, 17, 6);
    ctx.fill();
    ctx.fillStyle = isLocal ? '#a3e635' : '#e2e8f0';
    ctx.fillText(label, 0, r + 18);

    ctx.restore();
  }

  _drawHud(ctx, state, remSec, urgency, options) {
    const W = CONFIG.VIEW_W;
    const H = CONFIG.VIEW_H;

    // Pulsing danger border vignette when local player holds the bomb and fuse is low
    const bomb = state.bomb;
    if (
      !this.reduceShake &&
      bomb &&
      bomb.state === 'armed' &&
      bomb.holderId === options.localPlayerId &&
      remSec < 4
    ) {
      const pulse = 0.14 + 0.14 * Math.abs(Math.sin(this.time * (8 + urgency * 14)));
      ctx.save();
      ctx.strokeStyle = `rgba(239, 68, 68, ${pulse})`;
      ctx.lineWidth = 18;
      ctx.strokeRect(9, 9, W - 18, H - 18);
      ctx.restore();
    }

    // Top-center Bomb Timer Pill with smooth progress bar
    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
    ctx.strokeStyle = bomb && bomb.state === 'armed' ? (urgency > 0.7 ? '#ef4444' : '#f97316') : '#334155';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(W / 2 - 140, 10, 280, 50, 14);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'center';
    if (bomb && bomb.state === 'armed') {
      const holder = (state.players || []).find((p) => p.id === bomb.holderId);
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.fillStyle = '#fb923c';
      ctx.fillText(`💣 BOMBA COM: ${holder ? holder.name.toUpperCase() : '???'}`, W / 2, 27);
      ctx.font = '900 18px monospace';
      ctx.fillStyle = urgency > 0.7 ? '#ef4444' : '#fef08a';
      ctx.fillText(`${remSec.toFixed(1)}s`, W / 2, 46);

      // Fuse progress bar along bottom of pill
      const pct = Math.max(0, Math.min(1, 1 - urgency));
      ctx.fillStyle = 'rgba(255,255,255,0.1)';
      ctx.beginPath();
      ctx.roundRect(W / 2 - 115, 51, 230, 4, 2);
      ctx.fill();
      ctx.fillStyle = urgency > 0.7 ? '#ef4444' : '#fb923c';
      ctx.beginPath();
      ctx.roundRect(W / 2 - 115, 51, 230 * pct, 4, 2);
      ctx.fill();
    } else if (state.phase === 'playing') {
      ctx.font = 'bold 14px system-ui, sans-serif';
      ctx.fillStyle = '#94a3b8';
      ctx.fillText('PRÓXIMA BOMBA...', W / 2, 40);
    }
    ctx.restore();

    // Active global event pill
    if (state.events && state.events.activeId && RANDOM_EVENTS[state.events.activeId]) {
      const evDef = RANDOM_EVENTS[state.events.activeId];
      ctx.save();
      ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
      ctx.strokeStyle = evDef.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(W / 2 - 120, 66, 240, 26, 9);
      ctx.fill();
      ctx.stroke();
      ctx.font = 'bold 12px monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = evDef.color;
      ctx.fillText(`⚡ ${evDef.label}`, W / 2, 83);
      ctx.restore();
    }

    // Bottom-left local weapon & dash card
    const local = (state.players || []).find((p) => p.id === options.localPlayerId);
    if (local) {
      ctx.save();
      const def = local.weaponId ? getWeaponDef(local.weaponId) : null;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
      ctx.strokeStyle = def ? def.color : '#334155';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(18, H - 64, 248, 48, 12);
      ctx.fill();
      ctx.stroke();

      ctx.font = 'bold 13px monospace';
      ctx.textAlign = 'left';
      ctx.fillStyle = def ? def.color : '#94a3b8';
      ctx.fillText(def ? `${def.name.toUpperCase()} (${local.ammo})` : 'SEM ARMA [E/PEGAR]', 30, H - 43);

      // Dash readiness bar
      const dashPct = 1 - Math.min(1, (local.dashCooldown || 0) / CONFIG.DASH_COOLDOWN_TICKS);
      ctx.font = 'bold 10.5px monospace';
      ctx.fillStyle = dashPct >= 1 ? '#a3e635' : '#94a3b8';
      ctx.fillText(dashPct >= 1 ? 'DASH PRONTO' : 'DASH...', 30, H - 25);

      ctx.fillStyle = 'rgba(255,255,255,0.1)';
      ctx.beginPath();
      ctx.roundRect(118, H - 32, 134, 6, 3);
      ctx.fill();
      ctx.fillStyle = dashPct >= 1 ? '#a3e635' : '#38bdf8';
      ctx.beginPath();
      ctx.roundRect(118, H - 32, 134 * dashPct, 6, 3);
      ctx.fill();
      ctx.restore();
    }

    // Off-screen Bomb Holder Radar Indicator (so you never get blindsided by luck!)
    if (bomb && bomb.state === 'armed' && bomb.holderId && bomb.holderId !== options.localPlayerId) {
      const holder = (state.players || []).find((p) => p.id === bomb.holderId && p.alive);
      if (holder) {
        const sx = holder.x - this.camX;
        const sy = holder.y - this.camY;
        const offScreen = sx < 24 || sx > W - 24 || sy < 24 || sy > H - 24;
        if (offScreen) {
          const cx = W * 0.5;
          const cy = H * 0.5;
          const ang = Math.atan2(sy - cy, sx - cx);
          const pad = 42;
          const rx = Math.max(pad, Math.min(W - pad, sx));
          const ry = Math.max(pad + 26, Math.min(H - pad, sy));

          ctx.save();
          ctx.translate(rx, ry);
          ctx.fillStyle = urgency > 0.65 ? '#ef4444' : '#f97316';
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(0, 0, 17, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          // Direction pointer triangle
          ctx.save();
          ctx.rotate(ang);
          ctx.fillStyle = '#fef08a';
          ctx.beginPath();
          ctx.moveTo(24, 0);
          ctx.lineTo(15, -6);
          ctx.lineTo(15, 6);
          ctx.closePath();
          ctx.fill();
          ctx.restore();

          ctx.font = 'bold 13px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('💣', 0, 1);
          ctx.restore();
        }
      }
    }

    // Compact tactical Minimap (bottom-right)
    this._drawMinimap(ctx, state, options, W, H);

    // Floating event banners
    let by = 116;
    for (const b of this.banners) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, b.life / 0.4);
      ctx.font = '900 20px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.fillText(b.text, W / 2 + 2, by + 2);
      ctx.fillStyle = b.color;
      ctx.fillText(b.text, W / 2, by);
      ctx.restore();
      by += 30;
    }
  }

  _drawMinimap(ctx, state, options, VW, VH) {
    const map = getMap(state.mapId);
    const mw = 190;
    const mh = Math.round(mw * (CONFIG.WORLD_H / CONFIG.WORLD_W));
    const mx = VW - mw - 18;
    const my = VH - mh - 16;
    const sx = mw / CONFIG.WORLD_W;
    const sy = mh / CONFIG.WORLD_H;

    ctx.save();
    ctx.fillStyle = 'rgba(9, 14, 26, 0.82)';
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.32)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(mx, my, mw, mh, 10);
    ctx.fill();
    ctx.stroke();

    // Platforms on minimap
    for (const s of map.solids) {
      ctx.fillStyle = s.oneWay ? 'rgba(163, 230, 53, 0.35)' : 'rgba(148, 163, 184, 0.38)';
      ctx.fillRect(mx + s.x * sx, my + s.y * sy, Math.max(2, s.w * sx), Math.max(1.5, s.h * sy));
    }

    // Shrinking hazard walls on minimap
    const shrink = state.events ? state.events.shrinkInset || 0 : 0;
    if (shrink > 1) {
      const bounds = getPlayableBounds(shrink);
      ctx.fillStyle = 'rgba(239, 68, 68, 0.32)';
      ctx.fillRect(mx + 60 * sx, my + 50 * sy, (bounds.left - 60) * sx, (bounds.bottom - 50) * sy);
      ctx.fillRect(mx + bounds.right * sx, my + 50 * sy, ((CONFIG.WORLD_W - 60) - bounds.right) * sx, (bounds.bottom - 50) * sy);
    }

    // Camera viewport box
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.lineWidth = 1;
    ctx.strokeRect(mx + this.camX * sx, my + this.camY * sy, VW * sx, VH * sy);

    // Alive players on minimap
    const holderId = state.bomb && state.bomb.state === 'armed' ? state.bomb.holderId : null;
    for (const p of state.players || []) {
      if (!p.alive) continue;
      const px = mx + p.x * sx;
      const py = my + p.y * sy;
      const isHolder = p.id === holderId;
      const isLocal = p.id === options.localPlayerId;

      if (isHolder) {
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(px, py, 4.5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = isLocal ? '#a3e635' : p.color;
        ctx.beginPath();
        ctx.arc(px, py, isLocal ? 3.5 : 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }
}
