// Packs dist/ into one HTML file that runs by double click, without a server or Wi-Fi.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';

const dist = new URL('../dist/', import.meta.url);
const read = (name, encoding) => readFileSync(new URL(name, dist), encoding);
const asset = (ending) => `assets/${readdirSync(new URL('assets/', dist)).find((f) => f.endsWith(ending))}`;
const dataUrl = (type, name) => `data:${type};base64,${read(name).toString('base64')}`;

const css = read(asset('.css'), 'utf8').replace(/url\([^)]*\.woff2\)/g, () => `url(${dataUrl('font/woff2', asset('.woff2'))})`);
const js = read(asset('.js'), 'utf8').replaceAll('</script', '<\\/script');

const html = read('index.html', 'utf8')
  .replace(/\s*<script type="module"[^>]*><\/script>/, '')
  .replace(/\s*<link rel="stylesheet"[^>]*>/, () => `\n    <style>${css}</style>`)
  .replace(/\s*<link rel="manifest"[^>]*>/, '')
  .replace('./icon.svg', () => dataUrl('image/svg+xml', 'icon.svg'))
  .replace('</body>', () => `  <script type="module">${js}</script>\n  </body>`);

if (/(src|href)="\.?\//.test(html)) throw new Error('A file is still linked from the single-file build');
writeFileSync(new URL('last-ping.html', dist), html);
console.log(`dist/last-ping.html  ${(html.length / 1024).toFixed(0)} kB`);
