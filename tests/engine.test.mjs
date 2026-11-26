// Testes do motor: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { CARDS, CARD_BY_ID, ATTR_KEYS, GROUPS } from '../js/cards.js';
import { newGame, play, advance, compare, totalCards, topCard } from '../js/engine.js';
import { chooseAttr } from '../js/ai.js';

test('baralho: 128 cartas, 16 por grupo, ids e nomes únicos, notas 0–100, 1 super trunfo', () => {
  assert.equal(CARDS.length, 128);
  for (const g of Object.keys(GROUPS)) assert.equal(CARDS.filter(c => c.group === g).length, 16, g);
  assert.equal(new Set(CARDS.map(c => c.id)).size, 128);
  assert.equal(new Set(CARDS.map(c => c.name)).size, 128);
  for (const c of CARDS) for (const k of ATTR_KEYS) assert.ok(Number.isInteger(c[k]) && c[k] >= 0 && c[k] <= 100, `${c.name} ${k}`);
  assert.equal(CARDS.filter(c => c.trunfo).length, 1);
  for (const c of CARDS) assert.ok(c.country && c.flag && c.era, c.name);
});

test('super trunfo vence todos menos o grupo A', () => {
  const st = CARDS.find(c => c.trunfo);
  for (const c of CARDS.filter(x => !x.trunfo)) {
    for (const k of ATTR_KEYS) {
      const { r } = compare(st, c, k);
      assert.equal(r, c.group === 'A' ? -1 : 1, `${c.name} ${k}`);
      assert.equal(compare(c, st, k).r, -r);
    }
  }
});

test('comparação normal e empate', () => {
  const a = CARD_BY_ID.B1, b = CARD_BY_ID.H2;
  assert.equal(compare(a, b, 'def').r, 1);
  assert.equal(compare(a, b, 'vel').r, -1);
  assert.equal(compare(a, a, 'atq').reason, 'empate');
});

test('nova partida: tamanhos, super trunfo incluso, determinística pela semente', () => {
  for (const n of [16, 24, 32, 'all']) {
    const g = newGame({ seed: 42, perPlayer: n });
    const expected = n === 'all' ? 64 : n;
    assert.equal(g.decks.p1.length, expected);
    assert.equal(g.decks.p2.length, expected);
    const all = [...g.decks.p1, ...g.decks.p2];
    assert.equal(new Set(all).size, expected * 2);
    assert.ok(all.includes(CARDS.find(c => c.trunfo).id));
  }
  assert.deepEqual(newGame({ seed: 7 }), newGame({ seed: 7 }));
  assert.notDeepEqual(newGame({ seed: 7 }).decks, newGame({ seed: 8 }).decks);
});

test('rodada: vencedor leva as cartas e joga a próxima; jogada fora da vez falha', () => {
  let g = newGame({ seed: 1, first: 'p1' });
  assert.throws(() => play(g, 'atq', 'p2'));
  assert.throws(() => play(g, 'xyz'));
  const before = totalCards(g);
  const c1 = topCard(g, 'p1'), c2 = topCard(g, 'p2');
  g = play(g, 'atq');
  assert.throws(() => play(g, 'atq'));
  assert.equal(totalCards(g), before);
  const { r } = compare(c1, c2, 'atq');
  if (r === 1) { assert.equal(g.last.winner, 'p1'); assert.equal(g.turn, 'p1'); assert.equal(g.decks.p1.at(-1), c2.id); }
  if (r === -1) { assert.equal(g.last.winner, 'p2'); assert.equal(g.turn, 'p2'); }
  if (r === 0) { assert.equal(g.pot.length, 2); }
});

test('empate vai para o monte e o próximo vencedor leva tudo', () => {
  let g = newGame({ seed: 3, first: 'p1' });
  // força um empate colocando a mesma nota: usa duas cartas com mesmo valor
  const pairs = [];
  for (const a of CARDS) for (const b of CARDS) if (a.id < b.id && !a.trunfo && !b.trunfo && a.atq === b.atq) pairs.push([a.id, b.id]);
  const [x, y] = pairs[0];
  g.decks.p1 = [x, 'B1']; g.decks.p2 = [y, 'H2'];
  g = play(g, 'atq');
  assert.equal(g.last.winner, 'tie');
  assert.equal(g.pot.length, 2);
  assert.equal(g.turn, 'p1');
  g = advance(g);
  g = play(g, 'def'); // Maldini (98) x Mbappé (36)
  assert.equal(g.last.winner, 'p1');
  assert.equal(g.last.won, 4);
  assert.equal(g.decks.p1.length, 4);
  g = advance(g);
  assert.equal(g.phase, 'over');
  assert.equal(g.winner, 'p1');
});

test('partidas completas terminam e conservam as cartas (CPU x CPU, todos os níveis)', () => {
  for (let seed = 1; seed <= 300; seed++) {
    const lv = ['facil', 'normal', 'dificil'][seed % 3];
    const per = [16, 24, 32, 'all'][seed % 4];
    let g = newGame({ seed, perPlayer: per, maxRounds: seed % 5 === 0 ? 20 : null });
    const total = totalCards(g);
    while (g.phase !== 'over') {
      g = play(g, chooseAttr(topCard(g, g.turn), lv));
      assert.equal(totalCards(g), total);
      g = advance(g);
    }
    assert.ok(['p1', 'p2', 'tie'].includes(g.winner));
    if (g.maxRounds) assert.ok(g.round <= 20);
  }
});

test('IA difícil escolhe defesa para goleiro e ninguém escolhe atributo inexistente', () => {
  assert.equal(chooseAttr(CARD_BY_ID.A1, 'dificil'), 'def');
  for (const c of CARDS) for (const lv of ['facil', 'normal', 'dificil']) assert.ok(ATTR_KEYS.includes(chooseAttr(c, lv)));
});
