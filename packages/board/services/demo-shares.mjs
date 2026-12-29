function createDemoShares(ctx) {
  const { publicDemoMode, disabledEndpoints, protectedCommentIds } = ctx;

  function isEndpointDisabled(reqPathname, reqMethod) {
    if (publicDemoMode !== 'off') {
      if (reqPathname === '/mcp' || reqPathname.startsWith('/mcp/')) return true;
      if (reqPathname === '/api/checks/run') return true;
      if (reqPathname === '/api/ai-settings' && reqMethod !== 'GET' && reqMethod !== 'HEAD') return true;
    }
    for (const rule of disabledEndpoints) {
      if (!rule) continue;
      if (rule instanceof RegExp && rule.test(reqPathname)) return true;
      if (typeof rule === 'string') {
        if (rule.endsWith('/') ? reqPathname.startsWith(rule) : reqPathname === rule || reqPathname.startsWith(`${rule}/`)) {
          return true;
        }
      }
    }
    return false;
  }

  function isProtectedComment(projectId, comment) {
    if (!protectedCommentIds || !comment) return false;
    if (typeof protectedCommentIds === 'function') {
      return Boolean(protectedCommentIds(projectId, comment.id, comment));
    }
    if (protectedCommentIds instanceof Set) {
      return Boolean(protectedCommentIds.has(comment.id) || (comment.uid && protectedCommentIds.has(comment.uid)));
    }
    if (Array.isArray(protectedCommentIds)) {
      return Boolean(protectedCommentIds.includes(comment.id) || (comment.uid && protectedCommentIds.includes(comment.uid)));
    }
    return false;
  }

  return { isEndpointDisabled, isProtectedComment };
}

export { createDemoShares };
