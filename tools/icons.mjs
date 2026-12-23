// Draws the PNG icons from public/icon.svg. Needs Playwright: PLAYWRIGHT=/path/to/playwright node tools/icons.mjs
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? 'playwright');
const svg = readFileSync('public/icon.svg', 'utf8');
const b = await chromium.launch();
for (const [name, size] of [['icon-192', 192], ['icon-512', 512], ['apple-touch-icon', 180]]) {
  const p = await b.newPage({ viewport: { width: size, height: size } });
  await p.setContent(`<body style="margin:0">${svg.replace('<svg ', `<svg width="${size}" height="${size}" style="display:block" `)}`);
  await p.screenshot({ path: `public/${name}.png` });
}
await b.close();
