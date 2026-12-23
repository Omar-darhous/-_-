import { normalizeValidTimestamp } from './recitation-share.js';
import { formatDurationAr } from './recitation-progress.js';

export const RAMADAN_MEDIA_FILE = 'grandfather-ramadan.mp4';
export const RAMADAN_DURATION_SEC = 727.38585;
export const RAMADAN_SHARE_TITLE = 'ابتهالات رمضان بصوت الحاج حسن الشافعي رحمه الله';

export function parseRamadanHash(hash = '', durationSec = RAMADAN_DURATION_SEC) {
  const raw = String(hash || '').replace(/^#/, '');
  const qIndex = raw.indexOf('?');
  const pathPart = qIndex === -1 ? raw : raw.slice(0, qIndex);
  const queryPart = qIndex === -1 ? '' : raw.slice(qIndex + 1);
  const segments = pathPart.split('/').filter(Boolean);
  const page = segments[0] || 'home';

  let timestampSec = null;
  let invalid = false;

  if (page === 'ramadan' && queryPart) {
    // Reject malformed hashes containing extra '?' delimiters (e.g. #ramadan?t=270?t=5)
    if (queryPart.includes('?')) {
      return { page, timestampSec: null, invalid: true };
    }
    try {
      const params = new URLSearchParams(queryPart);
      const allT = params.getAll('t');
      if (allT.length > 1) {
        invalid = true;
      } else if (allT.length === 1) {
        const rawT = allT[0];
        const validT = normalizeValidTimestamp(rawT, durationSec);
        if (validT !== null) timestampSec = validT;
        else invalid = true;
      }
    } catch {
      invalid = true;
    }
  }

  return { page, timestampSec, invalid };
}

export function buildRamadanShareUrl(
  timestampSec = null,
  baseHref = (typeof location !== 'undefined' ? location.href : ''),
  durationSec = RAMADAN_DURATION_SEC
) {
  if (!baseHref) return '';
  try {
    const u = new URL(baseHref);
    // Remove unrelated query params (e.g., season preview, tracking params)
    u.search = '';
    if (timestampSec !== null && timestampSec !== undefined && timestampSec !== '') {
      const candidate = typeof timestampSec === 'number' && Number.isFinite(timestampSec)
        ? Math.floor(timestampSec)
        : timestampSec;
      const validT = normalizeValidTimestamp(candidate, durationSec);
      u.hash = validT !== null ? `ramadan?t=${validT}` : 'ramadan';
    } else {
      u.hash = 'ramadan';
    }
    return u.href;
  } catch {
    return '';
  }
}

export function buildRamadanShareMessage(timestampSec = null, shareUrl = '', durationSec = RAMADAN_DURATION_SEC) {
  const lines = [
    `🌙 ${RAMADAN_SHARE_TITLE}`,
    '',
    'اللهم اغفر له وارحمه، واجعل قبره روضةً من رياض الجنة.'
  ];
  if (timestampSec !== null && timestampSec !== undefined && timestampSec !== '') {
    const candidate = typeof timestampSec === 'number' && Number.isFinite(timestampSec)
      ? Math.floor(timestampSec)
      : timestampSec;
    const validT = normalizeValidTimestamp(candidate, durationSec);
    if (validT !== null) {
      lines.push('', `شاهد الابتهالات من الدقيقة ${formatDurationAr(validT)}`);
    }
  }
  if (shareUrl) {
    lines.push('', String(shareUrl));
  }
  return lines.join('\n');
}

export function buildRamadanWhatsAppUrl(shareUrl, timestampSec = null, durationSec = RAMADAN_DURATION_SEC) {
  const message = buildRamadanShareMessage(timestampSec, shareUrl, durationSec);
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}
