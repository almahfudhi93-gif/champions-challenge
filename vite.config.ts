import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

/**
 * After the build, writes dist/sw.js from pwa/sw.template.js with the full list of
 * files to precache (app shell, JS/CSS chunks, Arabic + Latin fonts, icons) and a content hash
 * as cache version, so every deploy gets a fresh cache and old ones are cleaned up.
 */
function serviceWorker(): Plugin {
  let outDir = 'dist';
  return {
    name: 'champions-sw',
    apply: 'build',
    configResolved(c) {
      outDir = c.build.outDir;
    },
    closeBundle() {
      const files: string[] = [];
      const walk = (dir: string) => {
        for (const f of readdirSync(dir)) {
          const p = join(dir, f);
          if (statSync(p).isDirectory()) walk(p);
          else files.push(relative(outDir, p).split('\\').join('/'));
        }
      };
      walk(outDir);
      const skip = (f: string) =>
        f === 'sw.js' ||
        f.startsWith('screenshots/') ||
        f.endsWith('.map') ||
        f.endsWith('.woff') || // woff2 is enough for every supported browser
        (/\.woff2$/.test(f) && !/(arabic|latin-wght|latin-400)/.test(f) && !/cairo-latin-wght/.test(f));
      const precache = ['./', ...files.filter((f) => !skip(f)).map((f) => './' + f)];
      const hash = createHash('sha256');
      for (const f of files.sort()) hash.update(f).update(readFileSync(join(outDir, f)));
      const version = hash.digest('hex').slice(0, 10);
      const sw = readFileSync('pwa/sw.template.js', 'utf8')
        .replace("'__VERSION__'", `'${version}'`)
        .replace('= __PRECACHE__;', `= ${JSON.stringify(precache, null, 2)};`);
      if (sw.includes('__VERSION__') || sw.includes('__PRECACHE__')) throw new Error('sw.js template placeholders not filled');
      writeFileSync(join(outDir, 'sw.js'), sw);
      console.log(`\n✓ sw.js: ${precache.length} files precached (version ${version})`);
    },
  };
}

export default defineConfig(({ mode }) => {
  // `npm run build:single` → one self-contained index.html you can open by double-click (no PWA install).
  if (mode === 'single') {
    return {
      base: './',
      plugins: [react(), viteSingleFile()],
      publicDir: false,
      build: { outDir: 'dist-single', assetsInlineLimit: 100_000_000, chunkSizeWarningLimit: 5000 },
    };
  }
  return {
    base: './',
    plugins: [react(), serviceWorker()],
    build: {
      outDir: 'dist',
      target: 'es2020',
      cssCodeSplit: true,
      assetsInlineLimit: 0,
      chunkSizeWarningLimit: 800,
      rollupOptions: {
        output: {
          manualChunks: (id) => {
            if (id.includes('node_modules/react')) return 'react';
            if (id.includes('/src/data/')) return 'questions';
          },
        },
      },
    },
  };
});
