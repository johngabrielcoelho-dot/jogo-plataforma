/* ============================================================
 * ui.js — Interface: HUD, menus navegáveis (teclado, mouse,
 * toque e gamepad), telas de pausa/vitória/derrota, loja,
 * conquistas, configurações, créditos, história e controles
 * de toque. Todo botão exibido executa uma ação real.
 * ============================================================ */
(function () {
  'use strict';
  const LRP = window.LRP, U = LRP.U, Input = LRP.Input, Save = LRP.Save, Sound = LRP.Sound;
  const F = LRP.FONT;
  const GOLD = '#ffd86a';

  const UI = (LRP.UI = { toasts: [], focus: 0, items: [], scroll: 0 });

  /* ---------------- utilidades de desenho ---------------- */
  function text(ctx, s, x, y, size, color, align, weight, stroke) {
    ctx.font = (weight || 'bold') + ' ' + size + 'px ' + F;
    ctx.textAlign = align || 'left';
    if (stroke) { ctx.lineWidth = stroke; ctx.strokeStyle = 'rgba(0,0,0,0.75)'; ctx.lineJoin = 'round'; ctx.strokeText(s, x, y); }
    ctx.fillStyle = color || '#fff'; ctx.fillText(s, x, y);
  }
  function wrap(ctx, s, maxW) {
    const words = s.split(' '), lines = []; let line = '';
    for (const w of words) { const t = line ? line + ' ' + w : w; if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t; }
    if (line) lines.push(line);
    return lines;
  }
  function panel(ctx, x, y, w, h, alpha) {
    ctx.fillStyle = 'rgba(16,10,28,' + (alpha === undefined ? 0.86 : alpha) + ')';
    U.roundRect(ctx, x, y, w, h, 10); ctx.fill();
    ctx.strokeStyle = 'rgba(255,216,106,0.55)'; ctx.lineWidth = 1.5; ctx.stroke();
  }
  UI.text = text; UI.panel = panel; UI.wrap = wrap;

  UI.toast = function (title, desc) { this.toasts.push({ title, desc: desc || '', t: 3.6 }); };

  /* ---------------- sistema de menus ---------------- */
  UI.setItems = function (items) {
    this.items = items;
    if (this.focus >= items.length) this.focus = Math.max(0, items.length - 1);
    if (items[this.focus] && items[this.focus].disabled) this.focus = this.nextFocus(this.focus, 1);
  };
  UI.nextFocus = function (from, d) {
    const n = this.items.length; if (!n) return 0;
    let i = from;
    for (let k = 0; k < n; k++) { i = (i + d + n) % n; if (!this.items[i].disabled && !this.items[i].static) return i; }
    return from;
  };
  UI.activate = function (it, dir) {
    if (!it || it.disabled) { Sound.sfx('block'); return; }
    if (it.kind === 'slider') { it.set(U.clamp(Math.round((it.get() + (dir || 0.1)) * 10) / 10, 0, 1)); Sound.sfx('select'); return; }
    if (it.kind === 'toggle') { it.set(!it.get()); Sound.sfx('select'); return; }
    if (it.kind === 'choice') {
      const o = it.options, i = o.indexOf(it.get());
      it.set(o[(i + (dir && dir < 0 ? -1 : 1) + o.length) % o.length]); Sound.sfx('select'); return;
    }
    Sound.sfx('confirm');
    it.action && it.action();
  };
  UI.handleMenuInput = function (screen) {
    const I = Input;
    if (!this.items.length) return;
    if (I.pressed.up) { this.focus = this.nextFocus(this.focus, -1); Sound.sfx('select'); }
    if (I.pressed.down) { this.focus = this.nextFocus(this.focus, 1); Sound.sfx('select'); }
    const it = this.items[this.focus];
    if (it && (it.kind === 'slider' || it.kind === 'choice' || it.kind === 'toggle')) {
      if (I.pressed.left) this.activate(it, it.kind === 'slider' ? -0.1 : -1);
      if (I.pressed.right) this.activate(it, it.kind === 'slider' ? 0.1 : 1);
    }
    if (I.pressed.confirm && it && it.kind !== 'slider') this.activate(it, 1);
  };
  UI.hit = function (x, y) {
    for (let i = 0; i < this.items.length; i++) {
      const it = this.items[i];
      if (it.static) continue;
      if (x >= it.x && x <= it.x + it.w && y >= it.y && y <= it.y + it.h) return i;
    }
    return -1;
  };
  UI.pointerDown = function (x, y) {
    const i = this.hit(x, y);
    if (i < 0) return false;
    const it = this.items[i];
    this.focus = i;
    if (it.kind === 'slider') {
      const sx = it.x + it.w * 0.5, sw = it.w * 0.42;
      if (x >= sx) { it.set(U.clamp((x - sx) / sw, 0, 1)); Sound.sfx('select'); }
      else this.activate(it, -0.1);
      return true;
    }
    this.activate(it, 1);
    return true;
  };
  UI.pointerMove = function (x, y) {
    const i = this.hit(x, y);
    if (i >= 0 && i !== this.focus && !this.items[i].disabled) { this.focus = i; }
  };

  UI.drawItems = function (ctx, t) {
    this.items.forEach((it, i) => {
      if (it.custom) { it.custom(ctx, it, i === this.focus, t); return; }
      const f = i === this.focus && !it.disabled;
      const x = it.x, y = it.y, w = it.w, h = it.h;
      ctx.fillStyle = it.disabled ? 'rgba(40,36,50,0.7)' : f ? 'rgba(70,46,110,0.95)' : 'rgba(26,18,42,0.85)';
      U.roundRect(ctx, x, y, w, h, 7); ctx.fill();
      ctx.strokeStyle = f ? GOLD : 'rgba(255,255,255,0.18)'; ctx.lineWidth = f ? 2 : 1; ctx.stroke();
      const col = it.disabled ? '#77708a' : f ? '#fff6d0' : '#e8e0f8';
      const size = it.size || 13;
      if (it.kind === 'slider') {
        text(ctx, it.label, x + 12, y + h / 2 + 4.5, size, col, 'left');
        const sx = x + w * 0.5, sw = w * 0.42, v = it.get();
        ctx.fillStyle = 'rgba(255,255,255,0.15)'; U.roundRect(ctx, sx, y + h / 2 - 4, sw, 8, 4); ctx.fill();
        ctx.fillStyle = GOLD; U.roundRect(ctx, sx, y + h / 2 - 4, Math.max(8, sw * v), 8, 4); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(sx + sw * v, y + h / 2, 6, 0, 7); ctx.fill();
        text(ctx, Math.round(v * 100) + '%', x + w - 8, y + h / 2 + 4.5, 11, col, 'right');
      } else if (it.kind === 'toggle' || it.kind === 'choice') {
        text(ctx, it.label, x + 12, y + h / 2 + 4.5, size, col, 'left');
        const val = it.kind === 'toggle' ? (it.get() ? 'Ligado' : 'Desligado') : it.display ? it.display(it.get()) : it.get();
        text(ctx, '◀ ' + val + ' ▶', x + w - 12, y + h / 2 + 4.5, 12, f ? GOLD : '#c8c0e0', 'right');
      } else {
        text(ctx, it.label, x + (it.align === 'left' ? 14 : w / 2), y + h / 2 + 4.5, size, col, it.align || 'center');
        if (it.right) text(ctx, it.right, x + w - 12, y + h / 2 + 4.5, 11, it.rightColor || '#c8c0e0', 'right');
      }
      if (f && !it.noArrow) text(ctx, '▶', x - 14 + Math.sin(t * 8) * 2, y + h / 2 + 4.5, 11, GOLD, 'left');
    });
  };

  /* ---------------- HUD ---------------- */
  UI.drawHUD = function (ctx, L, vw, vh, t, game) {
    const p = L.player, S = LRP.Sprites;
    // corações
    const mh = Save.maxHearts();
    for (let i = 0; i < mh; i++) {
      const x = 18 + i * 20, y = 18;
      const full = i < p.hp;
      const lowPulse = p.hp === 1 && full ? 1 + Math.sin(t * 10) * 0.12 : 1;
      ctx.save(); ctx.translate(x, y); ctx.scale(lowPulse, lowPulse);
      S.drawHeart(ctx, 0, 0, 16, full ? '#ff3a4a' : 'rgba(40,20,30,0.7)');
      ctx.restore();
    }
    // energia
    const me = Save.maxEnergy(), bw = 70 + (me - 100) * 0.5;
    const ex = 10, ey = 32;
    ctx.fillStyle = 'rgba(0,0,0,0.55)'; U.roundRect(ctx, ex, ey, bw + 4, 9, 4); ctx.fill();
    const flash = L.energyFlash > 0 && Math.floor(t * 16) % 2;
    const eg = ctx.createLinearGradient(ex, 0, ex + bw, 0); eg.addColorStop(0, '#3ac8ff'); eg.addColorStop(1, '#b07aff');
    ctx.fillStyle = flash ? '#ff5050' : eg; U.roundRect(ctx, ex + 2, ey + 2, Math.max(2, bw * (p.energy / me)), 5, 3); ctx.fill();
    if (Save.data.abilities.special) { ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.fillRect(ex + 2 + bw * (34 / me), ey + 1, 1, 7); }
    text(ctx, 'ENERGIA', ex + bw + 8, ey + 8, 8, '#bfe8ff', 'left', 'bold', 2.5);
    // vidas
    ctx.fillStyle = '#f2c39b'; ctx.beginPath(); ctx.arc(18, 54, 6, 0, 7); ctx.fill();
    ctx.fillStyle = '#6b3b1f'; ctx.beginPath(); ctx.arc(18, 53, 6.5, Math.PI, 0); ctx.fill();
    text(ctx, '× ' + Save.data.lives, 28, 58, 11, '#fff', 'left', 'bold', 3);
    if (p.hasKey) { S.drawKey(ctx, 64, 54); }

    // indicador de fase + tempo
    text(ctx, L.def.id + '  ' + L.def.name, vw / 2, 18, 11, '#fff2c8', 'center', 'bold', 3);
    text(ctx, U.fmtTime(L.levelTime), vw / 2, 32, 10, '#d8d0f0', 'center', 'bold', 3);

    // moedas, gemas, pontuação
    const rx = vw - 14;
    S.drawCoin(ctx, rx - 70, 15, t, 0.8);
    text(ctx, String(L.coinsGot).padStart(3, '0'), rx - 60, 20, 12, '#ffe070', 'left', 'bold', 3);
    S.drawGem(ctx, rx - 70, 34, t, 0.6);
    text(ctx, L.gemsGot.length + '/' + L.totalGems, rx - 60, 38, 11, '#bff4ff', 'left', 'bold', 3);
    text(ctx, String(L.score).padStart(6, '0'), rx, 56, 11, '#ffffff', 'right', 'bold', 3);
    text(ctx, 'PONTOS', rx - 50, 56, 7, '#c8c0e0', 'right', 'bold', 2);

    // habilidades
    const ab = Save.data.abilities;
    const slots = [['doubleJump', 'PULO 2x'], ['special', 'AURORA'], ['dash', 'INVESTIDA'], ['lantern', 'LANTERNA']];
    const sy = 72;
    slots.forEach(([k, lab], i) => {
      const x = 10 + i * 46, on = ab[k];
      ctx.fillStyle = on ? 'rgba(40,90,150,0.8)' : 'rgba(20,16,30,0.6)';
      U.roundRect(ctx, x, sy - 9, 43, 14, 4); ctx.fill();
      if (on && k === 'special' && p.energy < 34) { ctx.fillStyle = 'rgba(255,60,60,0.35)'; U.roundRect(ctx, x, sy - 9, 43, 14, 4); ctx.fill(); }
      if (on && k === 'dash' && p.dashCd > 0) { ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(x, sy - 9, 43 * (p.dashCd / 0.55), 14); }
      text(ctx, on ? lab : '🔒', x + 21.5, sy + 1, on ? 7 : 7, on ? '#e8f6ff' : '#6a6480', 'center', 'bold');
    });

    // vento
    if (L.def.wind && L.windState !== 'calm') {
      text(ctx, L.windState === 'warn' ? '⚠ VENTO ' + (L.windDir < 0 ? '←' : '→') : 'VENTO ' + (L.windDir < 0 ? '← ← ←' : '→ → →'), vw / 2, 50, 11, '#ffd080', 'center', 'bold', 3);
    }
    // barra do chefe
    const b = L.boss;
    if (b && b.active && !b.dead) {
      const w = Math.min(320, vw - 80), x = vw / 2 - w / 2, y = game.touchEnabled() ? 104 : vh - 34;
      ctx.fillStyle = 'rgba(0,0,0,0.65)'; U.roundRect(ctx, x - 4, y - 14, w + 8, 28, 6); ctx.fill();
      const name = b.name + (b.formLabel ? ' — ' + b.formLabel : '') + (b.form !== undefined ? '  (' + (b.form + 1) + '/3)' : '');
      text(ctx, name, vw / 2, y - 3, 10, '#ffd0f0', 'center', 'bold', 3);
      ctx.fillStyle = '#2a0a1a'; ctx.fillRect(x, y + 2, w, 8);
      const g = ctx.createLinearGradient(x, 0, x + w, 0); g.addColorStop(0, '#ff3a6a'); g.addColorStop(1, '#ffb03a');
      ctx.fillStyle = g; ctx.fillRect(x, y + 2, w * Math.max(0, b.hp / b.maxHp), 8);
      if (b.vulnerable) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.strokeRect(x, y + 2, w, 8); text(ctx, 'VULNERÁVEL!', x + w, y - 3, 9, '#fff6a0', 'right', 'bold', 3); }
    }
    // faixas centrais
    L.banners.forEach((bn, i) => {
      const a = Math.min(1, bn.t * 3, (bn.max - bn.t) * 6 + 0.2);
      ctx.globalAlpha = U.clamp(a, 0, 1);
      const y = vh * 0.3 + i * 26;
      text(ctx, bn.text, vw / 2, y, bn.big ? 18 : 13, bn.big ? '#fff2a0' : '#ffffff', 'center', 'bold', 4);
      ctx.globalAlpha = 1;
    });
    if (Save.data.settings.fps) text(ctx, game.fps + ' FPS', vw - 8, vh - 8, 9, '#9f9', 'right', 'bold', 2);
  };

  /* ---------------- controles de toque ---------------- */
  UI.touchLayout = function (vw, vh) {
    const b = [];
    const bot = vh - 58;
    b.push({ id: 'left', x: 44, y: bot, r: 24, label: '◀' });
    b.push({ id: 'right', x: 112, y: bot, r: 24, label: '▶' });
    b.push({ id: 'up', x: 78, y: bot - 40, r: 20, label: '▲' });
    b.push({ id: 'down', x: 78, y: bot + 36, r: 15, label: '▼' });
    b.push({ id: 'jump', x: vw - 50, y: bot + 4, r: 28, label: 'PULO' });
    b.push({ id: 'attack', x: vw - 114, y: bot + 14, r: 22, label: 'ATQ' });
    b.push({ id: 'special', x: vw - 104, y: bot - 44, r: 18, label: 'ESP' });
    b.push({ id: 'dash', x: vw - 46, y: bot - 56, r: 18, label: 'INV' });
    b.push({ id: 'run', x: vw - 170, y: bot + 22, r: 18, label: 'CORRER' });
    return b;
  };
  UI.drawTouch = function (ctx, buttons) {
    for (const b of buttons) {
      const on = Input.down[b.id];
      ctx.fillStyle = on ? 'rgba(255,216,106,0.45)' : 'rgba(255,255,255,0.14)';
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, 7); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 1.5; ctx.stroke();
      text(ctx, b.label, b.x, b.y + 4, b.label.length > 2 ? 8 : 12, 'rgba(255,255,255,0.85)', 'center');
    }
  };
  UI.pauseButton = function (vw) { return { x: vw - 30, y: 70, w: 22, h: 22 }; };

  /* ---------------- notificações ---------------- */
  UI.drawToasts = function (ctx, vw, vh, dt) {
    let y = 74;
    for (const ts of this.toasts) {
      ts.t -= dt;
      const a = U.clamp(Math.min(ts.t * 2, (3.6 - ts.t) * 4), 0, 1);
      const w = 220, x = vw - w - 10 + (1 - a) * 60;
      ctx.globalAlpha = a;
      panel(ctx, x, y, w, 40, 0.92);
      text(ctx, '🏆 ' + ts.title, x + 10, y + 16, 11, GOLD, 'left');
      text(ctx, ts.desc, x + 10, y + 31, 9, '#e0d8f0', 'left', 'normal');
      ctx.globalAlpha = 1;
      y += 46;
    }
    this.toasts = this.toasts.filter((x) => x.t > 0);
  };

  /* ---------------- fundo animado dos menus ---------------- */
  UI.drawMenuBackground = function (ctx, vw, vh, t, world) {
    LRP.Art.prepareWorld(world || 0);
    LRP.Art.drawBackground(ctx, t * 30, 150, vw, vh, t);
    LRP.Art.updateAmbient(1 / 60, vw, vh, 0.5, 0);
    LRP.Art.drawAmbient(ctx, t);
    const g = ctx.createLinearGradient(0, 0, 0, vh);
    g.addColorStop(0, 'rgba(10,5,25,0.15)'); g.addColorStop(1, 'rgba(10,5,25,0.65)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, vw, vh);
  };
  UI.drawTitle = function (ctx, vw, y, t, scale) {
    const s = scale || 1;
    ctx.save(); ctx.translate(vw / 2, y); ctx.scale(s, s);
    const gl = ctx.createRadialGradient(0, -6, 4, 0, -6, 150);
    gl.addColorStop(0, 'rgba(255,170,255,0.35)'); gl.addColorStop(1, 'rgba(255,170,255,0)');
    ctx.fillStyle = gl; ctx.save(); ctx.scale(1.4, 0.55); ctx.beginPath(); ctx.arc(0, -10, 150, 0, 7); ctx.fill(); ctx.restore();
    text(ctx, 'LENDAS DO', 0, -22, 15, '#ffe9b0', 'center', 'bold', 4);
    ctx.font = 'bold 38px ' + F; ctx.textAlign = 'center';
    ctx.lineWidth = 7; ctx.strokeStyle = '#2a0e3a'; ctx.lineJoin = 'round'; ctx.strokeText('REINO PERDIDO', 0, 16);
    const g = ctx.createLinearGradient(0, -14, 0, 18); g.addColorStop(0, '#fff6c0'); g.addColorStop(0.5, '#ffc84a'); g.addColorStop(1, '#e07a1a');
    ctx.fillStyle = g; ctx.fillText('REINO PERDIDO', 0, 16);
    ctx.fillStyle = '#ff9af0';
    const cy = -44 + Math.sin(t * 2) * 3;
    ctx.beginPath(); ctx.moveTo(0, cy - 12); ctx.lineTo(8, cy); ctx.lineTo(0, cy + 12); ctx.lineTo(-8, cy); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffe8ff'; ctx.fillRect(-1, cy - 8, 2, 10);
    ctx.restore();
  };

  /* ========================================================== */
  /* Telas                                                      */
  /* ========================================================== */
  const SHOP = [
    { id: 'heart', name: 'Coração Extra', desc: '+1 coração de vida máxima', costs: [150, 300, 500], level: () => Save.data.upgrades.heart, buy: () => { Save.data.upgrades.heart++; } },
    { id: 'energy', name: 'Reserva de Energia', desc: '+25 de energia máxima', costs: [120, 260], level: () => Save.data.upgrades.energy, buy: () => { Save.data.upgrades.energy++; } },
    { id: 'blade', name: 'Lâmina Afiada', desc: 'Espada causa +1 de dano (requer 3 gemas)', costs: [400], gems: 3, level: () => Save.data.upgrades.blade, buy: () => { Save.data.upgrades.blade++; } },
    { id: 'life', name: 'Vida Extra', desc: '+1 vida (máx. 99)', costs: [100], repeat: true, level: () => 0, buy: () => { Save.data.lives = Math.min(99, Save.data.lives + 1); } },
  ];
  LRP.SHOP = SHOP;

  const STORY = [
    'Há eras, o Cristal da Aurora iluminava o Reino de Valéria, mantendo as trevas adormecidas sob as montanhas.',
    'Até que o Rei do Caos o despedaçou em cinco fragmentos e os entregou a guardiões corrompidos, espalhados pelos cinco reinos.',
    'Arion, jovem aprendiz da Ordem da Aurora, viu sua vila mergulhar na escuridão. Com a espada de seu mestre e um coração destemido, ele parte em jornada.',
    'Atravesse florestas, desertos, montanhas e trevas. Derrote os guardiões, recupere os fragmentos e restaure a Aurora. A lenda começa agora!',
  ];
  const ENDING = [
    'O Rei do Caos tomba, e o último fragmento brilha nas mãos de Arion.',
    'Unidos, os cinco fragmentos voltam a formar o Cristal da Aurora. Uma luz dourada varre o castelo e devolve as cores a todo o reino.',
    'Nas tavernas de Valéria, os bardos já cantam uma nova lenda: a do jovem que trouxe a luz de volta ao Reino Perdido.',
  ];

  UI.screens = {
    /* ----- tela inicial (desbloqueia o áudio) ----- */
    boot: {
      items() { return []; },
      update(dt, G) { if (Input.anyPressed) { Sound.init(); G.go('menu'); } },
      draw(ctx, vw, vh, t) {
        UI.drawMenuBackground(ctx, vw, vh, t, 0);
        UI.drawTitle(ctx, vw, vh * 0.38, t, 1.1);
        const a = 0.5 + 0.5 * Math.sin(t * 4);
        ctx.globalAlpha = a;
        text(ctx, Input.touchSeen ? 'Toque para começar' : 'Clique ou pressione qualquer tecla para começar', vw / 2, vh * 0.68, 14, '#ffffff', 'center', 'bold', 4);
        ctx.globalAlpha = 1;
        text(ctx, '♪ O som será ativado ao iniciar', vw / 2, vh * 0.68 + 22, 10, '#d8d0f0', 'center', 'normal', 3);
        if (!Save.Store.ok) text(ctx, 'Aviso: armazenamento local indisponível — o progresso durará só esta sessão.', vw / 2, vh - 14, 9, '#ffb080', 'center', 'normal', 2);
      },
    },

    /* ----- menu principal ----- */
    menu: {
      enter() { UI.focus = 0; Sound.playMusic('menu'); },
      items(vw, vh, G) {
        const list = [
          ['Jogar (Novo Jogo)', () => G.newGameFlow()],
        ];
        if (Save.hasProgress()) list.push(['Continuar', () => G.continueGame()]);
        list.push(
          ['Seleção de Mundos', () => G.go('worlds')],
          ['Loja da Forja', () => G.go('shop', { from: 'menu' })],
          ['Conquistas', () => G.go('achievements')],
          ['Configurações', () => G.go('settings', { from: 'menu' })],
          ['Créditos', () => G.go('credits')],
        );
        const w = 200, h = 24, gap = 28;
        const y0 = Math.max(120, vh / 2 - (list.length * gap) / 2 + 40);
        return list.map(([label, action], i) => ({ label, action, x: vw / 2 - w / 2, y: y0 + i * gap, w, h }));
      },
      draw(ctx, vw, vh, t) {
        UI.drawMenuBackground(ctx, vw, vh, t, 0);
        UI.drawTitle(ctx, vw, 64, t, 1);
        const hero = { x: vw / 2 - 160, y: vh - 90, w: 20, h: 40, dir: 1, vx: 0, vy: 0, anim: { t, phase: 0, land: 0, spinT: 0, spin: 0, climb: 0 }, attackT: 0, castT: 0, invuln: 0, flashT: 0, visualState: () => 'idle' };
        if (vw > 520) { ctx.save(); ctx.translate(-40, -10); ctx.scale(1, 1); LRP.Sprites.drawHero(ctx, hero, t, { state: 'idle' }); ctx.restore(); }
        UI.drawItems(ctx, t);
        if (Save.hasProgress()) {
          text(ctx, '🪙 ' + Save.data.coins + '   💎 ' + Save.totalGems() + '   ❤ ' + Save.data.lives + ' vidas', vw / 2, vh - 10, 10, '#e8e0f8', 'center', 'bold', 3);
        }
        text(ctx, 'v1.0', 8, vh - 8, 8, 'rgba(255,255,255,0.5)', 'left', 'normal');
      },
    },

    /* ----- história ----- */
    story: {
      noMenuKeys: true,
      enter(arg) { this.finished = false; this.i = 0; this.t = 0; this.lines = arg && arg.ending ? ENDING : STORY; this.ending = !!(arg && arg.ending); this.done = arg && arg.done; Sound.playMusic(this.ending ? 'ending' : 'menu'); },
      items(vw, vh, G) {
        return [{ label: 'Pular ▶▶', x: vw - 110, y: vh - 34, w: 96, h: 22, size: 11, noArrow: true, action: () => this.finish(G) }];
      },
      update(dt, G) {
        this.t += dt;
        if ((Input.pressed.confirm || Input.pressed.jump || Input.pressed.attack) && this.t > 0.4) this.advance(G);
        if (Input.pressed.back) this.finish(G);
      },
      advance(G) { this.i++; this.t = 0; Sound.sfx('select'); if (this.i >= this.lines.length) this.finish(G); },
      finish(G) { if (this.finished) return; this.finished = true; if (this.done) this.done(); else G.go('menu'); },
      pointer(G, x, y) { if (!UI.pointerDown(x, y)) this.advance(G); },
      draw(ctx, vw, vh, t) {
        UI.drawMenuBackground(ctx, vw, vh, t, this.ending ? 4 : 3);
        ctx.fillStyle = 'rgba(5,2,12,0.55)'; ctx.fillRect(0, 0, vw, vh);
        const line = this.lines[Math.min(this.i, this.lines.length - 1)] || '';
        const k = Math.min(1, this.t * 1.5);
        ctx.globalAlpha = k;
        ctx.font = '15px ' + F;
        const lines = wrap(ctx, line, Math.min(460, vw - 60));
        lines.forEach((l, j) => text(ctx, l, vw / 2, vh / 2 - (lines.length * 22) / 2 + j * 22 + 10, 15, '#fff6dc', 'center', 'normal', 3));
        ctx.globalAlpha = 1;
        text(ctx, this.ending ? 'FIM' : 'PRÓLOGO', vw / 2, 50, 13, GOLD, 'center', 'bold', 3);
        for (let j = 0; j < this.lines.length; j++) { ctx.fillStyle = j === this.i ? GOLD : 'rgba(255,255,255,0.3)'; ctx.beginPath(); ctx.arc(vw / 2 + (j - (this.lines.length - 1) / 2) * 14, vh - 50, 3.5, 0, 7); ctx.fill(); }
        text(ctx, 'Enter / Espaço / toque para continuar', vw / 2, vh - 20, 10, '#c8c0e0', 'center', 'normal', 2);
        UI.drawItems(ctx, t);
      },
    },

    /* ----- seleção de mundos e fases ----- */
    worlds: {
      enter() { const cur = LRP.getLevel(Save.continueLevelId()); this.world = cur ? cur.world : 0; UI.focus = 0; Sound.playMusic('menu'); },
      items(vw, vh, G) {
        const items = [];
        const levels = LRP.LEVELS.filter((l) => l.world === this.world);
        const w = Math.min(420, vw - 40), x = vw / 2 - w / 2;
        const unlockedWorld = Save.worldUnlocked(this.world);
        levels.forEach((l, i) => {
          const rec = Save.data.levels[l.id];
          const unlocked = Save.isUnlocked(l.id);
          let right = unlocked ? (rec && rec.done ? (rec.grade ? 'Rank ' + rec.grade + '  ·  ' : '') + rec.best + ' pts  ·  ' + U.fmtTime(rec.time) + (rec.gems && rec.gems.length ? '  ·  ' + rec.gems.length + '💎' : '') + (rec.chest ? ' ·  baú ✓' : '') : 'Nova!') : '🔒 Bloqueada';
          items.push({
            label: l.id + '  ' + l.name + (l.boss ? '  — CHEFE' : ''), align: 'left', right, rightColor: rec && rec.done ? '#bff4ff' : unlocked ? '#9aff9a' : '#8a84a0',
            x, y: 150 + i * 30, w, h: 25, size: 12, disabled: !unlocked || !unlockedWorld,
            action: () => G.startLevel(l.id),
          });
        });
        items.push({ label: 'Loja da Forja', x: vw / 2 - 150, y: vh - 38, w: 140, h: 24, action: () => G.go('shop', { from: 'worlds' }) });
        items.push({ label: 'Voltar', x: vw / 2 + 10, y: vh - 38, w: 140, h: 24, action: () => G.go('menu') });
        // cartões dos mundos (clicáveis)
        const cw = Math.min(96, (vw - 40) / 5 - 6);
        LRP.WORLDS.forEach((wd, i) => {
          items.push({
            static: false, noArrow: true, x: vw / 2 + (i - 2) * (cw + 6) - cw / 2, y: 48, w: cw, h: 62, world: i,
            action: () => { this.world = i; UI.focus = 0; },
            custom: (ctx, it, f, t) => this.drawCard(ctx, it, i, t),
          });
        });
        return items;
      },
      update(dt, G) {
        if (Input.pressed.left) { this.world = (this.world + 4) % 5; UI.focus = 0; Sound.sfx('select'); }
        if (Input.pressed.right) { this.world = (this.world + 1) % 5; UI.focus = 0; Sound.sfx('select'); }
        if (Input.pressed.back) { Sound.sfx('back'); G.go('menu'); }
      },
      drawCard(ctx, it, i, t) {
        const wd = LRP.WORLDS[i], sel = i === this.world, un = Save.worldUnlocked(i);
        const g = ctx.createLinearGradient(0, it.y, 0, it.y + it.h);
        g.addColorStop(0, wd.sky[0]); g.addColorStop(1, wd.mid);
        ctx.fillStyle = g; U.roundRect(ctx, it.x, it.y, it.w, it.h, 8); ctx.fill();
        ctx.fillStyle = wd.near; ctx.beginPath(); ctx.moveTo(it.x, it.y + it.h - 6);
        for (let k = 0; k <= 6; k++) ctx.lineTo(it.x + (it.w * k) / 6, it.y + it.h - 14 - Math.sin(k * 1.7 + i) * 6);
        ctx.lineTo(it.x + it.w, it.y + it.h); ctx.lineTo(it.x, it.y + it.h); ctx.closePath(); ctx.fill();
        if (!un) { ctx.fillStyle = 'rgba(0,0,0,0.6)'; U.roundRect(ctx, it.x, it.y, it.w, it.h, 8); ctx.fill(); text(ctx, '🔒', it.x + it.w / 2, it.y + it.h / 2 + 6, 18, '#fff', 'center'); }
        ctx.strokeStyle = sel ? GOLD : 'rgba(255,255,255,0.25)'; ctx.lineWidth = sel ? 2.5 : 1; U.roundRect(ctx, it.x, it.y, it.w, it.h, 8); ctx.stroke();
        text(ctx, 'Mundo ' + (i + 1), it.x + it.w / 2, it.y + 14, 9, '#fff', 'center', 'bold', 3);
      },
      draw(ctx, vw, vh, t) {
        UI.drawMenuBackground(ctx, vw, vh, t, this.world);
        text(ctx, 'SELEÇÃO DE MUNDOS', vw / 2, 30, 16, GOLD, 'center', 'bold', 4);
        const wd = LRP.WORLDS[this.world];
        text(ctx, '◀  ' + wd.name + '  ▶', vw / 2, 128, 14, '#fff', 'center', 'bold', 4);
        ctx.font = '10px ' + F;
        text(ctx, wd.blurb, vw / 2, 142, 9.5, '#e8e0f8', 'center', 'normal', 3);
        UI.drawItems(ctx, t);
        if (!Save.worldUnlocked(this.world)) text(ctx, 'Derrote o chefe do mundo anterior para desbloquear.', vw / 2, vh - 52, 10, '#ffb080', 'center', 'bold', 3);
        text(ctx, '🪙 ' + Save.data.coins + '   💎 ' + Save.totalGems() + '   ❤ ' + Save.data.lives, vw - 12, 20, 10, '#fff', 'right', 'bold', 3);
      },
    },

    /* ----- loja ----- */
    shop: {
      enter(arg) { this.from = (arg && arg.from) || 'menu'; this.msg = ''; this.msgT = 0; UI.focus = 0; },
      items(vw, vh, G) {
        const w = Math.min(440, vw - 40), x = vw / 2 - w / 2;
        const items = SHOP.map((s, i) => {
          const lv = s.level(), max = s.costs.length;
          const maxed = !s.repeat && lv >= max;
          const cost = maxed ? 0 : s.costs[Math.min(lv, max - 1)];
          return {
            label: s.name + (s.repeat ? '' : '  [' + lv + '/' + max + ']'), align: 'left',
            right: maxed ? 'MÁXIMO' : cost + ' 🪙' + (s.gems ? ' · ' + s.gems + ' 💎' : ''),
            rightColor: maxed ? '#9aff9a' : Save.data.coins >= cost ? '#ffe070' : '#ff8a8a',
            x, y: 92 + i * 44, w, h: 30, size: 13, disabled: maxed, desc: s.desc,
            action: () => this.buy(s, cost),
          };
        });
        items.push({ label: 'Voltar', x: vw / 2 - 70, y: vh - 40, w: 140, h: 24, action: () => G.go(this.from === 'worlds' ? 'worlds' : 'menu') });
        return items;
      },
      buy(s, cost) {
        if (s.id === 'life' && Save.data.lives >= 99) { this.say('Você já tem o máximo de vidas.'); return; }
        if (s.gems && Save.totalGems() < s.gems) { this.say('Requer ' + s.gems + ' gemas encontradas.'); Sound.sfx('block'); return; }
        if (Save.data.coins < cost) { this.say('Moedas insuficientes!'); Sound.sfx('block'); return; }
        Save.data.coins -= cost; s.buy(); Save.data.stats.purchases++;
        Save.write(); Save.unlock('shop');
        Sound.sfx('powerup'); this.say('Compra realizada: ' + s.name + '!');
      },
      say(m) { this.msg = m; this.msgT = 2.2; },
      update(dt, G) { this.msgT -= dt; if (Input.pressed.back) { Sound.sfx('back'); G.go(this.from === 'worlds' ? 'worlds' : 'menu'); } },
      draw(ctx, vw, vh, t) {
        UI.drawMenuBackground(ctx, vw, vh, t, 4);
        text(ctx, 'LOJA DA FORJA', vw / 2, 34, 17, GOLD, 'center', 'bold', 4);
        text(ctx, 'O ferreiro Brom transforma moedas em poder.', vw / 2, 52, 10, '#e8e0f8', 'center', 'normal', 3);
        text(ctx, 'Sua bolsa:  🪙 ' + Save.data.coins + '    💎 ' + Save.totalGems() + ' gemas    ❤ ' + Save.data.lives + ' vidas', vw / 2, 74, 11, '#fff', 'center', 'bold', 3);
        UI.drawItems(ctx, t);
        UI.items.forEach((it) => { if (it.desc) text(ctx, it.desc, it.x + 14, it.y + it.h + 10, 9, '#c8c0e0', 'left', 'normal', 2); });
        if (this.msgT > 0) text(ctx, this.msg, vw / 2, vh - 52, 12, '#fff6a0', 'center', 'bold', 3);
      },
    },

    /* ----- conquistas ----- */
    achievements: {
      enter() { UI.focus = 0; },
      items(vw, vh, G) { return [{ label: 'Voltar', x: vw / 2 - 70, y: vh - 34, w: 140, h: 24, action: () => G.go('menu') }]; },
      update(dt, G) { if (Input.pressed.back) { Sound.sfx('back'); G.go('menu'); } },
      draw(ctx, vw, vh, t) {
        UI.drawMenuBackground(ctx, vw, vh, t, 2);
        const got = Save.ACH.filter((a) => Save.data.achievements[a.id]).length;
        text(ctx, 'CONQUISTAS  ' + got + '/' + Save.ACH.length, vw / 2, 30, 16, GOLD, 'center', 'bold', 4);
        const cols = vw > 560 ? 2 : 1, cw = Math.min(260, (vw - 40) / cols - 8);
        const rows = Math.ceil(Save.ACH.length / cols), rh = Math.min(38, (vh - 100) / rows);
        Save.ACH.forEach((a, i) => {
          const c = i % cols, r = Math.floor(i / cols);
          const x = vw / 2 - (cols * (cw + 8)) / 2 + c * (cw + 8), y = 44 + r * rh;
          const on = !!Save.data.achievements[a.id];
          ctx.fillStyle = on ? 'rgba(70,50,20,0.85)' : 'rgba(20,16,30,0.75)'; U.roundRect(ctx, x, y, cw, rh - 4, 6); ctx.fill();
          ctx.strokeStyle = on ? GOLD : 'rgba(255,255,255,0.15)'; ctx.lineWidth = 1; ctx.stroke();
          text(ctx, on ? '🏆' : '🔒', x + 14, y + rh / 2 + 2, 13, '#fff', 'center', 'normal');
          text(ctx, a.name, x + 28, y + rh / 2 - 3, 11, on ? GOLD : '#a8a0c0', 'left');
          text(ctx, a.desc, x + 28, y + rh / 2 + 9, 8.5, on ? '#f0e8d8' : '#7a7490', 'left', 'normal');
        });
        UI.drawItems(ctx, t);
      },
    },

    /* ----- configurações ----- */
    settings: {
      enter(arg) { this.from = (arg && arg.from) || 'menu'; UI.focus = 0; },
      leave(G) { Save.write(); if (this.from === 'pause') G.go('pause', { keep: true }); else G.go('menu'); },
      items(vw, vh, G) {
        const s = Save.data.settings, w = Math.min(360, vw - 40), x = vw / 2 - w / 2, h = 24, gap = 29;
        const list = [
          { kind: 'slider', label: 'Música', get: () => s.music, set: (v) => { s.music = v; Sound.setVolumes(s.music, s.sfx); } },
          { kind: 'slider', label: 'Efeitos sonoros', get: () => s.sfx, set: (v) => { s.sfx = v; Sound.setVolumes(s.music, s.sfx); Sound.sfx('coin'); } },
          { kind: 'toggle', label: 'Tremor de tela', get: () => s.shake, set: (v) => { s.shake = v; } },
          { kind: 'choice', label: 'Controles de toque', options: ['auto', 'on', 'off'], display: (v) => ({ auto: 'Automático', on: 'Sempre', off: 'Nunca' }[v]), get: () => s.touch, set: (v) => { s.touch = v; } },
          { kind: 'toggle', label: 'Mostrar FPS', get: () => s.fps, set: (v) => { s.fps = v; } },
          { label: 'Ver controles', action: () => G.go('controls', { from: this.from }) },
        ];
        if (this.from !== 'pause') list.push({ label: 'Apagar todo o progresso', action: () => G.confirm('Apagar TODO o progresso salvo? Esta ação não pode ser desfeita.', () => { Save.wipe(); G.go('menu'); UI.toast('Progresso apagado', 'Um novo começo aguarda.'); }, () => G.go('settings', { from: this.from })) });
        list.push({ label: 'Voltar', action: () => this.leave(G) });
        const y0 = 62;
        return list.map((it, i) => Object.assign(it, { x, y: y0 + i * gap, w, h }));
      },
      update(dt, G) { if (Input.pressed.back) { Sound.sfx('back'); this.leave(G); } },
      draw(ctx, vw, vh, t, G) {
        if (this.from === 'pause' && G.level) { G.drawLevel(ctx, t); ctx.fillStyle = 'rgba(5,2,12,0.7)'; ctx.fillRect(0, 0, vw, vh); }
        else UI.drawMenuBackground(ctx, vw, vh, t, 1);
        text(ctx, 'CONFIGURAÇÕES', vw / 2, 38, 17, GOLD, 'center', 'bold', 4);
        UI.drawItems(ctx, t);
        text(ctx, '← → ajustam valores · Enter confirma · Esc volta', vw / 2, vh - 12, 9, '#c8c0e0', 'center', 'normal', 2);
      },
    },

    /* ----- controles ----- */
    controls: {
      enter(arg) { this.from = (arg && arg.from) || 'menu'; UI.focus = 0; },
      items(vw, vh, G) { return [{ label: 'Voltar', x: vw / 2 - 70, y: vh - 34, w: 140, h: 24, action: () => G.go('settings', { from: this.from }) }]; },
      update(dt, G) { if (Input.pressed.back) { Sound.sfx('back'); G.go('settings', { from: this.from }); } },
      draw(ctx, vw, vh, t, G) {
        if (this.from === 'pause' && G.level) { G.drawLevel(ctx, t); ctx.fillStyle = 'rgba(5,2,12,0.75)'; ctx.fillRect(0, 0, vw, vh); }
        else UI.drawMenuBackground(ctx, vw, vh, t, 1);
        text(ctx, 'CONTROLES', vw / 2, 34, 17, GOLD, 'center', 'bold', 4);
        const rows = [
          ['Andar', '← → / A D'], ['Correr', 'segure Shift'], ['Pular / pulo duplo', 'Espaço / Z / ↑ / W'], ['Escalar cipós', '↑ ↓ perto do cipó'],
          ['Descer de plataforma', '↓ + Pular'], ['Carrinho (deslizar)', '↓ correndo'], ['Atacar', 'X / J'], ['Lâmina de Aurora', 'C / K'],
          ['Investida', 'V / L'], ['Pausar', 'Esc / P'], ['Gamepad', 'A pula · X ataca · Y especial · B investida · LB/RB corre'],
        ];
        const w = Math.min(460, vw - 30), x = vw / 2 - w / 2;
        panel(ctx, x, 46, w, rows.length * 21 + 14);
        rows.forEach((r, i) => { text(ctx, r[0], x + 14, 66 + i * 21, 11, '#fff2c8', 'left'); text(ctx, r[1], x + w - 14, 66 + i * 21, 10.5, '#d8d0f0', 'right', 'normal'); });
        text(ctx, 'Toque: botões na tela (ative em Configurações > Controles de toque).', vw / 2, 66 + rows.length * 21 + 14, 9, '#c8c0e0', 'center', 'normal', 2);
        UI.drawItems(ctx, t);
      },
    },

    /* ----- créditos ----- */
    credits: {
      enter(arg) { this.t = 0; this.after = arg && arg.after; UI.focus = 0; },
      items(vw, vh, G) { return [{ label: 'Voltar', x: vw / 2 - 70, y: vh - 34, w: 140, h: 24, action: () => this.leave(G) }]; },
      leave(G) { G.go('menu'); },
      update(dt, G) { this.t += dt; if (Input.pressed.back) { Sound.sfx('back'); this.leave(G); } },
      draw(ctx, vw, vh, t) {
        UI.drawMenuBackground(ctx, vw, vh, t, 0);
        ctx.fillStyle = 'rgba(5,2,12,0.5)'; ctx.fillRect(0, 0, vw, vh);
        const lines = [
          ['LENDAS DO REINO PERDIDO', 16, GOLD], ['', 8], ['Um jogo de plataforma 2D para navegador', 11, '#fff'], ['', 10],
          ['Programação, game design e física', 10, '#c8c0e0'], ['Equipe Lendas — desenvolvido com Claude', 12, '#fff'], ['', 6],
          ['Arte vetorial e animação procedural em Canvas', 10, '#c8c0e0'], ['Cenários, personagens e efeitos gerados em código', 12, '#fff'], ['', 6],
          ['Trilha sonora e efeitos', 10, '#c8c0e0'], ['Sintetizados em tempo real com Web Audio API', 12, '#fff'], ['', 6],
          ['Tecnologia', 10, '#c8c0e0'], ['HTML5 Canvas 2D · JavaScript puro · sem bibliotecas externas', 12, '#fff'], ['', 12],
          ['Obrigado por jogar!', 14, '#ff9af0'],
        ];
        const total = lines.length * 17;
        let y = vh - 40 - ((this.t * 22) % (total + vh - 40));
        y = Math.max(y, 40 - total + vh * 0.5);
        for (const [s, size, c] of lines) { if (s) text(ctx, s, vw / 2, y, size, c, 'center', 'bold', 3); y += 17; }
        UI.drawItems(ctx, t);
      },
    },

    /* ----- confirmação ----- */
    confirm: {
      overlayOf: null,
      enter(arg) { this.arg = arg; UI.focus = 1; },
      items(vw, vh) {
        return [
          { label: 'Sim', x: vw / 2 - 130, y: vh / 2 + 22, w: 120, h: 26, action: () => this.arg.yes() },
          { label: 'Não', x: vw / 2 + 10, y: vh / 2 + 22, w: 120, h: 26, action: () => this.arg.no() },
        ];
      },
      update() { if (Input.pressed.back) { Sound.sfx('back'); this.arg.no(); } },
      draw(ctx, vw, vh, t) {
        UI.drawMenuBackground(ctx, vw, vh, t, 3);
        const w = Math.min(380, vw - 30);
        panel(ctx, vw / 2 - w / 2, vh / 2 - 70, w, 130);
        ctx.font = '12px ' + F;
        const lines = wrap(ctx, this.arg.text, w - 40);
        lines.forEach((l, i) => text(ctx, l, vw / 2, vh / 2 - 38 + i * 17, 12, '#fff', 'center', 'normal'));
        UI.drawItems(ctx, t);
      },
    },

    /* ----- pausa ----- */
    pause: {
      enter() { UI.focus = 0; },
      items(vw, vh, G) {
        const list = [
          ['Continuar', () => G.resume()],
          ['Reiniciar Fase', () => G.restartLevel()],
          ['Configurações', () => G.go('settings', { from: 'pause' })],
          ['Voltar ao Menu Principal', () => G.quitToMenu()],
        ];
        const w = 220;
        return list.map(([label, action], i) => ({ label, action, x: vw / 2 - w / 2, y: vh / 2 - 40 + i * 32, w, h: 26 }));
      },
      update(dt, G) { if (Input.pressed.pause || Input.pressed.back) G.resume(); },
      draw(ctx, vw, vh, t, G) {
        G.drawLevel(ctx, t);
        ctx.fillStyle = 'rgba(5,2,12,0.62)'; ctx.fillRect(0, 0, vw, vh);
        text(ctx, 'PAUSA', vw / 2, vh / 2 - 66, 22, GOLD, 'center', 'bold', 4);
        const L = G.level;
        if (L) text(ctx, L.def.id + ' ' + L.def.name + '  ·  ' + U.fmtTime(L.levelTime) + '  ·  ' + L.coinsGot + ' moedas', vw / 2, vh / 2 - 50, 10, '#e8e0f8', 'center', 'normal', 3);
        UI.drawItems(ctx, t);
      },
    },

    /* ----- vitória (resultado da fase) ----- */
    complete: {
      inputDelay: 0.8,
      enter(res) { this.res = res; this.t = 0; UI.focus = 0; Sound.playMusic('menu'); },
      items(vw, vh, G) {
        const last = this.res.id === '5-2';
        const list = [
          [last ? 'Ver o final' : 'Próxima Fase', () => G.nextLevel()],
          ['Repetir Fase', () => G.startLevel(this.res.id)],
          ['Seleção de Mundos', () => G.go('worlds')],
          ['Menu Principal', () => G.go('menu')],
        ];
        const w = 160, total = list.length * (w + 8) - 8;
        if (vw < 700) return list.map(([label, action], i) => ({ label, action, size: 11, x: vw / 2 - 170 + (i % 2) * 175, y: vh - 66 + Math.floor(i / 2) * 30, w: 165, h: 25 }));
        return list.map(([label, action], i) => ({ label, action, size: 11, x: vw / 2 - total / 2 + i * (w + 8), y: vh - 40, w, h: 26 }));
      },
      update(dt) { this.t += dt; },
      draw(ctx, vw, vh, t, G) {
        G.drawLevel(ctx, t);
        ctx.fillStyle = 'rgba(5,2,12,0.72)'; ctx.fillRect(0, 0, vw, vh);
        const r = this.res, rec = Save.data.levels[r.id];
        text(ctx, 'FASE CONCLUÍDA!', vw / 2, 34, 20, GOLD, 'center', 'bold', 4);
        text(ctx, r.id + '  ' + r.name, vw / 2, 52, 11, '#fff', 'center', 'normal', 3);
        const w = Math.min(330, vw - 130), x = Math.max(10, vw / 2 - w / 2 - 50), y0 = 66;
        panel(ctx, x, y0, w, 196);
        const rows = [
          ['Moedas', r.coins + ' / ' + r.coinsTotal],
          ['Inimigos derrotados', String(r.kills)],
          ['Gemas raras', r.gems.length + ' / ' + r.gemsTotal],
          ['Baú secreto', r.hasChest ? (r.chest ? 'Aberto ✓' : 'Não encontrado') : '—'],
          ['Pontos na fase', String(r.score)],
          ['Bônus de tempo', '+' + r.timeBonus],
          ['Sem dano', r.noDmg ? '+' + r.noDmg : '—'],
          ['Tempo', U.fmtTime(r.time) + (rec && Math.abs(rec.time - r.time) < 0.001 ? '  ★ recorde' : '')],
        ];
        rows.forEach((row, i) => {
          const a = U.clamp((this.t - i * 0.12) * 4, 0, 1);
          ctx.globalAlpha = a;
          text(ctx, row[0], x + 14, y0 + 22 + i * 19, 11, '#d8d0f0', 'left', 'normal');
          text(ctx, row[1], x + w - 14, y0 + 22 + i * 19, 11, '#fff', 'right');
        });
        ctx.globalAlpha = U.clamp((this.t - 1.0) * 3, 0, 1);
        text(ctx, 'TOTAL', x + 14, y0 + 186, 14, GOLD, 'left');
        text(ctx, String(Math.round(r.total * Math.min(1, Math.max(0, this.t - 1.0) * 1.5))), x + w - 14, y0 + 186, 14, GOLD, 'right');
        ctx.globalAlpha = 1;
        // classificação
        const gk = U.clamp((this.t - 1.6) * 2.5, 0, 1);
        if (gk > 0) {
          const gx = x + w + (vw - x - w) / 2, gy = y0 + 100, gs = Math.min(1, (vw - x - w) / 100);
          const col = { S: '#ffd84a', A: '#7af0ff', B: '#9aff9a', C: '#d8d0f0' }[r.grade];
          ctx.save(); ctx.translate(gx, gy); ctx.scale(U.easeOutBack(gk) * gs, U.easeOutBack(gk) * gs);
          ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.beginPath(); ctx.arc(0, 0, 44, 0, 7); ctx.fill();
          ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.stroke();
          text(ctx, r.grade, 0, 20, 56, col, 'center', 'bold', 6);
          text(ctx, 'RANK', 0, -30, 10, '#fff', 'center', 'bold', 3);
          ctx.restore();
        }
        UI.drawItems(ctx, t);
      },
    },

    /* ----- derrota ----- */
    gameover: {
      inputDelay: 0.8,
      enter() { UI.focus = 0; this.t = 0; Sound.stopMusic(); Sound.sfx('gameover'); },
      items(vw, vh, G) {
        return [
          { label: 'Tentar Novamente', x: vw / 2 - 110, y: vh / 2 + 10, w: 220, h: 26, action: () => G.retryAfterGameOver() },
          { label: 'Seleção de Mundos', x: vw / 2 - 110, y: vh / 2 + 42, w: 220, h: 26, action: () => { G.resetLives(); G.go('worlds'); } },
          { label: 'Menu Principal', x: vw / 2 - 110, y: vh / 2 + 74, w: 220, h: 26, action: () => { G.resetLives(); G.go('menu'); } },
        ];
      },
      update(dt) { this.t += dt; },
      draw(ctx, vw, vh, t, G) {
        if (G.level) G.drawLevel(ctx, t);
        ctx.fillStyle = 'rgba(20,0,8,' + Math.min(0.8, this.t) + ')'; ctx.fillRect(0, 0, vw, vh);
        text(ctx, 'FIM DE JOGO', vw / 2, vh / 2 - 46, 28, '#ff5a6a', 'center', 'bold', 5);
        text(ctx, 'Suas vidas acabaram... mas uma lenda nunca desiste!', vw / 2, vh / 2 - 22, 11, '#f0d8e0', 'center', 'normal', 3);
        text(ctx, 'Seu progresso salvo foi mantido. Você recomeça com 3 vidas.', vw / 2, vh / 2 - 6, 9.5, '#c8b0c0', 'center', 'normal', 2);
        UI.drawItems(ctx, t);
      },
    },
  };
})();
