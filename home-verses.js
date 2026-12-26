export const LAST_HOME_VERSE_KEY = 'last-home-verse-v1';

export const FALLBACK_HOME_VERSE = Object.freeze({
  surah: 14,
  ayah: 41,
  surahName: 'سورة إبراهيم',
  text: 'رَبَّنَا اغْفِرْ لِي وَلِوَالِدَيَّ وَلِلْمُؤْمِنِينَ يَوْمَ يَقُومُ الْحِسَابُ'
});

// Curated pool of 40 complete Quran verse references (ONLY surah & ayah numbers).
// Exact Uthmani text, diacritics, and surah names are always read from the verified local Tanzil dataset.
export const HOME_VERSE_REFS = Object.freeze([
  Object.freeze({ surah: 14, ayah: 41 }),
  Object.freeze({ surah: 2, ayah: 152 }),
  Object.freeze({ surah: 2, ayah: 153 }),
  Object.freeze({ surah: 2, ayah: 156 }),
  Object.freeze({ surah: 2, ayah: 186 }),
  Object.freeze({ surah: 2, ayah: 201 }),
  Object.freeze({ surah: 2, ayah: 261 }),
  Object.freeze({ surah: 2, ayah: 274 }),
  Object.freeze({ surah: 2, ayah: 286 }),
  Object.freeze({ surah: 3, ayah: 8 }),
  Object.freeze({ surah: 3, ayah: 16 }),
  Object.freeze({ surah: 3, ayah: 38 }),
  Object.freeze({ surah: 3, ayah: 92 }),
  Object.freeze({ surah: 3, ayah: 134 }),
  Object.freeze({ surah: 3, ayah: 159 }),
  Object.freeze({ surah: 3, ayah: 200 }),
  Object.freeze({ surah: 7, ayah: 23 }),
  Object.freeze({ surah: 7, ayah: 156 }),
  Object.freeze({ surah: 10, ayah: 62 }),
  Object.freeze({ surah: 13, ayah: 28 }),
  Object.freeze({ surah: 14, ayah: 40 }),
  Object.freeze({ surah: 15, ayah: 49 }),
  Object.freeze({ surah: 16, ayah: 97 }),
  Object.freeze({ surah: 17, ayah: 24 }),
  Object.freeze({ surah: 18, ayah: 10 }),
  Object.freeze({ surah: 20, ayah: 114 }),
  Object.freeze({ surah: 21, ayah: 83 }),
  Object.freeze({ surah: 21, ayah: 107 }),
  Object.freeze({ surah: 23, ayah: 118 }),
  Object.freeze({ surah: 25, ayah: 74 }),
  Object.freeze({ surah: 27, ayah: 19 }),
  Object.freeze({ surah: 29, ayah: 69 }),
  Object.freeze({ surah: 33, ayah: 41 }),
  Object.freeze({ surah: 39, ayah: 53 }),
  Object.freeze({ surah: 40, ayah: 60 }),
  Object.freeze({ surah: 42, ayah: 25 }),
  Object.freeze({ surah: 57, ayah: 18 }),
  Object.freeze({ surah: 59, ayah: 10 }),
  Object.freeze({ surah: 65, ayah: 3 }),
  Object.freeze({ surah: 94, ayah: 5 })
]);

let memLastVerseKey = '';

function defaultSessionStorage() {
  try {
    return typeof sessionStorage !== 'undefined' ? sessionStorage : null;
  } catch {
    return null;
  }
}

export function verseRefKey(ref) {
  return ref ? `${ref.surah}:${ref.ayah}` : '';
}

export function readLastHomeVerseKey(storage = defaultSessionStorage()) {
  if (memLastVerseKey) return memLastVerseKey;
  if (storage) {
    try {
      const val = storage.getItem(LAST_HOME_VERSE_KEY);
      if (typeof val === 'string' && val.includes(':')) return val;
    } catch {
      // Fall back to in-memory tracking
    }
  }
  return '';
}

export function writeLastHomeVerseKey(key, storage = defaultSessionStorage()) {
  memLastVerseKey = String(key || '');
  if (storage) {
    try {
      storage.setItem(LAST_HOME_VERSE_KEY, memLastVerseKey);
    } catch {
      // Ignore storage restrictions
    }
  }
}

export function pickNextHomeVerseRef({
  refs = HOME_VERSE_REFS,
  storage = defaultSessionStorage(),
  rng = Math.random
} = {}) {
  const pool = Array.isArray(refs) && refs.length ? refs : [FALLBACK_HOME_VERSE];
  if (pool.length === 1) {
    const only = pool[0];
    writeLastHomeVerseKey(verseRefKey(only), storage);
    return only;
  }
  const prevKey = readLastHomeVerseKey(storage);
  const candidates = pool.filter(r => verseRefKey(r) !== prevKey);
  const list = candidates.length ? candidates : pool;
  const raw = Number(rng());
  const clamped = Number.isFinite(raw) ? Math.min(0.999999, Math.max(0, raw)) : 0;
  const picked = list[Math.floor(clamped * list.length)];
  writeLastHomeVerseKey(verseRefKey(picked), storage);
  return picked;
}

export function resolveHomeVerseFromQuran(quranData, ref) {
  if (!Array.isArray(quranData) || !ref) return null;
  const surah = quranData.find(s => s && s.number === ref.surah);
  if (!surah || !Array.isArray(surah.ayahs)) return null;
  const ayah = surah.ayahs.find(a => a && a.numberInSurah === ref.ayah);
  if (!ayah || typeof ayah.text !== 'string' || !ayah.text.trim()) return null;
  const rawText = ayah.text.replace(/^\uFEFF/, '');
  const cleanName = String(surah.name || '').trim();
  const displaySurah = cleanName.startsWith('سورة') ? cleanName : `سورة ${cleanName}`;
  return {
    surah: surah.number,
    ayah: ayah.numberInSurah,
    surahName: displaySurah,
    text: rawText
  };
}
