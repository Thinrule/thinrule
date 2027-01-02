const VALID_TIERS = new Set(['token', 'atom', 'molecule', 'organism', 'pattern']);

const CORE_COMPONENTS = Object.freeze([
  { name: 'DataList', tier: 'molecule', aliases: ['data-list', 'datalist', 'table', 'data-table'], prefixes: ['Kit/DataList'] },
  { name: 'PageHead', tier: 'molecule', aliases: ['page-head', 'pagehead', 'head', 'pageheader', 'page-header'], prefixes: ['Kit/Head'] },
  { name: 'ListHead', tier: 'molecule', aliases: ['list-head', 'listhead'], prefixes: ['Kit/ListHead'] },
  { name: 'KeyValue', tier: 'molecule', aliases: ['key-value', 'keyvalue', 'kv'], prefixes: ['Kit/KeyValue'] },
  { name: 'FilterBar', tier: 'molecule', aliases: ['filter-bar', 'filterbar', 'filters'], prefixes: ['Kit/FilterBar'] },
  { name: 'Tabs', tier: 'molecule', aliases: ['tabs', 'tabbar', 'tab-bar', 'segmented-tabs'], prefixes: ['Primitives/Overlays & Navigation'] },
  { name: 'Dialog', tier: 'molecule', aliases: ['dialog', 'modal', 'sheet', 'drawer'], prefixes: ['Kit/Dialog'] },
  { name: 'Field', tier: 'molecule', aliases: ['field', 'form-field', 'formfield'], prefixes: ['Kit/Field'] },
  { name: 'EmptyState', tier: 'molecule', aliases: ['empty-state', 'emptystate', 'empty state'], prefixes: ['Kit/Empty State'] },
  { name: 'Menu', tier: 'molecule', aliases: ['menu', 'rowmenu', 'row-menu', 'dropdown', 'dropdownmenu'], prefixes: ['Kit/Menu'] },
  { name: 'Picker', tier: 'molecule', aliases: ['picker', 'combobox', 'select'], prefixes: ['Kit/Picker'] },
  { name: 'CompanyLogo', tier: 'atom', aliases: ['company-logo', 'companylogo', 'entity-logo'], prefixes: ['Kit/CompanyLogo'] },
  { name: 'Notice', tier: 'atom', aliases: ['notice', 'banner', 'callout', 'alert'], prefixes: ['Kit/Notice'] },
  { name: 'LoadingBlock', tier: 'atom', aliases: ['loading-block', 'loadingblock', 'skeleton'], prefixes: ['Kit/LoadingBlock'] },
  { name: 'Button', tier: 'atom', aliases: ['button', 'linkbutton', 'link-button', 'iconbutton'], prefixes: ['Primitives/Buttons & Display', 'Kit/LinkButton'] },
  { name: 'Badge', tier: 'atom', aliases: ['badge', 'status-pill', 'pill', 'tag'], prefixes: ['Primitives/Buttons & Display'] },
  { name: 'Input', tier: 'atom', aliases: ['input', 'textarea', 'search-input'], prefixes: ['Primitives/Inputs & Forms'] },
  { name: 'ApplicationChrome', tier: 'organism', aliases: ['app-shell', 'appshell', 'shell', 'application-chrome', 'sidebar', 'topbar'], prefixes: ['Shell/Application Chrome'] },
  { name: 'SearchField', tier: 'atom', aliases: ['search-field', 'searchfield'], prefixes: ['Kit/SearchField'] },
  { name: 'PaneHead', tier: 'molecule', aliases: ['pane-head', 'panehead'], prefixes: ['Kit/PaneHead'] },
  { name: 'AuthCard', tier: 'organism', aliases: ['auth-card', 'authcard'], prefixes: ['Shell/AuthCard'] },
]);

const ALIAS_MAP = new Map();
const CANON_MAP = new Map();
for (const def of CORE_COMPONENTS) {
  CANON_MAP.set(def.name.toLowerCase(), def);
  ALIAS_MAP.set(def.name.toLowerCase(), def.name);
  for (const a of def.aliases) ALIAS_MAP.set(a.toLowerCase(), def.name);
}

function normalizeComponentName(raw) {
  const clean = String(raw || '').replaceAll('\u2014', '-').replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  const hit = ALIAS_MAP.get(clean.toLowerCase());
  if (hit) return hit;
  const stripped = clean.includes('/') ? clean.slice(clean.lastIndexOf('/') + 1).trim() : clean;
  const strippedHit = ALIAS_MAP.get(stripped.toLowerCase());
  if (strippedHit) return strippedHit;
  const compact = stripped.toLowerCase().replace(/[-_\s]+/g, '');
  for (const [alias, canon] of ALIAS_MAP.entries()) {
    if (alias.replace(/[-_\s]+/g, '') === compact) return canon;
  }
  return (stripped || clean).slice(0, 80);
}

function inferTier(name, explicitTier = '') {
  const clean = String(explicitTier || '').trim().toLowerCase();
  if (VALID_TIERS.has(clean)) return clean;
  const def = CANON_MAP.get(String(name || '').toLowerCase());
  if (def) return def.tier;
  if (/token|color|typography|surface|spacing|brand/i.test(String(name || ''))) return 'token';
  if (/shell|chrome|form|workspace|reader|comparison/i.test(String(name || ''))) return 'organism';
  if (/button|badge|input|icon|logo|chip|pill|avatar|spinner|notice/i.test(String(name || ''))) return 'atom';
  return 'molecule';
}

function isStorybookScreen(screen) {
  if (!screen || typeof screen !== 'object') return false;
  const ch = String(screen.chapterId || '').toLowerCase();
  const id = String(screen.id || '').toLowerCase();
  return ch.includes('storybook') || id.startsWith('sb-') || id.startsWith('story-') || screen.liveSource === 'storybook';
}

function inferStorybookComponent(screen) {
  if (!isStorybookScreen(screen)) return '';
  if (typeof screen.componentName === 'string' && screen.componentName.trim()) {
    return normalizeComponentName(screen.componentName);
  }
  const title = String(screen.title || '').trim();
  const prefix = title.split(' · ')[0].trim();
  for (const def of CORE_COMPONENTS) {
    for (const pref of def.prefixes) {
      if (prefix.toLowerCase() === pref.toLowerCase()) {
        if (pref.startsWith('Primitives/')) {
          const rest = title.slice(prefix.length).toLowerCase();
          if (def.name === 'Button' && /button|link/.test(rest)) return 'Button';
          if (def.name === 'Badge' && /badge|pill|status|tag/.test(rest)) return 'Badge';
          if (def.name === 'Input' && /input|textarea|field|search|switch|checkbox/.test(rest)) return 'Input';
          if (def.name === 'Tabs' && /tab|segment/.test(rest)) return 'Tabs';
          continue;
        }
        return def.name;
      }
    }
  }
  if (/^Foundations\//i.test(prefix)) return normalizeComponentName(title.split(' · ')[1] || prefix);
  return normalizeComponentName(prefix || screen.id);
}

function sanitizeFiles(raw) {
  if (!Array.isArray(raw)) return [];
  return Array.from(new Set(raw.map((f) => String(f || '').trim().replace(/\\/g, '/').replace(/^\.\//, '').slice(0, 240)).filter(Boolean))).slice(0, 32);
}

function sanitizeLinks(raw) {
  if (!Array.isArray(raw)) return [];
  const out = new Map();
  for (const item of raw) {
    if (!item) continue;
    const rawName = typeof item === 'string' ? item : (item.name || item.component || item.id || '');
    const name = normalizeComponentName(rawName);
    if (!name) continue;
    const tier = typeof item === 'object' ? item.tier || '' : '';
    const sbId = typeof item === 'object' ? String(item.storybookScreenId || item.storybook_screen_id || '').trim().slice(0, 120) : '';
    const els = typeof item === 'object' && Array.isArray(item.elements)
      ? item.elements.map((e) => String(e || '').replace(/\s+/g, ' ').trim().slice(0, 120)).filter(Boolean)
      : [];
    const prev = out.get(name);
    out.set(name, {
      name,
      tier: VALID_TIERS.has(String(tier).toLowerCase()) ? String(tier).toLowerCase() : (prev?.tier || inferTier(name, tier)),
      elements: Array.from(new Set([...(prev?.elements || []), ...els])).slice(0, 24),
      ...(sbId || prev?.storybookScreenId ? { storybookScreenId: sbId || prev?.storybookScreenId } : {}),
    });
  }
  return Array.from(out.values());
}

export function buildComponentUsageGraph(catalog, dynamicComponentLinks = null) {
  const screens = Array.isArray(catalog?.screens) ? catalog.screens : [];
  const screenById = new Map(screens.map((s) => [s.id, s]));
  const compMap = new Map();
  const byScreen = {};

  function ensureComp(name, tier = '') {
    const canon = normalizeComponentName(name);
    if (!canon) return null;
    if (!compMap.has(canon)) {
      compMap.set(canon, { name: canon, tier: inferTier(canon, tier), storybookScreenIds: [], storybookTitles: [], screensMap: new Map() });
    } else if (tier && VALID_TIERS.has(String(tier).toLowerCase())) {
      compMap.get(canon).tier = String(tier).toLowerCase();
    }
    return compMap.get(canon);
  }

  function linkScreen(screenId, entry, sourceFiles = []) {
    const sc = screenById.get(screenId);
    if (!sc || isStorybookScreen(sc)) return;
    const comp = ensureComp(entry.name, entry.tier);
    if (!comp) return;
    if (entry.storybookScreenId && !comp.storybookScreenIds.includes(entry.storybookScreenId)) {
      comp.storybookScreenIds.push(entry.storybookScreenId);
      const sb = screenById.get(entry.storybookScreenId);
      if (sb?.title && !comp.storybookTitles.includes(sb.title)) comp.storybookTitles.push(sb.title);
    }
    const existing = comp.screensMap.get(screenId);
    const els = Array.isArray(entry.elements) ? entry.elements : [];
    const files = sanitizeFiles([...(existing?.sourceFiles || []), ...sourceFiles]);
    if (existing) {
      existing.elements = Array.from(new Set([...existing.elements, ...els]));
      existing.sourceFiles = files;
    } else {
      comp.screensMap.set(screenId, { screenId, title: sc.title || screenId, route: sc.route || '', sourceFiles: files, elements: Array.from(new Set(els)) });
    }
  }

  for (const sc of screens) {
    if (!isStorybookScreen(sc)) continue;
    const name = inferStorybookComponent(sc);
    const comp = name ? ensureComp(name, sc.componentTier || '') : null;
    if (!comp) continue;
    if (!comp.storybookScreenIds.includes(sc.id)) comp.storybookScreenIds.push(sc.id);
    if (sc.title && !comp.storybookTitles.includes(sc.title)) comp.storybookTitles.push(sc.title);
  }

  const staticIndex = catalog?.componentIndex && typeof catalog.componentIndex === 'object' ? catalog.componentIndex : null;
  if (staticIndex) {
    const entries = Array.isArray(staticIndex.components)
      ? staticIndex.components
      : Object.entries(staticIndex.components || staticIndex).map(([k, v]) => ({ name: k, ...(v || {}) }));
    for (const item of entries) {
      if (!item || typeof item !== 'object') continue;
      const compName = normalizeComponentName(item.name || item.id || '');
      const comp = compName ? ensureComp(compName, item.tier || '') : null;
      if (!comp) continue;
      const sbIds = Array.isArray(item.storybookScreenIds) ? item.storybookScreenIds : (item.storybookScreenId ? [item.storybookScreenId] : []);
      for (const sbId of sbIds) if (sbId && !comp.storybookScreenIds.includes(sbId)) comp.storybookScreenIds.push(sbId);
      for (const rs of (Array.isArray(item.screens) ? item.screens : [])) {
        const sid = typeof rs === 'string' ? rs : (rs?.screenId || rs?.id || '');
        if (sid && screenById.has(sid)) linkScreen(sid, { name: compName, tier: item.tier || '', elements: Array.isArray(rs?.elements) ? rs.elements : [] }, Array.isArray(rs?.sourceFiles) ? rs.sourceFiles : []);
      }
    }
  }

  for (const sc of screens) {
    if (isStorybookScreen(sc)) continue;
    const files = sanitizeFiles(sc.sourceFiles || (sc.sourceFile ? [sc.sourceFile] : []));
    for (const entry of sanitizeLinks(sc.components || sc.designSystemRefs || [])) linkScreen(sc.id, entry, files);
  }

  if (dynamicComponentLinks && typeof dynamicComponentLinks === 'object') {
    for (const [sid, rec] of Object.entries(dynamicComponentLinks)) {
      if (!rec || typeof rec !== 'object' || !screenById.has(sid)) continue;
      const files = sanitizeFiles(rec.sourceFiles || []);
      for (const entry of sanitizeLinks(rec.components || [])) linkScreen(sid, entry, files);
    }
  }

  const components = {};
  for (const [name, c] of compMap.entries()) {
    const usedScreens = Array.from(c.screensMap.values()).sort((a, b) => a.screenId.localeCompare(b.screenId));
    const elementCount = usedScreens.reduce((acc, s) => acc + Math.max(1, Array.isArray(s.elements) ? s.elements.length : 0), 0);
    components[name] = { name, tier: c.tier, storybookScreenIds: c.storybookScreenIds.slice(), storybookTitle: c.storybookTitles[0] || null, screenCount: usedScreens.length, elementCount, screens: usedScreens };
  }

  for (const sc of screens) {
    if (isStorybookScreen(sc)) {
      const name = inferStorybookComponent(sc);
      const node = name ? components[name] : null;
      byScreen[sc.id] = {
        screenId: sc.id, title: sc.title || sc.id, isStorybook: true, componentName: name || null,
        tier: node?.tier || inferTier(name), screenCount: node?.screenCount || 0, elementCount: node?.elementCount || 0,
        usedByScreens: (node?.screens || []).map((s) => ({ screenId: s.screenId, title: s.title, elements: s.elements })),
      };
      continue;
    }
    const screenComps = [];
    const filesSet = new Set(sanitizeFiles(sc.sourceFiles || (sc.sourceFile ? [sc.sourceFile] : [])));
    for (const f of sanitizeFiles(dynamicComponentLinks?.[sc.id]?.sourceFiles || [])) filesSet.add(f);
    for (const node of Object.values(components)) {
      const hit = node.screens.find((s) => s.screenId === sc.id);
      if (!hit) continue;
      for (const f of hit.sourceFiles || []) filesSet.add(f);
      screenComps.push({ name: node.name, tier: node.tier, elements: hit.elements, screenCount: node.screenCount, elementCount: node.elementCount, storybookScreenIds: node.storybookScreenIds });
    }
    screenComps.sort((a, b) => b.screenCount - a.screenCount || a.name.localeCompare(b.name));
    byScreen[sc.id] = { screenId: sc.id, title: sc.title || sc.id, isStorybook: false, sourceFiles: Array.from(filesSet), components: screenComps, componentCount: screenComps.length };
  }

  const allNodes = Object.values(components);
  return {
    schema: 'thinrule-ds-usage-graph.v1',
    components,
    byScreen,
    summary: {
      totalComponents: allNodes.length,
      usedComponents: allNodes.filter((c) => c.screenCount > 0).length,
      totalStorybookScreens: screens.filter((s) => isStorybookScreen(s)).length,
    },
  };
}
