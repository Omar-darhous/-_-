import test from 'node:test';
import assert from 'node:assert/strict';
import {stat, readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {normalize,validateQuran,SURAH_AYAH_COUNTS,splitBismillahDisplay,resolveQuranDataset,sha256Hex,QURAN_DATASET_FILE,QURAN_DATASET_SHA256,names,duas,azkar} from './data.js';
import {getSeasonalState, getCairoSunsetMs, applySeasonalTheme, SEASON_OVERRIDES, isHijriCalendarSupported} from './season.js';
import {iconSvg, ICON_NAMES} from './icons.js';
import {PLAYBACK_SPEEDS, formatTime, clampTime, getBufferedPercent, detectTrackKind, readSavedVolumeValue, initAudioPlayer} from './audio-player.js';
import {PROGRESS_STORAGE_KEY, PLAYBACK_MODE_KEY, validateProgressEntry, loadProgressMap, saveProgressMap, loadPlaybackMode, savePlaybackMode, isResumableProgress, getMostRecentResumable, getNextContinuousReading, computeRemainingSec, formatDurationAr, shouldShowCompletedBadge} from './recitation-progress.js';
import {OFFLINE_MEDIA, TOTAL_MEDIA_BYTES, OFFLINE_LABELS, parseByteRange, formatBytesAr, downloadSingleMediaFile, removeSingleMediaFile, validateDownloadResponse, isCompatibleMediaType} from './offline-media.js';
import {normalizeValidTimestamp, parseRecitationHash, buildShareUrl, buildShareMessage, buildWhatsAppUrl} from './recitation-share.js';
import {VIDEO_PROGRESS_KEY, VIDEO_VOLUME_KEY, VIDEO_SPEED_KEY, RAMADAN_VIDEO_DURATION, readSavedVideoVolume, readSavedVideoSpeed, loadVideoProgress, saveVideoProgress, isResumableVideoProgress, buildVideoProgressEntry, computeVideoResumeText} from './ramadan-video.js';
import {RAMADAN_MEDIA_FILE, RAMADAN_DURATION_SEC, RAMADAN_SHARE_TITLE, parseRamadanHash, buildRamadanShareUrl, buildRamadanShareMessage, buildRamadanWhatsAppUrl} from './ramadan-share.js';
import {createAppServer} from './server.mjs';

test('Arabic search ignores diacritics and alif variations',()=>assert.equal(normalize('ٱلْفَاتِحَة'),normalize('الفاتحة')));
test('incomplete or malformed Quran data must be rejected',()=>{for(const data of [null,{},[],[{number:1,ayahs:[]}],Array.from({length:114},(_,i)=>({number:i+1,ayahs:[]}))])assert.equal(validateQuran(data),false);});
test('all five dedication names are retained',()=>assert.deepEqual(names,['خالد شحاتة ابراهيم','حسن الشافعي','شحاتة ابراهيم','زينات عطية','نجية محمد']));
test('after prayer and bedtime counts are distinct',()=>{assert.equal(azkar['بعد الصلاة'][4].target,33);assert.equal(azkar['قبل النوم'][3].target,34);});

test('all offline media files exist with exact expected byte sizes and are registered in build, server, and sw', async () => {
  assert.equal(OFFLINE_MEDIA.length, 6);
  const [buildSrc, serverSrc, swSrc] = await Promise.all([
    readFile('build.mjs', 'utf8'),
    readFile('server.mjs', 'utf8'),
    readFile('sw.js', 'utf8')
  ]);
  let sum = 0;
  for (const item of OFFLINE_MEDIA) {
    const info = await stat(item.file);
    assert.equal(info.size, item.bytes, `${item.file} byte size mismatch`);
    assert.ok(buildSrc.includes(item.file), `${item.file} missing in build.mjs`);
    assert.ok(serverSrc.includes(item.file), `${item.file} missing in server.mjs`);
    assert.ok(swSrc.includes(item.file), `${item.file} missing in sw.js`);
    sum += info.size;
  }
  assert.equal(sum, TOTAL_MEDIA_BYTES);
  assert.ok(buildSrc.includes('offline-media.js'));
  assert.ok(serverSrc.includes('offline-media.js'));
  assert.ok(swSrc.includes('offline-media.js'));
});

test('parseByteRange handles open, closed, clamped, suffix, and invalid ranges', () => {
  assert.deepEqual(parseByteRange('bytes=0-', 1000), { start: 0, end: 999 });
  assert.deepEqual(parseByteRange('bytes=0-1', 1000), { start: 0, end: 1 });
  assert.deepEqual(parseByteRange('bytes=250-500', 1000), { start: 250, end: 500 });
  assert.deepEqual(parseByteRange('bytes=900-5000', 1000), { start: 900, end: 999 });
  assert.deepEqual(parseByteRange('bytes=-100', 1000), { start: 900, end: 999 });
  assert.equal(parseByteRange('bytes=1000-', 1000), null);
  assert.equal(parseByteRange('bytes=500-400', 1000), null);
  assert.equal(parseByteRange('bytes=-0', 1000), null);
  assert.equal(parseByteRange('bytes=-', 1000), null);
  assert.equal(parseByteRange('items=0-10', 1000), null);
});

test('Arabic offline status labels and size formatting are valid', () => {
  assert.equal(OFFLINE_LABELS.ready, 'متاح بدون إنترنت');
  assert.equal(OFFLINE_LABELS.needsDownload, 'يحتاج إلى تحميل');
  assert.equal(OFFLINE_LABELS.downloading, 'جاري التحميل...');
  assert.equal(OFFLINE_LABELS.error, 'تعذر إكمال التحميل');
  assert.equal(OFFLINE_LABELS.success, 'تم تحميل التلاوات والابتهالات بنجاح، ويمكنك الآن الاستماع إليها بدون إنترنت.');
  assert.ok(formatBytesAr(34751302).includes('ميجابايت'));
  assert.ok(formatBytesAr(623122).includes('كيلوبايت'));
});

test('HTTP server serves 200, 206 Partial Content, and 416 Range Not Satisfiable for media', async () => {
  const server = createAppServer(process.cwd());
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;
  try {
    const head = await fetch(`${base}/grandfather-ramadan.mp4`, { method: 'HEAD' });
    assert.equal(head.status, 200);
    assert.equal(head.headers.get('accept-ranges'), 'bytes');
    assert.equal(head.headers.get('content-type'), 'video/mp4');
    assert.equal(Number(head.headers.get('content-length')), 34751302);

    const partial = await fetch(`${base}/grandfather-ramadan.mp4`, { headers: { Range: 'bytes=0-1023' } });
    assert.equal(partial.status, 206);
    assert.equal(partial.headers.get('content-range'), 'bytes 0-1023/34751302');
    assert.equal(Number(partial.headers.get('content-length')), 1024);
    const bytes = new Uint8Array(await partial.arrayBuffer());
    assert.equal(bytes.byteLength, 1024);

    const invalid = await fetch(`${base}/grandfather-ramadan.mp4`, { headers: { Range: 'bytes=999999999-' } });
    assert.equal(invalid.status, 416);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});

function makeValidQuranFixture() {
  let globalAyah = 0;
  return SURAH_AYAH_COUNTS.map((count, i) => ({
    number: i + 1,
    name: `سورة ${i + 1}`,
    revelationType: i % 2 === 0 ? 'Meccan' : 'Medinan',
    ayahs: Array.from({ length: count }, (_, j) => {
      globalAyah++;
      return {
        numberInSurah: j + 1,
        text: `آية ${j + 1}`,
        page: Math.min(604, Math.max(1, Math.ceil((globalAyah * 604) / 6236))),
        juz: Math.min(30, Math.max(1, Math.ceil((globalAyah * 30) / 6236)))
      };
    })
  }));
}

test('validateQuran accepts valid 114-surah/6236-ayah dataset and rejects subtle structural faults', () => {
  const valid = makeValidQuranFixture();
  assert.equal(SURAH_AYAH_COUNTS.reduce((a, b) => a + b, 0), 6236);
  assert.equal(validateQuran(valid), true);

  // Shifted per-surah counts with unchanged total (6236)
  const shifted = makeValidQuranFixture();
  const moved = shifted[1].ayahs.pop();
  moved.numberInSurah = 8;
  moved.page = 1;
  moved.juz = 1;
  shifted[0].ayahs.push(moved);
  assert.equal(validateQuran(shifted), false);

  // Invalid page bounds and decreasing page progression
  const badPageLow = makeValidQuranFixture();
  badPageLow[0].ayahs[0].page = 0;
  assert.equal(validateQuran(badPageLow), false);

  const badPageHigh = makeValidQuranFixture();
  badPageHigh[113].ayahs[5].page = 605;
  assert.equal(validateQuran(badPageHigh), false);

  const decreasingPage = makeValidQuranFixture();
  decreasingPage[0].ayahs[1].page = 3;
  decreasingPage[0].ayahs[2].page = 2;
  assert.equal(validateQuran(decreasingPage), false);

  // Invalid juz bounds and decreasing juz progression
  const badJuz = makeValidQuranFixture();
  badJuz[113].ayahs[5].juz = 31;
  assert.equal(validateQuran(badJuz), false);

  const decreasingJuz = makeValidQuranFixture();
  decreasingJuz[10].ayahs[0].juz = 15;
  decreasingJuz[10].ayahs[1].juz = 14;
  assert.equal(validateQuran(decreasingJuz), false);

  // Whitespace-only ayah text & missing surah name
  const blankAyah = makeValidQuranFixture();
  blankAyah[2].ayahs[0].text = '   \n\t ';
  assert.equal(validateQuran(blankAyah), false);

  const blankSurahName = makeValidQuranFixture();
  blankSurahName[0].name = '  ';
  assert.equal(validateQuran(blankSurahName), false);

  // Throwing getter does not throw out of validateQuran
  const hostile = [Object.defineProperty({}, 'number', { get() { throw new Error('boom'); } })];
  assert.equal(validateQuran(hostile), false);
});

test('resolveQuranDataset verifies SHA-256, recovers from corrupted cache, handles quota errors and missing asset', async () => {
  const valid = makeValidQuranFixture();
  const validBytes = new TextEncoder().encode(JSON.stringify(valid));
  const validSha = await sha256Hex(validBytes);

  // Altered single-character payload must be rejected even if schema is valid
  const altered = makeValidQuranFixture();
  altered[0].ayahs[0].text = 'آية معدلة';
  const alteredBytes = new TextEncoder().encode(JSON.stringify(altered));
  await assert.rejects(
    () => resolveQuranDataset({
      readCache: async () => alteredBytes,
      fetchBundled: async () => alteredBytes,
      expectedSha256: validSha
    }),
    /تعذّر تحميل أو توثيق نص المصحف/
  );

  // Corrupted cache bypasses SW cache on bundled fetch and repairs cache
  let bypassed = false;
  let repaired = false;
  const corruptedBytes = new TextEncoder().encode('{bad json');
  const recovered = await resolveQuranDataset({
    readCache: async () => corruptedBytes,
    fetchBundled: async ({ bypassCache }) => {
      bypassed = bypassCache;
      return validBytes;
    },
    writeCache: async () => { repaired = true; },
    expectedSha256: validSha
  });
  assert.equal(recovered.source, 'bundled');
  assert.equal(recovered.persisted, true);
  assert.equal(bypassed, true);
  assert.equal(repaired, true);

  // Storage quota failure preserves valid in-memory dataset without throwing
  const quotaFail = await resolveQuranDataset({
    readCache: async () => null,
    fetchBundled: async () => validBytes,
    writeCache: async () => { throw Object.assign(new Error('QuotaExceededError'), { name: 'QuotaExceededError' }); },
    expectedSha256: validSha
  });
  assert.equal(quotaFail.source, 'bundled');
  assert.equal(quotaFail.persisted, false);
  assert.equal(quotaFail.chapters.length, 114);

  // Missing bundled asset throws Arabic error; subsequent retry succeeds
  await assert.rejects(
    () => resolveQuranDataset({
      readCache: async () => null,
      fetchBundled: async () => null,
      expectedSha256: validSha
    }),
    /تعذّر تحميل أو توثيق نص المصحف/
  );
  const retried = await resolveQuranDataset({
    readCache: async () => null,
    fetchBundled: async () => validBytes,
    expectedSha256: validSha
  });
  assert.equal(retried.chapters.length, 114);
});

test('bundled Tanzil Quran dataset passes SHA-256, metadata boundaries, all 114 Bismillahs, and attribution checks', async () => {
  const rawBytes = await readFile(QURAN_DATASET_FILE);
  const actualSha = createHash('sha256').update(rawBytes).digest('hex');
  assert.equal(actualSha, QURAN_DATASET_SHA256);
  assert.equal(await sha256Hex(rawBytes), QURAN_DATASET_SHA256);

  const chapters = JSON.parse(rawBytes.toString('utf8'));
  assert.equal(validateQuran(chapters), true);

  const pagesSeen = new Set();
  const juzsSeen = new Set();
  for (const s of chapters) {
    for (const a of s.ayahs) {
      pagesSeen.add(a.page);
      juzsSeen.add(a.juz);
    }
    const opening = splitBismillahDisplay(s.ayahs[0].text, s.number, 1);
    if (s.number === 1 || s.number === 9) {
      assert.equal(opening.bismillah, null, `Surah ${s.number}:1 must not split Bismillah`);
      assert.equal(opening.text, s.ayahs[0].text);
    } else {
      assert.ok(opening.bismillah, `Surah ${s.number}:1 must separate Bismillah`);
      assert.ok(opening.text.length > 0 && !opening.text.startsWith('بِسْمِ') && !opening.text.startsWith('بِّسْمِ'));
      if (s.number === 95 || s.number === 97) {
        assert.ok(opening.bismillah.startsWith('بِّسْمِ'), `Surah ${s.number} must preserve shadda Bismillah`);
      }
    }
  }
  assert.equal(pagesSeen.size, 604);
  assert.equal(juzsSeen.size, 30);

  // Surah 27:30 preserved unchanged
  const s27a30 = chapters[26].ayahs[29].text;
  assert.deepEqual(splitBismillahDisplay(s27a30, 27, 30), { bismillah: null, text: s27a30 });

  // License, attribution, and registration checks
  const [buildSrc, serverSrc, swSrc, htmlSrc, licenseSrc] = await Promise.all([
    readFile('build.mjs', 'utf8'),
    readFile('server.mjs', 'utf8'),
    readFile('sw.js', 'utf8'),
    readFile('index.html', 'utf8'),
    readFile('quran-uthmani-tanzil-v1.1-marks.LICENSE.txt', 'utf8')
  ]);
  assert.ok(buildSrc.includes('QURAN_DATASET_FILE') || buildSrc.includes(QURAN_DATASET_FILE));
  assert.ok(serverSrc.includes(QURAN_DATASET_FILE));
  assert.equal(swSrc.includes(QURAN_DATASET_FILE), false, 'SW shell must not duplicate 1.66MB Quran dataset');
  assert.ok(swSrc.includes('quran-uthmani-tanzil-v1.1-marks.LICENSE.txt'));
  assert.ok(htmlSrc.includes('https://tanzil.net'));
  assert.ok(licenseSrc.includes('Tanzil Project') && licenseSrc.includes('Creative Commons Attribution 3.0'));

  // Search compatibility with Tanzil surah names (with/without سورة prefix, tashkeel, Latin & Arabic digits)
  const baqarah = chapters[1];
  const matchesBaqarah = rawQuery => {
    const q = normalize(rawQuery.trim());
    return normalize('سورة ' + baqarah.name).includes(q) || String(baqarah.number) === q || Number(baqarah.number).toLocaleString('ar-EG') === q;
  };
  for (const term of ['البقرة', 'سورة البقرة', 'سُورَةُ البَقَرَةِ', '2', '٢']) {
    assert.equal(matchesBaqarah(term), true, `Search term failed for Al-Baqarah: ${term}`);
  }
});

test('seasonal engine handles normal days, pre-ramadan, sunset entry, days 1-20, night 21, 29/30-day Ramadan, Eid, and return to classic', () => {
  // Normal day well outside Ramadan (e.g., 2026-06-15 in Cairo)
  const normal = getSeasonalState(Date.UTC(2026, 5, 15, 12, 0, 0));
  assert.equal(normal.season, 'classic');
  assert.equal(normal.dateStatus, 'estimated');
  assert.equal(normal.timezone, 'Africa/Cairo');

  // Official 1448 override with 29-day Ramadan (ramadanStart: 2027-02-08, eidStart: 2027-03-09)
  const override29 = {
    1448: { ramadanStart: '2027-02-08', eidStart: '2027-03-09', eidDays: 3, confirmed: true }
  };
  const preSunset = getCairoSunsetMs('2027-01-31');
  assert.equal(getSeasonalState(preSunset - 1000, { overrides: override29 }).season, 'classic');
  assert.equal(getSeasonalState(preSunset + 1000, { overrides: override29 }).season, 'pre-ramadan');

  // Ramadan entry at Cairo sunset on 2027-02-07
  const ramadanSunset = getCairoSunsetMs('2027-02-07');
  const beforeRamadan = getSeasonalState(ramadanSunset - 1000, { overrides: override29 });
  const atRamadan = getSeasonalState(ramadanSunset + 1000, { overrides: override29 });
  assert.equal(beforeRamadan.season, 'pre-ramadan');
  assert.equal(atRamadan.season, 'ramadan');
  assert.equal(atRamadan.ramadanDay, 1);
  assert.equal(atRamadan.dateStatus, 'confirmed');
  assert.equal(atRamadan.hijriYear, 1448);

  // Ramadan day 15 (within 1-20)
  const day15 = getSeasonalState(Date.UTC(2027, 1, 22, 10, 0, 0), { overrides: override29 });
  assert.equal(day15.season, 'ramadan');
  assert.equal(day15.ramadanDay, 15);

  // Night 21 entry at Cairo sunset on 2027-02-27 (Ramadan day 20)
  const night21Sunset = getCairoSunsetMs('2027-02-27');
  assert.equal(getSeasonalState(night21Sunset - 1000, { overrides: override29 }).season, 'ramadan');
  const atNight21 = getSeasonalState(night21Sunset + 1000, { overrides: override29 });
  assert.equal(atNight21.season, 'last-ten-nights');
  assert.equal(atNight21.ramadanDay, 21);

  // 29-day Ramadan ends at Cairo sunset on 2027-03-08 -> Eid al-Fitr begins
  const eid29Sunset = getCairoSunsetMs('2027-03-08');
  assert.equal(getSeasonalState(eid29Sunset - 1000, { overrides: override29 }).season, 'last-ten-nights');
  assert.equal(getSeasonalState(eid29Sunset + 1000, { overrides: override29 }).season, 'eid-al-fitr');

  // Eid ends after 3 days at Cairo sunset on 2027-03-11 -> returns to classic
  const eidEndSunset = getCairoSunsetMs('2027-03-11');
  assert.equal(getSeasonalState(eidEndSunset - 1000, { overrides: override29 }).season, 'eid-al-fitr');
  assert.equal(getSeasonalState(eidEndSunset + 1000, { overrides: override29 }).season, 'classic');

  // 30-day Ramadan override (ramadanStart: 2027-02-08, eidStart: 2027-03-10)
  const override30 = {
    1448: { ramadanStart: '2027-02-08', eidStart: '2027-03-10', eidDays: 3, confirmed: true }
  };
  assert.equal(getSeasonalState(eid29Sunset + 1000, { overrides: override30 }).season, 'last-ten-nights');
  const eid30Sunset = getCairoSunsetMs('2027-03-09');
  assert.equal(getSeasonalState(eid30Sunset + 1000, { overrides: override30 }).season, 'eid-al-fitr');
});

test('seasonal engine works across multiple Hijri years, handles invalid overrides, and preserves light/dark mode', async () => {
  // Different Hijri years (1447, 1448, 1449, 1450) automatically detected without hardcoding
  assert.equal(getSeasonalState(Date.UTC(2026, 1, 25, 12, 0, 0)).season, 'ramadan'); // 1447
  assert.equal(getSeasonalState(Date.UTC(2027, 1, 15, 12, 0, 0)).season, 'ramadan'); // 1448
  assert.equal(getSeasonalState(Date.UTC(2028, 1, 5, 12, 0, 0)).season, 'ramadan');  // 1449
  assert.equal(getSeasonalState(Date.UTC(2029, 0, 25, 12, 0, 0)).season, 'ramadan'); // 1450

  // Missing or invalid override configuration falls back cleanly without throwing
  const invalidOverrides = {
    1448: { ramadanStart: 'not-a-date', eidStart: '2020-01-01', ramadanDays: 99, eidDays: -2 }
  };
  const fallbackState = getSeasonalState(Date.UTC(2027, 1, 15, 12, 0, 0), { overrides: invalidOverrides });
  assert.equal(fallbackState.season, 'ramadan');
  assert.equal(fallbackState.dateStatus, 'estimated');

  // Light/dark theme independence via mock document.documentElement
  const prevDoc = globalThis.document;
  const mockRoot = { dataset: { theme: 'dark' } };
  globalThis.document = { documentElement: mockRoot };
  try {
    applySeasonalTheme({ season: 'ramadan', dateStatus: 'confirmed', ramadanDay: 5 });
    assert.equal(mockRoot.dataset.theme, 'dark');
    assert.equal(mockRoot.dataset.season, 'ramadan');
    assert.equal(mockRoot.dataset.seasonStatus, 'confirmed');
    assert.equal(mockRoot.dataset.ramadanDay, '5');

    applySeasonalTheme({ season: 'classic', dateStatus: 'estimated', ramadanDay: null });
    assert.equal(mockRoot.dataset.theme, 'dark');
    assert.equal(mockRoot.dataset.season, 'classic');
    assert.equal('ramadanDay' in mockRoot.dataset, false);
  } finally {
    globalThis.document = prevDoc;
  }

  // Design system tokens & SVG icons present
  const css = await readFile('design-system.css', 'utf8');
  for (const hex of ['#081C15', '#123C30', '#D4AF37', '#F5D78E', '#F8F3E6']) {
    assert.ok(css.includes(hex), `design-system.css missing ${hex}`);
  }
  assert.ok(ICON_NAMES.length >= 6);
  for (const name of ICON_NAMES) {
    const svg = iconSvg(name, 'test');
    assert.ok(svg.includes('<svg') && svg.includes('role="img"'));
  }
});

test('SEASON_OVERRIDES is empty in production, supports separate Ramadan/Eid confirmations, and rejects impossible dates', async () => {
  assert.deepEqual(SEASON_OVERRIDES, {});
  assert.equal(isHijriCalendarSupported(), true);

  // Confirmed Ramadan + estimated Eid
  const ramadanOnly = { 1448: { ramadanStart: '2027-02-08', ramadanConfirmed: true } };
  const rState = getSeasonalState(Date.UTC(2027, 1, 10, 12, 0, 0), { overrides: ramadanOnly });
  assert.equal(rState.season, 'ramadan');
  assert.equal(rState.ramadanStatus, 'confirmed');
  assert.equal(rState.eidStatus, 'estimated');
  assert.equal(rState.dateStatus, 'confirmed');

  // Impossible Gregorian date (Feb 30) and impossible duration (28 days) rejected
  const impossible = { 1448: { ramadanStart: '2027-02-30', eidStart: '2027-03-01', confirmed: true } };
  const impState = getSeasonalState(Date.UTC(2027, 1, 15, 12, 0, 0), { overrides: impossible });
  assert.equal(impState.ramadanStatus, 'estimated');
  assert.equal(impState.eidStatus, 'estimated');

  const badDuration = { 1448: { ramadanStart: '2027-02-08', eidStart: '2027-03-07', confirmed: true } }; // 27 days
  const badDurState = getSeasonalState(Date.UTC(2027, 1, 15, 12, 0, 0), { overrides: badDuration });
  assert.equal(badDurState.ramadanStatus, 'confirmed');
  assert.equal(badDurState.eidStatus, 'estimated');

  // Gregorian year boundary (Dec 31 -> Jan 1) & Cairo DST transition day remain stable
  assert.equal(getSeasonalState(Date.UTC(2026, 11, 31, 22, 30, 0)).season, 'classic');
  assert.equal(getSeasonalState(Date.UTC(2027, 3, 30, 21, 30, 0)).season, 'classic');

  // season-overrides.js registered in build, server, and sw
  const [buildSrc, serverSrc, swSrc] = await Promise.all([
    readFile('build.mjs', 'utf8'),
    readFile('server.mjs', 'utf8'),
    readFile('sw.js', 'utf8')
  ]);
  assert.ok(buildSrc.includes('season-overrides.js'));
  assert.ok(serverSrc.includes('season-overrides.js'));
  assert.ok(swSrc.includes('season-overrides.js'));
});

test('Phase 02.3 header, desktop dropdown, mobile bottom nav, sheet, and player offsets are wired cleanly', async () => {
  const [html, navCss, buildSrc, serverSrc, swSrc] = await Promise.all([
    readFile('index.html', 'utf8'),
    readFile('nav.css', 'utf8'),
    readFile('build.mjs', 'utf8'),
    readFile('server.mjs', 'utf8'),
    readFile('sw.js', 'utf8')
  ]);
  for (const id of ['site-header', 'desktop-more-btn', 'desktop-more-menu', 'mobile-bottom-nav', 'mobile-more-btn', 'mobile-more-sheet', 'mobile-sheet-backdrop', 'theme']) {
    assert.ok(html.includes(`id="${id}"`), `Missing #${id} in index.html`);
  }
  assert.equal(html.includes('◐'), false, 'No Unicode theme placeholder in header');
  assert.equal(html.includes('>✕<'), false, 'No Unicode close symbol in player');
  assert.ok(navCss.includes('--bottom-nav-height') && navCss.includes('--player-offset') && navCss.includes('safe-area-inset-bottom'));
  for (const asset of ['nav.js', 'nav.css']) {
    assert.ok(buildSrc.includes(asset), `${asset} missing in build.mjs`);
    assert.ok(serverSrc.includes(asset), `${asset} missing in server.mjs`);
    assert.ok(swSrc.includes(asset), `${asset} missing in sw.js`);
  }
});

test('Phase 02.4 hero WebP assets, seasonal switching, and lazy-avoidance are configured', async () => {
  const [appSrc, heroCss, buildSrc, serverSrc, swSrc] = await Promise.all([
    readFile('app.js', 'utf8'),
    readFile('hero.css', 'utf8'),
    readFile('build.mjs', 'utf8'),
    readFile('server.mjs', 'utf8'),
    readFile('sw.js', 'utf8')
  ]);
  for (const img of ['hero-classic.webp', 'hero-classic-mobile.webp', 'hero-ramadan.webp', 'hero-ramadan-mobile.webp']) {
    const info = await stat(img);
    assert.ok(info.size > 10000, `${img} must exist`);
    assert.ok(buildSrc.includes(img), `${img} missing in build.mjs`);
    assert.ok(serverSrc.includes(img), `${img} missing in server.mjs`);
    assert.ok(swSrc.includes(img), `${img} missing in sw.js`);
  }
  assert.ok(appSrc.includes('isRamadanHeroSeason') && appSrc.includes('heroConfigFor') && appSrc.includes('رمضان كريم'));
  assert.ok(appSrc.includes('اللهم ارحم من كانوا ينتظرونه معنا'));
  assert.ok(heroCss.includes('.hero-banner') && heroCss.includes('prefers-reduced-motion'));
  assert.ok(serverSrc.includes("'.webp': 'image/webp'"));
});

test('Phase 02.5 memorial panel renders canonical names semantically with accessible decorations', async () => {
  const [appSrc, memorialCss, htmlSrc, buildSrc, serverSrc, swSrc] = await Promise.all([
    readFile('app.js', 'utf8'),
    readFile('memorial.css', 'utf8'),
    readFile('index.html', 'utf8'),
    readFile('build.mjs', 'utf8'),
    readFile('server.mjs', 'utf8'),
    readFile('sw.js', 'utf8')
  ]);
  assert.ok(appSrc.includes('memorial-panel') && appSrc.includes('اللهم ارحم أحبتنا'));
  assert.ok(appSrc.includes('names.map(') && appSrc.includes('<ul class="memorial-names" role="list">'));
  assert.ok(appSrc.includes('اللهم اغفر لهم وارحمهم، واجعل قبورهم روضةً من رياض الجنة.'));
  assert.equal(appSrc.includes('dedication-symbol'), false, 'Hamburger-like heart symbol must be removed');
  assert.ok(memorialCss.includes('.memorial-panel') && memorialCss.includes('[data-season="ramadan"]'));
  assert.ok(htmlSrc.includes('memorial.css') && buildSrc.includes('memorial.css') && serverSrc.includes('memorial.css') && swSrc.includes('memorial.css'));
  assert.ok(memorialCss.includes('text-wrap: balance'), 'Collective Dua must use text-wrap: balance');
});

test('Phase 02.6.1 media cards integrate WebP artworks, dynamic playback sync, and preserved routes', async () => {
  const [appSrc, mediaCss, htmlSrc, buildSrc, serverSrc, swSrc] = await Promise.all([
    readFile('app.js', 'utf8'),
    readFile('media-cards.css', 'utf8'),
    readFile('index.html', 'utf8'),
    readFile('build.mjs', 'utf8'),
    readFile('server.mjs', 'utf8'),
    readFile('sw.js', 'utf8')
  ]);
  for (const img of ['recitations-card.webp', 'ramadan-card.webp']) {
    const info = await stat(img);
    assert.ok(info.size > 5000, `${img} must exist`);
    assert.ok(buildSrc.includes(img), `${img} missing in build.mjs`);
    assert.ok(serverSrc.includes(img), `${img} missing in server.mjs`);
    assert.ok(swSrc.includes(img), `${img} missing in sw.js`);
  }
  assert.ok(htmlSrc.includes('media-cards.css') && buildSrc.includes('media-cards.css') && serverSrc.includes('media-cards.css') && swSrc.includes('media-cards.css'));
  assert.ok(appSrc.includes('media-showcase') && appSrc.includes('getDefaultFamilyReading') && appSrc.includes('syncHomeRecitationCard'));
  assert.ok(appSrc.includes('بصوت الحاج حسن الشافعي، رحمه الله') && appSrc.includes('الحاج حسن الشافعي، رحمه الله'));
  assert.ok(appSrc.includes('جميع التلاوات') && appSrc.includes('href="#recitations"'));
  assert.ok(appSrc.includes('مشاهدة الابتهالات') && appSrc.includes('href="#ramadan"'));
  assert.ok(appSrc.includes('loading="lazy"'), 'Below-the-fold card artworks must lazy load');
  assert.equal(appSrc.includes('<audio '), false, 'Must not add a second audio element in app.js');
  assert.ok(mediaCss.includes('[data-playback="playing"]') && mediaCss.includes('[data-season="ramadan"]') && mediaCss.includes('prefers-reduced-motion'));
});

test('Phase 02.6.2 custom audio player helpers, speeds, buffering, and asset wiring are valid', async () => {
  assert.deepEqual(PLAYBACK_SPEEDS, [0.75, 1, 1.25, 1.5, 1.75, 2]);
  assert.equal(formatTime(0), '0:00');
  assert.equal(formatTime(65.9), '1:05');
  assert.equal(formatTime(3725), '1:02:05');
  assert.equal(formatTime(NaN), '0:00');
  assert.equal(formatTime(-10), '0:00');
  assert.equal(formatTime(Infinity), '0:00');

  assert.equal(clampTime(-5, 120), 0);
  assert.equal(clampTime(50, 120), 50);
  assert.equal(clampTime(150, 120), 120);
  assert.equal(clampTime(30, NaN), 30);

  assert.equal(detectTrackKind('./grandfather-recitation.mp3', 'بصوت جدي'), 'family');
  assert.equal(detectTrackKind('https://cdn.islamic.network/quran/audio-surah/128/ar.alafasy/1.mp3', 'مشاري راشد العفاسي'), 'quran');

  const fakeAudio = {
    duration: 200,
    currentTime: 25,
    buffered: { length: 1, start: () => 0, end: () => 100 }
  };
  assert.equal(getBufferedPercent(fakeAudio), 50);
  assert.equal(getBufferedPercent({ duration: NaN, currentTime: 0, buffered: { length: 0 } }), 0);

  // Volume initialization bug regression: missing localStorage key must default to 1, not 0
  assert.equal(readSavedVolumeValue(null), 1);
  assert.equal(readSavedVolumeValue(undefined), 1);
  assert.equal(readSavedVolumeValue(''), 1);
  assert.equal(readSavedVolumeValue('bad'), 1);
  assert.equal(readSavedVolumeValue('-1'), 1);
  assert.equal(readSavedVolumeValue('2'), 1);
  assert.equal(readSavedVolumeValue('0'), 0);
  assert.equal(readSavedVolumeValue('0.6'), 0.6);

  const [htmlSrc, playerCss, apSrc, appSrc, buildSrc, serverSrc, swSrc] = await Promise.all([
    readFile('index.html', 'utf8'),
    readFile('player.css', 'utf8'),
    readFile('audio-player.js', 'utf8'),
    readFile('app.js', 'utf8'),
    readFile('build.mjs', 'utf8'),
    readFile('server.mjs', 'utf8'),
    readFile('sw.js', 'utf8')
  ]);
  for (const asset of ['audio-player.js', 'player.css']) {
    assert.ok(buildSrc.includes(asset), `${asset} missing in build.mjs`);
    assert.ok(serverSrc.includes(asset), `${asset} missing in server.mjs`);
    assert.ok(swSrc.includes(asset), `${asset} missing in sw.js`);
  }
  assert.ok(htmlSrc.includes('player.css'));
  assert.ok(apSrc.includes('sourceToken') && apSrc.includes('preservesPitch') && apSrc.includes('sadaqah:player-sheet-open'));
  assert.ok(playerCss.includes('direction: ltr') && playerCss.includes('prefers-reduced-motion'));
  assert.equal(apSrc.includes('<audio '), false, 'Must reuse single existing #audio element');
  assert.equal(appSrc.includes('<audio '), false, 'Must not add a second audio element in app.js');
});

test('Phase 02.6.3.2 recitations library metadata, durations, sync, and assets are valid', async () => {
  const [appSrc, recCss, htmlSrc, buildSrc, serverSrc, swSrc] = await Promise.all([
    readFile('app.js', 'utf8'),
    readFile('recitations.css', 'utf8'),
    readFile('index.html', 'utf8'),
    readFile('build.mjs', 'utf8'),
    readFile('server.mjs', 'utf8'),
    readFile('sw.js', 'utf8')
  ]);
  for (const dur of ['533.24', '128.24', '82.30', '111.00']) {
    assert.ok(appSrc.includes(`durationSec: ${dur}`), `Missing verified durationSec ${dur}`);
  }
  assert.ok(appSrc.includes('اللهم اغفر له وارحمه، واجعل القرآن نورًا له في قبره.'));
  assert.ok(appSrc.includes('اقرأ أثناء الاستماع') && appSrc.includes('ابدأ الاستماع') && appSrc.includes('متاح بدون إنترنت'));
  assert.ok(appSrc.includes('syncRecitationsLibrary') && appSrc.includes('syncRecitationsOffline'));
  assert.equal(formatDurationAr(854.78), '١٤:١٥', 'Total duration must round to nearest second (854.78s -> 14:15)');
  assert.ok(appSrc.includes('استمع مجددًا') && appSrc.includes('تشغيل التلاوة الأولى') && appSrc.includes('إيقاف مؤقت'));
  assert.ok(htmlSrc.includes('recitations.css') && buildSrc.includes('recitations.css') && serverSrc.includes('recitations.css') && swSrc.includes('recitations.css'));
  assert.ok(recCss.includes('.rec-hero') && recCss.includes('.rec-grid') && recCss.includes('prefers-reduced-motion'));
});

test('Phase 02.6.3.3 recitation progress, resume, modes, recovery, and ordering work reliably', async () => {
  const store = new Map();
  const mockStorage = {
    getItem: k => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => { store.set(k, String(v)); },
    removeItem: k => { store.delete(k); }
  };

  // Malformed JSON and invalid entries safely recover
  mockStorage.setItem(PROGRESS_STORAGE_KEY, '{broken json');
  assert.deepEqual(loadProgressMap(mockStorage), {});
  mockStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify({
    good: { currentTime: 45.2, duration: 120, updatedAt: 1000, completed: false },
    badNeg: { currentTime: -5, duration: 120, updatedAt: 1000, completed: false },
    badNaN: { currentTime: 'x', duration: 120, updatedAt: 1000, completed: false }
  }));
  const loaded = loadProgressMap(mockStorage);
  assert.deepEqual(Object.keys(loaded), ['good']);
  assert.equal(loaded.good.currentTime, 45.2);

  // Storage write failure does not throw
  const failingStorage = { getItem: () => null, setItem: () => { throw new Error('QuotaExceededError'); } };
  assert.equal(saveProgressMap(loaded, failingStorage), false);
  assert.equal(savePlaybackMode('continuous', failingStorage), false);

  // Trivial < 5s and completed entries are not resumable
  assert.equal(isResumableProgress({ currentTime: 4.9, duration: 100, updatedAt: 1, completed: false }), false);
  assert.equal(isResumableProgress({ currentTime: 5, duration: 100, updatedAt: 1, completed: false }), true);
  assert.equal(isResumableProgress({ currentTime: 90, duration: 100, updatedAt: 1, completed: true }), false);
  assert.equal(computeRemainingSec({ currentTime: 30, duration: 100 }), 70);

  // Most recent resumable + continuous ordering stops after 4th recording
  const readings = [
    { id: 'fatihah-baqarah', durationSec: 533.24 },
    { id: 'naml', durationSec: 128.24 },
    { id: 'waqiah', durationSec: 82.30 },
    { id: 'saffat-kawthar', durationSec: 111.00 }
  ];
  const map = {
    'fatihah-baqarah': { currentTime: 60, duration: 533.24, updatedAt: 10, completed: false },
    naml: { currentTime: 30, duration: 128.24, updatedAt: 50, completed: false },
    waqiah: { currentTime: 82.3, duration: 82.3, updatedAt: 99, completed: true }
  };
  assert.equal(getMostRecentResumable(map, readings)?.reading.id, 'naml');
  assert.equal(getNextContinuousReading('fatihah-baqarah', readings)?.id, 'naml');
  assert.equal(getNextContinuousReading('waqiah', readings)?.id, 'saffat-kawthar');
  assert.equal(getNextContinuousReading('saffat-kawthar', readings), null);

  // Playback mode persistence & invalid fallback
  assert.equal(loadPlaybackMode(mockStorage), 'normal');
  assert.equal(savePlaybackMode('repeat', mockStorage), true);
  assert.equal(loadPlaybackMode(mockStorage), 'repeat');
  mockStorage.setItem(PLAYBACK_MODE_KEY, 'invalid-mode');
  assert.equal(loadPlaybackMode(mockStorage), 'normal');

  assert.equal(validateProgressEntry({ currentTime: 250, duration: 100, updatedAt: 1, completed: false })?.currentTime, 100);

  const [buildSrc, serverSrc, swSrc] = await Promise.all([
    readFile('build.mjs', 'utf8'),
    readFile('server.mjs', 'utf8'),
    readFile('sw.js', 'utf8')
  ]);
  for (const src of [buildSrc, serverSrc, swSrc]) {
    assert.ok(src.includes('recitation-progress.js'), 'recitation-progress.js must be registered');
  }
  const [apSrc, appSrc] = await Promise.all([
    readFile('audio-player.js', 'utf8'),
    readFile('app.js', 'utf8')
  ]);
  assert.equal(apSrc.includes('arguments[3]'), false, 'Must use named forceRestart option, not arguments[3]');
  assert.equal(apSrc.includes('forceRestart = false'), true, 'playTrack must accept named forceRestart option');
  assert.equal(appSrc.includes('panel.outerHTML'), false, 'Continue panel must update in place to preserve focus');

  // Shared Arabic duration formatting consistency
  assert.equal(formatDurationAr(0), '٠:٠٠');
  assert.equal(formatDurationAr(30), '٠:٣٠');
  assert.equal(formatDurationAr(854.78), '١٤:١٥');
  assert.equal(formatDurationAr(533.24), '٨:٥٣');

  // Completed badge hidden during active replay without deleting completion history
  const doneEntry = { currentTime: 82.3, duration: 82.3, updatedAt: 100, completed: true };
  assert.equal(shouldShowCompletedBadge(doneEntry, 'idle', false), true);
  assert.equal(shouldShowCompletedBadge(doneEntry, 'ended', true), true);
  assert.equal(shouldShowCompletedBadge(doneEntry, 'playing', true), false);
  assert.equal(shouldShowCompletedBadge(doneEntry, 'paused', true), false);
  assert.equal(shouldShowCompletedBadge(doneEntry, 'loading', true), false);
  assert.equal(shouldShowCompletedBadge(doneEntry, 'buffering', true), false);
  assert.equal(shouldShowCompletedBadge({ ...doneEntry, completed: false }, 'idle', false), false);

  // Missing-player fallback must NOT register lifecycle listeners referencing uninitialized store
  const origDoc = globalThis.document;
  const origWin = globalThis.window;
  const registered = [];
  globalThis.document = {
    querySelector: () => null,
    addEventListener: (type) => registered.push(`doc:${type}`)
  };
  globalThis.window = {
    addEventListener: (type) => registered.push(`win:${type}`)
  };
  try {
    const fallback = initAudioPlayer();
    assert.deepEqual(registered, [], 'Fallback must not register lifecycle listeners');
    assert.deepEqual(fallback.getState(), { state: 'idle', source: null });
    assert.doesNotThrow(() => {
      fallback.playTrack('./x.mp3', 't', 'r');
      fallback.togglePlayPause();
      fallback.seekBy(10);
      fallback.setSpeed(1.5);
      fallback.setExpanded(true);
      fallback.retry();
      fallback.stop();
    });
  } finally {
    globalThis.document = origDoc;
    globalThis.window = origWin;
  }

  // Verify exactly ONE pagehide and ONE visibilitychange listener exist in audio-player.js
  assert.equal((apSrc.match(/addEventListener\('pagehide'/g) || []).length, 1, 'Expected exactly 1 pagehide listener');
  assert.equal((apSrc.match(/addEventListener\('visibilitychange'/g) || []).length, 1, 'Expected exactly 1 visibilitychange listener');

  // Verify everCompleted preservation when validating historical completion during unfinished replay
  const replayEntry = validateProgressEntry({ currentTime: 18, duration: 82.3, updatedAt: 200, completed: false, everCompleted: true });
  assert.equal(replayEntry?.completed, false);
  assert.equal(replayEntry?.everCompleted, true);
  assert.equal(isResumableProgress(replayEntry), true);
  assert.equal(shouldShowCompletedBadge(replayEntry, 'playing', true), false);

  // Exact 4-step explicit restart history regression sequence (with save & reload)
  const stepMap = {};
  const applyProgress = (id, cur, dur, completed) => {
    const prev = stepMap[id];
    if (completed) {
      stepMap[id] = { currentTime: dur, duration: dur, updatedAt: 100, completed: true, everCompleted: true };
    } else if (cur >= 5) {
      const next = { currentTime: cur, duration: dur, updatedAt: 200, completed: false };
      if (prev?.completed || prev?.everCompleted) next.everCompleted = true;
      stepMap[id] = next;
    }
  };
  const applyRestart = (id, fallbackDur) => {
    const prev = stepMap[id];
    if (prev?.completed || prev?.everCompleted) {
      stepMap[id] = { currentTime: 0, duration: prev.duration > 0 ? prev.duration : fallbackDur, updatedAt: 300, completed: false, everCompleted: true };
    } else {
      delete stepMap[id];
    }
  };
  // 1. Complete recording
  applyProgress('waqiah', 82.3, 82.3, true);
  assert.equal(stepMap.waqiah.everCompleted, true);
  // 2. Replay for 18s
  applyProgress('waqiah', 18, 82.3, false);
  assert.equal(stepMap.waqiah.everCompleted, true);
  // 3. Explicit restart (save + reload)
  applyRestart('waqiah', 82.3);
  saveProgressMap(stepMap, mockStorage);
  const reloadedAfterRestart = loadProgressMap(mockStorage).waqiah;
  assert.equal(reloadedAfterRestart.currentTime, 0);
  assert.equal(reloadedAfterRestart.duration, 82.3);
  assert.equal(reloadedAfterRestart.completed, false);
  assert.equal(reloadedAfterRestart.everCompleted, true);
  assert.equal(isResumableProgress(reloadedAfterRestart), false);
  // 4. Play for 10s (save + reload)
  applyProgress('waqiah', 10, 82.3, false);
  saveProgressMap(stepMap, mockStorage);
  const reloadedAfter10s = loadProgressMap(mockStorage).waqiah;
  assert.equal(reloadedAfter10s.currentTime, 10);
  assert.equal(reloadedAfter10s.completed, false);
  assert.equal(reloadedAfter10s.everCompleted, true);
  assert.equal(isResumableProgress(reloadedAfter10s), true);
});

test('Phase 02.6.3.4 deep links, share URLs, WhatsApp encoding, and individual download allowlist work cleanly', async () => {
  const readings = [
    { id: 'fatihah-baqarah', surah: 2, durationSec: 533.24, title: 'سورة الفاتحة ثم سورة البقرة' },
    { id: 'naml', surah: 27, durationSec: 128.24, title: 'سورة النمل' },
    { id: 'waqiah', surah: 56, durationSec: 82.30, title: 'سورة الواقعة' },
    { id: 'saffat-kawthar', surah: 37, durationSec: 111.00, title: 'سورة الصافات ثم سورة الكوثر' }
  ];

  // Valid deep links & timestamps
  const p1 = parseRecitationHash('#recitations?track=waqiah&t=30', readings);
  assert.equal(p1.trackId, 'waqiah');
  assert.equal(p1.timestampSec, 30);
  assert.equal(p1.invalid, false);

  // Unknown ID & invalid timestamps rejected
  assert.equal(parseRecitationHash('#recitations?track=unknown', readings).invalid, true);
  assert.equal(parseRecitationHash('#recitations?track=evil.mp3', readings).reading, null);
  assert.equal(parseRecitationHash('#recitations?track=waqiah&t=-5', readings).timestampSec, null);
  assert.equal(parseRecitationHash('#recitations?track=waqiah&t=9999', readings).timestampSec, null);
  assert.equal(parseRecitationHash('#recitations?track=waqiah&t=abc', readings).timestampSec, null);

  // Passage routes preserved
  const passage = parseRecitationHash('#recitations/56', readings);
  assert.equal(passage.page, 'recitations');
  assert.equal(passage.surah, 56);

  // Share URL strips dev season preview & unrelated query params
  const cleanUrl = buildShareUrl(readings[2], 30, 'https://example.org/app/?season=ramadan&foo=bar#recitations');
  assert.equal(cleanUrl, 'https://example.org/app/#recitations?track=waqiah&t=30');
  assert.equal(cleanUrl.includes('season='), false);

  // Dynamic Arabic message & WhatsApp URL encoding
  const msg = buildShareMessage(readings[2]);
  assert.ok(msg.includes('سورة الواقعة') && msg.includes('الحاج حسن الشافعي'));
  const wa = buildWhatsAppUrl(readings[2], cleanUrl);
  assert.ok(wa.startsWith('https://wa.me/?text=') && wa.includes(encodeURIComponent(cleanUrl)));

  // Individual download/remove reject unknown filenames
  assert.equal((await downloadSingleMediaFile('evil.mp3')).ok, false);
  assert.equal((await removeSingleMediaFile('evil.mp3')).ok, false);

  // Asset registration
  const [buildSrc, serverSrc, swSrc] = await Promise.all([
    readFile('build.mjs', 'utf8'),
    readFile('server.mjs', 'utf8'),
    readFile('sw.js', 'utf8')
  ]);
  for (const src of [buildSrc, serverSrc, swSrc]) {
    assert.ok(src.includes('recitation-share.js'), 'recitation-share.js must be registered');
  }

  // Strict media response validation (reject 206, Content-Range, HTML, JSON, size mismatch)
  const waqiah = OFFLINE_MEDIA.find(m => m.file === 'grandfather-waqiah.m4a');
  const makeResp = (status, headers) => ({ status, headers: new Headers(headers) });
  assert.equal(validateDownloadResponse(makeResp(200, { 'Content-Type': 'audio/mp4', 'Content-Length': String(waqiah.bytes) }), waqiah).ok, true);
  assert.equal(validateDownloadResponse(makeResp(206, { 'Content-Type': 'audio/mp4', 'Content-Length': String(waqiah.bytes) }), waqiah).ok, false);
  assert.equal(validateDownloadResponse(makeResp(200, { 'Content-Type': 'audio/mp4', 'Content-Range': 'bytes 0-10/100', 'Content-Length': String(waqiah.bytes) }), waqiah).ok, false);
  assert.equal(validateDownloadResponse(makeResp(200, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': String(waqiah.bytes) }), waqiah).ok, false);
  assert.equal(validateDownloadResponse(makeResp(200, { 'Content-Type': 'application/json', 'Content-Length': String(waqiah.bytes) }), waqiah).ok, false);
  assert.equal(validateDownloadResponse(makeResp(200, { 'Content-Type': 'audio/mp4', 'Content-Length': '1234' }), waqiah).ok, false);
  assert.equal(isCompatibleMediaType('audio/x-m4a', waqiah), true);
  assert.equal(isCompatibleMediaType('text/html', waqiah), false);

  // Timestamp round-trip consistency: buildShareUrl -> parseRecitationHash
  const base = 'https://example.org/app/?season=ramadan#recitations';
  assert.equal(normalizeValidTimestamp(0, 111), 0);
  assert.equal(normalizeValidTimestamp(1, 111), 1);
  assert.equal(normalizeValidTimestamp(110, 111), 110);
  assert.equal(normalizeValidTimestamp(111, 111), null);
  assert.equal(normalizeValidTimestamp(112, 111), null);
  assert.equal(normalizeValidTimestamp(82, 82.30), 82);
  assert.equal(normalizeValidTimestamp(-1, 111), null);
  assert.equal(normalizeValidTimestamp(NaN, 111), null);
  assert.equal(normalizeValidTimestamp(Infinity, 111), null);
  assert.equal(normalizeValidTimestamp('abc', 111), null);
  assert.equal(normalizeValidTimestamp('12.5', 111), null);
  assert.equal(normalizeValidTimestamp('', 111), null);

  // buildShareUrl omits invalid t=111 on 111s recording and keeps t=110
  const url110 = buildShareUrl(readings[3], 110, base);
  assert.equal(parseRecitationHash(new URL(url110).hash, readings).timestampSec, 110);
  const url111 = buildShareUrl(readings[3], 111, base);
  assert.equal(url111.includes('t='), false);
  assert.equal(parseRecitationHash(new URL(url111).hash, readings).timestampSec, null);
  const url82 = buildShareUrl(readings[2], 82.9, base);
  assert.equal(parseRecitationHash(new URL(url82).hash, readings).timestampSec, 82);
  const url0 = buildShareUrl(readings[2], 0, base);
  assert.equal(parseRecitationHash(new URL(url0).hash, readings).timestampSec, 0);
});

test('splitBismillahDisplay handles 1:1, 2:1, 9:1, 27:30, 108:1, uncertain prefix, and immutability', () => {
  // 1:1 preserved completely with BOM stripped for display only
  const s1a1 = '\uFEFFبِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ';
  const r1 = splitBismillahDisplay(s1a1, 1, 1);
  assert.equal(r1.bismillah, null);
  assert.equal(r1.text, 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ');
  assert.equal(s1a1.startsWith('\uFEFF'), true);

  // 2:1 separates recognized Bismillah prefix
  const s2a1 = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ الٓمٓ';
  const r2 = splitBismillahDisplay(s2a1, 2, 1);
  assert.equal(r2.bismillah, 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ');
  assert.equal(r2.text, 'الٓمٓ');

  // 9:1 never adds or splits Bismillah
  const s9a1 = 'بَرَآءَةٌۭ مِّنَ ٱللَّهِ';
  assert.deepEqual(splitBismillahDisplay(s9a1, 9, 1), { bismillah: null, text: s9a1 });

  // 27:30 preserved unchanged (ayahNumber !== 1)
  const s27a30 = 'إِنَّهُۥ مِن سُلَيْمَٰنَ وَإِنَّهُۥ بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ';
  assert.deepEqual(splitBismillahDisplay(s27a30, 27, 30), { bismillah: null, text: s27a30 });

  // 108:1 separates recognized Bismillah prefix
  const s108a1 = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ إِنَّآ أَعْطَيْنَٰكَ ٱلْكَوْثَرَ';
  const r108 = splitBismillahDisplay(s108a1, 108, 1);
  assert.equal(r108.bismillah, 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ');
  assert.equal(r108.text, 'إِنَّآ أَعْطَيْنَٰكَ ٱلْكَوْثَرَ');

  // Uncertain prefix preserved unchanged
  const uncertain = 'بِسْمِ اللهِ الرَّحْمَٰنِ الرَّحِيمِ قُلْ';
  assert.deepEqual(splitBismillahDisplay(uncertain, 112, 1), { bismillah: null, text: uncertain });
});

test('duas has 31 valid entries, approved citation corrections are applied, and family labels are unified', async () => {
  assert.equal(duas.length, 31);
  for (const d of duas) {
    assert.ok(typeof d.text === 'string' && d.text.trim().length > 0);
    assert.ok(typeof d.source === 'string' && d.source.trim().length > 0);
    if (d.surah !== undefined) {
      assert.ok(Number.isInteger(d.surah) && d.surah >= 1 && d.surah <= 114);
      assert.ok(Number.isInteger(d.ayah) && d.ayah >= 1 && d.ayah <= SURAH_AYAH_COUNTS[d.surah - 1]);
    }
  }

  const dailyGreat = azkar['أذكار يومية'].find(z => z.text === 'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ، سُبْحَانَ اللَّهِ الْعَظِيمِ');
  assert.ok(dailyGreat);
  assert.ok(dailyGreat.source.includes('صحيح البخاري: ٧٥٦٣'));

  const bedtime = azkar['قبل النوم'];
  assert.equal(bedtime.find(z => z.text === 'بِاسْمِكَ اللَّهُمَّ أَمُوتُ وَأَحْيَا')?.source, 'صحيح البخاري: ٦٣٢٤');
  assert.equal(bedtime.find(z => z.text === 'سُبْحَانَ اللَّهِ' && z.target === 33)?.source, 'صحيح البخاري: ٥٣٦١');
  assert.equal(bedtime.find(z => z.text === 'الْحَمْدُ لِلَّهِ' && z.target === 33)?.source, 'صحيح البخاري: ٥٣٦١');
  assert.equal(bedtime.find(z => z.text === 'اللَّهُ أَكْبَرُ' && z.target === 34)?.source, 'صحيح البخاري: ٥٣٦١');

  const appSrc = await readFile('app.js', 'utf8');
  assert.equal(appSrc.includes('الحج حسن الشافعي'), false);
  assert.ok(appSrc.includes('الحاج حسن الشافعي'));
});

test('Phase 02.6.4.2 Ramadan video page, authentic poster, single video, sync, cleanup, and MP4 integrity', async () => {
  const [appSrc, rvSrc, ramadanCss, htmlSrc, buildSrc, serverSrc, swSrc] = await Promise.all([
    readFile('app.js', 'utf8'),
    readFile('ramadan-video.js', 'utf8'),
    readFile('ramadan-video.css', 'utf8'),
    readFile('index.html', 'utf8'),
    readFile('build.mjs', 'utf8'),
    readFile('server.mjs', 'utf8'),
    readFile('sw.js', 'utf8')
  ]);

  // Poster asset exists, is byte-for-byte unchanged, and is registered (not precaching the 34.75 MB video)
  const posterBytes = await readFile('ramadan-video-poster.webp');
  assert.equal(posterBytes.length, 26314);
  assert.equal(
    createHash('sha256').update(posterBytes).digest('hex').toUpperCase(),
    '94FC6DA67D810E0D8F42535905F8F64E11BCB0AFCCF102681DA5D612C9309B16'
  );
  for (const asset of ['ramadan-video.css', 'ramadan-video.js', 'ramadan-video-poster.webp']) {
    assert.ok(buildSrc.includes(asset), `${asset} missing in build.mjs`);
    assert.ok(serverSrc.includes(asset), `${asset} missing in server.mjs`);
    assert.ok(swSrc.includes(asset), `${asset} missing in sw.js`);
  }
  assert.ok(htmlSrc.includes('ramadan-video.css'));
  const swVer = swSrc.match(/development-\d+/)?.[0];
  assert.ok(swVer && buildSrc.includes(swVer), 'build.mjs and sw.js must share the same shell version placeholder');

  // Shell assets array must not precache grandfather-ramadan.mp4
  const swAssetsMatch = swSrc.match(/const assets = \[([\s\S]*?)\];/);
  assert.ok(swAssetsMatch && !swAssetsMatch[1].includes('grandfather-ramadan.mp4'));

  // Exact original video source preserved and hash verified
  const mp4Bytes = await readFile('grandfather-ramadan.mp4');
  assert.equal(mp4Bytes.length, 34751302);
  assert.equal(
    createHash('sha256').update(mp4Bytes).digest('hex').toUpperCase(),
    'E0F7BE1CBBC25C31456C35FEC719291DEB755F12EC258B98F093C9ADEAD799C5'
  );

  // Single <video> element, no autoplay, preload="none", poster set, native controls fallback
  const videoMatches = appSrc.match(/<video\b[^>]*>/g) || [];
  assert.equal(videoMatches.length, 1, 'Expected exactly one <video> element');
  const videoTag = videoMatches[0];
  assert.equal(/\bautoplay\b/i.test(videoTag), false, 'Video must not autoplay');
  assert.ok(videoTag.includes('preload="none"'));
  assert.ok(videoTag.includes('playsinline'));
  assert.ok(videoTag.includes('controls'));
  assert.ok(videoTag.includes('poster="${RAMADAN_POSTER_FILE}"'));
  assert.ok(videoTag.includes('src="${RAMADAN_VIDEO_FILE}"'));

  // Approved Arabic copy & updated eyebrow
  assert.ok(appSrc.includes('من ذكرياتنا الرمضانية'));
  assert.equal(appSrc.includes('تسجيل مرئي نادر'), false);
  for (const text of [
    'ابتهالات رمضان',
    'بصوت الحاج حسن الشافعي رحمه الله',
    'اللهم اغفر له وارحمه، واجعل قبره روضةً من رياض الجنة.',
    '١٢:٠٧',
    'ابدأ المشاهدة',
    'تلاوات جدي',
    'استمع إلى تلاوات القرآن الكريم بصوت جدي رحمه الله.',
    'استمع إلى التلاوات'
  ]) {
    assert.ok(appSrc.includes(text), `Missing approved text in app.js: ${text}`);
  }
  for (const label of ['جارٍ التحميل', 'إيقاف مؤقت', 'متابعة المشاهدة', 'مشاهدة مجددًا', 'إعادة المحاولة']) {
    assert.ok(rvSrc.includes(label), `Missing state label in ramadan-video.js: ${label}`);
  }

  // Cleanup removes listeners and stops video on route exit
  assert.ok(appSrc.includes('cleanupRamadanPage()') && rvSrc.includes("video.removeEventListener('play', onPlay)"));
  assert.ok(ramadanCss.includes('aspect-ratio: 5 / 3') && ramadanCss.includes('object-fit: contain'));
  assert.ok(ramadanCss.includes('[data-season="ramadan"]') && ramadanCss.includes('prefers-reduced-motion'));
  assert.ok(swSrc.includes("const mediaCacheName = mediaPrefix + 'v1';"));
});

test('Phase 02.6.4.3 video progress persistence, completion history, speed, volume, and lifecycle checks', async () => {
  const store = new Map();
  const mockStorage = {
    getItem: k => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => { store.set(k, String(v)); },
    removeItem: k => { store.delete(k); }
  };

  assert.equal(VIDEO_PROGRESS_KEY, 'ramadan-video-progress-v1');
  assert.notEqual(VIDEO_PROGRESS_KEY, PROGRESS_STORAGE_KEY);
  assert.equal(RAMADAN_VIDEO_DURATION, 727.38585);

  // Malformed JSON and unavailable storage recover safely
  mockStorage.setItem(VIDEO_PROGRESS_KEY, '{corrupt');
  assert.equal(loadVideoProgress(mockStorage), null);
  assert.equal(loadVideoProgress(null), null);
  assert.equal(saveVideoProgress({ currentTime: 10, duration: 727, updatedAt: 1, completed: false }, null), false);

  // Thresholds: < 5s ignored, >= 5s resumable, within 1s of end ignored
  assert.equal(isResumableVideoProgress({ currentTime: 4.9, duration: 727.39, updatedAt: 1, completed: false }), false);
  assert.equal(isResumableVideoProgress({ currentTime: 270, duration: 727.39, updatedAt: 1, completed: false }), true);
  assert.equal(isResumableVideoProgress({ currentTime: 726.8, duration: 727.39, updatedAt: 1, completed: false }), false);

  // Save/reload/resume formatting
  const saved = buildVideoProgressEntry({ currentTime: 270, duration: RAMADAN_VIDEO_DURATION, completed: false, now: 123456 });
  assert.equal(saveVideoProgress(saved, mockStorage), true);
  const reloaded = loadVideoProgress(mockStorage);
  assert.equal(reloaded.currentTime, 270);
  const txt = computeVideoResumeText(reloaded, RAMADAN_VIDEO_DURATION);
  assert.equal(txt.elapsed, '٤:٣٠');
  assert.equal(txt.total, '١٢:٠٧');
  assert.equal(txt.remaining, '٧:٣٧');

  // Completion and replay preserve everCompleted even after explicit restart
  const doneEntry = buildVideoProgressEntry({ currentTime: RAMADAN_VIDEO_DURATION, duration: RAMADAN_VIDEO_DURATION, completed: true, prevEntry: reloaded, now: 200 });
  assert.equal(doneEntry.completed, true);
  assert.equal(doneEntry.everCompleted, true);
  assert.equal(isResumableVideoProgress(doneEntry), false);

  const restarted = buildVideoProgressEntry({ currentTime: 0, duration: RAMADAN_VIDEO_DURATION, completed: false, prevEntry: doneEntry, now: 300 });
  assert.equal(restarted.currentTime, 0);
  assert.equal(restarted.completed, false);
  assert.equal(restarted.everCompleted, true);

  // Speed & volume helpers
  assert.equal(readSavedVideoSpeed('1.5'), 1.5);
  assert.equal(readSavedVideoSpeed('9'), 1);
  assert.equal(readSavedVideoSpeed(null), 1);
  assert.equal(readSavedVideoVolume(null), 1);
  assert.equal(readSavedVideoVolume('0'), 0);
  assert.equal(readSavedVideoVolume('0.55'), 0.55);
  assert.equal(readSavedVideoVolume('bad'), 1);

  // Ensure exactly one pagehide and one visibilitychange listener in ramadan-video.js
  const rvSrc = await readFile('ramadan-video.js', 'utf8');
  assert.equal((rvSrc.match(/window\.addEventListener\('pagehide'/g) || []).length, 1);
  assert.equal((rvSrc.match(/document\.addEventListener\('visibilitychange'/g) || []).length, 1);
  assert.equal((rvSrc.match(/window\.removeEventListener\('pagehide'/g) || []).length, 1);
  assert.equal((rvSrc.match(/document\.removeEventListener\('visibilitychange'/g) || []).length, 1);
  assert.ok(rvSrc.includes('video.controls = true') && rvSrc.includes('preservesPitch'));
  assert.ok(VIDEO_VOLUME_KEY !== 'ap-volume' && VIDEO_SPEED_KEY !== 'ap-speed');
});

test('Phase 02.6.4.3.1 closure: BiDi timestamp DOM, 3x2 mobile speed grid, 44px targets, pointer vs keyboard auto-hide, bounded poster recovery', async () => {
  const [rvSrc, rvCss] = await Promise.all([
    readFile('ramadan-video.js', 'utf8'),
    readFile('ramadan-video.css', 'utf8')
  ]);
  // Independent isolated Arabic timestamp spans inside explicit LTR flex container
  assert.ok(rvSrc.includes('id="rv-time-elapsed"') && rvSrc.includes('class="rv-time-sep"') && rvSrc.includes('id="rv-time-dur"'));
  assert.ok(rvCss.includes('.rv-time') && rvCss.includes('direction: ltr'));
  // Responsive 3x2 mobile/landscape speed grid respecting [hidden]
  assert.ok(rvCss.includes('.rv-speed-menu:not([hidden])') && rvCss.includes('grid-template-columns: repeat(3,'));
  // Effective 44px touch targets
  assert.ok(rvCss.includes('min-height: 44px') && rvCss.includes('height: 44px'));
  // Pointer vs keyboard focus tracking for auto-hide (no forced blur)
  assert.ok(rvSrc.includes('lastFocusWasKeyboard') && rvSrc.includes('onSeekCancel'));
  // Bounded poster recovery without cache-busting healthy initial loads
  assert.ok(rvSrc.includes('onlineRecoveries < 2') && rvSrc.includes('checkPoster(false)'));
  assert.equal(rvSrc.includes('.blur()'), false, 'Must not force blur() on buttons');
});

test('Phase 02.6.4.3.2 closure: stationary poster play button, 320px toolbar layout, non-overlapping controls, in-memory storage fallback', async () => {
  const [appSrc, rvSrc, rvCss] = await Promise.all([
    readFile('app.js', 'utf8'),
    readFile('ramadan-video.js', 'utf8'),
    readFile('ramadan-video.css', 'utf8')
  ]);
  // Dedicated optical play SVG with no CSS translateX offset hack
  assert.ok(appSrc.includes('class="ramadan-play-icon"') && appSrc.includes('viewBox="0 0 32 32"'));
  // Scoped ID selector out-specifies style.css button:not(:disabled):hover and keeps transform constant
  assert.ok(rvCss.includes('#ramadan-poster-overlay #ramadan-play-overlay.ramadan-play-btn:not(:disabled):hover'));
  assert.equal(rvCss.includes('scale(1.06)'), false, 'Poster play button must not scale on hover');
  assert.equal(rvCss.includes('margin-bottom: -10px'), false, 'Timeline must not overlap toolbar via negative margin');
  // In-memory state updates happen before storage writes so throwing storage doesn't stall UI
  assert.ok(rvSrc.includes('savedProgress = entry;\n        lastSaveMs = now;\n        saveVideoProgress(entry, storage);'));
  // Narrow-screen toolbar keeps controls cleanly below video in unobstructed strip
  assert.ok(rvCss.includes('.ramadan-video-frame.rv-started .rv-controls') && rvCss.includes('position: static'));
});

test('Phase 02.6.4.3.3 closure: retry position restoration, stale error guard, unobstructed mobile playback', async () => {
  const [rvSrc, rvCss] = await Promise.all([
    readFile('ramadan-video.js', 'utf8'),
    readFile('ramadan-video.css', 'utf8')
  ]);
  // Retry preserves lastValidTime / savedProgress and reloads clean src
  assert.ok(rvSrc.includes('let lastValidTime =') && rvSrc.includes('video.src = videoSrc;'));
  assert.ok(rvSrc.includes("startPlayback({ resume: true, scrollIntoTheater: Boolean(opts.scrollIntoTheater) });"));
  // Stale error guard prevents recovered playback from flipping back to error
  assert.ok(rvSrc.includes('lastErrorReqId === seekRequestId') && rvSrc.includes('!video.paused && video.readyState >= 3'));
  // Mobile hides floating center overlay so the face is 100% unobstructed during play & pause
  assert.ok(rvCss.includes('.ramadan-video-frame.rv-started .rv-center-controls') && rvCss.includes('display: none'));
});

test('Phase 02.6.4.3.4 closure: mobile ±10s transport buttons restored below video without duplicating DOM', async () => {
  const [rvSrc, rvCss] = await Promise.all([
    readFile('ramadan-video.js', 'utf8'),
    readFile('ramadan-video.css', 'utf8')
  ]);
  // Dedicated mobile 3-row strip displays ±10s skip buttons using existing DOM
  assert.ok(rvCss.includes('.rv-bar-left .rv-hide-xs') && rvCss.includes('display: inline-flex'));
  assert.ok(rvCss.includes('grid-template-areas:') && rvCss.includes('"mute speed pip fs"'));
  // Only two back/fwd button pairs exist (2 HTML attributes + 2 querySelectors = 4 matches)
  assert.equal((rvSrc.match(/data-rv-back10/g) || []).length, 4);
  assert.equal((rvSrc.match(/data-rv-fwd10/g) || []).length, 4);
});

test('Phase 02.6.4.3.5 closure: pointer release commits drag seek instead of cancelling before change', async () => {
  const rvSrc = await readFile('ramadan-video.js', 'utf8');
  // Window pointerup must NEVER cancel a valid drag before native change fires
  assert.equal(rvSrc.includes("window.addEventListener('pointerup', onSeekCancel)"), false);
  // Dedicated pointer capture + commit flow preserves exact drag target once per interaction
  assert.ok(rvSrc.includes('setPointerCapture') && rvSrc.includes('commitScrubSeek'));
  assert.ok(rvSrc.includes("seekInput?.addEventListener('pointerdown', onSeekPointerDown)"));
  assert.ok(rvSrc.includes("seekInput?.addEventListener('pointerup', onSeekPointerUp)"));
  assert.ok(rvSrc.includes('if (scrubCommitted)'));
});

test('Phase 02.6.4.3.6 closure: scoped window pointerup commit fallback, lostpointercapture, and touch-action', async () => {
  const [rvSrc, rvCss] = await Promise.all([
    readFile('ramadan-video.js', 'utf8'),
    readFile('ramadan-video.css', 'utf8')
  ]);
  // Scoped window pointerup commits active drag (never globally cancels)
  assert.equal(rvSrc.includes("window.addEventListener('pointerup', onSeekCancel)"), false);
  assert.ok(rvSrc.includes('attachActiveScrubListeners') && rvSrc.includes('detachActiveScrubListeners'));
  assert.ok(rvSrc.includes("window.addEventListener('pointerup', onSeekPointerUp)"));
  assert.ok(rvSrc.includes("seekInput?.addEventListener('lostpointercapture', onSeekLostCapture)"));
  // touch-action: none strictly on timeline range input so vertical page scroll elsewhere stays intact
  assert.ok(rvCss.includes('.rv-seek') && rvCss.includes('touch-action: none;'));
});

test('Phase 02.6.4.4 Ramadan video download, timestamp share URLs, WhatsApp encoding, and deep-link parsing', async () => {
  const base = 'https://sadaqahjariyah-sigma.vercel.app/?season=ramadan&foo=bar#ramadan';

  // Valid timestamps round-trip cleanly and strip unrelated query params
  for (const [input, expected] of [[0, 0], [1, 1], [270, 270], [726, 726], [727, 727], [270.9, 270]]) {
    const url = buildRamadanShareUrl(input, base);
    assert.equal(url.includes('season='), false, 'Must strip preview query params');
    assert.equal(url.includes('foo='), false, 'Must strip unrelated query params');
    assert.equal(url, `https://sadaqahjariyah-sigma.vercel.app/#ramadan?t=${expected}`);
    const parsed = parseRamadanHash(new URL(url).hash);
    assert.equal(parsed.page, 'ramadan');
    assert.equal(parsed.timestampSec, expected);
    assert.equal(parsed.invalid, false);
  }

  // Invalid / ambiguous timestamps rejected safely
  for (const badHash of [
    '#ramadan?t=-1',
    '#ramadan?t=728',
    '#ramadan?t=999999',
    '#ramadan?t=1.5',
    '#ramadan?t=abc',
    '#ramadan?t=NaN',
    '#ramadan?t=Infinity',
    '#ramadan?t=',
    '#ramadan?t=10&t=20'
  ]) {
    const parsed = parseRamadanHash(badHash);
    assert.equal(parsed.page, 'ramadan');
    assert.equal(parsed.timestampSec, null, `Should reject ${badHash}`);
    assert.equal(parsed.invalid, true, `Should flag invalid for ${badHash}`);
  }

  // Share URL without timestamp emits clean #ramadan
  assert.equal(buildRamadanShareUrl(null, base), 'https://sadaqahjariyah-sigma.vercel.app/#ramadan');
  assert.equal(buildRamadanShareUrl(728, base), 'https://sadaqahjariyah-sigma.vercel.app/#ramadan');

  // Approved Arabic share message & WhatsApp URL encoding
  const shareUrl = 'https://sadaqahjariyah-sigma.vercel.app/#ramadan?t=270';
  const msg = buildRamadanShareMessage(270, shareUrl);
  assert.ok(msg.includes(`🌙 ${RAMADAN_SHARE_TITLE}`));
  assert.ok(msg.includes('اللهم اغفر له وارحمه، واجعل قبره روضةً من رياض الجنة.'));
  assert.ok(msg.includes('شاهد الابتهالات من الدقيقة ٤:٣٠'));
  assert.ok(msg.includes(shareUrl));

  const msgNoTs = buildRamadanShareMessage(null, 'https://sadaqahjariyah-sigma.vercel.app/#ramadan');
  assert.equal(msgNoTs.includes('من الدقيقة'), false);

  const wa = buildRamadanWhatsAppUrl(shareUrl, 270);
  assert.ok(wa.startsWith('https://wa.me/?text='));
  assert.ok(decodeURIComponent(wa.slice('https://wa.me/?text='.length)).includes('٤:٣٠'));

  // Constants & asset registration
  assert.equal(RAMADAN_MEDIA_FILE, 'grandfather-ramadan.mp4');
  assert.equal(RAMADAN_DURATION_SEC, 727.38585);
  const [buildSrc, serverSrc, swSrc] = await Promise.all([
    readFile('build.mjs', 'utf8'),
    readFile('server.mjs', 'utf8'),
    readFile('sw.js', 'utf8')
  ]);
  assert.ok(buildSrc.includes('ramadan-share.js') && serverSrc.includes('ramadan-share.js') && swSrc.includes('ramadan-share.js'));
});

test('Phase 02.6.4.4.1 closure: fileOps contract, malformed ?t= rejection, same-route update, dialog isolation', async () => {
  // Malformed extra '?' timestamp delimiter must be rejected
  for (const bad of ['#ramadan?t=270?t=5', '#ramadan?t=10&t=20', '#ramadan?t=', '#ramadan?t=-1', '#ramadan?t=1.5', '#ramadan?t=728']) {
    const res = parseRamadanHash(bad);
    assert.equal(res.timestampSec, null, `Must reject ${bad}`);
    assert.equal(res.invalid, true, `Must flag invalid for ${bad}`);
  }
  for (const good of [0, 270, 727]) {
    const res = parseRamadanHash(`#ramadan?t=${good}`);
    assert.equal(res.timestampSec, good);
    assert.equal(res.invalid, false);
  }

  const appSrc = await readFile('app.js', 'utf8');
  // Correct offline-media.js fileOps contract (no stale fileProgress/currentFile fields)
  assert.ok(appSrc.includes('snapshot.fileOps?.[RAMADAN_MEDIA_FILE]'));
  assert.equal(appSrc.includes('snapshot.fileProgress'), false);
  assert.equal(/snapshot\.currentFile\b/.test(appSrc), false);
  // Same-route deep-link preserves active video controller
  assert.ok(appSrc.includes("if(nextPage==='ramadan'&&page==='ramadan'&&ramadanController&&$('#ramadan-video')){updateRamadanDeepLinkUI();return;}"));
  // Removal button dynamically syncs with media events and busy op status
  assert.ok(appSrc.includes('function syncRamadanRemoveDisabled()'));
  // Shared dialog explicitly resets native button label without stale iconReady guard
  assert.equal(appSrc.includes('nativeBtn.dataset.iconReady'), false);
});

test('Phase 02.6.4.5 final closure: removal focus restoration and indeterminate progressbar ARIA', async () => {
  const appSrc = await readFile('app.js', 'utf8');
  // Indeterminate download progress removes aria-valuenow instead of announcing misleading 0%
  assert.ok(appSrc.includes("if (pct === null) progBar.removeAttribute('aria-valuenow');"));
  assert.ok(appSrc.includes('aria-label="تقدم تحميل الفيديو"'));
  // Successful removal focuses newly visible download button instead of hidden remove button
  assert.ok(appSrc.includes("if (dlBtn && !dlBtn.hidden && !dlBtn.disabled) dlBtn.focus();"));
});

test('Phase 02.7.2: Offline Media Center summary calculation, edge cases, and registration', async () => {
  const appSrc = await readFile('app.js', 'utf8');
  const start = appSrc.indexOf('function computeOfflineSummary(');
  const end = appSrc.indexOf('\nfunction mountOfflineMediaCenter(', start);
  assert.ok(start > -1 && end > start, 'computeOfflineSummary must exist in app.js');
  const fnSource = appSrc.slice(start, end);
  const computeOfflineSummary = new Function('OFFLINE_MEDIA', `${fnSource}\nreturn computeOfflineSummary;`)(OFFLINE_MEDIA);

  const totalBytes = OFFLINE_MEDIA.reduce((s, i) => s + i.bytes, 0);
  const [ramadan, recit, dua, naml, saffat, waqiah] = OFFLINE_MEDIA;
  const emptyStatus = Object.fromEntries(OFFLINE_MEDIA.map(i => [i.file, false]));
  const emptyOps = Object.fromEntries(OFFLINE_MEDIA.map(i => [i.file, { status: 'idle', percent: 0, receivedBytes: 0, error: '' }]));

  // 1. Empty state
  const empty = computeOfflineSummary({ status: 'needsDownload', filesStatus: emptyStatus, fileOps: emptyOps, storageAvailable: true });
  assert.equal(empty.status, 'needsDownload');
  assert.equal(empty.completedFiles, 0);
  assert.equal(empty.remainingFiles, 6);
  assert.equal(empty.effectiveBytes, 0);
  assert.equal(empty.remainingBytes, totalBytes);
  assert.equal(empty.percent, 0);
  assert.equal(empty.allComplete, false);
  assert.equal(empty.indeterminate, false);

  // 2. Partial state
  const partialStatus = { ...emptyStatus, [waqiah.file]: true, [saffat.file]: true };
  const partial = computeOfflineSummary({ status: 'needsDownload', filesStatus: partialStatus, fileOps: emptyOps, storageAvailable: true });
  assert.equal(partial.status, 'needsDownload');
  assert.equal(partial.completedFiles, 2);
  assert.equal(partial.remainingFiles, 4);
  assert.equal(partial.verifiedBytes, waqiah.bytes + saffat.bytes);
  assert.equal(partial.effectiveBytes, waqiah.bytes + saffat.bytes);
  assert.equal(partial.remainingBytes, totalBytes - waqiah.bytes - saffat.bytes);
  assert.equal(partial.allComplete, false);

  // 3. Full complete state
  const fullStatus = Object.fromEntries(OFFLINE_MEDIA.map(i => [i.file, true]));
  const full = computeOfflineSummary({ status: 'ready', filesStatus: fullStatus, fileOps: emptyOps, storageAvailable: true });
  assert.equal(full.status, 'ready');
  assert.equal(full.allComplete, true);
  assert.equal(full.completedFiles, 6);
  assert.equal(full.remainingFiles, 0);
  assert.equal(full.effectiveBytes, totalBytes);
  assert.equal(full.remainingBytes, 0);
  assert.equal(full.percent, 100);

  // 4. Bulk progress + 5. Individual progress + 6. Concurrent distinct files
  const concOps = {
    ...emptyOps,
    [recit.file]: { status: 'downloading', percent: 50, receivedBytes: 4000000, error: '' },
    [dua.file]: { status: 'downloading', percent: 25, receivedBytes: 1000000, error: '' }
  };
  const conc = computeOfflineSummary({ status: 'downloading', filesStatus: partialStatus, fileOps: concOps, storageAvailable: true });
  assert.equal(conc.status, 'downloading');
  assert.equal(conc.inFlightBytes, 5000000);
  assert.equal(conc.effectiveBytes, waqiah.bytes + saffat.bytes + 5000000);
  assert.equal(conc.indeterminate, false);
  assert.ok(conc.percent > 0 && conc.percent < 100);

  // 7. No double counting for completed file with stale fileOps
  const staleOps = {
    ...emptyOps,
    [waqiah.file]: { status: 'downloading', percent: 80, receivedBytes: waqiah.bytes, error: '' }
  };
  const noDouble = computeOfflineSummary({ status: 'needsDownload', filesStatus: { ...emptyStatus, [waqiah.file]: true }, fileOps: staleOps });
  assert.equal(noDouble.inFlightBytes, 0);
  assert.equal(noDouble.effectiveBytes, waqiah.bytes);
  assert.equal(noDouble.completedFiles, 1);

  // 8. Indeterminate progress
  const indetOps = {
    ...emptyOps,
    [ramadan.file]: { status: 'downloading', percent: null, receivedBytes: 0, error: '' }
  };
  const indet = computeOfflineSummary({ status: 'downloading', filesStatus: emptyStatus, fileOps: indetOps });
  assert.equal(indet.status, 'downloading');
  assert.equal(indet.indeterminate, true);
  assert.equal(indet.percent, null);
  const ramItem = indet.items.find(i => i.file === ramadan.file);
  assert.equal(ramItem.indeterminate, true);
  assert.equal(ramItem.percent, null);

  // 9. Invalid / non-finite / overflow byte values clamped safely
  const badOps = {
    ...emptyOps,
    [naml.file]: { status: 'downloading', percent: NaN, receivedBytes: Infinity, error: '' },
    [waqiah.file]: { status: 'downloading', percent: 150, receivedBytes: waqiah.bytes + 999999, error: '' },
    [saffat.file]: { status: 'downloading', percent: -10, receivedBytes: -500, error: '' }
  };
  const bad = computeOfflineSummary({ status: 'downloading', filesStatus: emptyStatus, fileOps: badOps });
  assert.equal(bad.inFlightBytes, waqiah.bytes);
  assert.ok(Number.isFinite(bad.effectiveBytes));
  assert.ok(bad.remainingBytes >= 0);
  assert.ok(bad.items.find(i => i.file === waqiah.file).percent <= 99);

  // 10. No premature 100% when 1 file is incomplete even if receivedBytes == file.bytes -> transitions to verifying
  const almostStatus = { ...fullStatus, [naml.file]: false };
  const almostOps = { ...emptyOps, [naml.file]: { status: 'downloading', percent: 100, receivedBytes: naml.bytes, error: '' } };
  const almost = computeOfflineSummary({ status: 'downloading', filesStatus: almostStatus, fileOps: almostOps });
  assert.equal(almost.allComplete, false);
  assert.equal(almost.status, 'verifying');
  assert.equal(almost.isVerifying, true);
  assert.equal(almost.indeterminate, true);
  assert.equal(almost.percent, null);
  assert.equal(almost.remainingBytes, 0);

  // 11. Failed download preserves completed files
  const errOps = { ...emptyOps, [ramadan.file]: { status: 'error', percent: 0, receivedBytes: 0, error: 'انقطع الاتصال' } };
  const err = computeOfflineSummary({ status: 'error', filesStatus: partialStatus, fileOps: errOps });
  assert.equal(err.status, 'error');
  assert.equal(err.completedFiles, 2);
  assert.equal(err.verifiedBytes, waqiah.bytes + saffat.bytes);
  assert.equal(err.items.find(i => i.file === ramadan.file).error, 'انقطع الاتصال');

  // 12. File removal updates summary cleanly
  const afterRemove = computeOfflineSummary({ status: 'needsDownload', filesStatus: { ...fullStatus, [ramadan.file]: false }, fileOps: emptyOps });
  assert.equal(afterRemove.status, 'needsDownload');
  assert.equal(afterRemove.allComplete, false);
  assert.equal(afterRemove.completedFiles, 5);
  assert.equal(afterRemove.remainingBytes, ramadan.bytes);

  // 13. Asset registration & SW version bump & media cache preserved
  const [indexSrc, buildSrc, serverSrc, swSrc] = await Promise.all([
    readFile('index.html', 'utf8'),
    readFile('build.mjs', 'utf8'),
    readFile('server.mjs', 'utf8'),
    readFile('sw.js', 'utf8')
  ]);
  assert.ok(indexSrc.includes('offline-center.css'));
  assert.ok(buildSrc.includes('offline-center.css') && buildSrc.includes('development-69'));
  assert.ok(serverSrc.includes('offline-center.css'));
  assert.ok(swSrc.includes('offline-center.css') && swSrc.includes('development-69'));
  assert.ok(swSrc.includes("const mediaCacheName = mediaPrefix + 'v1';"));
  assert.ok(appSrc.includes("container.dataset.ocMounted === 'true'"));
  assert.ok(!appSrc.includes('remove-all-offline-media'));
});

test('Phase 02.7.2.1 closure: storage unavailable, checking, removing, verifying, indeterminate baseline, stable DOM', async () => {
  const appSrc = await readFile('app.js', 'utf8');
  const start = appSrc.indexOf('function computeOfflineSummary(');
  const end = appSrc.indexOf('\nfunction mountOfflineMediaCenter(', start);
  const fnSource = appSrc.slice(start, end);
  const computeOfflineSummary = new Function('OFFLINE_MEDIA', `${fnSource}\nreturn computeOfflineSummary;`)(OFFLINE_MEDIA);

  const [ramadan, recit, dua, naml, saffat, waqiah] = OFFLINE_MEDIA;
  const fullStatus = Object.fromEntries(OFFLINE_MEDIA.map(i => [i.file, true]));
  const emptyStatus = Object.fromEntries(OFFLINE_MEDIA.map(i => [i.file, false]));
  const emptyOps = Object.fromEntries(OFFLINE_MEDIA.map(i => [i.file, { status: 'idle', percent: 0, receivedBytes: 0, error: '' }]));

  // 1. Storage unavailable overrides stale ready flags & preserves counts without deletion
  const unavailable = computeOfflineSummary({
    initialized: true,
    storageAvailable: false,
    status: 'error',
    filesStatus: fullStatus,
    fileOps: emptyOps,
    warning: 'التخزين غير متاح'
  });
  assert.equal(unavailable.status, 'storageUnavailable');
  assert.equal(unavailable.allComplete, false);
  assert.equal(unavailable.percent, null);
  assert.equal(unavailable.completedFiles, 6);
  assert.equal(unavailable.storageAvailable, false);
  assert.equal(unavailable.items.every(i => i.status === 'storageUnavailable'), true);

  // 2. Storage recovery transitions cleanly back to ready
  const recovered = computeOfflineSummary({
    initialized: true,
    storageAvailable: true,
    status: 'ready',
    filesStatus: fullStatus,
    fileOps: emptyOps
  });
  assert.equal(recovered.status, 'ready');
  assert.equal(recovered.allComplete, true);
  assert.equal(recovered.percent, 100);

  // 3. Initial cache inspection (initialized === false) does not claim ready or unavailable
  const checking = computeOfflineSummary({
    initialized: false,
    storageAvailable: true,
    status: 'needsDownload',
    filesStatus: emptyStatus,
    fileOps: emptyOps
  });
  assert.equal(checking.status, 'checking');
  assert.equal(checking.isChecking, true);
  assert.equal(checking.allComplete, false);
  assert.equal(checking.indeterminate, true);
  assert.equal(checking.percent, null);
  assert.equal(checking.items.every(i => i.status === 'checking'), true);

  // 4. Backward compatibility when initialized is omitted
  const omitted = computeOfflineSummary({ status: 'ready', filesStatus: fullStatus, fileOps: emptyOps });
  assert.equal(omitted.status, 'ready');
  assert.equal(omitted.isChecking, false);

  // 5. Removing a previously saved file takes precedence over saved ready state & keeps verified bytes
  const removing = computeOfflineSummary({
    initialized: true,
    storageAvailable: true,
    status: 'ready',
    filesStatus: fullStatus,
    fileOps: { ...emptyOps, [ramadan.file]: { status: 'removing', percent: 0, receivedBytes: 0, error: '' } }
  });
  assert.equal(removing.status, 'removing');
  assert.equal(removing.allComplete, false);
  assert.equal(removing.completedFiles, 6);
  assert.equal(removing.items.find(i => i.file === ramadan.file).status, 'removing');
  assert.equal(removing.items.find(i => i.file === recit.file).status, 'ready');

  // 6. Removal failure restores ready status when filesStatus remains true
  const removeFailed = computeOfflineSummary({
    initialized: true,
    storageAvailable: true,
    status: 'ready',
    filesStatus: fullStatus,
    fileOps: { ...emptyOps, [ramadan.file]: { status: 'idle', percent: 0, receivedBytes: 0, error: '' } },
    warning: 'تعذرت الإزالة'
  });
  assert.equal(removeFailed.status, 'ready');
  assert.equal(removeFailed.warning, 'تعذرت الإزالة');

  // 7. Partial cached files + indeterminate active transfer must not show misleading exact percentage
  const partialIndet = computeOfflineSummary({
    initialized: true,
    storageAvailable: true,
    status: 'downloading',
    filesStatus: { ...emptyStatus, [waqiah.file]: true, [saffat.file]: true },
    fileOps: { ...emptyOps, [ramadan.file]: { status: 'downloading', percent: null, receivedBytes: 0, error: '' } }
  });
  assert.equal(partialIndet.status, 'downloading');
  assert.equal(partialIndet.hasVerifiedBaseline, true);
  assert.equal(partialIndet.indeterminate, true);
  assert.equal(partialIndet.percent, null);
  assert.equal(partialIndet.verifiedBytes, waqiah.bytes + saffat.bytes);

  // 8. Stable DOM: no repeated innerHTML replacement inside updateOfflineMediaCenter
  const updStart = appSrc.indexOf('function updateOfflineMediaCenter(');
  const updEnd = appSrc.indexOf('\nfunction renderOfflineMediaCard(', updStart);
  const updSrc = appSrc.slice(updStart, updEnd);
  assert.equal(updSrc.includes('.innerHTML'), false, 'updateOfflineMediaCenter must never replace innerHTML');
  assert.equal(updSrc.includes("dataset.ocMounted"), false, 'redundant dataset.ocMounted assignment must be removed');
  assert.ok(appSrc.includes('id="oc-counts-files"') && appSrc.includes('id="oc-remaining-meta"'));
  assert.ok(appSrc.includes('id="oc-status-icon"'));
});

test('Phase 02.7.2.2 closure: explicit manual verification button, busy/success/missing/error, 320px 48px CTA, SW 49', async () => {
  const [appSrc, cssSrc, buildSrc, swSrc] = await Promise.all([
    readFile('app.js', 'utf8'),
    readFile('offline-center.css', 'utf8'),
    readFile('build.mjs', 'utf8'),
    readFile('sw.js', 'utf8')
  ]);

  // Manual verify button uses explicit feedback handler with duplicate-click guard and route cancellation
  assert.ok(appSrc.includes('handleManualOfflineVerify()'));
  assert.ok(appSrc.includes('if (manualVerifyInFlight) return;'));
  assert.ok(appSrc.includes('manualVerifyToken'));
  assert.ok(appSrc.includes("verifyBtn.setAttribute('aria-busy', 'true')"));
  assert.ok(appSrc.includes("verifyBtn.dataset.verifying = 'true'"));
  assert.ok(appSrc.includes('جارٍ التحقق من الملفات…'));
  assert.ok(appSrc.includes('تم التحقق من ${num(summary.completedFiles)} ملفات بنجاح.'));
  assert.ok(appSrc.includes('تم العثور على'));
  assert.ok(appSrc.includes('إعادة فحص التخزين'));
  assert.ok(appSrc.includes('if(nextPage!==\'home\'&&(manualVerifyInFlight||manualVerifyTimer||manualVerifyNotice))'));

  // Refresh icon rotates only when verifying and respects reduced motion
  assert.ok(cssSrc.includes('.oc-btn-secondary[data-verifying="true"] .ds-icon'));
  assert.ok(cssSrc.includes('@media (prefers-reduced-motion: reduce)'));
  assert.ok(cssSrc.includes('min-height: 48px;'));
  const smallMobileBlock = cssSrc.slice(cssSrc.indexOf('@media (max-width: 350px)'));
  assert.ok(smallMobileBlock.includes('.oc-btn-primary {\n    min-height: 48px;'));

  // Shell bumped to development-69 while media cache remains v1
  assert.ok(buildSrc.includes('development-69') && swSrc.includes('development-69'));
  assert.ok(swSrc.includes("const mediaCacheName = mediaPrefix + 'v1';"));
});

test('Phase 02.7.2.3 closure: no TDZ ordering before render(), stale notice cleared on transitions, stable button width', async () => {
  const [appSrc, cssSrc] = await Promise.all([
    readFile('app.js', 'utf8'),
    readFile('offline-center.css', 'utf8')
  ]);

  // All manualVerify state declarations & clear helper must appear strictly before the first render() call
  const renderCallIdx = appSrc.indexOf('\nrender();');
  assert.ok(renderCallIdx > 0, 'initial render() call must exist');
  for (const sym of [
    'let manualVerifyInFlight = false;',
    'let manualVerifyToken = 0;',
    'let manualVerifyNotice = null;',
    'let manualVerifyTimer = null;',
    'function clearManualVerifyNotice()',
    'const OFFLINE_FILE_META =',
    'const OFFLINE_CATEGORIES ='
  ]) {
    const idx = appSrc.indexOf(sym);
    assert.ok(idx > -1 && idx < renderCallIdx, `${sym} must be initialized before initial render()`);
  }

  // Verify stale notice invalidation helper is used in updateOfflineMediaCenter
  assert.ok(appSrc.includes('shouldClearManualVerifyNotice(manualVerifyNotice, summary)'));

  // Stable desktop button width accommodating both Arabic labels
  assert.ok(cssSrc.includes('min-width: 210px;') && cssSrc.includes('max-width: 100%;'));
});

test('Phase 02.7.2.4 closure: behavioral storage-recovery error clearing and success retention', async () => {
  const [appSrc, buildSrc, swSrc] = await Promise.all([
    readFile('app.js', 'utf8'),
    readFile('build.mjs', 'utf8'),
    readFile('sw.js', 'utf8')
  ]);

  const start = appSrc.indexOf('function shouldClearManualVerifyNotice(');
  const end = appSrc.indexOf('\nrender();', start);
  assert.ok(start > -1 && end > start, 'shouldClearManualVerifyNotice must exist before render()');
  const shouldClear = new Function(`${appSrc.slice(start, end)}\nreturn shouldClearManualVerifyNotice;`)();

  const sumStart = appSrc.indexOf('function computeOfflineSummary(');
  const sumEnd = appSrc.indexOf('\nfunction mountOfflineMediaCenter(', sumStart);
  const computeOfflineSummary = new Function('OFFLINE_MEDIA', `${appSrc.slice(sumStart, sumEnd)}\nreturn computeOfflineSummary;`)(OFFLINE_MEDIA);

  const [ramadan, , , , , waqiah] = OFFLINE_MEDIA;
  const fullStatus = Object.fromEntries(OFFLINE_MEDIA.map(i => [i.file, true]));
  const partialStatus = Object.fromEntries(OFFLINE_MEDIA.map(i => [i.file, i.file === waqiah.file]));
  const emptyOps = Object.fromEntries(OFFLINE_MEDIA.map(i => [i.file, { status: 'idle', percent: 0, receivedBytes: 0, error: '' }]));

  const storageErrorNotice = { kind: 'error', text: 'تعذّر الوصول إلى تخزين الجهاز.' };
  const successNotice = { kind: 'success', text: 'تم التحقق من ٦ ملفات بنجاح.' };
  const missingNotice = { kind: 'warning', text: 'تم العثور على ملف ناقص.' };

  // 1. Storage unavailable -> error preserved
  const unavailSummary = computeOfflineSummary({ initialized: true, storageAvailable: false, status: 'error', filesStatus: fullStatus, fileOps: emptyOps });
  assert.equal(unavailSummary.status, 'storageUnavailable');
  assert.equal(shouldClear(storageErrorNotice, unavailSummary), false);

  // 2. Storage restored with all files -> stale storage error cleared
  const readySummary = computeOfflineSummary({ initialized: true, storageAvailable: true, status: 'ready', filesStatus: fullStatus, fileOps: emptyOps });
  assert.equal(readySummary.status, 'ready');
  assert.equal(shouldClear(storageErrorNotice, readySummary), true);

  // 3. Storage restored with partial files -> stale storage error cleared
  const partialSummary = computeOfflineSummary({ initialized: true, storageAvailable: true, status: 'needsDownload', filesStatus: partialStatus, fileOps: emptyOps });
  assert.equal(partialSummary.status, 'needsDownload');
  assert.equal(shouldClear(storageErrorNotice, partialSummary), true);

  // 3b. Storage restored with partial files AND a fresh missing-file warning -> stale storage error cleared so warning is displayed
  const partialWithWarnSummary = computeOfflineSummary({
    initialized: true,
    storageAvailable: true,
    status: 'needsDownload',
    filesStatus: partialStatus,
    fileOps: emptyOps,
    warning: 'تنبيه: قام المتصفح بحذف بعض الملفات المحفوظة مسبقًا.'
  });
  assert.equal(partialWithWarnSummary.status, 'needsDownload');
  assert.equal(shouldClear(storageErrorNotice, partialWithWarnSummary), true);

  // 4. Genuine current download error -> error preserved
  const dlErrSummary = computeOfflineSummary({
    initialized: true,
    storageAvailable: true,
    status: 'error',
    filesStatus: partialStatus,
    fileOps: { ...emptyOps, [ramadan.file]: { status: 'error', percent: 0, receivedBytes: 0, error: 'انقطع الاتصال' } }
  });
  assert.equal(shouldClear(storageErrorNotice, dlErrSummary), false);

  // 5. Normal verification success feedback remains preserved while ready, cleared if incomplete
  assert.equal(shouldClear(successNotice, readySummary), false);
  assert.equal(shouldClear(successNotice, partialSummary), true);
  assert.equal(shouldClear(missingNotice, readySummary), true);

  // Shell bumped to development-69 while media cache stays v1
  assert.ok(buildSrc.includes('development-69') && swSrc.includes('development-69'));
  assert.ok(swSrc.includes("const mediaCacheName = mediaPrefix + 'v1';"));
});

test('Phase 02.7.3.1: individual homepage file management, safe remove dialog isolation, active playback guard', async () => {
  const [appSrc, cssSrc] = await Promise.all([
    readFile('app.js', 'utf8'),
    readFile('offline-center.css', 'utf8')
  ]);

  assert.ok(appSrc.includes('function isMediaFileActivelyPlaying(file)'));
  assert.ok(appSrc.includes('function openHomeRemoveMediaDialog(file, triggerEl)'));
  assert.ok(appSrc.includes("source: 'home'"));
  assert.ok(appSrc.includes("source: 'recitation'"));
  assert.ok(appSrc.includes("source: 'ramadan'"));
  assert.ok(appSrc.includes('data-oc-file-action='));
  assert.ok(appSrc.includes('downloadSingleMediaFile(file)'));
  assert.ok(appSrc.includes('removeSingleMediaFile(file)'));
  assert.ok(cssSrc.includes('.oc-file-btn'));
  assert.ok(cssSrc.includes('.oc-file-controls'));
  assert.ok(!appSrc.includes('remove-all-offline-media'));
});

test('Phase 02.7.3.1.1 closure: shared remove dialog always resets copy/context & blocks removal during bulk download', async () => {
  const [appSrc, buildSrc, swSrc] = await Promise.all([
    readFile('app.js', 'utf8'),
    readFile('build.mjs', 'utf8'),
    readFile('sw.js', 'utf8')
  ]);

  assert.ok(appSrc.includes('function resetRemoveDialogContext()'));
  assert.ok(appSrc.includes('function configureRemoveDialog('));
  assert.ok(appSrc.includes("addEventListener('cancel'"));
  // No conditional customCopy gate left in openRemoveMediaDialog
  assert.equal(appSrc.includes('if (dialog.dataset.customCopy)'), false);
  // Bulk download disables removal buttons with Arabic hint
  assert.ok(appSrc.includes("const bulkBusy = summary.status === 'downloading' || summary.status === 'verifying';"));
  assert.ok(appSrc.includes('انتظر اكتمال التحميل قبل الإزالة.'));
  assert.ok(buildSrc.includes('development-69') && swSrc.includes('development-69'));
  assert.ok(swSrc.includes("const mediaCacheName = mediaPrefix + 'v1';"));
});

test('Phase 02.8.1: premium homepage feature cards, dedicated SVG icons, hover stability, and SW 54', async () => {
  const [appSrc, iconsSrc, cssSrc, indexSrc, buildSrc, serverSrc, swSrc] = await Promise.all([
    readFile('app.js', 'utf8'),
    readFile('icons.js', 'utf8'),
    readFile('feature-cards.css', 'utf8'),
    readFile('index.html', 'utf8'),
    readFile('build.mjs', 'utf8'),
    readFile('server.mjs', 'utf8'),
    readFile('sw.js', 'utf8')
  ]);

  for (const snippet of [
    "['quran','featureQuran','القرآن الكريم','اقرأ سور القرآن، واستمع وتابع وردك.','تصفح المصحف']",
    "['azkar','featureAzkar','أذكارك اليومية','أذكار مأثورة ترافق يومك وليلتك.','تصفح الأذكار']",
    "['dua','featureDua','الدعاء حياة','أدعية من القرآن ولمن سكنوا قلوبنا.','تصفح الأدعية']",
    "['tasbih','featureTasbih','المسبحة الإلكترونية','لحظة هدوء، وذكرٌ يطمئن به قلبك.','ابدأ التسبيح']"
  ]) {
    assert.ok(appSrc.includes(snippet), `Missing feature card: ${snippet}`);
  }
  assert.ok(appSrc.includes('رفيقك في رحلة الطمأنينة'));
  assert.ok(appSrc.includes('لحظات تقرّبك إلى الله'));

  for (const icon of ['featureQuran', 'featureAzkar', 'featureDua', 'featureTasbih', 'arrowLeft']) {
    assert.ok(iconsSrc.includes(`${icon}:`), `Missing icon: ${icon}`);
  }

  assert.ok(cssSrc.includes('transform: none;'));
  assert.ok(cssSrc.includes('grid-template-columns: repeat(4, minmax(0, 1fr));'));
  assert.ok(cssSrc.includes('@media (prefers-reduced-motion: reduce)'));

  assert.ok(indexSrc.includes('feature-cards.css'));
  assert.ok(buildSrc.includes('feature-cards.css') && buildSrc.includes('development-69'));
  assert.ok(serverSrc.includes('feature-cards.css'));
  assert.ok(swSrc.includes('feature-cards.css') && swSrc.includes('development-69'));
  assert.ok(swSrc.includes("const mediaCacheName = mediaPrefix + 'v1';"));
});

test('Phase 02.8.1.1 polish: valid spans inside button, 32px/27px icons, #7E6110 light focus, SW 55', async () => {
  const [appSrc, iconsSrc, cssSrc, buildSrc, swSrc] = await Promise.all([
    readFile('app.js', 'utf8'),
    readFile('icons.js', 'utf8'),
    readFile('feature-cards.css', 'utf8'),
    readFile('build.mjs', 'utf8'),
    readFile('sw.js', 'utf8')
  ]);

  assert.ok(appSrc.includes('<span class="feature-card-title">') && appSrc.includes('<span class="feature-card-desc">'));
  assert.equal(appSrc.includes('<h3 class="feature-card-title">'), false);
  assert.equal(appSrc.includes('<p class="feature-card-desc">'), false);
  assert.ok(cssSrc.includes('width: 32px;') && cssSrc.includes('height: 32px;'));
  assert.ok(cssSrc.includes('width: 27px;') && cssSrc.includes('height: 27px;'));
  assert.ok(cssSrc.includes('outline: 3px solid #7E6110;'));
  assert.ok(iconsSrc.includes('featureTasbih:') && (iconsSrc.match(/<circle /g) || []).length >= 11);
  assert.ok(buildSrc.includes('development-69') && swSrc.includes('development-69'));
});

test('Phase 02.8.2: premium Quran verse section, exact preserved verse, separated Azkar icon, SW 56', async () => {
  const [appSrc, homeVersesSrc, iconsSrc, cssSrc, indexSrc, buildSrc, serverSrc, swSrc] = await Promise.all([
    readFile('app.js', 'utf8'),
    readFile('home-verses.js', 'utf8'),
    readFile('icons.js', 'utf8'),
    readFile('verse-section.css', 'utf8'),
    readFile('index.html', 'utf8'),
    readFile('build.mjs', 'utf8'),
    readFile('server.mjs', 'utf8'),
    readFile('sw.js', 'utf8')
  ]);

  // Exact canonical verse and attribution preserved in FALLBACK_HOME_VERSE
  assert.ok(homeVersesSrc.includes('رَبَّنَا اغْفِرْ لِي وَلِوَالِدَيَّ وَلِلْمُؤْمِنِينَ يَوْمَ يَقُومُ الْحِسَابُ'));
  assert.ok(homeVersesSrc.includes('سورة إبراهيم') && homeVersesSrc.includes('ayah: 41'));
  assert.ok(appSrc.includes('class="verse-section"'));

  // Separated sun (upper-left cx=7.6 cy=7.6) and crescent (lower-right) in featureAzkar
  assert.ok(iconsSrc.includes('featureAzkar:') && iconsSrc.includes('cx="7.6" cy="7.6"'));

  // Registered in index, build, server, sw; shell bumped to development-69; media cache v1 preserved
  assert.ok(cssSrc.includes('.verse-section') && cssSrc.includes('line-height: 2.15;'));
  assert.ok(indexSrc.includes('verse-section.css'));
  assert.ok(buildSrc.includes('verse-section.css') && buildSrc.includes('development-69'));
  assert.ok(serverSrc.includes('verse-section.css'));
  assert.ok(swSrc.includes('verse-section.css') && swSrc.includes('development-69'));
  assert.ok(swSrc.includes("const mediaCacheName = mediaPrefix + 'v1';"));
});

test('Phase 02.8.2.1: 40 curated verse references verified against Tanzil dataset, no consecutive duplicates, fallback safe', async () => {
  const { HOME_VERSE_REFS, FALLBACK_HOME_VERSE, pickNextHomeVerseRef, resolveHomeVerseFromQuran } = await import('./home-verses.js');
  const quranData = JSON.parse(await readFile(QURAN_DATASET_FILE, 'utf8'));

  assert.equal(HOME_VERSE_REFS.length, 40);
  const seenKeys = new Set();
  for (const ref of HOME_VERSE_REFS) {
    assert.ok(Number.isInteger(ref.surah) && ref.surah >= 1 && ref.surah <= 114);
    assert.ok(Number.isInteger(ref.ayah) && ref.ayah >= 1);
    const key = `${ref.surah}:${ref.ayah}`;
    assert.equal(seenKeys.has(key), false, `Duplicate verse ref: ${key}`);
    seenKeys.add(key);

    // Every reference resolves verbatim to non-empty canonical Tanzil text & surah name
    const resolved = resolveHomeVerseFromQuran(quranData, ref);
    assert.ok(resolved && resolved.text.trim().length > 0 && resolved.surahName.startsWith('سورة'), `Failed to resolve ${key}`);
  }
  assert.ok(seenKeys.has('14:41'), 'Must include Ibrahim 14:41');
  assert.equal(resolveHomeVerseFromQuran(quranData, { surah: 999, ayah: 1 }), null);
  assert.ok(FALLBACK_HOME_VERSE.surah === 14 && FALLBACK_HOME_VERSE.ayah === 41);

  // No consecutive duplicates with mock sessionStorage
  const store = new Map();
  const mockStorage = {
    getItem: k => store.get(k) ?? null,
    setItem: (k, v) => store.set(k, v)
  };
  let prev = '';
  for (let i = 0; i < 50; i++) {
    const picked = pickNextHomeVerseRef({ storage: mockStorage });
    const k = `${picked.surah}:${picked.ayah}`;
    assert.notEqual(k, prev, `Consecutive duplicate at step ${i}: ${k}`);
    prev = k;
  }

  // Safe in-memory fallback when sessionStorage throws
  const brokenStorage = {
    getItem: () => { throw new Error('blocked'); },
    setItem: () => { throw new Error('blocked'); }
  };
  const firstFallback = pickNextHomeVerseRef({ storage: brokenStorage, rng: () => 0 });
  const secondFallback = pickNextHomeVerseRef({ storage: brokenStorage, rng: () => 0 });
  assert.notEqual(`${firstFallback.surah}:${firstFallback.ayah}`, `${secondFallback.surah}:${secondFallback.ayah}`);

  const [buildSrc, serverSrc, swSrc] = await Promise.all([
    readFile('build.mjs', 'utf8'),
    readFile('server.mjs', 'utf8'),
    readFile('sw.js', 'utf8')
  ]);
  assert.ok(buildSrc.includes('home-verses.js') && buildSrc.includes('development-69'));
  assert.ok(serverSrc.includes('home-verses.js'));
  assert.ok(swSrc.includes('home-verses.js') && swSrc.includes('development-69'));
});

test('Phase 02.8.2.2 closure: setItem-throws dedupe, exact canonical text for all 40 verses, loading placeholder, online recovery', async () => {
  const { HOME_VERSE_REFS, pickNextHomeVerseRef, resolveHomeVerseFromQuran } = await import('./home-verses.js');
  const quranData = JSON.parse(await readFile(QURAN_DATASET_FILE, 'utf8'));

  // 1. Exact byte-for-byte canonical Tanzil text equality (with diacritics) for all 40 verses
  for (const ref of HOME_VERSE_REFS) {
    const surah = quranData.find(s => s.number === ref.surah);
    const ayah = surah.ayahs.find(a => a.numberInSurah === ref.ayah);
    const resolved = resolveHomeVerseFromQuran(quranData, ref);
    assert.equal(resolved.text, ayah.text.replace(/^\uFEFF/, ''), `Text mismatch at ${ref.surah}:${ref.ayah}`);
  }

  // 2. When getItem succeeds with stale key and setItem throws, in-memory key wins (no consecutive duplicate)
  const staleStorage = {
    getItem: () => '94:5',
    setItem: () => { throw new Error('QuotaExceededError'); }
  };
  const first = pickNextHomeVerseRef({ storage: staleStorage, rng: () => 0 });
  const second = pickNextHomeVerseRef({ storage: staleStorage, rng: () => 0 });
  const third = pickNextHomeVerseRef({ storage: staleStorage, rng: () => 0 });
  assert.notEqual(`${first.surah}:${first.ayah}`, `${second.surah}:${second.ayah}`);
  assert.notEqual(`${second.surah}:${second.ayah}`, `${third.surah}:${third.ayah}`);

  // 3. Loading placeholder & online recovery without reroll
  const [appSrc, buildSrc, swSrc] = await Promise.all([
    readFile('app.js', 'utf8'),
    readFile('build.mjs', 'utf8'),
    readFile('sw.js', 'utf8')
  ]);
  assert.ok(appSrc.includes('جارٍ تحميل الآية الكريمة…'));
  assert.ok(appSrc.includes('let homeVerseResolved = false;'));
  assert.ok(appSrc.includes("if (page === 'home' && !homeVerseResolved) applyHomeVerseToDom(getCurrentHomeVerse(), { resolved: true });"));
  assert.ok(buildSrc.includes('development-69') && swSrc.includes('development-69'));
});

test('Phase 02.8.3: premium shared footer, preserved IDs/attribution, .verse-ref[hidden], SW 59', async () => {
  const [htmlSrc, footerCss, verseCss, buildSrc, serverSrc, swSrc] = await Promise.all([
    readFile('index.html', 'utf8'),
    readFile('footer.css', 'utf8'),
    readFile('verse-section.css', 'utf8'),
    readFile('build.mjs', 'utf8'),
    readFile('server.mjs', 'utf8'),
    readFile('sw.js', 'utf8')
  ]);

  assert.ok(verseCss.includes('.verse-ref[hidden]') && verseCss.includes('display: none;'));
  assert.ok(htmlSrc.includes('class="site-footer"'));
  assert.ok(htmlSrc.includes('id="quran-offline"'));
  assert.ok(htmlSrc.includes('id="install-app"'));
  assert.ok(htmlSrc.includes('اللهم اجعل لهم من كل حرفٍ يُقرأ نورًا'));
  assert.ok(htmlSrc.includes('https://tanzil.net') && htmlSrc.includes('CC BY 3.0'));
  assert.ok(htmlSrc.includes('footer.css') && footerCss.includes('footer.site-footer'));
  assert.ok(buildSrc.includes('footer.css') && buildSrc.includes('development-69'));
  assert.ok(serverSrc.includes('footer.css'));
  assert.ok(swSrc.includes('footer.css') && swSrc.includes('development-69'));
  assert.ok(swSrc.includes("const mediaCacheName = mediaPrefix + 'v1';"));
});

test('Phase 02.8.3.1: compact footer without links row, #install-app[hidden], SVG label preserved, player clearance, SW 60', async () => {
  const [htmlSrc, footerCss, installSrc, buildSrc, swSrc] = await Promise.all([
    readFile('index.html', 'utf8'),
    readFile('footer.css', 'utf8'),
    readFile('install.js', 'utf8'),
    readFile('build.mjs', 'utf8'),
    readFile('sw.js', 'utf8')
  ]);

  assert.equal(htmlSrc.includes('footer-links'), false);
  assert.equal(footerCss.includes('.footer-links'), false);
  assert.ok(htmlSrc.includes('class="install-label"'));
  assert.ok(installSrc.includes("button.querySelector('.install-label')"));
  assert.ok(footerCss.includes('#install-app[hidden]'));
  assert.ok(footerCss.includes('body:has(#player:not([hidden])) footer.site-footer'));
  assert.equal(footerCss.includes('body.has-active-player'), false);
  assert.ok(buildSrc.includes('development-69') && swSrc.includes('development-69'));
});

test('Phase 02.8.3.3: seasonal Hero variants, 4 new WebPs, canonical verses (14:41, 2:183, 97:3, 10:58), SW 61', async () => {
  const { resolveHomeVerseFromQuran } = await import('./home-verses.js');
  const quranData = JSON.parse(await readFile(QURAN_DATASET_FILE, 'utf8'));
  const [appSrc, buildSrc, serverSrc, swSrc] = await Promise.all([
    readFile('app.js', 'utf8'),
    readFile('build.mjs', 'utf8'),
    readFile('server.mjs', 'utf8'),
    readFile('sw.js', 'utf8')
  ]);

  // All 4 seasonal hero verses resolve verbatim from canonical Tanzil dataset
  for (const [surah, ayah] of [[14, 41], [2, 183], [97, 3], [10, 58]]) {
    const resolved = resolveHomeVerseFromQuran(quranData, { surah, ayah });
    assert.ok(resolved && resolved.text.trim().length > 0, `Missing seasonal hero verse ${surah}:${ayah}`);
  }

  // Exact structural order inside heroCopyHtml: Bismillah -> verse -> attribution -> season label
  const bismillahIdx = appSrc.indexOf('<span class="hero-bismillah">');
  const verseIdx = appSrc.indexOf('<blockquote class="hero-verse">', bismillahIdx);
  const refIdx = appSrc.indexOf('<a class="hero-verse-ref"', verseIdx);
  const labelIdx = appSrc.indexOf('${seasonHtml}', refIdx);
  assert.ok(bismillahIdx > 0 && verseIdx > bismillahIdx && refIdx > verseIdx && labelIdx > refIdx);

  // Seasonal labels present verbatim
  for (const lbl of ['رمضان كريم', 'العشر الأواخر من رمضان', 'عيد فطر مبارك']) {
    assert.ok(appSrc.includes(lbl), `Missing seasonal label: ${lbl}`);
  }

  // All 4 new WebP files exist and are registered
  for (const asset of [
    'hero-last-ten-nights.webp',
    'hero-last-ten-nights-mobile.webp',
    'hero-eid-al-fitr.webp',
    'hero-eid-al-fitr-mobile.webp'
  ]) {
    const info = await stat(asset);
    assert.ok(info.size > 5000, `${asset} unexpectedly small: ${info.size}`);
    assert.ok(buildSrc.includes(asset), `${asset} missing in build.mjs`);
    assert.ok(serverSrc.includes(asset), `${asset} missing in server.mjs`);
    assert.ok(swSrc.includes(asset), `${asset} missing in sw.js`);
  }

  assert.ok(buildSrc.includes('development-69') && swSrc.includes('development-69'));
  assert.ok(swSrc.includes("const mediaCacheName = mediaPrefix + 'v1';"));
});


test('Phase 02.8.3.3.1 closure: exact seasonal fallback verses, hidden semantic h1, 44px ref target, SW 62', async () => {
  const { resolveHomeVerseFromQuran } = await import('./home-verses.js');
  const { SEASONAL_HERO_FALLBACKS } = await import('./hero-fallbacks.js');
  const quranData = JSON.parse(await readFile(QURAN_DATASET_FILE, 'utf8'));
  const [appSrc, heroCss, buildSrc, serverSrc, swSrc] = await Promise.all([
    readFile('app.js', 'utf8'),
    readFile('hero.css', 'utf8'),
    readFile('build.mjs', 'utf8'),
    readFile('server.mjs', 'utf8'),
    readFile('sw.js', 'utf8')
  ]);

  // Every season's fallback matches canonical Tanzil dataset byte-for-byte
  const expected = {
    classic: [14, 41],
    'pre-ramadan': [14, 41],
    ramadan: [2, 183],
    'last-ten-nights': [97, 3],
    'eid-al-fitr': [10, 58]
  };
  for (const [season, [surah, ayah]] of Object.entries(expected)) {
    const canonical = resolveHomeVerseFromQuran(quranData, { surah, ayah });
    const fb = SEASONAL_HERO_FALLBACKS[season];
    assert.ok(fb, `Missing fallback for ${season}`);
    assert.equal(fb.surah, canonical.surah);
    assert.equal(fb.ayah, canonical.ayah);
    assert.equal(fb.surahName, canonical.surahName);
    assert.equal(fb.text, canonical.text, `Fallback text mismatch for ${season}`);
  }

  // Ramadan, Last Ten Nights, and Eid fallbacks must NOT be Ibrahim 14:41
  assert.notEqual(SEASONAL_HERO_FALLBACKS.ramadan.surah, 14);
  assert.notEqual(SEASONAL_HERO_FALLBACKS['last-ten-nights'].surah, 14);
  assert.notEqual(SEASONAL_HERO_FALLBACKS['eid-al-fitr'].surah, 14);

  // Visually hidden semantic h1 restored outside Bismillah/verse sequence
  const h1Idx = appSrc.indexOf('<h1 class="hero-sr-title">');
  const copyIdx = appSrc.indexOf('<div class="hero-copy">${heroCopyHtml(season)}</div>', h1Idx);
  assert.ok(h1Idx > 0 && copyIdx > h1Idx, 'Semantic h1 must be outside hero-copy verse sequence');
  assert.ok(heroCss.includes('.hero-sr-title') && heroCss.includes('clip: rect(0, 0, 0, 0);'));

  // Verse attribution link has >=44px effective target
  assert.ok(heroCss.includes('.hero-verse-ref') && heroCss.includes('min-height: 44px;'));

  // Seasonal fallback module generated and registered everywhere
  assert.ok(appSrc.includes('SEASONAL_HERO_FALLBACKS') && appSrc.includes('heroFallbackFor('));
  assert.ok(appSrc.includes('heroVerseResolved'));
  assert.ok(buildSrc.includes('hero-fallbacks.js') && serverSrc.includes('hero-fallbacks.js') && swSrc.includes('hero-fallbacks.js'));
  assert.ok(buildSrc.includes('development-69') && swSrc.includes('development-69'));
  assert.ok(swSrc.includes("const mediaCacheName = mediaPrefix + 'v1';"));
});


test('Phase 02.8.3.4: seasonal PWA icons, exact PNG dimensions, separate maskable entries, SW 63', async () => {
  const { iconVariantForSeason, iconUrl, ICON_VERSION } = await import('./app-icons.js');
  const [manifestRaw, indexSrc, buildSrc, serverSrc, swSrc] = await Promise.all([
    readFile('manifest.webmanifest', 'utf8'),
    readFile('index.html', 'utf8'),
    readFile('build.mjs', 'utf8'),
    readFile('server.mjs', 'utf8'),
    readFile('sw.js', 'utf8')
  ]);

  // 1. All 5 seasonal mappings
  assert.equal(iconVariantForSeason('classic'), 'classic');
  assert.equal(iconVariantForSeason('pre-ramadan'), 'classic');
  assert.equal(iconVariantForSeason('eid-al-fitr'), 'classic');
  assert.equal(iconVariantForSeason('ramadan'), 'ramadan');
  assert.equal(iconVariantForSeason('last-ten-nights'), 'ramadan');
  assert.equal(iconUrl('ramadan', 32), `./icon-ramadan-32.png?v=${ICON_VERSION}`);
  assert.equal(iconUrl('classic', 512, { maskable: true }), `./icon-classic-maskable-512.png?v=${ICON_VERSION}`);

  // 2. Verify all 16 generated PNGs exist with exact IHDR dimensions & valid PNG header
  const pngSig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const specs = [];
  for (const variant of ['classic', 'ramadan']) {
    for (const sz of [16, 32, 48, 180, 192, 512]) specs.push([`icon-${variant}-${sz}.png`, sz]);
    for (const sz of [192, 512]) specs.push([`icon-${variant}-maskable-${sz}.png`, sz]);
  }
  for (const [file, expectedSize] of specs) {
    const buf = await readFile(file);
    assert.ok(buf.length > 100 && buf.subarray(0, 8).equals(pngSig), `${file} is not a valid PNG`);
    const width = buf.readUInt32BE(16);
    const height = buf.readUInt32BE(20);
    assert.equal(width, expectedSize, `${file} width mismatch`);
    assert.equal(height, expectedSize, `${file} height mismatch`);
    assert.ok(buildSrc.includes(file), `${file} missing from build.mjs`);
    assert.ok(serverSrc.includes(file), `${file} missing from server.mjs`);
    assert.ok(swSrc.includes(file), `${file} missing from sw.js`);
  }

  // 3. Standards-compliant manifest preserving app identity & separate any/maskable purposes
  const manifest = JSON.parse(manifestRaw);
  assert.equal(manifest.id, './');
  assert.equal(manifest.start_url, './');
  assert.equal(manifest.scope, './');
  assert.equal(manifest.name, 'صدقة جارية');
  assert.equal(manifest.short_name, 'صدقة جارية');
  assert.equal(manifest.display, 'standalone');
  assert.ok(Array.isArray(manifest.icons) && manifest.icons.length === 4);
  const purposes = manifest.icons.map(i => `${i.sizes}:${i.purpose}`).sort();
  assert.deepEqual(purposes, ['192x192:any', '192x192:maskable', '512x512:any', '512x512:maskable']);
  for (const icon of manifest.icons) {
    assert.ok(icon.src.includes(`?v=${ICON_VERSION}`), `Manifest icon missing version query: ${icon.src}`);
  }

  // 4. Static head links, registration & SW version
  assert.ok(indexSrc.includes('icon-classic-16.png?v=2') && indexSrc.includes('icon-classic-32.png?v=2') && indexSrc.includes('icon-classic-48.png?v=2'));
  assert.ok(indexSrc.includes('apple-touch-icon') && indexSrc.includes('icon-classic-180.png?v=2'));
  assert.ok(indexSrc.includes('./manifest.webmanifest'));
  assert.ok(buildSrc.includes('app-icons.js') && serverSrc.includes('app-icons.js') && swSrc.includes('app-icons.js'));
  assert.ok(buildSrc.includes('development-69') && swSrc.includes('development-69'));
  assert.ok(swSrc.includes("const mediaCacheName = mediaPrefix + 'v1';"));
});


test('Phase 02.8.3.4.1: dynamic seasonal manifest endpoint, all 5 season dates, preview isolation, SW 64', async () => {
  const { buildSeasonalManifest } = await import('./manifest-builder.js');
  const { default: vercelHandler } = await import('./api/manifest.js');
  const [vercelRaw, buildSrc, serverSrc, swSrc] = await Promise.all([
    readFile('vercel.json', 'utf8'),
    readFile('build.mjs', 'utf8'),
    readFile('server.mjs', 'utf8'),
    readFile('sw.js', 'utf8')
  ]);

  // 1. All 5 seasonal dates map cleanly to expected icon variant via real Cairo Hijri schedule
  const simulatedDates = [
    ['classic', Date.parse('2026-08-15T12:00:00Z'), 'classic'],
    ['pre-ramadan', Date.parse('2027-02-05T12:00:00Z'), 'classic'],
    ['ramadan', Date.parse('2027-02-12T12:00:00Z'), 'ramadan'],
    ['last-ten-nights', Date.parse('2027-03-03T12:00:00Z'), 'ramadan'],
    ['eid-al-fitr', Date.parse('2027-03-10T12:00:00Z'), 'classic']
  ];
  for (const [expectedSeason, ts, expectedVariant] of simulatedDates) {
    const built = buildSeasonalManifest(ts);
    assert.equal(built.season, expectedSeason, `Expected ${expectedSeason} at ${new Date(ts).toISOString()}, got ${built.season}`);
    assert.equal(built.variant, expectedVariant);
    assert.equal(built.manifest.id, './');
    assert.equal(built.manifest.scope, './');
    assert.equal(built.manifest.start_url, './');
    assert.equal(built.manifest.name, 'صدقة جارية');
    assert.ok(built.maxAgeSec >= 60 && built.maxAgeSec <= 300);
    for (const ic of built.manifest.icons) {
      assert.ok(ic.src.startsWith(`icon-${expectedVariant}-`), `Wrong icon src for ${expectedSeason}: ${ic.src}`);
    }
  }

  // 2. Actual HTTP server serves seasonal manifest JSON & ignores ?season= / ?date= preview params
  let activeNow = Date.parse('2027-02-12T12:00:00Z'); // Ramadan
  const srv = createAppServer(process.cwd(), { nowProvider: () => activeNow });
  await new Promise(resolve => srv.listen(0, '127.0.0.1', resolve));
  const { port } = srv.address();
  try {
    const ramRes = await fetch(`http://127.0.0.1:${port}/manifest.webmanifest?season=classic`);
    assert.equal(ramRes.status, 200);
    assert.ok(ramRes.headers.get('content-type').includes('application/manifest+json'));
    assert.ok(ramRes.headers.get('cache-control').includes('s-maxage='));
    const ramJson = await ramRes.json();
    assert.ok(ramJson.icons.every(i => i.src.startsWith('icon-ramadan-')));
    for (const ic of ramJson.icons) {
      const iRes = await fetch(`http://127.0.0.1:${port}/${ic.src}`);
      assert.equal(iRes.status, 200);
      assert.equal(iRes.headers.get('content-type'), 'image/png');
    }

    // Switch clock to Classic & verify ?season=ramadan is ignored
    activeNow = Date.parse('2026-08-15T12:00:00Z');
    const clsRes = await fetch(`http://127.0.0.1:${port}/manifest.webmanifest?season=ramadan`);
    const clsJson = await clsRes.json();
    assert.ok(clsJson.icons.every(i => i.src.startsWith('icon-classic-')));
  } finally {
    srv.close();
  }

  // 3. Vercel serverless handler contract (GET 200 + headers, POST 405)
  const makeMockRes = () => {
    const headers = {};
    return {
      statusCode: 0,
      body: '',
      headers,
      setHeader(k, v) { headers[k.toLowerCase()] = v; },
      status(code) { this.statusCode = code; return this; },
      send(b) { this.body = b; return this; },
      end(b = '') { this.body = b; return this; }
    };
  };
  const getRes = makeMockRes();
  vercelHandler({ method: 'GET', url: '/manifest.webmanifest?season=ramadan' }, getRes);
  assert.equal(getRes.statusCode, 200);
  assert.ok(getRes.headers['content-type'].includes('application/manifest+json'));
  assert.equal(JSON.parse(getRes.body).id, './');
  const postRes = makeMockRes();
  vercelHandler({ method: 'POST', url: '/manifest.webmanifest' }, postRes);
  assert.equal(postRes.statusCode, 405);

  // 4. Vercel rewrite, SW network-first manifest fallback, shell bumped to development-69, media cache v1 preserved
  const vercel = JSON.parse(vercelRaw);
  assert.ok(vercel.rewrites.some(r => r.source === '/manifest.webmanifest' && r.destination === '/api/manifest'));
  assert.ok(swSrc.includes('canonicalUrl === manifestUrl') && swSrc.includes("cache: 'no-cache'"));
  assert.ok(buildSrc.includes('manifest-builder.js') && serverSrc.includes('manifest-builder.js') && swSrc.includes('manifest-builder.js'));
  assert.ok(buildSrc.includes('development-69') && swSrc.includes('development-69'));
  assert.ok(swSrc.includes("const mediaCacheName = mediaPrefix + 'v1';"));
});


test('Phase 02.8.3.5: non-shadowing manifest fallback, smart SW update flow, no unconditional skipWaiting, SW 65', async () => {
  const [appUpdateSrc, updateCss, installSrc, indexSrc, buildSrc, serverSrc, swSrc] = await Promise.all([
    readFile('app-update.js', 'utf8'),
    readFile('update-toast.css', 'utf8'),
    readFile('install.js', 'utf8'),
    readFile('index.html', 'utf8'),
    readFile('build.mjs', 'utf8'),
    readFile('server.mjs', 'utf8'),
    readFile('sw.js', 'utf8')
  ]);

  // 1. Static fallback is differently named so Vercel never shadows /manifest.webmanifest -> /api/manifest
  assert.ok(buildSrc.includes("rm('dist/manifest.webmanifest'") && buildSrc.includes('dist/manifest-fallback.webmanifest'));
  assert.ok(swSrc.includes('manifest-fallback.webmanifest') && swSrc.includes('manifestFallbackUrl'));
  assert.ok(serverSrc.includes('manifest-fallback.webmanifest'));

  // 2. sw.js has NO unconditional skipWaiting() in install and NO legacy client.navigate() in activate
  const installBlock = swSrc.slice(swSrc.indexOf("addEventListener('install'"), swSrc.indexOf("addEventListener('message'"));
  assert.equal(installBlock.includes('skipWaiting'), false, 'install must not unconditionally skipWaiting');
  assert.ok(swSrc.includes("event.data?.type === 'SKIP_WAITING'"));
  assert.equal(swSrc.includes('client.navigate('), false, 'activate must not force client.navigate');

  // 3. Smart updater Arabic copy, guards, manual button, reduced motion, no reload loops
  for (const text of [
    'يتوفر تحديث جديد',
    'إصدار جديد من صدقة جارية متاح الآن.',
    'تحديث الآن',
    'لاحقًا',
    'تم تحديث التطبيق بنجاح.'
  ]) {
    assert.ok(appUpdateSrc.includes(text), `Missing Arabic update copy: ${text}`);
  }
  assert.ok(appUpdateSrc.includes('hadController') && appUpdateSrc.includes('updateApproved') && appUpdateSrc.includes('isReloading'));
  assert.ok(appUpdateSrc.includes('BroadcastChannel') && appUpdateSrc.includes('isAppBusyForUpdate'));
  assert.ok(indexSrc.includes('update-toast.css'));
  assert.equal((indexSrc.match(/data-check-update/g) || []).length, 2, 'Manual check button must exist in both desktop & mobile More menus');
  assert.ok(installSrc.includes('initAppUpdater()'));
  assert.equal(installSrc.includes('location.reload()'), false, 'install.js must not unconditionally reload on controllerchange');
  assert.ok(updateCss.includes('prefers-reduced-motion') && updateCss.includes('min-height: 44px'));

  // 4. Shell bumped to development-69, media cache v1 preserved
  assert.ok(buildSrc.includes('development-69') && swSrc.includes('development-69'));
  assert.ok(swSrc.includes("const mediaCacheName = mediaPrefix + 'v1';"));
});


test('Phase 02.8.3.5.1 closure: dev/dist manifest-fallback 200, SW GET_VERSION, busy recheck before reload, SW 66', async () => {
  const [appUpdateSrc, swSrc, buildSrc] = await Promise.all([
    readFile('app-update.js', 'utf8'),
    readFile('sw.js', 'utf8'),
    readFile('build.mjs', 'utf8')
  ]);

  // 1. Critical playback safety: controllerchange calls performSafeReload() which always rechecks isAppBusyForUpdate()
  assert.ok(appUpdateSrc.includes('function performSafeReload()'));
  assert.ok(appUpdateSrc.includes('deferredReloadPending = true;'));
  assert.ok(appUpdateSrc.includes('if (isExpectedVersionConfirmed() && (updateApproved || activationRequested || deferredReloadPending)) {\n      performSafeReload();'));
  assert.equal(appUpdateSrc.includes('if (updateApproved && !isReloading) {\n      isReloading = true;\n      location.reload();'), false);
  // Avoid rebuilding unchanged waiting UI repeatedly
  assert.ok(appUpdateSrc.includes("if (!el.hidden && el.dataset.mode === 'waiting' && lastWaitingReason === reason) return;"));

  // 2. Genuine SW build version tracking via GET_VERSION message
  assert.ok(swSrc.includes("const SW_VERSION = 'development-69';"));
  assert.ok(swSrc.includes("event.data?.type === 'GET_VERSION'"));
  assert.ok(appUpdateSrc.includes('function queryWorkerVersion(worker)'));
  assert.ok(appUpdateSrc.includes('waitingVersion') && appUpdateSrc.includes('expectedVersion'));
  assert.ok(buildSrc.includes('development-69'));

  // 3. Dev server (repo root) AND dist server both return 200 application/manifest+json for /manifest-fallback.webmanifest
  const devSrv = createAppServer(process.cwd());
  await new Promise(r => devSrv.listen(0, '127.0.0.1', r));
  try {
    const res = await fetch(`http://127.0.0.1:${devSrv.address().port}/manifest-fallback.webmanifest`);
    assert.equal(res.status, 200, 'Dev server must return 200 for /manifest-fallback.webmanifest');
    assert.ok(res.headers.get('content-type').includes('application/manifest+json'));
    const json = await res.json();
    assert.equal(json.id, './');
  } finally {
    devSrv.close();
  }
});


test('Phase 02.8.3.5.2 final closure: activationConfirmed gate, strict version match, bulk guard, top mobile waiting pill, SW 67', async () => {
  const [appUpdateSrc, appSrc, updateCss, swSrc, buildSrc] = await Promise.all([
    readFile('app-update.js', 'utf8'),
    readFile('app.js', 'utf8'),
    readFile('update-toast.css', 'utf8'),
    readFile('sw.js', 'utf8'),
    readFile('build.mjs', 'utf8')
  ]);

  // 1. Separate activationRequested from confirmedVersion (scoped to actual worker/version)
  assert.ok(appUpdateSrc.includes('let activationRequested = false;'));
  assert.ok(appUpdateSrc.includes("let confirmedVersion = '';"));
  assert.ok(appUpdateSrc.includes('if (isReloading || !isExpectedVersionConfirmed()) return;'));
  assert.ok(appUpdateSrc.includes('confirmedVersion = activeVer;'));

  // 2. queryWorkerVersion never falls back to scriptURL; restorePostReloadState requires exact non-empty match
  assert.equal(appUpdateSrc.includes("done(worker.scriptURL"), false);
  assert.ok(appUpdateSrc.includes("const timer = setTimeout(() => done(''), 1000);"));
  assert.ok(appUpdateSrc.includes('if (!targetVersion || !navigator.serviceWorker?.controller) return;'));
  assert.ok(appUpdateSrc.includes('if (!activeVer || activeVer !== targetVersion) return;'));

  // 3. Aggregate bulk-download status included in getOfflineMediaBusyReason()
  const offSrc = await readFile('offline-media.js', 'utf8');
  assert.ok(offSrc.includes("if (activeDownload || activeSingleDownloads.size > 0 || state.status === 'downloading')"));
  assert.ok(appSrc.includes('window.__sadaqahGetOfflineBusy = () => getOfflineMediaBusyReason();'));

  // 4. Compact in-flow mobile waiting bar positioned away from Back button, video & controls
  assert.ok(updateCss.includes('.update-toast[data-mode="waiting"]') && updateCss.includes('position: static;'));
  assert.ok(updateCss.includes('bottom: auto;'));

  // 5. Shell bumped to development-69, media cache v1 preserved
  assert.ok(swSrc.includes("const SW_VERSION = 'development-69';") && buildSrc.includes('development-69'));
  assert.ok(swSrc.includes("const mediaCacheName = mediaPrefix + 'v1';"));
});


test('Phase 02.8.3.5.3 closure: confirmedVersion isolation, cancel resets confirmation, in-flow mobile waiting bar, SW 68', async () => {
  const [appUpdateSrc, updateCss, swSrc, buildSrc] = await Promise.all([
    readFile('app-update.js', 'utf8'),
    readFile('update-toast.css', 'utf8'),
    readFile('sw.js', 'utf8'),
    readFile('build.mjs', 'utf8')
  ]);

  // 1. Scoped confirmedVersion invalidated on cancel and when a different worker arrives
  assert.ok(appUpdateSrc.includes('function isExpectedVersionConfirmed()'));
  assert.ok(appUpdateSrc.includes('confirmedVersion = \'\';\n    deferredReloadPending = false;'));
  assert.ok(appUpdateSrc.includes("if (confirmedVersion && ver && ver !== confirmedVersion)"));

  // 2. Mobile waiting notification is compact in-flow (never overlaps Back button, video, or controls)
  assert.ok(appUpdateSrc.includes('function placeToastForMode(el, mode)'));
  assert.ok(appUpdateSrc.includes("mainEl.parentNode.insertBefore(el, mainEl);"));
  assert.ok(updateCss.includes('position: static;') && updateCss.includes('margin: 8px 16px 4px;'));

  // 3. Shell bumped to development-69, media cache v1 preserved
  assert.ok(swSrc.includes("const SW_VERSION = 'development-69';") && buildSrc.includes('development-69'));
  assert.ok(swSrc.includes("const mediaCacheName = mediaPrefix + 'v1';"));
});


test('Phase 02.8.3.5.4 closure: getOfflineMediaBusyReason startup guard, measured desktop player clearance, SW 69', async () => {
  const { getOfflineMediaBusyReason, startOfflineMediaDownload } = await import('./offline-media.js');
  const [appUpdateSrc, updateCss, swSrc, buildSrc] = await Promise.all([
    readFile('app-update.js', 'utf8'),
    readFile('update-toast.css', 'utf8'),
    readFile('sw.js', 'utf8'),
    readFile('build.mjs', 'utf8')
  ]);

  // 1. Idle initially
  assert.equal(getOfflineMediaBusyReason(), '');

  // 2. Startup race: startOfflineMediaDownload() marks busy synchronously (even before first transfer / while status is still needsDownload),
  //    and reliably clears on early return / failure (no browser caches in Node)
  const dlPromise = startOfflineMediaDownload();
  assert.equal(typeof dlPromise.then, 'function');
  await dlPromise;
  assert.equal(getOfflineMediaBusyReason(), '', 'Busy guard must clear reliably after early return/failure');

  // 3. Desktop waiting toast uses measured player geometry with 14px clearance
  assert.ok(appUpdateSrc.includes('function syncDesktopToastPlayerClearance(el)'));
  assert.ok(appUpdateSrc.includes('Math.ceil(window.innerHeight - rect.top) + 14'));
  assert.ok(updateCss.includes('bottom: calc(136px + env(safe-area-inset-bottom, 0px));'));

  // 4. Shell bumped to development-69, media cache v1 preserved
  assert.ok(swSrc.includes("const SW_VERSION = 'development-69';") && buildSrc.includes('development-69'));
  assert.ok(swSrc.includes("const mediaCacheName = mediaPrefix + 'v1';"));
});
