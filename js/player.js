/* ============================================================
 * player.js — Arion, o herói.
 * Movimento com inércia, corrida, pulo variável, coyote time,
 * buffer de pulo, pulo duplo, deslizar/saltar em paredes de musgo,
 * escalada de cipós, carrinho (slide), investida (dash),
 * ataque com espada, Lâmina de Aurora e invulnerabilidade pós-dano.
 * ============================================================ */
(function () {
  'use strict';
  const LRP = window.LRP, U = LRP.U, G = LRP.GRAVITY;
  const Sound = LRP.Sound, Input = LRP.Input, Save = LRP.Save;

  const C = {
    WALK: 165, RUN: 265, ACC: 1900, ACC_ICE: 420, DEC: 2300, DEC_ICE: 170, AIR_ACC: 1350, AIR_DEC: 650,
    JUMP: 665, DJUMP: 575, WALLJ_X: 300, WALLJ_Y: 610, WALL_SLIDE: 105, MAX_FALL: 740, CLIMB: 125,
    DASH: 560, DASH_T: 0.17, SPECIAL_COST: 34, H: 40, SLIDE_H: 22,
  };
  LRP.PLAYER_CONST = C;

  class Player {
    constructor(level, x, y) {
      this.level = level;
      this.w = 20; this.h = C.H;
      this.x = x + 6; this.y = y + 32 - this.h;
      this.vx = 0; this.vy = 0; this.dir = 1;
      this.state = 'normal';
      this.onGround = false; this.groundTile = 0; this.platform = null; this.standingOneWay = false;
      this.hp = Save.maxHearts(); this.energy = Save.maxEnergy();
      this.invuln = 0; this.flashT = 0; this.hurtT = 0;
      this.coyote = 0; this.jumpBuf = 0; this.noCut = 0;
      this.airJumps = 0; this.airDashed = false;
      this.attackT = 0; this.attackCd = 0; this.attackId = 0; this.castT = 0; this.specialCd = 0;
      this.dashT = 0; this.dashCd = 0; this.wallLock = 0; this.wallSlide = false;
      this.slideT = 0; this.dropT = 0; this.sandT = 0;
      this.deadT = 0; this.prevBottom = this.y + this.h;
      this.hasKey = false;
      this.safe = { x: this.x, y: this.y }; this.safeT = 0;
      this.trail = []; this.trailT = 0;
      this.anim = { t: 0, phase: 0, land: 0, spinT: 0, spin: 0, climb: 0, deadSpin: 0 };
      this.isPlayer = true;
    }
    get cx() { return this.x + this.w / 2; }
    get cy() { return this.y + this.h / 2; }

    visualState() {
      if (this.state === 'dead') return 'dead';
      if (this.state === 'victory') return 'victory';
      if (this.state === 'dash') return 'dash';
      if (this.state === 'slide') return 'slide';
      if (this.state === 'climb') return 'climb';
      if (this.hurtT > 0) return 'hurt';
      if (!this.onGround) {
        if (this.wallSlide) return 'wall';
        if (this.anim.spinT > 0) return 'djump';
        return this.vy < 0 ? 'jump' : 'fall';
      }
      const s = Math.abs(this.vx);
      return s > 200 ? 'run' : s > 12 ? 'walk' : 'idle';
    }

    respawnAt(x, y) {
      this.x = x; this.y = y; this.vx = 0; this.vy = 0;
      this.h = C.H; this.state = 'normal'; this.hurtT = 0; this.attackT = 0; this.dashT = 0;
      this.onGround = false; this.platform = null; this.trail.length = 0; this.sandT = 0;
      this.prevBottom = this.y + this.h;
    }

    update(dt) {
      const L = this.level, I = Input;
      const a = this.anim;
      a.t += dt;
      if (a.land > 0) a.land -= dt;
      if (a.spinT > 0) { a.spinT -= dt; a.spin = (1 - Math.max(0, a.spinT) / 0.35) * Math.PI * 2; }
      for (const k of ['invuln', 'flashT', 'hurtT', 'coyote', 'jumpBuf', 'noCut', 'attackT', 'attackCd', 'castT', 'specialCd', 'dashCd', 'wallLock', 'dropT']) if (this[k] > 0) this[k] -= dt;
      this.prevBottom = this.y + this.h;
      // rastro da investida
      this.trailT -= dt;
      for (let i = this.trail.length - 1; i >= 0; i--) { this.trail[i].a -= dt * 3; if (this.trail[i].a <= 0) this.trail.splice(i, 1); }

      if (this.state === 'dead') {
        this.deadT += dt; a.deadSpin += dt * 7;
        this.vy = Math.min(this.vy + G * dt, 900); this.y += this.vy * dt;
        return;
      }
      if (this.state === 'victory') {
        this.vx = U.approach(this.vx, 0, 2000 * dt);
        this.vy = Math.min(this.vy + G * dt, C.MAX_FALL);
        const r = L.moveBody(this, dt); this.onGround = r.ground;
        return;
      }
      // plataforma em movimento carrega o herói
      if (this.platform && this.onGround && this.state !== 'climb') {
        const ox = this.x, oy = this.y;
        this.x += this.platform.dx;
        if (L.rectHitsSolid({ x: this.x, y: this.y + 1, w: this.w, h: this.h - 2 })) this.x = ox;
        this.y += this.platform.dy;
        if (L.rectHitsSolid({ x: this.x + 1, y: this.y, w: this.w - 2, h: this.h - 1 })) this.y = oy;
        this.prevBottom = this.y + this.h;
      }
      this.energy = Math.min(Save.maxEnergy(), this.energy + 7 * dt);

      const ax = (I.down.right ? 1 : 0) - (I.down.left ? 1 : 0);
      const nearVine = L.overlapVine(this);
      if (I.pressed.jump || (I.pressed.up && !nearVine && this.state !== 'climb')) this.jumpBuf = 0.13;

      switch (this.state) {
        case 'climb': this.updateClimb(dt, ax); break;
        case 'dash': this.updateDash(dt); break;
        case 'slide': this.updateSlide(dt, ax); break;
        default: this.updateNormal(dt, ax, nearVine);
      }
      if (this.state !== 'dead') this.checkHazards(dt);
      // animação de passos
      if (this.onGround) a.phase += Math.abs(this.vx) * dt * 0.06;
    }

    updateNormal(dt, ax, nearVine) {
      const L = this.level, I = Input, A = Save.data.abilities;
      const inSand = L.overlapCode(this, 9);
      const onIce = this.onGround && this.groundTile === 3;
      const control = this.hurtT <= 0;
      let maxS = I.down.run ? C.RUN : C.WALK;
      if (inSand) maxS *= 0.38;
      if (control && this.wallLock <= 0) {
        const acc = this.onGround ? (onIce ? C.ACC_ICE : C.ACC) : C.AIR_ACC;
        const dec = this.onGround ? (onIce ? C.DEC_ICE : C.DEC) : C.AIR_DEC;
        if (ax !== 0) {
          if (this.vx * ax < 0 && this.onGround && !onIce) {
            this.vx = U.approach(this.vx, 0, dec * dt);
            if (Math.abs(this.vx) > 120 && Math.random() < 0.4) L.dust(this.cx, this.y + this.h, 1);
          }
          if (Math.abs(this.vx) > maxS && this.vx * ax > 0) this.vx = U.approach(this.vx, maxS * ax, dec * 0.4 * dt);
          else this.vx = U.approach(this.vx, ax * maxS, acc * dt);
          this.dir = ax;
        } else this.vx = U.approach(this.vx, 0, dec * dt);
      }
      if (L.windForce) this.vx += L.windForce * dt * (this.onGround ? 0.55 : 1);
      if (onIce && Math.abs(this.vx) > 60 && Math.random() < 0.15) L.particles.add({ x: this.cx, y: this.y + this.h, vx: -this.vx * 0.1, vy: -20, life: 0.3, size: 1.5, color: '#ffffff' });

      // gravidade (pulo variável: soltar o botão corta a subida)
      let g = G;
      const held = I.down.jump || I.down.up;
      if (this.vy < 0 && !held && this.noCut <= 0) g *= 2.6;
      if (inSand) g *= 0.3;
      this.vy = Math.min(this.vy + g * dt, C.MAX_FALL);
      if (inSand) this.vy = Math.min(this.vy, 26);

      // parede de musgo
      const wallSide = !this.onGround ? L.touchWallW(this) : 0;
      this.wallSlide = false;
      if (wallSide && this.vy > 0 && ax === wallSide && control) {
        this.wallSlide = true; this.vy = Math.min(this.vy, C.WALL_SLIDE); this.dir = -wallSide;
        if (Math.random() < 0.25) L.particles.add({ x: wallSide > 0 ? this.x + this.w : this.x, y: this.y + 8, vx: -wallSide * 20, vy: 40, life: 0.35, size: 2, color: LRP.WORLDS[L.world].mossLight });
      }
      // descer de plataforma vazada (↓ + pulo)
      if (this.jumpBuf > 0 && I.down.down && this.onGround && this.standingOneWay) {
        this.dropT = 0.25; this.jumpBuf = 0; this.y += 1; this.onGround = false; this.platform = null;
      }
      // pulos
      if (this.jumpBuf > 0 && control) {
        if (this.onGround || this.coyote > 0 || inSand) this.doJump(inSand ? 430 : C.JUMP);
        else if (wallSide) {
          this.vx = -wallSide * C.WALLJ_X; this.vy = -C.WALLJ_Y; this.dir = -wallSide;
          this.wallLock = 0.16; this.jumpBuf = 0; this.airJumps = 0; this.noCut = 0.12;
          Sound.sfx('walljump');
          L.particles.burst(wallSide > 0 ? this.x + this.w : this.x, this.cy, 6, { color: '#ffffff', speed: 90, life: 0.3, size: 2 });
        } else if (A.doubleJump && this.airJumps < 1) {
          this.vy = -C.DJUMP; this.airJumps++; this.jumpBuf = 0; this.anim.spinT = 0.35; this.noCut = 0;
          Sound.sfx('djump');
          L.particles.add({ x: this.cx, y: this.y + this.h, type: 'ring', size: 4, grow: 18, life: 0.35, color: '#bff4ff' });
          Save.data.stats.jumps++;
        }
      }
      if (control) {
        if (I.pressed.dash && A.dash && this.dashCd <= 0 && (this.onGround || !this.airDashed)) { this.startDash(); return; }
        if (I.pressed.attack && this.attackCd <= 0) { this.attackT = 0.22; this.attackCd = 0.3; this.attackId++; Sound.sfx('swing'); }
        if (I.pressed.special && A.special) {
          if (this.energy >= C.SPECIAL_COST && this.specialCd <= 0) this.fireSpecial();
          else if (this.specialCd <= 0) { Sound.sfx('block'); L.energyFlash = 0.5; }
        }
        if (I.pressed.down && this.onGround && Math.abs(this.vx) > 140) { this.startSlide(); return; }
        if (nearVine && (I.down.up || (I.down.down && !this.onGround))) {
          this.state = 'climb'; this.vx = 0; this.vy = 0; this.airJumps = 0; this.airDashed = false; this.attackT = 0;
          return;
        }
      }
      const preVy = this.vy;
      const res = L.moveBody(this, dt);
      this.applyMove(res, preVy);
    }

    doJump(v) {
      this.vy = -v; this.coyote = 0; this.jumpBuf = 0; this.onGround = false; this.platform = null; this.noCut = 0;
      Sound.sfx('jump');
      this.level.dust(this.cx, this.y + this.h, 4);
      Save.data.stats.jumps++;
    }

    applyMove(res, preVy) {
      const wasGround = this.onGround;
      this.onGround = res.ground; this.groundTile = res.groundTile;
      this.platform = res.platform; this.standingOneWay = res.oneway;
      if (res.platform && res.platform.touch) res.platform.touch();
      if (this.onGround) {
        if (!wasGround && preVy > 250) {
          this.anim.land = 0.12;
          this.level.dust(this.cx, this.y + this.h, preVy > 550 ? 7 : 4);
          Sound.sfx('land');
        }
        this.coyote = 0.1; this.airJumps = 0; this.airDashed = false;
        // posição segura para retorno após cair em abismo/líquido
        if (!res.platform && (res.groundTile === 1 || res.groundTile === 2 || res.groundTile === 3) && this.hurtT <= 0) {
          this.safeT += 1;
          if (this.safeT > 6 && this.level.isSafeSpot(this)) { this.safe.x = this.x; this.safe.y = this.y; }
        }
      } else this.safeT = 0;
    }

    startDash() {
      this.state = 'dash'; this.dashT = C.DASH_T; this.dashCd = 0.55;
      if (!this.onGround) this.airDashed = true;
      this.vy = 0; this.vx = this.dir * C.DASH;
      this.invuln = Math.max(this.invuln, 0.24);
      this.attackId++;
      Sound.sfx('dash');
    }
    updateDash(dt) {
      const L = this.level;
      this.dashT -= dt;
      this.vx = this.dir * C.DASH; this.vy = 0;
      const res = L.moveBody(this, dt);
      this.applyMove(res, 0);
      L.breakTilesInRect({ x: this.dir > 0 ? this.x + this.w : this.x - 8, y: this.y + 4, w: 8, h: this.h - 8 });
      if (this.trailT <= 0) { this.trailT = 0.025; this.trail.push({ x: this.x, y: this.y, dir: this.dir, a: 0.6 }); }
      if (this.dashT <= 0 || res.wallL || res.wallR) { this.state = 'normal'; this.vx = this.dir * C.RUN * 0.75; }
    }

    startSlide() {
      this.state = 'slide'; this.slideT = 0.45;
      this.y += C.H - C.SLIDE_H; this.h = C.SLIDE_H;
      this.vx = this.dir * Math.max(Math.abs(this.vx), 330);
      this.attackT = 0;
      this.level.dust(this.cx, this.y + this.h, 5);
      Sound.sfx('dash');
    }
    canStand() { return !this.level.rectHitsSolid({ x: this.x + 1, y: this.y + this.h - C.H, w: this.w - 2, h: C.H - 2 }); }
    stand() { this.y -= C.H - this.h; this.h = C.H; this.state = 'normal'; }
    updateSlide(dt, ax) {
      const L = this.level;
      this.slideT -= dt;
      this.vx = U.approach(this.vx, 0, 380 * dt);
      this.vy = Math.min(this.vy + G * dt, C.MAX_FALL);
      const pre = this.vy;
      const res = L.moveBody(this, dt);
      this.applyMove(res, pre);
      if (Math.random() < 0.4) L.dust(this.cx - this.dir * 8, this.y + this.h, 1);
      const free = this.canStand();
      if (this.jumpBuf > 0 && free) { this.stand(); this.doJump(C.JUMP); return; }
      if (!this.onGround && free) { this.stand(); return; }
      if (this.slideT <= 0 || Math.abs(this.vx) < 50) {
        if (free) this.stand();
        else { this.vx = (ax || this.dir) * 70; if (ax) this.dir = ax; }
      }
    }

    updateClimb(dt, ax) {
      const L = this.level, I = Input;
      if (this.jumpBuf > 0) {
        this.state = 'normal'; this.doJump(560); this.vx = ax * 190;
        return;
      }
      this.vx = ax * 90;
      this.vy = ((I.down.down ? 1 : 0) - (I.down.up ? 1 : 0)) * C.CLIMB;
      if (ax) this.dir = ax;
      if (this.vy !== 0 || this.vx !== 0) this.anim.climb += dt * 10;
      if (this.vy > 0) this.dropT = 0.05;
      const oy = this.y;
      const res = L.moveBody(this, dt);
      this.applyMove(res, 0);
      if (!L.overlapVine(this)) {
        if (this.vy < 0) this.y = oy;
        else this.state = 'normal';
      }
      if (this.onGround && I.down.down) this.state = 'normal';
      if (this.hurtT > 0) this.state = 'normal';
    }

    fireSpecial() {
      const L = this.level;
      L.addProjectile(new LRP.Ent.Projectile({
        owner: 'player', kind: 'aurora', x: this.cx + this.dir * 12, y: this.y + 17,
        vx: this.dir * 500, vy: 0, r: 11, dmg: 2, life: 0.95, pierce: true, breaks: true,
      }));
      this.energy -= C.SPECIAL_COST; this.castT = 0.25; this.specialCd = 0.35;
      Sound.sfx('special');
    }

    attackBox() {
      if (this.attackT <= 0) return null;
      const el = 0.22 - this.attackT;
      if (el < 0.03 || el > 0.17) return null;
      return { x: this.dir > 0 ? this.x + this.w - 6 : this.x - 32, y: this.y - 8, w: 38, h: this.h + 8 };
    }

    checkHazards(dt) {
      const L = this.level;
      if (L.spikeHit({ x: this.x + 3, y: this.y + 4, w: this.w - 6, h: this.h - 4 }) && this.invuln <= 0) {
        if (this.hurt(1, null)) { if (this.state !== 'dead') this.vy = -470; }
      }
      if (L.liquidAt(this.cx, this.y + this.h - 6)) { this.fallInHazard('liquid'); return; }
      if (L.codeAtPx(this.cx, this.y + 3) === 9) {
        this.sandT += dt;
        if (this.sandT > 0.35) { this.fallInHazard('sand'); return; }
      } else this.sandT = 0;
      if (this.y > L.pxH + 24) this.fallInHazard('pit');
    }

    fallInHazard(kind) {
      if (this.state === 'dead') return;
      const L = this.level;
      if (kind === 'liquid') { Sound.sfx('splash'); L.splash(this.cx, this.y + this.h); }
      else Sound.sfx('hurt');
      this.hp -= 1; L.damageTaken = true;
      if (L.boss && L.boss.active) L.boss.playerHit = true;
      if (this.hp <= 0) { this.die(); return; }
      this.respawnAt(this.safe.x, this.safe.y);
      this.invuln = 1.6; this.flashT = 0.1;
      L.cam.shake(3, 0.2);
    }

    /** Recebe dano. srcX: posição x da fonte (para o recuo). */
    hurt(dmg, srcX) {
      if (this.invuln > 0 || this.state === 'dead' || this.state === 'victory' || this.state === 'dash') return false;
      const L = this.level;
      this.hp -= dmg; L.damageTaken = true;
      if (L.boss && L.boss.active) L.boss.playerHit = true;
      Sound.sfx('hurt'); L.cam.shake(4, 0.25); this.flashT = 0.12;
      L.particles.burst(this.cx, this.cy, 10, { color: ['#ffffff', '#ff6a6a'], speed: 150, life: 0.4, size: 3 });
      if (this.hp <= 0) { this.die(); return true; }
      if (this.state === 'slide') { if (this.canStand()) this.stand(); }
      else if (this.state === 'climb') this.state = 'normal';
      this.hurtT = 0.3; this.invuln = 1.3; this.attackT = 0;
      const d = srcX == null ? -this.dir : this.cx < srcX ? -1 : 1;
      this.vx = d * 240; this.vy = -360;
      return true;
    }

    die() {
      if (this.state === 'slide') { this.y -= C.H - this.h; this.h = C.H; }
      this.hp = 0; this.state = 'dead'; this.deadT = 0; this.vy = -620; this.vx = 0;
      this.anim.deadSpin = 0; this.invuln = 0; this.attackT = 0;
      Sound.sfx('death'); Sound.stopMusic();
      this.level.cam.shake(6, 0.4);
    }

    draw(ctx, t) {
      for (const tr of this.trail) {
        LRP.Sprites.drawHero(ctx, { x: tr.x, y: tr.y, w: this.w, h: this.h, dir: tr.dir, vx: 0, vy: 0, anim: this.anim, attackT: 0, castT: 0, invuln: 0, flashT: 0 }, t, { state: 'dash', ghost: true, alpha: tr.a * 0.5 });
      }
      LRP.Sprites.drawHero(ctx, this, t);
    }
  }
  LRP.Player = Player;
})();
