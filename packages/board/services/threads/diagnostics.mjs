function createDiagnostics(ctx) {
  const { redactFaultText } = ctx;

  const VALID_TEXT_EDIT_SCOPES = new Set(['this_element', 'component', 'product_wide']);
  function sanitizeTextEdit(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const before = typeof raw.before === 'string' ? raw.before.replaceAll('\u2014', '-').replace(/\r\n/g, '\n').trim().slice(0, 600) : '';
    const after = typeof raw.after === 'string' ? raw.after.replaceAll('\u2014', '-').replace(/\r\n/g, '\n').trim().slice(0, 600) : '';
    if ((!before && !after) || before === after) return null;
    const rawScope = typeof raw.scope === 'string' ? raw.scope.trim().toLowerCase() : 'this_element';
    const scope = VALID_TEXT_EDIT_SCOPES.has(rawScope) ? rawScope : 'this_element';
    const componentName = typeof raw.componentName === 'string' ? raw.componentName.trim().slice(0, 120) : '';
    const selector = typeof raw.selector === 'string' ? raw.selector.trim().slice(0, 240) : '';
    const tag = typeof raw.tag === 'string' ? raw.tag.trim().toLowerCase().slice(0, 32) : '';
    const isPlaceholder = Boolean(raw.isPlaceholder);
    const note = typeof raw.note === 'string' ? raw.note.replaceAll('\u2014', '-').trim().slice(0, 1000) : '';
    return {
      before,
      after,
      scope,
      ...(componentName ? { componentName } : {}),
      ...(selector ? { selector } : {}),
      ...(tag ? { tag } : {}),
      ...(isPlaceholder ? { isPlaceholder: true } : {}),
      ...(note ? { note } : {}),
    };
  }

  function sanitizePinDiagnostics(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const out = {};

    if (Array.isArray(raw.faults) && raw.faults.length > 0) {
      const faults = [];
      for (const f of raw.faults.slice(0, 8)) {
        if (!f || typeof f !== 'object') continue;
        const message = redactFaultText(f.message || f.error || '', 400);
        if (!message) continue;
        const kind = ['js', 'promise', 'console', 'network'].includes(f.kind) ? f.kind : 'console';
        const source = f.source === 'client' ? 'client' : 'iframe';
        const statusNum = Number(f.status);
        const item = {
          ts: redactFaultText(f.ts || new Date().toISOString(), 40),
          source,
          kind,
          message,
        };
        const stack = redactFaultText(f.stack || '', 900);
        const url = redactFaultText(f.url || '', 260);
        const method = redactFaultText(f.method || '', 12).toUpperCase();
        if (stack) item.stack = stack;
        if (url) item.url = url;
        if (method) item.method = method;
        if (Number.isFinite(statusNum) && statusNum >= 100 && statusNum <= 599) item.status = Math.round(statusNum);
        faults.push(item);
      }
      if (faults.length > 0) out.faults = faults;
    }

    if (raw.element && typeof raw.element === 'object' && !Array.isArray(raw.element)) {
      const e = raw.element;
      const elem = {};
      const tag = redactFaultText(e.tag || '', 32).toLowerCase();
      if (tag) elem.tag = tag;
      const selector = redactFaultText(e.selector || '', 240);
      if (selector) elem.selector = selector;
      const text = redactFaultText(e.text || '', 160);
      if (text) elem.text = text;
      const role = redactFaultText(e.role || '', 40);
      if (role) elem.role = role;
      const dataSlot = redactFaultText(e.dataSlot || '', 80);
      if (dataSlot) elem.dataSlot = dataSlot;
      const dataTestId = redactFaultText(e.dataTestId || '', 80);
      if (dataTestId) elem.dataTestId = dataTestId;
      const reviewKey = redactFaultText(e.reviewKey || '', 120);
      if (reviewKey) elem.reviewKey = reviewKey;
      const classes = redactFaultText(e.classes || '', 220);
      if (classes) elem.classes = classes;
      const debugSource = redactFaultText(e.debugSource || '', 180);
      if (debugSource) elem.debugSource = debugSource;
      if (e.rect && typeof e.rect === 'object') {
        const w = Math.round(Number(e.rect.w));
        const h = Math.round(Number(e.rect.h));
        if (Number.isFinite(w) && Number.isFinite(h) && w >= 0 && h >= 0 && w <= 20000 && h <= 20000) {
          elem.rect = { w, h };
        }
      }
      if (Array.isArray(e.reactComponents) && e.reactComponents.length > 0) {
        const comps = e.reactComponents
          .map((c) => redactFaultText(c, 80))
          .filter(Boolean)
          .slice(0, 8);
        if (comps.length > 0) elem.reactComponents = comps;
      }
      if (e.styles && typeof e.styles === 'object' && !Array.isArray(e.styles)) {
        const ALLOWED_STYLE_KEYS = [
          'display',
          'flexDirection',
          'gap',
          'padding',
          'margin',
          'fontFamily',
          'fontSize',
          'fontWeight',
          'lineHeight',
          'letterSpacing',
          'color',
          'backgroundColor',
          'borderColor',
          'borderRadius',
          'boxShadow',
        ];
        const styles = {};
        for (const k of ALLOWED_STYLE_KEYS) {
          const v = redactFaultText(e.styles[k] || '', 120);
          if (v) styles[k] = v;
        }
        if (Object.keys(styles).length > 0) elem.styles = styles;
      }
      if (Object.keys(elem).length > 0) out.element = elem;
    }

    return Object.keys(out).length > 0 ? out : null;
  }

  /* =========================================================================
   * PRO / WRITE LAYER: TOKEN LAB DIFFS, POST-HMR VERIFICATION & TASTE MEMORY
   * Cleanly separated from read-only bridge & catalog inspection paths.
   * ========================================================================= */

  return { sanitizeTextEdit, sanitizePinDiagnostics };
}

export { createDiagnostics };
