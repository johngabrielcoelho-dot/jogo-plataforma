/* ============================================================
 * art.js — Arte procedural de cenário.
 * - Tiles pré-renderizados por mundo (com auto-tiling de bordas).
 * - Fundos em parallax com 3 camadas + céu + ambiente animado.
 * - Decorações (grama que balança, flores, cristais...).
 * Nenhum arquivo de imagem externo é necessário.
 * ============================================================ */
(function () {
  'use strict';
  const LRP = window.LRP, U = LRP.U, T = LRP.TILE;
  const RES = 2;          // resolução interna dos tiles
  const BG_RES = 1.5;     // resolução interna dos fundos
  const BGW = 1024;       // largura (repetível) das camadas de fundo

  function mk(w, h) { const c = document.createElement('canvas'); c.width = Math.ceil(w); c.height = Math.ceil(h); return c; }
  function tileCanvas(fn) { const c = mk(T * RES, T * RES); const g = c.getContext('2d'); g.scale(RES, RES); fn(g); return c; }

  const Art = (LRP.Art = { worlds: {}, cur: null, ambient: [], ambientTheme: null });

  /* ---------------------------------------------------------- */
  /* Tiles                                                      */
  /* ---------------------------------------------------------- */
  function drawGround(g, pal, theme, mask, seed) {
    const r = U.rng(seed);
    g.fillStyle = pal.ground; g.fillRect(0, 0, T, T);
    if (theme === 'desert' || theme === 'castle') {
      const bh = theme === 'castle' ? 10 : 8;
      g.fillStyle = U.shade(pal.ground, -0.16);
      for (let y = 0, row = 0; y < T; y += bh, row++) {
        g.fillRect(0, y, T, 1);
        for (let x = (row % 2) * 8; x < T; x += 16) g.fillRect(x, y, 1, bh);
      }
      g.fillStyle = U.shade(pal.ground, 0.1);
      for (let i = 0; i < 5; i++) g.fillRect((r() * 28) | 0, (r() * 30) | 0, 3, 1);
      if (theme === 'castle') { g.fillStyle = 'rgba(0,0,0,0.12)'; for (let i = 0; i < 3; i++) g.fillRect((r() * 26) | 0, (r() * 26) | 0, 5, 3); }
    } else if (theme === 'mountain') {
      for (let i = 0; i < 4; i++) {
        g.fillStyle = r() < 0.5 ? pal.groundDark : pal.stone;
        const cx = r() * 32, cy = r() * 32, s = 4 + r() * 6;
        g.beginPath(); g.moveTo(cx - s, cy); g.lineTo(cx - s * 0.3, cy - s * 0.8); g.lineTo(cx + s * 0.8, cy - s * 0.5); g.lineTo(cx + s, cy + s * 0.4); g.lineTo(cx, cy + s * 0.7); g.closePath(); g.fill();
      }
    } else {
      g.fillStyle = pal.speck;
      for (let i = 0; i < 8; i++) { g.beginPath(); g.arc(r() * 32, r() * 32, 0.8 + r() * 1.6, 0, 7); g.fill(); }
      g.fillStyle = pal.stone;
      for (let i = 0; i < 2; i++) { g.beginPath(); g.ellipse(r() * 32, 8 + r() * 22, 2 + r() * 2, 1.4 + r(), 0, 0, 7); g.fill(); }
      if (theme === 'dark') {
        g.fillStyle = pal.topLight;
        for (let i = 0; i < 3; i++) g.fillRect((r() * 30) | 0, (r() * 30) | 0, 1.5, 1.5);
      }
    }
    // bordas e sombreamento
    g.fillStyle = 'rgba(0,0,0,0.2)';
    if (mask & 8) g.fillRect(0, 0, 3, T);
    if (mask & 2) g.fillRect(T - 3, 0, 3, T);
    if (mask & 4) g.fillRect(0, T - 4, T, 4);
    if (mask & 1) {
      const top = pal.top, hl = pal.topLight;
      if (theme === 'forest') {
        g.fillStyle = U.shade(top, -0.25);
        g.beginPath(); g.moveTo(0, 0); g.lineTo(32, 0);
        for (let x = 32; x >= 0; x -= 4) g.lineTo(x, 7 + r() * 4);
        g.closePath(); g.fill();
        g.fillStyle = top; g.fillRect(0, 0, 32, 6);
        g.fillStyle = hl; g.fillRect(0, 0, 32, 2);
      } else if (theme === 'desert') {
        g.fillStyle = top; g.beginPath(); g.moveTo(0, 0); g.lineTo(32, 0); g.lineTo(32, 5);
        for (let x = 32; x >= 0; x -= 8) g.quadraticCurveTo(x - 4, 7 + r() * 2, x - 8, 5);
        g.closePath(); g.fill();
        g.fillStyle = hl; g.fillRect(0, 0, 32, 1.5);
      } else if (theme === 'mountain') {
        g.fillStyle = '#cfe2f5';
        for (let x = 2; x < 34; x += 7) { g.beginPath(); g.arc(x, 6, 3 + r() * 2.5, 0, 7); g.fill(); }
        g.fillStyle = top; g.fillRect(0, 0, 32, 6);
        for (let x = 2; x < 34; x += 7) { g.beginPath(); g.arc(x, 5, 2.5 + r() * 2, 0, 7); g.fill(); }
        g.fillStyle = hl; g.fillRect(0, 0, 32, 1.5);
      } else if (theme === 'dark') {
        g.fillStyle = top; g.fillRect(0, 0, 32, 4);
        for (let x = 1; x < 32; x += 5) g.fillRect(x, 4, 2, 1 + r() * 4);
        g.fillStyle = hl; for (let i = 0; i < 4; i++) g.fillRect(r() * 30, r() * 3, 2, 1);
      } else {
        g.fillStyle = top; g.fillRect(0, 0, 32, 6);
        g.fillStyle = U.shade(top, -0.25); g.fillRect(0, 6, 32, 1); g.fillRect(15, 0, 1, 6);
        g.fillStyle = hl; g.fillRect(0, 0, 32, 1.5);
      }
    }
    if (!(mask & 1)) { g.fillStyle = 'rgba(0,0,0,0.08)'; g.fillRect(0, 0, T, T); }
  }

  function drawWallOverlay(g, pal, theme, seed) {
    const r = U.rng(seed + 99);
    if (theme === 'castle') {
      for (let y = 4; y < 32; y += 11) {
        g.fillStyle = '#26232a'; g.fillRect(6, y, 20, 4);
        g.fillStyle = '#8b8592'; g.fillRect(6, y, 20, 1);
      }
      return;
    }
    if (theme === 'mountain') {
      for (let i = 0; i < 4; i++) {
        g.fillStyle = 'rgba(220,245,255,0.85)';
        const x = 4 + r() * 22, y = 2 + i * 8;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + 6, y + 1); g.lineTo(x + 4, y + 4); g.lineTo(x - 1, y + 3); g.closePath(); g.fill();
      }
      return;
    }
    for (let v = 0; v < 2; v++) {
      const bx = 8 + v * 15 + r() * 3;
      g.strokeStyle = pal.moss; g.lineWidth = 2;
      g.beginPath();
      for (let y = 0; y <= 32; y += 4) { const x = bx + Math.sin(y * 0.4 + v * 2) * 2.5; if (y === 0) g.moveTo(x, y); else g.lineTo(x, y); }
      g.stroke();
      g.fillStyle = pal.mossLight;
      for (let y = 3; y < 32; y += 7) {
        const x = bx + Math.sin(y * 0.4 + v * 2) * 2.5;
        g.beginPath(); g.ellipse(x + (y % 2 ? 3 : -3), y, 3, 1.6, y % 2 ? 0.5 : -0.5, 0, 7); g.fill();
      }
    }
  }

  function drawIce(g, mask) {
    const gr = g.createLinearGradient(0, 0, 32, 32);
    gr.addColorStop(0, '#d8f4ff'); gr.addColorStop(1, '#7cc6ec');
    g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
    g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(5, 26); g.lineTo(14, 12); g.moveTo(18, 30); g.lineTo(27, 16); g.stroke();
    g.fillStyle = 'rgba(40,110,170,0.35)';
    if (mask & 4) g.fillRect(0, 29, 32, 3);
    if (mask & 2) g.fillRect(30, 0, 2, 32);
    if (mask & 1) { g.fillStyle = '#ffffff'; g.fillRect(0, 0, 32, 3); }
  }

  function drawBreak(g, pal) {
    g.fillStyle = U.shade(pal.stone, -0.1); g.fillRect(0, 0, 32, 32);
    g.fillStyle = U.shade(pal.stone, 0.2); g.fillRect(0, 0, 32, 3); g.fillRect(0, 0, 3, 32);
    g.fillStyle = U.shade(pal.stone, -0.4); g.fillRect(0, 29, 32, 3); g.fillRect(29, 0, 3, 32);
    g.strokeStyle = U.shade(pal.stone, -0.55); g.lineWidth = 1.4;
    g.beginPath(); g.moveTo(8, 4); g.lineTo(14, 13); g.lineTo(10, 19); g.lineTo(17, 27);
    g.moveTo(14, 13); g.lineTo(24, 10); g.lineTo(27, 18); g.moveTo(10, 19); g.lineTo(4, 22); g.stroke();
  }

  function drawPlank(g, pal, theme, mask) {
    const l = mask & 8 ? 2 : 0, rr = mask & 2 ? 30 : 32;
    if (theme === 'mountain') {
      g.fillStyle = pal.plank; g.fillRect(l, 0, rr - l, 9);
      g.fillStyle = '#ffffff'; g.fillRect(l, 0, rr - l, 2);
      g.fillStyle = pal.plankDark;
      for (let x = l + 3; x < rr - 2; x += 7) { g.beginPath(); g.moveTo(x, 9); g.lineTo(x + 4, 9); g.lineTo(x + 2, 15); g.closePath(); g.fill(); }
      return;
    }
    if (theme === 'dark') {
      g.fillStyle = pal.plankDark; g.fillRect(l, 0, rr - l, 9);
      g.fillStyle = pal.plank; g.fillRect(l, 0, rr - l, 6);
      g.fillStyle = pal.topLight; g.fillRect(l, 0, rr - l, 1.5);
      return;
    }
    if (theme === 'castle') {
      g.fillStyle = pal.plankDark; g.fillRect(l, 0, rr - l, 10);
      g.fillStyle = pal.plank; g.fillRect(l, 0, rr - l, 7);
      g.fillStyle = pal.topLight; g.fillRect(l, 0, rr - l, 1.5);
      g.fillStyle = '#2a262e'; if (mask & 8) g.fillRect(4, 10, 4, 6); if (mask & 2) g.fillRect(24, 10, 4, 6);
      return;
    }
    g.fillStyle = pal.plankDark; g.fillRect(l, 0, rr - l, 10);
    g.fillStyle = pal.plank; g.fillRect(l, 0, rr - l, 7);
    g.fillStyle = U.shade(pal.plank, 0.25); g.fillRect(l, 0, rr - l, 1.5);
    g.fillStyle = pal.plankDark; g.fillRect(15, 1, 1, 6);
    g.fillStyle = '#3a2a1a'; g.fillRect(l + 3, 3, 1.5, 1.5); g.fillRect(rr - 5, 3, 1.5, 1.5);
  }

  /** Prepara (e guarda em cache) todos os tiles e fundos de um mundo. */
  Art.prepareWorld = function (wi) {
    if (this.worlds[wi]) { this.cur = this.worlds[wi]; return this.cur; }
    const pal = LRP.WORLDS[wi], theme = pal.theme;
    const W = { pal, theme, ground: [], wall: [], ice: [], plank: [], brk: null, bg: null };
    for (let m = 0; m < 16; m++) {
      W.ground.push([0, 1, 2].map((v) => tileCanvas((g) => drawGround(g, pal, theme, m, wi * 997 + m * 31 + v * 7 + 3))));
      W.wall.push(tileCanvas((g) => { drawGround(g, pal, theme, m, wi * 991 + m * 13); drawWallOverlay(g, pal, theme, m); }));
      W.ice.push(tileCanvas((g) => drawIce(g, m)));
      W.plank.push(tileCanvas((g) => drawPlank(g, pal, theme, m)));
    }
    W.brk = tileCanvas((g) => drawBreak(g, pal));
    W.bg = buildBackground(pal, theme, wi);
    this.worlds[wi] = W;
    this.cur = W;
    return W;
  };

  /* ---------------------------------------------------------- */
  /* Fundos (parallax)                                          */
  /* ---------------------------------------------------------- */
  // Perfil periódico (repete-se exatamente a cada BGW px).
  function periodic(seed, n, amp) {
    const r = U.rng(seed);
    const pts = [];
    for (let i = 0; i < n; i++) pts.push(r() * amp);
    return (x) => {
      const f = ((x / BGW) * n) % n;
      const i = Math.floor(f), t = f - i;
      const a = pts[(i + n) % n], b = pts[(i + 1) % n];
      return a + (b - a) * (t * t * (3 - 2 * t));
    };
  }
  function sines(seed, terms) {
    const r = U.rng(seed);
    const ts = terms.map(([k, a]) => ({ k, a, p: r() * 6.28 }));
    return (x) => ts.reduce((s, t) => s + Math.sin((x / BGW) * t.k * 6.2832 + t.p) * t.a, 0);
  }
  function ridge(g, fy, color, jag) {
    g.fillStyle = color; g.beginPath(); g.moveTo(0, 360);
    for (let x = 0; x <= BGW; x += jag || 8) g.lineTo(x, fy(x));
    g.lineTo(BGW, 360); g.closePath(); g.fill();
  }
  function wrapDraw(x, fn) { fn(x); if (x < 80) fn(x + BGW); if (x > BGW - 80) fn(x - BGW); }

  function conifer(g, x, by, h, col, snow) {
    g.fillStyle = col;
    for (let i = 0; i < 3; i++) {
      const w = h * (0.42 - i * 0.09), yb = by - i * h * 0.26;
      g.beginPath(); g.moveTo(x - w, yb); g.lineTo(x, yb - h * 0.5); g.lineTo(x + w, yb); g.closePath(); g.fill();
      if (snow) { g.fillStyle = snow; g.beginPath(); g.moveTo(x - w * 0.35, yb - h * 0.33); g.lineTo(x, yb - h * 0.5); g.lineTo(x + w * 0.35, yb - h * 0.33); g.closePath(); g.fill(); g.fillStyle = col; }
    }
    g.fillRect(x - h * 0.04, by, h * 0.08, h * 0.12);
  }
  function roundTree(g, x, by, h, col, r) {
    g.fillStyle = col;
    g.fillRect(x - h * 0.05, by - h * 0.5, h * 0.1, h * 0.5);
    for (let i = 0; i < 5; i++) {
      g.beginPath(); g.arc(x + (r() - 0.5) * h * 0.5, by - h * 0.55 - r() * h * 0.35, h * (0.18 + r() * 0.12), 0, 7); g.fill();
    }
  }

  function buildBackground(pal, theme, wi) {
    const layers = [];
    const mkLayer = (factor, fn) => {
      const c = mk(BGW * BG_RES, 360 * BG_RES);
      const g = c.getContext('2d'); g.scale(BG_RES, BG_RES);
      fn(g);
      layers.push({ c, factor });
    };
    const seed = 1000 + wi * 77;
    if (theme === 'forest') {
      mkLayer(0.12, (g) => {
        const f = sines(seed, [[2, 30], [5, 14], [11, 6]]);
        ridge(g, (x) => 200 + f(x), pal.far);
        const gr = g.createLinearGradient(0, 200, 0, 360); gr.addColorStop(0, 'rgba(230,250,255,0)'); gr.addColorStop(1, 'rgba(230,250,255,0.55)');
        g.fillStyle = gr; g.fillRect(0, 180, BGW, 180);
      });
      mkLayer(0.3, (g) => {
        const r = U.rng(seed + 1);
        const f = sines(seed + 2, [[3, 12], [7, 6]]);
        ridge(g, (x) => 255 + f(x), pal.mid);
        for (let i = 0; i < 46; i++) { const x = r() * BGW; wrapDraw(x, (xx) => (r() < 0.5 ? conifer(g, xx, 265 + f(xx), 60 + r() * 50, pal.mid) : roundTree(g, xx, 265 + f(xx), 70 + r() * 40, pal.mid, r))); }
      });
      mkLayer(0.55, (g) => {
        const r = U.rng(seed + 3);
        for (let i = 0; i < 6; i++) {
          const x = r() * BGW, w = 26 + r() * 20;
          wrapDraw(x, (xx) => {
            g.fillStyle = pal.near; g.fillRect(xx - w / 2, 0, w, 360);
            g.fillStyle = U.shade(pal.near, -0.2); g.fillRect(xx - w / 2, 0, 5, 360);
            g.fillStyle = pal.near;
            for (let k = 0; k < 4; k++) { g.beginPath(); g.arc(xx + (r() - 0.5) * 140, r() * 70, 40 + r() * 30, 0, 7); g.fill(); }
          });
        }
        const f = sines(seed + 4, [[6, 10], [13, 5]]);
        ridge(g, (x) => 315 + f(x), U.shade(pal.near, -0.1));
      });
    } else if (theme === 'desert') {
      mkLayer(0.1, (g) => {
        const f = sines(seed, [[2, 18], [5, 8]]);
        ridge(g, (x) => 235 + f(x), pal.far);
        const r = U.rng(seed + 9);
        for (let i = 0; i < 3; i++) {
          const x = r() * BGW, s = 50 + r() * 40;
          wrapDraw(x, (xx) => { g.fillStyle = U.shade(pal.far, -0.08); g.beginPath(); g.moveTo(xx - s, 240 + f(xx)); g.lineTo(xx, 240 + f(xx) - s * 0.9); g.lineTo(xx + s, 240 + f(xx)); g.closePath(); g.fill(); });
        }
      });
      mkLayer(0.28, (g) => {
        const r = U.rng(seed + 1);
        const f = sines(seed + 2, [[3, 16], [8, 6]]);
        ridge(g, (x) => 265 + f(x), pal.mid);
        for (let i = 0; i < 7; i++) {
          const x = r() * BGW, h = 40 + r() * 70;
          wrapDraw(x, (xx) => {
            g.fillStyle = U.shade(pal.mid, -0.1);
            g.fillRect(xx - 7, 270 + f(xx) - h, 14, h); g.fillRect(xx - 11, 268 + f(xx) - h, 22, 6);
            if (r() < 0.5) { g.fillRect(xx + 22, 270 + f(xx) - h * 0.6, 14, h * 0.6); g.fillRect(xx + 4, 266 + f(xx) - h * 0.6 - 4, 40, 6); }
          });
        }
      });
      mkLayer(0.5, (g) => {
        const r = U.rng(seed + 3);
        const f = sines(seed + 4, [[4, 22], [9, 8]]);
        ridge(g, (x) => 310 + f(x), pal.near);
        for (let i = 0; i < 9; i++) {
          const x = r() * BGW, h = 26 + r() * 26;
          wrapDraw(x, (xx) => {
            const by = 312 + f(xx);
            g.fillStyle = U.shade(pal.near, -0.25);
            g.fillRect(xx - 3, by - h, 6, h); g.fillRect(xx - 11, by - h * 0.7, 4, h * 0.35); g.fillRect(xx - 11, by - h * 0.7, 9, 4);
            g.fillRect(xx + 7, by - h * 0.85, 4, h * 0.4); g.fillRect(xx + 2, by - h * 0.55, 9, 4);
          });
        }
      });
    } else if (theme === 'mountain') {
      mkLayer(0.1, (g) => {
        const f = periodic(seed, 22, 120);
        const fy = (x) => 140 + f(x);
        ridge(g, fy, pal.far, 4);
        g.save();
        g.beginPath(); g.moveTo(0, 360);
        for (let x = 0; x <= BGW; x += 4) g.lineTo(x, fy(x));
        g.lineTo(BGW, 360); g.closePath(); g.clip();
        g.fillStyle = '#f4fbff';
        g.beginPath(); g.moveTo(0, 0);
        for (let x = 0; x <= BGW; x += 8) g.lineTo(x, 180 + Math.sin(x * 0.05) * 7);
        g.lineTo(BGW, 0); g.closePath(); g.fill();
        g.restore();
      });
      mkLayer(0.28, (g) => {
        const f = periodic(seed + 5, 14, 110);
        ridge(g, (x) => 190 + f(x), pal.mid, 4);
        g.save();
        g.beginPath(); g.rect(0, 0, BGW, 360); g.clip();
        g.fillStyle = 'rgba(245,250,255,0.9)';
        g.beginPath(); g.moveTo(0, 0);
        for (let x = 0; x <= BGW; x += 4) g.lineTo(x, 190 + f(x));
        for (let x = BGW; x >= 0; x -= 4) g.lineTo(x, 190 + f(x) + 14 + Math.sin(x * 0.07) * 6);
        g.closePath(); g.fill();
        g.restore();
      });
      mkLayer(0.52, (g) => {
        const r = U.rng(seed + 3);
        const f = sines(seed + 4, [[4, 12], [9, 6]]);
        ridge(g, (x) => 305 + f(x), pal.near);
        for (let i = 0; i < 26; i++) { const x = r() * BGW; wrapDraw(x, (xx) => conifer(g, xx, 310 + f(xx), 50 + r() * 50, pal.near, '#e8f4ff')); }
      });
    } else if (theme === 'dark') {
      mkLayer(0.1, (g) => {
        const r = U.rng(seed);
        g.fillStyle = pal.far;
        for (let i = 0; i < 30; i++) { const x = r() * BGW, w = 20 + r() * 40, h = 40 + r() * 120; wrapDraw(x, (xx) => { g.beginPath(); g.moveTo(xx - w / 2, 0); g.lineTo(xx, h); g.lineTo(xx + w / 2, 0); g.closePath(); g.fill(); }); }
        const f = sines(seed + 1, [[3, 20], [7, 10]]);
        ridge(g, (x) => 260 + f(x), pal.far);
        for (let i = 0; i < 24; i++) { const x = r() * BGW, y = 150 + r() * 150; g.fillStyle = r() < 0.5 ? 'rgba(180,140,255,0.35)' : 'rgba(255,120,240,0.3)'; g.beginPath(); g.arc(x, y, 1.5 + r() * 2.5, 0, 7); g.fill(); }
      });
      mkLayer(0.3, (g) => {
        const r = U.rng(seed + 2);
        g.fillStyle = pal.mid;
        for (let i = 0; i < 9; i++) {
          const x = r() * BGW, w = 30 + r() * 30;
          wrapDraw(x, (xx) => { g.beginPath(); g.moveTo(xx - w, 360); g.lineTo(xx - w * 0.4, 120 + r() * 60); g.lineTo(xx + w * 0.3, 100 + r() * 60); g.lineTo(xx + w, 360); g.closePath(); g.fill(); });
        }
        for (let i = 0; i < 14; i++) { const x = r() * BGW, w = 14 + r() * 26, h = 30 + r() * 80; wrapDraw(x, (xx) => { g.beginPath(); g.moveTo(xx - w / 2, 0); g.lineTo(xx, h); g.lineTo(xx + w / 2, 0); g.closePath(); g.fill(); }); }
      });
      mkLayer(0.55, (g) => {
        const r = U.rng(seed + 3);
        const f = sines(seed + 4, [[5, 10], [11, 6]]);
        ridge(g, (x) => 318 + f(x), pal.near);
        for (let i = 0; i < 10; i++) {
          const x = r() * BGW, h = 40 + r() * 70, w = 10 + r() * 14;
          wrapDraw(x, (xx) => {
            g.fillStyle = pal.near; g.beginPath(); g.moveTo(xx - w, 330); g.lineTo(xx, 330 - h); g.lineTo(xx + w, 330); g.closePath(); g.fill();
          });
        }
        for (let i = 0; i < 12; i++) {
          const x = r() * BGW;
          wrapDraw(x, (xx) => {
            const by = 322 + f(xx);
            g.fillStyle = '#2a1840'; g.fillRect(xx - 1.5, by - 12, 3, 12);
            g.fillStyle = r() < 0.5 ? '#7a5cff' : '#d45ad8';
            g.beginPath(); g.ellipse(xx, by - 12, 7, 4, 0, Math.PI, 0); g.fill();
          });
        }
      });
    } else {
      mkLayer(0.08, (g) => {
        const f = periodic(seed, 12, 110);
        ridge(g, (x) => 190 + f(x), pal.far, 4);
        const r = U.rng(seed + 1);
        for (let i = 0; i < 2; i++) {
          const x = 200 + i * 500 + r() * 80;
          g.fillStyle = 'rgba(255,90,20,0.55)'; g.beginPath(); g.moveTo(x - 60, 200 + f(x)); g.lineTo(x - 12, 130 + f(x) * 0.3); g.lineTo(x + 12, 130 + f(x) * 0.3); g.lineTo(x + 60, 200 + f(x)); g.closePath(); g.fill();
        }
      });
      mkLayer(0.25, (g) => {
        const r = U.rng(seed + 2);
        const f = sines(seed + 3, [[3, 10], [6, 5]]);
        ridge(g, (x) => 270 + f(x), pal.mid);
        for (let i = 0; i < 8; i++) {
          const x = r() * BGW, h = 90 + r() * 120, w = 18 + r() * 16;
          wrapDraw(x, (xx) => {
            g.fillStyle = pal.mid; g.fillRect(xx - w / 2, 275 - h, w, h);
            g.beginPath(); g.moveTo(xx - w / 2 - 5, 275 - h); g.lineTo(xx, 275 - h - w * 1.3); g.lineTo(xx + w / 2 + 5, 275 - h); g.closePath(); g.fill();
            g.fillStyle = 'rgba(255,180,80,0.8)';
            for (let k = 0; k < 3; k++) if (r() < 0.7) g.fillRect(xx - 2, 275 - h + 16 + k * 24, 4, 7);
          });
        }
      });
      mkLayer(0.5, (g) => {
        g.fillStyle = pal.near;
        g.fillRect(0, 300, BGW, 60);
        for (let x = 0; x < BGW; x += 32) g.fillRect(x, 286, 18, 16);
        g.strokeStyle = U.shade(pal.near, 0.2); g.lineWidth = 1;
        for (let y = 306; y < 360; y += 12) { g.beginPath(); g.moveTo(0, y); g.lineTo(BGW, y); g.stroke(); }
        const r = U.rng(seed + 5);
        for (let i = 0; i < 6; i++) {
          const x = r() * BGW;
          g.strokeStyle = '#3a3036'; g.lineWidth = 3;
          g.beginPath(); for (let y = 0; y < 120 + r() * 80; y += 8) g.lineTo(x + Math.sin(y * 0.1) * 2, y); g.stroke();
        }
      });
    }
    // estrelas / pontos fixos no céu
    const r = U.rng(seed + 50);
    const stars = [];
    if (theme === 'dark' || theme === 'castle') for (let i = 0; i < 80; i++) stars.push({ x: r(), y: r() * 0.6, s: 0.5 + r() * 1.3, p: r() * 6 });
    return { layers, stars };
  }

  /** Desenha céu + camadas de parallax (coordenadas de tela/visão). */
  Art.drawBackground = function (ctx, camX, camY, vw, vh, t) {
    const W = this.cur; if (!W) return;
    const pal = W.pal, theme = W.theme;
    const gr = ctx.createLinearGradient(0, 0, 0, vh);
    gr.addColorStop(0, pal.sky[0]); gr.addColorStop(1, pal.sky[1]);
    ctx.fillStyle = gr; ctx.fillRect(0, 0, vw, vh);
    for (const s of W.bg.stars) {
      ctx.globalAlpha = 0.4 + 0.6 * Math.abs(Math.sin(t * 1.3 + s.p));
      ctx.fillStyle = '#fff'; ctx.fillRect(s.x * vw, s.y * vh, s.s, s.s);
    }
    ctx.globalAlpha = 1;
    // sol / lua
    if (theme === 'forest' || theme === 'desert' || theme === 'mountain') {
      const sx = vw * 0.78 - camX * 0.02, sy = theme === 'desert' ? 90 : 70;
      const rad = theme === 'desert' ? 46 : 30;
      const sg = ctx.createRadialGradient(sx, sy, rad * 0.3, sx, sy, rad * 3);
      sg.addColorStop(0, 'rgba(255,250,220,0.9)'); sg.addColorStop(0.3, 'rgba(255,240,180,0.35)'); sg.addColorStop(1, 'rgba(255,240,180,0)');
      ctx.fillStyle = sg; ctx.fillRect(sx - rad * 3, sy - rad * 3, rad * 6, rad * 6);
      ctx.fillStyle = theme === 'desert' ? '#fff1c4' : '#fffbe6';
      ctx.beginPath(); ctx.arc(sx, sy, rad, 0, 7); ctx.fill();
    } else if (theme === 'castle') {
      const sx = vw * 0.72 - camX * 0.02, sy = 80;
      ctx.fillStyle = 'rgba(255,80,60,0.25)'; ctx.beginPath(); ctx.arc(sx, sy, 60, 0, 7); ctx.fill();
      ctx.fillStyle = '#ff6a4a'; ctx.beginPath(); ctx.arc(sx, sy, 34, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(120,20,20,0.35)'; ctx.beginPath(); ctx.arc(sx - 9, sy - 6, 8, 0, 7); ctx.arc(sx + 10, sy + 8, 6, 0, 7); ctx.fill();
    }
    // nuvens simples
    if (theme !== 'dark') {
      ctx.fillStyle = theme === 'castle' ? 'rgba(60,10,10,0.5)' : 'rgba(255,255,255,0.55)';
      for (let i = 0; i < 5; i++) {
        const x = ((i * 260 - camX * 0.05 + t * (6 + i * 2)) % (vw + 300) + vw + 300) % (vw + 300) - 150;
        const y = 40 + (i * 37) % 90;
        ctx.beginPath(); ctx.ellipse(x, y, 50, 12, 0, 0, 7); ctx.ellipse(x + 30, y - 8, 30, 12, 0, 0, 7); ctx.ellipse(x - 28, y - 4, 24, 9, 0, 0, 7); ctx.fill();
      }
    }
    // camadas
    const scaleY = vh / 360;
    for (const L of W.bg.layers) {
      const ox = -((camX * L.factor) % BGW + BGW) % BGW;
      const oy = (vh - 360) + Math.min(40, Math.max(-40, -(camY - 150) * L.factor * 0.35));
      for (let x = ox; x < vw; x += BGW) ctx.drawImage(L.c, x, oy, BGW, 360);
      if (scaleY > 1.01) { ctx.fillStyle = theme === 'dark' ? pal.near : U.shade(pal.near, -0.1); ctx.fillRect(0, oy + 359, vw, vh); }
    }
    // raios de luz na floresta
    if (theme === 'forest') {
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 4; i++) {
        const x = ((i * 230 - camX * 0.2) % (vw + 260) + vw + 260) % (vw + 260) - 130;
        const a = 0.05 + 0.03 * Math.sin(t * 0.7 + i);
        const g2 = ctx.createLinearGradient(x, 0, x + 120, vh);
        g2.addColorStop(0, 'rgba(255,250,200,' + a + ')'); g2.addColorStop(1, 'rgba(255,250,200,0)');
        ctx.fillStyle = g2;
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + 50, 0); ctx.lineTo(x + 190, vh); ctx.lineTo(x + 100, vh); ctx.closePath(); ctx.fill();
      }
      ctx.restore();
    }
  };

  /* ---------------------------------------------------------- */
  /* Ambiente (partículas de clima, em espaço de tela)          */
  /* ---------------------------------------------------------- */
  Art.updateAmbient = function (dt, vw, vh, camDX, wind) {
    const W = this.cur; if (!W) return;
    const theme = W.theme;
    if (this.ambientTheme !== theme || this.ambient.length === 0) {
      this.ambientTheme = theme; this.ambient = [];
      const n = theme === 'mountain' ? 90 : theme === 'desert' ? 50 : 40;
      for (let i = 0; i < n; i++) this.ambient.push(this.newAmbient(theme, vw, vh, true));
    }
    for (const p of this.ambient) {
      p.t += dt;
      p.x += (p.vx + (wind || 0) * 0.5) * dt - camDX * p.z;
      p.y += p.vy * dt;
      if (theme === 'forest' && p.kind === 'fly') { p.x += Math.sin(p.t * 1.7 + p.s) * 12 * dt; p.y += Math.cos(p.t * 1.3 + p.s) * 10 * dt; }
      if (p.x < -20) p.x += vw + 40; if (p.x > vw + 20) p.x -= vw + 40;
      if (p.y > vh + 20) { p.y = -10; p.x = Math.random() * vw; }
      if (p.y < -20) { p.y = vh + 10; p.x = Math.random() * vw; }
    }
  };
  Art.newAmbient = function (theme, vw, vh, init) {
    const p = { x: Math.random() * vw, y: init ? Math.random() * vh : -10, t: Math.random() * 10, s: Math.random() * 6, z: 0.3 + Math.random() * 0.7 };
    if (theme === 'forest') { if (Math.random() < 0.6) { p.kind = 'fly'; p.vx = 0; p.vy = 0; } else { p.kind = 'leaf'; p.vx = -10 + Math.random() * 20; p.vy = 18 + Math.random() * 18; } }
    else if (theme === 'desert') { p.kind = 'dust'; p.vx = -30 - Math.random() * 40; p.vy = Math.random() * 6 - 3; }
    else if (theme === 'mountain') { p.kind = 'snow'; p.vx = -12 + Math.random() * 8; p.vy = 26 + Math.random() * 30; }
    else if (theme === 'dark') { p.kind = 'spore'; p.vx = Math.random() * 6 - 3; p.vy = -8 - Math.random() * 10; }
    else { p.kind = 'ember'; p.vx = Math.random() * 10 - 5; p.vy = -20 - Math.random() * 30; }
    return p;
  };
  Art.drawAmbient = function (ctx, t) {
    for (const p of this.ambient) {
      switch (p.kind) {
        case 'fly': {
          const a = 0.4 + 0.6 * Math.abs(Math.sin(p.t * 2 + p.s));
          ctx.fillStyle = 'rgba(255,250,150,' + (a * 0.25) + ')'; ctx.beginPath(); ctx.arc(p.x, p.y, 5, 0, 7); ctx.fill();
          ctx.fillStyle = 'rgba(255,255,190,' + a + ')'; ctx.fillRect(p.x - 1, p.y - 1, 2, 2); break;
        }
        case 'leaf':
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.t * 2 + p.s); ctx.fillStyle = 'rgba(120,180,60,0.8)';
          ctx.beginPath(); ctx.ellipse(0, 0, 3.5, 1.6, 0, 0, 7); ctx.fill(); ctx.restore(); break;
        case 'dust': ctx.fillStyle = 'rgba(255,235,190,0.35)'; ctx.fillRect(p.x, p.y, 2 * p.z + 1, 1); break;
        case 'snow': ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.beginPath(); ctx.arc(p.x, p.y, 0.8 + p.z * 1.4, 0, 7); ctx.fill(); break;
        case 'spore': {
          const a = 0.3 + 0.5 * Math.abs(Math.sin(p.t + p.s));
          ctx.fillStyle = 'rgba(200,160,255,' + a + ')'; ctx.beginPath(); ctx.arc(p.x, p.y, 1.4 * p.z + 0.6, 0, 7); ctx.fill(); break;
        }
        default: {
          const a = 0.5 + 0.5 * Math.sin(p.t * 4 + p.s);
          ctx.fillStyle = 'rgba(255,' + (120 + (a * 80 | 0)) + ',40,' + (0.4 + a * 0.5) + ')'; ctx.fillRect(p.x, p.y, 2, 2);
        }
      }
    }
  };

  /* ---------------------------------------------------------- */
  /* Tiles dinâmicos e decorações                               */
  /* ---------------------------------------------------------- */
  Art.drawSpikes = function (ctx, x, y) {
    ctx.fillStyle = '#5a5e6e';
    ctx.fillRect(x, y + 28, 32, 4);
    for (let i = 0; i < 4; i++) {
      const sx = x + i * 8;
      ctx.fillStyle = '#c9cfdc';
      ctx.beginPath(); ctx.moveTo(sx, y + 29); ctx.lineTo(sx + 4, y + 13); ctx.lineTo(sx + 8, y + 29); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#8890a4';
      ctx.beginPath(); ctx.moveTo(sx + 4, y + 13); ctx.lineTo(sx + 8, y + 29); ctx.lineTo(sx + 5, y + 29); ctx.closePath(); ctx.fill();
    }
  };
  Art.drawVine = function (ctx, x, y, t, theme, pal, top) {
    const sway = Math.sin(t * 1.6 + x * 0.05) * 1.5;
    if (theme === 'castle') {
      ctx.strokeStyle = '#7a7480'; ctx.lineWidth = 2;
      for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.ellipse(x + 16, y + 4 + k * 8, 3, 5, 0, 0, 7); ctx.stroke(); }
      return;
    }
    const stem = theme === 'desert' ? '#b08a50' : pal.moss;
    const leaf = theme === 'desert' ? '#d8b870' : pal.mossLight;
    ctx.strokeStyle = stem; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(x + 16 + (top ? 0 : sway), y);
    ctx.quadraticCurveTo(x + 16 - sway * 2, y + 16, x + 16 + sway, y + 32); ctx.stroke();
    ctx.fillStyle = leaf;
    for (let k = 0; k < 3; k++) {
      const ly = y + 5 + k * 10, lx = x + 16 + (k % 2 ? 5 : -5) + sway;
      ctx.beginPath(); ctx.ellipse(lx, ly, 4.5, 2, k % 2 ? 0.6 : -0.6, 0, 7); ctx.fill();
    }
    if (theme === 'dark') { ctx.fillStyle = 'rgba(200,160,255,0.6)'; ctx.fillRect(x + 15, y + 14, 2, 2); }
  };
  Art.drawLiquid = function (ctx, x, y, t, pal, isTop) {
    const kind = pal.liquidKind;
    if (kind === 'lava') {
      const gr = ctx.createLinearGradient(0, y, 0, y + 32);
      gr.addColorStop(0, '#ffb030'); gr.addColorStop(1, '#d8300a');
      ctx.fillStyle = gr;
    } else ctx.fillStyle = U.rgba(pal.liquid, kind === 'sludge' ? 0.85 : 0.72);
    if (isTop) {
      ctx.beginPath(); ctx.moveTo(x, y + 32);
      for (let i = 0; i <= 4; i++) { const xx = x + i * 8; ctx.lineTo(xx, y + 6 + Math.sin(t * 3 + xx * 0.15) * 2); }
      ctx.lineTo(x + 32, y + 32); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = pal.liquidTop; ctx.lineWidth = 2; ctx.beginPath();
      for (let i = 0; i <= 4; i++) { const xx = x + i * 8; const yy = y + 6 + Math.sin(t * 3 + xx * 0.15) * 2; if (i === 0) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy); }
      ctx.stroke();
      if (kind === 'lava' && ((x * 7 + Math.floor(t * 2) * 13) % 5 === 0)) {
        const ph = (t * 2) % 1;
        ctx.fillStyle = 'rgba(255,230,120,' + (1 - ph) + ')'; ctx.beginPath(); ctx.arc(x + 16, y + 8 - ph * 8, 2 + ph * 3, 0, 7); ctx.fill();
      }
    } else {
      ctx.fillRect(x, y, 32, 32);
    }
  };
  Art.drawQuicksand = function (ctx, x, y, t, pal, isTop) {
    ctx.fillStyle = pal.liquid; ctx.fillRect(x, isTop ? y + 4 : y, 32, isTop ? 28 : 32);
    ctx.fillStyle = U.shade(pal.liquid, -0.2);
    for (let i = 0; i < 3; i++) {
      const a = t * 0.8 + i * 2.1 + x * 0.03;
      ctx.beginPath(); ctx.arc(x + 16 + Math.cos(a) * 8, y + 16 + Math.sin(a) * 6, 2, 0, 7); ctx.fill();
    }
    if (isTop) { ctx.fillStyle = pal.liquidTop; ctx.fillRect(x, y + 4, 32, 2); }
  };
  Art.drawBossWall = function (ctx, x, y, t) {
    const a = 0.35 + 0.15 * Math.sin(t * 6 + y * 0.1);
    ctx.fillStyle = 'rgba(255,120,220,' + a + ')'; ctx.fillRect(x + 8, y, 16, 32);
    ctx.fillStyle = 'rgba(255,230,255,0.8)'; ctx.fillRect(x + 15, y, 2, 32);
    const k = (t * 60 + y) % 32;
    ctx.fillRect(x + 8, y + k, 16, 2);
  };
  Art.drawTorch = function (ctx, x, y, t, pal) {
    ctx.fillStyle = '#3a2a22'; ctx.fillRect(x + 13, y + 14, 6, 14);
    ctx.fillStyle = '#6a5040'; ctx.fillRect(x + 10, y + 12, 12, 4);
    const f = Math.sin(t * 18 + x) * 1.5;
    ctx.fillStyle = '#ff8a20'; ctx.beginPath(); ctx.ellipse(x + 16, y + 6, 5, 8 + f, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffe070'; ctx.beginPath(); ctx.ellipse(x + 16, y + 8, 2.5, 4.5 + f * 0.5, 0, 0, 7); ctx.fill();
  };
  Art.drawTorchGlow = function (ctx, x, y, t) {
    const r = 60 + Math.sin(t * 11 + x) * 4;
    const g = ctx.createRadialGradient(x + 16, y + 8, 2, x + 16, y + 8, r);
    g.addColorStop(0, 'rgba(255,170,60,0.35)'); g.addColorStop(1, 'rgba(255,170,60,0)');
    ctx.fillStyle = g; ctx.fillRect(x + 16 - r, y + 8 - r, r * 2, r * 2);
  };

  /** Gera decorações para as superfícies expostas da fase. */
  Art.makeDecos = function (level) {
    const decos = [];
    const theme = LRP.WORLDS[level.world].theme;
    const r = U.rng(U.hash(level.def.id));
    for (let ty = 1; ty < level.h; ty++) {
      for (let tx = 0; tx < level.w; tx++) {
        const c = level.tiles[ty * level.w + tx];
        if (c !== 1) continue;
        if (level.tiles[(ty - 1) * level.w + tx] !== 0) continue;
        const v = r();
        let kind = null;
        if (theme === 'forest') kind = v < 0.55 ? 'grass' : v < 0.7 ? 'flower' : v < 0.76 ? 'mush' : null;
        else if (theme === 'desert') kind = v < 0.06 ? 'cactus' : v < 0.1 ? 'bone' : v < 0.3 ? 'pebble' : null;
        else if (theme === 'mountain') kind = v < 0.12 ? 'crystal' : v < 0.3 ? 'mound' : null;
        else if (theme === 'dark') kind = v < 0.14 ? 'gmush' : v < 0.22 ? 'crystal' : v < 0.4 ? 'grass' : null;
        else kind = v < 0.06 ? 'bone' : v < 0.12 ? 'skull' : null;
        if (kind) decos.push({ x: tx * T + 4 + r() * 24, y: ty * T, kind, s: r() * 6, k: r() });
      }
    }
    return decos;
  };
  Art.drawDeco = function (ctx, d, t, pal) {
    const x = d.x, y = d.y;
    switch (d.kind) {
      case 'grass': {
        const sw = Math.sin(t * 2 + d.s) * 2;
        ctx.strokeStyle = pal.theme === 'dark' ? '#7a5cc8' : pal.topLight; ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(x - 3, y); ctx.quadraticCurveTo(x - 4, y - 4, x - 5 + sw, y - 8);
        ctx.moveTo(x, y); ctx.quadraticCurveTo(x, y - 5, x + sw, y - 10);
        ctx.moveTo(x + 3, y); ctx.quadraticCurveTo(x + 4, y - 4, x + 5 + sw, y - 7);
        ctx.stroke(); break;
      }
      case 'flower': {
        const sw = Math.sin(t * 2 + d.s) * 1.5;
        ctx.strokeStyle = '#3f8f3a'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + sw, y - 9); ctx.stroke();
        ctx.fillStyle = d.k < 0.5 ? '#ff7aa8' : '#ffe14a';
        for (let i = 0; i < 5; i++) { const a = i * 1.256; ctx.beginPath(); ctx.arc(x + sw + Math.cos(a) * 2.2, y - 9 + Math.sin(a) * 2.2, 1.6, 0, 7); ctx.fill(); }
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x + sw, y - 9, 1.1, 0, 7); ctx.fill(); break;
      }
      case 'mush':
        ctx.fillStyle = '#f4ead8'; ctx.fillRect(x - 1.5, y - 6, 3, 6);
        ctx.fillStyle = '#e0403a'; ctx.beginPath(); ctx.ellipse(x, y - 6, 6, 4, 0, Math.PI, 0); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.fillRect(x - 3, y - 8, 1.5, 1.5); ctx.fillRect(x + 2, y - 9, 1.5, 1.5); break;
      case 'gmush': {
        const a = 0.6 + 0.4 * Math.sin(t * 2 + d.s);
        ctx.fillStyle = 'rgba(200,120,255,' + a * 0.3 + ')'; ctx.beginPath(); ctx.arc(x, y - 6, 10, 0, 7); ctx.fill();
        ctx.fillStyle = '#c8b8e8'; ctx.fillRect(x - 1, y - 6, 2, 6);
        ctx.fillStyle = d.k < 0.5 ? '#b07aff' : '#ff6ae0'; ctx.beginPath(); ctx.ellipse(x, y - 6, 5, 3.5, 0, Math.PI, 0); ctx.fill(); break;
      }
      case 'crystal':
        ctx.fillStyle = pal.theme === 'dark' ? '#a080ff' : '#bfefff';
        ctx.beginPath(); ctx.moveTo(x - 4, y); ctx.lineTo(x - 2, y - 10); ctx.lineTo(x + 1, y - 13); ctx.lineTo(x + 3, y - 8); ctx.lineTo(x + 5, y); ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fillRect(x - 1, y - 10, 1.5, 7); break;
      case 'mound':
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.ellipse(x, y, 9, 4, 0, Math.PI, 0); ctx.fill(); break;
      case 'cactus':
        ctx.fillStyle = '#5f9a3a'; U.roundRect(ctx, x - 3, y - 16, 6, 16, 3); ctx.fill();
        U.roundRect(ctx, x - 9, y - 12, 4, 7, 2); ctx.fill(); ctx.fillRect(x - 7, y - 7, 5, 3);
        U.roundRect(ctx, x + 5, y - 14, 4, 6, 2); ctx.fill(); ctx.fillRect(x + 2, y - 10, 5, 3); break;
      case 'bone':
        ctx.fillStyle = '#efe6d0'; ctx.fillRect(x - 5, y - 3, 10, 2);
        ctx.beginPath(); ctx.arc(x - 5, y - 3, 1.6, 0, 7); ctx.arc(x + 5, y - 2, 1.6, 0, 7); ctx.fill(); break;
      case 'skull':
        ctx.fillStyle = '#e8e0cc'; ctx.beginPath(); ctx.arc(x, y - 4, 4, 0, 7); ctx.fill(); ctx.fillRect(x - 2.5, y - 2, 5, 2);
        ctx.fillStyle = '#2a2020'; ctx.fillRect(x - 2.2, y - 5, 1.6, 1.6); ctx.fillRect(x + 0.8, y - 5, 1.6, 1.6); break;
      case 'pebble':
        ctx.fillStyle = '#b8864a'; ctx.beginPath(); ctx.ellipse(x, y - 1, 3, 1.6, 0, 0, 7); ctx.ellipse(x + 4, y - 1, 2, 1.2, 0, 0, 7); ctx.fill(); break;
      default: break;
    }
  };
})();
