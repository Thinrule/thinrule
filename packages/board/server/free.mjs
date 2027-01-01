function createFree(ctx) {
  const { isFreeEdition } = ctx;

  function isFreeBlockedApiPath(reqPathname) {
    if (!isFreeEdition) return false;
    if (
      reqPathname === '/api/lab' ||
      reqPathname.startsWith('/api/lab/') ||
      reqPathname === '/api/ai-settings' ||
      reqPathname === '/api/ai-settings/test' ||
      reqPathname === '/api/transcribe' ||
      reqPathname === '/api/faults' ||
      reqPathname === '/api/brain-context' ||
      reqPathname === '/api/checks/latest' ||
      reqPathname === '/api/checks/handoff' ||
      reqPathname.startsWith('/api/checks/evidence/') ||
      reqPathname === '/api/quality-report' ||
      reqPathname === '/api/quality-snapshots' ||
      reqPathname === '/api/changes' ||
      reqPathname.startsWith('/api/changes/') ||
      reqPathname === '/api/shots/capture' ||
      reqPathname === '/api/taste-rules' ||
      reqPathname === '/api/taste-rules/distill' ||
      reqPathname === '/api/variant-groups' ||
      reqPathname === '/api/variant-groups/manage' ||
      reqPathname.startsWith('/api/dev-parity/') ||
      reqPathname === '/api/comments/summarize-long' ||
      reqPathname === '/api/related/clear'
    ) {
      return true;
    }
    return /^\/api\/comments\/[^/]+\/(?:distill|summarize|related|merge|dismiss-duplicate|linked-changes|attachments(?:\/[^/]+)?|verify-token-diff|replies\/[^/]+\/(?:shot|attachments(?:\/[^/]+)?))$/.test(
      reqPathname
    );
  }
  function sanitizeTaskId(raw) {
    const clean = String(raw || '')
      .trim()
      .replace(/[^a-zA-Z0-9._-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 64);
    return clean || 'default-task';
  }
  function getActiveTaskIdForStore(store) {
    return sanitizeTaskId(store?.state?.settings?.activeTaskId || 'default-task');
  }
  function countCompletedFreeReviews(store) {
    const activeTaskId = getActiveTaskIdForStore(store);
    const seen = new Set();
    for (const c of store?.state?.comments || []) {
      if (!c || c.bucket === 'claude-archive') continue;
      const tid = sanitizeTaskId(c.taskId || 'default-task');
      if (tid !== activeTaskId) seen.add(tid);
    }
    return seen.size;
  }
  function projectFreeComment(c) {
    if (!c || typeof c !== 'object') return c;
    const {
      attachments: _att,
      tokenDiff: _td,
      options: _opt,
      presetId: _pr,
      demoMode: _dm,
      ...rest
    } = c;
    return {
      ...rest,
      taskId: sanitizeTaskId(c.taskId || 'default-task'),
      replies: Array.isArray(c.replies)
        ? c.replies.map((r) => {
            if (!r || typeof r !== 'object') return r;
            const { shotFile: _rsf, attachments: _ratt, options: _ropt, ...rRest } = r;
            return rRest;
          })
        : [],
    };
  }
  function projectFreeScreen(sc) {
    if (!sc || typeof sc !== 'object') return sc;
    const {
      shotUrl: _su,
      presets: _pr,
      devAppUrl: _da,
      devPresetUrls: _dpu,
      stateAudit: _sa,
      variantGroup: _vg,
      attachedVariantGroup: _avg,
      ...rest
    } = sc;
    return {
      ...rest,
      shotUrl: '',
      presets: [],
    };
  }

  return {
    isFreeBlockedApiPath, sanitizeTaskId, getActiveTaskIdForStore, countCompletedFreeReviews,
    projectFreeComment, projectFreeScreen,
  };
}

export { createFree };
