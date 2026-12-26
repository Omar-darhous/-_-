import { QURAN_RECITERS, isSurahAvailableInRecording } from './quran-reciters.js';

export const QURAN_PROGRESS_KEY = 'quran-listening-progress-v1';
export const QURAN_PLAYBACK_MODE_KEY = 'quran-listening-mode-v1';
export const QURAN_PLAYBACK_MODES = Object.freeze(['normal', 'repeat', 'continuous']);
export const QURAN_MIN_RESUME_SEC = 5;

function safeStorage(storage) {
  if (storage) return storage;
  try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch { return null; }
}

export function makeQuranProgressKey(reciterId, recordingId, surah) {
  return `${reciterId}:${recordingId}:${Number(surah)}`;
}

export function parseQuranAudioSource(source) {
  if (typeof source !== 'string' || !source) return null;
  for (const reciter of QURAN_RECITERS) {
    for (const recording of reciter.recordings) {
      if (source.startsWith(recording.server)) {
        const tail = source.slice(recording.server.length);
        const m = /^(\d{3})\.mp3$/.exec(tail);
        if (!m) continue;
        const surah = Number(m[1]);
        if (isSurahAvailableInRecording(recording, surah)) {
          return { reciter, recording, surah };
        }
      }
    }
  }
  return null;
}

export function validateQuranProgressEntry(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const reciterId = typeof raw.reciterId === 'string' ? raw.reciterId.trim() : '';
  const recordingId = typeof raw.recordingId === 'string' ? raw.recordingId.trim() : '';
  if (!reciterId || !recordingId) return null;
  if (typeof raw.surah !== 'number' || !Number.isInteger(raw.surah) || raw.surah < 1 || raw.surah > 114) return null;
  if (typeof raw.currentTime !== 'number' || !Number.isFinite(raw.currentTime) || raw.currentTime < 0) return null;
  if (typeof raw.duration !== 'number' || !Number.isFinite(raw.duration) || raw.duration < 0) return null;
  if (typeof raw.updatedAt !== 'number' || !Number.isFinite(raw.updatedAt) || raw.updatedAt < 0) return null;
  if (raw.completed !== undefined && typeof raw.completed !== 'boolean') return null;
  if (raw.everCompleted !== undefined && typeof raw.everCompleted !== 'boolean') return null;
  const surah = raw.surah;
  const currentTime = raw.currentTime;
  const duration = raw.duration;
  const updatedAt = raw.updatedAt;
  const completed = raw.completed === true;
  const reciter = QURAN_RECITERS.find(r => r.id === reciterId);
  const recording = reciter?.recordings.find(rec => rec.id === recordingId);
  if (!reciter || !recording || !isSurahAvailableInRecording(recording, surah)) return null;

  const clampedTime = duration > 0 ? Math.min(currentTime, duration) : currentTime;
  const entry = {
    reciterId,
    recordingId,
    surah,
    currentTime: Math.round(clampedTime * 100) / 100,
    duration: Math.round(duration * 100) / 100,
    updatedAt: Math.floor(updatedAt),
    completed
  };
  if (raw.everCompleted === true || completed) entry.everCompleted = true;
  return entry;
}

export function loadQuranProgressState(storage = null) {
  const st = safeStorage(storage);
  if (!st) return { map: {}, error: 'التخزين المحلي غير متاح.' };
  let raw = null;
  try {
    raw = st.getItem(QURAN_PROGRESS_KEY);
  } catch {
    return { map: {}, error: 'تعذّر قراءة سجل الاستماع المحفوظ.' };
  }
  if (raw === null || raw === '') return { map: {}, error: '' };
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { map: {}, error: 'سجل الاستماع المحفوظ تالف؛ تم إيقاف التعديل لحماية بياناتك.' };
    }
    const out = {};
    let hasCorrupt = false;
    for (const [k, v] of Object.entries(parsed)) {
      const valid = validateQuranProgressEntry(v);
      if (!valid) {
        hasCorrupt = true;
        continue;
      }
      const expectedKey = makeQuranProgressKey(valid.reciterId, valid.recordingId, valid.surah);
      if (k !== expectedKey) {
        hasCorrupt = true;
        continue;
      }
      out[expectedKey] = valid;
    }
    return {
      map: out,
      error: hasCorrupt ? 'بعض بيانات سجل الاستماع المحفوظة غير صالحة؛ تم إيقاف التعديل لحماية بياناتك.' : ''
    };
  } catch {
    return { map: {}, error: 'سجل الاستماع المحفوظ تالف؛ تم إيقاف التعديل لحماية بياناتك.' };
  }
}

export function loadQuranProgressMap(storage = null) {
  return loadQuranProgressState(storage).map;
}

export function saveQuranProgressMap(map, storage = null) {
  const st = safeStorage(storage);
  if (!st || !map || typeof map !== 'object') return false;
  try {
    const clean = {};
    for (const entry of Object.values(map)) {
      const valid = validateQuranProgressEntry(entry);
      if (valid) clean[makeQuranProgressKey(valid.reciterId, valid.recordingId, valid.surah)] = valid;
    }
    st.setItem(QURAN_PROGRESS_KEY, JSON.stringify(clean));
    return true;
  } catch {
    return false;
  }
}

export function isQuranResumable(entry) {
  if (!entry || entry.completed) return false;
  if (!Number.isFinite(entry.currentTime) || entry.currentTime < QURAN_MIN_RESUME_SEC) return false;
  if (entry.duration > 0 && entry.currentTime >= entry.duration - 1) return false;
  return true;
}

export function recordQuranProgress(map, { reciterId, recordingId, surah, currentTime, duration, completed, updatedAt }, storage = null) {
  const fallback = map && typeof map === 'object' ? { ...map } : {};
  const st = safeStorage(storage);
  if (!st) {
    return { ok: false, blocked: true, map: fallback, entry: null, error: 'التخزين المحلي غير متاح.' };
  }
  const fresh = loadQuranProgressState(st);
  if (fresh.error) {
    return { ok: false, blocked: true, map: fallback, entry: null, error: fresh.error };
  }
  const merged = { ...fresh.map };
  const key = makeQuranProgressKey(reciterId, recordingId, surah);
  const prev = merged[key] || fallback[key];
  const eventUpdatedAt = Number.isFinite(Number(updatedAt)) && Number(updatedAt) > 0
    ? Math.floor(Number(updatedAt))
    : Date.now();
  if (merged[key] && merged[key].updatedAt > eventUpdatedAt) {
    return { ok: true, blocked: false, stale: true, map: merged, entry: merged[key], error: '' };
  }
  const safeDur = Number.isFinite(duration) && duration > 0 ? duration : (prev?.duration || 0);
  const nextEntry = validateQuranProgressEntry({
    reciterId,
    recordingId,
    surah,
    currentTime: completed ? safeDur : currentTime,
    duration: safeDur,
    updatedAt: eventUpdatedAt,
    completed: Boolean(completed),
    everCompleted: Boolean(prev?.everCompleted || completed)
  });
  if (!nextEntry) return { ok: false, blocked: false, map: merged, entry: null, error: '' };
  merged[key] = nextEntry;
  const ok = saveQuranProgressMap(merged, st);
  return { ok, blocked: false, map: ok ? merged : fresh.map, entry: nextEntry, error: ok ? '' : 'تعذّر حفظ تقدم الاستماع.' };
}

let quranProgressMemoryLock = Promise.resolve();

export function withQuranProgressLock(fn) {
  if (typeof navigator !== 'undefined' && typeof navigator?.locks?.request === 'function') {
    return navigator.locks.request('sadaqah-quran-listening-progress-v1', () => fn());
  }
  const run = quranProgressMemoryLock.then(() => fn());
  quranProgressMemoryLock = run.catch(() => {});
  return run;
}

export function recordQuranProgressLocked(mapOrGetter, payload, storage = null) {
  return withQuranProgressLock(() => {
    const map = typeof mapOrGetter === 'function' ? mapOrGetter() : mapOrGetter;
    return recordQuranProgress(map, payload, storage);
  });
}

export function getMostRecentQuranResume(map) {
  if (!map || typeof map !== 'object') return null;
  let best = null;
  for (const [key, entry] of Object.entries(map)) {
    if (!isQuranResumable(entry)) continue;
    if (!best || entry.updatedAt > best.updatedAt) {
      best = { key, ...entry };
    }
  }
  return best;
}

export function loadQuranPlaybackMode(storage = null) {
  const st = safeStorage(storage);
  if (!st) return 'normal';
  try {
    const raw = st.getItem(QURAN_PLAYBACK_MODE_KEY);
    return QURAN_PLAYBACK_MODES.includes(raw) ? raw : 'normal';
  } catch {
    return 'normal';
  }
}

export function saveQuranPlaybackMode(mode, storage = null) {
  const st = safeStorage(storage);
  if (!st || !QURAN_PLAYBACK_MODES.includes(mode)) return false;
  try {
    st.setItem(QURAN_PLAYBACK_MODE_KEY, mode);
    return true;
  } catch {
    return false;
  }
}

export function getAdjacentAvailableSurah(recording, currentSurah, delta) {
  const step = delta >= 0 ? 1 : -1;
  let s = Number(currentSurah) + step;
  while (s >= 1 && s <= 114) {
    if (isSurahAvailableInRecording(recording, s)) return s;
    s += step;
  }
  return null;
}
