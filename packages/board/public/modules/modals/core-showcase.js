import { bindCorePreviewInteractions, renderCorePreviewSceneHtml } from '../../previews/core-preview-player.js';
import { state } from '../core/store.js';
import { getScreen } from '../navigation/screens.js';

let coreShowcaseDialogWired = false;

export function openCoreShowcaseDialog(sceneId = 'see-every-change') {
  const dlg = document.getElementById('core-showcase-dialog');
  if (!dlg) return;
  if (!coreShowcaseDialogWired) {
    coreShowcaseDialogWired = true;
    dlg.addEventListener('close', () => {
      state.corePreviewOpen = false;
      dlg.returnValue = '';
    });
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      const outside = (e) => {
        const r = dlg.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      let pressedOutside = false;
      dlg.addEventListener('pointerdown', (e) => {
        pressedOutside = outside(e);
      });
      dlg.addEventListener('pointerup', (e) => {
        if (pressedOutside && outside(e) && dlg.open) dlg.close();
      });
    }
  }
  state.corePreviewScene = sceneId || 'see-every-change';
  state.corePreviewOpen = true;
  const activeSc = state.level === 'inbox' ? getScreen(state.activeScreenId) : state.screens[0] || null;
  dlg.innerHTML = renderCorePreviewSceneHtml(state.corePreviewScene, {
    locale: state.locale,
    showBackButton: true,
    projectContext: {
      mappedScreensCount: (state.screens || []).length,
      openScreenRoute: activeSc?.route || '',
      liteRan: Boolean(state.liteChecksResult),
    },
  });
  bindCorePreviewInteractions(dlg);
  if (!dlg.open) {
    dlg.showModal();
  }
}

export function closeCoreShowcaseDialog() {
  state.corePreviewOpen = false;
  const dlg = document.getElementById('core-showcase-dialog');
  if (dlg && dlg.open) {
    dlg.close();
  }
}
