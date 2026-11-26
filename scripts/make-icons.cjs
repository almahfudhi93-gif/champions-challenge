// Renders public/icons/icon.svg into every PNG size the manifest and iOS need.
// Usage: node scripts/make-icons.cjs   (needs Playwright; only used when the icon changes)
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, '..', 'public', 'icons');
const svg = fs.readFileSync(path.join(dir, 'icon.svg'), 'utf8');
const jobs = [
  ...[48, 72, 96, 128, 144, 152, 192, 256, 384, 512].map((s) => ({ file: `icon-${s}.png`, size: s, pad: 0, radius: 0 })),
  { file: 'apple-touch-icon.png', size: 180, pad: 0, radius: 0 },
  { file: 'favicon-32.png', size: 32, pad: 0, radius: 6 },
  // maskable: artwork scaled into the 80% safe zone over a full-bleed background
  { file: 'maskable-192.png', size: 192, pad: 0.12, radius: 0 },
  { file: 'maskable-512.png', size: 512, pad: 0.12, radius: 0 },
];
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  for (const j of jobs) {
    await p.setViewportSize({ width: j.size, height: j.size });
    const inner = j.size * (1 - 2 * j.pad);
    await p.setContent(`<html><body style="margin:0;background:#05070d;overflow:hidden">
      <div style="width:${j.size}px;height:${j.size}px;display:grid;place-items:center;background:#05070d;border-radius:${j.radius}px;overflow:hidden">
      <div style="width:${inner}px;height:${inner}px">${svg.replace('<svg ', `<svg width="${inner}" height="${inner}" `)}</div></div></body></html>`);
    await p.screenshot({ path: path.join(dir, j.file), omitBackground: j.radius > 0 });
  }
  await b.close();
  console.log('icons written:', jobs.map((j) => j.file).join(', '));
})();
