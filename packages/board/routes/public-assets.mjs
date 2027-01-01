import { buildStaticCacheHeaders } from '../http/cache-headers.mjs';
import { resolveEmbeddedAsset } from '../http/embedded-assets.mjs';
import { sendRedirect, sendPlain } from '../http/responses.mjs';
import { streamStaticFile, resolveSafeStaticFile } from '../http/static.mjs';
import { SECURITY_HEADERS, MIME_TYPES } from '../server/constants.mjs';
import fs from 'node:fs';
import path from 'node:path';

function indexHtmlTransform(ctx, urlObj) {
  const bundleFn = clientTransform(ctx, urlObj);
  const skinAttr = ctx.defaultSkin && ctx.defaultSkin !== 'base' ? ctx.defaultSkin : '';
  if (!bundleFn && !skinAttr) return null;
  return (html) => {
    let out = html;
    if (skinAttr) {
      out = out.replace('<html ', `<html data-default-skin="${skinAttr}" `);
    }
    return bundleFn ? bundleFn(out) : out;
  };
}

function clientTransform(ctx, urlObj) {
  if (ctx.isFreeEdition || urlObj.searchParams.get('unbundled') === '1') return null;
  const resolve = rel => ctx.embeddedPublicAssets
    ? ctx.embeddedPublicAssets.get(rel)
    : resolveSafeStaticFile(ctx.publicDir, rel);
  const entry = resolve('dist/app.js');
  const manifest = resolve('dist/manifest.json');
  if (!entry || !manifest || !fs.existsSync(entry) || !fs.existsSync(manifest)) return null;
  try {
    const { schema, entry: name, version, preload } = JSON.parse(fs.readFileSync(manifest, 'utf8'));
    if (schema !== 'thinrule-client-dist.v1' || name !== 'app.js' || !/^[a-f0-9]{12}$/.test(version) ||
        !Array.isArray(preload) || !preload.every(file => typeof file === 'string' &&
          /^[\w.-]+-[a-z0-9]{8}\.js$/i.test(file))) return null;
    const links = preload.map(file => '<link rel="modulepreload" href="./dist/' + file + '" />').join('\n    ');
    return html => html
      .replace('lang="en"', `lang="en" data-asset-ver="${version}"`)
      .replace('</head>', `  ${links}\n  </head>`)
      .replace('./styles/checks-popover.css', `./styles/checks-popover.css?v=${version}`)
      .replace('./styles/thread-enhancements.css', `./styles/thread-enhancements.css?v=${version}`)
      .replace('./styles/stage-live-ux.css', `./styles/stage-live-ux.css?v=${version}`)
      .replace('<script type="module" src="./app.js"></script>',
        `<script type="module" src="./dist/app.js?v=${version}"></script>`);
  } catch {
    // A rebuild can replace the manifest while a local request is in flight.
    return null;
  }
}

async function handlePublicAssets(ctx, { pathname, res, req, urlObj }) {
  const {
    serveAppPreview, serveDevPreview, defaultStore, isFreeEdition, serveStorybook, serveShots,
    embeddedPublicAssets, basePath, htmlHeadInject, publicDir,
  } = ctx;

  if (pathname === '/dev-preview') {
    if (isFreeEdition) {
      sendPlain(res, 404, 'Not available in Thinrule Free');
      return;
    }
    sendRedirect(res, 'dev-preview/');
    return;
  }

  if (pathname.startsWith('/dev-preview/')) {
    if (isFreeEdition) {
      sendPlain(res, 404, 'Not available in Thinrule Free');
      return;
    }
    serveDevPreview(req, res, defaultStore, pathname.slice('/dev-preview/'.length));
    return;
  }

  if (pathname === '/demo-app') {
    sendRedirect(res, 'demo-app/');
    return;
  }

  if (pathname.startsWith('/demo-app/')) {
    serveAppPreview(req, res, defaultStore, pathname.slice('/demo-app/'.length), '/demo-app');
    return;
  }

  if (pathname === '/app-preview') {
    sendRedirect(res, 'app-preview/');
    return;
  }

  if (pathname.startsWith('/app-preview/')) {
    serveAppPreview(req, res, defaultStore, pathname.slice('/app-preview/'.length), '/app-preview');
    return;
  }

  if (pathname === '/storybook') {
    if (isFreeEdition) {
      sendPlain(res, 404, 'Not available in Thinrule Free');
      return;
    }
    sendRedirect(res, 'storybook/');
    return;
  }

  if (pathname.startsWith('/storybook/')) {
    if (isFreeEdition) {
      sendPlain(res, 404, 'Not available in Thinrule Free');
      return;
    }
    serveStorybook(req, res, defaultStore, pathname.slice('/storybook/'.length));
    return;
  }

  if (pathname.startsWith('/shots/')) {
    if (isFreeEdition) {
      sendPlain(res, 404, 'Not available in Thinrule Free');
      return;
    }
    serveShots(req, res, defaultStore, pathname.slice('/shots/'.length));
    return;
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    sendPlain(res, 405, 'Method Not Allowed');
    return;
  }

  /* Anti-recursion guard: never render the board shell inside a nested live preview iframe or leak Next.js _rsc flight queries */
  if (
    (pathname === '/' || pathname === '/index.html') &&
    ((String(req.headers['sec-fetch-dest'] || '').toLowerCase() === 'iframe' && !urlObj.searchParams.has('embed')) ||
      urlObj.searchParams.has('_rsc'))
  ) {
    res.writeHead(409, {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'private, no-store',
      ...SECURITY_HEADERS,
      ...(res._extraHeaders || {}),
    });
    res.end('Blocked nested board recursion inside preview iframe. Use /app-preview/ or /demo-app/ routes.');
    return;
  }

  if (embeddedPublicAssets) {
    const hit = resolveEmbeddedAsset(embeddedPublicAssets, pathname);
    let filePath = null;
    let logicalPath = 'index.html';
    if (hit) {
      if (hit.needsSlashRedirect && !pathname.endsWith('/')) {
        res.writeHead(302, { Location: `${basePath}${pathname}/${urlObj.search}` });
        res.end();
        return;
      }
      filePath = hit.filePath;
      logicalPath = hit.rel;
    } else {
      const cleanPath = pathname.split('?')[0].replace(/^\/+|\/+$/g, '');
      if (cleanPath && path.posix.extname(cleanPath)) {
        sendPlain(res, 404, 'Not found');
        return;
      }
      filePath = embeddedPublicAssets.get('index.html');
      logicalPath = 'index.html';
    }
    if (!filePath || !fs.existsSync(filePath)) {
      sendPlain(res, 404, 'Not found');
      return;
    }
    const ext = path.extname(logicalPath).toLowerCase();
    streamStaticFile(
      req,
      res,
      filePath,
      {
        'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
        ...buildStaticCacheHeaders(filePath, ext, urlObj.search, pathname, ctx.embeddedTags),
      },
      {
        logicalPath,
        htmlTransform: logicalPath === 'index.html' ? indexHtmlTransform(ctx, urlObj) : null,
        htmlHeadInject: logicalPath === 'index.html' ? htmlHeadInject : null,
      }
    );
    return;
  }

  let filePath = resolveSafeStaticFile(publicDir, pathname);
  const exists = Boolean(filePath && fs.existsSync(filePath));
  const isDir = exists && fs.statSync(filePath).isDirectory();
  if (isDir && fs.existsSync(path.join(filePath, 'index.html'))) {
    if (!pathname.endsWith('/')) {
      res.writeHead(302, { Location: `${basePath}${pathname}/${urlObj.search}` });
      res.end();
      return;
    }
    filePath = path.join(filePath, 'index.html');
  } else if (!filePath || !exists || isDir) {
    const cleanPath = pathname.split('?')[0].replace(/^\/+|\/+$/g, '');
    if (cleanPath && path.posix.extname(cleanPath) && !isDir) {
      sendPlain(res, 404, 'Not found');
      return;
    }
    filePath = path.join(publicDir, 'index.html');
  }
  const ext = path.extname(filePath).toLowerCase();
  const isBoardIndex = ext === '.html' && (filePath === path.join(publicDir, 'index.html') ||
    filePath === resolveSafeStaticFile(publicDir, '/index.html'));
  streamStaticFile(
    req,
    res,
    filePath,
    {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      ...buildStaticCacheHeaders(filePath, ext, urlObj.search, pathname, ctx.embeddedTags),
    },
    {
      logicalPath: filePath,
      htmlTransform: isBoardIndex ? indexHtmlTransform(ctx, urlObj) : null,
      htmlHeadInject: path.basename(filePath).toLowerCase() === 'index.html' ? htmlHeadInject : null,
    }
  );
}

export { handlePublicAssets };
