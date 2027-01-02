export function findPrimaryDirectTextNode(el) {
  if (!el) return null;
  const textNodes = [];
  for (const child of el.childNodes) {
    if (child.nodeType === 3 && String(child.nodeValue || '').trim().length > 0) {
      textNodes.push(child);
    }
  }
  if (textNodes.length === 0) return null;
  return textNodes.sort((a, b) => String(b.nodeValue || '').trim().length - String(a.nodeValue || '').trim().length)[0];
}

export function resolveEditableTextTarget(rawEl, doc) {
  if (!rawEl || !doc) return null;
  let el = rawEl.nodeType === 1 ? rawEl : rawEl.parentElement;
  if (!el || el === doc.body || el === doc.documentElement) return null;

  if (el.closest && el.closest('svg')) {
    el = el.closest('svg').parentElement;
  }
  if (!el || el === doc.body || el === doc.documentElement) return null;

  const tag0 = (el.tagName || '').toLowerCase();
  if ((tag0 === 'input' || tag0 === 'textarea') && el.getAttribute('placeholder')) {
    const ph = String(el.getAttribute('placeholder') || '');
    return {
      el,
      textNode: null,
      isPlaceholder: true,
      origText: el.dataset.trOrigPlaceholder !== undefined ? el.dataset.trOrigPlaceholder : ph,
      currentText: ph,
    };
  }

  const MAX_TEXT_LEN = 4000;
  const SKIP_TAGS = new Set(['html', 'body', 'main', 'section', 'article', 'table', 'tbody', 'thead', 'tr', 'ul', 'ol', 'nav', 'header', 'footer', 'aside', 'form']);
  let cur = el;
  for (let depth = 0; depth < 4 && cur && cur !== doc.body; depth += 1) {
    const tName = (cur.tagName || '').toLowerCase();
    if (SKIP_TAGS.has(tName)) break;
    const directTn = findPrimaryDirectTextNode(cur);
    if (directTn) {
      const txt = String(directTn.nodeValue || '').replace(/\s+/g, ' ').trim();
      if (txt.length > 0 && txt.length <= MAX_TEXT_LEN) {
        return {
          el: cur,
          textNode: directTn,
          isPlaceholder: false,
          origText: cur.dataset.trOrigText !== undefined ? cur.dataset.trOrigText : txt,
          currentText: txt,
        };
      }
    }
    const totalTxt = String(cur.textContent || '').replace(/\s+/g, ' ').trim();
    const childBlocks = cur.querySelectorAll('div, p, li, tr, section, article, table, button, a, h1, h2, h3, h4').length;
    if (totalTxt.length > 0 && totalTxt.length <= MAX_TEXT_LEN && childBlocks === 0) {
      return {
        el: cur,
        textNode: null,
        isPlaceholder: false,
        origText: cur.dataset.trOrigText !== undefined ? cur.dataset.trOrigText : totalTxt,
        currentText: totalTxt,
      };
    }
    cur = cur.parentElement;
  }
  return null;
}

export function setElementDraftText(el, newText, { commentId = '', origText = '', isPlaceholder = false } = {}) {
  if (!el) return;
  if (isPlaceholder) {
    if (el.dataset.trOrigPlaceholder === undefined) {
      el.dataset.trOrigPlaceholder = origText || el.getAttribute('placeholder') || '';
    }
    el.setAttribute('placeholder', newText);
    el.dataset.trTextEdited = '1';
    if (commentId) el.dataset.trEditCommentId = commentId;
    return;
  }
  const directTn = findPrimaryDirectTextNode(el);
  const currentVal = directTn
    ? String(directTn.nodeValue || '').replace(/\s+/g, ' ').trim()
    : String(el.textContent || '').replace(/\s+/g, ' ').trim();
  if (el.dataset.trOrigText === undefined) {
    el.dataset.trOrigText = origText || currentVal;
  }
  if (directTn) {
    const raw = String(directTn.nodeValue || '');
    const lead = raw.match(/^\s*/)?.[0] || '';
    const trail = raw.match(/\s*$/)?.[0] || '';
    directTn.nodeValue = `${lead}${newText}${trail}`;
  } else if (el.children.length === 0) {
    el.textContent = newText;
  }
  el.dataset.trTextEdited = '1';
  if (commentId) el.dataset.trEditCommentId = commentId;
}

export function restoreElementDraftText(el) {
  if (!el) return;
  if (el.dataset.trOrigPlaceholder !== undefined) {
    el.setAttribute('placeholder', el.dataset.trOrigPlaceholder);
    delete el.dataset.trOrigPlaceholder;
  }
  if (el.dataset.trOrigText !== undefined) {
    const orig = el.dataset.trOrigText;
    const directTn = findPrimaryDirectTextNode(el);
    if (directTn) {
      const raw = String(directTn.nodeValue || '');
      const lead = raw.match(/^\s*/)?.[0] || '';
      const trail = raw.match(/\s*$/)?.[0] || '';
      directTn.nodeValue = `${lead}${orig}${trail}`;
    } else if (el.children.length === 0) {
      el.textContent = orig;
    }
    delete el.dataset.trOrigText;
  }
  delete el.dataset.trTextEdited;
  delete el.dataset.trEditCommentId;
}
