import { computeLayoutDelta } from './delta.js';
import { clearXrayBaseline, getXrayBaseline, setXrayActive, setXrayBaseline } from './flag.js';
import { measureDocumentLayout } from './measure.js';

function escXml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}

function signedPx(val) {
  const n = Math.round(Number(val || 0));
  return `${n > 0 ? '+' : ''}${n}px`;
}

function renderPill(x, y, text, bg, fg = '#ffffff', placed = null) {
  const label = String(text || '');
  const w = Math.max(30, Math.round(label.length * 6.4 + 12));
  const h = 18;
  const rx = Math.max(2, Math.round(x - w / 2));
  const ry = Math.max(2, Math.round(y - h / 2));
  if (placed) {
    const collides = placed.some((b) => rx < b.x + b.w + 3 && rx + w + 3 > b.x && ry < b.y + b.h + 2 && ry + h + 2 > b.y);
    if (collides) return '';
    placed.push({ x: rx, y: ry, w, h });
  }
  return `<g class="tr-xray-svg-pill"><rect x="${rx}" y="${ry}" width="${w}" height="${h}" rx="4" fill="${bg}" />` +
    `<text x="${rx + w / 2}" y="${ry + 12.5}" text-anchor="middle" fill="${fg}" font-size="10.5" font-weight="600" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">${escXml(label)}</text></g>`;
}

function renderRailSvg(rail, viewH, placed) {
  const x = Math.round(rail.x);
  const y1 = Math.max(0, Math.round(rail.y1));
  const y2 = Math.min(viewH, Math.round(rail.y2));
  if (rail.misaligned) {
    return `<g class="tr-xray-rail is-misaligned">` +
      `<line x1="${x}" y1="${y1}" x2="${x}" y2="${y2}" stroke="#ef4444" stroke-width="1.5" stroke-dasharray="5 3" />` +
      renderPill(x + 26, Math.max(12, y1 - 8), `Δx ${signedPx(rail.driftPx)}`, '#ef4444', '#ffffff', placed) + `</g>`;
  }
  return `<g class="tr-xray-rail is-aligned"><line x1="${x}" y1="${y1}" x2="${x}" y2="${y2}" stroke="#38bdf8" stroke-opacity="0.55" stroke-width="1" stroke-dasharray="4 4" /></g>`;
}

function renderRulerSvg(ruler, placed) {
  const [x1, y1, x2, y2] = [ruler.x1, ruler.y1, ruler.x2, ruler.y2].map(Math.round);
  const isX = ruler.axis === 'x';
  const cap = 4;
  const caps = isX
    ? `<line x1="${x1}" y1="${y1 - cap}" x2="${x1}" y2="${y1 + cap}" stroke="#ef4444" stroke-width="1.25" />` +
      `<line x1="${x2}" y1="${y2 - cap}" x2="${x2}" y2="${y2 + cap}" stroke="#ef4444" stroke-width="1.25" />`
    : `<line x1="${x1 - cap}" y1="${y1}" x2="${x1 + cap}" y2="${y1}" stroke="#ef4444" stroke-width="1.25" />` +
      `<line x1="${x2 - cap}" y1="${y2}" x2="${x2 + cap}" y2="${y2}" stroke="#ef4444" stroke-width="1.25" />`;
  const label = ruler.label || `${Math.round(ruler.px || 0)}px`;
  const bg = ruler.anomaly ? '#ef4444' : 'rgba(239, 68, 68, 0.88)';
  return `<g class="tr-xray-ruler ${ruler.anomaly ? 'is-anomaly' : ''}">` +
    `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#ef4444" stroke-width="1.25" />` +
    caps + renderPill(Math.round((x1 + x2) / 2), isX ? Math.round((y1 + y2) / 2) - 12 : Math.round((y1 + y2) / 2), label, bg, '#ffffff', placed) + `</g>`;
}

function formatShiftBadge(item) {
  const parts = [];
  if (Math.abs(item.dx) >= 1) parts.push(`Δx ${signedPx(item.dx)}`);
  if (Math.abs(item.dy) >= 1) parts.push(`Δy ${signedPx(item.dy)}`);
  const base = parts.length ? parts.join(' ') : 'Δ 0px';
  return item.alignmentImproved ? `${base} · aligned` : base;
}

function renderDeltaSvg(delta, placed, vp) {
  if (!delta) return '';
  const out = [];
  const maxArea = Math.max(1, (vp?.w || 1440) * (vp?.h || 900) * 0.25);
  for (const item of (delta.shifts || []).filter((s) => s.status !== 'unchanged').slice(0, 24)) {
    const { beforeRect: br, afterRect: ar } = item;
    const isAligned = item.status === 'aligned';
    const color = isAligned ? '#10b981' : '#f59e0b';
    const fg = isAligned ? '#ffffff' : '#111827';
    out.push(
      `<g class="tr-xray-delta ${isAligned ? 'is-aligned' : 'is-shifted'}">` +
      `<rect x="${Math.round(br.x)}" y="${Math.round(br.y)}" width="${Math.round(br.w)}" height="${Math.round(br.h)}" rx="3" fill="none" stroke="${color}" stroke-opacity="0.45" stroke-width="1" stroke-dasharray="3 3" />` +
      `<rect x="${Math.round(ar.x)}" y="${Math.round(ar.y)}" width="${Math.round(ar.w)}" height="${Math.round(ar.h)}" rx="3" fill="none" stroke="${color}" stroke-width="1.5" />` +
      `<line x1="${Math.round(br.x + br.w / 2)}" y1="${Math.round(br.y + br.h / 2)}" x2="${Math.round(ar.x + ar.w / 2)}" y2="${Math.round(ar.y + ar.h / 2)}" stroke="${color}" stroke-width="1.5" />` +
      renderPill(Math.round(ar.x + ar.w / 2), Math.max(12, Math.round(ar.y) - 10), formatShiftBadge(item), color, fg, placed) + `</g>`
    );
  }
  for (const miss of (delta.vanished || []).filter((m) => m.beforeRect && m.beforeRect.w * m.beforeRect.h <= maxArea).slice(0, 6)) {
    const br = miss.beforeRect;
    const shortTxt = String(miss.text || miss.tag || '').trim().slice(0, 18);
    const pillTxt = shortTxt ? `Missing: ${shortTxt}` : 'Missing in After';
    out.push(
      `<g class="tr-xray-vanished">` +
      `<rect x="${Math.round(br.x)}" y="${Math.round(br.y)}" width="${Math.round(br.w)}" height="${Math.round(br.h)}" rx="4" fill="rgba(239, 68, 68, 0.06)" stroke="#ef4444" stroke-width="1.5" stroke-dasharray="5 3" />` +
      renderPill(Math.round(br.x + br.w / 2), Math.max(12, Math.round(br.y) - 10), pillTxt, '#ef4444', '#ffffff', placed) + `</g>`
    );
  }
  return out.join('');
}

export function renderXrayOverlaySvg({ measurement, delta = null, viewport } = {}) {
  const vp = viewport || measurement?.viewport || { w: 1440, h: 900 };
  const w = Math.max(1, Math.round(vp.w || 1440));
  const h = Math.max(1, Math.round(vp.h || 900));
  const placed = [];
  const deltaSvg = renderDeltaSvg(delta, placed, { w, h });
  const rails = (measurement?.rails || []).slice(0, 40).map((r) => renderRailSvg(r, h, placed)).join('');
  const rulers = [...(measurement?.rulers || [])]
    .sort((a, b) => Number(Boolean(b.anomaly)) - Number(Boolean(a.anomaly)) || (b.px || 0) - (a.px || 0))
    .slice(0, 48).map((r) => renderRulerSvg(r, placed)).join('');
  return `<svg class="tr-xray-svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMinYMin meet" aria-hidden="true">${rails}${rulers}${deltaSvg}</svg>`;
}

function readSameOriginFrame(frame) {
  if (!frame) return { ok: false, reason: 'missing' };
  try {
    const doc = frame.contentDocument;
    const win = frame.contentWindow;
    return doc && doc.body ? { ok: true, doc, win } : { ok: false, reason: 'empty' };
  } catch {
    return { ok: false, reason: 'cross-origin' };
  }
}

function makeEl(doc, tag, className, text = '') {
  const node = doc.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

export function mountXrayOverlay({ containerEl, iframeEl, compareBeforeIframeEl = null, onClose = null } = {}) {
  if (!containerEl || !containerEl.ownerDocument) {
    return { refresh() {}, destroy() {}, getLastMeasurement: () => null, getLastDelta: () => null };
  }
  const hostDoc = containerEl.ownerDocument;
  const hostWin = hostDoc.defaultView || globalThis.window;
  const layer = makeEl(hostDoc, 'div', 'tr-xray-layer');
  layer.setAttribute('data-tr-xray-layer', '1');
  const svgHost = makeEl(hostDoc, 'div', 'tr-xray-svg-host');
  svgHost.setAttribute('aria-hidden', 'true');
  const hud = makeEl(hostDoc, 'div', 'tr-xray-hud');
  hud.setAttribute('role', 'region');
  hud.setAttribute('aria-label', 'X-Ray Rulers');
  layer.appendChild(svgHost);
  layer.appendChild(hud);
  containerEl.appendChild(layer);

  let rafId = 0;
  let destroyed = false;
  let lastMeasurement = null;
  let lastDelta = null;
  const cleanups = [];
  let frameCleanups = [];

  function clearFrameCleanups() {
    while (frameCleanups.length) {
      try { frameCleanups.pop()(); } catch { /* ignore unloaded frame */ }
    }
  }

  function bindFrameWin(frame) {
    const res = readSameOriginFrame(frame);
    if (!res.ok || typeof res.win?.addEventListener !== 'function') return;
    const onScroll = () => scheduleRefresh();
    res.win.addEventListener('scroll', onScroll, { passive: true });
    res.win.addEventListener('resize', onScroll, { passive: true });
    frameCleanups.push(() => {
      res.win.removeEventListener('scroll', onScroll);
      res.win.removeEventListener('resize', onScroll);
    });
  }

  function rebindFrameListeners() {
    clearFrameCleanups();
    bindFrameWin(iframeEl);
    if (compareBeforeIframeEl) bindFrameWin(compareBeforeIframeEl);
  }

  function addHudBtn(label, className, onClick) {
    const btn = makeEl(hostDoc, 'button', className, label);
    btn.type = 'button';
    btn.addEventListener('click', onClick);
    hud.appendChild(btn);
  }

  function renderHud(note, hasBaseline) {
    const stats = lastDelta
      ? `Δ ${lastDelta.moved.length} shifts · ${lastDelta.vanished.length ? `${lastDelta.vanished.length} missing` : `${lastDelta.summary.alignedCount} aligned`}`
      : lastMeasurement ? `${lastMeasurement.rulers.length} rulers · ${lastMeasurement.rails.length} rails` : 'Ready';
    hud.innerHTML = '';
    hud.appendChild(makeEl(hostDoc, 'span', note ? 'tr-xray-badge is-warn' : 'tr-xray-badge', note ? 'X-Ray Blocked' : 'X-Ray'));
    hud.appendChild(makeEl(hostDoc, 'span', 'tr-xray-pill', note || stats));
    if (!note && !compareBeforeIframeEl) {
      addHudBtn('Baseline: Save Before', 'tr-xray-hud-btn', () => {
        if (lastMeasurement) setXrayBaseline(lastMeasurement);
        refresh();
      });
      if (hasBaseline) {
        addHudBtn('Clear Baseline', 'tr-xray-hud-btn', () => {
          clearXrayBaseline();
          refresh();
        });
      }
    }
    addHudBtn('Close X-Ray', 'tr-xray-hud-btn is-close', () => {
      setXrayActive(false);
      destroy();
      if (typeof onClose === 'function') onClose();
    });
  }

  function refresh() {
    if (destroyed) return;
    const target = readSameOriginFrame(iframeEl);
    if (!target.ok) {
      lastMeasurement = null;
      lastDelta = null;
      svgHost.innerHTML = '';
      renderHud('Same-origin proxy required for DOM X-Ray', false);
      return;
    }
    lastMeasurement = measureDocumentLayout(target.doc, target.win);
    let beforeSnap = null;
    if (compareBeforeIframeEl) {
      const cmp = readSameOriginFrame(compareBeforeIframeEl);
      if (cmp.ok) beforeSnap = measureDocumentLayout(cmp.doc, cmp.win);
    } else {
      beforeSnap = getXrayBaseline();
    }
    lastDelta = beforeSnap ? computeLayoutDelta(beforeSnap, lastMeasurement) : null;
    svgHost.innerHTML = renderXrayOverlaySvg({ measurement: lastMeasurement, delta: lastDelta, viewport: lastMeasurement.viewport });
    renderHud('', Boolean(beforeSnap));
  }

  function scheduleRefresh() {
    if (destroyed || rafId) return;
    if (typeof hostWin?.requestAnimationFrame === 'function') {
      rafId = hostWin.requestAnimationFrame(() => { rafId = 0; refresh(); });
    } else {
      refresh();
    }
  }

  const onLoad = () => { rebindFrameListeners(); scheduleRefresh(); };
  for (const frame of [iframeEl, compareBeforeIframeEl].filter(Boolean)) {
    if (typeof frame.addEventListener === 'function') {
      frame.addEventListener('load', onLoad);
      cleanups.push(() => frame.removeEventListener('load', onLoad));
    }
  }
  if (typeof hostWin?.ResizeObserver === 'function') {
    const ro = new hostWin.ResizeObserver(() => scheduleRefresh());
    ro.observe(containerEl);
    if (iframeEl) ro.observe(iframeEl);
    cleanups.push(() => ro.disconnect());
  }

  rebindFrameListeners();
  refresh();

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    if (rafId && typeof hostWin?.cancelAnimationFrame === 'function') {
      hostWin.cancelAnimationFrame(rafId);
      rafId = 0;
    }
    clearFrameCleanups();
    while (cleanups.length) {
      try { cleanups.pop()(); } catch { /* ignore */ }
    }
    layer.remove();
  }

  return { refresh, destroy, getLastMeasurement: () => lastMeasurement, getLastDelta: () => lastDelta };
}
