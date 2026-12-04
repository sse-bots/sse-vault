#!/usr/bin/env node
/**
 * Conservative update classifier for SSE Vault.
 * Only app-owned JS/TS source and static assets are eligible for OTA.
 * Every other mobile change requires a native APK rebuild.
 */
import { execFileSync } from 'node:child_process';

const [baseRef = 'HEAD^', headRef = 'HEAD'] = process.argv.slice(2);
let changed;
try {
  changed = execFileSync('git', ['diff', '--name-only', `${baseRef}...${headRef}`], {
    encoding: 'utf8',
  }).split(/\r?\n/).filter(Boolean);
} catch (error) {
  console.error(`Could not compare ${baseRef}...${headRef}: ${error.message}`);
  console.log('NATIVE');
  process.exit(0);
}

if (changed.length === 0) {
  console.log('NO_CHANGE');
  process.exit(0);
}

const otaEligible = (file) =>
  /^mobile\/src\/.*\.(?:ts|tsx|js|jsx)$/.test(file) ||
  /^mobile\/assets\/[^/]+\.(?:png|jpe?g|webp|gif|svg|ttf|otf)$/.test(file);

const nativeFiles = changed.filter((file) => !otaEligible(file));
if (nativeFiles.length > 0) {
  console.log('NATIVE');
  console.error('Full APK required because these files are outside the OTA-safe allowlist:');
  for (const file of nativeFiles) console.error(` - ${file}`);
} else {
  console.log('OTA');
  console.error('Only OTA-eligible JS/TS source and static assets changed.');
}
