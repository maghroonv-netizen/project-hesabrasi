import { cp, mkdir, rm } from 'node:fs/promises';
import { resolve } from 'node:path';

const root = process.cwd();
const output = resolve(root, 'dist');
const allowedFiles = ['index.html', 'audit-google-auto-redesigned.html'];
const siteDisabled = true;

// Remove only the build-owned output directory so old repository files never
// leak into the published site artifact.
await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });

for (const file of allowedFiles) {
  const source = siteDisabled ? 'site-disabled.html' : file;
  try {
    await cp(resolve(root, source), resolve(output, file));
  } catch (error) {
    if (error?.code !== 'ENOENT') throw error;
    throw new Error(`Required Cloudflare Pages file is missing: ${source}`);
  }
}

console.log(`Cloudflare Pages output ready: ${allowedFiles.join(', ')}${siteDisabled ? ' (site disabled)' : ''}`);
