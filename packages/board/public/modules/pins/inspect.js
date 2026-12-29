import { getIframeTargetOrigin } from '../core/dom.js';

let regionInspectSeq = 0;
export const pendingRegionInspectRequests = new Map();

export function requestCrossOriginRegionInspect(iframe, clientX1, clientY1, clientX2, clientY2, purpose = 'pin', timeoutMs = 900) {
  if (!iframe || !iframe.contentWindow) return Promise.resolve(null);
  const targetOrigin = getIframeTargetOrigin(iframe);
  if (!targetOrigin || targetOrigin === 'null') return Promise.resolve(null);
  let rect;
  try {
    rect = iframe.getBoundingClientRect();
  } catch {
    return Promise.resolve(null);
  }
  if (!rect || rect.width <= 0 || rect.height <= 0) return Promise.resolve(null);
  const clamp01 = (v) => Math.max(0, Math.min(1, v));
  const normX1 = clamp01((clientX1 - rect.left) / rect.width);
  const normY1 = clamp01((clientY1 - rect.top) / rect.height);
  const normX2 = clamp01((clientX2 - rect.left) / rect.width);
  const normY2 = clamp01((clientY2 - rect.top) / rect.height);
  const isDragRect = Math.hypot(clientX2 - clientX1, clientY2 - clientY1) >= 6;
  const requestId = `reg_${Date.now()}_${++regionInspectSeq}`;
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      pendingRegionInspectRequests.delete(requestId);
      resolve(null);
    }, timeoutMs);
    pendingRegionInspectRequests.set(requestId, {
      targetOrigin,
      win: iframe.contentWindow,
      resolve: (val) => {
        clearTimeout(timer);
        pendingRegionInspectRequests.delete(requestId);
        resolve(val);
      },
    });
    try {
      iframe.contentWindow.postMessage(
        {
          type: 'thinrule:inspect-region-request',
          requestId,
          purpose,
          normX1,
          normY1,
          normX2,
          normY2,
          isDragRect,
        },
        targetOrigin
      );
    } catch {
      clearTimeout(timer);
      pendingRegionInspectRequests.delete(requestId);
      resolve(null);
    }
  });
}
