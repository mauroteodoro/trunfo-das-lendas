// Camada de dados. Hoje usa o armazenamento do navegador (localStorage).
// Todas as funções são assíncronas para que, no modo online, basta trocar
// a implementação por Firebase sem mexer nas telas.

const KEY = 'trunfo-das-lendas:v1';

const DEFAULT = {
  settings: { level: 'normal', perPlayer: 16, mode: 'classico', first: 'sorteio', name: 'Você' },
  stats: { played: 0, wins: 0, losses: 0, ties: 0, streak: 0, bestStreak: 0, roundsWon: 0, roundsPlayed: 0 },
  game: null,
};

function read() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return structuredClone(DEFAULT);
    const data = JSON.parse(raw);
    return {
      settings: { ...DEFAULT.settings, ...data.settings },
      stats: { ...DEFAULT.stats, ...data.stats },
      game: data.game ?? null,
    };
  } catch {
    return structuredClone(DEFAULT);
  }
}

function write(data) {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    /* armazenamento indisponível (aba anônima etc.) — o jogo segue sem salvar */
  }
}

export const store = {
  async getSettings() {
    return read().settings;
  },
  async saveSettings(settings) {
    const d = read();
    d.settings = { ...d.settings, ...settings };
    write(d);
    return d.settings;
  },
  async getStats() {
    return read().stats;
  },
  /** result: 'win' | 'loss' | 'tie' */
  async recordGame(result, { roundsWon = 0, roundsPlayed = 0 } = {}) {
    const d = read();
    const s = d.stats;
    s.played++;
    if (result === 'win') { s.wins++; s.streak++; s.bestStreak = Math.max(s.bestStreak, s.streak); }
    else if (result === 'loss') { s.losses++; s.streak = 0; }
    else { s.ties++; }
    s.roundsWon += roundsWon;
    s.roundsPlayed += roundsPlayed;
    d.game = null;
    write(d);
    return s;
  },
  async resetStats() {
    const d = read();
    d.stats = structuredClone(DEFAULT.stats);
    write(d);
  },
  async saveGame(game) {
    const d = read();
    d.game = game;
    write(d);
  },
  async loadGame() {
    return read().game;
  },
  async clearGame() {
    const d = read();
    d.game = null;
    write(d);
  },
};
