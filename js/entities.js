/* ============================================================
 * entities.js — Inimigos, projéteis, perigos e plataformas.
 * Tipos de inimigo: terrestre, voador, perseguidor, atirador,
 * blindado e emboscada (surpresa). Cada mundo altera visual,
 * vida, velocidade e tipo de projétil.
 * ============================================================ */
(function () {
  'use strict';
  const LRP = window.LRP, U = LRP.U, T = LRP.TILE, G = LRP.GRAVITY;
  const Sound = LRP.Sound;
  const Ent = (LRP.Ent = {});

  const DEFS = {
    walker: { w: 24, h: 20, hp: 1, speed: 45, score: 100 },
    flyer: { w: 24, h: 18, hp: 1, speed: 0, score: 150 },
    chaser: { w: 30, h: 24, hp: 2, speed: 55, score: 200 },
    shooter: { w: 24, h: 28, hp: 2, speed: 0, score: 200 },
    armored: { w: 30, h: 24, hp: 3, speed: 32, score: 300 },
    ambusher: { w: 22, h: 34, hp: 2, speed: 0, score: 250 },
  };
  Ent.CHARS = { s: 'walker', b: 'flyer', c: 'chaser', t: 'shooter', a: 'armored', p: 'ambusher' };

  /* ---------------------------------------------------------- */
  /* Inimigo                                                    */
  /* ---------------------------------------------------------- */
  class Enemy {
    constructor(level, type, px, py) {
      const d = DEFS[type];
      this.level = level; this.type = type; this.world = level.world;
      this.w = d.w; this.h = d.h;
      this.x = px + (T - d.w) / 2; this.y = py + T - d.h;
      const bonus = type === 'walker' || type === 'flyer' ? (level.world >= 2 ? 1 : 0) : Math.floor(level.world / 2);
      this.hp = this.maxHp = d.hp + bonus;
      this.speed = d.speed * (1 + level.world * 0.08);
      this.score = d.score;
      this.vx = 0; this.vy = 0; this.dir = -1;
      this.alive = true; this.deathT = 0; this.hitT = 0; this.knockT = 0;
      this.seed = Math.random() * 10; this.t = Math.random() * 5;
      this.state = 'idle'; this.timer = 0; this.onGround = false;
      this.homeX = this.x; this.homeY = this.y;
      this.stunT = 0; this.charge = 0; this.rise = 0; this.cool = 1 + Math.random() * 1.5;
      this.lastHitId = -1; this.fromBoss = false;
      if (type === 'flyer') { this.y = py + 6; this.homeY = this.y; }
      if (type === 'ambusher') { this.state = 'hidden'; this.rise = 0; }
    }
    get cx() { return this.x + this.w / 2; }
    get cy() { return this.y + this.h / 2; }
    get hittable() { return this.alive && !(this.type === 'ambusher' && this.state === 'hidden'); }
    get harmful() {
      if (!this.alive) return false;
      if (this.type === 'ambusher') return this.state === 'up' || (this.state === 'rise' && this.rise > 0.4);
      if (this.type === 'armored' && this.stunT > 0) return false;
      return true;
    }
    rect() {
      if (this.type === 'ambusher') {
        const h = this.h * this.rise;
        return { x: this.x, y: this.y + this.h - h, w: this.w, h };
      }
      return this;
    }

    /** Aplica dano. Retorna true (dano), 'blocked' (escudo) ou false. */
    damage(n, fromX, kind) {
      if (!this.hittable) return false;
      if (this.type === 'armored' && this.stunT <= 0 && kind !== 'special' && kind !== 'dash' && kind !== 'stomp' &&
        U.sign(fromX - this.cx) === this.dir) {
        Sound.sfx('block');
        this.level.sparks(this.cx + this.dir * 14, this.cy - 4, '#ffffff');
        return 'blocked';
      }
      this.hp -= n; this.hitT = 0.12;
      if (this.hp <= 0) { this.kill(kind); return true; }
      Sound.sfx('hit');
      if (this.type === 'flyer') { this.state = 'return'; }
      else if (this.type !== 'shooter' && this.type !== 'ambusher') {
        this.knockT = 0.22; this.vx = U.sign(this.cx - fromX || 1) * 150; this.vy = -160;
      }
      return true;
    }
    stomp() {
      if (this.type === 'armored' && this.stunT <= 0) {
        this.stunT = 2.8; Sound.sfx('stomp');
        this.level.sparks(this.cx, this.y, '#ffe14a');
        return 'stun';
      }
      return this.damage(this.type === 'walker' || this.type === 'flyer' ? 99 : 1, this.cx, 'stomp');
    }
    kill(kind) {
      this.alive = false; this.deathT = 0.4;
      this.level.onEnemyKilled(this, kind);
    }

    groundMove(dt, speed, edgeTurn) {
      if (this.knockT > 0) { this.knockT -= dt; this.vx = U.approach(this.vx, 0, 500 * dt); }
      else this.vx = this.dir * speed;
      this.vy = Math.min(this.vy + G * dt, 900);
      const res = this.level.moveBody(this, dt);
      this.onGround = res.ground;
      if (this.knockT <= 0) {
        if (res.wallL && this.dir < 0) this.dir = 1;
        else if (res.wallR && this.dir > 0) this.dir = -1;
        if (edgeTurn && this.onGround) {
          const fx = this.dir > 0 ? this.x + this.w + 2 : this.x - 2;
          if (!this.level.groundAt(fx, this.y + this.h + 4)) this.dir *= -1;
        }
      }
      if (this.y > this.level.pxH + 64) { this.alive = false; this.deathT = 0; }
      return res;
    }

    update(dt) {
      if (!this.alive) { this.deathT -= dt; return; }
      this.t += dt;
      if (this.hitT > 0) this.hitT -= dt;
      const L = this.level, p = L.player;
      const dx = p.x + p.w / 2 - this.cx, dy = p.y + p.h / 2 - this.cy;
      switch (this.type) {
        case 'walker': this.groundMove(dt, this.speed, true); break;
        case 'flyer': this.updateFlyer(dt, dx, dy); break;
        case 'chaser': {
          const sees = Math.abs(dx) < 240 && Math.abs(dy) < 80 && p.state !== 'dead';
          if (sees) { this.state = 'chase'; if (this.knockT <= 0) this.dir = dx > 0 ? 1 : -1; }
          else if (this.state === 'chase' && (Math.abs(dx) > 380 || Math.abs(dy) > 160)) this.state = 'idle';
          const chase = this.state === 'chase';
          const res = this.groundMove(dt, chase ? 145 + L.world * 10 : this.speed, !chase);
          if (chase && this.onGround && this.knockT <= 0 && ((res.wallR && dx > 0) || (res.wallL && dx < 0))) this.vy = -560;
          break;
        }
        case 'shooter': {
          this.vx = 0; this.vy = Math.min(this.vy + G * dt, 900);
          L.moveBody(this, dt);
          this.dir = dx > 0 ? 1 : -1;
          if (this.charge > 0) {
            this.charge += dt / 0.45;
            if (this.charge >= 1) { this.charge = 0; this.fire(dx, dy); this.cool = Math.max(1.2, 2.2 + Math.random() * 0.8 - L.world * 0.15); }
          } else {
            this.cool -= dt;
            if (this.cool <= 0 && Math.hypot(dx, dy) < 360 && L.onScreen(this, 0)) this.charge = 0.01;
          }
          break;
        }
        case 'armored':
          if (this.stunT > 0) {
            this.stunT -= dt; this.vx = 0; this.vy = Math.min(this.vy + G * dt, 900);
            this.onGround = L.moveBody(this, dt).ground;
          } else this.groundMove(dt, this.speed, true);
          break;
        case 'ambusher': this.updateAmbusher(dt, dx, dy); break;
        default: break;
      }
    }
    updateFlyer(dt, dx, dy) {
      const hx = this.homeX + Math.sin(this.t * 0.9 + this.seed) * 50;
      if (this.state === 'idle') {
        this.x = hx; this.y = this.homeY + Math.sin(this.t * 2.3) * 12;
        this.dir = dx > 0 ? 1 : -1;
        this.cool -= dt;
        if (this.cool <= 0 && Math.abs(dx) < 170 && dy > 10 && dy < 230 && this.level.player.state !== 'dead') {
          this.state = 'swoop'; this.timer = 0;
          const d = Math.hypot(dx, dy) || 1;
          this.vx = (dx / d) * 220; this.vy = (dy / d) * 220;
        }
      } else if (this.state === 'swoop') {
        this.timer += dt;
        this.x += this.vx * dt; this.y += this.vy * dt; this.vy -= 200 * dt;
        this.dir = this.vx > 0 ? 1 : -1;
        if (this.timer > 1.0 || this.level.solidAtPx(this.cx, this.y + this.h)) this.state = 'return';
      } else {
        const hy = this.homeY;
        const ddx = hx - this.x, ddy = hy - this.y, d = Math.hypot(ddx, ddy);
        if (d < 5) { this.state = 'idle'; this.cool = 1.5 + Math.random(); }
        else { this.x += (ddx / d) * 120 * dt; this.y += (ddy / d) * 120 * dt; this.dir = ddx > 0 ? 1 : -1; }
      }
    }
    updateAmbusher(dt, dx, dy) {
      this.timer -= dt;
      switch (this.state) {
        case 'hidden':
          if (this.timer <= 0 && Math.abs(dx) < 90 && dy > -150 && dy < 60 && this.level.player.state !== 'dead') {
            this.state = 'rise'; Sound.sfx('crumble');
            this.level.particles.burst(this.cx, this.y + this.h, 8, { color: LRP.WORLDS[this.world].ground, speed: 120, angle: -Math.PI / 2, spread: 1, g: 500, life: 0.5 });
          }
          break;
        case 'rise':
          this.rise = Math.min(1, this.rise + dt / 0.25);
          if (this.rise >= 1) { this.state = 'up'; this.timer = 1.4; }
          break;
        case 'up':
          this.dir = dx > 0 ? 1 : -1;
          if (this.timer <= 0) this.state = 'sink';
          break;
        default:
          this.rise = Math.max(0, this.rise - dt / 0.3);
          if (this.rise <= 0) { this.state = 'hidden'; this.timer = 1.3; }
      }
    }
    fire(dx, dy) {
      const L = this.level, theme = LRP.WORLDS[this.world].theme;
      const sx = this.cx + this.dir * 8, sy = this.y + 10;
      const pdx = dx, pdy = dy + 6;
      const d = Math.hypot(pdx, pdy) || 1;
      let o;
      if (theme === 'forest') { const tt = 0.95; o = { kind: 'spore', vx: pdx / tt, vy: pdy / tt - 0.5 * 700 * tt, g: 700, r: 6 }; }
      else if (theme === 'desert') o = { kind: 'dart', vx: this.dir * 270, vy: 0, r: 5 };
      else if (theme === 'mountain') o = { kind: 'ice', vx: (pdx / d) * 230, vy: (pdy / d) * 230, r: 6 };
      else if (theme === 'dark') o = { kind: 'orb', vx: (pdx / d) * 110, vy: (pdy / d) * 110, r: 7, homing: 1.7, life: 4.5, destructible: true, solid: false };
      else o = { kind: 'fire', vx: (pdx / d) * 240, vy: (pdy / d) * 240, r: 7 };
      o.x = sx; o.y = sy; o.owner = 'enemy';
      L.addProjectile(new Projectile(o));
      Sound.sfx(theme === 'castle' ? 'fire' : 'shoot');
    }
  }
  Ent.Enemy = Enemy;

  /* ---------------------------------------------------------- */
  /* Projétil                                                   */
  /* ---------------------------------------------------------- */
  const PCOL = { spore: '#9be36a', dart: '#e8d8a8', ice: '#c8f0ff', orb: '#d070ff', fire: '#ff8a20', aurora: '#9af0ff', acorn: '#a86a2a', sand: '#e8c070', rock: '#8a7a6a', dark: '#b050ff', star: '#ffe070' };
  class Projectile {
    constructor(o) {
      this.x = 0; this.y = 0; this.vx = 0; this.vy = 0; this.r = 6; this.g = 0; this.life = 3;
      this.dmg = 1; this.owner = 'enemy'; this.kind = 'orb'; this.pierce = false; this.homing = 0;
      this.solid = true; this.breaks = false; this.destructible = false;
      this.alive = true; this.t = 0; this.hit = new Set();
      Object.assign(this, o);
    }
    update(dt, L) {
      this.t += dt; this.life -= dt;
      if (this.homing && L.player.state !== 'dead') {
        const p = L.player;
        const ang = Math.atan2(this.vy, this.vx), want = Math.atan2(p.y + p.h / 2 - this.y, p.x + p.w / 2 - this.x);
        let da = want - ang;
        while (da > Math.PI) da -= Math.PI * 2;
        while (da < -Math.PI) da += Math.PI * 2;
        const na = ang + U.clamp(da, -this.homing * dt, this.homing * dt);
        const sp = Math.hypot(this.vx, this.vy);
        this.vx = Math.cos(na) * sp; this.vy = Math.sin(na) * sp;
      }
      this.vy += this.g * dt;
      this.x += this.vx * dt; this.y += this.vy * dt;
      if (this.solid && L.solidAtPx(this.x, this.y)) {
        if (this.breaks) L.breakAtPx(this.x, this.y);
        this.die(L); return;
      }
      if (this.life <= 0) { this.die(L); return; }
      if (this.y > L.pxH + 60) this.alive = false;
      if (this.kind === 'aurora' || this.kind === 'fire' || this.kind === 'orb' || this.kind === 'dark') {
        if (Math.random() < 0.6) L.particles.add({ x: this.x + U.rand(-4, 4), y: this.y + U.rand(-4, 4), vx: -this.vx * 0.1, vy: -this.vy * 0.1, life: 0.3, size: 2.5, color: PCOL[this.kind], glow: true });
      }
    }
    die(L) {
      this.alive = false;
      L.particles.burst(this.x, this.y, 8, { color: PCOL[this.kind] || '#fff', speed: 120, life: 0.35, size: 3, glow: this.kind === 'aurora' || this.kind === 'orb' || this.kind === 'fire' });
    }
    hits(rc) {
      const nx = U.clamp(this.x, rc.x, rc.x + rc.w), ny = U.clamp(this.y, rc.y, rc.y + rc.h);
      return (this.x - nx) * (this.x - nx) + (this.y - ny) * (this.y - ny) < this.r * this.r;
    }
    draw(ctx, t) {
      const c = PCOL[this.kind] || '#fff';
      ctx.save(); ctx.translate(this.x, this.y);
      switch (this.kind) {
        case 'aurora': {
          ctx.rotate(Math.atan2(this.vy, this.vx));
          ctx.globalCompositeOperation = 'lighter';
          ctx.fillStyle = 'rgba(120,220,255,0.35)'; ctx.beginPath(); ctx.ellipse(0, 0, 18, 16, 0, 0, 7); ctx.fill();
          ctx.fillStyle = '#c8f8ff';
          ctx.beginPath(); ctx.arc(-4, 0, 14, -1.2, 1.2); ctx.arc(-10, 0, 12, 1.0, -1.0, true); ctx.closePath(); ctx.fill();
          break;
        }
        case 'dart': ctx.rotate(Math.atan2(this.vy, this.vx)); ctx.fillStyle = '#5a3a1a'; ctx.fillRect(-8, -1, 12, 2); ctx.fillStyle = '#d8d8e0'; ctx.beginPath(); ctx.moveTo(4, -2.5); ctx.lineTo(9, 0); ctx.lineTo(4, 2.5); ctx.fill(); ctx.fillStyle = '#e04040'; ctx.fillRect(-9, -2, 3, 4); break;
        case 'ice': ctx.rotate(Math.atan2(this.vy, this.vx)); ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(9, 0); ctx.lineTo(-6, -4); ctx.lineTo(-3, 0); ctx.lineTo(-6, 4); ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#4a8ab8'; ctx.lineWidth = 1; ctx.stroke(); break;
        case 'acorn': ctx.rotate(this.t * 8); ctx.fillStyle = '#a86a2a'; ctx.beginPath(); ctx.ellipse(0, 1, 5, 6, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#6a4018'; ctx.beginPath(); ctx.ellipse(0, -3, 6, 3.5, 0, 0, 7); ctx.fill(); break;
        case 'rock': ctx.rotate(this.t * 5); ctx.fillStyle = '#7a6a5a'; ctx.beginPath(); ctx.moveTo(-this.r, 0); ctx.lineTo(-this.r * 0.4, -this.r); ctx.lineTo(this.r * 0.7, -this.r * 0.7); ctx.lineTo(this.r, this.r * 0.3); ctx.lineTo(0, this.r); ctx.closePath(); ctx.fill(); break;
        default: {
          const glow = this.kind === 'orb' || this.kind === 'fire' || this.kind === 'dark' || this.kind === 'star';
          if (glow) { ctx.fillStyle = U.rgba(c, 0.3); ctx.beginPath(); ctx.arc(0, 0, this.r * 2, 0, 7); ctx.fill(); }
          ctx.fillStyle = c; ctx.beginPath(); ctx.arc(0, 0, this.r, 0, 7); ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.beginPath(); ctx.arc(-this.r * 0.3, -this.r * 0.3, this.r * 0.4, 0, 7); ctx.fill();
        }
      }
      ctx.restore();
    }
  }
  Ent.Projectile = Projectile;

  /* ---------------------------------------------------------- */
  /* Perigos                                                    */
  /* ---------------------------------------------------------- */
  function circleHits(cx, cy, r, rc) {
    const nx = U.clamp(cx, rc.x, rc.x + rc.w), ny = U.clamp(cy, rc.y, rc.y + rc.h);
    return (cx - nx) * (cx - nx) + (cy - ny) * (cy - ny) < r * r;
  }

  /** Onda de choque que percorre o chão. */
  class Shockwave {
    constructor(x, groundY, dir, speed, color) { this.x = x; this.gy = groundY; this.dir = dir; this.speed = speed || 260; this.h = 20; this.life = 2.4; this.alive = true; this.t = 0; this.color = color || '#ffe0a0'; }
    update(dt, L) {
      this.t += dt; this.life -= dt;
      this.x += this.dir * this.speed * dt;
      if (this.life <= 0 || L.solidAtPx(this.x + this.dir * 8, this.gy - 8) || !L.groundAt(this.x, this.gy + 4)) this.alive = false;
      if (Math.random() < 0.5) L.particles.add({ x: this.x, y: this.gy - 2, vx: U.rand(-30, 30), vy: U.rand(-120, -40), g: 400, life: 0.4, size: 2.5, color: this.color });
    }
    hits(rc) { return U.overlap({ x: this.x - 9, y: this.gy - this.h, w: 18, h: this.h }, rc); }
    draw(ctx) {
      ctx.fillStyle = U.rgba(this.color, 0.85);
      ctx.beginPath(); ctx.moveTo(this.x - 12 * this.dir, this.gy);
      ctx.quadraticCurveTo(this.x - 2 * this.dir, this.gy - this.h * 1.3, this.x + 10 * this.dir, this.gy);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fillRect(this.x - 2, this.gy - this.h * 0.8, 3, this.h * 0.7);
    }
  }
  /** Ataque que irrompe do chão após um aviso (raízes, mãos sombrias, raios...). */
  class Erupt {
    constructor(x, groundY, o) {
      o = o || {};
      this.x = x; this.gy = groundY; this.warn = o.warn || 0.7; this.active = o.active || 0.5; this.w = o.w || 26; this.h = o.h || 90;
      this.style = o.style || 'root'; this.t = 0; this.alive = true; this.played = false;
    }
    get k() { const a = this.t - this.warn; if (a < 0) return 0; if (a < 0.1) return a / 0.1; if (a > this.active - 0.15) return Math.max(0, (this.active - a) / 0.15); return 1; }
    update(dt, L) {
      this.t += dt;
      if (this.t < this.warn) {
        if (Math.random() < 0.5) L.particles.add({ x: this.x + U.rand(-10, 10), y: this.gy, vx: U.rand(-20, 20), vy: U.rand(-140, -60), g: 500, life: 0.4, size: 2, color: this.style === 'lightning' ? '#c8b0ff' : this.style === 'hand' ? '#9a50ff' : '#8a6a3a' });
      } else if (!this.played) {
        this.played = true;
        Sound.sfx(this.style === 'lightning' ? 'thunder' : 'break');
        L.cam.shake(3, 0.15);
      }
      if (this.t > this.warn + this.active) this.alive = false;
    }
    hits(rc) {
      const k = this.k; if (k <= 0.2) return false;
      return U.overlap({ x: this.x - this.w / 2 + 3, y: this.gy - this.h * k, w: this.w - 6, h: this.h * k }, rc);
    }
    draw(ctx, t) {
      if (this.t < this.warn) {
        const a = 0.3 + 0.3 * Math.sin(this.t * 30);
        ctx.fillStyle = this.style === 'lightning' ? 'rgba(200,170,255,' + a + ')' : 'rgba(255,60,60,' + a + ')';
        ctx.fillRect(this.x - this.w / 2, this.gy - 4, this.w, 4);
        if (this.style === 'lightning') { ctx.fillStyle = 'rgba(200,170,255,0.15)'; ctx.fillRect(this.x - this.w / 2, this.gy - 400, this.w, 400); }
        return;
      }
      const k = this.k, h = this.h * k;
      if (this.style === 'root') {
        ctx.fillStyle = '#6a4423'; ctx.strokeStyle = '#3a2010'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(this.x - 12, this.gy); ctx.quadraticCurveTo(this.x - 6, this.gy - h * 0.5, this.x + 2, this.gy - h); ctx.quadraticCurveTo(this.x + 6, this.gy - h * 0.5, this.x + 12, this.gy); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#4fb833'; ctx.beginPath(); ctx.ellipse(this.x + 6, this.gy - h * 0.6, 6, 2.5, 0.6, 0, 7); ctx.fill();
      } else if (this.style === 'hand') {
        ctx.fillStyle = 'rgba(60,20,110,0.92)';
        ctx.beginPath(); ctx.moveTo(this.x - 9, this.gy); ctx.lineTo(this.x - 8, this.gy - h * 0.7);
        for (let i = 0; i < 4; i++) { const fx = this.x - 8 + i * 5.3; ctx.lineTo(fx, this.gy - h); ctx.lineTo(fx + 2.5, this.gy - h * 0.78); }
        ctx.lineTo(this.x + 9, this.gy - h * 0.6); ctx.lineTo(this.x + 9, this.gy); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#ff5af0'; ctx.fillRect(this.x - 3, this.gy - h * 0.5, 2, 2); ctx.fillRect(this.x + 2, this.gy - h * 0.5, 2, 2);
      } else if (this.style === 'lightning') {
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = 'rgba(200,180,255,0.9)'; ctx.lineWidth = 6;
        ctx.beginPath(); let yy = this.gy - 420; ctx.moveTo(this.x, yy);
        while (yy < this.gy) { yy += 24; ctx.lineTo(this.x + U.rand(-8, 8), Math.min(yy, this.gy)); }
        ctx.stroke(); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.stroke();
        ctx.restore();
      } else {
        ctx.fillStyle = '#e8c070'; ctx.beginPath(); ctx.moveTo(this.x - 14, this.gy); ctx.lineTo(this.x, this.gy - h); ctx.lineTo(this.x + 14, this.gy); ctx.closePath(); ctx.fill();
      }
    }
  }
  /** Objeto que cai do alto com sombra de aviso (pedras, estalactites, meteoros). */
  class Falling {
    constructor(L, x, o) {
      o = o || {};
      this.x = x; this.style = o.style || 'rock'; this.warn = o.warn === undefined ? 0.8 : o.warn; this.r = o.r || 11;
      this.y = (o.y !== undefined ? o.y : L.cam.y - 40); this.vy = 0; this.t = 0; this.alive = true;
      this.gy = L.findGroundY(x, Math.max(0, this.y + 10));
    }
    update(dt, L) {
      this.t += dt;
      if (this.t < this.warn) return;
      this.vy = Math.min(this.vy + 1500 * dt, 900);
      this.y += this.vy * dt;
      if (this.y + this.r >= this.gy || L.solidAtPx(this.x, this.y + this.r)) {
        this.alive = false;
        const col = this.style === 'icicle' ? '#c8f0ff' : this.style === 'meteor' ? '#ff8a30' : '#8a7a6a';
        L.particles.burst(this.x, this.y, 12, { color: col, speed: 180, g: 600, life: 0.5, size: 3, type: 's', vr: 8, glow: this.style === 'meteor' });
        Sound.sfx(this.style === 'meteor' ? 'explode' : 'break');
        if (this.style === 'meteor') L.cam.shake(3, 0.2);
      }
      if (this.y > L.pxH + 50) this.alive = false;
    }
    hits(rc) { return this.t >= this.warn && circleHits(this.x, this.y, this.r * 0.85, rc); }
    draw(ctx, t) {
      if (this.gy < 1e8) {
        const a = this.t < this.warn ? 0.25 + 0.25 * Math.sin(this.t * 25) : 0.4;
        ctx.fillStyle = 'rgba(0,0,0,' + a + ')'; ctx.beginPath(); ctx.ellipse(this.x, this.gy - 2, this.r + 4, 3, 0, 0, 7); ctx.fill();
      }
      if (this.t < this.warn) return;
      ctx.save(); ctx.translate(this.x, this.y);
      if (this.style === 'icicle') {
        ctx.fillStyle = '#d8f6ff'; ctx.strokeStyle = '#5a9ac8'; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(-7, -this.r * 1.4); ctx.lineTo(7, -this.r * 1.4); ctx.lineTo(0, this.r); ctx.closePath(); ctx.fill(); ctx.stroke();
      } else if (this.style === 'meteor') {
        ctx.fillStyle = 'rgba(255,120,30,0.35)'; ctx.beginPath(); ctx.ellipse(0, -14, this.r, this.r * 2.4, 0, 0, 7); ctx.fill();
        ctx.fillStyle = '#ffb040'; ctx.beginPath(); ctx.arc(0, 0, this.r, 0, 7); ctx.fill();
        ctx.fillStyle = '#5a2a1a'; ctx.beginPath(); ctx.arc(2, 2, this.r * 0.55, 0, 7); ctx.fill();
      } else {
        ctx.rotate(this.t * 4); ctx.fillStyle = '#8a7a6a'; ctx.strokeStyle = '#3a3028'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(-this.r, 0); ctx.lineTo(-this.r * 0.4, -this.r); ctx.lineTo(this.r * 0.7, -this.r * 0.7); ctx.lineTo(this.r, this.r * 0.3); ctx.lineTo(0, this.r); ctx.closePath(); ctx.fill(); ctx.stroke();
      }
      ctx.restore();
    }
  }
  /** Feixe horizontal (laser) com aviso prévio. */
  class Beam {
    constructor(y, x0, x1, o) { o = o || {}; this.y = y; this.x0 = x0; this.x1 = x1; this.warn = o.warn || 0.9; this.active = o.active || 0.6; this.h = o.h || 20; this.t = 0; this.alive = true; this.played = false; }
    update(dt, L) {
      this.t += dt;
      if (this.t >= this.warn && !this.played) { this.played = true; Sound.sfx('laser'); L.cam.shake(4, this.active); }
      if (this.t > this.warn + this.active) this.alive = false;
    }
    hits(rc) { return this.t >= this.warn && U.overlap({ x: this.x0, y: this.y - this.h / 2, w: this.x1 - this.x0, h: this.h }, rc); }
    draw(ctx, t) {
      if (this.t < this.warn) {
        ctx.fillStyle = 'rgba(255,60,90,' + (0.3 + 0.3 * Math.sin(this.t * 30)) + ')';
        ctx.fillRect(this.x0, this.y - 1.5, this.x1 - this.x0, 3);
        return;
      }
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const fl = 1 + Math.sin(t * 60) * 0.15;
      ctx.fillStyle = 'rgba(255,60,120,0.5)'; ctx.fillRect(this.x0, this.y - this.h * 0.7 * fl, this.x1 - this.x0, this.h * 1.4 * fl);
      ctx.fillStyle = 'rgba(255,220,240,0.95)'; ctx.fillRect(this.x0, this.y - this.h * 0.25, this.x1 - this.x0, this.h * 0.5);
      ctx.restore();
    }
  }
  /** Bola rolante (avalanche / pedregulho). Pode ser destruída com golpes. */
  class Rolling {
    constructor(x, y, dir, o) {
      o = o || {};
      this.r = o.r || 14; this.style = o.style || 'snow';
      this.x = x - this.r; this.y = y - this.r * 2; this.w = this.r * 2; this.h = this.r * 2;
      this.vx = dir * (o.speed || 170); this.vy = 0; this.dir = dir; this.rot = 0; this.t = 0; this.alive = true; this.life = o.life || 9;
      this.dropT = 0; this.destructible = true;
    }
    update(dt, L) {
      this.t += dt; this.life -= dt;
      this.vy = Math.min(this.vy + G * dt, 900);
      const res = L.moveBody(this, dt);
      this.vx = this.dir * Math.abs(this.vx || 170);
      this.rot += (this.vx / this.r) * dt;
      if (res.wallL || res.wallR || this.life <= 0 || this.y > L.pxH + 40) this.shatter(L);
      if (res.ground && Math.random() < 0.3) L.particles.add({ x: this.x + this.r, y: this.y + this.h, vx: -this.vx * 0.2, vy: -40, g: 300, life: 0.4, size: 2, color: this.style === 'snow' ? '#ffffff' : '#9a8a7a' });
    }
    shatter(L) {
      if (!this.alive) return;
      this.alive = false;
      L.particles.burst(this.x + this.r, this.y + this.r, 14, { color: this.style === 'snow' ? ['#ffffff', '#d8f0ff'] : ['#8a7a6a', '#6a5a4a'], speed: 200, g: 600, life: 0.6, size: 3.5 });
      Sound.sfx('break');
    }
    onAttacked(L) { this.shatter(L); L.addScore(50, this.x + this.r, this.y); }
    hits(rc) { return circleHits(this.x + this.r, this.y + this.r, this.r * 0.85, rc); }
    attackRect() { return this; }
    draw(ctx) {
      ctx.save(); ctx.translate(this.x + this.r, this.y + this.r); ctx.rotate(this.rot);
      ctx.fillStyle = this.style === 'snow' ? '#f4fbff' : '#8a7a6a'; ctx.strokeStyle = this.style === 'snow' ? '#8ab4d8' : '#3a3028'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(0, 0, this.r, 0, 7); ctx.fill(); ctx.stroke();
      ctx.fillStyle = this.style === 'snow' ? '#cfe6f8' : '#6a5a4a';
      ctx.beginPath(); ctx.arc(this.r * 0.3, this.r * 0.2, this.r * 0.3, 0, 7); ctx.arc(-this.r * 0.4, -this.r * 0.3, this.r * 0.2, 0, 7); ctx.fill();
      ctx.restore();
    }
  }
  /** Barra de fogo giratória. */
  class Firebar {
    constructor(cx, cy, n, speed) { this.cx = cx; this.cy = cy; this.n = n || 5; this.speed = speed || 1.7; this.a = Math.random() * 6; this.alive = true; }
    update(dt) { this.a += this.speed * dt; }
    balls() { const arr = []; for (let i = 1; i <= this.n; i++) arr.push([this.cx + Math.cos(this.a) * i * 13, this.cy + Math.sin(this.a) * i * 13]); return arr; }
    hits(rc) { for (const b of this.balls()) if (circleHits(b[0], b[1], 6, rc)) return true; return false; }
    draw(ctx, t) {
      ctx.fillStyle = '#4a4450'; ctx.fillRect(this.cx - 8, this.cy - 8, 16, 16);
      ctx.fillStyle = '#7a7480'; ctx.fillRect(this.cx - 8, this.cy - 8, 16, 3);
      for (const b of this.balls()) {
        ctx.fillStyle = 'rgba(255,120,30,0.35)'; ctx.beginPath(); ctx.arc(b[0], b[1], 11, 0, 7); ctx.fill();
        ctx.fillStyle = '#ffb040'; ctx.beginPath(); ctx.arc(b[0], b[1], 6.5, 0, 7); ctx.fill();
        ctx.fillStyle = '#fff2a0'; ctx.beginPath(); ctx.arc(b[0], b[1], 3, 0, 7); ctx.fill();
      }
    }
  }
  /** Gerador de avalanche: libera bolas de neve quando o herói se aproxima. */
  class Avalanche {
    constructor(x, y) { this.x = x; this.y = y; this.timer = 0.5; this.alive = true; }
    update(dt, L) {
      const p = L.player;
      if (p.x < this.x && this.x - p.x < 620 && Math.abs(p.y - this.y) < 260) {
        this.timer -= dt;
        if (this.timer <= 0) {
          this.timer = 2.6 + Math.random() * 0.8;
          L.hazards.push(new Rolling(this.x + 16, this.y + 32, -1, { r: 13 + Math.random() * 5, speed: 150 + Math.random() * 60, style: 'snow' }));
        }
      }
    }
    hits() { return false; }
    draw(ctx, t) {
      ctx.fillStyle = '#e8f4ff'; ctx.beginPath(); ctx.ellipse(this.x + 16, this.y + 32, 22, 10, 0, Math.PI, 0); ctx.fill();
    }
  }
  /** Estalactite de gelo que cai quando o herói passa embaixo. */
  class Icicle {
    constructor(x, y) { this.x0 = x + 16; this.y0 = y; this.x = this.x0; this.y = y; this.vy = 0; this.state = 'hang'; this.timer = 0; this.alive = true; }
    update(dt, L) {
      const p = L.player;
      switch (this.state) {
        case 'hang':
          if (Math.abs(p.x + p.w / 2 - this.x0) < 40 && p.y > this.y0 && p.y - this.y0 < 300) { this.state = 'shake'; this.timer = 0.4; Sound.sfx('crumble'); }
          break;
        case 'shake':
          this.timer -= dt; this.x = this.x0 + Math.sin(this.timer * 80) * 1.5;
          if (this.timer <= 0) { this.state = 'fall'; this.x = this.x0; }
          break;
        case 'fall':
          this.vy = Math.min(this.vy + 1600 * dt, 900); this.y += this.vy * dt;
          if (L.solidAtPx(this.x, this.y + 24) || this.y > L.pxH) {
            this.state = 'gone'; this.timer = 4;
            L.particles.burst(this.x, this.y + 20, 10, { color: ['#ffffff', '#c8f0ff'], speed: 160, g: 600, life: 0.5, size: 3, type: 's', vr: 8 });
            Sound.sfx('break');
          }
          break;
        default:
          this.timer -= dt;
          if (this.timer <= 0) { this.state = 'hang'; this.y = this.y0; this.vy = 0; }
      }
    }
    hits(rc) { return this.state === 'fall' && U.overlap({ x: this.x - 6, y: this.y + 4, w: 12, h: 22 }, rc); }
    draw(ctx) {
      if (this.state === 'gone') { const k = 1 - this.timer / 4; if (k < 0.7) return; ctx.globalAlpha = (k - 0.7) / 0.3; }
      ctx.fillStyle = '#e0f8ff'; ctx.strokeStyle = '#6aa8d0'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(this.x - 8, this.y); ctx.lineTo(this.x + 8, this.y); ctx.lineTo(this.x, this.y + 28); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.fillRect(this.x - 3, this.y + 2, 2, 12);
      ctx.globalAlpha = 1;
    }
  }
  /** Zona de dano genérica controlada por callbacks (sopros, golpes de chefes). */
  class Zone {
    constructor(o) { this.rectFn = o.rect; this.drawFn = o.draw; this.life = o.life; this.t = 0; this.alive = true; this.delay = o.delay || 0; }
    update(dt) { this.t += dt; if (this.t > this.delay + this.life) this.alive = false; }
    hits(rc) { if (this.t < this.delay) return false; const r = this.rectFn(this); return r ? U.overlap(r, rc) : false; }
    draw(ctx, t) { if (this.drawFn) this.drawFn(ctx, this, t); }
  }
  Object.assign(Ent, { Shockwave, Erupt, Falling, Beam, Rolling, Firebar, Avalanche, Icicle, Zone });

  /* ---------------------------------------------------------- */
  /* Plataformas especiais                                      */
  /* ---------------------------------------------------------- */
  class Platform {
    constructor(kind, x, y, w, o) {
      o = o || {};
      this.kind = kind; this.x = x; this.y = y; this.w = w; this.h = kind === 'crumble' ? T : 12;
      this.x0 = x; this.y0 = y; this.dx = 0; this.dy = 0; this.prevY = y;
      this.solid = true; this.t = 0; this.state = 'idle'; this.timer = 0; this.vy = 0; this.alpha = 1; this.warn = false;
      this.ax = o.ax || 0; this.ay = o.ay || 0; this.speed = o.speed || 1.2; this.phase = o.phase || 0; this.group = o.group || 0;
    }
    update(dt, L) {
      const ox = this.x, oy = this.y;
      this.prevY = this.y; this.t += dt;
      switch (this.kind) {
        case 'move':
          this.x = this.x0 + Math.sin(this.t * this.speed + this.phase) * this.ax;
          this.y = this.y0 + Math.sin(this.t * this.speed + this.phase) * this.ay;
          break;
        case 'crumble':
          if (this.state === 'shake') {
            this.timer -= dt;
            if (this.timer <= 0) { this.state = 'fall'; this.solid = false; this.vy = 0; this.timer = 0; }
          } else if (this.state === 'fall') {
            this.vy += G * 0.6 * dt; this.y += this.vy * dt; this.timer += dt;
            if (this.timer > 1.6) { this.state = 'gone'; this.timer = 3; }
          } else if (this.state === 'gone') {
            this.timer -= dt;
            if (this.timer <= 0 && !U.overlap(L.player, { x: this.x0, y: this.y0, w: this.w, h: T })) {
              this.state = 'idle'; this.solid = true; this.x = this.x0; this.y = this.y0; this.prevY = this.y0;
            }
          }
          break;
        case 'blink': {
          const cyc = 2.6;
          const local = (L.time + (this.group ? cyc / 2 : 0)) % cyc;
          this.solid = local < cyc / 2;
          this.warn = this.solid && local > cyc / 2 - 0.5;
          break;
        }
        default: break;
      }
      this.dx = this.x - ox; this.dy = this.y - oy;
      if (this.kind === 'crumble' && this.state === 'fall') { this.dx = 0; this.dy = 0; }
    }
    touch() {
      if (this.kind === 'crumble' && this.state === 'idle') { this.state = 'shake'; this.timer = 0.45; Sound.sfx('crumble'); }
    }
    reset() {
      if (this.kind === 'crumble') { this.state = 'idle'; this.solid = true; this.x = this.x0; this.y = this.y0; this.prevY = this.y0; }
    }
    draw(ctx, t, L) {
      const W = LRP.Art.cur, pal = W.pal;
      switch (this.kind) {
        case 'move':
          for (let x = 0; x < this.w; x += T) {
            const m = (x === 0 ? 8 : 0) | (x + T >= this.w ? 2 : 0);
            ctx.drawImage(W.plank[m], this.x + x, this.y, T, T);
          }
          ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillRect(this.x + this.w / 2 - 3, this.y + 3, 6, 3);
          break;
        case 'crumble': {
          if (this.state === 'gone') return;
          const sh = this.state === 'shake' ? Math.sin(t * 90) * 1.5 : 0;
          const x = this.x + sh, y = this.y;
          const bark = pal.theme === 'mountain' ? '#9fc8e0' : pal.theme === 'castle' ? '#6a6470' : pal.theme === 'dark' ? '#4a3a6a' : pal.theme === 'desert' ? '#c8a060' : '#8a5a2a';
          ctx.fillStyle = bark; ctx.fillRect(x + 1, y, T - 2, 14);
          ctx.fillStyle = U.shade(bark, 0.25); ctx.fillRect(x + 1, y, T - 2, 3);
          ctx.fillStyle = U.shade(bark, -0.35); ctx.fillRect(x + 1, y + 11, T - 2, 3);
          ctx.strokeStyle = U.shade(bark, -0.5); ctx.lineWidth = 1;
          ctx.beginPath(); ctx.moveTo(x + 8, y + 3); ctx.lineTo(x + 12, y + 10); ctx.moveTo(x + 22, y + 4); ctx.lineTo(x + 18, y + 11); ctx.stroke();
          break;
        }
        case 'blink': {
          let a = this.solid ? 1 : 0.18;
          if (this.warn) a = 0.45 + 0.55 * (Math.sin(t * 40) > 0 ? 1 : 0);
          ctx.globalAlpha = a;
          const c = this.group ? '#ff8ad8' : '#8ae0ff';
          ctx.fillStyle = c; U.roundRect(ctx, this.x + 1, this.y, this.w - 2, 10, 4); ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fillRect(this.x + 4, this.y + 2, this.w - 8, 2);
          if (!this.solid) { ctx.strokeStyle = c; ctx.setLineDash([3, 3]); ctx.strokeRect(this.x + 1, this.y, this.w - 2, 10); ctx.setLineDash([]); }
          ctx.globalAlpha = 1;
          break;
        }
        case 'invis': {
          const p = L.player;
          const reach = LRP.Save.data.abilities.lantern ? 165 : 80;
          const d = U.dist(p.x + p.w / 2, p.y + p.h / 2, this.x + this.w / 2, this.y);
          const target = U.clamp(1.4 - d / reach, 0, 1);
          this.alpha = U.lerp(this.alpha === 1 && this.t < 0.05 ? 0 : this.alpha, target, 0.15);
          if (this.alpha < 0.02) return;
          ctx.globalAlpha = this.alpha;
          ctx.fillStyle = '#b48cff'; U.roundRect(ctx, this.x + 1, this.y, this.w - 2, 10, 3); ctx.fill();
          ctx.fillStyle = '#efe0ff'; ctx.fillRect(this.x + 3, this.y + 1, this.w - 6, 2);
          ctx.globalAlpha = 1;
          break;
        }
        default: break;
      }
    }
  }
  Ent.Platform = Platform;
})();
