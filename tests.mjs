import test from 'node:test';
import assert from 'node:assert/strict';
import {stat, readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {normalize,validateQuran,SURAH_AYAH_COUNTS,splitBismillahDisplay,resolveQuranDataset,sha256Hex,QURAN_DATASET_FILE,QURAN_DATASET_SHA256,names,duas,azkar} from './data.js';
import {getSeasonalState, getCairoSunsetMs, applySeasonalTheme, SEASON_OVERRIDES, isHijriCalendarSupported} from './season.js';
import {iconSvg, ICON_NAMES} from './icons.js';
import {PLAYBACK_SPEEDS, formatTime, clampTime, getBufferedPercent, detectTrackKind, readSavedVolumeValue} from './audio-player.js';
import {OFFLINE_MEDIA, TOTAL_MEDIA_BYTES, OFFLINE_LABELS, parseByteRange, formatBytesAr} from './offline-media.js';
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
  assert.ok(appSrc.includes('isRamadanHeroSeason') && appSrc.includes('نورٌ لقلوبنا') && appSrc.includes('رمضان كريم'));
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
