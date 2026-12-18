/* ============================================================
 * bosses.js — Chefes com barra de vida, padrões de ataque,
 * pontos vulneráveis, fases de combate e animação de derrota.
 *  1. Ancião Raiz (Floresta)        — pisões, bolotas, raízes
 *  2. Escaravelho Faraó (Deserto)   — investidas, mergulho na areia
 *  3. Yeti Glacial (Montanhas)      — saltos, avalanches, sopro
 *  4. Espectro Sombrio (Trevas)     — teletransporte, orbes, mãos
 *  5. Rei do Caos (Castelo)         — 3 formas: Cavaleiro, Feiticeiro, Caos
 * ============================================================ */
(function () {
  'use strict';
  const LRP = window.LRP, U = LRP.U, Sound = LRP.Sound, Ent = LRP.Ent;

  class Boss {
    constructor(L, x, groundY) {
      this.L = L; this.groundY = groundY; this.spawnX = x;
      this.active = false; this.state = 'wait'; this.st = 0; this.flag = 0;
      this.phase = 1; this.vulnerable = false; this.hitFlash = 0; this.invulnT = 0;
      this.dead = false; this.deathT = 0; this.dir = -1; this.count = 0; this.last = '';
      this.playerHit = false; this.reported = false; this.alpha = 1; this.formLabel = '';
    }
    init(w, h, hp, name) {
      this.w = w; this.h = h; this.maxHp = this.hp = hp; this.name = name;
      this.x = this.spawnX - w / 2; this.y = this.groundY - h;
    }
    get cx() { return this.x + this.w / 2; }
    get cy() { return this.y + this.h / 2; }
    get P() { return this.L.player; }
    set(s) { this.state = s; this.st = 0; this.flag = 0; }
    start() { this.active = true; this.set('intro'); Sound.sfx('roar'); this.L.cam.shake(5, 0.8); }
    facePlayer() { this.dir = this.P.cx < this.cx ? -1 : 1; }
    clampArena() { const a = this.L.arena; this.x = U.clamp(this.x, a.l + 4, a.r - this.w - 4); }
    body() { return { x: this.x + 6, y: this.y + 6, w: this.w - 12, h: this.h - 6 }; }
    hurtRects() { return [this.body()]; }
    contactRects() { return this.vulnerable || this.state === 'intro' ? [] : [this.body()]; }
    canHit() { return this.vulnerable; }
    hit(dmg, srcX, kind) {
      if (this.dead || !this.active) return false;
      if (!this.canHit(srcX, kind)) {
        Sound.sfx('block');
        this.L.sparks(U.clamp(srcX, this.x, this.x + this.w), this.cy - 10, '#ffffff');
        return 'blocked';
      }
      if (this.invulnT > 0) return false;
      this.hp -= dmg; this.hitFlash = 0.14; this.invulnT = 0.32;
      Sound.sfx('bossHit'); this.L.cam.shake(3, 0.15);
      this.L.particles.burst(U.clamp(srcX, this.x, this.x + this.w), this.cy, 12, { color: ['#ffffff', '#ffe070'], speed: 200, life: 0.4, size: 3 });
      if (this.phase === 1 && this.hp <= this.maxHp / 2 && this.hp > 0) { this.phase = 2; this.onPhase2(); }
      if (this.hp <= 0) { this.hp = 0; this.onZero(); }
      return true;
    }
    onPhase2() { Sound.sfx('roar'); this.L.cam.shake(5, 0.6); this.L.banner('O chefe está furioso!', 1.6); }
    onZero() { this.die(); }
    die() {
      this.dead = true; this.deathT = 0; this.vulnerable = false;
      Sound.sfx('roar'); Sound.stopMusic();
      this.L.clearBossThreats();
    }
    update(dt) {
      if (!this.active) return;
      this.st += dt;
      if (this.hitFlash > 0) this.hitFlash -= dt;
      if (this.invulnT > 0) this.invulnT -= dt;
      if (this.dead) {
        this.deathT += dt;
        if (Math.random() < 0.3) {
          const px = this.x + Math.random() * this.w, py = this.y + Math.random() * this.h;
          this.L.particles.burst(px, py, 10, { color: ['#ffe070', '#ff8a30', '#ffffff'], speed: 220, life: 0.5, size: 4, glow: true });
          if (Math.random() < 0.3) Sound.sfx('explode');
        }
        if (this.deathT > 2.4 && !this.reported) { this.reported = true; this.L.onBossDefeated(this); }
        return;
      }
      this.think(dt);
    }
    // utilidades de ataque
    shock(x, dir, speed, color) { this.L.hazards.push(new Ent.Shockwave(x, this.groundY, dir, speed || 250, color)); }
    proj(o) { o.owner = 'enemy'; o.fromBoss = true; this.L.addProjectile(new Ent.Projectile(o)); }
    aimAt(sx, sy, speed, spread) {
      const p = this.P; const a = Math.atan2(p.cy - sy, p.cx - sx) + (spread || 0);
      return { vx: Math.cos(a) * speed, vy: Math.sin(a) * speed };
    }
    summon(type, n) {
      const L = this.L;
      const alive = L.enemies.filter((e) => e.alive && e.fromBoss).length;
      for (let i = 0; i < n && alive + i < 3; i++) {
        const x = i % 2 === 0 ? L.arena.l + 40 : L.arena.r - 72;
        const e = new Ent.Enemy(L, type, x, this.groundY - 32 - 120);
        e.fromBoss = true; e.dir = i % 2 === 0 ? 1 : -1;
        if (type === 'flyer') { e.homeY = this.groundY - 160; e.y = e.homeY; e.homeX = x; }
        L.enemies.push(e);
        L.particles.burst(x + 16, this.groundY - 140, 14, { color: '#c070ff', speed: 140, life: 0.5, glow: true });
      }
    }
    pickNext(pool) {
      let s = U.pick(pool);
      if (s === this.last && pool.length > 1) s = U.pick(pool.filter((x) => x !== this.last));
      this.last = s; return s;
    }
    drawShadow(ctx, w) {
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(this.cx, this.groundY, w || this.w * 0.55, 6, 0, 0, 7); ctx.fill();
    }
    flashCol(c) { return this.hitFlash > 0 ? '#ffffff' : c; }
  }

  /* ---------------------------------------------------------- */
  /* 1 — Ancião Raiz                                            */
  /* ---------------------------------------------------------- */
  class Treant extends Boss {
    constructor(L, x, gy) { super(L, x, gy); this.init(66, 118, 16, 'Ancião Raiz'); this.kneel = 0; this.arm = 0; this.leg = 0; }
    think(dt) {
      const p2 = this.phase === 2;
      this.kneel = U.approach(this.kneel, this.state === 'tired' ? 1 : 0, dt * 4);
      switch (this.state) {
        case 'intro': if (this.st > 1.8) this.set('idle'); break;
        case 'idle':
          this.vulnerable = false; this.facePlayer();
          this.x += this.dir * 36 * dt * (p2 ? 1.4 : 1); this.clampArena();
          if (this.st > (p2 ? 0.5 : 0.9)) this.next();
          break;
        case 'stomp':
          this.leg = this.st < 0.65 ? this.st / 0.65 : Math.max(0, 1 - (this.st - 0.65) * 6);
          if (this.st > 0.65 && this.flag === 0) { this.flag = 1; this.slam(); }
          if (p2 && this.st > 1.25 && this.flag === 1) { this.flag = 2; this.slam(); }
          if (this.st > (p2 ? 1.7 : 1.2)) this.set('idle');
          break;
        case 'acorns': {
          this.arm = Math.min(1, this.st * 3);
          const times = p2 ? [0.35, 0.6, 0.85, 1.1] : [0.35, 0.7, 1.05];
          if (this.flag < times.length && this.st > times[this.flag]) {
            this.flag++;
            const sx = this.cx + this.dir * 20, sy = this.y + 24, tt = 0.9;
            const tx = this.P.cx + U.rand(-50, 50);
            this.proj({ kind: 'acorn', x: sx, y: sy, vx: (tx - sx) / tt, vy: (this.P.cy - sy) / tt - 0.5 * 900 * tt, g: 900, r: 7, life: 3 });
            Sound.sfx('shoot');
          }
          if (this.st > 1.5) { this.arm = 0; this.set('idle'); }
          break;
        }
        case 'roots':
          if (this.flag < 3 && this.st > 0.2 + this.flag * 0.5) {
            this.flag++;
            this.L.hazards.push(new Ent.Erupt(this.P.cx, this.groundY, { warn: 0.65, active: 0.55, w: 28, h: 96, style: 'root' }));
          }
          if (this.st > 2.0) this.set('idle');
          break;
        case 'summon':
          if (this.st > 0.4 && !this.flag) { this.flag = 1; this.summon('walker', 2); Sound.sfx('roar'); }
          if (this.st > 1.1) this.set('idle');
          break;
        case 'tired':
          this.vulnerable = true;
          if (this.st > (p2 ? 2.3 : 2.9)) { this.vulnerable = false; this.set('idle'); }
          break;
        default: break;
      }
    }
    slam() {
      Sound.sfx('shock'); this.L.cam.shake(6, 0.35);
      this.shock(this.cx - 30, -1, 250, '#c8a060'); this.shock(this.cx + 30, 1, 250, '#c8a060');
      this.L.dust(this.cx + this.dir * 20, this.groundY, 12);
    }
    next() {
      this.count++;
      if (this.count % 3 === 0) { this.set('tired'); Sound.sfx('warn'); return; }
      this.set(this.pickNext(this.phase === 1 ? ['stomp', 'acorns'] : ['stomp', 'acorns', 'roots', 'summon']));
    }
    body() { const k = this.kneel * 34; return { x: this.x + 8, y: this.y + 10 + k, w: this.w - 16, h: this.h - 10 - k }; }
    draw(ctx, t) {
      const k = this.kneel * 34;
      this.drawShadow(ctx, 50);
      ctx.save();
      ctx.translate(this.cx, this.groundY);
      ctx.scale(this.dir, 1);
      if (this.state === 'intro') ctx.translate(Math.sin(t * 40) * 1.5, 0);
      const bark = this.flashCol('#6a4423'), barkD = this.flashCol('#3f2612');
      // pernas/raízes
      ctx.fillStyle = barkD;
      const lift = this.leg * 22;
      ctx.beginPath(); ctx.moveTo(-26, 0); ctx.lineTo(-18, -30 + k * 0.3); ctx.lineTo(-6, -30 + k * 0.3); ctx.lineTo(-10, 0); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(10, -lift); ctx.lineTo(6, -30 + k * 0.3); ctx.lineTo(18, -30 + k * 0.3); ctx.lineTo(28, -lift); ctx.closePath(); ctx.fill();
      // tronco
      ctx.translate(0, k);
      ctx.fillStyle = bark; ctx.strokeStyle = '#2a1608'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(-28, -26); ctx.quadraticCurveTo(-34, -70, -24, -100); ctx.lineTo(24, -100); ctx.quadraticCurveTo(34, -70, 28, -26); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = barkD; ctx.lineWidth = 2;
      for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(i * 9, -30); ctx.quadraticCurveTo(i * 10 + 3, -60, i * 8, -96); ctx.stroke(); }
      // braços (galhos)
      const ar = this.arm;
      ctx.strokeStyle = bark; ctx.lineWidth = 9; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-24, -76); ctx.quadraticCurveTo(-46, -60, -44, -36); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(24, -76); ctx.quadraticCurveTo(46 + ar * 6, -86 - ar * 30, 40 + ar * 8, -110 * (0.5 + ar * 0.5) - 20); ctx.stroke();
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(-44, -36); ctx.lineTo(-50, -28); ctx.moveTo(-44, -36); ctx.lineTo(-38, -26); ctx.stroke();
      // copa
      ctx.fillStyle = this.flashCol(this.phase === 2 ? '#7a8a2a' : '#3f8f3a');
      for (const [x, y, r] of [[-26, -104, 22], [0, -122, 28], [26, -104, 22], [-12, -96, 18], [14, -96, 18]]) { ctx.beginPath(); ctx.arc(x, y + Math.sin(t * 2 + x) * 1.5, r, 0, 7); ctx.fill(); }
      ctx.fillStyle = 'rgba(160,230,100,0.5)';
      for (const [x, y, r] of [[-20, -112, 8], [6, -132, 10], [28, -112, 7]]) { ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); }
      // rosto
      const eyeC = this.phase === 2 ? '#ff4a2a' : '#ffe14a';
      ctx.fillStyle = '#1a0a04';
      ctx.beginPath(); ctx.ellipse(-8, -84, 6, 5, 0, 0, 7); ctx.ellipse(12, -84, 6, 5, 0, 0, 7); ctx.fill();
      ctx.fillStyle = this.state === 'tired' ? '#8a8a6a' : eyeC;
      ctx.beginPath(); ctx.arc(-6, -84, 2.5, 0, 7); ctx.arc(14, -84, 2.5, 0, 7); ctx.fill();
      ctx.fillStyle = '#1a0a04'; ctx.beginPath(); ctx.ellipse(4, -68, 10, this.state === 'intro' || this.state === 'summon' ? 7 : 3, 0, 0, 7); ctx.fill();
      // núcleo
      const pulse = this.vulnerable ? 0.7 + 0.3 * Math.sin(t * 12) : 0.35;
      const g = ctx.createRadialGradient(2, -48, 2, 2, -48, this.vulnerable ? 26 : 14);
      g.addColorStop(0, 'rgba(180,255,140,' + pulse + ')'); g.addColorStop(1, 'rgba(180,255,140,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(2, -48, 26, 0, 7); ctx.fill();
      ctx.fillStyle = this.vulnerable ? '#e8ffd0' : '#6aa84a';
      ctx.beginPath(); ctx.moveTo(2, -58); ctx.lineTo(9, -48); ctx.lineTo(2, -38); ctx.lineTo(-5, -48); ctx.closePath(); ctx.fill();
      ctx.restore();
      if (this.state === 'tired') this.drawStars(ctx, t, this.cx, this.y + k - 6);
    }
    drawStars(ctx, t, x, y) {
      ctx.fillStyle = '#ffe14a';
      for (let i = 0; i < 3; i++) { const a = t * 5 + i * 2.1; ctx.beginPath(); ctx.arc(x + Math.cos(a) * 16, y + Math.sin(a) * 4, 2.5, 0, 7); ctx.fill(); }
    }
  }

  /* ---------------------------------------------------------- */
  /* 2 — Escaravelho Faraó                                      */
  /* ---------------------------------------------------------- */
  class Scarab extends Boss {
    constructor(L, x, gy) { super(L, x, gy); this.init(104, 60, 20, 'Escaravelho Faraó'); this.sink = 0; this.jy = 0; this.vy = 0; this.vx = 0; this.dbl = false; }
    think(dt) {
      const p2 = this.phase === 2, L = this.L, a = L.arena;
      switch (this.state) {
        case 'intro': if (this.st > 1.8) this.set('idle'); break;
        case 'idle':
          this.vulnerable = false; this.facePlayer(); this.dbl = false;
          if (this.st > (p2 ? 0.45 : 0.75)) {
            this.count++;
            this.set(this.pickNext(p2 ? ['charge', 'charge', 'burrow', 'spit', 'summon'] : ['charge', 'burrow', 'spit']));
          }
          break;
        case 'charge': {
          const tel = this.flag === 2 ? 0.35 : 0.8;
          if (this.st < 0.05 && this.flag === 0) { this.facePlayer(); this.flag = 1; Sound.sfx('warn'); }
          if (this.st < tel) { if (Math.random() < 0.4) L.dust(this.cx - this.dir * 40, this.groundY, 1); break; }
          this.x += this.dir * (p2 ? 470 : 380) * dt;
          if (Math.random() < 0.6) L.dust(this.cx - this.dir * 50, this.groundY, 1);
          if (this.x <= a.l + 6 || this.x + this.w >= a.r - 6) {
            this.clampArena();
            Sound.sfx('shock'); L.cam.shake(7, 0.4);
            for (let i = 0; i < (p2 ? 4 : 3); i++) L.hazards.push(new Ent.Falling(L, U.rand(a.l + 40, a.r - 40), { style: 'rock', warn: 0.5 + i * 0.15 }));
            if (p2 && !this.dbl) { this.dbl = true; this.dir = -this.dir; this.set('charge'); this.flag = 2; }
            else this.set('stunned');
          }
          break;
        }
        case 'stunned':
          this.vulnerable = true;
          if (this.st > (p2 ? 1.9 : 2.4)) { this.vulnerable = false; this.set('idle'); }
          break;
        case 'burrow':
          if (this.st < 0.5) this.sink = this.st / 0.5;
          else if (this.st < 1.6) {
            this.sink = 1;
            const tx = this.P.cx - this.w / 2;
            this.x = U.approach(this.x, tx, 240 * dt); this.clampArena();
            if (Math.random() < 0.5) L.dust(this.cx + U.rand(-30, 30), this.groundY, 1);
          } else if (this.st < 2.1) {
            if (Math.random() < 0.8) L.dust(this.cx + U.rand(-40, 40), this.groundY, 1);
            if (this.flag === 0) { this.flag = 1; Sound.sfx('warn'); }
          } else if (this.flag === 1) {
            this.flag = 2; this.sink = 0; this.vy = -640; this.jy = 0.01;
            Sound.sfx('explode'); L.cam.shake(5, 0.3);
            for (let i = -2; i <= 2; i++) this.proj({ kind: 'sand', x: this.cx, y: this.groundY - 30, vx: i * 110, vy: -420 - Math.abs(i) * 20, g: 800, r: 7, life: 3 });
          } else {
            this.vy += 1800 * dt; this.jy += this.vy * dt;
            if (this.jy >= 0) { this.jy = 0; L.cam.shake(3, 0.2); this.set('recover'); }
          }
          break;
        case 'recover':
          this.vulnerable = true;
          if (this.st > 1.1) { this.vulnerable = false; this.set('idle'); }
          break;
        case 'spit': {
          if (this.flag < 3 && this.st > 0.3 + this.flag * 0.4) {
            this.flag++; this.facePlayer();
            const sx = this.cx + this.dir * 50, sy = this.y + 20;
            for (const s of [-0.25, 0, 0.25]) { const v = this.aimAt(sx, sy, 240, s); this.proj({ kind: 'sand', x: sx, y: sy, vx: v.vx, vy: v.vy, r: 7, life: 3 }); }
            Sound.sfx('shoot');
          }
          if (this.st > 1.5) this.set('idle');
          break;
        }
        case 'summon':
          if (this.st > 0.3 && !this.flag) { this.flag = 1; this.summon('walker', 2); }
          if (this.st > 0.9) this.set('idle');
          break;
        default: break;
      }
      this.y = this.groundY - this.h + this.jy + this.sink * this.h;
    }
    body() { if (this.sink > 0.6) return { x: 0, y: -9999, w: 0, h: 0 }; return { x: this.x + 6, y: this.y + 10, w: this.w - 12, h: this.h - 10 - this.sink * this.h }; }
    hurtRects() { return this.sink > 0.6 ? [] : [this.body()]; }
    draw(ctx, t) {
      const flipped = this.state === 'stunned';
      if (this.sink >= 0.99) {
        ctx.fillStyle = '#c89a5a';
        ctx.beginPath(); ctx.ellipse(this.cx, this.groundY, 40, 10 + Math.sin(t * 20) * 2, 0, Math.PI, 0); ctx.fill();
        return;
      }
      if (this.jy === 0) this.drawShadow(ctx, 60);
      ctx.save();
      ctx.beginPath(); ctx.rect(this.x - 80, this.y - 120, this.w + 160, this.groundY - this.y + 120); ctx.clip();
      ctx.translate(this.cx, this.y + this.h);
      ctx.scale(this.dir, 1);
      if (flipped) { ctx.translate(0, -34); ctx.rotate(Math.PI + Math.sin(t * 18) * 0.06); ctx.translate(0, 34); }
      const legs = this.state === 'charge' && this.st > 0.8 ? 26 : flipped ? 30 : 8;
      ctx.strokeStyle = '#2a1a0a'; ctx.lineWidth = 4; ctx.lineCap = 'round';
      for (let i = 0; i < 3; i++) {
        const lx = -30 + i * 26, sw = Math.sin(t * legs + i * 2) * 6;
        ctx.beginPath(); ctx.moveTo(lx, -14); ctx.lineTo(lx + sw - 8, -4); ctx.lineTo(lx + sw - 4, 0); ctx.stroke();
      }
      const shell = this.flashCol('#3a2a5a');
      ctx.fillStyle = shell; ctx.strokeStyle = '#1a0a2a'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.ellipse(-8, -30, 46, 28, 0, Math.PI, 0); ctx.lineTo(38, -12); ctx.lineTo(-54, -12); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#e8b830'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-8, -58); ctx.lineTo(-8, -12); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(-8, -30, 36, 20, 0, Math.PI, 0); ctx.stroke();
      ctx.fillStyle = 'rgba(120,220,255,0.55)'; ctx.beginPath(); ctx.ellipse(-26, -42, 8, 5, -0.3, 0, 7); ctx.fill();
      // cabeça com toucado
      ctx.fillStyle = this.flashCol('#2a1a40'); ctx.strokeStyle = '#1a0a2a';
      ctx.beginPath(); ctx.ellipse(42, -24, 16, 14, 0, 0, 7); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#e8b830';
      for (let i = 0; i < 3; i++) ctx.fillRect(30 + i * 7, -38, 4, 12);
      ctx.fillStyle = '#2a6aca'; for (let i = 0; i < 3; i++) ctx.fillRect(33 + i * 7, -38, 3, 12);
      ctx.strokeStyle = '#1a0a04'; ctx.lineWidth = 3.5;
      const m = this.state === 'charge' ? Math.sin(t * 20) * 0.2 : 0;
      ctx.beginPath(); ctx.moveTo(54, -24); ctx.quadraticCurveTo(66, -30 - m * 20, 64, -16); ctx.moveTo(54, -18); ctx.quadraticCurveTo(66, -10 + m * 20, 60, -6); ctx.stroke();
      ctx.fillStyle = this.phase === 2 ? '#ff4a2a' : '#ffd040';
      ctx.beginPath(); ctx.arc(48, -27, 3, 0, 7); ctx.fill();
      ctx.restore();
      if (flipped || this.state === 'recover') {
        ctx.fillStyle = '#ffe14a';
        for (let i = 0; i < 3; i++) { const a = t * 5 + i * 2.1; ctx.beginPath(); ctx.arc(this.cx + Math.cos(a) * 20, this.y - 8 + Math.sin(a) * 4, 2.5, 0, 7); ctx.fill(); }
      }
    }
  }

  /* ---------------------------------------------------------- */
  /* 3 — Yeti Glacial                                           */
  /* ---------------------------------------------------------- */
  class Yeti extends Boss {
    constructor(L, x, gy) { super(L, x, gy); this.init(72, 94, 22, 'Yeti Glacial'); this.vy = 0; this.vx = 0; this.air = false; this.mouth = 0; this.crouch = 0; }
    think(dt) {
      const p2 = this.phase === 2, L = this.L, a = L.arena;
      this.mouth = U.approach(this.mouth, this.state === 'breath' || this.state === 'intro' ? 1 : 0, dt * 5);
      switch (this.state) {
        case 'intro': if (this.st > 1.8) this.set('idle'); break;
        case 'idle':
          this.vulnerable = false; this.facePlayer();
          this.x += this.dir * 50 * dt; this.clampArena();
          if (this.st > (p2 ? 0.5 : 0.85)) {
            this.count++;
            this.set(this.pickNext(['leap', 'boulder', 'breath']));
          }
          break;
        case 'leap':
          if (this.st < 0.5) { this.crouch = this.st / 0.5; break; }
          if (!this.air && this.flag === 0) {
            this.flag = 1; this.air = true; this.crouch = 0;
            const tx = U.clamp(this.P.cx - this.w / 2, a.l + 8, a.r - this.w - 8);
            this.vx = (tx - this.x) / 0.9; this.vy = -810;
            Sound.sfx('jump');
          }
          if (this.air) {
            this.vy += 1800 * dt; this.x += this.vx * dt; this.y += this.vy * dt; this.clampArena();
            if (this.y >= this.groundY - this.h && this.vy > 0) {
              this.y = this.groundY - this.h; this.air = false;
              Sound.sfx('shock'); L.cam.shake(8, 0.45);
              this.shock(this.cx - 30, -1, 270, '#e8f4ff'); this.shock(this.cx + 30, 1, 270, '#e8f4ff');
              const n = p2 ? 6 : 4;
              for (let i = 0; i < n; i++) L.hazards.push(new Ent.Falling(L, U.rand(a.l + 30, a.r - 30), { style: 'icicle', warn: 0.55 + i * 0.12, r: 10 }));
              this.set('dazed');
            }
          }
          break;
        case 'dazed':
          this.vulnerable = true;
          if (this.st > (p2 ? 1.3 : 1.6)) { this.vulnerable = false; this.set('idle'); }
          break;
        case 'boulder': {
          const times = p2 ? [0.6, 1.1] : [0.6];
          if (this.flag < times.length && this.st > times[this.flag]) {
            this.flag++; this.facePlayer();
            L.hazards.push(new Ent.Rolling(this.cx + this.dir * 40, this.groundY, this.dir, { r: 19, speed: 210, style: 'snow', life: 6 }));
            Sound.sfx('shock');
          }
          if (this.st > (p2 ? 1.6 : 1.2)) this.set('idle');
          break;
        }
        case 'breath':
          if (this.st < 0.8) {
            if (this.flag === 0) { this.flag = 1; this.facePlayer(); Sound.sfx('charge'); }
            L.particles.add({ x: this.cx + this.dir * U.rand(60, 120), y: this.y + 26 + U.rand(-20, 20), vx: -this.dir * 160, vy: 0, life: 0.35, size: 2, color: '#e8f8ff' });
            break;
          }
          if (this.flag === 1) {
            this.flag = 2; Sound.sfx('wind');
            const self = this;
            L.hazards.push(new Ent.Zone({
              life: p2 ? 1.5 : 1.2, fromBoss: true,
              rect: () => ({ x: self.dir > 0 ? self.cx + 24 : self.cx - 24 - 190, y: self.y + 12, w: 190, h: 38 }),
              draw: (ctx, z, t) => {
                for (let i = 0; i < 4; i++) L.particles.add({ x: self.cx + self.dir * 30, y: self.y + 30 + U.rand(-10, 10), vx: self.dir * U.rand(260, 380), vy: U.rand(-40, 40), life: 0.55, size: U.rand(2, 4.5), color: U.pick(['#ffffff', '#c8f0ff', '#9fd8f0']) });
              },
            }));
          }
          if (this.st > 0.8 + (p2 ? 1.5 : 1.2)) this.set('panting');
          break;
        case 'panting':
          this.vulnerable = true;
          if (this.st > 1.5) { this.vulnerable = false; this.set('idle'); }
          break;
        default: break;
      }
    }
    draw(ctx, t) {
      if (!this.air) this.drawShadow(ctx, 44);
      ctx.save();
      ctx.translate(this.cx, this.y + this.h);
      ctx.scale(this.dir, 1);
      const cr = this.crouch * 10, pant = this.state === 'panting' || this.state === 'dazed' ? Math.sin(t * 10) * 2 : 0;
      ctx.translate(0, cr * 0.5);
      ctx.scale(1 + this.crouch * 0.08, 1 - this.crouch * 0.1);
      const fur = this.flashCol('#f2f6fa'), furD = this.flashCol('#c8d6e4');
      ctx.fillStyle = furD;
      ctx.fillRect(-26, -26, 16, 26); ctx.fillRect(10, -26, 16, 26);
      ctx.fillStyle = fur; ctx.strokeStyle = '#7a8aa0'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-34, -20);
      for (let i = 0; i <= 8; i++) { const a = Math.PI + (i / 8) * Math.PI; ctx.lineTo(Math.cos(a) * (36 + (i % 2) * 4), -50 + Math.sin(a) * (44 + (i % 2) * 4) + pant); }
      ctx.lineTo(34, -20); ctx.quadraticCurveTo(0, -10, -34, -20); ctx.closePath(); ctx.fill(); ctx.stroke();
      // braços
      ctx.fillStyle = fur;
      const sw = this.state === 'boulder' ? -Math.min(1, this.st * 2) * 40 : 0;
      ctx.save(); ctx.translate(26, -62); ctx.rotate((sw * Math.PI) / 180 + 0.3); ctx.beginPath(); ctx.ellipse(0, 18, 11, 22, 0, 0, 7); ctx.fill(); ctx.stroke(); ctx.restore();
      ctx.beginPath(); ctx.ellipse(-30, -44, 10, 22, 0.25, 0, 7); ctx.fill(); ctx.stroke();
      // rosto
      ctx.fillStyle = this.flashCol('#6aa8d8');
      ctx.beginPath(); ctx.ellipse(10, -70 + pant, 18, 14, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#e8f4ff'; ctx.beginPath(); ctx.moveTo(-10, -86); ctx.lineTo(-20, -102); ctx.lineTo(-4, -90); ctx.fill();
      ctx.beginPath(); ctx.moveTo(18, -88); ctx.lineTo(26, -104); ctx.lineTo(26, -86); ctx.fill();
      ctx.fillStyle = this.phase === 2 ? '#ff4a3a' : '#1a2a4a';
      ctx.beginPath(); ctx.arc(8, -74 + pant, 3, 0, 7); ctx.arc(20, -74 + pant, 3, 0, 7); ctx.fill();
      ctx.fillStyle = '#1a2a4a'; ctx.beginPath(); ctx.ellipse(16, -62 + pant, 7, 2 + this.mouth * 6, 0, 0, 7); ctx.fill();
      if (this.mouth > 0.2) { ctx.fillStyle = '#fff'; ctx.fillRect(11, -64 + pant - this.mouth * 4, 3, 3); ctx.fillRect(18, -64 + pant - this.mouth * 4, 3, 3); }
      ctx.restore();
      if (this.state === 'dazed') {
        ctx.fillStyle = '#ffe14a';
        for (let i = 0; i < 3; i++) { const a = t * 5 + i * 2.1; ctx.beginPath(); ctx.arc(this.cx + Math.cos(a) * 18, this.y - 4 + Math.sin(a) * 4, 2.5, 0, 7); ctx.fill(); }
      }
      if (this.state === 'panting') { ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.beginPath(); ctx.arc(this.cx + this.dir * 34, this.y + 30 - ((t * 30) % 20), 4, 0, 7); ctx.fill(); }
    }
  }

  /* ---------------------------------------------------------- */
  /* 4 — Espectro Sombrio                                       */
  /* ---------------------------------------------------------- */
  class Specter extends Boss {
    constructor(L, x, gy) { super(L, x, gy); this.init(52, 74, 24, 'Espectro Sombrio'); this.y = gy - 170; this.tx = this.x; this.ty = this.y; this.castHits = 0; }
    think(dt) {
      const p2 = this.phase === 2, L = this.L, a = L.arena;
      switch (this.state) {
        case 'intro': this.alpha = Math.min(1, this.st); if (this.st > 1.8) this.set('float'); break;
        case 'float':
          this.vulnerable = false;
          if (this.flag === 0) {
            this.flag = 1;
            this.tx = U.clamp(this.P.cx + U.pick([-1, 1]) * U.rand(90, 160) - this.w / 2, a.l + 10, a.r - this.w - 10);
            this.ty = this.groundY - U.rand(150, 210);
          }
          this.x = U.lerp(this.x, this.tx, 1 - Math.exp(-dt * 2.5)); this.y = U.lerp(this.y, this.ty + Math.sin(this.st * 3) * 8, 1 - Math.exp(-dt * 2.5));
          this.facePlayer();
          if (this.st > (p2 ? 0.9 : 1.3)) {
            this.count++;
            if (this.count % 3 === 0) this.set('cast');
            else this.set(this.pickNext(['orbs', 'hands', 'teleport']));
          }
          break;
        case 'orbs': {
          const n = p2 ? 4 : 3;
          if (this.flag < n && this.st > 0.3 + this.flag * 0.3) {
            this.flag++;
            const v = this.aimAt(this.cx, this.cy, 120, U.rand(-0.6, 0.6));
            this.proj({ kind: 'orb', x: this.cx, y: this.cy, vx: v.vx, vy: v.vy, r: 8, homing: 1.6, life: 4.5, destructible: true, solid: false });
            Sound.sfx('teleport');
          }
          if (this.st > 0.4 + n * 0.3) this.set('float');
          break;
        }
        case 'hands': {
          const n = p2 ? 5 : 4;
          if (this.flag < n && this.st > 0.2 + this.flag * 0.35) {
            this.flag++;
            const off = this.flag === 1 ? 0 : U.rand(-110, 110);
            L.hazards.push(new Ent.Erupt(U.clamp(this.P.cx + off, a.l + 20, a.r - 20), this.groundY, { warn: 0.7, active: 0.5, w: 26, h: 80, style: 'hand' }));
          }
          if (this.st > 0.4 + n * 0.35) this.set('float');
          break;
        }
        case 'teleport':
          if (this.st < 0.35) this.alpha = 1 - this.st / 0.35;
          else if (this.flag === 0) {
            this.flag = 1; Sound.sfx('teleport');
            this.x = U.rand(a.l + 30, a.r - this.w - 30); this.y = this.groundY - U.rand(140, 210);
            this.tx = this.x; this.ty = this.y;
          } else if (this.st < 0.7) this.alpha = (this.st - 0.35) / 0.35;
          else { this.alpha = 1; this.set('float'); this.flag = 1; }
          break;
        case 'cast': {
          const dur = p2 ? 1.7 : 2.1;
          if (this.flag === 0) { this.flag = 1; this.castHits = 0; Sound.sfx('charge'); }
          this.vulnerable = true;
          this.y = U.lerp(this.y, this.groundY - this.h - 40, 1 - Math.exp(-dt * 4));
          if (Math.random() < 0.7) L.particles.add({ x: this.cx + U.rand(-50, 50), y: this.cy + U.rand(-50, 50), vx: 0, vy: 0, life: 0.4, size: 2.5, color: '#d070ff', glow: true });
          if (this.st > dur) {
            this.vulnerable = false;
            const n = p2 ? 16 : 12;
            for (let i = 0; i < n; i++) { const ang = (i / n) * Math.PI * 2; this.proj({ kind: 'dark', x: this.cx, y: this.cy, vx: Math.cos(ang) * 170, vy: Math.sin(ang) * 170, r: 7, life: 3, solid: false }); }
            Sound.sfx('explode'); L.cam.shake(5, 0.3);
            this.set('teleport');
          }
          break;
        }
        case 'stagger':
          this.vulnerable = true;
          this.y += 30 * dt;
          if (this.st > 1.1) { this.vulnerable = false; this.set('teleport'); }
          break;
        default: break;
      }
    }
    hit(dmg, srcX, kind) {
      const r = super.hit(dmg, srcX, kind);
      if (r === true && this.state === 'cast' && !this.dead) { this.castHits++; if (this.castHits >= 3) { this.set('stagger'); Sound.sfx('roar'); } }
      return r;
    }
    contactRects() { return []; }
    draw(ctx, t) {
      ctx.save();
      ctx.globalAlpha = this.alpha;
      if (this.state === 'cast' || this.state === 'stagger') {
        ctx.save(); ctx.translate(this.cx, this.groundY - 2); ctx.scale(1, 0.3); ctx.rotate(t * 2);
        ctx.strokeStyle = 'rgba(210,120,255,0.8)'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(0, 0, 50, 0, 7); ctx.stroke();
        for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; ctx.beginPath(); ctx.moveTo(Math.cos(a) * 50, Math.sin(a) * 50); ctx.lineTo(Math.cos(a + 2.5) * 50, Math.sin(a + 2.5) * 50); ctx.stroke(); }
        ctx.restore();
      }
      ctx.translate(this.cx, this.y + this.h);
      ctx.scale(this.dir, 1);
      const glow = ctx.createRadialGradient(0, -40, 4, 0, -40, this.vulnerable ? 70 : 50);
      glow.addColorStop(0, this.vulnerable ? 'rgba(255,140,255,0.55)' : 'rgba(160,80,255,0.35)'); glow.addColorStop(1, 'rgba(160,80,255,0)');
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(0, -40, 70, 0, 7); ctx.fill();
      ctx.fillStyle = this.flashCol('#1c0e30'); ctx.strokeStyle = '#6a3aaa'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-24, -10);
      for (let i = 0; i <= 6; i++) ctx.lineTo(-24 + i * 8, (i % 2 ? 0 : -10) + Math.sin(t * 6 + i) * 3);
      ctx.lineTo(24, -10); ctx.quadraticCurveTo(26, -50, 14, -66); ctx.quadraticCurveTo(0, -80, -14, -66); ctx.quadraticCurveTo(-26, -50, -24, -10);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#05020a'; ctx.beginPath(); ctx.ellipse(4, -54, 11, 12, 0, 0, 7); ctx.fill();
      ctx.fillStyle = this.phase === 2 ? '#ff4ad0' : '#d6a0ff';
      ctx.beginPath(); ctx.ellipse(0, -55, 2.5, 3.5, 0, 0, 7); ctx.ellipse(9, -55, 2.5, 3.5, 0, 0, 7); ctx.fill();
      ctx.strokeStyle = '#d8c8f0'; ctx.lineWidth = 2;
      const raise = this.state === 'cast' ? -20 : 0;
      ctx.beginPath(); ctx.moveTo(18, -40); ctx.lineTo(30, -36 + raise); ctx.moveTo(30, -36 + raise); ctx.lineTo(36, -40 + raise); ctx.moveTo(30, -36 + raise); ctx.lineTo(35, -32 + raise); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-18, -40); ctx.lineTo(-30, -34 + raise); ctx.stroke();
      if (this.state === 'cast') {
        const k = Math.min(1, this.st / 2);
        ctx.fillStyle = 'rgba(230,150,255,' + (0.4 + k * 0.5) + ')'; ctx.beginPath(); ctx.arc(0, -84, 6 + k * 12, 0, 7); ctx.fill();
      }
      ctx.restore();
    }
  }

  /* ---------------------------------------------------------- */
  /* 5 — Rei do Caos (3 formas)                                 */
  /* ---------------------------------------------------------- */
  const FORMS = [
    { hp: 18, w: 40, h: 66, label: 'Cavaleiro Sombrio' },
    { hp: 20, w: 40, h: 62, label: 'Feiticeiro do Caos' },
    { hp: 26, w: 150, h: 120, label: 'Forma do Caos' },
  ];
  class ChaosKing extends Boss {
    constructor(L, x, gy) {
      super(L, x, gy); this.form = 0;
      this.init(FORMS[0].w, FORMS[0].h, FORMS[0].hp, 'Rei do Caos'); this.formLabel = FORMS[0].label;
      this.vx = 0; this.vy = 0; this.air = false; this.slashT = 0;
      this.hands = [{ x: 0, y: 0, stuck: 0, tx: 0, state: 'idle', t: 0 }, { x: 0, y: 0, stuck: 0, tx: 0, state: 'idle', t: 0 }];
      this.headDrop = 0;
    }
    setForm(i) {
      const f = FORMS[i]; this.form = i; this.formLabel = f.label;
      const cx = this.cx;
      this.w = f.w; this.h = f.h; this.maxHp = this.hp = f.hp; this.phase = 1;
      const a = this.L.arena;
      if (i === 2) { this.x = (a.l + a.r) / 2 - this.w / 2; this.y = this.groundY - 270; this.resetHands(); }
      else { this.x = U.clamp(cx - this.w / 2, a.l + 10, a.r - this.w - 10); this.y = i === 1 ? this.groundY - 180 : this.groundY - this.h; }
    }
    resetHands() {
      const a = this.L.arena;
      this.hands[0] = { x: a.l + 90, y: this.groundY - 150, state: 'idle', t: 0, tx: 0 };
      this.hands[1] = { x: a.r - 90, y: this.groundY - 150, state: 'idle', t: 0, tx: 0 };
    }
    onPhase2() { this.L.banner(this.formLabel + ' se enfurece!', 1.4); Sound.sfx('roar'); }
    onZero() {
      if (this.form < 2) { this.set('transform'); this.vulnerable = false; this.L.clearBossThreats(); Sound.sfx('roar'); this.L.cam.shake(8, 1.2); }
      else this.die();
    }
    canHit(srcX, kind) {
      if (this.state === 'transform') return false;
      if (this.form === 0 && this.state === 'walk') return U.sign(srcX - this.cx) !== this.dir || kind === 'special';
      return this.vulnerable;
    }
    body() {
      if (this.form === 2) return { x: this.x + 30, y: this.y + 10 + this.headDrop, w: this.w - 60, h: this.h - 20 };
      return { x: this.x + 6, y: this.y + 6, w: this.w - 12, h: this.h - 6 };
    }
    handRect(h) { return { x: h.x - 26, y: h.y - 22, w: 52, h: 44 }; }
    hurtRects() {
      if (this.form === 2) {
        const r = [];
        if (this.state === 'tired') r.push(this.body());
        for (const h of this.hands) if (h.state === 'stuck') r.push(this.handRect(h));
        return r.length ? r : [this.body()];
      }
      return [this.body()];
    }
    contactRects() {
      if (this.state === 'transform' || this.state === 'intro') return [];
      if (this.form === 2) {
        const r = [];
        for (const h of this.hands) if (h.state === 'slam') r.push(this.handRect(h));
        return r;
      }
      if (this.form === 1) return [];
      return this.vulnerable ? [] : [this.body()];
    }
    think(dt) {
      if (this.state === 'transform') {
        if (this.st > 2.4) { this.setForm(this.form + 1); this.L.banner(this.formLabel, 1.6); this.set('idle'); }
        if (Math.random() < 0.5) this.L.particles.burst(this.cx, this.cy, 4, { color: ['#ff4ad0', '#ffe070', '#ffffff'], speed: 260, life: 0.6, glow: true });
        return;
      }
      if (this.state === 'intro') { if (this.st > 1.8) this.set('idle'); return; }
      if (this.form === 0) this.thinkKnight(dt);
      else if (this.form === 1) this.thinkSorcerer(dt);
      else this.thinkChaos(dt);
    }
    thinkKnight(dt) {
      const p2 = this.phase === 2, L = this.L, a = L.arena;
      if (this.slashT > 0) this.slashT -= dt;
      switch (this.state) {
        case 'idle': this.vulnerable = false; this.set('walk'); break;
        case 'walk':
          this.vulnerable = false; this.facePlayer();
          this.x += this.dir * (p2 ? 95 : 70) * dt; this.clampArena();
          if (this.st > (p2 ? 0.7 : 1.0)) { this.count++; this.set(this.pickNext(p2 ? ['dash', 'leap', 'wave'] : ['dash', 'leap'])); }
          break;
        case 'dash':
          if (this.st < 0.5) { if (this.flag === 0) { this.flag = 1; this.facePlayer(); Sound.sfx('warn'); } break; }
          if (this.flag === 1) { this.flag = 2; this.slashT = 0.35; Sound.sfx('dash'); }
          if (this.st < 0.85) {
            this.x += this.dir * 620 * dt; this.clampArena();
            L.particles.add({ x: this.cx, y: this.cy, vx: -this.dir * 60, life: 0.3, size: 4, color: '#ff4ad0', glow: true });
          } else this.set('recover');
          break;
        case 'leap':
          if (this.st < 0.4) break;
          if (!this.air && this.flag === 0) {
            this.flag = 1; this.air = true;
            const tx = U.clamp(this.P.cx - this.w / 2, a.l + 8, a.r - this.w - 8);
            this.vx = (tx - this.x) / 0.8; this.vy = -760; Sound.sfx('jump');
          }
          if (this.air) {
            this.vy += 1900 * dt; this.x += this.vx * dt; this.y += this.vy * dt; this.clampArena();
            if (this.y >= this.groundY - this.h && this.vy > 0) {
              this.y = this.groundY - this.h; this.air = false;
              Sound.sfx('shock'); L.cam.shake(6, 0.35);
              this.shock(this.cx - 20, -1, 280, '#ff6ad8'); this.shock(this.cx + 20, 1, 280, '#ff6ad8');
              this.set('recover');
            }
          }
          break;
        case 'wave':
          if (this.st > 0.45 && this.flag === 0) { this.flag = 1; this.facePlayer(); this.shock(this.cx + this.dir * 24, this.dir, 330, '#ff6ad8'); Sound.sfx('fire'); }
          if (this.st > 0.85 && this.flag === 1) { this.flag = 2; this.shock(this.cx + this.dir * 24, this.dir, 330, '#ff6ad8'); Sound.sfx('fire'); }
          if (this.st > 1.3) this.set('recover');
          break;
        case 'recover':
          this.vulnerable = true;
          if (this.st > (p2 ? 0.8 : 1.1)) { this.vulnerable = false; this.set('walk'); }
          break;
        default: this.set('walk');
      }
      if (this.slashT > 0) {
        const r = { x: this.dir > 0 ? this.x + this.w - 4 : this.x - 40, y: this.y + 6, w: 44, h: this.h - 10 };
        if (U.overlap(r, this.P)) this.P.hurt(1, this.cx);
      }
    }
    thinkSorcerer(dt) {
      const p2 = this.phase === 2, L = this.L, a = L.arena;
      switch (this.state) {
        case 'idle':
          this.vulnerable = false;
          if (this.flag === 0) { this.flag = 1; this.tx = U.clamp(this.P.cx + U.pick([-1, 1]) * 140 - this.w / 2, a.l + 20, a.r - this.w - 20); this.ty = this.groundY - U.rand(150, 200); }
          this.x = U.lerp(this.x, this.tx, 1 - Math.exp(-dt * 2.4)); this.y = U.lerp(this.y, this.ty + Math.sin(this.st * 3) * 6, 1 - Math.exp(-dt * 2.4));
          this.facePlayer();
          if (this.st > (p2 ? 0.8 : 1.2)) { this.count++; this.set(this.count % 3 === 0 ? 'pillars' : this.pickNext(['fireballs', 'fireballs', 'summon'])); }
          break;
        case 'fireballs': {
          const vol = p2 ? 3 : 2;
          if (this.flag < vol && this.st > 0.35 + this.flag * 0.5) {
            this.flag++;
            for (const s of [-0.4, -0.2, 0, 0.2, 0.4]) { const v = this.aimAt(this.cx, this.cy, 220, s); this.proj({ kind: 'fire', x: this.cx, y: this.cy, vx: v.vx, vy: v.vy, r: 7, life: 3, solid: false }); }
            Sound.sfx('fire');
          }
          if (this.st > 0.5 + vol * 0.5) this.set('idle');
          break;
        }
        case 'summon':
          if (this.st > 0.4 && !this.flag) { this.flag = 1; this.summon('flyer', 2); Sound.sfx('teleport'); }
          if (this.st > 1.0) this.set('idle');
          break;
        case 'pillars': {
          this.y = U.lerp(this.y, this.groundY - this.h, 1 - Math.exp(-dt * 6));
          this.vulnerable = this.st > 0.4;
          const n = p2 ? 8 : 6, step = (a.r - a.l - 80) / (n - 1);
          if (this.st > 0.5 && this.flag < n && this.st > 0.5 + this.flag * 0.28) {
            const i = this.flag++;
            const x = this.dir > 0 ? a.l + 40 + i * step : a.r - 40 - i * step;
            L.hazards.push(new Ent.Erupt(x, this.groundY, { warn: 0.6, active: 0.35, w: 30, h: 420, style: 'lightning' }));
          }
          if (this.st > 0.6 + n * 0.28 + 1.0) { this.vulnerable = false; this.set('idle'); }
          break;
        }
        default: this.set('idle');
      }
    }
    thinkChaos(dt) {
      const p2 = this.phase === 2, L = this.L, a = L.arena;
      this.headDrop = U.approach(this.headDrop, this.state === 'tired' ? 130 : 0, dt * 260);
      this.y = this.groundY - 270 + Math.sin(L.time * 1.5) * 6;
      // mãos
      for (let i = 0; i < 2; i++) {
        const h = this.hands[i];
        const homeX = i === 0 ? this.x - 20 : this.x + this.w + 20, homeY = this.groundY - 170 + Math.sin(L.time * 2 + i) * 8;
        h.t += dt;
        if (h.state === 'idle') { h.x = U.lerp(h.x, homeX, 1 - Math.exp(-dt * 4)); h.y = U.lerp(h.y, homeY, 1 - Math.exp(-dt * 4)); }
        else if (h.state === 'aim') { h.x = U.lerp(h.x, h.tx, 1 - Math.exp(-dt * 8)); h.y = U.lerp(h.y, this.groundY - 150, 1 - Math.exp(-dt * 8)); if (h.t > 0.8) { h.state = 'slam'; h.t = 0; } }
        else if (h.state === 'slam') { h.y += 900 * dt; if (h.y >= this.groundY - 22) { h.y = this.groundY - 22; h.state = 'stuck'; h.t = 0; Sound.sfx('shock'); L.cam.shake(7, 0.3); this.shock(h.x - 30, -1, 260, '#ff6ad8'); this.shock(h.x + 30, 1, 260, '#ff6ad8'); } }
        else if (h.state === 'stuck') { if (h.t > (p2 ? 1.4 : 1.8)) { h.state = 'idle'; h.t = 0; } }
      }
      this.vulnerable = this.state === 'tired' || this.hands.some((h) => h.state === 'stuck');
      switch (this.state) {
        case 'idle':
          if (this.st > (p2 ? 0.6 : 1.0)) { this.count++; this.set(this.count % 4 === 0 ? 'tired' : this.pickNext(['laser', 'meteors', 'fists', 'fists'])); }
          break;
        case 'laser':
          if (this.flag === 0) {
            this.flag = 1; Sound.sfx('charge');
            const low = Math.random() < 0.5;
            L.hazards.push(new Ent.Beam(low ? this.groundY - 14 : this.groundY - 60, a.l, a.r, { warn: 1.0, active: 0.55, h: low ? 20 : 22 }));
            if (p2) L.hazards.push(new Ent.Beam(low ? this.groundY - 60 : this.groundY - 14, a.l, a.r, { warn: 2.2, active: 0.55, h: 20 }));
          }
          if (this.st > (p2 ? 3.0 : 1.9)) this.set('idle');
          break;
        case 'meteors': {
          const n = p2 ? 9 : 6;
          if (this.flag < n && this.st > this.flag * 0.22) { this.flag++; L.hazards.push(new Ent.Falling(L, U.rand(a.l + 30, a.r - 30), { style: 'meteor', warn: 0.75, r: 12 })); }
          if (this.st > n * 0.22 + 1.2) this.set('idle');
          break;
        }
        case 'fists': {
          if (this.flag === 0) { this.flag = 1; const h = this.hands[this.P.cx < (a.l + a.r) / 2 ? 0 : 1]; h.state = 'aim'; h.t = 0; h.tx = this.P.cx; Sound.sfx('warn'); }
          if (p2 && this.flag === 1 && this.st > 0.9) { this.flag = 2; const h = this.hands.find((x) => x.state === 'idle'); if (h) { h.state = 'aim'; h.t = 0; h.tx = this.P.cx; } }
          if (this.st > 3.0) this.set('idle');
          break;
        }
        case 'tired':
          if (this.st > 2.4) this.set('idle');
          break;
        default: this.set('idle');
      }
    }
    draw(ctx, t) {
      if (this.state === 'transform') {
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        const r = 30 + this.st * 40;
        const g = ctx.createRadialGradient(this.cx, this.cy, 2, this.cx, this.cy, r);
        g.addColorStop(0, 'rgba(255,200,255,0.9)'); g.addColorStop(1, 'rgba(255,60,200,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(this.cx, this.cy, r, 0, 7); ctx.fill();
        ctx.restore();
        if (Math.floor(t * 12) % 2) return;
      }
      if (this.form === 0) this.drawKnight(ctx, t);
      else if (this.form === 1) this.drawSorcerer(ctx, t);
      else this.drawChaos(ctx, t);
    }
    drawCrown(ctx, y) {
      ctx.fillStyle = '#e8b830';
      ctx.beginPath(); ctx.moveTo(-9, y); ctx.lineTo(-9, y - 7); ctx.lineTo(-5, y - 3); ctx.lineTo(0, y - 9); ctx.lineTo(5, y - 3); ctx.lineTo(9, y - 7); ctx.lineTo(9, y); ctx.closePath(); ctx.fill();
    }
    drawKnight(ctx, t) {
      if (!this.air) this.drawShadow(ctx, 26);
      ctx.save(); ctx.translate(this.cx, this.y + this.h); ctx.scale(this.dir, 1);
      const armor = this.flashCol('#2a2a38'), trim = '#ff4ad0';
      const step = this.state === 'walk' ? Math.sin(t * 10) * 4 : 0;
      ctx.fillStyle = armor; ctx.fillRect(-12 + step, -22, 9, 22); ctx.fillRect(3 - step, -22, 9, 22);
      ctx.fillStyle = '#5a1030'; ctx.beginPath(); ctx.moveTo(-14, -56); ctx.lineTo(-26, -6 + Math.sin(t * 6) * 3); ctx.lineTo(-6, -20); ctx.closePath(); ctx.fill();
      ctx.fillStyle = armor; ctx.strokeStyle = '#0a0a10'; ctx.lineWidth = 2;
      U.roundRect(ctx, -15, -54, 30, 34, 5); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = trim; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(0, -52); ctx.lineTo(0, -24); ctx.stroke();
      ctx.fillStyle = armor; ctx.beginPath(); ctx.arc(0, -62, 11, 0, 7); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#0a0a10'; ctx.fillRect(-2, -64, 13, 4);
      ctx.fillStyle = this.phase === 2 ? '#ff4a4a' : trim; ctx.fillRect(3, -63, 7, 2);
      this.drawCrown(ctx, -72);
      // escudo
      if (this.state === 'walk') { ctx.fillStyle = '#4a4a5a'; ctx.strokeStyle = trim; U.roundRect(ctx, 12, -52, 10, 28, 4); ctx.fill(); ctx.stroke(); }
      // espada
      const swing = this.slashT > 0 ? -1.2 + (1 - this.slashT / 0.35) * 2.6 : this.state === 'dash' && this.st < 0.5 ? -2.2 : 0.6;
      ctx.save(); ctx.translate(10, -40); ctx.rotate(swing);
      ctx.fillStyle = '#c8c8e0'; ctx.fillRect(-2, -40, 4, 38); ctx.fillStyle = trim; ctx.fillRect(-6, -3, 12, 3);
      ctx.restore();
      if (this.slashT > 0) {
        ctx.fillStyle = 'rgba(255,120,230,0.5)'; ctx.beginPath(); ctx.arc(10, -40, 46, -1.6, 1.2); ctx.arc(10, -40, 28, 1.2, -1.6, true); ctx.closePath(); ctx.fill();
      }
      if (this.state === 'dash' && this.st < 0.5) { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(14, -78, 3 + Math.sin(t * 40) * 2, 0, 7); ctx.fill(); }
      ctx.restore();
      if (this.state === 'recover') { ctx.fillStyle = '#ffe14a'; for (let i = 0; i < 3; i++) { const a = t * 5 + i * 2.1; ctx.beginPath(); ctx.arc(this.cx + Math.cos(a) * 14, this.y - 10 + Math.sin(a) * 3, 2.2, 0, 7); ctx.fill(); } }
    }
    drawSorcerer(ctx, t) {
      ctx.save(); ctx.translate(this.cx, this.y + this.h); ctx.scale(this.dir, 1);
      const g = ctx.createRadialGradient(0, -30, 4, 0, -30, 60);
      g.addColorStop(0, this.vulnerable ? 'rgba(255,160,255,0.5)' : 'rgba(255,60,120,0.3)'); g.addColorStop(1, 'rgba(255,60,120,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, -30, 60, 0, 7); ctx.fill();
      ctx.fillStyle = this.flashCol('#3a0a2a'); ctx.strokeStyle = '#ff4ad0'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(-18, 0);
      for (let i = 0; i <= 4; i++) ctx.lineTo(-18 + i * 9, (i % 2 ? -6 : 0) + Math.sin(t * 6 + i) * 2);
      ctx.lineTo(14, -44); ctx.lineTo(-14, -44); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = this.flashCol('#d8c0c8'); ctx.beginPath(); ctx.arc(0, -52, 10, 0, 7); ctx.fill();
      ctx.fillStyle = this.phase === 2 ? '#ff2a2a' : '#ff4ad0'; ctx.fillRect(1, -55, 3, 3); ctx.fillRect(6, -55, 3, 3);
      this.drawCrown(ctx, -61);
      ctx.strokeStyle = '#8a6a4a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(18, -6); ctx.lineTo(22, -66); ctx.stroke();
      ctx.fillStyle = '#ff4ad0'; ctx.beginPath(); ctx.arc(22, -70, 6 + Math.sin(t * 8) * 1.5, 0, 7); ctx.fill();
      ctx.restore();
    }
    drawChaos(ctx, t) {
      const hd = this.headDrop;
      ctx.save(); ctx.translate(this.cx, this.y + hd);
      const body = this.flashCol('#2a0a1a');
      const g = ctx.createRadialGradient(0, 60, 10, 0, 60, 140);
      g.addColorStop(0, 'rgba(255,40,120,0.35)'); g.addColorStop(1, 'rgba(255,40,120,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 60, 140, 0, 7); ctx.fill();
      ctx.fillStyle = body; ctx.strokeStyle = '#ff4ad0'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(-70, 30); ctx.quadraticCurveTo(-80, 100, -40, 130); ctx.lineTo(40, 130); ctx.quadraticCurveTo(80, 100, 70, 30); ctx.quadraticCurveTo(0, -10, -70, 30); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#e8b830';
      for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(s * 40, 28); ctx.quadraticCurveTo(s * 80, -10, s * 70, -40); ctx.quadraticCurveTo(s * 60, 0, s * 26, 22); ctx.closePath(); ctx.fill(); }
      const eyeOpen = this.state === 'laser' ? 1 : this.state === 'tired' ? 0.3 : 0.7;
      ctx.fillStyle = '#ffe0f0'; ctx.beginPath(); ctx.ellipse(0, 62, 26, 18 * eyeOpen, 0, 0, 7); ctx.fill();
      ctx.fillStyle = this.phase === 2 ? '#ff1a1a' : '#c0108a';
      const lx = U.clamp((this.P.cx - this.cx) * 0.05, -10, 10);
      ctx.beginPath(); ctx.arc(lx, 62, 10 * eyeOpen + 2, 0, 7); ctx.fill();
      ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(lx, 62, 4, 0, 7); ctx.fill();
      ctx.fillStyle = '#fff';
      for (let i = -3; i <= 3; i++) { ctx.beginPath(); ctx.moveTo(i * 9 - 4, 100); ctx.lineTo(i * 9, 112); ctx.lineTo(i * 9 + 4, 100); ctx.fill(); }
      ctx.restore();
      for (const h of this.hands) {
        if (h.state === 'aim') { ctx.fillStyle = 'rgba(255,40,80,' + (0.25 + 0.25 * Math.sin(t * 30)) + ')'; ctx.beginPath(); ctx.ellipse(h.x, this.groundY - 2, 30, 5, 0, 0, 7); ctx.fill(); }
        ctx.save(); ctx.translate(h.x, h.y);
        ctx.fillStyle = h.state === 'stuck' ? (this.hitFlash > 0 ? '#fff' : '#5a1a3a') : '#2a0a1a';
        ctx.strokeStyle = h.state === 'stuck' ? '#ffe070' : '#ff4ad0'; ctx.lineWidth = 2.5;
        U.roundRect(ctx, -26, -20, 52, 40, 10); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#e8d8e0'; for (let i = -1; i <= 1; i++) ctx.fillRect(i * 14 - 3, 16, 6, 8);
        if (h.state === 'stuck') { ctx.fillStyle = '#ffe070'; ctx.beginPath(); ctx.arc(0, 0, 6 + Math.sin(t * 10) * 2, 0, 7); ctx.fill(); }
        ctx.restore();
      }
    }
  }

  LRP.Bosses = { treant: Treant, scarab: Scarab, yeti: Yeti, specter: Specter, chaos: ChaosKing };
})();
