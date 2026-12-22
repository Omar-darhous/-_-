export function normalizeValidTimestamp(raw, durationSec) {
  if (raw === null || raw === undefined || raw === '') return null;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!/^\d+$/.test(trimmed)) return null;
    raw = Number(trimmed);
  }
  if (typeof raw !== 'number' || !Number.isFinite(raw) || !Number.isSafeInteger(raw) || raw < 0) return null;
  const maxDur = Number.isFinite(durationSec) && durationSec > 0 ? durationSec : Infinity;
  if (raw >= maxDur) return null;
  return raw;
}

export function parseRecitationHash(hash = '', readings = []) {
  const raw = String(hash || '').replace(/^#/, '');
  const [pathPart, queryPart = ''] = raw.split('?');
  const segments = pathPart.split('/').filter(Boolean);
  const page = segments[0] || 'home';
  const surah = segments[1] ? Number(segments[1]) : null;
  const pageIndex = segments[2] !== undefined ? Number(segments[2]) : null;

  let trackId = null;
  let timestampSec = null;
  let reading = null;
  let invalid = false;

  if (page === 'recitations' && queryPart) {
    try {
      const params = new URLSearchParams(queryPart);
      const rawTrack = params.get('track');
      if (rawTrack !== null) {
        const cleanId = rawTrack.trim();
        const found = Array.isArray(readings) ? readings.find(r => r && r.id === cleanId) : null;
        if (found) {
          trackId = found.id;
          reading = found;
          const rawT = params.get('t');
          if (rawT !== null && rawT.trim() !== '') {
            const validT = normalizeValidTimestamp(rawT, found.durationSec);
            if (validT !== null) timestampSec = validT;
            else invalid = true;
          }
        } else {
          invalid = true;
        }
      }
    } catch {
      invalid = true;
    }
  }

  return { page, surah, pageIndex, trackId, reading, timestampSec, invalid };
}

export function buildShareUrl(reading, timestampSec = null, baseHref = (typeof location !== 'undefined' ? location.href : '')) {
  if (!reading?.id || !baseHref) return '';
  try {
    const u = new URL(baseHref);
    // Strip development-only season preview and any unrelated query params
    u.search = '';
    const params = new URLSearchParams();
    params.set('track', reading.id);
    if (timestampSec !== null && timestampSec !== undefined && timestampSec !== '') {
      const candidate = typeof timestampSec === 'number' && Number.isFinite(timestampSec)
        ? Math.floor(timestampSec)
        : timestampSec;
      const validT = normalizeValidTimestamp(candidate, reading.durationSec);
      if (validT !== null) params.set('t', String(validT));
    }
    u.hash = `recitations?${params.toString()}`;
    return u.href;
  } catch {
    return '';
  }
}

export function buildShareMessage(reading) {
  const title = reading?.title || 'تلاوة من القرآن الكريم';
  return `استمع إلى ${title} بصوت الحاج حسن الشافعي، رحمه الله.\n\nاللهم اغفر له وارحمه، واجعل القرآن نورًا في قبره.\n\nصدقة جارية على أرواح أحبتنا.`;
}

export function buildWhatsAppUrl(reading, shareUrl) {
  const text = `${buildShareMessage(reading)}\n\n${shareUrl || ''}`.trim();
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}
