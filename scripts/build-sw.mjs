import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const publicDir = path.join(rootDir, 'public');
const templatePath = path.join(__dirname, 'sw-template.js');
const swDest = path.join(publicDir, 'service-worker.js');

const allowedExts = new Set(['.html', '.css', '.js', '.mjs', '.json', '.svg', '.png', '.woff2', '.txt']);
const maxFileSize = 10 * 1024 * 1024;

function collectFiles(dir, baseDir = dir, list = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectFiles(fullPath, baseDir, list);
      continue;
    }
    const relPath = path.relative(baseDir, fullPath).replace(/\\/g, '/');
    if (relPath === 'service-worker.js' || /^workbox-.*\.js$/.test(relPath) || relPath.endsWith('.map')) {
      continue;
    }
    const ext = path.extname(entry.name).toLowerCase();
    if (!allowedExts.has(ext)) continue;

    const stat = fs.statSync(fullPath);
    if (stat.size > maxFileSize) {
      console.warn(`[sw-build] Skipped large file (>10MB): ${relPath}`);
      continue;
    }
    const hash = crypto.createHash('md5').update(fs.readFileSync(fullPath)).digest('hex');
    list.push({ url: relPath, revision: hash });
  }
  return list;
}

const manifest = collectFiles(publicDir).sort((a, b) => a.url.localeCompare(b.url));
const totalBytes = manifest.reduce((sum, item) => sum + fs.statSync(path.join(publicDir, item.url)).size, 0);
const template = fs.readFileSync(templatePath, 'utf8');
if (!template.includes('__PRECACHE_MANIFEST__')) {
  throw new Error('sw-template.js missing __PRECACHE_MANIFEST__ placeholder');
}
const output = template.replace('__PRECACHE_MANIFEST__', JSON.stringify(manifest));
fs.writeFileSync(swDest, output, 'utf8');
console.log(`Generated service-worker.js: precaching ${manifest.length} files (${(totalBytes / 1024).toFixed(1)} KB).`);
