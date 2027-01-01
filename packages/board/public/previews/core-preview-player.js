/**
 * Thinrule Pro Showcase Modal Player (Option A: clean Linear / Raycast 2-column card).
 * Zero 10-tab clutter, zero problem/solution boxes, real 2x Retina Pro screenshots + live 60 FPS swipe.
 */

import { getCorePreviewScene } from './demo-fixtures.js';

const PRICING_URL = 'https://thinrule.com/#pricing';
const LIVE_DEMO_URL = 'https://thinrule.com/#live-board';
const FEATURE_MAP_URL = 'https://thinrule.com/#feature-map';

const CHECK_ICON =
  '<svg class="tr-cm-check" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>';

const CLOSE_ICON =
  '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';

function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderMediaStage(scene, lang, assetBase) {
  const base = String(assetBase || './previews/shots/').replace(/\/?$/, '/');
  if (scene.kind === 'swipe') {
    const beforeSrc = `${base}${scene.beforeShot}`;
    const afterSrc = `${base}${scene.afterShot}`;
    const beforeLbl = lang === 'ru' ? 'До · Правка' : 'Before';
    const afterLbl = lang === 'ru' ? 'После · Исправлено' : 'After · Fixed';
    return `
      <div class="tr-cm-media-frame is-swipe" data-cm-swipe="1" style="--cm-pos: 52%;">
        <div class="tr-cm-swipe-stage">
          <img class="tr-cm-shot-img tr-cm-swipe-after" src="${esc(afterSrc)}" alt="${esc(scene.title[lang])} (${esc(afterLbl)})" decoding="async" draggable="false" />
          <img class="tr-cm-shot-img tr-cm-swipe-before" src="${esc(beforeSrc)}" alt="${esc(scene.title[lang])} (${esc(beforeLbl)})" decoding="async" draggable="false" />
          <div class="tr-cm-swipe-line" aria-hidden="true">
            <span class="tr-cm-swipe-knob">&#8596;</span>
          </div>
        </div>
        <div class="tr-cm-swipe-bar">
          <span class="tr-cm-bar-pill is-before">${esc(beforeLbl)}</span>
          <input type="range" min="10" max="90" value="52" class="tr-cm-swipe-range" data-cm-swipe-range="1" aria-label="Before and After comparison slider" />
          <span class="tr-cm-bar-pill is-after">${esc(afterLbl)}</span>
        </div>
      </div>
    `;
  }
  const src = `${base}${scene.shot}`;
  return `
    <div class="tr-cm-media-frame">
      <img class="tr-cm-shot-img" src="${esc(src)}" alt="${esc(scene.title[lang])}" decoding="async" />
    </div>
  `;
}

export function renderCorePreviewSceneHtml(sceneId, opts = {}) {
  const lang = opts.locale === 'ru' ? 'ru' : 'en';
  const scene = getCorePreviewScene(sceneId);
  const pricingUrl = opts.pricingUrl || PRICING_URL;
  const demoUrl = opts.demoUrl || LIVE_DEMO_URL;
  const mapUrl = opts.featureMapUrl || FEATURE_MAP_URL;
  const assetBase = opts.assetBase || './previews/shots/';

  const ctaLabel = lang === 'ru' ? 'Купить Pro · $58' : 'Get Pro · $58';
  const demoLabel = lang === 'ru' ? 'Живое демо' : 'Try live demo';
  const footNote =
    lang === 'ru'
      ? 'Разово · Пины Free сохранятся · Team (5 мест) · $199'
      : 'One-time · Keeps Free pins · Team (5 seats) · $199 one-time';
  const allFeaturesLabel = lang === 'ru' ? 'Все 26 функций' : 'All 26 features';
  const closeLabel = lang === 'ru' ? 'Закрыть окно' : 'Close dialog';

  return `
    <div class="tr-cm-shell" data-core-preview-shell="1" data-core-scene="${esc(scene.id)}">
      ${
        opts.showBackButton
          ? `<button type="button" class="tr-cm-close" command="close" commandfor="core-showcase-dialog" data-close-core-preview="1" aria-label="${esc(closeLabel)}">${CLOSE_ICON}</button>`
          : ''
      }
      <div class="tr-cm-grid">
        <div class="tr-cm-copy">
          <div class="tr-cm-copy-top">
            <span class="tr-cm-badge">${esc(scene.badge[lang])}</span>
            <h1 id="core-showcase-title" class="tr-cm-title">${esc(scene.title[lang])}</h1>
            <p class="tr-cm-body">${esc(scene.body[lang])}</p>
            <ul class="tr-cm-points">
              ${scene.points[lang].map((pt) => `<li>${CHECK_ICON}<span>${esc(pt)}</span></li>`).join('')}
            </ul>
          </div>
          <div class="tr-cm-foot">
            <div class="tr-cm-actions">
              <a class="btn btn-primary tr-cm-cta" href="${esc(pricingUrl)}" target="_blank" rel="noopener noreferrer">${esc(ctaLabel)} &rarr;</a>
              <a class="tr-cm-demo-link" href="${esc(demoUrl)}" target="_blank" rel="noopener noreferrer">${esc(demoLabel)}</a>
            </div>
            <div class="tr-cm-meta">
              <span>${esc(footNote)}</span>
              <a class="tr-cm-all-link" href="${esc(mapUrl)}" target="_blank" rel="noopener noreferrer">${esc(allFeaturesLabel)} &rarr;</a>
            </div>
          </div>
        </div>
        <div class="tr-cm-media">
          ${renderMediaStage(scene, lang, assetBase)}
          ${scene.caption?.[lang] ? `<div class="tr-cm-caption">${esc(scene.caption[lang])}</div>` : ''}
        </div>
      </div>
    </div>
  `;
}

export function bindCorePreviewInteractions(rootEl) {
  if (!rootEl) return;

  const closeBtn = rootEl.querySelector('[data-close-core-preview="1"]');
  if (closeBtn) {
    closeBtn.addEventListener('click', () => {
      const dlg = rootEl.tagName === 'DIALOG' ? rootEl : rootEl.closest('dialog');
      if (dlg && typeof dlg.close === 'function') dlg.close();
    });
  }

  const swipeEl = rootEl.querySelector('[data-cm-swipe="1"]');
  const rangeEl = rootEl.querySelector('[data-cm-swipe-range="1"]');
  if (swipeEl && rangeEl) {
    const setPos = (val) => {
      const clamped = Math.max(10, Math.min(90, Math.round(Number(val) || 52)));
      swipeEl.style.setProperty('--cm-pos', `${clamped}%`);
      rangeEl.value = String(clamped);
    };
    rangeEl.addEventListener('input', () => setPos(rangeEl.value));
    const stageEl = swipeEl.querySelector('.tr-cm-swipe-stage');
    if (stageEl) {
      let dragging = false;
      const move = (ev) => {
        const rect = stageEl.getBoundingClientRect();
        if (!rect.width) return;
        setPos(((ev.clientX - rect.left) / rect.width) * 100);
      };
      stageEl.addEventListener('pointerdown', (ev) => {
        dragging = true;
        stageEl.setPointerCapture?.(ev.pointerId);
        move(ev);
      });
      stageEl.addEventListener('pointermove', (ev) => {
        if (dragging) move(ev);
      });
      stageEl.addEventListener('pointerup', () => { dragging = false; });
      stageEl.addEventListener('pointercancel', () => { dragging = false; });
    }
  }
}
