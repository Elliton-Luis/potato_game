// HOT POTATO — Keyboard + Mouse Input Capture with Punctual Action IDs
import { CONFIG } from './config.js';

export class InputManager {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.mouseDown = false;
    this.mouseViewX = CONFIG.VIEW_W / 2;
    this.mouseViewY = CONFIG.VIEW_H / 2;
    this.mouseWorldX = CONFIG.WORLD_W / 2;
    this.mouseWorldY = CONFIG.WORLD_H / 2;
    this.camX = 0;
    this.camY = 0;
    this.enabled = false;

    this._actionCounter = 1;
    this.actionIds = {
      jumpId: 0,
      dashId: 0,
      fireId: 0,
      pickupId: 0,
      throwId: 0,
      shoveId: 0,
    };

    this._onKeyDown = this._handleKeyDown.bind(this);
    this._onKeyUp = this._handleKeyUp.bind(this);
    this._onMouseMove = this._handleMouseMove.bind(this);
    this._onMouseDown = this._handleMouseDown.bind(this);
    this._onMouseUp = this._handleMouseUp.bind(this);
    this._onContextMenu = (e) => { if (this.enabled) e.preventDefault(); };
    this._onBlur = this._handleBlur.bind(this);

    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('blur', this._onBlur);
    if (this.canvas) {
      this.canvas.addEventListener('mousemove', this._onMouseMove);
      this.canvas.addEventListener('mousedown', this._onMouseDown);
      window.addEventListener('mouseup', this._onMouseUp);
      this.canvas.addEventListener('contextmenu', this._onContextMenu);
    }
  }

  setEnabled(flag) {
    this.enabled = Boolean(flag);
    if (!this.enabled) {
      this.keys.clear();
      this.mouseDown = false;
    }
  }

  _nextId() {
    return this._actionCounter++;
  }

  _handleKeyDown(e) {
    if (!this.enabled) return;
    // Ignore when typing in an input
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;

    const code = e.code;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) {
      e.preventDefault();
    }

    const wasDown = this.keys.has(code);
    this.keys.add(code);

    if (!wasDown) {
      if (code === 'Space' || code === 'KeyW' || code === 'ArrowUp') {
        this.actionIds.jumpId = this._nextId();
      } else if (code === 'ShiftLeft' || code === 'ShiftRight' || code === 'KeyK') {
        this.actionIds.dashId = this._nextId();
      } else if (code === 'KeyF' || code === 'KeyL') {
        this.actionIds.shoveId = this._nextId();
      } else if (code === 'KeyE') {
        this.actionIds.pickupId = this._nextId();
      } else if (code === 'KeyQ') {
        this.actionIds.throwId = this._nextId();
      } else if (code === 'KeyJ') {
        this.actionIds.fireId = this._nextId();
      }
    }
  }

  _handleKeyUp(e) {
    this.keys.delete(e.code);
  }

  setCamera(camX, camY) {
    this.camX = camX || 0;
    this.camY = camY || 0;
    this.mouseWorldX = this.camX + this.mouseViewX;
    this.mouseWorldY = this.camY + this.mouseViewY;
  }

  _handleMouseMove(e) {
    if (!this.canvas) return;
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    this.mouseViewX = ((e.clientX - rect.left) / rect.width) * CONFIG.VIEW_W;
    this.mouseViewY = ((e.clientY - rect.top) / rect.height) * CONFIG.VIEW_H;
    this.mouseWorldX = this.camX + this.mouseViewX;
    this.mouseWorldY = this.camY + this.mouseViewY;
  }

  _handleMouseDown(e) {
    if (!this.enabled) return;
    this._handleMouseMove(e);
    if (e.button === 0) {
      this.mouseDown = true;
      this.actionIds.fireId = this._nextId();
    } else if (e.button === 2) {
      this.actionIds.shoveId = this._nextId();
    }
  }

  _handleMouseUp(e) {
    if (e.button === 0) {
      this.mouseDown = false;
    }
  }

  _handleBlur() {
    this.keys.clear();
    this.mouseDown = false;
  }

  sample(playerX = CONFIG.WORLD_W / 2, playerY = CONFIG.WORLD_H / 2) {
    const dx = this.mouseWorldX - playerX;
    const dy = this.mouseWorldY - playerY;
    const len = Math.hypot(dx, dy) || 1;

    return {
      left: this.keys.has('KeyA') || this.keys.has('ArrowLeft'),
      right: this.keys.has('KeyD') || this.keys.has('ArrowRight'),
      up: this.keys.has('KeyW') || this.keys.has('ArrowUp'),
      down: this.keys.has('KeyS') || this.keys.has('ArrowDown'),
      aimX: dx / len,
      aimY: dy / len,
      fireHeld: this.mouseDown || this.keys.has('KeyJ'),
      jumpId: this.actionIds.jumpId,
      dashId: this.actionIds.dashId,
      fireId: this.actionIds.fireId,
      pickupId: this.actionIds.pickupId,
      throwId: this.actionIds.throwId,
      shoveId: this.actionIds.shoveId,
    };
  }

  destroy() {
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    window.removeEventListener('blur', this._onBlur);
    window.removeEventListener('mouseup', this._onMouseUp);
  }
}
