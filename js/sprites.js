/* ============================================================
 * sprites.js — Personagens e objetos desenhados em vetor (Canvas).
 * Herói Arion com 12 estados animados, inimigos com variações
 * visuais por mundo e itens colecionáveis.
 * Convenção dos membros: ângulo 0 = para baixo, +π/2 = para frente,
 * ±π = para cima.
 * ============================================================ */
(function () {
  'use strict';
  const LRP = window.LRP, U = LRP.U;
  const S = (LRP.Sprites = {});

  const HERO = { tunic: '#2f6fd6', tunicD: '#1d4594', scarf: '#e8433a', scarfD: '#a82a22', skin: '#f2c39b', hair: '#6b3b1f', boot: '#4a2d1a', belt: '#8a5a2a', gold: '#e8b830', blade: '#e9f4ff', line: '#1a1020' };
  const WHITE = {}; for (const k in HERO) WHITE[k] = '#ffffff';
  const GHOST = {}; for (const k in HERO) GHOST[k] = '#7fd8ff';

  function limb(ctx, x, y, ang, len, col, w, P) {
    const ex = x + Math.sin(ang) * len, ey = y + Math.cos(ang) * len;
    ctx.lineCap = 'round';
    ctx.strokeStyle = P.line; ctx.lineWidth = w + 2;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(ex, ey); ctx.stroke();
    ctx.strokeStyle = col; ctx.lineWidth = w;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(ex, ey); ctx.stroke();
    return [ex, ey];
  }

  /* ---------------------------------------------------------- */
  /* Herói                                                      */
  /* ---------------------------------------------------------- */
  S.drawHero = function (ctx, p, t, opts) {
    opts = opts || {};
    const a = p.anim;
    const st = opts.state || p.visualState();
    const P = opts.ghost ? GHOST : p.flashT > 0 ? WHITE : HERO;
    let legF = 0, legB = 0, armF = 0.25, armB = -0.15, bob = 0, lean = 0, sx = 1, sy = 1, rot = 0, eyes = 'open';
    switch (st) {
      case 'idle': bob = Math.sin(t * 3) * 0.8; armF = 0.25 + Math.sin(t * 3) * 0.06; break;
      case 'walk': case 'run': {
        const s = Math.sin(a.phase), k = st === 'run' ? 1.05 : 0.7;
        legF = s * k; legB = -s * k; armF = -s * k * 0.8 + 0.2; armB = s * k * 0.8;
        bob = Math.abs(Math.cos(a.phase)) * (st === 'run' ? 2 : 1.2);
        lean = st === 'run' ? 0.14 : 0.05; break;
      }
      case 'jump': legF = 0.85; legB = -0.3; armF = 2.6; armB = -2.5; sy = 1.06; sx = 0.95; break;
      case 'fall': legF = 0.25; legB = -0.2; armF = 2.0; armB = -2.0; break;
      case 'djump': rot = a.spin; legF = 1.1; legB = 0.7; armF = 2.0; armB = -2.0; break;
      case 'wall': armF = 1.2; armB = -1.9; legF = 0.3; legB = -0.5; break;
      case 'climb': { const s = Math.sin(a.climb); armF = 2.8 + s * 0.35; armB = -2.8 + s * 0.35; legF = 0.25 + s * 0.4; legB = 0.25 - s * 0.4; break; }
      case 'slide': rot = -1.1; legF = 1.4; legB = 1.1; armF = 2.4; armB = -2.2; break;
      case 'hurt': lean = -0.35; armF = 2.6; armB = -2.4; legF = 0.5; legB = -0.4; eyes = 'hurt'; break;
      case 'dead': rot = a.deadSpin || 0; armF = 2.9; armB = -2.9; legF = 0.6; legB = -0.6; eyes = 'x'; break;
      case 'victory': bob = Math.abs(Math.sin(t * 6)) * 4; armF = 3.1; armB = -0.5; legF = 0.15; legB = -0.15; break;
      case 'dash': lean = 0.45; legF = -0.8; legB = -1.2; armF = 1.5; armB = -1.3; break;
      default: break;
    }
    if (a.land > 0) { const k = a.land / 0.12; sx += 0.16 * k; sy -= 0.16 * k; }
    let slash = -1;
    if (p.attackT > 0 && st !== 'dead') { const pr = 1 - p.attackT / 0.22; armF = U.lerp(3.6, 0.7, U.easeOutCubic(Math.min(1, pr * 1.3))); slash = pr; }
    else if (p.castT > 0) armF = 1.57;

    ctx.save();
    ctx.translate(p.x + p.w / 2, p.y + p.h);
    if (opts.alpha !== undefined) ctx.globalAlpha = opts.alpha;
    else if (p.invuln > 0 && st !== 'dead' && Math.floor(t * 20) % 2 === 0) ctx.globalAlpha = 0.4;
    ctx.scale(p.dir, 1);
    if (rot) { ctx.translate(0, -20); ctx.rotate(rot); ctx.translate(0, 20); }
    ctx.scale(sx, sy);
    ctx.translate(0, -bob);
    if (lean) ctx.rotate(lean);

    // cachecol (tira esvoaçante)
    const spd = Math.min(1, Math.abs(p.vx) / 270 + Math.abs(p.vy) / 900);
    ctx.fillStyle = P.scarfD;
    ctx.beginPath(); ctx.moveTo(-2, -31);
    for (let i = 1; i <= 4; i++) ctx.lineTo(-2 - i * (2.5 + spd * 2.2), -31 + Math.sin(t * 14 - i) * (1 + spd * 2) + i * (1.5 - spd * 1.2));
    for (let i = 4; i >= 1; i--) ctx.lineTo(-2 - i * (2.5 + spd * 2.2), -27 + Math.sin(t * 14 - i) * (1 + spd * 2) + i * (1.5 - spd * 1.2));
    ctx.closePath(); ctx.fill();

    // braço e perna de trás
    const hb = limb(ctx, -3, -28, armB, 10, P.tunicD, 4, P);
    ctx.fillStyle = P.skin; ctx.beginPath(); ctx.arc(hb[0], hb[1], 2.2, 0, 7); ctx.fill();
    const fb = limb(ctx, -2, -14, legB, 12, U.shade(P.tunicD === '#ffffff' ? '#ffffff' : P.tunicD, -0.15), 5, P);
    ctx.fillStyle = P.boot; ctx.beginPath(); ctx.ellipse(fb[0] + 1.5, fb[1] + 0.5, 3.6, 2.6, 0, 0, 7); ctx.fill();

    // corpo (túnica)
    ctx.fillStyle = P.tunic; ctx.strokeStyle = P.line; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(-6, -31); ctx.lineTo(6, -31); ctx.lineTo(8.5, -13); ctx.quadraticCurveTo(0, -10, -8.5, -13); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = P.tunicD; ctx.fillRect(-1, -31, 2, 12);
    ctx.fillStyle = P.belt; ctx.fillRect(-7.5, -19.5, 15, 3);
    ctx.fillStyle = P.gold; ctx.fillRect(1, -19.5, 3, 3);

    // perna da frente
    const ff = limb(ctx, 2, -14, legF, 12, P.tunicD, 5, P);
    ctx.fillStyle = P.boot; ctx.beginPath(); ctx.ellipse(ff[0] + 1.5, ff[1] + 0.5, 3.6, 2.6, 0, 0, 7); ctx.fill();

    // cabeça
    ctx.fillStyle = P.scarf; ctx.fillRect(-6, -33, 12, 4);
    ctx.fillStyle = P.skin; ctx.strokeStyle = P.line; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(1, -39, 8.5, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = P.hair;
    ctx.beginPath(); ctx.arc(1, -40, 9, Math.PI * 0.92, Math.PI * 2.08); ctx.lineTo(9, -41); ctx.lineTo(5, -43); ctx.lineTo(2, -40); ctx.lineTo(-2, -43); ctx.lineTo(-7, -38); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-6, -44); ctx.lineTo(-13, -46 + Math.sin(t * 8) * 1.2); ctx.lineTo(-8, -40); ctx.closePath(); ctx.fill();
    if (eyes === 'x') {
      ctx.strokeStyle = P.line; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(3, -40); ctx.lineTo(6, -37); ctx.moveTo(6, -40); ctx.lineTo(3, -37); ctx.stroke();
    } else if (eyes === 'hurt') {
      ctx.strokeStyle = P.line; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(3, -38); ctx.lineTo(7, -39); ctx.stroke();
    } else {
      const blink = Math.sin(t * 1.3 + 1) > 0.985;
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.ellipse(5, -38.5, 2.3, blink ? 0.4 : 2.8, 0, 0, 7); ctx.fill();
      if (!blink) { ctx.fillStyle = P.line; ctx.beginPath(); ctx.arc(5.8, -38.3, 1.3, 0, 7); ctx.fill(); }
    }
    ctx.fillStyle = 'rgba(230,110,110,0.5)'; ctx.beginPath(); ctx.arc(2, -35, 1.6, 0, 7); ctx.fill();

    // braço da frente + espada
    const hf = limb(ctx, 3, -28, armF, 10, P.tunic, 4, P);
    const swA = slash >= 0 || st === 'victory' ? armF : armF + 1.1;
    const dx = Math.sin(swA), dy = Math.cos(swA);
    ctx.lineCap = 'round';
    ctx.strokeStyle = P.line; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(hf[0] + dx * 3, hf[1] + dy * 3); ctx.lineTo(hf[0] + dx * 21, hf[1] + dy * 21); ctx.stroke();
    ctx.strokeStyle = P.blade; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(hf[0] + dx * 3, hf[1] + dy * 3); ctx.lineTo(hf[0] + dx * 20, hf[1] + dy * 20); ctx.stroke();
    ctx.strokeStyle = P.gold; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(hf[0] + dx * 3 - dy * 4, hf[1] + dy * 3 + dx * 4); ctx.lineTo(hf[0] + dx * 3 + dy * 4, hf[1] + dy * 3 - dx * 4); ctx.stroke();
    ctx.fillStyle = P.skin; ctx.beginPath(); ctx.arc(hf[0], hf[1], 2.4, 0, 7); ctx.fill();

    // rastro do golpe
    if (slash > 0.02 && slash < 0.8) {
      const a0 = Math.PI / 2 - 3.6, a1 = Math.PI / 2 - armF;
      ctx.globalAlpha *= (1 - slash) * 0.9;
      ctx.fillStyle = p.upgradeBlade ? '#ffe28a' : '#ffffff';
      ctx.beginPath(); ctx.arc(3, -28, 34, a0, a1); ctx.arc(3, -28, 20, a1, a0, true); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  };

  /* ---------------------------------------------------------- */
  /* Inimigos                                                   */
  /* ---------------------------------------------------------- */
  const CHASER = ['#8a909c', '#c8964a', '#e8f0f8', '#3a2a5a', '#5a1a14'];

  function eye(ctx, x, y, r, dir, glow) {
    ctx.fillStyle = glow || '#ffffff'; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
    if (!glow) { ctx.fillStyle = '#1a1020'; ctx.beginPath(); ctx.arc(x + dir * r * 0.35, y, r * 0.55, 0, 7); ctx.fill(); }
  }

  S.drawEnemy = function (ctx, e, t) {
    const W = LRP.WORLDS[e.world], theme = W.theme;
    let pal = W.enemy;
    if (e.hitT > 0) pal = { a: '#ffffff', b: '#ffffff', c: '#ffffff', d: '#ffffff' };
    const cx = e.x + e.w / 2, by = e.y + e.h;
    ctx.save();
    if (!e.alive) {
      const k = U.clamp(e.deathT / 0.4, 0, 1);
      ctx.globalAlpha = k;
      ctx.translate(cx, by); ctx.scale(1 + (1 - k) * 0.6, k); ctx.translate(-cx, -by);
    }
    ctx.translate(cx, by);
    ctx.scale(e.dir, 1);
    ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(20,10,20,0.85)';
    const tt = t + e.seed;
    switch (e.type) {
      case 'walker': drawWalker(ctx, e, tt, pal, theme); break;
      case 'flyer': drawFlyer(ctx, e, tt, pal, theme); break;
      case 'chaser': drawChaser(ctx, e, tt, e.hitT > 0 ? '#ffffff' : CHASER[e.world], theme); break;
      case 'shooter': drawShooter(ctx, e, tt, pal, theme); break;
      case 'armored': drawArmored(ctx, e, tt, pal, theme); break;
      case 'ambusher': drawAmbusher(ctx, e, tt, pal, theme); break;
      default: break;
    }
    ctx.restore();
  };

  function drawWalker(ctx, e, t, pal, theme) {
    if (theme === 'desert') {
      // escorpião
      const step = Math.sin(t * 12);
      ctx.strokeStyle = pal.b; ctx.lineWidth = 1.6;
      for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(-6 + i * 5, -5); ctx.lineTo(-9 + i * 5 + step * (i % 2 ? 2 : -2), 0); ctx.stroke(); }
      ctx.fillStyle = pal.a; ctx.strokeStyle = pal.b;
      ctx.beginPath(); ctx.ellipse(0, -7, 10, 6, 0, 0, 7); ctx.fill(); ctx.stroke();
      ctx.lineWidth = 3.5; ctx.strokeStyle = pal.a;
      ctx.beginPath(); ctx.moveTo(-9, -8); ctx.quadraticCurveTo(-18, -14, -14, -22); ctx.quadraticCurveTo(-9, -26, -4, -21 + Math.sin(t * 5) * 1.5); ctx.stroke();
      ctx.fillStyle = pal.d; ctx.beginPath(); ctx.moveTo(-4, -22); ctx.lineTo(1, -19); ctx.lineTo(-3, -17); ctx.closePath(); ctx.fill();
      ctx.fillStyle = pal.a; ctx.strokeStyle = pal.b; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.ellipse(12, -7, 4, 3, -0.4, 0, 7); ctx.fill(); ctx.stroke();
      eye(ctx, 6, -10, 1.8, 1); eye(ctx, 9, -10, 1.6, 1);
      return;
    }
    if (theme === 'castle') {
      // diabrete
      const hop = Math.abs(Math.sin(t * 7)) * 2;
      ctx.translate(0, -hop);
      ctx.fillStyle = pal.b; ctx.beginPath(); ctx.moveTo(-8, -6); ctx.quadraticCurveTo(-16, -6, -15, -14); ctx.lineTo(-12, -9); ctx.closePath(); ctx.fill();
      ctx.fillStyle = pal.a; ctx.strokeStyle = pal.b;
      ctx.beginPath(); ctx.arc(0, -11, 11, 0, 7); ctx.fill(); ctx.stroke();
      ctx.fillStyle = pal.c;
      ctx.beginPath(); ctx.moveTo(-7, -19); ctx.lineTo(-9, -27); ctx.lineTo(-3, -21); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(5, -20); ctx.lineTo(8, -28); ctx.lineTo(9, -18); ctx.closePath(); ctx.fill();
      eye(ctx, 3, -13, 2.8, 1); eye(ctx, 8, -13, 2.2, 1);
      ctx.strokeStyle = '#2a0a0a'; ctx.beginPath(); ctx.moveTo(1, -6); ctx.lineTo(8, -7); ctx.stroke();
      return;
    }
    // gosma (floresta / montanha / trevas)
    const sq = 1 + Math.sin(t * 8) * 0.09, h = 21 * sq, w = 13 / Math.sqrt(sq);
    ctx.fillStyle = pal.a; ctx.strokeStyle = pal.b;
    ctx.beginPath(); ctx.moveTo(-w, 0); ctx.quadraticCurveTo(-w - 1, -h, 0, -h); ctx.quadraticCurveTo(w + 1, -h, w, 0); ctx.closePath();
    ctx.fill(); ctx.stroke();
    if (theme === 'mountain') {
      ctx.fillStyle = '#ffffff';
      for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(i * 5 - 3, -h + 3); ctx.lineTo(i * 5, -h - 5 + Math.abs(i) * 2); ctx.lineTo(i * 5 + 3, -h + 3); ctx.closePath(); ctx.fill(); }
    }
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.ellipse(-5, -h * 0.7, 3, 4, -0.4, 0, 7); ctx.fill();
    const glow = theme === 'dark' ? pal.c : null;
    eye(ctx, 3, -h * 0.55, 3, 1, glow); eye(ctx, 9, -h * 0.55, 2.6, 1, glow);
  }

  function drawFlyer(ctx, e, t, pal, theme) {
    const flap = Math.sin(t * 18);
    if (theme === 'dark') {
      // fantasma
      ctx.globalAlpha *= 0.85;
      ctx.fillStyle = pal.d;
      ctx.beginPath(); ctx.moveTo(-11, -4);
      for (let i = 0; i <= 4; i++) ctx.lineTo(-11 + i * 5.5, -4 + (i % 2 ? 4 : 0) + Math.sin(t * 6 + i) * 1.5);
      ctx.lineTo(11, -12); ctx.arc(0, -12, 11, 0, Math.PI, true); ctx.closePath(); ctx.fill();
      eye(ctx, 2, -13, 2.5, 1, pal.c); eye(ctx, 7, -13, 2.2, 1, pal.c);
      return;
    }
    if (theme === 'desert') {
      // abutre
      ctx.fillStyle = pal.b;
      ctx.beginPath(); ctx.moveTo(-2, -10); ctx.lineTo(-20, -10 - flap * 9); ctx.lineTo(-14, -6); ctx.closePath(); ctx.fill();
      ctx.fillStyle = pal.d; ctx.beginPath(); ctx.ellipse(0, -9, 10, 6, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#e8c8a8'; ctx.beginPath(); ctx.arc(9, -13, 4.5, 0, 7); ctx.fill();
      ctx.fillStyle = '#e8a030'; ctx.beginPath(); ctx.moveTo(12, -14); ctx.lineTo(18, -12); ctx.lineTo(12, -11); ctx.closePath(); ctx.fill();
      eye(ctx, 10, -14, 1.4, 1);
      ctx.fillStyle = pal.b; ctx.beginPath(); ctx.moveTo(2, -10); ctx.lineTo(-12, -10 - flap * 11); ctx.lineTo(-6, -5); ctx.closePath(); ctx.fill();
      return;
    }
    // morcego (floresta / gelo / fogo)
    const body = theme === 'mountain' ? '#7fb8e0' : theme === 'castle' ? '#7a1a14' : pal.d;
    const wing = theme === 'mountain' ? '#c8ecff' : theme === 'castle' ? '#ff6a2a' : '#4a2a1a';
    ctx.fillStyle = wing;
    for (const s of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(0, -10);
      ctx.lineTo(s * 16, -14 - flap * 8); ctx.lineTo(s * 12, -8 - flap * 3); ctx.lineTo(s * 8, -9); ctx.lineTo(s * 5, -6);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = body; ctx.strokeStyle = 'rgba(20,10,20,0.85)';
    ctx.beginPath(); ctx.arc(0, -10, 7, 0, 7); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-5, -15); ctx.lineTo(-4, -21); ctx.lineTo(-1, -16); ctx.moveTo(1, -16); ctx.lineTo(4, -21); ctx.lineTo(5, -15); ctx.fill();
    eye(ctx, 2, -11, 2, 1, theme === 'castle' ? '#ffe070' : null); eye(ctx, 5.5, -11, 1.8, 1, theme === 'castle' ? '#ffe070' : null);
  }

  function drawChaser(ctx, e, t, col, theme) {
    const run = e.state === 'chase' ? 16 : 8;
    const ph = t * run;
    const dark = U.shade(col, -0.3);
    ctx.strokeStyle = dark; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
    const legs = [[-9, 0], [-5, Math.PI], [6, Math.PI * 0.5], [10, Math.PI * 1.5]];
    for (const [lx, o] of legs) { ctx.beginPath(); ctx.moveTo(lx, -9); ctx.lineTo(lx + Math.sin(ph + o) * 4, -1); ctx.stroke(); }
    ctx.fillStyle = col; ctx.strokeStyle = 'rgba(20,10,20,0.8)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(-13, -12); ctx.quadraticCurveTo(-22, -20 + Math.sin(t * 10) * 2, -19, -24); ctx.lineTo(-15, -16); ctx.fill();
    ctx.beginPath(); ctx.ellipse(-1, -13, 13, 7, 0, 0, 7); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(12, -18, 7, 6, 0, 0, 7); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(16, -19); ctx.lineTo(23, -16); ctx.lineTo(16, -13); ctx.fill();
    ctx.beginPath(); ctx.moveTo(8, -22); ctx.lineTo(9, -30); ctx.lineTo(13, -23); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#1a1020'; ctx.beginPath(); ctx.arc(23, -16, 1.5, 0, 7); ctx.fill();
    const glow = theme === 'dark' ? '#ff5af0' : theme === 'castle' ? '#ffd04a' : null;
    eye(ctx, 14, -19, 2, 1, glow || (e.state === 'chase' ? '#ffdd55' : null));
    if (theme === 'castle') { ctx.fillStyle = 'rgba(255,140,40,0.8)'; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(2 - i * 5, -20 - Math.abs(Math.sin(t * 8 + i)) * 4, 2.5, 0, 7); ctx.fill(); } }
  }

  function drawShooter(ctx, e, t, pal, theme) {
    const ch = e.charge || 0;
    const swell = 1 + ch * 0.18;
    if (theme === 'forest') {
      ctx.fillStyle = '#efe2c8'; ctx.fillRect(-5, -14, 10, 14);
      ctx.fillStyle = '#c8402a'; ctx.strokeStyle = '#6a1a10';
      ctx.beginPath(); ctx.ellipse(0, -16, 14 * swell, 11 * swell, 0, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(-6, -21, 2.5, 0, 7); ctx.arc(4, -24, 2, 0, 7); ctx.arc(8, -18, 1.8, 0, 7); ctx.fill();
      ctx.fillStyle = '#1a1020'; ctx.beginPath(); ctx.ellipse(7, -9, 2.5, 3.5, 0, 0, 7); ctx.fill();
      eye(ctx, 1, -10, 1.8, 1); return;
    }
    if (theme === 'mountain') {
      ctx.fillStyle = '#bfefff'; ctx.strokeStyle = '#3a7aa8';
      ctx.beginPath(); ctx.moveTo(-10, 0); ctx.lineTo(-7, -20 * swell); ctx.lineTo(0, -30 * swell); ctx.lineTo(7, -20 * swell); ctx.lineTo(10, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.fillRect(-3, -24, 2, 16);
      eye(ctx, 3, -14, 2.6, 1, '#3a7aa8'); return;
    }
    if (theme === 'dark') {
      ctx.fillStyle = '#2a1a40'; ctx.fillRect(-8, -8, 16, 8);
      const fy = -20 + Math.sin(t * 2) * 2;
      ctx.fillStyle = '#f0e8ff'; ctx.beginPath(); ctx.arc(0, fy, 9 * swell, 0, 7); ctx.fill();
      ctx.fillStyle = '#ff3ad0'; ctx.beginPath(); ctx.arc(3, fy, 5, 0, 7); ctx.fill();
      ctx.fillStyle = '#1a0a20'; ctx.beginPath(); ctx.arc(4, fy, 2.4, 0, 7); ctx.fill(); return;
    }
    // desert totem / castle gárgula
    const body = theme === 'desert' ? '#b08850' : '#6a6470';
    ctx.fillStyle = body; ctx.strokeStyle = U.shade(body, -0.5);
    U.roundRect(ctx, -11, -30, 22, 30, 3); ctx.fill(); ctx.stroke();
    ctx.fillStyle = U.shade(body, -0.25); ctx.fillRect(-11, -20, 22, 3);
    if (theme === 'castle') { ctx.fillStyle = body; ctx.beginPath(); ctx.moveTo(-11, -30); ctx.lineTo(-16, -38); ctx.lineTo(-6, -30); ctx.moveTo(6, -30); ctx.lineTo(16, -38); ctx.lineTo(11, -30); ctx.fill(); }
    ctx.fillStyle = ch > 0 ? (theme === 'desert' ? '#ffd27a' : '#ff8a30') : '#1a1020';
    ctx.fillRect(2, -27, 4, 3); ctx.fillRect(-5, -27, 4, 3);
    ctx.fillStyle = '#1a1020'; ctx.beginPath(); ctx.arc(8, -12, 3 + ch * 1.5, 0, 7); ctx.fill();
  }

  function drawArmored(ctx, e, t, pal, theme) {
    const metal = theme === 'castle' ? '#8a8a9a' : theme === 'mountain' ? '#c8e4f4' : '#9a9aa8';
    const shell = theme === 'forest' ? '#3a7a3a' : theme === 'desert' ? '#a8703a' : theme === 'mountain' ? '#5a8ab8' : theme === 'dark' ? '#4a2a7a' : '#3a3a44';
    const stunned = e.stunT > 0;
    if (stunned) { ctx.translate(0, -12); ctx.rotate(Math.PI + Math.sin(t * 20) * 0.1); ctx.translate(0, 12); }
    const step = stunned ? Math.sin(t * 30) * 3 : Math.sin(t * 10) * 2;
    ctx.strokeStyle = '#1a1020'; ctx.lineWidth = 2.5;
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(-8 + i * 7, -5); ctx.lineTo(-10 + i * 7 + (i % 2 ? step : -step), 0); ctx.stroke(); }
    ctx.fillStyle = e.hitT > 0 ? '#fff' : shell; ctx.strokeStyle = '#1a1020'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.ellipse(-2, -10, 14, 11, 0, Math.PI, 0); ctx.lineTo(12, -4); ctx.lineTo(-16, -4); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.beginPath(); ctx.ellipse(-6, -15, 5, 3, -0.3, 0, 7); ctx.fill();
    ctx.fillStyle = metal; ctx.strokeStyle = '#2a2a34';
    ctx.beginPath(); ctx.moveTo(10, -22); ctx.lineTo(16, -18); ctx.lineTo(16, -4); ctx.lineTo(10, -2); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.fillRect(12, -18, 1.5, 10);
    ctx.fillStyle = metal; ctx.beginPath(); ctx.moveTo(-4, -20); ctx.lineTo(0, -28); ctx.lineTo(2, -20); ctx.closePath(); ctx.fill();
    eye(ctx, 7, -10, 2, 1, theme === 'dark' ? '#ff5af0' : null);
    if (stunned) {
      ctx.restore(); ctx.save();
      ctx.translate(e.x + e.w / 2, e.y - 6);
      ctx.fillStyle = '#ffe14a';
      for (let i = 0; i < 3; i++) { const a = t * 5 + i * 2.1; ctx.beginPath(); ctx.arc(Math.cos(a) * 10, Math.sin(a) * 3, 2, 0, 7); ctx.fill(); }
    }
  }

  function drawAmbusher(ctx, e, t, pal, theme) {
    const rise = e.rise || 0;
    // recorte acima do chão para "emergir"
    ctx.beginPath(); ctx.rect(-40, -80, 80, 80); ctx.clip();
    if (rise < 0.05) {
      ctx.fillStyle = theme === 'dark' ? '#ff5af0' : '#ffe070';
      const bl = Math.sin(t * 2) > 0.9 ? 0.3 : 1;
      ctx.beginPath(); ctx.ellipse(-3, -2, 1.6, 1.6 * bl, 0, 0, 7); ctx.ellipse(3, -2, 1.6, 1.6 * bl, 0, 0, 7); ctx.fill();
      return;
    }
    ctx.translate(0, (1 - rise) * 36);
    const col = theme === 'forest' ? '#3f9a3a' : theme === 'desert' ? '#c89a5a' : theme === 'mountain' ? '#e8f4ff' : theme === 'dark' ? '#2a1640' : '#8a2a14';
    const head = theme === 'forest' ? '#d8303a' : theme === 'desert' ? '#a86a3a' : theme === 'mountain' ? '#9fd8f0' : theme === 'dark' ? '#5a2a9a' : '#ff6a2a';
    const sw = Math.sin(t * 4) * 3;
    ctx.strokeStyle = col; ctx.lineWidth = 6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(sw, -14, sw * 0.5, -24); ctx.stroke();
    if (theme === 'forest') {
      ctx.fillStyle = '#4fb833';
      ctx.beginPath(); ctx.ellipse(-8, -6, 7, 3, -0.5, 0, 7); ctx.ellipse(8, -8, 7, 3, 0.5, 0, 7); ctx.fill();
    }
    const open = e.state === 'up' ? 0.5 + 0.5 * Math.abs(Math.sin(t * 9)) : 0.2;
    ctx.save(); ctx.translate(sw * 0.5, -27);
    ctx.fillStyle = head; ctx.strokeStyle = '#1a1020'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(0, 0, 10, -0.2 - open, Math.PI + 0.2 + open, true); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.save(); ctx.rotate(Math.PI); ctx.beginPath(); ctx.arc(0, 0, 9, -0.2 - open * 0.6, Math.PI + 0.2 + open * 0.6, true); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
    ctx.fillStyle = '#fff';
    for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(i * 3.5 - 1.5, -2); ctx.lineTo(i * 3.5, 2); ctx.lineTo(i * 3.5 + 1.5, -2); ctx.fill(); }
    if (theme === 'forest') { ctx.fillStyle = '#ffe0e0'; ctx.beginPath(); ctx.arc(-4, -6, 1.5, 0, 7); ctx.arc(3, -7, 1.2, 0, 7); ctx.fill(); }
    eye(ctx, 4, -5, 2.2, 1, theme === 'dark' ? '#ff5af0' : null);
    ctx.restore();
  }

  /* ---------------------------------------------------------- */
  /* Itens e objetos                                            */
  /* ---------------------------------------------------------- */
  S.heartPath = function (ctx, x, y, s) {
    ctx.beginPath();
    ctx.moveTo(x, y + s * 0.35);
    ctx.bezierCurveTo(x, y, x - s * 0.5, y - s * 0.05, x - s * 0.5, y + s * 0.3);
    ctx.bezierCurveTo(x - s * 0.5, y + s * 0.6, x, y + s * 0.75, x, y + s);
    ctx.bezierCurveTo(x, y + s * 0.75, x + s * 0.5, y + s * 0.6, x + s * 0.5, y + s * 0.3);
    ctx.bezierCurveTo(x + s * 0.5, y - s * 0.05, x, y, x, y + s * 0.35);
    ctx.closePath();
  };
  S.drawCoin = function (ctx, x, y, t, scale) {
    const s = scale || 1;
    const w = Math.max(1, Math.abs(Math.cos(t * 4)) * 7 * s);
    ctx.fillStyle = '#b87a10'; ctx.beginPath(); ctx.ellipse(x, y, w + 1.2, 8 * s + 1.2, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffd23a'; ctx.beginPath(); ctx.ellipse(x, y, w, 8 * s, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff2a0'; ctx.beginPath(); ctx.ellipse(x - w * 0.3, y - 2 * s, w * 0.35, 4 * s, 0, 0, 7); ctx.fill();
  };
  S.drawGem = function (ctx, x, y, t, s) {
    s = s || 1;
    const hue = (t * 60) % 360;
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    ctx.fillStyle = 'hsla(' + hue + ',90%,70%,0.25)'; ctx.beginPath(); ctx.arc(0, 0, 14, 0, 7); ctx.fill();
    ctx.fillStyle = 'hsl(' + hue + ',85%,60%)';
    ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(9, -3); ctx.lineTo(0, 11); ctx.lineTo(-9, -3); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'hsl(' + hue + ',90%,80%)';
    ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(4, -3); ctx.lineTo(0, 11); ctx.lineTo(-4, -3); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.fillRect(-3, -6, 2, 3);
    ctx.restore();
  };
  S.drawKey = function (ctx, x, y) {
    ctx.save(); ctx.translate(x, y);
    ctx.strokeStyle = '#8a5a08'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(-5, 0, 5, 0, 7); ctx.moveTo(0, 0); ctx.lineTo(11, 0); ctx.moveTo(7, 0); ctx.lineTo(7, 5); ctx.moveTo(11, 0); ctx.lineTo(11, 4); ctx.stroke();
    ctx.strokeStyle = '#ffd23a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(-5, 0, 5, 0, 7); ctx.moveTo(0, 0); ctx.lineTo(11, 0); ctx.moveTo(7, 0); ctx.lineTo(7, 5); ctx.moveTo(11, 0); ctx.lineTo(11, 4); ctx.stroke();
    ctx.restore();
  };
  S.drawHeart = function (ctx, x, y, s, fill) {
    S.heartPath(ctx, x, y - s / 2, s);
    ctx.fillStyle = fill || '#ff3a4a'; ctx.fill();
    ctx.strokeStyle = '#5a0a14'; ctx.lineWidth = 1.5; ctx.stroke();
    if (!fill || fill === '#ff3a4a') { ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.beginPath(); ctx.arc(x - s * 0.22, y - s * 0.12, s * 0.09, 0, 7); ctx.fill(); }
  };

  S.drawItem = function (ctx, it, t, level) {
    const bob = Math.sin(t * 3 + it.x * 0.05) * 2.5;
    const cx = it.x + it.w / 2, cy = it.y + it.h / 2;
    switch (it.type) {
      case 'coin': S.drawCoin(ctx, cx, cy + bob * 0.5, t + it.x * 0.01); break;
      case 'gem': S.drawGem(ctx, cx, cy + bob, t); break;
      case 'key':
        ctx.fillStyle = 'rgba(255,220,80,0.25)'; ctx.beginPath(); ctx.arc(cx, cy + bob, 14, 0, 7); ctx.fill();
        S.drawKey(ctx, cx, cy + bob); break;
      case 'heart': S.drawHeart(ctx, cx, cy + bob, 16); break;
      case 'life': {
        ctx.fillStyle = 'rgba(120,255,140,0.25)'; ctx.beginPath(); ctx.arc(cx, cy + bob, 14, 0, 7); ctx.fill();
        ctx.fillStyle = '#f2c39b'; ctx.strokeStyle = '#1a1020'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(cx, cy + bob, 8, 0, 7); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#6b3b1f'; ctx.beginPath(); ctx.arc(cx, cy + bob - 1, 8.5, Math.PI, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#e8433a'; ctx.fillRect(cx - 7, cy + bob + 5, 14, 3);
        ctx.font = 'bold 9px ' + LRP.FONT; ctx.textAlign = 'center'; ctx.fillStyle = '#5aff7a'; ctx.strokeStyle = '#0a3a10'; ctx.lineWidth = 2.5;
        ctx.strokeText('1UP', cx, cy + bob - 11); ctx.fillText('1UP', cx, cy + bob - 11); break;
      }
      case 'chest': {
        const x = it.x, y = it.y + it.h;
        ctx.fillStyle = '#7a4a1a'; ctx.strokeStyle = '#3a200a'; ctx.lineWidth = 1.5;
        ctx.fillRect(x + 3, y - 18, 26, 18); ctx.strokeRect(x + 3, y - 18, 26, 18);
        if (it.open) {
          ctx.fillStyle = 'rgba(255,230,120,' + (0.5 + 0.3 * Math.sin(t * 5)) + ')';
          ctx.beginPath(); ctx.moveTo(x + 6, y - 18); ctx.lineTo(x + 26, y - 18); ctx.lineTo(x + 34, y - 44); ctx.lineTo(x - 2, y - 44); ctx.closePath(); ctx.fill();
          ctx.fillStyle = '#8a5a2a'; ctx.fillRect(x + 3, y - 30, 26, 6);
        } else {
          ctx.fillStyle = '#9a5e22'; ctx.beginPath(); ctx.moveTo(x + 2, y - 17); ctx.lineTo(x + 2, y - 24); ctx.quadraticCurveTo(x + 16, y - 32, x + 30, y - 24); ctx.lineTo(x + 30, y - 17); ctx.closePath(); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#e8b830'; ctx.fillRect(x + 13, y - 20, 6, 7);
          ctx.fillStyle = '#3a200a'; ctx.fillRect(x + 15, y - 17, 2, 3);
        }
        ctx.fillStyle = '#e8b830'; ctx.fillRect(x + 3, y - 11, 26, 2);
        break;
      }
      case 'shrine': {
        const x = cx, y = it.y + it.h;
        ctx.fillStyle = '#8a8478'; ctx.fillRect(x - 12, y - 8, 24, 8); ctx.fillRect(x - 8, y - 20, 16, 12);
        ctx.fillStyle = '#a8a296'; ctx.fillRect(x - 12, y - 8, 24, 2); ctx.fillRect(x - 8, y - 20, 16, 2);
        if (!it.used) {
          const oy = y - 34 + Math.sin(t * 3) * 3;
          const g = ctx.createRadialGradient(x, oy, 2, x, oy, 26);
          g.addColorStop(0, 'rgba(140,230,255,0.9)'); g.addColorStop(1, 'rgba(140,230,255,0)');
          ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, oy, 26, 0, 7); ctx.fill();
          ctx.fillStyle = '#e8fbff'; ctx.beginPath(); ctx.arc(x, oy, 7, 0, 7); ctx.fill();
          ctx.strokeStyle = 'rgba(200,250,255,0.8)'; ctx.lineWidth = 1.2;
          for (let i = 0; i < 3; i++) { const a = t * 2 + i * 2.09; ctx.beginPath(); ctx.arc(x + Math.cos(a) * 14, oy + Math.sin(a) * 5, 2, 0, 7); ctx.stroke(); }
        }
        break;
      }
      case 'fragment': {
        const y = cy + bob;
        const g = ctx.createRadialGradient(cx, y, 2, cx, y, 40);
        g.addColorStop(0, 'rgba(255,200,255,0.8)'); g.addColorStop(1, 'rgba(255,200,255,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, y, 40, 0, 7); ctx.fill();
        ctx.save(); ctx.translate(cx, y); ctx.rotate(Math.sin(t * 2) * 0.25);
        ctx.fillStyle = '#ff9af0'; ctx.strokeStyle = '#8a2a8a'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(0, -18); ctx.lineTo(9, -4); ctx.lineTo(5, 16); ctx.lineTo(-6, 14); ctx.lineTo(-9, -2); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#ffe4ff'; ctx.beginPath(); ctx.moveTo(0, -18); ctx.lineTo(3, -4); ctx.lineTo(0, 14); ctx.lineTo(-3, -2); ctx.closePath(); ctx.fill();
        ctx.restore(); break;
      }
      default: break;
    }
  };

  S.drawCheckpoint = function (ctx, cp, t) {
    const x = cp.x + 16, by = cp.y + 32;
    ctx.fillStyle = '#5a4a3a'; ctx.fillRect(x - 2, by - 40, 4, 40);
    ctx.fillStyle = '#8a7a6a'; ctx.fillRect(x - 6, by - 4, 12, 4);
    if (cp.active) {
      const w = Math.sin(t * 8);
      ctx.fillStyle = '#3a8aff';
      ctx.beginPath(); ctx.moveTo(x + 2, by - 40); ctx.quadraticCurveTo(x + 12, by - 38 + w * 2, x + 22, by - 36 + w * 3); ctx.lineTo(x + 2, by - 28); ctx.closePath(); ctx.fill();
      const g = ctx.createRadialGradient(x, by - 44, 1, x, by - 44, 14);
      g.addColorStop(0, 'rgba(160,220,255,0.95)'); g.addColorStop(1, 'rgba(160,220,255,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, by - 44, 14, 0, 7); ctx.fill();
    } else {
      ctx.fillStyle = '#9a3a3a';
      ctx.beginPath(); ctx.moveTo(x + 2, by - 40); ctx.lineTo(x + 14, by - 30); ctx.lineTo(x + 2, by - 26); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#8a8a9a'; ctx.beginPath(); ctx.arc(x, by - 43, 3.5, 0, 7); ctx.fill();
    }
  };
  S.drawFinish = function (ctx, f, t) {
    const x = f.x + 16, by = f.y + 32;
    ctx.fillStyle = '#8a8478'; ctx.strokeStyle = '#4a4440'; ctx.lineWidth = 2;
    ctx.fillRect(x - 22, by - 64, 8, 64); ctx.fillRect(x + 14, by - 64, 8, 64);
    ctx.beginPath(); ctx.arc(x, by - 64, 22, Math.PI, 0); ctx.lineTo(x + 14, by - 64); ctx.arc(x, by - 64, 14, 0, Math.PI, true); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.save(); ctx.beginPath(); ctx.rect(x - 14, by - 80, 28, 80); ctx.clip();
    const g = ctx.createLinearGradient(0, by - 78, 0, by);
    g.addColorStop(0, 'rgba(255,170,255,0.85)'); g.addColorStop(1, 'rgba(120,220,255,0.85)');
    ctx.fillStyle = g; ctx.fillRect(x - 14, by - 78, 28, 78);
    ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 1.5;
    for (let i = 0; i < 4; i++) { const yy = by - ((t * 40 + i * 20) % 80); ctx.beginPath(); ctx.moveTo(x - 10, yy); ctx.quadraticCurveTo(x, yy - 6, x + 10, yy); ctx.stroke(); }
    ctx.restore();
    ctx.fillStyle = '#ff9af0'; ctx.beginPath(); ctx.moveTo(x, by - 96 + Math.sin(t * 3) * 2); ctx.lineTo(x + 6, by - 86); ctx.lineTo(x, by - 76); ctx.lineTo(x - 6, by - 86); ctx.closePath(); ctx.fill();
  };
  S.drawSign = function (ctx, s) {
    const x = s.x + 16, by = s.y + 32;
    ctx.fillStyle = '#6b4423'; ctx.fillRect(x - 2, by - 22, 4, 22);
    ctx.fillStyle = '#a0703f'; ctx.strokeStyle = '#4a2a10'; ctx.lineWidth = 1.5;
    U.roundRect(ctx, x - 12, by - 30, 24, 16, 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffe9a8'; ctx.font = 'bold 12px ' + LRP.FONT; ctx.textAlign = 'center'; ctx.fillText('?', x, by - 18);
  };
  S.drawSpring = function (ctx, sp, t) {
    const x = sp.x + 16, by = sp.y + 32;
    const k = sp.anim > 0 ? Math.sin((sp.anim / 0.35) * Math.PI) : 0;
    const top = by - 14 - k * 10;
    ctx.fillStyle = '#4a4a5a'; ctx.fillRect(x - 13, by - 4, 26, 4);
    ctx.strokeStyle = '#c8ccd8'; ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (let i = 0; i <= 4; i++) { const yy = by - 4 - (by - 4 - top) * (i / 4); ctx.lineTo(x + (i % 2 ? 8 : -8), yy); }
    ctx.stroke();
    ctx.fillStyle = '#e8433a'; ctx.strokeStyle = '#6a1a10'; ctx.lineWidth = 1.5;
    U.roundRect(ctx, x - 14, top - 6, 28, 7, 3); ctx.fill(); ctx.stroke();
  };
})();
