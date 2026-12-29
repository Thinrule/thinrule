import { $ } from '../core/dom.js';

let sbPreviewObserver = null;

export function mountProgressiveStorybookPreviews() {
  if (sbPreviewObserver) {
    try {
      sbPreviewObserver.disconnect();
    } catch {
      /* ignore */
    }
    sbPreviewObserver = null;
  }
  const frames = Array.from(document.querySelectorAll('iframe.sb-lib-frame[data-sb-src]'));
  if (frames.length === 0) return;

  const queue = [];
  const queuedSet = new Set();
  let inFlight = 0;
  const MAX_CONCURRENT = 2;

  const pump = () => {
    while (inFlight < MAX_CONCURRENT && queue.length > 0) {
      const iframe = queue.shift();
      if (!iframe || !iframe.isConnected) continue;
      const src = iframe.getAttribute('data-sb-src');
      if (!src || iframe.getAttribute('src')) continue;
      inFlight += 1;
      let done = false;
      const finish = (ok) => {
        if (done) return;
        done = true;
        inFlight = Math.max(0, inFlight - 1);
        if (ok && iframe.isConnected) {
          iframe.classList.add('is-loaded');
          const ph = iframe.parentElement?.querySelector('.sb-lib-placeholder');
          if (ph) ph.classList.add('is-hidden');
        }
        pump();
      };
      const timer = setTimeout(() => finish(true), 3500);
      iframe.addEventListener(
        'load',
        () => {
          clearTimeout(timer);
          setTimeout(() => finish(true), 220);
        },
        { once: true }
      );
      iframe.addEventListener(
        'error',
        () => {
          clearTimeout(timer);
          finish(false);
        },
        { once: true }
      );
      iframe.setAttribute('src', src);
    }
  };

  const enqueue = (iframe) => {
    if (!iframe || queuedSet.has(iframe)) return;
    queuedSet.add(iframe);
    queue.push(iframe);
    pump();
  };

  if (typeof IntersectionObserver === 'function') {
    const root = $('map-viewport') || null;
    sbPreviewObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            sbPreviewObserver?.unobserve(entry.target);
            enqueue(entry.target);
          }
        }
      },
      { root, rootMargin: '120px 0px' }
    );
    frames.forEach((f) => sbPreviewObserver.observe(f));
  } else {
    frames.slice(0, 6).forEach(enqueue);
  }
}
