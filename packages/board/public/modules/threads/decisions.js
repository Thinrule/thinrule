import { esc } from '../core/dom.js';
import { state } from '../core/store.js';
import { formatReplyHtml } from '../utils/markdown.js';
import { extractReplyDecisionOptions, normalizeStructuredOptions } from '../utils/options.js';
import { getCommentStatus } from '../utils/status.js';
import { icon } from '../utils/icons.js';
import { sanitizeClientVariantPreviewUrl } from '../navigation/preview.js';
import { resolveScreenId } from '../navigation/screens.js';

export function previewTarget(opt, comment) {
  const image = sanitizeClientVariantPreviewUrl(opt.imageUrl);
  const url = sanitizeClientVariantPreviewUrl(opt.previewUrl);
  const id = resolveScreenId(opt.screenId || comment.screenId || state.activeScreenId);
  const screen = state.screens.find(sc => sc.id === id);
  const preset = opt.preset || (id === state.activeScreenId ? state.activePresetId : '');
  const fallback = !image && !url && !opt.screenId && !opt.preset;
  const hasScreen = screen && (screen.shotUrl || screen.liveAppUrl || screen.storyId || screen.storybookId ||
    screen.presets?.some(p => p.id === preset && (p.shotUrl || p.url || p.storyId)));
  if (!image && !url && !hasScreen) return null;
  return { image, url, screen, preset, fallback };
}

function previewButton(opt, comment, message, archived = false) {
  const target = previewTarget(opt, comment);
  if (!target) return '';
  return `<button type="button" class="qd-preview-btn${archived ? ' is-compact' : ''}"
    ${archived ? 'data-preview-archived="1"' : ''}
    data-preview-option-url="${esc(target.url)}" data-preview-option-image="${esc(target.image)}"
    data-preview-option-screen="${esc(target.screen?.id || '')}" data-preview-option-preset="${esc(target.preset || '')}"
    data-preview-option-key="${esc(opt.key)}" data-preview-option-label="${esc(opt.displayTitle)}"
    data-preview-comment-id="${esc(comment.id)}" data-preview-reply-id="${esc(message.replyId || '')}"
    aria-haspopup="dialog" aria-label="Preview ${archived ? 'archived ' : ''}option ${esc(opt.key)}">
    ${icon('eye', 'ic-xs')}<span>Preview</span></button>`;
}

export function renderArchivedOptionsHtml(rawOptions, comment, message) {
  const opts = normalizeStructuredOptions(rawOptions);
  if (opts.length === 0) return '';
  return `<div class="msg-options-archive">
    ${opts
      .map(
        (opt) => `
      <div class="msg-option-row ${opt.recommended ? 'is-rec' : ''}">
        <span class="qd-key-pill">${esc(opt.key)}</span>
        <div class="msg-option-body">
          <div class="msg-option-title">${esc(opt.displayTitle)}${opt.recommended ? ' <span class="qd-rec-inline">Recommended</span>' : ''}</div>
          ${opt.desc ? `<div class="msg-option-desc">${esc(opt.desc)}</div>` : ''}
        </div>
        ${previewButton(opt, comment, message, true)}
      </div>`
      )
      .join('')}
  </div>`;
}

export function renderQuickDecisionBarHtml(c, allMessages, isRes) {
  if (isRes || !Array.isArray(allMessages) || allMessages.length === 0) return '';
  const st = getCommentStatus(c);
  if (st === 'resolved') return '';
  const lastMsg = allMessages[allMessages.length - 1];
  const isTeamLast = Boolean(lastMsg && lastMsg.role === 'team');
  const nextActionText = st === 'ready_for_review' && isTeamLast && lastMsg.nextAction ? String(lastMsg.nextAction).trim() : '';

  let groups = [];
  const optionsMessage = activeDecisionMessage(c, allMessages);
  if (optionsMessage) {
    if (Array.isArray(optionsMessage.options) && optionsMessage.options.length > 0) {
      groups = [
        {
          groupKey: 'default',
          isCards: true,
          options: normalizeStructuredOptions(optionsMessage.options),
        },
      ];
    } else {
      groups = extractReplyDecisionOptions(optionsMessage.text || '');
    }
  }

  const showReviewBar = st === 'ready_for_review';
  if (!nextActionText && groups.length === 0 && !showReviewBar) return '';

  const nextActionHtml = nextActionText
    ? `<div class="thread-next-action">
        <span class="thread-next-action-label">Action needed</span>
        <div class="thread-next-action-body">${formatReplyHtml(nextActionText)}</div>
      </div>`
    : '';

  const decisionHtml =
    groups.length > 0
      ? `<div class="quick-decision-bar" aria-label="Choose a variant">
          ${groups
            .map(
              (g) => `
              <div class="quick-decision-group">
                <span class="quick-decision-label">${g.groupKey === 'default' ? 'Choose a variant' : `${esc(g.groupKey.replace(/-$/, ''))}`}</span>
                <div class="quick-decision-btns ${g.isCards ? 'is-cards' : ''}">
                  ${g.options
                    .map((opt) =>
                      opt.isCard
                        ? `
                      <div class="qd-card-wrap ${opt.recommended ? 'is-rec' : ''}">
                      <button type="button"
                        class="quick-decision-btn is-card is-in-wrap ${opt.recommended ? 'is-rec' : ''}"
                        data-pick-decision="${esc(c.id)}"
                        data-decision-label="${esc(opt.label)}"
                        title="${esc(opt.desc ? `${opt.label}: ${opt.desc}` : opt.label)}"
                      >
                        <span class="qd-card-head">
                          <span class="qd-key-pill">${esc(opt.key)}</span>
                          <span class="qd-card-title">${esc(opt.displayTitle)}</span>
                          ${opt.recommended ? '<span class="qd-rec">Recommended</span>' : ''}
                        </span>
                        ${opt.desc ? `<span class="qd-card-desc">${esc(opt.desc)}</span>` : ''}
                      </button>
                      ${previewButton(opt, c, optionsMessage)}
                      </div>
                    `
                        : `
                      <button type="button"
                        class="quick-decision-btn ${opt.recommended ? 'is-rec' : ''}"
                        data-pick-decision="${esc(c.id)}"
                        data-decision-label="${esc(opt.label)}"
                        title="${esc(opt.desc ? `${opt.label}: ${opt.desc}` : opt.label)}"
                      >
                        <span>${esc(opt.shortBtn.startsWith('Select ') ? opt.shortBtn : `Select ${opt.shortBtn}`)}</span>
                        ${opt.recommended ? '<span class="qd-rec">Recommended</span>' : ''}
                      </button>
                    `
                    )
                    .join('')}
                </div>
              </div>
            `
            )
            .join('')}
        </div>`
      : '';

  const reviewBarHtml = showReviewBar
    ? `<div class="review-action-bar" aria-label="Thread review actions">
        <button type="button" class="review-action-btn is-accept" data-toggle-resolve="${esc(c.id)}" data-next-status="resolved" title="Accept result and resolve thread">
          \u2713 Accept
        </button>
        <button type="button" class="review-action-btn is-revise" data-focus-reply="${esc(c.id)}" title="Return thread to In Work and write what needs rework">
          Needs rework
        </button>
      </div>${
        state.boardEdition === 'free'
          ? `<button type="button" class="tr-thread-core-hint" data-open-core-preview="see-every-change">Compare Before / After visually in Pro &rarr;</button>`
          : ''
      }`
    : '';

  return `${nextActionHtml}${decisionHtml}${reviewBarHtml}`;
}

function isOptionChoiceMessage(m) {
  if (!m) return false;
  if (/^Selected \*\*.+\*\*$/.test(String(m.text || '').trim())) return true;
  if (m.role !== 'owner') return false;
  if (m.chosenOption && String(m.chosenOption).trim()) return true;
  const plain = String(m.text || '')
    .replace(/[*_`~]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return /^(?:Выбрал|Chose|Selected)\s+(?:вариант\s+|option\s+|variant\s+|[A-Za-zА-Яа-яЁё0-9]{1,3}\s*[:.-])/i.test(plain);
}

function isOptionMessageAlreadySettled(c, msg) {
  const settled = c?.settledDecision;
  if (!settled || !settled.chosenOption) return false;
  const msgKeyId = String(msg.replyId || msg.id || 'root');
  if (settled.optionsMessageId) {
    return String(settled.optionsMessageId).trim() === msgKeyId;
  }
  const msgTs = msg?.createdAt ? Date.parse(msg.createdAt) : NaN;
  const settledTs = settled.settledAt ? Date.parse(settled.settledAt) : NaN;
  if (Number.isFinite(msgTs) && Number.isFinite(settledTs) && msgTs > settledTs) {
    return false;
  }
  return true;
}

export function activeDecisionMessage(c, messages) {
  if (getCommentStatus(c) === 'resolved') return null;
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i];
    if (isOptionChoiceMessage(m)) break;
    if (m.role !== 'team') continue;
    if (m.options?.length || extractReplyDecisionOptions(m.text || '').length) {
      return isOptionMessageAlreadySettled(c, m) ? null : m;
    }
  }
  return null;
}
