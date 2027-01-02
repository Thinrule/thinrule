import { state } from '../core/store.js';

let sbMapThumbHydrateTimer = null;

export function hydrateVisibleStorybookMapThumbs(vp) {
  if (!vp || !vp.isConnected) return;
  const vr = vp.getBoundingClientRect();
  if (!vr.width || !vr.height) return;
  const vcx = vr.left + vr.width / 2;
  const vcy = vr.top + vr.height / 2;
  const pad = 120;
  const evictPad = 640;

  const hydratePool = (selector, urlAttr, titleAttr, iframeClass, maxActive) => {
    const slots = Array.from(vp.querySelectorAll(selector));
    if (slots.length === 0) return;
    const visible = [];
    for (const slot of slots) {
      const r = slot.getBoundingClientRect();
      const farOut = r.right < vr.left - evictPad || r.left > vr.right + evictPad || r.bottom < vr.top - evictPad || r.top > vr.bottom + evictPad;
      if (farOut) {
        const staleIframe = slot.querySelector(`iframe.${iframeClass}`);
        if (staleIframe) staleIframe.remove();
        slot.classList.remove('is-loaded');
        continue;
      }
      const inView = r.right >= vr.left - pad && r.left <= vr.right + pad && r.bottom >= vr.top - pad && r.top <= vr.bottom + pad;
      if (inView) {
        const dist = Math.hypot(r.left + r.width / 2 - vcx, r.top + r.height / 2 - vcy);
        visible.push({ slot, dist });
      }
    }
    visible.sort((a, b) => a.dist - b.dist);
    const keepSet = new Set(visible.slice(0, maxActive).map((v) => v.slot));
    for (const slot of slots) {
      if (!keepSet.has(slot)) {
        const existing = slot.querySelector(`iframe.${iframeClass}`);
        if (existing) {
          existing.remove();
          slot.classList.remove('is-loaded');
        }
      }
    }
    for (const slot of keepSet) {
      if (slot.querySelector(`iframe.${iframeClass}`)) continue;
      const url = slot.getAttribute(urlAttr);
      if (!url) continue;
      const ifr = document.createElement('iframe');
      ifr.className = iframeClass;
      ifr.loading = 'lazy';
      ifr.tabIndex = -1;
      ifr.setAttribute('aria-hidden', 'true');
      ifr.title = slot.getAttribute(titleAttr) || 'Screen preview';
      const onDone = () => {
        slot.classList.add('is-loaded');
        if (iframeClass === 'map-live-thumb-iframe' && slot.dataset.mapQueuePending === '1') {
          delete slot.dataset.mapQueuePending;
          scheduleStorybookMapThumbsHydration(vp, 60);
        }
      };
      ifr.addEventListener('load', onDone, { once: true });
      if (iframeClass === 'map-live-thumb-iframe') {
        slot.dataset.mapQueuePending = '1';
      }
      ifr.src = url;
      slot.appendChild(ifr);
    }
  };

  const MAX_SB_PROGRESSIVE_IFRAMES = 12;
  const MAX_MAP_LIVE_IFRAMES = 1;
  const MAX_ACTIVE_MAP_IFRAMES = state.boardEdition === 'free' ? 6 : 12;
  void MAX_MAP_LIVE_IFRAMES;
  hydratePool('.sb-live-thumb-slot[data-sb-live-url]', 'data-sb-live-url', 'data-sb-title', 'sb-map-live-iframe', MAX_SB_PROGRESSIVE_IFRAMES);
  /* Load map iframe previews sequentially (1 in flight) with a strict active-viewport pool cap so large apps never overload dev servers */
  const mapSlots = Array.from(vp.querySelectorAll('.map-live-thumb-slot[data-map-live-url]'));
  const slotDistFromViewport = (s) => {
    const r = s.getBoundingClientRect();
    const dx = r.right < vr.left ? vr.left - r.right : r.left > vr.right ? r.left - vr.right : 0;
    const dy = r.bottom < vr.top ? vr.top - r.bottom : r.top > vr.bottom ? r.top - vr.bottom : 0;
    return Math.hypot(dx, dy);
  };
  const isSlotVisible = (s) => {
    const r = s.getBoundingClientRect();
    return r.right >= vr.left - pad && r.left <= vr.right + pad && r.bottom >= vr.top - pad && r.top <= vr.bottom + pad;
  };
  const mountedMapSlots = mapSlots.filter((s) => Boolean(s.querySelector('iframe.map-live-thumb-iframe')));
  if (mountedMapSlots.length > MAX_ACTIVE_MAP_IFRAMES) {
    const evictable = mountedMapSlots
      .filter((s) => !isSlotVisible(s) && s.dataset.mapQueuePending !== '1')
      .sort((a, b) => slotDistFromViewport(b) - slotDistFromViewport(a));
    let excess = mountedMapSlots.length - MAX_ACTIVE_MAP_IFRAMES;
    for (const oldSlot of evictable) {
      if (excess <= 0) break;
      oldSlot.querySelector('iframe.map-live-thumb-iframe')?.remove();
      oldSlot.classList.remove('is-loaded');
      delete oldSlot.dataset.mapQueuePending;
      excess -= 1;
    }
  }
  const pendingMapIframe = mapSlots.find((s) => s.dataset.mapQueuePending === '1' && s.querySelector('iframe.map-live-thumb-iframe'));
  if (!pendingMapIframe) {
    const nextUnloaded = mapSlots.find((s) => !s.querySelector('iframe.map-live-thumb-iframe') && isSlotVisible(s));
    if (nextUnloaded) {
      const currentlyMounted = mapSlots.filter((s) => Boolean(s.querySelector('iframe.map-live-thumb-iframe')));
      if (currentlyMounted.length >= MAX_ACTIVE_MAP_IFRAMES) {
        const farthestOffscreen = currentlyMounted
          .filter((s) => !isSlotVisible(s) && s.dataset.mapQueuePending !== '1')
          .sort((a, b) => slotDistFromViewport(b) - slotDistFromViewport(a))[0];
        if (farthestOffscreen) {
          farthestOffscreen.querySelector('iframe.map-live-thumb-iframe')?.remove();
          farthestOffscreen.classList.remove('is-loaded');
          delete farthestOffscreen.dataset.mapQueuePending;
        } else {
          return;
        }
      }
      const url = nextUnloaded.getAttribute('data-map-live-url');
      if (url) {
        const ifr = document.createElement('iframe');
        ifr.className = 'map-live-thumb-iframe';
        ifr.loading = 'lazy';
        ifr.tabIndex = -1;
        ifr.setAttribute('aria-hidden', 'true');
        ifr.title = nextUnloaded.getAttribute('data-map-live-title') || 'Screen preview';
        nextUnloaded.dataset.mapQueuePending = '1';
        let settled = false;
        const finishNext = () => {
          if (settled) return;
          settled = true;
          if (!vp.isConnected) return;
          nextUnloaded.classList.add('is-loaded');
          delete nextUnloaded.dataset.mapQueuePending;
          scheduleStorybookMapThumbsHydration(vp, 60);
        };
        ifr.addEventListener('load', finishNext, { once: true });
        ifr.addEventListener('error', finishNext, { once: true });
        setTimeout(finishNext, 6000);
        ifr.src = url;
        nextUnloaded.appendChild(ifr);
      }
    }
  }
}

export function scheduleStorybookMapThumbsHydration(vp, delay = 140) {
  if (typeof setTimeout !== 'function') return;
  clearTimeout(sbMapThumbHydrateTimer);
  sbMapThumbHydrateTimer = setTimeout(() => hydrateVisibleStorybookMapThumbs(vp), delay);
}
