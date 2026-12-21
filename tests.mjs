import test from 'node:test';
import assert from 'node:assert/strict';
import {stat, readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {normalize,validateQuran,SURAH_AYAH_COUNTS,splitBismillahDisplay,resolveQuranDataset,sha256Hex,QURAN_DATASET_FILE,QURAN_DATASET_SHA256,names,duas,azkar} from './data.js';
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
