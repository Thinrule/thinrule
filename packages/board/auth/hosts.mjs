function isLoopbackHost(hostname) {
  const clean = String(hostname || '').trim().replace(/^\[|\]$/g, '').toLowerCase();
  return clean === '127.0.0.1' || clean === 'localhost' || clean === '::1';
}

function isLoopbackRemoteAddress(addr) {
  const clean = String(addr || '').trim().toLowerCase();
  return clean === '127.0.0.1' || clean === '::1' || clean === '::ffff:127.0.0.1';
}

function extractHostHeaderHostname(hostHeader) {
  const raw = String(hostHeader || '').trim();
  if (!raw || /\s/.test(raw)) return '';
  const ipv6 = /^\[([0-9a-fA-F:]+)\](?::\d+)?$/.exec(raw);
  if (ipv6) return ipv6[1].toLowerCase();
  const host = /^([a-zA-Z0-9.-]+)(?::\d+)?$/.exec(raw);
  return host ? host[1].toLowerCase() : '';
}

const PROXY_FORWARDING_HEADERS = Object.freeze([
  'x-forwarded-for',
  'forwarded',
  'x-forwarded-host',
  'x-forwarded-proto',
  'cf-connecting-ip',
  'true-client-ip',
  'x-real-ip',
  'x-original-host',
  'fly-client-ip',
]);

function hasProxyForwardingHeaders(req) {
  const hdrs = req?.headers || {};
  for (const name of PROXY_FORWARDING_HEADERS) {
    const val = hdrs[name];
    if (typeof val === 'string' && val.trim() !== '') return true;
    if (Array.isArray(val) && val.some((x) => String(x || '').trim() !== '')) return true;
  }
  return false;
}

export {
  isLoopbackHost, isLoopbackRemoteAddress, extractHostHeaderHostname, hasProxyForwardingHeaders,
};
