import { audioSizes } from './devotion-tracks.js';
const devotionFiles = Object.keys(audioSizes).map(file => 'devotion-audio/' + file);
import http from 'node:http';
import {createReadStream} from 'node:fs';
import {stat, readFile} from 'node:fs/promises';
import path from 'node:path';
import {parseByteRange} from './offline-media.js';
import {buildSeasonalManifest} from './manifest-builder.js';
import { QURAN_RECITERS } from './quran-reciters.js';

const root = process.env.SERVE_DIR ? path.resolve(process.cwd(), process.env.SERVE_DIR) : process.cwd();
const allowed = new Set([
  'ibtihal-tobar.mp3','ibtihal-ramadan.mp3','ibtihal-qadr.mp3','ibtihal-husseini.mp3','ibtihal-toukhi.mp3','ibtihal-basatini.mp3','dua-budair.mp3','dua-huthaify.mp3','dua-sudais.mp3',
  ...devotionFiles,
  'quran-downloads.js', 'devotions.js', 'devotions.css', 'hisn.js', 'devotion-tracks.js', 'devotion-audio.js', 'tasbih.js', 'tasbih.css', 'prayer-alerts.js', 'adhan-fajr.mp3', 'adhan-regular.mp3', 'iftar.wav', 'eid-takbir.mp3', 'invocations.js',
  ...QURAN_RECITERS.flatMap(r => r.recordings.map(rec => `basmalas/${rec.id}.wav`)),
  'family-sync.js', 'family-ayah-timings.js', 'basmala.wav',
  'grandfather-waqiah.m4a',
  'grandfather-saffat.m4a',
  'grandfather-ramadan.mp4',
  'grandfather-recitation.mp3',
  'grandfather-dua.mp3',
  'grandfather-naml.mp3',
  'index.html',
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
  'manifest-builder.js',
  'manifest-fallback.webmanifest',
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
  'icon-ramadan-maskable-512.png',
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
  'ramadan-video-poster.webp',
  'app.js',
  'audio-player.js',
  'recitation-progress.js',
  'recitation-share.js',
  'ramadan-video.js',
  'ramadan-share.js',
  'data.js',
  'icon.svg',
  'icons.js',
  'prayer.js',
  'extra-azkar.js',
  'offline-media.js',
  'season.js',
  'season-overrides.js',
  'nav.js',
  'quran-uthmani-tanzil-v1.1-marks.json',
  'quran-uthmani-tanzil-v1.1-marks.LICENSE.txt',
  'install.js',
  'sw.js',
  'manifest.webmanifest',
  'icon-180.png',
  'icon-192.png',
  'icon-512.png'
]);
const devOnlyAllowed = new Set([
  'dev-tools/timing-editor.html',
  'dev-tools/timing-editor.js',
  'dev-tools/timing-editor.css',
]);
const types = {
  '.m4a': 'audio/mp4',
  '.mp4': 'video/mp4',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8'
};

export function createAppServer(baseDir = root, { nowProvider = () => Date.now() } = {}) {
  return http.createServer(async (req, res) => {
    try {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.writeHead(405);
        return res.end('Method not allowed');
      }
      const reqUrl = new URL(req.url, 'http://localhost');
      const pathname = decodeURIComponent(reqUrl.pathname);
      // Dynamically serve seasonal manifest ignoring query params so previews never affect manifest identity.
      if (pathname === '/manifest.webmanifest') {
        const { json, maxAgeSec } = buildSeasonalManifest(nowProvider());
        const bytes = Buffer.from(json, 'utf8');
        res.writeHead(200, {
          'Content-Type': 'application/manifest+json; charset=utf-8',
          'Cache-Control': `public, max-age=${maxAgeSec}, s-maxage=${maxAgeSec}, must-revalidate`,
          'Content-Length': String(bytes.length),
          'X-Content-Type-Options': 'nosniff'
        });
        if (req.method === 'HEAD') return res.end();
        return res.end(bytes);
      }
      // Serve manifest-fallback.webmanifest in both dist/ and dev (repo root has manifest.webmanifest).
      if (pathname === '/manifest-fallback.webmanifest') {
        let fbFile = path.resolve(baseDir, 'manifest-fallback.webmanifest');
        try {
          await stat(fbFile);
        } catch {
          fbFile = path.resolve(baseDir, 'manifest.webmanifest');
        }
        const info = await stat(fbFile);
        res.writeHead(200, {
          'Content-Type': 'application/manifest+json; charset=utf-8',
          'Content-Length': String(info.size),
          'Accept-Ranges': 'bytes'
        });
        if (req.method === 'HEAD') return res.end();
        return createReadStream(fbFile).pipe(res);
      }
      const file = path.resolve(baseDir, '.' + (pathname === '/' ? '/index.html' : pathname));
      const rel = path.relative(baseDir, file).replace(/\\/g, '/');
      const isDevRoot = path.resolve(baseDir) === path.resolve(process.cwd()) && !process.env.SERVE_DIR;
      if (!file.startsWith(baseDir + path.sep) || (!allowed.has(rel) && !(isDevRoot && devOnlyAllowed.has(rel)))) {
        res.writeHead(404);
        return res.end('Not found');
      }
      const info = await stat(file);
      const contentType = types[path.extname(file)] || 'application/octet-stream';
      const rangeHeader = req.headers.range;
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Content-Type', contentType);
      if (path.basename(file) === 'sw.js') {
        res.setHeader('Cache-Control', 'no-cache, must-revalidate');
      }

      if (rangeHeader) {
        const range = parseByteRange(rangeHeader, info.size);
        if (!range) {
          res.writeHead(416, { 'Content-Range': `bytes */${info.size}` });
          return res.end();
        }
        const { start, end } = range;
        res.writeHead(206, {
          'Content-Range': `bytes ${start}-${end}/${info.size}`,
          'Content-Length': String(end - start + 1)
        });
        if (req.method === 'HEAD') return res.end();
        return createReadStream(file, { start, end }).pipe(res);
      }

      res.writeHead(200, { 'Content-Length': String(info.size) });
      if (req.method === 'HEAD') return res.end();
      createReadStream(file).pipe(res);
    } catch {
      res.writeHead(404);
      res.end('Not found');
    }
  });
}

if (import.meta.url === new URL(`file:///${process.argv[1].replace(/\\/g, '/')}`).href) {
  const port = Number(process.env.PORT || 5173);
  createAppServer().listen(port, '127.0.0.1', () => console.log('Sadaqah Jariyah: http://localhost:' + port));
}
