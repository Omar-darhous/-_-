export const FAMILY_TIMING_STATUSES = Object.freeze([
  'verified',
  'needs_review',
  'unverified_pending_alignment'
]);

const FATIHAH_CALIBRATED_MS = Object.freeze([
  [0, 4520],
  [4540, 9420],
  [9520, 12960],
  [13180, 16700],
  [16880, 22120],
  [22160, 26580],
  [26600, 39360]
]);
const BAQARAH_CALIBRATED_MS = Object.freeze([
  [47460, 53320],
  [53480, 60980],
  [61040, 72740],
  [73120, 87980],
  [88040, 97320],
  [97880, 109900],
  [109980, 122960],
  [123020, 135560],
  [135620, 148360],
  [148460, 161800],
  [161860, 172700],
  [173040, 181060],
  [181480, 205080],
  [205740, 224080],
  [224600, 231420],
  [232120, 243240],
  [243620, 266080],
  [266680, 274060],
  [275460, 298020],
  [298900, 324920],
  [325500, 337520],
  [338040, 368800],
  [370660, 394860],
  [395700, 408820],
  [409320, 445660],
  [446800, 487460],
  [488040, 512000],
  [512480, 532640]
]);

function buildCalibratedRows(recordingId, surah, startAyah, pairs) {
  return pairs.map(([startMs, endMs], idx) => Object.freeze({
    recordingId,
    surah,
    ayah: startAyah + idx,
    startMs,
    endMs,
    intervals: Object.freeze([Object.freeze({ startMs, endMs })]),
    status: 'verified'
  }));
}

export const FAMILY_RECORDING_SPECS = Object.freeze({
  'fatihah-baqarah': Object.freeze({
    recordingId: 'fatihah-baqarah',
    title: 'سورة الفاتحة ثم سورة البقرة',
    file: 'grandfather-recitation.mp3',
    durationMs: 533240,
    ranges: Object.freeze([{ surah: 1, first: 1, last: 7 }, { surah: 2, first: 1, last: 28 }])
  }),
  naml: Object.freeze({
    recordingId: 'naml',
    title: 'سورة النمل (٦١–٦٦)',
    file: 'grandfather-naml.mp3',
    durationMs: 128240,
    ranges: Object.freeze([{ surah: 27, first: 61, last: 66 }])
  }),
  waqiah: Object.freeze({
    recordingId: 'waqiah',
    title: 'سورة الواقعة (٨٣–٩٦)',
    file: 'grandfather-waqiah.m4a',
    durationMs: 82300,
    ranges: Object.freeze([{ surah: 56, first: 83, last: 96 }])
  }),
  'saffat-kawthar': Object.freeze({
    recordingId: 'saffat-kawthar',
    title: 'سورة الصافات (٩٩–١٠٩) ثم سورة الكوثر',
    file: 'grandfather-saffat.m4a',
    durationMs: 111000,
    ranges: Object.freeze([{ surah: 37, first: 99, last: 109 }, { surah: 108, first: 1, last: 3 }])
  })
});

export function getExpectedAyahsForRecording(recordingId) {
  const spec = FAMILY_RECORDING_SPECS[recordingId];
  if (!spec) return [];
  const out = [];
  for (const { surah, first, last } of spec.ranges) {
    for (let ayah = first; ayah <= last; ayah++) out.push({ surah, ayah });
  }
  return out;
}

const TARGET_AYAH_LIST = Object.freeze(getExpectedAyahsForRecording('fatihah-baqarah'));

export const FAMILY_AYAH_TIMINGS = Object.freeze({
  'fatihah-baqarah': Object.freeze({
    recordingId: 'fatihah-baqarah',
    file: 'grandfather-recitation.mp3',
    durationMs: 533240,
    status: 'verified',
    method: 'Calibrated timings with playback review across all five pages',
    excludedRegions: Object.freeze([
      Object.freeze({ kind: 'ameen', label: 'آمين', startMs: 39560, endMs: 43020 }),
      Object.freeze({ kind: 'bismillah', surah: 2, label: 'بسملة البقرة', startMs: 43160, endMs: 47320 })
    ]),
    ayahs: Object.freeze([
      ...buildCalibratedRows('fatihah-baqarah', 1, 1, FATIHAH_CALIBRATED_MS),
      ...buildCalibratedRows('fatihah-baqarah', 2, 1, BAQARAH_CALIBRATED_MS)
    ])
  }),
  naml: Object.freeze({
    recordingId: 'naml',
    file: 'grandfather-naml.mp3',
    durationMs: 128240,
    status: 'verified',
    method: 'Local listening and waveform review, including repeated phrases in 27:61',
    excludedRegions: Object.freeze([]),
    ayahs: Object.freeze(buildCalibratedRows('naml', 27, 61, [
      [200, 31800],
      [32120, 53640],
      [53960, 77200],
      [77820, 101860],
      [102260, 114920],
      [115240, 127540]
    ]))
  }),
  waqiah: Object.freeze({
    recordingId: 'waqiah',
    file: 'grandfather-waqiah.m4a',
    durationMs: 82300,
    status: 'verified',
    method: 'Local listening and 20 ms waveform review of the original M4A, excluding the separate basmala',
    excludedRegions: Object.freeze([]),
    ayahs: Object.freeze(buildCalibratedRows('waqiah', 56, 83, [
      [0, 3880],
      [3880, 8380],
      [8720, 15380],
      [15620, 21580],
      [21980, 28640],
      [28960, 35080],
      [35500, 42240],
      [42740, 50240],
      [50460, 55160],
      [55380, 64220],
      [64500, 67900],
      [68140, 70960],
      [71320, 76400],
      [76820, 81800]
    ]))
  }),
  'saffat-kawthar': Object.freeze({
    recordingId: 'saffat-kawthar',
    file: 'grandfather-saffat.m4a',
    durationMs: 111000,
    status: 'verified',
    method: 'Local listening and 20 ms waveform review, including the repeat in 37:102',
    excludedRegions: Object.freeze([
      Object.freeze({ kind: 'bismillah', surah: 108, label: 'بسملة الكوثر', startMs: 91260, endMs: 95300 }),
      Object.freeze({ kind: 'outro', label: 'بعد نهاية الكوثر', startMs: 107760, endMs: 111000 })
    ]),
    ayahs: Object.freeze([
      ...buildCalibratedRows('saffat-kawthar', 37, 99, [
        [820, 7760],
        [8500, 13280],
        [13800, 18440],
        [18860, 49580],
        [50320, 56400],
        [56600, 61640],
        [61640, 69880],
        [70240, 77060],
        [77520, 82040],
        [82420, 86700],
        [86920, 90900]
      ]),
      ...buildCalibratedRows('saffat-kawthar', 108, 1, [
        [95600, 99840],
        [100100, 103280],
        [103520, 107760]
      ])
    ])
  })
});

export function validateFamilyAyahTimings(entry, { expectedAyahs = null } = {}) {
  if (!entry || typeof entry !== 'object') return { ok: false, error: 'Missing timing entry' };
  if (!entry.recordingId || typeof entry.recordingId !== 'string') return { ok: false, error: 'Invalid recordingId' };
  if (!Number.isFinite(entry.durationMs) || entry.durationMs <= 0) return { ok: false, error: 'Invalid durationMs' };
  if (!FAMILY_TIMING_STATUSES.includes(entry.status)) return { ok: false, error: 'Invalid status' };

  const spec = FAMILY_RECORDING_SPECS[entry.recordingId] || null;
  if (!expectedAyahs && !spec) {
    return { ok: false, error: `Unknown recordingId (${entry.recordingId})` };
  }
  if (spec) {
    if (entry.file !== spec.file) {
      return { ok: false, error: `File mismatch for ${entry.recordingId}` };
    }
    if (entry.durationMs !== spec.durationMs) {
      return { ok: false, error: `Duration mismatch for ${entry.recordingId}` };
    }
  }

  const expected = expectedAyahs || getExpectedAyahsForRecording(entry.recordingId);
  if (!Array.isArray(entry.ayahs) || entry.ayahs.length !== expected.length) {
    return { ok: false, error: 'Ayah coverage count mismatch' };
  }

  const excluded = [];
  if (entry.excludedRegions !== undefined) {
    if (!Array.isArray(entry.excludedRegions)) {
      return { ok: false, error: 'excludedRegions must be an array' };
    }
    for (const ex of entry.excludedRegions) {
      if (!ex || typeof ex !== 'object') return { ok: false, error: 'Invalid excludedRegion' };
      const hasLabel = (typeof ex.label === 'string' && ex.label.trim().length > 0)
        || (typeof ex.kind === 'string' && ex.kind.trim().length > 0);
      if (!hasLabel) {
        return { ok: false, error: 'Incomplete excludedRegion label/kind' };
      }
      if (typeof ex.startMs !== 'number' || typeof ex.endMs !== 'number'
        || !Number.isFinite(ex.startMs) || !Number.isFinite(ex.endMs)
        || ex.startMs < 0 || ex.endMs <= ex.startMs || ex.endMs > entry.durationMs) {
        return { ok: false, error: `Invalid excludedRegion bounds (${ex.kind || ex.label || 'unknown'})` };
      }
      excluded.push({ kind: ex.kind || ex.label || 'excluded', startMs: ex.startMs, endMs: ex.endMs });
    }
    excluded.sort((a, b) => a.startMs - b.startMs || a.endMs - b.endMs);
    for (let i = 1; i < excluded.length; i++) {
      if (excluded[i].startMs < excluded[i - 1].endMs) {
        return { ok: false, error: `Overlapping excludedRegions (${excluded[i - 1].kind}, ${excluded[i].kind})` };
      }
    }
  }

  const allIntervals = [];
  let prevAyahFirstStart = -1;

  for (let i = 0; i < expected.length; i++) {
    const exp = expected[i];
    const row = entry.ayahs[i];
    if (!row || row.recordingId !== entry.recordingId || row.surah !== exp.surah || row.ayah !== exp.ayah) {
      return { ok: false, error: `Coverage/order mismatch at index ${i}` };
    }
    if (!FAMILY_TIMING_STATUSES.includes(row.status)) {
      return { ok: false, error: `Invalid row status at ${exp.surah}:${exp.ayah}` };
    }
    if (entry.status === 'verified' && row.status !== 'verified') {
      return { ok: false, error: `Verified recording contains non-verified row ${exp.surah}:${exp.ayah}` };
    }
    if (!Array.isArray(row.intervals)) {
      return { ok: false, error: `Missing intervals array at ${exp.surah}:${exp.ayah}` };
    }

    const intervals = row.intervals;
    if (intervals.length === 0) {
      if (row.startMs !== null || row.endMs !== null) {
        return { ok: false, error: `Inconsistent primary fields for empty intervals at ${exp.surah}:${exp.ayah}` };
      }
    } else {
      if (row.startMs !== intervals[0].startMs || row.endMs !== intervals[0].endMs) {
        return { ok: false, error: `Inconsistent primary startMs/endMs at ${exp.surah}:${exp.ayah}` };
      }
    }

    if ((entry.status === 'verified' || row.status === 'verified') && intervals.length === 0) {
      return { ok: false, error: `Verified ayah ${exp.surah}:${exp.ayah} missing intervals` };
    }

    let prevRowEnd = -1;
    for (let j = 0; j < intervals.length; j++) {
      const iv = intervals[j];
      if (!iv || typeof iv.startMs !== 'number' || typeof iv.endMs !== 'number') {
        return { ok: false, error: `Non-numeric interval at ${exp.surah}:${exp.ayah}` };
      }
      if (!Number.isFinite(iv.startMs) || !Number.isFinite(iv.endMs) || iv.startMs < 0 || iv.endMs <= iv.startMs) {
        return { ok: false, error: `Invalid interval bounds at ${exp.surah}:${exp.ayah}` };
      }
      if (iv.endMs > entry.durationMs) {
        return { ok: false, error: `Interval exceeds durationMs at ${exp.surah}:${exp.ayah}` };
      }
      if (j > 0 && iv.startMs < prevRowEnd) {
        return { ok: false, error: `Unsorted or overlapping repeated intervals at ${exp.surah}:${exp.ayah}` };
      }
      prevRowEnd = iv.endMs;
      for (const ex of excluded) {
        if (iv.startMs < ex.endMs && iv.endMs > ex.startMs) {
          return { ok: false, error: `Interval at ${exp.surah}:${exp.ayah} overlaps excluded region (${ex.kind})` };
        }
      }
      allIntervals.push({ surah: exp.surah, ayah: exp.ayah, startMs: iv.startMs, endMs: iv.endMs });
    }

    if (intervals.length > 0) {
      if (intervals[0].startMs < prevAyahFirstStart) {
        return { ok: false, error: `Reversed chronological order at ${exp.surah}:${exp.ayah}` };
      }
      prevAyahFirstStart = intervals[0].startMs;
    }
  }

  allIntervals.sort((a, b) => a.startMs - b.startMs || a.endMs - b.endMs);
  for (let i = 1; i < allIntervals.length; i++) {
    if (allIntervals[i].startMs < allIntervals[i - 1].endMs) {
      return { ok: false, error: `Overlapping intervals between ${allIntervals[i - 1].surah}:${allIntervals[i - 1].ayah} and ${allIntervals[i].surah}:${allIntervals[i].ayah}` };
    }
  }

  return { ok: true, error: '', intervalCount: allIntervals.length };
}
