import { $ } from '../core/dom.js';
import { bindPinCapture } from './capture.js';
import { bindPinDrag } from './drag.js';
import { bindPinGeometry } from './geometry.js';
import { bindOverlayHover } from './hover.js';

export function bindLiveOverlay() {
  const box = $('live-frame-box');
  const overlay = $('live-overlay');
  const dragRectEl = $('live-drag-rect');
  const readout = $('live-hover-readout');
  if (!box || !overlay) return;

  bindOverlayHover({ overlay, readout, box });

  const drag = { dragging: false, activePointerId: null, downX: 0, downY: 0, downClientX: 0, downClientY: 0 };

  const { getIframeScrollY, applyLiveCommentGeometry } = bindPinGeometry(overlay);

  bindPinDrag({ overlay, box, getIframeScrollY, dragRectEl, applyLiveCommentGeometry, drag });

  bindPinCapture({ overlay, dragRectEl, box, getIframeScrollY, drag });
}
