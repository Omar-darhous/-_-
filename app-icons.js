export const ICON_VERSION = '2';

export function iconVariantForSeason(season = document.documentElement.dataset.season) {
  return season === 'ramadan' || season === 'last-ten-nights' ? 'ramadan' : 'classic';
}

export function iconUrl(variant, size, { maskable = false } = {}) {
  const name = maskable
    ? `icon-${variant}-maskable-${size}.png`
    : `icon-${variant}-${size}.png`;
  return `./${name}?v=${ICON_VERSION}`;
}

function upsertLink({ rel, sizes, type, href }) {
  if (typeof document === 'undefined' || !document.head) return null;
  const selector = sizes
    ? `link[rel="${rel}"][sizes="${sizes}"]`
    : `link[rel="${rel}"]:not([sizes])`;
  let el = document.head.querySelector(selector);
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', rel);
    if (sizes) el.setAttribute('sizes', sizes);
    document.head.appendChild(el);
  }
  if (type) el.setAttribute('type', type);
  if (el.getAttribute('href') !== href) el.setAttribute('href', href);
  return el;
}

export function syncSeasonalIcons(season = document.documentElement.dataset.season) {
  if (typeof document === 'undefined' || !document.head) return iconVariantForSeason(season);
  const variant = iconVariantForSeason(season);

  // Update browser tab icons (16, 32, 48) and generic fallback icon
  upsertLink({ rel: 'icon', sizes: '16x16', type: 'image/png', href: iconUrl(variant, 16) });
  upsertLink({ rel: 'icon', sizes: '32x32', type: 'image/png', href: iconUrl(variant, 32) });
  upsertLink({ rel: 'icon', sizes: '48x48', type: 'image/png', href: iconUrl(variant, 48) });
  upsertLink({ rel: 'icon', type: 'image/png', href: iconUrl(variant, 32) });

  // Update iOS apple-touch-icon (180x180)
  upsertLink({ rel: 'apple-touch-icon', sizes: '180x180', href: iconUrl(variant, 180) });

  // Never mutate manifest.webmanifest href/id/scope/start_url so installed app identity stays stable
  document.documentElement.dataset.iconVariant = variant;
  return variant;
}

let iconObserver = null;

export function initSeasonalIcons() {
  syncSeasonalIcons();
  if (typeof MutationObserver !== 'undefined' && typeof document !== 'undefined' && !iconObserver) {
    iconObserver = new MutationObserver(() => syncSeasonalIcons());
    iconObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-season']
    });
  }
}
