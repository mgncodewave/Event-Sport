const fs = require('fs'), path = require('path');
const R = f => fs.readFileSync(path.join(__dirname, f));
const b64 = (f, mime) => `data:${mime};base64,${R(f).toString('base64')}`;
let css = R('css/styles.css').toString().replace(/url\(\.\.\/(fonts\/[^)]+\.woff2)\)/g, (m, f) => `url(${b64(f, 'font/woff2')})`);
const logo = b64('assets/logo_256.png', 'image/png');
const js = ['js/icons.js', 'js/qrcode.js', 'js/data.js', 'js/app.js'].map(f => R(f).toString().replace(/<\/script>/g, '<\\/script>')).join('\n;\n').split("assets/logo_256.png").join(logo);
let html = R('index.html').toString()
  .replace('<link rel="icon" href="assets/logo_256.png">', `<link rel="icon" href="${logo}">`)
  .replace('<link rel="stylesheet" href="css/styles.css">', () => `<style>${css}</style>`)
  .replace(/<script src="[^"]+"><\/script>\s*/g, '')
  .replace('</body>', () => `<script>${js}</script>\n</body>`);
fs.writeFileSync(process.argv[2] || 'dist.html', html);
console.log('built', (html.length / 1024).toFixed(0) + ' Ko');
