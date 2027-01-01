import { createPersonalTokenStore } from '../local-pat.mjs';
import { TEAM_AUTH_MODULE, DS_LAB_MODULE } from '../server/edition.mjs';
import { __dirname } from '../server/paths.mjs';
import path from 'node:path';

function createProviders(ctx) {
  const {
    teamEnabled, dataDir, sessionSecret, googleClientId, googleClientSecret, googleAllowedDomain,
    ownerEmails, options, basePath,
  } = ctx;

  const teamAuth = teamEnabled
    ? TEAM_AUTH_MODULE.createTeamAuth({
        dataDir,
        sessionSecret,
        googleClientId,
        googleClientSecret,
        googleAllowedDomain,
        ownerEmails,
      })
    : null;
  const oauth = teamAuth ? teamAuth.oauth : null;
  const patManager = oauth || createPersonalTokenStore({ dataDir });

  const dsLabRouter =
    DS_LAB_MODULE && typeof DS_LAB_MODULE.createDsLabRouter === 'function' && options.enableDsLab !== false
      ? DS_LAB_MODULE.createDsLabRouter({
          basePath,
          mountPath: '/lab',
          projectRoot: path.resolve(__dirname, '../..'),
        })
      : null;

  return { oauth, patManager, dsLabRouter };
}

export { createProviders };
