import { QURAN_RECITERS, buildSurahAudioUrl } from './quran-reciters.js';
import { reciterCacheName, timingUrl, fetchSurahTimings } from './quran-timing.js';
import { formatBytesAr } from './offline-media.js';
import { normalize } from './data.js';

export const pendingDownloads = new Map();
const recordings = QURAN_RECITERS.flatMap(reader => reader.recordings.map(recording => ({ reader, recording })));
const catalogue = recordings.flatMap(({ reader, recording }) =>
  Array.from({ length: 114 }, (_, i) => ({
    reader, recording, n: i + 1, url: buildSurahAudioUrl(recording, i + 1),
    timing: timingUrl(recording.id, i + 1)
  })).filter(item => item.url)
);
export function downloadInventory(keys, recordingId) {
  const stored = new Set(keys.map(key => key.url));
  return catalogue.filter(item => recordingId ? item.recording.id === recordingId : stored.has(item.url))
    .map(item => ({ ...item, saved: stored.has(item.url), synced: stored.has(item.timing) }));
}

export async function saveSurah(cache, recording, n, count, signal) {
  const url = buildSurahAudioUrl(recording, n);
  if (!url) throw Error('Unavailable recording');
  if (pendingDownloads.has(url)) return pendingDownloads.get(url);
  const job = (async () => {
    if (!await cache.match(url)) {
      const response = await fetch(url, { credentials: 'omit', signal });
      if (response.status !== 200 || !response.headers.get('Content-Type')?.startsWith('audio/')) throw Error('Invalid audio');
      const expected = Number(response.headers.get('Content-Length'));
      const blob = await response.blob();
      if (!blob.size || (expected && expected !== blob.size)) throw Error('Incomplete audio');
      signal?.throwIfAborted();
      await cache.put(url, new Response(blob, { headers: { 'Content-Length': String(blob.size) } }));
    }
    const key = timingUrl(recording.id, n);
    if (await cache.match(key)) return true;
    signal?.throwIfAborted();
    const rows = await fetchSurahTimings(recording.id, n, count, { retryMissing: true });
    if (!rows) return false;
    const data = rows.map(row => ({ ayah: row.ayah, start_time: row.startTime, end_time: row.endTime }));
    await cache.put(key, Response.json(data));
    return true;
  })();
  pendingDownloads.set(url, job);
  try { return await job; } finally {
    pendingDownloads.delete(url);
    if (typeof window !== 'undefined') window.dispatchEvent(new Event('surah-download-change'));
  }
}

let batch = null;
let notice = '';
let refresh = () => {};
const ar = n => n.toLocaleString('ar-EG');
const message = e => e.name === 'QuotaExceededError' ? 'مساحة الجهاز غير كافية.' : 'تعذّر التحميل. تحقق من الاتصال والمساحة المتاحة.';

async function downloadBatch(cache, items, chapters) {
  if (batch || !items.length) return;
  const controller = new AbortController();
  batch = controller;
  let done = 0, failed = 0, missing = 0;
  try {
    for (const { recording, n, reader } of items) {
      if (controller.signal.aborted || !navigator.onLine) break;
      notice = `تحميل ${chapters[n-1].name} بصوت ${reader.shortName} · ${ar(done + failed + 1)} من ${ar(items.length)}`;
      refresh();
      try {
        const synced = await saveSurah(cache, recording, n, chapters[n-1].ayahs.length, controller.signal);
        if (!synced) missing++;
        done++;
      } catch (e) {
        if (controller.signal.aborted) break;
        if (e.name === 'QuotaExceededError') throw e;
        failed++;
        if (items.length === 1) throw e;
      }
    }
    notice = (done + failed < items.length ? 'توقف التحميل. يمكنك استكمال الناقص. ' : '') +
      `تم حفظ ${ar(done)} من ${ar(items.length)}.` +
      (failed ? ` تعذّر تحميل ${ar(failed)}.` : '') + (missing ? ` بدون توقيتات: ${ar(missing)}.` : '');
  } catch (e) { notice = message(e); }
  finally { batch = null; refresh(); }
}

export function mountDownloads(root, chapters, preferred, playSaved) {
  const select = root.querySelector('select');
  const list = root.querySelector('ul');
  const feedback = root.querySelector('[role=status]');
  const bulk = root.querySelector('[data-bulk]');
  const stop = root.querySelector('[data-cancel]');
  const summary = root.querySelector('[data-summary]');
  const filter = root.querySelector('input');
  const sizes = new Map();
  const options = recordings.map(({reader, recording}) =>
    new Option(reader.name + ' · ' + recording.label, recording.id));
  select.append(...options);
  let generation = 0;
  async function draw() {
    if (!root.isConnected) return;
    const version = ++generation;
    feedback.textContent = notice;
    stop.hidden = !batch;
    bulk.disabled = Boolean(batch);
    try {
      const cache = await caches.open(reciterCacheName);
      const keys = await cache.keys();
      if (version !== generation || !root.isConnected) return;
      const all = downloadInventory(keys, '');
      if (!select.value && !all.length && !select.dataset.chosen) select.value = preferred;
      const rows = select.value ? downloadInventory(keys, select.value) : all;
      const todo = rows.filter(item => !item.saved || !item.synced);
      const saved = rows.filter(item => item.saved);
      summary.textContent = select.value
        ? `محفوظ على الجهاز: ${ar(saved.length)} من ${ar(rows.length)} · مع التوقيتات: ${ar(saved.filter(x => x.synced).length)}`
        : `التسجيلات المحفوظة على الجهاز: ${ar(all.length)}`;
      bulk.hidden = !todo.length;
      bulk.textContent = todo.some(x => !x.saved) ? 'تحميل السور المتبقية' : 'استكمال التوقيتات';
      bulk.disabled = Boolean(batch) || !navigator.onLine;
      bulk.onclick = () => {
        if (todo.length > 1 && !confirm(`تحميل ${ar(todo.filter(x => !x.saved).length)} سورة واستكمال التوقيتات الناقصة؟ قد تحتاج إلى مساحة كبيرة. يفضّل استخدام واي فاي وإبقاء التطبيق مفتوحًا.`)) return;
        downloadBatch(cache, todo, chapters);
      };
      const fragment = document.createDocumentFragment();
      for (const item of rows) {
        const { reader, recording, n, saved, synced, url, timing } = item;
        const title = chapters[n-1].name;
        const label = reader.shortName + ' · ' + recording.label;
        const query = filter.value.trim();
        if (query && (/^[0-9٠-٩]+$/.test(query)
          ? query !== String(n) && query !== ar(n)
          : !normalize(title + ' ' + label).includes(normalize(query)))) continue;
        const li = document.createElement('li');
        const info = document.createElement('div');
        const meta = document.createElement('small');
        info.textContent = ar(n) + ' · ' + title;
        meta.textContent = (select.value ? '' : label + ' · ') + (saved ? (synced ? 'محفوظة مع التوقيتات' : 'صوت فقط') : 'غير محمّلة');
        info.append(meta);
        li.append(info);
        function action(text, fn, disabled = false) {
          const b = document.createElement('button');
          b.type = 'button';
          b.textContent = text;
          b.setAttribute('aria-label', text + ' ' + title + ' بصوت ' + label);
          b.disabled = disabled;
          b.onclick = fn;
          li.append(b);
        }
        if (saved) action('استماع', () => playSaved(item));
        if (!saved || !synced) action(saved ? 'التوقيتات' : 'تحميل',
          () => downloadBatch(cache, [item], chapters), Boolean(batch) || !navigator.onLine);
        if (saved) action('إزالة', async () => {
          if (!confirm('إزالة ' + title + ' بصوت ' + label + ' من الجهاز؟')) return;
          try {
            await Promise.all([cache.delete(url), cache.delete(timing)]);
            sizes.delete(url);
            notice = 'تمت إزالة التحميل.';
          } catch { notice = 'تعذّرت إزالة التحميل.'; }
          draw();
        }, Boolean(batch));
        fragment.append(li);
      }
      if (!fragment.childNodes.length) fragment.append(filter.value ? 'لا توجد نتائج.' : 'اختر قارئًا لتحميل السور.');
      list.replaceChildren(fragment);
      if (!navigator.onLine && !batch) feedback.textContent = 'أنت غير متصل. يمكنك تشغيل السور المحفوظة.';
      if (saved.length && root.open && !batch) {
        let bytes = 0;
        for (const {url} of saved) {
          if (version !== generation || !root.isConnected || batch) return;
          if (sizes.has(url)) {
            bytes += sizes.get(url);
            continue;
          }
          const res = await cache.match(url);
          if (res) {
            const size = Number(res.headers.get('Content-Length')) || (await res.blob()).size;
            sizes.set(url, size);
            bytes += size;
            if (!res.bodyUsed) await res.body?.cancel();
          }
        }
        if (version === generation) summary.textContent += ' · ' + formatBytesAr(bytes);
      }
    } catch { feedback.textContent = 'التخزين غير متاح في هذا المتصفح.'; }
  }
  refresh = draw;
  root.ontoggle = () => { if (root.open) draw(); };
  select.onchange = () => { select.dataset.chosen = '1'; filter.value = ''; draw(); };
  filter.oninput = draw;
  stop.onclick = () => batch?.abort();
  if (root.open) draw();
}

if (typeof window !== 'undefined') {
  for (const event of ['online', 'offline', 'pageshow', 'surah-download-change']) {
    window.addEventListener(event, () => { if (!batch) refresh(); });
  }
}
