/* ============================================================
 * main.js — Núcleo do jogo: canvas responsivo, laço principal
 * com requestAnimationFrame + passo fixo (delta time), máquina
 * de estados das telas, transições, fluxo de fases, vidas,
 * salvamento automático e pausa automática ao trocar de aba.
 * ============================================================ */
(function () {
  'use strict';
  const LRP = window.LRP, U = LRP.U, Input = LRP.Input, Save = LRP.Save, Sound = LRP.Sound, UI = LRP.UI;
  const STEP = LRP.STEP, MAX_STEPS = 10;

  const G = (LRP.Game = {
    canvas: null, ctx: null, dpr: 1, scale: 1, pxScale: 1, viewW: 640, viewH: 360,
    darkCanvas: document.createElement('canvas'),
    state: 'boot', screen: null, level: null, lastResults: null,
    fade: null, popup: null, titleT: 0, acc: 0, last: 0, time: 0,
    fps: 60, fpsAcc: 0, fpsN: 0, prevCamX: 0,

    /* ---------------- inicialização ---------------- */
    init() {
      this.canvas = document.getElementById('game');
      this.ctx = this.canvas.getContext('2d');
      Save.load();
      Input.init(this.canvas);
      const s = Save.data.settings;
      Sound.setVolumes(s.music, s.sfx);
      // O áudio só pode iniciar dentro de um gesto do usuário.
      const unlock = () => Sound.init();
      window.addEventListener('pointerdown', unlock);
      window.addEventListener('keydown', unlock);
      window.addEventListener('resize', () => this.resize());
      window.addEventListener('orientationchange', () => setTimeout(() => this.resize(), 200));
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) { if (this.state === 'play') this.pause(); Sound.suspend(); Save.write(); }
        else Sound.resume();
      });
      window.addEventListener('beforeunload', () => Save.write());
      Input.onPointerDown = (x, y, type) => this.pointerDown(x, y, type);
      Input.onPointerMove = (x, y, type) => { if (type === 'mouse' && this.state !== 'play' && !this.fade) UI.pointerMove(x, y); };
      Input.onWheel = (d) => { if (this.state !== 'play' && UI.items.length) { UI.focus = UI.nextFocus(UI.focus, d); } };
      this.resize();
      this.setScreen('boot');
      const loader = document.getElementById('loading');
      if (loader) loader.remove();
      this.last = performance.now();
      requestAnimationFrame((t) => this.frame(t));
    },

    /** Canvas responsivo: altura lógica ~360, largura acompanha a proporção da tela. */
    resize() {
      const w = Math.max(200, window.innerWidth), h = Math.max(150, window.innerHeight);
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.scale = Math.min(h / 360, w / 480);
      this.viewW = w / this.scale;
      // Em telas muito altas (retrato) limita a altura visível e centraliza (letterbox).
      this.viewH = Math.min(h / this.scale, 440);
      const ch = Math.round(this.viewH * this.scale);
      this.canvas.style.width = w + 'px'; this.canvas.style.height = ch + 'px';
      this.canvas.style.top = Math.round((h - ch) / 2) + 'px';
      this.canvas.width = Math.round(w * this.dpr); this.canvas.height = Math.round(ch * this.dpr);
      this.pxScale = this.scale * this.dpr;
      // escuridão das fases sombrias em meia resolução (luzes são suaves; poupa GPU em telas 4K)
      this.darkCanvas.width = Math.ceil(this.canvas.width / 2); this.darkCanvas.height = Math.ceil(this.canvas.height / 2);
      Input.viewW = this.viewW; Input.viewH = this.viewH;
      this.ctx.imageSmoothingEnabled = true;
    },

    touchEnabled() {
      const m = Save.data.settings.touch;
      return m === 'on' || (m === 'auto' && Input.touchSeen);
    },

    /* ---------------- telas e transições ---------------- */
    setScreen(name, arg) {
      this.state = name;
      this.screen = UI.screens[name] || null;
      Input.touchButtons = [];
      UI.items = [];
      if (this.screen && this.screen.enter) this.screen.enter(arg);
    },
    /** Troca de tela com transição de escurecimento. */
    go(name, arg) { this.transition(() => this.setScreen(name, arg)); },
    transition(mid, dur) {
      if (this.fade && !this.fade.switched) { this.fade.mid = mid; return; }
      this.fade = { t: 0, dur: dur || 0.22, mid, switched: false };
    },
    confirm(text, yes, no) { this.go('confirm', { text, yes, no }); },

    /* ---------------- fluxo de jogo ---------------- */
    newGameFlow() {
      const begin = () => {
        Save.newGame();
        this.go('story', { done: () => this.startLevel('1-1') });
      };
      if (Save.hasProgress()) this.confirm('Iniciar um novo jogo? O progresso atual (fases, moedas e melhorias) será substituído.', begin, () => this.go('menu'));
      else begin();
    },
    continueGame() { this.startLevel(Save.continueLevelId()); },

    startLevel(id) {
      const def = LRP.getLevel(id);
      if (!def || !Save.isUnlocked(id)) { Sound.sfx('block'); return; }
      this.transition(() => {
        if (!Save.data.started) Save.data.started = true;
        if (Save.data.lives <= 0) Save.data.lives = 3;
        Save.data.lastLevel = id; Save.write();
        LRP.Art.prepareWorld(def.world);
        LRP.Art.ambient = [];
        this.level = new LRP.Level(def, this);
        this.level.cam.w = this.viewW; this.level.cam.h = this.viewH;
        this.level.cam.follow(this.level.player, 0, true);
        this.prevCamX = this.level.cam.x;
        this.state = 'play'; this.screen = null; UI.items = [];
        this.acc = 0; this.titleT = 2.6; this.popup = null;
        Sound.playMusic(this.level.musicName());
      }, 0.3);
    },
    restartLevel() { if (this.level) this.startLevel(this.level.def.id); },
    pause() {
      if (this.state !== 'play' || !this.level || this.fade) return;
      Sound.sfx('pause');
      this.setScreen('pause');
    },
    resume() { if (this.level) { this.state = 'play'; this.screen = null; UI.items = []; Input.consume(); } },
    quitToMenu() { Save.write(); this.go('menu'); },
    resetLives() { Save.data.lives = Math.max(3, Save.data.lives); Save.write(); },
    retryAfterGameOver() { this.resetLives(); if (this.level) this.startLevel(this.level.def.id); else this.go('menu'); },

    /** Chamado pela fase quando a animação de morte termina. */
    onPlayerDeath() {
      Save.data.lives--;
      Save.data.stats.deaths++;
      Save.write();
      if (Save.data.lives <= 0) { Save.data.lives = 0; Save.write(); this.go('gameover'); }
      else this.level.respawn();
    },

    /** Chamado pela fase ao concluir (bandeira ou fragmento do chefe). */
    onLevelComplete(r) {
      const d = Save.data;
      d.coins += r.coins;
      d.stats.coinsTotal += r.coins;
      const rec = Save.levelRec(r.id);
      const firstClear = !rec.done;
      rec.done = true;
      rec.best = Math.max(rec.best || 0, r.total);
      rec.time = rec.time ? Math.min(rec.time, r.time) : r.time;
      const order = { S: 4, A: 3, B: 2, C: 1 };
      if (!rec.grade || order[r.grade] > order[rec.grade]) rec.grade = r.grade;
      for (const g of r.gems) if (rec.gems.indexOf(g) < 0) rec.gems.push(g);
      if (r.chest) rec.chest = true;
      d.lastLevel = Save.nextLevelId(r.id) || r.id;
      if (r.id === '5-2') d.finished = true;
      Save.write();
      Save.unlock('first');
      if (r.noDamage) Save.unlock('nodamage');
      if (r.grade === 'S') Save.unlock('rankS');
      if (r.id === '5-2') Save.unlock('hero');
      Save.checkStats();
      r.firstClear = firstClear;
      this.lastResults = r;
      this.go('complete', r);
    },
    nextLevel() {
      const r = this.lastResults;
      if (!r) return this.go('menu');
      if (r.id === '5-2') { this.go('story', { ending: true, done: () => this.go('credits') }); return; }
      const next = Save.nextLevelId(r.id);
      if (next) this.startLevel(next); else this.go('worlds');
    },
    /** Exibe o painel de habilidade desbloqueada sobre o jogo. */
    showAbility(title, desc) { this.popup = { title, desc, t: 0 }; },

    /* ---------------- entrada por ponteiro ---------------- */
    pointerDown(x, y, type) {
      if (this.fade) return;
      if (this.state === 'play') {
        const b = UI.pauseButton(this.viewW);
        if (x >= b.x - 6 && x <= b.x + b.w + 6 && y >= b.y - 6 && y <= b.y + b.h + 6) { this.pause(); return; }
        if (this.popup && this.popup.t > 0.6 && type !== 'touch') this.popup.t = Math.max(this.popup.t, 3.6);
        return;
      }
      const s = this.screen;
      if (!s) return;
      if (s.pointer) s.pointer(this, x, y);
      else UI.pointerDown(x, y);
    },

    /* ---------------- laço principal ---------------- */
    frame(now) {
      let dt = (now - this.last) / 1000;
      this.last = now;
      if (!(dt > 0)) dt = 0;
      dt = Math.min(dt, 0.1);
      this.time += dt;
      this.fpsAcc += dt; this.fpsN++;
      if (this.fpsAcc >= 0.5) { this.fps = Math.round(this.fpsN / this.fpsAcc); this.fpsAcc = 0; this.fpsN = 0; }

      try {
        this.update(dt);
        this.render(dt);
      } catch (err) {
        // Mantém o jogo vivo e registra o problema para depuração.
        console.error(err);
        if (!this.errorShown) { this.errorShown = true; UI.toast('Erro inesperado', String(err && err.message || err).slice(0, 60)); }
      }
      requestAnimationFrame((t) => this.frame(t));
    },

    update(dt) {
      Input.update();
      // controles de toque só existem durante o jogo
      Input.touchButtons = this.state === 'play' && this.touchEnabled() && !this.fade ? UI.touchLayout(this.viewW, this.viewH) : [];

      if (this.fade) {
        const f = this.fade;
        f.t += dt;
        if (!f.switched && f.t >= f.dur) { f.switched = true; const m = f.mid; f.mid = null; m && m(); }
        if (f.t >= f.dur * 2) this.fade = null;
        Input.consume();
        if (this.state === 'play' && this.level && f.switched) this.stepLevel(dt);
        return;
      }

      if (this.state === 'play' && this.level) {
        if (Input.pressed.pause) { this.pause(); Input.consume(); return; }
        if (this.popup && this.popup.t > 0.8 && (Input.pressed.confirm || Input.pressed.attack)) this.popup.t = Math.max(this.popup.t, 3.6);
        this.stepLevel(dt);
        Save.data.stats.playTime += dt;
        return;
      }

      const s = this.screen;
      if (s) {
        if (s.update) s.update(dt, this);
        if (this.screen === s && !this.fade) {
          UI.setItems(s.items ? s.items(this.viewW, this.viewH, this) : []);
          // telas de resultado ignoram teclas por um instante (evita pular o resumo apertando pulo)
          if (!s.noMenuKeys && !(s.inputDelay && s.t < s.inputDelay)) UI.handleMenuInput(s);
        }
      }
      Input.consume();
    },

    /** Avança a fase em passos fixos de física (1/120 s). */
    stepLevel(dt) {
      const L = this.level;
      this.acc += dt;
      let n = 0;
      while (this.acc >= STEP && n < MAX_STEPS) {
        L.update(STEP);
        Input.consume();
        this.acc -= STEP; n++;
        if (this.state !== 'play' || this.level !== L) break;
      }
      if (n >= MAX_STEPS) this.acc = 0;
      if (this.titleT > 0) this.titleT -= dt;
      if (this.popup) { this.popup.t += dt; if (this.popup.t > 4.2) this.popup = null; }
      const camDX = L.cam.x - this.prevCamX; this.prevCamX = L.cam.x;
      LRP.Art.updateAmbient(dt, this.viewW, this.viewH, U.clamp(camDX, -40, 40), L.windForce || 0);
    },

    /* ---------------- renderização ---------------- */
    drawLevel(ctx, t) {
      const L = this.level;
      if (!L) return;
      if (LRP.Art.cur !== LRP.Art.worlds[L.world]) LRP.Art.prepareWorld(L.world);
      L.render(ctx, this.viewW, this.viewH, L.time, this.pxScale);
    },

    render(dt) {
      const ctx = this.ctx, vw = this.viewW, vh = this.viewH, t = this.time;
      ctx.setTransform(this.pxScale, 0, 0, this.pxScale, 0, 0);
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#0a0612'; ctx.fillRect(0, 0, vw, vh);

      if (this.state === 'play' && this.level) {
        const L = this.level;
        this.drawLevel(ctx, t);
        UI.drawHUD(ctx, L, vw, vh, t, this);
        if (this.touchEnabled()) UI.drawTouch(ctx, Input.touchButtons.length ? Input.touchButtons : UI.touchLayout(vw, vh));
        this.drawPauseButton(ctx);
        if (this.titleT > 0) this.drawTitleCard(ctx, vw, vh);
        if (this.popup) this.drawPopup(ctx, vw, vh, t);
      } else if (this.screen) {
        this.screen.draw(ctx, vw, vh, t, this);
      }
      UI.drawToasts(ctx, vw, vh, dt);
      if (this.state !== 'play' && Save.data.settings.fps) UI.text(ctx, this.fps + ' FPS', vw - 8, vh - 8, 9, '#9f9', 'right', 'bold', 2);

      if (this.fade) {
        const f = this.fade;
        const a = f.t < f.dur ? f.t / f.dur : 1 - (f.t - f.dur) / f.dur;
        ctx.fillStyle = 'rgba(6,3,12,' + U.clamp(a, 0, 1) + ')';
        ctx.fillRect(0, 0, vw, vh);
      }
    },

    drawPauseButton(ctx) {
      const b = UI.pauseButton(this.viewW);
      ctx.fillStyle = 'rgba(0,0,0,0.4)'; U.roundRect(ctx, b.x, b.y, b.w, b.h, 5); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.fillRect(b.x + 7, b.y + 6, 3, 10); ctx.fillRect(b.x + 12, b.y + 6, 3, 10);
    },

    drawTitleCard(ctx, vw, vh) {
      const L = this.level, k = this.titleT;
      const a = U.clamp(Math.min((2.6 - k) * 4, k * 2), 0, 1);
      ctx.globalAlpha = a;
      const y = vh * 0.36;
      ctx.fillStyle = 'rgba(8,4,16,0.6)'; ctx.fillRect(0, y - 30, vw, 58);
      UI.text(ctx, 'MUNDO ' + (L.world + 1) + ' · ' + L.pal.name.toUpperCase(), vw / 2, y - 10, 11, '#ffd86a', 'center', 'bold', 3);
      UI.text(ctx, L.def.id + '  ' + L.def.name, vw / 2, y + 14, 20, '#ffffff', 'center', 'bold', 4);
      ctx.globalAlpha = 1;
    },

    drawPopup(ctx, vw, vh, t) {
      const p = this.popup;
      const a = U.clamp(Math.min(p.t * 4, (4.2 - p.t) * 3), 0, 1);
      const w = Math.min(340, vw - 40), h = 70, x = vw / 2 - w / 2, y = 64 - (1 - U.easeOutBack(a)) * 30;
      ctx.globalAlpha = a;
      const g = ctx.createRadialGradient(vw / 2, y + h / 2, 10, vw / 2, y + h / 2, w * 0.7);
      g.addColorStop(0, 'rgba(255,220,120,0.35)'); g.addColorStop(1, 'rgba(255,220,120,0)');
      ctx.fillStyle = g; ctx.fillRect(x - 60, y - 40, w + 120, h + 80);
      UI.panel(ctx, x, y, w, h, 0.92);
      UI.text(ctx, 'NOVA HABILIDADE', vw / 2, y + 17, 9, '#c8c0e0', 'center');
      UI.text(ctx, '✦ ' + p.title + ' ✦', vw / 2, y + 38, 16, '#ffd86a', 'center', 'bold', 3);
      UI.text(ctx, p.desc, vw / 2, y + 57, 10, '#fff', 'center', 'normal');
      ctx.globalAlpha = 1;
    },

    /** Atalho de depuração (console): LRP.Game.unlockAll() libera todas as fases. */
    unlockAll() {
      for (const l of LRP.LEVELS) Save.levelRec(l.id).done = true;
      Object.keys(Save.data.abilities).forEach((k) => { Save.data.abilities[k] = true; });
      Save.data.started = true; Save.write();
    },
  });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => G.init());
  else G.init();
})();
