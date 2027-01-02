import { withProjectParam } from '../../api/client.js';
import { toast } from '../../core/dom.js';
import { state } from '../../core/store.js';
import { getScreen } from '../../navigation/screens.js';
import { getSingleCheckPrompt } from '../../stage/checks-human.js';
import { resolveChecksLang } from '../../stage/checks-human-copy.js';
import { locateCheckFindingOnScreen } from '../../stage/checks-locate.js';
import { getSelectedCheckPacks, toggleSelectedCheckPack } from '../../stage/checks-packs-ui.js';
import { pinCheckFindingToBoard } from '../../stage/check-to-pin.js';
import { render } from '../../stage/render.js';
import { copyText } from '../../utils/clipboard.js';

export async function clickChecks(e, t, next) {
  const runChecksBtn = t.closest('button[data-run-checks]');
  if (runChecksBtn) {
    if (state.checksRunning) return;
    const mode = runChecksBtn.dataset.runChecks || 'run';
    state.checksRunning = true;
    state.checksError = '';
    if (state.boardEdition === 'free' || state.checksLiteOnly || mode === 'lite') {
      state.liteChecksResult = null;
    }
    render(true);
    try {
      if (state.boardEdition === 'free' || state.checksLiteOnly || mode === 'lite') {
        const activeSc = state.level === 'inbox' ? getScreen(state.activeScreenId) : state.screens[0] || null;
        const reqWidth = state.viewportW || 1440;
        const reqRoute = activeSc?.route || '/';
        const scopeKey = `${activeSc?.id || ''}|${reqRoute}|${reqWidth}`;
        state.liteChecksResult = null;
        try {
          const resp = await fetch(withProjectParam('api/checks/run'), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              screenId: activeSc?.id || '',
              route: reqRoute,
              width: reqWidth,
              height: state.viewportH || 900,
            }),
          });
          const data = await resp.json();
          if (!resp.ok || !data?.ok || data.status === 'SCREEN_FAILED' || data.blocked) {
            const errMsg = data?.error || `HTTP ${resp.status}`;
            state.liteChecksResult = {
              ok: false,
              status: 'SCREEN_FAILED',
              blocked: true,
              _scopeKey: scopeKey,
              error: errMsg,
              rules: Array.isArray(data?.rules) && data.rules.length > 0
                ? data.rules
                : [
                    { id: 'G01', title: 'Horizontal Overflow', status: 'BLOCKED' },
                    { id: 'G02', title: 'Clipped or Overlapped Controls', status: 'BLOCKED' },
                    { id: 'T01', title: 'Heading Orphan / Widow', status: 'BLOCKED' },
                    { id: 'T04', title: 'Wrapped Button / Tab / Nav', status: 'BLOCKED' },
                  ],
              summary: { total: 4, passed: 0, failed: 0, blocked: 4 },
              findings: [],
            };
            throw new Error(errMsg);
          }
          state.liteChecksResult = { ...data, _scopeKey: scopeKey };
          const total = Number(data.summary?.total ?? 4);
          const passed = Number(data.summary?.passed ?? 0);
          const failed = Number(data.summary?.failed ?? 0);
          toast(`Free Checks: ${passed}/${total} PASS${failed > 0 ? ` · ${failed} FAIL` : ''}`);
          return;
        } catch (liteErr) {
          if (!state.liteChecksResult) {
            state.liteChecksResult = {
              ok: false,
              status: 'SCREEN_FAILED',
              blocked: true,
              _scopeKey: scopeKey,
              error: liteErr?.message || 'Could not run Free Checks',
              rules: [
                { id: 'G01', title: 'Horizontal Overflow', status: 'BLOCKED' },
                { id: 'G02', title: 'Clipped or Overlapped Controls', status: 'BLOCKED' },
                { id: 'T01', title: 'Heading Orphan / Widow', status: 'BLOCKED' },
                { id: 'T04', title: 'Wrapped Button / Tab / Nav', status: 'BLOCKED' },
              ],
              summary: { total: 4, passed: 0, failed: 0, blocked: 4 },
              findings: [],
            };
          }
          throw liteErr;
        }
      }
      const resp = await fetch(withProjectParam('api/checks/run'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ verify: mode === 'verify', packs: getSelectedCheckPacks() }),
      });
      const data = await resp.json();
      if (!resp.ok || !data?.ok) {
        throw new Error(data?.error || `HTTP ${resp.status}`);
      }
      state.checksLatest = {
        hasRun: true,
        status: data.status,
        inProgress: false,
        run: data.run,
        diff: data.diff || null,
        handoffMarkdown: data.handoffMarkdown || '',
      };
      state.checksTab = 'auto';
      if (data.status === 'SCREEN_FAILED') {
        toast('Checks finished: SCREEN FAILED');
      } else if (data.diff?.hasBaseline) {
        toast(`Verify: ${data.diff.verdict} (fixed ${data.diff.fixed?.length || 0}, regressions ${data.diff.regressions?.length || 0})`);
      } else {
        toast(`Checks finished: Core UI ${data.run?.core?.passed ?? 0} PASS / ${data.run?.core?.failed ?? 0} FAIL`);
      }
    } catch (err) {
      state.checksError = err?.message || 'Could not run Thinrule Checks';
      toast(state.checksError);
    } finally {
      state.checksRunning = false;
      render(true);
    }
    return;
  }

  const packToggleBtn = t.closest('button[data-toggle-check-pack]');
  if (packToggleBtn) {
    e.stopPropagation();
    toggleSelectedCheckPack(packToggleBtn.dataset.toggleCheckPack || '');
    render(true);
    return;
  }

  const pinCheckBtn = t.closest('button[data-pin-check]');
  if (pinCheckBtn) {
    e.stopPropagation();
    await pinCheckFindingToBoard(pinCheckBtn.dataset.pinCheck || '');
    return;
  }

  const locateCheckBtn = t.closest('button[data-locate-check]');
  if (locateCheckBtn) {
    e.stopPropagation();
    locateCheckFindingOnScreen(locateCheckBtn.dataset.locateCheck || '');
    return;
  }

  const copySingleBtn = t.closest('button[data-copy-single-check]');
  if (copySingleBtn) {
    const key = copySingleBtn.dataset.copySingleCheck || '';
    const text = getSingleCheckPrompt(key);
    const lang = resolveChecksLang();
    if (!text) {
      toast(lang === 'ru' ? 'Не удалось скопировать задачу' : 'Could not copy fix prompt');
      return;
    }
    const ok = await copyText(text);
    toast(
      ok
        ? lang === 'ru'
          ? 'Задача для агента скопирована - вставьте в Claude Code или Cursor'
          : 'Fix copied - paste into Claude Code or Cursor'
        : lang === 'ru'
          ? 'Не удалось скопировать задачу'
          : 'Could not copy fix prompt'
    );
    return;
  }

  const copyChecksBtn = t.closest('button[data-copy-checks-handoff]');
  if (copyChecksBtn) {
    const mode = copyChecksBtn.dataset.copyChecksHandoff || 'important';
    const lang = resolveChecksLang();
    const includeA11y = mode === 'all' || mode === 'important' || mode === 'a11y' ? '1' : '0';
    const includeCraft = mode === 'all' || mode === 'craft' ? '1' : '0';
    const includeTypography = mode === 'all' || mode === 'typography' || mode === 'core' ? '1' : '0';
    try {
      const resp = await fetch(
        withProjectParam(
          `api/checks/handoff?includeA11y=${includeA11y}&includeCraft=${includeCraft}&includeTypography=${includeTypography}`
        )
      );
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const md = await resp.text();
      await copyText(md);
      toast(
        mode === 'important'
          ? lang === 'ru'
            ? 'Главные поломки скопированы - вставьте в Claude Code или Cursor'
            : 'Main issues copied - paste into Claude Code or Cursor'
          : mode === 'all'
            ? lang === 'ru'
              ? 'Все замечания скопированы для агента'
              : 'All check issues copied for agent'
            : lang === 'ru'
              ? 'Инструкции скопированы для агента'
              : 'Checks instructions copied for agent'
      );
    } catch {
      toast(lang === 'ru' ? 'Не удалось скопировать инструкции' : 'Could not copy checks instructions');
    }
    return;
  }
  return next();
}
