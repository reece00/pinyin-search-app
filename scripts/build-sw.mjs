import path from 'path';
import { fileURLToPath } from 'url';
import { generateSW } from 'workbox-build';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const publicDir = path.join(rootDir, 'public');

const { count, size, warnings } = await generateSW({
  globDirectory: publicDir,
  globPatterns: [
    '**/*.{html,css,js,mjs,json,svg,png,woff2,txt}'
  ],
  globIgnores: [
    'service-worker.js',
    'workbox-*.js',
    '**/*.map'
  ],
  swDest: path.join(publicDir, 'service-worker.js'),
  inlineWorkboxRuntime: true,
  cleanupOutdatedCaches: true,
  clientsClaim: true,
  skipWaiting: false,
  navigateFallback: 'index.html',
  maximumFileSizeToCacheInBytes: 10 * 1024 * 1024
});

for (const warning of warnings) {
  console.warn('[workbox]', warning);
}
console.log(`Generated service-worker.js: precaching ${count} files (${(size / 1024).toFixed(1)} KB).`);
