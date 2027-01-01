import { esc } from '../core/dom.js';
import { isStorybookChapterId, state } from '../core/store.js';
import { getScreen } from '../navigation/screens.js';
import { icon } from '../utils/icons.js';

export function renderScorePopover(isFree) {
  if (isFree) return '';
  if (!state.showScore) return '';
  const qs = state.qualityScore && typeof state.qualityScore === 'object' ? state.qualityScore : null;
  if (!qs) return '';
  const overall = Number(qs.overall ?? qs.score ?? 0);
  const grade = String(qs.grade || 'D');
  const tierCls = overall >= 80 ? 'is-good' : overall >= 60 ? 'is-mid' : 'is-low';
  const isOk = overall >= 80;
  const isOpen = state.openPopover === 'score';
  const axes = qs.axes && typeof qs.axes === 'object' ? Object.entries(qs.axes) : [];
  const topTasks = Array.isArray(qs.tasks) ? qs.tasks.slice(0, 4) : [];
  const byScreen = qs.byScreenId && typeof qs.byScreenId === 'object' ? qs.byScreenId : {};
  const activeSid = state.level === 'inbox' ? state.activeScreenId : '';
  const activeScScore = activeSid ? byScreen[activeSid] : null;
  const activeScoreTab = ['project', 'sections', 'screen', 'passport'].includes(state.scoreTab)
    ? state.scoreTab === 'screen' && !activeSid
      ? 'project'
      : state.scoreTab
    : 'project';
  const axisLabels = {
    states: 'UX States',
    designSystem: 'Design System',
    performance: 'Speed & Bundle',
    runtimeHealth: 'Runtime Health',
    craft: 'Optical Craft',
  };
  const isCustomSkin = Boolean(state.hwSkin && state.hwSkin !== 'base');
  const needleDeg = Math.round(-56 + (Math.max(0, Math.min(100, overall)) / 100) * 112);
  const triggerBtnHtml = `<button type="button" class="btn btn-ghost tb-score-pill ${tierCls} ${isOpen ? 'active' : ''}" data-toggle-popover="score" aria-expanded="${isOpen}" aria-label="Thinrule Score ${overall}/100" data-tip="Thinrule Score: ${overall}/100 (${esc(grade)})||Live 3-level quality across Project, Sections, and Screen.">
    ${icon('gauge', 'ic')}
    <span class="tb-score-dot" aria-hidden="true"></span>
    <span class="tb-metric-label" data-i18n-skip="1">${overall} ${esc(grade)}</span>
  </button>`;

  const sectionsRowsHtml = () => {
    const chList = (state.chapters || []).filter((ch) => ch && !isStorybookChapterId(ch.id));
    if (chList.length === 0) return `<div class="mono" style="font-size:11.5px;color:var(--muted);">No sections yet.</div>`;
    return chList
      .map((ch) => {
        const chScreens = (state.screens || []).filter((s) => s.chapterId === ch.id);
        const scores = chScreens.map((s) => byScreen[s.id]?.score).filter((v) => typeof v === 'number');
        const avg = scores.length > 0 ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : overall;
        const cls = avg >= 80 ? '' : avg >= 60 ? 'is-mid' : 'is-low';
        return `
          <div class="score-axis-row">
            <div class="score-axis-top">
              <span>${esc(ch.title || ch.id)} (${chScreens.length})</span>
              <span class="mono">${avg}/100</span>
            </div>
            <div class="score-axis-bar"><div class="score-axis-fill ${cls}" style="inline-size:${avg}%"></div></div>
          </div>
        `;
      })
      .join('');
  };

  const screenTabHtml = () => {
    if (!activeSid || !activeScScore) return `<div class="mono" style="font-size:11.5px;color:var(--muted);">Open a screen to inspect its breakdown.</div>`;
    const scObj = getScreen(activeSid);
    const bc = state.brainContext?.screens?.[activeSid] || null;
    const deds = Array.isArray(activeScScore.deductions) ? activeScScore.deductions : [];
    return `
      <div class="score-axis-row" style="margin-block-end:8px;">
        <div class="score-axis-top">
          <strong>${esc(scObj?.title || activeSid)}</strong>
          <span class="mono">${activeScScore.score}/100 · ${esc(activeScScore.grade || 'A')}</span>
        </div>
        <div class="mono" style="font-size:11px;color:var(--muted);">Pattern: ${esc(activeScScore.patternId || 'general')} · Faults: ${Number(activeScScore.faultCount || 0)}</div>
      </div>
      ${bc?.purpose ? `<div class="score-task-item"><strong>Job:</strong> ${esc(bc.purpose)}</div>` : ''}
      ${
        deds.length > 0
          ? `<div class="score-task-list">${deds.map((d) => `<div class="score-task-item">${esc(d)}</div>`).join('')}</div>`
          : `<div class="mono" style="font-size:11.5px;color:var(--ok);">No open quality deductions on this screen.</div>`
      }
    `;
  };

  const passportTabHtml = () => {
    const pp = state.brainContext?.productPassport || {};
    return `
      <div style="display:flex;flex-direction:column;gap:6px;">
        <div class="score-task-item"><strong>Product:</strong> ${esc(pp.summary || pp.name || state.projectMeta?.title || 'Not set yet')}</div>
        ${pp.audience ? `<div class="score-task-item"><strong>Audience:</strong> ${esc(pp.audience)}</div>` : ''}
        ${pp.tone ? `<div class="score-task-item"><strong>Design tone:</strong> ${esc(pp.tone)}</div>` : ''}
        <div class="mono" style="font-size:11px;color:var(--muted);">Agents read &amp; update this via board_get_brain_context / board_set_brain_context.</div>
      </div>
    `;
  };

  return `
    <div class="popover-anchor">
      ${triggerBtnHtml}
      ${
        isOpen
          ? `<div class="board-popover board-popover-score" role="dialog" aria-label="Thinrule Quality Score">
              <div class="score-pop-head">
                <div class="score-pop-big">
                  <span class="score-pop-num" data-i18n-skip="1">${overall}</span>
                  <span class="mono" data-i18n-skip="1">/100 · ${esc(grade)}</span>
                </div>
                <button type="button" class="btn btn-ghost" data-copy-quality-md="1">Copy report</button>
              </div>
              <div class="studio-chip-wrap" style="margin-block-end:10px;">
                <button type="button" class="studio-chip ${activeScoreTab === 'project' ? 'active' : ''}" data-score-tab="project">Project</button>
                <button type="button" class="studio-chip ${activeScoreTab === 'sections' ? 'active' : ''}" data-score-tab="sections">Sections</button>
                ${activeSid ? `<button type="button" class="studio-chip ${activeScoreTab === 'screen' ? 'active' : ''}" data-score-tab="screen">Screen</button>` : ''}
                <button type="button" class="studio-chip ${activeScoreTab === 'passport' ? 'active' : ''}" data-score-tab="passport">Passport</button>
              </div>
              ${
                activeScoreTab === 'sections'
                  ? `<div class="score-axis-list">${sectionsRowsHtml()}</div>`
                  : activeScoreTab === 'screen'
                    ? screenTabHtml()
                    : activeScoreTab === 'passport'
                      ? passportTabHtml()
                      : `<div class="score-axis-list">
                          ${axes
                            .map(([axKey, ax]) => {
                              if (!ax || typeof ax !== 'object') return '';
                              const isUnconfigured = ax.available === false || ax.status === 'unconfigured' || ax.status === 'unavailable' || ax.score === null || ax.score === undefined;
                              const val = isUnconfigured ? null : Number(ax.score);
                              const pct = val === null ? 0 : Math.max(0, Math.min(100, Math.round(val)));
                              const axCls = val === null ? '' : pct >= 80 ? '' : pct >= 60 ? 'is-mid' : 'is-low';
                              const rightValText =
                                val === null
                                  ? axKey === 'craft'
                                    ? 'Not run'
                                    : 'Not configured'
                                  : axKey === 'craft' && Number.isFinite(Number(ax.total)) && Number(ax.total) > 0
                                    ? `${Number(ax.passed || 0)}/${Number(ax.total)} · ${pct}%`
                                    : `${pct}%`;
                              return `
                                <div class="score-axis-row">
                                  <div class="score-axis-top">
                                    <span>${esc(ax.label || axisLabels[axKey] || axKey)}</span>
                                    <span class="mono">${esc(rightValText)}</span>
                                  </div>
                                  <div class="score-axis-bar">
                                    <div class="score-axis-fill ${axCls}" style="inline-size:${pct}%"></div>
                                  </div>
                                </div>
                              `;
                            })
                            .join('')}
                        </div>
                        ${
                          topTasks.length > 0
                            ? `<div class="score-task-list">
                                <div class="popover-label">Top fixes</div>
                                ${topTasks
                                  .map(
                                    (tk) =>
                                      `<div class="score-task-item"><strong>${esc(tk.screenTitle || tk.id)}</strong> · ${esc(tk.problem || tk.action || '')}</div>`
                                  )
                                  .join('')}
                              </div>`
                            : `<div class="mono" style="font-size:11.5px;color:var(--muted);">No open quality deductions.</div>`
                        }`
              }
            </div>`
          : ''
      }
    </div>
  `;
}
