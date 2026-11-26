// Motor de regras — funções puras sobre um estado JSON simples.
// O mesmo estado poderá ser salvo no Firebase para partidas online.
import { CARDS, CARD_BY_ID, ATTR_KEYS } from './cards.js';

export const HARD_ROUND_LIMIT = 400; // evita partidas infinitas no modo clássico

// Gerador pseudoaleatório com semente (mulberry32): mesma semente => mesma partida.
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle(arr, rand) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const clone = s => JSON.parse(JSON.stringify(s));

/**
 * Cria uma partida.
 * perPlayer: cartas por jogador (16, 24, 32 ou 'all' = metade do baralho).
 * maxRounds: null (clássico, até alguém ficar sem cartas) ou número de rodadas.
 * A carta Super Trunfo sempre entra no sorteio.
 */
export function newGame({ seed = Date.now(), perPlayer = 16, maxRounds = null, first = null, players = ['p1', 'p2'] } = {}) {
  const rand = rng(seed);
  const half = Math.floor(CARDS.length / 2);
  const n = perPlayer === 'all' ? half : Math.min(Number(perPlayer) || 16, half);
  const trunfo = CARDS.find(c => c.trunfo).id;
  const others = shuffle(CARDS.filter(c => !c.trunfo).map(c => c.id), rand).slice(0, n * 2 - 1);
  const ids = shuffle([trunfo, ...others], rand);
  const starter = first ?? (rand() < 0.5 ? players[0] : players[1]);
  return {
    v: 1,
    seed,
    players,
    perPlayer: n,
    decks: { [players[0]]: ids.slice(0, n), [players[1]]: ids.slice(n) },
    pot: [],
    turn: starter,
    round: 1,
    maxRounds,
    phase: 'choose', // choose -> reveal -> (choose | over)
    last: null,
    winner: null,
    endReason: null,
  };
}

export const other = (state, p) => (state.players[0] === p ? state.players[1] : state.players[0]);
export const topCard = (state, p) => CARD_BY_ID[state.decks[p][0]];
export const count = (state, p) => state.decks[p].length;

/** Compara duas cartas no atributo. r: 1 = a vence, -1 = b vence, 0 = empate. */
export function compare(a, b, attr) {
  if (a.trunfo && !b.trunfo) return b.group === 'A' ? { r: -1, reason: 'grupoA' } : { r: 1, reason: 'trunfo' };
  if (b.trunfo && !a.trunfo) return a.group === 'A' ? { r: 1, reason: 'grupoA' } : { r: -1, reason: 'trunfo' };
  const d = a[attr] - b[attr];
  return { r: Math.sign(d), reason: d === 0 ? 'empate' : 'valor' };
}

/** Jogador da vez escolhe o atributo; a rodada é resolvida. */
export function play(state, attr, by = state.turn) {
  if (state.phase !== 'choose') throw new Error('Não é hora de escolher atributo');
  if (by !== state.turn) throw new Error('Não é a sua vez');
  if (!ATTR_KEYS.includes(attr)) throw new Error('Atributo inválido');
  const s = clone(state);
  const p = s.turn;
  const q = other(s, p);
  const cp = s.decks[p].shift();
  const cq = s.decks[q].shift();
  const { r, reason } = compare(CARD_BY_ID[cp], CARD_BY_ID[cq], attr);
  let winner;
  let won = [];
  if (r === 0) {
    s.pot.push(cp, cq);
    winner = 'tie';
  } else {
    winner = r > 0 ? p : q;
    won = r > 0 ? [cp, cq, ...s.pot] : [cq, cp, ...s.pot];
    s.decks[winner].push(...won);
    s.pot = [];
    s.turn = winner;
  }
  s.last = { round: s.round, attr, chooser: p, cards: { [p]: cp, [q]: cq }, winner, reason, won: won.length, pot: s.pot.length };
  s.phase = 'reveal';
  return s;
}

/** Fecha a rodada: segue para a próxima ou encerra a partida. */
export function advance(state) {
  if (state.phase !== 'reveal') return state;
  const s = clone(state);
  const [a, b] = s.players;
  const na = s.decks[a].length;
  const nb = s.decks[b].length;
  const limit = s.maxRounds ?? HARD_ROUND_LIMIT;
  const decide = () => (na === nb ? 'tie' : na > nb ? a : b);
  if (na === 0 || nb === 0) {
    s.phase = 'over';
    s.winner = decide();
    s.endReason = 'cartas';
  } else if (s.round >= limit) {
    s.phase = 'over';
    s.winner = decide();
    s.endReason = 'rodadas';
  } else {
    s.round += 1;
    s.phase = 'choose';
  }
  return s;
}

/** Total de cartas em jogo (para conferência). */
export const totalCards = s => s.players.reduce((t, p) => t + s.decks[p].length, 0) + s.pot.length;
