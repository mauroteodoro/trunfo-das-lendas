// Ilustração genérica do jogador: silhueta com a camisa nas cores do país.
// Se existir uma foto em img/jogadores/<ID>.jpg (ex.: A1.jpg), ela aparece por cima.
import { COUNTRIES } from './cards.js';

function luminance(hex) {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(v => {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function avatarSVG(card) {
  const c = COUNTRIES[card.cc];
  const [main, detail] = c.kit;
  const ink = luminance(main) > 0.45 ? '#111827' : '#ffffff';
  const uid = 'b' + card.id;
  let pattern = '';
  if (c.stripes) {
    pattern = [26, 42, 58, 74, 90].map(x => `<rect x="${x}" y="70" width="8" height="52" fill="${detail}"/>`).join('');
  } else if (c.checks) {
    for (let y = 74; y < 122; y += 10) for (let x = 14; x < 106; x += 10) if (((x - 14) / 10 + (y - 74) / 10) % 2 === 0) pattern += `<rect x="${x}" y="${y}" width="10" height="10" fill="${detail}"/>`;
  }
  return `<svg viewBox="0 0 120 120" aria-hidden="true" class="avatar-svg">
    <defs><clipPath id="${uid}"><path d="M14 122 C14 90 32 74 60 74 C88 74 106 90 106 122 Z"/></clipPath></defs>
    <rect x="52" y="56" width="16" height="22" rx="6" fill="rgba(255,255,255,.78)"/>
    <circle cx="60" cy="40" r="21" fill="rgba(255,255,255,.88)"/>
    <g clip-path="url(#${uid})">
      <path d="M14 122 C14 90 32 74 60 74 C88 74 106 90 106 122 Z" fill="${main}"/>
      ${pattern}
    </g>
    <path d="M49 75 L60 89 L71 75" fill="none" stroke="${detail}" stroke-width="5" stroke-linejoin="round"/>
    <text x="60" y="112" text-anchor="middle" font-size="17" font-weight="800" fill="${ink}" font-family="system-ui, sans-serif" ${c.stripes || c.checks ? 'stroke="' + main + '" stroke-width="3" paint-order="stroke"' : ''}>${card.initials}</text>
  </svg>`;
}

export function avatarHTML(card) {
  return `<div class="art">${avatarSVG(card)}<img src="img/jogadores/${card.id}.jpg" alt="" loading="lazy" onerror="this.remove()"></div>`;
}
