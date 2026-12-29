import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const DEFAULT_DEMO_APP_DIR = path.resolve(__dirname, '../../demo');
const BRIDGE_CLIENT_PATH = path.resolve(__dirname, '../bridge/bridge-client.js');
const PRO_CLIENT_PATH = path.resolve(__dirname, 'pro/token-lab-pro-client.js');

export { __dirname, DEFAULT_DEMO_APP_DIR, BRIDGE_CLIENT_PATH, PRO_CLIENT_PATH };
