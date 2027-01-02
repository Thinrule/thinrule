import { sendJson } from '../http/responses.mjs';

function createCsrf(ctx) {
  const NON_BROWSER_AUTH_METHODS = new Set(['local_bearer', 'oauth2', 'pat', 'header']);

  function enforceCsrf(req, res, session, requireJsonContentType = true) {
    if (session && NON_BROWSER_AUTH_METHODS.has(session.authMethod)) return true;
    const secFetchSite = String(req.headers['sec-fetch-site'] || '').trim().toLowerCase();
    if (secFetchSite && secFetchSite !== 'same-origin' && secFetchSite !== 'none') {
      sendJson(res, 403, { ok: false, error: 'Cross-site request rejected' });
      return false;
    }
    const reqHost = String(req.headers.host || '').trim().toLowerCase();
    const originHeader = req.headers.origin;
    if (typeof originHeader === 'string' && originHeader.trim()) {
      let originHost = '';
      try {
        const parsedOrigin = new URL(originHeader);
        if (parsedOrigin.protocol === 'http:' || parsedOrigin.protocol === 'https:') {
          originHost = parsedOrigin.host.toLowerCase();
        }
      } catch {
        originHost = '';
      }
      if (!originHost || !reqHost || originHost !== reqHost) {
        sendJson(res, 403, { ok: false, error: 'Invalid request origin' });
        return false;
      }
    } else if (typeof req.headers.referer === 'string' && req.headers.referer.trim()) {
      let refererHost = '';
      try {
        const parsedRef = new URL(req.headers.referer);
        if (parsedRef.protocol === 'http:' || parsedRef.protocol === 'https:') {
          refererHost = parsedRef.host.toLowerCase();
        }
      } catch {
        refererHost = '';
      }
      if (!refererHost || !reqHost || refererHost !== reqHost) {
        sendJson(res, 403, { ok: false, error: 'Invalid request referer' });
        return false;
      }
    }
    if (requireJsonContentType) {
      const rawCt = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
      if (rawCt !== 'application/json') {
        sendJson(res, 415, { ok: false, error: 'Content-Type must be application/json' });
        return false;
      }
    }
    return true;
  }

  return { enforceCsrf };
}

export { createCsrf };
