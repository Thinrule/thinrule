import { esc } from '../core/dom.js';
import { state } from '../core/store.js';

export function renderStudioAi({ draft, providersList, curProv, keyBadgeText, savedForProvider, aiTestRes }) {
  return `<div class="studio-section studio-ai-section">
                        <div class="studio-section-title">
                          <span>Auto-clean &amp; title comments</span>
                          <button type="button" class="studio-chip ${draft.enabled ? 'active' : ''}" data-ai-toggle="1" aria-pressed="${Boolean(draft.enabled)}">${draft.enabled ? 'On' : 'Off'}</button>
                        </div>
                        <div class="studio-ai-note">Off by default for 100% offline use. Cleans dictated or long comments into a 3-6 word title and structured bullets while keeping the original text.</div>

                        <div class="studio-section-title" style="margin-top:10px;"><span>Provider</span></div>
                        <div class="studio-chip-wrap">
                          ${providersList
                            .map(
                              (p) =>
                                `<button type="button" class="studio-chip ${draft.provider === p.id ? 'active' : ''}" data-ai-provider="${esc(p.id)}">${esc(p.label)}</button>`
                            )
                            .join('')}
                        </div>

                        <div class="studio-section-title" style="margin-top:10px;"><span>Model (fast &amp; low-cost default)</span></div>
                        <div class="studio-chip-wrap">
                          ${(curProv.models || [])
                            .map(
                              (m) =>
                                `<button type="button" class="studio-chip ${!draft.customModel && draft.model === m ? 'active' : ''}" data-ai-model="${esc(m)}">${esc(m)}</button>`
                            )
                            .join('')}
                        </div>
                        <input id="studio-ai-custom-model" class="tree-search studio-ai-input" type="text" value="${esc(draft.customModel || '')}" placeholder="Optional custom model ID (overrides preset)" aria-label="Custom model ID" autocomplete="off" spellcheck="false" />

                        <div class="studio-section-title" style="margin-top:10px;">
                          <span>API Key (BYOK)</span>
                          <span class="mono studio-ai-key-status">${esc(keyBadgeText)}</span>
                        </div>
                        <div class="studio-ai-key-row">
                          <input id="studio-ai-key" class="tree-search studio-ai-input" type="password" value="${esc(draft.apiKey || '')}" placeholder="${esc(savedForProvider ? 'Leave blank to keep saved key' : curProv.keyPlaceholder || 'API key...')}" aria-label="Provider API key" autocomplete="off" spellcheck="false" />
                          ${savedForProvider ? `<button type="button" class="studio-chip" data-ai-clear-key="1" title="Remove stored key for this provider">Clear</button>` : ''}
                        </div>
                        <div class="studio-ai-note">Stored locally in .thinrule/ (0600, gitignored). Sent directly to ${esc(curProv.label)} API only.</div>

                        <div class="studio-ai-actions">
                          <button type="button" class="btn btn-ghost" data-ai-test="1" ${state.aiTesting ? 'disabled' : ''}>${state.aiTesting ? 'Testing...' : 'Test key'}</button>
                          <button type="button" class="btn btn-primary" data-ai-save="1" ${state.aiSaving ? 'disabled' : ''}>${state.aiSaving ? 'Saving...' : 'Save'}</button>
                        </div>
                        ${
                          aiTestRes
                            ? `<div class="studio-ai-feedback ${aiTestRes.ok ? 'is-ok' : 'is-err'}" role="status">${esc(aiTestRes.message)}</div>`
                            : ''
                        }
                      </div>`;
}
