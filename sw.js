/* ================================================
   BachelorPad — Service Worker
   ================================================ */

const CACHE_NAME = 'bachelorpad-v1';

// যেসব ফাইল offline এও কাজ করবে
const STATIC_ASSETS = [
  '/index.html',
  '/manifest.json',
  'https://fonts.googleapis.com/css2?family=Nunito:wght@400;500;600;700;800;900&family=Noto+Sans+Bengali:wght@400;500;600;700;800&display=swap',
  'https://www.gstatic.com/firebasejs/10.12.0/firebase-app-compat.js',
  'https://www.gstatic.com/firebasejs/10.12.0/firebase-auth-compat.js',
  'https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore-compat.js',
];

/* ── INSTALL: Static assets cache করা ── */
self.addEventListener('install', (e) => {
  console.log('[SW] Installing BachelorPad Service Worker...');
  e.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      console.log('[SW] Caching static assets');
      // External CDN গুলো fail করলে skip করব
      return Promise.allSettled(
        STATIC_ASSETS.map(url =>
          cache.add(url).catch(err => console.warn('[SW] Cache miss:', url, err))
        )
      );
    }).then(() => {
      console.log('[SW] Install complete');
      return self.skipWaiting(); // নতুন SW সাথে সাথে activate হবে
    })
  );
});

/* ── ACTIVATE: পুরনো cache মুছে ফেলা ── */
self.addEventListener('activate', (e) => {
  console.log('[SW] Activating...');
  e.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames
          .filter(name => name !== CACHE_NAME) // পুরনো cache
          .map(name => {
            console.log('[SW] Deleting old cache:', name);
            return caches.delete(name);
          })
      );
    }).then(() => {
      console.log('[SW] Activated');
      return self.clients.claim(); // সব tab এ নতুন SW নিয়ন্ত্রণ নেবে
    })
  );
});

/* ── FETCH: Network first, Cache fallback ── */
self.addEventListener('fetch', (e) => {
  const { request } = e;
  const url = new URL(request.url);

  // Firebase API calls cache করব না (real-time data)
  if (
    url.hostname.includes('firebaseio.com') ||
    url.hostname.includes('googleapis.com') ||
    url.hostname.includes('firestore.googleapis.com') ||
    url.hostname.includes('identitytoolkit') ||
    request.method !== 'GET'
  ) {
    return; // Browser default behavior
  }

  // Google Fonts — Cache first (rarely changes)
  if (url.hostname.includes('fonts.googleapis.com') || url.hostname.includes('fonts.gstatic.com')) {
    e.respondWith(
      caches.match(request).then(cached => {
        if (cached) return cached;
        return fetch(request).then(response => {
          const clone = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(request, clone));
          return response;
        });
      })
    );
    return;
  }

  // Firebase SDK CDN — Cache first
  if (url.hostname.includes('gstatic.com')) {
    e.respondWith(
      caches.match(request).then(cached => {
        if (cached) return cached;
        return fetch(request).then(response => {
          const clone = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(request, clone));
          return response;
        });
      })
    );
    return;
  }

  // HTML/JS/CSS — Network first, Cache fallback
  e.respondWith(
    fetch(request)
      .then(response => {
        // Successful response cache এ রাখব
        if (response && response.status === 200) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(request, clone));
        }
        return response;
      })
      .catch(() => {
        // Offline হলে cache থেকে দেখাব
        return caches.match(request).then(cached => {
          if (cached) return cached;
          // Cache এও নেই — offline page
          if (request.destination === 'document') {
            return caches.match('/index.html');
          }
        });
      })
  );
});

/* ── PUSH NOTIFICATION (ভবিষ্যতের জন্য) ── */
self.addEventListener('push', (e) => {
  const data = e.data?.json() || {};
  self.registration.showNotification(data.title || 'BachelorPad', {
    body: data.body || 'নতুন আপডেট আছে!',
    icon: 'https://img.icons8.com/color/192/home.png',
    badge: 'https://img.icons8.com/color/192/home.png',
  });
});
