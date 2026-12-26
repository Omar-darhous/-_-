import { splitBismillahDisplay } from './data.js';

export const QURAN_BOOKMARKS_KEY = 'quran-bookmarks-v1';
export const LEGACY_BOOKMARK_KEY = 'bookmark';
export const PROD_QURAN_BASE_URL = 'https://sadaqahjariyah-sigma.vercel.app';

export function toArabicDigits(n) {
  return Number(n).toLocaleString('ar-EG');
}

export function isValidSurahAyah(surah, ayah, quranData) {
  if (!Array.isArray(quranData) || quranData.length !== 114) return false;
  if (typeof surah !== 'number' || typeof ayah !== 'number') return false;
  if (!Number.isSafeInteger(surah) || !Number.isSafeInteger(ayah)) return false;
  if (surah < 1 || surah > 114) return false;
  const s = quranData[surah - 1];
  return Boolean(s && Array.isArray(s.ayahs) && ayah >= 1 && ayah <= s.ayahs.length);
}

function getSafeStorage(storage) {
  if (storage) return storage;
  try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch { return null; }
}

function normalizeBookmarkEntry(raw, quranData) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const s = typeof raw.surah === 'string' && /^\d+$/.test(raw.surah.trim()) ? Number(raw.surah.trim()) : raw.surah;
  const a = typeof raw.ayah === 'string' && /^\d+$/.test(raw.ayah.trim()) ? Number(raw.ayah.trim()) : raw.ayah;
  if (!isValidSurahAyah(s, a, quranData)) return null;
  const savedAt = typeof raw.savedAt === 'number' && Number.isFinite(raw.savedAt) ? raw.savedAt : Date.now();
  return { id: `${s}:${a}`, surah: s, ayah: a, savedAt };
}

function persistBookmarks(items, storage) {
  const st = getSafeStorage(storage);
  if (!st) return { ok: false, error: 'التخزين المحلي غير متاح في هذا المتصفح.' };
  try {
    st.setItem(QURAN_BOOKMARKS_KEY, JSON.stringify(items));
    return { ok: true, error: '' };
  } catch {
    return { ok: false, error: 'تعذّر حفظ العلامات في مساحة التخزين المحلية.' };
  }
}

export function loadQuranBookmarks(quranData, storage = null) {
  const st = getSafeStorage(storage);
  const items = [];
  const seen = new Set();
  let migrated = false;
  let error = '';

  if (st) {
    let rawList = null;
    let readFailed = false;
    try {
      rawList = st.getItem(QURAN_BOOKMARKS_KEY);
    } catch {
      readFailed = true;
      error = 'تعذّر قراءة العلامات المحفوظة.';
    }

    if (!readFailed && rawList !== null) {
      try {
        const parsed = JSON.parse(rawList);
        if (Array.isArray(parsed)) {
          for (const entry of parsed) {
            const norm = normalizeBookmarkEntry(entry, quranData);
            if (norm && !seen.has(norm.id)) {
              seen.add(norm.id);
              items.push(norm);
            }
          }
        } else {
          error = 'تعذّر قراءة بعض العلامات المحفوظة.';
        }
      } catch {
        error = 'تعذّر قراءة بعض العلامات المحفوظة.';
      }
    } else if (!readFailed && rawList === null) {
      // First-time initialization: migrate legacy bookmark ONCE without modifying it,
      // and persist initialized collection (even when empty) so deleted bookmarks never re-import.
      try {
        const rawLegacy = st.getItem(LEGACY_BOOKMARK_KEY);
        if (rawLegacy) {
          const legacyNorm = normalizeBookmarkEntry(JSON.parse(rawLegacy), quranData);
          if (legacyNorm && !seen.has(legacyNorm.id)) {
            seen.add(legacyNorm.id);
            items.unshift(legacyNorm);
            migrated = true;
          }
        }
      } catch {}

      const res = persistBookmarks(items, st);
      if (!res.ok && !error) error = res.error;
    }
  }

  return { items, migrated, error };
}

export function hasQuranBookmark(items, surah, ayah) {
  if (!Array.isArray(items)) return false;
  const id = `${surah}:${ayah}`;
  return items.some(item => item && item.id === id);
}

export function addQuranBookmark(items, surah, ayah, quranData, storage = null) {
  const list = Array.isArray(items) ? [...items] : [];
  if (!isValidSurahAyah(surah, ayah, quranData)) {
    return { ok: false, blocked: false, items: list, added: false, error: 'بيانات الآية غير صالحة.' };
  }
  const fresh = loadQuranBookmarks(quranData, storage);
  if (fresh.error) {
    return { ok: false, blocked: true, items: list, added: false, error: 'تعذّر قراءة العلامات المحفوظة؛ تم إيقاف التعديل لحماية بياناتك.' };
  }
  const base = fresh.items;
  const id = `${surah}:${ayah}`;
  if (base.some(item => item && item.id === id)) {
    return { ok: true, blocked: false, items: base, added: false, error: '' };
  }
  const next = [{ id, surah, ayah, savedAt: Date.now() }, ...base];
  const saved = persistBookmarks(next, storage);
  return { ok: saved.ok, blocked: false, items: saved.ok ? next : base, added: saved.ok, error: saved.error };
}

export function removeQuranBookmark(items, surah, ayah, quranData = null, storage = null) {
  // Support legacy 4-arg signature removeQuranBookmark(items, surah, ayah, storage)
  if (quranData && !Array.isArray(quranData) && typeof quranData.getItem === 'function') {
    storage = quranData;
    quranData = null;
  }
  const list = Array.isArray(items) ? [...items] : [];
  const st = getSafeStorage(storage);
  let base = list;
  if (Array.isArray(quranData)) {
    const fresh = loadQuranBookmarks(quranData, st);
    if (fresh.error) {
      return { ok: false, blocked: true, items: list, removed: false, error: 'تعذّر قراءة العلامات المحفوظة؛ تم إيقاف الحذف لحماية بياناتك.' };
    }
    base = fresh.items;
  } else if (st) {
    try {
      const raw = st.getItem(QURAN_BOOKMARKS_KEY);
      if (raw !== null) {
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) {
          return { ok: false, blocked: true, items: list, removed: false, error: 'تعذّر قراءة العلامات المحفوظة؛ تم إيقاف الحذف لحماية بياناتك.' };
        }
        base = parsed.filter(item => item && typeof item === 'object' && !Array.isArray(item) && typeof item.id === 'string');
      }
    } catch {
      return { ok: false, blocked: true, items: list, removed: false, error: 'تعذّر قراءة العلامات المحفوظة؛ تم إيقاف الحذف لحماية بياناتك.' };
    }
  }
  const id = `${surah}:${ayah}`;
  const next = base.filter(item => item && item.id !== id);
  if (next.length === base.length) {
    return { ok: true, blocked: false, items: base, removed: false, error: '' };
  }
  const saved = persistBookmarks(next, st);
  return { ok: saved.ok, blocked: false, items: saved.ok ? next : base, removed: saved.ok, error: saved.error };
}

export function toggleQuranBookmark(items, surah, ayah, quranData, storage = null) {
  const fresh = loadQuranBookmarks(quranData, storage);
  if (fresh.error) {
    const list = Array.isArray(items) ? [...items] : [];
    return { ok: false, blocked: true, items: list, bookmarked: hasQuranBookmark(list, surah, ayah), error: 'تعذّر قراءة العلامات المحفوظة؛ تم إيقاف التعديل لحماية بياناتك.' };
  }
  if (hasQuranBookmark(fresh.items, surah, ayah)) {
    const res = removeQuranBookmark(fresh.items, surah, ayah, quranData, storage);
    return { ...res, bookmarked: res.ok ? false : true };
  }
  const res = addQuranBookmark(fresh.items, surah, ayah, quranData, storage);
  return { ...res, bookmarked: res.ok ? true : false };
}

export function buildAyahShareUrl(surah, ayah) {
  return `${PROD_QURAN_BASE_URL}/#quran/${Number(surah)}/${Number(ayah)}`;
}

export function getExactAyahCopyData(quranData, surahNum, ayahNum) {
  if (!isValidSurahAyah(surahNum, ayahNum, quranData)) return null;
  const surah = quranData[surahNum - 1];
  const ayahObj = surah.ayahs[ayahNum - 1];
  const { text } = splitBismillahDisplay(ayahObj.text, surahNum, ayahNum);
  const ayahAr = toArabicDigits(ayahNum);
  const url = buildAyahShareUrl(surahNum, ayahNum);
  const copyText = `﴿${text}﴾\n— ${surah.name}، الآية ${ayahAr}`;
  const shareText = `${copyText}\n\nصدقة جارية`;
  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(`${shareText}\n${url}`)}`;
  return {
    surah: surahNum,
    ayah: ayahNum,
    surahName: surah.name,
    juz: ayahObj.juz,
    page: ayahObj.page,
    ayahText: text,
    copyText,
    shareText,
    url,
    whatsappUrl
  };
}
