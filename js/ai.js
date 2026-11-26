// Escolha de atributo do computador.
import { CARDS, ATTR_KEYS } from './cards.js';

// Para cada atributo, a lista ordenada de valores do baralho (para calcular percentil).
const SORTED = Object.fromEntries(ATTR_KEYS.map(k => [k, CARDS.map(c => c[k]).sort((x, y) => x - y)]));

/** Fração das cartas do baralho que esta carta supera no atributo (0 a 1). */
export function percentile(card, key) {
  const arr = SORTED[key];
  let below = 0;
  for (const v of arr) if (v < card[key]) below++;
  return below / (arr.length - 1);
}

const pickMax = (scores, rand) => {
  const best = Math.max(...scores.map(s => s.v));
  const tops = scores.filter(s => s.v === best);
  return tops[Math.floor(rand() * tops.length)].key;
};

/**
 * level: 'facil' (aleatório), 'normal' (maior nota), 'dificil' (atributo mais raro de ser batido).
 */
export function chooseAttr(card, level = 'normal', rand = Math.random) {
  if (level === 'facil') return ATTR_KEYS[Math.floor(rand() * ATTR_KEYS.length)];
  if (level === 'normal') return pickMax(ATTR_KEYS.map(key => ({ key, v: card[key] })), rand);
  return pickMax(ATTR_KEYS.map(key => ({ key, v: percentile(card, key) })), rand);
}
