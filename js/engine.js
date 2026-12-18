/* ============================================================
 * LENDAS DO REINO PERDIDO — engine.js
 * Núcleo: utilitários, entrada (teclado / toque / gamepad),
 * câmera com tremor e sistema de partículas.
 * Todos os módulos compartilham o namespace global `LRP`.
 * ============================================================ */
(function () {
  'use strict';
  const LRP = (window.LRP = window.LRP || {});

  LRP.TILE = 32;            // tamanho do tile em unidades de mundo
  LRP.STEP = 1 / 120;       // passo fixo da física (120 Hz) — evita tunneling
  LRP.GRAVITY = 2000;       // px/s²
  LRP.FONT = '"Trebuchet MS", "Segoe UI", Verdana, sans-serif';

  /* ---------------------------------------------------------- */
  /* Utilitários                                                */
  /* ---------------------------------------------------------- */
  const U = (LRP.U = {
    clamp(v, a, b) { return v < a ? a : v > b ? b : v; },
    lerp(a, b, t) { return a + (b - a) * t; },
    rand(a, b) { return a + Math.random() * (b - a); },
    randi(a, b) { return Math.floor(a + Math.random() * (b - a + 1)); },
    pick(arr) { return arr[(Math.random() * arr.length) | 0]; },
    sign(v) { return v < 0 ? -1 : v > 0 ? 1 : 0; },
    approach(v, t, d) { return v < t ? Math.min(v + d, t) : Math.max(v - d, t); },
    overlap(a, b) { return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y; },
    dist(x1, y1, x2, y2) { return Math.hypot(x2 - x1, y2 - y1); },
    /** Gerador pseudo-aleatório determinístico (xorshift32). */
    rng(seed) {
      let s = (seed >>> 0) || 0x9e3779b9;
      return function () {
        s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0;
        return s / 4294967296;
      };
    },
    hash(str) {
      let h = 2166136261;
      for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
      return h >>> 0;
    },
    easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); },
    easeOutBack(t) { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); },
    easeInOut(t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; },
    fmtTime(t) {
      t = Math.max(0, t);
      const m = Math.floor(t / 60), s = Math.floor(t % 60), d = Math.floor((t * 10) % 10);
      return m + ':' + String(s).padStart(2, '0') + '.' + d;
    },
    roundRect(ctx, x, y, w, h, r) {
      r = Math.min(r, w / 2, h / 2);
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    },
    hexToRgb(hex) {
      const n = parseInt(hex.slice(1), 16);
      return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    },
    toHex(r, g, b) { return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1); },
    /** Clareia (amt>0) ou escurece (amt<0) uma cor hex. Retorna hex. */
    shade(hex, amt) {
      const c = U.hexToRgb(hex);
      const f = (v) => U.clamp(Math.round(amt < 0 ? v * (1 + amt) : v + (255 - v) * amt), 0, 255);
      return U.toHex(f(c[0]), f(c[1]), f(c[2]));
    },
    mix(h1, h2, t) {
      const a = U.hexToRgb(h1), b = U.hexToRgb(h2);
      return U.toHex(Math.round(U.lerp(a[0], b[0], t)), Math.round(U.lerp(a[1], b[1], t)), Math.round(U.lerp(a[2], b[2], t)));
    },
    rgba(hex, a) { const c = U.hexToRgb(hex); return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; },
  });

  /* ---------------------------------------------------------- */
  /* Entrada                                                    */
  /* ---------------------------------------------------------- */
  const BINDINGS = {
    left: ['ArrowLeft', 'KeyA'],
    right: ['ArrowRight', 'KeyD'],
    up: ['ArrowUp', 'KeyW'],
    down: ['ArrowDown', 'KeyS'],
    jump: ['Space', 'KeyZ'],
    attack: ['KeyX', 'KeyJ'],
    special: ['KeyC', 'KeyK'],
    dash: ['KeyV', 'KeyL'],
    run: ['ShiftLeft', 'ShiftRight'],
    pause: ['Escape', 'KeyP'],
    confirm: ['Enter', 'NumpadEnter', 'Space', 'KeyZ'],
    back: ['Escape', 'Backspace'],
  };
  const ACTIONS = Object.keys(BINDINGS);
  const PREVENT = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', 'Backspace', 'Tab']);

  const Input = (LRP.Input = {
    BINDINGS,
    held: new Set(),
    just: new Set(),
    down: {},
    pressed: {},
    prev: {},
    pointers: new Map(),      // pointerId -> {x, y, type}
    touchButtons: [],         // definidos pela UI: {id, x, y, r}
    touchSeen: false,
    lastDevice: 'keyboard',
    anyPressed: false,
    mouse: { x: -1, y: -1 },
    viewW: 640, viewH: 360,
    canvas: null,
    onPointerDown: null,      // callbacks preenchidos pela UI
    onPointerMove: null,
    onPointerUp: null,
    onWheel: null,

    init(canvas) {
      this.canvas = canvas;
      window.addEventListener('keydown', (e) => {
        if (PREVENT.has(e.code)) e.preventDefault();
        if (e.repeat) return;
        if (!this.held.has(e.code)) this.just.add(e.code);
        this.held.add(e.code);
        this.anyPressed = true;
        this.lastDevice = 'keyboard';
      });
      window.addEventListener('keyup', (e) => { this.held.delete(e.code); });
      window.addEventListener('blur', () => { this.held.clear(); this.pointers.clear(); });

      canvas.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        const p = this.toView(e);
        this.pointers.set(e.pointerId, { x: p.x, y: p.y, type: e.pointerType });
        if (e.pointerType === 'touch' || e.pointerType === 'pen') { this.touchSeen = true; this.lastDevice = 'touch'; }
        else this.lastDevice = 'mouse';
        this.anyPressed = true;
        try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* ignora */ }
        if (this.onPointerDown) this.onPointerDown(p.x, p.y, e.pointerType);
      });
      canvas.addEventListener('pointermove', (e) => {
        const p = this.toView(e);
        const ptr = this.pointers.get(e.pointerId);
        if (ptr) { ptr.x = p.x; ptr.y = p.y; }
        if (e.pointerType === 'mouse') { this.mouse.x = p.x; this.mouse.y = p.y; }
        if (this.onPointerMove) this.onPointerMove(p.x, p.y, e.pointerType, !!ptr);
      });
      const up = (e) => {
        const p = this.toView(e);
        this.pointers.delete(e.pointerId);
        if (this.onPointerUp) this.onPointerUp(p.x, p.y, e.pointerType);
      };
      canvas.addEventListener('pointerup', up);
      canvas.addEventListener('pointercancel', up);
      canvas.addEventListener('contextmenu', (e) => e.preventDefault());
      canvas.addEventListener('wheel', (e) => { if (this.onWheel) { e.preventDefault(); this.onWheel(Math.sign(e.deltaY)); } }, { passive: false });
    },

    toView(e) {
      const r = this.canvas.getBoundingClientRect();
      return {
        x: ((e.clientX - r.left) / Math.max(1, r.width)) * this.viewW,
        y: ((e.clientY - r.top) / Math.max(1, r.height)) * this.viewH,
      };
    },

    /** Chamado uma vez por quadro: consolida teclado, toque e gamepad em ações. */
    update() {
      const pad = {};
      let gp = null;
      try {
        const pads = navigator.getGamepads ? navigator.getGamepads() : [];
        for (const p of pads) if (p && p.connected) { gp = p; break; }
      } catch (_) { gp = null; }
      if (gp) {
        const ax = gp.axes[0] || 0, ay = gp.axes[1] || 0;
        const b = (i) => !!(gp.buttons[i] && gp.buttons[i].pressed);
        pad.left = ax < -0.4 || b(14);
        pad.right = ax > 0.4 || b(15);
        pad.up = ay < -0.55 || b(12);
        pad.down = ay > 0.55 || b(13);
        pad.jump = b(0);
        pad.attack = b(2);
        pad.special = b(3);
        pad.dash = b(1) || b(7);
        pad.run = b(4) || b(5) || b(6);
        pad.pause = b(9);
        pad.confirm = b(0);
        pad.back = b(1);
        for (const k in pad) if (pad[k]) { this.lastDevice = 'gamepad'; this.anyPressed = this.anyPressed || (pad[k] && !this.prev[k]); break; }
      }
      const touch = {};
      if (this.touchButtons.length) {
        for (const p of this.pointers.values()) {
          for (const btn of this.touchButtons) {
            const dx = p.x - btn.x, dy = p.y - btn.y;
            if (dx * dx + dy * dy <= btn.r * btn.r * 1.6) touch[btn.id] = true;
          }
        }
      }
      for (const a of ACTIONS) {
        let d = false;
        const keys = BINDINGS[a];
        for (let i = 0; i < keys.length; i++) if (this.held.has(keys[i]) || this.just.has(keys[i])) { d = true; break; }
        d = d || !!pad[a] || !!touch[a];
        // acumula até ser consumido: em monitores de 144/240 Hz há quadros sem passo de física
        this.pressed[a] = this.pressed[a] || (d && !this.prev[a]);
        this.down[a] = d;
        this.prev[a] = d;
      }
      this.just.clear();
    },

    /** Limpa os "pressionados" após serem consumidos (evita repetição entre passos de física). */
    consume() {
      for (const a of ACTIONS) this.pressed[a] = false;
      this.anyPressed = false;
    },

    keyName(action) {
      const map = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', Space: 'Espaço', ShiftLeft: 'Shift', ShiftRight: 'Shift', Escape: 'Esc', Enter: 'Enter' };
      return BINDINGS[action].map((k) => map[k] || k.replace('Key', '')).filter((v, i, arr) => arr.indexOf(v) === i).join(' / ');
    },
  });

  /* ---------------------------------------------------------- */
  /* Câmera                                                     */
  /* ---------------------------------------------------------- */
  class Camera {
    constructor() {
      this.x = 0; this.y = 0; this.w = 640; this.h = 360;
      this.sx = 0; this.sy = 0; this.shakeT = 0; this.shakeMag = 0;
      this.look = 0;
      this.minX = 0; this.minY = 0; this.maxX = 1e9; this.maxY = 1e9;
    }
    setBounds(minX, minY, maxX, maxY) { this.minX = minX; this.minY = minY; this.maxX = maxX; this.maxY = maxY; }
    shake(mag, dur) {
      if (LRP.Save && LRP.Save.data && !LRP.Save.data.settings.shake) return;
      this.shakeMag = Math.max(this.shakeMag, mag);
      this.shakeT = Math.max(this.shakeT, dur);
    }
    clamp() {
      const mx = this.maxX - this.w, my = this.maxY - this.h;
      this.x = mx < this.minX ? (this.minX + this.maxX - this.w) / 2 : U.clamp(this.x, this.minX, mx);
      this.y = my < this.minY ? (this.minY + this.maxY - this.h) / 2 : U.clamp(this.y, this.minY, my);
    }
    follow(t, dt, snap) {
      this.look = U.lerp(this.look, t.dir * 46, 1 - Math.exp(-dt * 2.2));
      const tx = t.x + t.w / 2 - this.w / 2 + this.look;
      const ty = t.y + t.h / 2 - this.h * 0.56;
      if (snap) { this.x = tx; this.y = ty; this.look = t.dir * 46; }
      else {
        this.x = U.lerp(this.x, tx, 1 - Math.exp(-dt * 7));
        this.y = U.lerp(this.y, ty, 1 - Math.exp(-dt * 4.5));
      }
      this.clamp();
      this.updateShake(dt);
    }
    updateShake(dt) {
      if (this.shakeT > 0) {
        this.shakeT -= dt;
        const m = this.shakeMag * Math.min(1, this.shakeT * 4);
        this.sx = (Math.random() * 2 - 1) * m;
        this.sy = (Math.random() * 2 - 1) * m;
        if (this.shakeT <= 0) this.shakeMag = 0;
      } else { this.sx = 0; this.sy = 0; }
    }
  }
  LRP.Camera = Camera;

  /* ---------------------------------------------------------- */
  /* Partículas                                                 */
  /* ---------------------------------------------------------- */
  class Particles {
    constructor() { this.list = []; }
    add(p) {
      if (this.list.length > 900) this.list.splice(0, 60);
      p.life = p.life || 0.6; p.max = p.life;
      p.vx = p.vx || 0; p.vy = p.vy || 0; p.g = p.g || 0;
      p.drag = p.drag === undefined ? 1 : p.drag;
      p.size = p.size || 3; p.rot = p.rot || 0; p.vr = p.vr || 0;
      p.type = p.type || 'c';
      this.list.push(p);
      return p;
    }
    /** Explosão radial de partículas. */
    burst(x, y, n, o) {
      for (let i = 0; i < n; i++) {
        const a = o.angle !== undefined ? o.angle + U.rand(-(o.spread || 0.5), o.spread || 0.5) : Math.random() * Math.PI * 2;
        const s = U.rand(o.speedMin === undefined ? 30 : o.speedMin, o.speed || 160);
        const j = o.jitter || 0;
        this.add({
          x: x + U.rand(-j, j), y: y + U.rand(-j, j),
          vx: Math.cos(a) * s, vy: Math.sin(a) * s,
          life: U.rand((o.life || 0.6) * 0.6, o.life || 0.6),
          size: U.rand(o.sizeMin || 1.5, o.size || 4),
          color: Array.isArray(o.color) ? U.pick(o.color) : o.color,
          g: o.g || 0, drag: o.drag === undefined ? 0.94 : o.drag,
          type: o.type || 'c', glow: !!o.glow, shrink: o.shrink !== false,
          vr: o.vr ? U.rand(-o.vr, o.vr) : 0, rot: Math.random() * 6,
        });
      }
    }
    text(x, y, str, color, size) {
      this.add({ x, y, vy: -45, life: 0.9, type: 'text', text: str, color: color || '#fff', size: size || 11, drag: 0.96 });
    }
    update(dt) {
      const L = this.list;
      for (let i = L.length - 1; i >= 0; i--) {
        const p = L[i];
        p.life -= dt;
        if (p.life <= 0) { L[i] = L[L.length - 1]; L.pop(); continue; }
        p.vy += p.g * dt;
        if (p.drag !== 1) { const d = Math.pow(p.drag, dt * 60); p.vx *= d; p.vy *= d; }
        p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
      }
    }
    draw(ctx, glowPass) {
      const L = this.list;
      if (glowPass) ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < L.length; i++) {
        const p = L[i];
        if (!!p.glow !== !!glowPass) continue;
        const a = U.clamp(p.life / p.max, 0, 1);
        ctx.globalAlpha = p.type === 'text' ? Math.min(1, a * 2) : a;
        ctx.fillStyle = p.color; ctx.strokeStyle = p.color;
        const sz = p.shrink === false ? p.size : p.size * (0.35 + 0.65 * a);
        switch (p.type) {
          case 'c':
            ctx.beginPath(); ctx.arc(p.x, p.y, sz, 0, 6.2832); ctx.fill(); break;
          case 's':
            ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillRect(-sz, -sz, sz * 2, sz * 2); ctx.restore(); break;
          case 'leaf':
            ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.beginPath(); ctx.ellipse(0, 0, sz * 1.4, sz * 0.6, 0, 0, 6.2832); ctx.fill(); ctx.restore(); break;
          case 'spark':
            ctx.lineWidth = Math.max(1, sz * 0.6); ctx.lineCap = 'round';
            ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.035, p.y - p.vy * 0.035); ctx.stroke(); break;
          case 'ring':
            ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(p.x, p.y, p.size + (1 - a) * (p.grow || 30), 0, 6.2832); ctx.stroke(); break;
          case 'text':
            ctx.font = 'bold ' + p.size + 'px ' + LRP.FONT; ctx.textAlign = 'center';
            ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.7)'; ctx.strokeText(p.text, p.x, p.y);
            ctx.fillText(p.text, p.x, p.y); break;
          default: break;
        }
      }
      ctx.globalAlpha = 1;
      if (glowPass) ctx.globalCompositeOperation = 'source-over';
    }
  }
  LRP.Particles = Particles;
})();
