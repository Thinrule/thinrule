import { isBunfsPath } from '../http/embedded-assets.mjs';
import fs from 'node:fs';

function runCli(createBoardServer, __filename) {
  let isMain = false;
  try {
    isMain = Boolean(
      process.argv[1] &&
        fs.existsSync(process.argv[1]) &&
        !isBunfsPath(__filename) &&
        fs.existsSync(__filename) &&
        fs.realpathSync(process.argv[1]) === fs.realpathSync(__filename)
    );
  } catch {
    isMain = false;
  }
  if (isMain) {
    const instance = createBoardServer({
      autoCaptureThumbnails: process.env.THINRULE_SKIP_AUTO_CAPTURE !== '1',
    });
    instance
      .start()
      .then(({ host, port }) => {
        console.log(`Thinrule listening on http://${host}:${port} (data: ${instance.dataDir})`);
      })
      .catch((err) => {
        console.error('Failed to start Thinrule:', err.message);
        process.exit(1);
      });

    const shutdown = () => {
      instance.stop().then(() => process.exit(0));
    };
    process.on('SIGTERM', shutdown);
    process.on('SIGINT', shutdown);
  }
}

export { runCli };
