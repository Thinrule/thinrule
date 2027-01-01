import { loadAndVerifyLicense } from './edition.mjs';

function createLicense(ctx) {
  const { dataDir, defaultStore, options, envSource, edition, host, port } = ctx;

  const licenseInfo = loadAndVerifyLicense({
    dataDir,
    projectDir: defaultStore?.cfg?.projectDir || '',
    licensePath: options.licensePath || '',
    licenseRaw: options.licenseRaw || '',
    env: envSource,
    publicKey: options.licensePublicKey,
    buildDate: options.buildDate,
    edition,
    revokedOrderIds: options.revokedOrderIds,
  });

  function getPublicLicenseSummary() {
    return {
      status: licenseInfo.status,
      valid: licenseInfo.valid,
      edition: licenseInfo.edition,
      licensedTo: licenseInfo.licensedTo || '',
      tier: licenseInfo.tier,
      seats: licenseInfo.seats,
      updatesUntil: licenseInfo.updatesUntil,
      buildDate: licenseInfo.buildDate,
      renewalRequired: licenseInfo.renewalRequired,
      tierMismatch: licenseInfo.tierMismatch,
      revoked: licenseInfo.revoked,
      ...(licenseInfo.reason ? { reason: licenseInfo.reason } : {}),
    };
  }

  const publicBaseUrl = String(
    options.publicBaseUrl || process.env.THINRULE_PUBLIC_URL || process.env.PUBLIC_BASE_URL || `http://${host}:${port}`
  ).replace(/\/+$/, '');

  return { getPublicLicenseSummary, publicBaseUrl };
}

export { createLicense };
