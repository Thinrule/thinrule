import { SECURITY_HEADERS } from '../server/constants.mjs';
import zlib from 'node:zlib';

function pickAcceptedEncoding(acceptEncodingHeader) {
  const raw = String(acceptEncodingHeader || '').toLowerCase();
  if (!raw) return '';
  if (/\bbr\b/.test(raw)) return 'br';
  if (/\bgzip\b/.test(raw)) return 'gzip';
  return '';
}

function compressBufferSync(buf, encoding) {
  if (encoding === 'br') {
    return zlib.brotliCompressSync(buf, {
      params: {
        [zlib.constants.BROTLI_PARAM_QUALITY]: 4,
      },
    });
  }
  if (encoding === 'gzip') {
    return zlib.gzipSync(buf, { level: 6 });
  }
  return buf;
}

const COMPRESSIBLE_EXTS = Object.freeze(['.js', '.mjs', '.css', '.html', '.json', '.svg', '.txt', '.md']);

function sendJson(res, status, obj, extraHeaders = {}) {
  const rawBuf = Buffer.from(JSON.stringify(obj), 'utf8');
  const enc = rawBuf.length >= 1024 ? pickAcceptedEncoding(res._acceptEncoding) : '';
  const outBuf = enc ? compressBufferSync(rawBuf, enc) : rawBuf;
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'private, no-store, max-age=0',
    Vary: 'Accept-Encoding',
    ...SECURITY_HEADERS,
    ...(res._extraHeaders || {}),
    ...extraHeaders,
  };
  if (enc) {
    headers['Content-Encoding'] = enc;
    headers['Content-Length'] = String(outBuf.length);
  }
  res.writeHead(status, headers);
  res.end(outBuf);
}

function sendRedirect(res, location) {
  res.writeHead(308, {
    Location: location,
    'Cache-Control': 'private, no-store',
    ...SECURITY_HEADERS,
    ...(res._extraHeaders || {}),
  });
  res.end();
}

function sendPlain(res, status, text) {
  res.writeHead(status, {
    'Content-Type': 'text/plain; charset=utf-8',
    'Cache-Control': 'private, no-store',
    ...SECURITY_HEADERS,
    ...(res._extraHeaders || {}),
  });
  res.end(text);
}

export {
  pickAcceptedEncoding, compressBufferSync, COMPRESSIBLE_EXTS, sendJson, sendRedirect, sendPlain,
};
