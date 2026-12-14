/**
 * BoldUp Cifras V0.2.0 — Service Worker Offline-First com Atualização Segura
 * - Preserva IndexedDB e localStorage integralmente.
 * - Não mistura arquivos de versões diferentes (cache estático versionado).
 * - Aguarda confirmação do usuário (SKIP_WAITING) quando já existe versão ativa,
 *   evitando recarregar durante edição de cifra ou modo apresentação.
 */

const CACHE_NAME = 'boldup-cifras-v0.2.0-r1';

const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/styles.css',
  './js/app.js',
  './js/music.js',
  './js/chords.js',
  './js/storage.js',
  './js/seed.js',
  './js/icons.js',
  './js/audio.js',
  './js/theory.js',
  './js/rhythms.js',
  './js/export.js',
  './js/tools-ui.js',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS))
  );
  // Se não houver controller ativo (primeira instalação), ativa imediatamente.
  // Se já existir versão instalada (ex: V0.1.0), aguarda mensagem SKIP_WAITING.
  if (!self.registration.active) {
    self.skipWaiting();
  }
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  // Estratégia Cache-First para ativos versionados do app + Network-First para navegação,
  // evitando misturar arquivos entre versões e garantindo abertura imediata offline.
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request)
        .then((response) => {
          if (response && response.status === 200 && response.type === 'basic') {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', copy));
          }
          return response;
        })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  event.respondWith(
    caches.open(CACHE_NAME).then((cache) =>
      cache.match(event.request).then((cached) => {
        if (cached) return cached;
        return fetch(event.request)
          .then((response) => {
            if (response && response.status === 200 && response.type === 'basic') {
              cache.put(event.request, response.clone());
            }
            return response;
          })
          .catch(() => new Response('Offline', { status: 503, statusText: 'Offline' }));
      })
    )
  );
});
