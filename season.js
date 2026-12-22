import {prayerTimes} from './prayer.js';
import {SEASON_OVERRIDES} from './season-overrides.js';

export {SEASON_OVERRIDES};
export const SEASONS = Object.freeze(['classic', 'pre-ramadan', 'ramadan', 'last-ten-nights', 'eid-al-fitr']);
export const DEFAULT_TIMEZONE = 'Africa/Cairo';
const CAIRO_COORDS = Object.freeze([30.0444, 31.2357]);
const PREVIEW_STORAGE_KEY = 'sadaqah-season-preview';
const DAY_MS = 86400000;
const MAX_TIMEOUT_MS = 2147483647;

let hijriFormatter = null;
let hijriCalendarSupported = false;
try {
  const fmt = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', {
    timeZone: DEFAULT_TIMEZONE,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric'
  });
  const resolved = fmt.resolvedOptions();
  if (resolved.timeZone === DEFAULT_TIMEZONE && typeof resolved.calendar === 'string' && resolved.calendar.startsWith('islamic')) {
    hijriFormatter = fmt;
    hijriCalendarSupported = true;
  }
} catch {
  hijriFormatter = null;
  hijriCalendarSupported = false;
}

let cairoCivilFormatter = null;
try {
  cairoCivilFormatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: DEFAULT_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  });
} catch {
  cairoCivilFormatter = null;
}

export function isHijriCalendarSupported() {
  return hijriCalendarSupported;
}

function parseIsoDate(iso) {
  if (typeof iso !== 'string') return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utc = Date.UTC(year, month - 1, day);
  const check = new Date(utc);
  if (check.getUTCFullYear() !== year || check.getUTCMonth() + 1 !== month || check.getUTCDate() !== day) {
    return null;
  }
  return { year, month, day, utc };
}

function addDaysIso(iso, deltaDays) {
  const parsed = parseIsoDate(iso);
  if (!parsed) return null;
  const d = new Date(parsed.utc + deltaDays * DAY_MS);
  const y = String(d.getUTCFullYear()).padStart(4, '0');
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function daysBetweenIso(startIso, endIso) {
  const a = parseIsoDate(startIso);
  const b = parseIsoDate(endIso);
  if (!a || !b) return null;
  return Math.round((b.utc - a.utc) / DAY_MS);
}

export function getCairoSunsetMs(isoDate) {
  const parsed = parseIsoDate(isoDate);
  if (!parsed) return null;
  try {
    const times = prayerTimes(parsed.utc, CAIRO_COORDS[0], CAIRO_COORDS[1]);
    const maghribMinutes = times[4];
    if (Number.isFinite(maghribMinutes)) {
      return parsed.utc + Math.round(maghribMinutes * 60000);
    }
  } catch { /* Fallback below if prayer calculation fails. */ }
  return parsed.utc + 16 * 3600000;
}

function getHijriParts(dateMs) {
  if (!hijriFormatter) return null;
  try {
    const parts = Object.fromEntries(
      hijriFormatter.formatToParts(new Date(dateMs)).map(p => [p.type, p.value])
    );
    const year = Number(parts.year);
    const month = Number(parts.month);
    const day = Number(parts.day);
    if (Number.isInteger(year) && Number.isInteger(month) && Number.isInteger(day)) {
      return { year, month, day };
    }
  } catch { /* Intl failure falls back safely. */ }
  return null;
}

function getCairoCivilIso(dateMs) {
  if (cairoCivilFormatter) {
    try {
      return cairoCivilFormatter.format(new Date(dateMs));
    } catch { /* Fallback to UTC+2 fixed offset only if Intl fails. */ }
  }
  const shifted = new Date(dateMs + 2 * 3600000);
  const y = String(shifted.getUTCFullYear()).padStart(4, '0');
  const m = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const d = String(shifted.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function findEstimatedMonthStartIso(hijriYear, hijriMonth, referenceMs) {
  if (!hijriCalendarSupported) return null;
  const ref = getHijriParts(referenceMs);
  let anchorMs = referenceMs;
  if (ref) {
    const approxYearDiff = hijriYear - ref.year;
    const approxMonthDiff = hijriMonth - ref.month;
    anchorMs = referenceMs + Math.round((approxYearDiff * 354.367 + approxMonthDiff * 29.53) * DAY_MS);
  }
  const baseMs = Date.UTC(
    new Date(anchorMs).getUTCFullYear(),
    new Date(anchorMs).getUTCMonth(),
    new Date(anchorMs).getUTCDate(),
    12, 0, 0
  );
  for (let offset = -45; offset <= 45; offset++) {
    const probeMs = baseMs + offset * DAY_MS;
    const parts = getHijriParts(probeMs);
    if (parts && parts.year === hijriYear && parts.month === hijriMonth && parts.day === 1) {
      return getCairoCivilIso(probeMs);
    }
  }
  return null;
}

const scheduleCache = new WeakMap();

function getScheduleBucket(overrides) {
  if (!overrides || typeof overrides !== 'object') return null;
  let bucket = scheduleCache.get(overrides);
  if (!bucket) {
    bucket = new Map();
    scheduleCache.set(overrides, bucket);
  }
  return bucket;
}

export function resolveHijriYearSchedule(hijriYear, referenceMs, overrides = SEASON_OVERRIDES) {
  if (!Number.isInteger(hijriYear) || hijriYear < 1300 || hijriYear > 2000) return null;
  const bucket = getScheduleBucket(overrides);
  if (bucket?.has(hijriYear)) return bucket.get(hijriYear);

  const estRamadanStart = findEstimatedMonthStartIso(hijriYear, 9, referenceMs);
  const estEidStart = findEstimatedMonthStartIso(hijriYear, 10, referenceMs);
  const override = overrides && typeof overrides === 'object' ? overrides[hijriYear] : null;

  let ramadanStart = estRamadanStart;
  let ramadanConfirmed = false;
  const hasValidRamadanOverride = Boolean(override && parseIsoDate(override.ramadanStart));
  if (hasValidRamadanOverride) {
    const flag = override.ramadanConfirmed !== undefined ? override.ramadanConfirmed : override.confirmed;
    if (flag !== false) {
      ramadanStart = override.ramadanStart.trim();
      ramadanConfirmed = true;
    } else {
      ramadanStart = override.ramadanStart.trim();
      ramadanConfirmed = false;
    }
  }

  let eidStart = estEidStart;
  let eidConfirmed = false;
  const hasValidEidOverride = Boolean(override && parseIsoDate(override.eidStart));

  if (ramadanStart && hasValidEidOverride) {
    const diff = daysBetweenIso(ramadanStart, override.eidStart);
    if (diff === 29 || diff === 30) {
      const flag = override.eidConfirmed !== undefined ? override.eidConfirmed : override.confirmed;
      eidStart = override.eidStart.trim();
      eidConfirmed = flag !== false;
    }
  } else if (!ramadanStart && hasValidEidOverride) {
    // Fallback when Intl is unavailable and only eidStart is configured
    const days = override && (override.ramadanDays === 29 || override.ramadanDays === 30) ? override.ramadanDays : 30;
    ramadanStart = addDaysIso(override.eidStart.trim(), -days);
    eidStart = override.eidStart.trim();
    const flag = override.eidConfirmed !== undefined ? override.eidConfirmed : override.confirmed;
    eidConfirmed = flag !== false;
  }

  if (!ramadanStart) {
    bucket?.set(hijriYear, null);
    return null;
  }

  let ramadanDays = eidStart ? daysBetweenIso(ramadanStart, eidStart) : null;
  if (ramadanDays !== 29 && ramadanDays !== 30) {
    ramadanDays = override && (override.ramadanDays === 29 || override.ramadanDays === 30)
      ? override.ramadanDays
      : 30;
    eidStart = addDaysIso(ramadanStart, ramadanDays);
    eidConfirmed = false;
  }

  const eidDays = override && Number.isInteger(override.eidDays) && override.eidDays >= 1 && override.eidDays <= 4
    ? override.eidDays
    : 3;

  const preRamadanDays = override && Number.isInteger(override.preRamadanDays) && override.preRamadanDays >= 1 && override.preRamadanDays <= 14
    ? override.preRamadanDays
    : 7;

  const ramadanEntryMs = getCairoSunsetMs(addDaysIso(ramadanStart, -1));
  const preRamadanStartMs = getCairoSunsetMs(addDaysIso(ramadanStart, -1 - preRamadanDays));
  const lastTenStartMs = getCairoSunsetMs(addDaysIso(ramadanStart, 19));
  const eidEntryMs = getCairoSunsetMs(addDaysIso(eidStart, -1));
  const eidEndMs = getCairoSunsetMs(addDaysIso(eidStart, eidDays - 1));

  const schedule = {
    hijriYear,
    ramadanStart,
    eidStart,
    ramadanDays,
    eidDays,
    preRamadanStartMs,
    ramadanEntryMs,
    lastTenStartMs,
    eidEntryMs,
    eidEndMs,
    ramadanConfirmed,
    eidConfirmed
  };
  bucket?.set(hijriYear, schedule);
  return schedule;
}

export function getSeasonalState(now = Date.now(), options = {}) {
  const nowMs = now instanceof Date ? now.getTime() : Number(now);
  const safeNow = Number.isFinite(nowMs) ? nowMs : Date.now();
  const overrides = options.overrides ?? SEASON_OVERRIDES;

  const previewSeason = options.previewSeason;
  if (previewSeason && SEASONS.includes(previewSeason)) {
    return {
      season: previewSeason,
      hijriYear: getHijriParts(safeNow)?.year ?? null,
      ramadanDay: previewSeason === 'ramadan' ? 1 : previewSeason === 'last-ten-nights' ? 21 : null,
      ramadanStatus: 'estimated',
      eidStatus: 'estimated',
      dateStatus: 'estimated',
      isPreview: true,
      nextBoundaryMs: null,
      timezone: DEFAULT_TIMEZONE
    };
  }

  const hijri = getHijriParts(safeNow);
  const candidateYears = hijri
    ? [hijri.year, hijri.month >= 11 ? hijri.year + 1 : hijri.month <= 2 ? hijri.year - 1 : hijri.year + 1]
    : Object.keys(overrides || {}).map(Number).filter(Number.isInteger);

  const schedules = candidateYears
    .filter((y, idx, arr) => arr.indexOf(y) === idx)
    .map(y => resolveHijriYearSchedule(y, safeNow, overrides))
    .filter(Boolean);

  for (const s of schedules) {
    const ramadanStatus = s.ramadanConfirmed ? 'confirmed' : 'estimated';
    const eidStatus = s.eidConfirmed ? 'confirmed' : 'estimated';

    if (safeNow >= s.preRamadanStartMs && safeNow < s.ramadanEntryMs) {
      return {
        season: 'pre-ramadan',
        hijriYear: s.hijriYear,
        ramadanDay: null,
        ramadanStatus,
        eidStatus,
        dateStatus: ramadanStatus,
        isPreview: false,
        nextBoundaryMs: s.ramadanEntryMs,
        timezone: DEFAULT_TIMEZONE
      };
    }
    if (safeNow >= s.ramadanEntryMs && safeNow < s.lastTenStartMs) {
      const civilToday = getCairoCivilIso(safeNow);
      const todaySunset = getCairoSunsetMs(civilToday);
      const offsetDays = daysBetweenIso(s.ramadanStart, civilToday);
      const ramadanDay = Math.max(1, Math.min(20, (offsetDays ?? 0) + (safeNow >= todaySunset ? 2 : 1)));
      const nextSunset = safeNow >= todaySunset ? getCairoSunsetMs(addDaysIso(civilToday, 1)) : todaySunset;
      return {
        season: 'ramadan',
        hijriYear: s.hijriYear,
        ramadanDay,
        ramadanStatus,
        eidStatus,
        dateStatus: ramadanStatus,
        isPreview: false,
        nextBoundaryMs: Math.min(s.lastTenStartMs, nextSunset),
        timezone: DEFAULT_TIMEZONE
      };
    }
    if (safeNow >= s.lastTenStartMs && safeNow < s.eidEntryMs) {
      const civilToday = getCairoCivilIso(safeNow);
      const todaySunset = getCairoSunsetMs(civilToday);
      const offsetDays = daysBetweenIso(s.ramadanStart, civilToday);
      const ramadanDay = Math.max(21, Math.min(s.ramadanDays, (offsetDays ?? 20) + (safeNow >= todaySunset ? 2 : 1)));
      const nextSunset = safeNow >= todaySunset ? getCairoSunsetMs(addDaysIso(civilToday, 1)) : todaySunset;
      return {
        season: 'last-ten-nights',
        hijriYear: s.hijriYear,
        ramadanDay,
        ramadanStatus,
        eidStatus,
        dateStatus: ramadanStatus,
        isPreview: false,
        nextBoundaryMs: Math.min(s.eidEntryMs, nextSunset),
        timezone: DEFAULT_TIMEZONE
      };
    }
    if (safeNow >= s.eidEntryMs && safeNow < s.eidEndMs) {
      return {
        season: 'eid-al-fitr',
        hijriYear: s.hijriYear,
        ramadanDay: null,
        ramadanStatus,
        eidStatus,
        dateStatus: eidStatus,
        isPreview: false,
        nextBoundaryMs: s.eidEndMs,
        timezone: DEFAULT_TIMEZONE
      };
    }
  }

  const upcoming = schedules.find(s => s.preRamadanStartMs > safeNow);
  const ramadanStatus = upcoming?.ramadanConfirmed ? 'confirmed' : 'estimated';
  const eidStatus = upcoming?.eidConfirmed ? 'confirmed' : 'estimated';
  return {
    season: 'classic',
    hijriYear: hijri?.year ?? null,
    ramadanDay: null,
    ramadanStatus,
    eidStatus,
    dateStatus: ramadanStatus,
    isPreview: false,
    nextBoundaryMs: upcoming?.preRamadanStartMs ?? null,
    timezone: DEFAULT_TIMEZONE
  };
}

export function isDevPreviewAllowed() {
  if (typeof location === 'undefined') return false;
  return location.hostname === 'localhost' || location.hostname === '127.0.0.1' || location.protocol === 'file:';
}

function readDevPreviewSeason() {
  if (!isDevPreviewAllowed()) return null;
  try {
    const param = new URLSearchParams(location.search).get('season');
    if (param === 'auto') {
      sessionStorage.removeItem(PREVIEW_STORAGE_KEY);
      return null;
    }
    if (param && SEASONS.includes(param)) {
      sessionStorage.setItem(PREVIEW_STORAGE_KEY, param);
      return param;
    }
    const stored = sessionStorage.getItem(PREVIEW_STORAGE_KEY);
    return stored && SEASONS.includes(stored) ? stored : null;
  } catch {
    return null;
  }
}

export function setSeasonPreview(season) {
  if (!isDevPreviewAllowed()) return null;
  let nextPreview = null;
  try {
    if (!season || season === 'auto') {
      sessionStorage.removeItem(PREVIEW_STORAGE_KEY);
      if (typeof history !== 'undefined' && typeof location !== 'undefined' && location.search.includes('season=')) {
        const u = new URL(location.href);
        u.searchParams.delete('season');
        history.replaceState(history.state, '', u.pathname + u.search + u.hash);
      }
      nextPreview = null;
    } else if (SEASONS.includes(season)) {
      sessionStorage.setItem(PREVIEW_STORAGE_KEY, season);
      nextPreview = season;
    } else {
      return null;
    }
  } catch { /* Ignore restricted sessionStorage. */ }
  const next = getSeasonalState(Date.now(), { previewSeason: nextPreview });
  applySeasonalTheme(next);
  return next;
}

export function applySeasonalTheme(state) {
  if (typeof document === 'undefined' || !document.documentElement) return;
  const root = document.documentElement;
  if (root.dataset.season !== state.season) {
    root.dataset.season = state.season;
  }
  if (root.dataset.seasonStatus !== state.dateStatus) {
    root.dataset.seasonStatus = state.dateStatus;
  }
  if (state.ramadanDay) {
    root.dataset.ramadanDay = String(state.ramadanDay);
  } else {
    delete root.dataset.ramadanDay;
  }
}

export function initSeasonalTheme(options = {}) {
  let timer = null;
  let stopped = false;
  const getNow = typeof options.nowFn === 'function' ? options.nowFn : () => Date.now();

  function evaluate() {
    if (stopped) return null;
    const nowMs = getNow();
    const state = getSeasonalState(nowMs, {
      ...options,
      previewSeason: options.previewSeason ?? readDevPreviewSeason()
    });
    applySeasonalTheme(state);
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    if (state.nextBoundaryMs && !state.isPreview) {
      const delay = Math.min(MAX_TIMEOUT_MS, Math.max(1000, state.nextBoundaryMs - nowMs + 1000));
      timer = setTimeout(evaluate, delay);
    }
    return state;
  }

  const onVisibility = () => {
    if (!document.hidden) evaluate();
  };

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onVisibility);
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('focus', evaluate);
  }

  const initial = evaluate();

  return {
    getState: () => getSeasonalState(getNow(), {
      ...options,
      previewSeason: options.previewSeason ?? readDevPreviewSeason()
    }),
    refresh: evaluate,
    stop: () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisibility);
      if (typeof window !== 'undefined') window.removeEventListener('focus', evaluate);
    },
    initial
  };
}
