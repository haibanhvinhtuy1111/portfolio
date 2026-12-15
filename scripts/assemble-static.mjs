import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const outDir = path.join(root, 'dist-static');

function copyDir(src, dest) {
  if (!fs.existsSync(src)) {
    throw new Error(`Missing build output directory: ${src}`);
  }
  fs.mkdirSync(dest, { recursive: true });
  fs.cpSync(src, dest, { recursive: true });
}

fs.rmSync(outDir, { recursive: true, force: true });
copyDir(path.join(root, 'apps/web/dist'), outDir);
copyDir(path.join(root, 'apps/overlay/dist'), path.join(outDir, 'overlay'));
copyDir(path.join(root, 'apps/admin/dist'), path.join(outDir, 'admin'));

console.log('[assemble-static] Built unified static bundle in dist-static/ (/, /overlay, /admin)');
