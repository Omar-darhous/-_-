export const PROGRESS_STORAGE_KEY = 'recitation-progress-v1';
export const PLAYBACK_MODE_KEY = 'recitation-playback-mode-v1';
export const PLAYBACK_MODES = Object.freeze(['normal', 'continuous', 'repeat']);
export const MIN_RESUME_SECONDS = 5;

function defaultStorage() {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function validateProgressEntry(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const currentTime = Number(raw.currentTime);
  const duration = Number(raw.duration);
  const updatedAt = Number(raw.updatedAt);
  const completed = Boolean(raw.completed);
  if (!Number.isFinite(currentTime) || currentTime < 0) return null;
  if (!Number.isFinite(duration) || duration < 0) return null;
  if (!Number.isFinite(updatedAt) || updatedAt < 0) return null;
  const clampedTime = duration > 0 ? Math.min(currentTime, duration) : currentTime;
  const entry = {
    currentTime: Math.round(clampedTime * 100) / 100,
    duration: Math.round(duration * 100) / 100,
    updatedAt: Math.floor(updatedAt),
    completed
  };
  if (raw.everCompleted || completed) entry.everCompleted = true;
  return entry;
}

export function loadProgressMap(storage = defaultStorage()) {
  if (!storage) return {};
  try {
    const raw = storage.getItem(PROGRESS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out = {};
    for (const [id, entry] of Object.entries(parsed)) {
      if (typeof id !== 'string' || !id.trim()) continue;
      const valid = validateProgressEntry(entry);
      if (valid) out[id] = valid;
    }
    return out;
  } catch {
    return {};
  }
}

export function saveProgressMap(map, storage = defaultStorage()) {
  if (!storage || !map || typeof map !== 'object') return false;
  try {
    const clean = {};
    for (const [id, entry] of Object.entries(map)) {
      const valid = validateProgressEntry(entry);
      if (valid) clean[id] = valid;
    }
    storage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(clean));
    return true;
  } catch {
    return false;
  }
}

export function loadPlaybackMode(storage = defaultStorage()) {
  if (!storage) return 'normal';
  try {
    const raw = storage.getItem(PLAYBACK_MODE_KEY);
    return PLAYBACK_MODES.includes(raw) ? raw : 'normal';
  } catch {
    return 'normal';
  }
}

export function savePlaybackMode(mode, storage = defaultStorage()) {
  if (!storage || !PLAYBACK_MODES.includes(mode)) return false;
  try {
    storage.setItem(PLAYBACK_MODE_KEY, mode);
    return true;
  } catch {
    return false;
  }
}

export function isResumableProgress(entry, fallbackDuration = 0) {
  if (!entry || entry.completed) return false;
  if (!Number.isFinite(entry.currentTime) || entry.currentTime < MIN_RESUME_SECONDS) return false;
  const dur = entry.duration > 0 ? entry.duration : fallbackDuration;
  if (dur > 0 && entry.currentTime >= dur - 1) return false;
  return true;
}

export function getMostRecentResumable(map, readings) {
  if (!map || !Array.isArray(readings)) return null;
  let best = null;
  for (const reading of readings) {
    if (!reading?.id) continue;
    const entry = map[reading.id];
    if (!isResumableProgress(entry, reading.durationSec)) continue;
    if (!best || entry.updatedAt > best.entry.updatedAt) {
      best = { reading, entry };
    }
  }
  return best;
}

export function getNextContinuousReading(currentId, readings) {
  if (!Array.isArray(readings) || !currentId) return null;
  const idx = readings.findIndex(r => r?.id === currentId);
  if (idx === -1 || idx + 1 >= readings.length) return null;
  return readings[idx + 1];
}

export function computeRemainingSec(entry, fallbackDuration = 0) {
  const dur = entry?.duration > 0 ? entry.duration : (Number(fallbackDuration) || 0);
  const cur = Math.max(0, Number(entry?.currentTime) || 0);
  return Math.max(0, Math.round(dur - cur));
}

const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';

export function formatDurationAr(seconds) {
  const total = Math.max(0, Math.round(Number(seconds) || 0));
  const m = Math.floor(total / 60);
  const s = total % 60;
  const toAr = n => String(n).replace(/\d/g, d => ARABIC_DIGITS[d]);
  return `${toAr(m)}:${toAr(String(s).padStart(2, '0'))}`;
}

export function shouldShowCompletedBadge(entry, playbackState = 'idle', isActiveSource = false) {
  if (!entry?.completed) return false;
  if (isActiveSource && ['loading', 'buffering', 'playing', 'paused'].includes(playbackState)) {
    return false;
  }
  return true;
}
