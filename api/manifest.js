import { buildSeasonalManifest } from '../manifest-builder.js';

export default function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    return res.status(405).end('Method not allowed');
  }
  // Ignore all query parameters so local previews (?season=...) cannot affect production identity or cache.
  const { json, maxAgeSec } = buildSeasonalManifest(Date.now());
  res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
  res.setHeader('Cache-Control', `public, max-age=${maxAgeSec}, s-maxage=${maxAgeSec}, must-revalidate`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (req.method === 'HEAD') {
    res.setHeader('Content-Length', String(Buffer.byteLength(json, 'utf8')));
    return res.status(200).end();
  }
  return res.status(200).send(json);
}
