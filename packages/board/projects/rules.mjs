import { resolveConfinedPath } from '../http/static.mjs';
import fs from 'node:fs';
import path from 'node:path';

function createRulesReader(cfg) {
  function readProjectRules() {
    const candidates = [];
    if (cfg.rulesPath) {
      const safe = cfg.projectDir ? resolveConfinedPath(cfg.projectDir, cfg.rulesPath) : '';
      if (safe) candidates.push(safe);
    }
    if (cfg.projectDir) {
      const defPath = resolveConfinedPath(cfg.projectDir, 'thinrule.rules.md');
      if (defPath && !candidates.includes(defPath)) candidates.push(defPath);
    }
    for (const p of candidates) {
      try {
        if (p && fs.existsSync(p) && fs.statSync(p).isFile()) {
          const raw = fs.readFileSync(p, 'utf8').trim();
          if (!raw) continue;
          const rel = cfg.projectDir ? path.relative(cfg.projectDir, p) : path.basename(p);
          return {
            path: p,
            relativePath: rel || path.basename(p),
            content: raw.slice(0, 32768),
          };
        }
      } catch {
        // Ignore unreadable rules file
      }
    }
    return null;
  }

  return { readProjectRules };
}

export { createRulesReader };
