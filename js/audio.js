/* ============================================================
 * audio.js — Sistema de áudio 100% procedural (Web Audio API).
 * - Efeitos sonoros sintetizados (osciladores + ruído).
 * - Trilhas por mundo geradas por um sequenciador determinístico.
 * - Volumes independentes de música e efeitos.
 * O contexto só é criado após uma interação do usuário
 * (exigência dos navegadores modernos).
 * ============================================================ */
(function () {
  'use strict';
  const LRP = window.LRP;
  const U = LRP.U;

  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const SCALES = {
    major: [0, 2, 4, 5, 7, 9, 11],
    minor: [0, 2, 3, 5, 7, 8, 10],
    harm: [0, 2, 3, 5, 7, 8, 11],
    phryg: [0, 1, 4, 5, 7, 8, 10],
    lyd: [0, 2, 4, 6, 7, 9, 11],
    dor: [0, 2, 3, 5, 7, 9, 10],
  };
  // drums: 0 nenhum, 1 suave, 2 médio, 3 pesado | arp: 1 = semicolcheias, 2 = colcheias
  const TRACKS = {
    menu: { bpm: 92, root: 57, scale: 'dor', prog: [0, 3, 5, 4], lead: 'triangle', bass: 'triangle', drums: 1, arp: 2, seed: 7, leadVol: 0.10 },
    forest: { bpm: 120, root: 60, scale: 'major', prog: [0, 4, 5, 3], lead: 'square', bass: 'triangle', drums: 2, arp: 1, seed: 21, leadVol: 0.055 },
    desert: { bpm: 104, root: 62, scale: 'phryg', prog: [0, 1, 0, 6], lead: 'sawtooth', bass: 'square', drums: 2, arp: 2, seed: 33, leadVol: 0.045 },
    mountain: { bpm: 88, root: 64, scale: 'lyd', prog: [0, 1, 4, 3], lead: 'sine', bass: 'triangle', drums: 1, arp: 1, seed: 45, leadVol: 0.12 },
    dark: { bpm: 76, root: 57, scale: 'minor', prog: [0, 5, 3, 4], lead: 'triangle', bass: 'sine', drums: 1, arp: 2, seed: 58, leadVol: 0.10 },
    castle: { bpm: 132, root: 55, scale: 'harm', prog: [0, 5, 3, 4], lead: 'square', bass: 'sawtooth', drums: 3, arp: 1, seed: 61, leadVol: 0.05 },
    boss: { bpm: 150, root: 52, scale: 'harm', prog: [0, 0, 5, 4], lead: 'sawtooth', bass: 'sawtooth', drums: 3, arp: 1, seed: 77, leadVol: 0.045 },
    final: { bpm: 164, root: 50, scale: 'harm', prog: [0, 5, 1, 4], lead: 'square', bass: 'sawtooth', drums: 3, arp: 1, seed: 89, leadVol: 0.05 },
    ending: { bpm: 84, root: 60, scale: 'major', prog: [0, 5, 3, 4], lead: 'triangle', bass: 'triangle', drums: 1, arp: 2, seed: 99, leadVol: 0.11 },
  };

  function degToMidi(tr, deg, oct) {
    const sc = SCALES[tr.scale];
    const o = Math.floor(deg / 7), i = ((deg % 7) + 7) % 7;
    return tr.root + (oct + o) * 12 + sc[i];
  }

  /** Gera uma melodia de 4 compassos (forma A B A' C) a partir de uma semente. */
  function genMelody(tr) {
    const r = U.rng(tr.seed);
    let deg = 0;
    const bar = (b, cadence) => {
      const arr = [];
      const chord = tr.prog[b % tr.prog.length];
      for (let s = 0; s < 16; s++) {
        if (cadence && s >= 12) break;
        const strong = s % 4 === 0;
        const p = strong ? 0.78 : s % 2 === 0 ? 0.38 : 0.14;
        if (r() < p) {
          if (strong) deg = chord + [0, 2, 4][(r() * 3) | 0];
          else deg += [-1, 1, -2, 2, 1, -1][(r() * 6) | 0];
          deg = U.clamp(deg, -2, 11);
          const len = strong && r() < 0.4 ? 3 : r() < 0.5 ? 2 : 1;
          arr.push({ s, deg, len });
        }
      }
      if (cadence) arr.push({ s: 12, deg: tr.prog[0] + 7 * (r() < 0.5 ? 0 : 1) - (r() < 0.5 ? 0 : 3), len: 4 });
      return arr;
    };
    const b0 = bar(0), b1 = bar(1), b3 = bar(3, true);
    const shift = tr.prog[2] - tr.prog[0];
    const b2 = b0.map((n) => ({ s: n.s, deg: U.clamp(n.deg + shift, -2, 12), len: n.len }));
    return [b0, b1, b2, b3];
  }

  const Sound = (LRP.Sound = {
    ctx: null, master: null, musicBus: null, sfxBus: null, noiseBuf: null,
    musicVol: 0.6, sfxVol: 0.8,
    track: null, trackName: null, mel: null, step: 0, nextTime: 0, timer: null,
    last: {},

    /** Cria/retoma o AudioContext. Deve ser chamado em um gesto do usuário. */
    init() {
      if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); return; }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try { this.ctx = new AC(); } catch (e) { this.ctx = null; return; }
      const c = this.ctx;
      this.master = c.createGain(); this.master.gain.value = 0.9;
      const comp = c.createDynamicsCompressor();
      comp.threshold.value = -14; comp.ratio.value = 4;
      this.master.connect(comp); comp.connect(c.destination);
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3200;
      this.musicBus = c.createGain(); this.musicBus.connect(lp); lp.connect(this.master);
      this.sfxBus = c.createGain(); this.sfxBus.connect(this.master);
      const len = c.sampleRate;
      this.noiseBuf = c.createBuffer(1, len, c.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.applyVolumes();
      this.timer = setInterval(() => this.tick(), 25);
      if (this.pending) { const p = this.pending; this.pending = null; this.playMusic(p); }
    },
    setVolumes(m, s) { this.musicVol = m; this.sfxVol = s; this.applyVolumes(); },
    applyVolumes() {
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      this.musicBus.gain.setTargetAtTime(this.musicVol * 0.55, t, 0.05);
      this.sfxBus.gain.setTargetAtTime(this.sfxVol * 0.75, t, 0.02);
    },
    suspend() { if (this.ctx && this.ctx.state === 'running') this.ctx.suspend().catch(() => {}); },
    resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); },

    /* ---------- primitivas ---------- */
    osc(type, freq, t0, dur, vol, freqEnd, dest, attack) {
      const c = this.ctx;
      const o = c.createOscillator(), g = c.createGain();
      o.type = type;
      o.frequency.setValueAtTime(freq, t0);
      if (freqEnd) o.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + dur);
      const a = attack || 0.005;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + a);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(dest || this.sfxBus);
      o.start(t0); o.stop(t0 + dur + 0.05);
    },
    noise(t0, dur, vol, ftype, freq, freqEnd, dest, q) {
      const c = this.ctx;
      const s = c.createBufferSource(); s.buffer = this.noiseBuf;
      const f = c.createBiquadFilter(); f.type = ftype || 'lowpass';
      f.frequency.setValueAtTime(freq || 1000, t0);
      if (freqEnd) f.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), t0 + dur);
      if (q) f.Q.value = q;
      const g = c.createGain();
      g.gain.setValueAtTime(Math.max(0.0002, vol), t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      s.connect(f); f.connect(g); g.connect(dest || this.sfxBus);
      s.start(t0, Math.random() * 0.5); s.stop(t0 + dur + 0.05);
    },
    seq(notes, type, step, vol, t0) {
      notes.forEach((n, i) => { if (n) this.osc(type, n, t0 + i * step, step * 1.6, vol); });
    },

    /* ---------- efeitos sonoros ---------- */
    sfx(name) {
      if (!this.ctx || this.sfxVol <= 0 || this.ctx.state !== 'running') return;
      const t = this.ctx.currentTime;
      if (this.last[name] && t - this.last[name] < 0.03) return;
      this.last[name] = t;
      switch (name) {
        case 'jump': this.osc('square', 280, t, 0.13, 0.12, 620); break;
        case 'djump': this.osc('triangle', 480, t, 0.16, 0.2, 1100); this.osc('triangle', 720, t + 0.04, 0.14, 0.12, 1500); break;
        case 'walljump': this.osc('square', 360, t, 0.1, 0.1, 760); this.noise(t, 0.06, 0.12, 'bandpass', 1800); break;
        case 'land': this.noise(t, 0.08, 0.16, 'lowpass', 500); break;
        case 'coin': this.osc('square', 988, t, 0.07, 0.09); this.osc('square', 1319, t + 0.06, 0.16, 0.09); break;
        case 'gem': this.seq([1047, 1319, 1568, 2093], 'triangle', 0.06, 0.16, t); break;
        case 'swing': this.noise(t, 0.12, 0.14, 'bandpass', 1400, 3600, null, 2); break;
        case 'hit': this.osc('square', 240, t, 0.1, 0.14, 110); this.noise(t, 0.06, 0.12, 'lowpass', 1500); break;
        case 'stomp': this.osc('square', 420, t, 0.13, 0.14, 120); this.noise(t, 0.08, 0.15, 'lowpass', 900); break;
        case 'pop': this.osc('triangle', 620, t, 0.2, 0.18, 70); this.noise(t, 0.16, 0.12, 'lowpass', 1200, 200); break;
        case 'hurt': this.osc('sawtooth', 320, t, 0.32, 0.16, 90); this.noise(t, 0.12, 0.12, 'bandpass', 700); break;
        case 'death': this.seq([660, 554, 466, 392, 330, 262], 'square', 0.11, 0.1, t); break;
        case 'special': this.osc('sawtooth', 280, t, 0.28, 0.1, 1300); this.osc('triangle', 600, t, 0.3, 0.14, 2400); break;
        case 'dash': this.noise(t, 0.22, 0.22, 'bandpass', 900, 220, null, 1.2); this.osc('sine', 500, t, 0.15, 0.08, 200); break;
        case 'spring': this.osc('triangle', 190, t, 0.3, 0.22, 920); this.osc('sine', 380, t + 0.02, 0.25, 0.08, 1400); break;
        case 'checkpoint': this.seq([523, 659, 784, 1047], 'square', 0.08, 0.08, t); break;
        case 'key': this.seq([880, 1175, 1568, 1760], 'triangle', 0.07, 0.15, t); break;
        case 'chest': this.seq([523, 659, 784, 1047, 1319, 1568, 2093], 'triangle', 0.06, 0.15, t); break;
        case 'heart': this.seq([660, 880, 1320], 'triangle', 0.07, 0.16, t); break;
        case 'life': this.seq([784, 988, 1175, 1568, 1976], 'square', 0.07, 0.08, t); break;
        case 'powerup': case 'ability':
          this.seq([392, 523, 659, 784, 1047, 1319, 1568, 2093], 'triangle', 0.08, 0.16, t);
          this.seq([196, 262, 330, 392], 'square', 0.16, 0.05, t); break;
        case 'break': this.noise(t, 0.28, 0.28, 'lowpass', 1800, 200); this.osc('square', 160, t, 0.15, 0.1, 60); break;
        case 'crumble': this.noise(t, 0.3, 0.12, 'lowpass', 700, 150); break;
        case 'shoot': this.osc('square', 720, t, 0.1, 0.07, 300); break;
        case 'fire': this.noise(t, 0.25, 0.14, 'highpass', 1500, 400); this.osc('sawtooth', 200, t, 0.2, 0.06, 90); break;
        case 'explode': this.noise(t, 0.6, 0.35, 'lowpass', 1000, 80); this.osc('sine', 130, t, 0.5, 0.3, 30); break;
        case 'bossHit': this.osc('square', 190, t, 0.16, 0.18, 80); this.noise(t, 0.12, 0.2, 'lowpass', 1600); break;
        case 'roar': this.osc('sawtooth', 130, t, 1.0, 0.18, 60, null, 0.1); this.osc('sawtooth', 97, t, 1.0, 0.14, 50, null, 0.1); this.noise(t, 0.9, 0.18, 'lowpass', 500, 150); break;
        case 'block': this.osc('square', 1800, t, 0.05, 0.08); this.osc('square', 2600, t + 0.02, 0.05, 0.06); break;
        case 'select': this.osc('square', 660, t, 0.04, 0.06); break;
        case 'confirm': this.osc('square', 880, t, 0.06, 0.08); this.osc('square', 1320, t + 0.05, 0.09, 0.08); break;
        case 'back': this.osc('square', 440, t, 0.08, 0.07, 300); break;
        case 'pause': this.osc('square', 660, t, 0.07, 0.07); this.osc('square', 440, t + 0.08, 0.1, 0.07); break;
        case 'victory':
          this.seq([523, 659, 784, 1047, 0, 784, 1047, 1319], 'square', 0.11, 0.09, t);
          this.seq([262, 330, 392, 523, 0, 392, 523, 659], 'triangle', 0.11, 0.12, t); break;
        case 'gameover': this.seq([392, 0, 349, 0, 311, 0, 262], 'triangle', 0.16, 0.18, t); break;
        case 'splash': this.noise(t, 0.35, 0.22, 'bandpass', 900, 300, null, 0.8); break;
        case 'warn': this.osc('square', 880, t, 0.08, 0.07); this.osc('square', 880, t + 0.14, 0.08, 0.07); break;
        case 'wind': this.noise(t, 1.6, 0.12, 'bandpass', 300, 900, null, 0.7); break;
        case 'achievement': this.seq([1047, 1319, 1568, 2093], 'triangle', 0.07, 0.14, t); break;
        case 'shock': this.osc('sine', 90, t, 0.45, 0.32, 35); this.noise(t, 0.3, 0.18, 'lowpass', 400); break;
        case 'teleport': this.osc('sine', 1300, t, 0.3, 0.12, 180); this.osc('triangle', 300, t, 0.3, 0.06, 1500); break;
        case 'charge': this.osc('sawtooth', 120, t, 0.7, 0.06, 900, null, 0.2); break;
        case 'laser': this.osc('sawtooth', 70, t, 0.8, 0.12, 60, null, 0.05); this.noise(t, 0.7, 0.12, 'bandpass', 2400); break;
        case 'thunder': this.noise(t, 0.5, 0.3, 'lowpass', 2500, 100); break;
        default: break;
      }
    },

    /* ---------- música ---------- */
    playMusic(name) {
      if (!this.ctx) { this.pending = name; return; }
      if (this.trackName === name) return;
      this.trackName = name;
      this.track = TRACKS[name] || null;
      if (!this.track) return;
      if (!this.track._mel) this.track._mel = genMelody(this.track);
      this.mel = this.track._mel;
      this.step = 0;
      this.nextTime = this.ctx.currentTime + 0.08;
    },
    stopMusic() { this.trackName = null; this.track = null; this.pending = null; },
    tick() {
      if (!this.ctx || !this.track || this.ctx.state !== 'running') return;
      const ahead = this.ctx.currentTime + 0.14;
      if (this.nextTime < this.ctx.currentTime - 0.3) this.nextTime = this.ctx.currentTime + 0.02;
      while (this.nextTime < ahead) {
        this.scheduleStep(this.step, this.nextTime);
        this.nextTime += 60 / this.track.bpm / 4;
        this.step = (this.step + 1) % 64;
      }
    },
    note(type, freq, t, dur, vol) { this.osc(type, freq, t, dur, vol, 0, this.musicBus, 0.01); },
    scheduleStep(i, t) {
      const tr = this.track;
      if (this.musicVol <= 0) return;
      const bar = (i >> 4) & 3, s = i & 15;
      const chord = tr.prog[bar];
      const sd = 60 / tr.bpm / 4;
      if (s % 4 === 0 || (tr.drums >= 3 && s % 4 === 2)) this.note(tr.bass, mtof(degToMidi(tr, chord, -2)), t, sd * (s % 4 === 0 ? 2.2 : 1), 0.13);
      if (tr.arp === 1 || s % 2 === 0) {
        const tones = [0, 2, 4, 7];
        const idx = tr.arp === 1 ? s % 4 : (s >> 1) % 4;
        this.note('triangle', mtof(degToMidi(tr, chord + tones[idx], 0)), t, sd * 0.9, 0.035);
      }
      const notes = this.mel[bar];
      for (let k = 0; k < notes.length; k++) {
        const n = notes[k];
        if (n.s === s) this.note(tr.lead, mtof(degToMidi(tr, n.deg, 0) + 12), t, sd * n.len * 0.95, tr.leadVol);
      }
      if (tr.drums) {
        if (s === 0 || s === 8 || (tr.drums >= 3 && (s === 6 || s === 10))) {
          this.osc('sine', 150, t, 0.16, tr.drums >= 3 ? 0.34 : 0.24, 45, this.musicBus);
        }
        if (tr.drums >= 2 && (s === 4 || s === 12)) this.noise(t, 0.13, 0.16, 'bandpass', 1800, 900, this.musicBus, 0.8);
        if (tr.drums >= 2 ? s % 2 === 0 : s % 4 === 2) this.noise(t, 0.04, s % 4 === 2 ? 0.06 : 0.035, 'highpass', 7000, 0, this.musicBus);
      }
    },
  });
})();
