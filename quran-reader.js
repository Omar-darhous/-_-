export function splitAyahTail(text) {
  const str = String(text ?? '');
  const trimmedEnd = str.replace(/\s+$/, '');
  const lastSpace = trimmedEnd.lastIndexOf(' ');
  if (lastSpace <= 0) {
    return { head: '', tail: trimmedEnd };
  }
  return {
    head: trimmedEnd.slice(0, lastSpace),
    tail: trimmedEnd.slice(lastSpace + 1)
  };
}

export function computeReaderBounds({ viewportHeight, headerRect, playerRect, bottomNavRect }) {
  const vh = Number.isFinite(viewportHeight) && viewportHeight > 0 ? viewportHeight : 800;
  const topBound = (headerRect && headerRect.height > 0 ? headerRect.bottom : 0) + 12;
  let bottomBound = vh;
  if (playerRect && playerRect.height > 0 && playerRect.top < bottomBound) {
    bottomBound = playerRect.top;
  }
  if (bottomNavRect && bottomNavRect.height > 0 && bottomNavRect.top < bottomBound) {
    bottomBound = bottomNavRect.top;
  }
  const floatBottom = Math.max(16, Math.round(vh - bottomBound + 12));
  return { topBound, bottomBound, floatBottom };
}

export function pickFirstVisibleAyah(items, topBound, bottomBound) {
  if (!Array.isArray(items) || !items.length) return null;
  let fallback = null;
  for (const item of items) {
    const { surah, ayah, top, bottom, height } = item;
    if (!(bottom > topBound && top < bottomBound)) continue;
    if (!fallback) fallback = { surah, ayah };
    const visibleHeight = Math.min(bottom, bottomBound) - Math.max(top, topBound);
    const minMeaningful = Math.min(20, Math.max(8, (height || bottom - top) * 0.45));
    if (visibleHeight >= minMeaningful) {
      return { surah, ayah };
    }
  }
  return fallback;
}
