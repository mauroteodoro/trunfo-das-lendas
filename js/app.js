// Interface do Trunfo das Lendas.
import { CARDS, CARD_BY_ID, ATTRS, GROUPS } from './cards.js';
import { newGame, play, advance, topCard, count } from './engine.js';
import { chooseAttr } from './ai.js';
import { store } from './storage.js';
import { avatarHTML } from './avatar.js';

const $ = sel => document.querySelector(sel);
const $$ = sel => [...document.querySelectorAll(sel)];
const ME = 'p1';
const CPU = 'p2';
const CPU_DELAY = 900;
const LEVEL_LABEL = { facil: 'Fácil', normal: 'Normal', dificil: 'Difícil' };
const QUICK_ROUNDS = 20;
const CLASSIC_LENGTH = {
  16: 'Costuma durar cerca de 45 rodadas.',
  24: 'Costuma durar cerca de 90 rodadas.',
  32: 'Partida longa: cerca de 160 rodadas.',
  all: 'Partida muito longa (até 400 rodadas). Para jogar com todas as cartas, prefira o modo Rápido.',
};

let settings;
let game = null;
let busy = false; // trava toques enquanto o computador joga ou a revelação anima
let current = 'home';

// ---------- Carta ----------
function cardHTML(card, { sm = false, selectable = false, hlAttr = null, hlClass = '' } = {}) {
  const g = GROUPS[card.group];
  const attrs = ATTRS.map(a => {
    const cls = ['attr', a.key === hlAttr ? 'hl ' + hlClass : ''].join(' ').trim();
    const inner = `<span>${a.label}</span><span class="bar-v"><i style="width:${card[a.key]}%"></i></span><b>${card[a.key]}</b>`;
    return `<li>${selectable ? `<button class="${cls}" data-attr="${a.key}">${inner}</button>` : `<div class="${cls}">${inner}</div>`}</li>`;
  }).join('');
  return `<article class="card g-${card.group}${card.trunfo ? ' trunfo' : ''}${sm ? ' sm' : ''}${selectable ? ' selectable' : ''}" data-id="${card.id}">
    <header class="card-top"><span class="code">${card.id}</span><span class="gname">${g.name}</span><span class="flag">${card.flag}</span></header>
    <div style="position:relative">${card.trunfo ? '<span class="st-badge">★ SUPER TRUNFO</span>' : ''}${avatarHTML(card)}</div>
    <div class="ident"><h3>${card.name}</h3><p>${card.pos}<span class="ctry"> · ${card.country}</span> · Anos ${card.era}</p></div>
    <ul class="attrs">${attrs}</ul>
    ${card.trunfo ? '<p class="st-rule">Vence todas as cartas, menos as do grupo A</p>' : ''}
  </article>`;
}

// ---------- Navegação ----------
function show(id, push = true) {
  $$('[data-screen]').forEach(s => (s.hidden = s.id !== id));
  current = id;
  if (push) history.pushState({ screen: id }, '', '#' + (id === 'home' ? '' : id));
  window.scrollTo(0, 0);
  if (id === 'home') renderHome();
  if (id === 'setup') renderSetup();
  if (id === 'album') renderAlbum();
  if (id === 'stats') renderStats();
}

function goBack() {
  if (current === 'game') return confirmLeave();
  history.length > 1 && history.state?.screen && history.state.screen !== 'home' ? history.back() : show('home');
}

window.addEventListener('popstate', e => {
  if (!$('#modal').hidden) { closeModal(false); history.pushState({ screen: current }, ''); return; }
  if (current === 'game') {
    history.pushState({ screen: 'game' }, '', '#game');
    confirmLeave();
    return;
  }
  show(e.state?.screen || 'home', false);
});

// ---------- Modal ----------
let modalResolve = null;
function openModal(html) {
  $('#modal-body').innerHTML = html;
  $('#modal').hidden = false;
  return new Promise(res => (modalResolve = res));
}
function closeModal(value) {
  $('#modal').hidden = true;
  $('#modal-body').innerHTML = '';
  modalResolve?.(value);
  modalResolve = null;
}
$('#modal').addEventListener('click', e => {
  if (e.target.id === 'modal') return closeModal(false);
  const b = e.target.closest('[data-modal]');
  if (b) closeModal(b.dataset.modal === 'ok');
});
function confirmDialog(title, text, ok = 'Confirmar', cancel = 'Cancelar') {
  return openModal(`<h3>${title}</h3><p class="muted">${text}</p>
    <div class="modal-actions"><button class="btn" data-modal="cancel">${cancel}</button><button class="btn primary" data-modal="ok">${ok}</button></div>`);
}
async function confirmLeave() {
  if (await confirmDialog('Sair da partida?', 'A partida fica salva e você pode continuar depois pelo menu.', 'Sair', 'Ficar')) {
    show('home');
  }
}

// ---------- Início ----------
async function renderHome() {
  const saved = await store.loadGame();
  const b = $('#btn-continue');
  if (saved && saved.phase !== 'over') {
    b.hidden = false;
    $('#continue-info').textContent = `Rodada ${saved.round} · você ${count(saved, ME)} x ${count(saved, CPU)} computador`;
  } else b.hidden = true;
}

// ---------- Configuração ----------
function renderSetup() {
  $$('.seg[data-setting]').forEach(seg => {
    const key = seg.dataset.setting;
    seg.querySelectorAll('button').forEach(b => b.classList.toggle('on', String(settings[key]) === b.dataset.v));
  });
  $('#mode-hint').textContent = settings.mode === 'rapido'
    ? `${QUICK_ROUNDS} rodadas. Vence quem tiver mais cartas no final.`
    : `Vence quem ficar com todas as cartas. ${CLASSIC_LENGTH[settings.perPlayer] || ''}`;
}
$$('.seg[data-setting]').forEach(seg =>
  seg.addEventListener('click', async e => {
    const b = e.target.closest('button');
    if (!b) return;
    const key = seg.dataset.setting;
    const v = key === 'perPlayer' && b.dataset.v !== 'all' ? Number(b.dataset.v) : b.dataset.v;
    settings = await store.saveSettings({ [key]: v });
    renderSetup();
  })
);

async function startGame() {
  game = newGame({
    seed: (Date.now() ^ (Math.random() * 1e9)) >>> 0,
    perPlayer: settings.perPlayer,
    maxRounds: settings.mode === 'rapido' ? QUICK_ROUNDS : null,
    first: settings.first === 'sorteio' ? null : settings.first,
    players: [ME, CPU],
  });
  game.level = settings.level;
  game.roundsWon = 0;
  await store.saveGame(game);
  enterGame();
}
$('#btn-start').addEventListener('click', startGame);

$('#btn-continue').addEventListener('click', async () => {
  game = await store.loadGame();
  if (!game) return renderHome();
  enterGame();
});

// ---------- Partida ----------
function enterGame() {
  $('#reveal').hidden = true;
  $('#over').hidden = true;
  show('game');
  if (game.phase === 'reveal') return showReveal();
  if (game.phase === 'over') return showOver();
  renderGame();
}

function renderGame() {
  const mine = count(game, ME);
  const theirs = count(game, CPU);
  $('#round-label').textContent = game.maxRounds ? `Rodada ${game.round}/${game.maxRounds}` : `Rodada ${game.round}`;
  $('#level-label').textContent = LEVEL_LABEL[game.level] || '';
  $('#count-p1').textContent = mine;
  $('#count-p2').textContent = theirs;
  $('#pot-label').textContent = `Monte: ${game.pot.length}`;
  $('#meter-fill').style.width = `${(mine / Math.max(1, mine + theirs)) * 100}%`;

  const myTurn = game.turn === ME;
  const turn = $('#turn-label');
  turn.textContent = myTurn ? 'Sua vez: toque no atributo mais forte' : 'Vez do computador';
  turn.classList.toggle('wait', !myTurn);
  $('#my-card').innerHTML = cardHTML(topCard(game, ME), { selectable: myTurn });

  if (!myTurn) {
    busy = true;
    setTimeout(cpuMove, CPU_DELAY);
  } else busy = false;
}

function cpuMove() {
  if (current !== 'game' || game.phase !== 'choose' || game.turn !== CPU) { busy = false; return; }
  const attr = chooseAttr(topCard(game, CPU), game.level);
  const idx = ATTRS.findIndex(a => a.key === attr);
  $$('#my-card .attr')[idx]?.classList.add('pick');
  setTimeout(() => resolve(attr, CPU), 650);
}

$('#my-card').addEventListener('click', e => {
  const b = e.target.closest('[data-attr]');
  if (!b || busy || game?.phase !== 'choose' || game.turn !== ME) return;
  busy = true;
  b.classList.add('pick');
  setTimeout(() => resolve(b.dataset.attr, ME), 250);
});

async function resolve(attr, by) {
  game = play(game, attr, by);
  if (game.last.winner === ME) game.roundsWon = (game.roundsWon || 0) + 1;
  await store.saveGame(game);
  showReveal();
}

function showReveal() {
  const l = game.last;
  const a = ATTRS.find(x => x.key === l.attr);
  const mine = CARD_BY_ID[l.cards[ME]];
  const theirs = CARD_BY_ID[l.cards[CPU]];
  const res = l.winner === 'tie' ? 'tie' : l.winner === ME ? 'win' : 'lose';
  const opp = { win: 'lose', lose: 'win', tie: 'tie' }[res];
  $('#reveal-attr').textContent = `${l.chooser === ME ? 'Você escolheu' : 'Computador escolheu'}: ${a.label}`;
  $('#reveal-p1').innerHTML = cardHTML(mine, { sm: true, hlAttr: l.attr, hlClass: res });
  $('#reveal-p2').innerHTML = cardHTML(theirs, { sm: true, hlAttr: l.attr, hlClass: opp });
  const title = $('#reveal-result');
  title.className = res;
  title.textContent = { win: 'Você venceu a rodada!', lose: 'O computador venceu a rodada', tie: 'Empate!' }[res];
  let reason = '';
  if (l.reason === 'trunfo') reason = '★ Super Trunfo! Vence qualquer carta fora do grupo A.';
  else if (l.reason === 'grupoA') reason = 'Goleiro do grupo A derruba o Super Trunfo!';
  else if (l.reason === 'empate') reason = `As duas cartas vão para o monte (${l.pot} no monte).`;
  else reason = `${mine[l.attr]} x ${theirs[l.attr]}${l.won > 2 ? ` · levou ${l.won} cartas com o monte` : ''}`;
  $('#reveal-reason').textContent = reason;
  $('#reveal').hidden = false;
  $('#btn-next').focus({ preventScroll: true });
  if (res === 'win') navigator.vibrate?.(25);
  else if (res === 'lose') navigator.vibrate?.([15, 50, 15]);
  busy = true;
}

$('#btn-next').addEventListener('click', async () => {
  if ($('#reveal').hidden) return;
  $('#reveal').hidden = true;
  game = advance(game);
  if (game.phase === 'over') {
    const result = game.winner === 'tie' ? 'tie' : game.winner === ME ? 'win' : 'loss';
    await store.recordGame(result, { roundsWon: game.roundsWon || 0, roundsPlayed: game.round });
    showOver();
  } else {
    await store.saveGame(game);
    renderGame();
  }
});

function showOver() {
  const res = game.winner === 'tie' ? 'tie' : game.winner === ME ? 'win' : 'loss';
  $('#over-icon').textContent = { win: '🏆', loss: '😓', tie: '🤝' }[res];
  $('#over-title').textContent = { win: 'Vitória!', loss: 'Derrota', tie: 'Empate' }[res];
  const why = game.endReason === 'rodadas'
    ? `Fim das ${game.round} rodadas: ${count(game, ME)} x ${count(game, CPU)} cartas.`
    : res === 'win' ? `Você ficou com todas as cartas em ${game.round} rodadas.` : res === 'loss' ? `O computador ficou com todas as cartas em ${game.round} rodadas.` : 'As cartas acabaram empatadas.';
  $('#over-text').textContent = `${why} Rodadas vencidas: ${game.roundsWon || 0}.`;
  $('#over').hidden = false;
  busy = true;
}

$('#btn-again').addEventListener('click', () => { $('#over').hidden = true; startGame(); });
$('#btn-menu').addEventListener('click', () => { $('#over').hidden = true; game = null; show('home'); });

// ---------- Álbum ----------
let albumGroup = 'all';
let albumQuery = '';
const norm = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

function renderAlbum() {
  const filters = $('#album-filters');
  if (!filters.children.length) {
    filters.innerHTML = `<button data-g="all">Todas</button>` +
      Object.entries(GROUPS).map(([k, g]) => `<button data-g="${k}">${k} · ${g.name}</button>`).join('') +
      `<button data-g="st">★ Super Trunfo</button>`;
  }
  filters.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.g === albumGroup));
  const q = norm(albumQuery.trim());
  const list = CARDS.filter(c =>
    (albumGroup === 'all' || (albumGroup === 'st' ? c.trunfo : c.group === albumGroup)) &&
    (!q || norm(`${c.name} ${c.country} ${c.pos} ${c.id}`).includes(q))
  );
  $('#album-count').textContent = `${list.length} cartas`;
  $('#album-grid').innerHTML = list.length ? list.map(c => cardHTML(c, { sm: true })).join('') : '<p class="empty">Nenhuma carta encontrada.</p>';
}
$('#album-filters').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  albumGroup = b.dataset.g;
  renderAlbum();
});
$('#album-search').addEventListener('input', e => { albumQuery = e.target.value; renderAlbum(); });
$('#album-grid').addEventListener('click', e => {
  const c = e.target.closest('.card');
  if (!c) return;
  openModal(`${cardHTML(CARD_BY_ID[c.dataset.id])}<button class="btn" data-modal="cancel">Fechar</button>`);
});

// ---------- Estatísticas ----------
async function renderStats() {
  const s = await store.getStats();
  const pct = (a, b) => (b ? Math.round((a / b) * 100) + '%' : '—');
  $('#stats-tiles').innerHTML = [
    ['Partidas', s.played],
    ['Vitórias', s.wins],
    ['Derrotas', s.losses],
    ['Empates', s.ties],
    ['% de vitórias', pct(s.wins, s.played)],
    ['Melhor sequência', s.bestStreak],
    ['Sequência atual', s.streak],
    ['% de rodadas vencidas', pct(s.roundsWon, s.roundsPlayed)],
  ].map(([l, v]) => `<div class="tile"><small>${l}</small><b>${v}</b></div>`).join('');
}
$('#btn-reset-stats').addEventListener('click', async () => {
  if (await confirmDialog('Zerar estatísticas?', 'Isso apaga todo o seu histórico de partidas.', 'Zerar')) {
    await store.resetStats();
    renderStats();
  }
});

// ---------- Ligações gerais ----------
document.addEventListener('click', e => {
  const go = e.target.closest('[data-go]');
  if (go) show(go.dataset.go);
  if (e.target.closest('[data-back]')) goBack();
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && !$('#modal').hidden) closeModal(false);
  if (current === 'game' && game?.phase === 'choose' && game.turn === ME && !busy && /^[1-6]$/.test(e.key)) {
    $$('#my-card [data-attr]')[Number(e.key) - 1]?.click();
  }
  if ((e.key === 'Enter' || e.key === ' ') && !$('#reveal').hidden) { e.preventDefault(); $('#btn-next').click(); }
});

// ---------- Início do app ----------
(async () => {
  settings = await store.getSettings();
  history.replaceState({ screen: 'home' }, '', location.pathname + location.search);
  show('home', false);
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
})();
