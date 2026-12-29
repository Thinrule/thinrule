import { state } from '../core/store.js';

export function enforceSurfaceProfileInvariants() {
  if (state.tokenLabEnabled) return;
  if (state.drawerTab === 'tokens') state.drawerTab = 'threads';
  state.dsSection = 'components';
  state.tokenStageMode = 'base';
  state.tokenComparePeekBase = false;
  state.tokenInspectElementMode = false;
  state.tokenXrayPinned = false;
  if (state.tokenDraftChanges && Object.keys(state.tokenDraftChanges).length > 0) {
    state.tokenDraftChanges = {};
    state.tokenDraftTotalAffected = 0;
  }
}
