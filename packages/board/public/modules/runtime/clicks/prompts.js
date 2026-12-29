import { toast } from '../../core/dom.js';
import { state } from '../../core/store.js';
import { getFrontendBarPrompt, getOnboardingPrompt1Text } from '../../stage/audit.js';
import { render } from '../../stage/render.js';
import { renderTopbar } from '../../stage/topbar.js';

export async function clickPrompts(e, t, next) {
  const barPromptBtn = t.closest('button[data-copy-bar-prompt]');
  if (barPromptBtn) {
    const key = barPromptBtn.dataset.copyBarPrompt || 'passport';
    try {
      await navigator.clipboard.writeText(getFrontendBarPrompt(key));
      toast('Prompt copied for your coding agent');
    } catch {
      toast('Could not copy prompt');
    }
    return;
  }

  if (t.closest('button[data-copy-brain-prompt]')) {
    try {
      await navigator.clipboard.writeText(getOnboardingPrompt1Text());
      state.brainPromptCopied = true;
      toast('Onboarding Prompt 1 copied for your coding agent');
      render(state.level === 'inbox');
      setTimeout(() => {
        state.brainPromptCopied = false;
        renderTopbar();
      }, 2200);
    } catch {
      toast('Could not copy prompt');
    }
    return;
  }

  if (t.closest('button[data-copy-stage-crash]')) {
    const crash = state.stageAppCrash;
    if (crash) {
      const promptTxt = [
        `Fix the runtime crash detected on route \`${crash.route || '/'}\` inside Thinrule live preview:`,
        '',
        `- Error type: ${crash.kind}`,
        `- Message: ${crash.message}`,
        crash.url ? `- URL: ${crash.url}` : '',
        '',
        'Resolve the root cause so the page renders cleanly without errors or blank screen.',
      ]
        .filter(Boolean)
        .join('\n');
      try {
        await navigator.clipboard.writeText(promptTxt);
        toast('Error details copied for your coding agent');
      } catch {
        toast('Could not copy error details');
      }
    }
    return;
  }

  if (t.closest('button[data-dismiss-stage-crash]')) {
    state.stageAppCrash = null;
    render(true);
    return;
  }

  const scoreTabBtn = t.closest('button[data-score-tab]');
  if (scoreTabBtn) {
    state.scoreTab = scoreTabBtn.dataset.scoreTab || 'project';
    render(true);
    return;
  }

  const checksTabBtn = t.closest('button[data-checks-tab]');
  if (checksTabBtn) {
    state.checksTab = checksTabBtn.dataset.checksTab || 'important';
    render(true);
    return;
  }
  return next();
}
