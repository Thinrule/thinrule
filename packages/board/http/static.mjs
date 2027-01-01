import { SECURITY_HEADERS } from '../server/constants.mjs';
import { isNotModified } from './cache-headers.mjs';
import { isBunfsPath } from './embedded-assets.mjs';
import { COMPRESSIBLE_EXTS, pickAcceptedEncoding, sendPlain, compressBufferSync } from './responses.mjs';
import fs from 'node:fs';
import path from 'node:path';

const compressed = new Map();
const maxEntries = 64;

function streamStaticFile(req, res, filePath, headers, opts = {}) {
  const ext = path.extname(opts.logicalPath || filePath).toLowerCase();
  const enc = COMPRESSIBLE_EXTS.includes(ext) ? pickAcceptedEncoding(req.headers?.['accept-encoding']) : '';
  const transformHtml = typeof opts.htmlTransform === 'function' && ext === '.html';
  const injectHtml = typeof opts.htmlHeadInject === 'function' && ext === '.html';
  const finalHeaders = {
    ...SECURITY_HEADERS,
    ...(res._extraHeaders || {}),
    ...headers,
    ...(COMPRESSIBLE_EXTS.includes(ext) ? { Vary: 'Accept-Encoding' } : {}),
  };
  if (isNotModified(req, headers.ETag)) {
    res.writeHead(304, finalHeaders);
    res.end();
    return;
  }
  if (req.method === 'HEAD') {
    res.writeHead(200, finalHeaders);
    res.end();
    return;
  }
  const key = enc && ext !== '.html' && headers.ETag ? `${filePath}|${headers.ETag}|${enc}` : null;
  function sendCompressed(buf) {
    if (!res.headersSent) {
      res.writeHead(200, {
        ...finalHeaders,
        'Content-Encoding': enc,
        'Content-Length': String(buf.length),
      });
    }
    res.end(buf);
  }
  if (key && compressed.has(key)) return sendCompressed(compressed.get(key));
  if (enc || transformHtml || injectHtml || isBunfsPath(filePath)) {
    fs.readFile(filePath, (err, rawBuf) => {
      if (err) {
        if (!res.headersSent) {
          const code = err?.code === 'ENOENT' ? 404 : 500;
          sendPlain(res, code, code === 404 ? 'Not found' : 'Internal Server Error');
        }
        return;
      }
      let payloadBuf = transformHtml ? Buffer.from(opts.htmlTransform(rawBuf.toString('utf8'))) : rawBuf;
      if (injectHtml) {
        const snippet = String(opts.htmlHeadInject() || '');
        if (snippet) {
          const html = payloadBuf.toString('utf8');
          const injected = html.includes('</head>')
            ? html.replace('</head>', `${snippet}\n</head>`)
            : `${html}\n${snippet}`;
          payloadBuf = Buffer.from(injected, 'utf8');
        }
      }
      if (enc && payloadBuf.length >= 1024) {
        // A concurrent read may already have filled this entry.
        if (key && compressed.has(key)) return sendCompressed(compressed.get(key));
        const outBuf = compressBufferSync(payloadBuf, enc);
        if (key) {
          if (compressed.size >= maxEntries) compressed.delete(compressed.keys().next().value);
          compressed.set(key, outBuf);
        }
        return sendCompressed(outBuf);
      }
      if (!res.headersSent) {
        res.writeHead(200, {
          ...finalHeaders,
          'Content-Length': String(payloadBuf.length),
        });
      }
      res.end(payloadBuf);
    });
    return;
  }
  const stream = fs.createReadStream(filePath);
  stream.on('open', () => {
    if (!res.headersSent) {
      res.writeHead(200, finalHeaders);
    }
    stream.pipe(res);
  });
  stream.on('error', (err) => {
    if (!res.headersSent) {
      const code = err?.code === 'ENOENT' ? 404 : 500;
      sendPlain(res, code, code === 404 ? 'Not found' : 'Internal Server Error');
    } else if (!res.destroyed) {
      res.destroy();
    }
  });
  res.on('close', () => {
    if (!stream.destroyed) {
      stream.destroy();
    }
  });
}

function resolveSafeStaticFile(rootDir, reqSubpath) {
  if (!rootDir || !String(rootDir).trim()) return null;
  let decoded;
  try {
    decoded = decodeURIComponent(reqSubpath.split('?')[0]);
  } catch {
    return null;
  }
  if (decoded.includes('\0')) return null;
  const cleaned = decoded.replace(/^\/+/, '');
  const rel = cleaned === '' ? 'index.html' : cleaned;
  const rootResolved = path.resolve(rootDir);
  const target = path.resolve(rootResolved, rel);
  if (target !== rootResolved && !target.startsWith(rootResolved + path.sep)) {
    return null;
  }
  try {
    if (fs.existsSync(target)) {
      const realRoot = fs.realpathSync(rootResolved);
      const realTarget = fs.realpathSync(target);
      if (realTarget !== realRoot && !realTarget.startsWith(realRoot + path.sep)) {
        return null;
      }
      return realTarget;
    }
  } catch {
    return null;
  }
  return target;
}

function resolveConfinedPath(baseDir, rawCandidate) {
  if (!baseDir || !String(baseDir).trim() || !rawCandidate || !String(rawCandidate).trim()) return '';
  const candidateStr = String(rawCandidate).trim();
  if (candidateStr.includes('\0')) return '';
  const rootResolved = path.resolve(baseDir);
  const resolved = path.resolve(rootResolved, candidateStr);
  if (resolved !== rootResolved && !resolved.startsWith(rootResolved + path.sep)) {
    return '';
  }
  try {
    const realRoot = fs.existsSync(rootResolved) ? fs.realpathSync(rootResolved) : rootResolved;
    if (fs.existsSync(resolved)) {
      const realTarget = fs.realpathSync(resolved);
      if (realTarget !== realRoot && !realTarget.startsWith(realRoot + path.sep)) {
        return '';
      }
      return realTarget;
    }
  } catch {
    return '';
  }
  return resolved;
}

export { streamStaticFile, resolveSafeStaticFile, resolveConfinedPath };
