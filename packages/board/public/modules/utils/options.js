import { stripMarkdownPlain } from './markdown.js';

export function extractReplyDecisionOptions(rawText) {
  const lines = String(rawText || '').split(/\r?\n/);
  const groups = new Map();
  const optRe =
    /^(?:[-•*]\s+)?(?:\*\*)?(?:Variant\s+)?([A-Za-z0-9_]{2,18}[-–])?([ABC])(?:\s*\(([^)]{0,80})\))?(?:\*\*)?\s*[:.]\s*(?:\*\*)?(.+)$/;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    const m = trimmed.match(optRe);
    if (!m) continue;
    const rawPrefix = (m[1] || '').replace(/–$/, '-');
    const letter = m[2].toUpperCase();
    const note = (m[3] || '').trim();
    const desc = stripMarkdownPlain(m[4] || '').slice(0, 140);
    const groupKey = rawPrefix || 'default';
    if (!groups.has(groupKey)) groups.set(groupKey, []);
    const arr = groups.get(groupKey);
    const fullKey = rawPrefix ? `${rawPrefix}${letter}` : letter;
    if (arr.some((x) => x.key === fullKey)) continue;
    arr.push({
      key: fullKey,
      label: rawPrefix ? fullKey : `Variant ${letter}`,
      shortBtn: rawPrefix ? fullKey : letter,
      recommended: /recommend/i.test(note),
      desc,
    });
  }

  return Array.from(groups.entries())
    .map(([groupKey, options]) => ({ groupKey, options }))
    .filter((g) => g.options.length >= 2 && g.options.length <= 4);
}

export function normalizeStructuredOptions(rawOptions) {
  if (!Array.isArray(rawOptions) || rawOptions.length === 0) return [];
  return rawOptions.slice(0, 4).map((opt, idx) => {
    const rawKey = String(opt?.id || String.fromCharCode(65 + idx)).trim();
    const optMatch = rawKey.match(/^opt[_-]?([a-z0-9]+)$/i);
    const key = optMatch
      ? optMatch[1].toUpperCase()
      : rawKey && rawKey.length <= 3
        ? rawKey.toUpperCase()
        : String.fromCharCode(65 + idx);
    const fullLabel = String(opt?.label || `Variant ${key}`).trim();
    const prefixRe = new RegExp(`^(?:Variant\\s+)?${key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*[:.-]\\s*`, 'i');
    const strippedTitle = fullLabel.replace(prefixRe, '').trim() || fullLabel;
    const displayTitle = strippedTitle ? strippedTitle.charAt(0).toUpperCase() + strippedTitle.slice(1) : strippedTitle;
    const isShortLetter = /^[A-Za-z0-9]{1,3}$/.test(key);
    const decisionLabel =
      isShortLetter && !new RegExp(`^Variant\\s+${key}\\b`, 'i').test(fullLabel)
        ? `Variant ${key}: ${displayTitle}`
        : fullLabel;
    return {
      key,
      label: decisionLabel,
      displayTitle,
      shortBtn: String(opt?.shortLabel || displayTitle || `Variant ${key}`),
      recommended: Boolean(opt?.recommended),
      desc: String(opt?.description || '').trim(),
      isCard: true,
      screenId: String(opt?.screenId || '').trim(),
      preset: String(opt?.preset || '').trim(),
      previewUrl: String(opt?.previewUrl || '').trim(),
      imageUrl: String(opt?.imageUrl || '').trim(),
    };
  });
}

export function extractChoiceKeyFromText(raw) {
  const plain = String(raw || '').replace(/[*_\x60~]/g, '').trim();
  const choice = /^(?:(?:selected|chose|выбрал)\s+)?(?:(?:variant|option|вариант)\s+)?([\p{L}\d]{1,3})(?=[:.\s-]|$)/iu.exec(plain);
  return choice?.[1].toUpperCase() || '';
}
