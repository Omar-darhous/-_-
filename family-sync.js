import { FAMILY_AYAH_TIMINGS, validateFamilyAyahTimings } from './family-ayah-timings.js';
import { computeReaderBounds } from './quran-reader.js';

export function familyAyahStart(surah, ayah) {
  for (const entry of Object.values(FAMILY_AYAH_TIMINGS)) {
    if (entry.status !== 'verified') continue;
    const row = entry.ayahs.find(a => a.surah === surah && a.ayah === ayah);
    if (row?.status === 'verified' && validateFamilyAyahTimings(entry).ok) {
      return { file: entry.file, initialTime: row.intervals[0].startMs / 1000 };
    }
  }
  return null;
}

export function familyRangeEnd(file, surah, ayah) {
  const entry = Object.values(FAMILY_AYAH_TIMINGS).find(item => item.file === file);
  const row = entry?.ayahs.find(a => a.surah === surah && a.ayah === ayah);
  return row?.status === 'verified' ? row.intervals.at(-1).endMs / 1000 : null;
}

export function revealPlayingAyah(el) {
  if (!el?.isConnected || document.body.classList.contains('qr-sheet-open')) return;
  const rect = id => document.getElementById(id)?.getBoundingClientRect();
  const bounds = computeReaderBounds({
    viewportHeight: window.innerHeight, headerRect: rect('site-header'),
    playerRect: rect('player'), bottomNavRect: rect('mobile-bottom-nav')
  });
  const offset = followOffset(el.getBoundingClientRect(), bounds);
  if (Math.abs(offset) > 1) window.scrollBy({ top: offset, behavior: 'instant' });
}

export function followOffset(rect, bounds) {
  const top = bounds.topBound;
  const bottom = bounds.bottomBound - 12;
  if (bottom <= top || (rect.top >= top && rect.bottom <= bottom)) return 0;
  return rect.top - top - Math.max(0, (bottom - top - rect.height) / 2);
}

export function findActiveFamilyAyah(entry, timeMs) {
  if (!entry || !Array.isArray(entry.ayahs) || !Number.isFinite(timeMs) || timeMs < 0) return null;
  if (Array.isArray(entry.excludedRegions)) {
    for (const ex of entry.excludedRegions) {
      if (Number.isFinite(ex?.startMs) && Number.isFinite(ex?.endMs) && timeMs >= ex.startMs && timeMs < ex.endMs) {
        return null;
      }
    }
  }
  for (const row of entry.ayahs) {
    if (!row || !Array.isArray(row.intervals)) continue;
    for (const iv of row.intervals) {
      if (Number.isFinite(iv?.startMs) && Number.isFinite(iv?.endMs) && timeMs >= iv.startMs && timeMs < iv.endMs) {
        return { surah: row.surah, ayah: row.ayah };
      }
    }
  }
  return null;
}

function buildPassagePageIndexMap(quran, entry) {
  const passage = new Set(entry.ayahs.map(row => row.surah + ':' + row.ayah));
  const pages = new Map();
  for (const chapter of quran) {
    for (const verse of chapter.ayahs) {
      if (!passage.has(chapter.number + ':' + verse.numberInSurah)) continue;
      if (!pages.has(verse.page)) pages.set(verse.page, []);
      pages.get(verse.page).push(`${chapter.number}:${verse.numberInSurah}`);
    }
  }
  const map = new Map();
  let idx = 0;
  for (const keys of pages.values()) {
    for (const k of keys) map.set(k, idx);
    idx++;
  }
  return map;
}

export function initFamilySync(quran) {
  const passages = new Map();
  for (const [route, entry] of [
    [2, FAMILY_AYAH_TIMINGS['fatihah-baqarah']],
    [27, FAMILY_AYAH_TIMINGS.naml],
    [56, FAMILY_AYAH_TIMINGS.waqiah],
    [37, FAMILY_AYAH_TIMINGS['saffat-kawthar']]
  ]) {
    if (entry.status === 'verified' && validateFamilyAyahTimings(entry).ok) {
      passages.set(route, { route, entry, pages: buildPassagePageIndexMap(quran, entry) });
    }
  }
  const inQuran = () => location.hash.startsWith('#quran/');
  const followEnabled = () => inQuran()
    ? document.getElementById('qr-follow-pages')?.getAttribute('aria-pressed') === 'true'
    : autoFollow;
  const currentPassage = () => {
    if (inQuran()) {
      const audio = document.getElementById('audio');
      const src = audio?.currentSrc || audio?.getAttribute('src') || '';
      for (const passage of passages.values()) {
        const file = passage.entry.file;
        if ((src === file || src.endsWith('/' + file)) &&
            document.querySelector(`.qr-family-body [data-recording="${file}"]`)) return passage;
      }
      return;
    }
    const parts = location.hash.split('/');
    return parts[0] === '#recitations' ? passages.get(Number(parts[1])) : undefined;
  };
  let autoFollow = true;
  try { autoFollow = sessionStorage.getItem('family-autofollow') !== '0'; } catch {}
  let lastHighlightedKey = null;
  let owned = null;
  let frame = 0;
  let settle = 0;
  let rafId = null;


  const isFamilyReader = () => {
    return Boolean(currentPassage())
      && Boolean(document.querySelector('.qr-sheet.reader'))
      && (inQuran() || Boolean(document.querySelector('.qr-audio-controls[aria-label="تلاوة بصوت جدي"]')));
  };

  const isGrandfatherLoaded = () => {
    const audio = document.getElementById('audio');
    if (!audio) return false;
    const src = audio.currentSrc || audio.getAttribute('src') || '';
    const file = currentPassage()?.entry.file;
    return Boolean(file && (src === file || src.endsWith('/' + file)));
  };

  const cancelFollow = () => {
    cancelAnimationFrame(frame);
    clearTimeout(settle);
  };
  const align = () => {
    const el = owned?.el;
    if (!followEnabled() || !el?.isConnected || !isFamilyReader()) return;
    revealPlayingAyah(el);
  };
  const queueFollow = () => {
    cancelFollow();
    if (!followEnabled() || !owned) return;
    frame = requestAnimationFrame(() => {
      align();
      settle = setTimeout(align, 420);
    });
  };
  const clearHighlight = () => {
    cancelFollow();
    owned?.el.classList.remove('is-playing-ayah');
    owned?.sheet?.classList.remove('qr-has-playing-ayah');
    owned = null;
    lastHighlightedKey = null;
  };

  const ensureFollowButton = () => {
    if (inQuran() || !isFamilyReader()) return;
    const bar = document.querySelector('.qr-audio-controls');
    if (!bar || document.getElementById('family-sync-bar')) return;
    const wrap = document.createElement('div');
    wrap.id = 'family-sync-bar';
    wrap.className = 'qr-audio-group';
    wrap.innerHTML = `<button type="button" class="qr-btn qr-audio-ctrl" id="family-autofollow" aria-pressed="${String(autoFollow)}">متابعة الصفحات تلقائيًا</button>`;
    bar.appendChild(wrap);
    document.getElementById('family-autofollow')?.addEventListener('click', ev => {
      autoFollow = !autoFollow;
      try { sessionStorage.setItem('family-autofollow', autoFollow ? '1' : '0'); } catch {}
      ev.currentTarget.setAttribute('aria-pressed', String(autoFollow));
      if (autoFollow) {
        syncFamilyAyahHighlight();
        queueFollow();
      } else cancelFollow();
    });
  };

  const syncFamilyAyahHighlight = () => {
    ensureFollowButton();
    const audio = document.getElementById('audio');
    if (!audio || audio.readyState === 0 || !isFamilyReader() || !isGrandfatherLoaded() || audio.ended || (audio.paused && audio.currentTime === 0)) {
      if (owned) clearHighlight();
      return;
    }
    const { entry, route, pages: pageIndexMap } = currentPassage();
    const timeMs = Number.isFinite(audio.currentTime) ? audio.currentTime * 1000 : 0;
    const match = findActiveFamilyAyah(entry, timeMs);
    if (!match) {
      if (owned) clearHighlight();
      return;
    }

    const key = `${match.surah}:${match.ayah}`;
    const el = document.getElementById(`verse-${match.surah}-${match.ayah}`);
    if (!el) {
      if (owned) clearHighlight();
      if (followEnabled() && pageIndexMap.size > 0 && (!inQuran() || !audio.paused)) {
        const targetIdx = pageIndexMap.get(key);
        const targetHash = inQuran()
          ? `#quran/${match.surah}/${match.ayah}`
          : `#recitations/${route}/${targetIdx}`;
        if (Number.isInteger(targetIdx) && location.hash !== targetHash) {
          location.replace(targetHash);
        }
      }
      return;
    }

    if (inQuran() && document.getElementById('qr-mode-highlight')?.getAttribute('aria-pressed') !== 'true') {
      if (owned) clearHighlight();
      return;
    }
    if (owned?.el !== el || lastHighlightedKey !== key || !el.classList.contains('is-playing-ayah')) {
      clearHighlight();
      owned = { el, sheet: el.closest('.qr-sheet.reader') };
      el.classList.add('is-playing-ayah');
      owned.sheet?.classList.add('qr-has-playing-ayah');
      lastHighlightedKey = key;
      queueFollow();
    }
  };

  const stopLoop = () => {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  };

  const startLoop = () => {
    stopLoop();
    let lastSync = -Infinity;
    const tick = now => {
      // Keep short gaps visible without scanning the reader on every display frame.
      if (now - lastSync < 32) {
        rafId = requestAnimationFrame(tick);
        return;
      }
      lastSync = now;
      const audio = document.getElementById('audio');
      if (!audio || audio.paused || audio.ended || !isGrandfatherLoaded()) {
        rafId = null;
        return;
      }
      syncFamilyAyahHighlight();
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
  };

  const attachAudioListeners = () => {
    const audio = document.getElementById('audio');
    if (!audio || audio.dataset.familySyncBound) return;
    audio.dataset.familySyncBound = '1';
    ['timeupdate', 'seeked', 'loadedmetadata', 'durationchange', 'ratechange', 'pause', 'ended', 'emptied'].forEach(ev => {
      audio.addEventListener(ev, () => {
        if (ev === 'pause' || ev === 'ended' || ev === 'emptied') stopLoop();
        syncFamilyAyahHighlight();
      });
    });
    ['play', 'playing'].forEach(ev => {
      audio.addEventListener(ev, () => {
        syncFamilyAyahHighlight();
        startLoop();
      });
    });
  };

  const mainEl = document.getElementById('main');
  if (mainEl) {
    new MutationObserver(() => {
      attachAudioListeners();
      syncFamilyAyahHighlight();
    }).observe(mainEl, { childList: true });
  }
  window.addEventListener('hashchange', syncFamilyAyahHighlight);
  window.addEventListener('click', event => {
    if (inQuran() && event.target.closest?.('#qr-mode-highlight, #qr-follow-pages')) {
      syncFamilyAyahHighlight();
      queueFollow();
    }
  });
  window.addEventListener('resize', queueFollow);
  const layoutObserver = new ResizeObserver(queueFollow);
  for (const id of ['site-header', 'player', 'mobile-bottom-nav', 'main']) {
    const el = document.getElementById(id);
    if (el) layoutObserver.observe(el);
  }

  attachAudioListeners();
  syncFamilyAyahHighlight();
}
