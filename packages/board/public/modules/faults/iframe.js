import { formatFaultArgs } from '../utils/format.js';
import { recordIframeFaultLocally, reportBoardFault } from './capture.js';

export function installIframeFaultCapture(iframe) {
  try {
    const win = iframe?.contentWindow;
    if (!win || win._vpFaultCaptureBound) return;
    win._vpFaultCaptureBound = true;

    win.addEventListener('error', (ev) => {
      const message = ev?.message || ev?.error?.message || 'Iframe runtime error';
      const stack = ev?.error?.stack || (ev?.filename ? `${ev.filename}:${ev.lineno || 0}:${ev.colno || 0}` : '');
      const payload = { kind: 'js', message, stack, url: win.location?.href || '' };
      recordIframeFaultLocally(payload);
      reportBoardFault({ ...payload, source: 'iframe' });
    });

    win.addEventListener('unhandledrejection', (ev) => {
      const reason = ev?.reason;
      const message = reason?.message || (typeof reason === 'string' ? reason : 'Unhandled promise rejection');
      if (/AbortError/i.test(String(message))) return;
      const stack = reason?.stack || '';
      const payload = { kind: 'promise', message, stack, url: win.location?.href || '' };
      recordIframeFaultLocally(payload);
      reportBoardFault({ ...payload, source: 'iframe' });
    });

    if (win.console && typeof win.console.error === 'function' && !win.console._vpWrapped) {
      const origErr = win.console.error.bind(win.console);
      win.console._vpWrapped = true;
      win.console.error = (...args) => {
        try {
          const message = formatFaultArgs(args);
          if (message) recordIframeFaultLocally({ kind: 'console', message, url: win.location?.href || '' });
        } catch {
          // ignore
        }
        return origErr(...args);
      };
    }

    if (typeof win.fetch === 'function' && !win._vpFetchWrapped) {
      const origFetch = win.fetch.bind(win);
      win._vpFetchWrapped = true;
      win.fetch = async (input, init) => {
        const reqUrl = typeof input === 'string' ? input : input?.url || '';
        const method = String(init?.method || (typeof input === 'object' && input?.method) || 'GET').toUpperCase();
        try {
          const resp = await origFetch(input, init);
          if (resp && resp.status >= 400 && !String(reqUrl).includes('/api/faults')) {
            const payload = {
              kind: 'network',
              message: `${method} ${reqUrl} -> HTTP ${resp.status}`,
              url: reqUrl,
              method,
              status: resp.status,
            };
            recordIframeFaultLocally(payload);
            if (resp.status >= 500) reportBoardFault({ ...payload, source: 'iframe' });
          }
          return resp;
        } catch (err) {
          if (err?.name !== 'AbortError' && !String(reqUrl).includes('/api/faults')) {
            const payload = {
              kind: 'network',
              message: `${method} ${reqUrl} failed: ${err?.message || 'Network error'}`,
              stack: err?.stack || '',
              url: reqUrl,
              method,
            };
            recordIframeFaultLocally(payload);
            reportBoardFault({ ...payload, source: 'iframe' });
          }
          throw err;
        }
      };
    }

    if (win.XMLHttpRequest && win.XMLHttpRequest.prototype && !win.XMLHttpRequest.prototype._vpWrapped) {
      const proto = win.XMLHttpRequest.prototype;
      const origOpen = proto.open;
      const origSend = proto.send;
      proto._vpWrapped = true;
      proto.open = function (method, url, ...rest) {
        this._vpMethod = String(method || 'GET').toUpperCase();
        this._vpUrl = String(url || '');
        return origOpen.call(this, method, url, ...rest);
      };
      proto.send = function (...args) {
        this.addEventListener('loadend', () => {
          try {
            if (this.status >= 400 && !String(this._vpUrl || '').includes('/api/faults')) {
              const payload = {
                kind: 'network',
                message: `${this._vpMethod || 'GET'} ${this._vpUrl || ''} -> HTTP ${this.status}`,
                url: this._vpUrl || '',
                method: this._vpMethod || 'GET',
                status: this.status,
              };
              recordIframeFaultLocally(payload);
              if (this.status >= 500) reportBoardFault({ ...payload, source: 'iframe' });
            }
          } catch {
            // ignore
          }
        });
        return origSend.apply(this, args);
      };
    }
  } catch {
    // ignore cross-origin iframe
  }
}
