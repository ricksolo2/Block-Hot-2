const CACHE = 'blockhot-v2-foundation-1';

const CORE = [
  '/',
  '/index.html',
  '/styles.css',
  '/manifest.json',
  '/src/main.js',
  '/src/v2/Game.js',
  '/src/v2/spriteAtlas.js',
  '/src/v2/config/tuning.js',
  '/src/v2/core/AudioBus.js',
  '/src/v2/core/Camera.js',
  '/src/v2/core/GameLoop.js',
  '/src/v2/core/Input.js',
  '/src/v2/core/Level.js',
  '/src/v2/core/math.js',
  '/src/v2/entities/Enemy.js',
  '/src/v2/entities/EnemyBrain.js',
  '/src/v2/entities/Player.js',
  '/src/v2/entities/Projectile.js',
  '/src/v2/render/Effects.js',
  '/src/v2/render/Renderer.js',
  '/levels/level1.json',
  '/assets_baked/manifest.json',
  '/assets/background Level 1 (v2).png',
  '/assets/icon-192.png',
  '/assets/icon-512.png',
];

self.addEventListener('install', function(e) {
  e.waitUntil(caches.open(CACHE).then(function(c) { return c.addAll(CORE); }));
  self.skipWaiting();
});

self.addEventListener('activate', function(e) {
  e.waitUntil(
    caches.keys().then(function(ks) {
      return Promise.all(
        ks.filter(function(k) { return k !== CACHE; }).map(function(k) {
          return caches.delete(k);
        })
      );
    })
  );
  self.clients.claim();
});

self.addEventListener('fetch', function(e) {
  var request = e.request;
  if (request.method !== 'GET') {
    return;
  }

  var isStaticAsset =
    request.url.indexOf('/assets/') !== -1 ||
    request.url.indexOf('/assets_baked/') !== -1 ||
    request.url.indexOf('/audio/') !== -1;

  if (isStaticAsset) {
    e.respondWith(
      caches.match(request).then(function(cached) {
        if (cached) return cached;
        return fetch(request).then(function(response) {
          if (response && response.ok) {
            caches.open(CACHE).then(function(cache) {
              cache.put(request, response.clone());
            });
          }
          return response;
        });
      })
    );
    return;
  }

  e.respondWith(
    fetch(request)
      .then(function(response) {
        if (response && response.ok) {
          caches.open(CACHE).then(function(cache) {
            cache.put(request, response.clone());
          });
        }
        return response;
      })
      .catch(function() {
        return caches.match(request).then(function(cached) {
          if (cached) return cached;
          if (request.mode === 'navigate') {
            return caches.match('/index.html');
          }
          return undefined;
        });
      })
  );
});
