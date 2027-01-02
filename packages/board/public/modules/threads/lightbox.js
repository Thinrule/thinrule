import { esc } from '../core/dom.js';
import { icon } from '../utils/icons.js';
import { pickLightboxComparePair } from '../utils/shots.js';

export let lightboxGallery = { items: [], index: 0, mode: 'single', swipePos: 50, beforeIdx: 0, afterIdx: 1 };
let lightboxCleanup = null;

function loadLightboxImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load image'));
    img.src = url;
  });
}

async function renderLightboxPixelDiff(canvas, statusEl, beforeUrl, afterUrl) {
  if (!canvas || !beforeUrl || !afterUrl) return;
  if (statusEl) statusEl.textContent = 'Computing diff...';
  try {
    const [imgA, imgB] = await Promise.all([loadLightboxImage(beforeUrl), loadLightboxImage(afterUrl)]);
    if (!canvas.isConnected) return;
    const maxW = Math.min(2880, Math.max(imgA.naturalWidth || 1, imgB.naturalWidth || 1));
    const maxH = Math.min(2880, Math.max(imgA.naturalHeight || 1, imgB.naturalHeight || 1));
    const scale = Math.min(1, 2880 / Math.max(maxW, maxH));
    const w = Math.max(1, Math.round(maxW * scale));
    const h = Math.max(1, Math.round(maxH * scale));

    const offA = document.createElement('canvas');
    offA.width = w;
    offA.height = h;
    const ctxA = offA.getContext('2d', { willReadFrequently: true });
    ctxA.fillStyle = '#000';
    ctxA.fillRect(0, 0, w, h);
    ctxA.drawImage(imgA, 0, 0, Math.round((imgA.naturalWidth || w) * scale), Math.round((imgA.naturalHeight || h) * scale));

    const offB = document.createElement('canvas');
    offB.width = w;
    offB.height = h;
    const ctxB = offB.getContext('2d', { willReadFrequently: true });
    ctxB.fillStyle = '#000';
    ctxB.fillRect(0, 0, w, h);
    ctxB.drawImage(imgB, 0, 0, Math.round((imgB.naturalWidth || w) * scale), Math.round((imgB.naturalHeight || h) * scale));

    const dataA = ctxA.getImageData(0, 0, w, h).data;
    const dataB = ctxB.getImageData(0, 0, w, h).data;
    canvas.width = w;
    canvas.height = h;
    const outCtx = canvas.getContext('2d');
    const outImg = outCtx.createImageData(w, h);
    const out = outImg.data;

    let changed = 0;
    const total = w * h;
    const threshold = 26;
    for (let i = 0; i < dataA.length; i += 4) {
      const dr = Math.abs(dataA[i] - dataB[i]);
      const dg = Math.abs(dataA[i + 1] - dataB[i + 1]);
      const db = Math.abs(dataA[i + 2] - dataB[i + 2]);
      if (dr + dg + db > threshold) {
        changed += 1;
        out[i] = 244;
        out[i + 1] = 63;
        out[i + 2] = 94;
        out[i + 3] = 235;
      } else {
        const lum = Math.round((dataB[i] * 0.299 + dataB[i + 1] * 0.587 + dataB[i + 2] * 0.114) * 0.42);
        out[i] = lum;
        out[i + 1] = lum;
        out[i + 2] = lum;
        out[i + 3] = 255;
      }
    }
    outCtx.putImageData(outImg, 0, 0);
    const pct = total > 0 ? (changed / total) * 100 : 0;
    const pctText = pct > 0 && pct < 0.01 ? '<0.01%' : `${pct.toFixed(2)}%`;
    if (statusEl) {
      statusEl.textContent = changed === 0 ? '0% diff (identical)' : `Diff ${pctText} (${changed.toLocaleString('en-US')} px)`;
    }
  } catch {
    if (statusEl) statusEl.textContent = 'Pixel diff unavailable';
  }
}

export function renderShotLightboxContent() {
  if (typeof lightboxCleanup === 'function') {
    lightboxCleanup();
    lightboxCleanup = null;
  }
  const overlay = document.getElementById('shot-lightbox');
  if (!overlay) return;
  const { items, index, mode, swipePos, beforeIdx, afterIdx } = lightboxGallery;
  const cur = items[index] || { url: '', title: 'Screenshot' };
  const multi = items.length > 1;
  const beforeItem = items[beforeIdx] || items[0] || cur;
  const afterItem = items[afterIdx] || items[1] || cur;
  const effectiveMode = multi ? mode : 'single';
  const stageBody =
    effectiveMode === 'swipe'
      ? `<div class="lb-swipe-wrap" data-lb-swipe-wrap="1" style="--lb-pos:${Math.max(0, Math.min(100, swipePos))}%;">
          <img class="lb-swipe-after" src="${esc(afterItem.url)}" alt="${esc(afterItem.title || 'After')}" draggable="false" />
          <div class="lb-swipe-before-layer">
            <img class="lb-swipe-before" src="${esc(beforeItem.url)}" alt="${esc(beforeItem.title || 'Before')}" draggable="false" />
          </div>
          <span class="lb-swipe-tag is-before">Before · ${esc(beforeItem.title || '1')}</span>
          <span class="lb-swipe-tag is-after">After · ${esc(afterItem.title || '2')}</span>
          <div class="lb-swipe-line" aria-hidden="true"></div>
          <div class="lb-swipe-knob" aria-hidden="true">&#8596;</div>
        </div>`
      : effectiveMode === 'diff'
        ? `<div class="lb-diff-wrap">
            <canvas id="lb-diff-canvas" class="lb-diff-canvas"></canvas>
          </div>`
        : `<img src="${esc(cur.url)}" alt="${esc(cur.title || 'Screenshot')}" />`;

  overlay.innerHTML = `
    <div class="shot-lightbox-inner">
      <div class="shot-lightbox-head">
        <span class="shot-lightbox-title">${esc(
          effectiveMode === 'single'
            ? `${cur.title || 'Screenshot'}${multi ? ` (${index + 1} / ${items.length})` : ''}`
            : `${beforeItem.title || 'Before'} vs ${afterItem.title || 'After'}`
        )}</span>
        <div class="shot-lightbox-controls">
          ${effectiveMode === 'diff' ? '<span id="lb-diff-stats" class="lb-diff-stats mono">Computing diff...</span>' : ''}
          ${
            multi
              ? `<div class="lb-mode-seg" role="tablist" aria-label="View mode">
                  <button type="button" class="lb-mode-btn ${effectiveMode === 'single' ? 'active' : ''}" data-lightbox-mode="single" role="tab" aria-selected="${effectiveMode === 'single'}">Image</button>
                  <button type="button" class="lb-mode-btn ${effectiveMode === 'swipe' ? 'active' : ''}" data-lightbox-mode="swipe" role="tab" aria-selected="${effectiveMode === 'swipe'}">Swipe</button>
                  <button type="button" class="lb-mode-btn ${effectiveMode === 'diff' ? 'active' : ''}" data-lightbox-mode="diff" role="tab" aria-selected="${effectiveMode === 'diff'}">${icon('diff', 'ic-xs')}<span>Diff</span></button>
                </div>`
              : ''
          }
          ${multi && effectiveMode === 'single' ? '<button type="button" class="btn btn-ghost shot-lightbox-nav" data-lightbox-step="-1" aria-label="Previous screenshot" title="Previous (\u2190)">&larr;</button>' : ''}
          ${multi && effectiveMode === 'single' ? '<button type="button" class="btn btn-ghost shot-lightbox-nav" data-lightbox-step="1" aria-label="Next screenshot" title="Next (\u2192)">&rarr;</button>' : ''}
          <button type="button" class="btn btn-ghost shot-lightbox-close" data-close-shot-lightbox="1" aria-label="Close">&times;</button>
        </div>
      </div>
      <div class="shot-lightbox-stage">
        ${stageBody}
      </div>
    </div>
  `;

  if (effectiveMode === 'swipe') {
    const wrap = overlay.querySelector('[data-lb-swipe-wrap]');
    if (wrap) {
      const updateSwipe = (clientX) => {
        const r = wrap.getBoundingClientRect();
        if (r.width <= 0) return;
        const pct = Math.max(0, Math.min(100, ((clientX - r.left) / r.width) * 100));
        lightboxGallery.swipePos = pct;
        wrap.style.setProperty('--lb-pos', `${pct}%`);
      };
      wrap.onpointerdown = (ev) => {
        if (ev.button !== 0) return;
        ev.preventDefault();
        if (typeof lightboxCleanup === 'function') {
          lightboxCleanup();
          lightboxCleanup = null;
        }
        updateSwipe(ev.clientX);
        const onMove = (mv) => updateSwipe(mv.clientX);
        const onUp = () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          window.removeEventListener('pointercancel', onUp);
          lightboxCleanup = null;
        };
        lightboxCleanup = onUp;
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onUp);
      };
    }
  } else if (effectiveMode === 'diff') {
    const canvas = overlay.querySelector('#lb-diff-canvas');
    const statsEl = overlay.querySelector('#lb-diff-stats');
    renderLightboxPixelDiff(canvas, statsEl, beforeItem.url, afterItem.url);
  }
}

export function openShotLightbox(url, title = '', galleryUrls = null, startIndex = 0) {
  closeShotLightbox();
  let items = [];
  if (Array.isArray(galleryUrls) && galleryUrls.length > 0) {
    items = galleryUrls.map((entry) =>
      typeof entry === 'string' ? { url: entry, title: title || 'Screenshot' } : entry
    );
  } else if (url) {
    items = [{ url, title: title || 'Screenshot' }];
  }
  if (items.length === 0) return;
  const idx = Math.max(0, Math.min(items.length - 1, Number(startIndex) || 0));
  const pair = pickLightboxComparePair(items, idx);
  lightboxGallery = {
    items,
    index: idx,
    mode: 'single',
    swipePos: 50,
    beforeIdx: pair.beforeIdx,
    afterIdx: pair.afterIdx,
  };
  const overlay = document.createElement('div');
  overlay.id = 'shot-lightbox';
  overlay.className = 'shot-lightbox';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', items[lightboxGallery.index]?.title || 'Screenshot');
  (document.getElementById('thread-history-modal') || document.body).appendChild(overlay);
  renderShotLightboxContent();
}

export function stepShotLightbox(delta) {
  if (!document.getElementById('shot-lightbox') || lightboxGallery.items.length <= 1) return;
  const n = lightboxGallery.items.length;
  lightboxGallery.index = (lightboxGallery.index + delta + n) % n;
  renderShotLightboxContent();
}

export function closeShotLightbox() {
  if (typeof lightboxCleanup === 'function') {
    lightboxCleanup();
    lightboxCleanup = null;
  }
  document.getElementById('shot-lightbox')?.remove();
  lightboxGallery = { items: [], index: 0, mode: 'single', swipePos: 50, beforeIdx: 0, afterIdx: 1 };
}
