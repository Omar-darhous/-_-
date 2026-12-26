import { normalize } from './data.js';

export function toWesternDigits(input) {
  return String(input ?? '')
    .replace(/[\u0660-\u0669]/g, ch => String(ch.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, ch => String(ch.charCodeAt(0) - 0x06F0));
}

// Search-only normalization (never modifies canonical Quran text or shared data.js normalize).
function normalizeSearchText(input) {
  return normalize(toWesternDigits(input))
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ')
    .trim();
}

export function buildQuranIndexMeta(quran) {
  if (!Array.isArray(quran) || quran.length === 0) {
    return { surahs: [], juzs: [], pages: [], counts: { surahs: 0, juzs: 0, pages: 0 } };
  }
  const surahs = [];
  const juzMap = new Map();
  const pageMap = new Map();

  for (const chapter of quran) {
    if (!chapter || !Array.isArray(chapter.ayahs) || chapter.ayahs.length === 0) continue;
    const first = chapter.ayahs[0];
    surahs.push({
      number: chapter.number,
      name: chapter.name,
      revelationType: chapter.revelationType,
      ayahCount: chapter.ayahs.length,
      startPage: first.page,
      startJuz: first.juz
    });
    for (const ayah of chapter.ayahs) {
      if (!juzMap.has(ayah.juz)) {
        juzMap.set(ayah.juz, {
          juz: ayah.juz,
          startSurah: chapter.number,
          startSurahName: chapter.name,
          startAyah: ayah.numberInSurah,
          startPage: ayah.page
        });
      }
      if (!pageMap.has(ayah.page)) {
        pageMap.set(ayah.page, {
          page: ayah.page,
          startSurah: chapter.number,
          startSurahName: chapter.name,
          startAyah: ayah.numberInSurah,
          juz: ayah.juz
        });
      }
    }
  }

  const juzs = [...juzMap.values()].sort((a, b) => a.juz - b.juz);
  const pages = [...pageMap.values()].sort((a, b) => a.page - b.page);
  return {
    surahs,
    juzs,
    pages,
    counts: { surahs: surahs.length, juzs: juzs.length, pages: pages.length }
  };
}

function parseStrictPositiveInt(value) {
  if (typeof value === 'number') {
    return Number.isInteger(value) && value >= 1 ? value : null;
  }
  if (typeof value === 'string') {
    const trimmed = toWesternDigits(value).trim();
    if (!/^\d+$/.test(trimmed)) return null;
    const numVal = Number(trimmed);
    return Number.isSafeInteger(numVal) && numVal >= 1 ? numVal : null;
  }
  return null;
}

export function validateSavedBookmark(bookmark, quran) {
  if (!bookmark || typeof bookmark !== 'object' || Array.isArray(bookmark) || !Array.isArray(quran)) {
    return null;
  }
  const surahNum = parseStrictPositiveInt(bookmark.surah);
  const ayahNum = parseStrictPositiveInt(bookmark.ayah);
  if (!surahNum || !ayahNum || surahNum > quran.length) return null;
  const surah = quran[surahNum - 1];
  if (!surah || !Array.isArray(surah.ayahs) || ayahNum > surah.ayahs.length) return null;
  const ayah = surah.ayahs[ayahNum - 1];
  if (!ayah) return null;
  return {
    surah: surah.number,
    ayah: ayah.numberInSurah,
    name: surah.name,
    juz: ayah.juz,
    page: ayah.page
  };
}

export function validatePageJumpInput(raw, totalPages = 604) {
  const cleaned = toWesternDigits(String(raw ?? '')).trim();
  if (!/^\d+$/.test(cleaned)) {
    return { ok: false, error: 'يرجى إدخال رقم صفحة صحيح.' };
  }
  const page = Number(cleaned);
  if (!Number.isInteger(page) || page < 1 || page > totalPages) {
    return { ok: false, error: `رقم الصفحة يجب أن يكون بين ١ و${totalPages.toLocaleString('ar-EG')}.` };
  }
  return { ok: true, page };
}

export function searchQuranIndex(rawQuery, meta) {
  const trimmed = String(rawQuery ?? '').trim();
  if (!trimmed) {
    return {
      mode: 'all',
      surahs: meta.surahs,
      juzMatch: null,
      pageMatch: null,
      invalidHint: ''
    };
  }

  const norm = normalizeSearchText(trimmed);

  // Explicit Juz query: جزء ٢ / الجزء 2 / ج 2
  const juzExplicit = /^(?:(?:ال)?جزء|ج)\s*(\d+)$/.exec(norm);
  if (juzExplicit) {
    const n = Number(juzExplicit[1]);
    const match = meta.juzs.find(j => j.juz === n) || null;
    return {
      mode: 'explicit-juz',
      surahs: [],
      juzMatch: match,
      pageMatch: null,
      invalidHint: match ? '' : 'الجزء المطلوب غير موجود (من ١ إلى ٣٠).'
    };
  }

  // Explicit Page query: صفحة ٤٢ / الصفحة 42 / ص 42
  const pageExplicit = /^(?:(?:ال)?صفحه|ص)\s*(\d+)$/.exec(norm);
  if (pageExplicit) {
    const n = Number(pageExplicit[1]);
    const match = meta.pages.find(p => p.page === n) || null;
    return {
      mode: 'explicit-page',
      surahs: [],
      juzMatch: null,
      pageMatch: match,
      invalidHint: match ? '' : 'رقم الصفحة غير صحيح (من ١ إلى ٦٠٤).'
    };
  }

  // Explicit Surah by number: سورة ٢ / سورة 2 / سوره 2
  const surahExplicitNum = /^سوره\s+(\d+)$/.exec(norm);
  if (surahExplicitNum) {
    const n = Number(surahExplicitNum[1]);
    const match = meta.surahs.filter(s => s.number === n);
    return {
      mode: 'explicit-surah-num',
      surahs: match,
      juzMatch: null,
      pageMatch: null,
      invalidHint: match.length ? '' : 'رقم السورة غير صحيح (من ١ إلى ١١٤).'
    };
  }

  // Pure numeric query: matches surah 1–114, juz 1–30, page 1–604
  if (/^\d+$/.test(norm)) {
    const n = Number(norm);
    const surahMatches = meta.surahs.filter(s => s.number === n);
    const juzMatch = n >= 1 && n <= meta.juzs.length ? meta.juzs[n - 1] : null;
    const pageMatch = n >= 1 && n <= meta.pages.length ? meta.pages[n - 1] : null;
    return {
      mode: 'numeric',
      surahs: surahMatches,
      juzMatch,
      pageMatch,
      invalidHint: !surahMatches.length && !pageMatch ? 'لا توجد نتيجة مطابقة لهذا الرقم.' : ''
    };
  }

  // Ranked text search across surah names (exact -> prefix -> substring, stable order within each bucket)
  const stripped = norm.replace(/^سوره(?:\s+|$)/, '').trim();
  if (!stripped) {
    return {
      mode: 'text',
      surahs: meta.surahs,
      juzMatch: null,
      pageMatch: null,
      invalidHint: ''
    };
  }
  const exact = [];
  const prefix = [];
  const substring = [];

  for (const s of meta.surahs) {
    const sNorm = normalizeSearchText(s.name);
    if (sNorm === stripped) {
      exact.push(s);
    } else if (sNorm.startsWith(stripped)) {
      prefix.push(s);
    } else if (sNorm.includes(stripped)) {
      substring.push(s);
    }
  }

  const matches = [...exact, ...prefix, ...substring];
  return {
    mode: 'text',
    surahs: matches,
    juzMatch: null,
    pageMatch: null,
    invalidHint: matches.length ? '' : 'لا توجد سورة مطابقة لبحثك.'
  };
}
