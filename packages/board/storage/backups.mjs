import { MAX_BACKUPS } from '../server/constants.mjs';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

function atomicWriteJson(filePath, data) {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tmp = path.join(
    dir,
    `${path.basename(filePath)}.tmp.${process.pid}.${crypto.randomBytes(4).toString('hex')}`
  );
  const payload = JSON.stringify(data, null, 2) + '\n';
  const fd = fs.openSync(tmp, 'w', 0o600);
  try {
    fs.writeFileSync(fd, payload, 'utf8');
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  fs.renameSync(tmp, filePath);
}

function writeRollingBackup(dataDir, state, backupPrefix = 'board-state-') {
  const backupsDir = path.join(dataDir, 'backups');
  fs.mkdirSync(backupsDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const rand = crypto.randomBytes(2).toString('hex');
  const snapPath = path.join(backupsDir, `${backupPrefix}${stamp}-${rand}.json`);
  atomicWriteJson(snapPath, state);

  const files = fs
    .readdirSync(backupsDir)
    .filter((f) => f.startsWith(backupPrefix) && f.endsWith('.json'))
    .sort();
  while (files.length > MAX_BACKUPS) {
    const oldest = files.shift();
    try {
      fs.unlinkSync(path.join(backupsDir, oldest));
    } catch {
      // Ignore cleanup race
    }
  }
}

async function atomicWriteJsonAsync(filePath, data, opts = {}) {
  const dir = path.dirname(filePath);
  await fs.promises.mkdir(dir, { recursive: true });
  const tmp = path.join(
    dir,
    `${path.basename(filePath)}.tmp.${process.pid}.${crypto.randomBytes(4).toString('hex')}`
  );
  const payload = (opts.compact ? JSON.stringify(data) : JSON.stringify(data, null, 2)) + '\n';
  const handle = await fs.promises.open(tmp, 'wx', 0o600);
  try {
    try {
      await handle.writeFile(payload, 'utf8');
      await handle.sync();
    } finally {
      await handle.close();
    }
    await fs.promises.rename(tmp, filePath);
  } catch (error) {
    await fs.promises.unlink(tmp).catch(() => {});
    throw error;
  }
}

export { atomicWriteJson, writeRollingBackup, atomicWriteJsonAsync };
