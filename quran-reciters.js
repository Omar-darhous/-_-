import { normalize } from './data.js';

export const RECITER_PREF_KEY = 'quran-reciter-pref-v1';
export const RECITER_FAVORITES_KEY = 'quran-reciter-favorites-v1';
export const DEFAULT_RECITER_ID = 'minshawi';
export const DEFAULT_RECORDING_ID = '112';

const REFAAT_SURAHS = Object.freeze([
  1, 10, 11, 12, 17, 18, 19, 20, 48, 54, 55, 56, 69, 72, 73, 75,
  76, 77, 78, 79, 81, 82, 83, 85, 86, 87, 88, 89, 96, 98, 100
]);

const MUAIQLY_MUALLIM_SURAHS = Object.freeze([
  1, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95,
  96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114
]);

export const QURAN_RECITERS = Object.freeze([
  // Egyptian Reciters (8) — Default: محمد صديق المنشاوي المرتل
  Object.freeze({
    id: 'minshawi',
    name: 'محمد صديق المنشاوي',
    shortName: 'المنشاوي',
    egyptian: true,
    mp3quranId: 112,
    recordings: Object.freeze([
      Object.freeze({ id: '112', label: 'مرتل', style: 'murattal', server: 'https://cdn.mp3quran.net/audio/muhammad-minshawi/r1/', totalSurahs: 114, surahs: null, timingVerified: false, timingCandidate: 'mp3quran:112', qurancomCandidate: 9 }),
      Object.freeze({ id: '113', label: 'مجود', style: 'mujawwad', server: 'https://cdn.mp3quran.net/audio/muhammad-minshawi/r2/', totalSurahs: 114, surahs: null, timingVerified: false, timingCandidate: 'mp3quran:113', qurancomCandidate: 8 }),
      Object.freeze({ id: '114', label: 'معلم', style: 'muallim', server: 'https://cdn.mp3quran.net/audio/muhammad-minshawi/r3/', totalSurahs: 114, surahs: null, timingVerified: false, timingCandidate: 'mp3quran:114' }),
      Object.freeze({ id: '10924', label: 'تسجيل ١٩٦٧', style: 'rare', server: 'https://cdn.mp3quran.net/audio/muhammad-minshawi/r4/', totalSurahs: 114, surahs: null, timingVerified: false, timingCandidate: 'mp3quran:10924' })
    ])
  }),
  Object.freeze({
    id: 'husary',
    name: 'محمود خليل الحصري',
    shortName: 'الحصري',
    egyptian: true,
    mp3quranId: 118,
    recordings: Object.freeze([
      Object.freeze({ id: '118', label: 'مرتل', style: 'murattal', server: 'https://cdn.mp3quran.net/audio/mahmoud-husary/r1/', totalSurahs: 114, surahs: null, timingVerified: false, timingCandidate: 'mp3quran:118', qurancomCandidate: 6 }),
      Object.freeze({ id: '119', label: 'مجود', style: 'mujawwad', server: 'https://cdn.mp3quran.net/audio/mahmoud-husary/r2/', totalSurahs: 114, surahs: null, timingVerified: false, timingCandidate: 'mp3quran:119' }),
      Object.freeze({ id: '332', label: 'معلم', style: 'muallim', server: 'https://cdn.mp3quran.net/audio/mahmoud-husary/r6/', totalSurahs: 114, surahs: null, timingVerified: false, timingCandidate: 'mp3quran:332', qurancomCandidate: 12 })
    ])
  }),
  Object.freeze({
    id: 'abdulbasit',
    name: 'عبد الباسط عبد الصمد',
    shortName: 'عبد الباسط',
    egyptian: true,
    mp3quranId: 51,
    recordings: Object.freeze([
      Object.freeze({ id: '53', label: 'مرتل', style: 'murattal', server: 'https://cdn.mp3quran.net/audio/abdulbasit-abdulsamad/r3/', totalSurahs: 114, surahs: null, timingVerified: false, timingCandidate: 'mp3quran:53', qurancomCandidate: 2 }),
      Object.freeze({ id: '51', label: 'مجود', style: 'mujawwad', server: 'https://cdn.mp3quran.net/audio/abdulbasit-abdulsamad/r1/', totalSurahs: 114, surahs: null, timingVerified: false, timingCandidate: 'mp3quran:51', qurancomCandidate: 1 })
    ])
  }),
  Object.freeze({
    id: 'mustafa-ismail',
    name: 'مصطفى إسماعيل',
    shortName: 'مصطفى إسماعيل',
    egyptian: true,
    mp3quranId: 125,
    recordings: Object.freeze([
      Object.freeze({ id: '125', label: 'مرتل', style: 'murattal', server: 'https://cdn.mp3quran.net/audio/mustafa-ismail/r1/', totalSurahs: 114, surahs: null, timingVerified: false, timingCandidate: 'mp3quran:125' }),
      Object.freeze({ id: '288', label: 'مجود', style: 'mujawwad', server: 'https://cdn.mp3quran.net/audio/mustafa-ismail/r2/', totalSurahs: 114, surahs: null, timingVerified: false, timingCandidate: 'mp3quran:288' })
    ])
  }),
  Object.freeze({
    id: 'banna',
    name: 'محمود علي البنا',
    shortName: 'البنا',
    egyptian: true,
    mp3quranId: 121,
    recordings: Object.freeze([
      Object.freeze({ id: '121', label: 'مرتل', style: 'murattal', server: 'https://cdn.mp3quran.net/audio/mahmoud-banna/r1/', totalSurahs: 114, surahs: null, timingVerified: false, timingCandidate: 'mp3quran:121' }),
      Object.freeze({ id: '122', label: 'مجود', style: 'mujawwad', server: 'https://cdn.mp3quran.net/audio/mahmoud-banna/r2/', totalSurahs: 114, surahs: null, timingVerified: false, timingCandidate: 'mp3quran:122' })
    ])
  }),
  Object.freeze({
    id: 'tablawi',
    name: 'محمد محمود الطبلاوي',
    shortName: 'الطبلاوي',
    egyptian: true,
    mp3quranId: 106,
    recordings: Object.freeze([
      Object.freeze({ id: '106', label: 'مرتل', style: 'murattal', server: 'https://cdn.mp3quran.net/audio/muhammad-tablawi/r1/', totalSurahs: 114, surahs: null, timingVerified: false, timingCandidate: 'mp3quran:106' }),
      Object.freeze({ id: '10912', label: 'مجود', style: 'mujawwad', server: 'https://cdn.mp3quran.net/audio/muhammad-tablawi/r2/', totalSurahs: 114, surahs: null, timingVerified: false, timingCandidate: 'mp3quran:10912' })
    ])
  }),
  Object.freeze({
    id: 'naina',
    name: 'أحمد نعينع',
    shortName: 'أحمد نعينع',
    egyptian: true,
    mp3quranId: 9,
    recordings: Object.freeze([
      Object.freeze({ id: '9', label: 'مرتل', style: 'murattal', server: 'https://cdn.mp3quran.net/audio/ahmad-naina/r1/', totalSurahs: 114, surahs: null, timingVerified: false, timingCandidate: 'mp3quran:9' })
    ])
  }),
  Object.freeze({
    id: 'refaat',
    name: 'محمد رفعت',
    shortName: 'محمد رفعت',
    egyptian: true,
    mp3quranId: 241,
    recordings: Object.freeze([
      Object.freeze({ id: '241', label: 'مرتل (٣١ سورة)', style: 'murattal', server: 'https://cdn.mp3quran.net/audio/muhammad-refaat/r1/', totalSurahs: 31, surahs: REFAAT_SURAHS, timingVerified: false, timingCandidate: 'mp3quran:241' })
    ])
  }),

  // Additional Verified Reciters (10)
  Object.freeze({
    id: 'alafasy',
    name: 'مشاري راشد العفاسي',
    shortName: 'العفاسي',
    egyptian: false,
    mp3quranId: 123,
    recordings: Object.freeze([
      Object.freeze({ id: '123', label: 'مرتل', style: 'murattal', server: 'https://cdn.mp3quran.net/audio/mishary-alafasy/r1/', totalSurahs: 114, surahs: null, timingVerified: false, timingCandidate: 'mp3quran:123', qurancomCandidate: 7 })
    ])
  }),
  Object.freeze({
    id: 'sudais',
    name: 'عبد الرحمن السديس',
    shortName: 'السديس',
    egyptian: false,
    mp3quranId: 54,
    recordings: Object.freeze([
      Object.freeze({ id: '54', label: 'مرتل', style: 'murattal', server: 'https://cdn.mp3quran.net/audio/abdulrahman-sudais/r1/', totalSurahs: 114, surahs: null, timingVerified: false, timingCandidate: 'mp3quran:54', qurancomCandidate: 3 })
    ])
  }),
  Object.freeze({
    id: 'shuraim',
    name: 'سعود الشريم',
    shortName: 'الشريم',
    egyptian: false,
    mp3quranId: 31,
    recordings: Object.freeze([
      Object.freeze({ id: '31', label: 'مرتل', style: 'murattal', server: 'https://cdn.mp3quran.net/audio/saud-shuraim/r1/', totalSurahs: 114, surahs: null, timingVerified: false, timingCandidate: 'mp3quran:31', qurancomCandidate: 10 })
    ])
  }),
  Object.freeze({
    id: 'muaiqly',
    name: 'ماهر المعيقلي',
    shortName: 'المعيقلي',
    egyptian: false,
    mp3quranId: 102,
    recordings: Object.freeze([
      Object.freeze({ id: '102', label: 'مرتل', style: 'murattal', server: 'https://cdn.mp3quran.net/audio/maher-muaiqly/r1/', totalSurahs: 114, surahs: null, timingVerified: false, timingCandidate: 'mp3quran:102' }),
      Object.freeze({ id: '133', label: 'مجود', style: 'mujawwad', server: 'https://cdn.mp3quran.net/audio/maher-muaiqly/r3/', totalSurahs: 114, surahs: null, timingVerified: false, timingCandidate: 'mp3quran:133' }),
      Object.freeze({ id: '103', label: 'معلم (٣٨ سورة)', style: 'muallim', server: 'https://cdn.mp3quran.net/audio/maher-muaiqly/r2/', totalSurahs: 38, surahs: MUAIQLY_MUALLIM_SURAHS, timingVerified: false, timingCandidate: 'mp3quran:103' })
    ])
  }),
  Object.freeze({
    id: 'dosari',
    name: 'ياسر الدوسري',
    shortName: 'الدوسري',
    egyptian: false,
    mp3quranId: 92,
    recordings: Object.freeze([
      Object.freeze({ id: '92', label: 'مرتل', style: 'murattal', server: 'https://cdn.mp3quran.net/audio/yasser-dosari/r1/', totalSurahs: 114, surahs: null, timingVerified: false, timingCandidate: 'mp3quran:92' })
    ])
  }),
  Object.freeze({
    id: 'abbad',
    name: 'فارس عباد',
    shortName: 'فارس عباد',
    egyptian: false,
    mp3quranId: 81,
    recordings: Object.freeze([
      Object.freeze({ id: '81', label: 'مرتل', style: 'murattal', server: 'https://cdn.mp3quran.net/audio/fares-abbad/r1/', totalSurahs: 114, surahs: null, timingVerified: false, timingCandidate: 'mp3quran:81' })
    ])
  }),
  Object.freeze({
    id: 'ayyub',
    name: 'محمد أيوب',
    shortName: 'محمد أيوب',
    egyptian: false,
    mp3quranId: 109,
    recordings: Object.freeze([
      Object.freeze({ id: '109', label: 'مرتل', style: 'murattal', server: 'https://cdn.mp3quran.net/audio/muhammad-ayyub/r1/', totalSurahs: 114, surahs: null, timingVerified: false, timingCandidate: 'mp3quran:109' }),
      Object.freeze({ id: '320', label: 'تلاوة مميزة', style: 'rare', server: 'https://cdn.mp3quran.net/audio/muhammad-ayyub/r2/', totalSurahs: 114, surahs: null, timingVerified: false, timingCandidate: 'mp3quran:320' })
    ])
  }),
  Object.freeze({
    id: 'jaber',
    name: 'علي جابر',
    shortName: 'علي جابر',
    egyptian: false,
    mp3quranId: 76,
    recordings: Object.freeze([
      Object.freeze({ id: '76', label: 'مرتل', style: 'murattal', server: 'https://cdn.mp3quran.net/audio/ali-jaber/r1/', totalSurahs: 114, surahs: null, timingVerified: false, timingCandidate: 'mp3quran:76' })
    ])
  }),
  Object.freeze({
    id: 'ghamdi',
    name: 'سعد الغامدي',
    shortName: 'سعد الغامدي',
    egyptian: false,
    mp3quranId: 30,
    recordings: Object.freeze([
      Object.freeze({ id: '30', label: 'مرتل', style: 'murattal', server: 'https://cdn.mp3quran.net/audio/saad-ghamdi/r1/', totalSurahs: 114, surahs: null, timingVerified: false, timingCandidate: 'mp3quran:30' })
    ])
  }),
  Object.freeze({
    id: 'abkar',
    name: 'إدريس أبكر',
    shortName: 'إدريس أبكر',
    egyptian: false,
    mp3quranId: 12,
    recordings: Object.freeze([
      Object.freeze({ id: '12', label: 'مرتل', style: 'murattal', server: 'https://cdn.mp3quran.net/audio/idrees-abkar/r1/', totalSurahs: 114, surahs: null, timingVerified: false, timingCandidate: 'mp3quran:12' })
    ])
  })
]);

function safeStorage(storage) {
  if (storage) return storage;
  try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch { return null; }
}

export function getReciterById(id) {
  return QURAN_RECITERS.find(r => r.id === id) || QURAN_RECITERS[0];
}

export function getRecordingForReciter(reciter, recordingId) {
  const r = reciter || QURAN_RECITERS[0];
  return r.recordings.find(rec => rec.id === recordingId) || r.recordings[0];
}

export function isSurahAvailableInRecording(recording, surahNumber) {
  const n = Number(surahNumber);
  if (!recording || !Number.isInteger(n) || n < 1 || n > 114) return false;
  if (!Array.isArray(recording.surahs)) return true;
  return recording.surahs.includes(n);
}

export function buildSurahAudioUrl(recording, surahNumber) {
  if (!isSurahAvailableInRecording(recording, surahNumber)) return '';
  return `${recording.server}${String(Number(surahNumber)).padStart(3, '0')}.mp3`;
}

export function loadReciterPreference(storage = null) {
  const st = safeStorage(storage);
  if (st) {
    try {
      const raw = st.getItem(RECITER_PREF_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        const reciter = QURAN_RECITERS.find(r => r.id === parsed?.reciterId);
        if (reciter) {
          const recording = getRecordingForReciter(reciter, parsed?.recordingId);
          return { reciterId: reciter.id, recordingId: recording.id };
        }
      }
    } catch {}
  }
  return { reciterId: DEFAULT_RECITER_ID, recordingId: DEFAULT_RECORDING_ID };
}

export function saveReciterPreference(reciterId, recordingId, storage = null) {
  const reciter = QURAN_RECITERS.find(r => r.id === reciterId);
  if (!reciter) return false;
  const recording = getRecordingForReciter(reciter, recordingId);
  const st = safeStorage(storage);
  if (!st) return false;
  try {
    st.setItem(RECITER_PREF_KEY, JSON.stringify({ reciterId: reciter.id, recordingId: recording.id }));
    return true;
  } catch {
    return false;
  }
}

export function loadFavoriteRecitersState(storage = null) {
  const st = safeStorage(storage);
  if (!st) return { items: [], error: 'التخزين المحلي غير متاح في هذا المتصفح.' };
  try {
    const raw = st.getItem(RECITER_FAVORITES_KEY);
    if (raw === null) return { items: [], error: '' };
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return { items: [], error: 'تعذّر قراءة قائمة القراء المفضلين.' };
    }
    const validIds = new Set(QURAN_RECITERS.map(r => r.id));
    return {
      items: [...new Set(parsed.filter(id => typeof id === 'string' && validIds.has(id)))],
      error: ''
    };
  } catch {
    return { items: [], error: 'تعذّر قراءة قائمة القراء المفضلين.' };
  }
}

export function loadFavoriteReciters(storage = null) {
  return loadFavoriteRecitersState(storage).items;
}

export function addFavoriteReciter(list, reciterId, storage = null) {
  const validIds = new Set(QURAN_RECITERS.map(r => r.id));
  const fallback = Array.isArray(list) ? list.filter(id => validIds.has(id)) : [];
  if (!validIds.has(reciterId)) {
    return { ok: false, blocked: false, items: fallback, favorited: false, added: false, error: 'القارئ غير معروف.' };
  }
  const st = safeStorage(storage);
  if (!st) {
    return {
      ok: false,
      blocked: true,
      items: fallback,
      favorited: fallback.includes(reciterId),
      added: false,
      error: 'التخزين المحلي غير متاح؛ تعذّر حفظ المفضلة.'
    };
  }
  const fresh = loadFavoriteRecitersState(st);
  if (fresh.error) {
    return {
      ok: false,
      blocked: true,
      items: fallback,
      favorited: fallback.includes(reciterId),
      added: false,
      error: 'تعذّر قراءة المفضلة المحفوظة؛ تم إيقاف التعديل لحماية بياناتك.'
    };
  }
  const base = fresh.items;
  if (base.includes(reciterId)) {
    return { ok: true, blocked: false, items: base, favorited: true, added: false, error: '' };
  }
  const next = [reciterId, ...base];
  try {
    st.setItem(RECITER_FAVORITES_KEY, JSON.stringify(next));
    return { ok: true, blocked: false, items: next, favorited: true, added: true, error: '' };
  } catch {
    return { ok: false, blocked: false, items: base, favorited: false, added: false, error: 'تعذّر حفظ المفضلة في مساحة التخزين المحلية.' };
  }
}

export function removeFavoriteReciter(list, reciterId, storage = null) {
  const validIds = new Set(QURAN_RECITERS.map(r => r.id));
  const fallback = Array.isArray(list) ? list.filter(id => validIds.has(id)) : [];
  if (!validIds.has(reciterId)) {
    return { ok: false, blocked: false, items: fallback, favorited: false, removed: false, error: 'القارئ غير معروف.' };
  }
  const st = safeStorage(storage);
  if (!st) {
    return {
      ok: false,
      blocked: true,
      items: fallback,
      favorited: fallback.includes(reciterId),
      removed: false,
      error: 'التخزين المحلي غير متاح؛ تعذّر تعديل المفضلة.'
    };
  }
  const fresh = loadFavoriteRecitersState(st);
  if (fresh.error) {
    return {
      ok: false,
      blocked: true,
      items: fallback,
      favorited: fallback.includes(reciterId),
      removed: false,
      error: 'تعذّر قراءة المفضلة المحفوظة؛ تم إيقاف الحذف لحماية بياناتك.'
    };
  }
  const base = fresh.items;
  if (!base.includes(reciterId)) {
    return { ok: true, blocked: false, items: base, favorited: false, removed: false, error: '' };
  }
  const next = base.filter(id => id !== reciterId);
  try {
    st.setItem(RECITER_FAVORITES_KEY, JSON.stringify(next));
    return { ok: true, blocked: false, items: next, favorited: false, removed: true, error: '' };
  } catch {
    return { ok: false, blocked: false, items: base, favorited: true, removed: false, error: 'تعذّر تحديث المفضلة في مساحة التخزين المحلية.' };
  }
}

export function toggleFavoriteReciter(list, reciterId, storage = null) {
  const validIds = new Set(QURAN_RECITERS.map(r => r.id));
  const fallback = Array.isArray(list) ? list.filter(id => validIds.has(id)) : [];
  const st = safeStorage(storage);
  if (!st) {
    return { ok: false, blocked: true, items: fallback, favorited: fallback.includes(reciterId), error: 'التخزين المحلي غير متاح؛ تعذّر حفظ المفضلة.' };
  }
  const fresh = loadFavoriteRecitersState(st);
  if (fresh.error) {
    return {
      ok: false,
      blocked: true,
      items: fallback,
      favorited: fallback.includes(reciterId),
      error: 'تعذّر قراءة المفضلة المحفوظة؛ تم إيقاف التعديل لحماية بياناتك.'
    };
  }
  return fresh.items.includes(reciterId)
    ? removeFavoriteReciter(fresh.items, reciterId, st)
    : addFavoriteReciter(fresh.items, reciterId, st);
}

export function filterReciters(reciters = QURAN_RECITERS, { tab = 'egyptian', query = '', favorites = [] } = {}) {
  const favSet = new Set(Array.isArray(favorites) ? favorites : []);
  const qNorm = normalize(String(query || '').trim());
  return reciters.filter(r => {
    if (tab === 'egyptian' && !r.egyptian) return false;
    if (tab === 'favorites' && !favSet.has(r.id)) return false;
    if (qNorm && !normalize(r.name).includes(qNorm) && !normalize(r.shortName).includes(qNorm)) return false;
    return true;
  });
}

let favMemoryLock = Promise.resolve();

export function withFavoriteRecitersLock(fn) {
  if (typeof navigator !== 'undefined' && typeof navigator?.locks?.request === 'function') {
    return navigator.locks.request('sadaqah-reciter-favorites-v1', () => fn());
  }
  const run = favMemoryLock.then(() => fn());
  favMemoryLock = run.catch(() => {});
  return run;
}

export function addFavoriteReciterLocked(list, reciterId, storage = null) {
  return withFavoriteRecitersLock(() => addFavoriteReciter(list, reciterId, storage));
}

export function removeFavoriteReciterLocked(list, reciterId, storage = null) {
  return withFavoriteRecitersLock(() => removeFavoriteReciter(list, reciterId, storage));
}
