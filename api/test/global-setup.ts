import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import './env';

export default function globalSetup(): void {
  const prismaCli = require.resolve('prisma/build/index.js');
  execFileSync(process.execPath, [prismaCli, 'migrate', 'deploy'], {
    cwd: resolve(__dirname, '..'),
    env: process.env,
    stdio: 'ignore',
  });
}
