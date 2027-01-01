import { initHardwareAudio } from './hardware-audio.js';
import { syncHardwareFonts } from './hardware-fonts.js';
import { bindConnectDialog } from './modules/api/connect.js';
import { showLoginGate } from './modules/api/login.js';
import { bindSession } from './modules/api/session.js';
import { loadState } from './modules/core/bootstrap.js';
import { state } from './modules/core/store.js';
import { applyHardwareSkin } from './modules/core/theme.js';
import { bindFaultCapture } from './modules/faults/capture.js';
import { bindFloatingPanels } from './modules/inline-edit/floating-panels.js';
import { bindNavigation } from './modules/navigation/listeners.js';
import { bindBoardClicks } from './modules/runtime/clicks/router.js';
import { bindDragPaste, bindThreadDrop } from './modules/runtime/drag-paste.js';
import { bindHoverSync } from './modules/runtime/hover-sync.js';
import { bindInputHandlers, bindPopoverInput } from './modules/runtime/input-handlers.js';
import { bindKeydownHandlers } from './modules/runtime/keydown-handlers.js';
import { triggerZbsCelebration } from './modules/runtime/modals.js';
import { bindQuoteFloat } from './modules/runtime/quote-float.js';
import { registerBoardActions } from './modules/runtime/register.js';
import { bindStagePointer } from './modules/runtime/stage-pointer.js';
import { bindStudioAudioControls } from './modules/runtime/studio-audio-controls.js';
import { bindTooltips } from './modules/runtime/tooltips.js';
import { bindWindowMessages } from './modules/runtime/window-messages.js';
import { replayThinruleLogoMark } from './modules/stage/brand.js';

/* Thinrule v4 (Spatial 2D Map · Live App & A/B Compare · Token Lab · Threaded Pins · MCP) */

registerBoardActions();
window.__trPreviewCelebration = triggerZbsCelebration;

bindWindowMessages();
bindSession();
bindConnectDialog();
bindStagePointer();
bindFaultCapture();
bindThreadDrop();
bindHoverSync();
bindBoardClicks();
bindInputHandlers();
bindDragPaste();
bindKeydownHandlers();
bindQuoteFloat();
bindNavigation();
bindTooltips();
bindPopoverInput();
bindFloatingPanels();
bindStudioAudioControls();

initHardwareAudio();
syncHardwareFonts();
applyHardwareSkin(state.hwSkin, state.hwAccent, { persist: false });
loadState()
  .then(() => {
    setTimeout(() => {
      document.querySelectorAll('.tr-anim-logo').forEach((svg) => replayThinruleLogoMark(svg));
    }, 450);
  })
  .catch(() => showLoginGate());
