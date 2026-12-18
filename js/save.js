/* ============================================================
 * save.js — Progressão e salvamento automático (localStorage).
 * Guarda fases concluídas, recordes, moedas, gemas, habilidades,
 * melhorias, conquistas, estatísticas e configurações.
 * Se o localStorage estiver indisponível (modo privado / iframe
 * restrito) usa memória, sem quebrar o jogo.
 * ============================================================ */
(function () {
  'use strict';
  const LRP = window.LRP;
  const KEY = 'lendas-do-reino-perdido:save:v1';

  const Store = {
    ok: false, mem: {},
    test() {
      try { const k = '__lrp_test__'; localStorage.setItem(k, '1'); localStorage.removeItem(k); this.ok = true; }
      catch (e) { this.ok = false; }
    },
    get(k) {
      if (this.ok) { try { return localStorage.getItem(k); } catch (e) { /* cai na memória */ } }
      return Object.prototype.hasOwnProperty.call(this.mem, k) ? this.mem[k] : null;
    },
    set(k, v) {
      this.mem[k] = v;
      if (this.ok) { try { localStorage.setItem(k, v); } catch (e) { /* cota cheia: mantém memória */ } }
    },
    del(k) {
      delete this.mem[k];
      if (this.ok) { try { localStorage.removeItem(k); } catch (e) { /* ignora */ } }
    },
  };

  function defaults() {
    return {
      v: 1,
      started: false,
      finished: false,
      lives: 3,
      coins: 0,             // moedas na bolsa (gastas na loja)
      coinLife: 0,          // contador para vida extra a cada 100 moedas
      abilities: { doubleJump: false, special: false, dash: false, lantern: false },
      upgrades: { heart: 0, energy: 0, blade: 0 },
      bonusHeart: 0,
      levels: {},           // id -> {done, best, time, grade, gems:[], chest}
      achievements: {},     // id -> timestamp
      stats: { enemies: 0, stomps: 0, deaths: 0, jumps: 0, bosses: 0, coinsTotal: 0, playTime: 0, purchases: 0 },
      lastLevel: '1-1',
      settings: { music: 0.6, sfx: 0.8, shake: true, touch: 'auto', fps: false },
      savedAt: 0,
    };
  }

  function merge(base, src) {
    if (!src || typeof src !== 'object') return base;
    for (const k of Object.keys(src)) {
      const b = base[k], s = src[k];
      if (b && typeof b === 'object' && !Array.isArray(b) && s && typeof s === 'object' && !Array.isArray(s)) merge(b, s);
      else if (s !== undefined) base[k] = s;
    }
    return base;
  }

  const ACH = [
    { id: 'first', name: 'Primeiros Passos', desc: 'Conclua sua primeira fase.' },
    { id: 'djump', name: 'Asas do Vento', desc: 'Desperte o Pulo Duplo.' },
    { id: 'coins100', name: 'Bolsa Tilintante', desc: 'Junte 100 moedas no total.' },
    { id: 'coins1000', name: 'Tesouro Real', desc: 'Junte 1000 moedas no total.' },
    { id: 'gems5', name: 'Olhos de Cristal', desc: 'Encontre 5 gemas raras.' },
    { id: 'chest', name: 'Caçador de Relíquias', desc: 'Abra um baú secreto com uma chave.' },
    { id: 'stomp25', name: 'Pisoteador', desc: 'Derrote 25 inimigos pulando sobre eles.' },
    { id: 'enemies100', name: 'Guerreiro da Aurora', desc: 'Derrote 100 inimigos.' },
    { id: 'nodamage', name: 'Intocável', desc: 'Conclua uma fase sem sofrer dano.' },
    { id: 'rankS', name: 'Lendário', desc: 'Obtenha classificação S em uma fase.' },
    { id: 'boss1', name: 'Guardião da Floresta', desc: 'Derrote o Ancião Raiz.' },
    { id: 'bossclean', name: 'Dança Perfeita', desc: 'Derrote um chefe sem ser atingido.' },
    { id: 'shop', name: 'Freguês da Forja', desc: 'Compre uma melhoria na loja.' },
    { id: 'hero', name: 'Lenda Viva', desc: 'Derrote o Rei do Caos e restaure a Aurora.' },
  ];

  const Save = (LRP.Save = {
    data: null, ACH, Store, KEY,

    load() {
      Store.test();
      let d = defaults();
      const raw = Store.get(KEY);
      if (raw) {
        try { d = merge(d, JSON.parse(raw)); } catch (e) { d = defaults(); }
      }
      this.data = d;
    },
    write() {
      this.data.savedAt = Date.now();
      try { Store.set(KEY, JSON.stringify(this.data)); } catch (e) { /* ignora */ }
    },
    hasProgress() { return !!this.data.started; },

    /** Novo jogo: mantém configurações e conquistas. */
    newGame() {
      const keep = { settings: this.data.settings, achievements: this.data.achievements };
      this.data = defaults();
      this.data.settings = keep.settings;
      this.data.achievements = keep.achievements;
      this.data.started = true;
      this.write();
    },
    /** Apaga todo o progresso (mantém configurações). */
    wipe() {
      const s = this.data.settings;
      this.data = defaults();
      this.data.settings = s;
      this.write();
    },

    levelRec(id) {
      if (!this.data.levels[id]) this.data.levels[id] = { done: false, best: 0, time: 0, grade: '', gems: [], chest: false };
      return this.data.levels[id];
    },
    levelIndex(id) { return LRP.LEVELS.findIndex((l) => l.id === id); },
    isUnlocked(id) {
      const i = this.levelIndex(id);
      if (i <= 0) return true;
      const prev = this.data.levels[LRP.LEVELS[i - 1].id];
      return !!(prev && prev.done) || !!(this.data.levels[id] && this.data.levels[id].done);
    },
    worldUnlocked(w) {
      const first = LRP.LEVELS.find((l) => l.world === w);
      return !!first && this.isUnlocked(first.id);
    },
    nextLevelId(id) {
      const i = this.levelIndex(id);
      return i >= 0 && i < LRP.LEVELS.length - 1 ? LRP.LEVELS[i + 1].id : null;
    },
    /** Fase sugerida para "Continuar": a primeira não concluída. */
    continueLevelId() {
      for (const l of LRP.LEVELS) {
        if (!this.isUnlocked(l.id)) break;
        const r = this.data.levels[l.id];
        if (!r || !r.done) return l.id;
      }
      return this.data.lastLevel || LRP.LEVELS[LRP.LEVELS.length - 1].id;
    },
    totalGems() {
      let n = 0;
      for (const id in this.data.levels) n += (this.data.levels[id].gems || []).length;
      return n;
    },
    maxHearts() { return 3 + this.data.upgrades.heart + this.data.bonusHeart; },
    maxEnergy() { return 100 + 25 * this.data.upgrades.energy; },
    bladeDamage() { return 1 + this.data.upgrades.blade; },

    unlock(id) {
      if (this.data.achievements[id]) return;
      const a = ACH.find((x) => x.id === id);
      if (!a) return;
      this.data.achievements[id] = Date.now();
      this.write();
      if (LRP.UI) LRP.UI.toast('Conquista: ' + a.name, a.desc);
      if (LRP.Sound) LRP.Sound.sfx('achievement');
    },
    /** Verifica conquistas baseadas em estatísticas acumuladas. */
    checkStats() {
      const s = this.data.stats;
      if (s.coinsTotal >= 100) this.unlock('coins100');
      if (s.coinsTotal >= 1000) this.unlock('coins1000');
      if (s.stomps >= 25) this.unlock('stomp25');
      if (s.enemies >= 100) this.unlock('enemies100');
      if (this.totalGems() >= 5) this.unlock('gems5');
    },
  });
})();
