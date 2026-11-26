// Teste de interface com Playwright (rodar com o site servido em http://localhost:8123).
// node tests/ui.mjs
import { chromium, devices } from 'playwright';
import fs from 'node:fs';

const URL = process.env.URL || 'http://localhost:8123/';
const OUT = process.env.OUT || '/tmp/shots';
fs.mkdirSync(OUT, { recursive: true });
const errors = [];
const ok = (cond, msg) => { if (!cond) throw new Error('FALHOU: ' + msg); console.log('✔', msg); };

const browser = await chromium.launch();

async function run(name, viewport, opts = {}) {
  const ctx = await browser.newContext({ ...devices['Pixel 7'], viewport, ...opts });
  const page = await ctx.newPage();
  page.on('console', m => m.type() === 'error' && !/jogadores\/.*404|Failed to load resource/.test(m.text()) && errors.push(`${name}: ${m.text()}`));
  page.on('pageerror', e => errors.push(`${name}: ${e.message}`));
  await page.goto(URL);
  await page.waitForSelector('#home:not([hidden])');
  await page.screenshot({ path: `${OUT}/${name}-1-home.png` });

  // Configuração: modo rápido, 16 cartas, você começa
  await page.click('[data-go="setup"]');
  await page.click('[data-setting="mode"] [data-v="rapido"]');
  await page.click('[data-setting="first"] [data-v="p1"]');
  ok(await page.isVisible('#mode-hint'), `${name}: dica do modo visível`);
  await page.screenshot({ path: `${OUT}/${name}-2-setup.png` });
  await page.click('#btn-start');
  await page.waitForSelector('#game:not([hidden]) .card');
  ok((await page.textContent('#count-p1')) === '16', `${name}: começa com 16 cartas`);
  await page.screenshot({ path: `${OUT}/${name}-3-game.png` });

  // Card cabe na tela sem rolagem?
  const fits = await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 2);
  console.log(`  ${name}: carta cabe sem rolar = ${fits}`);

  let reveals = 0, shotReveal = false;
  for (let i = 0; i < 200; i++) {
    if (await page.isVisible('#over')) break;
    if (await page.isVisible('#reveal')) {
      reveals++;
      if (!shotReveal) { await page.waitForTimeout(600); await page.screenshot({ path: `${OUT}/${name}-4-reveal.png` }); shotReveal = true; }
      await page.click('#btn-next');
      continue;
    }
    const mine = await page.$('#my-card .selectable [data-attr]');
    if (mine) {
      const btns = await page.$$('#my-card [data-attr]');
      await btns[i % btns.length].click();
    }
    await page.waitForTimeout(mine ? 350 : 1700);
  }
  ok(await page.isVisible('#over'), `${name}: partida rápida terminou (${reveals} rodadas)`);
  ok(reveals === 20 || /todas as cartas/.test(await page.textContent('#over-text')), `${name}: 20 rodadas ou alguém zerou`);
  await page.screenshot({ path: `${OUT}/${name}-5-over.png` });

  // Estatísticas registradas
  await page.click('#btn-menu');
  await page.click('[data-go="stats"]');
  ok((await page.textContent('#stats-tiles')).includes('Partidas1'), `${name}: estatística registrou 1 partida`);
  await page.screenshot({ path: `${OUT}/${name}-6-stats.png` });
  await page.goBack();
  await page.waitForSelector('#home:not([hidden])');
  ok(true, `${name}: botão voltar do navegador volta ao início`);

  // Álbum: 128, filtro e busca
  await page.click('[data-go="album"]');
  ok((await page.$$('#album-grid .card')).length === 128, `${name}: álbum com 128 cartas`);
  await page.click('#album-filters [data-g="A"]');
  ok((await page.$$('#album-grid .card')).length === 16, `${name}: filtro grupo A = 16`);
  await page.click('#album-filters [data-g="all"]');
  await page.fill('#album-search', 'fenomeno');
  ok((await page.$$('#album-grid .card')).length >= 1, `${name}: busca sem acento acha Ronaldo Fenômeno`);
  await page.fill('#album-search', '');
  await page.click('#album-filters [data-g="st"]');
  await page.click('#album-grid .card');
  ok(await page.isVisible('#modal'), `${name}: abre carta em destaque`);
  await page.screenshot({ path: `${OUT}/${name}-7-modal.png` });
  await page.click('[data-modal="cancel"]');
  await page.click('#album-filters [data-g="all"]');
  await page.screenshot({ path: `${OUT}/${name}-8-album.png` });

  // Retomar partida após recarregar
  await page.click('#album [data-back]');
  await page.click('[data-go="setup"]');
  await page.click('[data-setting="mode"] [data-v="classico"]');
  await page.click('#btn-start');
  await page.waitForSelector('#my-card .selectable');
  await page.click('#my-card [data-attr="tec"]');
  await page.waitForSelector('#reveal:not([hidden])');
  await page.reload();
  await page.waitForSelector('#btn-continue:not([hidden])');
  ok(true, `${name}: "Continuar partida" aparece após recarregar`);
  await page.click('#btn-continue');
  ok(await page.isVisible('#reveal'), `${name}: retoma na revelação da rodada`);
  await page.click('#btn-next');
  // sair com confirmação
  await page.click('#game [data-back]');
  ok(await page.isVisible('#modal'), `${name}: pede confirmação para sair`);
  await page.click('[data-modal="ok"]');
  ok(await page.isVisible('#home'), `${name}: saiu para o início`);

  await ctx.close();
}

await run('celular', { width: 390, height: 844 });
await run('pequeno', { width: 320, height: 568 });
await run('desktop', { width: 1280, height: 800 }, { isMobile: false, hasTouch: false, deviceScaleFactor: 1 });

await browser.close();
if (errors.length) { console.error('ERROS NO CONSOLE:\n' + errors.join('\n')); process.exit(1); }
console.log('Tudo certo.');
