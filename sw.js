const scope = self.registration.scope;
const shellPrefix = 'sadaqah-shell-' + scope + '-';
const SW_VERSION = 'development-94';
const shell = shellPrefix + SW_VERSION;
const mediaPrefix = 'sadaqah-media-' + scope + '-';
const mediaCacheName = mediaPrefix + 'v1';

const assets = [
  ...[9, 12, 30, 31, 51, 53, 54, 76, 81, 92, 102, 103, 106, 109, 112, 113, 114, 118, 119, 121, 122, 123, 125, 133, 241, 288, 320, 332, 10912, 10924].map(id => `basmalas/${id}.wav`),
  './',
  'index.html',
  'app.js',
  'audio-player.js',
  'family-sync.js', 'family-ayah-timings.js', 'basmala.wav',
  'recitation-progress.js',
  'recitation-share.js',
  'ramadan-video.js',
  'ramadan-share.js',
  'data.js',
  'prayer.js',
  'extra-azkar.js',
  'offline-media.js',
  'season.js',
  'season-overrides.js',
  'nav.js',
  'icons.js',
  'quran-uthmani-tanzil-v1.1-marks.LICENSE.txt',
  'design-system.css',
  'style.css',
  'nav.css',
  'hero.css',
  'memorial.css',
  'media-cards.css',
  'player.css',
  'recitations.css',
  'ramadan-video.css',
  'offline-center.css',
  'feature-cards.css',
  'verse-section.css',
  'footer.css',
  'quran-index.css',
  'quran-reader.css',
  'update-toast.css',
  'home-verses.js',
  'hero-fallbacks.js',
  'app-icons.js',
  'app-update.js',
  'quran-index.js',
  'quran-reader.js',
  'quran-bookmarks.js',
  'quran-reciters.js',
  'quran-listening.js',
  'quran-timing.js',
  'quran-downloads.js', 'devotions.js', 'devotions.css', 'hisn.js', 'devotion-tracks.js', 'devotion-audio.js', 'tasbih.js', 'tasbih.css', 'prayer-alerts.js', 'adhan-fajr.mp3', 'adhan-regular.mp3', 'iftar.wav', 'eid-takbir.mp3', 'invocations.js',
  'manifest-builder.js',
  'install.js',
  'manifest-fallback.webmanifest',
  'icon.svg',
  'icon-180.png',
  'icon-192.png',
  'icon-512.png',
  'icon-classic-16.png',
  'icon-classic-32.png',
  'icon-classic-48.png',
  'icon-classic-180.png',
  'icon-classic-192.png',
  'icon-classic-512.png',
  'icon-classic-maskable-192.png',
  'icon-classic-maskable-512.png',
  'icon-ramadan-16.png',
  'icon-ramadan-32.png',
  'icon-ramadan-48.png',
  'icon-ramadan-180.png',
  'icon-ramadan-192.png',
  'icon-ramadan-512.png',
  'icon-ramadan-maskable-192.png',
  'icon-ramadan-maskable-512.png'
];

const mediaTypes = {
  'grandfather-ramadan.mp4': 'video/mp4',
  'grandfather-waqiah.m4a': 'audio/mp4',
  'grandfather-saffat.m4a': 'audio/mp4',
  'grandfather-recitation.mp3': 'audio/mpeg',
  'grandfather-dua.mp3': 'audio/mpeg',
  'grandfather-naml.mp3': 'audio/mpeg'
};

const knownShell = new Set(assets.map(path => new URL(path, scope).href));
const knownHeroImages = new Set([
  'hero-classic.webp',
  'hero-classic-mobile.webp',
  'hero-ramadan.webp',
  'hero-ramadan-mobile.webp',
  'hero-last-ten-nights.webp',
  'hero-last-ten-nights-mobile.webp',
  'hero-eid-al-fitr.webp',
  'hero-eid-al-fitr-mobile.webp',
  'recitations-card.webp',
  'ramadan-card.webp',
  'ramadan-video-poster.webp'
].map(path => new URL(path, scope).href));
const knownMedia = new Map(
  Object.entries(mediaTypes).map(([file, type]) => [new URL(file, scope).href, type])
);
const indexUrl = new URL('./', scope).href;
const manifestUrl = new URL('manifest.webmanifest', scope).href;
const manifestFallbackUrl = new URL('manifest-fallback.webmanifest', scope).href;

function parseByteRange(rangeHeader, totalSize) {
  if (typeof rangeHeader !== 'string' || !Number.isInteger(totalSize) || totalSize <= 0) return null;
  const match = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader.trim());
  if (!match) return null;
  const [, startStr, endStr] = match;
  if (!startStr && !endStr) return null;
  let start;
  let end;
  if (!startStr) {
    const suffix = Number(endStr);
    if (!Number.isInteger(suffix) || suffix <= 0) return null;
    start = Math.max(0, totalSize - suffix);
    end = totalSize - 1;
  } else {
    start = Number(startStr);
    end = endStr ? Math.min(Number(endStr), totalSize - 1) : totalSize - 1;
  }
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || start >= totalSize || end < start) {
    return null;
  }
  return { start, end };
}

async function serveCachedMedia(request, canonicalUrl, fallbackType, cacheName = mediaCacheName) {
  let cached = null;
  try {
    const cache = await caches.open(cacheName);
    cached = await cache.match(canonicalUrl, { ignoreVary: true });
  } catch {
    cached = null;
  }

  // The 1967 Fatiha carries an Info frame from a much longer source.
  // Only ignore that precise stale tag, never alter the stored MP3 or audio frames.
  if (canonicalUrl === 'https://cdn.mp3quran.net/audio/muhammad-minshawi/r4/001.mp3') {
    try {
      const original = cached || await fetch(canonicalUrl, { credentials: 'omit' });
      if (original.status === 200) {
        const bytes = new Uint8Array(await original.arrayBuffer());
        const stale = [73,110,102,111,0,0,0,15,0,1,33,84,2,138,255,64];
        if (bytes.length === 1232162 && stale.every((v, i) => bytes[25926 + i] === v)) {
          bytes.fill(0, 25926, 25930);
        }
        cached = new Response(bytes, { headers: { 'Content-Type': 'audio/mpeg' } });
      }
    } catch { cached = null; }
  }
  if (cached && cached.status === 200) {
    const contentType = cached.headers.get('Content-Type') || fallbackType || 'application/octet-stream';
    const blob = await cached.blob();
    const totalSize = blob.size;
    const isHead = request.method === 'HEAD';
    const rangeHeader = request.headers.get('Range');

    if (rangeHeader) {
      const range = parseByteRange(rangeHeader, totalSize);
      if (!range) {
        return new Response(null, {
          status: 416,
          statusText: 'Range Not Satisfiable',
          headers: {
            'Content-Range': `bytes */${totalSize}`,
            'Accept-Ranges': 'bytes'
          }
        });
      }
      const { start, end } = range;
      const chunkLength = end - start + 1;
      const body = isHead ? null : blob.slice(start, end + 1, contentType);
      return new Response(body, {
        status: 206,
        statusText: 'Partial Content',
        headers: {
          'Content-Type': contentType,
          'Content-Range': `bytes ${start}-${end}/${totalSize}`,
          'Content-Length': String(chunkLength),
          'Accept-Ranges': 'bytes',
          'Cache-Control': 'no-cache'
        }
      });
    }

    return new Response(isHead ? null : blob, {
      status: 200,
      statusText: 'OK',
      headers: {
        'Content-Type': contentType,
        'Content-Length': String(totalSize),
        'Accept-Ranges': 'bytes',
        'Cache-Control': 'no-cache'
      }
    });
  }

  try {
    return await fetch(request);
  } catch {
    return new Response('Offline media not downloaded', {
      status: 503,
      statusText: 'Service Unavailable',
      headers: { 'Content-Type': 'text/plain; charset=utf-8' }
    });
  }
}

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(shell)
      .then(cache => cache.addAll([...assets, ...knownHeroImages].map(url => new Request(url, { cache: 'reload' }))))
  );
});

self.addEventListener('message', event => {
  if (event.data?.type === 'SKIP_WAITING') {
    self.skipWaiting();
  } else if (event.data?.type === 'GET_VERSION' && event.ports && event.ports[0]) {
    event.ports[0].postMessage({ version: SW_VERSION });
  }
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter(key =>
          (key.startsWith(shellPrefix) && key !== shell) ||
          (key.startsWith(mediaPrefix) && key !== mediaCacheName)
        )
        .map(key => caches.delete(key))
    );
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const method = event.request.method;
  if (method !== 'GET' && method !== 'HEAD') return;

  const url = new URL(event.request.url);
  const canonicalUrl = url.origin + url.pathname;

  if (canonicalUrl.startsWith(scope + 'devotion-audio/') && /\.(mp3|wav)$/.test(url.pathname)) {
    event.respondWith(serveCachedMedia(event.request, canonicalUrl,
      url.pathname.endsWith('.wav') ? 'audio/wav' : 'audio/mpeg', 'devotions-v1-' + scope));
    return;
  }

  if (url.origin === 'https://cdn.mp3quran.net' && !url.search &&
      url.pathname.startsWith('/audio/') && url.pathname.endsWith('.mp3')) {
    event.respondWith(serveCachedMedia(event.request, canonicalUrl, 'audio/mpeg', 'quran-downloads-v1-' + scope));
    return;
  }

  if (canonicalUrl === scope + 'eid-takbir.mp3' || canonicalUrl === scope + 'iftar.wav' || canonicalUrl === scope + 'adhan-fajr.mp3' || canonicalUrl === scope + 'adhan-regular.mp3') {
    event.respondWith(serveCachedMedia(event.request, canonicalUrl, canonicalUrl.endsWith('.wav')?'audio/wav':'audio/mpeg', shell));
    return;
  }
  if (knownMedia.has(canonicalUrl)) {
    event.respondWith(serveCachedMedia(event.request, canonicalUrl, knownMedia.get(canonicalUrl)));
    return;
  }

  if (method !== 'GET') return;

  if (knownHeroImages.has(canonicalUrl)) {
    event.respondWith(
      caches.open(shell).then(async cache => {
        const hit = await cache.match(canonicalUrl);
        if (hit) return hit;
        const resp = await fetch(event.request);
        if (resp && resp.ok) await cache.put(canonicalUrl, resp.clone());
        return resp;
      })
    );
    return;
  }

  if (canonicalUrl === manifestUrl) {
    event.respondWith((async () => {
      const cache = await caches.open(shell);
      try {
        const resp = await fetch(new Request(canonicalUrl, { cache: 'no-cache' }));
        if (resp && resp.ok) {
          await cache.put(canonicalUrl, resp.clone());
          return resp;
        }
      } catch {
        // Offline: fall back to last cached seasonal manifest without clearing data.
      }
      return (await cache.match(canonicalUrl))
        || (await cache.match(manifestFallbackUrl))
        || new Response('Offline manifest unavailable', {
        status: 503,
        headers: { 'Content-Type': 'text/plain; charset=utf-8' }
      });
    })());
    return;
  }

  if (knownShell.has(canonicalUrl)) {
    if (event.request.cache === 'no-store' || url.searchParams.has('verify')) return;
    event.respondWith(
      caches.open(shell).then(async cache => (await cache.match(canonicalUrl)) || (await cache.match(event.request)) || fetch(event.request))
    );
    return;
  }

  if (event.request.mode === 'navigate' && url.origin === new URL(scope).origin) {
    event.respondWith(
      caches.open(shell).then(async cache => (await cache.match(indexUrl)) || fetch(event.request))
    );
  }
});

self.addEventListener('notificationclick', event => {
  if (event.notification.data?.route==='update') {
    event.notification.close();
    event.waitUntil((async()=>{
      const windows=await self.clients.matchAll({type:'window'});
      const win=windows.find(c=>c.url.startsWith(scope));
      if(!win)return self.clients.openWindow(scope);
      await win.focus();
      win.postMessage({type:'show-update'});
    })());
    return;
  }
  if (event.notification.data?.route !== 'prayer') return;
  event.notification.close();
  event.waitUntil((async()=>{
    const tabs=await self.clients.matchAll({type:'window'});
    const tab=tabs.find(client=>client.url.startsWith(scope));
    if (!tab) return self.clients.openWindow(scope+'#prayer');
    await tab.focus();
    tab.postMessage({type:'open-prayer'});
  })());
});
