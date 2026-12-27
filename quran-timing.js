export const AYAH_HIGHLIGHT_KEY = 'quran-ayah-highlight-v1';

// Precisely verified on original MP3Quran audio via speech-envelope + API comparison:
// Leave the opening invocation unhighlighted when the source includes it in ayah 1.
// Subsequent ayahs are never shifted.
export const VERIFIED_OPENING_STARTS = Object.freeze({
  '113:1': 12020, '10924:1': 6700, '119:1': 11180, '10912:1': 9740,
  '103:1': 7760, '133:1': 7780, '109:1': 8220, '241:1': 11420,
  '288:1': 6420, '123:1': 6330, '320:1': 4180, '30:1': 3840,
  '54:1': 3680, '31:1': 2900, '51:1': 9160, '53:1': 5260,
  '112:1': 7720, '9:1': 5880, '106:1': 6260, '332:1': 9620,
  '118:1': 6500, // Husary Murattal S1: Isti'adhah 700..5350ms, Bismillah (ayah 1) starts at 6500ms
  '123:9': 7950  // Alafasy Murattal S9: Isti'adhah 1150..7400ms, Bara'ah (ayah 1) starts at 7950ms
});

const TRANSIENT_HTTP_STATUSES = new Set([408, 429]);
const DEFAULT_BACKOFF_MS = [1500, 4000];

const timingCache = new Map();
const inflightRequests = new Map();
const retryState = new Map();

function safeStorage(storage) {
  if (storage) return storage;
  try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch { return null; }
}

export function loadAyahHighlightEnabled(storage = null) {
  const st = safeStorage(storage);
  if (!st) return true;
  try {
    const raw = st.getItem(AYAH_HIGHLIGHT_KEY);
    if (raw === 'false') return false;
    return true;
  } catch {
    return true;
  }
}

export function saveAyahHighlightEnabled(enabled, storage = null) {
  const st = safeStorage(storage);
  if (!st) return false;
  try {
    st.setItem(AYAH_HIGHLIGHT_KEY, enabled ? 'true' : 'false');
    return true;
  } catch {
    return false;
  }
}

export function isTimingPlausibleForDuration(timings, audioDurationMs) {
  if (!Array.isArray(timings) || !timings.length) return false;
  if (!Number.isFinite(audioDurationMs) || audioDurationMs <= 0) return true;
  const lastEnd = timings[timings.length - 1].endTime;
  if (lastEnd > audioDurationMs + 2500) return false;
  if (audioDurationMs > 20000 && lastEnd < audioDurationMs * 0.35) return false;
  return true;
}

export function validateSurahTimings(rawRows, expectedAyahCount, audioDurationMs = null, openingStartMs = 0) {
  if (!Array.isArray(rawRows) || !Number.isInteger(expectedAyahCount) || expectedAyahCount < 1) {
    return null;
  }
  const filtered = [];
  for (const row of rawRows) {
    if (!row || typeof row !== 'object') return null;
    const ayah = row.ayah;
    if (typeof ayah !== 'number' || !Number.isInteger(ayah) || ayah < 0) return null;
    if (ayah === 0) continue; // Ignore Bismillah / Isti'adhah row 0
    const startTime = row.start_time;
    const endTime = row.end_time;
    if (typeof startTime !== 'number' || !Number.isFinite(startTime) || startTime < 0) return null;
    if (typeof endTime !== 'number' || !Number.isFinite(endTime) || endTime <= startTime) return null;
    filtered.push({ ayah, startTime, endTime });
  }
  if (filtered.length !== expectedAyahCount) return null;
  for (let i = 0; i < filtered.length; i++) {
    if (filtered[i].ayah !== i + 1) return null;
    if (i > 0 && filtered[i].startTime < filtered[i - 1].endTime) return null;
  }
  if (openingStartMs > 0 && filtered[0].startTime < openingStartMs && openingStartMs < filtered[0].endTime) {
    filtered[0].startTime = openingStartMs;
  }
  if (!isTimingPlausibleForDuration(filtered, audioDurationMs)) return null;
  return Object.freeze(filtered.map(item => Object.freeze(item)));
}

export function findActiveAyahAtTime(timings, timeMs) {
  if (!Array.isArray(timings) || !timings.length) return null;
  if (!Number.isFinite(timeMs) || timeMs < 0) return null;
  let lo = 0;
  let hi = timings.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const item = timings[mid];
    if (timeMs < item.startTime) {
      hi = mid - 1;
    } else if (timeMs >= item.endTime) {
      lo = mid + 1;
    } else {
      return item.ayah;
    }
  }
  return null;
}

export function isTransientHttpStatus(status) {
  return TRANSIENT_HTTP_STATUSES.has(status) || (status >= 500 && status <= 599);
}

export function canAttemptTimingFetch(recordingId, surah, now = Date.now(), maxRetries = DEFAULT_BACKOFF_MS.length) {
  const key = `${recordingId}:${Number(surah)}`;
  if (timingCache.has(key) || inflightRequests.has(key)) return false;
  const st = retryState.get(key);
  if (!st) return true;
  if (st.attempts > maxRetries) return false;
  return now >= st.nextRetryAt;
}

export function getTimingRetryDelayMs(recordingId, surah, now = Date.now(), maxRetries = DEFAULT_BACKOFF_MS.length) {
  const key = `${recordingId}:${Number(surah)}`;
  if (timingCache.has(key) || inflightRequests.has(key)) return null;
  const st = retryState.get(key);
  if (!st) return 0;
  if (st.attempts > maxRetries) return null;
  return Math.max(0, st.nextRetryAt - now);
}

export function resetTransientTimingRetries() {
  retryState.clear();
}

export function getCachedSurahTimings(recordingId, surah, audioDurationMs = null) {
  const key = `${recordingId}:${Number(surah)}`;
  if (!timingCache.has(key)) return undefined; // undefined = not yet fetched; null = permanently invalid/unavailable
  const cached = timingCache.get(key);
  if (!cached) return null;
  return isTimingPlausibleForDuration(cached, audioDurationMs) ? cached : null;
}

export const reciterCacheName = 'quran-downloads-v1-' + new URL('./', import.meta.url).href;
export const timingUrl = (recordingId, surah) =>
  `https://www.mp3quran.net/api/v3/ayat_timing?surah=${surah}&read=${encodeURIComponent(recordingId)}`;

export async function fetchSurahTimings(
  recordingId,
  surah,
  expectedAyahCount,
  {
    fetchImpl = globalThis.fetch,
    retryMissing = false,
    audioDurationMs = null,
    backoffMs = DEFAULT_BACKOFF_MS,
    nowFn = Date.now
  } = {}
) {
  const s = Number(surah);
  if (!recordingId || !Number.isInteger(s) || s < 1 || s > 114) return null;
  const key = `${recordingId}:${s}`;
  if (retryMissing && !timingCache.get(key)) {
    timingCache.delete(key);
    retryState.delete(key);
  }
  if (timingCache.has(key)) {
    const cached = timingCache.get(key);
    return cached && isTimingPlausibleForDuration(cached, audioDurationMs) ? cached : null;
  }
  if (inflightRequests.has(key)) {
    const res = await inflightRequests.get(key);
    return res && isTimingPlausibleForDuration(res, audioDurationMs) ? res : null;
  }
  const maxRetries = Array.isArray(backoffMs) ? backoffMs.length : 0;
  const curState = retryState.get(key);
  if (curState) {
    if (curState.attempts > maxRetries || nowFn() < curState.nextRetryAt) {
      return null;
    }
  }
  if (typeof fetchImpl !== 'function') return null;

  const url = timingUrl(recordingId, s);
  const openingStartMs = VERIFIED_OPENING_STARTS[key] || 0;
  const promise = (async () => {
    try {
      let saved;
      if (typeof caches !== 'undefined' && fetchImpl === globalThis.fetch) {
        try { saved = await (await caches.open(reciterCacheName)).match(url); } catch {}
      }
      const resp = saved || await fetchImpl(url, { signal: AbortSignal.timeout(15000) });
      if (!resp) {
        const attempts = (retryState.get(key)?.attempts || 0) + 1;
        const delay = backoffMs[Math.min(attempts - 1, Math.max(0, maxRetries - 1))] ?? 4000;
        retryState.set(key, { attempts, nextRetryAt: nowFn() + delay });
        return null;
      }
      if (!resp.ok) {
        if (isTransientHttpStatus(resp.status)) {
          const attempts = (retryState.get(key)?.attempts || 0) + 1;
          const delay = backoffMs[Math.min(attempts - 1, Math.max(0, maxRetries - 1))] ?? 4000;
          retryState.set(key, { attempts, nextRetryAt: nowFn() + delay });
        } else {
          retryState.delete(key);
          timingCache.set(key, null);
        }
        return null;
      }
      const data = await resp.json();
      const validated = validateSurahTimings(data, expectedAyahCount, null, openingStartMs);
      retryState.delete(key);
      timingCache.set(key, validated);
      return validated;
    } catch {
      const attempts = (retryState.get(key)?.attempts || 0) + 1;
      const delay = backoffMs[Math.min(attempts - 1, Math.max(0, maxRetries - 1))] ?? 4000;
      retryState.set(key, { attempts, nextRetryAt: nowFn() + delay });
      return null;
    } finally {
      inflightRequests.delete(key);
    }
  })();

  inflightRequests.set(key, promise);
  const res = await promise;
  return res && isTimingPlausibleForDuration(res, audioDurationMs) ? res : null;
}

export function clearTimingCacheForTesting() {
  timingCache.clear();
  inflightRequests.clear();
  retryState.clear();
}

export function getExpectedAyahCount(surahNumber, dataset = null) {
  const ch = Array.isArray(dataset) ? dataset[Number(surahNumber) - 1] : null;
  return ch?.ayahs?.length || 0;
}
