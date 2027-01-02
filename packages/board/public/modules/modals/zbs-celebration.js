import { esc } from '../core/dom.js';
import { state } from '../core/store.js';

let lastZbsCelebrationAt = 0;

export function triggerZbsCelebration(kind = 'approved') {
  if (typeof document === 'undefined' || !document.body) return;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const now = Date.now();
  if (now - lastZbsCelebrationAt < 750) return;
  lastZbsCelebrationAt = now;

  const existing = document.getElementById('zbs-celebration-layer');
  if (existing) existing.remove();

  const skin = String(document.documentElement.dataset.hwSkin || state.hwSkin || 'base').trim().toLowerCase();
  const chrome = document.documentElement.dataset.chrome === 'light' ? 'light' : 'dark';
  const hwAccent = String(document.documentElement.dataset.hwAccent || state.hwAccent || 'orange').trim().toLowerCase();
  const isResolved = kind === 'resolved';
  const label = isResolved ? 'Resolved' : 'Approved';
  const codeTag = isResolved ? '00' : 'OK';

  const bdsrPrimary = hwAccent === 'cyan' ? '#2f9ce6' : '#ec5b17';
  const bdsrSoft = hwAccent === 'cyan' ? '#7cc7f8' : '#fb923c';

  const palettes = {
    base: chrome === 'light'
      ? ['#16a34a', '#ff3b30', '#18181b', '#6d8ee8', '#94a3b8']
      : ['#34d399', '#ff453a', '#f3f4f6', '#7ba0f2', '#9ca3af'],
    'glass-final': chrome === 'light'
      ? ['rgba(255,255,255,0.92)', '#38bdf8', '#ff3b30', '#34d399', 'rgba(148,163,184,0.85)']
      : ['rgba(255,255,255,0.86)', '#ff453a', '#34d399', '#93c5fd', 'rgba(203,213,225,0.65)'],
    'bdsr-final': [bdsrPrimary, '#22c55e', bdsrSoft, chrome === 'light' ? '#3a3834' : '#e5e2da', '#a8a29e'],
    'stealth-final': ['#34d399', '#6ee7b7', '#cbd5e1', '#6698d4', chrome === 'light' ? '#181a1f' : '#94a3b8'],
    'matrix-final': ['#22c55e', '#4ade80', '#86efac', '#16a34a', '#bbf7d0'],
    'aluminum-final': ['#60a5fa', '#93c5fd', '#34d399', '#e2e8f0', '#94a3b8'],
    'architect-final': chrome === 'light'
      ? ['#ef5347', '#1e293b', '#ef5347', '#475569', '#16a34a']
      : ['#7dd3fc', '#f0f6fc', '#ef5347', '#38bdf8', '#93c5fd'],
    'r1-titanium-final': ['#f59e0b', '#fcd34d', '#d6d3cd', '#34d399', '#a8a29e'],
    'r1-nomad-final': ['#ff6246', '#34d399', '#fb923c', chrome === 'light' ? '#18191d' : '#f4f3ef', '#9ca3af'],
    'r1-precision-final': ['#38bdf8', '#e53e2f', '#7dd3fc', chrome === 'light' ? '#16181c' : '#e8edf5', '#34d399'],
  };

  const colors = palettes[skin] || palettes.base;
  const pieces = [];
  const count = skin === 'r1-precision-final' ? 16 : 22;

  for (let i = 0; i < count; i += 1) {
    const baseAngle = (Math.PI * 2 * i) / count;
    const jitter = skin === 'r1-precision-final' || skin === 'matrix-final' ? 0 : (Math.random() - 0.5) * 0.24;
    const angle = baseAngle + jitter;
    const dist = skin === 'r1-precision-final'
      ? (i % 2 === 0 ? 116 : 82)
      : 76 + Math.round(Math.random() * 68);
    const tx = Math.round(Math.cos(angle) * dist);
    const ty = Math.round(Math.sin(angle) * dist);
    const delay = skin === 'r1-precision-final' ? (i % 2) * 35 : Math.round(Math.random() * 75);
    const color = colors[i % colors.length];

    let w = 6;
    let h = 6;
    let rad = '2px';
    let rot = Math.round((Math.random() - 0.5) * 260);
    let shapeClass = '';

    if (skin === 'matrix-final') {
      w = i % 3 === 0 ? 5 : 4;
      h = w;
      rad = '1px';
      rot = 0;
      shapeClass = 'is-pixel';
    } else if (skin === 'architect-final') {
      if (i % 3 === 0) {
        w = 10;
        h = 10;
        rot = 0;
        shapeClass = 'is-cross';
      } else {
        w = 10;
        h = 1.6;
        rad = '0px';
        rot = Math.round((angle * 180) / Math.PI);
      }
    } else if (skin === 'r1-precision-final') {
      w = i % 2 === 0 ? 14 : 6;
      h = 1.8;
      rad = '1px';
      rot = Math.round((angle * 180) / Math.PI);
      shapeClass = 'is-axis';
    } else if (skin === 'glass-final') {
      w = i % 3 === 0 ? 9 : 6;
      h = w;
      rad = i % 2 === 0 ? '999px' : '3px';
      rot = i % 2 === 0 ? 0 : 45;
      shapeClass = 'is-glass-drop';
    } else if (skin === 'r1-nomad-final') {
      w = i % 2 === 0 ? 10 : 6;
      h = 6;
      rad = '999px';
    } else if (skin === 'bdsr-final') {
      w = i % 3 === 0 ? 11 : 6;
      h = i % 3 === 0 ? 4 : 6;
      rad = i % 3 === 0 ? '2px' : '999px';
    } else if (skin === 'aluminum-final' || skin === 'r1-titanium-final' || skin === 'stealth-final') {
      w = i % 2 === 0 ? 9 : 4;
      h = i % 2 === 0 ? 2.5 : 4;
      rad = i % 2 === 0 ? '1px' : '999px';
      rot = Math.round((angle * 180) / Math.PI);
    } else {
      w = i % 2 === 0 ? 8 : 5;
      h = i % 2 === 0 ? 2.5 : 5;
      rad = '999px';
      rot = Math.round((angle * 180) / Math.PI);
    }

    pieces.push(
      `<span class="zbs-confetti-bit ${shapeClass}" style="--tx:${tx}px;--ty:${ty}px;--rot:${rot}deg;--delay:${delay}ms;--cw:${w}px;--ch:${h}px;--cr:${rad};--cc:${color};"></span>`
    );
  }

  const checkSvg = `<svg class="zbs-check-svg" viewBox="0 0 18 18" width="16" height="16" fill="none" aria-hidden="true"><path d="M3.6 9.4 7.2 13 14.4 5.4" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  let badgeInner = '';

  if (skin === 'matrix-final') {
    badgeInner = `
      <span class="zbs-oled-dot" aria-hidden="true"></span>
      <span class="zbs-label">${esc(label.toUpperCase())}</span>
      <span class="zbs-code">[${esc(codeTag)}]</span>
    `;
  } else if (skin === 'architect-final') {
    badgeInner = `
      <span class="zbs-corner tl"></span><span class="zbs-corner tr"></span>
      <span class="zbs-corner bl"></span><span class="zbs-corner br"></span>
      <span class="zbs-arch-kicker">REV · ${esc(codeTag)}</span>
      <span class="zbs-arch-main">${esc(label.toUpperCase())}</span>
    `;
  } else if (skin === 'aluminum-final') {
    badgeInner = `
      <span class="zbs-screw tl"></span><span class="zbs-screw tr"></span>
      <span class="zbs-screw bl"></span><span class="zbs-screw br"></span>
      <span class="zbs-led"></span>
      <span class="zbs-icon-badge">${checkSvg}</span>
      <span class="zbs-label">${esc(label)}</span>
    `;
  } else if (skin === 'r1-precision-final') {
    badgeInner = `
      <span class="zbs-reticle-corner tl"></span><span class="zbs-reticle-corner tr"></span>
      <span class="zbs-reticle-corner bl"></span><span class="zbs-reticle-corner br"></span>
      <span class="zbs-reticle-pip"></span>
      <span class="zbs-label">${esc(label.toUpperCase())}</span>
      <span class="zbs-code">0.00</span>
    `;
  } else if (skin === 'bdsr-final') {
    badgeInner = `
      <span class="zbs-led"></span>
      <span class="zbs-icon-badge">${checkSvg}</span>
      <span class="zbs-label">${esc(label)}</span>
      <span class="zbs-code">${esc(codeTag)}</span>
    `;
  } else if (skin === 'stealth-final') {
    badgeInner = `
      <span class="zbs-stealth-bar"></span>
      <span class="zbs-icon-badge">${checkSvg}</span>
      <span class="zbs-label">${esc(label)}</span>
    `;
  } else if (skin === 'r1-titanium-final') {
    badgeInner = `
      <span class="zbs-ti-sheen"></span>
      <span class="zbs-led"></span>
      <span class="zbs-icon-badge">${checkSvg}</span>
      <span class="zbs-label">${esc(label)}</span>
    `;
  } else if (skin === 'r1-nomad-final') {
    badgeInner = `
      <span class="zbs-nomad-dot"></span>
      <span class="zbs-icon-badge">${checkSvg}</span>
      <span class="zbs-label">${esc(label)}</span>
    `;
  } else if (skin === 'glass-final') {
    badgeInner = `
      <span class="zbs-glass-caustic"></span>
      <span class="zbs-glass-pip"></span>
      <span class="zbs-icon-badge">${checkSvg}</span>
      <span class="zbs-label">${esc(label)}</span>
    `;
  } else {
    badgeInner = `
      <span class="zbs-tr-dot"></span>
      <span class="zbs-icon-badge">${checkSvg}</span>
      <span class="zbs-label">${esc(label)}</span>
    `;
  }

  const layer = document.createElement('div');
  layer.id = 'zbs-celebration-layer';
  layer.className = `zbs-celebration-layer is-skin-${skin}`;
  layer.dataset.skin = skin;
  layer.dataset.chrome = chrome;
  layer.dataset.kind = isResolved ? 'resolved' : 'approved';
  layer.dataset.accent = hwAccent;
  layer.setAttribute('aria-hidden', 'true');

  layer.innerHTML = `
    <div class="zbs-ring"></div>
    <div class="zbs-confetti-origin">${pieces.join('')}</div>
    <div class="zbs-badge-wrap">
      <div class="zbs-badge">${badgeInner}</div>
    </div>
  `;

  document.body.appendChild(layer);
  if (typeof setTimeout === 'function') {
    setTimeout(() => {
      layer.remove();
    }, 1260);
  }
}
