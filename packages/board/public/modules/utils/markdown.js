import { esc } from '../core/dom.js';

export function stripMarkdownPlain(text) {
  return String(text || '')
    .replace(/```[\s\S]*?```/g, (m) => m.replace(/```[^\n]*\n?|```/g, ' '))
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/(^|[^\w*])\*([^*\n]+)\*(?=[^\w*]|$)/g, '$1$2')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

const STRUCTURED_LABEL_PAT =
  '(?:What we found|Why it matters|How to fix|Expected|Actual|Что нашли|Почему это важно|Как поправить|Ожидание|Факт)';
const INLINE_LABEL_SPLIT_RE = new RegExp(`([.!?…])\\s+(?=\\*?\\*?${STRUCTURED_LABEL_PAT}:)`, 'gi');
const LINE_LEAD_LABEL_RE = new RegExp(`^(${STRUCTURED_LABEL_PAT}:)(\\s+|$)`, 'i');

export function renderInlineMarkdown(raw) {
  const codeTokens = [];
  const safe = esc(String(raw || '').replaceAll('\u0000', ''));
  // 1. Protect inline `code` spans first
  let out = safe.replace(/`([^`\n]+)`/g, (_m, code) => {
    const idx = codeTokens.length;
    codeTokens.push(`<code class="md-inline-code">${code}</code>`);
    return `\u0000CODE${idx}\u0000`;
  });
  // 2. Markdown links [label](https://...)
  out = out.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, (_m, lbl, href) => {
    const idx = codeTokens.length;
    codeTokens.push(`<a class="md-link" href="${href}" target="_blank" rel="noopener noreferrer">${lbl}</a>`);
    return `\u0000CODE${idx}\u0000`;
  });
  // 3. Bold **...**
  out = out.replace(/\*\*([^*\n]+?)\*\*/g, '<strong>$1</strong>');
  // 3b. Auto-highlight bare structured labels at the start of a line (e.g. "What we found:", "Что нашли:")
  out = out.replace(LINE_LEAD_LABEL_RE, '<strong class="md-lead-label">$1</strong>$2');
  // 4. Italic *...* (avoid matching inside words or lone asterisks)
  out = out.replace(/(^|[\s([{"'«])\*([^*\n]+?)\*(?=[\s)\]}"'».,:;!?]|$)/g, '$1<em>$2</em>');
  // 5. Relative board deep links (e.g. "Open live split compare: /?screen=demo-billing-a&mode=compare")
  out = out.replace(
    /(?:Open\s+live\s+split\s+compare\s*:\s*)?(\/\?(?:screen|group|comment)=[^\s<)"'\u0000]+)/gi,
    (_m, rawPath) => {
      const clean = rawPath.replace(/[.,;:!?]+$/, '');
      const tail = rawPath.slice(clean.length);
      const isCmp = /mode=compare/i.test(clean);
      const label = isCmp ? 'Open live split compare &rarr;' : 'Open screen &rarr;';
      const idx = codeTokens.length;
      codeTokens.push(
        `<button type="button" class="inline-compare-link" data-open-compare-link="${clean}">${label}</button>${tail}`
      );
      return `\u0000CODE${idx}\u0000`;
    }
  );
  // 6. Bare https:// URLs
  out = out.replace(/(https?:\/\/[^\s<)"'\u0000]+)/g, (url) => {
    const clean = url.replace(/[.,;:!?]+$/, '');
    const tail = url.slice(clean.length);
    return `<a class="md-link" href="${clean}" target="_blank" rel="noopener noreferrer">${clean}</a>${tail}`;
  });
  // 7. Restore protected tokens
  out = out.replace(/\u0000CODE(\d+)\u0000/g, (_m, i) => codeTokens[Number(i)] || '');
  return out;
}

export function renderMarkdownBlocks(rawBody) {
  const text = String(rawBody || '').trim();
  if (!text) return '';
  // Split fenced ```code``` blocks
  const segments = [];
  const fenceRe = /```[a-zA-Z0-9_-]*\n?([\s\S]*?)```/g;
  let lastIdx = 0;
  let match;
  while ((match = fenceRe.exec(text)) !== null) {
    if (match.index > lastIdx) {
      segments.push({ type: 'text', value: text.slice(lastIdx, match.index) });
    }
    segments.push({ type: 'code', value: match[1].replace(/\n$/, '') });
    lastIdx = match.index + match[0].length;
  }
  if (lastIdx < text.length) {
    segments.push({ type: 'text', value: text.slice(lastIdx) });
  }

  const htmlParts = [];
  for (const seg of segments) {
    if (seg.type === 'code') {
      htmlParts.push(`<pre class="md-code"><code>${esc(seg.value)}</code></pre>`);
      continue;
    }
    // Split dense inline structured labels ("... Why it matters: ...") onto clean separate paragraphs
    const structuredSeg = seg.value.replace(INLINE_LABEL_SPLIT_RE, '$1\n\n');
    const lines = structuredSeg.split(/\r?\n/);
    let listType = null; // 'ul' | 'ol'
    let listStart = 1;
    let listItems = [];
    let paraLines = [];

    const flushPara = () => {
      if (paraLines.length === 0) return;
      htmlParts.push(`<p class="reply-text">${paraLines.map((l) => renderInlineMarkdown(l)).join('<br/>')}</p>`);
      paraLines = [];
    };
    const flushList = () => {
      if (!listType || listItems.length === 0) return;
      const tag = listType;
      const cls = listType === 'ol' ? 'md-list md-olist' : 'md-list';
      const startAttr = listType === 'ol' && listStart > 1 ? ` start="${listStart}"` : '';
      htmlParts.push(`<${tag} class="${cls}"${startAttr}>${listItems.map((it) => `<li>${renderInlineMarkdown(it)}</li>`).join('')}</${tag}>`);
      listType = null;
      listStart = 1;
      listItems = [];
    };

    for (const rawLine of lines) {
      const line = rawLine.trimEnd();
      const trimmed = line.trim();
      if (!trimmed) {
        flushPara();
        flushList();
        continue;
      }
      const hMatch = trimmed.match(/^#{1,4}\s+(.+)$/);
      const ulMatch = trimmed.match(/^(?:[-•*]|\u2022)\s+(.+)$/);
      const olMatch = trimmed.match(/^(\d+)[.)]\s+(.+)$/);
      if (hMatch) {
        flushPara();
        flushList();
        htmlParts.push(`<p class="reply-text md-subheading">${renderInlineMarkdown(hMatch[1])}</p>`);
      } else if (ulMatch) {
        flushPara();
        if (listType && listType !== 'ul') flushList();
        listType = 'ul';
        listItems.push(ulMatch[1]);
      } else if (olMatch) {
        flushPara();
        if (listType && listType !== 'ol') flushList();
        if (!listType) {
          listType = 'ol';
          listStart = Math.max(1, parseInt(olMatch[1], 10) || 1);
        }
        listItems.push(olMatch[2]);
      } else {
        flushList();
        // Start a fresh paragraph when a new structured label begins on a consecutive line
        if (paraLines.length > 0 && (LINE_LEAD_LABEL_RE.test(trimmed) || new RegExp(`^\\*\\*${STRUCTURED_LABEL_PAT}:`, 'i').test(trimmed))) {
          flushPara();
        }
        paraLines.push(trimmed);
      }
    }
    flushPara();
    flushList();
  }
  return htmlParts.join('');
}

export function formatReplyHtml(rawText) {
  const lines = String(rawText || '').split('\n');
  const quotes = [];
  const rest = [];
  let inQuote = true;
  for (const line of lines) {
    if (inQuote && line.startsWith('> ')) {
      quotes.push(line.slice(2));
    } else {
      inQuote = false;
      rest.push(line);
    }
  }
  const qHtml =
    quotes.length > 0
      ? `<blockquote class="reply-quote">${quotes.map((l) => renderInlineMarkdown(l)).join('<br/>')}</blockquote>`
      : '';
  const body = rest.join('\n').trim();
  const bHtml = body ? `<div class="md-body">${renderMarkdownBlocks(body)}</div>` : '';
  return `${qHtml}${bHtml}`;
}

export const renderMarkdown = renderMarkdownBlocks;
