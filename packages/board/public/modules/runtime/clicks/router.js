import { clickAiSettings } from './ai-settings.js';
import { clickAttachments } from './attachments.js';
import { clickAudio } from './audio.js';
import { clickChanges } from './changes.js';
import { clickChecks } from './checks.js';
import { clickCompare } from './compare.js';
import { clickCorePreview } from './core-preview.js';
import { clickDevCompare } from './dev-compare.js';
import { clickDialogs } from './dialogs.js';
import { clickDismiss } from './dismiss.js';
import { clickDuplicates } from './duplicates.js';
import { clickInlineEdit } from './inline-edit.js';
import { clickLinks } from './links.js';
import { clickNavigation } from './navigation.js';
import { clickPinActions } from './pin-actions.js';
import { clickPresets } from './presets.js';
import { clickPrompts } from './prompts.js';
import { clickRelease } from './release.js';
import { clickReview } from './review.js';
import { clickRoutes } from './routes.js';
import { clickStagePanels } from './stage-panels.js';
import { clickStage } from './stage.js';
import { clickStudio } from './studio.js';
import { clickThreadFocus } from './thread-focus.js';
import { clickThreads } from './threads.js';
import { clickTokens } from './tokens.js';
import { clickVerdict } from './verdict.js';

// A handler advances only on a miss. Calling next synchronously keeps event
// cancellation in the original dispatch even when another branch uses await.
const handlers = [
  clickDialogs,
  clickRelease,
  clickDismiss,
  clickStudio,
  clickAiSettings,
  clickPrompts,
  clickCorePreview,
  clickChecks,
  clickAudio,
  clickChanges,
  clickReview,
  clickNavigation,
  clickDevCompare,
  clickCompare,
  clickStage,
  clickAttachments,
  clickThreads,
  clickRoutes,
  clickTokens,
  clickVerdict,
  clickInlineEdit,
  clickStagePanels,
  clickLinks,
  clickPresets,
  clickPinActions,
  clickDuplicates,
  clickThreadFocus,
];

export async function handleBoardClick(e) {
  const target = e.target;
  let index = 0;
  const next = () => handlers[index++]?.(e, target, next);
  return next();
}

export function bindBoardClicks() {
  document.addEventListener('click', handleBoardClick);
}
