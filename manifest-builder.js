import { getSeasonalState } from './season.js';
import { ICON_VERSION, iconVariantForSeason } from './app-icons.js';

export const MANIFEST_BASE = Object.freeze({
  id: './',
  name: 'صدقة جارية',
  short_name: 'صدقة جارية',
  lang: 'ar',
  dir: 'rtl',
  start_url: './',
  scope: './',
  display: 'standalone',
  theme_color: '#123e35',
  background_color: '#f7f8f4'
});

export function buildManifestIcons(variant) {
  const safeVariant = variant === 'ramadan' ? 'ramadan' : 'classic';
  return [
    { src: `icon-${safeVariant}-192.png?v=${ICON_VERSION}`, sizes: '192x192', type: 'image/png', purpose: 'any' },
    { src: `icon-${safeVariant}-512.png?v=${ICON_VERSION}`, sizes: '512x512', type: 'image/png', purpose: 'any' },
    { src: `icon-${safeVariant}-maskable-192.png?v=${ICON_VERSION}`, sizes: '192x192', type: 'image/png', purpose: 'maskable' },
    { src: `icon-${safeVariant}-maskable-512.png?v=${ICON_VERSION}`, sizes: '512x512', type: 'image/png', purpose: 'maskable' }
  ];
}

export function computeManifestMaxAgeSec(state, nowMs = Date.now()) {
  const DEFAULT_MAX_AGE = 300;
  const MIN_MAX_AGE = 60;
  const nextBoundary = state?.nextBoundaryMs;
  if (!Number.isFinite(nextBoundary) || nextBoundary <= nowMs) return DEFAULT_MAX_AGE;
  const secUntilBoundary = Math.floor((nextBoundary - nowMs) / 1000);
  return Math.max(MIN_MAX_AGE, Math.min(DEFAULT_MAX_AGE, secUntilBoundary));
}

export function buildSeasonalManifest(nowMs = Date.now(), { overrides } = {}) {
  const safeNow = Number.isFinite(nowMs) ? nowMs : Date.now();
  // Intentionally never pass previewSeason so installed manifest identity stays isolated from previews.
  const state = getSeasonalState(safeNow, overrides ? { overrides } : {});
  const variant = iconVariantForSeason(state.season);
  const manifest = {
    ...MANIFEST_BASE,
    icons: buildManifestIcons(variant)
  };
  return {
    season: state.season,
    variant,
    maxAgeSec: computeManifestMaxAgeSec(state, safeNow),
    manifest,
    json: JSON.stringify(manifest, null, 2) + '\n'
  };
}
