/* ============================================================
 * level.js — A fase em execução.
 * Interpreta o mapa ASCII, mantém tiles/entidades, resolve
 * física e colisões (AABB por eixo, passo fixo), combate,
 * coleta de itens, checkpoints, chefe e renderização em camadas.
 * ============================================================ */
(function () {
  'use strict';
  const LRP = window.LRP, U = LRP.U, T = LRP.TILE;
  const Sound = LRP.Sound, Save = LRP.Save, Ent = LRP.Ent, Input = LRP.Input;

  const EMPTY = 0, SOLID = 1, WALL = 2, ICE = 3, BREAK = 4, FAKE = 5, ONEWAY = 6, SPIKE = 7, LIQUID = 8, QSAND = 9, VINE = 10, BWALL = 11;
  const CODES = { '#': SOLID, W: WALL, '-': ICE, '%': BREAK, '&': FAKE, '=': ONEWAY, '^': SPIKE, '~': LIQUID, Q: QSAND, L: VINE, '|': BWALL };
  const ABILITY_INFO = {
    doubleJump: ['PULO DUPLO', 'Pressione PULAR novamente no ar!'],
    special: ['LÂMINA DE AURORA', 'C ou K: dispara um golpe de energia (gasta energia).'],
    dash: ['INVESTIDA', 'V ou L: avanço veloz que atravessa inimigos e quebra blocos.'],
    lantern: ['LANTERNA DA AURORA', 'Sua luz agora revela o caminho nas trevas.'],
    heart: ['CORAÇÃO DA AURORA', 'Sua vida máxima aumentou em 1 coração!'],
  };
  LRP.ABILITY_INFO = ABILITY_INFO;
  const BOSS_REWARD = { treant: 'special', scarab: 'dash', yeti: 'lantern', specter: 'heart', chaos: null };

  class Level {
    constructor(def, game) {
      this.def = def; this.game = game; this.world = def.world; this.pal = LRP.WORLDS[def.world];
      this.h = def.h; this.w = Math.max.apply(null, def.map.map((r) => r.length));
      this.pxW = this.w * T; this.pxH = this.h * T;
      this.tiles = new Uint8Array(this.w * this.h);
      this.masks = new Uint8Array(this.w * this.h);
      this.variant = new Uint8Array(this.w * this.h);
      this.fakeGroup = new Int16Array(this.w * this.h).fill(-1);
      this.fakeGroups = [];
      this.items = []; this.enemies = []; this.platforms = []; this.springs = []; this.checkpoints = [];
      this.signs = []; this.torches = []; this.hazards = []; this.projectiles = [];
      this.start = { x: 2 * T, y: (this.h - 4) * T }; this.finish = null; this.bossSpawn = null;
      this.totalCoins = 0; this.totalGems = 0; this.enemyPotential = 0; this.hasChest = false;
      this.particles = new LRP.Particles();
      this.cam = new LRP.Camera();
      this.time = 0; this.levelTime = 0; this.score = 0; this.coinsGot = 0; this.gemsGot = [];
      this.chestOpened = false; this.kills = 0; this.damageTaken = false; this.deaths = 0;
      this.state = 'play'; this.finishT = 0; this.freeze = 0; this.stompCombo = 0;
      this.banners = []; this.activeSign = null; this.energyFlash = 0;
      this.windForce = 0; this.windState = 'calm'; this.windT = 5; this.windDir = -1;
      this.bossLock = false; this.bossDone = false; this.boss = null; this.arena = null;
      this.parse();
      this.computeMasks();
      this.decos = LRP.Art.makeDecos(this);
      this.player = new LRP.Player(this, this.start.x, this.start.y);
      this.checkpoint = { x: this.player.x, y: this.player.y };
      if (def.boss && this.bossSpawn) this.spawnBoss();
      this.cam.setBounds(0, 0, this.pxW, this.pxH);
    }

    /* ---------------- leitura do mapa ---------------- */
    parse() {
      const def = this.def;
      let gemId = 0, minB = 1e9, maxB = -1;
      for (let ty = 0; ty < this.h; ty++) {
        const row = def.map[ty] || '';
        for (let tx = 0; tx < this.w; tx++) {
          const ch = row[tx] || ' ';
          const px = tx * T, py = ty * T;
          const idx = ty * this.w + tx;
          if (CODES[ch] !== undefined) {
            this.tiles[idx] = CODES[ch];
            if (ch === '|') { minB = Math.min(minB, tx); maxB = Math.max(maxB, tx); }
            continue;
          }
          switch (ch) {
            case 'T': this.torches.push({ x: px, y: py }); break;
            case '?': this.signs.push({ x: px, y: py, text: '' }); break;
            case 'o': this.items.push({ type: 'coin', x: px + 6, y: py + 6, w: 20, h: 20 }); this.totalCoins++; break;
            case '*': this.items.push({ type: 'gem', id: gemId++, x: px + 6, y: py + 4, w: 20, h: 24 }); this.totalGems++; break;
            case 'k': this.items.push({ type: 'key', x: px + 4, y: py + 6, w: 24, h: 20 }); break;
            case 'C': this.items.push({ type: 'chest', x: px, y: py, w: 32, h: 32, open: false }); this.hasChest = true; break;
            case 'h': this.items.push({ type: 'heart', x: px + 6, y: py + 6, w: 20, h: 20 }); break;
            case '+': this.items.push({ type: 'life', x: px + 6, y: py + 6, w: 20, h: 20 }); break;
            case 'U': this.items.push({ type: 'shrine', x: px, y: py, w: 32, h: 32, used: !!Save.data.abilities[def.ability] }); break;
            case 'P': this.start = { x: px, y: py }; break;
            case 'K': this.checkpoints.push({ x: px, y: py, active: false }); break;
            case 'F': this.finish = { x: px, y: py }; break;
            case 'S': this.springs.push({ x: px, y: py, anim: 0 }); break;
            case 'R': this.hazards.push(new Ent.Firebar(px + 16, py + 16, 5, tx % 2 ? -1.7 : 1.7)); break;
            case 'A': this.hazards.push(new Ent.Avalanche(px, py)); break;
            case 'Y': this.hazards.push(new Ent.Icicle(px, py)); break;
            case 'Z': this.bossSpawn = { x: px + 16, y: py + T }; break;
            case 'X': this.platforms.push(new Ent.Platform('crumble', px, py, T)); break;
            case 'M': case 'V': case 'B': case 'N': case 'I': {
              let n = 1;
              while (row[tx + n] === ch) n++;
              if (ch === 'M') this.platforms.push(new Ent.Platform('move', px, py, n * T, { ax: (def.mAmp || 4) * T, speed: 1.15, phase: tx * 0.3 }));
              else if (ch === 'V') this.platforms.push(new Ent.Platform('move', px, py, n * T, { ay: 3 * T, speed: 1.3, phase: tx * 0.5 }));
              else if (ch === 'I') this.platforms.push(new Ent.Platform('invis', px, py, n * T));
              else this.platforms.push(new Ent.Platform('blink', px, py, n * T, { group: ch === 'N' ? 1 : 0 }));
              tx += n - 1;
              break;
            }
            default:
              if (Ent.CHARS[ch]) {
                const e = new Ent.Enemy(this, Ent.CHARS[ch], px, py);
                this.enemies.push(e); this.enemyPotential += e.score;
              }
          }
        }
      }
      this.signs.sort((a, b) => a.x - b.x || a.y - b.y);
      this.signs.forEach((s, i) => { s.text = (def.signs && def.signs[i]) || ''; });
      if (maxB >= 0) this.arena = { l: (minB + 1) * T, r: maxB * T };
      // grupos de paredes falsas (revelados juntos)
      for (let i = 0; i < this.tiles.length; i++) {
        if (this.tiles[i] !== FAKE || this.fakeGroup[i] >= 0) continue;
        const gid = this.fakeGroups.length, stack = [i];
        this.fakeGroups.push({ alpha: 1, found: false });
        this.fakeGroup[i] = gid;
        while (stack.length) {
          const k = stack.pop(), x = k % this.w, y = (k / this.w) | 0;
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const nx = x + dx, ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= this.w || ny >= this.h) continue;
            const j = ny * this.w + nx;
            if (this.tiles[j] === FAKE && this.fakeGroup[j] < 0) { this.fakeGroup[j] = gid; stack.push(j); }
          }
        }
      }
    }
    visSolid(c) { return c === SOLID || c === WALL || c === ICE || c === FAKE || c === BREAK; }
    computeMasks(only) {
      const r = U.rng(U.hash(this.def.id) + 7);
      for (let ty = 0; ty < this.h; ty++) for (let tx = 0; tx < this.w; tx++) {
        const i = ty * this.w + tx;
        if (!only) this.variant[i] = (r() * 3) | 0;
        if (only && (Math.abs(tx - only[0]) > 1 || Math.abs(ty - only[1]) > 1)) continue;
        const c = this.tiles[i];
        let m = 0;
        if (c === ONEWAY) {
          if (this.tileAt(tx - 1, ty) !== ONEWAY) m |= 8;
          if (this.tileAt(tx + 1, ty) !== ONEWAY) m |= 2;
        } else if (c === ICE) {
          const up = this.tileAt(tx, ty - 1);
          if (up !== ICE && !this.visSolid(up)) m |= 1;
          if (!this.visSolid(this.tileAt(tx + 1, ty)) && tx + 1 < this.w) m |= 2;
          if (!this.visSolid(this.tileAt(tx, ty + 1)) && ty + 1 < this.h) m |= 4;
        } else if (this.visSolid(c)) {
          const up = ty === 0 ? (this.def.cave ? SOLID : EMPTY) : this.tileAt(tx, ty - 1);
          if (!this.visSolid(up)) m |= 1;
          if (tx + 1 < this.w && !this.visSolid(this.tileAt(tx + 1, ty))) m |= 2;
          if (ty + 1 < this.h && !this.visSolid(this.tileAt(tx, ty + 1))) m |= 4;
          if (tx > 0 && !this.visSolid(this.tileAt(tx - 1, ty))) m |= 8;
        }
        this.masks[i] = m;
      }
    }
    spawnBoss() {
      const B = LRP.Bosses[this.def.boss];
      this.boss = new B(this, this.bossSpawn.x, this.bossSpawn.y);
      this.boss.lastHitId = -1;
    }

    /* ---------------- consultas de tiles ---------------- */
    tileAt(tx, ty) {
      if (tx < 0 || tx >= this.w) return SOLID;
      if (ty < 0) return this.def.cave ? SOLID : EMPTY;
      if (ty >= this.h) return EMPTY;
      return this.tiles[ty * this.w + tx];
    }
    isSolid(c) { return c === SOLID || c === WALL || c === ICE || c === BREAK || (c === BWALL && this.bossLock); }
    codeAtPx(x, y) { return this.tileAt(Math.floor(x / T), Math.floor(y / T)); }
    solidAtPx(x, y) { return this.isSolid(this.codeAtPx(x, y)); }
    liquidAt(x, y) {
      const tx = Math.floor(x / T), ty = Math.floor(y / T);
      if (this.tileAt(tx, ty) !== LIQUID) return false;
      return this.tileAt(tx, ty - 1) === LIQUID || y - ty * T > 7;
    }
    groundAt(x, y) {
      const c = this.codeAtPx(x, y);
      if (this.isSolid(c) || c === ONEWAY) return true;
      for (const p of this.platforms) if (p.solid && x >= p.x && x <= p.x + p.w && y >= p.y && y <= p.y + Math.max(p.h, 14)) return true;
      return false;
    }
    forTiles(r, fn) {
      const x0 = Math.floor(r.x / T), x1 = Math.floor((r.x + r.w - 0.01) / T);
      const y0 = Math.floor(r.y / T), y1 = Math.floor((r.y + r.h - 0.01) / T);
      for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) if (fn(this.tileAt(tx, ty), tx, ty)) return true;
      return false;
    }
    overlapCode(r, code) { return this.forTiles(r, (c) => c === code); }
    rectHitsSolid(r) { return this.forTiles(r, (c) => this.isSolid(c)); }
    spikeHit(r) {
      return this.forTiles(r, (c, tx, ty) => c === SPIKE && U.overlap(r, { x: tx * T + 3, y: ty * T + 15, w: 26, h: 17 }));
    }
    overlapVine(b) {
      const cx = b.x + b.w / 2;
      for (let y = b.y + 8; y <= b.y + b.h - 6; y += 8) if (this.codeAtPx(cx, y) === VINE) return true;
      return false;
    }
    touchWallW(b) {
      for (let y = b.y + 4; y <= b.y + b.h - 4; y += 8) {
        if (this.codeAtPx(b.x + b.w + 1, y) === WALL) return 1;
        if (this.codeAtPx(b.x - 1, y) === WALL) return -1;
      }
      return 0;
    }
    isSafeSpot(p) {
      const fy = p.y + p.h + 4;
      if (!this.solidAtPx(p.x - 6, fy) || !this.solidAtPx(p.x + p.w + 6, fy)) return false;
      const bad = (c) => c === SPIKE || c === LIQUID || c === QSAND;
      return !this.forTiles({ x: p.x - 36, y: p.y, w: p.w + 72, h: p.h + 6 }, bad);
    }
    findGroundY(x, startY) {
      const tx = Math.floor(x / T);
      for (let ty = Math.max(0, Math.floor(startY / T)); ty < this.h; ty++) {
        const c = this.tileAt(tx, ty);
        if (this.isSolid(c) || c === ONEWAY) return ty * T;
      }
      return 1e9;
    }
    onScreen(e, m) { const c = this.cam; return e.x + e.w > c.x - m && e.x < c.x + c.w + m && e.y + e.h > c.y - m && e.y < c.y + c.h + m; }

    /* ---------------- física ---------------- */
    /** Move um corpo AABB eixo a eixo contra tiles e plataformas. */
    moveBody(b, dt) {
      const res = { ground: false, wallL: false, wallR: false, ceil: false, groundTile: 0, platform: null, oneway: false };
      // eixo X
      b.x += b.vx * dt;
      const top = Math.floor((b.y + 0.5) / T), bot = Math.floor((b.y + b.h - 0.5) / T);
      if (b.vx > 0) {
        const tx = Math.floor((b.x + b.w - 0.001) / T);
        for (let ty = top; ty <= bot; ty++) if (this.isSolid(this.tileAt(tx, ty))) { b.x = tx * T - b.w; b.vx = 0; res.wallR = true; break; }
      } else if (b.vx < 0) {
        const tx = Math.floor(b.x / T);
        for (let ty = top; ty <= bot; ty++) if (this.isSolid(this.tileAt(tx, ty))) { b.x = (tx + 1) * T; b.vx = 0; res.wallL = true; break; }
      }
      // eixo Y
      const prevBottom = b.y + b.h;
      b.y += b.vy * dt;
      const l = Math.floor((b.x + 0.5) / T), r = Math.floor((b.x + b.w - 0.5) / T);
      if (b.vy >= 0) {
        const bottom = b.y + b.h;
        const ty = Math.floor((bottom - 0.001) / T);
        for (let tx = l; tx <= r; tx++) {
          const c = this.tileAt(tx, ty);
          if (this.isSolid(c) || (c === ONEWAY && !(b.dropT > 0) && prevBottom <= ty * T + 0.5)) {
            b.y = ty * T - b.h; b.vy = 0; res.ground = true; res.groundTile = c; res.oneway = c === ONEWAY;
            if (this.isSolid(c)) break;
          }
        }
        if (!(b.dropT > 0)) {
          for (const p of this.platforms) {
            if (!p.solid) continue;
            if (b.x + b.w <= p.x + 1 || b.x >= p.x + p.w - 1) continue;
            if (prevBottom <= Math.max(p.y, p.prevY) + 2 && b.y + b.h >= p.y) {
              if (res.ground && b.y + b.h <= p.y) continue;
              b.y = p.y - b.h; b.vy = 0; res.ground = true; res.platform = p; res.groundTile = ONEWAY; res.oneway = true;
            }
          }
        }
      } else {
        const ty = Math.floor(b.y / T);
        for (let tx = l; tx <= r; tx++) {
          const c = this.tileAt(tx, ty);
          if (this.isSolid(c)) {
            b.y = (ty + 1) * T; b.vy = 0; res.ceil = true;
            if (b.isPlayer && c === BREAK) this.breakTile(tx, ty);
            break;
          }
        }
      }
      return res;
    }

    breakTile(tx, ty) {
      const i = ty * this.w + tx;
      if (this.tiles[i] !== BREAK) return;
      this.tiles[i] = EMPTY;
      this.computeMasks([tx, ty]);
      const pal = this.pal;
      this.particles.burst(tx * T + 16, ty * T + 16, 14, { color: [pal.stone, U.shade(pal.stone, -0.3)], speed: 220, g: 700, life: 0.7, size: 4, type: 's', vr: 10 });
      Sound.sfx('break'); this.cam.shake(2, 0.1);
      this.addScore(10, tx * T + 16, ty * T);
    }
    breakTilesInRect(r) { this.forTiles(r, (c, tx, ty) => { if (c === BREAK) this.breakTile(tx, ty); return false; }); }
    breakAtPx(x, y) { const tx = Math.floor(x / T), ty = Math.floor(y / T); if (this.tileAt(tx, ty) === BREAK) this.breakTile(tx, ty); }

    /* ---------------- efeitos ---------------- */
    dust(x, y, n) {
      const c = this.pal.theme === 'mountain' ? '#ffffff' : this.pal.theme === 'desert' ? '#f3d38a' : U.shade(this.pal.ground, 0.35);
      this.particles.burst(x, y - 2, n, { color: c, speed: 70, angle: -Math.PI / 2, spread: 1.4, life: 0.4, size: 3, drag: 0.9, g: -30 });
    }
    sparks(x, y, c) { this.particles.burst(x, y, 8, { color: c || '#ffe070', speed: 200, life: 0.25, size: 2.5, type: 'spark' }); }
    splash(x, y) { this.particles.burst(x, y, 16, { color: this.pal.liquidTop, speed: 220, angle: -Math.PI / 2, spread: 0.9, g: 900, life: 0.6, size: 3 }); }
    addScore(n, x, y) { this.score += n; if (x !== undefined) this.particles.text(x, y, '+' + n, '#ffe070', 9); }
    banner(text, dur, big) { this.banners.push({ text, t: dur || 1.6, max: dur || 1.6, big: !!big }); if (this.banners.length > 3) this.banners.shift(); }
    addProjectile(p) { this.projectiles.push(p); }
    clearBossThreats() {
      this.hazards = this.hazards.filter((h) => h instanceof Ent.Firebar || h instanceof Ent.Avalanche || h instanceof Ent.Icicle);
      this.projectiles = this.projectiles.filter((p) => p.owner === 'player');
      for (const e of this.enemies) if (e.fromBoss && e.alive) { e.alive = false; e.deathT = 0.4; this.particles.burst(e.cx, e.cy, 10, { color: '#c070ff', speed: 150, life: 0.4 }); }
    }

    /* ---------------- eventos ---------------- */
    onEnemyKilled(e, kind) {
      this.kills++;
      Save.data.stats.enemies++;
      if (kind === 'stomp') { Save.data.stats.stomps++; this.stompCombo++; }
      const mult = kind === 'stomp' ? Math.min(this.stompCombo, 5) : 1;
      this.addScore(e.score * mult, e.cx, e.y - 4);
      const c = LRP.WORLDS[e.world].enemy;
      this.particles.burst(e.cx, e.cy, 16, { color: [c.a, c.c, '#ffffff'], speed: 200, life: 0.5, size: 3.5 });
      this.particles.add({ x: e.cx, y: e.cy, type: 'ring', size: 6, grow: 26, life: 0.3, color: '#ffffff' });
      Sound.sfx('pop');
      if (!e.fromBoss && Math.random() < 0.3) this.items.push({ type: 'coin', x: e.cx - 10, y: e.cy - 10, w: 20, h: 20, drop: true, vy: -250, t: 0 });
      Save.checkStats();
    }
    onBossDefeated(b) {
      this.bossLock = false; this.bossDone = true;
      Save.data.stats.bosses++;
      this.addScore(5000, b.cx, b.y);
      this.items.push({ type: 'fragment', x: b.cx - 16, y: this.bossSpawn.y - 70, w: 32, h: 40 });
      this.boss = null;
      Sound.sfx('victory');
      this.banner('Vitória! Pegue o Fragmento da Aurora!', 2.4, true);
      if (this.def.boss === 'treant') Save.unlock('boss1');
      if (!b.playerHit) Save.unlock('bossclean');
      this.cam.setBounds(0, 0, this.pxW, this.pxH);
    }
    grantAbility(ab) {
      if (!ab) return;
      if (ab === 'heart') { if (Save.data.bonusHeart < 1) Save.data.bonusHeart = 1; this.player.hp = Save.maxHearts(); }
      else Save.data.abilities[ab] = true;
      Save.write();
      const info = ABILITY_INFO[ab];
      this.game.showAbility(info[0], info[1]);
      if (ab === 'doubleJump') Save.unlock('djump');
      Sound.sfx('ability');
    }
    collect(it) {
      const p = this.player;
      it.taken = true;
      const cx = it.x + it.w / 2, cy = it.y + it.h / 2;
      switch (it.type) {
        case 'coin':
          this.coinsGot++; this.score += 10;
          p.energy = Math.min(Save.maxEnergy(), p.energy + 3);
          Save.data.coinLife++;
          if (Save.data.coinLife >= 100) { Save.data.coinLife -= 100; Save.data.lives = Math.min(99, Save.data.lives + 1); Sound.sfx('life'); this.particles.text(cx, cy - 10, '1UP!', '#5aff7a', 12); }
          Sound.sfx('coin');
          this.particles.burst(cx, cy, 6, { color: ['#ffe070', '#ffffff'], speed: 90, life: 0.35, size: 2, glow: true });
          break;
        case 'gem':
          this.gemsGot.push(it.id); this.addScore(500, cx, cy - 10); Sound.sfx('gem');
          this.particles.burst(cx, cy, 18, { color: ['#7af0ff', '#ff9af0', '#ffffff'], speed: 160, life: 0.6, size: 3, glow: true });
          this.banner('Gema rara encontrada!', 1.4);
          break;
        case 'key':
          p.hasKey = true; this.addScore(200, cx, cy - 10); Sound.sfx('key');
          this.banner('Chave secreta! Encontre o baú.', 1.8);
          break;
        case 'heart':
          if (p.hp < Save.maxHearts()) p.hp++; else this.addScore(300, cx, cy);
          Sound.sfx('heart'); this.particles.burst(cx, cy, 10, { color: '#ff6a7a', speed: 100, life: 0.4, glow: true });
          break;
        case 'life':
          Save.data.lives = Math.min(99, Save.data.lives + 1); Sound.sfx('life');
          this.particles.text(cx, cy - 10, '1UP!', '#5aff7a', 12);
          break;
        case 'fragment':
          this.grantAbility(BOSS_REWARD[this.def.boss]);
          this.complete();
          break;
        default: break;
      }
    }
    openChest(it) {
      it.open = true; this.player.hasKey = false; this.chestOpened = true;
      this.coinsGot += 25; this.score += 1000;
      Save.data.coinLife += 25;
      Sound.sfx('chest'); Save.unlock('chest');
      for (let i = 0; i < 25; i++) this.particles.add({ x: it.x + 16, y: it.y + 10, vx: U.rand(-140, 140), vy: U.rand(-380, -180), g: 800, life: 0.9, size: 4, color: '#ffd23a', type: 'c', glow: true });
      this.banner('Baú secreto! +25 moedas', 2);
      this.particles.text(it.x + 16, it.y - 12, '+1000', '#ffe070', 11);
    }
    complete() {
      if (this.state !== 'play') return;
      this.state = 'finish'; this.finishT = 0;
      const p = this.player;
      if (p.state === 'slide') p.stand();
      p.state = 'victory'; p.attackT = 0;
      Sound.stopMusic(); Sound.sfx('victory');
      for (let i = 0; i < 4; i++) this.particles.burst(p.cx + U.rand(-60, 60), p.y - U.rand(20, 90), 18, { color: ['#ffe070', '#7af0ff', '#ff9af0'], speed: 180, life: 0.9, size: 3, glow: true });
    }
    results() {
      const timeBonus = Math.max(0, Math.round((this.def.par - this.levelTime) * 20));
      const noDmg = this.damageTaken ? 0 : 2000;
      const total = this.score + timeBonus + noDmg;
      const potential = this.totalCoins * 10 + this.totalGems * 500 + this.enemyPotential + (this.hasChest ? 1450 : 0) + (this.def.boss ? 5000 : 0) + this.def.par * 10 + 2000;
      const ratio = total / Math.max(1, potential);
      let grade = ratio >= 0.8 ? 'S' : ratio >= 0.6 ? 'A' : ratio >= 0.4 ? 'B' : 'C';
      if (this.deaths > 0 && grade === 'S') grade = 'A';
      return {
        id: this.def.id, name: this.def.name, score: this.score, timeBonus, noDmg, total, time: this.levelTime,
        coins: this.coinsGot, coinsTotal: this.totalCoins, gems: this.gemsGot.slice(), gemsTotal: this.totalGems,
        chest: this.chestOpened, hasChest: this.hasChest, kills: this.kills, grade, deaths: this.deaths, noDamage: !this.damageTaken,
      };
    }
    /** Reaparece no último checkpoint após perder uma vida. */
    respawn() {
      const p = this.player;
      this.deaths++;
      p.respawnAt(this.checkpoint.x, this.checkpoint.y);
      p.hp = Save.maxHearts(); p.energy = Save.maxEnergy(); p.invuln = 1.6; p.deadT = 0; p.hasKey = p.hasKey;
      p.safe = { x: p.x, y: p.y };
      this.deathHandled = false; this.stompCombo = 0;
      for (const pl of this.platforms) pl.reset();
      this.projectiles = [];
      if (this.def.boss && !this.bossDone && !(this.boss && this.boss.dead)) {
        this.clearBossThreats();
        this.bossLock = false; this.spawnBoss();
        this.items = this.items.filter((i) => i.type !== 'fragment');
      }
      this.cam.setBounds(0, 0, this.pxW, this.pxH);
      this.cam.follow(p, 0, true);
      Sound.playMusic(this.musicName());
    }
    musicName() { return this.bossLock ? (this.def.boss === 'chaos' ? 'final' : 'boss') : this.pal.music; }

    /* ---------------- atualização ---------------- */
    update(dt) {
      this.time += dt;
      if (this.freeze > 0) { this.freeze -= dt; this.particles.update(dt); return; }
      const p = this.player;
      if (this.state === 'play' && p.state !== 'dead') this.levelTime += dt;
      if (this.energyFlash > 0) this.energyFlash -= dt;
      for (const b of this.banners) b.t -= dt;
      this.banners = this.banners.filter((b) => b.t > 0);
      if (this.def.wind) this.updateWind(dt);

      for (const pl of this.platforms) pl.update(dt, this);
      p.update(dt);
      if (p.onGround) this.stompCombo = 0;

      // gatilho do chefe
      if (this.boss && !this.bossLock && !this.bossDone && this.arena && p.x > this.arena.l + 2 * T && p.state !== 'dead') {
        this.bossLock = true; this.boss.start();
        Sound.playMusic(this.musicName());
        this.banner(this.def.bossName || this.boss.name, 2.2, true);
        this.cam.setBounds(this.arena.l - T, 0, this.arena.r + T, this.pxH);
      }
      const camCx = this.cam.x + this.cam.w / 2, reach = this.cam.w * 0.5 + 260;
      for (const e of this.enemies) {
        if (Math.abs(e.cx - camCx) < reach || e.fromBoss) e.update(dt);
      }
      if (this.boss) this.boss.update(dt);
      for (const pr of this.projectiles) { pr.update(dt, this); if (pr.alive) this.collideProjectile(pr); }
      for (const h of this.hazards) {
        h.update(dt, this);
        if (h.alive && p.state !== 'dead' && h.hits(p)) p.hurt(1, h.x !== undefined ? h.x + (h.r || 0) : null);
      }
      this.handleCombat();
      this.handleObjects(dt);
      this.particles.update(dt);
      this.cam.w = this.game.viewW; this.cam.h = this.game.viewH;
      if (p.state !== 'dead') {
        // Na arena, a câmera mira entre o herói e o chefe para manter ambos em quadro.
        const b = this.boss;
        if (this.bossLock && b && !b.dead) {
          const mx = U.lerp(p.cx, b.cx, 0.42);
          this.cam.follow({ x: mx - p.w / 2, y: p.y, w: p.w, h: p.h, dir: 0 }, dt);
        } else this.cam.follow(p, dt);
      } else this.cam.updateShake(dt);

      if (p.state === 'dead' && p.deadT > 1.7 && !this.deathHandled) { this.deathHandled = true; this.game.onPlayerDeath(); }
      if (this.state === 'finish') {
        this.finishT += dt;
        if (Math.random() < 0.15) this.particles.burst(p.cx + U.rand(-120, 120), p.y - U.rand(40, 140), 16, { color: ['#ffe070', '#7af0ff', '#ff9af0'], speed: 160, life: 0.8, size: 2.5, glow: true });
        if (this.finishT > 2.6 && !this.completeHandled) { this.completeHandled = true; this.game.onLevelComplete(this.results()); }
      }
      if (this.projectiles.length) this.projectiles = this.projectiles.filter((x) => x.alive);
      if (this.hazards.length) this.hazards = this.hazards.filter((x) => x.alive);
      this.enemies = this.enemies.filter((e) => e.alive || e.deathT > 0);
    }

    updateWind(dt) {
      this.windT -= dt;
      if (this.windState === 'calm') {
        this.windForce = U.approach(this.windForce, 0, 1200 * dt);
        if (this.windT <= 0) { this.windState = 'warn'; this.windT = 1.6; this.windDir = Math.random() < 0.65 ? -1 : 1; this.banner('Tempestade de areia ' + (this.windDir < 0 ? '←' : '→'), 1.4); Sound.sfx('warn'); }
      } else if (this.windState === 'warn') {
        if (this.windT <= 0) { this.windState = 'blow'; this.windT = 3.6; Sound.sfx('wind'); }
      } else {
        this.windForce = U.approach(this.windForce, this.windDir * 520, 1600 * dt);
        if (this.windT <= 0) { this.windState = 'calm'; this.windT = 6 + Math.random() * 3; }
      }
    }

    collideProjectile(pr) {
      const p = this.player;
      if (pr.owner === 'enemy') {
        if (p.state !== 'dead' && pr.hits(p)) { if (p.hurt(1, pr.x)) pr.die(this); }
        const ab = p.attackBox();
        if (pr.alive && ab && pr.destructible && pr.hits(ab)) { pr.die(this); this.addScore(20, pr.x, pr.y); Sound.sfx('hit'); }
        return;
      }
      for (const e of this.enemies) {
        if (!e.alive || !e.hittable || pr.hit.has(e)) continue;
        if (pr.hits(e.rect())) { pr.hit.add(e); e.damage(pr.dmg, pr.x - pr.vx, 'special'); if (!pr.pierce) { pr.die(this); return; } }
      }
      const b = this.boss;
      if (b && b.active && !b.dead && !pr.hit.has(b)) {
        for (const r of b.hurtRects()) if (pr.hits(r)) { pr.hit.add(b); b.hit(pr.dmg, pr.x, 'special'); pr.die(this); return; }
      }
      for (const h of this.hazards) if (h.destructible && h.alive && pr.hits(h)) h.onAttacked(this);
      for (const o of this.projectiles) if (o.owner === 'enemy' && o.alive && o.destructible && U.dist(o.x, o.y, pr.x, pr.y) < o.r + pr.r) o.die(this);
    }

    handleCombat() {
      const p = this.player;
      if (p.state === 'dead' || p.state === 'victory') return;
      const ab = p.attackBox(), dashing = p.state === 'dash';
      for (const e of this.enemies) {
        if (!e.alive || !e.hittable) continue;
        const r = e.rect();
        if (ab && e.lastHitId !== p.attackId && U.overlap(ab, r)) {
          e.lastHitId = p.attackId;
          const res = e.damage(Save.bladeDamage(), p.cx, 'sword');
          if (res === true) { this.freeze = 0.035; this.sparks(r.x + r.w / 2, r.y + r.h / 2); }
          else if (res === 'blocked') p.vx = -p.dir * 160;
        }
        if (!e.alive) continue;
        if (dashing && e.lastHitId !== p.attackId && U.overlap(p, r)) { e.lastHitId = p.attackId; e.damage(1, p.cx, 'dash'); continue; }
        if (e.harmful && U.overlap(p, r)) {
          const stomp = p.vy > 30 && p.prevBottom <= r.y + 10 && p.state !== 'climb';
          if (stomp) {
            e.stomp();
            p.vy = Input.down.jump ? -640 : -430; p.noCut = Input.down.jump ? 0 : 0.15;
            p.airJumps = 0; p.airDashed = false; p.y = r.y - p.h;
            Sound.sfx('stomp'); this.dust(p.cx, p.y + p.h, 5);
          } else if (!dashing) p.hurt(1, e.cx);
        }
      }
      const b = this.boss;
      if (b && b.active && !b.dead) {
        if (ab && b.lastHitId !== p.attackId) {
          for (const r of b.hurtRects()) if (U.overlap(ab, r)) { b.lastHitId = p.attackId; if (b.hit(Save.bladeDamage(), p.cx, 'sword') === true) this.freeze = 0.05; break; }
        }
        if (b.vulnerable && p.vy > 30) {
          for (const r of b.hurtRects()) if (U.overlap(p, r) && p.prevBottom <= r.y + 12) { b.hit(1, p.cx, 'stomp'); p.vy = -540; p.airJumps = 0; break; }
        }
        for (const r of b.contactRects()) if (U.overlap(p, r)) { p.hurt(1, b.cx); break; }
      }
      if (ab) {
        for (const h of this.hazards) if (h.destructible && h.alive && U.overlap(ab, h)) h.onAttacked(this);
        this.breakTilesInRect(ab);
      }
    }

    handleObjects(dt) {
      const p = this.player;
      const alive = p.state !== 'dead';
      this.activeSign = null;
      for (const it of this.items) {
        if (it.taken) continue;
        if (it.drop) {
          it.t += dt; it.vy += 900 * dt; it.y += it.vy * dt;
          if (this.groundAt(it.x + 10, it.y + 20) && it.vy > 0) { it.y = Math.floor((it.y + 20) / T) * T - 20; it.vy = 0; it.drop = false; }
          if (it.y > this.pxH) it.taken = true;
        }
        if (!alive) continue;
        if (it.type === 'chest') {
          if (!it.open && U.overlap(p, it)) { if (p.hasKey) this.openChest(it); else this.activeSign = { x: it.x, y: it.y - 10, text: 'Um baú trancado... encontre a chave secreta desta fase!' }; }
          continue;
        }
        if (it.type === 'shrine') {
          if (!it.used && U.overlap(p, it)) {
            it.used = true;
            this.particles.burst(it.x + 16, it.y - 4, 30, { color: ['#bff4ff', '#ffffff'], speed: 220, life: 0.8, size: 3, glow: true });
            if (!Save.data.abilities[this.def.ability]) this.grantAbility(this.def.ability);
          }
          continue;
        }
        if (U.overlap(p, it)) this.collect(it);
      }
      if (!alive) return;
      for (const s of this.springs) {
        if (s.anim > 0) s.anim -= dt;
        if (p.vy >= 0 && p.state !== 'climb' && U.overlap(p, { x: s.x + 4, y: s.y + 18, w: 24, h: 14 }) && p.prevBottom <= s.y + 26) {
          if (p.state === 'slide') p.stand();
          if (p.state === 'dash') p.state = 'normal';
          p.y = s.y + 18 - p.h; p.vy = -1040; p.noCut = 0.7; p.airJumps = 0; p.airDashed = false; p.onGround = false;
          s.anim = 0.35; Sound.sfx('spring');
          this.particles.burst(s.x + 16, s.y + 16, 8, { color: '#ffffff', speed: 120, angle: -Math.PI / 2, spread: 1.2, life: 0.35, size: 2.5 });
        }
      }
      for (const cp of this.checkpoints) {
        if (!cp.active && U.overlap(p, { x: cp.x + 4, y: cp.y - 16, w: 24, h: 48 })) {
          cp.active = true;
          this.checkpoint = { x: cp.x + 6, y: cp.y + 32 - 40 };
          p.hp = Math.min(Save.maxHearts(), p.hp + 1);
          Sound.sfx('checkpoint'); this.banner('Checkpoint!', 1.2);
          this.particles.burst(cp.x + 16, cp.y - 10, 20, { color: ['#7ac8ff', '#ffffff'], speed: 150, life: 0.6, size: 2.5, glow: true });
        }
      }
      if (!this.activeSign) for (const s of this.signs) if (U.dist(p.cx, p.cy, s.x + 16, s.y + 16) < 44) { this.activeSign = s; break; }
      if (this.finish && this.state === 'play' && U.overlap(p, { x: this.finish.x - 6, y: this.finish.y - 50, w: 44, h: 82 })) this.complete();
      // paredes falsas
      for (const g of this.fakeGroups) g.touch = false;
      this.forTiles({ x: p.x - 6, y: p.y, w: p.w + 12, h: p.h }, (c, tx, ty) => {
        if (c === FAKE) { const g = this.fakeGroups[this.fakeGroup[ty * this.w + tx]]; if (g) g.touch = true; }
        return false;
      });
      for (const g of this.fakeGroups) {
        g.alpha = U.approach(g.alpha, g.touch ? 0.3 : 1, dt * 3);
        if (g.touch && !g.found) { g.found = true; Sound.sfx('key'); this.banner('Passagem secreta!', 1.4); }
      }
    }

    /* ---------------- renderização ---------------- */
    render(ctx, vw, vh, t, scale) {
      const cam = this.cam, W = LRP.Art.cur, pal = this.pal;
      LRP.Art.drawBackground(ctx, cam.x, cam.y, vw, vh, t);
      const ox = Math.round((-cam.x + cam.sx) * scale) / scale, oy = Math.round((-cam.y + cam.sy) * scale) / scale;
      ctx.save();
      ctx.translate(ox, oy);
      const x0 = Math.max(0, Math.floor(cam.x / T) - 1), x1 = Math.min(this.w - 1, Math.ceil((cam.x + vw) / T) + 1);
      const y0 = Math.max(0, Math.floor(cam.y / T) - 1), y1 = Math.min(this.h - 1, Math.ceil((cam.y + vh) / T) + 1);
      const minX = x0 * T - 64, maxX = (x1 + 1) * T + 64;
      // fundo próximo: tochas, cipós
      for (const tc of this.torches) if (tc.x > minX && tc.x < maxX) LRP.Art.drawTorch(ctx, tc.x, tc.y, t, pal);
      // tiles
      for (let ty = y0; ty <= y1; ty++) {
        for (let tx = x0; tx <= x1; tx++) {
          const i = ty * this.w + tx, c = this.tiles[i];
          if (c === EMPTY || c === LIQUID) continue;
          const x = tx * T, y = ty * T, m = this.masks[i];
          switch (c) {
            case SOLID: ctx.drawImage(W.ground[m][this.variant[i]], x, y, T + 0.6, T + 0.6); break;
            case WALL: ctx.drawImage(W.wall[m], x, y, T + 0.6, T + 0.6); break;
            case ICE: ctx.drawImage(W.ice[m], x, y, T + 0.6, T + 0.6); break;
            case BREAK: ctx.drawImage(W.brk, x, y, T + 0.6, T + 0.6); break;
            case FAKE: {
              const g = this.fakeGroups[this.fakeGroup[i]];
              ctx.globalAlpha = g ? g.alpha : 1;
              ctx.drawImage(W.ground[m][this.variant[i]], x, y, T + 0.6, T + 0.6);
              ctx.globalAlpha = 1; break;
            }
            case ONEWAY: ctx.drawImage(W.plank[m], x, y, T + 0.6, T); break;
            case SPIKE: LRP.Art.drawSpikes(ctx, x, y); break;
            case VINE: LRP.Art.drawVine(ctx, x, y, t, pal.theme, pal, this.tileAt(tx, ty - 1) !== VINE); break;
            case QSAND: LRP.Art.drawQuicksand(ctx, x, y, t, pal, this.tileAt(tx, ty - 1) !== QSAND); break;
            case BWALL: if (this.bossLock) LRP.Art.drawBossWall(ctx, x, y, t); break;
            default: break;
          }
        }
      }
      for (const d of this.decos) if (d.x > minX && d.x < maxX) LRP.Art.drawDeco(ctx, d, t, pal);
      for (const s of this.signs) if (s.x > minX && s.x < maxX) LRP.Sprites.drawSign(ctx, s);
      for (const cp of this.checkpoints) if (cp.x > minX && cp.x < maxX) LRP.Sprites.drawCheckpoint(ctx, cp, t);
      if (this.finish) LRP.Sprites.drawFinish(ctx, this.finish, t);
      for (const pl of this.platforms) if (pl.x + pl.w > minX && pl.x < maxX) pl.draw(ctx, t, this);
      for (const s of this.springs) if (s.x > minX && s.x < maxX) LRP.Sprites.drawSpring(ctx, s, t);
      for (const it of this.items) if (!it.taken && it.x > minX && it.x < maxX) LRP.Sprites.drawItem(ctx, it, t, this);
      for (const h of this.hazards) if (!(h instanceof Ent.Beam)) h.draw(ctx, t);
      for (const e of this.enemies) if (e.x > minX - 64 && e.x < maxX + 64) LRP.Sprites.drawEnemy(ctx, e, t);
      if (this.boss && this.boss.active) this.boss.draw(ctx, t);
      else if (this.boss && !this.boss.active) this.boss.draw(ctx, t);
      this.player.draw(ctx, t);
      for (const pr of this.projectiles) pr.draw(ctx, t);
      for (const h of this.hazards) if (h instanceof Ent.Beam) h.draw(ctx, t);
      // líquidos na frente (o herói "afunda")
      for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
        if (this.tiles[ty * this.w + tx] === LIQUID) LRP.Art.drawLiquid(ctx, tx * T, ty * T, t, pal, this.tileAt(tx, ty - 1) !== LIQUID);
      }
      this.particles.draw(ctx, false);
      this.particles.draw(ctx, true);
      if (pal.theme !== 'dark') {
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        for (const tc of this.torches) if (tc.x > minX && tc.x < maxX) LRP.Art.drawTorchGlow(ctx, tc.x, tc.y, t);
        ctx.restore();
      }
      ctx.restore();

      if (this.def.dark) this.drawDarkness(ctx, vw, vh, ox, oy, scale, t);
      if (this.windForce && Math.abs(this.windForce) > 50) {
        ctx.strokeStyle = 'rgba(255,230,180,' + Math.min(0.5, Math.abs(this.windForce) / 900) + ')'; ctx.lineWidth = 1.2;
        for (let i = 0; i < 26; i++) {
          const yy = (i * 53 + t * 37) % vh, xx = ((i * 97 + t * this.windForce * 1.4) % (vw + 100) + vw + 100) % (vw + 100) - 50;
          ctx.beginPath(); ctx.moveTo(xx, yy); ctx.lineTo(xx - U.sign(this.windForce) * 40, yy); ctx.stroke();
        }
      }
      LRP.Art.drawAmbient(ctx, t);
      // sinal (balão de dica) em espaço de tela
      if (this.activeSign && this.activeSign.text) this.drawSignBubble(ctx, this.activeSign, ox, oy, vw);
    }

    drawDarkness(ctx, vw, vh, ox, oy, scale, t) {
      const c = this.game.darkCanvas, g = c.getContext('2d');
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalCompositeOperation = 'source-over';
      g.clearRect(0, 0, c.width, c.height);
      g.fillStyle = 'rgba(5,2,14,0.94)'; g.fillRect(0, 0, c.width, c.height);
      const k = scale * (c.width / Math.max(1, vw * scale)); // a camada de escuridão pode ter resolução menor
      g.setTransform(k, 0, 0, k, ox * k, oy * k);
      g.globalCompositeOperation = 'destination-out';
      const light = (x, y, r) => {
        const gr = g.createRadialGradient(x, y, r * 0.15, x, y, r);
        gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.6, 'rgba(0,0,0,0.75)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
      };
      const p = this.player;
      light(p.cx, p.cy, (Save.data.abilities.lantern ? 185 : 100) + Math.sin(t * 7) * 4);
      for (const tc of this.torches) light(tc.x + 16, tc.y + 8, 120 + Math.sin(t * 11 + tc.x) * 5);
      for (const pr of this.projectiles) light(pr.x, pr.y, pr.owner === 'player' ? 80 : 46);
      for (const it of this.items) if (!it.taken && (it.type === 'gem' || it.type === 'fragment' || it.type === 'key')) light(it.x + it.w / 2, it.y + it.h / 2, 48);
      for (const cp of this.checkpoints) if (cp.active) light(cp.x + 16, cp.y - 10, 70);
      if (this.finish) light(this.finish.x + 16, this.finish.y - 20, 110);
      if (this.boss && this.boss.active && !this.boss.dead) light(this.boss.cx, this.boss.cy, 130);
      for (const h of this.hazards) if (h instanceof Ent.Erupt && h.t < h.warn) light(h.x, h.gy - 8, 40);
      for (const e of this.enemies) if (e.alive && (e.type === 'flyer' || e.type === 'shooter')) light(e.cx, e.cy, 34);
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalCompositeOperation = 'source-over';
      ctx.drawImage(c, 0, 0, vw, vh);
    }

    drawSignBubble(ctx, s, ox, oy, vw) {
      const F = LRP.FONT;
      ctx.font = '11px ' + F;
      const maxW = Math.min(300, vw - 40);
      const words = s.text.split(' '), lines = [];
      let line = '';
      for (const w of words) { const test = line ? line + ' ' + w : w; if (ctx.measureText(test).width > maxW - 20) { lines.push(line); line = w; } else line = test; }
      if (line) lines.push(line);
      const bw = Math.min(maxW, Math.max(...lines.map((l) => ctx.measureText(l).width)) + 24), bh = lines.length * 15 + 14;
      let bx = s.x + 16 + ox - bw / 2, by = s.y + oy - bh - 18;
      bx = U.clamp(bx, 8, vw - bw - 8); by = Math.max(8, by);
      ctx.fillStyle = 'rgba(20,14,30,0.88)'; ctx.strokeStyle = '#ffe9a8'; ctx.lineWidth = 1.5;
      U.roundRect(ctx, bx, by, bw, bh, 7); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff6dc'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      lines.forEach((l, i) => ctx.fillText(l, bx + bw / 2, by + 8 + i * 15));
      ctx.textBaseline = 'alphabetic';
    }
  }
  LRP.Level = Level;
})();
