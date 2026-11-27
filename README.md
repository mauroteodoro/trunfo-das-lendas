# Trunfo das Lendas

▶️ **Jogar:** https://mauroteodoro.github.io/trunfo-das-lendas/

Jogo de cartas no estilo "trunfo" com **128 lendas do futebol, dos anos 90 a 2026**.
É um PWA: abre no navegador e pode ser instalado na tela de início do celular.

## Como jogar
- As cartas são sorteadas entre você e o computador.
- Quem está na vez escolhe um atributo (Ataque, Defesa, Técnica, Velocidade, Físico, Títulos). A maior nota vence e leva as duas cartas.
- Empate: as cartas vão para o monte, e o vencedor da próxima rodada leva tudo.
- **Super Trunfo ★** (Messi, H1): vence todas as cartas, menos as do grupo A (goleiros).

## Estrutura
| Arquivo | Função |
|---|---|
| `js/cards.js` | Baralho: 128 cartas, grupos A–H, notas 0–100 |
| `js/engine.js` | Regras do jogo (funções puras, estado em JSON, sorteio com semente) |
| `js/ai.js` | Escolha de atributo do computador (Fácil / Normal / Difícil) |
| `js/storage.js` | Dados salvos (hoje no navegador; depois Firebase) |
| `js/avatar.js` | Ilustração da carta e foto opcional |
| `js/app.js` | Telas e interação |
| `sw.js`, `manifest.webmanifest` | Funcionamento offline e instalação |

## Fotos (opcional)
Veja `img/jogadores/LEIA-ME.md`.

## Testes
```bash
npm test          # regras do jogo
node tests/ui.mjs # interface (Playwright, com o site servido em localhost:8123)
```

## Próximas etapas
- Modo online com Firebase (salas com código de convite, partidas em tempo real).

As notas são uma avaliação do jogo, não estatísticas oficiais.
