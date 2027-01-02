import { isAllowedHostHeader } from '../../bridge/proxy.mjs';
import {
  isLoopbackHost, isLoopbackRemoteAddress, extractHostHeaderHostname, hasProxyForwardingHeaders,
} from './hosts.mjs';

function createAccess(ctx) {
  const { extraAllowedExactHosts, host, extraAllowedHostnames, authRequired } = ctx;

  function isAllowedBoardHost(hostHeader) {
    if (typeof hostHeader !== 'string' || !hostHeader.trim() || /\s/.test(hostHeader)) return false;
    const lower = hostHeader.trim().toLowerCase();
    if (extraAllowedExactHosts.has(lower)) return true;
    if (
      isAllowedHostHeader(hostHeader, {
        bindHost: host,
        port: ctx.activePort,
        allowedHosts: extraAllowedHostnames,
      })
    ) {
      return true;
    }
    return false;
  }

  function canUseLocalGuest(req) {
    if (authRequired) return false;
    if (!isLoopbackHost(host)) return false;
    if (!isLoopbackRemoteAddress(req.socket?.remoteAddress)) return false;
    const reqHostname = extractHostHeaderHostname(req.headers.host);
    if (!reqHostname || !isLoopbackHost(reqHostname)) return false;
    if (hasProxyForwardingHeaders(req)) return false;
    return true;
  }

  return { isAllowedBoardHost, canUseLocalGuest };
}

export { createAccess };
