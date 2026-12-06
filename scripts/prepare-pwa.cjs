const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const dist = path.resolve(__dirname, '../dist');
const base = '/expenses-calculator/';
const indexPath = path.join(dist, 'index.html');

function getFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true })
    .flatMap(entry => {
      const full = path.join(dir, entry.name);
      return entry.isDirectory() ? getFiles(full) : [full];
    });
}

if (!fs.existsSync(indexPath)) {
  throw new Error('Run Expo web export first.');
}

let html = fs.readFileSync(indexPath, 'utf8');

html = html
  .replace(/<html lang="[^"]*">/, '<html lang="el">')
  .replace(/<title>.*?<\/title>/, '<title>Expenses Calculator</title>')
  .replace(/<meta name="viewport"[^>]*>/i,
    '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">')
  .replace(/(src|href)="\/(?!\/|expenses-calculator\/)/g, `$1="${base}`)
  .replace(/<link\b[^>]*rel="(?:manifest|apple-touch-icon|icon)"[^>]*>/gi, '')
  .replace(/<meta\b[^>]*name="(?:theme-color|mobile-web-app-capable|apple-mobile-web-app-capable|apple-mobile-web-app-status-bar-style|apple-mobile-web-app-title|description)"[^>]*>/gi, '')
  .replace(/<script id="pwa-registration">[\s\S]*?<\/script>/g, '');

const pwaHead = `
<meta name="theme-color" content="#0B1120">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="default">
<meta name="apple-mobile-web-app-title" content="Expenses">
<meta name="description" content="Expenses Calculator - Made by Silia">
<link rel="manifest" href="${base}manifest.json">
<link rel="apple-touch-icon" href="${base}icons/apple-touch-icon.png">
<link rel="icon" type="image/png" href="${base}icons/icon-192.png">
`;

const registration = `
<script id="pwa-registration">
if ('serviceWorker' in navigator) {
  window.addEventListener('load', function () {
    navigator.serviceWorker.register('${base}sw.js', {
      scope: '${base}'
    }).then(function (registration) {
      console.log('PWA registered:', registration.scope);
    }).catch(function (error) {
      console.error('PWA registration failed:', error);
    });
  });
}
</script>
`;

html = html.replace('</head>', pwaHead + '</head>');
html = html.replace('</body>', registration + '</body>');
fs.writeFileSync(indexPath, html);

for (const file of getFiles(dist)) {
  if (path.basename(file) === '.DS_Store') {
    fs.unlinkSync(file);
  }
}

const files = getFiles(dist)
  .filter(file => !['sw.js', '404.html', '.nojekyll']
    .includes(path.basename(file)))
  .sort();

const hash = crypto.createHash('sha256');

for (const file of files) {
  hash.update(path.relative(dist, file));
  hash.update(fs.readFileSync(file));
}

const version = hash.digest('hex').slice(0, 16);

const assets = files.map(file =>
  './' + path.relative(dist, file)
    .split(path.sep)
    .map(encodeURIComponent)
    .join('/')
);

const worker = `
const PREFIX = 'expenses-calculator-';
const CACHE = PREFIX + '${version}';
const BASE = self.registration.scope;
const ROOT = new URL('./index.html', BASE).href;
const ASSETS = ${JSON.stringify(assets)}
  .map(file => new URL(file, BASE).href);

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE)
      .then(cache => cache.addAll(ASSETS))
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(key =>
          key.startsWith(PREFIX) && key !== CACHE
        ).map(key => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  if (!request.url.startsWith(BASE)) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      caches.open(CACHE).then(async cache =>
        (await cache.match(ROOT)) || fetch(request)
      )
    );
    return;
  }

  event.respondWith(
    caches.open(CACHE).then(async cache => {
      const cached = await cache.match(request);
      if (cached) return cached;
      const response = await fetch(request);
      if (response.ok && response.type === 'basic') {
        await cache.put(request, response.clone());
      }
      return response;
    })
  );
});
`;

fs.writeFileSync(path.join(dist, 'sw.js'), worker);
fs.copyFileSync(indexPath, path.join(dist, '404.html'));
fs.writeFileSync(path.join(dist, '.nojekyll'), '');

console.log('PWA preparation completed.');
console.log('Base URL:', base);
console.log('Cache version:', version);
console.log('Offline assets:', assets.length);
console.log('index.html updated.');
console.log('404.html created.');
console.log('.nojekyll created.');